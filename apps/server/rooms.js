import { randomBytes, randomInt } from "node:crypto";
import { z } from "zod";
import { modes } from "../../packages/shared/index.js";
import {
  input,
  step,
  reset,
  standings,
  tickMs,
} from "../../packages/game-core/index.js";
import { start, advance } from "./tournament.js";
const code = z.string().regex(/^[A-Z0-9]{6}$/);
const profile = {
  name: z.string().trim().min(1).max(16),
  avatar: z.number().int().min(0).max(7),
};
const commands = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("create"),
    mode: z.enum(Object.keys(modes)),
    ...profile,
  }),
  z.strictObject({ op: z.literal("join"), code, ...profile }),
  z.strictObject({
    op: z.literal("resume"),
    code,
    token: z.string().length(48),
  }),
  z.strictObject({ op: z.literal("ready"), value: z.boolean() }),
  z.strictObject({
    op: z.literal("move"),
    seq: z.int().positive(),
    stage: z.int(),
    match: z.uuid(),
    level: z.int(),
    d: z.int().min(0).max(3),
  }),
  ...["start", "leave", "rematch"].map((op) =>
    z.strictObject({ op: z.literal(op) }),
  ),
]);
const active = (r) => r.players.filter((p) => p.online);
function requireRule(condition, msg) {
  if (!condition) throw Error(msg);
}
export function expire(rooms, now) {
  for (const r of rooms.values()) {
    if (
      (!active(r).length && now - r.last > 90000) ||
      (r.finished && now - r.finished > 900000) ||
      now - r.created > 7200000
    ) {
      rooms.delete(r.code);
      for (const p of [...r.players, ...r.viewers]) {
        p.socket?.emit("expired");
        if (p.socket) p.socket.data.member = null;
      }
    }
  }
}
export function attach(io, save, scale = 1) {
  const rooms = new Map();
  function detach(s, leave = false) {
    const member = s.data.member;
    if (!member) return;
    const { r, p } = member;
    s.data.member = null;
    p.socket = null;
    p.online = false;
    p.off = Date.now();
    p.dir = p.queued = null;
    if (p.watch) r.viewers.delete(p);
    if (leave && r.phase === "lobby")
      r.players = r.players.filter((x) => x !== p);
    if (leave) p.token = null;
    if (p.id === r.host) {
      r.host = active(r)[0]?.id;
      r.roster = (r.roster || 0) + 1;
    }
    r.last = Date.now();
    r.dirty = true;
  }
  function sendPlayer(r, p) {
    const m = r.get(p.level);
    if (p.maze !== m) {
      p.socket.emit("maze", {
        cells: m.cells,
        stars: m.stars,
        n: m.n,
        level: p.level,
        stage: r.stage,
      });
      p.maze = m;
      const get = r.get;
      setImmediate(() => get(p.level + 1));
    }
    p.socket.emit("self", {
      pos: p.pos,
      dir: p.dir,
      queued: p.queued,
      score: p.score,
      seq: p.seq,
      level: p.level,
      earned: p.earned,
      collected: p.collected,
      travel: p.travel,
      streak: p.streak,
    });
  }
  function sync(r, now) {
    const rows =
      r.phase === "lobby"
        ? r.players.map(({ id, name, avatar, online, ready }) => ({
            id,
            name,
            avatar,
            online,
            ready,
          }))
        : standings(r.players, r.get);
    const snapshot = {
      rows,
      mode: r.mode,
      code: r.code,
      host: r.host,
      phase: r.phase,
      stage: r.stage,
      deadline: r.deadline,
      now,
      match: r.match,
    };
    for (const p of [...active(r), ...r.viewers]) {
      const s = p.socket;
      if (!s) continue;
      if (r.phase !== "lobby" && !p.watch && !p.maze) sendPlayer(r, p);
      if (p.results !== r.history.length) {
        s.emit("history", r.history);
        p.results = r.history.length;
      }
      // Stable roster metadata only travels with a full snapshot.
      if (
        r.phase === "race" &&
        p.roster === r.roster &&
        p.race === r.match + ":" + r.stage
      ) {
        s.emit(
          "progress",
          rows.map((x) => [
            x.id,
            x.rank,
            x.level,
            x.score,
            x.progress,
            +x.online,
          ]),
        );
      } else {
        s.emit("room", snapshot);
        p.roster = r.roster;
        p.race = r.phase === "race" ? r.match + ":" + r.stage : null;
      }
    }
    r.dirty = false;
    r.sent = now;
  }
  function command(s, c) {
    const now = Date.now();
    if (["join", "create", "resume"].includes(c.op)) {
      requireRule(!s.data.member, "Already joined");
      let r = rooms.get(c.code);
      if (c.op === "create") {
        requireRule(rooms.size < 300, "Server full");
        let key;
        do
          key = Array.from(
            { length: 6 },
            () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
          ).join("");
        while (rooms.has(key));
        r = {
          mode: c.mode,
          code: key,
          created: now,
          phase: "lobby",
          players: [],
          viewers: new Set(),
          serial: 0,
          history: [],
          scale,
        };
        rooms.set(key, r);
      }
      requireRule(r, "Room not found");
      let p;
      if (c.op === "resume") {
        p = r.players.find((x) => x.token === c.token);
        requireRule(p, "Session expired");
        if (p.socket) {
          p.socket.data.member = null;
          p.socket.emit("expired");
        }
      } else {
        const watch =
          r.phase !== "lobby" || r.players.length >= modes[r.mode][1];
        requireRule(!watch || r.viewers.size < 32, "Spectator seats full");
        p = {
          name: c.name,
          avatar: c.avatar,
          id: ++r.serial,
          token: randomBytes(24).toString("hex"),
          watch,
          ready: c.op === "create",
        };
        if (watch) r.viewers.add(p);
        else r.players.push(p);
      }
      Object.assign(p, {
        socket: s,
        online: true,
        race: null,
        maze: null,
        results: -1,
      });
      s.data.member = { r, p };
      if (!p.watch && !r.host) {
        r.host = p.id;
        r.roster = (r.roster || 0) + 1;
      }
      if (r.mode === "Practice" && r.phase === "lobby") start(r, now);
      r.last = now;
      r.dirty = true;
      return { id: p.id, code: r.code, token: p.token, watch: p.watch };
    }
    const member = s.data.member;
    requireRule(member, "Join a room first");
    const { r, p } = member;
    if (c.op === "leave") {
      detach(s, true);
      return;
    }
    requireRule(!p.watch, "Spectator");
    if (c.op === "move") {
      requireRule(
        r.phase === "race" &&
          now < r.deadline &&
          c.stage === r.stage &&
          c.match === r.match &&
          c.level === p.level,
        "Race changed",
      );
      requireRule(input(p, r.get(p.level), c.d, c.seq), "Blocked turn");
      return;
    }
    if (c.op === "ready") {
      requireRule(r.phase === "lobby", "Already started");
      p.ready = c.value;
    } else {
      requireRule(p.id === r.host, "Host only");
      if (c.op === "rematch") {
        requireRule(r.phase === "done" || r.phase === "podium", "Finish first");
        r.players = active(r);
        r.finished = null;
        r.phase = "lobby";
        r.history = [];
        r.stage = 0;
        for (const x of r.players) {
          reset(x);
          x.ready = true;
          x.maze = null;
        }
        if (r.players.length >= modes[r.mode][0]) start(r, now);
      } else {
        requireRule(
          r.phase === "lobby" && active(r).length >= modes[r.mode][0],
          "Waiting for racers",
        );
        requireRule(
          active(r).every((x) => x.ready || x === p),
          "Waiting for ready",
        );
        r.players = active(r);
        start(r, now);
      }
    }
    r.dirty = true;
  }
  io.on("connection", (s) => {
    let budget = 60,
      stamp = Date.now();
    const responses = new Map();
    s.on("cmd", (data, ack) => {
      if (typeof ack !== "function") return;
      const now = Date.now();
      budget = Math.min(60, budget + (now - stamp) * 0.03);
      stamp = now;
      if (--budget < 0) {
        budget = 0;
        return ack({ error: "Slow down" });
      }
      const { request, ...payload } = data || {};
      if (typeof request !== "string" || request.length > 64)
        return ack({ error: "Invalid request" });
      if (responses.has(request)) return ack(responses.get(request));
      const parsed = commands.safeParse(payload);
      let reply;
      try {
        reply = parsed.success
          ? { ok: true, ...command(s, parsed.data) }
          : { error: "Check your name and room code" };
      } catch (e) {
        reply = { error: e.message };
      }
      responses.set(request, reply);
      if (responses.size > 64) responses.delete(responses.keys().next().value);
      ack(reply);
    });
    s.on("disconnect", () => detach(s));
  });
  const timer = setInterval(() => {
    const now = Date.now();
    expire(rooms, now);
    for (const r of rooms.values()) {
      if (r.phase === "lobby") {
        const count = r.players.length;
        r.players = r.players.filter((p) => p.online || now - p.off < 30000);
        if (count !== r.players.length) r.dirty = true;
      } else if (r.deadline && now >= r.deadline) {
        advance(r, now, save);
        r.dirty = true;
        if (r.phase === "intro") for (const p of r.players) p.maze = null;
      }
      if (r.phase === "race")
        for (const p of r.players) {
          if (p.online && step(p, r.get(p.level), now, r.deadline)) {
            sendPlayer(r, p);
            r.dirty = true;
          }
        }
      if (
        (r.dirty && (r.phase !== "race" || now - (r.sent || 0) >= 200)) ||
        now - r.sent >= 3000
      )
        sync(r, now);
    }
  }, tickMs);
  return () => clearInterval(timer);
}
