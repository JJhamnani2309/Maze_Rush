import React, { useEffect, useRef, useState } from "react";
import { sequence, steps } from "../../packages/maze-engine/index.js";
import { faces } from "./racers";
import { pace, tickMs, nextDirection } from "../../packages/game-core/index.js";
import { useGame, steer, beep } from "./store";
const preview = sequence(347)(2);
const sample = [0];
for (const d of preview.path.slice(0, 6))
  sample.push(sample.at(-1) + steps(preview.n)[d]);
const themes = [
  ["#116076", "#2bf9dd", "#132345"],
  ["#15664c", "#73f398", "#11342d"],
  ["#215e99", "#85faff", "#182f56"],
  ["#813952", "#ff9975", "#391b40"],
];
/** Render the static track once per layout, palette and physical size. */
function track(m, size, theme) {
  const layer = document.createElement("canvas");
  layer.width = layer.height = size;
  const c = layer.getContext("2d"),
    [floor, line, wall] = theme;
  const unit = size / m.n;
  c.scale(unit, unit);
  c.fillStyle = wall;
  c.fillRect(0, 0, m.n, m.n);
  for (const [width, color] of [
    [0.84, line],
    [0.78, floor],
    [0.62, "#091832"],
  ]) {
    c.lineWidth = width;
    c.lineCap = "round";
    c.strokeStyle = color;
    c.beginPath();
    m.cells.forEach((mask, i) => {
      const x = (i % m.n) + 0.5,
        y = Math.floor(i / m.n) + 0.5;
      if (mask & 2) {
        c.moveTo(x, y);
        c.lineTo(x + 1, y);
      }
      if (mask & 4) {
        c.moveTo(x, y);
        c.lineTo(x, y + 1);
      }
    });
    c.stroke();
  }
  c.fillStyle = line;
  m.cells.forEach((_, i) => {
    c.beginPath();
    c.arc((i % m.n) + 0.5, Math.floor(i / m.n) + 0.5, 0.036, 0, 7);
    c.fill();
  });
  c.strokeStyle = "white";
  c.lineWidth = 0.04;
  c.strokeRect(0.31, 0.31, 0.38, 0.38);
  return layer;
}
export function Board({
  demo = false,
  tutorial = false,
  avatar = 0,
  onFinish,
}) {
  const canvas = useRef(),
    origin = useRef(),
    pending = useRef(),
    reduced = useGame((s) => s.reduced);
  const maze = useGame((s) => (demo ? preview : s.maze));
  const pos = useGame((s) => (demo ? 0 : s.self?.pos || 0));
  const collected = useGame((s) => s.self?.collected);
  const [demoStars, setDemoStars] = useState([]);
  const taken = useRef([]);
  taken.current = demo ? demoStars : (collected ?? []);
  const [local, setLocal] = useState(0),
    posRef = useRef(0);
  posRef.current = demo ? local : pos;
  const move = (d) => {
    if (!demo) {
      const seq = steer(d);
      if (seq) pending.current = { seq, d, time: performance.now() };
      return;
    }
    if (preview.cells[local] & (1 << d)) {
      const next = local + steps(preview.n)[d];
      if (preview.stars.includes(next) && !demoStars.includes(next)) {
        setDemoStars([...demoStars, next]);
        beep(960, 2050, 0.25, 0.2);
      } else if (next !== preview.cells.length - 1)
        beep(340, 165, 0.063, 0.085);
      if (next === preview.cells.length - 1) {
        setDemoStars([]);
        beep(900);
        onFinish?.();
        setLocal(0);
      } else setLocal(next);
    }
  };
  useEffect(() => {
    const key = (e) => {
      if (e.target.matches("input,textarea") || e.metaKey || e.ctrlKey) return;
      const d = [
        "arrowup",
        "arrowright",
        "arrowdown",
        "arrowleft",
        "w",
        "d",
        "s",
        "a",
      ].indexOf(e.key.toLowerCase());
      if (d >= 0) {
        e.preventDefault();
        if (!e.repeat) move(d % 4);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (!maze) return;
    const el = canvas.current,
      c = el.getContext("2d"),
      { n } = maze;
    const theme = themes[((maze.level || 1) - 1) % 4];
    const delta = steps(n);
    const duration = demo ? pace : Math.ceil(pace / tickMs) * tickMs;
    const initial = useGame.getState().self;
    const sameLevel = initial?.level === maze.level;
    pending.current = null;
    let layer,
      frame,
      prev = demo ? posRef.current : sameLevel ? initial.pos : 0,
      travel = !demo && sameLevel ? initial.travel : 0,
      stalled,
      changed = -Infinity,
      trail = [],
      start = performance.now();
    const resize = () => {
      const size = Math.min(
        1200,
        Math.round(el.clientWidth * Math.min(2, devicePixelRatio)),
      );
      if (!size || (layer && size === el.width)) return;
      el.width = el.height = size;
      layer = track(maze, size, theme);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    const x = (i) => (i % n) + 0.5,
      y = (i) => Math.floor(i / n) + 0.5;
    let fromX = x(prev),
      fromY = y(prev);
    function paint(t) {
      frame = requestAnimationFrame(paint);
      if (!layer) return;
      let i = posRef.current;
      if (!demo && !reduced) {
        const { self, online } = useGame.getState();
        if (!self || self.level !== maze.level) return;
        const intent = pending.current;
        if (intent && (self.seq >= intent.seq || t - intent.time > 750))
          pending.current = null;
        // Hold a single predicted step until confirmed. Never advance game state.
        if (online && travel > self.travel && t - changed < 750) {
          i = prev;
        } else {
          if (travel > self.travel) stalled = self;
          i = self.pos;
          travel = self.travel;
          if (
            online &&
            (stalled !== self || pending.current) &&
            i === prev &&
            t - changed >= duration
          ) {
            const d = nextDirection(
              {
                pos: i,
                dir: self.dir ?? null,
                queued: pending.current?.d ?? self.queued ?? null,
              },
              maze,
            );
            if (d !== null) {
              i += delta[d];
              travel++;
            }
          }
        }
      }
      if (prev !== i) {
        // Retarget from the displayed point even if packets arrive in a burst.
        const fraction = Math.min(1, (t - changed) / duration);
        fromX += (x(prev) - fromX) * fraction;
        fromY += (y(prev) - fromY) * fraction;
        trail.push(prev);
        trail = trail.slice(-9);
        prev = i;
        const overrun = t - changed - duration;
        changed = !demo && overrun >= 0 && overrun < tickMs ? t - overrun : t;
      }
      const u = el.width / n,
        alpha = reduced ? 1 : Math.min(1, (t - changed) / duration);
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, el.width, el.height);
      c.globalAlpha = reduced ? 1 : Math.min(1, 0.55 + (t - start) / 320);
      c.drawImage(layer, 0, 0);
      c.globalAlpha = 1;
      c.scale(u, u);
      if (demo && !tutorial && !reduced && !i) {
        const phase = ((t - start) / 380) % 9;
        sample.forEach((v, k) => {
          c.globalAlpha = Math.max(0, 1 - Math.abs(phase - k) / 2);
          c.fillStyle = "#42fff2";
          c.beginPath();
          c.arc(x(v), y(v), 0.09, 0, 7);
          c.fill();
        });
      }
      trail.forEach((v, k) => {
        c.fillStyle = theme[1];
        c.globalAlpha = (k + 1) / 12;
        c.beginPath();
        c.arc(x(v), y(v), 0.11, 0, 7);
        c.fill();
      });
      c.globalAlpha = 1;
      c.save();
      for (const star of maze.stars) {
        if (taken.current.includes(star)) continue;
        c.save();
        c.translate(x(star), y(star));
        const r = 0.29 + (reduced ? 0 : 0.025 * Math.sin(t / 180));
        c.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = (k * Math.PI) / 5 - Math.PI / 2,
            radius = k % 2 ? r * 0.48 : r;
          c.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
        }
        c.closePath();
        c.fillStyle = "#ffbf23";
        c.strokeStyle = "#fff6af";
        c.lineWidth = 0.035;
        c.shadowColor = "#ff961c";
        c.shadowBlur = 9;
        c.fill();
        c.stroke();
        c.restore();
      }
      c.translate(n - 0.5, n - 0.5);
      c.strokeStyle = "#cdff41";
      c.lineWidth = 0.07;
      c.shadowColor = "#caff29";
      c.shadowBlur = 10;
      c.beginPath();
      c.arc(0, 0, 0.31 + (reduced ? 0 : 0.022 * Math.sin(t / 190)), 0, 7);
      c.stroke();
      c.fillStyle = "#dfff65";
      c.shadowBlur = 0;
      for (let a = 0; a < 9; a += 2)
        c.fillRect(
          (a % 3) * 0.11 - 0.165,
          Math.floor(a / 3) * 0.11 - 0.165,
          0.11,
          0.11,
        );
      c.restore();
      const px = fromX + (x(i) - fromX) * alpha,
        py = fromY + (y(i) - fromY) * alpha;
      c.translate(px, py);
      if (faces[avatar].complete)
        c.drawImage(faces[avatar], -0.45, -0.45, 0.9, 0.9);
    }
    frame = requestAnimationFrame(paint);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [maze, avatar, reduced]);
  if (!maze) return null;
  return (
    <div className="board">
      <canvas
        aria-label="Maze"
        ref={canvas}
        onPointerDown={(e) => {
          origin.current = [e.clientX, e.clientY];
          e.target.setPointerCapture(e.pointerId);
        }}
        onPointerUp={(e) => {
          if (!origin.current) return;
          let dx = e.clientX - origin.current[0],
            dy = e.clientY - origin.current[1];
          if (Math.hypot(dx, dy) < 10) {
            const box = e.target.getBoundingClientRect(),
              unit = box.width / maze.n,
              i = posRef.current;
            dx = e.clientX - box.left - ((i % maze.n) + 0.5) * unit;
            dy = e.clientY - box.top - (Math.floor(i / maze.n) + 0.5) * unit;
          }
          move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
        }}
      />
      {(!demo || tutorial) && (
        <div className="pad">
          {[3, 0, 2, 1].map((d) => (
            <button
              key={d}
              aria-label={["Up", "Right", "Down", "Left"][d]}
              onPointerDown={(e) => {
                e.preventDefault();
                move(d);
              }}
              onClick={(e) => {
                if (!e.detail) move(d);
              }}
            >
              {"↑→↓←"[d]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
