'use strict';
// Procedurella sprites: fiender, föremål, vapen i förstaperson och statusansiktet.

const SPR = 128;

function finalizeSprite(c, emissive) {
  const d = c.getContext('2d').getImageData(0, 0, SPR, SPR);
  const u = new Uint32Array(d.data.buffer);
  for (let i = 0; i < u.length; i++) u[i] = (u[i] >>> 24) >= 128 ? ((u[i] | 0xff000000) >>> 0) : 0;
  if (emissive) for (const e of emissive) markEmissive(u, SPR, e[0], e[1], e[2], e[3], e[4]);
  // första och sista täckande rad per kolumn, så renderaren slipper loopa över tomma pixlar
  const top = new Int16Array(SPR).fill(-1), bot = new Int16Array(SPR).fill(-1);
  for (let x = 0; x < SPR; x++) for (let y = 0; y < SPR; y++) if ((u[y * SPR + x] >>> 24) >= 128) { if (top[x] < 0) top[x] = y; bot[x] = y; }
  u.top = top; u.bot = bot;
  return u;
}
function sprCanvas(fn) { const c = mkCanvas(SPR, SPR); const g = c.getContext('2d'); fn(g); return c; }
function ell(g, x, y, rx, ry, fill) { g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); }
function rrect(g, x, y, w, h, r, fill) { g.fillStyle = fill; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); }
function limb(g, x0, y0, x1, y1, w, col) { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
function shadeOverlay(g, light) {
  g.save(); g.globalCompositeOperation = 'source-atop';
  const gr = g.createLinearGradient(30, 0, 100, 0);
  gr.addColorStop(0, `rgba(255,235,210,${light})`); gr.addColorStop(0.45, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.38)');
  g.fillStyle = gr; g.fillRect(0, 0, SPR, SPR); g.restore();
}

const Spr = (() => {
  const S = {};

  // smittad hund: tovig gråbrun päls med kala fläckar, revben som syns, sargat öra, bleka ögon och blod kring nosen
  function dog(g, pose, f) {
    const bite = pose === 'bite';
    const ph = pose === 'walk' ? [0, 1, 0, -1][f] : 0;
    g.save();
    if (bite) g.translate(0, -8);
    const fur = '#5e5446', dark = '#221d18', pale = '#8a8070', skin = '#8e6e66';
    ell(g, 64, 82, 24, 14, dark);           // kropp bakom
    ell(g, 64, 76, 20, 7, '#3a332a');
    limb(g, 55, 86, 55, 118 - ph * 4, 7, fur); limb(g, 73, 86, 73, 118 + ph * 4, 7, fur);
    ell(g, 55, 120 - ph * 4, 5, 3, dark); ell(g, 73, 120 + ph * 4, 5, 3, dark);
    ell(g, 64, 85, 13, 13, pale);           // bröst
    // kala fläckar och revben
    ell(g, 59, 88, 5, 6, skin); ell(g, 70, 80, 3.5, 4, skin);
    g.strokeStyle = 'rgba(40,20,20,0.55)'; g.lineWidth = 1.2;
    for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(55, 82 + k * 4); g.quadraticCurveTo(64, 79 + k * 4, 73, 82 + k * 4); g.stroke(); }
    ell(g, 72, 92, 3, 4, 'rgba(90,10,10,0.85)');
    // trasigt halsband
    g.fillStyle = '#1a1210'; g.fillRect(52, 70, 15, 4); g.fillRect(70, 71, 6, 3);
    // öron: det högra sargat
    g.fillStyle = fur; g.beginPath(); g.moveTo(50, 34); g.lineTo(57, 50); g.lineTo(46, 52); g.fill();
    g.beginPath(); g.moveTo(76, 42); g.lineTo(80, 39); g.lineTo(73, 50); g.lineTo(82, 52); g.fill();
    ell(g, 64, 58, 13, 12, fur);
    ell(g, 64, 53, 10, 5, dark);
    ell(g, 70, 52, 3, 3, skin);
    ell(g, 64, 68, 7, 6.5, pale);
    ell(g, 64, 64, 3.5, 2.5, '#0a0a0a');
    // bleka, lysande ögon i mörka hålor
    ell(g, 58, 56, 3.2, 3, '#120c0a'); ell(g, 70, 56, 3.2, 3, '#120c0a');
    ell(g, 58, 56, 1.8, 1.8, '#e8f0c0'); ell(g, 70, 56, 1.8, 1.8, '#e8f0c0');
    // blod kring nosen
    ell(g, 61, 71, 4, 2.5, 'rgba(110,8,10,0.85)'); g.fillStyle = 'rgba(110,8,10,0.8)'; g.fillRect(66, 70, 2, 6);
    if (bite) {
      ell(g, 64, 73, 7.5, 5.5, '#3a0608');
      g.fillStyle = '#d8d0b0';
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(58.5 + i * 3.5, 69); g.lineTo(60 + i * 3.5, 72.5); g.lineTo(61.5 + i * 3.5, 69); g.fill(); }
      g.fillStyle = 'rgba(200,220,200,0.6)'; g.fillRect(60, 77, 1.5, 6); g.fillRect(67, 77, 1.5, 4); // dregel
    }
    shadeOverlay(g, 0.18);
    g.restore();
  }

  // ---------- Zombie ----------
  // civila kläder i trasor, gråblek hud, framåtlutad. Armarna sträcks fram när den går och slår.
  function zombie(g, o, pose, f) {
    const walk = pose === 'walk', bite = pose === 'aim' || pose === 'fire';
    const ph = walk ? [0, 1, 0, -1][f] : 0;
    g.save();
    if (o.wide) { g.translate(64, 124); g.scale(o.wide, 1); g.translate(-64, -124); }
    // lutning: framåt och åt sidan, mer när den släpar sig fram
    g.translate(64, 124); g.rotate((o.lean || 0.06) * (walk ? (ph >= 0 ? 1 : 0.6) : 1) + (pose === 'pain' ? -0.12 : 0)); g.translate(-64, -124);
    // ben: det ena släpar
    const lf = 57 + ph * 6, rf = 71 - ph * 3;
    limb(g, 59, 84, lf, 117, 11, o.pants);
    limb(g, 69, 84, rf + 3, 118, 11, o.pants);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(58, 100, 4, 6); // reva
    ell(g, lf - 1, 120, 7.5, 4, o.shoes); ell(g, rf + 4, 121, 7.5, 4, o.shoes);
    // överkropp
    g.fillStyle = o.top; g.beginPath();
    g.moveTo(45, 48); g.quadraticCurveTo(64, 41, 83, 48); g.lineTo(81, 70); g.lineTo(80, 88);
    // trasig fåll
    for (let x = 80; x > 47; x -= 5) g.lineTo(x - 2.5, 88 + ((x / 5) % 2 ? 4 : -1));
    g.lineTo(48, 88); g.lineTo(46, 70); g.closePath(); g.fill();
    if (o.jacket) { g.fillStyle = o.jacket; g.fillRect(45, 48, 10, 40); g.fillRect(73, 48, 10, 40); }
    if (o.stripe) { g.fillStyle = o.stripe; g.fillRect(46, 72, 36, 3); g.fillRect(46, 79, 36, 3); }
    // blod och smuts
    ell(g, 58, 60, 5, 7, 'rgba(70,6,6,0.75)'); ell(g, 70, 74, 6, 4, 'rgba(60,20,10,0.6)');
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(66, 52, 7, 3);
    // huvud: hänger åt sidan
    g.save(); g.translate(64, 40); g.rotate(o.tilt || 0.18);
    g.fillStyle = o.skin; g.fillRect(-4, -2, 9, 8);
    ell(g, 0, -11, 10, 12, o.skin);
    if (o.hair) { g.fillStyle = o.hair; g.beginPath(); g.ellipse(0, -16, 10.5, 8, 0, Math.PI, 0); g.fill(); g.fillRect(-10, -17, 4, 8); }
    if (o.cap) { g.fillStyle = o.cap; g.beginPath(); g.ellipse(0, -17, 11, 8, 0, Math.PI, 0); g.fill(); g.fillRect(-2, -18, 15, 3); }
    // ögonhålor och mun
    ell(g, -4, -11, 3.2, 2.6, '#1a1210'); ell(g, 4.5, -11, 3.2, 2.6, '#1a1210');
    ell(g, -4, -11, 1.1, 1, o.eyes); ell(g, 4.5, -11, 1.1, 1, o.eyes);
    ell(g, 0.5, -3, bite ? 4 : 3, bite ? 3.5 : 1.6, '#2a0c0a');
    g.fillStyle = 'rgba(90,20,20,0.6)'; g.fillRect(-1, -1, 3, 5);
    g.restore();
    // armar: fram mot betraktaren, högre och spretigare när den slår
    const reach = bite ? -10 : walk ? -2 + ph * 2 : 4;
    limb(g, 47, 51, 43, 62 + reach, 10, o.sleeve || o.top);
    limb(g, 81, 51, 85, 60 + reach - ph * 2, 10, o.sleeve || o.top);
    limb(g, 43, 62 + reach, bite ? 50 : 47, 66 + reach * 1.6, 8, o.skin);
    limb(g, 85, 60 + reach - ph * 2, bite ? 78 : 82, 64 + reach * 1.6 - ph * 2, 8, o.skin);
    ell(g, bite ? 51 : 48, 68 + reach * 1.6, 5, 4.5, o.skin); ell(g, bite ? 77 : 81, 66 + reach * 1.6 - ph * 2, 5, 4.5, o.skin);
    shadeOverlay(g, 0.22);
    if (pose === 'pain') { ell(g, 62, 58, 6, 5, 'rgba(110,0,0,0.95)'); ell(g, 68, 66, 3, 3, 'rgba(90,0,0,0.9)'); }
    if (o.spit) {
      // spottaren: svullen hals och grön galla över bröstet, en droppe som hänger från munnen
      ell(g, 64, 45, 9, 6, o.skin); ell(g, 64, 46, 7, 4, 'rgba(120,150,40,0.35)');
      ell(g, 62, 56, 7, 9, 'rgba(110,160,30,0.55)'); ell(g, 70, 70, 4, 6, 'rgba(100,150,30,0.5)');
      if (bite) { ell(g, 66, 40, 4, 3, '#b4e040'); limb(g, 66, 42, 67, 49, 2.5, '#9ad030'); }
      else limb(g, 65, 39, 66, 46, 2, 'rgba(150,200,40,0.85)');
    }
    g.restore();
  }
  function zombieSet(o) {
    const set = {}, mk = (pose, fr) => sprCanvas(g => zombie(g, o, pose, fr));
    const standC = mk('stand', 0);
    set.stand = finalizeSprite(standC);
    set.walk = [0, 1, 2, 3].map(fr => finalizeSprite(mk('walk', fr)));
    set.aim = finalizeSprite(mk('aim', 0)); set.fire = finalizeSprite(mk('fire', 0));
    set.pain = finalizeSprite(mk('pain', 0));
    const fall = fallFrames(standC, true);
    set.die = fall.slice(0, 3); set.dead = fall[3];
    return set;
  }

  function fallFrames(stand, blood) {
    const out = [];
    const angs = [0.45, 0.95, 1.35, 1.57];
    angs.forEach((a, i) => {
      const c = sprCanvas(g => {
        if (i >= 1) {
          const s = 0.4 + i * 0.25;
          ell(g, 52, 122, 26 * s, 6 * s, 'rgba(95,0,0,0.9)');
          ell(g, 40, 121, 14 * s, 4 * s, 'rgba(120,8,8,0.9)');
        }
        g.save(); g.translate(98, 124); g.rotate(-a);
        if (i === 3) g.scale(1, 0.85);
        g.drawImage(stand, -64, -124); g.restore();
        if (blood && i >= 2) { ell(g, 50, 116, 5, 3, 'rgba(150,0,0,0.9)'); }
      });
      out.push(finalizeSprite(c));
    });
    return out;
  }

  function dogSet() {
    const set = {}, mk = (pose, f) => sprCanvas(g => dog(g, pose, f));
    const standC = mk('stand', 0);
    set.stand = finalizeSprite(standC);
    set.walk = [0, 1, 2, 3].map(f => finalizeSprite(mk('walk', f)));
    set.aim = finalizeSprite(mk('bite', 0)); set.fire = set.aim;
    set.pain = finalizeSprite(mk('stand', 0));
    const fall = fallFrames(standC, true);
    set.die = fall.slice(0, 3); set.dead = fall[3];
    return set;
  }

  // ---------- Statiska föremål ----------
  const statics = {
    L: g => { // gatlykta
      g.fillStyle = '#121214'; g.fillRect(61, 34, 6, 88); rrect(g, 55, 112, 18, 12, 2, '#151517');
      g.fillRect(58, 30, 12, 5);
      g.fillStyle = '#18181a'; g.beginPath(); g.moveTo(50, 10); g.lineTo(78, 10); g.lineTo(64, 2); g.fill();
      const lg = g.createLinearGradient(0, 10, 0, 30); lg.addColorStop(0, '#fff2c0'); lg.addColorStop(1, '#ffb040');
      g.fillStyle = lg; g.beginPath(); g.moveTo(52, 10); g.lineTo(76, 10); g.lineTo(71, 30); g.lineTo(57, 30); g.fill();
      g.fillStyle = '#18181a'; g.fillRect(63, 10, 2, 20); g.fillRect(52, 18, 24, 1.5);
    },
    H: g => { // hänglampa
      g.strokeStyle = '#1a1a1a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 12); g.stroke();
      g.fillStyle = '#20201e'; g.beginPath(); g.moveTo(52, 12); g.lineTo(76, 12); g.lineTo(64, 6); g.fill();
      const lg = g.createRadialGradient(64, 20, 1, 64, 20, 11); lg.addColorStop(0, '#fffbe0'); lg.addColorStop(1, '#ffb850');
      g.fillStyle = lg; g.beginPath(); g.moveTo(54, 12); g.lineTo(74, 12); g.lineTo(70, 28); g.lineTo(58, 28); g.fill();
    },
    W: g => { // brunn på torget
      rrect(g, 8, 104, 112, 20, 3, '#8a8478'); rrect(g, 14, 96, 100, 10, 3, '#9a9488');
      rrect(g, 40, 40, 48, 58, 4, '#a49a88');
      g.fillStyle = '#8a7e6a'; g.fillRect(40, 60, 48, 4); g.fillRect(40, 84, 48, 4);
      g.fillStyle = '#6a6250'; g.beginPath(); g.ellipse(64, 40, 28, 14, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#a49a88'; g.fillRect(36, 38, 56, 5);
      rrect(g, 60, 14, 8, 14, 2, '#7a7262'); ell(g, 64, 12, 6, 5, '#8a8270');
      g.fillStyle = '#3a3a3e'; g.fillRect(58, 70, 12, 10); g.fillStyle = '#6a7a8a'; g.fillRect(62, 78, 4, 14);
      g.fillStyle = 'rgba(230,235,245,0.8)'; g.fillRect(14, 95, 100, 2); g.fillRect(36, 36, 56, 2); g.fillRect(8, 103, 112, 2);
      shadeOverlay(g, 0.15);
    },
    T: g => { // julgran i planteringslåda
      rrect(g, 38, 100, 52, 24, 2, '#5a3a22'); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(38, 100, 52, 3);
      g.fillStyle = '#4a2e1a'; g.fillRect(61, 90, 6, 12);
      const lv = [[64, 6, 14, 34], [64, 24, 22, 56], [64, 44, 30, 80], [64, 64, 36, 96]];
      for (const [x, y, w, b] of lv) { g.fillStyle = '#163a22'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, b); g.lineTo(x - w, b); g.fill(); g.fillStyle = '#1e4a2c'; g.beginPath(); g.moveTo(x, y); g.lineTo(x - w, b); g.lineTo(x - w * 0.3, b); g.fill(); }
      const r = makeRng(5);
      for (let i = 0; i < 26; i++) { const y = 20 + r() * 74, w = (y - 6) * 0.38; ell(g, 64 + (r() - 0.5) * 2 * w, y, 1.8, 1.8, i % 3 ? '#fff0b0' : '#ffd060'); }
    },
    O: g => { // soptunna
      rrect(g, 40, 58, 48, 64, 4, '#2a5a34'); rrect(g, 36, 52, 56, 10, 3, '#224a2c');
      g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(44, 64, 4, 54);
      g.fillStyle = '#e8e8e0'; g.fillRect(54, 74, 20, 8); g.fillStyle = '#2a5a34'; g.fillRect(56, 76, 16, 4);
      ell(g, 48, 122, 6, 3, '#111'); ell(g, 80, 122, 6, 3, '#111');
      shadeOverlay(g, 0.12);
    },
    F: g => { // cykel
      g.strokeStyle = '#151515'; g.lineWidth = 3;
      g.beginPath(); g.arc(36, 104, 18, 0, 7); g.stroke(); g.beginPath(); g.arc(92, 104, 18, 0, 7); g.stroke();
      g.strokeStyle = '#8a1a1a'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(36, 104); g.lineTo(56, 80); g.lineTo(84, 80); g.lineTo(92, 104); g.moveTo(56, 80); g.lineTo(64, 104); g.lineTo(84, 80); g.moveTo(64, 104); g.lineTo(36, 104); g.stroke();
      g.strokeStyle = '#222'; g.beginPath(); g.moveTo(56, 80); g.lineTo(52, 70); g.moveTo(84, 80); g.lineTo(86, 66); g.lineTo(94, 64); g.stroke();
      rrect(g, 46, 66, 14, 4, 2, '#111');
      g.strokeStyle = 'rgba(230,235,245,0.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(46, 66); g.lineTo(60, 66); g.stroke();
    },
    K: g => { // cafébord med stolar
      g.fillStyle = '#1a1a1a'; g.fillRect(62, 82, 4, 40); g.fillRect(52, 120, 24, 3);
      ell(g, 64, 80, 22, 5, '#2a2a2c'); ell(g, 64, 79, 22, 4, '#3a3a3e');
      for (const x of [22, 106]) {
        g.fillStyle = '#5a3a22'; g.fillRect(x - 10, 92, 20, 4); g.fillRect(x - 10, 68, 3, 26); g.fillRect(x + 7, 68, 3, 26);
        g.fillStyle = '#1a1a1a'; g.fillRect(x - 9, 96, 2, 26); g.fillRect(x + 7, 96, 2, 26);
      }
      ell(g, 64, 77, 22, 2, 'rgba(230,235,245,0.8)');
    },
    J: g => { // pelare
      const gr = g.createLinearGradient(40, 0, 88, 0); gr.addColorStop(0, '#9a9286'); gr.addColorStop(0.4, '#7e766a'); gr.addColorStop(1, '#4a443c');
      g.fillStyle = gr; g.fillRect(44, 0, 40, 128); g.fillRect(38, 0, 52, 8); g.fillRect(38, 116, 52, 12);
      g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 24; y < 116; y += 24) g.fillRect(44, y, 40, 2);
    },
    I: g => { // parkbänk
      for (let i = 0; i < 3; i++) rrect(g, 14, 84 + i * 6, 100, 4, 1, '#6a4428');
      for (let i = 0; i < 2; i++) rrect(g, 14, 66 + i * 7, 100, 4, 1, '#5a3a22');
      g.fillStyle = '#1a1a1a'; g.fillRect(20, 64, 4, 60); g.fillRect(104, 64, 4, 60);
      g.fillStyle = 'rgba(230,235,245,0.85)'; g.fillRect(14, 83, 100, 2);
    },
    U: g => { // trälådor
      const box = (x, y, s) => { rrect(g, x, y, s, s, 1, '#8a6436'); g.strokeStyle = '#5a3e1e'; g.lineWidth = 3; g.strokeRect(x + 2, y + 2, s - 4, s - 4); g.beginPath(); g.moveTo(x + 3, y + 3); g.lineTo(x + s - 3, y + s - 3); g.stroke(); };
      box(18, 76, 46); box(64, 82, 40); box(36, 36, 40);
      shadeOverlay(g, 0.15);
    },
    A: g => { // trappa mellan våningarna i en dubbeldäckare: trappsteg, ledstång och skylt
      for (let i = 0; i < 6; i++) {
        const y = 118 - i * 15, x0 = 28 + i * 2, x1 = 100 - i * 2;
        g.fillStyle = '#3a3c40'; g.fillRect(x0, y - 15, x1 - x0, 15);
        g.fillStyle = '#6a6e74'; g.fillRect(x0, y - 15, x1 - x0, 3);
        g.fillStyle = '#d8b030'; g.fillRect(x0, y - 15, x1 - x0, 1.5);
      }
      limb(g, 22, 120, 34, 28, 3, '#9aa0a8'); limb(g, 106, 120, 94, 28, 3, '#9aa0a8');
      rrect(g, 46, 6, 36, 20, 3, '#1c5a8a');
      g.strokeStyle = '#f0f0f0'; g.lineWidth = 2.5; g.beginPath();
      g.moveTo(52, 22); g.lineTo(58, 22); g.lineTo(58, 17); g.lineTo(64, 17); g.lineTo(64, 12); g.lineTo(70, 12); g.lineTo(70, 9); g.stroke();
      g.beginPath(); g.moveTo(72, 22); g.lineTo(76, 14); g.lineTo(80, 22); g.stroke();
      shadeOverlay(g, 0.12);
    },
    t: g => { // stege i ett schakt i gruvan: mörkt hål, trästege och en gruvlampa
      ell(g, 64, 118, 40, 8, 'rgba(0,0,0,0.85)');
      g.fillStyle = '#0c0a08'; g.fillRect(30, 10, 68, 112);
      limb(g, 44, 126, 50, 6, 6, '#7a5634'); limb(g, 84, 126, 78, 6, 6, '#7a5634');
      for (let i = 0; i < 9; i++) { const y = 118 - i * 13, k = i / 9; limb(g, 45 + k * 5, y, 83 - k * 5, y, 4, '#8a6640'); }
      g.fillStyle = '#2a2420'; g.fillRect(96, 30, 4, 10); ell(g, 98, 44, 6, 6, '#ffcf70');
      shadeOverlay(g, 0.1);
    },
    5: g => { // kyrkbänk i trä, sedd framifrån: ryggstöd och gavlar
      rrect(g, 6, 70, 116, 12, 2, '#6a4628'); rrect(g, 6, 84, 116, 8, 1, '#5a3a20');
      g.fillStyle = 'rgba(255,220,170,0.14)'; g.fillRect(6, 70, 116, 2);
      for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(10 + i * 30, 73, 26, 1); }
      rrect(g, 2, 60, 10, 64, 3, '#5a3a20'); rrect(g, 116, 60, 10, 64, 3, '#5a3a20');
      ell(g, 7, 60, 5, 4, '#6a4628'); ell(g, 121, 60, 5, 4, '#6a4628');
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(12, 92, 104, 4);
      g.fillStyle = '#3a2614'; g.fillRect(16, 96, 4, 28); g.fillRect(108, 96, 4, 28);
      shadeOverlay(g, 0.08);
    },
    6: g => { // altare: vit duk, två ljus och ett enkelt kors
      rrect(g, 14, 72, 100, 52, 2, '#8a7a62'); g.fillStyle = '#ece6d8'; g.fillRect(10, 64, 108, 12);
      g.fillStyle = '#ece6d8'; g.fillRect(10, 76, 14, 30); g.fillRect(104, 76, 14, 30);
      g.fillStyle = '#b8902e'; g.fillRect(12, 76, 104, 3);
      g.fillStyle = '#c8a040'; g.fillRect(62, 28, 4, 36); g.fillRect(52, 38, 24, 4);
      for (const x of [30, 98]) { g.fillStyle = '#c8a040'; g.fillRect(x - 4, 60, 8, 4); g.fillStyle = '#f4efe2'; g.fillRect(x - 2, 40, 4, 20); ell(g, x, 36, 2.5, 4.5, '#ffd070'); ell(g, x, 37, 1.2, 2.5, '#fff8e0'); }
      shadeOverlay(g, 0.1);
    },
    7: g => { // ljuskrona i mässing med levande ljus
      g.strokeStyle = '#6a5428'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 18); g.stroke();
      ell(g, 64, 22, 5, 5, '#b8902e'); g.fillStyle = '#a07a24'; g.fillRect(62, 18, 4, 14);
      g.strokeStyle = '#b8902e'; g.lineWidth = 2;
      for (const s of [-1, 1]) for (const r of [14, 28]) { g.beginPath(); g.moveTo(64, 30); g.quadraticCurveTo(64 + s * r * 0.6, 40, 64 + s * r, 30); g.stroke(); }
      for (const x of [36, 50, 64, 78, 92]) { g.fillStyle = '#f4efe2'; g.fillRect(x - 1.5, 20, 3, 9); ell(g, x, 17, 1.8, 3.2, '#ffd070'); ell(g, x, 18, 0.9, 1.6, '#fff8e0'); }
      ell(g, 64, 34, 3, 3, '#b8902e');
    },
    Q: g => { // flygblad och fläck
      ell(g, 64, 118, 34, 7, 'rgba(40,10,8,0.75)');
      const r = makeRng(9);
      for (let i = 0; i < 7; i++) { g.save(); g.translate(30 + r() * 70, 112 + r() * 10); g.rotate((r() - 0.5) * 1.2); g.fillStyle = '#e8e4d8'; g.fillRect(-6, -3, 12, 6); g.fillStyle = '#a01010'; g.fillRect(-4, -2, 8, 1.5); g.restore(); }
    },
  };
  const pickups = {
    f: g => { // kanelbulle
      ell(g, 64, 116, 16, 7, '#8a5020'); ell(g, 64, 113, 14, 6, '#b87838');
      g.strokeStyle = '#5a2e10'; g.lineWidth = 2; g.beginPath(); for (let a = 0; a < 12; a += 0.3) g.lineTo(64 + Math.cos(a) * a * 1.1, 113 + Math.sin(a) * a * 0.45); g.stroke();
      g.fillStyle = '#fff'; for (let i = 0; i < 9; i++) g.fillRect(56 + (i * 37 % 16), 110 + (i * 13 % 6), 1.5, 1.5);
      ell(g, 64, 121, 22, 3, '#d8d0c0');
    },
    x: g => { // förbandslåda (grön, inte röda korset)
      rrect(g, 44, 96, 40, 26, 3, '#e8ece6'); g.fillStyle = '#1a8a44'; g.fillRect(44, 96, 40, 5);
      g.fillStyle = '#1a8a44'; g.fillRect(60, 103, 8, 16); g.fillRect(56, 107, 16, 8);
      shadeOverlay(g, 0.12);
    },
    c: g => { // magasin
      g.save(); g.translate(60, 112); g.rotate(-0.35);
      rrect(g, -6, -16, 13, 28, 2, '#1c1c1e'); g.fillStyle = '#3a3a3e'; g.fillRect(-6, -16, 13, 3);
      g.fillStyle = '#c09040'; g.fillRect(-4, -20, 9, 4); g.restore();
      g.save(); g.translate(74, 114); g.rotate(0.2); rrect(g, -5, -12, 11, 24, 2, '#222226'); g.restore();
    },
    w: g => { // automatkarbin
      g.save(); g.translate(64, 112); g.rotate(-0.1);
      rrect(g, -40, -4, 80, 8, 2, '#22261e'); rrect(g, -44, -6, 18, 14, 3, '#1a1c18'); rrect(g, 0, 3, 8, 12, 1, '#16181a');
      rrect(g, -8, -10, 14, 6, 2, '#101010'); g.fillStyle = '#ff3030'; g.fillRect(-2, -9, 2, 2);
      g.fillStyle = '#101010'; g.fillRect(38, -2, 12, 3); g.restore();
    },
    k: g => { // kulspruta
      g.save(); g.translate(64, 110); g.rotate(-0.08);
      rrect(g, -44, -6, 88, 11, 2, '#26261e'); rrect(g, -50, -8, 18, 16, 3, '#1c1c18'); rrect(g, -6, 5, 18, 14, 2, '#3a3a2a');
      g.fillStyle = '#101010'; g.fillRect(44, -2, 14, 4); g.fillStyle = '#333'; g.fillRect(20, 5, 2, 10); g.fillRect(26, 5, 2, 10);
      g.restore();
    },
    e: g => { // konservburk
      rrect(g, 54, 100, 20, 22, 2, '#a8a8a0'); g.fillStyle = '#b8401c'; g.fillRect(54, 104, 20, 14);
      g.fillStyle = '#f0e0b0'; g.fillRect(58, 108, 12, 6); ell(g, 64, 100, 10, 2.5, '#c8c8c0');
    },
    u: g => { // ficklampa
      g.save(); g.translate(64, 114); g.rotate(-0.3);
      rrect(g, -18, -5, 28, 10, 3, '#2a2a2e'); rrect(g, 8, -8, 12, 16, 2, '#3a3a40');
      ell(g, 20, 0, 2.5, 7, '#fff4c0'); g.fillStyle = '#c0a040'; g.fillRect(-6, -5, 4, 10);
      g.restore();
    },
    l: g => { // nödradio med vev
      rrect(g, 42, 94, 44, 28, 4, '#c05018'); rrect(g, 46, 98, 22, 20, 2, '#2a2a2a');
      g.fillStyle = '#555'; for (let y = 100; y < 116; y += 3) g.fillRect(48, y, 18, 1.5);
      ell(g, 77, 104, 5, 5, '#e8e8e8'); ell(g, 77, 104, 2, 2, '#333'); g.fillStyle = '#d8d8d8'; g.fillRect(84, 78, 2, 18);
      g.fillStyle = '#ffd040'; g.fillRect(72, 114, 10, 3);
    },
    s: g => { // karta över säkra platser
      g.save(); g.translate(64, 112); g.rotate(-0.12);
      g.fillStyle = '#e8e0c8'; g.fillRect(-22, -12, 44, 22);
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(-8, -12, 2, 22); g.fillRect(7, -12, 2, 22);
      g.strokeStyle = '#3a70b0'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-20, 4); g.quadraticCurveTo(-4, -8, 18, 0); g.stroke();
      g.strokeStyle = '#555'; g.beginPath(); g.moveTo(-18, -8); g.lineTo(16, 8); g.stroke();
      g.strokeStyle = '#c02020'; g.lineWidth = 2; g.beginPath(); g.moveTo(9, -6); g.lineTo(15, 0); g.moveTo(15, -6); g.lineTo(9, 0); g.stroke();
      g.restore();
    },
    j: g => { // extra liv: guldmedalj med stjärna
      g.fillStyle = '#2050a0'; g.beginPath(); g.moveTo(56, 86); g.lineTo(72, 86); g.lineTo(68, 100); g.lineTo(60, 100); g.fill();
      ell(g, 64, 108, 13, 13, '#d8a830'); ell(g, 64, 108, 10, 10, '#f0c848');
      g.fillStyle = '#a07818'; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 3.5 : 8; g.lineTo(64 + Math.cos(a) * r, 108 + Math.sin(a) * r); }
      g.fill();
    },
    '3': g => { rrect(g, 50, 104, 28, 18, 3, '#c01c24'); g.fillStyle = '#f0e8e0'; g.fillRect(54, 108, 10, 3); g.fillStyle = '#e8c040'; g.fillRect(66, 108, 8, 7); },
    '4': g => { rrect(g, 50, 104, 28, 18, 3, '#1c50c0'); g.fillStyle = '#f0e8e0'; g.fillRect(54, 108, 10, 3); g.fillStyle = '#e8c040'; g.fillRect(66, 108, 8, 7); },
  };

  // ---------- Förstapersonsvapen (320x200 logiska pixlar) ----------
  const WV_W = 320, WV_H = 200;
  // Tydlighet: ljusa sandfärgade handskar och blå ärmar mot mörka vapen, ljusa kanter (rim light) och svart kontur.
  const GLOVE = '#9a8260', GLOVE_D = '#6e5a40', SLEEVE = '#2c3e62', SLEEVE_L = '#41598a';
  function glove(g, x, y, rx, ry, rot) {
    g.save(); g.translate(x, y); g.rotate(rot || 0);
    ell(g, 0, 0, rx + 2, ry + 2, 'rgba(0,0,0,0.75)');
    const gr = g.createLinearGradient(-rx, -ry, rx, ry); gr.addColorStop(0, '#c0a67e'); gr.addColorStop(0.5, GLOVE); gr.addColorStop(1, GLOVE_D);
    ell(g, 0, 0, rx, ry, gr);
    g.strokeStyle = 'rgba(60,45,30,0.6)'; g.lineWidth = 2;
    for (let i = -1; i <= 1; i++) { g.beginPath(); g.moveTo(-rx * 0.6, i * ry * 0.35); g.quadraticCurveTo(0, i * ry * 0.35 + 4, rx * 0.6, i * ry * 0.35); g.stroke(); }
    g.restore();
  }
  function sleeve(g, pts) {
    g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath();
    const gr = g.createLinearGradient(pts[0], pts[1], pts[4], pts[5]); gr.addColorStop(0, SLEEVE_L); gr.addColorStop(1, SLEEVE);
    g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 2; g.stroke();
  }
  // fylld polygon med gradient och svart kontur
  function poly(g, pts, c0, c1, gx0, gy0, gx1, gy1) {
    g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath();
    if (c1) { const gr = g.createLinearGradient(gx0, gy0, gx1, gy1); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; } else g.fillStyle = c0;
    g.fill(); g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
  }
  function rim(g, x0, y0, x1, y1, a) { g.strokeStyle = `rgba(200,215,235,${a || 0.55})`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  function flash(g, x, y, s) {
    const fg = g.createRadialGradient(x, y, 1, x, y, 44 * s);
    fg.addColorStop(0, 'rgba(255,255,240,1)'); fg.addColorStop(0.25, 'rgba(255,230,120,0.95)'); fg.addColorStop(0.6, 'rgba(255,140,30,0.55)'); fg.addColorStop(1, 'rgba(255,90,0,0)');
    g.fillStyle = fg; g.beginPath();
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = (i % 2 ? 13 : 44) * s; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8); }
    g.closePath(); g.fill();
  }
  function wcanvas(fn) { const c = mkCanvas(WV_W, WV_H); fn(c.getContext('2d')); return c; }

  function knife(stage) {
    const p = [[0, 0, 0], [-40, -40, -0.5], [-60, -70, -0.7], [-30, -30, -0.4]][stage];
    return { base: wcanvas(g => {
      g.save(); g.translate(232 + p[0], 192 + p[1]); g.rotate(-0.6 + p[2]);
      sleeve(g, [-32, 12, 32, 12, 42, 90, -42, 90]);
      poly(g, [-9, -30, 9, -30, 8, -100, -2, -122, -9, -104], '#e8ecf0', '#7a828c', -9, 0, 9, 0);
      g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(-7, -100, 2, 68);
      rim(g, 8, -32, 7, -100, 0.9);
      poly(g, [-16, -34, 16, -34, 16, -27, -16, -27], '#4a4c50');
      poly(g, [-9, -27, 9, -27, 10, 10, -10, 10], '#2a2a2c', '#151517', -9, 0, 9, 0);
      glove(g, 0, -4, 22, 17);
      g.restore();
    }), flash: null };
  }
  function pistol(stage) {
    const rec = [0, 12, 5][stage], slide = stage === 1 ? 7 : 0;
    const base = wcanvas(g => {
      g.save(); g.translate(0, rec * 0.7);
      sleeve(g, [60, 200, 108, 150, 150, 170, 130, 200]); sleeve(g, [280, 200, 226, 150, 190, 172, 214, 200]);
      // stomme och grepp
      poly(g, [150, 140, 192, 140, 202, 200, 144, 200], '#3a3d42', '#1c1e22', 150, 140, 200, 200);
      poly(g, [186, 140, 192, 140, 194, 160, 180, 166, 182, 150], '#2a2c30');
      g.save(); g.translate(0, slide);
      // slide: ovansida, högersida och baksida i perspektiv
      poly(g, [147, 116, 189, 116, 179, 66, 161, 66], '#8a929c', '#3e434a', 0, 66, 0, 116);
      poly(g, [189, 116, 197, 142, 186, 74, 179, 66], '#4a5058', '#262a30', 180, 0, 197, 0);
      poly(g, [147, 116, 189, 116, 197, 142, 151, 142], '#30343a', '#1c1f24', 0, 116, 0, 142);
      for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(190 + i * 1.3, 118 + i * 4, 4, 2); }
      rim(g, 161, 67, 147, 116, 0.8); rim(g, 147, 116, 189, 116, 0.7);
      // sikten med vita prickar
      poly(g, [158, 116, 166, 116, 166, 108, 158, 108], '#111'); poly(g, [174, 116, 182, 116, 182, 108, 174, 108], '#111');
      ell(g, 162, 112, 2.2, 2.2, '#f4f4f0'); ell(g, 178, 112, 2.2, 2.2, '#f4f4f0');
      poly(g, [167, 66, 173, 66, 172, 58, 168, 58], '#111'); ell(g, 170, 61, 1.8, 1.8, '#f4f4f0');
      g.restore();
      // händer
      glove(g, 138, 170, 30, 24, 0.5); glove(g, 204, 176, 30, 25, -0.4);
      ell(g, 172, 150, 11, 7, GLOVE); rim(g, 162, 147, 180, 145, 0.4);
      g.restore();
    });
    return { base, flash: stage === 1 ? wcanvas(g => flash(g, 170, 54 + 12 * 0.7, 1)) : null };
  }
  function rifle(stage) {
    const rec = [0, 11, 4][stage];
    const base = wcanvas(g => {
      g.save(); g.translate(0, rec);
      sleeve(g, [320, 120, 262, 142, 238, 210, 320, 210]);
      sleeve(g, [84, 210, 118, 150, 168, 160, 162, 210]);
      // pipa och flamdämpare
      poly(g, [173, 92, 185, 92, 184, 62, 174, 62], '#3a3e44', '#1e2024', 173, 0, 185, 0);
      poly(g, [172, 66, 186, 66, 186, 56, 172, 56], '#18191c');
      // handskydd med skenor
      poly(g, [146, 156, 222, 156, 192, 90, 166, 90], '#5a6068', '#2a2e34', 0, 90, 0, 156);
      for (let i = 0; i < 6; i++) { const t = i / 6, y = 96 + t * 56, hw = 13 + t * 24; g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(179 - hw, y, hw * 2, 2.5); g.fillStyle = 'rgba(220,230,240,0.25)'; g.fillRect(179 - hw, y - 1.5, hw * 2, 1.5); }
      rim(g, 166, 91, 146, 156, 0.8);
      // låda och kolv
      poly(g, [138, 200, 236, 200, 222, 156, 146, 156], '#3c4046', '#1e2024', 0, 156, 0, 200);
      rim(g, 146, 157, 222, 157, 0.6);
      // magasin
      poly(g, [210, 170, 240, 168, 256, 200, 222, 200], '#2a2c2e', '#141516', 210, 0, 256, 0);
      // rödpunktsikte
      poly(g, [156, 156, 204, 156, 200, 118, 160, 118], '#26282c', '#141518', 0, 118, 0, 156);
      ell(g, 180, 133, 14, 11, '#0e1418'); ell(g, 180, 133, 12, 9, 'rgba(90,150,190,0.45)');
      ell(g, 176, 130, 4, 2.5, 'rgba(255,255,255,0.35)'); ell(g, 180, 133, 2.4, 2.4, '#ff2a2a');
      rim(g, 160, 119, 200, 119, 0.6);
      glove(g, 150, 150, 24, 17, 0.6); glove(g, 266, 186, 30, 24, -0.3);
      g.restore();
    });
    return { base, flash: stage === 1 ? wcanvas(g => flash(g, 179, 54 + 11, 1.1)) : null };
  }
  function lmg(stage) {
    const rec = [0, 9, 6][stage];
    const base = wcanvas(g => {
      g.save(); g.translate(0, rec);
      sleeve(g, [320, 110, 256, 134, 232, 210, 320, 210]);
      sleeve(g, [70, 210, 108, 146, 160, 156, 154, 210]);
      poly(g, [172, 90, 186, 90, 185, 56, 173, 56], '#3a3e44', '#1e2024', 172, 0, 186, 0);
      poly(g, [170, 60, 188, 60, 188, 48, 170, 48], '#18191c');
      // bärhandtag och ventilerad mantel
      poly(g, [140, 160, 226, 160, 196, 88, 162, 88], '#4e5248', '#262822', 0, 88, 0, 160);
      for (let i = 0; i < 7; i++) { const t = i / 7, y = 96 + t * 58; ell(g, 179 - 6 - t * 10, y, 3 + t * 2, 2 + t, 'rgba(0,0,0,0.55)'); ell(g, 179 + 6 + t * 10, y, 3 + t * 2, 2 + t, 'rgba(0,0,0,0.55)'); }
      rim(g, 162, 89, 140, 160, 0.8);
      poly(g, [132, 200, 240, 200, 226, 160, 140, 160], '#3a3c36', '#1a1b18', 0, 160, 0, 200);
      rim(g, 140, 161, 226, 161, 0.6);
      // lucka och sikte
      poly(g, [156, 160, 206, 160, 202, 132, 160, 132], '#2c2e2a');
      poly(g, [174, 132, 186, 132, 184, 120, 176, 120], '#141414'); ell(g, 180, 126, 2, 2, '#f4f4f0');
      // sandfärgad lådmagasin och patronband
      poly(g, [86, 166, 140, 162, 146, 200, 92, 200], '#8c7a52', '#5e4e30', 86, 0, 146, 0);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(90, 174, 52, 3);
      for (let i = 0; i < 6; i++) poly(g, [136 + i * 3, 150 + i * 2, 146 + i * 3, 150 + i * 2, 146 + i * 3, 155 + i * 2, 136 + i * 3, 155 + i * 2], '#e0b050', '#9a7020', 0, 150, 0, 156);
      glove(g, 150, 152, 24, 17, 0.6); glove(g, 272, 184, 30, 24, -0.3);
      g.restore();
    });
    return { base, flash: stage ? wcanvas(g => flash(g, 179 + (stage === 2 ? 3 : -3), 46 + rec, stage === 1 ? 1.25 : 1)) : null };
  }

  // ---------- Statusansikte ----------
  // Ritas direkt varje bildruta. tier 0 (frisk) .. 6 (nästan död), look -1/0/1.
  S.drawFace = (g, x, y, w, h, tier, look, grin, dead) => {
    g.save(); g.translate(x, y); g.scale(w / 100, h / 110);
    const bg = g.createLinearGradient(0, 0, 0, 110); bg.addColorStop(0, '#1a2a3a'); bg.addColorStop(1, '#0a121a');
    g.fillStyle = bg; g.fillRect(0, 0, 100, 110);
    const skin = dead ? '#8a8a80' : ['#d8a07a', '#d49a76', '#cc9070', '#c0846a', '#b47a64', '#a87060', '#9a665a'][tier];
    // hals och krage
    g.fillStyle = '#1c2a22'; g.beginPath(); g.moveTo(10, 110); g.lineTo(22, 92); g.lineTo(78, 92); g.lineTo(90, 110); g.fill();
    g.fillStyle = skin; g.fillRect(38, 80, 24, 16);
    // huvud
    ell(g, 50, 56, 28, 34, skin);
    // hjälm
    g.fillStyle = '#2e3a30'; g.beginPath(); g.ellipse(50, 40, 32, 26, 0, Math.PI, 0); g.fill(); g.fillRect(18, 36, 64, 8);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.beginPath(); g.ellipse(42, 24, 14, 6, -0.3, 0, 7); g.fill();
    rrect(g, 30, 30, 40, 9, 4, '#121614'); g.fillStyle = 'rgba(100,180,220,0.35)'; g.fillRect(34, 32, 12, 3); g.fillRect(54, 32, 12, 3);
    // headset
    rrect(g, 14, 46, 9, 20, 3, '#111'); rrect(g, 77, 46, 9, 20, 3, '#111');
    g.strokeStyle = '#111'; g.lineWidth = 2; g.beginPath(); g.moveTo(80, 64); g.quadraticCurveTo(74, 82, 60, 80); g.stroke();
    // ögon
    const ex = look * 3;
    if (dead) {
      g.strokeStyle = '#2a1a1a'; g.lineWidth = 2.5;
      for (const cx of [38, 62]) { g.beginPath(); g.moveTo(cx - 5, 51); g.lineTo(cx + 5, 59); g.moveTo(cx + 5, 51); g.lineTo(cx - 5, 59); g.stroke(); }
    } else {
      for (const cx of [38, 62]) { ell(g, cx, 55, 7, 4.5, '#f4f0e8'); ell(g, cx + ex, 55, 3, 3.4, '#3a5a7a'); ell(g, cx + ex, 55, 1.4, 1.6, '#000'); }
      g.strokeStyle = '#4a3020'; g.lineWidth = 2.4;
      const frown = tier > 3 ? 2 : 0;
      g.beginPath(); g.moveTo(31, 48 - frown); g.lineTo(45, 48 + frown); g.moveTo(55, 48 + frown); g.lineTo(69, 48 - frown); g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.beginPath(); g.moveTo(50, 56); g.lineTo(46, 70); g.lineTo(52, 70); g.fill();
    // mun
    g.strokeStyle = '#6a3028'; g.lineWidth = 2.5; g.beginPath();
    if (grin && !dead) { g.moveTo(38, 76); g.quadraticCurveTo(50, 86, 62, 76); g.stroke(); g.fillStyle = '#f4f0e8'; g.fillRect(42, 77, 16, 3); }
    else if (tier >= 4 || dead) { g.moveTo(40, 80); g.quadraticCurveTo(50, 74, 60, 80); g.stroke(); }
    else { g.moveTo(40, 78); g.lineTo(60, 78); g.stroke(); }
    // skador
    const r = makeRng(17);
    const wounds = dead ? 7 : tier;
    for (let i = 0; i < wounds; i++) {
      const wx = 26 + r() * 48, wy = 44 + r() * 40;
      g.fillStyle = 'rgba(140,10,10,0.85)'; g.beginPath(); g.ellipse(wx, wy, 3 + r() * 3, 2 + r() * 2, r() * 3, 0, 7); g.fill();
      g.fillRect(wx - 1, wy, 2, 6 + r() * 10);
      if (i % 2) { g.fillStyle = 'rgba(80,40,90,0.35)'; g.beginPath(); g.arc(wx + 6, wy - 4, 5, 0, 7); g.fill(); }
    }
    g.restore();
  };

  S.init = () => {
    // smittade: vanlig (stickad tröja), tung (bruksarbetare i overall), snabb (tunn jacka) och jätten på Slottsbacken
    S.enemy = {
      g: zombieSet({ top: '#5a5248', sleeve: '#544c42', pants: '#2c3446', shoes: '#1a1816', skin: '#9aa28e', hair: '#2a2420', eyes: '#d8d0a0', tilt: 0.22, lean: 0.07, stripe: '#6e2a24' }),
      m: zombieSet({ top: '#2c3a52', sleeve: '#2c3a52', pants: '#2c3a52', shoes: '#141210', skin: '#8e977f', cap: '#9a7a20', eyes: '#e0d890', tilt: 0.08, lean: 0.04, wide: 1.25, jacket: '#c06a1a' }),
      o: zombieSet({ top: '#3a2a2a', sleeve: '#2e2222', pants: '#1e1e22', shoes: '#101010', skin: '#a7ad9a', hair: '#6a5a40', eyes: '#f0e8b0', tilt: 0.3, lean: 0.16 }),
      Z: zombieSet({ top: '#4a4038', sleeve: '#3e352e', pants: '#2a2622', shoes: '#0e0c0a', skin: '#86907a', eyes: '#ff9060', tilt: 0.05, lean: 0.03, wide: 1.55, jacket: '#26201c' }),
      d: dogSet(),
      // spottaren: uppsvälld, gröngul hy, spottar galla på avstånd
      p: zombieSet({ top: '#4e5a3a', sleeve: '#46512f', pants: '#3a3226', shoes: '#16140f', skin: '#a8b07e', eyes: '#e8f070', tilt: 0.12, lean: 0.05, wide: 1.12, spit: true }),
    };
    // klumpen av galla som spottaren kastar: lyser svagt
    S.spit = finalizeSprite(sprCanvas(g => {
      ell(g, 64, 62, 9, 8, 'rgba(120,180,30,0.5)'); ell(g, 64, 62, 6, 5.5, '#a6e030'); ell(g, 62, 60, 2.5, 2, '#eaffa0');
      ell(g, 71, 64, 2.5, 2, '#8ac020'); ell(g, 56, 65, 2, 1.6, '#8ac020');
    }), [[52, 52, 76, 72, 40]]);
    S.statics = {};
    for (const k in statics) S.statics[k] = finalizeSprite(sprCanvas(statics[k]), k === 'L' ? [[50, 8, 78, 31, 120]] : k === 'H' ? [[52, 10, 76, 29, 120]] : k === 't' ? [[91, 37, 105, 51, 120]] : k === '6' ? [[26, 30, 102, 42, 150]] : k === '7' ? [[33, 12, 95, 22, 150]] : k === 'T' ? [[20, 10, 108, 100, 200]] : null);
    S.pickups = {};
    for (const k in pickups) S.pickups[k] = finalizeSprite(sprCanvas(pickups[k]), k === 'l' ? [[72, 114, 82, 117, 60]] : k === 'u' ? [[79, 99, 88, 117, 80]] : null);
    S.weapons = [
      [0, 1, 2, 3].map(knife),
      [0, 1, 2].map(pistol),
      [0, 1, 2].map(rifle),
      [0, 1, 2].map(lmg),
    ];
    S.WV_W = WV_W; S.WV_H = WV_H;
    // HUD-ikoner för vapen
    S.weaponIcon = [0, 1, 2, 3].map(i => { const f = S.weapons[i][0].base; return f; });
  };
  return S;
})();
