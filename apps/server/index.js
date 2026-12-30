import { networkInterfaces } from "node:os";
import express from "express";
import { createServer } from "node:http";
import { Server } from "socket.io";
import { attach } from "./rooms.js";
import { save, recent } from "./db.js";
const app = express(),
  server = createServer(app);
const publicOrigins = (process.env.PUBLIC_ORIGIN || "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
const io = new Server(server, {
  maxHttpBufferSize: 4096,
  serveClient: false,
  cors: { origin: publicOrigins },
  allowRequest: (req, cb) => {
    try {
      const origin = req.headers.origin;
      cb(
        null,
        !origin ||
          new URL(origin).host === req.headers.host ||
          publicOrigins.includes(origin),
      );
    } catch {
      cb(null, false);
    }
  },
});
attach(
  io,
  (r) => save(r).catch((e) => console.error("Persistence failed", e.message)),
  process.env.NODE_ENV === "test" ? Number(process.env.TEST_SCALE) || 1 : 1,
);
app.disable("x-powered-by");
app.get("/invite-host", (req, res) => {
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(req.hostname);
  const interfaces = Object.entries(networkInterfaces()).sort(
    ([a], [b]) => Number(b.startsWith("wl")) - Number(a.startsWith("wl")),
  );
  const address = interfaces
    .flatMap(([, ips]) => ips)
    .find(
      (x) =>
        x.family === "IPv4" &&
        !x.internal &&
        /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(x.address),
    );
  res.json({ host: local ? address?.address : null });
});
app.get("/health", (_, res) => res.json({ ok: true }));
app.get("/recent", async (_, res) => res.json(await recent()));
if (process.argv.includes("--dev")) {
  const { createServer } = await import("vite");
  app.use(
    (await createServer({ server: { middlewareMode: true, hmr: { server } } }))
      .middlewares,
  );
} else app.use(express.static("dist"));
server.listen(Number(process.env.PORT) || 3000, "0.0.0.0", () =>
  console.log("Maze Rush ready", server.address().port),
);
