// @ts-nocheck
// Hintergrund-Zonen von The Chronicles of the Ape — ausgelagert aus
// game.ts, damit jede Datei deutlich unter 100 KB bleibt (GitHub-
// Upload über die Schnittstelle). Zeichenlogik und Werte sind
// unverändert übernommen: sechs Dragon-Ball-Orte von West City bis
// zur Arena des Turniers der Kraft, mit sanften Übergängen
// (±110 Punkte) und Parallax-Kulissen.
//
// game.ts importiert ZONES/zoneIndexFor für HUD und Zonen-Banner,
// makeBackground für Sterne und Wolken und createZoneRenderer zum
// Zeichnen. Der Renderer bekommt pro Frame eine Momentaufnahme
// (env) des Spielzustands; die Kulissen-Funktionen lesen ctx, W,
// H, ascent und time wie früher als Closure-Variablen, die
// drawBackground zu Frame-Beginn aus env setzt.

export interface Zone {
  at: number;
  name: string;
  accent: string;
  sky: number[][];
  star: number;
  cloud: number[];
  cloudA: number;
}
export interface BgStar { x: number; y: number; r: number; tw: number; depth: number }
export interface BgCloud { x: number; y: number; s: number; depth: number }
export interface ZoneEnv {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  ascent: number;
  time: number;
  bgStars: BgStar[];
  clouds: BgCloud[];
  score: number;
}

/* ---------------- Hintergrund-Zonen ----------------
   Die Reise führt mit der Höhe durch sechs Dragon-Ball-Orte.
   Ab der jeweiligen Punktzahl beginnt die nächste Zone; Himmel
   und Kulisse blenden rund um jede Schwelle (±110 Punkte) sanft
   ineinander über, jede Ebene mit eigenem Parallax. Beim
   Betreten kommt ein Banner, die aktuelle Zone steht im HUD. */
export var ZONES: Zone[] = [
  { at: 0,    name: "West City", accent: "#ffb37a",
    sky: [[29,32,84],[122,53,96],[232,116,74]], star: .35, cloud: [255,183,140], cloudA: .16 },
  { at: 460,  name: "Korins Turm", accent: "#bfe6ff",
    sky: [[38,96,168],[96,164,216],[207,234,247]], star: .05, cloud: [255,255,255], cloudA: .38 },
  { at: 860,  name: "Kami's Lookout", accent: "#ffe2ae",
    sky: [[16,42,96],[44,92,168],[140,190,232]], star: .3, cloud: [220,238,255], cloudA: .28 },
  { at: 1260, name: "Schlangenstraße", accent: "#ffd94d",
    sky: [[74,44,110],[196,110,62],[246,196,96]], star: .12, cloud: [255,214,140], cloudA: .3 },
  { at: 1660, name: "Planet Namek", accent: "#9df0b0",
    sky: [[8,64,52],[24,128,92],[126,208,138]], star: .08, cloud: [200,255,214], cloudA: .22 },
  { at: 2060, name: "Arena des Turniers der Kraft", accent: "#7dffd4",
    sky: [[4,18,16],[10,44,40],[22,80,66]], star: 1, cloud: [140,255,210], cloudA: .07 }
];

export function zoneIndexFor(s: number): number {
  var i = 0;
  while (i < ZONES.length - 1 && s >= ZONES[i + 1].at) i++;
  return i;
}
/* Gewichte der Zonen für den sanften Übergang: Rund um jede
   Schwelle mischen sich alte und neue Zone (smoothstep). */
export function zoneWeights(s: number): number[] {
  var w = [0, 0, 0, 0, 0, 0];
  var i = zoneIndexFor(s);
  var blend = 0, other = -1;
  if (i < ZONES.length - 1 && s > ZONES[i + 1].at - 110) {
    other = i + 1;
    blend = (s - (ZONES[i + 1].at - 110)) / 220;
  } else if (i > 0 && s < ZONES[i].at + 110) {
    other = i - 1;
    blend = 1 - (s - (ZONES[i].at - 110)) / 220;
  }
  blend = Math.max(0, Math.min(1, blend));
  blend = blend * blend * (3 - 2 * blend);
  w[i] = 1 - blend;
  if (other >= 0) w[other] = blend;
  return w;
}

export function makeBackground(rand: (a: number, b: number) => number): { bgStars: BgStar[]; clouds: BgCloud[] } {
  var bgStars: BgStar[] = [];
  for (var i = 0; i < 110; i++) {
    bgStars.push({ x: Math.random(), y: Math.random(), r: rand(0.6, 1.9), tw: rand(0, 6.28), depth: rand(0.15, 0.55) });
  }
  var clouds: BgCloud[] = [];
  for (var j = 0; j < 7; j++) {
    clouds.push({ x: Math.random(), y: Math.random(), s: rand(0.6, 1.4), depth: rand(0.25, 0.5) });
  }
  return { bgStars: bgStars, clouds: clouds };
}

export function createZoneRenderer(): { drawBackground: (env: ZoneEnv) => void } {
  var ctx, W, H, ascent, time, bgStars, clouds;
  var skyCanvas = null, skyKey = "";
  var starBuckets = Array.from({length:12}, function(){ return []; });

  /* ---------- Hintergrund-Zonen: Kulissen ----------
     Jede Zone zeichnet ihre eigene Silhouetten-Kulisse mit
     Parallax (wrapOff: Ebenen wandern langsamer als die Welt
     nach unten und wiederholen sich). hash() gibt jeder Reihe
     eine stabile, zufällig wirkende Form ohne Flackern. */
  function hash(n){ var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function wrapOff(depth, period){
    var v = (ascent * depth) % period;
    return v < 0 ? v + period : v;
  }
  function rowBase(depth, period){ return Math.floor(ascent * depth / period); }

  function drawWestCity(){
    // tief stehende Sonne im Abendrot
    var sx = W * 0.72, sy = H * 0.64;
    var glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 150);
    glow.addColorStop(0, "rgba(255,190,110,.5)");
    glow.addColorStop(1, "rgba(255,190,110,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(sx, sy, 150, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(255,214,150,.9)";
    ctx.beginPath(); ctx.arc(sx, sy, 42, 0, 6.283); ctx.fill();
    // zwei Reihen Kuppelhäuser (Capsule-Corp-Stil)
    var layers = [
      { depth: .14, period: 340, color: "rgba(30,20,58,.5)", win: "rgba(255,220,150,.75)", rMin: 24, rVar: 26 },
      { depth: .28, period: 430, color: "rgba(16,11,36,.74)", win: "rgba(255,205,120,.9)", rMin: 34, rVar: 30 }
    ];
    for (var li = 0; li < layers.length; li++) {
      var L = layers[li];
      var off = wrapOff(L.depth, L.period), base = rowBase(L.depth, L.period);
      for (var k = -1; k * L.period + off < H + 160; k++) {
        var y = k * L.period + off + 60;
        var seed = (base + k) * 31 + li * 7;
        // grosse Capsule-Kuppel mit Antenne
        if (li === 0 && hash(seed) < .85) {
          var cx = W * (0.16 + hash(seed + 1) * 0.2), cr = 56;
          ctx.fillStyle = L.color;
          ctx.beginPath(); ctx.arc(cx, y, cr, Math.PI, 0); ctx.fill();
          ctx.fillRect(cx - cr, y, cr * 2, 44);
          ctx.strokeStyle = L.color; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(cx, y - cr); ctx.lineTo(cx, y - cr - 26); ctx.stroke();
          ctx.fillStyle = "rgba(255,90,80,.9)";
          ctx.beginPath(); ctx.arc(cx, y - cr - 30, 4, 0, 6.283); ctx.fill();
        }
        var x = -30;
        var hi = 0;
        while (x < W + 40) {
          var hs = seed + hi * 3.7;
          var r = L.rMin + hash(hs) * L.rVar;
          var bh = 26 + hash(hs + 1) * 40;
          ctx.fillStyle = L.color;
          ctx.beginPath(); ctx.arc(x + r, y, r, Math.PI, 0); ctx.fill();
          ctx.fillRect(x, y, r * 2, bh);
          ctx.fillStyle = L.win;
          for (var wi = 0; wi < 3; wi++) {
            if (hash(hs + wi * 1.3) < .65) {
              ctx.fillRect(x + 8 + wi * (r * 0.55), y + 8 + hash(hs + wi) * (bh - 16), 5, 7);
            }
          }
          x += r * 2 + 14 + hash(hs + 2) * 36;
          hi++;
        }
      }
    }
  }

  function drawCloudSea(depth, period, color, scale){
    var off = wrapOff(depth, period), base = rowBase(depth, period);
    ctx.fillStyle = color;
    for (var k = -1; k * period + off < H + 120; k++) {
      var y = k * period + off;
      var seed = (base + k) * 13.3;
      for (var i = 0; i < 4; i++) {
        var cx = (hash(seed + i * 2.1) * 1.2 - 0.1) * W;
        var cy = y + hash(seed + i * 3.7) * 60;
        var sc = (0.9 + hash(seed + i) * 0.9) * scale;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 74 * sc, 20 * sc, 0, 0, 6.283);
        ctx.ellipse(cx - 44 * sc, cy + 8 * sc, 46 * sc, 15 * sc, 0, 0, 6.283);
        ctx.ellipse(cx + 48 * sc, cy + 8 * sc, 50 * sc, 16 * sc, 0, 0, 6.283);
        ctx.fill();
      }
    }
  }

  function drawKorin(){
    drawCloudSea(.2, 230, "rgba(255,255,255,.3)", 1.15);
    // der endlose Turm
    var tx = W * 0.8;
    ctx.fillStyle = "rgba(240,230,208,.42)";
    ctx.fillRect(tx - 8, -20, 16, H + 40);
    ctx.fillStyle = "rgba(255,252,240,.35)";
    ctx.fillRect(tx - 8, -20, 5, H + 40);
    var off = wrapOff(.34, 92);
    ctx.fillStyle = "rgba(196,164,112,.5)";
    for (var y = off - 92; y < H + 40; y += 92) ctx.fillRect(tx - 13, y, 26, 7);
    // Korins Plattform mit Kuppelhaus
    var period = 560, poff = wrapOff(.34, period), base = rowBase(.34, period);
    for (var k = -1; k * period + poff < H + 160; k++) {
      var py = k * period + poff + 120;
      ctx.fillStyle = "rgba(233,216,182,.6)";
      ctx.beginPath(); ctx.ellipse(tx, py, 62, 14, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(240,230,208,.65)";
      ctx.beginPath(); ctx.arc(tx, py - 6, 27, Math.PI, 0); ctx.fill();
      ctx.fillRect(tx - 27, py - 6, 54, 8);
      ctx.fillStyle = "rgba(186,88,62,.6)";
      ctx.beginPath(); ctx.arc(tx, py - 30, 12, Math.PI, 0); ctx.fill();
      void base;
    }
    drawCloudSea(.3, 300, "rgba(255,255,255,.2)", 0.9);
    // Vögel
    ctx.strokeStyle = "rgba(30,60,100,.55)"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
    for (var b = 0; b < 3; b++) {
      var bx = ((hash(b * 7.1) * W + time * (0.4 + b * 0.15)) % (W + 80)) - 40;
      var by = H * (0.18 + b * 0.13) + Math.sin(time * 0.04 + b * 2) * 8;
      var flap = Math.sin(time * 0.18 + b * 2.4) * 4;
      ctx.beginPath();
      ctx.moveTo(bx - 11, by + flap); ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 5, bx + 11, by + flap);
      ctx.stroke();
    }
  }

  function drawPalm(x, y, s, flip){
    ctx.strokeStyle = "rgba(120,86,52,.65)"; ctx.lineWidth = 4 * s; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + flip * 6 * s, y - 26 * s, x + flip * 14 * s, y - 44 * s);
    ctx.stroke();
    ctx.strokeStyle = "rgba(64,150,88,.7)"; ctx.lineWidth = 3.4 * s;
    for (var i = 0; i < 5; i++) {
      var a = Math.PI * (0.08 + i * 0.21);
      ctx.beginPath();
      ctx.moveTo(x + flip * 14 * s, y - 44 * s);
      ctx.quadraticCurveTo(
        x + flip * 14 * s + Math.cos(a) * 20 * s,
        y - 44 * s - Math.sin(a) * 14 * s - 4 * s,
        x + flip * 14 * s + Math.cos(a) * 30 * s,
        y - 44 * s - Math.sin(a) * 8 * s + 8 * s);
      ctx.stroke();
    }
  }

  function drawLookout(){
    // kleine schwebende Inseln
    var period = 380, off = wrapOff(.22, period), base = rowBase(.22, period);
    for (var k = -1; k * period + off < H + 120; k++) {
      var seed = (base + k) * 17.9;
      var ix = W * (0.12 + hash(seed) * 0.76), iy = k * period + off + 40;
      ctx.fillStyle = "rgba(120,96,70,.5)";
      ctx.beginPath();
      ctx.ellipse(ix, iy, 44, 10, 0, 0, 6.283); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ix - 38, iy + 4); ctx.lineTo(ix + 38, iy + 4); ctx.lineTo(ix, iy + 34);
      ctx.closePath(); ctx.fill();
      drawPalm(ix + 10, iy - 4, 0.7, hash(seed + 1) < .5 ? -1 : 1);
    }
    // Kamis Tempel-Plattform
    period = 640; off = wrapOff(.3, period); base = rowBase(.3, period);
    for (var j = -1; j * period + off < H + 220; j++) {
      var s2 = (base + j) * 23.3;
      var cx = W * (0.4 + hash(s2) * 0.2), cy = j * period + off + 190;
      // Wolken unter der Plattform
      ctx.fillStyle = "rgba(255,255,255,.28)";
      ctx.beginPath();
      ctx.ellipse(cx, cy + 34, 120, 20, 0, 0, 6.283);
      ctx.ellipse(cx - 80, cy + 44, 70, 15, 0, 0, 6.283);
      ctx.ellipse(cx + 84, cy + 44, 74, 16, 0, 0, 6.283);
      ctx.fill();
      // Plattform mit Unterseite
      ctx.fillStyle = "rgba(150,118,84,.55)";
      ctx.beginPath();
      ctx.moveTo(cx - 112, cy + 6); ctx.lineTo(cx + 112, cy + 6); ctx.lineTo(cx, cy + 58);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(236,220,188,.68)";
      ctx.beginPath(); ctx.ellipse(cx, cy, 122, 18, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(210,188,148,.68)";
      ctx.beginPath(); ctx.ellipse(cx, cy - 4, 104, 14, 0, 0, 6.283); ctx.fill();
      // Tempel: Säulen + Kuppel
      ctx.fillStyle = "rgba(240,230,208,.75)";
      for (var pi = -2; pi <= 2; pi++) ctx.fillRect(cx + pi * 17 - 3, cy - 44, 6, 36);
      ctx.fillRect(cx - 46, cy - 50, 92, 8);
      ctx.fillStyle = "rgba(186,88,62,.7)";
      ctx.beginPath(); ctx.arc(cx, cy - 50, 34, Math.PI, 0); ctx.fill();
      ctx.fillRect(cx - 2, cy - 96, 4, 14);
      ctx.fillStyle = "rgba(255,217,77,.9)";
      ctx.beginPath(); ctx.arc(cx, cy - 100, 4.5, 0, 6.283); ctx.fill();
      drawPalm(cx - 88, cy - 6, 1, -1);
      drawPalm(cx + 92, cy - 6, 0.9, 1);
    }
  }

  function snakeX(y){ return W / 2 + Math.sin((y + ascent * .28) * .011) * W * .3; }
  function drawSnakeRoad(){
    drawCloudSea(.18, 250, "rgba(255,222,152,.34)", 1.2);
    // gewundener Schlangen-Leib als Strasse
    var passes = [
      { w: 40, c: "rgba(158,102,50,.5)" },
      { w: 31, c: "rgba(224,174,98,.62)" },
      { w: 12, c: "rgba(240,202,130,.5)" }
    ];
    for (var pi = 0; pi < passes.length; pi++) {
      ctx.strokeStyle = passes[pi].c; ctx.lineWidth = passes[pi].w;
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath();
      for (var y = -50; y <= H + 50; y += 26) {
        if (y === -50) ctx.moveTo(snakeX(y), y); else ctx.lineTo(snakeX(y), y);
      }
      ctx.stroke();
    }
    // Schuppen-Bögen entlang des Leibs
    ctx.strokeStyle = "rgba(150,96,44,.55)"; ctx.lineWidth = 3;
    var off = wrapOff(.28, 54);
    for (var sy = off - 54; sy < H + 40; sy += 54) {
      ctx.beginPath();
      ctx.arc(snakeX(sy), sy, 13, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
    // Schlangenkopf
    var period = 920, hoff = wrapOff(.28, period);
    for (var k = -1; k * period + hoff < H + 160; k++) {
      var hy = k * period + hoff + 80, hx = snakeX(hy);
      ctx.save();
      ctx.translate(hx, hy);
      ctx.fillStyle = "rgba(214,164,92,.85)";
      ctx.beginPath(); ctx.ellipse(0, 0, 31, 21, 0, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(190,138,70,.85)";
      ctx.beginPath(); ctx.ellipse(16, 6, 17, 11, 0, 0, 6.283); ctx.fill();
      // Hörner
      ctx.strokeStyle = "rgba(240,230,208,.9)"; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-14, -14); ctx.quadraticCurveTo(-24, -30, -16, -40); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(2, -19); ctx.quadraticCurveTo(-2, -36, 6, -44); ctx.stroke();
      // Augen
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(-6, -8, 6.5, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(12, -8, 6.5, 0, 6.283); ctx.fill();
      ctx.fillStyle = "#2b1a08";
      ctx.beginPath(); ctx.arc(-5, -9, 3, 0, 6.283); ctx.fill();
      ctx.beginPath(); ctx.arc(13, -9, 3, 0, 6.283); ctx.fill();
      // Zunge
      ctx.strokeStyle = "rgba(220,60,60,.9)"; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(30, 8); ctx.lineTo(44, 10);
      ctx.moveTo(44, 10); ctx.lineTo(52, 5);
      ctx.moveTo(44, 10); ctx.lineTo(52, 15);
      ctx.stroke();
      ctx.restore();
    }
    drawCloudSea(.32, 320, "rgba(255,232,180,.2)", 0.85);
  }

  function drawNamek(){
    // drei Sonnen
    var suns = [[.2, .15, 21], [.33, .09, 13], [.83, .19, 16]];
    for (var si = 0; si < suns.length; si++) {
      var sx = W * suns[si][0], sy = H * suns[si][1], sr = suns[si][2];
      var g = ctx.createRadialGradient(sx, sy, 4, sx, sy, sr * 3.4);
      g.addColorStop(0, "rgba(255,246,190,.55)");
      g.addColorStop(1, "rgba(255,246,190,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(sx, sy, sr * 3.4, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(255,250,214,.95)";
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.283); ctx.fill();
    }
    // Wasser-Schimmer
    var woff = wrapOff(.16, 170), wbase = rowBase(.16, 170);
    ctx.strokeStyle = "rgba(196,255,224,.2)"; ctx.lineWidth = 3; ctx.lineCap = "round";
    for (var k = -1; k * 170 + woff < H + 60; k++) {
      var seed = (wbase + k) * 9.7;
      for (var i = 0; i < 3; i++) {
        var lx = hash(seed + i * 2.3) * W, ly = k * 170 + woff + hash(seed + i) * 70;
        var len = 34 + hash(seed + i * 4.1) * 60;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx + len, ly); ctx.stroke();
      }
    }
    // Inseln mit Ajisa-Bäumen und Namek-Häusern
    var period = 310, off = wrapOff(.24, period), base = rowBase(.24, period);
    for (var j = -1; j * period + off < H + 140; j++) {
      var s2 = (base + j) * 19.1;
      for (var n = 0; n < 2; n++) {
        var hs = s2 + n * 5.3;
        var ix = W * (0.14 + hash(hs) * 0.72), iy = j * period + off + 60 + n * 120;
        ctx.fillStyle = "rgba(16,84,56,.55)";
        ctx.beginPath(); ctx.ellipse(ix, iy, 72, 15, 0, 0, 6.283); ctx.fill();
        ctx.fillStyle = "rgba(28,120,76,.5)";
        ctx.beginPath(); ctx.ellipse(ix, iy - 5, 58, 12, 0, 0, 6.283); ctx.fill();
        if (hash(hs + 1) < .45) {
          // Namek-Kuppelhaus
          ctx.fillStyle = "rgba(228,242,216,.6)";
          ctx.beginPath(); ctx.arc(ix - 16, iy - 8, 24, Math.PI, 0); ctx.fill();
          ctx.fillRect(ix - 40, iy - 8, 48, 8);
          ctx.strokeStyle = "rgba(228,242,216,.6)"; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(ix - 16, iy - 32); ctx.lineTo(ix - 16, iy - 46); ctx.stroke();
          ctx.fillStyle = "rgba(20,80,54,.8)";
          ctx.beginPath(); ctx.arc(ix - 16, iy - 18, 6, 0, 6.283); ctx.fill();
        }
        // Ajisa-Baum: dünner Stamm, runde Krone
        var tx = ix + 26, ty = iy - 8;
        ctx.strokeStyle = "rgba(90,64,40,.75)"; ctx.lineWidth = 5; ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + 4, ty - 26, tx, ty - 48);
        ctx.stroke();
        ctx.fillStyle = "rgba(42,158,94,.68)";
        ctx.beginPath(); ctx.arc(tx, ty - 62, 25, 0, 6.283); ctx.fill();
        ctx.beginPath(); ctx.arc(tx - 20, ty - 48, 17, 0, 6.283); ctx.fill();
        ctx.beginPath(); ctx.arc(tx + 20, ty - 50, 18, 0, 6.283); ctx.fill();
        ctx.fillStyle = "rgba(120,220,150,.5)";
        ctx.beginPath(); ctx.arc(tx - 8, ty - 72, 13, 0, 6.283); ctx.fill();
      }
    }
  }

  function drawArena(){
    // Aurora-Bänder im leeren Raum
    var bands = [
      { y: .1, w: 30, c: "rgba(80,255,190,.1)", ph: 0 },
      { y: .17, w: 20, c: "rgba(90,220,255,.12)", ph: 2.1 },
      { y: .24, w: 13, c: "rgba(150,255,170,.15)", ph: 4.2 }
    ];
    for (var bi = 0; bi < bands.length; bi++) {
      var b = bands[bi];
      ctx.strokeStyle = b.c; ctx.lineWidth = b.w; ctx.lineCap = "round";
      ctx.beginPath();
      for (var x = -30; x <= W + 30; x += 30) {
        var y = H * b.y + Math.sin(x * .014 + time * .012 + b.ph) * 22;
        if (x === -30) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // die grosse Mittelsäule
    var cx = W / 2;
    ctx.fillStyle = "rgba(24,56,48,.72)";
    ctx.fillRect(cx - 28, -20, 56, H + 40);
    ctx.fillStyle = "rgba(60,110,96,.5)";
    ctx.fillRect(cx - 28, -20, 12, H + 40);
    ctx.strokeStyle = "rgba(125,255,212,.4)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx - 28, -20); ctx.lineTo(cx - 28, H + 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 28, -20); ctx.lineTo(cx + 28, H + 20); ctx.stroke();
    // leuchtende Ringe an der Säule
    var roff = wrapOff(.3, 150);
    ctx.strokeStyle = "rgba(125,255,212,.55)"; ctx.lineWidth = 3.5;
    for (var ry = roff - 150; ry < H + 60; ry += 150) {
      ctx.beginPath(); ctx.ellipse(cx, ry, 46, 11, 0, 0, 6.283); ctx.stroke();
    }
    // Arena-Scheibe
    var period = 760, off = wrapOff(.3, period);
    for (var k = -1; k * period + off < H + 200; k++) {
      var ay = k * period + off + 240;
      ctx.fillStyle = "rgba(18,46,40,.6)";
      ctx.beginPath(); ctx.ellipse(cx, ay, W * .46, 22, 0, 0, 6.283); ctx.fill();
      ctx.strokeStyle = "rgba(125,255,212,.45)"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.ellipse(cx, ay - 3, W * .46, 22, 0, 0, 6.283); ctx.stroke();
      ctx.fillStyle = "rgba(34,76,64,.65)";
      ctx.beginPath(); ctx.ellipse(cx, ay - 8, W * .34, 15, 0, 0, 6.283); ctx.fill();
    }
    // schwebende Felsbrocken
    var rperiod = H + 200, rbase = rowBase(.36, rperiod), roff2 = wrapOff(.36, rperiod);
    for (var ri = 0; ri < 8; ri++) {
      var seed = rbase * 29.7 + ri * 6.1;
      var rx = hash(seed) * W;
      var ry2 = ((hash(seed + 1) * rperiod + roff2) % rperiod) - 100;
      var rr = 13 + hash(seed + 2) * 19;
      ctx.fillStyle = "rgba(50,84,72,.7)";
      ctx.beginPath();
      for (var vi = 0; vi < 6; vi++) {
        var va = vi / 6 * 6.283 + hash(seed + vi) * .5;
        var vr = rr * (0.7 + hash(seed + vi * 1.7) * 0.5);
        var vx = rx + Math.cos(va) * vr, vy = ry2 + Math.sin(va) * vr * .78;
        if (vi === 0) ctx.moveTo(vx, vy); else ctx.lineTo(vx, vy);
      }
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(125,255,212,.35)"; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rx - rr * .7, ry2 - rr * .45);
      ctx.lineTo(rx + rr * .2, ry2 - rr * .72);
      ctx.lineTo(rx + rr * .75, ry2 - rr * .3);
      ctx.stroke();
    }
  }

  function drawZoneScenery(zi){
    if (zi === 0) drawWestCity();
    else if (zi === 1) drawKorin();
    else if (zi === 2) drawLookout();
    else if (zi === 3) drawSnakeRoad();
    else if (zi === 4) drawNamek();
    else drawArena();
  }

  function drawBackground(env: ZoneEnv){
    ctx = env.ctx; W = env.W; H = env.H; ascent = env.ascent; time = env.time;
    bgStars = env.bgStars; clouds = env.clouds;
    var w = zoneWeights(env.score);
    // Himmel als gewichtete Mischung der aktiven Zonen
    var stops = [[0,0,0],[0,0,0],[0,0,0]];
    var starA = 0, cloudA = 0, cloudRgb = [0,0,0];
    for (var zi = 0; zi < ZONES.length; zi++) {
      if (w[zi] <= 0) continue;
      for (var k = 0; k < 3; k++) {
        for (var c = 0; c < 3; c++) stops[k][c] += ZONES[zi].sky[k][c] * w[zi];
      }
      starA += ZONES[zi].star * w[zi];
      cloudA += ZONES[zi].cloudA * w[zi];
      for (var c2 = 0; c2 < 3; c2++) cloudRgb[c2] += ZONES[zi].cloud[c2] * w[zi];
    }
    function rgb(col){ return "rgb(" + Math.round(col[0]) + "," + Math.round(col[1]) + "," + Math.round(col[2]) + ")"; }
    // The sky and moon only change with the zone blend or canvas size.
    var target = ctx, scale = target.canvas.width / W;
    var skyW = target.canvas.width, skyH = target.canvas.height;
    var key = skyW + ":" + skyH + ":" + w.map(function(v){ return Math.round(v * 128); }).join(",");
    if (!skyCanvas || key !== skyKey) {
      if (!skyCanvas) skyCanvas = document.createElement("canvas");
      if (skyCanvas.width !== skyW) skyCanvas.width = skyW;
      if (skyCanvas.height !== skyH) skyCanvas.height = skyH;
      ctx = skyCanvas.getContext("2d");
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
    var grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, rgb(stops[0]));
    grad.addColorStop(0.55, rgb(stops[1]));
    grad.addColorStop(1, rgb(stops[2]));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Mond (stärker in dunklen Zonen)
    var moonA = 0.25 + 0.75 * starA;
    var mx = W - 74, my = 118;
    var glow = ctx.createRadialGradient(mx, my, 8, mx, my, 78);
    glow.addColorStop(0, "rgba(246,223,157," + (0.34 * moonA).toFixed(3) + ")");
    glow.addColorStop(1, "rgba(246,223,157,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(mx, my, 78, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(243,229,187," + (0.92 * moonA).toFixed(3) + ")";
    ctx.beginPath(); ctx.arc(mx, my, 27, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(203,178,116," + (0.5 * moonA).toFixed(3) + ")";
    ctx.beginPath(); ctx.arc(mx - 8, my - 5, 5.5, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 9, my + 8, 4, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(mx + 4, my - 13, 3.2, 0, 6.283); ctx.fill();

      ctx = target;
      skyKey = key;
    }
    ctx.drawImage(skyCanvas, 0, 0, W, H);

    // Sterne mit Parallax, Sichtbarkeit je Zone
    if (starA > 0.02) {
      for (var bucket of starBuckets) bucket.length = 0;
      for (var i = 0; i < bgStars.length; i++) {
        var s = bgStars[i];
        var y = ((s.y * H + ascent * s.depth) % H + H) % H;
        var tw = 0.55 + 0.45 * Math.sin(time * 0.05 + s.tw);
        var level = Math.min(11, Math.floor(tw * 12));
        starBuckets[level].push(s.x * W, y, s.r);
      }
      ctx.save();
      ctx.fillStyle = "rgb(220,233,255)";
      for (var level = 0; level < 12; level++) {
        var points = starBuckets[level];
        if (!points.length) continue;
        ctx.globalAlpha = 0.85 * starA * (level + 0.5) / 12;
        ctx.beginPath();
        for (var j = 0; j < points.length; j += 3) {
          ctx.moveTo(points[j] + points[j+2], points[j+1]);
          ctx.arc(points[j], points[j+1], points[j+2], 0, 6.283);
        }
        ctx.fill();
      }
      ctx.restore();
    }

    // Zonen-Kulissen, beim Übergang ineinander geblendet
    for (var z2 = 0; z2 < ZONES.length; z2++) {
      if (w[z2] <= 0.02) continue;
      ctx.save();
      ctx.globalAlpha = w[z2];
      drawZoneScenery(z2);
      ctx.restore();
    }

    // weiche Wolken in der Zonenfarbe
    ctx.fillStyle = "rgba(" + Math.round(cloudRgb[0]) + "," + Math.round(cloudRgb[1]) + "," +
      Math.round(cloudRgb[2]) + "," + cloudA.toFixed(3) + ")";
    for (var ci = 0; ci < clouds.length; ci++) {
      var cl = clouds[ci];
      var cy = ((cl.y * (H + 160) + ascent * cl.depth) % (H + 160) + H + 160) % (H + 160) - 80;
      var cx = cl.x * W, sc = cl.s;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 52 * sc, 17 * sc, 0, 0, 6.283);
      ctx.ellipse(cx - 34 * sc, cy + 6 * sc, 34 * sc, 13 * sc, 0, 0, 6.283);
      ctx.ellipse(cx + 36 * sc, cy + 6 * sc, 36 * sc, 14 * sc, 0, 0, 6.283);
      ctx.fill();
    }
  }

  return { drawBackground: drawBackground };
}
