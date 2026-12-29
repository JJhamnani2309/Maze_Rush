import { randomInt, randomUUID } from "node:crypto";
import { sequence } from "../../packages/maze-engine/index.js";
import { reset, standings } from "../../packages/game-core/index.js";
import { office, officeCuts } from "../../packages/shared/index.js";
export function start(r, now) {
  r.match = randomUUID();
  r.history = [];
  r.stage = 0;
  r.players.forEach((p, i) => {
    p.tier = 0;
    p.team = i % 2;
  });
  begin(r, now);
}
function begin(r, now) {
  r.get = sequence(randomInt(2 ** 32));
  r.get(2);
  r.players.forEach(reset);
  r.phase = "intro";
  r.deadline = now + (r.mode === office ? 10000 : 3000) * r.scale;
}
export function advance(r, now, save) {
  if (now < r.deadline) return;
  const cup = r.mode === office;
  if (r.phase === "intro") {
    r.phase = "race";
    r.deadline += (cup ? [90000, 60000, 60000][r.stage] : 150000) * r.scale;
  } else if (r.phase === "race") {
    const rows = standings(r.players, r.get);
    r.history.push(rows);
    if (cup && r.stage < 2) {
      const cut = officeCuts[r.stage];
      for (const row of rows.slice(cut)) {
        const p = r.players.find((x) => x.id === row.id);
        if (!p.tier) p.tier = 2 - r.stage;
      }
      r.stage++;
      begin(r, r.deadline);
    } else {
      r.phase = "podium";
      r.deadline = now + (cup ? 15000 : 0) * r.scale;
      save({ id: r.match, mode: r.mode, stages: r.history });
    }
  } else if (r.phase === "podium") {
    r.phase = "done";
    r.deadline = 0;
    r.finished = now;
  }
}
