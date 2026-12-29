import { io } from "socket.io-client";
import { analyze, dirs, steps } from "../../packages/maze-engine/index.js";
import { office } from "../../packages/shared/index.js";
import { setTimeout as sleep } from "node:timers/promises";
const count = Number(process.env.CLIENTS || 100);
const users = [],
  times = [];
let serial = 0,
  errors = 0,
  bytes = 0,
  finished = 0,
  disconnects = 0;
async function send(p, op, fields = {}) {
  const start = performance.now();
  const res = await p.socket
    .timeout(5000)
    .emitWithAck("cmd", { op, request: String(++serial), ...fields });
  if (op === "move") times.push(performance.now() - start);
  if (res.error) throw Error(res.error);
  return res;
}
async function join(i, code) {
  const p = {
    socket: io("http://127.0.0.1:" + (process.env.PORT || 3000), {
      transports: ["websocket"],
      forceNew: true,
    }),
    seq: 0,
  };
  users.push(p);
  p.socket.on("disconnect", () => disconnects++);
  p.socket.onAny((k, data) => (bytes += JSON.stringify(data).length));
  p.socket.on("room", (r) => {
    p.room = r;
    if (r.phase === "race" && p.stage !== r.stage) {
      p.stage = r.stage;
      drive(p);
    }
  });
  p.socket.on("maze", (m) => {
    p.maze = m;
    p.dist = analyze(m).dist;
  });
  p.socket.on("self", (s) => {
    p.self = s;
    if (s.level > 1 && s.pos === 0) finished++;
    if (p.room?.phase === "race" && p.stage === p.maze.stage) drive(p);
  });
  const details = { name: "Racer " + i, avatar: i % 8 };
  const seat = code
    ? await send(p, "join", { code, ...details })
    : await send(p, "create", { mode: office, ...details });
  if (code) await send(p, "ready", { value: true });
  return seat.code;
}
function drive(p) {
  const { maze: m, self: s, room: r } = p;
  if (!m || !s || s.level !== m.level) return;
  const d = dirs.find(
    (d) =>
      m.cells[s.pos] & (1 << d) &&
      p.dist[s.pos + steps(m.n)[d]] === p.dist[s.pos] - 1,
  );
  send(p, "move", {
    seq: ++p.seq,
    d,
    match: r.match,
    level: m.level,
    stage: m.stage,
  }).catch(() => errors++);
}
try {
  const code = await join(0);
  await Promise.all(
    Array.from({ length: count - 1 }, (_, i) => join(i + 1, code)),
  );
  const start = Date.now();
  await send(users[0], "start");
  while (
    !users.every((p) => p.room?.phase === "podium" || p.room?.phase === "done")
  ) {
    if (Date.now() - start > 270000) throw Error("timeout");
    await sleep(200);
  }
  times.sort((a, b) => a - b);
  console.log({
    count,
    seconds: (Date.now() - start) / 1000,
    acks: times.length,
    errors,
    disconnects,
    finished,
    MB: bytes / 1e6,
    p50: times[Math.floor(times.length * 0.5)],
    p95: times[Math.floor(times.length * 0.95)],
  });
} finally {
  users.forEach((p) => p.socket.close());
}
