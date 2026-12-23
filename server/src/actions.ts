// Gemeinsame Highscore-Speicherung für The Chronicles of the Ape.
//
// Die Top-10-Tabellen von Luca, Christian und Marcel liegen zentral
// in der Datenbank dieser App. Jedes Handy lädt sie beim Öffnen und
// nach jedem Lauf frisch, sodass alle Geräte dieselben Tabellen
// sehen. Keine Anmeldung nötig — der Spieler wird im Spiel gewählt.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, desc, eq, inArray } from "drizzle-orm";
import * as schema from "./schema";

const PLAYERS = ["Luca", "Christian", "Marcel"] as const;
type Player = (typeof PLAYERS)[number];

const entrySchema = z.object({ id: z.number(), score: z.number() });
const tablesSchema = z.object({
  Luca: z.array(entrySchema),
  Christian: z.array(entrySchema),
  Marcel: z.array(entrySchema),
});
type Tables = z.infer<typeof tablesSchema>;

// Top 10 je Spieler, absteigend; bei Gleichstand zählt der frühere Lauf.
async function loadTables(ctx: Ctx): Promise<Tables> {
  const db = ctx.db<typeof schema>();
  const tables: Tables = { Luca: [], Christian: [], Marcel: [] };
  for (const player of PLAYERS) {
    const rows = await db
      .select({ id: schema.scores.id, score: schema.scores.score })
      .from(schema.scores)
      .where(eq(schema.scores.player, player))
      .orderBy(desc(schema.scores.score), asc(schema.scores.id))
      .limit(10);
    tables[player] = rows;
  }
  return tables;
}

export const Actions = {
  getHighscores: defineAction({
    description:
      "Lädt die gemeinsamen Top-10-Highscore-Tabellen von Luca, Christian und Marcel.",
    request: z.object({}),
    response: z.object({ tables: tablesSchema }),
    async handler(ctx) {
      return { tables: await loadTables(ctx) };
    },
  }),

  submitScore: defineAction({
    description:
      "Trägt einen beendeten Lauf in die Top-10-Tabelle des Spielers ein und gibt alle Tabellen samt Platzierung zurück.",
    request: z.object({
      player: z.enum(PLAYERS),
      score: z.number().int().min(0).max(1_000_000),
    }),
    response: z.object({
      tables: tablesSchema,
      entryId: z.number(),
      rank: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const player: Player = args.player;
      const [inserted] = await db
        .insert(schema.scores)
        .values({ player, score: args.score })
        .returning({ id: schema.scores.id });
      if (!inserted) throw new Error("Punktestand konnte nicht gespeichert werden.");

      // Nur die besten 10 je Spieler behalten, Rest löschen.
      const rows = await db
        .select({ id: schema.scores.id })
        .from(schema.scores)
        .where(eq(schema.scores.player, player))
        .orderBy(desc(schema.scores.score), asc(schema.scores.id));
      const surplus = rows.slice(10).map((r) => r.id);
      if (surplus.length > 0) {
        await db.delete(schema.scores).where(inArray(schema.scores.id, surplus));
      }

      const tables = await loadTables(ctx);
      const rank = tables[player].findIndex((e) => e.id === inserted.id);
      ctx.invalidateQueries();
      return { tables, entryId: inserted.id, rank };
    },
  }),
} satisfies ActionsModule;
