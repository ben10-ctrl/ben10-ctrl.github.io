// لعبة connect4: الشكل ثم الكود
document.head.insertAdjacentHTML('beforeend', '<style></style>');
document.head.querySelectorAll('style').forEach(el => el.remove());
const css = document.createElement('style');
css.textContent = "\nhtml{background:#0a081a}\nbody{margin:0;min-height:100vh;box-sizing:border-box;color:#fff;font-family:sans-serif;text-align:center;\n  padding:calc(env(safe-area-inset-top) + 56px) 6px 0;\n  background:radial-gradient(circle at 0 0,#8a1fe0,transparent 50%),radial-gradient(circle at 100% 100%,#007acc,transparent 55%),#0a081a}\nh1{color:#e6aaff;margin:6px;font-size:24px}\n#status{color:#78e6ff;margin:10px;min-height:24px}\n#board{direction:ltr;display:grid;grid-template-columns:repeat(7,1fr);gap:6px;width:min(94vw,52vh);margin:auto;padding:8px;\n  box-sizing:border-box;border-radius:16px;background:#1b1250;box-shadow:0 0 0 2px #be5aff,0 0 20px #be5aff}\n.cell{aspect-ratio:1;border-radius:50%;background:#07051a}\n.r{background:radial-gradient(circle at 35% 30%,#ffd0dc,#ff3d6e 45%,#8a0a30)}\n.y{background:radial-gradient(circle at 35% 30%,#fff6c0,#ffcc20 45%,#9a6a00)}\n.win{box-shadow:0 0 0 3px #fff,0 0 14px #fff}\n.last{box-shadow:0 0 0 3px #78e6ff}\nbutton{margin:8px;padding:10px 22px;border:0;border-radius:10px;background:#5865f2;color:#fff;font-size:16px}\n#levels{position:fixed;inset:0;background:#0a081af0;display:flex;flex-direction:column;align-items:center;justify-content:center}\n#levels[hidden]{display:none}\n#levels button{width:220px;font-size:20px}\n";
document.head.appendChild(css);
document.body.innerHTML = "\n<h1>أربعة على التوالي</h1>\n<div id=\"status\">جاري الاتصال...</div>\n<div id=\"board\"></div>\n<div id=\"levels\" hidden><h2>اختر مستوى البوت</h2><button data-level=\"3\">متوسط</button><button data-level=\"6\">صعب</button></div>\n<button id=\"new\">لعبة جديدة</button>\n";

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
let state = {board: ".".repeat(42), turn: 0, last: -1}, depth = 3, chosen = false, startedAt = 0, duration = null;
let myId = Math.random().toString(36).slice(2);
try { myId = sessionStorage.getItem("id") || myId; sessionStorage.setItem("id", myId); } catch {}

async function api(path, method = "GET", body) {
  const res = await fetch(`${ROOM}${path}.json`, {method, cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body)});
  if (!res.ok) throw new Error("قاعدة البيانات " + res.status);
  return res.json();
}
// كل الخطوط الممكنة من أربع خانات
const LINES = [];
for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++)
  for (const [dr, dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
    const line = [0,1,2,3].map(i => [r + dr * i, c + dc * i]);
    if (line.every(([y, x]) => y >= 0 && y < 6 && x >= 0 && x < 7)) LINES.push(line.map(([y, x]) => y * 7 + x));
  }
const winLine = b => LINES.find(l => b[l[0]] !== "." && l.every(i => b[i] === b[l[0]]));
const drop = (b, col) => { for (let r = 5; r >= 0; r--) if (b[r * 7 + col] === ".") return r * 7 + col; return -1; };
const put = (b, i, v) => b.slice(0, i) + v + b.slice(i + 1);
const finished = () => !!winLine(state.board) || !state.board.includes(".");

function evaluate(b, me) {
  let score = 0;
  for (const line of LINES) {
    let mine = 0, other = 0;
    for (const i of line) if (b[i] === me) mine++; else if (b[i] !== ".") other++;
    if (!other) score += [0, 1, 6, 40, 100000][mine];
    if (!mine) score -= [0, 1, 7, 50, 100000][other];
  }
  return score;
}
function search(b, d, alpha, beta, me) {
  if (winLine(b)) return -1e7 - d;  // الخصم خلّص أربعة
  if (!b.includes(".")) return 0;
  if (!d) return evaluate(b, me);
  for (const col of [3,2,4,1,5,0,6]) {
    const i = drop(b, col);
    if (i < 0) continue;
    const score = -search(put(b, i, me), d - 1, -beta, -alpha, me === "r" ? "y" : "r");
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}
function botMove() {
  if (online || state.turn !== 1 || finished()) return;
  let best = -1, bestScore = -Infinity;
  for (const col of [3,2,4,1,5,0,6]) {
    const i = drop(state.board, col);
    if (i < 0) continue;
    const score = -search(put(state.board, i, "y"), depth - 1, -Infinity, Infinity, "r") + Math.random() * (depth > 3 ? 1 : 12);
    if (score > bestScore) { best = col; bestScore = score; }
  }
  move(best);
}
const mySide = () => seat === "p2" ? 1 : 0;
const myTurn = () => ready && !over && !sending && !finished()
  && (online ? !!seat && players.p1 && players.p2 && state.turn === mySide() : chosen && state.turn === 0);
async function move(col) {
  const i = drop(state.board, col);
  if (i < 0) return;
  const side = state.turn;
  state = {board: put(state.board, i, side ? "y" : "r"), turn: 1 - side, last: i};
  draw();
  if (online) {
    sending = true;
    try {
      await api("/c4", "PUT", state);
      if (finished()) await api("/over", "PUT", winLine(state.board) ? (side ? "b" : "w") : "draw");
    } catch (e) { $("status").textContent = e.message; }
    sending = false;
  } else if (finished()) sendSolo();
  else if (state.turn === 1) setTimeout(botMove, 400);
}
function statusText() {
  if (!ready) return "جاري الاتصال...";
  if (over === "left") return "انلغت المباراة، أحد اللاعبين خرج.";
  if (over === "timeout") return "انلغت المباراة، ما دخل أحد.";
  if (online && (!players.p1 || !players.p2)) return "بانتظار صديقك...";
  const color = mySide() ? "🟡" : "🔴";
  if (winLine(state.board)) return online && !seat ? "انتهت المباراة" : 1 - state.turn === mySide() ? "فزت! 🎉" : "خسرت";
  if (finished()) return "تعادل";
  if (online && !seat) return "أنت تشاهد المباراة";
  return (state.turn === mySide() ? "دورك" : online ? "دور صديقك" : "البوت يفكر...") + " — لونك " + color;
}
function draw() {
  const line = winLine(state.board) || [];
  $("board").innerHTML = "";
  [...state.board].forEach((value, i) => {
    const cell = document.createElement("div");
    cell.className = "cell" + (value === "." ? "" : " " + value) + (line.includes(i) ? " win" : i === state.last ? " last" : "");
    cell.onclick = () => { if (myTurn()) move(i % 7); };
    $("board").appendChild(cell);
  });
  $("status").textContent = statusText();
}
async function sendSolo() {
  const result = !finished() ? null : !winLine(state.board) ? "draw" : state.turn === 1 ? "win" : "loss";
  if (result && duration === null) duration = Date.now() - startedAt;
  try { await api("/solo", "PUT", {result, ms: duration ?? Date.now() - startedAt}); } catch {}
}
function heartbeat() { if (chosen) sendSolo(); setTimeout(heartbeat, 2000); }
function openLevels() { chosen = false; $("levels").hidden = false; }
function startSolo(value) {
  depth = value; state = {board: ".".repeat(42), turn: 0, last: -1};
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
    // اللوحة الأحدث هي اللي فيها أقراص أكثر
    const count = b => b.replaceAll(".", "").length;
    if (!sending && room.c4 && count(room.c4.board) > count(state.board)) state = room.c4;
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
