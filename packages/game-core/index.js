import { steps, dirs } from "../maze-engine/index.js";
export const starPoints = 8;
export const pace = 125;
export const tickMs = 20;
export const base = (l) => Math.min(600, 50 + 50 * l);
export const bonus = (shortest, actual) =>
  Math.min(25, Math.floor((25 * shortest) / actual));
export function reset(p) {
  Object.assign(p, {
    level: 1,
    pos: 0,
    travel: 0,
    score: 0,
    collected: [],
    streak: 0,
    earned: null,
    dir: null,
    queued: null,
    next: 0,
    seq: 0,
  });
}
/** Input changes intent only. One subsequent turn can be buffered. */
export function input(p, m, d, seq) {
  if (!Number.isInteger(d) || d < 0 || d > 3 || seq <= p.seq) return false;
  p.seq = seq;
  if (p.dir === null && !(m.cells[p.pos] & (1 << d))) return false;
  if (p.queued !== null && p.dir === null) p.dir = p.queued;
  p.queued = d;
  return true;
}
/** Shared by the simulation and the board's one-cell visual preview. */
export function nextDirection(p, m) {
  const mask = m.cells[p.pos],
    open = (d) => d !== null && mask & (1 << d);
  if (open(p.queued)) return p.queued;
  return open(p.dir) && dirs.filter(open).length <= 2 ? p.dir : null;
}
/** A single authoritative cell step, with no catch-up burst on server stalls. */
export function step(p, m, now, end) {
  if (now >= end || now < p.next) return false;
  const d = nextDirection(p, m);
  if (d === null) {
    p.dir = p.queued = null;
    return false;
  }
  if (d === p.queued) p.queued = null;
  p.dir = d;
  p.next = now + pace;
  p.pos += steps(m.n)[d];
  p.travel++;
  if (m.stars.includes(p.pos) && !p.collected.includes(p.pos)) {
    p.collected.push(p.pos);
    p.score += starPoints;
  }
  if (p.pos === m.cells.length - 1) {
    const extra = bonus(m.dist[0], p.travel);
    p.earned = {
      level: p.level,
      base: base(p.level),
      extra,
      star: p.collected.length * starPoints,
    };
    p.score += p.earned.base + extra;
    p.streak = extra === 25 ? p.streak + 1 : 0;
    p.level++;
    p.collected = [];
    p.travel = p.pos = 0;
    p.dir = p.queued = null;
  }
  return true;
}
export const compare = (a, b) =>
  a.tier - b.tier || b.score - a.score || b.level - a.level || a.left - b.left;
export function standings(players, get) {
  const rows = players
    .map(
      ({ id, name, avatar, team, tier, level, pos, score, online, ready }) => {
        const m = get(level),
          left = m.dist[pos];
        return {
          id,
          name,
          avatar,
          team,
          tier,
          level,
          score,
          online,
          ready,
          left,
          progress: Math.max(0, Math.round(100 * (1 - left / m.dist[0]))),
        };
      },
    )
    .sort((a, b) => compare(a, b) || a.id - b.id);
  rows.forEach((r, i) => {
    r.rank = i && !compare(r, rows[i - 1]) ? rows[i - 1].rank : i + 1;
  });
  return rows;
}
