# Doodle App – The Chronicles of the Ape


🎮 **Hier spielen:** https://muse.ai/s/the-chronicles-of-the-ape-lc6xt9qjt69xf/HiChKYMGKX_GuTj5UDD0DGjXCxGIylyWJ3D_WDc4xvw

Ein Hüpfspiel im Doodle-Jump-Stil mit Dragon-Ball-Elementen. Du springst mit einem Affen-Kämpfer immer höher von Plattform zu Plattform, verwandelst dich alle 200 Punkte – von Kaioken bis zum Ultra Instinkt –, reist dabei durch sechs Dragon-Ball-Orte, von West City bis zur Arena des Turniers der Kraft, und stellst dich alle 500 Punkte einem Bosskampf.

Stand: 24.12.2026

## Das Spiel

### Hintergrund-Zonen

Je höher du kommst, desto mehr verändert sich die Welt. Die Zonen blenden sanft ineinander über (mit Parallax-Effekt); beim Betreten einer neuen Zone erscheint kurz ein Banner mit Stufenname, und die aktuelle Zone steht im HUD unter den Punkten.

| Stufe | Zone | ab Punkten |
|---|---|---|
| 1 | West City | 0 |
| 2 | Korins Turm | 460 |
| 3 | Kami's Lookout | 860 |
| 4 | Schlangenstraße | 1.260 |
| 5 | Planet Namek | 1.660 |
| 6 | Arena des Turniers der Kraft | 2.060 |

### Verwandlungen

Alle 200 Punkte verwandelt sich der Kämpfer, jede Form mit eigener Aura-Farbe, Skin und Effekten; die Stärke steigt dabei nur leicht. Die Legende dazu lässt sich auf dem Startbildschirm unter „Verwandlungen“ aufklappen. Im Spiel zeigt die kompakte Anzeige oben links („Nächste Form: …“ mit Fortschrittsbalken in der Aura-Farbe der nächsten Form), wie nah die nächste Verwandlung ist.

| Punkte | Form |
|---|---|
| 200 | Kaioken |
| 400 | Super Saiyajin 1 |
| 600 | Super Saiyajin 2 |
| 800 | Super Saiyajin 3 |
| 1.000 | Super Saiyajin 4 |
| 1.200 | Super Saiyajin Gott |
| 1.400 | Super Saiyajin Blue |
| 1.600 | Blue Kaioken |
| 1.800 | Ultra Instinkt |

### Bosskämpfe

Alle 500 Punkte erscheint mit großem „BOSS!“-Banner ein Boss oben im Bild – abwechselnd **Freezer, Cell und Majin Buu**, jeder mit eigener Zeichnung und Farbe. Er schwebt seitlich hin und her und schießt nach einer sichtbaren Auflade-Animation Energie-Kugeln nach unten, denen du ausweichen musst. Besiegt wird er mit mehreren Ki-Kugel-Treffern; ein Lebensbalken mit Namen über dem Boss zeigt, wie viel noch fehlt. Der Sieg bringt Bonus-Punkte und eine große Explosion, und jeder nächste Boss hält mehr aus. Die Plattformen laufen während des Kampfs unverändert weiter und bleiben immer erreichbar.

### Items und Gegner

- **Fliegende Wolke** und **Drache** katapultieren dich nach oben, **Drachenkugeln** bringen Punkte.
- **Gegner** kannst du mit Ki-Kugeln abschießen; ab Super Saiyajin 1 durchschlagen die Kugeln Gegner.
- Die Plattformen sind immer so gesetzt, dass die nächste erreichbar bleibt.

### Sounds und Musik

Dragon-Ball-artige Effekte (Ki-Aufladen, Energie-Schüsse, Verwandlungs-Schrei, Drachen-Grollen, Boss-Warnung und Boss-Explosion u. a.) und eine leise Anime-Opening-Melodie im Menü – alles synthetisch per Web Audio erzeugt, keine Audiodateien. Mit dem Ton-Knopf oben rechts lässt sich alles stummschalten.

## Steuerung

- **Steuern:** Finger oder Maus ziehen (ruhig und gedämpft), oder Pfeiltasten `←` `→` bzw. `A` / `D`. Am Bildschirmrand geht es auf der anderen Seite weiter.
- **Schießen:** Ki-Knopf unten rechts (gedrückt halten = Dauerfeuer), zweiter Finger, Klick oder Leertaste.
- **Pause:** Pause-Knopf oben rechts.

## Highscore-Speicherung

Vor dem Start wählst du, wer spielt: **Vegeta, Piccolo oder Goku**. Jeder hat seine eigene Top-10-Tabelle; die drei Tabellen stehen nebeneinander auf dem Start- und Game-Over-Bildschirm.

Die Tabellen liegen zentral in der Datenbank der App (Server), nicht auf dem Handy. Jedes Gerät lädt sie beim Öffnen und nach jedem Lauf frisch, sodass alle Geräte dieselben Tabellen sehen – egal, auf welchem Handy gespielt wurde. Nach jedem Lauf wird der Punktestand eingetragen, nur die besten 10 Läufe je Spieler bleiben gespeichert. Eine Anmeldung ist nicht nötig.

## Technik

- **Client** (`client/`): React + TypeScript. Spiel-Logik (inklusive Bosskämpfen) in `client/src/game.ts`, Hintergrund-Zonen (West City bis Arena des Turniers der Kraft) in `client/src/zones.ts`, übrige Canvas-Zeichenlogik (Plattformen, Figuren, Bosse, Effekte) in `client/src/draw.ts`, kleine Hilfsfunktionen für die Spiel-Schleife in `client/src/frame-utils.ts`, Oberfläche in `client/src/App.tsx`, Styles in `client/src/theme.css`, typisierter RPC-Client in `client/src/api.ts`. Jede Datei bleibt deutlich unter 100 KB.
- **Server** (`server/`): TypeScript-Actions für die Highscores (`getHighscores`, `submitScore`) in `server/src/actions.ts`, Datenbankschema in `server/src/schema.ts`.
- **Datenbank:** SQLite über Drizzle, Migrationen in `drizzle/`. Die Datenbank selbst (mit den Punkteständen) ist nicht Teil dieses Repositorys.
- Läuft als Muse-Space (siehe `space.json`); `package.json` enthält die Build-Skripte (Bun).
