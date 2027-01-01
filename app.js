import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, setDoc, deleteDoc, onSnapshot, query, where } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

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
const icons = { Food: "🍱", "School supplies": "✏️", Others: "📦" };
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

let myPhoto = "", isAdmin = false;
for (const id of ["add", "epform"]) {
  const label = el("label", "", "Description (optional: flavor, size, pickup place)"), box = el("textarea");
  box.name = "desc"; box.rows = 3; box.maxLength = 300; label.append(box);
  $(id).elements.price.closest("label").before(label);
}
const details = el("dialog"); document.body.append(details);

function buy(i) {
  picked = i; $("order").reset(); $("omsg").textContent = ""; $("what").textContent = i.name + ", ₱" + i.price; $("buy").showModal();
}
function sellerLine(i) {
  const p = el("p", "seller");
  if (String(i.sellerPhoto).startsWith("data:image/")) { const m = el("img", "face"); m.src = i.sellerPhoto; m.alt = ""; p.append(m); }
  else p.append(el("span", "face", String(i.seller || "?").charAt(0).toUpperCase()));
  p.append(el("span", "", i.seller)); return p;
}
function openDetails(i) {
  const parts = [];
  if (photosOf(i).length) parts.push(gallery(i));
  parts.push(el("h3", "", i.name), el("span", "price", "₱" + i.price), sellerLine(i), el("p", "desc", i.desc || "No description yet."));
  if (i.phone) parts.push(el("p", "", "Contact: " + i.phone));
  if (!me || i.uid !== me) {
    const b = el("button", "btn", "Buy"); b.type = "button";
    b.onclick = () => { details.close(); if (authReady && !me) location.href = "login.html"; else buy(i); };
    parts.push(b);
  }
  if (i.uid && i.uid !== me) {
    const c = el("button", "btn", "💬 Chat with seller"); c.type = "button"; c.style.marginTop = "8px";
    c.onclick = () => { details.close(); window.openChat?.(i.uid, i.seller); };
    parts.push(c);
  }
  const x = el("button", "", "Close"); x.type = "button"; x.onclick = () => details.close();
  details.replaceChildren(...parts, x); details.showModal();
}

// Arranges a product card: seller and menu on top, then photo, name, description, contacts, buttons
function layout(card, i, info, btn, cbtn) {
  const pic = card.querySelector(".pic"), head = el("div", "head");
  head.append(info.querySelector(".seller"));
  // Everything except Buy/Edit and Comment goes in the ⋯ menu
  const extra = [...info.querySelectorAll(":scope > .btn")].filter(b => b !== btn && b !== cbtn);
  if (extra.length) {
    const dots = el("details", "dots"), sum = el("summary", "", "⋯"), box = el("div");
    sum.setAttribute("aria-label", "More options");
    for (const b of extra) if (b.textContent.startsWith("Remove")) b.classList.add("danger");
    box.append(...extra); dots.append(sum, box); head.append(dots);
  }
  info.querySelector(".status")?.classList.add("sold");
  const sold = info.querySelector(".sold"), price = info.querySelector(".price");
  if (sold) pic.append(sold);
  pic.append(price);
  // Set here too, so the photo stays in its box even if an old style.css is cached
  Object.assign(pic.style, { display: "block", position: "relative", height: "var(--shot, 240px)", overflow: "hidden" });
  const shot = pic.querySelector("img");
  if (shot) Object.assign(shot.style, { display: "block", width: "100%", height: "100%", objectFit: "cover" });
  info.querySelectorAll(":scope > p").forEach(p => p.remove());
  if (i.desc) info.querySelector("h3").after(el("p", "cdesc", i.desc));
  const tags = el("div", "contacts");
  if (i.phone) tags.append(el("span", "", "📞 " + i.phone));
  const acts = el("div", "acts"); acts.append(btn);
  // Chat seller and Comment share one row; you can't chat with yourself on your own post
  const pair = el("div"); pair.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;width:100%";
  if (i.uid && i.uid !== me) {
    const chat = el("button", "btn alt", "Chat seller"); chat.type = "button";
    chat.onclick = () => window.openChat?.(i.uid, i.seller);
    pair.append(chat);
  }
  pair.append(cbtn);
  for (const b of pair.children) b.style.cssText = "flex:1 1 110px;width:auto;margin:0";
  acts.append(pair);
  info.append(tags, acts);
  card.prepend(head);
}

// Shown when a product has no photo
const noPhoto = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240"><rect width="320" height="240" fill="#1d2740"/><g fill="none" stroke="#a7b5d3" stroke-width="6" stroke-linejoin="round"><rect x="115" y="70" width="90" height="70" rx="8"/><path d="m122 132 26-28 18 18 14-12 20 22"/></g><circle cx="180" cy="90" r="7" fill="#a7b5d3"/><text x="160" y="175" fill="#a7b5d3" font-family="sans-serif" font-size="18" text-anchor="middle">No photo</text></svg>');

function show() {
  const q = $("q").value.toLowerCase();
  const list = items.filter(i => (cat === "All" || i.cat === cat) && (i.name + " " + i.seller).toLowerCase().includes(q));
  $("grid").replaceChildren(...list.map(i => {
    const card = el("article", "item"), pic = el("div", "pic"), info = el("div", "info");
    if (String(i.photo).startsWith("data:image/")) { const m = el("img"); m.src = i.photo; m.alt = i.name; m.style.cursor = "pointer"; pic.append(m); }
    else { const m = el("img"); m.src = noPhoto; m.alt = "No photo"; pic.append(m); }
    if (photosOf(i).length > 1) {
      const count = el("span", "", "▣ " + photosOf(i).length);
      count.style.cssText = "position:absolute;right:8px;top:8px;z-index:1;padding:2px 8px;border-radius:99px;background:#000a;color:#fff;font-size:.75rem";
      pic.style.position = "relative"; pic.append(count);
    }
    // Tapping anywhere on the card, except its buttons, opens the preview
    card.style.cursor = "pointer";
    card.onclick = e => { if (!e.target.closest(".btn, .dots")) openDetails(i); };
    const btn = el("button", "btn", "Buy");
    btn.onclick = () => buy(i);
    const title = el("h3"), more = el("button", "more", i.name); more.type = "button"; title.append(more);
    const n = comments.filter(c => c.pid === i.id).length;
    const cbtn = el("button", "btn alt", n ? `Comments (${n})` : "Comment");
    cbtn.onclick = () => { cpid = i.id; $("cform").reset(); setReply(); $("cmsg").textContent = ""; $("ctitle").textContent = "Comments on " + i.name; showComments(); $("cbox").showModal(); };
    info.append(title, sellerLine(i), ...(i.phone ? [el("p", "", "Contact: " + i.phone)] : []), el("span", "price", "₱" + i.price), btn, cbtn);
    card.append(pic, info);
    const own = me && i.uid === me;
    if (own) {
      btn.textContent = "Edit";
      btn.onclick = () => {
        editing = i; const f = $("epform"); f.reset(); $("epmsg").textContent = "";
        for (const k of ["name", "seller", "price", "phone", "cat", "desc"]) f.elements[k].value = i[k] || "";
        if (!f.elements.cat.value) f.elements.cat.value = "Food";
        $("editp").showModal();
      };
    }
    // Owners can remove their own posts; admins can remove any post
    if (own || (me && isAdmin)) {
      const rm = el("button", "btn alt", own ? "Remove" : "Remove (admin)");
      rm.onclick = async () => {
        if (!await ask()) return;
        try { await db.collection("products").doc(i.id).delete(); } catch { rm.textContent = "Couldn’t remove"; }
      };
      info.append(rm);
    }
    window.decorate?.(card, i, info);
    layout(card, i, info, btn, cbtn);
    return card;
  }));
  if (!list.length) $("grid").append(el("p", "", !ready ? "Loading products…" : items.length ? "No products found." : "No products yet. Tap “+ Sell” to add the first one."));
}

["All", ...Object.keys(icons)].forEach(c => {
  const b = el("button", "", c); b.type = "button"; b.setAttribute("aria-pressed", c === cat);
  b.onclick = () => { cat = c; [...$("chips").children].forEach(x => x.setAttribute("aria-pressed", x === b)); show(); };
  $("chips").append(b);
});
$("q").oninput = show;
$("viewer").onclick = () => $("viewer").close();
$("close").onclick = () => $("buy").close();

async function shrink(file, size = 800, quality = .7) {
  const img = await createImageBitmap(file), k = Math.min(1, size / img.width, size / img.height), c = el("canvas");
  c.width = img.width * k; c.height = img.height * k; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", quality);
}
const MAX_PHOTOS = 5;
// All photos live inside the product record, which must stay under 1 MB
async function shrinkAll(files) {
  const picked = [...files].slice(0, MAX_PHOTOS);
  let out = await Promise.all(picked.map(f => shrink(f)));
  for (const size of [600, 450]) if (out.join("").length > 850000) out = await Promise.all(picked.map(f => shrink(f, size, .6)));
  return out;
}
const photosOf = i => (Array.isArray(i.photos) && i.photos.length ? i.photos : [i.photo]).filter(p => String(p).startsWith("data:image/"));
// Swipeable photos with dots; tap a photo to enlarge it
function gallery(i) {
  const list = photosOf(i), wrap = el("div"), strip = el("div"), dots = el("div");
  strip.style.cssText = "display:flex;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none";
  list.forEach((src, n) => {
    const m = el("img", "shot"); m.src = src; m.alt = `${i.name}, photo ${n + 1} of ${list.length}`;
    m.style.cssText = "flex:0 0 100%;min-width:0;scroll-snap-align:start;cursor:zoom-in;object-fit:contain";
    m.onclick = () => { $("bigimg").src = src; $("bigimg").alt = i.name; $("viewer").showModal(); };
    strip.append(m);
  });
  wrap.append(strip);
  if (list.length > 1) {
    dots.style.cssText = "text-align:center;letter-spacing:4px;color:var(--link)";
    const mark = n => dots.textContent = list.map((_, k) => k === n ? "●" : "○").join("");
    strip.onscroll = () => mark(Math.round(strip.scrollLeft / strip.clientWidth));
    mark(0); wrap.append(dots);
  }
  return wrap;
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
    // New photos replace the old set; none picked keeps them
    d.photos = file ? await shrinkAll(f.elements.photo.files) : photosOf(old);
    d.photo = d.photos[0] || ""; d.price = Number(d.price);
    await db.collection("products").doc(id).set({ ...old, ...d }); $("editp").close();
  } catch { $("epmsg").textContent = "Couldn’t save. Try again."; }
};

$("add").onsubmit = async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  if (!me) { $("msg").textContent = "Please log in first."; return; }
  try {
    d.photos = await shrinkAll(f.photo.files);
    d.photo = d.photos[0] || ""; d.price = Number(d.price);
    d.uid = me; d.sellerPhoto = myPhoto;
    await save("products", d); f.reset(); location.hash = "shop";
  } catch { $("msg").textContent = "Couldn’t post. Check the photo and your access, then try again."; }
};

$("order").onsubmit = async e => {
  e.preventDefault(); const d = Object.fromEntries(new FormData(e.target));
  if (!me) { $("omsg").textContent = "Please log in first."; return; }
  if (mine.some(o => o.productId === picked.id && o.status !== "Completed")) { $("omsg").textContent = "You already ordered this. Check Orders."; return; }
  try {
    await save("orders", { ...d, buyerId: me, sellerId: picked.uid || "", productId: picked.id, product: picked.name, seller: picked.seller, price: picked.price, status: "Pending" });
    $("buy").close(); alert("Order placed. You can see it under Orders.");
  } catch { $("omsg").textContent = "Couldn’t place the order. Try again."; }
};

$("upload").onclick = () => { $("msg").textContent = ""; location.hash = "upload-product"; };
let comments = [], cpid, me = null;
let devs = [], parent = "";

let replyUid = "";
function setReply(c) {
  replyUid = c?.uid || "";
  parent = c ? c.parent || c.id : "";
  $("replying").textContent = c ? "Replying to " + c.name : "";
  $("noreply").hidden = !c;
  tags.hidden = true;
  const name = $("cform").elements.name;
  name.closest("label").hidden = !!(me && name.value);
}
const thread = () => [...comments, ...devs].filter(c => c.pid === cpid).sort((x, y) => x.id.localeCompare(y.id));
const names = () => [...new Set([items.find(i => i.id === cpid)?.seller, ...thread().map(c => c.name)].filter(Boolean))];

function ago(id) {
  const m = Math.floor((Date.now() - parseInt(id)) / 60000);
  if (isNaN(m)) return "";
  return m < 1 ? "Just now" : m < 60 ? m + "m" : m < 1440 ? Math.floor(m / 60) + "h" : Math.floor(m / 1440) + "d";
}
// Highlights @Name mentions
function richText(text) {
  const p = el("span", "ctext");
  const known = names().sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!known.length) { p.textContent = text; return p; }
  String(text).split(new RegExp("(@(?:" + known.join("|") + "))")).forEach((part, n) => p.append(n % 2 ? el("span", "mention", part) : part));
  return p;
}
function row(c) {
  const li = el("li"), line = el("div", "cline"), body = el("div", "cbody"), bubble = el("div", "bubble"), meta = el("div", "cmeta");
  let face;
  if (String(c.photo).startsWith("data:image/")) { face = el("img", "cface"); face.src = c.photo; face.alt = ""; }
  else face = el("span", "cface", String(c.name || "?").charAt(0).toUpperCase());
  const who = el("b", "", c.name);
  if (c.dev) who.prepend(el("span", "dev", "Dev"));
  bubble.append(who, richText(c.text));
  const btn = el("button", "reply", "Reply"); btn.type = "button";
  btn.onclick = () => {
    setReply(c);
    const box = $("cform").elements.text;
    box.value = "@" + c.name + " "; box.focus();
  };
  meta.append(el("span", "", ago(c.id)), btn);
  const owner = items.find(i => i.id === c.pid)?.uid;
  const parentUid = c.parent && comments.find(x => x.id === c.parent)?.uid;
  if (me && !c.dev && [c.uid, owner, parentUid].includes(me)) {
    const del = el("button", "reply", "Delete"); del.type = "button";
    del.onclick = async () => {
      if (!await ask()) return;
      try {
        // Replies go first, then the comment itself
        for (const r of comments.filter(x => x.parent === c.id)) await db.collection("comments").doc(r.id).delete();
        await db.collection("comments").doc(c.id).delete();
        setReply(); $("cmsg").textContent = "Deleted.";
      } catch { $("cmsg").textContent = "Couldn’t delete the comment."; }
    };
    meta.append(del);
  }
  window.decorateComment?.(meta, c);
  body.append(bubble, meta); line.append(face, body); li.append(line);
  return li;
}
function showComments() {
  const all = thread();
  $("clist").replaceChildren(...all.filter(c => !c.parent).map(c => {
    const li = row(c), sub = el("ul");
    sub.append(...all.filter(r => r.parent === c.id).map(row));
    li.append(sub); return li;
  }));
  if (!all.length) $("clist").append(el("li", "", "No comments yet."));
}

// Type @ to pick someone to mention
const tags = el("div", "tags"); tags.hidden = true;
$("cform").elements.text.closest("label").after(tags);
$("cform").elements.text.addEventListener("input", e => {
  const box = e.target, before = box.value.slice(0, box.selectionStart), m = before.match(/@([^@\n]{0,40})$/);
  const found = m ? names().filter(n => n.toLowerCase().startsWith(m[1].toLowerCase())).slice(0, 5) : [];
  tags.replaceChildren(...found.map(n => {
    const b = el("button", "", "@" + n); b.type = "button";
    b.onclick = () => {
      box.setRangeText("@" + n + " ", m.index, before.length, "end");
      tags.hidden = true; box.focus();
    };
    return b;
  }));
  tags.hidden = !found.length;
});

async function thumb(src) {
  if (!String(src).startsWith("data:image/")) return "";
  const img = new Image(), c = el("canvas");
  img.src = src; await img.decode();
  c.width = c.height = 64; c.getContext("2d").drawImage(img, 0, 0, 64, 64);
  return c.toDataURL("image/jpeg", .8);
}
$("noreply").onclick = () => { setReply(); $("cform").elements.text.value = ""; };
$("cclose").onclick = () => $("cbox").close();

$("cform").onsubmit = async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  try {
    const to = new Map(), product = items.find(i => i.id === cpid);
    // Mentioned people first, so a direct reply replaces the message
    if (product?.uid && d.text.includes("@" + product.seller)) to.set(product.uid, "mentioned you");
    for (const c of thread()) if (c.uid && d.text.includes("@" + c.name)) to.set(c.uid, "mentioned you");
    if (replyUid) to.set(replyUid, "replied to your comment");
    else if (!parent && product?.uid) to.set(product.uid, "commented on your product");
    to.delete(me);
    await save("comments", { ...d, pid: cpid, parent, uid: me, photo: await thumb(myPhoto) });
    for (const [uid, action] of to) {
      save("notifications", { to: uid, from: me, name: d.name, action, pid: cpid, text: d.text.slice(0, 100) }).catch(e => console.error("notify:", e));
    }
    f.reset(); setReply(); $("cmsg").textContent = "Posted.";
  } catch { $("cmsg").textContent = "Couldn’t post the comment. Try again."; }
};

// Notifications for replies, mentions and new comments
let notes = [];
const noteBtn = el("button", "", "🔔 Notifications"); noteBtn.type = "button";
$("morders").before(noteBtn);
const noteBox = el("dialog"); document.body.append(noteBox);

function openComments(pid) {
  const product = items.find(i => i.id === pid);
  if (!product) return;
  cpid = pid; $("cform").reset(); setReply(); $("cmsg").textContent = "";
  $("ctitle").textContent = "Comments on " + product.name; showComments(); $("cbox").showModal();
}
function showNotes() {
  noteBtn.textContent = "🔔 Notifications" + (notes.length ? ` (${notes.length})` : "");
  $("menu").classList.toggle("unread", notes.length > 0);
  const list = el("ul", "notes");
  for (const n of [...notes].sort((a, b) => b.id.localeCompare(a.id))) {
    const li = el("li"), open = el("button", "", `${n.name} ${n.action}: “${n.text}” · ${ago(n.id)}`);
    open.type = "button";
    open.onclick = () => {
      noteBox.close();
      openComments(n.pid);
      db.collection("notifications").doc(n.id).delete().catch(e => console.error("notify:", e));
    };
    li.append(open); list.append(li);
  }
  if (!notes.length) list.append(el("li", "", me ? "No new notifications." : "Please log in to see notifications."));
  const close = el("button", "", "Close"); close.type = "button"; close.onclick = () => noteBox.close();
  noteBox.replaceChildren(el("h3", "", "Notifications"), list, close);
}
noteBtn.onclick = () => { showNotes(); noteBox.showModal(); };
function watchNotes() {
  return onSnapshot(query(collection(firestore, "notifications"), where("to", "==", me)),
    s => { notes = s.docs.map(x => ({ ...x.data(), id: x.id })); showNotes(); }, e => console.error("notifications:", e));
}

const say = t => $("lmsg").textContent = t;
$("menu").onclick = e => { if (e.target.closest("div>*") && !e.target.closest(".sub > summary")) { $("menu").querySelector(".sub").open = false; $("menu").open = false; say(""); } };

function ordersTab(received) {
  $("tbuy").setAttribute("aria-pressed", !received); $("tsell").setAttribute("aria-pressed", received);
  $("mylist").hidden = received; $("olist").hidden = !received;
}
$("tbuy").onclick = () => ordersTab(false);
$("tsell").onclick = () => ordersTab(true);
$("morders").addEventListener("click", () => { showMyList(); showReceived(); ordersTab(false); $("my").showModal(); });

$("mhome").addEventListener("click", () => {
  history.pushState(null, "", location.pathname); route(); scrollTo(0, 0);
});

function fill(p) {
  if (p.photo !== undefined) myPhoto = p.photo;
  $("pname").textContent = p.name || "My profile"; $("pphone").textContent = p.phone || "No contact number yet";
  const initial = (p.name || "?").trim().charAt(0).toUpperCase();
  for (const id of ["avatar", "profile"]) {
    if (String(p.photo).startsWith("data:image/")) {
      const img = el("img", "face"); img.src = p.photo; img.alt = ""; $(id).replaceChildren(img);
    } else $(id).textContent = initial;
  }
  for (const [form, field, value] of [["pform", "name", p.name], ["pform", "phone", p.phone], ["add", "seller", p.name], ["add", "phone", p.phone], ["order", "buyer", p.name], ["order", "contact", p.phone], ["cform", "name", p.name]]) $(form).elements[field].defaultValue = value || "";
}

addEventListener("click", e => {
  if (authReady && !me && e.target.closest("#upload,#profile,.item .btn")) {
    e.stopPropagation();
    location.href = "login.html";
  }
}, true);

let authReady = false, stops = [], mine = [];
// Only asks Firestore for orders where this user is the buyer or the seller
function watch(field, fn) {
  return onSnapshot(query(collection(firestore, "orders"), where(field, "==", me)),
    s => fn(s.docs.map(x => ({ ...x.data(), id: x.id }))), e => console.error("orders:", e));
}
function watchOrders() {
  return [
    watch("buyerId", list => { rawMine = list; refreshOrders(); }),
    watch("sellerId", list => { rawReceived = list; refreshOrders(); })
  ];
}
function showMyList() {
  const t = !me ? ["Please log in to view your orders."]
    : mine.length ? mine.map(o => `${o.qty} × ${o.product} from ${o.seller}, ₱${(o.qty * o.price).toFixed(2)} (${statusOf(o)})`)
    : ["You haven’t ordered anything yet."];
  $("mylist").replaceChildren(...t.map(x => el("li", "", x)));
}
// Cleared completed orders are hidden only from your own view
let rawMine = [], rawReceived = [], cleared = new Set();
function refreshOrders() {
  mine = rawMine.filter(o => !cleared.has(o.id));
  allOrders = rawReceived.filter(o => !cleared.has(o.id));
  showMyList(); showReceived();
  if (location.hash === "#my-profile") { myOrders(); buyers(); }
}
const clearBtn = el("button", "", "🧹 Clear"); clearBtn.type = "button";
$("mylist").before(clearBtn);
clearBtn.onclick = async () => {
  if (!me) return;
  const received = $("mylist").hidden, list = received ? allOrders : mine;
  const done = list.filter(o => o.status === "Completed");
  const pending = received ? [] : list.filter(o => (o.status || "Pending") === "Pending");
  if (!done.length && !pending.length) { alert(received ? "No completed orders to clear." : "Nothing to clear. Orders ready for pickup stay on the list."); return; }
  if (!confirm(received ? `Clear ${done.length} completed order(s) from your list?` : `Cancel ${pending.length} pending order(s) and clear ${done.length} completed order(s)?`)) return;
  clearBtn.disabled = true;
  try {
    await Promise.all(pending.map(o => deleteDoc(doc(firestore, "orders", o.id))));
    if (done.length) {
      const ids = [...cleared, ...done.map(o => o.id)];
      await setDoc(doc(firestore, "users", me), { cleared: ids }, { merge: true });
      cleared = new Set(ids); refreshOrders();
    }
  } catch (e) { alert("Couldn’t clear the orders: " + e.code); }
  clearBtn.disabled = false;
};

// Change password (users and admin)
const passBtn = el("button", "", "🔒 Change password"); passBtn.type = "button"; passBtn.hidden = true;
$("logout").before(passBtn);
const passBox = el("dialog"), passForm = el("form"), passMsg = el("p");
passMsg.setAttribute("role", "status");
const passInput = (text, name, auto) => {
  const label = el("label", "", text), input = el("input");
  input.type = "password"; input.name = name; input.required = true; input.autocomplete = auto;
  if (name !== "current") input.minLength = 8;
  label.append(input); return label;
};
const passSave = el("button", "btn", "Save new password"), passClose = el("button", "", "Close");
passClose.type = "button"; passClose.onclick = () => passBox.close();
passForm.append(el("h3", "", "Change password"), passInput("Current password", "current", "current-password"), passInput("New password (at least 8 characters)", "next", "new-password"), passInput("Confirm new password", "confirm", "new-password"), passSave, passClose, passMsg);
passBox.append(passForm); document.body.append(passBox);
passBtn.onclick = () => { passForm.reset(); passMsg.textContent = ""; passBox.showModal(); };
passForm.onsubmit = async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(passForm)), user = fbAuth.currentUser;
  if (d.next !== d.confirm) { passMsg.textContent = "New passwords don’t match."; return; }
  passSave.disabled = true; passMsg.textContent = "Please wait…";
  try {
    await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, d.current));
    await updatePassword(user, d.next);
    passForm.reset(); passMsg.textContent = "Password changed.";
  } catch (err) {
    passMsg.textContent = { "auth/invalid-credential": "Current password is wrong.", "auth/wrong-password": "Current password is wrong.", "auth/weak-password": "Choose a stronger password.", "auth/too-many-requests": "Too many tries. Wait a few minutes." }[err.code] || "Couldn’t change the password. Try again.";
  }
  passSave.disabled = false;
};

onAuthStateChanged(fbAuth, async user => {
  authReady = true;
  stops.forEach(stop => stop()); stops = [];
  allOrders = []; mine = []; myPhoto = ""; isAdmin = false; notes = [];
  rawMine = []; rawReceived = []; cleared = new Set();
  passBtn.hidden = !user?.emailVerified;
  me = user?.emailVerified ? user.uid : null;
  showNotes();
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
  stops = [...watchOrders(), watchNotes()];
  try { const saved = await profileDoc().get(); if (saved.exists) { fill(saved.data()); cleared = new Set(saved.data().cleared || []); refreshOrders(); } } catch (e) { console.error("profile:", e); }
  try { isAdmin = (await getDoc(doc(firestore, "admins", user.uid))).exists(); } catch (e) { console.error("admin:", e); }
  $("pemail").textContent = user.email;
  show();
  route();
});
let allOrders = [];
function ask() {
  const d = $("sure"); d.returnValue = ""; d.showModal();
  return new Promise(res => d.addEventListener("close", () => res(d.returnValue === "yes"), { once: true }));
}
const statusText = { Pending: "Pending", Ready: "Ready for pickup", Completed: "Completed" };
const statusOf = o => statusText[o.status] || "Pending";
// "Today", "Yesterday" or the date, read from the time at the start of the order id
function orderDay(id) {
  const t = parseInt(id); if (isNaN(t)) return "";
  const day = d => new Date(d).setHours(0, 0, 0, 0), ago = Math.round((day(Date.now()) - day(t)) / 864e5);
  return ago === 0 ? "Today" : ago === 1 ? "Yesterday" : new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
function orderRow(o, title, sub, actions, toSeller) {
  const li = el("li", "order"), top = el("div", "otop"), body = el("div", "obody"), what = el("div"), acts = el("div", "oacts"), foot = el("div", "ofoot");
  const num = String(parseInt(o.id) || "").slice(-5) || String(o.id).slice(0, 5);
  top.append(el("span", "", ["Order #" + num, orderDay(o.id)].filter(Boolean).join(" · ")), el("b", "status " + (o.status || "Pending"), statusOf(o)));
  what.append(el("b", "", title), el("span", "", sub));
  body.append(what, acts);
  for (const [label, status] of actions) {
    const btn = el("button", status ? "btn" : "outline", label); btn.type = "button";
    btn.onclick = async () => {
      if (!await ask()) return;
      btn.disabled = true;
      const ref = doc(firestore, "orders", o.id);
      try { if (status) await setDoc(ref, { status }, { merge: true }); else await deleteDoc(ref); }
      catch (e) { btn.disabled = false; alert("Couldn’t update the order: " + e.code); }
    };
    acts.append(btn);
  }
  const otherId = toSeller ? o.sellerId : o.buyerId;
  if (otherId) {
    const chat = el("button", "btn", "💬 Chat"); chat.type = "button";
    chat.onclick = () => window.openChat?.(otherId, toSeller ? o.seller : o.buyer);
    foot.append(chat);
  }
  li.append(top, body);
  if (foot.children.length) li.append(foot);
  return li;
}
function myOrders() {
  $("porders").replaceChildren(...mine.map(o => orderRow(o, `${o.qty} × ${o.product}`, `From ${o.seller}`,
    o.status === "Completed" ? [] : o.status === "Ready" ? [["Received", "Completed"], ["Cancel"]] : [["Cancel"]], true)));
  if (!mine.length) $("porders").append(el("li", "", "No orders yet."));
}
function buyers() {
  $("pbuyers").replaceChildren(...allOrders.map(o => orderRow(o, `${o.qty} × ${o.product}`, `${o.buyer} (${o.contact})`,
    o.status === "Completed" ? [] : o.status === "Ready" ? [["Mark completed", "Completed"], ["Decline"]] : [["Mark ready", "Ready"], ["Decline"]])));
  if (!allOrders.length) {
    const li = el("li", "empty"), icon = el("span", "bag");
    li.append(icon, el("b", "", "No one has ordered yet."), el("span", "", "Orders for your products will show here."));
    $("pbuyers").append(li);
  }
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
  const own = items.filter(i => me && i.uid === me);
  $("pproducts").replaceChildren(...own.map(i => {
    const li = el("li", "mine"), img = el("img"), text = el("div");
    img.src = String(i.photo).startsWith("data:image/") ? i.photo : noPhoto; img.alt = "";
    text.append(el("b", "", i.name), el("span", "", "₱" + i.price), el("span", i.sold ? "off" : "on", i.sold ? "Sold out" : "Active"));
    li.append(img, text); return li;
  }));
  if (!own.length) $("pproducts").append(el("li", "", "No products yet."));
  if (!own.length) {
    const b = el("button", "btn", "Upload your first product"); b.type = "button"; b.onclick = () => $("upload").click();
    $("pproducts").append(b);
  }
  if (!me) { rows("porders", [], "Your profile isn’t available in this view."); return; }
  try {
    const p = await profileDoc().get(); if (p.exists) fill(p.data());
    myOrders();
  } catch { rows("porders", [], "Couldn’t load your profile."); }
}
addEventListener("hashchange", route);
// Adds the photo picker to the Edit profile form
const photoLabel = el("label", "", "Profile photo (optional)"), photoInput = el("input");
photoInput.type = "file"; photoInput.accept = "image/*"; photoInput.name = "photo";
photoLabel.append(photoInput); $("pform").prepend(photoLabel);

// Drag to position the profile photo, slide to zoom
const crop = el("canvas"), zoom = el("input");
crop.width = crop.height = 256;
crop.style.cssText = "width:220px;height:220px;margin:auto;border-radius:50%;touch-action:none;cursor:move";
zoom.type = "range"; zoom.min = 1; zoom.max = 3; zoom.step = .01;
zoom.setAttribute("aria-label", "Zoom photo");
crop.hidden = zoom.hidden = true;
photoLabel.after(crop, zoom);
let pic, px, py, z, last;

function draw() {
  const s = 256 / Math.min(pic.width, pic.height) * z, w = pic.width * s, h = pic.height * s;
  px = Math.min(0, Math.max(256 - w, px));
  py = Math.min(0, Math.max(256 - h, py));
  crop.getContext("2d").drawImage(pic, px, py, w, h);
}
function clearCrop() { pic = last = null; crop.hidden = zoom.hidden = true; }

photoInput.onchange = async () => {
  clearCrop();
  const file = photoInput.files[0];
  if (!file) return;
  try { pic = await createImageBitmap(file); }
  catch { $("pmsg").textContent = "Couldn’t open that photo."; return; }
  zoom.value = z = 1;
  const s = 256 / Math.min(pic.width, pic.height);
  px = (256 - pic.width * s) / 2; py = (256 - pic.height * s) / 2;
  crop.hidden = zoom.hidden = false;
  draw();
};
zoom.oninput = () => {
  const r = zoom.value / z; z = Number(zoom.value);
  px = 128 - (128 - px) * r; py = 128 - (128 - py) * r;
  draw();
};
crop.onpointerdown = e => { last = e; crop.setPointerCapture(e.pointerId); };
crop.onpointermove = e => {
  if (!last) return;
  const k = 256 / crop.clientWidth;
  px += (e.clientX - last.clientX) * k; py += (e.clientY - last.clientY) * k;
  last = e; draw();
};
crop.onpointerup = crop.onpointercancel = () => last = null;
$("pform").addEventListener("reset", clearCrop);

$("editbtn").onclick = () => { $("pform").reset(); $("pmsg").textContent = ""; $("edit").showModal(); };
$("editclose").onclick = () => $("edit").close();
$("profile").onclick = () => { location.hash = "my-profile"; };
$("pform").onsubmit = async e => {
  e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f));
  if (!me) { $("pmsg").textContent = "Please log in first."; return; }
  try {
    const old = await profileDoc().get();
    // Keep the current photo unless a new one was picked
    d.photo = pic ? crop.toDataURL("image/jpeg", .8) : (old.exists && old.data().photo) || "";
    await profileDoc().set({ ...(old.exists ? old.data() : {}), ...d, email: fbAuth.currentUser.email }); fill(d);
    // Show the new photo on products already posted
    await Promise.all(items.filter(i => i.uid === me).map(({ id, ...p }) => db.collection("products").doc(id).set({ ...p, sellerPhoto: d.photo })));
    $("edit").close();
  } catch { $("pmsg").textContent = "Couldn’t save. Try again."; }
};
$("logout").onclick = async () => {
  try { await signOut(fbAuth); location.replace("login.html"); } catch { say("Couldn’t log out."); }
};
function showReceived() {
  const t = !me ? ["Please log in to view your orders."]
    : allOrders.length ? allOrders.map(o => `${o.qty} × ${o.product} for ${o.buyer} (${o.contact}), ₱${(o.qty * o.price).toFixed(2)} (${statusOf(o)})`)
    : ["No one has ordered yet."];
  $("olist").replaceChildren(...t.map(x => el("li", "", x)));
}
show();
db.collection("products").onSnapshot(s => { ready = true; items = s.docs.map(x => ({ ...x.data(), id: x.id })); show(); }, () => { ready = true; show(); });
db.collection("comments").onSnapshot(s => { comments = s.docs.map(x => ({ ...x.data(), id: x.id, dev: false })); show(); showComments(); }, () => {});
db.collection("devreplies").onSnapshot(s => { devs = s.docs.map(x => ({ ...x.data(), id: x.id, dev: true })); showComments(); }, () => {});
route();
// Extra features (report, admin, sorting)
import("./extras.js");
// Buyer and seller chat
import("./chat.js");
// Phone fields: numbers only, up to 12 digits (cleaned first, then cut, so pasted spaces don't drop digits)
document.addEventListener("input", e => {
  if (!e.target.matches?.("input[data-digits]")) return;
  const digits = e.target.value.replace(/\D/g, "").slice(0, 12);
  if (digits !== e.target.value) e.target.value = digits;
});

// Says how many photos were picked, under the cover preview
const photoNote = el("small");
photoNote.setAttribute("role", "status");
$("preview").after(photoNote);
$("add").addEventListener("change", e => {
  if (e.target.name !== "photo") return;
  const n = e.target.files.length;
  photoNote.textContent = n > MAX_PHOTOS ? `You picked ${n}. Only the first ${MAX_PHOTOS} will be posted.` : n > 1 ? `${n} photos selected. The first one is the cover.` : "";
});
$("add").addEventListener("reset", () => photoNote.textContent = "");
