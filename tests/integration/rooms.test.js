import { it, expect } from "vitest";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { io } from "socket.io-client";
import { attach } from "../../apps/server/rooms.js";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";

it.each(["1v1 Duel", "2v2 Team", "Quick Race"])(
  "%s membership, host migration and transport recovery",
  async (mode) => {
    const server = createServer(),
      hub = new Server(server),
      stop = attach(hub, () => {}, 0.15);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const sockets = [];
    let serial = 0;
    function client() {
      const socket = io("http://127.0.0.1:" + server.address().port, {
        forceNew: true,
        transports: ["websocket"],
      });
      sockets.push(socket);
      socket.on("room", (r) => (socket.snapshot = r));
      socket.on("maze", (m) => (socket.layout = m));
      socket.call = (op, fields = {}) =>
        socket
          .timeout(2000)
          .emitWithAck("cmd", { request: String(++serial), op, ...fields });
      return socket;
    }
    const profile = { name: "A", avatar: 1 };
    try {
      const a = client(),
        b = client();
      const seat = await a.call("create", { mode, ...profile, request: "a" });
      expect(
        await a.call("create", { mode, ...profile, request: "a" }),
      ).toEqual(seat);
      const code = seat.code;
      const second = await b.call("join", { ...profile, code, name: "B" });
      expect((await b.call("start")).error).toBe("Host only");
      if (mode === "2v2 Team")
        for (let i = 0; i < 2; i++) {
          const c = client();
          await c.call("join", { code, ...profile });
          await c.call("ready", { value: true });
        }
      await b.call("ready", { value: true });
      a.disconnect();
      await expect.poll(() => b.snapshot?.host).toBe(second.id);
      const back = client();
      expect(
        (await back.call("resume", { code, token: "f".repeat(48) })).error,
      ).toBeTruthy();
      expect((await back.call("resume", { code, token: seat.token })).id).toBe(
        seat.id,
      );
      expect((await b.call("start")).ok).toBe(true);
      await expect.poll(() => b.snapshot?.phase).toBe("race");
      expect(back.layout).toEqual(b.layout);
      if (mode === "2v2 Team")
        expect(b.snapshot.rows.map((x) => x.team).sort()).toEqual([0, 0, 1, 1]);
      const late = client();
      expect((await late.call("join", { code, ...profile })).watch).toBe(true);
      expect((await late.call("start")).error).toBeTruthy();
      expect(
        (await b.call("move", { x: 5, y: 3, score: 500 })).error,
      ).toBeTruthy();
      expect((await b.call("complete")).error).toBeTruthy();
      await sleep(100);
      expect(late.layout).toBeUndefined();
    } finally {
      stop();
      sockets.forEach((s) => s.close());
      hub.close();
    }
  },
);
