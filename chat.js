// Messenger-style chat between buyers and sellers: text, photos and short videos
import { getApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, doc, getDoc, setDoc, deleteDoc, onSnapshot, query, where, orderBy, limitToLast, limit, getDocs } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const auth = getAuth(getApp()), fs = getFirestore(getApp());
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const button = (text, fn, cls = "") => { const b = el("button", cls, text); b.type = "button"; b.onclick = fn; return b; };
const MAX_VIDEO = 5 * 1024 * 1024, PART = 700000; // Firestore documents must stay under 1 MB

const css = el("style", "", `
#chat{padding:0;width:min(96vw,460px);height:min(90dvh,680px);overflow:hidden}
#chat[open]{display:flex;flex-direction:column}
.chead{display:flex;gap:8px;align-items:center;padding:10px 12px;border-bottom:1px solid var(--line)}
.chead h3{flex:1;margin:0;font-size:1.1rem;overflow-wrap:anywhere}
.chead button,.cbar button,.crow{font:inherit;border:0;background:none;color:var(--link);cursor:pointer;padding:8px}
.cscroll{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}
.crow{display:block;width:100%;flex:none;text-align:left;color:var(--ink);border-bottom:1px solid var(--line)}
.crow{display:flex;gap:12px;align-items:center}.crow>div{flex:1;min-width:0}
.chatface{width:48px;height:48px;flex:none;border-radius:50%;object-fit:cover;display:grid;place-items:center;background:var(--sky);color:var(--ink);font-weight:800;font-size:1.2rem}
.crow b,.crow .cline{display:block;overflow-wrap:anywhere}.crow .cline{color:var(--mute);font-size:.85rem}
.crow.new .cline{color:var(--ink);font-weight:800}
.msg{align-self:flex-start;max-width:80%;flex:none;background:var(--sky);padding:8px 12px;border-radius:16px;overflow-wrap:anywhere;white-space:pre-wrap}
.msg.me{align-self:flex-end;background:var(--yellow);color:#10213f}
.msg img,.msg video{display:block;max-width:100%;max-height:260px;border-radius:10px}
.msg small{display:block;font-size:.7rem;opacity:.7}
#chat .msg button.vplay{display:block;width:210px;max-width:100%;padding:16px 10px;border:0;border-radius:10px;background:#0b1730;color:#fff;font:700 .95rem/1.5 system-ui,sans-serif;white-space:pre-line;text-align:center;cursor:pointer}
.cbar{display:flex;gap:6px;align-items:center;padding:8px;border-top:1px solid var(--line)}
.cbar input[type=text]{flex:1;min-width:0}
.msg{position:relative;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.msg.reacted{margin-bottom:14px}
.mreacts{position:absolute;bottom:-14px;right:8px;background:var(--card,#16213d);color:var(--ink);border:1px solid var(--line);border-radius:99px;padding:0 6px;font-size:.85rem;line-height:22px}
.mquote{display:block;border-left:3px solid currentColor;padding-left:8px;margin-bottom:4px;font-size:.8rem;opacity:.75}
.msg.gone{font-style:italic;opacity:.7}
.cover{position:absolute;inset:0;z-index:5;background:#0006}
.pill{position:absolute;left:50%;transform:translateX(-50%);display:flex;flex-wrap:wrap;justify-content:center;width:max-content;max-width:94%;padding:4px 6px;border-radius:28px;background:#2b3040;box-shadow:0 6px 20px #0008}
#chat .pill button{border:0;background:none;color:#fff;font-size:1.6rem;line-height:1;padding:7px 5px;cursor:pointer;border-radius:50%}
#chat .pill button.on{background:#ffffff2e}
.acts4{position:absolute;left:0;right:0;bottom:0;display:flex;flex-wrap:wrap;padding:8px;background:#2b3040}
#chat .acts4 button{flex:1 1 70px;border:0;background:none;color:#fff;font:600 .8rem/1.6 system-ui,sans-serif;white-space:pre-line;padding:8px 4px;cursor:pointer}
#chat .acts4 button.red{color:#ff6b70}
#chat .acts4 button:disabled{opacity:.35}
.creply{display:flex;gap:8px;align-items:center;padding:6px 12px;border-top:1px solid var(--line);font-size:.85rem}
.creply[hidden]{display:none}.creply span{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
#chat .creply button{border:0;background:none;color:var(--link);cursor:pointer}
.msg.media,.msg.me.media{padding:0;background:none;color:var(--ink);border-radius:12px}
.msg.media img,.msg.media video{border-radius:12px;max-height:320px}
.msg.media .mquote{padding:0 8px}
.msg.me.media small{text-align:right}
#chat .chead .chatface{width:40px;height:40px;font-size:1rem}
#chat .msg:not(.me){margin-left:38px}
#chat .msg .mface{position:absolute;left:-38px;bottom:0;width:30px;height:30px;max-width:none;border-radius:50%;font-size:.85rem;font-style:normal}
#chat .msg:not(.me):has(+ .msg:not(.me)) .mface{visibility:hidden}
.cstatus{padding:0 12px;font-size:.85rem;color:var(--mute)}
#chatbtn{position:relative;flex:none;width:42px;height:42px;padding:0;border-radius:50%;border:2px solid var(--yellow);background:#ffffff14;color:#fff;font-size:1.15rem;cursor:pointer}
#chatbtn[hidden]{display:none}
#chatbtn[data-count]::after{content:attr(data-count);position:absolute;top:-5px;right:-5px;min-width:18px;padding:0 4px;border-radius:99px;background:#e5484d;color:#fff;font:700 .7rem/18px system-ui,sans-serif}`);
document.head.append(css);

const box = el("dialog"); box.id = "chat"; box.setAttribute("aria-label", "Chats"); document.body.append(box);
const chatBtn = button("💬", () => showList()); chatBtn.id = "chatbtn"; chatBtn.hidden = true;
chatBtn.setAttribute("aria-label", "Chats");
document.getElementById("profile").before(chatBtn); // top right, beside the profile photo

let me = null, myName = "", chats = [], current = null, stopList, stopMsgs, view = "";

const timeOf = t => new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
const otherOf = c => c.members.find(u => u !== me);
const unread = c => c.lastFrom !== me && c.lastAt > (c.read?.[me] || 0);
const markRead = id => setDoc(doc(fs, "chats", id), { read: { [me]: Date.now() } }, { merge: true }).catch(e => console.error("chat:", e));

const isPhoto = p => String(p).startsWith("data:image/");
const sellerPhotos = new Map(); // uid -> lookup, so each seller is read only once
function sellerPhoto(uid) {
  if (!sellerPhotos.has(uid)) sellerPhotos.set(uid, getDocs(query(collection(fs, "products"), where("uid", "==", uid), limit(1)))
    .then(s => s.docs[0]?.data().sellerPhoto).catch(() => ""));
  return sellerPhotos.get(uid);
}
// Profile picture, or the first letter of the name if there is none
function face(c, name) {
  const uid = otherOf(c), letter = el("span", "chatface", name.trim().charAt(0).toUpperCase());
  const picture = src => { const img = el("img", "chatface"); img.src = src; img.alt = ""; return img; };
  if (isPhoto(c.photos?.[uid])) return picture(c.photos[uid]);
  sellerPhoto(uid).then(src => { if (isPhoto(src)) { const img = picture(src); img.className = letter.className; letter.replaceWith(img); } });
  return letter;
}
// A small copy of my photo is kept on each chat so the other person can see it
let myFace = "";
function shareFace(c) {
  if (myFace && c.photos?.[me] !== myFace) setDoc(doc(fs, "chats", c.id), { photos: { [me]: myFace } }, { merge: true }).catch(e => console.error("chat:", e));
}
async function smallFace(src) {
  const img = new Image(); img.src = src; await img.decode();
  const c = el("canvas"); c.width = c.height = 96; c.getContext("2d").drawImage(img, 0, 0, 96, 96);
  return c.toDataURL("image/jpeg", .7);
}
function badge() {
  const n = chats.filter(unread).length;
  if (n) chatBtn.dataset.count = n; else delete chatBtn.dataset.count;
  chatBtn.setAttribute("aria-label", n ? `Chats, ${n} unread` : "Chats");
}
function leave() { stopMsgs?.(); stopMsgs = null; current = null; view = ""; box.replaceChildren(); }
box.addEventListener("close", () => { if (!box.open) leave(); });

function head(title, back) {
  const h = el("div", "chead"), close = button("✕", () => box.close());
  close.setAttribute("aria-label", "Close chat");
  if (back) { const b = button("←", showList); b.setAttribute("aria-label", "Back to chats"); h.append(b); }
  h.append(el("h3", "", title), close);
  return h;
}

function showList() {
  if (!me) { location.href = "login.html"; return; }
  leave(); view = "list";
  const list = el("div", "cscroll");
  box.append(head("Chats"), list);
  renderList();
  if (!box.open) box.showModal();
}
function renderList() {
  const rows = chats.filter(c => c.lastAt).sort((a, b) => b.lastAt - a.lastAt).map(c => {
    const name = c.names?.[otherOf(c)] || "User";
    const row = button("", () => openChat(otherOf(c), name), "crow" + (unread(c) ? " new" : ""));
    const words = el("div");
    words.append(el("b", "", name), el("span", "cline", `${c.lastFrom === me ? "You: " : ""}${c.last} · ${timeOf(c.lastAt)}`));
    row.append(face(c, name), words);
    return row;
  });
  box.querySelector(".cscroll").replaceChildren(...(rows.length ? rows : [el("p", "", "No chats yet. Open a product and tap “Chat with seller”.")]));
}

async function openChat(uid, name) {
  if (!me) { location.href = "login.html"; return; }
  if (!uid || uid === me) return;
  leave(); view = "chat";
  const members = [me, uid].sort(), id = members.join("_");
  current = id;
  const log = el("div", "cscroll"), status = el("p", "cstatus", "Loading…"), bar = el("form", "cbar");
  status.setAttribute("role", "status");
  const text = el("input"); text.type = "text"; text.placeholder = "Message"; text.maxLength = 1000; text.setAttribute("aria-label", "Message");
  const file = el("input"); file.type = "file"; file.accept = "image/*,video/*"; file.multiple = true; file.hidden = true;
  const attach = button("📎", () => file.click()); attach.setAttribute("aria-label", "Send photo or video");
  const send = el("button", "", "Send");
  attach.disabled = send.disabled = true;
  bar.append(attach, text, send, file);
  const banner = el("div", "creply"), quoted = el("span"); banner.hidden = true;
  let replyTo = null;
  const setReply = r => { replyTo = r; banner.hidden = !r; quoted.textContent = r ? `Replying to ${r.from === me ? "yourself" : name}: ${r.text}` : ""; };
  const unreply = button("✕", () => setReply(null), "cx"); unreply.setAttribute("aria-label", "Cancel reply");
  banner.append(quoted, unreply);
  // Their photo beside the name on top, and beside their messages
  const theirFace = () => face(chats.find(c => c.id === id) || { members }, name || "User");
  const top = head(name || "Chat", true);
  top.querySelector("h3").before(theirFace());
  box.append(top, log, status, banner, bar);
  if (!box.open) box.showModal();

  try { await setDoc(doc(fs, "chats", id), { members, names: { [me]: myName, [uid]: name || "User" } }, { merge: true }); }
  catch (e) { status.textContent = "Couldn’t open the chat: " + e.code; return; }
  if (current !== id || !log.isConnected) return;
  shareFace(chats.find(c => c.id === id) || { id });
  attach.disabled = send.disabled = false;

  const shown = new Map(); // message id -> { node, data }; nodes are kept so videos keep playing
  const preview = m => m.deleted ? "Message deleted" : m.type === "image" ? "📷 Photo" : m.type === "video" ? "🎥 Video" : String(m.text).slice(0, 80);
  const msgRef = mid => doc(fs, "chats", id, "messages", mid);
  const attempt = async fn => { try { await fn(); } catch (e) { status.textContent = "That didn’t work: " + (e.code || e.message); } };

  function openActions(mid) {
    const item = shown.get(mid);
    if (!item || item.data.deleted) return;
    box.querySelector(".cover")?.remove();
    const m = item.data, mine = m.from === me;
    const cover = el("div", "cover"), pill = el("div", "pill"), bar4 = el("div", "acts4");
    const close = () => cover.remove();
    cover.onclick = e => { if (e.target === cover) close(); };

    const react = emoji => { close(); attempt(() => setDoc(msgRef(mid), { reactions: { [me]: m.reactions?.[me] === emoji ? "" : emoji } }, { merge: true })); };
    const emojiButton = emoji => button(emoji, () => react(emoji), m.reactions?.[me] === emoji ? "on" : "emo");
    const more = button("＋", () => { more.remove(); pill.append(...["👎", "🎉", "🔥", "👏", "🙏", "😍", "🤔", "💯"].map(emojiButton)); }, "emo");
    more.setAttribute("aria-label", "More reactions");
    pill.append(...["❤️", "😆", "😮", "😢", "😡", "👍"].map(emojiButton), more);

    const act = (label, fn, cls = "act") => button(label, fn, cls);
    const choose = (...buttons) => bar4.replaceChildren(...buttons, act("✕\nCancel", close));

    const reply = act("↩\nReply", () => { close(); setReply({ id: mid, from: m.from, text: preview(m) }); text.focus(); });
    const copy = act("⧉\nCopy", () => { close(); attempt(async () => { await navigator.clipboard.writeText(m.text); status.textContent = "Copied"; }); });
    copy.disabled = m.type !== "text";
    const del = act("🗑\nDelete", () => {
      pill.remove();
      const options = [act("Delete\nfor me", () => { close(); attempt(() => setDoc(msgRef(mid), { hidden: { [me]: true } }, { merge: true })); }, "red")];
      if (mine) options.push(act("Delete for\neveryone", () => {
        close();
        attempt(async () => {
          for (let n = 0; n < (m.parts || 0); n++) await deleteDoc(doc(fs, "chats", id, "messages", mid, "parts", String(n)));
          await setDoc(msgRef(mid), { deleted: true, text: "", data: "", parts: 0 }, { merge: true });
          if (chats.find(c => c.id === id)?.lastAt === m.at) await setDoc(doc(fs, "chats", id), { last: "Message deleted" }, { merge: true });
        });
      }, "red"));
      choose(...options);
    }, "red");
    const report = act("⚑\nReport", () => {
      pill.remove();
      choose(...["Harassment or hate", "Scam", "Inappropriate", "Spam"].map(reason => act(reason, () => {
        close();
        attempt(async () => {
          const data = { pid: "msg_" + mid, product: "Chat message from " + name, sellerId: m.from, by: me, reason, chat: true, message: preview(m) };
          // A small copy, because admins can't open other people's chats
          if (m.type === "image") data.photo = await smallFace(m.data);
          try { await setDoc(doc(fs, "reports", data.pid + "_" + me), data); }
          catch (e) {
            if (e.code !== "permission-denied") throw e;
            status.textContent = "Not sent. You may have already reported this message.";
            return;
          }
          status.textContent = "Report sent. An admin will review it.";
        });
      })));
    });
    report.disabled = mine;
    bar4.append(reply, copy, del, report);
    cover.append(pill, bar4);
    box.append(cover);
    const top = item.node.getBoundingClientRect().top - box.getBoundingClientRect().top - 58;
    pill.style.top = Math.max(60, Math.min(top, box.clientHeight - 200)) + "px";
  }

  // Hold a message (or right-click it) to react, reply, copy, delete or report
  function holdable(node, mid) {
    let timer, x, y;
    const stop = () => clearTimeout(timer);
    node.tabIndex = 0;
    node.onpointerdown = e => { x = e.clientX; y = e.clientY; stop(); timer = setTimeout(() => openActions(mid), 450); };
    node.onpointermove = e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) stop(); };
    node.onpointerup = node.onpointercancel = node.onpointerleave = stop;
    node.oncontextmenu = e => { e.preventDefault(); stop(); openActions(mid); };
    node.onkeydown = e => { if (e.key === "Enter" && e.target === node) openActions(mid); };
  }

  function decorate(item) {
    const { node, data: m } = item;
    const counts = {};
    for (const r of Object.values(m.reactions || {})) if (r) counts[r] = (counts[r] || 0) + 1;
    const line = m.deleted ? "" : Object.entries(counts).map(([r, n]) => n > 1 ? r + n : r).join(" ");
    if (m.from !== me && !node.querySelector(".mface")) {
      const pic = theirFace(); pic.classList.add("mface"); node.append(pic);
    }
    node.querySelector(".mreacts")?.remove();
    node.classList.toggle("reacted", !!line);
    if (line) node.append(el("span", "mreacts", line));
    const quote = node.querySelector(".mquote");
    if (quote) quote.textContent = shown.get(m.reply.id)?.data.deleted ? "Message deleted" : m.reply.text;
  }

  stopMsgs = onSnapshot(query(collection(fs, "chats", id, "messages"), orderBy("at"), limitToLast(50)), snap => {
    const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    const visible = snap.docs.filter(d => !d.data().hidden?.[me]), ids = new Set(visible.map(d => d.id));
    for (const [key, item] of shown) if (!ids.has(key)) { item.node.remove(); shown.delete(key); }
    let added = false;
    for (const d of visible) {
      const m = d.data(), old = shown.get(d.id);
      if (old && !old.data.deleted === !m.deleted) { old.data = m; continue; }
      const node = m.deleted
        ? el("div", "msg gone" + (m.from === me ? " me" : ""), m.from === me ? "You deleted a message" : `${name} deleted a message`)
        : bubble(id, d.id, m);
      holdable(node, d.id);
      if (old) old.node.replaceWith(node); else { log.append(node); added = true; }
      shown.set(d.id, { node, data: m });
    }
    shown.forEach(decorate);
    status.textContent = visible.length ? "" : "Say hello 👋";
    if (added && (atEnd || visible.at(-1)?.data().from === me)) log.scrollTop = log.scrollHeight;
    markRead(id);
  }, e => status.textContent = "Couldn’t load messages: " + e.code);

  const post = async (data, preview, parts = []) => {
    const at = Date.now(), mid = at + "-" + Math.random().toString(36).slice(2, 7);
    // Video pieces are saved first, so the message only appears when it is complete
    for (let n = 0; n < parts.length; n++) {
      status.textContent = `Uploading video ${n + 1} of ${parts.length}…`;
      await setDoc(doc(fs, "chats", id, "messages", mid, "parts", String(n)), { data: parts[n] });
    }
    await setDoc(doc(fs, "chats", id, "messages", mid), { ...data, ...(replyTo ? { reply: replyTo } : {}), from: me, at, parts: parts.length });
    setReply(null);
    await setDoc(doc(fs, "chats", id), { last: preview, lastAt: at, lastFrom: me }, { merge: true });
  };

  bar.onsubmit = async e => {
    e.preventDefault();
    const value = text.value.trim();
    if (!value) return;
    text.value = "";
    try { await post({ type: "text", text: value }, value.slice(0, 60)); }
    catch (err) { text.value = value; status.textContent = "Not sent: " + err.code; }
  };

  const sendFile = async f => {
    if (f.type.startsWith("image/")) await post({ type: "image", data: await shrink(f) }, "📷 Photo");
    else if (f.type.startsWith("video/")) {
      if (f.size > MAX_VIDEO) throw new Error("Video is too big. The limit is 5 MB (a short clip).");
      const url = await readFile(f), parts = [];
      for (let n = 0; n < url.length; n += PART) parts.push(url.slice(n, n + PART));
      await post({ type: "video" }, "🎥 Video", parts);
    } else throw new Error("Only photos and videos can be sent.");
  };

  file.onchange = async () => {
    const picked = [...file.files], files = picked.slice(0, 10); file.value = "";
    if (!files.length) return;
    attach.disabled = true;
    const problems = picked.length > 10 ? ["Only the first 10 were sent."] : [];
    // One at a time, so they arrive in order; one failure doesn't stop the rest
    for (const [n, f] of files.entries()) {
      status.textContent = files.length > 1 ? `Sending ${n + 1} of ${files.length}…` : "Sending…";
      try { await sendFile(f); }
      catch (err) { problems.push(`${f.name} not sent: ${err.code || err.message}`); }
    }
    status.textContent = problems.join(" ");
    attach.disabled = false;
  };
}

function bubble(chatId, mid, m) {
  const div = el("div", "msg" + (m.from === me ? " me" : ""));
  if (m.type === "image" && String(m.data).startsWith("data:image/")) {
    const img = el("img"); img.src = m.data; img.alt = "Photo";
    img.onload = () => { const log = div.parentElement; if (log) log.scrollTop = log.scrollHeight; };
    div.append(img);
  } else if (m.type === "video") {
    // Downloaded only when tapped, to save data
    const play = button("▶\nTap to watch video", async () => {
      play.disabled = true; play.textContent = "Loading video…";
      try {
        const got = await Promise.all(Array.from({ length: Math.min(m.parts, 12) }, (_, n) => getDoc(doc(fs, "chats", chatId, "messages", mid, "parts", String(n)))));
        const url = got.map(p => p.data().data).join("");
        if (!url.startsWith("data:video/")) throw new Error("not a video");
        const video = el("video"); video.controls = true; video.playsInline = true;
        video.src = URL.createObjectURL(await (await fetch(url)).blob());
        play.replaceWith(video); video.play().catch(() => {});
      } catch { play.disabled = false; play.textContent = "Couldn’t load. Tap to retry"; }
    });
    play.className = "vplay";
    div.append(play);
  } else div.append(m.text || "");
  if (m.type === "image" || m.type === "video") div.classList.add("media");
  if (m.reply) div.prepend(el("span", "mquote", m.reply.text));
  div.append(el("small", "", timeOf(m.at)));
  return div;
}

async function shrink(f) {
  const img = await createImageBitmap(f), k = Math.min(1, 800 / img.width, 800 / img.height), c = el("canvas");
  c.width = img.width * k; c.height = img.height * k; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", .7);
}
const readFile = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(r.error); r.readAsDataURL(f); });

window.openChat = openChat;

onAuthStateChanged(auth, async user => {
  stopList?.(); stopList = null; chats = []; badge();
  if (box.open) box.close();
  me = user?.emailVerified ? user.uid : null;
  chatBtn.hidden = !me;
  if (!me) return;
  myName = user.displayName || user.email.split("@")[0];
  myFace = "";
  try {
    const p = (await getDoc(doc(fs, "users", user.uid))).data();
    if (p?.name) myName = p.name;
    if (isPhoto(p?.photo)) myFace = await smallFace(p.photo);
  } catch (e) { console.error("chat:", e); }
  if (auth.currentUser?.uid !== user.uid) return; // logged out while loading
  stopList?.();
  stopList = onSnapshot(query(collection(fs, "chats"), where("members", "array-contains", me)), s => {
    chats = s.docs.map(d => ({ ...d.data(), id: d.id }));
    chats.forEach(shareFace);
    badge();
    if (view === "list") renderList();
  }, e => console.error("chats:", e));
});
