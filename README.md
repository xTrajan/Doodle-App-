# Doodle App – The Chronicles of the Ape

Ein Hüpfspiel im Doodle-Jump-Stil mit Dragon-Ball-Elementen. Du springst mit einem Affen-Kämpfer immer höher von Plattform zu Plattform und verwandelst dich alle 200 Punkte – von Kaioken über die Super-Saiyajin-Stufen bis zum Ultra Instinkt bei 1.800 Punkten.

## Das Spiel

- **Verwandlungen alle 200 Punkte:** 200 Kaioken, 400 Super Saiyajin 1, 600 Super Saiyajin 2, 800 Super Saiyajin 3, 1.000 Super Saiyajin 4, 1.200 Super Saiyajin Gott, 1.400 Super Saiyajin Blue, 1.600 Blue Kaioken, 1.800 Ultra Instinkt. Jede Form hat eigene Aura-Farbe, Skin und Effekte; die Stärke steigt nur leicht.
- **Items:** fliegende Wolke und Drache katapultieren dich nach oben, Drachenkugeln bringen Punkte.
- **Gegner** kannst du mit Ki-Kugeln abschießen.
- **Sounds & Musik:** Dragon-Ball-artige Effekte (Ki-Aufladen, Energie-Schüsse, Verwandlungs-Schrei) und eine leise Anime-Opening-Melodie im Menü – alles synthetisch per Web Audio erzeugt, keine Audiodateien. Mit dem Ton-Knopf oben rechts lässt sich alles stummschalten.
- Die Plattformen sind immer so gesetzt, dass die nächste erreichbar bleibt.

## Steuerung

- **Steuern:** Finger oder Maus ziehen (ruhig und gedämpft), oder Pfeiltasten `←` `→` bzw. `A` / `D`. Am Bildschirmrand geht es auf der anderen Seite weiter.
- **Schießen:** Ki-Knopf unten rechts (gedrückt halten = Dauerfeuer), zweiter Finger, Klick oder Leertaste.
- **Pause:** Pause-Knopf oben rechts.

## Highscore-Speicherung

Vor dem Start wählst du, wer spielt: **Luca, Christian oder Marcel**. Jeder hat seine eigene Top-10-Tabelle; die drei Tabellen stehen nebeneinander auf dem Start- und Game-Over-Bildschirm.

Die Tabellen liegen zentral in der Datenbank der App (Server), nicht auf dem Handy. Jedes Gerät lädt sie beim Öffnen und nach jedem Lauf frisch, sodass alle Geräte dieselben Tabellen sehen – egal, auf welchem Handy gespielt wurde. Nach jedem Lauf wird der Punktestand eingetragen, nur die besten 10 Läufe je Spieler bleiben gespeichert.

## Technik

- **Client** (`client/`): React + TypeScript, Spiel-Logik und Canvas-Rendering in `client/src/game.ts`, Oberfläche in `client/src/App.tsx`, Styles in `client/src/theme.css`.
- **Server** (`server/`): TypeScript-Actions für die Highscores (`getHighscores`, `submitScore`) in `server/src/actions.ts`, Datenbankschema in `server/src/schema.ts`.
- **Datenbank:** SQLite über Drizzle, Migrationen in `drizzle/`.
- Läuft als Muse-Space (siehe `space.json`); `package.json` enthält die Build-Skripte (Bun).
