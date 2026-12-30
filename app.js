import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, setDoc, deleteDoc, onSnapshot } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDTLsedaoOeVJT2u3qWYfR4-LFr2wDXwzs",
  authDomain: "stibusinessmarketplacecapstone.firebaseapp.com",
  projectId: "stibusinessmarketplacecapstone",
  storageBucket: "stibusinessmarketplacecapstone.firebasestorage.app",
  messagingSenderId: "775635147453",
  appId: "1:775635147453:web:2f3896ace1d253535a75d4",
  measurementId: "G-SWQ775VQH4"
};

const app = initializeApp(firebaseConfig);
const fbAuth = getAuth(app);
const firestore = getFirestore(app);

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
let editing;
const icons = { Food: "🍱", "School supplies": "✏️" };
let items = [], cat = "All", picked, ready = false;

const db = {
  collection: c => {
    const colPath = c.split("/");
    return {
      onSnapshot: (fn, errFn) => onSnapshot(collection(firestore, ...colPath), snap => {
        fn({ docs: snap.docs.map(d => ({ id: d.id, data: () => d.data() })) });
      }, errFn),
      doc: id => {
        const ref = doc(firestore, ...colPath, id);
        return {
          get: async () => {
            const s = await getDoc(ref);
            return { exists: s.exists(), data: () => s.data() };
          },
          set: async data => await setDoc(ref, data),
          delete: async () => await deleteDoc(ref)
        };
      }
    };
  }
};

function show() {
  const q = $("q").value.toLowerCase();
  const list = items.filter(i => (cat === "All" || i.cat === cat) && (i.name + " " + i.seller).toLowerCase().includes(q));
  $("grid").replaceChildren(...list.map(i => {
    const card = el("article", "item"), pic = el("div", "pic"), info = el("div", "info");
    if (String(i.photo).startsWith("data:image/")) { const m = el("img"); m.src = i.photo; m.alt = i.name; m.tabIndex = 0; pic.append(m);
      m.onclick = () => { $("bigimg").src = i.photo; $("bigimg").alt = i.name; $("viewer").showModal(); };
      m.onkeydown = e => { if (e.key === "Enter") m.click(); }; } else pic.textContent = icons[i.cat] || "🛍️";
    const btn = el("button", "btn", "Buy");
    btn.onclick = () => { picked = i; $("order").reset(); $("omsg").textContent = ""; $("what").textContent = i.name + ", ₱" + i.price; $("buy").showModal(); };
    const n = comments.filter(c => c.pid === i.id).length;
    const cbtn = el("button", "btn alt", n ? `Comments (${n})` : "Comment");
    cbtn.onclick = () => { cpid = i.id; $("cform").reset(); setReply(); $("cmsg").textContent = ""; $("ctitle").textContent = "Comments on " + i.name; showComments(); $("cbox").showModal(); };
    info.append(el("h3", "", i.name), el("p", "", i.seller), ...(i.phone ? [el("p", "", "Contact: " + i.phone)] : []), el("span", "price", "₱" + i.price), btn, cbtn);
    card.append(pic, info);
    if (me && i.uid === me) {
      btn.textContent = "Edit";
      btn.onclick = () => {
        editing = i; const f = $("epform"); f.reset(); $("epmsg").textContent = "";
        for (const k of ["name", "seller", "price", "phone", "cat"]) f.elements[k].value = i[k] || "";
        if (!f.elements.cat.value) f.elements.cat.value = "Food";
        $("editp").showModal();
      };
      const rm = el("button", "btn alt", "Remove");
      rm.onclick = async () => {
        if (rm.textContent === "Remove") { rm.textContent = "Tap again to remove"; return; }
        try { await db.collection("products").doc(i.id).delete(); } catch { rm.textContent = "Couldn’t remove"; }
      };
      info.append(rm);
    }
    return card;
  }));
  if (!list.length) $("grid").append(el("p", "", !ready ? "Loading products…" : items.length ? "No products found." : "No products yet. Tap “Upload your product” to add the first one."));
}

["All", ...Object.keys(icons)].forEach(c => {
  const b = el("button", "", c); b.type = "button"; b.setAttribute("aria-pressed", c === cat);
  b.onclick = () => { cat = c; [...$("chips").children].forEach(x => x.setAttribute("aria-pressed", x === b)); show(); };
  $("chips").append(b);
});
$("q").oninput = show;
$("viewer").onclick = () => $("viewer").close();
$("close").onclick = () => $("buy").close();

async function shrink(file) {
  const img = await createImageBitmap(file), k = Math.min(1, 800 / img.width, 800 / img.height), c = el("canvas");
  c.width = img.width * k; c.height = img.height * k; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", .7);
}

const save = (col, data) => db.collection(col).doc(Date.now() + "-" + Math.random().toString(36).slice(2, 7)).set(data);

$("add").elements.photo.onchange = e => {
  const file = e.target.files[0], img = $("preview");
  if (img.src) URL.revokeObjectURL(img.src);
  img.hidden = !file; if (file) img.src = URL.createObjectURL(file); else img.removeAttribute("src");
};
$("add").addEventListener("reset", () => { $("preview").hidden = true; $("preview").removeAttribute("src"); });
$("epclose").onclick = () => $("editp").close();

$("epform").onsubmit = async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  try {
    const { id, ...old } = editing, file = f.elements.photo.files[0];
    d.photo = file ? await shrink(file) : old.photo || ""; d.price = Number(d.price);
    await db.collection("products").doc(id).set({ ...old, ...d }); $("editp").close();
  } catch { $("epmsg").textContent = "Couldn’t save. Try again."; }
};

$("add").onsubmit = async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  if (!me) { $("msg").textContent = "Please log in first."; return; }
  try {
    d.photo = f.photo.files[0] ? await shrink(f.photo.files[0]) : ""; d.price = Number(d.price);
    d.uid = me;
    await save("products", d); f.reset(); location.hash = "shop";
  } catch { $("msg").textContent = "Couldn’t post. Check the photo and your access, then try again."; }
};

$("order").onsubmit = async e => {
  e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
  if (!me) { $("omsg").textContent = "Please log in first."; return; }
  try {
    const ref = db.collection("orders").doc(me);
    const old = await ref.get(), list = old.exists ? [...old.data().list] : [];
    list.push({ ...d, product: picked.name, seller: picked.seller, price: picked.price, sellerId: picked.uid || "" });
    await ref.set({ list }); $("omsg").textContent = "Order placed.";
  } catch { $("omsg").textContent = "Couldn’t place the order. Try again."; }
};

$("upload").onclick = () => { $("msg").textContent = ""; location.hash = "upload-product"; };
let comments = [], cpid, me = null;
let devs = [], parent = "";

function setReply(c) {
  parent = c ? c.id : ""; $("replying").textContent = c ? "Replying to " + c.name : ""; $("noreply").hidden = !c;
}
function row(c) {
  const li = el("li");
  li.append(el("b", "", c.name + ": "), c.text); return li;
}
function showComments() {
  const list = comments.filter(c => c.pid === cpid), all = [...list, ...devs.filter(c => c.pid === cpid)].sort((x, y) => x.id.localeCompare(y.id));
  $("clist").replaceChildren(...list.filter(c => !c.parent).map(c => {
    const li = row(c), btn = el("button", "reply", "Reply"), sub = el("ul");
    btn.type = "button"; btn.onclick = () => { setReply(c); $("cform").elements.text.focus(); };
    sub.append(...all.filter(r => r.parent === c.id).map(row));
    li.append(" ", btn, sub); return li;
  }));
  if (!list.length) $("clist").append(el("li", "", "No comments yet."));
}
$("noreply").onclick = () => setReply();
$("cclose").onclick = () => $("cbox").close();

$("cform").onsubmit = async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  try {
    const data = { ...d, pid: cpid, parent };
    await save("comments", data);
    f.reset(); setReply(); $("cmsg").textContent = "Posted.";
  } catch { $("cmsg").textContent = "Couldn’t post the comment. Try again."; }
};

const say = t => $("lmsg").textContent = t;
$("menu").onclick = e => { if (e.target.closest("div>*")) { $("menu").open = false; say(""); } };

$("morders").addEventListener("click", async () => {
  const lines = t => $("mylist").replaceChildren(...t.map(x => el("li", "", x)));
  lines(["Loading…"]); $("my").showModal();
  if (!me) { lines(["Please log in to view your orders."]); return; }
  try {
    const s = await db.collection("orders").doc(me).get(), list = s.exists ? s.data().list : [];
    lines(list.length ? list.map(o => `${o.qty} × ${o.product} from ${o.seller}, ₱${(o.qty * o.price).toFixed(2)}`) : ["You haven’t ordered anything yet."]);
  } catch { lines(["Couldn’t load your orders. Try again."]); }
});

$("mproducts").addEventListener("click", () => {
  if (location.hash === "#shop") $("shop").scrollIntoView(); else location.hash = "shop";
});

function fill(p) {
  $("pname").textContent = p.name || "My profile"; $("pphone").textContent = p.phone || "No contact number yet";
  const initial = (p.name || "?").trim().charAt(0).toUpperCase();
  $("avatar").textContent = $("profile").textContent = initial;
  for (const [form, field, value] of [["pform", "name", p.name], ["pform", "phone", p.phone], ["add", "seller", p.name], ["add", "phone", p.phone], ["order", "buyer", p.name], ["order", "contact", p.phone], ["cform", "name", p.name]]) $(form).elements[field].defaultValue = value || "";
}

addEventListener("click", e => {
  if (authReady && !me && e.target.closest("#upload,#profile,.item button")) {
    e.stopPropagation();
    location.href = "login.html";
  }
}, true);

let authReady = false, stopOrders;
function watchOrders() {
  return db.collection("orders").onSnapshot(s => {
    allOrders = s.docs.flatMap(x => (x.data().list || []).map((o, n) => ({ ...o, bid: x.id, n })));
    if (location.hash === "#my-profile") route();
  }, e => console.error("orders:", e));
}
onAuthStateChanged(fbAuth, async user => {
  authReady = true;
  if (stopOrders) { stopOrders(); stopOrders = null; }
  allOrders = [];
  // Unverified accounts are treated as logged out
  if (!user || !user.emailVerified) {
    me = null;
    $("login").hidden = false;
    $("logout").hidden = true;
    show();
    return;
  }
  me = user.uid;
  $("logout").hidden = false;
  $("login").hidden = true;
  fill({ name: user.displayName || user.email.split("@")[0] });
  stopOrders = watchOrders();
  try { const saved = await profileDoc().get(); if (saved.exists) fill(saved.data()); } catch (e) { console.error("profile:", e); }
  $("pemail").textContent = user.email;
  show();
  route();
});
let allOrders = [];
function ask() {
  const d = $("sure"); d.returnValue = ""; d.showModal();
  return new Promise(res => d.addEventListener("close", () => res(d.returnValue === "yes"), { once: true }));
}
function myOrders(list) {
  $("porders").replaceChildren(...list.map((o, n) => {
    const li = el("li", "", `${o.qty} × ${o.product} from ${o.seller} `);
    for (const label of ["Received", "Cancel"]) {
      const btn = el("button", "btn", label); btn.type = "button";
      btn.onclick = async () => {
        if (!await ask()) return;
        li.querySelectorAll("button").forEach(b => b.disabled = true);
        try {
          const ref = db.collection("orders").doc(me), d = await ref.get(), left = d.data().list.filter((x, i) => i !== n);
          await ref.set({ list: left }); myOrders(left);
        } catch { li.querySelectorAll("button").forEach(b => b.disabled = false); btn.textContent = "Try again"; }
      };
      li.append(btn, " ");
    }
    return li;
  }));
  if (!list.length) $("porders").append(el("li", "", "No orders yet."));
}
function buyers() {
  const list = allOrders.filter(o => me && o.sellerId === me);
  $("pbuyers").replaceChildren(...list.map(o => {
    const li = el("li", "", `${o.buyer} (${o.contact}) ordered ${o.qty} × ${o.product} `), btn = el("button", "btn", "Done");
    btn.type = "button";
    btn.onclick = async () => {
      if (!await ask()) return;
      btn.disabled = true;
      try {
        const ref = db.collection("orders").doc(o.bid), d = await ref.get();
        await ref.set({ list: d.data().list.filter((x, n) => n !== o.n) });
      } catch { btn.disabled = false; btn.textContent = "Try again"; }
    };
    li.append(btn); return li;
  }));
  if (!list.length) $("pbuyers").append(el("li", "", "No one has ordered yet."));
}
const profileDoc = () => db.collection("users").doc(me);
const rows = (id, list, empty) => $(id).replaceChildren(...(list.length ? list : [empty]).map(t => el("li", "", t)));
async function route() {
  const on = location.hash === "#my-profile";
  document.body.classList.toggle("profiling", on); $("pview").hidden = !on;
  const up = location.hash === "#upload-product";
  document.body.classList.toggle("uploading", up); $("sell").hidden = !up;
  if (up) { scrollTo(0, 0); return; }
  if (!on) { const t = location.hash && $(location.hash.slice(1)); if (t) t.scrollIntoView(); return; }
  scrollTo(0, 0); $("pmsg").textContent = "";
  buyers();
  rows("pproducts", items.filter(i => me && i.uid === me).map(i => i.name + ", ₱" + i.price), "No products yet.");
  if (!me) { rows("porders", [], "Your profile isn’t available in this view."); return; }
  try {
    const p = await profileDoc().get(); if (p.exists) fill(p.data());
    const o = await db.collection("orders").doc(me).get();
    myOrders(o.exists ? o.data().list : []);
  } catch { rows("porders", [], "Couldn’t load your profile."); }
}
addEventListener("hashchange", route);
$("editbtn").onclick = () => { $("pform").reset(); $("pmsg").textContent = ""; $("edit").showModal(); };
$("editclose").onclick = () => $("edit").close();
$("profile").onclick = () => { location.hash = "my-profile"; };
$("pform").onsubmit = async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  if (!me) { $("pmsg").textContent = "Please log in first."; return; }
  try { await profileDoc().set({ ...d, email: fbAuth.currentUser.email }); fill(d); $("edit").close(); } catch { $("pmsg").textContent = "Couldn’t save. Try again."; }
};
$("logout").onclick = async () => {
  try { await signOut(fbAuth); location.replace("login.html"); } catch { say("Couldn’t log out."); }
};
$("mreceived").addEventListener("click", () => {
  const list = allOrders.filter(o => me && o.sellerId === me);
  $("olist").replaceChildren(...(list.length ? list.map(o => `${o.qty} × ${o.product} for ${o.buyer} (${o.contact}), ₱${(o.qty * o.price).toFixed(2)}`) : ["No one has ordered yet."]).map(t => el("li", "", t)));
  $("received").showModal();
});
show();
db.collection("products").onSnapshot(s => { ready = true; items = s.docs.map(x => ({ ...x.data(), id: x.id })); show(); }, () => { ready = true; show(); });
db.collection("comments").onSnapshot(s => { comments = s.docs.map(x => ({ ...x.data(), id: x.id, dev: false })); show(); showComments(); }, () => {});
db.collection("devreplies").onSnapshot(s => { devs = s.docs.map(x => ({ ...x.data(), id: x.id, dev: true })); showComments(); }, () => {});
route();