import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { motion, MotionConfig } from "motion/react";
import {
  Volume2,
  VolumeX,
  Flag,
  Plus,
  Users,
  ArrowRight,
  History,
  Activity,
  Play,
  Trophy,
  ChevronLeft,
} from "lucide-react";
import "@fontsource/russo-one/latin.css";
import "@fontsource/dm-sans/latin-600.css";
import "./style.css";
import { useGame, set, cmd, leave, beep, breakdown } from "./store";
import { Board } from "./Board";
import { faces, racers as avatars } from "./racers";
function Face({ id }) {
  return <img alt={avatars[id]} className="face" src={faces[id].src} />;
}
import {
  modes,
  office,
  officeCuts,
  arenas,
  stages,
} from "../../packages/shared/index.js";

function Header() {
  const { quiet, reduced, screen, room } = useGame();
  return (
    <header>
      <b>
        <span>///</span> MAZE RUSH
      </b>
      <div className="flex gap-2">
        {screen === "home" && (
          <button
            title="Recent podiums"
            onClick={() => set({ screen: "history" })}
          >
            <History />
          </button>
        )}
        <button
          title="Reduce motion"
          aria-pressed={reduced}
          onClick={() => {
            localStorage.reduced = !reduced;
            set({ reduced: !reduced });
          }}
        >
          <Activity />
        </button>
        <button
          title={quiet ? "Enable sound" : "Mute"}
          aria-label={quiet ? "Enable sound" : "Mute"}
          onClick={() => {
            localStorage.quiet = !quiet;
            set({ quiet: !quiet });
            beep();
          }}
        >
          {quiet ? <VolumeX /> : <Volume2 />}
        </button>
        {room && <button onClick={leave}>Leave</button>}
      </div>
    </header>
  );
}
function Home() {
  const { avatar } = useGame();
  return (
    <main className="hero">
      <section>
        <div className="tag">
          <i /> MULTIPLAYER ARCADE
        </div>
        <h1>
          MAZE
          <br />
          <em>RUSH</em>
        </h1>
        <p>Race the clock. Outrun your team.</p>
        <button className="cta" onClick={() => set({ screen: "create" })}>
          <Plus /> Create room <ArrowRight className="ml-auto" />
        </button>
        <button className="wide" onClick={() => set({ screen: "join" })}>
          <Users /> Join room <ArrowRight className="ml-auto" />
        </button>
        <div className="flex justify-between">
          <button
            className="link"
            onClick={() =>
              cmd("create", {
                mode: "Practice",
                name: localStorage.nick || "Rookie",
                avatar,
              })
            }
          >
            <Play /> Practice
          </button>
          <button className="link" onClick={() => set({ screen: "tutorial" })}>
            How to play ↗
          </button>
        </div>
      </section>
      <article>
        <div className="label">
          <span>01 / NEON DISTRICT</span>
          <span>LIVE DEMO</span>
        </div>
        <Board demo avatar={avatar} />
        <div className="legend">
          <span>
            <Face id={avatar} /> You
          </span>
          <span>Swipe or use arrows</span>
          <span className="lime">▦ Exit</span>
        </div>
      </article>
    </main>
  );
}
function Setup() {
  const { screen, name, avatar, mode, code } = useGame();
  const join = screen === "join";
  return (
    <form
      className="panel"
      onSubmit={(e) => {
        e.preventDefault();
        localStorage.nick = name.trim();
        localStorage.avatar = avatar;
        cmd(join ? "join" : "create", {
          name,
          avatar,
          ...(join ? { code } : { mode }),
        });
      }}
    >
      <h2>{join ? "Join room" : "Create room"}</h2>
      {join ? (
        <input
          placeholder="Room code"
          required
          minLength={6}
          maxLength={6}
          value={code}
          onChange={(e) => set({ code: e.target.value.trim().toUpperCase() })}
        />
      ) : (
        Object.entries(modes)
          .slice(1)
          .map(([label, [min, max]]) => (
            <button
              type="button"
              key={label}
              className="wide"
              aria-pressed={mode === label}
              onClick={() => set({ mode: label })}
            >
              {label}
              <small className="ml-auto">
                {min === max ? min : min + "–" + max} players
              </small>
            </button>
          ))
      )}
      <input
        required
        placeholder="Nickname"
        maxLength={16}
        value={name}
        onChange={(e) => set({ name: e.target.value })}
      />
      <div className="grid grid-cols-4 gap-2">
        {avatars.map((a, i) => (
          <button
            type="button"
            aria-pressed={i === avatar}
            key={a}
            onClick={() => set({ avatar: i })}
          >
            <Face id={i} />
          </button>
        ))}
      </div>
      <button className="cta">
        {join ? "Join race" : "Open lobby"} <ArrowRight />
      </button>
    </form>
  );
}
function Lobby() {
  const { room: r, me } = useGame();
  const mine = r.rows.find((x) => x.id === me.id);
  return (
    <section className="panel">
      <span className="tag room-meta">
        {r.mode} · {r.rows.length}/{modes[r.mode][1]}
      </span>
      <div className="room-code-block">
        <span>ROOM CODE · ENTER THIS TO JOIN</span>
        <h2 data-testid="code">{r.code}</h2>
      </div>
      <p>
        {me.watch
          ? "Spectator seat"
          : r.mode === office
            ? `Top ${officeCuts[0]} → Top ${officeCuts[1]} → Podium`
            : "All racers must be ready"}
      </p>
      <div className="roster">
        {r.rows.map((x) => (
          <motion.div
            key={x.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex justify-between py-1"
          >
            <span>
              <Face id={x.avatar} /> {x.name}
            </span>
            {!x.online
              ? "Offline"
              : r.host === x.id
                ? "Host"
                : x.ready
                  ? "Ready"
                  : "Waiting"}
          </motion.div>
        ))}
      </div>
      {me.watch ? (
        "Spectating"
      ) : r.host === me.id ? (
        <button
          disabled={
            r.rows.filter((x) => x.online).length < modes[r.mode][0] ||
            r.rows.some((x) => x.online && x.id !== me.id && !x.ready)
          }
          className="cta"
          onClick={() => cmd("start")}
        >
          Start match
        </button>
      ) : (
        <button
          className="cta"
          onClick={() => cmd("ready", { value: !mine.ready })}
        >
          {mine.ready ? "Unready" : "Ready"}
        </button>
      )}
    </section>
  );
}
function Rankings({ rows }) {
  const { me, room: r } = useGame();
  const teams = [0, 1].map((t) =>
    rows.filter((x) => x.team === t).reduce((sum, x) => sum + x.score, 0),
  );
  return (
    <div className="rankings">
      {r.mode === "2v2 Team" && (
        <h3>
          Coral {teams[0]} · Violet {teams[1]}
          <br />
          {teams[0] === teams[1]
            ? "Tie"
            : teams[0] > teams[1]
              ? "Coral leads"
              : "Violet leads"}
        </h3>
      )}
      <div className={r.mode === "1v1 Duel" ? "grid grid-cols-2 gap-2" : ""}>
        {rows.map((x) => (
          <motion.div
            layout={rows.length <= 16 ? "position" : false}
            key={x.id}
            className={"entry " + (x.id === me.id ? "mine" : "")}
          >
            <div className="flex justify-between gap-1">
              <span>
                #{x.rank} <Face id={x.avatar} /> {x.name} {!x.online ? "○" : ""}
              </span>
              <b>{x.score}</b>
            </div>
            <small>
              {r.mode === "2v2 Team"
                ? x.team
                  ? "Violet"
                  : "Coral"
                : x.tier
                  ? "Placement"
                  : "Lv " + x.level}{" "}
              · {x.progress}%
            </small>
            <div className="track">
              <div
                style={{
                  width: x.progress + "%",
                  background: ["#ff796e", "#b093ff", "#59eada"][x.id % 3],
                }}
              />
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
function RoomBoard({ room }) {
  const [expanded, expand] = useState(false);
  const leader = room.rows[0];
  return (
    <aside
      className={"room-board" + (expanded ? " expanded" : "")}
      aria-label="Live leaderboard"
    >
      <div className="board-title">
        <span>Live leaderboard</span>
        <small>{room.rows.length} racing</small>
      </div>
      <button
        className="board-toggle"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        <Trophy />
        <span>
          #{leader.rank} {leader.name}
        </span>
        <b>{leader.score} pts</b>
        <span>{expanded ? "Close ↑" : "All " + room.rows.length + " ↓"}</span>
      </button>
      <Rankings rows={room.rows} />
    </aside>
  );
}
function Timer() {
  const { room: r, offset } = useGame(),
    [t, tick] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 100);
    return () => clearInterval(id);
  }, []);
  const left = Math.max(0, Math.ceil((r.deadline - t - offset) / 1000));
  useEffect(() => {
    if (left > 0 && (left <= 3 || left === 15)) beep(360);
  }, [left]);
  return (
    <strong className={left <= 15 ? "danger" : ""}>
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
    </strong>
  );
}
function Race() {
  const { room: r, self: p, me, toast, history, maze } = useGame();
  const [tab, select] = useState(-1);
  useEffect(() => {
    if (r.phase === "intro") select(-1);
  }, [r.phase]);
  const mine = r.rows.find((x) => x.id === me.id),
    cup = r.mode === office;
  const stage = cup
    ? mine?.tier
      ? "Placement " + (r.stage + 1)
      : stages[r.stage]
    : r.mode;
  const final = ["done", "podium"].includes(r.phase),
    bestKey = "best-" + r.mode;
  const totals = [0, 1].map((t) =>
    r.rows.reduce((v, x) => v + (x.team === t ? x.score : 0), 0),
  );
  const podium =
    r.mode === "2v2 Team"
      ? totals[0] === totals[1]
        ? "Team draw"
        : totals[0] > totals[1]
          ? "Coral wins"
          : "Violet wins"
      : r.rows.filter((x) => x.rank === 1).length > 3
        ? r.rows.filter((x) => x.rank === 1).length + " share first place"
        : r.rows
            .filter((x) => x.rank === 1)
            .map((x) => x.name)
            .join(" + ") + " · #1";
  const [best, updateBest] = useState(0);
  useEffect(() => {
    if (final && mine) {
      const old = Number(localStorage[bestKey] || 0);
      if (mine.score > old) {
        localStorage[bestKey] = mine.score;
        updateBest(mine.score);
      }
    } else updateBest(0);
  }, [final]);
  if (r.phase === "intro")
    return (
      <section className="panel">
        <div className="tag">
          {cup ? "STAGE " + (r.stage + 1) + " / 3" : "GET READY"}
        </div>
        <h2>{stage}</h2>
        <p>
          {r.mode === "2v2 Team"
            ? r.rows
                .map((x) => x.name + " · " + (x.team ? "Violet" : "Coral"))
                .join(" / ")
            : r.mode === "1v1 Duel"
              ? r.rows.map((x) => x.name).join(" vs ")
              : "Reach the lime portal. Keep racing until time runs out."}
        </p>
        <Timer />
        {r.stage > 0 && history.at(-1) && (
          <>
            <h3>{stages[r.stage - 1]} results</h3>
            <Rankings rows={history.at(-1)} />
          </>
        )}
      </section>
    );
  if (final)
    return (
      <section className="panel">
        <motion.h2 initial={{ scale: 0.8 }} animate={{ scale: 1 }}>
          <Trophy className="inline lime" />{" "}
          {cup ? "Office podium" : "Finish line"}
        </motion.h2>
        <h3 className="lime">{podium}</h3>
        <div className="podium">
          {r.rows.slice(0, 3).map((x, i) => (
            <motion.div
              key={x.id}
              initial={{ y: 18, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: i * 0.08 }}
            >
              <Face id={x.avatar} />
              <div>{x.name}</div>
              <b>
                #{x.rank} · {x.score}
              </b>
            </motion.div>
          ))}
        </div>
        {mine && (
          <p>
            Your rank #{mine.rank} · {mine.score} pts · {mine.level - 1} solved
            <br />
            {best
              ? "New personal best!"
              : "Best " + (localStorage[bestKey] || 0)}{" "}
            · {p.travel} steps this maze
          </p>
        )}
        {r.host === me.id ? (
          <button
            className="cta"
            onClick={() => {
              select(-1);
              cmd("rematch");
            }}
          >
            Rematch
          </button>
        ) : (
          <p>Waiting for host</p>
        )}
        {cup && (
          <div className="flex flex-wrap gap-1">
            {history.map((_, i) => (
              <button key={i} onClick={() => select(i)}>
                {stages[i]}
              </button>
            ))}
          </div>
        )}
        <Rankings rows={history[tab] || r.rows} />
      </section>
    );
  if (me.watch)
    return (
      <section className="panel">
        Live leaderboard · {stage} <Timer />
        <Rankings rows={r.rows} />
      </section>
    );
  return (
    <main className="race">
      <section className="stats">
        <div className="tag">{stage}</div>
        <Timer />
        <h2>{p.score} pts</h2>
        <h3>
          #{mine.rank} / {r.rows.length} · Lv {p.level}
        </h3>
        <small>
          {arenas[(p.level - 1) % 4]} · {p.streak} perfect
        </small>
      </section>
      <article>
        <div role="status">
          <span className="mobile-streak">
            {p.streak > 0 ? p.streak + "× perfect · " : ""}
          </span>
          {toast ||
            (p.earned
              ? breakdown(p.earned)
              : maze?.stars.length > p.collected.length
                ? "★ +8 optional · Reach the lime portal"
                : "Reach the lime portal")}
        </div>
        <Board avatar={mine.avatar} />
      </article>
      <RoomBoard room={r} />
    </main>
  );
}
function Extras() {
  const { screen, avatar } = useGame(),
    [rows, update] = useState(null),
    [won, win] = useState(false);
  useEffect(() => {
    if (screen === "history")
      fetch("/recent")
        .then((r) => r.json())
        .then(update)
        .catch(() => set({ error: "History unavailable" }));
  }, []);
  return (
    <section className="panel">
      {screen === "tutorial" ? (
        <>
          <h2>{won ? "Portal reached!" : "How to play"}</h2>
          <p>
            Swipe or tap a direction. Use arrows or WASD. Try reaching the green
            ring here one step at a time.
          </p>
          <Board demo tutorial avatar={avatar} onFinish={() => win(true)} />
          <p>
            In races you glide to the next junction. Queue a turn as you
            approach. Solve as many as possible in 150 seconds. Earn 100 points
            plus 50 per level up to 600, and up to 25 for a direct route. A gold
            star on a side path gives you 8 points immediately, once per star.
            Bigger mazes can have up to four stars. The extra steps still count
            toward efficiency.
          </p>
          <p>
            Office stages last 90, 60 and 60 seconds. Top {officeCuts[0]} then
            top {officeCuts[1]}
            advance. Everyone else races for placement.
          </p>
        </>
      ) : (
        <>
          <h2>Recent podiums</h2>
          {rows?.length === 0
            ? "No races yet"
            : rows?.map((r) => (
                <div className="entry" key={r.id}>
                  {r.mode}
                  {r.top.map((p, i) => (
                    <div key={i}>
                      #{p.rank} {p.name} · {p.score}
                    </div>
                  ))}
                </div>
              ))}
        </>
      )}
    </section>
  );
}
function App() {
  const { screen, room, online, error, reduced } = useGame();
  useEffect(() => {
    document.body.classList.toggle("still", reduced);
  }, [reduced]);
  return (
    <MotionConfig reducedMotion={reduced ? "always" : "never"}>
      <Header />
      {(!online || error) && (
        <div role="alert">{online ? error : "Reconnecting…"}</div>
      )}
      {!["home", "game"].includes(screen) && (
        <button
          className="link mx-auto"
          onClick={() => {
            history.replaceState({}, "", "/");
            set({ screen: "home", error: "" });
          }}
        >
          <ChevronLeft /> Back
        </button>
      )}
      {screen === "home" ? (
        <Home />
      ) : screen === "game" ? (
        room ? (
          room.phase === "lobby" ? (
            <Lobby />
          ) : (
            <Race />
          )
        ) : null
      ) : ["create", "join"].includes(screen) ? (
        <Setup />
      ) : (
        <Extras />
      )}
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")).render(<App />);
