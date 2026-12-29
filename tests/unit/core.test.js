import { it, expect } from "vitest";
import {
  input,
  step,
  reset,
  bonus,
  standings,
} from "../../packages/game-core/index.js";
import { sequence } from "../../packages/maze-engine/index.js";
import { start, advance } from "../../apps/server/tournament.js";
import { expire } from "../../apps/server/rooms.js";
import { office } from "../../packages/shared/index.js";
it("rejects walls, replay, speed and late steps; awards once", () => {
  const p = {},
    m = sequence(312)(1);
  reset(p);
  expect(input(p, m, 0, 1)).toBe(false);
  let now = 1000;
  for (const d of m.path) {
    expect(input(p, m, d, now)).toBe(true);
    expect(input(p, m, d, now)).toBe(false);
    expect(step(p, m, now, now)).toBe(false);
    expect(step(p, m, now, 1e6)).toBe(true);
    expect(step(p, m, now + 10, 1e6)).toBe(false);
    now += 150;
  }
  expect(p.score).toBe(125);
  expect(p.level).toBe(2);
  expect(step(p, m, now, 1e6)).toBe(false);
  expect(bonus(20, 40)).toBe(12);
});
it("ties share rank; join order breaks cut ties across odd field", () => {
  const r = {
    players: Array.from({ length: 101 }, (_, id) => ({ id })),
    mode: office,
    scale: 1,
  };
  start(r, 0);
  expect(standings(r.players, r.get).at(-1).rank).toBe(1);
  const records = [];
  for (const now of [10000, 100000, 110000, 170000, 180000, 240000, 255000])
    advance(r, now, (x) => records.push(x));
  expect(r.phase).toBe("done");
  expect(r.players.filter((p) => !p.tier)).toHaveLength(4);
  expect(r.players.filter((p) => p.tier === 1)).toHaveLength(12);
  expect(records[0].stages).toHaveLength(3);
  const rooms = new Map([
    [undefined, { ...r, players: [], viewers: [], last: 255000 }],
  ]);
  expire(rooms, 400000);
  expect(rooms.size).toBe(0);
});
