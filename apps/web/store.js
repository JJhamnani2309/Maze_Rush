import { create } from "zustand";
import { io } from "socket.io-client";
const socket = io({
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
  quiet: localStorage.quiet !== "false",
  reduced: localStorage.reduced
    ? localStorage.reduced === "true"
    : matchMedia("(prefers-reduced-motion: reduce)").matches,
}));
export const set = useGame.setState,
  get = useGame.getState;
let seq = 0,
  request = 0,
  audio;
export function beep(hz = 550) {
  if (get().quiet || !window.AudioContext) return;
  audio ??= new AudioContext();
  const o = audio.createOscillator(),
    g = audio.createGain();
  o.frequency.value = hz;
  o.connect(g);
  g.connect(audio.destination);
  g.gain.value = 0.045;
  g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.12);
  o.start();
  o.stop(audio.currentTime + 0.13);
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
  if (self.score > get().self?.score) {
    beep(880);
    notify(
      "+" + self.earned.base + " base   +" + self.earned.extra + " efficiency",
    );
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
  if (old?.phase === "race" && room.phase === "race" && rank(room) < rank(old))
    notify("Overtake!  #" + rank(room));
  if (old?.phase === "intro" && room.phase === "race") beep(720);
  set({ room, offset });
}
export function steer(d) {
  const { room, maze } = get();
  if (room?.phase === "race" && maze)
    cmd("move", {
      match: room.match,
      stage: room.stage,
      level: maze.level,
      d,
      seq: ++seq,
    });
}
