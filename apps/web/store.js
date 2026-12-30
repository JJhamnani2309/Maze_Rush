import { starPoints } from "../../packages/game-core/index.js";
import { create } from "zustand";
import { io } from "socket.io-client";
const socket = io(import.meta.env.VITE_SERVER_URL || undefined, {
  transports: ["websocket", "polling"],
  tryAllTransports: true,
});
const invite = new URLSearchParams(location.search).get("room");
const home = {
  room: null,
  me: null,
  self: null,
  maze: null,
  history: [],
  screen: "home",
  error: "",
};
export const useGame = create(() => ({
  ...home,
  screen: invite ? "join" : "home",
  code: invite || "",
  online: false,
  name: localStorage.nick || "",
  avatar: Number(localStorage.avatar) || 0,
  mode: "Quick Race",
  quiet: localStorage.quiet === "true",
  reduced: localStorage.reduced
    ? localStorage.reduced === "true"
    : matchMedia("(prefers-reduced-motion: reduce)").matches,
}));
export const set = useGame.setState,
  get = useGame.getState;
let seq = 0,
  request = 0,
  audio;
// Unlock Web Audio in a real gesture before network-driven events arrive.
function unlock() {
  if (get().quiet || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state !== "running") audio.resume().catch(() => {});
}
for (const event of ["pointerdown", "touchend", "keydown", "click"])
  window.addEventListener(event, unlock, { capture: true, passive: true });
export function beep(hz = 550, end = hz * 1.4, length = 0.14, volume = 0.14) {
  if (get().quiet) return;
  unlock();
  if (!audio) return;
  const t = audio.currentTime,
    o = audio.createOscillator(),
    g = audio.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(hz, t);
  o.frequency.exponentialRampToValueAtTime(end, t + length);
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(volume, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.001, t + length);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + length + 0.01);
}
export function breakdown(earned) {
  return (
    "+" +
    earned.base +
    " base · +" +
    earned.extra +
    " efficiency" +
    (earned.star ? " · ★ +" + earned.star : "")
  );
}
export function cmd(op, fields = {}) {
  const data = { op, request: String(++request), ...fields };
  if (!socket.connected) {
    set({ error: "Reconnecting…" });
    return;
  }
  const send = (retry) =>
    socket.timeout(3500).emit("cmd", data, (err, res) => {
      if (err && retry && socket.connected && op !== "move") return send(false);
      if (op === "move") return;
      if (err || res.error) {
        if (op === "resume") clear();
        return set({ error: res?.error || "Connection timed out. Try again." });
      }
      set({ error: "" });
      if (res.id) {
        if (!res.watch)
          sessionStorage.seat = JSON.stringify({
            code: res.code,
            token: res.token,
          });
        set({ me: res, screen: "game" });
        history.replaceState({}, "", "/");
      }
    });
  send(true);
}
function clear() {
  sessionStorage.removeItem("seat");
  set(home);
  history.replaceState({}, "", "/");
}
export function leave() {
  cmd("leave");
  clear();
}
socket.on("expired", () => {
  clear();
  set({ error: "Room expired or opened in another tab." });
});
socket.on("connect", () => {
  set({ online: true, error: "" });
  if (sessionStorage.seat) cmd("resume", JSON.parse(sessionStorage.seat));
  else if (get().me?.watch)
    cmd("join", {
      code: get().me.code,
      name: get().name,
      avatar: get().avatar,
    });
});
socket.on("disconnect", () => set({ online: false }));
socket.on("connect_error", () => set({ online: false }));
socket.on("history", (history) => set({ history }));
socket.on("maze", (maze) => set({ maze }));
socket.on("self", (self) => {
  seq = Math.max(seq, self.seq);
  const prev = get().self;
  if (prev && self.level > prev.level && self.earned) {
    beep(430, 1480, 0.38, 0.22);
    notify(breakdown(self.earned));
  } else if (prev && self.collected.length > prev.collected.length) {
    beep(960, 2050, 0.25, 0.2);
    notify("★ Gold star +" + starPoints + " pts");
  } else if (prev && self.travel > prev.travel) {
    beep(340, 165, 0.063, 0.085);
  }
  set({ self });
});
let timer;
function notify(toast) {
  set({ toast });
  clearTimeout(timer);
  timer = setTimeout(() => set({ toast: "" }), 2600);
}
socket.on("progress", (updates) => {
  const room = get().room;
  if (!room) return;
  const index = new Map(room.rows.map((x) => [x.id, x]));
  const rows = updates.map(([id, rank, level, score, progress, online]) => ({
    ...index.get(id),
    rank,
    level,
    score,
    progress,
    online,
  }));
  receive({ ...room, rows }, get().offset);
});
socket.on("room", (room) => receive(room, room.now - Date.now()));
function receive(room, offset) {
  const { room: old, me } = get();
  const rank = (r) => r?.rows.find((x) => x.id === me?.id)?.rank;
  if (
    old?.phase === "race" &&
    room.phase === "race" &&
    rank(room) < rank(old) &&
    !get().toast
  )
    notify("Overtake!  #" + rank(room));
  if (old?.phase === "intro" && room.phase === "race") beep(720);
  if (old?.phase === "race" && room.phase !== "race") {
    beep(760, 230, 0.45, 0.2);
    clearTimeout(timer);
    set({ toast: "" });
  }
  set({ room, offset });
}
export function steer(d) {
  const { room, maze } = get();
  if (room?.phase === "race" && maze && socket.connected) {
    cmd("move", {
      match: room.match,
      stage: room.stage,
      level: maze.level,
      d,
      seq: ++seq,
    });
    return seq;
  }
}
