import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Gemeinsame Highscore-Tabellen: ein Eintrag pro Lauf, je Spieler
// (Luca, Christian, Marcel) bleiben nur die besten 10 gespeichert.
export const scores = sqliteTable("scores", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  player: text("player", { enum: ["Luca", "Christian", "Marcel"] }).notNull(),
  score: integer("score").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
