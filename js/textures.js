'use strict';
// Procedurella texturer. Allt ritas vid start – inga externa bildfiler.
// Pixelformat: Uint32 ABGR (little endian). Alfa 254 = självlysande (påverkas inte av ljus).

const TEX = 128;
const SKYW = 2048, SKYH = 256;

function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function makeRng(seed) {
  let s = (Math.imul(seed | 0, 2654435761) >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function makeNoise(seed, size) {
  const r = makeRng(seed); const g = new Float32Array(size * size);
  for (let i = 0; i < g.length; i++) g[i] = r();
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const x0 = ((xi % size) + size) % size, y0 = ((yi % size) + size) % size;
    const x1 = (x0 + 1) % size, y1 = (y0 + 1) % size;
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    const a = g[y0 * size + x0], b = g[y0 * size + x1], c = g[y1 * size + x0], d = g[y1 * size + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
function fbm(n, x, y, oct) {
  let v = 0, amp = 0.5, f = 1, tot = 0;
  for (let o = 0; o < oct; o++) { v += n(x * f, y * f) * amp; tot += amp; amp *= 0.5; f *= 2; }
  return v / tot;
}
function rgb(c, k = 0) {
  return `rgb(${Math.max(0, Math.min(255, c[0] + k))},${Math.max(0, Math.min(255, c[1] + k))},${Math.max(0, Math.min(255, c[2] + k))})`;
}
// Brus på alla synliga pixlar: lågfrekvent fläckighet + finkorn.
function grain(c, seed, fine, low, tint) {
  const g = c.getContext('2d'); const d = g.getImageData(0, 0, c.width, c.height); const p = d.data;
  const n = makeNoise(seed, 16); const r = makeRng(seed + 7);
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
    const i = (y * c.width + x) * 4; if (p[i + 3] === 0) continue;
    const v = (fbm(n, x * 16 / c.width, y * 16 / c.height, 3) - 0.5) * low + (r() - 0.5) * fine;
    p[i] += v; p[i + 1] += v * (tint ? 0.9 : 1); p[i + 2] += v * (tint ? 0.75 : 1);
  }
  g.putImageData(d, 0, 0);
}
function toU32(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
  const u = new Uint32Array(d.data.buffer);
  for (let i = 0; i < u.length; i++) u[i] = (u[i] | 0xff000000) >>> 0;
  return u;
}
// Markera självlysande pixlar i en rektangel (ljusstyrka över tröskel).
function markEmissive(u, w, x0, y0, x1, y1, minLum, minSat) {
  for (let y = Math.max(0, y0); y < y1; y++) for (let x = Math.max(0, x0); x < x1; x++) {
    const i = y * w + x, c = u[i]; if ((c >>> 24) < 128) continue;
    const lum = (c & 255) * 0.3 + ((c >> 8) & 255) * 0.55 + ((c >> 16) & 255) * 0.15;
    if (minSat) { const r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255; if (Math.max(r, g, b) - Math.min(r, g, b) < minSat) continue; }
    if (lum >= minLum) u[i] = ((c & 0x00ffffff) | (254 << 24)) >>> 0;
  }
}

const Tex = (() => {
  const T = {};

  // ---------- Fasader ----------
  function facade(base, seed, story, lit, kind) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = rgb(base); g.fillRect(0, 0, TEX, TEX);
    const gr = g.createLinearGradient(0, 0, 0, TEX);
    gr.addColorStop(0, 'rgba(255,240,220,0.05)'); gr.addColorStop(1, 'rgba(40,25,10,0.22)');
    g.fillStyle = gr; g.fillRect(0, 0, TEX, TEX);
    grain(c, seed, 9, 30, true);
    const r = makeRng(seed * 3 + 1);
    // regnstrimmor
    for (let i = 0; i < 6; i++) {
      const x = r() * TEX, w = 2 + r() * 5;
      const s = g.createLinearGradient(0, 0, 0, TEX);
      s.addColorStop(0, 'rgba(30,20,10,0)'); s.addColorStop(1, 'rgba(30,20,10,0.12)');
      g.fillStyle = s; g.fillRect(x, 0, w, TEX);
    }
    // gesims / våningsband
    if (story === 'top') {
      g.fillStyle = rgb(base, 38); g.fillRect(0, 0, TEX, 11);
      g.fillStyle = rgb(base, 55); g.fillRect(0, 2, TEX, 3);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 11, TEX, 4);
      g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 15, TEX, 3);
    } else if (story === 'mid') {
      g.fillStyle = rgb(base, 30); g.fillRect(0, 0, TEX, 4);
      g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 4, TEX, 2);
    }
    // sockel i granit på bottenvåningen
    if (story === 'ground') {
      if (kind === 'palace') {
        // rusticerad granit hela bottenvåningen
        g.fillStyle = '#7b766d'; g.fillRect(0, 0, TEX, TEX);
        for (let row = 0; row < 4; row++) {
          const off = (row % 2) * 32;
          for (let col = -1; col < 3; col++) {
            const x = col * 64 + off, y = row * 32;
            const k = (r() - 0.5) * 24;
            g.fillStyle = `rgb(${125 + k},${119 + k},${110 + k})`;
            g.fillRect(x + 3, y + 3, 58, 26);
            g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x + 3, y + 3, 58, 3);
            g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x + 3, y + 26, 58, 3);
          }
        }
        grain(c, seed + 99, 16, 22, false);
        return c;
      }
      g.fillStyle = '#6e6a64'; g.fillRect(0, 104, TEX, 24);
      for (let x = 0; x < TEX; x += 32) {
        const k = (r() - 0.5) * 20;
        g.fillStyle = `rgb(${110 + k},${106 + k},${100 + k})`; g.fillRect(x + 1, 106, 30, 21);
      }
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 102, TEX, 3);
    }
    // fönster
    const tall = kind === 'palace' || kind === 'church';
    const wx = 36, ww = 56;
    const wy = story === 'ground' ? 24 : (story === 'top' ? 26 : 18);
    const wh = story === 'ground' ? 64 : (tall ? 88 : 74);
    g.fillStyle = rgb(base, 34); g.fillRect(wx - 8, wy - 8, ww + 16, wh + 14);   // putsomfattning
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(wx - 8, wy - 8, 2, wh + 14);
    if (kind === 'palace' || (kind === 'facade' && (seed % 3 === 0) && story !== 'ground')) {
      // fönsterkrön
      g.fillStyle = rgb(base, 44);
      g.beginPath(); g.moveTo(wx - 12, wy - 8); g.lineTo(wx + ww / 2, wy - 18); g.lineTo(wx + ww + 12, wy - 8); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(wx - 12, wy - 8, ww + 24, 2);
    }
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6); // smyg
    let gl;
    if (kind === 'church') {
      // spetsbågsfönster med blyinfattning
      g.save(); g.beginPath();
      g.moveTo(wx, wy + wh); g.lineTo(wx, wy + 22); g.quadraticCurveTo(wx, wy - 4, wx + ww / 2, wy - 10);
      g.quadraticCurveTo(wx + ww, wy - 4, wx + ww, wy + 22); g.lineTo(wx + ww, wy + wh); g.closePath(); g.clip();
      const cols = ['#3a5f9a', '#8a2f3a', '#c49a32', '#2f6a4a', '#5a3a7a'];
      for (let y = wy - 12; y < wy + wh; y += 10) for (let x = wx; x < wx + ww; x += 10) {
        g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(x, y, 10, 10);
      }
      g.strokeStyle = '#1a1612'; g.lineWidth = 1.5;
      for (let y = wy - 12; y < wy + wh; y += 10) { g.beginPath(); g.moveTo(wx, y); g.lineTo(wx + ww, y); g.stroke(); }
      for (let x = wx; x < wx + ww; x += 10) { g.beginPath(); g.moveTo(x, wy - 12); g.lineTo(x, wy + wh); g.stroke(); }
      g.restore();
      const u = null; void u;
    } else {
      if (lit) {
        gl = g.createLinearGradient(0, wy, 0, wy + wh);
        gl.addColorStop(0, '#ffe2a0'); gl.addColorStop(1, '#e8902e');
      } else {
        gl = g.createLinearGradient(wx, wy, wx + ww, wy + wh);
        gl.addColorStop(0, '#2a3650'); gl.addColorStop(0.5, '#121a28'); gl.addColorStop(1, '#0a0e16');
      }
      g.fillStyle = gl; g.fillRect(wx, wy, ww, wh);
      if (lit) {
        // gardiner och en skugga i rummet
        g.fillStyle = 'rgba(150,60,20,0.45)'; g.fillRect(wx, wy, 9, wh); g.fillRect(wx + ww - 9, wy, 9, wh);
        if (seed % 2) { g.fillStyle = 'rgba(90,40,10,0.35)'; g.beginPath(); g.arc(wx + ww * 0.62, wy + wh * 0.55, 8, 0, 7); g.fill(); g.fillRect(wx + ww * 0.62 - 9, wy + wh * 0.62, 18, wh * 0.4); }
      } else {
        g.fillStyle = 'rgba(140,170,220,0.12)';
        g.beginPath(); g.moveTo(wx + 6, wy + wh); g.lineTo(wx + 26, wy); g.lineTo(wx + 34, wy); g.lineTo(wx + 14, wy + wh); g.fill();
      }
      g.strokeStyle = '#ebe3cf'; g.lineWidth = 4; g.strokeRect(wx + 2, wy + 2, ww - 4, wh - 4);
      g.fillStyle = '#ebe3cf'; g.fillRect(wx + ww / 2 - 2, wy, 4, wh); g.fillRect(wx, wy + Math.round(wh * 0.36), ww, 3);
      g.fillStyle = '#d8cfba'; g.fillRect(wx + 2, wy + Math.round(wh * 0.68), ww - 4, 2);
    }
    // fönsterbleck
    g.fillStyle = rgb(base, 52); g.fillRect(wx - 10, wy + wh + 3, ww + 20, 5);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(wx - 10, wy + wh + 8, ww + 20, 3);
    return c;
  }
  // Trähus: stående lockpanel, vita foder kring fönstren, vit takfotsbräda och låg sockel.
  function woodFacade(base, seed, story, lit) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = rgb(base); g.fillRect(0, 0, TEX, TEX);
    grain(c, seed, 10, 26, true);
    const r = makeRng(seed * 5 + 3);
    // lockpanel: breda bräder med smala lock var 16:e pixel
    for (let x = 0; x < TEX; x += 16) {
      const k = (r() - 0.5) * 14;
      g.fillStyle = rgb(base, k); g.fillRect(x + 4, 0, 12, TEX);
      g.fillStyle = rgb(base, 18); g.fillRect(x, 0, 4, TEX);
      g.fillStyle = 'rgba(0,0,0,0.38)'; g.fillRect(x + 4, 0, 1, TEX);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(x, 0, 1, TEX);
    }
    // ådring
    g.fillStyle = 'rgba(0,0,0,0.07)';
    for (let i = 0; i < 40; i++) g.fillRect((r() * TEX) | 0, (r() * TEX) | 0, 1, 6 + r() * 18);
    if (story === 'top') {
      g.fillStyle = '#e9e5dc'; g.fillRect(0, 0, TEX, 10);
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, 10, TEX, 4);
      g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, 14, TEX, 3);
    }
    if (story === 'ground') {
      g.fillStyle = '#5f5d59'; g.fillRect(0, 114, TEX, 14);
      g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(0, 114, TEX, 2);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 111, TEX, 3);
    }
    const wx = 36, ww = 56, wy = story === 'ground' ? 26 : 30, wh = story === 'ground' ? 62 : 60;
    g.fillStyle = '#e9e5dc'; g.fillRect(wx - 9, wy - 10, ww + 18, wh + 18);         // foder
    g.fillStyle = '#d4cfc3'; g.fillRect(wx - 12, wy - 14, ww + 24, 5);               // överstycke
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(wx - 12, wy - 9, ww + 24, 2);
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
    let gl;
    if (lit) { gl = g.createLinearGradient(0, wy, 0, wy + wh); gl.addColorStop(0, '#ffe2a0'); gl.addColorStop(1, '#e8902e'); }
    else { gl = g.createLinearGradient(wx, wy, wx + ww, wy + wh); gl.addColorStop(0, '#2a3650'); gl.addColorStop(0.5, '#121a28'); gl.addColorStop(1, '#0a0e16'); }
    g.fillStyle = gl; g.fillRect(wx, wy, ww, wh);
    if (lit) { g.fillStyle = 'rgba(230,230,220,0.35)'; g.fillRect(wx, wy, ww, 10); }
    g.strokeStyle = '#f2eee6'; g.lineWidth = 4; g.strokeRect(wx + 2, wy + 2, ww - 4, wh - 4);
    g.fillStyle = '#f2eee6'; g.fillRect(wx + ww / 2 - 2, wy, 4, wh); g.fillRect(wx, wy + Math.round(wh * 0.5), ww, 3);
    g.fillStyle = '#e9e5dc'; g.fillRect(wx - 12, wy + wh + 6, ww + 24, 4);           // fönsterbleck
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(wx - 12, wy + wh + 10, ww + 24, 2);
    return c;
  }
  function woodSet(base, seed) {
    const mk = (story, lit, s) => toU32(woodFacade(base, s, story, lit));
    const set = { ground: [mk('ground', false, seed), mk('ground', true, seed + 1)], mid: [mk('mid', false, seed + 2), mk('mid', true, seed + 3)], top: [mk('top', false, seed + 4), mk('top', true, seed + 5)] };
    for (const k of ['ground', 'mid', 'top']) { const wy = k === 'ground' ? 26 : 30, wh = k === 'ground' ? 62 : 60; markEmissive(set[k][1], TEX, 38, wy + 12, 90, wy + wh - 2, 150); }
    return set;
  }
  function facadeSet(base, seed, kind) {
    const mk = (story, lit, s) => facade(base, s, story, lit, kind);
    const set = {
      ground: [toU32(mk('ground', false, seed)), toU32(mk('ground', true, seed + 1))],
      mid: [toU32(mk('mid', false, seed + 2)), toU32(mk('mid', true, seed + 3))],
      top: [toU32(mk('top', false, seed + 4)), toU32(mk('top', true, seed + 5))],
    };
    // markera upplysta fönster som självlysande
    // bara glaset lyser: samma mått som i facade()
    const tall = kind === 'palace' || kind === 'church';
    const win = { ground: [24, 64], mid: [18, tall ? 88 : 74], top: [26, tall ? 88 : 74] };
    for (const k of ['ground', 'mid', 'top']) {
      const [wy, wh] = win[k];
      if (kind === 'church') { for (const v of [0, 1]) markEmissive(set[k][v], TEX, 38, wy - 10, 90, wy + wh - 1, 70, 45); }
      else markEmissive(set[k][1], TEX, 38, wy + 2, 90, wy + wh - 2, 150);
    }
    return set;
  }

  // ---------- Tåg ----------
  // Sidovägg i en vagn: ljus plastpanel, stort fönster mot snöig skog i natten, mörk list nedtill.
  function trainWallTex(seed, win) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'), r = makeRng(seed);
    g.fillStyle = '#d9dcdc'; g.fillRect(0, 0, TEX, TEX);
    grain(c, seed, 5, 10, false);
    g.fillStyle = '#8c949a'; g.fillRect(0, 100, TEX, 28);                // nedre panel
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(0, 100, TEX, 2);
    g.fillStyle = '#5a6268'; g.fillRect(0, 122, TEX, 6);                 // golvlist
    g.fillStyle = '#b8bec2'; g.fillRect(0, 8, TEX, 3);                   // bagagehylla
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 11, TEX, 3);
    if (win) {
      const wx = 10, wy = 28, ww = 108, wh = 66;
      g.fillStyle = '#3c4348'; g.beginPath(); g.roundRect(wx - 4, wy - 4, ww + 8, wh + 8, 10); g.fill();
      g.save(); g.beginPath(); g.roundRect(wx, wy, ww, wh, 8); g.clip();
      const sk = g.createLinearGradient(0, wy, 0, wy + wh); sk.addColorStop(0, '#0b1224'); sk.addColorStop(1, '#25324c');
      g.fillStyle = sk; g.fillRect(wx, wy, ww, wh);
      g.fillStyle = '#dfe6f0'; g.fillRect(wx, wy + wh - 12, ww, 12);     // snö
      g.fillStyle = '#0a1410';                                            // granar
      for (let x = wx - 6; x < wx + ww; x += 9 + r() * 8) {
        const th = 18 + r() * 22, b = wy + wh - 10;
        g.beginPath(); g.moveTo(x, b); g.lineTo(x + 6, b - th); g.lineTo(x + 12, b); g.closePath(); g.fill();
      }
      if (seed % 3 === 0) { g.fillStyle = '#ffd890'; g.fillRect(wx + 20 + r() * 60, wy + wh - 22, 3, 3); } // ett ensamt ljus
      g.fillStyle = 'rgba(200,220,255,0.10)'; g.beginPath(); g.moveTo(wx + 14, wy + wh); g.lineTo(wx + 44, wy); g.lineTo(wx + 58, wy); g.lineTo(wx + 28, wy + wh); g.fill();
      g.restore();
      const u = toU32(c); keyGlass(u, wx, wy, wx + ww, wy + wh, 8); return u;
    }
    g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(62, 18, 4, 78);         // panelskarv
    return toU32(c);
  }
  // Glaspixlar får alfa 253: när tåget rullar (L.ride) ritar motorn landskapet där i stället.
  function keyGlass(u, x0, y0, x1, y1, rad) {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const cx = x < x0 + rad ? x0 + rad : x >= x1 - rad ? x1 - rad - 1 : x, cy = y < y0 + rad ? y0 + rad : y >= y1 - rad ? y1 - rad - 1 : y;
      if ((x - cx) * (x - cx) + (y - cy) * (y - cy) > rad * rad) continue;
      u[(y << 7) + x] = ((u[(y << 7) + x] & 0xffffff) | 0xfd000000) >>> 0;
    }
  }
  // Tåget sett från perrongen: mörk vagnkorg, upplysta fönster (alfa 254 lyser i mörkret), ljus rand.
  function trainOutTex(seed, door) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'), r = makeRng(seed);
    g.fillStyle = '#2c3440'; g.fillRect(0, 0, TEX, TEX);
    grain(c, seed, 6, 10, false);
    g.fillStyle = '#1c222a'; g.fillRect(0, 0, TEX, 8); g.fillRect(0, 116, TEX, 12);     // tak och boggi
    g.fillStyle = '#d8dce0'; g.fillRect(0, 92, TEX, 4);                                   // rand
    g.fillStyle = '#c8a040'; g.fillRect(0, 97, TEX, 2);
    const lit = [];
    if (door) {
      g.fillStyle = '#3c4652'; g.fillRect(28, 14, 72, 102);
      g.fillStyle = '#1c222a'; g.fillRect(63, 14, 2, 102);
      g.fillStyle = '#f0d890'; g.fillRect(36, 24, 22, 36); g.fillRect(70, 24, 22, 36); lit.push([36, 24, 58, 60], [70, 24, 92, 60]);
      g.fillStyle = '#40e070'; g.fillRect(104, 60, 8, 8); lit.push([104, 60, 112, 68]);      // knappen lyser grönt
    } else {
      for (const wx of [6, 68]) {
        const warm = r() > 0.3;
        g.fillStyle = warm ? '#f0d890' : '#b8d0e8'; g.fillRect(wx, 26, 54, 40); lit.push([wx, 26, wx + 54, 66]);
        g.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < 3; k++) g.fillRect(wx + 6 + k * 18, 50, 10, 16);  // stolsryggar
      }
    }
    const u = toU32(c);
    for (const [x0, y0, x1, y1] of lit) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) u[(y << 7) + x] = ((u[(y << 7) + x] & 0xffffff) | 0xfe000000) >>> 0;
    return u;
  }
  // Ytterdörr i tågets sida. Stängd: dörrblad med fönster. Öppen: hela öppningen visar perrongen.
  function trainDoorTex(seed, open) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = '#d9dcdc'; g.fillRect(0, 0, TEX, TEX);
    grain(c, seed, 5, 10, false);
    g.fillStyle = '#5a6268'; g.fillRect(0, 122, TEX, 6);
    g.fillStyle = '#3c4348'; g.fillRect(20, 4, 88, 120);                // karm
    if (!open) {
      g.fillStyle = '#9aa2a8'; g.fillRect(24, 8, 39, 114); g.fillRect(65, 8, 39, 114);
      g.fillStyle = '#2a3036'; g.fillRect(63, 8, 2, 114);               // skarven mellan bladen
      g.fillStyle = '#c8a020'; g.fillRect(50, 70, 10, 4); g.fillRect(68, 70, 10, 4); // handtag
      g.fillStyle = '#0b1224'; g.fillRect(32, 20, 24, 40); g.fillRect(72, 20, 24, 40);
      const u = toU32(c); keyGlass(u, 32, 20, 56, 60, 3); keyGlass(u, 72, 20, 96, 60, 3); return u;
    }
    g.fillStyle = '#0b1224'; g.fillRect(24, 8, 80, 114);
    const u = toU32(c); keyGlass(u, 24, 8, 104, 122, 0); return u;
  }
  // Gavel mellan vagnar: mörkare panel med en skylt.
  function trainEndTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = '#7d868c'; g.fillRect(0, 0, TEX, TEX);
    grain(c, seed, 6, 12, false);
    g.fillStyle = '#5a6268'; g.fillRect(0, 122, TEX, 6);
    for (let x = 0; x < TEX; x += 32) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, 0, 2, 122); }
    if (seed % 2) { g.fillStyle = '#1d3a6a'; g.fillRect(40, 26, 48, 18); g.fillStyle = '#e8eef8'; g.fillRect(46, 33, 36, 4); }
    return toU32(c);
  }
  function trainFloorTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'), r = makeRng(seed);
    g.fillStyle = '#4a5560'; g.fillRect(0, 0, TEX, TEX);
    for (let i = 0; i < 900; i++) { const k = (r() - 0.5) * 50; g.fillStyle = `rgb(${74 + k},${85 + k},${96 + k})`; g.fillRect(r() * TEX, r() * TEX, 2, 2); }
    grain(c, seed, 6, 10, false);
    return toU32(c);
  }
  function trainCeilTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = '#c9ccce'; g.fillRect(0, 0, TEX, TEX);
    grain(c, seed, 4, 8, false);
    g.fillStyle = '#f4f2e8'; g.fillRect(52, 0, 24, TEX);                 // ljusarmatur längs taket
    g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(50, 0, 2, TEX); g.fillRect(76, 0, 2, TEX);
    for (let y = 0; y < TEX; y += 64) { g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, y, TEX, 2); }
    return toU32(c);
  }

  // ---------- Interiörer ----------
  function roomTex(seed, wall, wood) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = rgb(wall); g.fillRect(0, 0, TEX, TEX);
    grain(c, seed, 6, 18, true);
    // tapetmönster
    g.fillStyle = 'rgba(0,0,0,0.06)';
    for (let y = 6; y < 74; y += 14) for (let x = (y / 14 % 2) * 8; x < TEX; x += 16) { g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); }
    // bröstpanel
    g.fillStyle = rgb(wood); g.fillRect(0, 76, TEX, 52);
    g.fillStyle = rgb(wood, 22); g.fillRect(0, 76, TEX, 4);
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, 80, TEX, 2);
    for (let x = 6; x < TEX; x += 64) {
      g.strokeStyle = rgb(wood, -26); g.lineWidth = 2; g.strokeRect(x, 88, 52, 28);
      g.strokeStyle = rgb(wood, 18); g.lineWidth = 1; g.strokeRect(x + 2, 90, 48, 24);
    }
    g.fillStyle = rgb(wood, -30); g.fillRect(0, 122, TEX, 6);
    if (seed % 2 === 0) { // tavla
      g.fillStyle = '#5a4020'; g.fillRect(40, 18, 48, 38);
      g.fillStyle = '#c9a050'; g.fillRect(42, 20, 44, 34);
      const sg = g.createLinearGradient(0, 23, 0, 52); sg.addColorStop(0, '#5a7088'); sg.addColorStop(0.6, '#a08a60'); sg.addColorStop(1, '#4a5a3a');
      g.fillStyle = sg; g.fillRect(45, 23, 38, 28);
      g.fillStyle = '#2a2a2a'; g.fillRect(50, 38, 10, 13); g.fillRect(64, 34, 14, 17);
    }
    grain(c, seed + 5, 6, 8, false);
    return toU32(c);
  }
  function palaceTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = '#7a1e26'; g.fillRect(0, 0, TEX, TEX);
    g.fillStyle = 'rgba(255,200,120,0.10)';
    for (let y = 0; y < 80; y += 20) for (let x = ((y / 20) % 2) * 16; x < TEX; x += 32) {
      g.beginPath(); g.moveTo(x, y + 2); g.quadraticCurveTo(x + 8, y + 10, x, y + 18); g.quadraticCurveTo(x - 8, y + 10, x, y + 2); g.fill();
    }
    g.fillStyle = '#c9a24a'; g.fillRect(0, 0, TEX, 3); g.fillRect(0, 78, TEX, 3);
    g.fillStyle = '#3a2414'; g.fillRect(0, 81, TEX, 47);
    for (let x = 4; x < TEX; x += 64) { g.strokeStyle = '#c9a24a'; g.lineWidth = 1.5; g.strokeRect(x + 2, 88, 54, 30); }
    grain(c, seed, 6, 14, false);
    return toU32(c);
  }
  function brickTex(seed, base, mortar, damp) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'); const r = makeRng(seed);
    g.fillStyle = rgb(mortar); g.fillRect(0, 0, TEX, TEX);
    for (let row = 0; row < 8; row++) {
      const off = (row % 2) * 16;
      for (let col = -1; col < 5; col++) {
        const k = (r() - 0.5) * 36, k2 = (r() - 0.5) * 12;
        g.fillStyle = `rgb(${base[0] + k},${base[1] + k * 0.5 + k2},${base[2] + k * 0.4})`;
        const x = col * 32 + off, y = row * 16;
        g.fillRect(x + 1, y + 1, 30, 13);
        g.fillStyle = 'rgba(255,255,255,0.07)'; g.fillRect(x + 1, y + 1, 30, 2);
        g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + 1, y + 12, 30, 2);
      }
    }
    if (damp) {
      const gr = g.createLinearGradient(0, 60, 0, TEX);
      gr.addColorStop(0, 'rgba(20,30,20,0)'); gr.addColorStop(1, 'rgba(20,30,20,0.45)');
      g.fillStyle = gr; g.fillRect(0, 0, TEX, TEX);
      g.fillStyle = 'rgba(235,230,215,0.18)'; g.fillRect(0, 0, TEX, 18 + (seed % 3) * 10); // kalkrester
    }
    grain(c, seed + 3, 14, 24, false);
    return toU32(c);
  }

  // ---------- Gruvan ----------
  // berg: grå sten med sprickor, röda ockrastråk (rödfärgens ursprung) och gröna kopparstråk; timber = timrad stötta
  function rockTex(seed, timber) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'), r = makeRng(seed), n = makeNoise(seed, 16);
    const d = g.createImageData(TEX, TEX), p = d.data;
    for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
      const v = fbm(n, x / 16, y / 16, 4), i = (y * TEX + x) * 4, k = (v - 0.5) * 90;
      p[i] = 92 + k; p[i + 1] = 86 + k * 0.95; p[i + 2] = 78 + k * 0.9; p[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    const streak = (col, wdt) => { g.strokeStyle = col; g.lineWidth = wdt; g.beginPath(); let x = r() * TEX, y = 0; g.moveTo(x, y);
      while (y < TEX) { x += (r() - 0.5) * 26; y += 10 + r() * 14; g.lineTo(x, y); } g.stroke(); };
    streak('rgba(150,46,26,0.55)', 5 + r() * 5); streak('rgba(170,70,30,0.35)', 3);
    if (r() < 0.7) streak('rgba(60,140,110,0.45)', 2.5);
    g.strokeStyle = 'rgba(20,16,14,0.6)'; g.lineWidth = 1.2;
    for (let i = 0; i < 7; i++) { g.beginPath(); let x = r() * TEX, y = r() * TEX; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 34; y += (r() - 0.5) * 34; g.lineTo(x, y); } g.stroke(); }
    if (timber) {
      const wood = (x, y, w, h) => { g.fillStyle = '#5a3c22'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(255,210,150,0.12)'; g.fillRect(x, y, Math.min(w, 3), h); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + w - 4, y, 4, h); };
      wood(8, 0, 16, TEX); wood(104, 0, 16, TEX); wood(0, 4, TEX, 14);
      g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 18, TEX, 4);
    }
    grain(c, seed + 5, 12, 18, true);
    return toU32(c);
  }
  function mineFloorTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'), r = makeRng(seed);
    g.fillStyle = '#3a342e'; g.fillRect(0, 0, TEX, TEX);
    for (let i = 0; i < 260; i++) { const k = (r() - 0.5) * 50, s2 = 2 + r() * 6; g.fillStyle = `rgb(${70 + k},${62 + k},${54 + k})`; g.fillRect(r() * TEX, r() * TEX, s2, s2 * 0.7); }
    g.fillStyle = 'rgba(120,40,20,0.18)'; g.beginPath(); g.ellipse(r() * TEX, r() * TEX, 30, 14, 0, 0, Math.PI * 2); g.fill();
    grain(c, seed + 3, 16, 26, true);
    return toU32(c);
  }
  function mineCeilTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'), n = makeNoise(seed, 16);
    const d = g.createImageData(TEX, TEX), p = d.data;
    for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) { const v = fbm(n, x / 12, y / 12, 4), i = (y * TEX + x) * 4, k = (v - 0.5) * 70; p[i] = 58 + k; p[i + 1] = 54 + k; p[i + 2] = 50 + k; p[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    grain(c, seed + 1, 10, 14, false);
    return toU32(c);
  }

  // ---------- Dörrar ----------
  function doorTex(lock) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'); const r = makeRng(77 + lock);
    g.fillStyle = '#5a3a22'; g.fillRect(0, 0, TEX, TEX);
    for (let x = 0; x < TEX; x += 16) { // plankor
      const k = (r() - 0.5) * 26; g.fillStyle = `rgb(${96 + k},${62 + k * 0.7},${36 + k * 0.4})`; g.fillRect(x + 1, 0, 14, TEX);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x, 0, 1, TEX);
    }
    g.strokeStyle = 'rgba(30,18,8,0.5)'; g.lineWidth = 1;
    for (let i = 0; i < 40; i++) { const x = r() * TEX; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 4, 40, x - 4, 80, x + 2, TEX); g.stroke(); }
    // fyllningar
    g.strokeStyle = '#2a1a0c'; g.lineWidth = 3; g.strokeRect(14, 12, 100, 46); g.strokeRect(14, 70, 100, 48);
    g.strokeStyle = 'rgba(255,220,170,0.15)'; g.lineWidth = 1; g.strokeRect(17, 15, 94, 40); g.strokeRect(17, 73, 94, 42);
    // beslag
    g.fillStyle = '#1c1c1e'; g.fillRect(0, 22, TEX, 6); g.fillRect(0, 100, TEX, 6);
    g.fillStyle = '#4a4a4e'; for (let x = 6; x < TEX; x += 20) { g.beginPath(); g.arc(x, 25, 2, 0, 7); g.arc(x, 103, 2, 0, 7); g.fill(); }
    // handtag
    g.fillStyle = '#b08a3a'; g.fillRect(104, 60, 6, 14); g.fillStyle = '#e0c070'; g.fillRect(104, 60, 2, 14);
    if (lock) {
      const col = lock === 1 ? '#d0202a' : '#2060e0';
      g.fillStyle = col; g.fillRect(0, 62, TEX, 6);
      g.fillStyle = '#16181c'; g.fillRect(86, 44, 16, 26);
      g.fillStyle = '#3a3e46'; g.fillRect(88, 46, 12, 14);
      g.fillStyle = lock === 1 ? '#ff4040' : '#50a0ff'; g.fillRect(91, 63, 6, 4);
    }
    grain(c, 300 + lock, 8, 10, false);
    const u = toU32(c);
    if (lock) markEmissive(u, TEX, 90, 62, 98, 68, 60);
    return u;
  }
  function jambTex() {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = '#8a8478'; g.fillRect(0, 0, TEX, TEX);
    for (let y = 0; y < TEX; y += 32) { g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, y, TEX, 2); }
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(0, 0, 10, TEX); g.fillRect(TEX - 10, 0, 10, TEX);
    grain(c, 41, 14, 20, false);
    return toU32(c);
  }
  function exitTex() {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, TEX, 0); gr.addColorStop(0, '#4a524e'); gr.addColorStop(0.5, '#6a746e'); gr.addColorStop(1, '#3e4642');
    g.fillStyle = gr; g.fillRect(0, 0, TEX, TEX);
    g.fillStyle = '#2a302c'; g.fillRect(10, 30, 108, 98);
    g.fillStyle = '#58625c'; g.fillRect(14, 34, 100, 94);
    for (let y = 44; y < 128; y += 12) { g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(14, y, 100, 2); }
    // nödutgångsskylt
    g.fillStyle = '#0f8a3c'; g.fillRect(24, 4, 80, 22);
    g.fillStyle = '#e8fff0';
    g.beginPath(); g.arc(44, 9, 3, 0, 7); g.fill();
    g.fillRect(42, 12, 4, 7); g.fillRect(38, 18, 4, 5); g.fillRect(46, 18, 4, 5);
    g.font = 'bold 10px sans-serif'; g.fillText('UTGÅNG', 56, 19);
    // spak
    g.fillStyle = '#202422'; g.fillRect(52, 66, 24, 36);
    g.fillStyle = '#e0b020'; g.fillRect(60, 56, 8, 26);
    g.fillStyle = '#b02020'; g.beginPath(); g.arc(64, 56, 7, 0, 7); g.fill();
    grain(c, 55, 8, 10, false);
    const u = toU32(c); markEmissive(u, TEX, 24, 4, 104, 26, 20);
    return u;
  }

  // ---------- Golv och tak ----------
  function cobbleTex(seed, snow) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'); const r = makeRng(seed);
    g.fillStyle = '#26241f'; g.fillRect(0, 0, TEX, TEX);
    for (let row = 0; row < 8; row++) {
      let x = -((row * 7) % 16);
      while (x < TEX) {
        const w = 13 + (r() * 7 | 0); const k = (r() - 0.5) * 40; const warm = r() < 0.2 ? 14 : 0;
        const base = 104 + k;
        const sg = g.createLinearGradient(0, row * 16, 0, row * 16 + 16);
        sg.addColorStop(0, `rgb(${base + 22 + warm},${base + 20},${base + 18})`);
        sg.addColorStop(1, `rgb(${base - 18 + warm},${base - 20},${base - 22})`);
        g.fillStyle = sg;
        g.beginPath();
        const y = row * 16 + 1.5, h = 13;
        if (g.roundRect) g.roundRect(x + 1, y, w - 2, h, 4); else g.rect(x + 1, y, w - 2, h);
        g.fill();
        if (x + w > TEX) { g.beginPath(); if (g.roundRect) g.roundRect(x + 1 - TEX, y, w - 2, h, 4); else g.rect(x + 1 - TEX, y, w - 2, h); g.fill(); }
        x += w;
      }
    }
    grain(c, seed + 1, 12, 16, false);
    if (snow) {
      const d = g.getImageData(0, 0, TEX, TEX), p = d.data; const n = makeNoise(seed + 9, 8);
      for (let y = 0; y < TEX; y++) for (let x = 0; x < TEX; x++) {
        const i = (y * TEX + x) * 4; const lum = p[i];
        const s = fbm(n, x / 16, y / 16, 3);
        if (lum < 60 && s > 0.45 || s > 0.68) { const a = Math.min(1, (s - 0.4) * 2.2); p[i] += (225 - p[i]) * a; p[i + 1] += (230 - p[i + 1]) * a; p[i + 2] += (240 - p[i + 2]) * a; }
      }
      g.putImageData(d, 0, 0);
    }
    return toU32(c);
  }
  function plankTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'); const r = makeRng(seed);
    for (let row = 0; row < 8; row++) {
      let x = -(r() * 64 | 0);
      while (x < TEX) {
        const w = 48 + (r() * 40 | 0), k = (r() - 0.5) * 30;
        g.fillStyle = `rgb(${118 + k},${80 + k * 0.7},${48 + k * 0.5})`; g.fillRect(x, row * 16, w, 16);
        g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(x, row * 16, 1, 16);
        x += w;
      }
      g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, row * 16 + 15, TEX, 1);
    }
    grain(c, seed + 2, 10, 20, true);
    return toU32(c);
  }
  function flagTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'); const r = makeRng(seed);
    g.fillStyle = '#2a2622'; g.fillRect(0, 0, TEX, TEX);
    const cells = [[0, 0, 64, 64], [64, 0, 64, 40], [64, 40, 64, 24], [0, 64, 40, 64], [40, 64, 88, 64]];
    for (const [x, y, w, h] of cells) { const k = (r() - 0.5) * 30; g.fillStyle = `rgb(${86 + k},${82 + k},${76 + k})`; g.fillRect(x + 1, y + 1, w - 2, h - 2); }
    grain(c, seed + 4, 14, 30, false);
    return toU32(c);
  }
  function marbleTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = (x + y) % 2 ? '#2a2826' : '#d8d2c6'; g.fillRect(x * 32, y * 32, 32, 32); }
    g.strokeStyle = 'rgba(120,110,100,0.35)'; g.lineWidth = 1; const r = makeRng(seed);
    for (let i = 0; i < 14; i++) { g.beginPath(); let x = r() * TEX, y = r() * TEX; g.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 30; y += (r() - 0.3) * 20; g.lineTo(x, y); } g.stroke(); }
    grain(c, seed, 6, 10, false);
    return toU32(c);
  }
  function beamCeil(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = '#cfc6b4'; g.fillRect(0, 0, TEX, TEX);
    grain(c, seed, 8, 20, true);
    for (let x = 0; x < TEX; x += 64) {
      g.fillStyle = '#4a3220'; g.fillRect(x, 0, 18, TEX);
      g.fillStyle = 'rgba(255,220,170,0.15)'; g.fillRect(x, 0, 3, TEX);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x + 18, 0, 6, TEX);
    }
    return toU32(c);
  }
  // kyrkgolv: stora kalkstensplattor i förband, med en mittgång av röd tegel
  function churchFloorTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d'), r = makeRng(seed);
    g.fillStyle = '#4a443c'; g.fillRect(0, 0, TEX, TEX);
    for (let row = 0; row < 4; row++) for (let col = -1; col < 3; col++) {
      const k = (r() - 0.5) * 26, x = col * 64 + (row % 2) * 32, y = row * 32;
      g.fillStyle = `rgb(${168 + k},${158 + k},${138 + k})`; g.fillRect(x + 1, y + 1, 62, 30);
    }
    grain(c, seed + 2, 10, 22, true);
    return toU32(c);
  }
  // kyrkans tak: vitt kryssvalv med ribbor och målade rankor
  function churchCeilTex(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = '#e4dccc'; g.fillRect(0, 0, TEX, TEX);
    grain(c, seed, 6, 16, true);
    g.strokeStyle = '#a89878'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(TEX, TEX); g.moveTo(TEX, 0); g.lineTo(0, TEX); g.stroke();
    g.lineWidth = 7; g.strokeStyle = '#9a8a6a'; g.strokeRect(0, 0, TEX, TEX);
    g.strokeStyle = 'rgba(70,110,70,0.55)'; g.lineWidth = 1.5;
    for (const [cx, cy] of [[64, 22], [64, 106], [22, 64], [106, 64]]) { g.beginPath(); g.arc(cx, cy, 9, 0, Math.PI * 2); g.stroke(); g.fillStyle = 'rgba(160,60,50,0.6)'; g.beginPath(); g.arc(cx, cy, 2.5, 0, Math.PI * 2); g.fill(); }
    return toU32(c);
  }
  function palaceCeil(seed) {
    const c = mkCanvas(TEX, TEX), g = c.getContext('2d');
    g.fillStyle = '#e6dcc6'; g.fillRect(0, 0, TEX, TEX);
    g.strokeStyle = '#b89448'; g.lineWidth = 3; g.strokeRect(8, 8, 112, 112);
    g.lineWidth = 1; g.strokeRect(16, 16, 96, 96);
    g.beginPath(); g.arc(64, 64, 22, 0, 7); g.stroke();
    grain(c, seed, 6, 12, true);
    return toU32(c);
  }

  // ---------- Himmel ----------
  // Himlen i snöstorm: ingen horisont, bara snömoln som ljusnar nedåt och drivande slöjor.
  function stormSky() {
    const c = mkCanvas(SKYW, SKYH), g = c.getContext('2d'), r = makeRng(77);
    const gr = g.createLinearGradient(0, 0, 0, SKYH); gr.addColorStop(0, '#1e2230'); gr.addColorStop(0.7, '#3a404e'); gr.addColorStop(1, '#4a5162');
    g.fillStyle = gr; g.fillRect(0, 0, SKYW, SKYH);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(200,210,230,${0.03 + r() * 0.05})`; g.fillRect(r() * SKYW, r() * SKYH, 60 + r() * 220, 2 + r() * 6); }
    const d = g.getImageData(0, 0, SKYW, SKYH); return new Uint32Array(d.data.buffer);
  }
  function sky() {
    const c = mkCanvas(SKYW, SKYH), g = c.getContext('2d'); const r = makeRng(1234);
    const gr = g.createLinearGradient(0, 0, 0, SKYH);
    gr.addColorStop(0, '#04060f'); gr.addColorStop(0.55, '#121a36'); gr.addColorStop(0.85, '#2c2a48'); gr.addColorStop(1, '#4a3a4a');
    g.fillStyle = gr; g.fillRect(0, 0, SKYW, SKYH);
    for (let i = 0; i < 900; i++) {
      const x = r() * SKYW, y = r() * SKYH * 0.75, a = 0.25 + r() * 0.75 * (1 - y / SKYH);
      g.fillStyle = `rgba(255,255,${220 + (r() * 35 | 0)},${a})`; g.fillRect(x, y, r() < 0.08 ? 2 : 1, 1);
    }
    // måne
    const mx = 620, my = 70;
    const mg = g.createRadialGradient(mx, my, 6, mx, my, 90); mg.addColorStop(0, 'rgba(220,230,255,0.35)'); mg.addColorStop(1, 'rgba(220,230,255,0)');
    g.fillStyle = mg; g.fillRect(mx - 90, my - 90, 180, 180);
    g.fillStyle = '#eef0f6'; g.beginPath(); g.arc(mx, my, 15, 0, 7); g.fill();
    g.fillStyle = 'rgba(160,165,185,0.5)'; g.beginPath(); g.arc(mx - 4, my - 3, 4, 0, 7); g.arc(mx + 5, my + 5, 3, 0, 7); g.fill();
    // stadssiluett: tak, skorstenar, tornspiror
    g.fillStyle = '#0b0d18';
    g.beginPath(); g.moveTo(0, SKYH);
    let x = 0;
    while (x < SKYW) {
      const w = 40 + r() * 90, h = 18 + r() * 34;
      g.lineTo(x, SKYH - h); g.lineTo(x + w * 0.5, SKYH - h - 10 - r() * 10); g.lineTo(x + w, SKYH - h);
      x += w;
    }
    g.lineTo(SKYW, SKYH); g.closePath(); g.fill();
    for (let i = 0; i < 40; i++) { const cx = r() * SKYW; g.fillRect(cx, SKYH - 70 + r() * 20, 6, 28); }
    // tre kyrktorn (fritt tolkade)
    const tower = (tx, bw, bh, spire, sw) => {
      g.fillRect(tx - bw / 2, SKYH - bh, bw, bh);
      g.beginPath(); g.moveTo(tx - sw / 2, SKYH - bh); g.lineTo(tx, SKYH - bh - spire); g.lineTo(tx + sw / 2, SKYH - bh); g.closePath(); g.fill();
    };
    tower(320, 34, 120, 40, 38);
    g.beginPath(); g.arc(320, SKYH - 160, 12, Math.PI, 0); g.fill();
    tower(980, 26, 110, 120, 28);
    tower(1520, 30, 100, 110, 34);
    g.strokeStyle = '#0b0d18'; g.lineWidth = 1.5;
    for (let k = 0; k < 6; k++) { g.beginPath(); g.moveTo(1505 + k * 5, SKYH - 100); g.lineTo(1520, SKYH - 210); g.stroke(); }
    // stadsljus mot horisonten
    const hg = g.createLinearGradient(0, SKYH - 80, 0, SKYH); hg.addColorStop(0, 'rgba(255,150,80,0)'); hg.addColorStop(1, 'rgba(255,150,80,0.10)');
    g.fillStyle = hg; g.fillRect(0, SKYH - 80, SKYW, 80);
    for (let i = 0; i < 70; i++) { g.fillStyle = 'rgba(255,200,110,0.8)'; g.fillRect(r() * SKYW, SKYH - 10 - r() * 40, 2, 2); }
    const d = g.getImageData(0, 0, SKYW, SKYH); return new Uint32Array(d.data.buffer);
  }

  T.init = () => {
    // väggtyper: 1 '#' ockra, 2 'R' röd, 3 'Y' gul, 4 'P' ljus, 5 'C' kyrka, 6 'G' slott, 7 'B' tegel, 8 'X' utgång,
    //            9 'V' faluröd trävilla, 10 'E' gul trävilla
    T.facade = [];
    T.facade[1] = facadeSet([196, 138, 62], 11, 'facade');
    T.facade[2] = facadeSet([152, 64, 46], 21, 'facade');
    T.facade[3] = facadeSet([214, 176, 84], 31, 'facade');
    T.facade[4] = facadeSet([214, 198, 168], 41, 'facade');
    T.facade[5] = facadeSet([202, 176, 132], 51, 'church');
    T.facade[6] = facadeSet([180, 150, 104], 61, 'palace');
    const brick = brickTex(71, [132, 58, 42], [96, 88, 80], true);
    const brick2 = brickTex(72, [120, 52, 40], [90, 84, 76], true);
    T.facade[7] = { ground: [brick, brick2], mid: [brick, brick2], top: [brick, brick2] };
    const ex = exitTex();
    T.facade[8] = { ground: [ex, ex], mid: [ex, ex], top: [ex, ex] };
    T.facade[9] = woodSet([128, 40, 32], 91);
    T.facade[10] = woodSet([206, 168, 86], 101);
    const roomA = roomTex(2, [210, 200, 178], [92, 60, 36]);
    const roomB = roomTex(3, [176, 186, 170], [70, 50, 34]);
    const roomC = roomTex(4, [196, 170, 150], [84, 54, 34]);
    const pal = palaceTex(5);
    T.interior = [];
    T.interior[1] = [roomA, roomB]; T.interior[2] = [roomC, roomA]; T.interior[3] = [roomB, roomC]; T.interior[4] = [roomA, roomC];
    T.interior[5] = [roomA, roomB]; T.interior[6] = [pal, palaceTex(6)]; T.interior[7] = [brick, brick2]; T.interior[8] = [ex, ex];
    T.interior[9] = [roomB, roomA]; T.interior[10] = [roomA, roomC];
    // 11 'N' tågets sidovägg (fönster och panel växlar), 12 'M' gavel mellan vagnar
    const tw = [trainWallTex(111, true), trainWallTex(112, false)], te = [trainEndTex(121), trainEndTex(122)];
    T.interior[11] = tw; T.interior[12] = te;
    T.trainDoor = [trainDoorTex(113, false), trainDoorTex(114, true)];
    // 14 '8' tåg sett utifrån, 15 '9' tågets ytterdörr utifrån (banans utgång på perrongerna)
    const to = [trainOutTex(141, false), trainOutTex(142, false)], td = trainOutTex(143, true);
    T.interior[14] = to; T.facade[14] = { ground: to, mid: to, top: to };
    T.interior[15] = [td, td]; T.facade[15] = { ground: [td, td], mid: [td, td], top: [td, td] };
    T.facade[11] = { ground: tw, mid: tw, top: tw }; T.facade[12] = { ground: te, mid: te, top: te };
    // 13 'S' berg i Falu gruva (vanlig vägg och timrad stötta växlar)
    const rock = [rockTex(131, false), rockTex(132, true)];
    T.interior[13] = rock; T.facade[13] = { ground: rock, mid: rock, top: rock };
    T.door = [doorTex(0), doorTex(1), doorTex(2)];
    T.jamb = jambTex();
    T.floors = {
      cobble: cobbleTex(81, false), cobbleSnow: cobbleTex(82, true), planks: plankTex(83), flags: flagTex(84), marble: marbleTex(85),
      beams: beamCeil(86), trainFloor: trainFloorTex(89), trainCeil: trainCeilTex(90), vault: brickTex(87, [92, 46, 36], [60, 56, 52], false), palaceCeil: palaceCeil(88), mineFloor: mineFloorTex(91), mineCeil: mineCeilTex(92), churchFloor: churchFloorTex(93), churchCeil: churchCeilTex(94),
    };
    T.sky = sky(); T.stormSky = stormSky();
  };
  return T;
})();
