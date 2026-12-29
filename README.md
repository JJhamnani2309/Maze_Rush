# Maze Rush

Race from the white start marker in the upper left to the lime portal in the lower right. Everyone gets the same sequence in a stage. Finishing a maze advances only that racer.

## Run on a laptop and phones

Node 22.13+ and pnpm 11.25.0. No account, database or API key is needed.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

Open http://localhost:3000 on the host. For a phone on the same trusted Wi-Fi, use the laptop's private IPv4 address on port 3000. Share the room code with other players. Verify it with `ip -4 -brief address` if using VPNs or multiple adapters. Client isolation on guest networks can prevent connections. The server listens on all interfaces. Avoid public Wi-Fi and port forwarding. Use nicknames, as recent podiums are visible to anyone with access.

For development run `pnpm dev` instead. Express serves the React application through Vite middleware on the same port. Set PORT to change it. Health check at /health. Production serves the compiled dist/ assets. On the original Fedora laptop, a transient user service was started for local play. Check with `systemctl --user is-active maze-rush`. Stop with `systemctl --user stop maze-rush` before starting another process on port 3000. After logout or reboot run `pnpm start` again.

## Play

- Try Practice solo, or create a room, select an avatar and share the code. Guests tap Ready and the host starts. A single tab holds one seat. Use separate browser contexts when simulating different players.
- Swipe, tap relative to your racer, use the buttons, WASD or arrows. One input glides straight until a wall or junction. Queue a turn before it opens. On portrait phones the arrows form a cross or a compact inverted T. Effects start after interaction and the speaker button remembers your mute preference. The landing preview and tutorial move one cell at a time.
- Quick Race supports 2–8, Duel two, Team Race four. Each lasts 150 seconds. Team seats alternate Coral and Violet in join order, highest combined score wins. Equal team totals draw.
- Complete 5×5, 7×7, 9×9, 11×11, 13×13 then 15×15 layouts. Base points start at 100 and rise by 50 to 600. Bonus is floor(25 × shortest steps / actual steps), up to 25. Backtracking hurts efficiency. Each optional star gives every racer 8 points once. Separate branches hold up to one star on 5×5 and 7×7, two on 9×9 and 11×11, three on 13×13 and four on 15×15. Taking the detour still counts toward travel distance. Some layouts have no accessible branch before the portal.
- Rank by score, completed levels, then fewer remaining steps on the same layout. Equal results share rank. The live room leaderboard lists every racer. On mobile, tap the leader strip to see everyone. The track shows estimated progress from remaining path distance, without revealing positions.

## Office Championship

2–128 configured seats. Ten seconds of introduction precede each stage. Qualification lasts 90 seconds, semifinal 60, grand final 60. The podium appears at 240 seconds and remains available after a 15-second ceremony. Rematches are host-controlled. Top 25 then top five advance, or all remaining contenders if fewer. Exact cut ties use earlier join order. Each stage resets scores and uses a fresh common sequence. Qualifying-round exits compete for places 26 onward, semifinal exits for places 6–25. Earlier results stay available from the podium. Everyone plays simultaneously. Disconnected players keep earned results and stop moving. They can still advance on rank. Inactive zero-score players are subject to the same tie rules.

Refresh in the same tab to reconnect. The first remaining connected player inherits hosting. Offline lobby seats expire after 30 seconds or when a match starts. Late arrivals and overflow join as spectators. Empty rooms expire after 90 seconds, completed rooms after 15 minutes, all rooms after two hours. Active games do not survive a process restart.

## Architecture

The React shell uses Zustand, Motion and Tailwind. Canvas draws cached walls, animated portals, trails and original SVG helmet sprites. The shared JavaScript engine runs iterative randomized DFS, reverse BFS and a branch-depth traversal. For each level the server evaluates 12 seeded candidates and compares three adjacent difficulty percentiles, favoring turns and wrong paths extending at least three cells, especially when they initially head toward the portal. Scoring combines path length, turns, junctions, misleading branches and maximum detour depth. Exact cell signatures prevent repeats within a stage. A bounded fallback can open an unused edge. Difficulty is statistical, not strictly increasing. See the interview and algorithm notes later in this README for complexity.

Express and Socket.IO own rooms, simulation and deadlines. Zod constrains commands. Clients submit directions with monotonically increasing sequence numbers. The server enforces at least 125 ms between steps and sends each player only their own maze and positions. Rankings use compact batched updates. Recent podiums use a 20-match in-memory buffer, returning up to ten. Browser bests are stored per mode and device.

## Optional PostgreSQL and future hosting

Create an empty PostgreSQL database and export DATABASE_URL in the server environment. The example file documents variables and is not loaded automatically. Run `pnpm migrate` once before `pnpm start`. The idempotent SQL in apps/server/schema.sql creates matches. Drizzle stores finished stage standings as JSONB keyed by match UUID. Writes are asynchronous and failures are logged without retries.

For a future Render deployment, use the included Dockerfile and render.yaml with one persistent web service. Supply DATABASE_URL and apply the schema before enabling persistence. Verify /health and WebSocket upgrades. Do not horizontally replicate without shared state and routing. Docker and hosting were not run. Before public use add TLS, abuse controls, retention rules and stronger guest identity. The client receives the maze and could automate solving even though the server enforces legal movement.

## Verification

```sh
pnpm test
pnpm exec playwright install chromium firefox
pnpm e2e
# Optional, against an isolated local server on port 4382
PORT=4382 pnpm start
# In a second terminal
PORT=4382 CLIENTS=100 pnpm load
```

Playwright builds and starts an isolated server on 4317. The tests shorten stage clocks without changing step speed. Screenshots are saved under output/playwright/. For the accelerated benchmark, start the isolated server with `NODE_ENV=test TEST_SCALE=0.15 PORT=4382 pnpm start`. The harness uses local WebSocket clients that follow BFS solutions, so this measures server work and acknowledgements, not rendering or real Wi-Fi capacity. It stops at podium entry. See QA.md for measured results and limitations.

## Interview walkthrough and QA

Maze cells use four-bit masks for north, east, south and west. Iterative randomized DFS opens reciprocal passages to unvisited neighbours and backtracks when trapped, producing a connected spanning tree. BFS from the exit calculates shortest distances and validates reciprocal walls. A further traversal measures branches and detours for difficulty and star placement.

For V cells and E passages, DFS and BFS each take O(V + E) time and O(V) space. Evaluating K maze candidates takes O(KV) on this bounded-degree grid, plus O(K log K) to sort ratings. The sequence cache uses O(LV) space for L reached levels. Difficulty is heuristic and may fluctuate between levels.

The server validates room membership, maze, stage, sequence number, walls, movement rate and deadline. It calculates distance, star pickups, bonuses and score. Clients cannot submit completion or scores. A random reconnect credential preserves a seat when a socket changes. It is not an account. Host rights pass to the first remaining connected player. Each racer receives their own maze and position. Compact ranking broadcasts still require work proportional to players times recipients, so very large rooms need more scaling work.

For an interview demo, try Practice, create a Duel and join from another browser, collect a side-path star, finish a maze and refresh the guest tab. Then show the Office Championship and the automated tests.

Questions to rehearse:

- **Why JavaScript and Canvas?** Shared JavaScript rules work in browser and server modules. Canvas draws the maze efficiently. React and HTML handle the interface.
- **How does seeded randomness help?** Players who reach a level in the same stage get the same reproducible maze. New stages receive fresh seeds.
- **How would you scale?** Assign each room a simulation owner, add shared session storage and message routing, and reduce full ranking broadcasts. Measure server delay, input latency, network traffic and phone rendering separately.
- **What should be improved before a public event?** Test physical phones on the event Wi-Fi, tune difficulty using completion data, and add reliable retries and operating metrics for saved results.

The pnpm frozen lockfile install succeeded offline. Unit, integration and Playwright tests cover maze validity, stars, scoring, timing, 25-to-5 championship advancement, reconnection, mobile leaderboard scrolling through 128 seats, audio and controls. Run `pnpm test` and `pnpm e2e`.

A previous accelerated local run with 100 clients completed 22,700 movement acknowledgements with zero disconnects. Median acknowledgement was 3.57 ms and p95 was 10.74 ms. JSON payloads totalled 50.5 MB after compact updates, down from 235.7 MB. These figures predate the latest star changes and do not establish full-duration or public network capacity. A temporary PostgreSQL instance accepted the migration and stored all three stages.

WebKit, Safari, Edge, physical phones, sustained 60 FPS, Docker and public hosting are unverified. PostgreSQL is optional. Without DATABASE_URL, recent results stay in process memory. Restarting the server ends active games. The temporary laptop service must be started again with `pnpm start` after reboot.
