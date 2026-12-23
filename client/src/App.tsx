import { useEffect } from "react";
import { api } from "./api";
import { initGame } from "./game";

// The Chronicles of the Ape: Doodle-Jump-Hüpfspiel mit gemeinsamer
// Highscore-Speicherung. Die Spiel-Logik liegt in game.ts; die
// Top-10-Tabellen von Vegeta, Piccolo und Goku kommen vom Server,
// damit alle Geräte dieselben Tabellen sehen.
export function App() {
  useEffect(() => {
    return initGame({
      fetchScores: async () => (await api.getHighscores({})).tables,
      submitScore: async (player, score) =>
        api.submitScore({ player: player as "Vegeta" | "Piccolo" | "Goku", score }),
    });
  }, []);

  return (
    <div className="ape-body">
    <main className="stage pb-safe">
      <section className="game" id="game" data-state="menu" aria-label="The Chronicles of the Ape Spiel">
        <canvas id="canvas"></canvas>

        <div className="hud">
          <div className="score-box" id="scoreBox">
            <div className="score-label" id="scoreLabel">Punkte</div>
            <div className="score-value" id="score">0</div>
            <div className="score-sub" id="bestLine">Rekord: 0</div>
            <div className="score-zone" id="zoneLine">Stufe 1 &middot; West City</div>
            <div className="form-progress">
              <span id="nextFormLabel">N&auml;chste Form: Kaioken</span>
              <progress id="formProgress" max={200} value={0} aria-label="Fortschritt zur n&auml;chsten Form" />
            </div>
          </div>
          <div className="hud-buttons">
            <button className="icon-btn" id="soundBtn" type="button" aria-label="Ton an oder aus">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path className="on" d="M11 5 6 9H3v6h3l5 4z M15.5 8.5a5 5 0 0 1 0 7 M18.5 5.5a9.5 9.5 0 0 1 0 13"/>
                <path className="off" d="M11 5 6 9H3v6h3l5 4z M16 9l6 6 M22 9l-6 6"/>
              </svg>
            </button>
            <button className="icon-btn" id="pauseBtn" type="button" aria-label="Pause">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14 M16 5v14"/></svg>
            </button>
          </div>
        </div>

        <div className="toast" id="toast" role="status"></div>
        <div className="zone-banner" id="zoneBanner" role="status">
          <div className="zone-title" id="zoneTitle">WEST CITY</div>
          <div className="zone-sub" id="zoneSub">Stufe 1 von 6</div>
        </div>
        <div className="ssj-banner" id="ssjBanner" role="status">
          <div className="ssj-title" id="ssjTitle">KAIOKEN!</div>
          <div className="ssj-sub" id="ssjSub">Rote Aura &middot; Stufe 1 von 9</div>
        </div>
        <div className="boss-banner" id="bossBanner" role="status">
          <div className="boss-title" id="bossTitle">BOSS!</div>
          <div className="boss-sub" id="bossSub">Freezer stellt sich dir in den Weg!</div>
        </div>
        <div className="hint hide" id="hint">Ziehen = steuern &middot; Ki-Knopf = schie&szlig;en</div>

        <button className="fire-btn bottom-safe-offset-6" id="fireBtn" type="button" aria-label="Ki-Kugel schießen">
          <svg viewBox="0 0 34 34" aria-hidden="true">
            <path d="M13 27q4 5 8 0l-1.6 5.4q-2.4 1.8-4.8 0z" fill="rgba(87,200,255,.55)"/>
            <circle cx="17" cy="15" r="11" fill="#57c8ff" fillOpacity=".3"/>
            <circle cx="17" cy="15" r="8" fill="#57c8ff" stroke="#bfe9ff" strokeWidth="1.6"/>
            <circle cx="17" cy="15" r="3.4" fill="#ffffff"/>
          </svg>
          <span>KI</span>
        </button>

    
        <div className="overlay" id="startScreen">
          <div className="hero-badge" aria-hidden="true">
            <svg viewBox="0 0 64 64">
          
              <path d="M20 50q-12 2-11-9" fill="none" stroke="#8a5a33" strokeWidth="4" strokeLinecap="round"/>
          
              <path d="M19 44h26l4 16H15z" fill="#f07f13"/>
              <path d="M26 44h12l-6 9z" fill="#2456a6"/>
              <rect x="18" y="53" width="28" height="5" rx="2" fill="#2456a6"/>
          
              <circle cx="32" cy="32" r="13" fill="#f6c491"/>
          
              <path d="M19 30 L13 16 L22 21 L20 6 L29 16 L32 3 L36 16 L44 6 L42 21 L51 15 L45 30 L40 23 L36 28 L32 22 L28 28 L24 23 Z" fill="#1b1e2a"/>
          
              <path d="M23 32l6 1.6M41 32l-6 1.6" stroke="#1b1e2a" strokeWidth="2.2" strokeLinecap="round"/>
              <circle cx="26.5" cy="36" r="2.1" fill="#1b1e2a"/>
              <circle cx="37.5" cy="36" r="2.1" fill="#1b1e2a"/>
              <path d="M28 41.5q4 3 8 0" fill="none" stroke="#8a4b1d" strokeWidth="2.2" strokeLinecap="round"/>
            </svg>
          </div>
          <h1>The Chronicles<br />of the <span className="gold">Ape</span></h1>
          <p className="tagline">Springe mit dem Affen-K&auml;mpfer immer h&ouml;her hinauf &ndash; alle 200 Punkte verwandelt er sich, von Kaioken bis Ultra Instinkt! Die Reise f&uuml;hrt von West City &uuml;ber Korins Turm und die Schlangenstra&szlig;e bis zur Arena des Turniers der Kraft. Alle 500 Punkte stellt sich dir ein Boss in den Weg &ndash; Freezer, Cell und Majin Buu wollen mit Ki-Kugeln besiegt werden!</p>

          <div className="user-select">
            <div className="user-select-label" id="userSelectLabel">Wer spielt?</div>
            <div className="user-grid" role="group" aria-labelledby="userSelectLabel">
              <button className="user-btn" type="button" data-user="Vegeta" aria-pressed="false">
                <span className="user-name">Vegeta</span>
                <span className="user-best" data-best-for="Vegeta">Noch kein Lauf</span>
              </button>
              <button className="user-btn" type="button" data-user="Piccolo" aria-pressed="false">
                <span className="user-name">Piccolo</span>
                <span className="user-best" data-best-for="Piccolo">Noch kein Lauf</span>
              </button>
              <button className="user-btn" type="button" data-user="Goku" aria-pressed="false">
                <span className="user-name">Goku</span>
                <span className="user-best" data-best-for="Goku">Noch kein Lauf</span>
              </button>
            </div>
          </div>

          <button className="btn" id="startBtn" type="button">Los geht&rsquo;s</button>

          <details className="ladder">
            <summary className="ladder-summary">
              <span className="ladder-title">Verwandlungen</span>
              <span className="ladder-hint">alle 200 Punkte</span>
              <svg className="ladder-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
            </summary>
            <div className="ladder-grid">
              <div className="ladder-chip"><span className="ladder-dot" style={{ background: "#ff5040" }}></span><span className="ladder-pts">200</span><span className="ladder-name">Kaioken</span></div>
              <div className="ladder-chip"><span className="ladder-dot" style={{ background: "#ffd94d" }}></span><span className="ladder-pts">400</span><span className="ladder-name">Super Saiyajin 1</span></div>
              <div className="ladder-chip"><span className="ladder-dot" style={{ background: "#ffcf2e" }}></span><span className="ladder-pts">600</span><span className="ladder-name">Super Saiyajin 2</span></div>
              <div className="ladder-chip"><span className="ladder-dot" style={{ background: "#ffc21f" }}></span><span className="ladder-pts">800</span><span className="ladder-name">Super Saiyajin 3</span></div>
              <div className="ladder-chip"><span className="ladder-dot" style={{ background: "#ff6a3d" }}></span><span className="ladder-pts">1.000</span><span className="ladder-name">Super Saiyajin 4</span></div>
              <div className="ladder-chip"><span className="ladder-dot" style={{ background: "#ff6a55" }}></span><span className="ladder-pts">1.200</span><span className="ladder-name">Super Saiyajin Gott</span></div>
              <div className="ladder-chip"><span className="ladder-dot" style={{ background: "#4fc3ff" }}></span><span className="ladder-pts">1.400</span><span className="ladder-name">Super Saiyajin Blue</span></div>
              <div className="ladder-chip"><span className="ladder-dot" style={{ background: "linear-gradient(90deg,#4fc3ff 50%,#ff5040 50%)" }}></span><span className="ladder-pts">1.600</span><span className="ladder-name">Blue Kaioken</span></div>
              <div className="ladder-chip"><span className="ladder-dot" style={{ background: "#e8f1ff" }}></span><span className="ladder-pts">1.800</span><span className="ladder-name">Ultra Instinkt</span></div>
            </div>
          </details>

          <div className="highscores" id="startHighscores"></div>
          <p className="sync-note" role="status"></p>

          <p className="controls-note">Steuerung: Finger oder Maus ziehen, oder <kbd>&larr;</kbd> <kbd>&rarr;</kbd> bzw. <kbd>A</kbd> <kbd>D</kbd><br />Schie&szlig;en: Ki-Knopf, zweiter Finger, Klick oder <kbd>Leertaste</kbd> &ndash; gedr&uuml;ckt halten f&uuml;r Dauerfeuer</p>
        </div>

    
        <div className="overlay hidden" id="pauseScreen">
          <h1>Pause</h1>
          <p className="tagline" id="pauseText">Kurz durchatmen. Dein K&auml;mpfer wartet.</p>
          <button className="btn" id="resumeBtn" type="button">Weiter spielen</button>
          <button className="btn btn-secondary" id="restartFromPauseBtn" type="button" style={{ marginTop: 14 }}>Von vorne</button>
          <button className="btn btn-secondary" id="menuFromPauseBtn" type="button" style={{ marginTop: 14 }}>Spieler wechseln</button>
        </div>

    
        <div className="overlay hidden" id="overScreen">
          <div className="final-label" id="finalLabel">Abgest&uuml;rzt bei</div>
          <div className="final-score" id="finalScore">0</div>
          <div className="final-label">Punkten</div>
          <div className="new-record" id="newRecord">Neuer Rekord!</div>
          <div className="stats-row">
            <div className="stat"><div className="v" id="statHeight">0 m</div><div className="k">H&ouml;he</div></div>
            <div className="stat"><div className="v" id="statStars">0</div><div className="k">Kugeln</div></div>
            <div className="stat"><div className="v" id="statBest">0</div><div className="k">Rekord</div></div>
          </div>
          <div className="highscores" id="overHighscores"></div>
          <p className="sync-note" role="status"></p>
          <div className="over-actions">
            <button className="btn" id="againBtn" type="button">Nochmal springen</button>
            <button className="btn btn-secondary" id="menuFromOverBtn" type="button">Spieler wechseln</button>
          </div>
          <p className="controls-note">Tipp: Am Bildschirmrand geht es auf der anderen Seite weiter.</p>
        </div>
      </section>
    </main>
    </div>
  );
}
