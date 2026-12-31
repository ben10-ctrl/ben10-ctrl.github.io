// لعبة dots: الشكل ثم الكود
document.head.insertAdjacentHTML('beforeend', '<style></style>');
document.head.querySelectorAll('style').forEach(el => el.remove());
const css = document.createElement('style');
css.textContent = "\nhtml{background:#0a081a}\nbody{margin:0;min-height:100vh;box-sizing:border-box;color:#fff;font-family:sans-serif;text-align:center;\n  padding:calc(env(safe-area-inset-top) + 56px) 6px 0;\n  background:radial-gradient(circle at 0 0,#8a1fe0,transparent 50%),radial-gradient(circle at 100% 100%,#007acc,transparent 55%),#0a081a}\nh1{color:#e6aaff;margin:6px;font-size:24px}\n#status{color:#78e6ff;margin:10px;min-height:24px}\n#board{direction:ltr;width:min(94vw,54vh);margin:auto;border-radius:16px;background:#130c38;box-shadow:0 0 0 2px #be5aff,0 0 20px #be5aff}\n#board svg{display:block;width:100%;touch-action:manipulation}\n#score{font-size:17px;margin:6px;color:#ffd24a}\nbutton{margin:8px;padding:10px 22px;border:0;border-radius:10px;background:#5865f2;color:#fff;font-size:16px}\n#levels{position:fixed;inset:0;background:#0a081af0;display:flex;flex-direction:column;align-items:center;justify-content:center}\n#levels[hidden]{display:none}\n#levels button{width:220px;font-size:20px}\n";
document.head.appendChild(css);
document.body.innerHTML = "\n<h1>النقاط والمربعات</h1>\n<div id=\"status\">جاري الاتصال...</div>\n<div id=\"score\"></div>\n<div id=\"board\"></div>\n<div id=\"levels\" hidden><h2>اختر مستوى البوت</h2><button data-level=\"1\">متوسط</button><button data-level=\"2\">صعب</button></div>\n<button id=\"new\">لعبة جديدة</button>\n";

function hello() {  // يبلغ ديسكورد فوراً إن الصفحة جاهزة، بدون انتظار المكتبة
  const query = new URLSearchParams(location.search);
  let answered = false;
  addEventListener("message", () => answered = true);
  (window.parent.opener ?? window.parent).postMessage(
    [0, {v: 1, encoding: "json", client_id: "1586476244361547879", frame_id: query.get("frame_id")}],
    document.referrer || "*");
  setTimeout(() => {  // احتياط: إذا ما رد ديسكورد نستخدم المكتبة الرسمية
    if (!answered) import("/npm/@discord/embedded-app-sdk@2.1.0/+esm")
      .then(({DiscordSDK}) => new DiscordSDK("1586476244361547879").ready()).catch(console.error);
  }, 4000);
}
const query = new URLSearchParams(location.search), inDiscord = query.has("frame_id");
const DB = inDiscord ? "/db" : "https://chess-bot-6b40a-default-rtdb.firebaseio.com";
const ROOM = `${DB}/rooms/${query.get("channel_id") || "test"}`;
const $ = id => document.getElementById(id);
let online = false, ready = false, seat = null, players = {}, over = null, sending = false;
const N = 5;  // عدد المربعات في كل صف
const fresh = () => ({lines: ".".repeat(2 * N * (N + 1)), boxes: ".".repeat(N * N), turn: 0, last: -1});
let state = fresh(), depth = 1, chosen = false, startedAt = 0, duration = null;
let myId = Math.random().toString(36).slice(2);
try { myId = sessionStorage.getItem("id") || myId; sessionStorage.setItem("id", myId); } catch {}

async function api(path, method = "GET", body) {
  const res = await fetch(`${ROOM}${path}.json`, {method, cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body)});
  if (!res.ok) throw new Error("قاعدة البيانات " + res.status);
  return res.json();
}
// الخطوط الأفقية أولاً ثم العمودية، ولكل مربع أربعة خطوط
const H = N * (N + 1);
const SIDES = [];
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++)
  SIDES.push([r * N + c, (r + 1) * N + c, H + r * (N + 1) + c, H + r * (N + 1) + c + 1]);
const put = (text, i, v) => text.slice(0, i) + v + text.slice(i + 1);
const finished = () => !state.lines.includes(".");
const count = (lines, box) => SIDES[box].filter(i => lines[i] !== ".").length;
const free = lines => [...lines].map((v, i) => v === "." ? i : -1).filter(i => i >= 0);
const pick = list => list[Math.floor(Math.random() * list.length)];
const completes = (lines, i) => SIDES.some((sides, b) => sides.includes(i) && count(lines, b) === 3);
const gives = (lines, i) => SIDES.some((sides, b) => sides.includes(i) && count(lines, b) === 2);
// كم مربع بياخذه الخصم لو رسمنا هذا الخط
function cost(lines, i) {
  let next = put(lines, i, "x"), taken = 0, move;
  while ((move = free(next).find(j => completes(next, j))) !== undefined) {
    taken += SIDES.filter((sides, b) => sides.includes(move) && count(next, b) === 3).length;
    next = put(next, move, "x");
  }
  return taken;
}
function botMove() {
  if (online || state.turn !== 1 || finished()) return;
  const open = free(state.lines), good = open.filter(i => completes(state.lines, i));
  const safe = open.filter(i => !gives(state.lines, i));
  let choice;
  if (good.length && (depth > 1 || Math.random() < 0.85)) choice = pick(good);
  else if (safe.length && (depth > 1 || Math.random() < 0.7)) choice = pick(safe);
  else if (depth > 1) {  // الصعب يضحي بأقل عدد مربعات
    const costs = open.map(i => cost(state.lines, i)), min = Math.min(...costs);
    choice = pick(open.filter((_, k) => costs[k] === min));
  } else choice = pick(open);
  move(choice);
}
const total = color => [...state.boxes].filter(v => v === color).length;
const mySide = () => seat === "p2" ? 1 : 0;
const myTurn = () => ready && !over && !sending && !finished()
  && (online ? !!seat && players.p1 && players.p2 && state.turn === mySide() : chosen && state.turn === 0);
async function move(i) {
  if (state.lines[i] !== ".") return;
  const side = state.turn, color = side ? "y" : "r";
  const lines = put(state.lines, i, color);
  let boxes = state.boxes, won = false;
  SIDES.forEach((sides, b) => {
    if (sides.includes(i) && count(lines, b) === 4) { boxes = put(boxes, b, color); won = true; }
  });
  state = {lines, boxes, turn: won ? side : 1 - side, last: i};  // اللي يقفل مربع يلعب مرة ثانية
  draw();
  if (online) {
    sending = true;
    try {
      await api("/dots", "PUT", state);
      if (finished()) await api("/over", "PUT", total("r") > total("y") ? "w" : total("y") > total("r") ? "b" : "draw");
    } catch (e) { $("status").textContent = e.message; }
    sending = false;
  } else if (finished()) sendSolo();
  else if (state.turn === 1) setTimeout(botMove, 500);
}
function statusText() {
  if (!ready) return "جاري الاتصال...";
  if (over === "left") return "انلغت المباراة، أحد اللاعبين خرج.";
  if (over === "timeout") return "انلغت المباراة، ما دخل أحد.";
  if (online && (!players.p1 || !players.p2)) return "بانتظار صديقك...";
  const color = mySide() ? "🟡" : "🔴";
  if (finished()) {
    const mine = total(mySide() ? "y" : "r"), other = total(mySide() ? "r" : "y");
    return online && !seat ? "انتهت المباراة" : mine > other ? "فزت! 🎉" : mine < other ? "خسرت" : "تعادل";
  }
  if (online && !seat) return "أنت تشاهد المباراة";
  return (state.turn === mySide() ? "دورك" : online ? "دور صديقك" : "البوت يفكر...") + " — لونك " + color;
}
function draw() {
  const colors = {r: "#ff3d6e", y: "#ffcc20"}, p = k => 30 + k * 68;
  let boxes = "", lines = "", hits = "", dots = "";
  [...state.boxes].forEach((v, b) => {
    if (v !== ".") boxes += `<rect x="${p(b % N) + 5}" y="${p(Math.floor(b / N)) + 5}" width="58" height="58" rx="8" fill="${colors[v]}"/>`;
  });
  [...state.lines].forEach((v, i) => {
    const flat = i < H, r = flat ? Math.floor(i / N) : Math.floor((i - H) / (N + 1)), c = flat ? i % N : (i - H) % (N + 1);
    const at = `x1="${p(c)}" y1="${p(r)}" x2="${p(c + (flat ? 1 : 0))}" y2="${p(r + (flat ? 0 : 1))}"`;
    lines += `<line ${at} stroke="${v === "." ? "#2c2466" : colors[v]}" stroke-width="${i === state.last ? 14 : 9}" stroke-linecap="round"/>`;
    if (v === ".")  // منطقة لمس أعرض من الخط
      hits += `<rect data-i="${i}" x="${p(c) + (flat ? 12 : -22)}" y="${p(r) + (flat ? -22 : 12)}" width="44" height="44" fill="transparent"/>`;
  });
  for (let r = 0; r <= N; r++) for (let c = 0; c <= N; c++) dots += `<circle cx="${p(c)}" cy="${p(r)}" r="9" fill="#e6aaff"/>`;
  $("board").innerHTML = `<svg viewBox="0 0 400 400">${boxes}${lines}${dots}${hits}</svg>`;
  const me = mySide(), watching = online && !seat;
  $("score").textContent = `${watching ? "الأحمر" : "أنت"}: ${total(me ? "y" : "r")}  |  `
    + `${watching ? "الأصفر" : online ? "صديقك" : "البوت"}: ${total(me ? "r" : "y")}`;
  $("status").textContent = statusText();
}
$("board").onclick = event => {
  const i = event.target.dataset?.i;
  if (i !== undefined && myTurn()) move(Number(i));
};
async function sendSolo() {
  const result = !finished() ? null : total("r") > total("y") ? "win" : total("r") < total("y") ? "loss" : "draw";
  if (result && duration === null) duration = Date.now() - startedAt;
  try { await api("/solo", "PUT", {result, ms: duration ?? Date.now() - startedAt}); } catch {}
}
function heartbeat() { if (chosen) sendSolo(); setTimeout(heartbeat, 2000); }
function openLevels() { chosen = false; $("levels").hidden = false; }
function startSolo(value) {
  depth = value; state = fresh();
  startedAt = Date.now(); duration = null; chosen = true; $("levels").hidden = true; draw();
}
async function claim() {
  for (const slot of ["p1", "p2"]) {
    const p = await api("/players/" + slot);
    if (p?.id === myId) return slot;
    if (p) continue;
    await api("/players/" + slot, "PUT", {id: myId});
    await new Promise(done => setTimeout(done, 700));
    if ((await api("/players/" + slot))?.id === myId) return slot;
  }
  return null;
}
async function sync() {
  try {
    if (!seat) seat = await claim();
    if (seat && !over) await api("/players/" + seat, "PUT", {id: myId, t: {".sv": "timestamp"}});
    const room = await api("") || {};
    players = room.players || {};
    over = room.over || null;
    // اللوحة الأحدث هي اللي فيها خطوط أكثر
    const drawn = lines => lines.replaceAll(".", "").length;
    if (!sending && room.dots && drawn(room.dots.lines) > drawn(state.lines)) state = room.dots;
    draw();
  } catch (e) { $("status").textContent = e.message; }
  setTimeout(sync, 1000);
}
draw();
if (inDiscord) hello();
const mode = query.get("mode");  // يجي من الصفحة الأولى فما ننتظر القاعدة
online = mode ? mode === "friend" : !!(await api("").catch(() => null))?.open;
ready = true;
$("new").hidden = online;
$("new").onclick = openLevels;
document.querySelectorAll("#levels button").forEach(b => b.onclick = () => startSolo(Number(b.dataset.level)));
draw();
if (online) sync();
else { openLevels(); heartbeat(); }
