export const steps = (n) => [-n, 1, n, -1];
export const dirs = [0, 1, 2, 3];
/** Iterative DFS. The four low bits are open gates, clockwise from north. */
export function carve(n, seed) {
  let x = seed >>> 0;
  const random = () =>
    (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
  const cells = Array(n * n).fill(0),
    stack = [0],
    delta = steps(n);
  while (stack.length) {
    const i = stack.at(-1);
    const choices = dirs.filter(
      (d) =>
        cells[i + delta[d]] === 0 &&
        !((d === 1 && i % n === n - 1) || (d === 3 && i % n === 0)),
    );
    if (!choices.length) {
      stack.pop();
      continue;
    }
    const d = choices[Math.floor(random() * choices.length)],
      j = i + delta[d];
    cells[i] |= 1 << d;
    cells[j] |= 1 << (d ^ 2);
    stack.push(j);
  }
  return { n, cells, seed };
}
/** Reverse BFS computes exact remaining distance for every cell. */
export function analyze({ n, cells }) {
  const end = n * n - 1,
    delta = steps(n),
    dist = Array(end + 1).fill(-1),
    q = [end];
  if (cells.length !== end + 1) throw Error("size");
  dist[end] = 0;
  let junctions = 0;
  for (let k = 0; k < q.length; k++) {
    const i = q[k];
    let degree = 0;
    if (!Number.isInteger(cells[i]) || cells[i] < 1 || cells[i] > 15)
      throw Error("mask");
    for (const d of dirs)
      if (cells[i] & (1 << d)) {
        const j = i + delta[d];
        if (
          !(cells[j] & (1 << (d ^ 2))) ||
          (d === 1 && j % n === 0) ||
          (d === 3 && i % n === 0)
        )
          throw Error("walls");
        degree++;
        if (dist[j] < 0) {
          dist[j] = dist[i] + 1;
          q.push(j);
        }
      }
    if (degree > 2) junctions++;
  }
  if (q.length !== cells.length) throw Error("disconnected");
  const path = [],
    spine = new Set([0]);
  let i = 0,
    turns = 0;
  while (i !== end) {
    const d = dirs.find(
      (d) => cells[i] & (1 << d) && dist[i + delta[d]] === dist[i] - 1,
    );
    if (path.length && path.at(-1) !== d) turns++;
    path.push(d);
    i += delta[d];
    spine.add(i);
  }
  // Flood from the solution to measure branches and deepest detour.
  const work = [...spine],
    depth = dist.map((_, j) => (spine.has(j) ? 0 : -1));
  // Count each wrong turn once, only if it extends at least three cells.
  const roots = [];
  const detours = new Set(),
    tempting = new Set();
  const towardExit = [];
  let branches = 0,
    deep = 0;
  for (const j of work)
    for (const d of dirs) {
      const v = j + delta[d];
      if (cells[j] & (1 << d) && depth[v] === -1) {
        if (!depth[j]) branches++;
        depth[v] = depth[j] + 1;
        roots[v] = depth[j] ? roots[j] : j === end ? null : v;
        // East or south initially closes the visual gap to the bottom-right portal.
        if (!depth[j]) towardExit[v] = d === 1 || d === 2;
        if (depth[v] === 3 && roots[v] !== null) {
          detours.add(roots[v]);
          if (towardExit[roots[v]]) tempting.add(roots[v]);
        }
        deep = Math.max(deep, depth[v]);
        work.push(v);
      }
    }
  // Only offer a short detour before the exit. A two-step detour costs
  // at most seven efficiency points when the shortest route is >= 10.
  const maxDepth = path.length < 10 ? 1 : 2;
  // Keep one pickup per branch and spread them along the route.
  const limit = n >= 15 ? 4 : n >= 13 ? 3 : n >= 9 ? 2 : 1;
  const candidates = new Map();
  for (const j of work) {
    if (roots[j] != null && depth[j] <= maxDepth) candidates.set(roots[j], j);
  }
  const choices = [...candidates.values()];
  const count = Math.min(limit, choices.length);
  const stars = Array.from(
    { length: count },
    (_, i) => choices[Math.floor(((i + 0.5) * choices.length) / count)],
  );
  return {
    stars,
    dist,
    path,
    turns,
    branches,
    deep,
    junctions,
    detours: detours.size,
    tempting: tempting.size,
    rating: path.length + turns * 0.7 + branches * 3 + junctions + deep * 0.2,
  };
}
/** Shared lazy sequence. Pick a harder percentile as level increases. */
export function sequence(seed) {
  const seen = new Set(),
    levels = [];
  return (level) => {
    while (levels.length < level) {
      const l = levels.length + 1,
        n = Math.min(15, 3 + 2 * l),
        options = [];
      for (let k = 0; k < 12; k++) {
        const m = carve(n, (seed + Math.imul(l, 2654435761) + k) >>> 0);
        const sig = m.cells.join(",");
        if (!seen.has(sig)) options.push({ ...m, ...analyze(m), sig });
      }
      // A 15x15 tree has 196 unused internal edges. Opening any one
      // yields distinct connected alternatives, more than fit a timed race.
      if (!options.length) {
        const tree = carve(n, seed),
          delta = steps(n);
        for (let i = 0; i < n * n && !options.length; i++)
          for (const d of [1, 2]) {
            const j = i + delta[d];
            if (
              j >= n * n ||
              (d === 1 && j % n === 0) ||
              tree.cells[i] & (1 << d)
            )
              continue;
            const cells = tree.cells.slice();
            cells[i] |= 1 << d;
            cells[j] |= 1 << (d ^ 2);
            const sig = cells.join(","),
              m = { n, cells, seed, extraEdge: [i, d] };
            if (!seen.has(sig)) options.push({ ...m, ...analyze(m), sig });
          }
      }
      options.sort((a, b) => a.rating - b.rating);
      // Stay close to the level's original band, favoring real choices
      // over extra walking. At the top end compare the three hardest layouts.
      const last = options.length - 1;
      const target = Math.floor(last * Math.min(1, 0.1 + l * 0.07));
      const band = options.slice(
        Math.max(0, Math.min(target, last - 2)),
        target + 3,
      );
      const challenge = (m) =>
        m.rating + 8 * m.detours + 14 * m.tempting + m.turns;
      const chosen = band.sort((a, b) => challenge(b) - challenge(a))[0];
      if (!chosen) throw Error("Sequence exhausted");
      seen.add(chosen.sig);
      levels.push(chosen);
    }
    return levels[level - 1];
  };
}
