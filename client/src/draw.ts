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
  drawBackground: () => void;
}

export function createRenderer(): { draw: (env: DrawEnv) => void } {
  var ctx, H, time, player, state, transformFx, form, FORMS, rand, clamp;
  // Small reusable raster sprites avoid rebuilding gradients on every frame.
  var platformSprites = new Map(), shotSprites = new Map();
  function sprite(w, h, ox, oy, paint){
    var canvas = document.createElement("canvas");
    canvas.width = w * 2; canvas.height = h * 2;
    var old = ctx;
    ctx = canvas.getContext("2d");
    ctx.setTransform(2, 0, 0, 2, ox * 2, oy * 2);
    paint();
    ctx = old;
    return canvas;
  }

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
    var platformType = p.type === "moving" ? "moving" : p.type === "breaking" ? "breaking" : "normal";
    var tile = platformSprites.get(platformType);
    if (!tile) {
      tile = sprite(86, 25, 3, 2, function(){
        var top = platformType === "moving" ? "#7db9ec" : platformType === "breaking" ? "#d09a68" : "#8fd79a";
        var bottom = platformType === "moving" ? "#3d7fc4" : platformType === "breaking" ? "#9a6438" : "#4da35e";
        var edge = platformType === "moving" ? "#2c639e" : platformType === "breaking" ? "#7a4e2a" : "#38794a";
        ctx.fillStyle = "rgba(0,0,0,.28)";
        roundRect(2, 5, 80, 14, 7); ctx.fill();
        var g = ctx.createLinearGradient(0, 0, 0, 14);
        g.addColorStop(0, top); g.addColorStop(1, bottom);
        ctx.fillStyle = g; roundRect(0, 0, 80, 14, 7); ctx.fill();
        ctx.strokeStyle = edge; ctx.lineWidth = 1.4;
        roundRect(.7, .7, 78.6, 12.6, 6.5); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,.35)";
        roundRect(5, 2.2, 70, 3.4, 2); ctx.fill();
      });
      platformSprites.set(platformType, tile);
    }
    ctx.drawImage(tile, -3 * p.w / 80, -2, 86 * p.w / 80, 25);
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
    var f = FORMS[s.form], orb = shotSprites.get(s.form);
    if (!orb) {
      orb = sprite(68, 72, 34, 34, function(){
        ctx.fillStyle = "rgba(" + (f.aura2Rgb || f.rgb) + ",.35)";
        ctx.beginPath(); ctx.ellipse(0, 12.5, 5.2, 15.5, 0, 0, 6.283); ctx.fill();
        var glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 31);
        glow.addColorStop(0, "rgba(" + f.rgb + ",.55)");
        glow.addColorStop(1, "rgba(" + f.rgb + ",0)");
        ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, 31, 0, 6.283); ctx.fill();
        var g = ctx.createRadialGradient(-3, -3.5, 1, 0, 0, 10);
        g.addColorStop(0, "#ffffff"); g.addColorStop(.45, "rgba(" + (f.auraLightRgb || f.rgb) + ",1)");
        g.addColorStop(1, f.color);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.283); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,.95)";
        ctx.beginPath(); ctx.arc(0, 0, 3.8, 0, 6.283); ctx.fill();
      });
      shotSprites.set(s.form, orb);
    }
    var scale = s.r * (1 + Math.sin(time * .9 + s.phase) * .13) / 10;
    ctx.drawImage(orb, s.x - 34 * scale, s.y - 34 * scale, 68 * scale, 72 * scale);
  }

  function draw(env: DrawEnv){
    ctx = env.ctx; H = env.H; time = env.time; player = env.player;
    state = env.state; transformFx = env.transformFx;
    form = env.form; FORMS = env.FORMS; rand = env.rand; clamp = env.clamp;
    var shake = env.shake, platforms = env.platforms, stars = env.stars,
        items = env.items, enemies = env.enemies, shots = env.shots,
        particles = env.particles;
    ctx.save();
    if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
    env.drawBackground();
    var i;
    for (i = 0; i < platforms.length; i++) if (platforms[i].y > -60 && platforms[i].y < H + 60) drawPlatform(platforms[i]);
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

  return { draw: draw };
}
