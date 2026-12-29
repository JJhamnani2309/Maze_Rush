import { it, expect } from "vitest";
import {
  sequence,
  carve,
  analyze,
  steps,
} from "../../packages/maze-engine/index.js";
it("validates 3000 selected layouts and their paths", () => {
  const sum = Array(10).fill(0),
    start = performance.now();
  for (let seed = 0; seed < 300; seed++) {
    const next = sequence(seed),
      seen = new Set();
    for (let l = 1; l <= 10; l++) {
      const m = next(l);
      expect(m.n).toBe(Math.min(15, 3 + 2 * l));
      expect(new Set(m.stars).size).toBe(m.stars.length);
      expect(m.stars.length).toBeLessThanOrEqual(
        [1, 1, 2, 2, 3, 4][Math.min(l, 6) - 1],
      );
      for (const star of m.stars) {
        let cell = 0;
        expect(m.path.some((d) => (cell += steps(m.n)[d]) === star)).toBe(
          false,
        );
      }
      expect(seen.has(m.sig)).toBe(false);
      seen.add(m.sig);
      expect(carve(m.n, m.seed).cells).toEqual(m.cells);
      expect(m.dist.every((v) => v >= 0)).toBe(true);
      expect(m.path.reduce((i, d) => i + steps(m.n)[d], 0)).toBe(m.n * m.n - 1);
      sum[l - 1] += m.path.length;
    }
  }
  console.log(
    "3000 selected, 36000 candidates, ms",
    performance.now() - start,
    "mean steps",
    sum.map((v) => +(v / 300).toFixed(1)),
  );
  expect(sum[9]).toBeGreaterThan(sum[5]);
  expect(analyze({ n: 2, cells: [2, 12, 2, 9] }).dist[0]).toBe(2);
  expect(() => analyze({ n: 2, cells: [2, 4, 2, 9] })).toThrow();
}, 30000);
