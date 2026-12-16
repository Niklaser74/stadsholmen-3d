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
// Fiktiv symbol för terrorcellen "Järnkorpen": en stiliserad korp. Ingen verklig symbol.
function raven(g, x, y, s, col) {
  g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = col; g.beginPath();
  g.moveTo(-10, -2); g.quadraticCurveTo(-4, -6, 0, -2); g.quadraticCurveTo(4, -6, 10, -2);
  g.quadraticCurveTo(4, -1, 2, 2); g.lineTo(1, 6); g.lineTo(-1, 6); g.lineTo(-2, 2); g.quadraticCurveTo(-4, -1, -10, -2);
  g.fill(); g.beginPath(); g.arc(0, -3.5, 1.8, 0, 7); g.fill(); g.restore();
}

const Spr = (() => {
  const S = {};

  // ---------- Människofigur ----------
  function human(g, o, pose, f) {
    const walk = pose === 'walk';
    const ph = walk ? [0, 1, 0, -1][f] : 0;
    const aim = pose === 'aim' || pose === 'fire';
    g.save();
    if (o.wide) { g.translate(64, 124); g.scale(o.wide, 1); g.translate(-64, -124); }
    if (pose === 'pain') { g.translate(64, 124); g.rotate(-0.08); g.translate(-61, -124); }
    // ben
    const lf = 56 + ph * 7, rf = 72 - ph * 7;
    limb(g, 58, 84, lf, 117 - (ph > 0 ? 3 : 0), 12, o.pants);
    limb(g, 70, 84, rf, 117 - (ph < 0 ? 3 : 0), 12, o.pants);
    ell(g, lf - 1, 120 - (ph > 0 ? 3 : 0), 8, 4.5, o.boots);
    ell(g, rf + 1, 120 - (ph < 0 ? 3 : 0), 8, 4.5, o.boots);
    // rock / överkropp
    g.fillStyle = o.coat; g.beginPath();
    const hem = o.longcoat ? 106 : 88;
    g.moveTo(43, 46); g.quadraticCurveTo(64, 38, 85, 46); g.lineTo(83, 70); g.lineTo(o.longcoat ? 86 : 81, hem);
    g.lineTo(o.longcoat ? 42 : 47, hem); g.lineTo(45, 70); g.closePath(); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(63, 48, 2, hem - 50);
    if (o.vest) {
      rrect(g, 49, 50, 30, 30, 4, o.vest);
      for (let i = 0; i < 3; i++) rrect(g, 51 + i * 9, 66, 8, 11, 2, 'rgba(0,0,0,0.35)');
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(49, 50, 30, 3);
    }
    if (o.plate) {
      rrect(g, 47, 49, 34, 32, 6, o.plate);
      raven(g, 64, 63, 1.15, '#b01818');
    }
    g.fillStyle = o.belt || '#151515'; g.fillRect(46, 84, 36, 4);
    // huvud
    g.fillStyle = o.mask; g.fillRect(59, 36, 10, 9);
    ell(g, 64, 29, 10, 12, o.mask);
    if (o.helmet) {
      g.fillStyle = o.helmet; g.beginPath(); g.ellipse(64, 25, 12, 10, 0, Math.PI, 0); g.fill(); g.fillRect(52, 24, 24, 4);
      rrect(g, 55, 26, 18, 7, 3, '#0c0c0e'); g.fillStyle = 'rgba(120,160,200,0.5)'; g.fillRect(57, 27, 6, 2);
    } else {
      g.fillStyle = o.skin; g.fillRect(56, 26, 16, 6);
      g.fillStyle = '#101010'; g.fillRect(58.5, 27.5, 3, 3); g.fillRect(66.5, 27.5, 3, 3);
      if (pose === 'fire') { g.fillStyle = 'rgba(255,200,120,0.35)'; g.fillRect(55, 20, 18, 22); }
    }
    // armar och vapen
    const sleeve = o.coat;
    if (!aim) {
      limb(g, 46, 50, 47, 70 + ph * 2, 10, sleeve);
      limb(g, 82, 50, 81, 68 - ph * 2, 10, sleeve);
      limb(g, 47, 70 + ph * 2, 58, 77, 9, sleeve);
      limb(g, 81, 68 - ph * 2, 71, 73, 9, sleeve);
      ell(g, 59, 77, 4, 4, o.gloves); ell(g, 71, 73, 4, 4, o.gloves);
      if (o.gun === 'pistol') { rrect(g, 66, 74, 6, 12, 1, '#1a1a1c'); g.fillStyle = '#2c2c30'; g.fillRect(66, 74, 6, 3); }
      else {
        g.save(); g.translate(64, 74); g.rotate(-0.42);
        const L = o.gun === 'mg' ? 64 : 54;
        rrect(g, -L / 2, -4, L, 8, 2, '#1c1c1e'); g.fillStyle = '#2e2e32'; g.fillRect(-L / 2, -4, L, 2);
        rrect(g, -6, 3, 7, o.gun === 'mg' ? 14 : 11, 1, '#121214');
        if (o.gun === 'mg') rrect(g, -18, 3, 14, 12, 2, '#3a3a2a');
        g.fillStyle = '#121214'; g.fillRect(L / 2 - 2, -2, 8, 3);
        g.restore();
      }
      if (o.armband) { g.save(); g.translate(46, 58); g.fillStyle = '#b01818'; g.fillRect(-6, -3, 12, 6); raven(g, 0, 0, 0.35, '#111'); g.restore(); }
    } else {
      // armar framåt mot betraktaren
      limb(g, 46, 50, 54, 60, 10, sleeve); limb(g, 82, 50, 74, 60, 10, sleeve);
      limb(g, 54, 60, 61, 60, 9, sleeve); limb(g, 74, 60, 67, 60, 9, sleeve);
      if (o.gun === 'pistol') {
        rrect(g, 57, 52, 14, 14, 3, '#1a1a1c'); ell(g, 64, 57, 2.6, 2.6, '#000');
      } else {
        rrect(g, 72, 46, 10, 30, 3, '#1a1a1c'); // kolv vid axeln
        rrect(g, o.gun === 'mg' ? 52 : 55, 48, o.gun === 'mg' ? 24 : 18, o.gun === 'mg' ? 20 : 16, 3, '#1c1c1e');
        if (o.gun === 'mg') rrect(g, 52, 66, 14, 10, 2, '#3a3a2a');
        ell(g, 64, 55, 3.4, 3.4, '#000');
      }
      ell(g, 60, 62, 4, 4, o.gloves); ell(g, 68, 62, 4, 4, o.gloves);
      if (o.armband) { g.fillStyle = '#b01818'; g.fillRect(44, 52, 10, 5); }
    }
    shadeOverlay(g, 0.22);
    if (pose === 'fire') {
      const fg = g.createRadialGradient(64, 55, 1, 64, 55, 18);
      fg.addColorStop(0, 'rgba(255,255,240,1)'); fg.addColorStop(0.3, 'rgba(255,220,90,0.95)'); fg.addColorStop(0.7, 'rgba(255,120,20,0.6)'); fg.addColorStop(1, 'rgba(255,80,0,0)');
      g.fillStyle = fg; g.beginPath();
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, rr = i % 2 ? 7 : 18; g.lineTo(64 + Math.cos(a) * rr, 55 + Math.sin(a) * rr); }
      g.closePath(); g.fill();
    }
    if (pose === 'pain') {
      ell(g, 60, 60, 5, 4, 'rgba(160,0,0,0.9)'); ell(g, 67, 66, 3, 3, 'rgba(140,0,0,0.85)');
    }
    g.restore();
  }

  function dog(g, pose, f) {
    const bite = pose === 'bite';
    const ph = pose === 'walk' ? [0, 1, 0, -1][f] : 0;
    g.save();
    if (bite) g.translate(0, -8);
    const fur = '#7a5a3a', dark = '#2a2018', tan = '#b08050';
    ell(g, 64, 82, 24, 15, dark);           // kropp bakom
    ell(g, 64, 76, 20, 8, '#3a2c20');
    limb(g, 55, 86, 55, 118 - ph * 4, 8, fur); limb(g, 73, 86, 73, 118 + ph * 4, 8, fur);
    ell(g, 55, 120 - ph * 4, 5, 3, dark); ell(g, 73, 120 + ph * 4, 5, 3, dark);
    ell(g, 64, 84, 14, 14, tan);            // bröst
    g.fillStyle = '#111'; g.fillRect(52, 70, 24, 4); // halsband
    g.fillStyle = '#888'; for (let i = 0; i < 4; i++) g.fillRect(54 + i * 6, 71, 2, 2);
    g.fillStyle = fur; g.beginPath(); g.moveTo(50, 34); g.lineTo(57, 50); g.lineTo(46, 52); g.fill();
    g.beginPath(); g.moveTo(78, 34); g.lineTo(71, 50); g.lineTo(82, 52); g.fill();
    ell(g, 64, 58, 13, 12, fur);
    ell(g, 64, 53, 10, 6, dark);
    ell(g, 64, 68, 7, 6.5, tan);
    ell(g, 64, 64, 3.5, 2.5, '#0a0a0a');
    ell(g, 58, 56, 2.4, 2.4, '#ffb030'); ell(g, 70, 56, 2.4, 2.4, '#ffb030');
    if (bite) {
      ell(g, 64, 73, 7, 5, '#5a0a10');
      g.fillStyle = '#f4f0e0';
      for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(58.5 + i * 3.5, 69); g.lineTo(60 + i * 3.5, 72); g.lineTo(61.5 + i * 3.5, 69); g.fill(); }
    }
    shadeOverlay(g, 0.18);
    g.restore();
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

  function enemySet(o, isDog) {
    const set = {};
    const mk = (pose, f) => sprCanvas(g => isDog ? dog(g, pose, f) : human(g, o, pose, f));
    const standC = mk('stand', 0);
    set.stand = finalizeSprite(standC);
    set.walk = [0, 1, 2, 3].map(f => finalizeSprite(mk('walk', f)));
    set.aim = finalizeSprite(mk(isDog ? 'bite' : 'aim', 0));
    set.fire = isDog ? set.aim : finalizeSprite(mk('fire', 0), [[44, 36, 84, 74, 170]]);
    set.pain = finalizeSprite(isDog ? mk('stand', 0) : mk('pain', 0));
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
    e: g => { // USB-minne
      rrect(g, 56, 108, 18, 8, 2, '#2050a0'); g.fillStyle = '#c0c4c8'; g.fillRect(50, 110, 6, 4);
      g.fillStyle = '#80b0ff'; g.fillRect(70, 110, 2, 2);
    },
    u: g => { // hårddisk
      rrect(g, 46, 100, 36, 22, 3, '#2a2c30'); rrect(g, 48, 102, 32, 18, 2, '#3a3e44');
      g.fillStyle = '#40ff80'; g.fillRect(74, 116, 3, 2); g.fillStyle = '#88909a'; g.fillRect(52, 106, 18, 2);
    },
    l: g => { // laptop
      g.fillStyle = '#2a2c30'; g.beginPath(); g.moveTo(40, 122); g.lineTo(88, 122); g.lineTo(82, 112); g.lineTo(46, 112); g.fill();
      rrect(g, 46, 84, 36, 28, 2, '#1a1c20');
      const sg = g.createLinearGradient(0, 86, 0, 110); sg.addColorStop(0, '#5ab0ff'); sg.addColorStop(1, '#2060c0');
      g.fillStyle = sg; g.fillRect(48, 86, 32, 24);
      g.fillStyle = '#e0f0ff'; for (let i = 0; i < 5; i++) g.fillRect(51, 89 + i * 4, 10 + (i * 7 % 14), 1.5);
    },
    s: g => { // pärm med bevis
      rrect(g, 46, 92, 34, 30, 2, '#802020'); g.fillStyle = '#f0ece0'; g.fillRect(80, 94, 4, 26);
      g.fillStyle = '#f0ece0'; g.fillRect(52, 100, 22, 8); g.fillStyle = '#802020'; g.font = 'bold 6px sans-serif'; g.fillText('BEVIS', 53, 106.5);
      g.fillStyle = '#c0a040'; g.fillRect(46, 114, 34, 2);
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
  function glove(g, x, y, rx, ry, rot) { g.save(); g.translate(x, y); g.rotate(rot || 0); ell(g, 0, 0, rx, ry, '#3a3e38'); ell(g, -rx * 0.3, -ry * 0.3, rx * 0.55, ry * 0.45, 'rgba(255,255,255,0.12)'); g.restore(); }
  function sleeve(g, pts) { g.fillStyle = '#34444e'; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fill(); }
  function flash(g, x, y, s) {
    const fg = g.createRadialGradient(x, y, 1, x, y, 40 * s);
    fg.addColorStop(0, 'rgba(255,255,240,1)'); fg.addColorStop(0.25, 'rgba(255,230,120,0.95)'); fg.addColorStop(0.6, 'rgba(255,140,30,0.55)'); fg.addColorStop(1, 'rgba(255,90,0,0)');
    g.fillStyle = fg; g.beginPath();
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = (i % 2 ? 12 : 40) * s; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8); }
    g.closePath(); g.fill();
  }
  function wcanvas(fn) { const c = mkCanvas(WV_W, WV_H); fn(c.getContext('2d')); return c; }

  function knife(stage) {
    const p = [[0, 0, 0], [-40, -40, -0.5], [-60, -70, -0.7], [-30, -30, -0.4]][stage];
    return { base: wcanvas(g => {
      g.save(); g.translate(230 + p[0], 190 + p[1]); g.rotate(-0.6 + p[2]);
      sleeve(g, [-30, 10, 30, 10, 40, 80, -40, 80]);
      const bg = g.createLinearGradient(-8, 0, 8, 0); bg.addColorStop(0, '#d8dce0'); bg.addColorStop(0.5, '#8a9098'); bg.addColorStop(1, '#5a6068');
      g.fillStyle = bg; g.beginPath(); g.moveTo(-7, -30); g.lineTo(7, -30); g.lineTo(6, -95); g.lineTo(-7, -110); g.closePath(); g.fill();
      g.fillStyle = '#2a2a2c'; g.fillRect(-14, -32, 28, 6);
      rrect(g, -8, -28, 16, 36, 3, '#151515');
      glove(g, 0, -5, 20, 16);
      g.restore();
    }), flash: null };
  }
  function pistol(stage) {
    const rec = [0, 14, 6][stage];
    const base = wcanvas(g => {
      g.save(); g.translate(160, 200 + rec * 0.5);
      sleeve(g, [-90, 10, -40, -20, -10, 40, -80, 40]); sleeve(g, [90, 10, 40, -20, 10, 40, 80, 40]);
      glove(g, -26, -40, 26, 22, 0.3); glove(g, 26, -40, 26, 22, -0.3);
      rrect(g, -15, -92 + rec, 30, 26, 3, '#18181a');
      g.fillStyle = '#2a2a2e'; g.fillRect(-15, -92 + rec, 30, 4);
      g.fillStyle = '#0c0c0e'; g.fillRect(-12, -98 + rec, 6, 7); g.fillRect(6, -98 + rec, 6, 7); g.fillRect(-2, -100 + rec, 4, 8);
      g.fillStyle = '#e0e0e0'; g.fillRect(-10, -96 + rec, 2, 2); g.fillRect(8, -96 + rec, 2, 2);
      rrect(g, -13, -66, 26, 40, 3, '#141416');
      glove(g, 0, -50, 22, 18);
      g.restore();
    });
    return { base, flash: stage === 1 ? wcanvas(g => flash(g, 160, 92, 1)) : null };
  }
  function rifle(stage) {
    const rec = [0, 12, 5][stage];
    const base = wcanvas(g => {
      g.save(); g.translate(0, rec);
      sleeve(g, [320, 130, 250, 150, 230, 210, 320, 210]);
      sleeve(g, [120, 210, 150, 160, 200, 170, 190, 210]);
      // pipa och handskydd i perspektiv
      g.fillStyle = '#1a1c18'; g.beginPath(); g.moveTo(178, 96); g.lineTo(196, 96); g.lineTo(250, 200); g.lineTo(150, 200); g.closePath(); g.fill();
      g.fillStyle = '#2a2e26'; g.beginPath(); g.moveTo(180, 96); g.lineTo(188, 96); g.lineTo(196, 200); g.lineTo(160, 200); g.fill();
      for (let i = 0; i < 6; i++) { g.fillStyle = '#0c0c0a'; const y = 120 + i * 13; g.fillRect(172 - (y - 96) * 0.18, y, 36 + (y - 96) * 0.45, 2); }
      g.fillStyle = '#0e0e0c'; g.fillRect(181, 86, 12, 12);
      // rödpunktsikte
      rrect(g, 170, 64, 34, 30, 5, '#141414'); ell(g, 187, 79, 10, 9, '#1e2a30'); ell(g, 187, 79, 2.2, 2.2, '#ff2a2a');
      // magasin
      g.fillStyle = '#121212'; g.beginPath(); g.moveTo(200, 160); g.lineTo(226, 158); g.lineTo(236, 200); g.lineTo(206, 200); g.fill();
      glove(g, 172, 176, 26, 20, 0.4); glove(g, 268, 182, 28, 22, -0.3);
      g.restore();
    });
    return { base, flash: stage === 1 ? wcanvas(g => flash(g, 187, 84, 1.1)) : null };
  }
  function lmg(stage) {
    const rec = [0, 10, 7][stage];
    const base = wcanvas(g => {
      g.save(); g.translate(0, rec);
      sleeve(g, [320, 120, 240, 140, 220, 210, 320, 210]);
      sleeve(g, [90, 210, 130, 150, 190, 160, 180, 210]);
      g.fillStyle = '#1c1e18'; g.beginPath(); g.moveTo(170, 92); g.lineTo(200, 92); g.lineTo(262, 200); g.lineTo(130, 200); g.closePath(); g.fill();
      g.fillStyle = '#30332a'; g.beginPath(); g.moveTo(176, 92); g.lineTo(186, 92); g.lineTo(190, 200); g.lineTo(150, 200); g.fill();
      g.fillStyle = '#0c0c0a'; g.fillRect(180, 80, 10, 14);
      rrect(g, 196, 140, 56, 46, 4, '#3a3a28'); g.fillStyle = '#2a2a1c'; g.fillRect(196, 150, 56, 3);
      g.fillStyle = '#c09040'; for (let i = 0; i < 5; i++) g.fillRect(186 - i * 2, 132 + i * 4, 10, 3);
      g.fillStyle = '#1a1a1a'; g.fillRect(166, 104, 4, 50); g.fillRect(200, 104, 4, 50);
      glove(g, 152, 178, 28, 22, 0.4); glove(g, 274, 176, 28, 22, -0.3);
      g.restore();
    });
    return { base, flash: stage ? wcanvas(g => flash(g, 185 + (stage === 2 ? 3 : -3), 84, stage === 1 ? 1.2 : 0.95)) : null };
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
    const recruit = { coat: '#3a4230', pants: '#2c3650', boots: '#121212', mask: '#141414', skin: '#d8a888', gloves: '#1a1a1a', gun: 'pistol', armband: true };
    const milis = { coat: '#3e423c', pants: '#2e322c', boots: '#121212', mask: '#3a3a3a', skin: '#d0a080', gloves: '#151515', gun: 'rifle', vest: '#1c1e1a', armband: true };
    const elite = { coat: '#18181a', pants: '#141416', boots: '#0c0c0c', mask: '#101010', skin: '#c89878', gloves: '#0e0e0e', gun: 'rifle', vest: '#26282a', helmet: '#1e2020', armband: true };
    const boss = { coat: '#141214', pants: '#18181a', boots: '#0a0a0a', mask: '#0e0e0e', skin: '#c09070', gloves: '#0a0a0a', gun: 'mg', plate: '#2a2a2e', helmet: '#141416', longcoat: true, wide: 1.25 };
    S.enemy = { g: enemySet(recruit), m: enemySet(milis), o: enemySet(elite), Z: enemySet(boss), d: enemySet(null, true) };
    S.statics = {};
    for (const k in statics) S.statics[k] = finalizeSprite(sprCanvas(statics[k]), k === 'L' ? [[50, 8, 78, 31, 120]] : k === 'H' ? [[52, 10, 76, 29, 120]] : k === 'T' ? [[20, 10, 108, 100, 200]] : null);
    S.pickups = {};
    for (const k in pickups) S.pickups[k] = finalizeSprite(sprCanvas(pickups[k]), k === 'l' ? [[48, 86, 80, 110, 60]] : k === 'u' ? [[74, 116, 77, 118, 60]] : null);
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
