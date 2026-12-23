// @ts-nocheck
// The Chronicles of the Ape — Spiel-Logik, übernommen aus der bisherigen
// Version (doodle-jump-spiel). Einzige Änderung: Die Highscore-Tabellen
// kommen vom Server (deps), statt aus dem localStorage des Geräts, damit
// Luca, Christian und Marcel auf allen Handys dieselben Tabellen sehen.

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

  /* ---------------- Benutzer & Highscores ----------------
     Drei Spieler (Luca, Christian, Marcel), jeder mit eigener
     Top-10-Liste. Die Tabellen liegen zentral auf dem Server,
     damit alle Handys dieselben Punkte sehen: Beim Öffnen, im
     Menü und nach jedem Lauf werden sie frisch geladen. Nur die
     Spieler-Auswahl merkt sich jedes Gerät selbst. */
  var USERS = ["Luca", "Christian", "Marcel"];
  var USER_KEY = "the-chronicles-of-the-ape:user";
  var activeUser = "Marcel";
  try {
    var savedUser = window.localStorage.getItem(USER_KEY);
    if (USERS.indexOf(savedUser) !== -1) activeUser = savedUser;
  } catch (e) { /* Auswahl bleibt dann nur für diese Sitzung */ }
  var userScores = { Luca: [], Christian: [], Marcel: [] };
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
  function resize(){
    var r = gameEl.getBoundingClientRect();
    W = Math.max(300, r.width); H = Math.max(420, r.height);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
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
    scoreSaved = false;
    lastMilestone = 0; shake = 0; rowsSinceFlight = 8;
    stage = 0; transformFx = 0; // back to the normal form
    clearTimeout(ssjBannerTimer);
    ssjBannerEl.classList.remove("show");
    applyFormHud();
    var start = makePlatform(W/2, H - 96, "normal", 92, 0);
    start.spring = null;
    platforms.push(start);
    anchor = start;
    while (anchor.y > -120) spawnAbove();
    updateHud();
  }

  function makeBackground(){
    bgStars = [];
    for (var i = 0; i < 110; i++) {
      bgStars.push({ x: Math.random(), y: Math.random(), r: rand(0.6, 1.9), tw: rand(0, 6.28), depth: rand(0.15, 0.55) });
    }
    clouds = [];
    for (var j = 0; j < 7; j++) {
      clouds.push({ x: Math.random(), y: Math.random(), s: rand(0.6, 1.4), depth: rand(0.25, 0.5) });
    }
  }
  makeBackground();
  reset();

  function score(){ return Math.floor(maxAscent / 10) + bonus; }
  function updateHud(){
    scoreEl.textContent = fmt(score());
    bestLineEl.textContent = activeUser + " \u00b7 Rekord: " + fmt(Math.max(bestFor(activeUser), score()));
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
        recordEl.textContent = "Platz " + (result.rank + 1) + " in " + user + "s Top 10";
      } else if (result.rank < 0 && recordEl.textContent.indexOf("Neuer Rekord") !== 0) {
        recordEl.textContent = "Nicht in " + user + "s Top 10";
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
    var r = gameEl.getBoundingClientRect();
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
    var pos = pointerPos(e);
    if (e.pointerType === "mouse") {
      pointer.active = true;
      resetPointer(pos);
      if (e.button === 0) { capture(gameEl, e); pressFire(e.pointerId); }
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
      // Über Knöpfen (Ki/Pause/Ton) Steuerziel einfrieren, damit
      // z. B. der Weg zum Ki-Knopf die Figur nicht nach rechts zieht.
      if (e.target && e.target.closest && e.target.closest("button")) return;
      pointer.active = true; // Hover-Steuerung wie früher
      trackPointer(latestPos(e));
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
    if (e.pointerType === "mouse") {
      // Klick außerhalb losgelassen: Hover-Steuerung nicht
      // mit veralteter Position weiterlaufen lassen.
      var r = gameEl.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right ||
          e.clientY < r.top || e.clientY > r.bottom) {
        pointer.active = false;
      }
    }
  }
  listen(gameEl, "pointerup", endPointer);
  listen(gameEl, "pointercancel", endPointer);
  listen(gameEl, "lostpointercapture", endPointer);
  listen(gameEl, "pointerleave", function(e){
    if (e.pointerType === "mouse" && e.buttons === 0) pointer.active = false;
  });
  listen(gameEl, "contextmenu", function(e){ e.preventDefault(); });

  /* Ki-Knopf unten rechts: eigener Pointer, komplett getrennt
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
        bonus += 25;
        sfx.star();
        burst(st.x, st.y, "#ffb03a", 16, 3);
        toast("+25 Drachenkugel");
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
      for (var se = 0; se < enemies.length; se++) {
        var target = enemies[se];
        if (target.dead) continue;
        var sx = shot.x - target.x, sy = shot.y - target.y;
        var sr = shot.r + target.r - 2;
        if (sx * sx + sy * sy < sr * sr) {
          target.dead = true; target.squash = 1;
          bonus += 50;
          shake = Math.max(shake, 2.5);
          sfx.kiHit();
          burst(target.x, target.y, "#b48ce8", 18, 3.6);
          burst(target.x, target.y, FORMS[shot.form].color, 12, 2.8);
          toast("+50 Ki-Treffer!");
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
            bonus += 50;
            sfx.stomp();
            burst(foe.x, foe.y, "#b48ce8", 18, 3.6);
            toast("+50 Drachen-Power!");
            updateHud();
          }
          continue; // cloud drifts safely past
        }
        if (player.vy > 1 && fy < -6) {
          // stomped from above
          foe.dead = true; foe.squash = 1;
          player.vy = -(jumpV() + 1.1);
          bonus += 50;
          shake = 4;
          sfx.stomp();
          burst(foe.x, foe.y, "#b48ce8", 18, 3.6);
          toast("+50 Stachel-Kugel platt!");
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
    platforms = platforms.filter(function(p){ return p.y < H + 90; });
    stars = stars.filter(function(s2){ return !s2.taken && s2.y < H + 60; });
    items = items.filter(function(i3){ return !i3.taken && i3.y < H + 70; });
    enemies = enemies.filter(function(e3){ return e3.y < H + 80 && !(e3.dead && e3.squash <= 0); });

    /* Verwandlungs-Leiter: alle 200 Punkte die naechste Form,
       Ultra Instinkt (Stufe 9) ist die letzte. */
    var targetStage = Math.min(FORMS.length - 1, Math.floor(score() / FORM_STEP));
    if (targetStage > stage) transformTo(targetStage);
    if (transformFx > 0) transformFx = Math.max(0, transformFx - dt);
    if (stage > 0 && Math.random() < (form().calm ? 0.22 : 0.4) * dt) {
      // rising ki sparks in the aura colour
      trail(player.x, player.y + 20, "rgba(" + form().auraRgb + ",.9)", 3.2, -1.6);
    }

    /* fell off the bottom */
    if (player.y - player.r > H + 30) gameOver();
  }

  /* ---------------- Drawing ---------------- */
  function roundRect(x, y, w, h, r){
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBackground(){
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0c2350");
    grad.addColorStop(0.55, "#081831");
    grad.addColorStop(1, "#061224");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // moon
    var mx = W - 74, my = 118;
    var glow = ctx.createRadialGradient(mx, my, 8, mx, my, 78);
    glow.addColorStop(0, "rgba(246,223,157,.34)");
    glow.addColorStop(1, "rgba(246,223,157,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(mx, my, 78, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#f3e5bb";
    ctx.beginPath(); ctx.arc(mx, my, 27, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(203,178,116,.5)";
    ctx.beginPath(); ctx.arc(mx - 8, my - 5, 5.5, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 9, my + 8, 4, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 4, my - 13, 3.2, 0, 6.283); ctx.fill();

    // stars with parallax
    for (var i = 0; i < bgStars.length; i++) {
      var s = bgStars[i];
      var y = ((s.y * H + ascent * s.depth) % H + H) % H;
      var tw = 0.55 + 0.45 * Math.sin(time * 0.05 + s.tw);
      ctx.fillStyle = "rgba(220,233,255," + (0.75 * tw).toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(s.x * W, y, s.r, 0, 6.283); ctx.fill();
    }

    // soft clouds
    ctx.fillStyle = "rgba(148,184,235,.09)";
    for (var c = 0; c < clouds.length; c++) {
      var cl = clouds[c];
      var cy = ((cl.y * (H + 160) + ascent * cl.depth) % (H + 160) + H + 160) % (H + 160) - 80;
      var cx = cl.x * W, sc = cl.s;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52 * sc, 17 * sc, 0, 0, 6.283);
      ctx.ellipse(cx - 34 * sc, cy + 6 * sc, 34 * sc, 13 * sc, 0, 0, 6.283);
      ctx.ellipse(cx + 36 * sc, cy + 6 * sc, 36 * sc, 14 * sc, 0, 0, 6.283);
      ctx.fill();
    }
  }

  function drawPlatform(p){
    ctx.save();
    if (p.broken) {
      ctx.translate(p.x + p.w/2, p.y + p.h/2);
      ctx.rotate(p.rot);
      ctx.translate(-p.w/2, -p.h/2);
    } else {
      ctx.translate(p.x, p.y);
    }
    var top, bottom, edge;
    if (p.type === "moving") { top = "#7db9ec"; bottom = "#3d7fc4"; edge = "#2c639e"; }
    else if (p.type === "breaking") { top = "#d09a68"; bottom = "#9a6438"; edge = "#7a4e2a"; }
    else { top = "#8fd79a"; bottom = "#4da35e"; edge = "#38794a"; }

    // soft shadow
    ctx.fillStyle = "rgba(0,0,0,.28)";
    roundRect(2, 5, p.w, p.h, 7); ctx.fill();
    // body
    var g = ctx.createLinearGradient(0, 0, 0, p.h);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    roundRect(0, 0, p.w, p.h, 7); ctx.fill();
    ctx.strokeStyle = edge; ctx.lineWidth = 1.4;
    roundRect(0.7, 0.7, p.w - 1.4, p.h - 1.4, 6.5); ctx.stroke();
    // highlight
    ctx.fillStyle = "rgba(255,255,255,.35)";
    roundRect(5, 2.2, p.w - 10, 3.4, 2); ctx.fill();

    if (p.type === "breaking") {
      ctx.strokeStyle = "rgba(70,42,18,.65)"; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(p.w * 0.3, 1); ctx.lineTo(p.w * 0.42, 7); ctx.lineTo(p.w * 0.34, 13);
      ctx.moveTo(p.w * 0.66, 1); ctx.lineTo(p.w * 0.58, 8); ctx.lineTo(p.w * 0.7, 13);
      ctx.stroke();
    }
    if (p.type === "moving") {
      ctx.fillStyle = "rgba(255,255,255,.75)";
      var ay = p.h/2;
      ctx.beginPath();
      ctx.moveTo(9, ay); ctx.lineTo(15, ay - 3.4); ctx.lineTo(15, ay + 3.4); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.w - 9, ay); ctx.lineTo(p.w - 15, ay - 3.4); ctx.lineTo(p.w - 15, ay + 3.4); ctx.closePath(); ctx.fill();
    }

    // spring
    if (p.spring && !p.broken) {
      var sx = p.spring.off;
      var compress = p.springAnim * 7;
      var sh = 15 - compress;
      ctx.strokeStyle = "#e8c268"; ctx.lineWidth = 3; ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx - 8, 0);
      ctx.lineTo(sx + 8, -sh * 0.33);
      ctx.lineTo(sx - 8, -sh * 0.66);
      ctx.lineTo(sx + 8, -sh);
      ctx.stroke();
      ctx.fillStyle = "#f6df9d";
      roundRect(sx - 11, -sh - 5, 22, 6, 3); ctx.fill();
      ctx.strokeStyle = "#c9a24a"; ctx.lineWidth = 1.2;
      roundRect(sx - 11, -sh - 5, 22, 6, 3); ctx.stroke();
    }
    ctx.restore();
  }

  function drawStarShape(x, y, r, rot){
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 === 0 ? r : r * 0.45;
      var a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.restore();
  }

  /* Dragon ball: orange sphere with a red star inside */
  function drawCollectible(s){
    var bobY = Math.sin(time * 0.07 + s.phase) * 4;
    var cy = s.y + bobY;
    var glow = ctx.createRadialGradient(s.x, cy, 2, s.x, cy, 30);
    glow.addColorStop(0, "rgba(255,176,58,.5)");
    glow.addColorStop(1, "rgba(255,176,58,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(s.x, cy, 30, 0, 6.283); ctx.fill();
    var g = ctx.createRadialGradient(s.x - 4, cy - 5, 2, s.x, cy, s.r + 2);
    g.addColorStop(0, "#ffd9a0");
    g.addColorStop(0.55, "#ff9a2e");
    g.addColorStop(1, "#e06f0d");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(s.x, cy, s.r, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "#b85a0a"; ctx.lineWidth = 1.4; ctx.stroke();
    drawStarShape(s.x, cy, s.r * 0.52, Math.sin(time * 0.03 + s.phase) * 0.2);
    ctx.fillStyle = "#d93a2b"; ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.65)";
    ctx.beginPath(); ctx.ellipse(s.x - 4.5, cy - 6, 3, 4.4, -0.5, 0, 6.283); ctx.fill();
  }

  /* Golden flying cloud */
  function drawCloudShape(x, y, scale){
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    var glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    glow.addColorStop(0, "rgba(255,201,77,.45)");
    glow.addColorStop(1, "rgba(255,201,77,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, 6.283); ctx.fill();
    var g = ctx.createLinearGradient(0, -18, 0, 16);
    g.addColorStop(0, "#ffe29a");
    g.addColorStop(0.6, "#ffc94d");
    g.addColorStop(1, "#f0a832");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 4, 30, 13, 0, 0, 6.283);
    ctx.ellipse(-17, -2, 17, 12, 0, 0, 6.283);
    ctx.ellipse(4, -8, 19, 14, 0, 0, 6.283);
    ctx.ellipse(20, 0, 15, 11, 0, 0, 6.283);
    ctx.fill();
    ctx.strokeStyle = "rgba(196,124,20,.55)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(-14, 2, 6.5, Math.PI * 0.2, Math.PI * 1.5); ctx.stroke();
    ctx.beginPath(); ctx.arc(13, 5, 5.5, Math.PI * 0.9, Math.PI * 2.2); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.55)";
    ctx.beginPath(); ctx.ellipse(-4, -13, 9, 4.5, -0.25, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  /* Little green dragon, coiled, with horns and whiskers */
  function drawDragonShape(x, y, scale, facing){
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * (facing || 1), scale);
    var glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 50);
    glow.addColorStop(0, "rgba(127,208,140,.4)");
    glow.addColorStop(1, "rgba(127,208,140,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 50, 0, 6.283); ctx.fill();

    // coiled body
    ctx.lineCap = "round";
    ctx.strokeStyle = "#3f9e57"; ctx.lineWidth = 13;
    ctx.beginPath();
    ctx.moveTo(-26, 14);
    ctx.bezierCurveTo(-30, -6, -8, -14, 6, -8);
    ctx.bezierCurveTo(20, -2, 24, 8, 14, 14);
    ctx.stroke();
    ctx.strokeStyle = "#57bc72"; ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-26, 12);
    ctx.bezierCurveTo(-28, -4, -8, -11, 6, -6);
    ctx.stroke();
    // belly segments
    ctx.strokeStyle = "rgba(240,220,150,.8)"; ctx.lineWidth = 2;
    for (var i = 0; i < 4; i++) {
      var bx = -18 + i * 11;
      ctx.beginPath(); ctx.moveTo(bx, 8 + Math.sin(i) * 2); ctx.lineTo(bx + 3, 15); ctx.stroke();
    }
    // tail tuft
    ctx.fillStyle = "#2c7a42";
    ctx.beginPath();
    ctx.moveTo(-27, 12); ctx.lineTo(-38, 4); ctx.lineTo(-33, 14); ctx.lineTo(-39, 18); ctx.lineTo(-28, 19);
    ctx.closePath(); ctx.fill();
    // back spikes
    ctx.fillStyle = "#2c7a42";
    var spikes = [[-20,-9],[-8,-14],[4,-12],[15,-5]];
    for (var sp = 0; sp < spikes.length; sp++) {
      ctx.beginPath();
      ctx.moveTo(spikes[sp][0] - 4, spikes[sp][1] + 3);
      ctx.lineTo(spikes[sp][0], spikes[sp][1] - 6);
      ctx.lineTo(spikes[sp][0] + 4, spikes[sp][1] + 3);
      ctx.closePath(); ctx.fill();
    }
    // head
    ctx.save();
    ctx.translate(20, -12);
    // mane
    ctx.fillStyle = "#2c7a42";
    ctx.beginPath();
    ctx.moveTo(-8, -6); ctx.lineTo(-16, -14); ctx.lineTo(-9, -2); ctx.lineTo(-17, -3); ctx.lineTo(-9, 4);
    ctx.closePath(); ctx.fill();
    // horns
    ctx.strokeStyle = "#e8d9a8"; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-3, -9); ctx.quadraticCurveTo(-8, -18, -14, -19); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -10); ctx.quadraticCurveTo(2, -19, -3, -23); ctx.stroke();
    // skull + snout
    var hg = ctx.createRadialGradient(-2, -4, 2, 0, 0, 15);
    hg.addColorStop(0, "#6fce86"); hg.addColorStop(1, "#3f9e57");
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.ellipse(0, 0, 11, 9.5, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9, 3.5, 8, 5.5, 0, 0, 6.283); ctx.fill();
    // nostril + fang
    ctx.fillStyle = "#1e5630";
    ctx.beginPath(); ctx.arc(13.5, 1.5, 1.5, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.moveTo(9, 7.5); ctx.lineTo(11, 12); ctx.lineTo(13, 7.8); ctx.closePath(); ctx.fill();
    // whiskers
    ctx.strokeStyle = "#e8d9a8"; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(13, 5); ctx.quadraticCurveTo(22, 7, 26, 13); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, 7); ctx.quadraticCurveTo(19, 12, 20, 18); ctx.stroke();
    // eye
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(2, -2.5, 3.6, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#c62f22";
    ctx.beginPath(); ctx.arc(2.8, -2.5, 1.9, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "#1e5630"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-2.5, -7.5); ctx.lineTo(5.5, -6); ctx.stroke();
    ctx.restore();
    // little claw arm
    ctx.strokeStyle = "#3f9e57"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(8, 8); ctx.quadraticCurveTo(14, 15, 20, 14); ctx.stroke();
    ctx.restore();
  }

  function drawItem(item){
    var bobY = Math.sin(time * 0.06 + item.phase) * 5;
    if (item.type === "cloud") {
      drawCloudShape(item.x, item.y + bobY, 0.92);
    } else {
      drawDragonShape(item.x, item.y + bobY, 0.95, 1);
    }
  }

  function drawEnemy(en){
    ctx.save();
    ctx.translate(en.x, en.y + Math.sin(time * 0.06 + en.phase) * 5);
    var sq = en.dead ? 0.35 : 1;
    ctx.scale(1 + (1 - sq) * 0.7, sq);
    // spikes
    ctx.fillStyle = "#7c5cbf";
    for (var i = 0; i < 10; i++) {
      var a = (i / 10) * Math.PI * 2 + time * 0.008;
      ctx.save(); ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(en.r - 3, -4.5); ctx.lineTo(en.r + 9, 0); ctx.lineTo(en.r - 3, 4.5);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    var g = ctx.createRadialGradient(-6, -7, 3, 0, 0, en.r + 4);
    g.addColorStop(0, "#c4a6f2"); g.addColorStop(1, "#6a4bb0");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, en.r, 0, 6.283); ctx.fill();
    // grumpy eyes
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(-6.5, -3, 4.6, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(6.5, -3, 4.6, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#241640";
    ctx.beginPath(); ctx.arc(-6.5, -2, 2.2, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(6.5, -2, 2.2, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "#241640"; ctx.lineWidth = 2.2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-11, -10); ctx.lineTo(-3, -7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(11, -10); ctx.lineTo(3, -7); ctx.stroke();
    // frown with fang
    ctx.beginPath(); ctx.arc(0, 12, 6, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.moveTo(-4, 8.5); ctx.lineTo(-1.5, 13); ctx.lineTo(0.5, 8.8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* Mount under the hero while a flight item is active */
  function drawMount(){
    if (!player.flight) return;
    if (player.flight.type === "cloud") {
      drawCloudShape(player.x, player.y + 24, 1.25);
    } else {
      // golden ki aura
      var flicker = 1 + Math.sin(time * 0.7) * 0.08;
      var aura = ctx.createRadialGradient(player.x, player.y - 6, 6, player.x, player.y - 6, 58 * flicker);
      aura.addColorStop(0, "rgba(255,205,90,.4)");
      aura.addColorStop(0.65, "rgba(255,154,46,.18)");
      aura.addColorStop(1, "rgba(255,154,46,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(player.x, player.y - 6, 42 * flicker, 60 * flicker, 0, 0, 6.283);
      ctx.fill();
      drawDragonShape(player.x, player.y + 26, 1.35, player.facing);
    }
  }

  /* Ki aura of the current form: flickering upward flames in
     the form's colour (Blue Kaioken gets a red outer layer,
     Super Saiyajin 2 and Blue Kaioken crackle with lightning,
     Ultra Instinkt glows calmly). During the transformation
     moment it flares up with lightning and an expanding ring. */
  function drawAura(){
    var f = form();
    if (!f.auraRgb) return;
    if (state === "over" && player.y > H + 40) return;
    var fx = transformFx > 0 ? transformFx / 55 : 0; // 1 -> 0
    var boost = 1 + fx * 0.85;
    var flickerAmp = f.calm ? 0.018 : 0.05;
    var flicker = 1 + Math.sin(time * (f.calm ? 0.32 : 0.85)) * flickerAmp
                    + Math.sin(time * 1.7) * flickerAmp * 0.6;
    var soft = f.calm ? 0.72 : 1; // Ultra Instinkt: ruhiges Leuchten
    ctx.save();
    ctx.translate(player.x, player.y - 10);

    // soft glow
    var glow = ctx.createRadialGradient(0, 0, 6, 0, 0, 78 * boost);
    glow.addColorStop(0, "rgba(" + f.auraLightRgb + "," + ((0.42 + fx * 0.3) * soft).toFixed(3) + ")");
    glow.addColorStop(0.6, "rgba(" + f.auraRgb + "," + (0.18 * soft).toFixed(3) + ")");
    glow.addColorStop(1, "rgba(" + f.auraRgb + ",0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 78 * boost, 0, 6.283); ctx.fill();

    // flame layers: spiky teardrop, tips reaching up; the
    // outermost layer carries the second colour if there is one
    var layers = [
      { s: 1,    rgb: f.aura2Rgb || f.auraRgb, a: 0.30 },
      { s: 0.74, rgb: f.auraRgb, a: 0.38 },
      { s: 0.5,  rgb: f.auraLightRgb, a: 0.42 }
    ];
    for (var L = 0; L < layers.length; L++) {
      var sc = layers[L].s * boost * flicker;
      ctx.fillStyle = "rgba(" + layers[L].rgb + "," + (layers[L].a * soft).toFixed(3) + ")";
      ctx.beginPath();
      var steps = 26;
      for (var i = 0; i <= steps; i++) {
        var a = (i / steps) * Math.PI * 2;
        var spike = 1 + (f.calm ? 0.1 : 0.2) * Math.sin(a * 9 - time * (f.calm ? 0.45 : 1.15) + L * 1.7)
                      + 0.11 * Math.sin(a * 5 + time * 0.8);
        var rx = 35 * sc * spike;
        var ry = 54 * sc * spike;
        var px = Math.cos(a) * rx;
        var py = Math.sin(a) * ry;
        if (py < 0) py *= 1.22; // flames stretch upward
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
    }

    // crackling lightning around the aura (SSJ 2, Blue Kaioken),
    // and for every form during the transformation moment
    var boltColor = fx > 0 ? null : f.lightning;
    if (fx > 0 || boltColor) {
      ctx.lineCap = "round";
      var bolts = fx > 0 ? 6 : 3;
      for (var b = 0; b < bolts; b++) {
        if (fx <= 0 && Math.random() < 0.35) continue; // flicker on/off
        var ang = Math.random() * Math.PI * 2;
        var bx = Math.cos(ang) * 16, by = Math.sin(ang) * 22;
        ctx.strokeStyle = fx > 0
          ? (b % 2 ? "rgba(255,255,255,.95)" : "rgba(" + f.auraLightRgb + ",.95)")
          : boltColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(bx, by);
        for (var seg = 0; seg < 4; seg++) {
          bx += Math.cos(ang) * rand(12, 22) + rand(-9, 9);
          by += Math.sin(ang) * rand(12, 22) + rand(-9, 9);
          ctx.lineTo(bx, by);
        }
        ctx.stroke();
      }
    }

    if (fx > 0) {
      // white flash at the core
      ctx.fillStyle = "rgba(255,252,230," + (fx * 0.4).toFixed(3) + ")";
      ctx.beginPath(); ctx.arc(0, 0, 46 * boost, 0, 6.283); ctx.fill();
      // expanding shockwave ring in the form colour
      ctx.strokeStyle = "rgba(" + f.rgb + "," + (fx * 0.75).toFixed(3) + ")";
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(0, 0, 34 + (1 - fx) * 105, 0, 6.283); ctx.stroke();
    }
    ctx.restore();
  }

  /* Anime ape-fighter in the skin of the current form: hair
     colour and shape, red fur as Super Saiyajin 4, slimmer as
     Super Saiyajin Gott, orange gi, blue belt, monkey tail. */
  function drawPlayer(){
    if (state === "over" && player.y > H + 40) return;
    var p = player;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.tilt);
    var stretch = clamp(-p.vy * 0.012, -0.16, 0.2);
    var sq = p.squash * 0.22;
    ctx.scale(p.facing * (1 + sq - stretch * 0.5), 1 - sq + stretch);
    var f = form();
    if (f.slim) ctx.scale(0.92, 1.02); // Super Saiyajin Gott ist schlanker
    ctx.lineCap = "round";

    var falling = p.vy > 6;
    var rising = p.vy < -5;
    var sway = Math.sin(time * 0.12) * 3;

    // monkey tail (behind everything); as Super Saiyajin 4 it is
    // thicker and red-brown, matching the fur
    ctx.strokeStyle = f.fur ? "#a8321f" : "#8a5a33"; ctx.lineWidth = f.fur ? 7.5 : 5;
    ctx.beginPath();
    ctx.moveTo(-8, 12);
    ctx.bezierCurveTo(-24, 16, -30, 4 + sway, -23, -4 + sway);
    ctx.stroke();
    ctx.fillStyle = f.fur ? "#c94a2e" : "#a97a4b";
    ctx.beginPath(); ctx.arc(-23, -4 + sway, f.fur ? 4.6 : 3.6, 0, 6.283); ctx.fill();

    // Super Saiyajin 3: very long golden mane down the back,
    // drawn behind the body (the head and top spikes come later)
    if (f.hairStyle === "long") {
      var mane = ctx.createLinearGradient(0, -34, 0, 24);
      mane.addColorStop(0, f.hair[1]);
      mane.addColorStop(1, f.hair[2]);
      ctx.fillStyle = mane;
      ctx.beginPath();
      ctx.moveTo(-13, -28);
      ctx.lineTo(-19, -8); ctx.lineTo(-15, -4);
      ctx.lineTo(-20, 10); ctx.lineTo(-15, 12);
      ctx.lineTo(-18, 24); ctx.lineTo(-11, 17);
      ctx.lineTo(-7, 26); ctx.lineTo(-2, 18);
      ctx.lineTo(2, 26); ctx.lineTo(7, 17);
      ctx.lineTo(12, 24); ctx.lineTo(15, 12);
      ctx.lineTo(20, 10); ctx.lineTo(15, -4);
      ctx.lineTo(19, -8); ctx.lineTo(13, -28);
      ctx.quadraticCurveTo(0, -38, -13, -28);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(160,90,0,.45)"; ctx.lineWidth = 1.3; ctx.stroke();
    }

    // legs: orange gi pants, blue boots, kicking in the air
    var kick = Math.sin(time * 0.35) * (Math.abs(p.vy) > 2 ? 4 : 1.4);
    var footL = { x: -10, y: 20 + kick * 0.5 };
    var footR = { x: 10, y: 20 - kick * 0.5 };
    if (p.flight) { footL = { x: -11, y: 17 }; footR = { x: 11, y: 17 }; }
    ctx.strokeStyle = "#e8730f"; ctx.lineWidth = 8.5;
    ctx.beginPath(); ctx.moveTo(-6, 10); ctx.lineTo(footL.x, footL.y - 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 10); ctx.lineTo(footR.x, footR.y - 2); ctx.stroke();
    ctx.fillStyle = "#2456a6";
    ctx.beginPath(); ctx.ellipse(footL.x + 1.5, footL.y + 1, 7, 4.4, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(footR.x + 1.5, footR.y + 1, 7, 4.4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#f6df9d";
    ctx.fillRect(footL.x - 4.5, footL.y - 4.5, 9, 2.6);
    ctx.fillRect(footR.x - 4.5, footR.y - 4.5, 9, 2.6);

    // arms: orange sleeves, skin, blue wristbands
    var flail = falling ? Math.sin(time * 0.55) * 4 : 0;
    var handL = { x: -21, y: falling ? -16 + flail : (rising ? 11 : 3) };
    var handR = { x: 21, y: falling ? -16 - flail : (rising ? 11 : 3) };
    if (p.flight && p.flight.type === "dragon") { handL = { x: -20, y: -12 }; handR = { x: 20, y: -12 }; }
    if (p.shootAnim > 0) { handL = { x: -10, y: -33 }; handR = { x: 10, y: -33 }; } // firing pose
    var arm, sh, hd;
    for (arm = 0; arm < 2; arm++) {
      sh = arm === 0 ? { x: -11, y: -3 } : { x: 11, y: -3 };
      hd = arm === 0 ? handL : handR;
      var midX = sh.x + (hd.x - sh.x) * 0.42, midY = sh.y + (hd.y - sh.y) * 0.42;
      ctx.strokeStyle = f.fur ? "#c23a22" : "#f07f13"; ctx.lineWidth = 9.5; // sleeve / fur
      ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(midX, midY); ctx.stroke();
      ctx.strokeStyle = f.fur ? "#b03420" : "#f6c491"; ctx.lineWidth = 6.5; // forearm
      ctx.beginPath(); ctx.moveTo(midX, midY); ctx.lineTo(hd.x, hd.y); ctx.stroke();
      var wbX = sh.x + (hd.x - sh.x) * 0.8, wbY = sh.y + (hd.y - sh.y) * 0.8;
      ctx.strokeStyle = "#2456a6"; ctx.lineWidth = 7.5;      // wristband
      ctx.beginPath(); ctx.moveTo(wbX, wbY); ctx.lineTo(hd.x, hd.y); ctx.stroke();
      ctx.fillStyle = "#f6c491";                              // fist
      ctx.beginPath(); ctx.arc(hd.x, hd.y, 4.4, 0, 6.283); ctx.fill();
    }

    // torso: orange gi with blue undershirt and belt — or, as
    // Super Saiyajin 4, a red-furred chest with skin in the middle
    var gi = ctx.createLinearGradient(-13, -9, 13, 15);
    if (f.fur) {
      gi.addColorStop(0, "#d94f30");
      gi.addColorStop(0.55, "#c23a22");
      gi.addColorStop(1, "#96281a");
    } else {
      gi.addColorStop(0, "#ffa03a");
      gi.addColorStop(0.55, "#f07f13");
      gi.addColorStop(1, "#d96a0a");
    }
    ctx.fillStyle = gi;
    ctx.beginPath();
    ctx.moveTo(-13, -8);
    ctx.lineTo(13, -8);
    ctx.lineTo(10.5, 14);
    ctx.lineTo(-10.5, 14);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = f.fur ? "#7c1f12" : "#b85608"; ctx.lineWidth = 1.5; ctx.stroke();
    // blue undershirt V (skin chest in the fur form)
    ctx.fillStyle = f.fur ? "#f2b98a" : "#2456a6";
    ctx.beginPath();
    ctx.moveTo(-6.5, -8); ctx.lineTo(6.5, -8); ctx.lineTo(0, 4.5);
    ctx.closePath(); ctx.fill();
    if (f.fur) {
      // fur texture strokes
      ctx.strokeStyle = "rgba(124,31,18,.65)"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-10, -2); ctx.lineTo(-8, 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, -2); ctx.lineTo(8, 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-8, 6); ctx.lineTo(-6.5, 10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, 6); ctx.lineTo(6.5, 10); ctx.stroke();
    } else {
      // gi lapels
      ctx.strokeStyle = "#c75b12"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(-6.5, -8); ctx.lineTo(0, 4.5); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6.5, -8); ctx.lineTo(0, 4.5); ctx.stroke();
      ctx.strokeStyle = "rgba(184,86,8,.6)"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(-9, 2); ctx.lineTo(-7.5, 10); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9, 2); ctx.lineTo(7.5, 10); ctx.stroke();
    }
    // belt with knot tails
    ctx.fillStyle = "#2456a6";
    roundRect(-11, 9.5, 22, 6, 2.6); ctx.fill();
    ctx.strokeStyle = "#173a73"; ctx.lineWidth = 1.2;
    roundRect(-11, 9.5, 22, 6, 2.6); ctx.stroke();
    ctx.fillStyle = "#2456a6";
    ctx.beginPath();
    ctx.moveTo(3, 15); ctx.lineTo(7.5, 15); ctx.lineTo(6.5, 21 + sway * 0.4); ctx.lineTo(3.5, 20);
    ctx.closePath(); ctx.fill();

    // ears + head
    ctx.fillStyle = "#f2b98a";
    ctx.beginPath(); ctx.arc(-13.5, -18, 4.4, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(13.5, -18, 4.4, 0, 6.283); ctx.fill();
    var skin = ctx.createRadialGradient(-4, -24, 3, 0, -19, 17);
    skin.addColorStop(0, "#ffd9b3");
    skin.addColorStop(1, "#f2b98a");
    ctx.fillStyle = skin;
    ctx.beginPath(); ctx.arc(0, -19, 13.5, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(160,95,45,.45)"; ctx.lineWidth = 1.3; ctx.stroke();

    // spiky hair in the form's colour: standing steeply up in
    // the powered forms, the relaxed shape normally, as Kaioken
    // (dark with a red sheen) and as Super Saiyajin Gott (red)
    var hairGrad = ctx.createLinearGradient(0, -58, 0, -16);
    hairGrad.addColorStop(0, f.hair[0]);
    hairGrad.addColorStop(0.5, f.hair[1]);
    hairGrad.addColorStop(1, f.hair[2]);
    ctx.fillStyle = hairGrad;
    ctx.beginPath();
    if (f.hairStyle === "normal") {
      ctx.moveTo(-13, -17);
      ctx.lineTo(-20, -30); ctx.lineTo(-11.5, -28);
      ctx.lineTo(-14.5, -43); ctx.lineTo(-5.5, -32.5);
      ctx.lineTo(-3, -48); ctx.lineTo(2, -33.5);
      ctx.lineTo(9.5, -46); ctx.lineTo(10.5, -31.5);
      ctx.lineTo(20, -38); ctx.lineTo(15.5, -25.5);
      ctx.lineTo(18.5, -21); ctx.lineTo(13, -17);
      ctx.lineTo(8.5, -25.5); ctx.lineTo(4.5, -21.5);
      ctx.lineTo(0, -26.5); ctx.lineTo(-4.5, -21.5);
      ctx.lineTo(-8.5, -25.5);
    } else { // "up" and "long" share the steep spikes
      ctx.moveTo(-12, -16);
      ctx.lineTo(-17, -34); ctx.lineTo(-10, -30);
      ctx.lineTo(-11, -50); ctx.lineTo(-4.5, -34);
      ctx.lineTo(-2, -58); ctx.lineTo(2.5, -35);
      ctx.lineTo(8, -54); ctx.lineTo(9.5, -33);
      ctx.lineTo(17, -42); ctx.lineTo(13.5, -26);
      ctx.lineTo(16, -20); ctx.lineTo(12, -16);
      ctx.lineTo(8, -24); ctx.lineTo(4, -20);
      ctx.lineTo(0, -25); ctx.lineTo(-4, -20);
      ctx.lineTo(-8, -24);
    }
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(20,16,40,.35)"; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.strokeStyle = f.highlight; ctx.lineWidth = 1.7;
    ctx.beginPath(); ctx.moveTo(-8, -34); ctx.lineTo(-9.5, -44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -38); ctx.lineTo(-1.2, -51); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -36); ctx.lineTo(7.5, -47); ctx.stroke();

    // face: determined brows, anime eyes
    var lookX = clamp(p.vx * 0.3, -1.8, 1.8);
    var lookY = clamp(p.vy * 0.12, -1.6, 2);
    // brows and eyes in the form's colours; Super Saiyajin 3
    // has no brows, just a heavy brow ridge
    if (f.noBrows) {
      ctx.strokeStyle = f.brow; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(-10, -20.4); ctx.lineTo(-2.6, -19); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(10, -20.4); ctx.lineTo(2.6, -19); ctx.stroke();
    } else {
      ctx.strokeStyle = f.brow; ctx.lineWidth = 2.3;
      ctx.beginPath(); ctx.moveTo(-9.5, -21); ctx.lineTo(-3, -19.4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(9.5, -21); ctx.lineTo(3, -19.4); ctx.stroke();
    }
    if (f.fur) { // red eye rings of Super Saiyajin 4
      ctx.strokeStyle = "rgba(200,50,30,.85)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(-5.6, -16.4, 4.3, 5.2, 0, 0, 6.283); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(5.6, -16.4, 4.3, 5.2, 0, 0, 6.283); ctx.stroke();
    }
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.ellipse(-5.6, -16.4, 3.1, 4, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(5.6, -16.4, 3.1, 4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = f.eye;
    ctx.beginPath(); ctx.ellipse(-5.6 + lookX, -16.4 + lookY, 1.9, 3, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(5.6 + lookX, -16.4 + lookY, 1.9, 3, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(-6.3 + lookX, -17.8 + lookY, 0.85, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(4.9 + lookX, -17.8 + lookY, 0.85, 0, 6.283); ctx.fill();
    // nose + cheeks
    ctx.strokeStyle = "rgba(160,95,45,.7)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0.8, -14); ctx.lineTo(-0.4, -12.2); ctx.stroke();
    ctx.fillStyle = "rgba(240,150,110,.45)";
    ctx.beginPath(); ctx.ellipse(-10, -12.5, 3.2, 2, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(10, -12.5, 3.2, 2, 0, 0, 6.283); ctx.fill();
    // mouth: open shout when falling fast, grin otherwise
    if (p.vy > 9) {
      ctx.fillStyle = "#8a4b1d";
      ctx.beginPath(); ctx.ellipse(0, -9.3, 3.1, 4, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillRect(-2.8, -13, 5.6, 2);
    } else {
      ctx.strokeStyle = "#8a4b1d"; ctx.lineWidth = 2.1;
      ctx.beginPath(); ctx.arc(0, -12.4, 4.6, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
    }
    ctx.restore();
  }

  /* Glowing ki orb with a trailing tail, in the aura colour of
     the form it was fired in (Blue Kaioken: blue orb, red tail). */
  function drawShot(s){
    var f = FORMS[s.form];
    var pulse = 1 + Math.sin(time * 0.9 + s.phase) * 0.13;
    var R = s.r * pulse;
    ctx.save();
    ctx.translate(s.x, s.y);
    // tail streak below the orb
    ctx.fillStyle = "rgba(" + (f.aura2Rgb || f.rgb) + ",.35)";
    ctx.beginPath();
    ctx.ellipse(0, R * 1.25, R * 0.52, R * 1.55, 0, 0, 6.283);
    ctx.fill();
    // outer glow
    var glow = ctx.createRadialGradient(0, 0, 2, 0, 0, R * 3.1);
    glow.addColorStop(0, "rgba(" + f.rgb + ",.55)");
    glow.addColorStop(1, "rgba(" + f.rgb + ",0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, R * 3.1, 0, 6.283); ctx.fill();
    // orb body: white-hot centre fading into the form colour
    var g = ctx.createRadialGradient(-R * 0.3, -R * 0.35, 1, 0, 0, R);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.45, "rgba(" + (f.auraLightRgb || f.rgb) + ",1)");
    g.addColorStop(1, f.color);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fill();
    // white-hot core
    ctx.fillStyle = "rgba(255,255,255,.95)";
    ctx.beginPath(); ctx.arc(0, 0, R * 0.38, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  function draw(){
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
    drawBackground();
    var i;
    for (i = 0; i < platforms.length; i++) drawPlatform(platforms[i]);
    for (i = 0; i < stars.length; i++) if (!stars[i].taken) drawCollectible(stars[i]);
    for (i = 0; i < items.length; i++) if (!items[i].taken) drawItem(items[i]);
    for (i = 0; i < enemies.length; i++) drawEnemy(enemies[i]);
    drawAura();
    drawMount();
    drawPlayer();
    for (i = 0; i < shots.length; i++) drawShot(shots[i]);
    for (i = 0; i < particles.length; i++) {
      var pt = particles[i];
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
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
    var steps = Math.max(1, Math.ceil(dt / 0.5));
    var sub = dt / steps;
    for (var si = 0; si < steps; si++) update(sub);
    draw();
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
