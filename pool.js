// لعبة pool: الشكل ثم الكود
document.head.insertAdjacentHTML('beforeend', '<style></style>');
document.head.querySelectorAll('style').forEach(el => el.remove());
const css = document.createElement('style');
css.textContent = "\nbody{margin:0;background:radial-gradient(circle at 20% 10%,#4a1580,#0a081a 60%);min-height:100vh;color:#fff;font-family:sans-serif;text-align:center;\n  padding:calc(env(safe-area-inset-top) + 56px) 4px 0;box-sizing:border-box}\n#status{color:#78e6ff;margin:4px;min-height:40px;font-size:15px}\ncanvas{width:min(94vw,36vh);touch-action:none;display:block;margin:auto}\n#levels{position:fixed;inset:0;background:#0a081af0;display:flex;flex-direction:column;align-items:center;justify-content:center}\n#levels[hidden]{display:none}\n#levels button{width:220px;font-size:20px}\nbutton{margin:8px;padding:9px 20px;border:0;border-radius:10px;background:#5865f2;color:#fff;font-size:15px}\nhtml{background:#0a081a}\nbody{background:none}\n#bg{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;\n  background:radial-gradient(circle at 0 0,#8a1fe0,transparent 50%),radial-gradient(circle at 100% 30%,#d0208a88,transparent 45%),\n    radial-gradient(circle at 100% 100%,#007acc,transparent 55%),#0a081a}\n/* أرضية شبكة بمنظور تتحرك */\n#floor{position:absolute;left:-50%;width:200%;bottom:0;height:45%;transform:perspective(300px) rotateX(55deg);transform-origin:bottom;\n  background:repeating-linear-gradient(90deg,transparent 0 38px,#be5aff99 38px 40px),repeating-linear-gradient(0deg,transparent 0 38px,#00c8ff88 38px 40px);\n  -webkit-mask-image:linear-gradient(transparent,#000 60%);mask-image:linear-gradient(transparent,#000 60%);}\n/* أعمدة ضوء من السقف */\n.beam{position:absolute;top:-10%;width:90px;height:80%;opacity:.18;transform-origin:top;\n  clip-path:polygon(40% 0,60% 0,100% 100%,0 100%);}\n.ball{position:absolute;border-radius:50%;display:flex;align-items:center;justify-content:center;}\n.ball b{background:#fff;color:#111;border-radius:50%;width:48%;height:48%;display:flex;align-items:center;justify-content:center}\ncanvas{border-radius:14px;box-shadow:0 0 0 2px #be5aff;}\n";
document.head.appendChild(css);
document.body.innerHTML = "\n<div id=\"bg\"><div id=\"floor\"></div></div>\n<div id=\"status\">جاري الاتصال...</div>\n<div id=\"score\" style=\"margin:4px;font-size:15px;color:#ffd24a\"></div>\n<canvas width=\"440\" height=\"840\"></canvas>\n<div id=\"levels\" hidden><h2>اختر مستوى البوت</h2><button data-level=\"medium\">متوسط</button><button data-level=\"hard\">صعب</button></div>\n<button id=\"new\">لعبة جديدة</button>\n";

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
const $ = id => document.getElementById(id), ctx = document.querySelector("canvas").getContext("2d");
const W = 400, H = 800, R = 11;
const POCKETS = [[6,6],[394,6],[2,400],[398,400],[6,794],[394,794]];
const COLORS = ["#fff","#f5c400","#1e5bd8","#d92c2c","#7b2fbf","#f07a12","#12914a","#8c2432","#111"];
let online = false, seat = null, players = {}, state, moving = false, drag = null, seenShot = 0, ready = false, over = null;
let level = "medium", chosen = false, startedAt = 0, duration = null;
let myId = Math.random().toString(36).slice(2);
// أضواء وكرات طايرة حول الطاولة
["#be5aff", "#00c8ff", "#ff5aaa"].forEach((color, i) => {
  const beam = document.createElement("div");
  beam.className = "beam";
  beam.style.cssText = `left:${5 + i * 34}%;background:linear-gradient(${color},transparent);animation-delay:${-i * 2.3}s`;
  $("bg").appendChild(beam);
});
[[1,"#f5c400",2,8,46],[8,"#111",82,5,58],[3,"#d92c2c",88,44,42],[2,"#1e5bd8",-2,52,52],[4,"#7b2fbf",3,82,40],[5,"#f07a12",84,80,54]]
  .forEach(([n, color, x, y, size], i) => {
    const ball = document.createElement("div");
    ball.className = "ball";
    ball.style.cssText = `left:${x}%;top:${y}%;width:${size}px;height:${size}px;font-size:${size / 4}px;animation-delay:${-i}s;` +
      `background:radial-gradient(circle at 32% 28%,#fff 0 6%,${color} 35%,#000 120%);box-shadow:0 0 18px ${color === "#111" ? "#fff" : color}`;
    ball.innerHTML = `<b>${n}</b>`;
    $("bg").appendChild(ball);
  });
try { myId = sessionStorage.getItem("id") || myId; sessionStorage.setItem("id", myId); } catch {}

async function api(path, method = "GET", body) {
  const res = await fetch(`${ROOM}${path}.json`, {method, cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body)});
  if (!res.ok) throw new Error("قاعدة البيانات " + res.status);
  return res.json();
}
function newState() {
  const balls = [{n: 0, x: 200, y: 600, on: true}];
  const order = [1,9,2,10,8,3,11,4,12,5,13,6,14,7,15];
  let i = 0;
  for (let row = 0; row < 5; row++)
    for (let k = 0; k <= row; k++)
      balls.push({n: order[i++], x: 200 + (k - row / 2) * 23, y: 230 - row * 20, on: true});
  return {balls, score: [0, 0], turn: 0, group: ["", ""], winner: -1, note: ""};
}
const clone = v => JSON.parse(JSON.stringify(v));
const groupOf = n => n === 8 ? "8" : n < 8 ? "solid" : "stripe";
const targets = (player) => {
  const group = state.group[player];
  const left = state.balls.filter(b => b.on && b.n && (group ? groupOf(b.n) === group : b.n !== 8));
  return left.length ? left : state.balls.filter(b => b.on && b.n === 8);
};

// خطوة فيزياء واحدة، ترجع true إذا لسه فيه حركة
function step(potted) {
  const balls = state.balls.filter(b => b.on);
  for (let s = 0; s < 4; s++) {
    for (const b of balls) {
      if (!b.on) continue;
      b.x += (b.vx || 0) / 4; b.y += (b.vy || 0) / 4;
      if (POCKETS.some(([px, py]) => Math.hypot(b.x - px, b.y - py) < 23)) { b.on = false; b.vx = b.vy = 0; potted.push(b.n); continue; }
      if (b.x < R || b.x > W - R) { b.x = Math.max(R, Math.min(W - R, b.x)); b.vx *= -0.9; }
      if (b.y < R || b.y > H - R) { b.y = Math.max(R, Math.min(H - R, b.y)); b.vy *= -0.9; }
    }
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (!a.on || !b.on || d >= 2 * R || d === 0) continue;
      const nx = dx / d, ny = dy / d, push = (2 * R - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const v = ((a.vx || 0) - (b.vx || 0)) * nx + ((a.vy || 0) - (b.vy || 0)) * ny;
      if (v <= 0) continue;
      a.vx = (a.vx || 0) - v * 0.98 * nx; a.vy = (a.vy || 0) - v * 0.98 * ny;
      b.vx = (b.vx || 0) + v * 0.98 * nx; b.vy = (b.vy || 0) + v * 0.98 * ny;
    }
  }
  let still = false;
  for (const b of balls) {
    const v = Math.hypot(b.vx || 0, b.vy || 0), next = Math.max(0, v * 0.99 - 0.015);
    if (next < 0.05) b.vx = b.vy = 0;
    else { b.vx *= next / v; b.vy *= next / v; still = true; }
  }
  return still;
}
function judge(potted) {
  const me = state.turn, other = 1 - me, cue = state.balls[0];
  const hadGroup = state.group[me];
  state.score[me] += potted.filter(n => n).length;  // البيضاء ما تنحسب
  const first = potted.find(n => n && n !== 8);
  if (!hadGroup && first && !potted.includes(0)) {
    state.group[me] = groupOf(first); state.group[other] = first < 8 ? "stripe" : "solid";
  }
  if (potted.includes(8)) {
    // الثمانية قبل ما تخلص كراتك، أو مع البيضاء، خسارة
    const cleared = hadGroup && !state.balls.some(b => b.on && groupOf(b.n) === hadGroup && b.n);
    state.winner = cleared && !potted.includes(0) ? me : other;
    return;
  }
  state.note = "";
  if (potted.includes(0)) {
    Object.assign(cue, {x: 200, y: 600, on: true, vx: 0, vy: 0});
    state.turn = other; state.note = "دخلت البيضاء!";
  } else if (!potted.some(n => !state.group[me] || groupOf(n) === state.group[me])) state.turn = other;
}
function run(vx, vy, done) {
  moving = true;
  const potted = [];
  Object.assign(state.balls[0], {vx, vy});
  const frame = () => {
    const still = step(potted);
    draw();
    if (still) return requestAnimationFrame(frame);
    moving = false; done(potted);
  };
  requestAnimationFrame(frame);
}
function shoot(vx, vy) {
  const before = clone(state);
  run(vx, vy, async potted => {
    judge(potted);
    draw();
    if (online) {
      seenShot = Date.now();
      try { await api("/pool", "PUT", {id: seenShot, by: myId, vx, vy, before, after: state}); }
      catch (e) { $("status").textContent = e.message; }
      if (state.winner >= 0) await api("/over", "PUT", state.winner === 0 ? "w" : "b").catch(() => {});
    } else if (state.winner >= 0) sendSolo();
    else if (state.turn === 1) setTimeout(botShot, 900);
  });
}
function botShot() {
  if (online || moving || state.turn !== 1 || state.winner >= 0) return;
  const cue = state.balls[0];
  const clear = (a, b, skip) => state.balls.every(o => {
    if (!o.on || o === cue || o === skip) return true;
    const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((o.x - a.x) * dx + (o.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(a.x + t * dx - o.x, a.y + t * dy - o.y) > 2 * R;
  });
  let best = null;
  for (const ball of targets(1)) for (const [px, py] of POCKETS) {
    const d = Math.hypot(px - ball.x, py - ball.y), ghost = {x: ball.x - (px - ball.x) / d * 2 * R, y: ball.y - (py - ball.y) / d * 2 * R};
    const a = Math.atan2(ghost.y - cue.y, ghost.x - cue.x), b = Math.atan2(py - ball.y, px - ball.x);
    const cut = Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const reach = Math.hypot(ghost.x - cue.x, ghost.y - cue.y);
    if (cut > 1.3 || !clear(cue, ghost, ball) || !clear(ball, {x: px, y: py}, ball)) continue;
    const score = cut * 300 + reach + d;
    if (!best || score < best.score) best = {score, a, power: Math.min(18, 7 + (reach + d) / 90 + cut * 3)};
  }
  const t = targets(1)[0];
  if (!best) best = {a: Math.atan2(t.y - cue.y, t.x - cue.x), power: 11};
  const a = best.a + (Math.random() - 0.5) * (level === "hard" ? 0.006 : 0.05);  // خطأ التصويب حسب المستوى
  shoot(Math.cos(a) * best.power, Math.sin(a) * best.power);
}
const myTurn = () => ready && !moving && !over && state.winner < 0 && (online ? players.p1 && players.p2 && state.turn === (seat === "p1" ? 0 : 1) && !!seat : state.turn === 0);
function statusText() {
  const me = seat === "p2" ? 1 : 0, kind = g => g === "solid" ? "السادة" : g === "stripe" ? "المخططة" : "غير محددة";
  if (over === "left") return "انلغت المباراة، أحد اللاعبين خرج.";
  if (over === "timeout") return "انلغت المباراة، ما دخل أحد.";
  if (online && (!players.p1 || !players.p2)) return "بانتظار صديقك...";
  if (state.winner >= 0) return online && !seat ? "انتهت المباراة" : state.winner === me ? "فزت! 🎉" : "خسرت";
  const turn = online && !seat ? "أنت تشاهد" : state.turn === me ? "دورك، اسحب للخلف وأفلت" : online ? "دور صديقك" : "دور البوت";
  return `${state.note} ${turn}<br>كراتك: ${kind(state.group[me])}`;
}
function draw() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#4b2a12"; ctx.fillRect(0, 0, 440, 840);
  ctx.translate(20, 20);
  ctx.fillStyle = "#0d6b52"; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#be5aff"; ctx.lineWidth = 3; ctx.strokeRect(0, 0, W, H);
  const circle = (x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  POCKETS.forEach(([x, y]) => circle(x, y, 19, "#050505"));
  for (const b of state.balls) {
    if (!b.on) continue;
    circle(b.x + 3, b.y + 3, R, "#0005");
    circle(b.x, b.y, R, b.n > 8 ? "#fff" : COLORS[b.n]);
    if (b.n > 8) { ctx.fillStyle = COLORS[b.n - 8]; ctx.fillRect(b.x - 10, b.y - 5, 20, 10); }
    if (b.n) { circle(b.x, b.y, 6, "#fff"); ctx.fillStyle = "#000"; ctx.font = "bold 8px sans-serif"; ctx.textAlign = "center"; ctx.fillText(b.n, b.x, b.y + 3); }
  }
  if (drag && myTurn()) {
    const c = state.balls[0], dx = drag.x0 - drag.x, dy = drag.y0 - drag.y, d = Math.hypot(dx, dy) || 1, p = Math.min(1, d / 180);
    ctx.setLineDash([8, 8]); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + dx / d * 260, c.y + dy / d * 260); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = `hsl(${120 - 120 * p},90%,55%)`; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(c.x - dx / d * 16, c.y - dy / d * 16); ctx.lineTo(c.x - dx / d * (16 + p * 140), c.y - dy / d * (16 + p * 140)); ctx.stroke();
  }
  $("status").innerHTML = ready ? statusText() : "جاري الاتصال...";
  const me = seat === "p2" ? 1 : 0, watching = online && !seat;
  $("score").textContent = `${watching ? "اللاعب الأول" : "أنت"} أدخلت: ${state.score[me]}  |  `
    + `${watching ? "اللاعب الثاني" : online ? "صديقك" : "البوت"}: ${state.score[1 - me]}`;
}
const canvas = ctx.canvas;
const point = e => { const r = canvas.getBoundingClientRect(); return {x: (e.clientX - r.left) / r.width * 440, y: (e.clientY - r.top) / r.height * 840}; };
canvas.onpointerdown = e => { if (!myTurn()) return; const p = point(e); drag = {x0: p.x, y0: p.y, ...p}; canvas.setPointerCapture(e.pointerId); };
canvas.onpointermove = e => { if (drag) { Object.assign(drag, point(e)); draw(); } };
canvas.onpointercancel = () => { drag = null; draw(); };
canvas.onpointerup = () => {
  if (!drag || !myTurn()) return;
  const dx = drag.x0 - drag.x, dy = drag.y0 - drag.y, d = Math.hypot(dx, dy);
  drag = null;
  if (d < 15) return draw();
  const power = Math.min(1, d / 180) * 19;
  shoot(dx / d * power, dy / d * power);
};
async function sendSolo() {
  const result = state.winner < 0 ? null : state.winner === 0 ? "win" : "loss";
  if (result && duration === null) duration = Date.now() - startedAt;
  try { await api("/solo", "PUT", {result, ms: duration ?? Date.now() - startedAt}); } catch {}
}
function heartbeat() {
  if (chosen) sendSolo();
  setTimeout(heartbeat, 2000);
}
function openLevels() { if (!moving) { chosen = false; $("levels").hidden = false; } }
function startSolo(value) {
  level = value; state = newState(); startedAt = Date.now(); duration = null; chosen = true;
  $("levels").hidden = true;
  draw();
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
    const shot = room.pool;
    if (!moving && shot && shot.id !== seenShot) {
      seenShot = shot.id;
      // نعرض ضربة الخصم ثم نعتمد النتيجة اللي حسبها جهازه
      state = shot.before;
      run(shot.vx, shot.vy, () => { state = shot.after; draw(); });
    } else if (!moving && !drag) draw();
  } catch (e) { $("status").textContent = e.message; }
  setTimeout(sync, 1000);
}
state = newState();
draw();
if (inDiscord) hello();
const mode = query.get("mode");  // يجي من الصفحة الأولى فما ننتظر القاعدة
online = mode ? mode === "friend" : !!(await api("").catch(() => null))?.open;
ready = true;
$("new").hidden = online;
$("new").onclick = openLevels;
document.querySelectorAll("#levels button").forEach(b => b.onclick = () => startSolo(b.dataset.level));
draw();
if (online) sync();
else { openLevels(); heartbeat(); }
