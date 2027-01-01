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

// Admin label on the profile only
const css = el("style", "", 'body.is-admin #pname::after{content:" Admin";font-size:.9rem;color:#ffd21f}');
document.head.append(css);

// Sort
const sort = el("select");
sort.setAttribute("aria-label", "Sort products");
for (const [v, t] of [["new", "Newest first"], ["old", "Oldest first"], ["low", "Price: low to high"], ["high", "Price: high to low"]]) sort.add(new Option(t, v));
sort.style.cssText = "position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer";
// A round filter button beside the search bar; the invisible select on top opens the choices
const row = el("div"), filter = el("div");
row.style.cssText = "display:flex;gap:10px;align-items:center;max-width:590px;margin-bottom:16px";
filter.style.cssText = "position:relative;flex:none;width:52px;height:52px;display:grid;place-items:center;border-radius:50%;border:1.5px solid var(--line);background:var(--card);color:var(--ink);box-shadow:var(--shadow)";
filter.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M6 12h12M10 18h4"/></svg>';
filter.append(sort);
$("q").before(row);
$("q").style.cssText = "flex:1;min-width:0;margin:0";
row.append($("q"), filter);
// Yellow ring shows that a filter is on, or that the button has keyboard focus
const ring = () => filter.style.outline = sort.value !== "new" || sort.matches(":focus-visible") ? "3px solid var(--yellow)" : "";
sort.onfocus = sort.onblur = ring;
sort.onchange = () => { ring(); redraw(); };
for (const id of ["add", "epform"]) $(id).elements.cat.add(new Option("Others"));

// Product cards
window.decorate = (card, i, info) => {
  card.style.order = sort.value === "new" || sort.value === "old" ? (Math.floor(parseInt(i.id) / 1000) || 0) * (sort.value === "old" ? 1 : -1) : Math.round(i.price) * (sort.value === "low" ? 1 : -1);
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
      item.append(el("p", "", r.product + ": " + r.reason));
      if (r.chat) {
        item.append(el("p", "", "Message: " + r.message));
        if (String(r.photo).startsWith("data:image/")) { const m = el("img"); m.src = r.photo; m.alt = "Reported photo"; item.append(m); }
        item.append(plain("Ban user", run(() => setDoc(doc(fs, "banned", r.sellerId), { reason: r.reason, product: r.product }))),
          plain("Dismiss report", run(() => deleteDoc(d.ref))));
      } else item.append(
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
$("morders").after(adminBtn);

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
  redraw();
});
redraw();