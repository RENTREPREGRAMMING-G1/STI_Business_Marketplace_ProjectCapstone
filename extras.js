import { getApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, setDoc, updateDoc, deleteDoc, getDocs, getCountFromServer } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const auth = getAuth(getApp()), fs = getFirestore(getApp());
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const button = (text, fn, cls = "btn alt") => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
const plain = (text, fn) => button(text, fn, "");
const redraw = () => $("q").dispatchEvent(new Event("input"));
const box = el("dialog"); document.body.append(box);
const popup = (title, ...parts) => { box.replaceChildren(el("h3", "", title), ...parts, plain("Close", () => box.close())); if (!box.open) box.showModal(); };
let me = null, admin = false;

// Admin badge, visible to everyone
const known = new Map();
function badge(uid, target) {
  if (!uid || !target) return;
  if (!known.has(uid)) known.set(uid, getDoc(doc(fs, "admins", uid)).then(d => d.exists()).catch(() => false));
  known.get(uid).then(yes => { if (yes) target.append(el("span", "status Ready", "🛡️ Admin")); });
}
const css = el("style", "", 'body.is-admin #pname::after{content:" 🛡️ Admin";font-size:.9rem;color:#ffd21f}');
document.head.append(css);

// Sort
const sort = el("select");
sort.setAttribute("aria-label", "Sort products");
for (const [v, t] of [["new", "Newest first"], ["low", "Price: low to high"], ["high", "Price: high to low"]]) sort.add(new Option(t, v));
sort.style.cssText = "max-width:260px;margin-bottom:16px";
$("grid").before(sort);
sort.onchange = redraw;
for (const id of ["add", "epform"]) $(id).elements.cat.add(new Option("Others"));

// Product cards
window.decorate = (card, i, info) => {
  badge(i.uid, info.querySelector(".seller"));
  card.style.order = sort.value === "new" ? -Math.floor(parseInt(i.id) / 1000) || 0 : Math.round(i.price) * (sort.value === "low" ? 1 : -1);
  if (i.sold) {
    info.prepend(el("span", "status Ready", "Sold out"));
    for (const b of info.querySelectorAll(".btn")) if (b.textContent === "Buy") { b.textContent = "Sold out"; b.disabled = true; }
  }
  if (!me) return;
  if (i.uid === me) info.append(button(i.sold ? "Mark as available" : "Mark as sold out", async () => {
    try { await updateDoc(doc(fs, "products", i.id), { sold: !i.sold }); } catch { alert("Couldn’t update the product."); }
  }));
  else info.append(button("Report", () => report(i)));
};

function report(i) {
  const why = el("select");
  for (const t of ["Inappropriate content", "Scam or fake item", "Prohibited item", "Spam or duplicate"]) why.add(new Option(t));
  popup("Report " + i.name, why, button("Send report", async () => {
    try {
      await setDoc(doc(fs, "reports", i.id + "_" + me), { pid: i.id, product: i.name, sellerId: i.uid || "", by: me, reason: why.value });
      popup("Report sent", el("p", "", "An admin will review it."));
    } catch { popup("Not sent", el("p", "", "You may have already reported this product.")); }
  }, "btn"));
}

// Admin: delete any comment
window.decorateComment = (meta, c) => {
  badge(c.uid, meta);
  if (!admin || c.dev || [...meta.children].some(x => x.textContent === "Delete")) return;
  meta.append(button("Delete (admin)", async () => {
    if (!confirm("Delete this comment?")) return;
    try { await deleteDoc(doc(fs, "comments", c.id)); } catch { alert("Couldn’t delete the comment."); }
  }, "reply"));
};

// Admin dashboard
async function dashboard() {
  popup("Admin dashboard", el("p", "", "Loading…"));
  try {
    const names = ["users", "products", "orders", "reports"];
    const counts = await Promise.all(names.map(n => getCountFromServer(collection(fs, n))));
    const [reports, banned] = await Promise.all([getDocs(collection(fs, "reports")), getDocs(collection(fs, "banned"))]);
    const stats = el("p", "", names.map((n, k) => n + ": " + counts[k].data().count).join(" · "));
    const run = fn => async () => { if (!confirm("Are you sure?")) return; try { await fn(); dashboard(); } catch { alert("That didn’t work."); } };
    const list = reports.docs.map(d => {
      const r = d.data(), item = el("div", "panel");
      item.append(el("p", "", r.product + ": " + r.reason),
        plain("Remove product", run(async () => { await deleteDoc(doc(fs, "products", r.pid)); await deleteDoc(d.ref); })),
        plain("Ban seller", run(() => setDoc(doc(fs, "banned", r.sellerId), { reason: r.reason, product: r.product }))),
        plain("Dismiss report", run(() => deleteDoc(d.ref))));
      return item;
    });
    const bans = banned.docs.map(d => plain("Unban seller of " + d.data().product, run(() => deleteDoc(d.ref))));
    popup("Admin dashboard", stats, el("h3", "", "Reports"), ...(list.length ? list : [el("p", "", "No open reports.")]), ...bans);
  } catch (e) { popup("Admin dashboard", el("p", "", "Couldn’t load: " + e.code)); }
}
const adminBtn = plain("🛡️ Admin", dashboard); adminBtn.hidden = true;
const rulesBtn = plain("📜 Rules & privacy", () => popup("Rules & privacy",
  el("p", "", "Sell only safe, legal items that are allowed on campus. Post honest photos and prices. Be respectful in comments. Admins may remove posts and ban accounts."),
  el("p", "", "Product names, photos, contact numbers, Facebook names and comments are visible to anyone who visits. Orders are visible to the buyer, the seller and admins. Share only what you are comfortable showing.")));
$("morders").after(rulesBtn, adminBtn);

// Meetup details on orders
const place = el("label", "", "Meetup spot on campus"), placeIn = el("input"), time = el("label", "", "Meetup day and time"), timeIn = el("input");
placeIn.name = "place"; placeIn.required = true; placeIn.maxLength = 60; place.append(placeIn);
timeIn.name = "time"; timeIn.type = "datetime-local"; timeIn.required = true; time.append(timeIn);
$("order").elements.qty.closest("label").after(place, time);

// Stop double posting
for (const id of ["add", "order"]) {
  const form = $(id), send = form.onsubmit, btn = form.querySelector(".btn");
  let busy = false;
  form.onsubmit = async e => {
    e.preventDefault();
    if (busy) return;
    busy = btn.disabled = true;
    try { await send(e); } finally { busy = btn.disabled = false; }
  };
}

onAuthStateChanged(auth, async user => {
  me = user?.emailVerified ? user.uid : null; admin = false;
  if (me) try { admin = (await getDoc(doc(fs, "admins", me))).exists(); } catch (e) { console.error("admin:", e); }
  adminBtn.hidden = !admin;
  document.body.classList.toggle("is-admin", admin);
  known.clear();
  redraw();
});
redraw();
