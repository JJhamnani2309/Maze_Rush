# Interview walkthrough

## A two-minute demo

1. Open the interactive demo. Move toward the glowing portal, then start Practice.
2. Create a Duel in a fresh lobby. Join on a second device using the QR code. Ready up and start. Solve one level while leaving the other racer on level one.
3. Point out the score split and that only progress is shared. Reload the guest tab to show recovery.
4. Show an Office Championship and explain how placement races keep everyone involved.
5. Open the maze tests, then trace one input through the server.

## Code tour

- **packages/maze-engine/index.js** represents a cell by a four-bit mask. North is bit zero, east bit one, south bit two, west bit three. XOR with two gives the opposite direction. A stack starts at the entrance. Pick an unvisited neighbor with a seeded random generator, open both gates and push it. Pop when trapped. Each new edge adds a new vertex, giving a spanning tree without recursion.
- **BFS** starts at the exit, checking reciprocal gates and row boundaries. It explores in layers, so the first visit gives the fewest steps on this unweighted graph. If the queue never reaches every cell, reject the layout. Follow decreasing distances from the entrance to recover one shortest path. A second flood starting along that path counts detours and their depth.
- **Difficulty** adds path length, 0.7 per turn, three per branch, one per junction and 0.2 per cell of maximum detour depth. These are adjustable heuristics. Selecting from 12 increasingly difficult percentiles avoids treating dimensions as the only challenge. Different stages can coincidentally share a layout. Identical stage seeds and level numbers reproduce the selection.
- **Complexity** for V cells and E passages is O(V+E) time and O(V) auxiliary space for each DFS or BFS pass. With K candidates, selection costs O(KV + K log K) on a bounded-degree grid and O(KV) working memory. The exceptional duplicate fallback tests up to O(V) extra edges with O(V) copying per candidate. The shared cache uses O(LV) for L reached levels. Ranking P racers costs O(P log P) per batch. Each client receives O(P) rank information, so aggregate delivery grows quadratically.
- **packages/game-core/index.js** accepts only directional intent. A server tick can approve one open passage after the rate gate. A queued direction replaces straight travel when possible. Each move increments distance. At the exit, score once, clear position and increment level. Old-level messages no longer match. Expired ticks cannot move or score.
- **apps/server/rooms.js** separates guest membership from transport. A random 24-byte token in sessionStorage lets a returning tab claim its seat. Socket IDs change. Host rights are checked on the server and transfer on disconnect. Request IDs deduplicate retries per connection. A client cannot submit its score or coordinates.
- **apps/server/tournament.js** rotates stage seeds on deadlines. Identical competitors share displayed placement, with earlier registration breaking a cutoff tie. Separate tiers keep finalists above placement players. Ranking uses stage score, solved count and the BFS table. A quarterfinal-style example with 21 people leaves 16 semifinalists and five placement racers, then four finalists and two placement groups of 12 and five.
- **apps/web/Board.jsx** caches the static track at capped device resolution. requestAnimationFrame interpolates between verified cells without changing simulation speed. React manages screens and controls. **apps/web/store.js** connects network messages to Zustand. **apps/server/db.js** keeps database work outside the movement loop.

## Questions to rehearse

**Why JavaScript and Canvas?** Shared ES modules keep client and server rules easy to inspect. Canvas avoids creating a DOM node for every cell and makes layered movement cheap. HTML remains useful for buttons, forms and rankings.

**Why not trust the client?** A modified browser could claim a win. The server knows the maze, clock, path length and travel count. A bot could still choose valid moves perfectly, which is a different threat.

**What happens on bad Wi-Fi?** Controls may feel delayed because movement waits for server approval. No burst of catch-up steps is allowed. A reconnect receives a fresh snapshot. A future version could predict locally and reconcile using the last accepted sequence number.

**How would you scale?** Route each room to one simulation owner, add shared session storage and pub/sub, and publish a smaller top list plus nearby competitors for large fields. Measure late ticks, bandwidth, p95 input latency and device frame time separately.

**What would you improve first?** Test real iOS and Android devices on shared Wi-Fi, tune difficulty with human completion times, and add durable result retries and operational metrics before public events.
