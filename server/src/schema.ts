import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Gemeinsame Highscore-Tabellen: ein Eintrag pro Lauf, je Spieler
// (Vegeta, Piccolo, Goku) bleiben nur die besten 10 gespeichert.
export const scores = sqliteTable("scores", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  player: text("player", { enum: ["Vegeta", "Piccolo", "Goku"] }).notNull(),
  score: integer("score").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
