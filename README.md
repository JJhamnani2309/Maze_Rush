# Maze Rush

**A real-time multiplayer maze racing game built for competitive office tournaments.**

Maze Rush turns a simple maze race into a multiplayer competition. Players enter a room, race through procedurally generated mazes, earn points, and compete to qualify for the next tournament round.

Designed for quick matches and large office competitions, Maze Rush supports up to **128 players** in a single championship.

## Game Modes

- **Quick Race:** Compete against 2–8 players in a maze race.
- **1v1 Duel:** Challenge another player in a head-to-head match.
- **2v2 Team:** Work with a teammate and race against another team.
- **Office Championship:** A multi-round tournament supporting 2–128 players.
- **Practice:** Play solo and improve your maze-solving skills.

### Office Championship

The championship follows a qualification-based tournament format:

| Round | Duration | Players Advancing |
|---|---:|---:|
| Qualification | 90 seconds | Top 25 |
| Semifinal | 60 seconds | Top 5 |
| Grand Final | 60 seconds | Winner determined |

Players who do not qualify continue to receive placement rankings, so everyone has a final standing.

## Features

- Real-time multiplayer gameplay using Socket.IO.
- Procedurally generated mazes ranging from 5×5 to 15×15.
- Shared seeded maze sequences to ensure fair competition.
- Multiple game modes, including team and tournament formats.
- Room codes for joining multiplayer matches.
- Server-authoritative movement and scoring.
- Live player positions and leaderboard updates.
- Reconnection support to resume an existing seat.
- Mobile-friendly controls with swipe, tap, and directional buttons.
- Practice mode for solo gameplay.

## Tech Stack

### Frontend
- React 19
- Vite 7
- Tailwind CSS 4
- Zustand
- Motion
- Lucide React
- HTML Canvas

### Backend
- Node.js
- Express 5
- Socket.IO
- Zod

### Database
- PostgreSQL
- Drizzle ORM

### Testing
- Vitest
- Playwright

## How It Works

### Maze Generation

Maze Rush uses an iterative randomized depth-first search algorithm to generate maze layouts.

The maze engine evaluates multiple seeded candidates and uses a difficulty heuristic based on:

- Shortest path length
- Number of turns
- Junctions
- Misleading branches

Reverse BFS is used to calculate shortest paths. Seeded generation ensures that players competing in the same round receive the same maze sequence.

### Multiplayer Architecture

The backend is authoritative for gameplay and tournament state.

- Clients send directional movement inputs.
- The server validates movement commands and sequence numbers.
- Movement is checked against legal paths and movement constraints.
- The server manages room state, scoring, deadlines, and tournament progression.
- Socket.IO broadcasts player and leaderboard updates to connected clients.

This keeps gameplay state consistent across players and prevents clients from independently deciding match outcomes.

### Scoring and Rankings

Players earn points through maze completion and performance.

Scoring includes completion rewards, efficiency bonuses, and optional star collection bonuses.

Leaderboards use tournament tier, score, completed levels, and remaining distance to determine rankings.

## Getting Started

### Requirements

- Node.js 22.13+
- pnpm 11.25.0+

### Installation

Clone the repository:

```bash
git clone https://github.com/JJhamnani2309/Maze_Rush.git
cd Maze_Rush
```

Install dependencies:

```bash
pnpm install --frozen-lockfile
```

### Environment Variables

Configure the environment variables for the frontend and backend.

**Backend**

```env
PUBLIC_ORIGIN=http://localhost:5173
DATABASE_URL=
```

`PUBLIC_ORIGIN` specifies the allowed frontend origin. Additional origins can be provided as a comma-separated list.

`DATABASE_URL` is optional. When configured, PostgreSQL is used for persistent match history.

**Frontend**

```env
VITE_SERVER_URL=http://localhost:3000
```

Set this to the backend URL when deploying the frontend and backend separately.

### Run Locally

Start the development servers:

```bash
pnpm dev
```

Build the applications:

```bash
pnpm build
```

Start the production server:

```bash
pnpm start
```

## Testing

Run unit tests:

```bash
pnpm test
```

Run end-to-end tests:

```bash
pnpm e2e
```

Playwright browser installation may be required before running end-to-end tests.

## Deployment

Maze Rush uses a split deployment setup:

- **Frontend:** Vercel
- **Backend:** Railway
- **Database:** Optional PostgreSQL

Configure the following environment variables:

**Railway (Backend)**

```env
PUBLIC_ORIGIN=https://your-vercel-domain.vercel.app
DATABASE_URL=your-postgresql-connection-string
```

**Vercel (Frontend)**

```env
VITE_SERVER_URL=https://your-railway-domain.up.railway.app
```

After changing frontend environment variables, redeploy the Vercel application so the updated values are included in the build.

## Persistence

PostgreSQL is optional.

Without a database, completed match podiums are retained in backend memory, up to the most recent 20 matches. This history is lost when the backend restarts.

With PostgreSQL configured, completed match history can persist across backend restarts.

## Project Structure

```text
Maze_Rush/
├── apps/
│   ├── web/          # React frontend
│   └── server/       # Express and Socket.IO backend
├── packages/
│   └──              # Shared game logic and utilities
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

## License

See the repository for licensing information.