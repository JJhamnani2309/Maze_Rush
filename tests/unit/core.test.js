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
  expect(r.players.filter((p) => !p.tier)).toHaveLength(5);
  expect(r.players.filter((p) => p.tier === 1)).toHaveLength(20);
  expect(records[0].stages).toHaveLength(3);
  const rooms = new Map([
    [undefined, { ...r, players: [], viewers: [], last: 255000 }],
  ]);
  expire(rooms, 400000);
  expect(rooms.size).toBe(0);
});
it("awards a personal side-path star only once and resets it on completion", () => {
  const m = {
    n: 3,
    cells: [2, 14, 8, 0, 7, 8, 0, 3, 8],
    stars: [2, 5],
    dist: [4],
  };
  for (const p of [{}, {}]) {
    reset(p);
    let time = 1000;
    for (const d of [1, 1, 3, 1, 3]) {
      expect(input(p, m, d, time)).toBe(true);
      expect(step(p, m, time, 5000)).toBe(true);
      time += 150;
    }
    expect(p.score).toBe(8);
    expect(p.collected).toEqual([2]);
    for (const d of [2, 1, 3, 2, 1]) {
      input(p, m, d, time);
      step(p, m, time, 5000);
      time += 150;
    }
    expect(p.earned.star).toBe(16);
    expect(p.score).toBe(126);
    expect(p.collected).toEqual([]);
  }
});
it("advances 100 to 25 to 5 and keeps placement racers in their groups", () => {
  const r = {
    players: Array.from({ length: 100 }, (_, id) => ({ id })),
    mode: office,
    scale: 1,
  };
  start(r, 0);
  advance(r, 10000);
  for (const p of r.players) p.score = p.id;
  advance(r, 100000);
  expect(r.players.filter((p) => !p.tier).map((p) => p.id)).toEqual(
    Array.from({ length: 25 }, (_, i) => 75 + i),
  );
  advance(r, 110000);
  for (const p of r.players) p.score = 100 - p.id;
  advance(r, 170000);
  expect(r.players.filter((p) => !p.tier).map((p) => p.id)).toEqual([
    75, 76, 77, 78, 79,
  ]);
  expect(r.players.filter((p) => p.tier === 1)).toHaveLength(20);
  expect(r.players.filter((p) => p.tier === 2)).toHaveLength(75);
});
