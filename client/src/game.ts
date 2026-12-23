// @ts-nocheck
// The Chronicles of the Ape — Spiel-Logik, übernommen aus der bisherigen
// Version (doodle-jump-spiel), wieder aufgebaut nach versehentlichem
// Löschen. Die Highscore-Tabellen kommen vom Server (deps), damit
// Vegeta, Piccolo und Goku auf allen Handys dieselben Tabellen sehen.
// Dazu die Hintergrund-Reise durch sechs Dragon-Ball-Zonen.
// Die Zeichenlogik steht in zones.ts (Hintergrund-Zonen) und
// draw.ts (Plattformen, Figuren, Effekte), damit jede Datei
// deutlich unter 100 KB bleibt (GitHub-Upload).

import { ZONES, zoneIndexFor, makeBackground, createZoneRenderer } from "./zones";
import { createRenderer } from "./draw";
import { retainInPlace } from "./frame-utils";

export interface ScoreEntry {
  id: number;
  score: number;
}
export type ScoreTables = Record<string, ScoreEntry[]>;
export interface SubmitResult {
  tables: ScoreTables;
  entryId: number;
  rank: number; // 0-based, -1 = nicht in der Top 10
}
export interface GameDeps {
  fetchScores: () => Promise<ScoreTables>;
  submitScore: (player: string, score: number) => Promise<SubmitResult>;
}

export function initGame(deps: GameDeps): () => void {
  const abort = new AbortController();
  const listen = (el, type, fn) => el.addEventListener(type, fn, { signal: abort.signal });
  let rafId = 0;

  var gameEl = document.getElementById("game");
  var canvas = document.getElementById("canvas");
  var ctx = canvas.getContext("2d");
  var scoreEl = document.getElementById("score");
  var scoreBoxEl = document.getElementById("scoreBox");
  var scoreLabelEl = document.getElementById("scoreLabel");
  var bestLineEl = document.getElementById("bestLine");
  var toastEl = document.getElementById("toast");
  var ssjBannerEl = document.getElementById("ssjBanner");
  var ssjTitleEl = document.getElementById("ssjTitle");
  var ssjSubEl = document.getElementById("ssjSub");
  var hintEl = document.getElementById("hint");
  var fireBtnEl = document.getElementById("fireBtn");
  var startScreen = document.getElementById("startScreen");
  var pauseScreen = document.getElementById("pauseScreen");
  var overScreen = document.getElementById("overScreen");

  var zoneLineEl = document.getElementById("zoneLine");
  var zoneBannerEl = document.getElementById("zoneBanner");
  var zoneTitleEl = document.getElementById("zoneTitle");
  var zoneSubEl = document.getElementById("zoneSub");

  /* ---------------- Hintergrund-Zonen ----------------
     Definition, Schwellen und Kulissen der sechs Zonen stehen in
     zones.ts. Hier bleibt nur der Zustand für Banner und HUD:
     aktuelle Zone, Banner-Timer und zuletzt gezeigte Beschriftung. */
  var currentZone = 0;
  var zoneBannerTimer = null;
  var lastZoneLabel = "";
  /* Zonenwechsel im Lauf: Banner mit Stufenname anzeigen. */
  function checkZone(){
    var zi = zoneIndexFor(score());
    if (zi === currentZone) return;
    var entered = zi > currentZone;
    currentZone = zi;
    if (!entered || state !== "playing") return;
    var z = ZONES[zi];
    gameEl.style.setProperty("--zone", z.accent);
    zoneTitleEl.textContent = z.name.toUpperCase();
    zoneSubEl.textContent = "Stufe " + (zi + 1) + " von 6 \u00b7 ab " + fmt(z.at) + " Punkten";
    zoneBannerEl.classList.add("show");
    clearTimeout(zoneBannerTimer);
    zoneBannerTimer = setTimeout(function(){ zoneBannerEl.classList.remove("show"); }, 2300);
  }

  /* ---------------- Benutzer & Highscores ----------------
     Drei Spieler (Vegeta, Piccolo, Goku), jeder mit eigener
     Top-10-Liste. Die Tabellen liegen zentral auf dem Server,
     damit alle Handys dieselben Punkte sehen: Beim Öffnen, im
     Menü und nach jedem Lauf werden sie frisch geladen. Nur die
     Spieler-Auswahl merkt sich jedes Gerät selbst. */
  var USERS = ["Vegeta", "Piccolo", "Goku"];
  var USER_KEY = "the-chronicles-of-the-ape:user";
  var activeUser = "Goku";
  try {
    var savedUser = window.localStorage.getItem(USER_KEY);
    if (USERS.indexOf(savedUser) !== -1) activeUser = savedUser;
  } catch (e) { /* Auswahl bleibt dann nur für diese Sitzung */ }
  var userScores = { Vegeta: [], Piccolo: [], Goku: [] };
  var lastEntryId = null;   // id of the run just finished (highlight)
  var scoreSaved = false;   // guard so a run is only stored once
  var scoresLoaded = false; // server tables arrived at least once

  function applyServerScores(tables){
    USERS.forEach(function(user){
      var list = (tables && tables[user]) || [];
      userScores[user] = list.map(function(e){ return { s: e.score, t: e.id }; });
    });
    scoresLoaded = true;
    renderAllScores();
    updateHud();
  }
  var refreshInFlight = false;
  function refreshScores(){
    if (refreshInFlight) return;
    refreshInFlight = true;
    deps.fetchScores().then(function(tables){
      applyServerScores(tables);
    }).catch(function(){
      if (!scoresLoaded) {
        showSyncNote("Highscores konnten nicht geladen werden – Verbindung prüfen.");
      }
    }).then(function(){ refreshInFlight = false; });
  }
  function rememberUser(){
    try { window.localStorage.setItem(USER_KEY, activeUser); } catch (e) {}
  }
  function showSyncNote(msg){
    var els = document.querySelectorAll(".sync-note");
    for (var i = 0; i < els.length; i++) {
      els[i].textContent = msg;
      els[i].classList.toggle("show", !!msg);
    }
  }
  function bestFor(user){
    var list = userScores[user];
    return list && list.length ? list[0].s : 0;
  }
  function fmt(n){ return n.toLocaleString("de-DE"); }

  function renderUserSelect(){
    var buttons = document.querySelectorAll(".user-btn");
    for (var i = 0; i < buttons.length; i++) {
      var user = buttons[i].getAttribute("data-user");
      var isActive = user === activeUser;
      buttons[i].classList.toggle("active", isActive);
      buttons[i].setAttribute("aria-pressed", isActive ? "true" : "false");
    }
    var bestLabels = document.querySelectorAll("[data-best-for]");
    for (var j = 0; j < bestLabels.length; j++) {
      var name = bestLabels[j].getAttribute("data-best-for");
      bestLabels[j].textContent = userScores[name].length
        ? "Rekord " + fmt(bestFor(name))
        : "Noch kein Lauf";
    }
    document.getElementById("startBtn").textContent = "Als " + activeUser + " spielen";
  }

  /* One table per player, side by side, places 1-10;
     empty places show a dash. */
  function renderHighscores(container, highlightNew){
    if (!container) return;
    container.textContent = "";
    var head = document.createElement("div");
    head.className = "highscores-head";
    var title = document.createElement("h2");
    title.textContent = "Highscores";
    var sub = document.createElement("span");
    sub.textContent = "Top 10 je Spieler";
    head.appendChild(title);
    head.appendChild(sub);
    container.appendChild(head);

    var grid = document.createElement("div");
    grid.className = "hs-grid";
    USERS.forEach(function(user){
      var col = document.createElement("div");
      col.className = "hs-col" + (user === activeUser ? " active" : "");
      var table = document.createElement("table");
      var caption = document.createElement("caption");
      caption.textContent = user;
      table.appendChild(caption);
      var tbody = document.createElement("tbody");
      for (var rank = 0; rank < 10; rank++) {
        var entry = userScores[user][rank];
        var row = document.createElement("tr");
        if (rank === 0 && entry) row.className = "top1";
        if (!entry) row.className = "empty";
        if (highlightNew && entry && entry.t === lastEntryId) {
          row.className = (row.className ? row.className + " " : "") + "new-entry";
        }
        var rankCell = document.createElement("th");
        rankCell.setAttribute("scope", "row");
        rankCell.textContent = (rank + 1) + ".";
        var scoreCell = document.createElement("td");
        scoreCell.textContent = entry ? fmt(entry.s) : "\u2013";
        row.appendChild(rankCell);
        row.appendChild(scoreCell);
        tbody.appendChild(row);
      }
      table.appendChild(tbody);
      col.appendChild(table);
      grid.appendChild(col);
    });
    container.appendChild(grid);
  }
  function renderAllScores(){
    renderUserSelect();
    renderHighscores(document.getElementById("startHighscores"), false);
    renderHighscores(document.getElementById("overHighscores"), true);
  }
  renderAllScores();
  refreshScores();

  var W = 400, H = 700, DPR = 1;
  var gameRect = null;
  var needsRedraw = true;
  function getGameRect(){
    if (!gameRect) gameRect = gameEl.getBoundingClientRect();
    return gameRect;
  }
  window.addEventListener("scroll", function(){ gameRect = null; }, { capture: true, passive: true, signal: abort.signal });
  function resize(){
    gameRect = gameEl.getBoundingClientRect();
    W = Math.max(300, gameRect.width); H = Math.max(420, gameRect.height);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    var width = Math.round(W * DPR), height = Math.round(H * DPR);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      needsRedraw = true;
    }
  }
  listen(window, "resize", resize);
  resize();

  /* ---------------- Sound ----------------
     Alle Klaenge werden synthetisch mit WebAudio erzeugt
     (keine Samples), im Dragon-Ball-Stil: Ki-Aufladen mit
     ansteigendem Brummen und Knistern, Energie-Schuss mit
     Auflade-Zischen und Wusch, Verwandlung mit Schrei und
     Aura-Schub. Alles laeuft ueber einen Master-Regler mit
     Kompressor, damit auch Dauerfeuer angenehm bleibt und
     nichts uebersteuert oder schrill wird. Der Ton-Schalter
     regelt den Master auf 0: sofort stumm, Musik inklusive. */
  var audio = null, muted = false;
  var masterGain = null, musicGain = null, noiseBuf = null;
  var sfxGain = null, driveGain = null, musicDrive = null;
  function ensureAudio(){
    if (!audio) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audio = new AC();
      var comp = audio.createDynamicsCompressor();
      comp.threshold.value = -20; comp.knee.value = 24;
      comp.ratio.value = 8; comp.attack.value = 0.004; comp.release.value = 0.18;
      comp.connect(audio.destination);
      masterGain = audio.createGain();
      masterGain.gain.value = muted ? 0 : 0.9;
      masterGain.connect(comp);
      musicGain = audio.createGain();
      musicGain.gain.value = 0;
      musicGain.connect(masterGain);
      // Hall: synthetische Impulsantwort (abklingendes
      // Stereo-Rauschen), damit Schrei, Explosionen und
      // Energie-Sounds den grossen Anime-Raum bekommen.
      var verb = audio.createConvolver();
      var vLen = Math.floor(audio.sampleRate * 1.9);
      var vBuf = audio.createBuffer(2, vLen, audio.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var vd = vBuf.getChannelData(ch);
        for (var vi = 0; vi < vLen; vi++) {
          vd[vi] = (Math.random() * 2 - 1) * Math.pow(1 - vi / vLen, 2.6);
        }
      }
      verb.buffer = vBuf;
      var verbWet = audio.createGain();
      verbWet.gain.value = 0.38;
      verb.connect(verbWet); verbWet.connect(masterGain);
      // SFX-Bus: trocken zum Master, dazu Hall-Anteil
      sfxGain = audio.createGain();
      sfxGain.connect(masterGain);
      sfxGain.connect(verb);
      // Musik bekommt nur einen Hauch Hall
      var musicVerbSend = audio.createGain();
      musicVerbSend.gain.value = 0.14;
      musicGain.connect(musicVerbSend); musicVerbSend.connect(verb);
      // Leichte Verzerrung fuer Schrei, Grollen und die
      // Gitarren-Synths der Musik (tanh-Saettigung)
      function makeDrive(out, amount, level){
        var shaper = audio.createWaveShaper();
        var curve = new Float32Array(512);
        for (var ci = 0; ci < 512; ci++) {
          var x = ci / 256 - 1;
          curve[ci] = Math.tanh(amount * x);
        }
        shaper.curve = curve;
        var outGain = audio.createGain();
        outGain.gain.value = level;
        shaper.connect(outGain); outGain.connect(out);
        var inGain = audio.createGain();
        inGain.connect(shaper);
        return inGain;
      }
      driveGain = makeDrive(sfxGain, 2.2, 0.82);
      musicDrive = makeDrive(musicGain, 2.6, 0.8);
      // 2 s weisses Rauschen als Rohmaterial fuer Zischen,
      // Knistern, Wind und Explosionen (wird gefiltert).
      noiseBuf = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
      var data = noiseBuf.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (audio.state === "suspended") audio.resume();
  }
  function applyMute(){
    if (!audio || !masterGain) return;
    var t = audio.currentTime;
    masterGain.gain.cancelScheduledValues(t);
    masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, t, 0.03);
  }
  // Huellkurve: sanftes Einsetzen (attack), bei sustain wird
  // die Lautstaerke gehalten und erst am Ende ausgeblendet,
  // sonst klingt der Ton wie ein Anschlag aus.
  function envGain(t, dur, vol, attack, sustain){
    var g = audio.createGain();
    var a = Math.min(attack || 0.008, dur * 0.9);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0002), t + a);
    if (sustain) {
      g.gain.setValueAtTime(vol, t + Math.max(a, dur - Math.min(0.25, dur * 0.4)));
    }
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    return g;
  }
  // Oszillator-Ton. o: {type, f0, f1, f2, dur, vol, delay|at,
  // attack, sustain, detune, dest, am:{rate,depth},
  // filter:{type,f0,f1,q},
  // vib:{rate,depth}} — f1 ist das Gleitziel, mit f2 geht es
  // erst zu f1 (45 % der Zeit) und dann weiter zu f2.
  function tone(o){
    if (!audio || muted) return;
    try {
      var t = o.at != null ? o.at : audio.currentTime + (o.delay || 0);
      var osc = audio.createOscillator();
      osc.type = o.type || "sine";
      osc.frequency.setValueAtTime(o.f0, t);
      if (o.f1 && o.f2) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur * 0.45);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t + o.dur);
      } else if (o.f1) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
      }
      if (o.detune) osc.detune.value = o.detune;
      var node = osc;
      if (o.filter) {
        var flt = audio.createBiquadFilter();
        flt.type = o.filter.type || "lowpass";
        flt.frequency.setValueAtTime(o.filter.f0, t);
        if (o.filter.f1) flt.frequency.exponentialRampToValueAtTime(Math.max(30, o.filter.f1), t + o.dur);
        flt.Q.value = o.filter.q || 0.7;
        osc.connect(flt); node = flt;
      }
      var g = envGain(t, o.dur, o.vol, o.attack, o.sustain);
      node.connect(g); g.connect(o.dest || sfxGain || masterGain);
      if (o.am) { // raues Growl: schnelle Lautstaerke-Modulation
        var amLfo = audio.createOscillator(), amG = audio.createGain();
        amLfo.frequency.value = o.am.rate || 25;
        amG.gain.setValueAtTime(0.0001, t);
        amG.gain.exponentialRampToValueAtTime(
          Math.max(0.0002, o.vol * (o.am.depth || 0.4)), t + 0.12);
        amLfo.connect(amG); amG.connect(g.gain);
        amLfo.start(t); amLfo.stop(t + o.dur + 0.05);
      }
      if (o.vib) { // Vibrato, setzt sanft ein (Schrei, Fall)
        var lfo = audio.createOscillator(), lg = audio.createGain();
        lfo.frequency.value = o.vib.rate || 6;
        lg.gain.setValueAtTime(0.0001, t);
        lg.gain.exponentialRampToValueAtTime(o.vib.depth, t + o.dur * 0.6);
        lfo.connect(lg); lg.connect(osc.frequency);
        lfo.start(t); lfo.stop(t + o.dur + 0.05);
      }
      osc.start(t); osc.stop(t + o.dur + 0.05);
    } catch (e) {}
  }
  // Gefiltertes Rauschen: Zischen, Wind, Explosion.
  // o: {dur, vol, delay|at, attack, sustain, dest,
  //     filterType, f0, f1, q}
  function noise(o){
    if (!audio || muted || !noiseBuf) return;
    try {
      var t = o.at != null ? o.at : audio.currentTime + (o.delay || 0);
      var src = audio.createBufferSource();
      src.buffer = noiseBuf; src.loop = true;
      var flt = audio.createBiquadFilter();
      flt.type = o.filterType || "bandpass";
      flt.frequency.setValueAtTime(o.f0 || 1000, t);
      if (o.f1) flt.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t + o.dur);
      flt.Q.value = o.q || 0.8;
      var g = envGain(t, o.dur, o.vol, o.attack, o.sustain);
      src.connect(flt); flt.connect(g); g.connect(o.dest || sfxGain || masterGain);
      src.start(t, Math.random() * 1.5); src.stop(t + o.dur + 0.05);
    } catch (e) {}
  }
  // Energie-Knistern: kurze, helle Rausch-Spitzen, zufaellig
  // verteilt und gegen Ende dichter (Aura-Entladungen).
  function crackle(delay, dur, count, vol){
    for (var i = 0; i < count; i++) {
      var p = Math.pow(Math.random(), 0.6);
      noise({ delay: delay + p * dur, dur: 0.02 + Math.random() * 0.04,
        vol: vol * (0.4 + Math.random() * 0.6), attack: 0.002,
        filterType: "highpass", f0: 2600 + Math.random() * 2400 });
    }
  }
  // Tiefer Energie-Druck: Sub-Bass plus dumpfes Rauschen,
  // der "Wumms" unter Explosionen und Verwandlungen.
  function subBoom(delay, vol, dur, f0){
    tone({ type: "sine", f0: f0 || 160, f1: 33, dur: dur, vol: vol, delay: delay });
    noise({ dur: dur * 0.9, vol: vol * 0.55, delay: delay, attack: 0.006,
      filterType: "lowpass", f0: 950, f1: 90 });
  }
  // Energie-Wusch: Bandpass-Rauschen, das durch die
  // Frequenzen faehrt (Schuss, Aufwind, Aura-Schub).
  function whoosh(delay, dur, vol, f0, f1, q){
    noise({ dur: dur, vol: vol, delay: delay, attack: Math.min(0.05, dur * 0.3),
      sustain: true, f0: f0, f1: f1, q: q || 1.1 });
  }
  var sfx = {
    // Sprung: dezent, nur ein weicher Ki-Stoss (kommt oft vor)
    jump: function(){
      tone({ type: "sine", f0: 230, f1: 380, dur: 0.13, vol: 0.033 });
      whoosh(0, 0.12, 0.016, 520, 1200, 1.3);
    },
    // Feder: Ki aufladen und dann kraeftig nach oben schiessen
    spring: function(){
      tone({ type: "sine", f0: 300, f1: 2400, dur: 0.16, vol: 0.035 });
      tone({ type: "sine", f0: 290, f1: 1180, dur: 0.32, vol: 0.07, delay: 0.02 });
      tone({ type: "triangle", f0: 880, f1: 1760, dur: 0.22, vol: 0.026, delay: 0.05 });
      whoosh(0.02, 0.3, 0.04, 700, 2800, 1.4);
      crackle(0.03, 0.18, 4, 0.02);
    },
    // Drachenkugel: glitzerndes Klingeln wie im Anime,
    // kleine Pentatonik-Figur mit langem Nachhall
    star: function(){
      [1318.5, 1568, 1760, 2637].forEach(function(f, i){ // E6 G6 A6 E7
        tone({ type: "sine", f0: f, dur: 0.7, vol: 0.042, delay: i * 0.06 });
        tone({ type: "sine", f0: f * 2, dur: 0.35, vol: 0.011, delay: i * 0.06 });
        tone({ type: "sine", f0: f * 3.01, dur: 0.18, vol: 0.005, delay: i * 0.06 });
      });
      tone({ type: "triangle", f0: 659.3, dur: 0.55, vol: 0.028 });
      noise({ dur: 0.4, vol: 0.011, filterType: "highpass", f0: 6500, attack: 0.05 });
    },
    // Fliegende Wolke: sanfter Aufwind mit Glissando
    cloud: function(){
      whoosh(0, 1.15, 0.075, 420, 1500, 1.1);
      whoosh(0.08, 1.0, 0.035, 900, 2400, 1.6);
      [523.3, 659.3, 784, 1046.5].forEach(function(f, i){ // C5 E5 G5 C6
        tone({ type: "sine", f0: f, dur: 0.8, vol: 0.024, delay: i * 0.09, attack: 0.06, sustain: true });
      });
    },
    // Drache: tiefes, formant-gefiltertes Grollen wie ein
    // fernes Bruellen, dazu Aufwind-Schub und Knistern
    dragon: function(){
      [82, 123].forEach(function(f, i){
        [{ f: 420, v: 0.085 }, { f: 760, v: 0.05 }].forEach(function(fm){
          tone({ type: "sawtooth", f0: f, f1: f * 2, dur: 1.05, vol: fm.v * (i ? 0.55 : 1),
            attack: 0.14, sustain: true, detune: i * 8, dest: driveGain,
            am: { rate: 23, depth: 0.45 },
            filter: { type: "bandpass", f0: fm.f, f1: fm.f * 1.7, q: 2.4 } });
        });
      });
      tone({ type: "sine", f0: 55, f1: 110, dur: 1.0, vol: 0.09, attack: 0.15, sustain: true });
      whoosh(0.05, 1.1, 0.095, 300, 2100, 1.0);
      tone({ type: "triangle", f0: 220, f1: 880, dur: 0.85, vol: 0.042, attack: 0.15, delay: 0.1 });
      crackle(0.15, 0.75, 8, 0.032);
    },
    // Gegner zerplatzt in Energie: tiefer Druck, Knistern
    stomp: function(){
      subBoom(0, 0.15, 0.38, 190);
      noise({ dur: 0.22, vol: 0.09, filterType: "lowpass", f0: 1800, f1: 220, attack: 0.004 });
      tone({ type: "square", f0: 640, f1: 160, dur: 0.12, vol: 0.024,
        filter: { type: "lowpass", f0: 1800, f1: 600 } });
      crackle(0.01, 0.22, 5, 0.035);
    },
    // Energie-Schuss wie in DBZ: kurzes Auflade-Pfeifen,
    // dann das charakteristische abfallende "Wusch-Pew"
    // mit leichtem Warble und Nachhall. In verwandelter
    // Form (big) tiefer, voller, mit Knistern und Druck.
    shoot: function(big){
      var top = big ? 1050 : 1400, end = big ? 150 : 230;
      tone({ type: "sine", f0: 900, f1: 2600, dur: 0.07, vol: 0.028 });
      noise({ dur: 0.08, vol: 0.038, f0: 1500, f1: 4200, q: 2.4, attack: 0.04 });
      tone({ type: "sawtooth", f0: top, f1: end, dur: 0.27, vol: big ? 0.07 : 0.054, delay: 0.05,
        vib: { rate: 34, depth: top * 0.05 },
        filter: { type: "lowpass", f0: 3400, f1: 480, q: 1.5 } });
      tone({ type: "square", f0: top * 1.5, f1: end * 1.6, dur: 0.2, vol: 0.02, delay: 0.05,
        filter: { type: "lowpass", f0: 3800, f1: 700 } });
      tone({ type: "sine", f0: top * 0.5, f1: end * 0.65, dur: 0.25, vol: 0.05, delay: 0.05 });
      whoosh(0.05, 0.24, 0.05, 2800, 620, 1.1);
      if (big) {
        subBoom(0.05, 0.07, 0.3, 150);
        crackle(0.05, 0.18, 5, 0.028);
      }
    },
    // Treffer: wuchtige Energie-Explosion mit Sub-Druck,
    // metallischem Nachklingen und Knister-Regen
    kiHit: function(){
      subBoom(0, 0.21, 0.65, 240);
      noise({ dur: 0.55, vol: 0.17, filterType: "lowpass", f0: 3600, f1: 120, attack: 0.004 });
      whoosh(0.02, 0.45, 0.07, 2400, 420, 1.2);
      tone({ type: "square", f0: 920, f1: 105, dur: 0.22, vol: 0.034,
        filter: { type: "lowpass", f0: 2400, f1: 480 } });
      [1975.5, 2637, 3520].forEach(function(f, i){ // B6 E7 A7, leise Splitter
        tone({ type: "sine", f0: f, dur: 0.4, vol: 0.014, delay: 0.03 + i * 0.04 });
      });
      crackle(0.02, 0.4, 10, 0.055);
    },
    // Verwandlung: erst Ki aufladen (tiefes ansteigendes
    // Brummen, Pfeifen, immer dichteres Knistern, Herz-
    // schlag-Druck), dann der epische, dunkle Schrei —
    // tiefe Saegezahn-Stimmen durch Formant-Filter und
    // leichte Verzerrung, mit rauem Growl und viel Hall,
    // dazu Aura-Explosion und Grollen. Hoehere Stufen
    // schreien laenger und gewaltiger; Ultra Instinkt
    // (Stufe 9) bleibt ruhig und majestaetisch: Chor statt
    // Schrei, sanfter Druck, helles Glitzern.
    transform: function(stage){
      var s = stage || 1;
      var lift = 1 + (s - 1) * 0.028;
      var power = 0.88 + s * 0.04; // 0,92 .. 1,24
      var calm = s >= 9;
      var charge = calm ? 0.75 : 0.92;
      // 1) Ki aufladen
      tone({ type: "sawtooth", f0: 55 * lift, f1: 165 * lift, dur: charge + 0.08, vol: 0.095 * power,
        attack: charge * 0.6, sustain: true, dest: driveGain,
        filter: { type: "lowpass", f0: 240, f1: 1500, q: 3 } });
      tone({ type: "sawtooth", f0: 82.5 * lift, f1: 247 * lift, dur: charge + 0.08, vol: 0.05 * power,
        attack: charge * 0.6, sustain: true, detune: 9, dest: driveGain,
        filter: { type: "lowpass", f0: 360, f1: 2100, q: 3 } });
      tone({ type: "sine", f0: 110 * lift, f1: 330 * lift, dur: charge + 0.05, vol: 0.055,
        attack: charge * 0.55, sustain: true });
      tone({ type: "sine", f0: 680 * lift, f1: 2600 * lift, dur: charge, vol: 0.024,
        attack: charge * 0.65, sustain: true });
      whoosh(0, charge + 0.05, 0.055, 460, 3200, 1.7);
      crackle(0.05, charge - 0.05, calm ? 10 : 20, 0.05);
      // Herzschlag-Druck, gegen Ende schneller und staerker
      var pulses = calm ? 3 : 5;
      for (var pi = 0; pi < pulses; pi++) {
        var pp = pi / pulses;
        subBoom(0.12 + pp * (charge - 0.2), 0.05 + pp * 0.09, 0.32, 120);
      }
      // 2) Schrei + Aura-Explosion
      var cry = charge;
      if (calm) {
        // Majestaetischer Chor: reine, leicht verstimmte
        // Dreieck-Stimmen in G-Dur, langsames Anschwellen
        [392, 493.9, 587.3, 784].forEach(function(f, i){ // G4 B4 D5 G5
          [-6, 6].forEach(function(det){
            tone({ type: "triangle", f0: f * 0.94, f1: f, dur: 1.9, vol: 0.045 - i * 0.007,
              delay: cry, attack: 0.35, sustain: true, detune: det,
              vib: { rate: 4.6, depth: f * 0.004 } });
          });
          tone({ type: "sine", f0: f * 2, dur: 1.6, vol: 0.012, delay: cry + 0.1, attack: 0.4, sustain: true });
        });
        tone({ type: "sine", f0: 98, f1: 196, dur: 1.8, vol: 0.07, delay: cry, attack: 0.3, sustain: true });
        whoosh(cry, 1.7, 0.05, 500, 1800, 1.2);
        subBoom(cry, 0.13, 1.0, 140);
        crackle(cry + 0.15, 1.1, 8, 0.022);
      } else {
        // Dunkler Schrei: Grundton tief (ca. G3), steigt
        // kraftvoll an und haelt mit bebendem Vibrato.
        var base = 196 * lift, dur = 1.25 + s * 0.05;
        var formants = [
          { f: 610, q: 4, v: 0.145 },  // dunkles "Aaa"
          { f: 930, q: 6, v: 0.095 },
          { f: 2250, q: 5, v: 0.042 },
          { f: 3350, q: 6, v: 0.02 }
        ];
        formants.forEach(function(fm){
          tone({ type: "sawtooth", f0: base * 0.78, f1: base * 1.3, f2: base * 1.16,
            dur: dur, vol: fm.v * power, delay: cry, attack: 0.07, sustain: true,
            dest: driveGain, am: { rate: 26, depth: 0.38 },
            vib: { rate: 5.8, depth: base * 0.05 },
            filter: { type: "bandpass", f0: fm.f, f1: fm.f * 1.22, q: fm.q } });
        });
        // Verstimmte Zweitstimmen fuer raue, breite Kraft
        [-13, 11].forEach(function(det){
          tone({ type: "sawtooth", f0: base * 0.78, f1: base * 1.3, f2: base * 1.16,
            dur: dur, vol: 0.07 * power, delay: cry, attack: 0.08, sustain: true,
            detune: det, dest: driveGain, am: { rate: 23, depth: 0.42 },
            vib: { rate: 5.2, depth: base * 0.055 },
            filter: { type: "bandpass", f0: 610, f1: 745, q: 4 } });
        });
        // Oktave darunter: das dunkle Fundament des Schreis
        tone({ type: "sawtooth", f0: base * 0.39, f1: base * 0.65, f2: base * 0.58,
          dur: dur, vol: 0.11 * power, delay: cry, attack: 0.06, sustain: true,
          dest: driveGain, am: { rate: 26, depth: 0.35 },
          filter: { type: "lowpass", f0: 380, f1: 620, q: 1.4 } });
        // Atem-/Stimm-Rauschen oben drauf
        noise({ dur: dur * 0.9, vol: 0.035 * power, delay: cry, attack: 0.1, sustain: true,
          f0: 1500, f1: 2100, q: 0.7 });
        // Aura-Explosion und Grollen
        whoosh(cry, 1.45, 0.15 * power, 320, 2600, 0.9);
        noise({ dur: 1.0, vol: 0.06, delay: cry + 0.04, attack: 0.18, sustain: true,
          filterType: "highpass", f0: 1900 });
        subBoom(cry, 0.23 * power, 1.15, 175);
        noise({ dur: 1.7, vol: 0.1 * power, delay: cry, attack: 0.12, sustain: true,
          filterType: "lowpass", f0: 240, f1: 70 });
        crackle(cry, 1.0, 18, 0.06);
      }
      // Glitzer-Ausklang der neuen Form
      [1568, 2093, 2637, 3136].forEach(function(f, i){
        tone({ type: "sine", f0: f * lift, dur: 0.7, vol: 0.028,
          delay: cry + (calm ? 0.8 : 0.65) + i * 0.09 });
      });
    },
    // Brechende Plattform: Splittern und dumpfer Stoss
    crack: function(){
      noise({ dur: 0.2, vol: 0.085, f0: 950, f1: 260, q: 1.3, attack: 0.004 });
      subBoom(0, 0.08, 0.3, 150);
      crackle(0, 0.14, 6, 0.04);
    },
    // Game Over: dramatisch abfallend, dann Aufprall
    fall: function(){
      tone({ type: "sawtooth", f0: 620, f1: 98, dur: 1.15, vol: 0.055, attack: 0.03, sustain: true,
        vib: { rate: 5, depth: 14 }, dest: driveGain,
        filter: { type: "lowpass", f0: 2100, f1: 300, q: 1.6 } });
      tone({ type: "triangle", f0: 1240, f1: 196, dur: 1.15, vol: 0.038, attack: 0.03, sustain: true });
      whoosh(0, 1.1, 0.06, 1800, 220, 1.2);
      subBoom(1.08, 0.16, 0.6, 100);
      crackle(1.1, 0.3, 6, 0.04);
    }
  };

  /* ---------------- Menue-Musik ----------------
     Eigene Anime-Opening-Melodie in der Stimmung des
     legendaeren Cha-La-Intros — beschwingt, treibend,
     mit E-Gitarren-artigem Synth, Power-Chord-Chugs,
     Blaeser-Stabs, pumpendem Bass und Rock-Drums —
     aber eine eigene Komposition, nicht die kopierte
     Original-Melodie. 8 Takte Loop bei 152 BPM, leise.
     Laeuft im Startmenue, leiser in Pause und Game-Over,
     blendet im Spiel aus. Startet erst nach der ersten
     Beruehrung/Taste (Autoplay-Regeln) und respektiert
     den Ton-Schalter ueber den Master-Regler. */
  var MUSIC_STEP = 60 / 152 / 2; // Achtel bei 152 BPM
  // Akkorde je Takt: [Bass-Grundton (Midi), Akkordtoene]
  var CHORDS = [
    [48, [60, 64, 67]], // C
    [43, [59, 62, 67]], // G
    [45, [57, 60, 64]], // Am
    [41, [57, 60, 65]], // F
    [48, [60, 64, 67]], // C
    [43, [59, 62, 67]], // G
    [41, [57, 60, 65]], // F
    [43, [59, 62, 67]]  // G, dann zurueck auf C
  ];
  // Hook-Melodie je Takt: [Midi, Laenge in Achteln],
  // 0 = Pause (gibt der Hook ihren Punch). Motiv, das
  // sich steigert und in Takt 8 Luft holt vor dem Loop.
  var MELODY = [
    [[76,1],[79,1],[84,2],[0,1],[79,1],[81,2]],
    [[83,2],[81,1],[79,1],[76,2],[74,2]],
    [[76,1],[81,1],[84,2],[83,1],[81,1],[79,2]],
    [[81,2],[77,1],[79,1],[76,4]],
    [[79,1],[84,1],[86,2],[84,1],[83,1],[81,2]],
    [[83,1],[79,1],[81,1],[83,1],[86,2],[83,2]],
    [[84,1],[81,1],[79,1],[77,1],[76,1],[74,1],[72,2]],
    [[74,1],[76,1],[79,2],[83,2],[0,1],[79,1]]
  ];
  var MELODY_AT = {};
  (function(){
    var step = 0;
    MELODY.forEach(function(bar){
      bar.forEach(function(n){ MELODY_AT[step] = n; step += n[1]; });
    });
  })();
  function midiHz(m){ return 440 * Math.pow(2, (m - 69) / 12); }
  function musicLevelFor(s){
    return s === "menu" ? 1 : s === "over" ? 0.75 : s === "paused" ? 0.35 : 0;
  }
  function updateMusicLevel(){
    if (!audio || !musicGain) return;
    var target = musicLevelFor(state) * 0.4; // deutlich leiser (halb so laut)
    var t = audio.currentTime;
    musicGain.gain.cancelScheduledValues(t);
    // Einblenden sanft (nach Game Over extra langsam, damit
    // der Fall-Sound ausklingen kann), Ausblenden zuegiger.
    var tau = target > musicGain.gain.value ? (state === "over" ? 1.1 : 0.45) : 0.28;
    musicGain.gain.setTargetAtTime(target, t, tau);
  }
  function scheduleStep(step, t){
    var bar = Math.floor(step / 8), beat = step % 8;
    var chord = CHORDS[bar], root = chord[0], tones = chord[1];
    var note = MELODY_AT[step];
    if (note && note[0] > 0) {
      // Lead wie eine E-Gitarre: Saegezahn plus Rechteck
      // durch leichte Verzerrung, bei langen Toenen Vibrato
      var f = midiHz(note[0]), dur = note[1] * MUSIC_STEP * 0.94;
      var vib = note[1] >= 2 ? { rate: 5.6, depth: f * 0.006 } : null;
      tone({ type: "sawtooth", f0: f, dur: dur, vol: 0.026, at: t, attack: 0.01,
        sustain: true, dest: musicDrive, vib: vib,
        filter: { type: "lowpass", f0: 4300, q: 0.7 } });
      tone({ type: "square", f0: f, dur: dur, vol: 0.017, at: t, attack: 0.01,
        sustain: true, dest: musicDrive, vib: vib,
        filter: { type: "lowpass", f0: 3200, q: 0.6 } });
      tone({ type: "triangle", f0: f, dur: dur, vol: 0.03, at: t, attack: 0.01,
        sustain: true, dest: musicGain, vib: vib });
      tone({ type: "sine", f0: f * 2, dur: dur * 0.8, vol: 0.009, at: t, dest: musicGain });
    }
    // Power-Chord-Chugs: kurze, gedaempfte Gitarren-
    // Akkorde (Grundton, Quinte, Oktave) in Achteln,
    // auf den Zaehlen 1 und 3 mit mehr Druck
    var accent = (beat === 0 || beat === 4) ? 1.7 : 1;
    [12, 19, 24].forEach(function(off){
      tone({ type: "sawtooth", f0: midiHz(root + off), dur: MUSIC_STEP * 0.55,
        vol: 0.011 * accent, at: t, attack: 0.004, dest: musicDrive,
        filter: { type: "lowpass", f0: 1700, q: 0.8 } });
    });
    // Blaeser-Stabs auf den Takt-Anfaengen der Hook-Phrasen
    if (beat === 0 && bar % 2 === 0) {
      tones.forEach(function(m){
        tone({ type: "sawtooth", f0: midiHz(m + 12), dur: 0.24, vol: 0.017,
          at: t, attack: 0.012, sustain: true, dest: musicGain,
          filter: { type: "lowpass", f0: 2700, q: 1 } });
      });
    }
    // Treibender Bass in Achteln (Grundton, Oktave, Quinte)
    // plus Sub-Fundament eine Oktave darunter
    var bassOff = [0, 0, 12, 0, 7, 0, 12, 7][beat];
    tone({ type: "triangle", f0: midiHz(root + bassOff), dur: MUSIC_STEP * 0.9,
      vol: 0.055, at: t, dest: musicGain });
    tone({ type: "sine", f0: midiHz(root - 12 + (bassOff === 12 ? 12 : 0)),
      dur: MUSIC_STEP * 0.9, vol: 0.032, at: t, dest: musicGain });
    if (beat === 0) { // Akkord-Pad ueber den ganzen Takt
      tones.forEach(function(m){
        tone({ type: "triangle", f0: midiHz(m), dur: MUSIC_STEP * 8, vol: 0.011,
          at: t, attack: 0.25, sustain: true, dest: musicGain });
      });
    }
    // Arpeggio-Glitzer eine Oktave ueber den Akkordtoenen
    if (beat % 2 === 1) {
      var arp = tones[[1, 2, 1, 2][(beat - 1) / 2]] + 12;
      tone({ type: "sine", f0: midiHz(arp), dur: MUSIC_STEP * 0.85, vol: 0.01, at: t, dest: musicGain });
    }
    // Rock-Drums: Kick treibend mit Synkope, Snare auf
    // 2 und 4, Hi-Hat in Achteln plus Sechzehntel-Ghosts,
    // Crash am Phrasen-Anfang, Tom-Fill vor dem Loop
    if (beat === 0 || beat === 4 || (beat === 7 && bar % 2 === 1)) {
      tone({ type: "sine", f0: 140, f1: 50, dur: 0.16, vol: 0.075, at: t, dest: musicGain });
    }
    if (beat === 2 || beat === 6) {
      noise({ dur: 0.13, vol: 0.028, f0: 2000, q: 0.9, at: t, dest: musicGain });
      tone({ type: "triangle", f0: 195, f1: 150, dur: 0.09, vol: 0.02, at: t, dest: musicGain });
    }
    noise({ dur: 0.045, vol: beat % 2 === 0 ? 0.007 : 0.011,
      filterType: "highpass", f0: 7000, at: t, dest: musicGain });
    if (beat % 2 === 1) {
      noise({ dur: 0.035, vol: 0.005, filterType: "highpass", f0: 8000,
        at: t + MUSIC_STEP / 2, dest: musicGain });
    }
    if (beat === 0 && (bar === 0 || bar === 4)) {
      noise({ dur: 0.75, vol: 0.026, filterType: "highpass", f0: 5200,
        at: t, attack: 0.004, dest: musicGain });
    }
    if (bar === 7 && beat >= 4) {
      tone({ type: "sine", f0: [185, 156, 131, 104][beat - 4], f1: 70,
        dur: 0.18, vol: 0.045, at: t, dest: musicGain });
    }
  }
  var musicTimer = null, musicStep = 0, musicNextTime = 0, musicStarted = false;
  function musicTick(){
    if (!audio) return;
    // Im Spiel (ausgeblendet) und bei verstecktem Tab keine
    // neuen Noten planen; die Loop-Position friert ein und
    // laeuft im Menue genau dort weiter.
    if (document.hidden || (musicLevelFor(state) === 0 && musicGain.gain.value < 0.02)) {
      musicNextTime = audio.currentTime + 0.08;
      return;
    }
    while (musicNextTime < audio.currentTime + 0.28) {
      scheduleStep(musicStep, musicNextTime);
      musicStep = (musicStep + 1) % 64;
      musicNextTime += MUSIC_STEP;
    }
  }
  function startMusic(){
    if (musicStarted || !audio) return;
    musicStarted = true;
    musicNextTime = audio.currentTime + 0.08;
    musicTimer = setInterval(musicTick, 90);
    updateMusicLevel();
  }
  // Autoplay-Regeln: Audio und Musik erst nach der ersten
  // Beruehrung oder Taste starten (danach ist es ein No-op).
  function unlockAudio(){
    ensureAudio();
    startMusic();
  }
  listen(document, "pointerdown", unlockAudio);
  listen(document, "keydown", unlockAudio);

  /* ---------------- Physics constants ----------------
     Jump velocity 12.4 with gravity 0.38 reaches
     12.4^2 / (2*0.38) = 202 px of height.
     The generator below NEVER places the next solid platform
     more than MAX_GAP (114 px, ~56% of the jump height) above
     the previous solid one, and limits the sideways offset to
     what is comfortably reachable in the airtime. Breaking
     platforms are only ever extras beside that guaranteed
     chain, never the only way up. So a lock-out like the one
     at 973 points cannot happen again. */
  var GRAV = 0.38;
  var JUMP_V = 12.4;
  var MAX_GAP = 114;
  var MAX_SPEED = 6.0;

  /* ---------------- Verwandlungs-Leiter ----------------
     Alle 200 Punkte eine neue Form, von Kaioken (200) bis
     Ultra Instinkt (1800, letzte Stufe). Der Fokus liegt auf
     Skins und Effekten (Haare, Aura-Farbe, Blitze, Leuchten);
     die Staerke steigt nur leicht: pro Stufe +0,09 Sprung-
     kraft und +0,045 Tempo, selbst Ultra Instinkt bleibt
     bescheiden (13,2 statt 12,4 / 6,4 statt 6,0) und ruhig
     steuerbar. Die Plattform-Generierung rechnet immer mit
     den Basis-Werten oben, die garantierte Kette bleibt also
     in jeder Form erreichbar — Verwandlungen geben nur
     etwas mehr Luft nach oben. */
  var FORM_STEP = 200;
  var FORMS = [
    { name: "Normalform", color: "#57c8ff", rgb: "87,200,255",
      hair: ["#2b3049", "#1b1e2a", "#10121c"], hairStyle: "normal",
      highlight: "rgba(120,160,255,.35)", brow: "#1b1e2a", eye: "#1b1e2a",
      auraRgb: null, auraLightRgb: null, aura2Rgb: null, lightning: null },
    { name: "Kaioken", color: "#ff5040", rgb: "255,80,64",
      hair: ["#571b26", "#2e0e16", "#17060b"], hairStyle: "normal",
      highlight: "rgba(255,96,80,.85)", brow: "#2e0e16", eye: "#e83a26",
      auraRgb: "255,64,48", auraLightRgb: "255,155,125", aura2Rgb: null, lightning: null,
      sub: "Rote Aura \u00b7 dunkle Haare mit rotem Schimmer" },
    { name: "Super Saiyajin 1", color: "#ffd94d", rgb: "255,217,77",
      hair: ["#fff3b0", "#ffd94d", "#f08c00"], hairStyle: "up",
      highlight: "rgba(255,252,220,.85)", brow: "#d98a00", eye: "#14a08e",
      auraRgb: "255,180,40", auraLightRgb: "255,226,135", aura2Rgb: null, lightning: null,
      sub: "Goldene Haare \u00b7 goldene Aura" },
    { name: "Super Saiyajin 2", color: "#ffcf2e", rgb: "255,207,46",
      hair: ["#fff6b8", "#ffcf2e", "#e07b00"], hairStyle: "up",
      highlight: "rgba(255,255,235,.95)", brow: "#c77400", eye: "#14a08e",
      auraRgb: "255,192,28", auraLightRgb: "255,235,150", aura2Rgb: null,
      lightning: "rgba(190,235,255,.95)",
      sub: "Noch goldener \u00b7 Blitze in der Aura" },
    { name: "Super Saiyajin 3", color: "#ffc21f", rgb: "255,194,31",
      hair: ["#ffedb0", "#ffc21f", "#d97a00"], hairStyle: "long",
      highlight: "rgba(255,252,220,.9)", brow: "#c77400", eye: "#14a08e", noBrows: true,
      auraRgb: "255,178,26", auraLightRgb: "255,232,140", aura2Rgb: null, lightning: null,
      sub: "Sehr lange goldene Haare" },
    { name: "Super Saiyajin 4", color: "#ff6a3d", rgb: "255,106,61",
      hair: ["#3a3f52", "#1b1e2a", "#0d0f16"], hairStyle: "up", fur: true,
      highlight: "rgba(255,140,90,.7)", brow: "#1b1e2a", eye: "#e8a81c",
      auraRgb: "255,110,45", auraLightRgb: "255,192,112", aura2Rgb: null, lightning: null,
      sub: "Rotes Fell \u00b7 schwarze Haare \u00b7 Affenschwanz" },
    { name: "Super Saiyajin Gott", color: "#ff6a55", rgb: "255,106,85",
      hair: ["#ff9a80", "#e83a26", "#a81608"], hairStyle: "normal", slim: true,
      highlight: "rgba(255,200,180,.9)", brow: "#a81608", eye: "#d92b20",
      auraRgb: "255,92,62", auraLightRgb: "255,175,145", aura2Rgb: null, lightning: null,
      sub: "Rote Haare \u00b7 rote Aura \u00b7 schlanker" },
    { name: "Super Saiyajin Blue", color: "#4fc3ff", rgb: "79,195,255",
      hair: ["#bdf1ff", "#3fc6ff", "#1479d6"], hairStyle: "up",
      highlight: "rgba(240,252,255,.95)", brow: "#1479d6", eye: "#1479d6",
      auraRgb: "64,182,255", auraLightRgb: "175,232,255", aura2Rgb: null, lightning: null,
      sub: "Blaue Haare \u00b7 blaue Aura" },
    { name: "Blue Kaioken", color: "#ff7a66", rgb: "255,122,102",
      hair: ["#bdf1ff", "#3fc6ff", "#1479d6"], hairStyle: "up",
      highlight: "rgba(255,180,160,.95)", brow: "#1479d6", eye: "#1479d6",
      auraRgb: "64,182,255", auraLightRgb: "175,232,255", aura2Rgb: "255,64,48",
      lightning: "rgba(255,150,130,.95)",
      sub: "Blau-rote Aura \u00b7 knisternde Energie" },
    { name: "Ultra Instinkt", color: "#dfeaff", rgb: "223,234,255",
      hair: ["#ffffff", "#e8f1ff", "#a9bddd"], hairStyle: "up", calm: true,
      highlight: "rgba(255,255,255,.95)", brow: "#b9cbe8", eye: "#7e97ba",
      auraRgb: "192,216,255", auraLightRgb: "242,248,255", aura2Rgb: null, lightning: null,
      sub: "Silberwei\u00dfe Haare \u00b7 ruhiges Leuchten \u00b7 letzte Stufe" }
  ];
  var stage = 0;        // current form, 0 = normal, 9 = Ultra Instinkt
  var transformFx = 0;  // frames left of the transformation effect
  function form(){ return FORMS[stage]; }
  function jumpV(){ return JUMP_V + stage * 0.09; }
  function maxSpeed(){ return MAX_SPEED + stage * 0.045; }
  function steerFactor(){ return 1 + stage * 0.012; }

  function reachableDx(gap){
    // airtime until the player falls back to `gap` height,
    // times top sideways speed, with a big safety factor
    var disc = Math.max(0, JUMP_V * JUMP_V - 2 * GRAV * gap);
    var airtime = (JUMP_V + Math.sqrt(disc)) / GRAV;
    return clamp(airtime * MAX_SPEED * 0.48, 100, 148);
  }
  function wrapDist(a, b){
    var d = Math.abs(a - b);
    return Math.min(d, W - d);
  }

  /* ---------------- State ---------------- */
  var state = "menu"; // menu | playing | paused | over
  function setState(s){ state = s; gameEl.dataset.state = s; updateMusicLevel(); }
  var player, platforms, stars, items, enemies, particles, clouds, bgStars, shots;
  var anchor = null;        // last guaranteed (solid) platform of the chain
  var rowsSinceFlight = 99; // cooldown counter for cloud/dragon items
  var ascent, maxAscent, bonus, starCount;
  var boss = null, bossOrbs = [], nextBossAt = 250;
  // Original vector interpretations of the characters' defining silhouettes.
  var bossProfiles = [
    {id:"piccolo",name:"Piccolo Daimao",skin:"#79bf61",dark:"#326a40",trim:"#b466b7"},
    {id:"frieza",name:"Freezer",skin:"#eee8f5",dark:"#a99ab9",trim:"#8737b0"},
    {id:"cell",name:"Cell",skin:"#88c94d",dark:"#31583d",trim:"#d2b45c"},
    {id:"jiren",name:"Jiren",skin:"#b4aab4",dark:"#62596c",trim:"#d93e48"},
    {id:"buu",name:"Majin Buu",skin:"#ef91b2",dark:"#b95178",trim:"#e2b43e"},
    {id:"beerus",name:"Beerus",skin:"#a87acb",dark:"#654785",trim:"#e8bd54"},
    {id:"black",name:"Goku Black",skin:"#e8b18b",dark:"#aa705a",trim:"#e598ae"},
    {id:"zamasu",name:"Zamasu",skin:"#84bd85",dark:"#477e58",trim:"#6bb5d6"},
    {id:"hit",name:"Hit",skin:"#b099c6",dark:"#715d89",trim:"#6a4b86"},
    {id:"raditz",name:"Raditz",skin:"#dca780",dark:"#9e6d54",trim:"#d6b36a"},
    {id:"nappa",name:"Nappa",skin:"#e7b28a",dark:"#ae795d",trim:"#d6b36a"},
    {id:"vegeta",name:"Vegeta",skin:"#edba92",dark:"#a77459",trim:"#d6b36a"},
    {id:"tao",name:"Tao Pai Pai",skin:"#e6b28d",dark:"#a6745f",trim:"#d580a1"},
    {id:"pilaf",name:"Pilaf",skin:"#78b7db",dark:"#447eaf",trim:"#bc7253"},
    {id:"gero",name:"Dr. Gero",skin:"#e2b795",dark:"#9b705c",trim:"#b24645"},
    {id:"a17",name:"C 17",skin:"#edbd98",dark:"#aa745b",trim:"#e6a544"},
    {id:"a18",name:"C 18",skin:"#edbd98",dark:"#aa745b",trim:"#9cc7e6"},
    {id:"dabura",name:"Dabura",skin:"#c6514b",dark:"#8a3439",trim:"#e5c065"},
    {id:"babidi",name:"Babidi",skin:"#e7c86d",dark:"#a48749",trim:"#765499"},
    {id:"broly",name:"Broly",skin:"#e4aa80",dark:"#a76c50",trim:"#88ba44"},
    {id:"fusion",name:"Zamasu fusioniert",skin:"#85ba83",dark:"#487957",trim:"#c34258"},
    {id:"red",name:"General Red",skin:"#dfaa86",dark:"#a06e56",trim:"#b93840"}
  ];
  var combo = 0, comboTime = 0;
  var comboEl = document.createElement("div");
  comboEl.className = "combo-indicator";
  comboEl.setAttribute("role", "status");
  scoreBoxEl.appendChild(comboEl);
  function resetCombo(){
    combo = 0; comboTime = 0;
    comboEl.classList.remove("show");
  }
  function awardCombo(base, label){
    combo++;
    comboTime = 180;
    var multiplier = combo >= 6 ? 3 : combo >= 4 ? 2 : combo >= 2 ? 1.5 : 1;
    var reward = Math.round(base * multiplier);
    bonus += reward;
    comboEl.textContent = "Combo " + combo + " · ×" + multiplier;
    comboEl.classList.toggle("show", combo >= 2);
    toast("+" + reward + " " + label + (combo >= 2 ? " · Combo ×" + multiplier : ""));
  }
  function updateBoss(dt){
    if (!boss && Math.floor(maxAscent / 10) >= nextBossAt) {
      var kind = Math.floor((nextBossAt - 250) / 450) % bossProfiles.length;
      var hp = 3 + Math.min(2, Math.floor((nextBossAt - 250) / 900));
      boss = { x:W / 2, y:H * .26, hp:hp, maxHp:hp, kind:kind, age:0, attack:85 };
      nextBossAt += 450;
      toast(bossProfiles[kind].name + " erscheint!");
    }
    if (boss) {
      boss.age += dt;
      boss.x = W / 2 + Math.sin(boss.age * .022) * Math.max(0, W / 2 - 60);
      boss.y = H * .26 + Math.sin(boss.age * .035) * 9;
      boss.attack -= dt;
      if (boss.attack <= 0) {
        boss.attack = 95;
        bossOrbs.push({x:boss.x, y:boss.y + 24, vx:clamp((player.x - boss.x) * .006, -1.4, 1.4), vy:3.2});
      }
      if (boss.age > 1080) {
        boss = null;
        toast("Der Boss zieht sich zurück.");
      }
    }
    for (var i = bossOrbs.length - 1; i >= 0; i--) {
      var orb = bossOrbs[i];
      orb.x += orb.vx * dt; orb.y += orb.vy * dt;
      var dx = player.x - orb.x, dy = player.y - orb.y;
      if (dx * dx + dy * dy < (player.r + 10) * (player.r + 10)) {
        if (!player.flight) {
          resetCombo();
          player.vy = Math.max(player.vy, 2);
          toast("Combo verloren!");
        }
        burst(orb.x, orb.y, "#ff6d9d", 12, 3);
        bossOrbs.splice(i, 1);
      } else if (orb.y > H + 40 || orb.x < -40 || orb.x > W + 40) {
        bossOrbs.splice(i, 1);
      }
    }
  }

  var bossPathCache = new Map();
  function bossPath(d){
    if (!bossPathCache.has(d)) bossPathCache.set(d, new Path2D(d));
    return bossPathCache.get(d);
  }
  function drawBossFigure(p){
    var id = p.id, ink = "#292036";
    if (id === "jiren" || id === "nappa" || id === "broly") ctx.scale(1.25, .97);
    else if (id === "beerus") ctx.scale(.83, 1.07);
    else if (id === "babidi" || id === "pilaf") ctx.scale(.85, .83);
    function path(d, fill, stroke){
      var q = bossPath(d);
      if (fill) { ctx.fillStyle = fill; ctx.fill(q); }
      if (stroke !== false) { ctx.strokeStyle = stroke || ink; ctx.lineWidth = 1.5; ctx.stroke(q); }
    }
    function oval(x,y,rx,ry,c,stroke){
      ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
      ctx.fillStyle = c; ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.3; ctx.stroke(); }
    }
    function line(d,c,w){
      ctx.strokeStyle = c; ctx.lineWidth = w || 1.5; ctx.stroke(bossPath(d));
    }
    ctx.lineJoin = "round"; ctx.lineCap = "round";
    var saiyan = id === "raditz" || id === "nappa" || id === "vegeta";
    var kai = id === "black" || id === "zamasu" || id === "fusion";
    var armor = id === "cell" || id === "frieza" || saiyan;
    var suit = id === "jiren" ? "#c93440" : id === "hit" ? "#654b82" :
      kai ? "#353040" : id === "piccolo" ? "#28594f" : id === "beerus" ? "#497fc2" :
      id === "tao" ? "#c17a9b" : id === "pilaf" ? "#b36b44" :
      id === "gero" || id === "red" ? "#b43e43" : id === "a17" ? "#353846" :
      id === "a18" ? "#303543" : id === "dabura" ? "#e9e0ca" :
      id === "babidi" ? "#755498" : id === "broly" ? p.skin : p.skin;
    var pants = id === "buu" ? "#eee6f4" : id === "beerus" ? "#4989ce" :
      kai ? "#45415a" : saiyan ? "#354f9a" : id === "jiren" ? "#34303e" : id === "broly" ? "#805499" :
      id === "a17" ? "#53677b" : id === "a18" ? "#363442" : suit;
    // Tails, capes, wings and long hair sit behind the body.
    if (id === "frieza" || id === "beerus") {
      line("M 10 14 C 44 12 43 39 27 41 C 15 43 19 29 28 31",ink,8);
      line("M 10 14 C 44 12 43 39 27 41 C 15 43 19 29 28 31",p.skin,5);
    }
    if (id === "dabura" || id === "babidi") path("M -15 -15 L -28 -9 L -34 32 Q 0 42 34 32 L 28 -9 L 15 -15 Z","#423750");
    if (id === "a18") path("M -12 -32 L -17 -11 L -10 -10 L 0 -18 L 10 -10 L 17 -11 L 12 -32 Z","#e6bd67");
    if (id === "piccolo") {
      path("M -15 -15 L -30 -5 L -36 32 Q 0 42 36 32 L 30 -5 L 15 -15 Z","#95528f");
      path("M -16 -16 L -27 -10 L -19 -4 L -10 -10 M 16 -16 L 27 -10 L 19 -4 L 10 -10","#e1bd6b");
    }
    if (id === "buu") {
      path("M -13 -14 L -28 -11 L -33 28 Q 0 35 33 28 L 28 -11 L 13 -14 Z","#e6dcef");
      path("M 3 -39 Q 10 -53 23 -48 Q 31 -44 26 -39 Q 20 -44 13 -39 Z",p.skin);
    }
    if (id === "cell") {
      path("M -12 -15 Q -30 -18 -34 22 L -18 13 L -4 -6 Z","#283d3e");
      path("M 12 -15 Q 30 -18 34 22 L 18 13 L 4 -6 Z","#283d3e");
    }
    if (id === "raditz") {
      path("M -15 -35 L -29 -16 L -35 19 L -26 14 L -31 34 L -14 25 L 0 -12 L 14 25 L 31 34 L 26 14 L 35 19 L 29 -16 L 15 -35 Z","#302638");
      line("M -23 -13 Q -25 5 -29 20 M 23 -13 Q 25 5 29 20","#514154",1.5);
    }
    // Legs and boots.
    if (id === "buu") {
      path("M -14 12 Q -24 22 -17 38 L -5 39 Q -1 26 0 15 Z M 14 12 Q 24 22 17 38 L 5 39 Q 1 26 0 15 Z",pants);
    } else path("M -13 12 L -1 13 L -3 32 L -8 42 L -19 40 L -16 29 Z",pants);
    if (id !== "buu") path("M 13 12 L 1 13 L 3 32 L 8 42 L 19 40 L 16 29 Z",pants);
    var boot = id === "buu" ? "#e5b644" : kai || id === "jiren" || saiyan ? "#eee7da" :
      id === "beerus" ? "#e0b548" : p.dark;
    path("M -19 33 L -6 35 L -8 42 L -21 46 L -24 43 Z",boot);
    path("M 19 33 L 6 35 L 8 42 L 21 46 L 24 43 Z",boot);
    line("M -19 36 L -8 38 M 19 36 L 8 38",p.dark,1.3);
    // Arms and torso.
    path("M -12 -13 Q -22 -18 -25 -7 L -30 8 L -24 15 L -18 11 L -14 0 Z",suit);
    path("M 12 -13 Q 22 -18 25 -7 L 30 8 L 24 15 L 18 11 L 14 0 Z",suit);
    oval(-25,13,5,6,p.skin,ink); oval(25,13,5,6,p.skin,ink);
    path("M -12 -16 Q 0 -20 12 -16 L 18 -5 L 13 16 Q 0 21 -13 16 L -18 -5 Z",suit);
    if (id === "jiren") {
      path("M -12 -16 Q -23 -19 -26 -7 L -17 -2 L -12 -8 M 12 -16 Q 23 -19 26 -7 L 17 -2 L 12 -8","#d23d46");
      line("M -22 -12 Q -18 -15 -14 -12 M 22 -12 Q 18 -15 14 -12","#fa7c70",1.5);
    }
    if (id === "buu") {
      oval(-15,-10,5,4,p.skin,ink); oval(15,-10,5,4,p.skin,ink);
      line("M -6 -6 Q 0 -2 6 -6 M 0 0 L 0 7",p.dark,1.3);
    }
    if (id === "frieza" || id === "cell") {
      line("M -23 0 L -20 6 M 23 0 L 20 6 M -13 23 L -11 29 M 13 23 L 11 29",p.dark,1.3);
    }
    if (saiyan) {
      path("M -12 -15 L -6 -12 L -10 -4 L 10 -4 L 6 -12 L 12 -15 L 17 -4 L 12 15 L -12 15 L -17 -4 Z","#e9e5d5");
      path("M -10 1 L 10 1 L 9 12 L -9 12 Z","#c7a651");
      line("M -9 5 L 9 5 M -9 9 L 9 9","#816b36");
    } else if (id === "cell") {
      path("M -11 -14 L 0 -8 L 11 -14 L 15 -3 L 9 10 L 0 14 L -9 10 L -15 -3 Z","#a5d755");
      path("M -11 -8 L -2 -5 L -3 7 L -12 1 Z M 11 -8 L 2 -5 L 3 7 L 12 1 Z","#343841");
      for (var n=0;n<10;n++) {
        var xx = (n%2 ? 1 : -1) * (8 + (n%3)*3), yy = -10 + n*2.5;
        oval(xx,yy,1.5,2,"#30583c");
      }
    } else if (id === "frieza") {
      oval(0,-6,10,8,p.trim,ink);
      oval(-17,-9,5,7,p.trim,ink); oval(17,-9,5,7,p.trim,ink);
      path("M -7 10 Q 0 14 7 10 L 8 15 L -8 15 Z",p.dark);
    } else if (id === "jiren") {
      path("M -17 -9 L -9 -12 L -4 5 L 0 13 L 4 5 L 9 -12 L 17 -9 L 13 16 L -13 16 Z","#332d39");
      path("M -5 -12 L 0 -6 L 5 -12 L 2 3 L -2 3 Z","#e65052");
    } else if (id === "buu") {
      path("M -13 10 Q 0 15 13 10 L 14 17 Q 0 22 -14 17 Z","#282132");
      oval(0,15,5,4,"#e4b83f",ink); line("M -2 12 L 0 17 L 2 12",ink,1);
      for (var k=0;k<4;k++) oval(-8+k*5,-7+(k%2)*3,1,1,p.dark);
    } else if (id === "beerus") {
      path("M -16 -15 L 0 -9 L 16 -15 L 12 -3 L 0 3 L -12 -3 Z","#27263a",p.trim);
      path("M 0 -9 L 4 -5 L 0 0 L -4 -5 Z","#5ea6e0",p.trim);
      path("M -13 10 L 13 10 L 13 16 L -13 16 Z",p.trim);
    } else if (kai) {
      path("M -11 -15 L -5 -10 L 0 -3 L 5 -10 L 11 -15 L 14 -5 L 8 10 L -8 10 L -14 -5 Z","#353040","#d6ae5e");
      path("M -13 9 L 13 9 L 13 15 L -13 15 Z",id === "black" ? "#b62e42" : "#71b5d9");
    } else if (id === "hit") {
      path("M -13 -18 L -8 -23 L 8 -23 L 13 -18 L 9 -8 L -9 -8 Z","#73568f");
      line("M 0 -10 L 0 16 M -13 -3 L -3 2 M 13 -3 L 3 2 M -12 5 L -3 9 M 12 5 L 3 9","#a58ab7");
    } else if (id === "a17" || id === "a18") {
      path("M -10 -14 L 0 -8 L 10 -14 L 12 12 L 0 16 L -12 12 Z","#303541");
      if (id === "a17") path("M -12 -16 Q 0 -20 12 -16 L 9 -10 L -10 -10 Z","#e6ad44");
      else {
        path("M -8 -13 L 0 -9 L 8 -13 L 6 8 L -6 8 Z","#cbd4e4");
        line("M -6 -5 L 6 -5 M -6 0 L 6 0 M -5 5 L 5 5","#6577a0",2);
      }
    } else if (id === "broly") {
      path("M -11 8 L 0 12 L 11 8 L 17 20 L 7 28 L 0 22 L -8 28 L -17 20 Z","#83ad3e");
      path("M -13 -14 L 0 -10 L 13 -14 L 9 -9 L -9 -9 Z","#d9b747");
      oval(0,-10,3,3,"#38a9a0",ink);
    } else if (id === "gero" || id === "red" || id === "dabura" || id === "babidi") {
      path("M -11 -14 L 0 -7 L 11 -14 L 7 5 L -7 5 Z",p.trim);
      path("M -13 10 L 13 10 L 13 15 L -13 15 Z","#463643");
    } else if (id === "piccolo") {
      path("M -12 -12 L 0 -5 L 12 -12 L 10 13 L -10 13 Z","#326756");
      oval(0,0,5,6,"#d1a944",ink); line("M -2 -3 L 2 3 M 2 -3 L -2 3",ink);
    } else {
      path("M -8 -15 L 0 -7 L 8 -15 L 4 8 L -4 8 Z",p.trim);
    }
    // Head, ears and distinctive hair or head shapes.
    var longEars = id === "piccolo" || id === "beerus" || kai;
    if (longEars) {
      path(id === "beerus" ? "M -11 -34 L -22 -51 L -20 -25 Z M 11 -34 L 22 -51 L 20 -25 Z" :
        "M -11 -30 L -20 -35 L -16 -22 Z M 11 -30 L 20 -35 L 16 -22 Z",p.skin);
    }
    oval(0,-27,13,15,id === "cell" ? "#b6a4c7" : p.skin,ink);
    if (id === "gero") {
      path("M -15 -34 Q -15 -47 0 -47 Q 15 -47 15 -34 L 13 -31 L -13 -31 Z","#dedce2");
      oval(0,-39,3,3,"#b43d48",ink);
      path("M -11 -23 Q -8 -13 0 -11 Q 8 -13 11 -23 L 5 -19 L 0 -21 L -5 -19 Z","#e1dbe0");
    } else if (id === "red") {
      path("M -14 -34 L -12 -43 L 10 -43 L 15 -34 L 18 -32 L -13 -31 Z","#b93840");
      oval(0,-38,3,3,"#dfb348",ink);
      line("M -8 -20 Q -3 -17 0 -20 Q 3 -17 8 -20","#583a32",2);
    } else if (id === "a17" || id === "a18") {
      var hc = id === "a17" ? "#302939" : "#e6bd67";
      path("M -13 -27 Q -17 -43 0 -44 Q 16 -43 14 -27 L 9 -35 L 3 -38 L -5 -32 L -9 -23 Z",hc);
      if (id === "a18") path("M -13 -33 L -15 -17 L -8 -20 L -8 -34 M 12 -33 L 15 -17 L 8 -20 L 8 -34",hc);
    } else if (id === "dabura") {
      path("M -12 -29 L -16 -37 L -8 -43 L 0 -38 L 10 -43 L 15 -34 L 12 -29 L 4 -35 L -5 -34 Z","#302635");
      path("M -12 -26 L -21 -34 L -15 -21 M 12 -26 L 21 -34 L 15 -21",p.skin);
      line("M -3 -19 L 0 -17 L 3 -19",p.dark);
    } else if (id === "babidi") {
      oval(0,-35,12,10,p.skin,ink);
      path("M -12 -30 L -21 -35 L -16 -22 M 12 -30 L 21 -35 L 16 -22",p.skin);
      line("M -8 -38 Q 0 -42 8 -38 M -6 -35 Q 0 -38 6 -35",p.dark);
    } else if (id === "broly") {
      path("M -14 -28 L -20 -40 L -12 -38 L -17 -51 L -7 -43 L 0 -56 L 5 -43 L 14 -51 L 12 -39 L 19 -42 L 13 -28 L 4 -34 L 0 -29 L -6 -36 Z","#a5c955");
    } else if (id === "frieza") {
      oval(0,-37,9,7,p.trim,ink);
      oval(-11,-28,3,6,p.trim); oval(11,-28,3,6,p.trim);
    } else if (id === "cell") {
      path("M -13 -27 L -20 -49 L -8 -40 L 0 -45 L 8 -40 L 20 -49 L 13 -27 L 8 -34 L -8 -34 Z","#44884a");
      line("M -17 -44 L -12 -35 M 17 -44 L 12 -35","#a3d45a");
      oval(0,-37,3,3,p.trim);
    } else if (id === "piccolo") {
      line("M -6 -39 L -10 -47 M 6 -39 L 10 -47",p.dark,2.5);
      oval(-10,-47,2,2,p.skin,ink); oval(10,-47,2,2,p.skin,ink);
    } else if (id === "buu") {
      path("M -7 -39 Q -7 -49 5 -49 Q 15 -47 19 -39 Q 10 -43 5 -38 Z",p.skin);
      oval(-9,-25,1.5,1.5,p.dark); oval(9,-25,1.5,1.5,p.dark);
    } else if (id === "jiren") {
      path("M -12 -31 Q -7 -36 -2 -29 L -3 -23 Q -9 -21 -12 -27 Z M 12 -31 Q 7 -36 2 -29 L 3 -23 Q 9 -21 12 -27 Z","#25222d");
      oval(-7,-29,1.5,2,"#ece4df"); oval(7,-29,1.5,2,"#ece4df");
    } else if (id === "beerus") {
      oval(-6,-28,4,2.5,"#f1d34e",ink); oval(6,-28,4,2.5,"#f1d34e",ink);
    } else if (id === "zamasu" || id === "fusion") {
      path("M -10 -34 Q -9 -47 0 -48 Q 11 -47 12 -34 L 5 -39 L -1 -35 L -5 -28 Z","#eae6f3");
      if (id === "fusion") { ctx.strokeStyle = "#e9c85d"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0,-49,12,3,0,0,Math.PI*2); ctx.stroke(); }
    } else if (id === "black" || id === "vegeta" || id === "raditz") {
      path("M -13 -28 L -17 -40 L -11 -38 L -15 -49 L -5 -43 L 0 -55 L 5 -44 L 13 -50 L 11 -40 L 17 -43 L 12 -28 L 5 -34 L 0 -29 L -5 -35 Z","#302535");
      if (id === "vegeta") path("M -13 -34 L -11 -40 L 0 -33 L 11 -40 L 13 -34 L 0 -29 Z","#302535");
      if (id === "black") path("M -13 -37 L -15 -49 L -5 -43 L 0 -55 L 5 -44 L 13 -50 L 11 -40 L 17 -43 L 12 -30 L 5 -34 L 0 -29 L -5 -35 Z","#e6a1ba");
      if (id === "raditz") { path("M 3 -30 L 14 -31 L 14 -25 L 3 -25 Z","#59b9ad"); }
    } else if (id === "hit") {
      path("M -12 -32 Q -12 -44 0 -44 Q 12 -44 12 -32 L 7 -36 L -8 -36 Z",p.skin);
      line("M -8 -39 Q 0 -42 8 -39 M -9 -36 Q 0 -38 9 -36",p.dark);
    } else if (id === "tao") {
      path("M -12 -34 Q -10 -43 0 -42 Q 10 -42 12 -34 L 6 -36 L -7 -36 Z","#36303d");
      line("M -9 -20 Q -3 -17 0 -21 Q 3 -17 9 -20","#392a33",2.5);
      line("M -12 -33 Q -22 -12 -19 4","#392a33",3);
    } else if (id === "pilaf") {
      path("M -13 -35 Q 0 -47 13 -35 L 12 -32 L -12 -32 Z","#b97548");
      oval(0,-42,3,3,"#e7bd59",ink);
    } else if (id === "nappa") {
      path("M 0 -21 Q -5 -25 -11 -19 L -7 -17 L 0 -19 L 7 -17 L 11 -19 Q 5 -25 0 -21 Z","#40303b");
    }
    if (id !== "jiren" && id !== "beerus") {
      path("M -10 -30 L -2 -27 L -4 -25 L -9 -26 Z M 10 -30 L 2 -27 L 4 -25 L 9 -26 Z",
        id === "frieza" || id === "cell" || id === "buu" ? "#eb5c72" : "#f4e9ce");
      line("M -5 -20 Q 0 -18 5 -20",p.dark,1.2);
    }
    if (kai) { oval(13,-22,2.5,3.5,"#66c498",ink); }
    if (id === "buu") {
      oval(-8,-28,2,2,ink); oval(8,-28,2,2,ink);
      line("M -7 -22 Q 0 -17 7 -22",p.dark,1.7);
    }
    if (saiyan) {
      line("M -7 -34 L -3 -33 M 7 -34 L 3 -33",p.dark,1.2);
    }
  }
  function drawBoss(){
    ctx.save();
    for (var i = 0; i < bossOrbs.length; i++) {
      var o = bossOrbs[i];
      ctx.shadowColor = "#ff508d"; ctx.shadowBlur = 14;
      ctx.fillStyle = "#ff508d"; ctx.beginPath(); ctx.arc(o.x, o.y, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffe4ee"; ctx.beginPath(); ctx.arc(o.x, o.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    if (!boss) return;
    var p = bossProfiles[boss.kind];
    ctx.save();
    ctx.translate(boss.x, boss.y);
    ctx.shadowColor = p.trim; ctx.shadowBlur = 8;
    ovalBossGlow(p.trim);
    ctx.shadowBlur = 0;
    drawBossFigure(p);
    ctx.fillStyle = "#fff"; ctx.font = "bold 12px system-ui"; ctx.textAlign = "center";
    ctx.strokeStyle = "#22182c"; ctx.lineWidth = 3;
    ctx.strokeText(p.name + " · " + boss.hp + "/" + boss.maxHp, 0, -68);
    ctx.fillText(p.name + " · " + boss.hp + "/" + boss.maxHp, 0, -68);
    ctx.fillStyle = "#381d39"; ctx.fillRect(-34, -63, 68, 5);
    ctx.fillStyle = p.trim; ctx.fillRect(-34, -63, 68 * boss.hp / boss.maxHp, 5);
    ctx.restore();
  }
  function ovalBossGlow(color){
    ctx.save(); ctx.globalAlpha = .15; ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(0,0,30,46,0,0,Math.PI*2); ctx.fill(); ctx.restore();
  }
  var lastMilestone, time = 0, shake = 0;
  var shootCooldown = 0;    // frames until the next ki blast may fire
  var keys = { left:false, right:false };
  /* Steering and shooting are fully separate inputs (see the
     Input section): `pointer` is the steering target, fed
     immediately by the first touch or the mouse. `fireIds`
     holds every input currently holding fire down (Ki button,
     second finger, mouse button, space bar) — shooting never
     touches the steering state. */
  var pointer = { active:false, x:0 }; // steering target (finger x, no lead)
  var mouseDragId = null;
  var lastMouseX = 0;
  var steeringId = null;               // pointerId of the steering finger
  var fireIds = {};                    // pointerId/"space" -> true while held

  function rand(a,b){ return a + Math.random() * (b - a); }
  function clamp(v,a,b){ return Math.max(a, Math.min(b, v)); }
  function difficulty(){ return clamp(ascent / 9000, 0, 1); } // 0..1

  function makePlatform(center, y, type, w, range){
    var d = difficulty();
    var p = {
      x: center - w/2, y: y, w: w, h: 14, type: type,
      baseX: center - w/2, phase: rand(0, Math.PI * 2),
      speed: rand(0.7, 1.2) + d * 0.8,
      range: range || 0,
      broken: false, vy: 0, rot: 0,
      spring: null, springAnim: 0
    };
    if (type !== "breaking" && Math.random() < 0.12) {
      p.spring = { off: rand(12, w - 12) };
    }
    return p;
  }

  /* Spawn the next row above the guaranteed chain.
     The new solid platform is placed relative to the previous
     solid one (`anchor`) with strictly bounded vertical and
     horizontal distance, so it is always reachable with a
     normal jump. */
  function spawnAbove(){
    var d = difficulty();
    var gap = Math.min(rand(70, 94) + d * 20, MAX_GAP);
    var y = anchor.y - gap;
    var prevCenter = anchor.baseX + anchor.w / 2;

    var type = Math.random() < 0.10 + d * 0.22 ? "moving" : "normal";
    var w = rand(76, 94) - d * 20;                 // min ~56 px wide
    var range = type === "moving" ? rand(28, 46) : 0;

    var dxMax = reachableDx(gap);
    // subtract the FULL drift of moving platforms, so the jump
    // is reachable even in their worst phase — no waiting needed
    if (anchor.type === "moving") dxMax -= anchor.range;
    if (type === "moving") dxMax -= range;
    dxMax = Math.max(45, dxMax);

    var offset = rand(-dxMax, dxMax);
    // bias back toward the middle near the edges, for variety
    if (prevCenter < W * 0.28) offset = Math.abs(offset) * rand(0.15, 1);
    else if (prevCenter > W * 0.72) offset = -Math.abs(offset) * rand(0.15, 1);

    var center = prevCenter + offset;
    center = clamp(center, prevCenter - dxMax, prevCenter + dxMax); // hard guarantee
    center = clamp(center, w/2 + 4, W - w/2 - 4);

    var p = makePlatform(center, y, type, w, range);
    platforms.push(p);
    anchor = p;

    /* Extra breaking platform beside the chain — decoration and
       risk only, never needed to get up, never overlapping the
       guaranteed platform. */
    if (ascent > 500 && Math.random() < 0.2 + d * 0.38) {
      var bw = rand(62, 84);
      var side = Math.random() < 0.5 ? -1 : 1;
      var bCenter = center + side * rand(125, 195);
      bCenter = clamp(bCenter, bw/2 + 4, W - bw/2 - 4);
      if (Math.abs(bCenter - center) > (bw + w) / 2 + 16) {
        var bp = makePlatform(bCenter, y + rand(-4, 30), "breaking", bw, 0);
        bp.spring = null;
        platforms.push(bp);
      }
    }

    // dragon ball bonus near the guaranteed platform
    if (Math.random() < 0.15) {
      stars.push({
        x: clamp(center + rand(-62, 62), 24, W - 24),
        y: y - rand(40, 64), r: 13, taken: false, phase: rand(0, 6.28)
      });
    }

    /* Flight items: golden cloud (gentle lift) and dragon
       (big catapult). Placed just above the guaranteed
       platform so they are always collectable. */
    rowsSinceFlight++;
    if (ascent > 900 && rowsSinceFlight >= 16) {
      var roll = Math.random();
      var itemType = roll < 0.016 ? "dragon" : (roll < 0.052 ? "cloud" : null);
      if (itemType) {
        items.push({
          type: itemType,
          x: clamp(center + rand(-44, 44), 36, W - 36),
          y: y - rand(54, 74),
          r: itemType === "dragon" ? 27 : 25,
          taken: false, phase: rand(0, 6.28)
        });
        rowsSinceFlight = 0;
      }
    }

    /* Enemies keep clear of the guaranteed landing spots so
       they can never block the only way up. */
    if (ascent > 1400 && Math.random() < 0.05 + d * 0.045) {
      for (var tries = 0; tries < 8; tries++) {
        var ex = rand(46, W - 46);
        if (wrapDist(ex, center) >= 118 && wrapDist(ex, prevCenter) >= 118) {
          enemies.push({
            x: ex, y: y - rand(40, 72), r: 19, baseX: ex,
            phase: rand(0, 6.28), dead: false, squash: 0
          });
          break;
        }
      }
    }
  }

  function reset(){
    player = {
      x: W/2, y: H - 140, vx: 0, vy: -JUMP_V, r: 21,
      facing: 1, squash: 0, tilt: 0, flight: null, shootAnim: 0
    };
    platforms = []; stars = []; items = []; enemies = []; particles = []; shots = [];
    shootCooldown = 0;
    clearInput();
    ascent = 0; maxAscent = 0; bonus = 0; starCount = 0;
    boss = null; bossOrbs = []; nextBossAt = 250; resetCombo();
    scoreSaved = false;
    lastMilestone = 0; shake = 0; rowsSinceFlight = 8;
    stage = 0; transformFx = 0; // back to the normal form
    currentZone = 0; // Reise beginnt wieder in West City
    clearTimeout(ssjBannerTimer);
    ssjBannerEl.classList.remove("show");
    clearTimeout(zoneBannerTimer);
    zoneBannerEl.classList.remove("show");
    applyFormHud();
    var start = makePlatform(W/2, H - 96, "normal", 92, 0);
    start.spring = null;
    platforms.push(start);
    anchor = start;
    while (anchor.y > -120) spawnAbove();
    updateHud();
  }

  var lastHudScore = null, lastHudUser = null, lastHudBest = null;
  var bg = makeBackground(rand); // Sterne und Wolken (zones.ts)
  bgStars = bg.bgStars;
  clouds = bg.clouds;
  reset();

  function score(){ return Math.floor(maxAscent / 10) + bonus; }
  function updateHud(){
    var current = score();
    var best = Math.max(bestFor(activeUser), current);
    if (current !== lastHudScore || activeUser !== lastHudUser || best !== lastHudBest) {
      scoreEl.textContent = fmt(current);
      bestLineEl.textContent = activeUser + " \u00b7 Rekord: " + fmt(best);
      var nextForm = Math.floor(current / FORM_STEP) + 1;
      var progress = document.getElementById("formProgress");
      var nextLabel = document.getElementById("nextFormLabel");
      if (progress && nextLabel) {
        var complete = nextForm >= FORMS.length;
        progress.value = complete ? FORM_STEP : current % FORM_STEP;
        nextLabel.textContent = complete ? "Alle Formen erreicht" : "Nächste Form: " + FORMS[nextForm].name;
      }
      lastHudScore = current; lastHudUser = activeUser; lastHudBest = best;
    }
    var zi = zoneIndexFor(current);
    var label = "Stufe " + (zi + 1) + " \u00b7 " + ZONES[zi].name;
    if (label !== lastZoneLabel) {
      lastZoneLabel = label;
      zoneLineEl.textContent = label;
      gameEl.style.setProperty("--zone", ZONES[zi].accent);
    }
  }

  var toastTimer = null;
  var ssjBannerTimer = null;
  function toast(msg){
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ toastEl.classList.remove("show"); }, 1600);
  }

  function burst(x, y, color, n, power){
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = rand(0.4, 1) * (power || 3);
      particles.push({ x:x, y:y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp - 1, life:1, decay:rand(0.02,0.045), r:rand(1.6,3.6), color:color });
    }
  }
  /* HUD in der Farbe der aktuellen Form: Stufenname ueber den
     Punkten, Punktebox und Ki-Knopf leuchten in der Aura-Farbe
     (CSS-Variablen --form / --form-rgb am Spiel-Element). */
  function applyFormHud(){
    var f = form();
    scoreLabelEl.textContent = stage > 0 ? f.name : "Punkte";
    scoreBoxEl.classList.toggle("formed", stage > 0);
    gameEl.classList.toggle("formed", stage > 0);
    gameEl.style.setProperty("--form", f.color);
    gameEl.style.setProperty("--form-rgb", f.rgb);
  }

  /* Verwandlung in die naechste Form: neuer Skin (drawPlayer),
     neue Aura (drawAura), Energie-Ausbruch, kleiner Ki-Schub
     nach oben und das grosse Banner mit dem Stufennamen. */
  function transformTo(newStage){
    stage = newStage;
    var f = form();
    transformFx = 55; // ~0.9 s of lightning and aura flare
    if (!player.flight) player.vy = Math.min(player.vy, -8.5);
    shake = Math.max(shake, 4.5);
    burst(player.x, player.y - 10, f.color, 30, 4.2);
    burst(player.x, player.y - 10, "#ffffff", 14, 3);
    if (f.aura2Rgb) burst(player.x, player.y - 10, "rgba(" + f.aura2Rgb + ",1)", 16, 3.6);
    sfx.transform(stage);
    applyFormHud();
    ssjTitleEl.textContent = f.name.toUpperCase() + "!";
    ssjSubEl.textContent = f.sub + " \u00b7 Stufe " + stage + " von " + (FORMS.length - 1);
    ssjBannerEl.classList.add("show");
    clearTimeout(ssjBannerTimer);
    ssjBannerTimer = setTimeout(function(){ ssjBannerEl.classList.remove("show"); }, 2000);
  }

  /* Ki blast, like the balls in the original Doodle Jump:
     a glowing energy orb straight up, in the aura colour of
     the current form. Short cooldown so it cannot be spammed.
     Each form makes it a touch bigger and quicker; from
     Super Saiyajin 1 on it pierces through enemies instead of
     bursting on the first hit. */
  function shoot(){
    if (state !== "playing" || shootCooldown > 0 || shots.length >= 7) return;
    ensureAudio();
    shootCooldown = Math.max(11, 16 - stage * 0.55);
    shots.push({
      x: player.x, y: player.y - 40,
      vy: -(13 + stage * 0.22),
      r: 9 + stage * 0.45,
      form: stage, pierce: stage >= 2, phase: rand(0, 6.28)
    });
    player.shootAnim = 10; // arms-up firing pose for a moment
    sfx.shoot(stage >= 2);
    burst(player.x, player.y - 38, form().color, 7, 1.8);
  }

  function trail(x, y, color, r, vy){
    particles.push({
      x: x + rand(-8, 8), y: y, vx: rand(-0.5, 0.5), vy: vy + rand(0, 1),
      life: 1, decay: rand(0.025, 0.05), r: r * rand(0.6, 1.15), color: color
    });
  }

  /* ---------------- Game flow ---------------- */
  function startGame(){
    ensureAudio();
    // drop button focus so Space shoots instead of re-clicking Start
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    lastEntryId = null;
    reset();
    setState("playing");
    startScreen.classList.add("hidden");
    overScreen.classList.add("hidden");
    pauseScreen.classList.add("hidden");
    hintEl.classList.remove("hide");
    setTimeout(function(){ hintEl.classList.add("hide"); }, 4200);
  }
  /* Lauf an den Server schicken; die Antwort enthält die
     aktuellen Tabellen aller Spieler, die dann übernommen
     werden. Klappt das nicht, bleibt der Lauf nur auf diesem
     Gerät sichtbar und es gibt einen freundlichen Hinweis. */
  function submitRun(user, s){
    showSyncNote("Punktestand wird gespeichert …");
    deps.submitScore(user, s).then(function(result){
      lastEntryId = result.entryId;
      applyServerScores(result.tables);
      showSyncNote("");
      var recordEl = document.getElementById("newRecord");
      if (result.rank >= 0 && recordEl.textContent.indexOf("Neuer Rekord") !== 0) {
        recordEl.textContent = "Platz " + (result.rank + 1) + " in der Top 10 von " + user;
      } else if (result.rank < 0 && recordEl.textContent.indexOf("Neuer Rekord") !== 0) {
        recordEl.textContent = "Nicht in der Top 10 von " + user;
      }
      document.getElementById("statBest").textContent = fmt(bestFor(user));
    }).catch(function(){
      showSyncNote("Verbindung fehlgeschlagen – dieser Lauf konnte nicht in der gemeinsamen Tabelle gespeichert werden. Das Spiel läuft weiter.");
    });
  }
  function gameOver(){
    setState("over");
    clearInput();
    player.flight = null;
    shots = [];
    clearTimeout(ssjBannerTimer);
    ssjBannerEl.classList.remove("show");
    clearTimeout(zoneBannerTimer);
    zoneBannerEl.classList.remove("show");
    sfx.fall();
    var s = score();
    var prevBest = bestFor(activeUser);
    var isRecord = s > prevBest && s > 0;
    var rank = -1;
    if (!scoreSaved) {
      scoreSaved = true;
      lastEntryId = "pending-" + Date.now();
      var list = userScores[activeUser];
      list.push({ s: s, t: lastEntryId });
      list.sort(function(a, b){ return b.s - a.s; });
      userScores[activeUser] = list.slice(0, 10); // only the top 10 stay
      for (var i = 0; i < userScores[activeUser].length; i++) {
        if (userScores[activeUser][i].t === lastEntryId) rank = i;
      }
      submitRun(activeUser, s);
    }
    document.getElementById("finalLabel").textContent = activeUser + " ist abgest\u00fcrzt bei";
    document.getElementById("finalScore").textContent = fmt(s);
    document.getElementById("statHeight").textContent = Math.floor(maxAscent / 50) + " m";
    document.getElementById("statStars").textContent = starCount;
    document.getElementById("statBest").textContent = fmt(bestFor(activeUser));
    var recordEl = document.getElementById("newRecord");
    recordEl.textContent = isRecord
      ? "Neuer Rekord f\u00fcr " + activeUser + "!"
      : (rank >= 0
          ? "Platz " + (rank + 1) + " in " + activeUser + "s Top 10"
          : "Nicht in " + activeUser + "s Top 10");
    recordEl.classList.add("show");
    renderAllScores();
    updateHud();
    setTimeout(function(){ if (state === "over") overScreen.classList.remove("hidden"); }, 650);
  }
  function pauseGame(){
    if (state !== "playing") return;
    setState("paused");
    clearInput();
    document.getElementById("pauseText").textContent =
      activeUser + ", kurz durchatmen. Dein K\u00e4mpfer wartet.";
    pauseScreen.classList.remove("hidden");
  }
  function goToMenu(){
    setState("menu");
    refreshScores();
    lastEntryId = null;
    reset();
    renderAllScores();
    overScreen.classList.add("hidden");
    pauseScreen.classList.add("hidden");
    startScreen.classList.remove("hidden");
  }
  function resumeGame(){
    if (state !== "paused") return;
    ensureAudio();
    setState("playing");
    pauseScreen.classList.add("hidden");
  }

  listen(document.getElementById("startBtn"), "click", startGame);
  listen(document.getElementById("againBtn"), "click", startGame);
  listen(document.getElementById("resumeBtn"), "click", resumeGame);
  listen(document.getElementById("restartFromPauseBtn"), "click", startGame);
  listen(document.getElementById("menuFromPauseBtn"), "click", goToMenu);
  listen(document.getElementById("menuFromOverBtn"), "click", goToMenu);
  var userButtons = document.querySelectorAll(".user-btn");
  for (var ub = 0; ub < userButtons.length; ub++) {
    listen(userButtons[ub], "click", function(){
      var user = this.getAttribute("data-user");
      if (USERS.indexOf(user) === -1) return;
      activeUser = user;
      rememberUser(); // Auswahl auf diesem Gerät merken
      renderAllScores();
      updateHud();
    });
  }
  listen(document.getElementById("pauseBtn"), "click", function(){
    if (state === "playing") pauseGame(); else if (state === "paused") resumeGame();
  });
  var soundBtn = document.getElementById("soundBtn");
  listen(soundBtn, "click", function(){
    muted = !muted;
    soundBtn.classList.toggle("muted", muted);
    ensureAudio();
    applyMute(); // Master auf 0: SFX und Musik sofort stumm
    if (!muted) sfx.star();
  });
  listen(document, "visibilitychange", function(){
    if (document.hidden) pauseGame();
  });

  /* ---------------- Input ----------------
     Steuern und Schießen sind komplett getrennte Eingaben, die
     sich nie gegenseitig blockieren oder verzögern:

     STEUERN hat immer Vorrang und fühlt sich an wie vor dem
     Schießen: Der erste Finger steuert SOFORT ab dem Aufsetzen
     (keine Wartezeit, keine Mindest-Ziehstrecke, kein
     Tap-Erkennen). Die ruhige, gedämpfte Bewegung selbst steht
     unverändert in update(). Die Maus steuert wie früher schon
     beim Bewegen (Hover), Pfeiltasten/A/D wie gehabt.

     SCHIESSEN läuft daneben her und fasst die Steuerung nie an:
     Ki-Knopf unten rechts (Hauptmethode auf dem Handy), zweiter
     Finger aufs Spielfeld, Mausklick oder Leertaste. Geschossen
     wird sofort beim Drücken, nicht erst beim Loslassen;
     Gedrückthalten gibt Dauerfeuer im Cooldown-Takt (update()).
     Bewusst KEIN Tap-to-shoot mehr auf der Spielfläche: Ein
     Tippen kann die Figur so nie seitlich verreißen oder die
     Steuerung kurz blockieren.

     Jeder Pointer wird über seine ID getrennt verfolgt und
     gecaptured; pointerup/-cancel und lostpointercapture räumen
     immer auf, egal in welchem Zustand — keine Eingabe bleibt
     hängen oder geht verloren. */
  function pointerPos(e){
    var r = getGameRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  /* Jüngste Position aus den zusammengefassten Move-Events:
     hält die Steuerung auch bei schnellem Hin und Her exakt
     am Finger, ohne einen Frame hinterherzuhinken. */
  function latestPos(e){
    var evts = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    var last = evts && evts.length ? evts[evts.length - 1] : e;
    return pointerPos(last);
  }
  /* Steuerziel ist schlicht die Fingerposition — keine
     Voraus-Ziel-Logik: Die Figur folgt dem Finger ruhig und
     gedämpft (update()), statt ihm vorauszueilen. */
  function trackPointer(pos){
    pointer.x = pos.x;
  }
  function resetPointer(pos){
    pointer.x = pos.x;
  }
  function anyFire(){
    for (var id in fireIds) return true;
    return false;
  }
  function updateFireBtn(){
    if (fireBtnEl) fireBtnEl.classList.toggle("held", anyFire());
  }
  function pressFire(id){
    if (fireIds[id]) return;
    fireIds[id] = true;
    updateFireBtn();
    shoot(); // sofort beim Drücken abfeuern
  }
  function releaseFire(id){
    if (!fireIds[id]) return;
    delete fireIds[id];
    updateFireBtn();
  }
  function clearInput(){
    mouseDragId = null;
    steeringId = null;
    pointer.active = false;
    fireIds = {};
    updateFireBtn();
  }
  function capture(el, e){
    try { el.setPointerCapture(e.pointerId); } catch (err) { /* Pointer schon weg */ }
  }

  listen(gameEl, "pointerdown", function(e){
    if (state !== "playing") return;
    if (e.target && e.target.closest && e.target.closest("button")) return;
    e.preventDefault();
    gameRect = null; // fresh position when a gesture begins
    var pos = pointerPos(e);
    if (e.pointerType === "mouse") {
      if (e.button === 0) {
        mouseDragId = e.pointerId;
        lastMouseX = e.clientX;
        pointer.x = player.x;
        pointer.active = true;
        capture(gameEl, e);
        pressFire(e.pointerId);
      }
      return;
    }
    if (steeringId === null) {
      // Erster Finger: steuert sofort, ohne jede Schwelle.
      steeringId = e.pointerId;
      pointer.active = true;
      resetPointer(pos);
      capture(gameEl, e);
      hintEl.classList.add("hide");
    } else if (e.pointerId !== steeringId) {
      // Zweiter Finger: schießt — der Steuerfinger bleibt unberührt.
      capture(gameEl, e);
      pressFire(e.pointerId);
    }
  });
  listen(gameEl, "pointermove", function(e){
    if (state !== "playing") return;
    if (e.pointerType === "mouse") {
      // Only a held mouse button steers. Relative movement avoids jumps
      // when clicking and leaves keyboard steering free between drags.
      if (e.pointerId !== mouseDragId) return;
      var events = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      var last = events && events.length ? events[events.length - 1] : e;
      pointer.x = clamp(pointer.x + last.clientX - lastMouseX, player.r, W - player.r);
      lastMouseX = last.clientX;
      return;
    }
    if (e.pointerId === steeringId) trackPointer(latestPos(e));
    // Schuss-Finger bewegen: bewusst ignorieren, sie steuern nie.
  });
  function endPointer(e){
    if (e.pointerId === steeringId) {
      steeringId = null;
      pointer.active = false; // Figur gleitet sanft aus (update)
    }
    releaseFire(e.pointerId);
    if (e.pointerId === mouseDragId) {
      mouseDragId = null;
      pointer.active = false;
    }
  }
  listen(gameEl, "pointerup", endPointer);
  listen(gameEl, "pointercancel", endPointer);
  listen(gameEl, "lostpointercapture", endPointer);
  listen(gameEl, "pointerleave", function(e){
    if (e.pointerType === "mouse" && mouseDragId === null) pointer.active = false;
  });
  listen(gameEl, "contextmenu", function(e){ e.preventDefault(); });

  /* Ki-Knopf unten links: eigener Pointer, komplett getrennt
     vom Steuerfinger. Drücken schießt sofort, Halten gibt
     Dauerfeuer, Loslassen/Abbrechen stoppt sauber. */
  if (fireBtnEl) {
    listen(fireBtnEl, "pointerdown", function(e){
      e.preventDefault();
      e.stopPropagation();
      if (state !== "playing") return;
      capture(fireBtnEl, e);
      pressFire(e.pointerId);
    });
    var endFireBtn = function(e){ releaseFire(e.pointerId); };
    listen(fireBtnEl, "pointerup", endFireBtn);
    listen(fireBtnEl, "pointercancel", endFireBtn);
    listen(fireBtnEl, "lostpointercapture", endFireBtn);
    listen(fireBtnEl, "click", function(e){
      // Pointer-Klicks haben schon beim Drücken geschossen; nur
      // ein Tastatur-Klick (detail 0, z. B. Enter) schießt hier.
      if (e.detail === 0 && state === "playing") shoot();
      fireBtnEl.blur(); // Leertaste soll schießen, nicht den Knopf drücken
    });
  }

  listen(window, "keydown", function(e){
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") { keys.left = true; e.preventDefault(); }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") { keys.right = true; e.preventDefault(); }
    if (e.key === " " && state === "playing") {
      pressFire("space"); // sofort schießen, Halten = Dauerfeuer
      e.preventDefault();
    } else if (e.key === " " || e.key === "Enter") {
      // a focused button handles Space/Enter itself (e.g. user choice)
      if (e.target && e.target.closest && e.target.closest("button")) return;
      if (state === "menu" || state === "over") { startGame(); e.preventDefault(); }
      else if (state === "paused") { resumeGame(); e.preventDefault(); }
    }
    if (e.key === "p" || e.key === "P" || e.key === "Escape") {
      if (state === "playing") pauseGame(); else if (state === "paused") resumeGame();
    }
  });
  listen(window, "keyup", function(e){
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
    if (e.key === " ") releaseFire("space");
  });
  /* Fensterwechsel: keine Taste und kein Finger darf hängen
     bleiben; das Spiel pausiert wie beim Tab-Wechsel. */
  listen(window, "blur", function(){
    keys.left = false;
    keys.right = false;
    clearInput();
    pauseGame();
  });

  function keepPlatform(p){ return p.y < H + 90; }
  function keepStar(s){ return !s.taken && s.y < H + 60; }
  function keepItem(i){ return !i.taken && i.y < H + 70; }
  function keepEnemy(e){ return e.y < H + 80 && !(e.dead && e.squash <= 0); }

  /* ---------------- Update ---------------- */
  function update(dt){
    time += dt;

    // moving platforms always drift (also behind menus, looks alive)
    for (var i = 0; i < platforms.length; i++) {
      var p = platforms[i];
      if (p.type === "moving" && !p.broken) {
        p.x = clamp(p.baseX + Math.sin(time * 0.02 * p.speed + p.phase) * p.range, 4, W - p.w - 4);
      }
      if (p.broken) { p.vy += 0.5 * dt; p.y += p.vy * dt; p.rot += 0.03 * dt; }
      if (p.springAnim > 0) p.springAnim = Math.max(0, p.springAnim - 0.08 * dt);
    }
    for (var e2 = 0; e2 < enemies.length; e2++) {
      var en = enemies[e2];
      if (!en.dead) en.x = clamp(en.baseX + Math.sin(time * 0.016 + en.phase) * 42, 26, W - 26);
      if (en.squash > 0) en.squash = Math.max(0, en.squash - 0.06 * dt);
    }
    for (var k = particles.length - 1; k >= 0; k--) {
      var pt = particles[k];
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 0.06 * dt; pt.life -= pt.decay * dt;
      if (pt.life <= 0) particles.splice(k, 1);
    }
    if (shake > 0) shake = Math.max(0, shake - 0.5 * dt);

    if (state === "menu") {
      // gentle idle bounce on the start platform behind the overlay
      player.vy += GRAV * dt;
      player.y += player.vy * dt;
      var ground = H - 96;
      if (player.y + player.r > ground && player.vy > 0) {
        player.y = ground - player.r;
        player.vy = -11.5;
        player.squash = 1;
      }
      player.squash = Math.max(0, player.squash - 0.09 * dt);
      return;
    }
    if (state !== "playing") return;
    if (comboTime > 0) {
      comboTime = Math.max(0, comboTime - dt);
      if (comboTime === 0) resetCombo();
    }
    updateBoss(dt);

    if (shootCooldown > 0) shootCooldown = Math.max(0, shootCooldown - dt);
    if (player.shootAnim > 0) player.shootAnim = Math.max(0, player.shootAnim - dt);
    /* Gehaltener Schuss (Ki-Knopf, zweiter Finger, Maus oder
       Leertaste): Dauerfeuer, der Cooldown in shoot() taktet
       die Kugeln. Läuft komplett neben der Steuerung her und
       verändert sie in keinem Frame. */
    if (anyFire()) shoot();

    /* Horizontal movement — the calm, damped steering Marcel
       liked before the "perfection" round (restored after he
       found the snappier version worse): the figure follows
       the finger itself, with no aim lead and no shortcut
       through the screen edge. Full speed needs ~85 px of
       finger offset (gain 0.08 past a 9 px dead zone), and
       the follow blend is soft, so small movements stay
       small and nothing jerks. All factors are frame-rate
       independent (powers of dt). */
    if (keys.left || keys.right) {
      var dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      if (dir === 0) {
        player.vx *= Math.pow(0.84, dt); // both keys: gentle brake
      } else {
        // soft acceleration; braking against the current drift firmer
        // (each form a tiny bit snappier, always damped)
        var accel = (player.vx * dir < 0 ? 0.85 : 0.5) * steerFactor();
        player.vx = clamp(player.vx + dir * accel * dt, -maxSpeed(), maxSpeed());
      }
    } else if (pointer.active) {
      var dx = pointer.x - player.x;
      var deadZone = 9; // ignore tiny wobbles around the figure
      var pull = Math.abs(dx) <= deadZone ? 0 : dx - (dx > 0 ? deadZone : -deadZone);
      var target = clamp(pull * 0.08 * steerFactor(), -maxSpeed(), maxSpeed());
      var blend = 1 - Math.pow(0.86, dt); // smooth follow, frame-rate independent
      player.vx += (target - player.vx) * blend;
    } else {
      player.vx *= Math.pow(0.9, dt); // soft glide-out instead of an abrupt stop
    }
    player.x += player.vx * dt;
    if (Math.abs(player.vx) > 0.4) player.facing = player.vx > 0 ? 1 : -1;
    player.tilt += ((clamp(player.vx * 0.035, -0.3, 0.3)) - player.tilt) * (1 - Math.pow(0.78, dt));

    // wrap around the sides
    if (player.x < -player.r) player.x = W + player.r;
    if (player.x > W + player.r) player.x = -player.r;

    /* vertical movement — flight items override gravity */
    var prevFeet = player.y + player.r;
    if (player.flight) {
      var fl = player.flight;
      fl.t -= dt;
      if (fl.type === "cloud") {
        player.vy += (-5.4 - player.vy) * (1 - Math.pow(0.86, dt));
        if (Math.random() < 0.55 * dt) trail(player.x, player.y + 26, "rgba(255,214,120,.85)", 7, 1.6);
      } else { // dragon: fast catapult with ki flames
        player.vy += (-15.5 - player.vy) * (1 - Math.pow(0.91, dt));
        if (Math.random() < 0.9 * dt) trail(player.x, player.y + 24, Math.random() < 0.5 ? "#ffb03a" : "#6db3e8", 6, 3.2);
        shake = Math.max(shake, 1.1);
      }
      if (fl.t <= 0) {
        player.vy = fl.type === "dragon" ? -11 : -8.5;
        player.flight = null;
      }
    } else {
      player.vy = Math.min(player.vy + GRAV * dt, 15);
    }
    player.y += player.vy * dt;
    var feet = player.y + player.r;
    player.squash = Math.max(0, player.squash - 0.09 * dt);

    /* platform collisions (only while falling, not while flying) */
    if (player.vy > 0 && !player.flight) {
      for (var j = 0; j < platforms.length; j++) {
        var pl = platforms[j];
        if (pl.broken) continue;
        var withinX = player.x + player.r * 0.62 > pl.x && player.x - player.r * 0.62 < pl.x + pl.w;
        if (withinX && prevFeet <= pl.y + 6 && feet >= pl.y) {
          if (pl.type === "breaking") {
            pl.broken = true; pl.vy = 1.5;
            sfx.crack();
            burst(player.x, pl.y, "#c98d5f", 10, 2.4);
            continue; // falls through — the guaranteed chain is still there
          }
          player.y = pl.y - player.r;
          var onSpring = pl.spring && Math.abs(player.x - (pl.x + pl.spring.off)) < 20;
          if (onSpring) {
            player.vy = -19.5;
            pl.springAnim = 1;
            sfx.spring();
            burst(player.x, pl.y - 8, "#e8c268", 14, 3.2);
            toast("Feder-Sprung!");
          } else {
            player.vy = -jumpV();
            sfx.jump();
          }
          player.squash = 1;
          break;
        }
      }
    }

    /* dragon balls */
    for (var s = 0; s < stars.length; s++) {
      var st = stars[s];
      if (st.taken) continue;
      var ddx = player.x - st.x, ddy = player.y - st.y;
      if (ddx * ddx + ddy * ddy < (player.r + st.r) * (player.r + st.r)) {
        st.taken = true;
        starCount++;
        awardCombo(25, "Drachenkugel");
        sfx.star();
        burst(st.x, st.y, "#ffb03a", 16, 3);
        updateHud();
      }
    }

    /* flight items: cloud and dragon */
    for (var it = 0; it < items.length; it++) {
      var item = items[it];
      if (item.taken || player.flight) continue;
      var idx = player.x - item.x, idy = player.y - item.y;
      var ir = player.r + item.r - 4;
      if (idx * idx + idy * idy < ir * ir) {
        item.taken = true;
        if (item.type === "cloud") {
          player.flight = { type: "cloud", t: 150 }; // ~2.5 s gentle lift
          player.vy = Math.min(player.vy, -3);
          sfx.cloud();
          burst(item.x, item.y, "#ffd678", 18, 2.6);
          toast("Fliegende Wolke!");
        } else {
          player.flight = { type: "dragon", t: 105 }; // ~1.75 s catapult
          player.vy = Math.min(player.vy, -6);
          sfx.dragon();
          burst(item.x, item.y, "#7fd08c", 22, 3.6);
          burst(item.x, item.y, "#ffb03a", 14, 3);
          toast("Der Drache tr\u00e4gt dich!");
        }
      }
    }

    /* ki blasts: fly straight up, burst on the first enemy hit
       (from Super Saiyajin 1 on they pierce through), vanish
       at the top */
    for (var sh = shots.length - 1; sh >= 0; sh--) {
      var shot = shots[sh];
      shot.y += shot.vy * dt;
      if (Math.random() < 0.85 * dt) {
        particles.push({
          x: shot.x + rand(-3, 3), y: shot.y + shot.r * 0.9,
          vx: rand(-0.3, 0.3), vy: rand(1.2, 2.4),
          life: 1, decay: rand(0.05, 0.09), r: shot.r * rand(0.3, 0.5),
          color: "rgba(" + FORMS[shot.form].rgb + ",.85)"
        });
      }
      if (shot.y < -50) { shots.splice(sh, 1); continue; }
      var burstShot = false;
      if (boss) {
        var bx = shot.x - boss.x, by = shot.y - boss.y;
        if (bx * bx + by * by < (shot.r + 22) * (shot.r + 22)) {
          boss.hp--;
          awardCombo(10, "Boss-Treffer");
          burst(boss.x, boss.y, "#ff8ab2", 12, 3);
          if (boss.hp <= 0) {
            awardCombo(200, "Boss besiegt!");
            burst(boss.x, boss.y, "#ffd678", 30, 5);
            boss = null; bossOrbs = [];
          }
          shots.splice(sh, 1);
          updateHud();
          continue;
        }
      }
      for (var se = 0; se < enemies.length; se++) {
        var target = enemies[se];
        if (target.dead) continue;
        var sx = shot.x - target.x, sy = shot.y - target.y;
        var sr = shot.r + target.r - 2;
        if (sx * sx + sy * sy < sr * sr) {
          target.dead = true; target.squash = 1;
          awardCombo(50, "Ki-Treffer");
          shake = Math.max(shake, 2.5);
          sfx.kiHit();
          burst(target.x, target.y, "#b48ce8", 18, 3.6);
          burst(target.x, target.y, FORMS[shot.form].color, 12, 2.8);
          updateHud();
          if (!shot.pierce) { burstShot = true; break; }
          // piercing orb keeps flying through
        }
      }
      if (burstShot) shots.splice(sh, 1);
    }

    /* enemies — harmless while flying; the dragon smashes them */
    for (var m = 0; m < enemies.length; m++) {
      var foe = enemies[m];
      if (foe.dead) continue;
      var fx = player.x - foe.x, fy = player.y - foe.y;
      var dist2 = fx * fx + fy * fy;
      var rr = player.r + foe.r - 6;
      if (dist2 < rr * rr) {
        if (player.flight) {
          if (player.flight.type === "dragon") {
            foe.dead = true; foe.squash = 1;
            awardCombo(50, "Drachen-Power");
            sfx.stomp();
            burst(foe.x, foe.y, "#b48ce8", 18, 3.6);
            updateHud();
          }
          continue; // cloud drifts safely past
        }
        if (player.vy > 1 && fy < -6) {
          // stomped from above
          foe.dead = true; foe.squash = 1;
          player.vy = -(jumpV() + 1.1);
          awardCombo(50, "Stachel-Kugel platt");
          shake = 4;
          sfx.stomp();
          burst(foe.x, foe.y, "#b48ce8", 18, 3.6);
          updateHud();
        } else {
          burst(player.x, player.y, "#ffb03a", 26, 4);
          shake = 8;
          gameOver();
          return;
        }
      }
    }

    /* camera: keep the player below 42% of the screen height */
    var threshold = H * 0.42;
    if (player.y < threshold) {
      var shift = threshold - player.y;
      player.y = threshold;
      ascent += shift;
      if (ascent > maxAscent) maxAscent = ascent;
      var i2;
      for (i2 = 0; i2 < platforms.length; i2++) platforms[i2].y += shift;
      for (i2 = 0; i2 < stars.length; i2++) stars[i2].y += shift;
      for (i2 = 0; i2 < items.length; i2++) items[i2].y += shift;
      for (i2 = 0; i2 < enemies.length; i2++) enemies[i2].y += shift;
      for (i2 = 0; i2 < particles.length; i2++) particles[i2].y += shift;
      for (i2 = 0; i2 < shots.length; i2++) shots[i2].y += shift;
      for (i2 = 0; i2 < bossOrbs.length; i2++) bossOrbs[i2].y += shift;
      updateHud();
      var mile = Math.floor(score() / 500);
      if (mile > lastMilestone && mile > 0) {
        lastMilestone = mile;
        // when a transformation banner shows at the same score,
        // it takes this slot instead of the milestone toast
        if ((mile * 500) % FORM_STEP !== 0) {
          toast((mile * 500).toLocaleString("de-DE") + " Punkte \u2013 weiter so!");
        }
      }
    }

    /* extend the guaranteed chain at the top, clean up below */
    while (anchor.y > -90) spawnAbove();
    retainInPlace(platforms, keepPlatform);
    retainInPlace(stars, keepStar);
    retainInPlace(items, keepItem);
    retainInPlace(enemies, keepEnemy);

    /* Verwandlungs-Leiter: alle 200 Punkte die naechste Form,
       Ultra Instinkt (Stufe 9) ist die letzte. */
    var targetStage = Math.min(FORMS.length - 1, Math.floor(score() / FORM_STEP));
    if (targetStage > stage) transformTo(targetStage);
    checkZone(); // neue Hintergrund-Zone erreicht?
    if (transformFx > 0) transformFx = Math.max(0, transformFx - dt);
    if (stage > 0 && Math.random() < (form().calm ? 0.22 : 0.4) * dt) {
      // rising ki sparks in the aura colour
      trail(player.x, player.y + 20, "rgba(" + form().auraRgb + ",.9)", 3.2, -1.6);
    }

    /* fell off the bottom */
    if (player.y - player.r > H + 30) gameOver();
  }

  /* ---------------- Drawing ----------------
     Hintergrund-Zonen zeichnet zones.ts, Plattformen, Figuren
     und Effekte zeichnet draw.ts. Hier wird pro Frame nur die
     Momentaufnahme des Spielzustands übergeben; Reihenfolge
     (erst Hintergrund, dann der Rest) wie bisher. */
  var zoneRenderer = createZoneRenderer();
  var renderer = createRenderer();
  function draw(){
    renderer.draw({
      ctx: ctx, H: H, time: time, player: player, state: state,
      transformFx: transformFx, form: form, FORMS: FORMS,
      rand: rand, clamp: clamp, shake: shake,
      platforms: platforms, stars: stars, items: items,
      enemies: enemies, shots: shots, particles: particles,
      drawBackground: function(){
        zoneRenderer.drawBackground({
          ctx: ctx, W: W, H: H, ascent: ascent, time: time,
          bgStars: bgStars, clouds: clouds, score: score()
        });
      }
    });
    if (state !== "menu") drawBoss();
  }

  /* ---------------- Loop ---------------- */
  var lastTs = null;
  function frame(ts){
    if (lastTs === null) lastTs = ts;
    var dt = clamp((ts - lastTs) / 16.667, 0, 2.4);
    lastTs = ts;
    // Physics in fixed half-frame substeps: the same motion
    // at 30, 60 or 120 Hz, no micro-stutter, and collisions
    // cannot tunnel through a platform on a slow frame.
    // Paused and finished games keep their last frame until resized.
    if (state !== "paused" && state !== "over") {
      var steps = Math.max(1, Math.ceil(dt / 0.5));
      var sub = dt / steps;
      for (var si = 0; si < steps; si++) {
        update(sub);
        if (state === "paused" || state === "over") break;
      }
      draw();
      needsRedraw = false;
    } else if (needsRedraw) {
      draw();
      needsRedraw = false;
    }
    rafId = requestAnimationFrame(frame);
  }
  rafId = requestAnimationFrame(frame);

  return () => {
    abort.abort();
    cancelAnimationFrame(rafId);
    if (musicTimer) clearInterval(musicTimer);
    if (audio) audio.close().catch(function(){});
  };
}
