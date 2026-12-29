import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { pgTable, uuid, text, jsonb, timestamp } from "drizzle-orm/pg-core";
import { desc } from "drizzle-orm";
import { readFileSync } from "node:fs";
const matches = pgTable("matches", {
  id: uuid().primaryKey(),
  mode: text(),
  stages: jsonb(),
  created: timestamp().defaultNow(),
});
const pool = process.env.DATABASE_URL
  ? new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 })
  : null;
const db = pool && drizzle(pool),
  memory = [];
export async function save(record) {
  memory.unshift(record);
  memory.length = Math.min(20, memory.length);
  if (db) await db.insert(matches).values(record).onConflictDoNothing();
}
export async function recent() {
  const data = db
    ? await db.select().from(matches).orderBy(desc(matches.created)).limit(10)
    : memory.slice(0, 10);
  return data.map((r) => ({
    id: r.id,
    mode: r.mode,
    top: r.stages
      .at(-1)
      .slice(0, 3)
      .map(({ name, score, rank }) => ({ name, score, rank })),
  }));
}
if (process.argv.includes("--migrate")) {
  if (!pool) throw Error("Set DATABASE_URL");
  await pool.query(
    readFileSync(new URL("./schema.sql", import.meta.url), "utf8"),
  );
  await pool.end();
}
