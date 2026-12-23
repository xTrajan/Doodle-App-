// @ts-nocheck
// Übrige Canvas-Zeichenlogik von The Chronicles of the Ape —
// Plattformen, Drachenkugeln, Items, Gegner, Aura, Spielfigur und
// Ki-Kugeln. Zusammen mit zones.ts (Hintergrund-Zonen) aus
// game.ts ausgelagert, damit jede Datei deutlich unter 100 KB
// bleibt (GitHub-Upload über die Schnittstelle); die Zonen allein
// hätten game.ts nur auf rund 105 KB gebracht. Zeichenlogik und
// Reihenfolge sind unverändert übernommen.
//
// game.ts übergibt pro Frame eine Momentaufnahme (env) des
// Spielzustands; die Zeichen-Funktionen lesen ctx, H, time,
// player usw. wie früher als Closure-Variablen, die draw zu
// Frame-Beginn aus env setzt. Objekte und Arrays in env sind
// dieselben Referenzen wie im Spiel, Zahlen sind der Stand zu
// Frame-Beginn — während des Zeichnens ändert sich davon nichts.
// any-Typen, weil die übernommene Logik untypisiert ist.

export interface DrawEnv {
  ctx: CanvasRenderingContext2D;
  W: number;
  H: number;
  time: number;
  player: any;
  state: string;
  transformFx: number;
  form: () => any;
  FORMS: any[];
  rand: (a: number, b: number) => number;
  clamp: (v: number, a: number, b: number) => number;
  shake: number;
  platforms: any[];
  stars: any[];
  items: any[];
  enemies: any[];
  shots: any[];
  particles: any[];
  boss: any;
  bossShots: any[];
  drawBackground: () => void;
}

export function createRenderer(): { draw: (env: DrawEnv) => void } {
  var ctx, W, H, time, player, state, transformFx, form, FORMS, rand, clamp;

  function roundRect(x, y, w, h, r){
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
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

  /* ---------------- Bosse ----------------
     Eigene Zeichnungen im Dragon-Ball-Stil: Freezer (weiss/
     lila, langer Schwanz), Cell (gruenes Insektenwesen mit
     Kopf-Krone) und Majin Buu (rosa, dicker Bauch, Antenne).
     Alle schweben oben, laden vor dem Schuss eine leuchtende
     Kugel vor sich auf und blitzen bei einem Treffer weiss
     auf. Darueber Name und Lebensbalken. */

  function bossEyes(y, gap, color, angry){
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.ellipse(-gap, y, 4.6, 5.4, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(gap, y, 4.6, 5.4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(-gap, y + 1.4, 2.4, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(gap, y + 1.4, 2.4, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(20,10,30,.85)"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
    var lift = angry ? 3.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(-gap - 5.5, y - 6.5); ctx.lineTo(-gap + 4.5, y - 6.5 + lift); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(gap + 5.5, y - 6.5); ctx.lineTo(gap - 4.5, y - 6.5 + lift); ctx.stroke();
  }

  function drawFreezer(b){
    // langer Schwanz, schwingt hinter dem Koerper
    var sway = Math.sin(time * 0.05 + b.phase) * 7;
    ctx.strokeStyle = "#ddd6ee"; ctx.lineWidth = 8; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(9, 20);
    ctx.bezierCurveTo(38, 30, 46, 8 + sway, 34, -12 + sway);
    ctx.stroke();
    ctx.strokeStyle = "#8e4fd6"; ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(42, 16 + sway * 0.7);
    ctx.quadraticCurveTo(45, 2 + sway, 34, -12 + sway);
    ctx.stroke();
    // Beine: weiss, zusammen, spitze Fuesse nach unten
    ctx.fillStyle = "#e9e4f6";
    ctx.beginPath();
    ctx.moveTo(-13, 14); ctx.lineTo(-2, 14); ctx.lineTo(-4, 40); ctx.lineTo(-9, 50); ctx.lineTo(-13, 40);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(13, 14); ctx.lineTo(2, 14); ctx.lineTo(4, 40); ctx.lineTo(9, 50); ctx.lineTo(13, 40);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#8e4fd6"; // lila Schienbein-Panzer
    ctx.beginPath(); ctx.ellipse(-8, 33, 5, 8, 0.12, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(8, 33, 5, 8, -0.12, 0, 6.283); ctx.fill();
    // Arme nach vorne, Haende an der Lade-Kugel
    ctx.strokeStyle = "#e9e4f6"; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(-17, -6); ctx.lineTo(-13, 22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(17, -6); ctx.lineTo(13, 22); ctx.stroke();
    ctx.fillStyle = "#8e4fd6"; // Schulter-Panzer
    ctx.beginPath(); ctx.arc(-18, -8, 8.5, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(18, -8, 8.5, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#f2eefc"; // Haende
    ctx.beginPath(); ctx.arc(-11, 26, 5.4, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(11, 26, 5.4, 0, 6.283); ctx.fill();
    // Torso mit lila Brustpanzer
    var tg = ctx.createLinearGradient(0, -16, 0, 20);
    tg.addColorStop(0, "#f6f2fd"); tg.addColorStop(1, "#cfc4e8");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-16, -14); ctx.lineTo(16, -14); ctx.lineTo(11, 18); ctx.lineTo(-11, 18);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(110,80,160,.5)"; ctx.lineWidth = 1.4; ctx.stroke();
    var cg = ctx.createRadialGradient(-4, -10, 2, 0, -4, 17);
    cg.addColorStop(0, "#c99aff"); cg.addColorStop(1, "#7c3fd1");
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.ellipse(0, -4, 13.5, 11, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(70,40,120,.55)"; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-8, 10); ctx.lineTo(8, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-7, 14.5); ctx.lineTo(7, 14.5); ctx.stroke();
    // Kopf: langgezogen, lila Kuppel, rote Augen
    ctx.fillStyle = "#f2eefc";
    ctx.beginPath(); ctx.ellipse(0, -30, 14.5, 17, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(110,80,160,.5)"; ctx.lineWidth = 1.4; ctx.stroke();
    var dg = ctx.createRadialGradient(-4, -44, 2, 0, -38, 16);
    dg.addColorStop(0, "#d3aaff"); dg.addColorStop(1, "#7c3fd1");
    ctx.fillStyle = dg;
    ctx.beginPath(); ctx.ellipse(0, -40, 13, 10.5, 0, Math.PI, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, -40.5, 13, 3.6, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#8e4fd6"; // Seiten-Flossen
    ctx.beginPath(); ctx.moveTo(-13, -34); ctx.lineTo(-21, -28); ctx.lineTo(-13.5, -25); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(13, -34); ctx.lineTo(21, -28); ctx.lineTo(13.5, -25); ctx.closePath(); ctx.fill();
    bossEyes(-29, 6.4, "#d92b20", true);
    ctx.strokeStyle = "#5a3a7a"; ctx.lineWidth = 2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(1.5, -19.5, 4.6, Math.PI * 0.15, Math.PI * 0.75); ctx.stroke(); // fieses Grinsen
  }

  function drawCell(b){
    // Fluegel hinter dem Koerper
    var flap = Math.sin(time * 0.09 + b.phase) * 4;
    ctx.fillStyle = "rgba(38,84,44,.72)";
    ctx.beginPath(); ctx.ellipse(-30, -2 + flap * 0.4, 11, 30, 0.5, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(30, -2 - flap * 0.4, 11, 30, -0.5, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(20,50,26,.8)"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(-30, -2 + flap * 0.4, 11, 30, 0.5, 0, 6.283); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(30, -2 - flap * 0.4, 11, 30, -0.5, 0, 6.283); ctx.stroke();
    // Beine dunkelgruen mit Flecken
    ctx.fillStyle = "#2e6b34";
    ctx.beginPath();
    ctx.moveTo(-14, 14); ctx.lineTo(-3, 14); ctx.lineTo(-5, 42); ctx.lineTo(-13, 48); ctx.lineTo(-14, 40);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, 14); ctx.lineTo(3, 14); ctx.lineTo(5, 42); ctx.lineTo(13, 48); ctx.lineTo(14, 40);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#173d1e";
    [[-9, 24], [-7, 34], [9, 24], [7, 34]].forEach(function(s){
      ctx.beginPath(); ctx.arc(s[0], s[1], 2.6, 0, 6.283); ctx.fill();
    });
    // Arme gruen, helle Haende an der Lade-Kugel
    ctx.strokeStyle = "#357a3c"; ctx.lineWidth = 9.5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(-13, 22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(18, -6); ctx.lineTo(13, 22); ctx.stroke();
    ctx.fillStyle = "#1e4d26"; // Schulter-Panzer
    ctx.beginPath(); ctx.arc(-19, -8, 9, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(19, -8, 9, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#cfe8b8";
    ctx.beginPath(); ctx.arc(-11, 26, 5.6, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(11, 26, 5.6, 0, 6.283); ctx.fill();
    // Torso gruen mit schwarzer Brustplatte und Flecken
    var tg = ctx.createLinearGradient(0, -16, 0, 20);
    tg.addColorStop(0, "#4da355"); tg.addColorStop(1, "#2e6b34");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-17, -14); ctx.lineTo(17, -14); ctx.lineTo(12, 18); ctx.lineTo(-12, 18);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(15,45,20,.6)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = "#14261a";
    ctx.beginPath(); ctx.ellipse(0, -5, 13, 10.5, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#e8762d"; // oranger Kern in der Brust
    ctx.beginPath(); ctx.arc(0, -5, 4.2, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#173d1e";
    [[-13, 8], [13, 8], [-9, 15], [9, 15]].forEach(function(s){
      ctx.beginPath(); ctx.arc(s[0], s[1], 2.4, 0, 6.283); ctx.fill();
    });
    // Kopf mit Krone: zwei hohe Hoerner, helles Gesicht
    ctx.fillStyle = "#2e6b34";
    ctx.beginPath();
    ctx.moveTo(-15, -26); ctx.lineTo(-19, -56); ctx.lineTo(-6, -40); ctx.lineTo(-4, -30);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(15, -26); ctx.lineTo(19, -56); ctx.lineTo(6, -40); ctx.lineTo(4, -30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#173d1e";
    ctx.beginPath(); ctx.arc(-14.5, -42, 2.6, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(14.5, -42, 2.6, 0, 6.283); ctx.fill();
    var fg = ctx.createRadialGradient(-4, -36, 2, 0, -29, 16);
    fg.addColorStop(0, "#e4f2cc"); fg.addColorStop(1, "#b9d69a");
    ctx.fillStyle = fg;
    ctx.beginPath(); ctx.ellipse(0, -29, 13.5, 15.5, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(60,90,40,.55)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = "#2e6b34"; // Stirn-Platte
    ctx.beginPath(); ctx.ellipse(0, -40, 11, 6, 0, Math.PI, 6.283); ctx.fill();
    bossEyes(-29, 6.2, "#e85d1f", true);
    ctx.strokeStyle = "#3d5a26"; ctx.lineWidth = 2; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(0, -19, 5, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
  }

  function drawBuu(b){
    var bounce = Math.sin(time * 0.07 + b.phase) * 1.6;
    // weisse Pluderhose und schwarze Schuhe mit Goldrand
    ctx.fillStyle = "#f4f1ea";
    ctx.beginPath();
    ctx.moveTo(-17, 16); ctx.lineTo(-2, 16); ctx.lineTo(-4, 42); ctx.lineTo(-16, 42);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(17, 16); ctx.lineTo(2, 16); ctx.lineTo(4, 42); ctx.lineTo(16, 42);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(150,140,120,.6)"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-16, 38); ctx.lineTo(-4, 38); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(16, 38); ctx.lineTo(4, 38); ctx.stroke();
    ctx.fillStyle = "#26222e";
    ctx.beginPath(); ctx.ellipse(-11, 47, 9, 5.4, 0, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.ellipse(11, 47, 9, 5.4, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#e8c268";
    ctx.fillRect(-19, 42.5, 16, 3);
    ctx.fillRect(3, 42.5, 16, 3);
    // dicke rosa Arme, Haende an der Lade-Kugel
    ctx.strokeStyle = "#f49ac1"; ctx.lineWidth = 12; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(-21, -4); ctx.lineTo(-14, 22); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(21, -4); ctx.lineTo(14, 22); ctx.stroke();
    ctx.fillStyle = "#f7b1cd";
    ctx.beginPath(); ctx.arc(-11, 26, 6.4, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(11, 26, 6.4, 0, 6.283); ctx.fill();
    // dicker Bauch mit schwarzer Weste und Goldrand
    var bg2 = ctx.createRadialGradient(-6, -6, 4, 0, 2, 27);
    bg2.addColorStop(0, "#ffc2da"); bg2.addColorStop(1, "#ef83ae");
    ctx.fillStyle = bg2;
    ctx.beginPath(); ctx.ellipse(0, 2 + bounce * 0.4, 23, 21, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "#2b2733"; // Weste links/rechts offen
    ctx.beginPath();
    ctx.moveTo(-23, -8); ctx.quadraticCurveTo(-14, -16, -7, -13);
    ctx.quadraticCurveTo(-12, 2, -10, 16); ctx.quadraticCurveTo(-19, 14, -23, 4);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(23, -8); ctx.quadraticCurveTo(14, -16, 7, -13);
    ctx.quadraticCurveTo(12, 2, 10, 16); ctx.quadraticCurveTo(19, 14, 23, 4);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#e8c268"; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-7, -13); ctx.quadraticCurveTo(-12, 2, -10, 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -13); ctx.quadraticCurveTo(12, 2, 10, 16); ctx.stroke();
    ctx.fillStyle = "#e8c268"; // Guertel-Schnalle
    ctx.beginPath(); ctx.arc(0, 19, 5, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "#b8912f"; ctx.lineWidth = 1.4; ctx.stroke();
    // Kopf: rosa, Antenne, breites Grinsen
    ctx.strokeStyle = "#f49ac1"; ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, -42);
    ctx.bezierCurveTo(2, -56, 14, -58, 17, -48 + bounce);
    ctx.stroke();
    ctx.fillStyle = "#f7b1cd";
    ctx.beginPath(); ctx.arc(17, -47 + bounce, 5, 0, 6.283); ctx.fill();
    var hg = ctx.createRadialGradient(-5, -38, 3, 0, -29, 19);
    hg.addColorStop(0, "#ffc9de"); hg.addColorStop(1, "#f08fb6");
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.ellipse(0, -29, 16.5, 15, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = "rgba(180,90,125,.5)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = "#e87ba6"; // Ohr-Loecher
    ctx.beginPath(); ctx.arc(-15.5, -27, 3, 0, 6.283); ctx.fill();
    ctx.beginPath(); ctx.arc(15.5, -27, 3, 0, 6.283); ctx.fill();
    bossEyes(-32, 6.6, "#26222e", false);
    // breites Grinsen mit Zaehnen
    ctx.fillStyle = "#7a2b3d";
    ctx.beginPath(); ctx.ellipse(0, -20, 8.5, 5, 0, 0, Math.PI); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.fillRect(-7.6, -20.6, 15.2, 3.4);
    ctx.strokeStyle = "rgba(122,43,61,.7)"; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-2.6, -20.6); ctx.lineTo(-2.6, -17.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(2.6, -20.6); ctx.lineTo(2.6, -17.2); ctx.stroke();
  }

  function drawBoss(b){
    if (!b) return;
    ctx.save();
    var wob = b.wobble > 0 ? Math.sin(time * 1.4) * 4 * b.wobble : 0;
    ctx.translate(b.x + wob, b.y);
    // dunkle Aura in der Boss-Farbe
    var flicker = 1 + Math.sin(time * 0.55 + b.phase) * 0.06;
    var glow = ctx.createRadialGradient(0, 0, 8, 0, 0, 86 * flicker);
    glow.addColorStop(0, "rgba(" + b.rgb + ",.38)");
    glow.addColorStop(0.6, "rgba(" + b.rgb + ",.15)");
    glow.addColorStop(1, "rgba(" + b.rgb + ",0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.ellipse(0, 0, 62 * flicker, 80 * flicker, 0, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(" + b.rgb + ",.16)";
    ctx.beginPath();
    var steps = 24;
    for (var i = 0; i <= steps; i++) {
      var a = (i / steps) * Math.PI * 2;
      var spike = 1 + 0.18 * Math.sin(a * 8 - time * 0.9 + b.phase);
      var px = Math.cos(a) * 44 * spike;
      var py = Math.sin(a) * 58 * spike;
      if (py < 0) py *= 1.18;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();

    if (b.kind === "freezer") drawFreezer(b);
    else if (b.kind === "cell") drawCell(b);
    else drawBuu(b);

    // Lade-Kugel vor den Haenden: waechst kurz vor dem Schuss
    if (b.charge > 0) {
      var cr = 5 + b.charge * 11 + Math.sin(time * 1.3) * 1.4;
      var cglow = ctx.createRadialGradient(0, 28, 1, 0, 28, cr * 2.6);
      cglow.addColorStop(0, "rgba(255,255,255,.9)");
      cglow.addColorStop(0.4, b.ball);
      cglow.addColorStop(1, "rgba(" + b.rgb + ",0)");
      ctx.fillStyle = cglow;
      ctx.beginPath(); ctx.arc(0, 28, cr * 2.6, 0, 6.283); ctx.fill();
      ctx.fillStyle = b.ball;
      ctx.beginPath(); ctx.arc(0, 28, cr, 0, 6.283); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.95)";
      ctx.beginPath(); ctx.arc(0, 28, cr * 0.42, 0, 6.283); ctx.fill();
    }
    // Treffer-Blitz
    if (b.flash > 0) {
      ctx.fillStyle = "rgba(255,255,255," + (b.flash * 0.5).toFixed(3) + ")";
      ctx.beginPath(); ctx.ellipse(0, -2, 34, 52, 0, 0, 6.283); ctx.fill();
    }
    ctx.restore();

    // Name und Lebensbalken ueber dem Boss
    var barW = 118, barH = 10;
    var barX = clamp(b.x - barW / 2, 8, Math.max(8, W - barW - 8));
    var barY = Math.max(76, b.y - 84);
    ctx.save();
    ctx.font = "800 14px ui-rounded, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,.55)";
    ctx.fillText(b.name.toUpperCase(), barX + barW / 2 + 1, barY - 6 + 1);
    ctx.fillStyle = "#fff";
    ctx.fillText(b.name.toUpperCase(), barX + barW / 2, barY - 6);
    ctx.fillStyle = "rgba(8,14,30,.78)";
    roundRect(barX - 2, barY - 2, barW + 4, barH + 4, 7); ctx.fill();
    ctx.strokeStyle = "rgba(" + b.rgb + ",.9)"; ctx.lineWidth = 1.6;
    roundRect(barX - 2, barY - 2, barW + 4, barH + 4, 7); ctx.stroke();
    var frac = clamp(b.hp / b.maxHp, 0, 1);
    if (frac > 0) {
      var lg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      lg.addColorStop(0, "#ff5040");
      lg.addColorStop(0.55, "#ff9a2e");
      lg.addColorStop(1, "#ffd94d");
      ctx.fillStyle = lg;
      roundRect(barX, barY, Math.max(barH, barW * frac), barH, 5); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.4)";
      roundRect(barX + 2, barY + 1.6, Math.max(4, barW * frac - 4), 3, 1.5); ctx.fill();
    }
    // Treffer-Marken: ein Strich pro Leben
    ctx.strokeStyle = "rgba(8,14,30,.65)"; ctx.lineWidth = 1.4;
    for (var m = 1; m < b.maxHp; m++) {
      var mx = barX + (barW / b.maxHp) * m;
      ctx.beginPath(); ctx.moveTo(mx, barY + 1); ctx.lineTo(mx, barY + barH - 1); ctx.stroke();
    }
    ctx.restore();
  }

  /* Energie-Kugel des Bosses: leuchtende Kugel mit Schweif
     nach oben, in der Farbe des Bosses. */
  function drawBossShot(s){
    var pulse = 1 + Math.sin(time * 0.9 + s.phase) * 0.13;
    var R = s.r * pulse;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = "rgba(" + s.rgb + ",.35)";
    ctx.beginPath();
    ctx.ellipse(0, -R * 1.25, R * 0.52, R * 1.55, 0, 0, 6.283);
    ctx.fill();
    var glow = ctx.createRadialGradient(0, 0, 2, 0, 0, R * 3);
    glow.addColorStop(0, "rgba(" + s.rgb + ",.55)");
    glow.addColorStop(1, "rgba(" + s.rgb + ",0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, R * 3, 0, 6.283); ctx.fill();
    var g = ctx.createRadialGradient(-R * 0.3, -R * 0.35, 1, 0, 0, R);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.45, s.color);
    g.addColorStop(1, "rgba(" + s.rgb + ",1)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.283); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.95)";
    ctx.beginPath(); ctx.arc(0, 0, R * 0.38, 0, 6.283); ctx.fill();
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

  function draw(env: DrawEnv){
    ctx = env.ctx; W = env.W; H = env.H; time = env.time; player = env.player;
    state = env.state; transformFx = env.transformFx;
    form = env.form; FORMS = env.FORMS; rand = env.rand; clamp = env.clamp;
    var shake = env.shake, platforms = env.platforms, stars = env.stars,
        items = env.items, enemies = env.enemies, shots = env.shots,
        particles = env.particles, boss = env.boss, bossShots = env.bossShots;
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
    env.drawBackground();
    var i;
    for (i = 0; i < platforms.length; i++) drawPlatform(platforms[i]);
    for (i = 0; i < stars.length; i++) if (!stars[i].taken) drawCollectible(stars[i]);
    for (i = 0; i < items.length; i++) if (!items[i].taken) drawItem(items[i]);
    for (i = 0; i < enemies.length; i++) drawEnemy(enemies[i]);
    drawBoss(boss);
    drawAura();
    drawMount();
    drawPlayer();
    for (i = 0; i < shots.length; i++) drawShot(shots[i]);
    for (i = 0; i < bossShots.length; i++) drawBossShot(bossShots[i]);
    for (i = 0; i < particles.length; i++) {
      var pt = particles[i];
      ctx.globalAlpha = Math.max(0, pt.life);
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  return { draw: draw };
}
