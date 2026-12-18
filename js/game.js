'use strict';
// Stadsholmen 3D – motor och spellogik.
// Mjukvaru-raycaster med golv/tak-casting, ljuskarta, dimma, höga fasader utomhus och skjutdörrar.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d', { alpha: false });
const QUALITY = [{ name: 'Låg', w: 512 }, { name: 'Medel', w: 768 }, { name: 'Hög', w: 1024 }];
const FOVP = 0.66, TALL = 3, LMR = 4, TAU = Math.PI * 2;
let W = 0, VH = 0, HUDH = 0, H = 0, HALF = 0, img = null, buf = null, zbuf = null, colSky = null, clipD = null, clipY = null, occD = null, finS = null, finE = null, linS = null, linE = null;
let spanS = 0, spanE = 0, spanMaxY = 1e9; // spanMaxY: inget ritas under taket på ett tåg man tittar över
let qIdx = 1;
// pekskärm: sätts av js/touch.js
const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
const TOUCH = { fwd: 0, str: 0, run: false, fire: false };
const OK_TXT = IS_TOUCH ? 'Tryck på skärmen' : 'Tryck Enter';

function setQuality(i) {
  qIdx = i; W = QUALITY[i].w; VH = Math.round(W * 9 / 16); HALF = VH / 2;
  HUDH = Math.round(W * 80 / 640); H = VH + HUDH;
  canvas.width = W; canvas.height = H;
  img = ctx.createImageData(W, VH); buf = new Uint32Array(img.data.buffer);
  zbuf = new Float32Array(W); colSky = new Int32Array(W); clipD = new Float32Array(W); clipY = new Float32Array(W); occD = new Float32Array(W);
  finS = new Int16Array(W); finE = new Int16Array(W); linS = new Int16Array(W); linE = new Int16Array(W);
  fitCanvas();
}
function fitCanvas() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  canvas.style.width = Math.floor(W * s) + 'px'; canvas.style.height = Math.floor(H * s) + 'px';
}
addEventListener('resize', fitCanvas);

// ---------- Definitioner ----------
const DIFFS = [
  { name: 'Söndagspromenad', dmg: 0.35, hp: 0.75, react: 1.5 },
  { name: 'Kaffe och bulle', dmg: 0.65, hp: 0.9, react: 1.15 },
  { name: 'Insatsstyrkan', dmg: 1.0, hp: 1.0, react: 1.0 },
  { name: 'Mardröm i Gamla stan', dmg: 1.4, hp: 1.25, react: 0.75 },
];
// fienderna är smittade: de går fram och slår. Hundarna är smittade hundar, Z är jätten på Slottsbacken.
// head = huvudets läge i figuren (förskjutning åt höger och radie, i andelar av figurens höjd).
// Spelet kan inte titta upp och ned, så huvudskott är ett precisionsskott i sidled mot huvudet.
// drop = chansen att den tappar ett litet magasin
const EDEF = {
  g: { spr: 'g', hp: 45, speed: 0.8, score: 100, burst: 1, rate: 0.5, aim: 0.55, cool: 1.1, react: 0.9, drop: 0.25, melee: true, zombie: true, dmg: [8, 16], reach: 1.25, head: [0.07, 0.085], sound: 'zgroan', die: 'zdie', bite: 'zbite' },
  m: { spr: 'm', hp: 120, speed: 0.6, score: 250, burst: 1, rate: 0.6, aim: 0.75, cool: 1.4, react: 1.1, drop: 0.25, melee: true, zombie: true, dmg: [14, 26], reach: 1.35, wide: 0.28, head: [0.048, 0.11], sound: 'zgroan', die: 'zdie', bite: 'zbite' },
  o: { spr: 'o', hp: 30, speed: 2.3, score: 200, burst: 1, rate: 0.35, aim: 0.3, cool: 0.8, react: 0.4, drop: 0.25, melee: true, zombie: true, dmg: [5, 11], reach: 1.15, head: [0.145, 0.085], sound: 'zgroan', die: 'zdie', bite: 'zbite' },
  d: { spr: 'd', hp: 18, speed: 3.0, score: 200, burst: 1, rate: 0.3, aim: 0.18, cool: 0.6, react: 0.25, drop: 0, melee: true, zombie: true, sound: 'zdog', bite: 'zdog', die: 'dogdie' },
  p: { spr: 'p', hp: 55, speed: 0.7, score: 300, burst: 1, rate: 0.6, aim: 0.7, cool: 2.0, react: 0.8, drop: 0.25, zombie: true, spit: true, keep: 5, dmg: [8, 15], head: [0.049, 0.09], sound: 'zgroan', die: 'zdie', bite: 'zbite' },
  Z: { spr: 'Z', hp: 900, speed: 0.75, score: 5000, burst: 1, rate: 0.7, aim: 0.6, cool: 1.0, react: 0.3, drop: 0, melee: true, zombie: true, boss: true, dmg: [20, 34], reach: 1.6, head: [0.038, 0.12], sound: 'zgroan', die: 'bossdie', bite: 'zbite' },
};
// ?bana=N i adressen startar på bana N
const URLQ = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new Map();
const ED = e => EDEF[e.t];
const ENEMY_CHARS = { g: ['g', 'stand'], h: ['g', 'patrol'], m: ['m', 'stand'], n: ['m', 'patrol'], d: ['d', 'patrol'], o: ['o', 'stand'], z: ['p', 'stand'], Z: ['Z', 'stand'] };
const STATIC_CHARS = 'LHWTOFKJIUQAt567', BLOCKERS = 'LWTOFKJIU56';
const PICKUP_CHARS = 'fxcwkeulsj34';
const EVIDENCE = { e: [100, 'Konservburk'], u: [500, 'Ficklampa'], l: [1000, 'Nödradio'], s: [5000, 'Karta över säkra platser'] };
const WEP = [
  { name: 'Kniv', rate: 0.42, auto: false, sound: 'knife', frames: 4 },
  { name: 'Tjänstepistol', rate: 0.3, auto: false, sound: 'pistol', frames: 3 },
  { name: 'Ak 5C', rate: 0.11, auto: true, sound: 'rifle', frames: 3 },
  { name: 'Ksp 90', rate: 0.075, auto: true, sound: 'lmg', frames: 3 },
];

// ---------- Tillstånd ----------
const G = {
  mode: 'title', menu: 0, diff: 1, level: 0, score: 0, lives: 3, nextLife: 40000,
  flash: 0, msg: '', msgT: 0, showMap: false, t: 0, demo: 0, modeT: 0,
  tally: null, deathT: 0, killer: null, pauseFrom: null, hasGame: false,
};
let P = null, M = null, doors = [], pws = [], things = [], enemies = [], stats = null;
let flowT = 0, noiseStamp = null, noiseGen = 1;

function newPlayer() {
  return { x: 2.5, y: 2.5, a: 0, health: 100, ammo: 8, weapons: [true, true, false, false], cur: 1, best: 1,
    keys: { '3': false, '4': false }, atkT: 99, atkFrame: 0, fireHeld: false, hurtT: 0, pickT: 0, grinT: 0,
    look: 0, lookT: 1, bob: 0, moving: 0, lmgAlt: 0 };
}
function resetPlayerForLife() {
  P.health = 100; P.ammo = 8; P.weapons = [true, true, false, false]; P.cur = 1; P.best = 1;
  P.atkT = 99; P.hurtT = 0;
}

// ---------- Banladdning ----------
function loadLevel(i) {
  const L = LEVELS[i], g = buildGrid(L), w = L.w, h = L.h, n = w * h;
  M = { L, w, h, wall: new Uint8Array(n), push: new Uint8Array(n), inn: new Uint8Array(n), door: new Int16Array(n).fill(-1),
    block: new Uint8Array(n), tall: new Uint8Array(n), seen: new Uint8Array(n), pwc: new Uint8Array(n), dist: new Int16Array(n) };
  noiseStamp = new Uint32Array(n);
  doors = []; pws = []; things = []; enemies = []; spits = []; G.spitT = 0;
  stats = { kills: 0, killsT: 0, secrets: 0, secretsT: 0, ev: 0, evT: 0, time: 0 };
  const known = new Int8Array(n).fill(-1);
  const isW = (x, y) => x < 0 || y < 0 || x >= w || y >= h || isWallChar(g[y][x]);
  let start = null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = g[y][x], idx = y * w + x;
    if (ch in WALL_CHARS) { M.wall[idx] = WALL_CHARS[ch]; continue; }
    if (ch in PUSH_CHARS) { M.wall[idx] = PUSH_CHARS[ch]; M.push[idx] = 1; pws.push({ x, y, tex: PUSH_CHARS[ch], state: 0 }); stats.secretsT++; continue; }
    if (ch === '.') known[idx] = 0; else if (ch === ',') known[idx] = 1;
    else if (ch === 'D' || ch === '1' || ch === '2') {
      known[idx] = 1;
      M.door[idx] = doors.length;
      doors.push({ x, y, idx, vert: isW(x, y - 1) && isW(x, y + 1), lock: ch === 'D' ? 0 : +ch, open: 0, state: 0, timer: 0 });
    } else if ('^>v<'.includes(ch)) start = [x, y, { '^': -Math.PI / 2, '>': 0, 'v': Math.PI / 2, '<': Math.PI }[ch]];
    else if (ch in ENEMY_CHARS) {
      const [t, st] = ENEMY_CHARS[ch], D = EDEF[t];
      enemies.push({ t, x: x + 0.5, y: y + 0.5, hp: Math.round(D.hp * DIFFS[G.diff].hp), state: st, st: 0, anim: Math.random(), facing: 0,
        dx: 0, dy: 0, tx: -1, ty: -1, look: Math.random() * 0.2, cool: 0, phase: 'aim', shots: 0, moving: false, seen: false });
      stats.killsT++;
    } else if (STATIC_CHARS.includes(ch)) {
      things.push({ kind: 'static', ch, x: x + 0.5, y: y + 0.5 });
      if (BLOCKERS.includes(ch)) M.block[idx] = 1;
    } else if (PICKUP_CHARS.includes(ch)) {
      things.push({ kind: 'pickup', ch, x: x + 0.5, y: y + 0.5, taken: false });
      if (ch in EVIDENCE) stats.evT++;
    }
  }
  // trappor mellan våningar (dubbeldäckare): rutan man går in i -> rutan man hamnar på och riktningen
  M.stairs = new Map(); M.stairLinks = [];
  for (const [ax, ay, aox, aoy, aAng, bx, by, box, boy, bAng, aName, bName] of L.stairs || []) {
    M.stairs.set(ay * w + ax, [box + 0.5, boy + 0.5, bAng, bName || 'Övervåningen']);
    M.stairs.set(by * w + bx, [aox + 0.5, aoy + 0.5, aAng, aName || 'Undervåningen']);
    // för fiendernas vägkarta: från trappan a kommer man till bo, från b till ao
    M.stairLinks.push([ay * w + ax, boy * w + box], [by * w + bx, aoy * w + aox]);
  }
  // golvtyp (inne/ute) för rutor med föremål: närmaste kända golv vinner
  const q = [];
  for (let i2 = 0; i2 < n; i2++) if (known[i2] >= 0 && M.door[i2] < 0) q.push(i2);
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi], cx = c % w, cy = (c / w) | 0;
    for (const [ddx, ddy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + ddx, ny = cy + ddy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = ny * w + nx; if (known[ni] >= 0) continue;
      if (M.wall[ni] && !M.push[ni]) continue;
      known[ni] = known[c]; q.push(ni);
    }
  }
  for (let i2 = 0; i2 < n; i2++) M.inn[i2] = known[i2] === 1 ? 1 : 0;
  for (const p of pws) M.inn[p.y * w + p.x] = 1;
  // rum med eget golv och tak, t.ex. kyrkorummet: L.rooms = [[x0, y0, x1, y1, golv, tak]]
  M.room = new Uint8Array(n); M.roomTex = [null];
  for (const [x0, y0, x1, y1, f, c] of L.rooms || []) {
    const k = M.roomTex.length; M.roomTex.push([Tex.floors[f], Tex.floors[c]]);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (M.inn[y * w + x]) M.room[y * w + x] = k;
  }
  // höga fasader: väggar som gränsar till utomhusgolv
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const idx = y * w + x; if (!M.wall[idx]) continue;
    for (const [ddx, ddy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + ddx, ny = y + ddy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      // tåg (14, 15) är lika höga som en dörr även utomhus
      const ni = ny * w + nx; if (!M.wall[ni] && !M.inn[ni] && M.wall[idx] < 14) M.tall[idx] = 1;
    }
  }
  // fiendernas startriktning: längsta fria sträcka
  for (const e of enemies) {
    let best = 0, bestLen = -1; const ex = e.x | 0, ey = e.y | 0;
    [[1, 0], [0, 1], [-1, 0], [0, -1]].forEach(([ddx, ddy], k) => {
      let len = 0; while (len < 12 && enemyPassable(ex + ddx * (len + 1), ey + ddy * (len + 1))) len++;
      if (len > bestLen) { bestLen = len; best = k; }
    });
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    e.dx = dirs[best][0]; e.dy = dirs[best][1]; e.facing = Math.atan2(e.dy, e.dx);
  }
  buildLight();
  setupRide(L);
  P.x = start[0] + 0.5; P.y = start[1] + 0.5; P.a = start[2]; M.startA = start[2];
  P.keys = { '3': false, '4': false };
  G.flash = 0; flowT = 0;
}

function buildLight() {
  const L = M.L, w = M.w, lw = w * LMR, lh = M.h * LMR, n = lw * lh;
  const R = new Uint16Array(n), Gc = new Uint16Array(n), B = new Uint16Array(n);
  for (let ly = 0; ly < lh; ly++) for (let lx = 0; lx < lw; lx++) {
    const c = ((ly / LMR) | 0) * w + ((lx / LMR) | 0), a = M.inn[c] ? L.ambIn : L.ambOut, i = ly * lw + lx;
    R[i] = a[0]; Gc[i] = a[1]; B[i] = a[2];
  }
  for (const t of things) {
    if (t.ch !== 'L' && t.ch !== 'H' && t.ch !== '7') continue;
    // gatlykta, hänglampa och ljuskrona (levande ljus: varmare och lite svagare)
    const col = t.ch === 'L' ? [255, 176, 96] : t.ch === '7' ? [255, 170, 90] : [255, 196, 140];
    const rad = t.ch === 'L' ? 5.2 : t.ch === '7' ? 4.2 : 4.6, inten = t.ch === 'L' ? 1.7 : t.ch === '7' ? 1.3 : 1.45;
    const x0 = Math.max(0, Math.floor((t.x - rad) * LMR)), x1 = Math.min(lw - 1, Math.ceil((t.x + rad) * LMR));
    const y0 = Math.max(0, Math.floor((t.y - rad) * LMR)), y1 = Math.min(lh - 1, Math.ceil((t.y + rad) * LMR));
    for (let ly = y0; ly <= y1; ly++) for (let lx = x0; lx <= x1; lx++) {
      const px = (lx + 0.5) / LMR, py = (ly + 0.5) / LMR, d = Math.hypot(px - t.x, py - t.y);
      if (d >= rad) continue;
      const cell = (py | 0) * w + (px | 0); if (M.wall[cell]) continue;
      // skuggor: följ linjen från ljuset
      const steps = Math.ceil(d * 5); let blocked = false;
      for (let s = 1; s < steps; s++) {
        const k = s / steps, sx = t.x + (px - t.x) * k, sy = t.y + (py - t.y) * k;
        if (M.wall[(sy | 0) * w + (sx | 0)]) { blocked = true; break; }
      }
      if (blocked) continue;
      const f = (1 - d / rad); const a = f * f * inten, i = ly * lw + lx;
      R[i] = Math.min(900, R[i] + col[0] * a); Gc[i] = Math.min(900, Gc[i] + col[1] * a); B[i] = Math.min(900, B[i] + col[2] * a);
    }
  }
  M.lmW = lw; M.lmH = lh; M.lmR = R; M.lmG = Gc; M.lmB = B;
}
function lightAt(x, y) {
  let lx = (x * LMR) | 0, ly = (y * LMR) | 0;
  if (lx < 0) lx = 0; if (ly < 0) ly = 0; if (lx >= M.lmW) lx = M.lmW - 1; if (ly >= M.lmH) ly = M.lmH - 1;
  return ly * M.lmW + lx;
}

// ---------- Tågresan (L.ride) ----------
// Vagnarna står still i kartan; i stället rullar landskapet förbi i fönstren. R.S är hur långt tåget har
// rullat. När spelaren passerar C.trigger bromsar tåget in vid C.station, dörrarna öppnas och de som
// väntar på perrongen kliver på. Landskapet är lager på olika avstånd bakom glaset, så det får parallax.
let R = null, spanHX = NaN, spanHY = 0;
function hash1(n) { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); n ^= n >>> 15; return (n >>> 0) / 4294967296; }
function vnoise(x, seed) {
  const i = Math.floor(x), f = x - i, a = hash1(i * 7919 + seed), b = hash1((i + 1) * 7919 + seed);
  return a + (b - a) * f * f * (3 - 2 * f);
}
function rgb(r, g, b) {
  r = r < 0 ? 0 : r > 255 ? 255 : r | 0; g = g < 0 ? 0 : g > 255 ? 255 : g | 0; b = b < 0 ? 0 : b > 255 ? 255 : b | 0;
  return (0xff000000 | (b << 16) | (g << 8) | r) >>> 0;
}
function makeSign(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 48; const g = c.getContext('2d');
  g.fillStyle = '#1d3a6a'; g.fillRect(0, 0, 256, 48);
  g.fillStyle = '#e8eef8'; g.fillRect(4, 4, 248, 2); g.fillRect(4, 42, 248, 2);
  g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name.toUpperCase(), 128, 25);
  return new Uint32Array(g.getImageData(0, 0, 256, 48).data.buffer);
}
// rälsmullret är en ljudslinga: tysta den när fliken döljs, annars fortsätter den i bakgrunden
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden && R) Snd.hum(0); });
function setupRide(L) {
  Snd.hum(0);
  const C = L.ride; if (!C) { R = null; return; }
  R = { C, S: 0, v: C.speed, phase: 'run', t: 0, joint: 0, jolt: 0, open: 0, stS: -1e9, a: 0, squeal: false, spawned: false, done: false, humT: 0, sign: makeSign(C.station) };
  M.rdoor = new Uint8Array(M.w * M.h);
  // varje dörr: [x, y, vem, raden innanför dörren, vilken sida av tåget den sitter på (0 = norr)]
  R.doors = C.doors.map(([x, y, ch]) => {
    const sy = y > 0 && !M.wall[(y - 1) * M.w + x] ? y - 1 : y + 1;
    M.rdoor[y * M.w + x] = 1;
    return [x, y, ch, sy, sy > y ? 0 : 1];
  });
}
// tunnlar återkommer med jämna mellanrum; stationen läggs alltid utanför dem (se updateRide)
function inTunnel(s) {
  const T = R.C.tunnel; if (!T) return false;
  const k = s - T[0]; return k > 0 && (k % T[1]) < T[2];
}
// går någon tunnel in i sträckan [a, b]?
function tunnelBetween(a, b) {
  const T = R.C.tunnel; if (!T) return false;
  for (let k = Math.max(0, Math.floor((a - T[0] - T[2]) / T[1])); T[0] + k * T[1] <= b; k++) if (T[0] + k * T[1] + T[2] >= a) return true;
  return false;
}
function updateRide(dt) {
  if (!R) return;
  const C = R.C;
  if (R.phase === 'run' || R.phase === 'go') {
    R.v = Math.min(C.speed, R.v + dt * (R.phase === 'go' ? 1.8 : 6));
    if (R.phase === 'run' && !R.done && P.x >= C.trigger) {
      const dist = R.v * R.v / (2 * 1.7);
      let stop = R.S + dist;
      // hela tåget och perrongen (med marginal) ska stå utanför tunnlarna när det har stannat
      while (tunnelBetween(stop - 60, stop + M.w + 60)) stop += 25;
      R.a = R.v * R.v / (2 * (stop - R.S)); R.stS = stop + C.center; R.phase = 'brake';
      Snd.play('chime'); message(C.brakeMsg || 'Tåget bromsar in mot ' + C.station + '.'); G.msgT = 4;
    }
    R.S += R.v * dt;
  } else if (R.phase === 'brake') {
    const rest = R.stS - C.center - R.S;
    R.v = Math.max(0.35, Math.sqrt(Math.max(0, 2 * R.a * rest)));
    if (!R.squeal && R.v < 7) { R.squeal = true; Snd.play('brake', 0.9); }
    R.S = Math.min(R.stS - C.center, R.S + R.v * dt);
    if (rest <= 0.01) { R.S = R.stS - C.center; R.v = 0; R.phase = 'stop'; R.t = 0; }
  } else if (R.phase === 'stop') {
    R.t += dt;
    if (R.t > 1.2 && !R.open && !R.spawned) { R.open = 1; Snd.play('tdoor'); message('Dörrarna öppnas.'); }
    if (R.t > 2.8 && !R.spawned) {
      R.spawned = true;
      for (const [x, y, ch, sy] of R.doors) {
        const idx = sy * M.w + x;
        if (sy < 0 || sy >= M.h || M.wall[idx] || M.block[idx] || M.door[idx] >= 0) continue;
        const t = ENEMY_CHARS[ch][0], D = EDEF[t];
        enemies.push({ t, x: x + 0.5, y: sy + 0.5, hp: Math.round(D.hp * DIFFS[G.diff].hp), state: 'chase', st: 0, anim: Math.random(), facing: sy > y ? Math.PI / 2 : -Math.PI / 2,
          dx: 0, dy: sy > y ? 1 : -1, tx: -1, ty: -1, look: Math.random() * 0.2, cool: 1, phase: 'aim', shots: 0, moving: false, seen: true });
        stats.killsT++;
      }
      Snd.play('zgroan', 0.8);
    }
    if (R.t > 14 && R.open) { R.open = 0; Snd.play('tdoor'); }
    if (R.t > 16) { R.phase = 'go'; R.done = true; Snd.play('chime'); message(C.goMsg || 'Tåget rullar vidare.'); }
  }
  // skarvarna mellan rälerna: två boggier, och golvet rycker till
  R.joint += R.v * dt;
  if (R.joint >= 24) { R.joint -= 24; if (R.v > 2) { Snd.play('rail', Math.min(1, R.v / C.speed) * 0.7); R.jolt = 1; } }
  R.jolt = Math.max(0, R.jolt - dt * 5);
  R.humT -= dt;
  if (R.humT <= 0) { R.humT = 0.12; Snd.hum(R.v / C.speed, inTunnel(P.x + R.S)); }
}
function rideSway() {
  if (!R || G.mode !== 'play') return 0;
  const k = R.v / R.C.speed;
  return VH * (0.0028 * Math.sin(G.t * 1.9) * k + 0.0045 * R.jolt * R.jolt * k);
}
// Allt som bara beror på var strålen träffar glaset räknas en gång per kolumn (RC); per pixel jämförs
// bara höjder. Lager närmast först: väntande på perrongen, ledningsstolpar, skylt och lyktor,
// stationshus, granar, skogsbryn och åsar, sist himlen.
const RC = { hx: NaN, hy: NaN, side: 0, d: 1, kx: 0, s0: 0, blur: 0, station: false, tunnel: false, tS: 0, fig: NaN, pole: false, bldK: 0, starX: 0,
  signU: -1, signFrame: false, signPost: false, lamp: 0, bld: 0, bldWin: false, tN: 0, tTh: [0, 0, 0], tCx: [0, 0, 0], tC: [0, 0, 0], tS2: 0,
  forest: 0, cabin: false, hill: 0 };
function rideColumn(hx, hy) {
  const c = RC; c.hx = hx; c.hy = hy;
  const side = c.side = hy < P.y ? 0 : 1, seed = side * 5003;
  let d = Math.abs(hy - P.y); if (d < 0.05) d = 0.05; c.d = d;
  const kx = c.kx = (hx - P.x) / d, s0 = c.s0 = P.x + R.S, st = R.stS;
  c.blur = Math.min(1, R.v / 9);
  c.tS = s0 + kx * (d + 0.7); c.tunnel = inTunnel(c.tS);
  if (c.tunnel) return;
  c.station = Math.abs(s0 + kx * (d + 3) - st) < 80;
  c.fig = NaN;
  if (c.station && (R.phase === 'brake' || (R.phase === 'stop' && !R.spawned))) {
    const s = s0 + kx * (d + 0.6);
    for (const [x, , , , sd] of R.doors) {
      if (sd !== side) continue;
      const dx = s - (st - R.C.center + x + 0.72 + Math.sin(G.t * 1.3 + x) * 0.05);
      if (Math.abs(dx) < 0.21) { c.fig = dx; break; }
    }
  }
  { const s = s0 + kx * (d + 1.3); c.pole = ((s + seed) % 34 + 34) % 34 < 0.1 + R.v * 0.012; }
  c.signU = -1; c.signFrame = c.signPost = false; c.lamp = 0; c.bld = 0;
  if (c.station) {
    const ds = s0 + kx * (d + 2.6) - st;
    // söderut ligger öster till vänster i bild: vänd skylten så att den går att läsa från båda sidor
    if (Math.abs(ds) < 3) { const u = Math.min(255, ((ds + 3) / 6 * 256) | 0); c.signU = side ? 255 - u : u; }
    c.signFrame = Math.abs(ds) < 3.1; c.signPost = Math.abs(Math.abs(ds) - 2.6) < 0.05;
    if (Math.abs(ds) < 44) { const lp = ((ds % 11) + 11) % 11; c.lamp = lp < 0.08 ? 2 : lp < 0.35 ? 1 : 0; }
    const d2 = s0 + kx * (d + 14) - st;
    if (Math.abs(d2) < 18) {
      const wx = ((d2 + 18) % 2.4 + 2.4) % 2.4; c.bld = 1; c.bldWin = wx > 0.7 && wx < 1.7;
      c.bldK = Math.floor((d2 + 18) / 2.4) * 3 + seed;
    }
  }
  // granar: upp till tre kandidater runt strålens punkt
  {
    const s = c.tS2 = s0 + kx * (d + 9) + seed;
    const dens = c.station ? 0.1 : vnoise(s / 140, 21) < 0.32 ? 0.04 : 0.55, c0 = Math.floor(s / 1.7);
    c.tN = 0;
    for (let k = c0 - 1; k <= c0 + 1; k++) {
      if (hash1(k * 31 + 1) > dens) continue;
      c.tTh[c.tN] = 3 + hash1(k * 31 + 2) * 4; c.tCx[c.tN] = k * 1.7 + 0.85 + (hash1(k * 31 + 3) - 0.5) * 0.8; c.tC[c.tN] = k; c.tN++;
    }
  }
  {
    const s = s0 + kx * (d + 30) + seed;
    c.forest = 1.2 + vnoise(s / 7, 31) * 2.2 + vnoise(s * 1.9, 32) * 0.9 - (c.station ? 0 : vnoise(s / 140 - 0.3, 21) < 0.3 ? 0.6 : 0);
    c.cabin = hash1(Math.floor(s / 1.6) * 17 + 5) > 0.985;
  }
  { const s = s0 + kx * (d + 220) + seed; c.hill = 8 + vnoise(s / 90, 41) * 28 + vnoise(s / 23, 42) * 7; }
  c.starX = Math.floor(kx * 90 + (side ? 7000 : 0));
}
// Färgen i ett fönster: (hx, hy) är där strålen träffar glaset, zw höjden där (golvet 0, ögat 0,5).
function rideScene(hx, hy, zw) {
  const c = RC;
  if (hx !== c.hx || hy !== c.hy) rideColumn(hx, hy);
  const d = c.d, kz = (zw - 0.5) / d, s0 = c.s0, kx = c.kx, blur = c.blur, st = R.stS;
  if (c.tunnel) {
    const z = 0.5 + kz * (d + 0.7), s = c.tS;
    const n = (1 - blur) * (vnoise(s * 3, 5) * 14 + vnoise(s * 11, 6) * 6) + blur * 10 + vnoise(z * 5, 7) * 8;
    const lp = ((s % 18) + 18) % 18;
    if (z > 0.95 && z < 1.12 && lp < 0.4 + R.v * 0.04) return rgb(255, 214, 150);
    return rgb(18 + n, 17 + n, 16 + n);
  }
  // perrongen (i golvhöjd) eller banvallen och snön (lite lägre)
  let gL = 1e9, gc = 0;
  if (kz < 0) {
    const pL = 0.5 / -kz, sp = s0 + kx * pL;
    if (c.station && pL > d && pL < d + 3.4 && Math.abs(sp - st) < 46) {
      gL = pL;
      const e = pL - d;
      if (e < 0.18) gc = rgb(70, 68, 66);
      else if (e > 0.45 && e < 0.62) gc = rgb(196, 168, 52);
      else { const n = hash1(Math.floor(sp * 3) * 7 + Math.floor(e * 5)) * 14; gc = rgb(108 + n, 110 + n, 116 + n); }
    } else {
      gL = 0.95 / -kz;
      const sg = s0 + kx * gL, e = gL - d;
      if (e < 2.2) { const n = (1 - blur) * hash1(Math.floor(sg * 4) * 13 + Math.floor(e * 6)) * 30 + blur * 12 + (e * 7 % 1) * 10; gc = rgb(52 + n, 50 + n, 50 + n); }
      else {
        const f = Math.exp(-gL * 0.018), n = (1 - blur) * hash1(Math.floor(sg * 1.3) * 29 + Math.floor(gL * 0.7)) * 14;
        gc = rgb(48 + 100 * f + n, 56 + 104 * f + n, 84 + 106 * f + n);
      }
    }
  }
  let L = d + 0.6;
  if (gL < L) return gc;
  if (c.fig === c.fig) {
    const z = 0.5 + kz * L, dz = z - 0.97;
    if (z > 0 && z < 0.86) return rgb(34, 30, 28);
    if (c.fig * c.fig + dz * dz < 0.013) return rgb(52, 44, 40);
  }
  L = d + 1.3; if (gL < L) return gc;
  if (c.pole && 0.5 + kz * L < 4.2) return rgb(38, 40, 44);
  if (c.station) {
    L = d + 2.6; if (gL < L) return gc;
    const z = 0.5 + kz * L;
    if (c.signU >= 0 && z > 1.35 && z < 1.9) return R.sign[Math.min(47, ((1.9 - z) / 0.55 * 48) | 0) * 256 + c.signU];
    if (c.signFrame && z > 1.28 && z < 1.97) return rgb(30, 32, 36);
    if (c.signPost && z < 1.35) return rgb(36, 38, 42);
    if (c.lamp === 2 && z < 2.6) return rgb(36, 38, 42);
    if (c.lamp && z >= 2.6 && z < 2.72) return rgb(255, 236, 190);
    L = d + 14; if (gL < L) return gc;
    if (c.bld) {
      const z2 = 0.5 + kz * L;
      if (z2 < 4.4) {
        if (z2 > 3.6) return rgb(40, 30, 30);
        if (c.bldWin && ((z2 > 0.9 && z2 < 1.8) || (z2 > 2.5 && z2 < 3.3)) && hash1(c.bldK + (z2 > 2.2 ? 1 : 0)) > 0.35) return rgb(236, 196, 120);
        return rgb(120, 46, 36);
      }
    }
  }
  L = d + 9; if (gL < L) return gc;
  if (c.tN) {
    const z = 0.5 + kz * L, s = c.tS2;
    for (let i = 0; i < c.tN; i++) {
      const th = c.tTh[i]; if (z >= th || z < -0.4) continue;
      const half = (1 - z / th) * 0.75 + 0.03, dx = s - c.tCx[i];
      if (Math.abs(dx) >= half) continue;
      // grenvåningar: kanten är tandad, snö ligger på grenarnas ovansida
      const tier = (z * 2.2 + c.tC[i]) % 1;
      if (Math.abs(dx) > half * (0.55 + 0.45 * tier)) continue;
      const sn = tier > 0.8 && hash1(Math.floor(dx * 7) * 131 + Math.floor(z * 2.2) * 17 + c.tC[i]) > 0.45 ? 70 : 0;
      return rgb(14 + sn, 24 + sn, 22 + sn * 1.2);
    }
  }
  L = d + 30; if (gL < L) return gc;
  {
    const z = 0.5 + kz * L;
    if (z < c.forest) return c.cabin && z > 0.3 && z < 0.75 ? rgb(250, 200, 120) : rgb(12, 18, 22);
  }
  L = d + 220; if (gL < L) return gc;
  if (0.5 + kz * L < c.hill) return rgb(22, 28, 44);
  if (gL < 1e9) return gc;
  // natthimmel med stjärnor (de ligger oändligt långt bort och rör sig inte)
  if (hash1(c.starX * 4481 + Math.floor(kz * 90) * 977 + 3) > 0.994) return rgb(220, 226, 240);
  const t = Math.min(1, kz * 1.2);
  return rgb(26 - 16 * t, 34 - 20 * t, 58 - 30 * t);
}

// ---------- Rendering ----------
function shade(c, mr, mg, mb, ft, fr, fg, fb) {
  let r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
  if ((c >>> 24) !== 254) {
    r = (r * mr) >> 8; g = (g * mg) >> 8; b = (b * mb) >> 8;
    if (r > 255) r = 255; if (g > 255) g = 255; if (b > 255) b = 255;
  }
  r += ((fr - r) * ft) >> 8; g += ((fg - g) * ft) >> 8; b += ((fb - b) * ft) >> 8;
  return 0xff000000 | (b << 16) | (g << 8) | r;
}

function renderFloors(px, py, dx, dy, plx, ply) {
  const L = M.L, fT = Tex.floors[L.outFloor], iT = Tex.floors[L.inFloor], cT = Tex.floors[L.inCeil], sky = L.storm ? Tex.stormSky : Tex.sky;
  const fr = L.fog[0], fg = L.fog[1], fb = L.fog[2];
  const w = M.w, h = M.h, inn = M.inn, lmW = M.lmW, lmH = M.lmH, LR = M.lmR, LG = M.lmG, LB = M.lmB, room = M.room, roomTex = M.roomTex;
  const fl = (G.flash * 90) | 0;
  const rdx0 = dx - plx, rdy0 = dy - ply, rdx1 = dx + plx, rdy1 = dy + ply;
  const half = HALF | 0, IT = L.inTall;
  if (IT) renderHighCeiling(px, py, rdx0, rdy0, rdx1, rdy1, IT);
  for (let y = half; y < VH; y++) {
    const rowDist = HALF / (y - HALF + 0.5);
    const ft = ((1 - Math.exp(-rowDist * L.fogD)) * 256) | 0;
    const sx = rowDist * (rdx1 - rdx0) / W, sy = rowDist * (rdy1 - rdy0) / W;
    let fx = px + rowDist * rdx0, fy = py + rowDist * rdy0;
    const cyRow = VH - 1 - y, skyRow = ((cyRow * SKYH / HALF) | 0) * SKYW;
    let o = y * W, oc = cyRow * W;
    for (let x = 0; x < W; x++, fx += sx, fy += sy, o++, oc++) {
      // hoppa över pixlar som väggar och överstycken redan har ritat
      const needF = !(y >= finS[x] && y < finE[x]);
      const needC = !IT && !((cyRow >= finS[x] && cyRow < finE[x]) || (cyRow >= linS[x] && cyRow < linE[x]));
      if (!needF && !needC) continue;
      if (fx < 0 || fy < 0 || fx >= w || fy >= h) { if (needF) buf[o] = 0xff000000 | (fb << 16) | (fg << 8) | fr; if (needC) buf[oc] = sky[skyRow + colSky[x]]; continue; }
      const cx = fx | 0, cy = fy | 0, idx = cy * w + cx;
      const ti = ((((fy - cy) * TEX) | 0) << 7) + (((fx - cx) * TEX) | 0);
      let lx = (fx * LMR) | 0, ly = (fy * LMR) | 0; if (lx >= lmW) lx = lmW - 1; if (ly >= lmH) ly = lmH - 1;
      const li = ly * lmW + lx;
      const mr = LR[li] + fl, mg = LG[li] + fl, mb = LB[li] + fl;
      if (inn[idx]) {
        const rk = room[idx], rT = rk ? roomTex[rk] : null;
        if (needF) buf[o] = shade((rT ? rT[0] : iT)[ti], mr, mg, mb, ft, fr, fg, fb);
        if (needC) buf[oc] = shade((rT ? rT[1] : cT)[ti], (mr * 3) >> 2, (mg * 3) >> 2, (mb * 3) >> 2, ft, fr, fg, fb);
      } else {
        if (needF) buf[o] = shade(fT[ti], mr, mg, mb, ft, fr, fg, fb);
        if (needC) buf[oc] = sky[skyRow + colSky[x]];
      }
    }
  }
}

function facadeTexFor(wt, story, hw, cell) {
  const set = Tex.facade[wt];
  const lit = ((cell * 7 + story * 13) % 5) === 0 ? 1 : 0;
  if (story === 0) return set.ground[lit];
  if (story === hw - 1) return set.top[lit];
  return set.mid[lit];
}

// Ritar en vertikal väggremsa från höjd z0 till z1 (i rutenheter).
function wallSpan(x, dist, z0, z1, clip, texMode, wt, cell, u, li, sideMul, indoorAmb) {
  const L = M.L, lh = VH / dist, yb = HALF + lh * 0.5;
  let ys = Math.ceil(yb - lh * z1 - 0.5), ye = Math.ceil(yb - lh * z0 - 0.5);
  const cs = Math.ceil(clip - 0.5); if (ys < cs) ys = cs; if (ys < 0) ys = 0; if (ye > VH) ye = VH; if (ye > spanMaxY) ye = spanMaxY;
  if (ys >= ye) { spanS = spanE = 0; spanHX = NaN; return; }
  spanS = ys; spanE = ye;
  const ft = ((1 - Math.exp(-dist * L.fogD)) * 256) | 0;
  const fr = L.fog[0], fg = L.fog[1], fb = L.fog[2];
  const fl = (G.flash * 90) | 0;
  const amb = indoorAmb ? L.ambIn : L.ambOut;
  const lr = M.lmR[li], lg = M.lmG[li], lb = M.lmB[li];
  const tu = Math.min(TEX - 1, (u * TEX) | 0);
  const IT = indoorAmb && texMode !== 1 ? L.inTall : 0;
  const hw = IT ? 1 : Math.max(1, Math.ceil(z1 - 0.001));
  const ride = R && texMode === 3 && spanHX === spanHX;
  let story = -1, tex = null, mr = 0, mg = 0, mb = 0;
  for (let y = ys; y < ye; y++) {
    const z = IT ? (yb - y - 0.5) / lh / IT : (yb - y - 0.5) / lh;
    let s = z | 0; if (s < 0) s = 0; if (s > hw - 1) s = hw - 1;
    if (s !== story) {
      story = s;
      if (texMode === 1) tex = Tex.door[wt];
      else if (texMode === 2) tex = Tex.jamb;
      else if (texMode === 3) tex = R && M.rdoor[cell] ? Tex.trainDoor[R.open] : Tex.interior[wt][cell % 2];
      else tex = facadeTexFor(wt, s, hw, cell);
      const fall = s === 0 ? 1 : (s === 1 ? 0.5 : 0.28);
      mr = ((amb[0] + (lr - amb[0]) * fall) * sideMul + fl) | 0;
      mg = ((amb[1] + (lg - amb[1]) * fall) * sideMul + fl) | 0;
      mb = ((amb[2] + (lb - amb[2]) * fall) * sideMul + fl) | 0;
    }
    let v = ((1 - (z - s)) * TEX) | 0; if (v > TEX - 1) v = TEX - 1; if (v < 0) v = 0;
    const c = tex[(v << 7) + tu];
    buf[y * W + x] = ride && (c >>> 24) === 253 ? rideScene(spanHX, spanHY, (yb - y - 0.5) / lh) : shade(c, mr, mg, mb, ft, fr, fg, fb);
  }
  spanHX = NaN;
}

// överstycke ovanför en dörr på banor med högre tak (L.inTall): väggen mellan dörrens överkant och taket
function lintel(x, t, clip, mx, my, vert, rdx, rdy, px, py) {
  const w = M.w, idx = my * w + mx;
  const wt = vert ? (M.wall[idx - w] || M.wall[idx + w]) : (M.wall[idx - 1] || M.wall[idx + 1]);
  const hx = px + rdx * t, hy = py + rdy * t, u = vert ? hy - Math.floor(hy) : hx - Math.floor(hx);
  wallSpan(x, t, 1, M.L.inTall, clip, 3, wt || 1, idx, u, lightAt(hx - rdx * 0.05, hy - rdy * 0.05), vert ? 1 : 0.8, 1);
}

function renderWalls(px, py, dx, dy, plx, ply) {
  const w = M.w, h = M.h;
  const startIdx = (py | 0) * w + (px | 0);
  for (let x = 0; x < W; x++) {
    const camX = 2 * (x + 0.5) / W - 1;
    const rdx = dx + plx * camX, rdy = dy + ply * camX;
    let mapX = px | 0, mapY = py | 0;
    const ddx = rdx === 0 ? 1e30 : Math.abs(1 / rdx), ddy = rdy === 0 ? 1e30 : Math.abs(1 / rdy);
    let stepX, stepY, sdx, sdy;
    if (rdx < 0) { stepX = -1; sdx = (px - mapX) * ddx; } else { stepX = 1; sdx = (mapX + 1 - px) * ddx; }
    if (rdy < 0) { stepY = -1; sdy = (py - mapY) * ddy; } else { stepY = 1; sdy = (mapY + 1 - py) * ddy; }
    let indoor = M.inn[startIdx], clip = 0, dist = 0, side = 0, prevIdx = startIdx;
    clipD[x] = 1e9; clipY[x] = 0; occD[x] = 1e9; finS[x] = finE[x] = linS[x] = linE[x] = 0;
    let hitT = 60, hitDone = false, low = false, lowS = 0, lowE = 0, lowT = 0;
    spanMaxY = 1e9;
    for (let it = 0; it < 256; it++) {
      if (sdx < sdy) { dist = sdx; sdx += ddx; mapX += stepX; side = 0; } else { dist = sdy; sdy += ddy; mapY += stepY; side = 1; }
      if (mapX < 0 || mapY < 0 || mapX >= w || mapY >= h) { hitT = dist; break; }
      const idx = mapY * w + mapX; M.seen[idx] = 1;
      const wt = M.wall[idx];
      if (wt) {
        hitT = dist;
        const hx = px + rdx * dist, hy = py + rdy * dist;
        let u = side === 0 ? hy - Math.floor(hy) : hx - Math.floor(hx);
        if ((side === 0 && rdx > 0) || (side === 1 && rdy < 0)) u = 1 - u;
        const li = side === 0 ? lightAt(hx - stepX * 0.1, hy) : lightAt(hx, hy - stepY * 0.1);
        const sideMul = side ? 0.8 : 1;
        const jamb = M.door[prevIdx] >= 0;
        const hw = indoor ? (M.L.inTall || 1) : (M.tall[idx] ? (M.L.tall || TALL) : 1);
        const mode = jamb ? 2 : (indoor ? 3 : 0);
        // tåg utomhus (14, 15) är bara en ruta höga: det som står bakom ritas ovanför taket
        if (!indoor && wt >= 14) {
          if (low) { prevIdx = idx; continue; } // ett tåg längre bort syns aldrig över det närmaste
          wallSpan(x, dist, 0, hw, clip, mode, wt, idx, u, li, sideMul, indoor);
          low = true; lowS = spanS; lowE = spanE; lowT = dist;
          if (spanS <= 0) { hitDone = true; break; }
          spanMaxY = spanS; prevIdx = idx; continue;
        }
        if (side === 1 && R) { spanHX = hx; spanHY = hy; }
        wallSpan(x, dist, 0, hw, clip, mode, wt, idx, u, li, sideMul, indoor);
        if (low) { if (linE[x] === 0) { linS[x] = spanS; linE[x] = spanE; } } else { finS[x] = spanS; finE[x] = spanE; }
        hitDone = true; break;
      }
      const ci = M.inn[idx];
      if (ci !== indoor) {
        const lh = VH / dist;
        if (!indoor) {
          // utomhus -> inomhus: rita fasaden ovanför dörröppningen (överstycke)
          const hx = px + rdx * dist, hy = py + rdy * dist;
          let u = side === 0 ? hy - Math.floor(hy) : hx - Math.floor(hx);
          if ((side === 0 && rdx > 0) || (side === 1 && rdy < 0)) u = 1 - u;
          let lt = 0;
          if (mapY > 0 && M.wall[idx - w]) lt = M.wall[idx - w]; else if (mapY < h - 1 && M.wall[idx + w]) lt = M.wall[idx + w];
          else if (mapX > 0 && M.wall[idx - 1]) lt = M.wall[idx - 1]; else if (mapX < w - 1 && M.wall[idx + 1]) lt = M.wall[idx + 1];
          if (!lt) lt = 1;
          const li = side === 0 ? lightAt(hx - stepX * 0.1, hy) : lightAt(hx, hy - stepY * 0.1);
          wallSpan(x, dist, 1, M.L.tall || TALL, clip, 0, lt, idx, u, li, side ? 0.8 : 1, 0);
          if (linE[x] === 0) { linS[x] = spanS; linE[x] = spanE; }
        }
        const ct = HALF - lh * 0.5;
        if (ct > clip) clip = ct;
        if (clipD[x] > 1e8) { clipD[x] = dist; clipY[x] = ct; }
        indoor = ci;
      }
      if (M.pwc[idx]) {
        const pw = pws.find(p => p.state === 1);
        if (pw) {
          const bx = pw.bx, by = pw.by;
          let t1 = (bx - px) / rdx, t2 = (bx + 1 - px) / rdx; if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; }
          let t3 = (by - py) / rdy, t4 = (by + 1 - py) / rdy; if (t3 > t4) { const tt = t3; t3 = t4; t4 = tt; }
          const te = Math.max(t1, t3), tx = Math.min(t2, t4);
          if (te <= tx && te > 0.01) {
            const sd = t1 > t3 ? 0 : 1;
            const hx = px + rdx * te, hy = py + rdy * te;
            let u = sd === 0 ? hy - by : hx - bx; u = Math.min(0.999, Math.max(0, u));
            if ((sd === 0 && rdx > 0) || (sd === 1 && rdy < 0)) u = 0.999 - u;
            const li = lightAt(hx - rdx * 0.05, hy - rdy * 0.05);
            hitT = te;
            wallSpan(x, te, 0, 1, clip, pw.mode, pw.tex, pw.y * w + pw.x, u, li, sd ? 0.8 : 1, pw.mode === 3 ? 1 : 0); finS[x] = spanS; finE[x] = spanE;
            hitDone = true; break;
          }
        }
      }
      const di = M.door[idx];
      if (di >= 0) {
        const d = doors[di];
        let t, hit;
        if (d.vert) { t = (mapX + 0.5 - px) / rdx; hit = py + t * rdy - mapY; }
        else { t = (mapY + 0.5 - py) / rdy; hit = px + t * rdx - mapX; }
        if (M.L.inTall && t > 0) lintel(x, t, clip, mapX, mapY, d.vert, rdx, rdy, px, py);
        if (M.L.inTall && t > 0 && occD[x] > 1e8) { occD[x] = t; clip = Math.max(clip, HALF - (VH / t) * 0.5); if (clipD[x] > 1e8) { clipD[x] = t; clipY[x] = clip; } }
        if (t > 0 && hit >= 0 && hit < 1 && hit >= d.open) {
          hitT = t;
          const hx = px + rdx * t, hy = py + rdy * t;
          wallSpan(x, t, 0, 1, clip, 1, d.lock, idx, hit - d.open, lightAt(hx - rdx * 0.05, hy - rdy * 0.05), d.vert ? 1 : 0.8, 1); finS[x] = spanS; finE[x] = spanE;
          hitDone = true; break;
        }
      }
      prevIdx = idx;
    }
    if (low) { finS[x] = lowS; finE[x] = lowE; hitT = lowT; }
    spanMaxY = 1e9;
    zbuf[x] = hitT;
    void hitDone;
  }
}

function enemyTex(e) {
  const D = ED(e), S = Spr.enemy[D.spr];
  switch (e.state) {
    case 'dead': return S.dead;
    case 'dying': return S.die[Math.min(2, (e.st / (D.boss ? 0.4 : 0.15)) | 0)];
    case 'pain': return S.pain;
    case 'attack': return e.phase === 'fire' ? S.fire : S.aim;
    case 'stand': case 'react': return S.stand;
    default: return e.moving ? S.walk[((e.anim * 6) | 0) % 4] : S.stand;
  }
}

const spriteList = [];
function renderSprites(px, py, dx, dy, plx, ply) {
  spriteList.length = 0;
  for (const t of things) {
    if (t.taken) continue;
    const ddx = t.x - px, ddy = t.y - py; const d2 = ddx * ddx + ddy * ddy; if (d2 > 1600) continue;
    spriteList.push({ x: t.x, y: t.y, d2, tex: t.kind === 'static' ? Spr.statics[t.ch] : Spr.pickups[t.ch], scale: 1, lift: (t.ch === 'H' || t.ch === '7') && M.L.inTall ? M.L.inTall - 1 : 0 });
  }
  for (const e of enemies) {
    const ddx = e.x - px, ddy = e.y - py; const d2 = ddx * ddx + ddy * ddy; if (d2 > 1600) continue;
    spriteList.push({ x: e.x, y: e.y, d2, tex: enemyTex(e), scale: 1, lift: 0, e });
  }
  for (const s of spits) { const ddx = s.x - px, ddy = s.y - py; spriteList.push({ x: s.x, y: s.y, d2: ddx * ddx + ddy * ddy, tex: Spr.spit, scale: 1, lift: 0 }); }
  spriteList.sort((a, b) => b.d2 - a.d2);
  const invDet = 1 / (plx * dy - dx * ply);
  const L = M.L, fr = L.fog[0], fg = L.fog[1], fb = L.fog[2], fl = (G.flash * 90) | 0;
  for (const s of spriteList) {
    const rx = s.x - px, ry = s.y - py;
    const tX = invDet * (dy * rx - dx * ry), tY = invDet * (-ply * rx + plx * ry);
    if (tY <= 0.15) continue;
    const scrX = (W / 2) * (1 + tX / tY), lh = VH / tY, size = lh * s.scale;
    const yBot = HALF + lh * (0.5 - s.lift), yTop = yBot - size, x0 = scrX - size / 2;
    let xs = Math.ceil(x0 - 0.5), xe = Math.ceil(x0 + size - 0.5);
    if (xs < 0) xs = 0; if (xe > W) xe = W; if (xs >= xe) continue;
    let ys = Math.ceil(yTop - 0.5), ye = Math.ceil(yBot - 0.5); if (ys < 0) ys = 0; if (ye > VH) ye = VH;
    const li = lightAt(s.x, s.y);
    const mr = M.lmR[li] + fl, mg = M.lmG[li] + fl, mb = M.lmB[li] + fl;
    const ft = ((1 - Math.exp(-tY * L.fogD)) * 256) | 0;
    const tex = s.tex, inv = SPR / size;
    for (let x = xs; x < xe; x++) {
      if (tY >= zbuf[x]) continue;
      let tu = ((x + 0.5 - x0) * inv) | 0; if (tu < 0) tu = 0; if (tu > SPR - 1) tu = SPR - 1;
      const ct = tex.top[tu]; if (ct < 0) continue;
      let y0 = ys; if (tY > clipD[x]) { const cy = Math.ceil(clipY[x] - 0.5); if (cy > y0) y0 = cy; }
      const yc0 = Math.ceil(yTop + ct / inv - 0.5); if (yc0 > y0) y0 = yc0;
      let y1 = Math.ceil(yTop + (tex.bot[tu] + 1) / inv - 0.5); if (y1 > ye) y1 = ye;
      for (let y = y0; y < y1; y++) {
        let tv = ((y + 0.5 - yTop) * inv) | 0; if (tv > SPR - 1) tv = SPR - 1;
        const c = tex[(tv << 7) + tu];
        if ((c >>> 24) < 128) continue;
        buf[y * W + x] = shade(c, mr, mg, mb, ft, fr, fg, fb);
      }
    }
  }
}

// tak på höjden IT (ögat sitter på 0,5): raden r ligger på avståndet (IT - 0,5) * VH / (HALF - r)
function renderHighCeiling(px, py, rdx0, rdy0, rdx1, rdy1, IT) {
  const L = M.L, cT = Tex.floors[L.inCeil], sky = L.storm ? Tex.stormSky : Tex.sky, fr = L.fog[0], fg = L.fog[1], fb = L.fog[2];
  const w = M.w, h = M.h, inn = M.inn, room = M.room, roomTex = M.roomTex, lmW = M.lmW, lmH = M.lmH, LR = M.lmR, LG = M.lmG, LB = M.lmB, fl = (G.flash * 90) | 0;
  for (let r = 0; r < (HALF | 0); r++) {
    const rowDist = (IT - 0.5) * VH / (HALF - r - 0.5);
    const ft = ((1 - Math.exp(-rowDist * L.fogD)) * 256) | 0;
    const sx = rowDist * (rdx1 - rdx0) / W, sy = rowDist * (rdy1 - rdy0) / W;
    let fx = px + rowDist * rdx0, fy = py + rowDist * rdy0, o = r * W;
    const skyRow = ((r * SKYH / HALF) | 0) * SKYW;
    for (let x = 0; x < W; x++, fx += sx, fy += sy, o++) {
      if ((r >= finS[x] && r < finE[x]) || rowDist >= occD[x]) continue;
      if (fx < 0 || fy < 0 || fx >= w || fy >= h) { buf[o] = sky[skyRow + colSky[x]]; continue; }
      const cx = fx | 0, cy = fy | 0, idx = cy * w + cx;
      if (!inn[idx]) { buf[o] = sky[skyRow + colSky[x]]; continue; }
      const ti = ((((fy - cy) * TEX) | 0) << 7) + (((fx - cx) * TEX) | 0);
      let lx = (fx * LMR) | 0, ly = (fy * LMR) | 0; if (lx >= lmW) lx = lmW - 1; if (ly >= lmH) ly = lmH - 1;
      const li = ly * lmW + lx;
      // rum med eget tak (L.rooms) gäller även när taket är högt
      const rk = room[idx];
      buf[o] = shade((rk ? roomTex[rk][1] : cT)[ti], ((LR[li] + fl) * 3) >> 2, ((LG[li] + fl) * 3) >> 2, ((LB[li] + fl) * 3) >> 2, ft, fr, fg, fb);
    }
  }
}

function renderWorld() {
  HALF = VH / 2 + rideSway();
  RC.hx = NaN; // landskapet har flyttat sig sedan förra bilden
  const dx = Math.cos(P.a), dy = Math.sin(P.a), plx = -dy * FOVP, ply = dx * FOVP;
  for (let x = 0; x < W; x++) {
    const camX = 2 * (x + 0.5) / W - 1;
    const ang = Math.atan2(dy + ply * camX, dx + plx * camX);
    colSky[x] = ((((ang / TAU) + 1) * SKYW) | 0) % SKYW;
  }
  renderWalls(P.x, P.y, dx, dy, plx, ply);
  renderFloors(P.x, P.y, dx, dy, plx, ply);
  renderSprites(P.x, P.y, dx, dy, plx, ply);
  ctx.putImageData(img, 0, 0);
}

// ---------- Snö ----------
const snow = [];
for (let i = 0; i < 220; i++) snow.push({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, ph: Math.random() * 6 });
let lastSnowA = 0;
function drawSnow(dt) {
  if (!M.L.snow) return;
  const indoor = M.inn[(P.y | 0) * M.w + (P.x | 0)];
  let da = P.a - lastSnowA; lastSnowA = P.a; if (da > Math.PI) da -= TAU; if (da < -Math.PI) da += TAU;
  ctx.fillStyle = '#e8eef8';
  // snöstorm (L.storm): vinden kommer från ett fast håll i världen, så snön far åt olika håll beroende på hur man vänder sig
  const storm = M.L.storm, wind = storm ? Math.sin(P.a - 0.6) * 0.45 : 0, fall = storm ? 0.22 : 0.08;
  for (const s of snow) {
    s.y += dt * fall * s.z; s.x += dt * 0.012 * Math.sin(G.t * 0.7 + s.ph) + dt * wind * s.z - da * 0.75 * s.z;
    if (s.y > 1) { s.y -= 1; s.x = Math.random(); }
    s.x = ((s.x % 1) + 1) % 1;
    if (indoor) continue;
    ctx.globalAlpha = 0.25 + 0.55 * s.z;
    const r = Math.max(1, s.z * W / 400);
    if (!storm) { ctx.fillRect(s.x * W, s.y * VH, r, r); continue; }
    const sl = Math.max(r, Math.abs(wind) * r * 5);
    for (let k = 0; k < 3; k++) ctx.fillRect(((s.x + k * 0.37) % 1) * W, ((s.y + k * 0.53) % 1) * VH, sl, r);
  }
  ctx.globalAlpha = 1;
}

// ---------- Vapen i bild ----------
function drawWeapon() {
  const fr = Spr.weapons[P.cur];
  let f = 0;
  const rate = WEP[P.cur].rate;
  if (P.atkT < rate) {
    const k = P.atkT / rate;
    if (P.cur === 0) f = 1 + Math.min(2, (k * 3) | 0);
    else if (P.cur === 3) f = k < 0.6 ? 1 + P.lmgAlt : 0;
    else f = k < 0.35 ? 1 : (k < 0.8 ? 2 : 0);
  }
  const fw = fr[f] || fr[0];
  const k = VH * 0.74 / Spr.WV_H;
  const bx = Math.cos(P.bob) * 7 * P.moving, by = Math.abs(Math.sin(P.bob)) * 7 * P.moving;
  // kornet ska ligga strax under siktet; annars skymmer vapnet målet och mynningsflamman hamnar ovanför fienden
  const drop = Math.max(0, HALF + VH * 0.03 - (VH - Spr.WV_H * k + 4 * k + gunTopRow(P.cur) * k));
  const x = W / 2 - Spr.WV_W * k / 2 + bx * k, y = VH - Spr.WV_H * k + by * k + 4 * k + drop;
  const li = lightAt(P.x, P.y);
  const lum = (M.lmR[li] + M.lmG[li] + M.lmB[li]) / 3 / 256;
  const b = Math.max(0.8, Math.min(1.35, lum * 1.1 + 0.5 + G.flash * 0.5));
  if ('filter' in ctx) ctx.filter = `brightness(${b.toFixed(2)})`;
  ctx.drawImage(fw.base, x, y, Spr.WV_W * k, Spr.WV_H * k);
  if ('filter' in ctx) ctx.filter = 'none';
  if (fw.flash) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(fw.flash, x, y, Spr.WV_W * k, Spr.WV_H * k); ctx.globalCompositeOperation = 'source-over'; }
}

// översta synliga raden i vapnets viloruta, i vapenbildens pixlar
const gunTopCache = [];
function gunTopRow(i) {
  if (gunTopCache[i] !== undefined) return gunTopCache[i];
  const c = Spr.weapons[i][0].base, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let top = 0;
  outer: for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 20) { top = y; break outer; }
  return (gunTopCache[i] = top);
}

// ---------- HUD ----------
const FONT = '"Segoe UI", Roboto, Helvetica, Arial, sans-serif';
function hudPanel(g, x, y, w, h) {
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, 'rgba(40,60,90,0.55)'); gr.addColorStop(1, 'rgba(10,16,26,0.75)');
  g.fillStyle = gr; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, 6); else g.rect(x, y, w, h); g.fill();
  g.strokeStyle = 'rgba(120,170,230,0.25)'; g.lineWidth = 1; g.stroke();
}
function hudText(g, label, value, x, y, w, col) {
  g.fillStyle = 'rgba(160,190,230,0.75)'; g.font = `700 9px ${FONT}`; g.textAlign = 'center'; g.fillText(label, x + w / 2, y + 16);
  g.fillStyle = col || '#f2f6ff'; g.font = `800 26px ${FONT}`; g.fillText(value, x + w / 2, y + 50);
}
function weaponSilhouette(g, i, x, y) {
  g.save(); g.translate(x, y); g.fillStyle = '#dfe8f5';
  if (i === 0) { g.beginPath(); g.moveTo(0, 6); g.lineTo(34, 2); g.lineTo(46, 6); g.lineTo(34, 10); g.closePath(); g.fill(); g.fillRect(-14, 3, 16, 6); }
  else if (i === 1) { g.fillRect(0, 0, 34, 9); g.beginPath(); g.moveTo(4, 9); g.lineTo(14, 9); g.lineTo(10, 26); g.lineTo(0, 26); g.fill(); }
  else if (i === 2) { g.fillRect(-14, 2, 16, 8); g.fillRect(0, 0, 50, 8); g.fillRect(50, 2, 14, 3); g.fillRect(20, 8, 7, 14); g.fillRect(12, -5, 12, 5); g.fillRect(8, 8, 6, 10); }
  else { g.fillRect(-14, 2, 16, 9); g.fillRect(0, 0, 56, 10); g.fillRect(56, 3, 16, 4); g.fillRect(18, 10, 18, 14); g.fillRect(8, 10, 6, 10); g.fillRect(44, 10, 2, 12); g.fillRect(48, 10, 2, 12); }
  g.restore();
}
function drawHUD() {
  const s = W / 640;
  ctx.save(); ctx.translate(0, VH); ctx.scale(s, s);
  const bg = ctx.createLinearGradient(0, 0, 0, 80); bg.addColorStop(0, '#16202e'); bg.addColorStop(1, '#070b11');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 640, 80);
  ctx.fillStyle = '#2f6fc0'; ctx.fillRect(0, 0, 640, 2);
  hudPanel(ctx, 6, 6, 62, 68); hudText(ctx, 'UPPDRAG', String(G.level + 1), 6, 6, 62);
  hudPanel(ctx, 74, 6, 124, 68); hudText(ctx, 'POÄNG', String(G.score), 74, 6, 124);
  hudPanel(ctx, 204, 6, 48, 68); hudText(ctx, 'LIV', String(G.lives), 204, 6, 48);
  const tier = P.health >= 86 ? 0 : P.health >= 71 ? 1 : P.health >= 56 ? 2 : P.health >= 41 ? 3 : P.health >= 26 ? 4 : P.health >= 11 ? 5 : 6;
  Spr.drawFace(ctx, 258, 4, 68, 72, tier, P.look, P.grinT > 0, P.health <= 0);
  hudPanel(ctx, 332, 6, 90, 68);
  hudText(ctx, 'HÄLSA', P.health + '%', 332, 6, 90, P.health <= 25 ? (G.t % 0.6 < 0.3 ? '#ff5050' : '#ffb0b0') : '#f2f6ff');
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(342, 62, 70, 4);
  ctx.fillStyle = P.health > 50 ? '#40c070' : P.health > 25 ? '#e0b030' : '#e04040'; ctx.fillRect(342, 62, 70 * P.health / 100, 4);
  hudPanel(ctx, 428, 6, 70, 68); hudText(ctx, 'SKOTT', String(P.ammo), 428, 6, 70, P.ammo === 0 ? '#ff7070' : null);
  hudPanel(ctx, 504, 6, 28, 68);
  ctx.fillStyle = P.keys['3'] ? '#e02a30' : 'rgba(255,255,255,0.08)'; ctx.fillRect(510, 14, 16, 24);
  ctx.fillStyle = P.keys['4'] ? '#2a70e8' : 'rgba(255,255,255,0.08)'; ctx.fillRect(510, 44, 16, 24);
  hudPanel(ctx, 538, 6, 96, 68);
  weaponSilhouette(ctx, P.cur, 560, 26);
  ctx.fillStyle = 'rgba(160,190,230,0.85)'; ctx.font = `700 9px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(WEP[P.cur].name.toUpperCase(), 586, 68);
  ctx.restore();
}
function drawOverlays() {
  // kort mörkläggning när man tar en trappa
  if (G.stairT > 0) { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, G.stairT * 2.6)})`; ctx.fillRect(0, 0, W, VH); }
  // galla i ansiktet: grönt skimmer som klingar av
  if (G.spitT > 0) { ctx.fillStyle = `rgba(110,170,20,${Math.min(0.35, G.spitT * 0.35)})`; ctx.fillRect(0, 0, W, VH); }
  // nedräkning till avgång (L.depart sekunder)
  if (M.L.depart && G.mode === 'play') {
    const left = Math.max(0, M.L.depart - stats.time), m = (left / 60) | 0, sec = (left % 60) | 0;
    const warn = left < 20 && (G.t % 0.5) < 0.25;
    textCenter(`${M.L.departName || 'Tåget'} avgår om ${m}:${String(sec).padStart(2, '0')}`, 46, 15, warn ? '#ff7060' : '#ffe8a0', 800);
  }
  // sikte
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; const cs = Math.max(1, W / 512);
  ctx.fillRect(W / 2 - cs, HALF - cs, cs * 2, cs * 2);
  if (P.hurtT > 0) {
    const a = Math.min(0.55, P.hurtT * 1.4);
    const gr = ctx.createRadialGradient(W / 2, HALF, VH * 0.2, W / 2, HALF, VH * 0.8);
    gr.addColorStop(0, `rgba(200,0,0,${a * 0.3})`); gr.addColorStop(1, `rgba(200,0,0,${a})`);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, VH);
  }
  if (P.pickT > 0) { ctx.fillStyle = `rgba(255,220,120,${P.pickT * 0.6})`; ctx.fillRect(0, 0, W, VH); }
  if (P.health <= 25 && P.health > 0) {
    const gr = ctx.createRadialGradient(W / 2, HALF, VH * 0.35, W / 2, HALF, VH * 0.85);
    gr.addColorStop(0, 'rgba(120,0,0,0)'); gr.addColorStop(1, `rgba(120,0,0,${0.25 + 0.15 * Math.sin(G.t * 5)})`);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, VH);
  }
  if (G.msgT > 0) {
    const s = W / 640;
    ctx.font = `700 ${Math.round(13 * s)}px ${FONT}`; ctx.textAlign = 'left';
    ctx.globalAlpha = Math.min(1, G.msgT * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(G.msg, 13 * s, 23 * s);
    ctx.fillStyle = '#f4f0e0'; ctx.fillText(G.msg, 12 * s, 22 * s);
    ctx.globalAlpha = 1;
  }
}
function drawAutomap() {
  const cell = Math.floor(Math.min((W - 40) / M.w, (VH - 40) / M.h));
  const ox = (W - cell * M.w) / 2, oy = (VH - cell * M.h) / 2;
  ctx.fillStyle = 'rgba(4,8,14,0.82)'; ctx.fillRect(0, 0, W, VH);
  const cols = ['', '#c48a3e', '#98402e', '#d6b054', '#d6c6a8', '#cab084', '#b49668', '#84402e', '#30c060', '#80281f', '#cea856', '#9aa4aa', '#6a747a', '#6a5a4a', '#3c4a5c', '#30c060'];
  for (let y = 0; y < M.h; y++) for (let x = 0; x < M.w; x++) {
    const i = y * M.w + x; if (!M.seen[i]) continue;
    if (M.wall[i]) ctx.fillStyle = cols[M.wall[i]] || '#888888';
    else if (M.door[i] >= 0) { const d = doors[M.door[i]]; ctx.fillStyle = d.lock === 1 ? '#e02a30' : d.lock === 2 ? '#2a70e8' : '#8a5a30'; }
    else ctx.fillStyle = M.inn[i] ? '#2a2a30' : '#1c2a3e';
    ctx.fillRect(ox + x * cell, oy + y * cell, cell - (M.wall[i] ? 0 : 1), cell - (M.wall[i] ? 0 : 1));
  }
  ctx.save(); ctx.translate(ox + P.x * cell, oy + P.y * cell); ctx.rotate(P.a);
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(cell * 0.8, 0); ctx.lineTo(-cell * 0.5, -cell * 0.45); ctx.lineTo(-cell * 0.5, cell * 0.45); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#9ab'; ctx.font = `600 ${Math.round(12 * W / 640)}px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillText(`${M.L.title}: ${M.L.name}  ·  Tab stänger kartan`, W / 2, oy - 8 > 12 ? oy - 8 : 16);
}

// ---------- Fysik och hjälpfunktioner ----------
function solidAt(x, y) {
  if (x < 0 || y < 0 || x >= M.w || y >= M.h) return true;
  const idx = (y | 0) * M.w + (x | 0);
  if (M.wall[idx] || M.block[idx]) return true;
  const d = M.door[idx]; if (d >= 0 && doors[d].open < 0.95) return true;
  if (M.pwc[idx]) { const pw = pws.find(p => p.state === 1); if (pw && x >= pw.bx && x < pw.bx + 1 && y >= pw.by && y < pw.by + 1) return true; }
  return false;
}
function solidR(x, y, r) { return solidAt(x - r, y - r) || solidAt(x + r, y - r) || solidAt(x - r, y + r) || solidAt(x + r, y + r); }
function enemyPassable(x, y) {
  if (x < 0 || y < 0 || x >= M.w || y >= M.h) return false;
  const i = y * M.w + x; if (M.wall[i] || M.block[i] || M.pwc[i]) return false;
  const d = M.door[i]; if (d >= 0 && doors[d].lock && doors[d].open < 0.95) return false;
  return true;
}
function losClear(ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, n = Math.ceil(Math.hypot(dx, dy) * 5);
  for (let i = 1; i < n; i++) {
    const t = i / n, x = ax + dx * t, y = ay + dy * t, idx = (y | 0) * M.w + (x | 0);
    if (M.wall[idx] || M.pwc[idx]) return false;
    const di = M.door[idx]; if (di >= 0 && doors[di].open < 0.6) return false;
  }
  return true;
}
function panTo(x, y) {
  const ang = Math.atan2(y - P.y, x - P.x) - P.a; return Math.sin(ang) * 0.8;
}
function volTo(x, y) { const d = Math.hypot(x - P.x, y - P.y); return Math.max(0.08, 1 / (1 + d * 0.18)); }
function message(t) { G.msg = t; G.msgT = 2.6; }
function addScore(n) {
  G.score += n;
  while (G.score >= G.nextLife) { G.nextLife += 40000; G.lives++; Snd.play('life'); message('Extra liv!'); }
}
function cellOccupied(idx) {
  const cx = idx % M.w, cy = (idx / M.w) | 0;
  if (P.x + 0.3 > cx && P.x - 0.3 < cx + 1 && P.y + 0.3 > cy && P.y - 0.3 < cy + 1) return true;
  for (const e of enemies) if (e.state !== 'dead' && e.state !== 'dying' && (e.x | 0) === cx && (e.y | 0) === cy) return true;
  for (const t of things) if (!t.taken && t.kind === 'pickup' && (t.x | 0) === cx && (t.y | 0) === cy) { /* föremål stoppar inte dörren */ }
  return false;
}

// ---------- Dörrar och lönnväggar ----------
function openDoor(d, byPlayer) {
  if (d.state === 0 || d.state === 3) {
    if (d.lock && byPlayer && d.state === 0) {
      if (!P.keys[d.lock === 1 ? '3' : '4']) { Snd.play('locked'); message(d.lock === 1 ? 'Låst. Du behöver det röda nyckelkortet.' : 'Låst. Du behöver det blå nyckelkortet.'); return; }
    }
    if (d.lock && !byPlayer && d.state === 0) return;
    d.state = 1; Snd.play('door', volTo(d.x + 0.5, d.y + 0.5), panTo(d.x + 0.5, d.y + 0.5));
  } else if (d.state === 2 && byPlayer) {
    if (!cellOccupied(d.idx)) { d.state = 3; Snd.play('door', 0.8, 0); }
  }
}
function updateDoors(dt) {
  for (const d of doors) {
    if (d.state === 1) { d.open += dt * 1.7; if (d.open >= 1) { d.open = 1; d.state = 2; d.timer = 5; } }
    else if (d.state === 2) {
      d.timer -= dt;
      if (d.timer <= 0) { if (cellOccupied(d.idx)) d.timer = 1; else { d.state = 3; Snd.play('door', volTo(d.x + 0.5, d.y + 0.5) * 0.8, panTo(d.x + 0.5, d.y + 0.5)); } }
    } else if (d.state === 3) {
      if (cellOccupied(d.idx)) { d.state = 1; continue; }
      d.open -= dt * 1.7; if (d.open <= 0) { d.open = 0; d.state = 0; }
    }
  }
}
function pushWall(pw, ddx, ddy) {
  const nx = pw.x + ddx, ny = pw.y + ddy;
  if (!pwFree(nx, ny)) { Snd.play('locked'); return; }
  pw.state = 1; pw.dx = ddx; pw.dy = ddy; pw.bx = pw.x; pw.by = pw.y; pw.moved = 0; pw.max = pwFree(nx + ddx, ny + ddy) ? 2 : 1;
  const i = pw.y * M.w + pw.x; M.wall[i] = 0; M.push[i] = 0;
  // behåll utseendet: fasad om väggen syntes utifrån, annars interiör
  pw.mode = M.tall[i] ? 0 : 3;
  stats.secrets++; message('Ett hemligt utrymme!'); Snd.play('pushwall', 1, 0);
  markPwc(pw);
}
function pwFree(x, y) {
  if (x < 0 || y < 0 || x >= M.w || y >= M.h) return false;
  const i = y * M.w + x; if (M.wall[i] || M.door[i] >= 0 || M.block[i]) return false;
  if (things.some(t => !t.taken && (t.x | 0) === x && (t.y | 0) === y)) return false;
  if (enemies.some(e => e.state !== 'dead' && e.state !== 'dying' && (e.x | 0) === x && (e.y | 0) === y)) return false;
  if ((P.x | 0) === x && (P.y | 0) === y) return false;
  return true;
}
function markPwc(pw) {
  M.pwc.fill(0);
  if (pw.state !== 1) return;
  const x0 = Math.floor(pw.bx), y0 = Math.floor(pw.by), x1 = Math.floor(pw.bx + 0.999), y1 = Math.floor(pw.by + 0.999);
  M.pwc[y0 * M.w + x0] = 1; M.pwc[y1 * M.w + x1] = 1;
}
function updatePushwalls(dt) {
  for (const pw of pws) {
    if (pw.state !== 1) continue;
    pw.moved = Math.min(pw.max, pw.moved + dt * 0.9);
    pw.bx = pw.x + pw.dx * pw.moved; pw.by = pw.y + pw.dy * pw.moved;
    if (pw.moved >= pw.max) {
      pw.state = 2;
      const fx = pw.x + pw.dx * pw.max, fy = pw.y + pw.dy * pw.max, fi = fy * M.w + fx;
      M.wall[fi] = pw.tex; M.inn[fi] = 1; M.tall[fi] = 0;
      buildLight(); // den gamla rutan ska få ljus från lamporna
    }
    markPwc(pw);
  }
}

// ---------- Spelaren ----------
const keys = {};
let mouseFire = false, mouseDX = 0, pointerLocked = false;
function down(...codes) { return codes.some(c => keys[c]); }
function updatePlayer(dt) {
  const run = down('ShiftLeft', 'ShiftRight') || TOUCH.run;
  const strafeMod = down('AltLeft', 'AltRight');
  let fwd = (down('ArrowUp', 'KeyW') ? 1 : 0) - (down('ArrowDown', 'KeyS') ? 1 : 0) + TOUCH.fwd;
  let str = (down('KeyD', 'Period') ? 1 : 0) - (down('KeyA', 'Comma') ? 1 : 0) + TOUCH.str;
  let turn = (down('ArrowRight') ? 1 : 0) - (down('ArrowLeft') ? 1 : 0);
  if (strafeMod) { str += turn; turn = 0; }
  P.a += turn * (run ? 3.4 : 2.5) * dt + mouseDX * 0.0024; mouseDX = 0;
  P.a = ((P.a % TAU) + TAU) % TAU;
  const dx = Math.cos(P.a), dy = Math.sin(P.a);
  let mx = dx * fwd - dy * str, my = dy * fwd + dx * str;
  const len = Math.hypot(mx, my);
  if (len > 0) {
    const sp = (run ? 5.4 : 3.1) * dt / Math.max(1, len);
    const ox = P.x, oy = P.y;
    const nx = P.x + mx * sp; if (!solidR(nx, P.y, 0.28) && !enemyBlocks(nx, P.y)) P.x = nx;
    const ny = P.y + my * sp; if (!solidR(P.x, ny, 0.28) && !enemyBlocks(P.x, ny)) P.y = ny;
    const moved = Math.hypot(P.x - ox, P.y - oy) / dt;
    P.moving = Math.min(1, moved / 3.1); P.bob += moved * dt * 2.6;
    const st = M.stairs.get((P.y | 0) * M.w + (P.x | 0));
    if (st) { P.x = st[0]; P.y = st[1]; P.a = st[2]; G.stairT = 0.45; Snd.play('stairs'); message(st[3]); flowT = 0; }
  } else P.moving = Math.max(0, P.moving - dt * 4);
  // vapen
  P.atkT += dt;
  const fireDown = down('ControlLeft', 'ControlRight', 'KeyF') || mouseFire || TOUCH.fire;
  const W0 = WEP[P.cur];
  if (fireDown && P.atkT >= W0.rate && (W0.auto || !P.fireHeld)) playerFire();
  P.fireHeld = fireDown;
  // upplock
  for (const t of things) {
    if (t.kind !== 'pickup' || t.taken) continue;
    if (Math.abs(t.x - P.x) < 0.55 && Math.abs(t.y - P.y) < 0.55) pickup(t);
  }
  // ansiktet tittar runt
  P.lookT -= dt; if (P.lookT <= 0) { P.look = Math.round(Math.random() * 2 - 1); P.lookT = 0.7 + Math.random() * 1.4; }
  P.hurtT = Math.max(0, P.hurtT - dt); P.pickT = Math.max(0, P.pickT - dt * 2.5); P.grinT = Math.max(0, P.grinT - dt);
}
function enemyBlocks(x, y) {
  for (const e of enemies) {
    if (e.state === 'dead' || e.state === 'dying') continue;
    const dNew = Math.hypot(e.x - x, e.y - y);
    if (dNew < 0.6 && dNew < Math.hypot(e.x - P.x, e.y - P.y)) return true;
  }
  return false;
}
function selectWeapon(i) {
  if (!P.weapons[i] || P.cur === i) return;
  if (i > 0 && P.ammo <= 0) { message('Slut på ammunition'); return; }
  P.cur = i; P.atkT = 99; Snd.play('click');
}
function playerFire() {
  if (P.cur > 0 && P.ammo <= 0) { Snd.play('click'); P.cur = 0; P.atkT = 0; return; }
  P.atkT = 0;
  Snd.play(WEP[P.cur].sound);
  if (P.cur > 0) {
    P.ammo--; G.flash = 1; P.lmgAlt ^= 1;
    gunshotAlert();
    if (P.ammo <= 0) { P.ammo = 0; }
  }
  // träff: närmaste fiende i siktet
  const dx = Math.cos(P.a), dy = Math.sin(P.a), plx = -dy * FOVP, ply = dx * FOVP;
  const invDet = 1 / (plx * dy - dx * ply);
  let best = null, bestD = 1e9, bestOff = 0;
  for (const e of enemies) {
    if (e.state === 'dead' || e.state === 'dying') continue;
    const rx = e.x - P.x, ry = e.y - P.y;
    const tX = invDet * (dy * rx - dx * ry), tY = invDet * (-ply * rx + plx * ry);
    if (tY <= 0.1) continue;
    const scrX = (W / 2) * (1 + tX / tY), half = (VH / tY) * (ED(e).boss ? 0.3 : ED(e).wide || 0.22);
    if (Math.abs(scrX - W / 2) > half + 2) continue;
    if (tY > zbuf[W >> 1] + 0.3 && tY > zbuf[(W >> 1) - 1] + 0.3) continue;
    if (!losClear(P.x, P.y, e.x, e.y)) continue;
    if (tY < bestD) { bestD = tY; best = e; bestOff = (W / 2 - scrX) / (VH / tY); }
  }
  if (!best) return;
  const dist = Math.hypot(best.x - P.x, best.y - P.y);
  let dmg;
  if (P.cur === 0) { if (dist > 1.5) return; dmg = 10 + Math.random() * 25; }
  else {
    const hitChance = dist < 4 ? 1 : Math.max(0.35, 1 - (dist - 4) * 0.05);
    if (Math.random() > hitChance) return;
    dmg = dist < 2 ? 18 + Math.random() * 20 : dist < 4 ? 12 + Math.random() * 16 : 7 + Math.random() * 14;
  }
  // huvudskott: siktet mitt på huvudet, med skjutvapen och på högst tolv rutors håll
  const H = ED(best).head;
  if (P.cur > 0 && H && dist < 12 && Math.abs(bestOff - H[0]) < H[1]) {
    dmg *= ED(best).boss ? 2 : 3;
    addScore(50); stats.heads = (stats.heads || 0) + 1;
    Snd.play('headshot', volTo(best.x, best.y), panTo(best.x, best.y));
    G.msg = 'Huvudskott!'; G.msgT = 0.9;
  }
  hurtEnemy(best, Math.round(dmg));
}
function gunshotAlert() {
  // ljudet av ett skott sprids genom öppna ytor och öppna dörrar
  noiseGen++;
  const w = M.w, start = (P.y | 0) * w + (P.x | 0), q = [start], depth = [0];
  noiseStamp[start] = noiseGen;
  for (let qi = 0; qi < q.length; qi++) {
    const c = q[qi]; if (depth[qi] >= 18) continue;
    const cx = c % w, cy = (c / w) | 0;
    for (const [ddx, ddy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + ddx, ny = cy + ddy; if (nx < 0 || ny < 0 || nx >= w || ny >= M.h) continue;
      const ni = ny * w + nx; if (noiseStamp[ni] === noiseGen) continue;
      if (M.wall[ni]) continue; const di = M.door[ni]; if (di >= 0 && doors[di].open < 0.3) continue;
      noiseStamp[ni] = noiseGen; q.push(ni); depth.push(depth[qi] + 1);
    }
  }
  for (const e of enemies) {
    if ((e.state === 'stand' || e.state === 'patrol') && noiseStamp[(e.y | 0) * w + (e.x | 0)] === noiseGen) alertEnemy(e);
  }
}
function pickup(t) {
  const ch = t.ch;
  switch (ch) {
    case 'f': if (P.health >= 100) return; P.health = Math.min(100, P.health + 10); Snd.play('health'); message('Kanelbulle +10'); break;
    case 'x': if (P.health >= 100) return; P.health = Math.min(100, P.health + 25); Snd.play('health'); message('Förband +25'); break;
    case 'c': {
      if (P.ammo >= 99) return;
      const was = P.ammo; P.ammo = Math.min(99, P.ammo + (t.small ? 4 : 8)); Snd.play('ammo'); message('Magasin');
      if (was === 0 && P.cur === 0) P.cur = P.best;
      break;
    }
    case 'w': P.weapons[2] = true; P.ammo = Math.min(99, P.ammo + 6); if (P.best < 2) { P.best = 2; P.cur = 2; } Snd.play('weapon'); message('Automatkarbin Ak 5C'); P.grinT = 2; break;
    case 'k': P.weapons[3] = true; P.ammo = Math.min(99, P.ammo + 20); P.best = 3; P.cur = 3; Snd.play('weapon'); message('Kulspruta Ksp 90'); P.grinT = 2.5; break;
    case 'e': case 'u': case 'l': case 's': addScore(EVIDENCE[ch][0]); stats.ev++; Snd.play('treasure'); message(`Fynd: ${EVIDENCE[ch][1]} +${EVIDENCE[ch][0]}`); if (ch === 's' || ch === 'l') P.grinT = 1.2; break;
    case 'j': G.lives++; P.health = 100; P.ammo = Math.min(99, P.ammo + 25); Snd.play('life'); message('Medalj: extra liv!'); P.grinT = 2; break;
    case '3': P.keys['3'] = true; Snd.play('key'); message('Rött nyckelkort'); break;
    case '4': P.keys['4'] = true; Snd.play('key'); message('Blått nyckelkort'); break;
  }
  t.taken = true; P.pickT = 0.6;
}
function useAction() {
  const cdx = Math.round(Math.cos(P.a)), cdy = Math.round(Math.sin(P.a));
  // välj den kardinalriktning som pekar mest framåt
  let ddx, ddy;
  if (Math.abs(Math.cos(P.a)) > Math.abs(Math.sin(P.a))) { ddx = Math.sign(cdx) || 1; ddy = 0; } else { ddx = 0; ddy = Math.sign(cdy) || 1; }
  const tx = (P.x | 0) + ddx, ty = (P.y | 0) + ddy;
  if (tx < 0 || ty < 0 || tx >= M.w || ty >= M.h) return;
  const i = ty * M.w + tx;
  const di = M.door[i];
  if (di >= 0) { openDoor(doors[di], true); return; }
  if (M.wall[i] === 8 || M.wall[i] === 15) { levelComplete(); return; }
  if (M.push[i]) { const pw = pws.find(p => p.x === tx && p.y === ty && p.state === 0); if (pw) pushWall(pw, ddx, ddy); return; }
  if (M.wall[i]) Snd.play('click', 0.4);
}
function hurtPlayer(d, src) {
  if (G.mode !== 'play' || P.health <= 0) return;
  d = Math.max(1, Math.round(d * DIFFS[G.diff].dmg));
  P.health -= d; P.hurtT = 0.35 + Math.min(0.5, d / 40);
  if (src) P.look = Math.sign(panTo(src.x, src.y)) || 0;
  P.lookT = 0.8;
  if (P.health <= 0) { P.health = 0; playerDies(src); } else Snd.play('hurt');
}
function playerDies(src) {
  Snd.play('pdie'); G.mode = 'dying'; G.deathT = 0; G.killer = src;
}

// ---------- Fiender ----------
function alertEnemy(e) {
  if (e.state !== 'stand' && e.state !== 'patrol') return;
  const D = ED(e);
  e.state = 'react'; e.st = D.react * DIFFS[G.diff].react * (0.5 + Math.random() * 0.6);
  Snd.play(D.sound, volTo(e.x, e.y), panTo(e.x, e.y));
}
function canSee(e, dist, dx, dy) {
  if (dist > 22) return false;
  if (dist > 1.6) {
    let da = Math.atan2(dy, dx) - e.facing; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
    if (Math.abs(da) > 1.35) return false;
  }
  return losClear(e.x, e.y, P.x, P.y);
}
function hurtEnemy(e, dmg) {
  const D = ED(e);
  e.hp -= dmg;
  if (e.hp <= 0) {
    e.state = 'dying'; e.st = 0; stats.kills++; addScore(D.score);
    Snd.play(D.die || (D.boss ? 'bossdie' : (e.t === 'd' ? 'dogdie' : 'edie')), volTo(e.x, e.y), panTo(e.x, e.y));
    if (D.drop && Math.random() < D.drop) things.push({ kind: 'pickup', ch: 'c', x: e.x, y: e.y, taken: false, small: true });
    if (D.boss) message('Jätten har fallit! Ta dig till utgången.');
    return;
  }
  if (e.state === 'stand' || e.state === 'patrol' || e.state === 'react') Snd.play(D.sound, volTo(e.x, e.y), panTo(e.x, e.y));
  if (!D.boss || Math.random() < 0.25) { e.state = 'pain'; e.st = 0.22; }
  else if (e.state !== 'attack') { e.state = 'chase'; }
}
function updateFlow() {
  const w = M.w, n = w * M.h, dist = M.dist; dist.fill(32767);
  const start = (P.y | 0) * w + (P.x | 0), st = M.stairs; dist[start] = 0;
  const q = new Int32Array(n); let qh = 0, qt = 0; q[qt++] = start;
  while (qh < qt) {
    const c = q[qh++], cx = c % w, cy = (c / w) | 0, nd = dist[c] + 1;
    // trapprutor får avstånd bara via trapplänken nedan, så att ingen kliver in i en trappa för att gå förbi den
    if (cx > 0 && dist[c - 1] > nd && enemyPassable(cx - 1, cy) && !st.has(c - 1)) { dist[c - 1] = nd; q[qt++] = c - 1; }
    if (cx < w - 1 && dist[c + 1] > nd && enemyPassable(cx + 1, cy) && !st.has(c + 1)) { dist[c + 1] = nd; q[qt++] = c + 1; }
    if (cy > 0 && dist[c - w] > nd && enemyPassable(cx, cy - 1) && !st.has(c - w)) { dist[c - w] = nd; q[qt++] = c - w; }
    if (cy < M.h - 1 && dist[c + w] > nd && enemyPassable(cx, cy + 1) && !st.has(c + w)) { dist[c + w] = nd; q[qt++] = c + w; }
    // trappor: den som går in i trapprutan kommer ut på andra våningen
    for (const [from, to] of M.stairLinks) if (to === c && dist[from] > nd) { dist[from] = nd; q[qt++] = from; }
  }
}
// En jagande fiende som kliver in i en trappa kommer ut på andra våningen, om spelaren inte står precis där.
function enemyStairs(e) {
  const st = M.stairs.get((e.y | 0) * M.w + (e.x | 0)); if (!st) return;
  if (Math.hypot(st[0] - P.x, st[1] - P.y) < 0.9) return;
  for (const o of enemies) if (o !== e && o.state !== 'dead' && o.state !== 'dying' && Math.hypot(o.x - st[0], o.y - st[1]) < 0.6) return; // upptaget: vänta
  e.x = st[0]; e.y = st[1]; e.tx = -1; e.facing = st[2];
  Snd.play('stairs', volTo(e.x, e.y) * 0.7, panTo(e.x, e.y));
}
function moveToward(e, tx, ty, sp, dt) {
  const vx = tx - e.x, vy = ty - e.y, l = Math.hypot(vx, vy), step = sp * dt;
  if (l < 1e-4) return true;
  const k = Math.min(1, step / l);
  let nx = e.x + vx * k, ny = e.y + vy * k;
  if (Math.hypot(nx - P.x, ny - P.y) < 0.6) return false;
  const D = ED(e);
  for (const o of enemies) {
    if (o === e || o.state === 'dead' || o.state === 'dying') continue;
    const d0 = Math.hypot(e.x - o.x, e.y - o.y), d1 = Math.hypot(nx - o.x, ny - o.y);
    if (d1 < 0.45 && d1 < d0) {
      // en snabbare fiende går om en långsammare: glider åt sidan förbi, eller tränger sig förbi om
      // det är för trångt för att kliva åt sidan
      if (D.speed > ED(o).speed * 1.3) {
        const ux = vx / l, uy = vy / l; let sx = -uy, sy = ux;
        if ((o.x - e.x) * sx + (o.y - e.y) * sy > 0) { sx = -sx; sy = -sy; }
        const side = [[sx, sy], [-sx, -sy]].map(([a, b]) => [e.x + (ux * 0.35 + a) * step, e.y + (uy * 0.35 + b) * step]).find(([ax, ay]) => !solidR(ax, ay, 0.22));
        if (side) { nx = side[0]; ny = side[1]; }
        continue;
      }
      e.blockT = (e.blockT || 0) + dt; return false;
    }
  }
  e.blockT = 0;
  e.x = nx; e.y = ny; e.facing = Math.atan2(vy, vx); e.moving = true;
  return l <= step;
}
function stepCell(e, cx, cy) {
  // returnerar true om fienden kan gå in i rutan nu (öppnar dörrar vid behov)
  const i = cy * M.w + cx, di = M.door[i];
  if (di >= 0) { const d = doors[di]; if (d.open < 0.95) { openDoor(d, false); return false; } }
  return enemyPassable(cx, cy);
}
function patrol(e, dt, D) {
  const cx = e.x | 0, cy = e.y | 0;
  if (e.tx < 0) {
    const tries = [[e.dx, e.dy], [-e.dy, e.dx], [e.dy, -e.dx], [-e.dx, -e.dy]];
    for (const [ddx, ddy] of tries) {
      const nx = cx + ddx, ny = cy + ddy; const i = ny * M.w + nx;
      if (M.door[i] >= 0 && !doors[M.door[i]].lock) { e.dx = ddx; e.dy = ddy; e.tx = nx; e.ty = ny; break; }
      if (enemyPassable(nx, ny) && !M.stairs.has(i)) { e.dx = ddx; e.dy = ddy; e.tx = nx; e.ty = ny; break; }
    }
    if (e.tx < 0) { e.moving = false; return; }
  }
  if (!stepCell(e, e.tx, e.ty)) { e.moving = false; if (M.door[e.ty * M.w + e.tx] < 0) e.tx = -1; return; }
  if (moveToward(e, e.tx + 0.5, e.ty + 0.5, D.speed * 0.6, dt)) e.tx = -1;
  else if (e.blockT > 0.6) { e.blockT = 0; e.dx = -e.dx; e.dy = -e.dy; e.tx = (e.x | 0) + e.dx; e.ty = (e.y | 0) + e.dy; if (!enemyPassable(e.tx, e.ty) || M.stairs.has(e.ty * M.w + e.tx)) e.tx = -1; }
  e.facing = Math.atan2(e.dy, e.dx);
}
function chase(e, dt, D, dist) {
  // spottaren stannar på avstånd om den ser spelaren, annars går den närmare
  const stopAt = D.melee ? 0.75 : D.keep && dist > 1.5 && losClear(e.x, e.y, P.x, P.y) ? D.keep : 1.3;
  if (dist < stopAt) { e.moving = false; e.tx = -1; return; }
  if (e.tx < 0) {
    const cx = e.x | 0, cy = e.y | 0, here = M.dist[cy * M.w + cx];
    let bestI = -1, bestV = here < 32767 ? here : 32767;
    const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort(() => Math.random() - 0.5);
    for (const [ddx, ddy] of opts) {
      const nx = cx + ddx, ny = cy + ddy; if (nx < 0 || ny < 0 || nx >= M.w || ny >= M.h) continue;
      const v = M.dist[ny * M.w + nx];
      if (v < bestV) { bestV = v; bestI = ny * M.w + nx; }
    }
    if (bestI < 0) {
      e.moving = false;
      if (M.stairs.has(cy * M.w + cx)) return; // väntar i trappan på att ankomsten blir fri
      // ingen väg: gå rakt mot spelaren om det går
      const sx = P.x - e.x, sy = P.y - e.y, l = Math.hypot(sx, sy);
      if (l > 0.01) { const nx = e.x + sx / l * D.speed * dt, ny = e.y + sy / l * D.speed * dt; if (!solidR(nx, ny, 0.25)) { e.x = nx; e.y = ny; e.moving = true; } }
      return;
    }
    e.tx = bestI % M.w; e.ty = (bestI / M.w) | 0;
  }
  if (!stepCell(e, e.tx, e.ty)) { e.moving = false; if (M.door[e.ty * M.w + e.tx] < 0) e.tx = -1; return; }
  if (moveToward(e, e.tx + 0.5, e.ty + 0.5, D.speed, dt)) e.tx = -1;
  else if (e.blockT > 0.5) {
    // står någon i vägen: väck den och prova en annan grannruta
    e.blockT = 0;
    for (const o of enemies) if (o !== e && (o.state === 'stand' || o.state === 'patrol') && Math.hypot(o.x - e.x, o.y - e.y) < 1) alertEnemy(o);
    const cx = e.x | 0, cy = e.y | 0, opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => enemyPassable(cx + a, cy + b) && !M.stairs.has((cy + b) * M.w + cx + a) && (cx + a !== e.tx || cy + b !== e.ty));
    if (opts.length) { const [a, b] = opts[(Math.random() * opts.length) | 0]; e.tx = cx + a; e.ty = cy + b; } else e.tx = -1;
  }
}
function enemyShoot(e, D) {
  const dist = Math.hypot(P.x - e.x, P.y - e.y);
  if (D.melee) {
    Snd.play(D.bite || 'dog', volTo(e.x, e.y), panTo(e.x, e.y));
    const [d0, d1] = D.dmg || [4, 16];
    if (dist < (D.reach || 1.3) && Math.random() < 0.75) hurtPlayer(d0 + Math.random() * (d1 - d0), e);
    return;
  }
  if (D.spit) { spitAt(e, D); return; }
  Snd.play('eshot', volTo(e.x, e.y), panTo(e.x, e.y));
  if (!losClear(e.x, e.y, P.x, P.y)) return;
  let chance = Math.max(0.12, 1 - dist / 18) * (D.acc || 1);
  if (P.moving > 0.8 && down('ShiftLeft', 'ShiftRight')) chance *= 0.7;
  if (Math.random() > chance) return;
  const dmg = dist < 2 ? 10 + Math.random() * 16 : dist < 5 ? 6 + Math.random() * 12 : 3 + Math.random() * 9;
  hurtPlayer(D.boss ? dmg * 0.7 : dmg, e);
}
// ---------- Spottarens galla ----------
// En långsam klump som flyger rakt mot där spelaren var, och som går att kliva undan.
let spits = [];
function spitAt(e, D) {
  Snd.play('spit', volTo(e.x, e.y), panTo(e.x, e.y));
  const vx = P.x - e.x, vy = P.y - e.y, l = Math.hypot(vx, vy) || 1, sp = 5.5;
  spits.push({ x: e.x + vx / l * 0.5, y: e.y + vy / l * 0.5, vx: vx / l * sp, vy: vy / l * sp, life: 4, dmg: D.dmg, from: e });
}
function updateSpits(dt) {
  for (let i = spits.length - 1; i >= 0; i--) {
    const s = spits[i]; s.life -= dt;
    s.x += s.vx * dt; s.y += s.vy * dt;
    let hit = s.life <= 0 || solidAt(s.x, s.y);
    if (!hit && Math.hypot(s.x - P.x, s.y - P.y) < 0.4) {
      hit = true; hurtPlayer(s.dmg[0] + Math.random() * (s.dmg[1] - s.dmg[0]), s.from || s); if (G.mode === 'play') G.spitT = 1;
    }
    if (hit) { if (s.life > 0) Snd.play('splat', volTo(s.x, s.y), panTo(s.x, s.y)); spits.splice(i, 1); }
  }
  if (G.spitT > 0) G.spitT = Math.max(0, G.spitT - dt);
}
function updateEnemy(e, dt) {
  const D = ED(e);
  e.anim += dt;
  if (e.state === 'dead') return;
  if (e.state === 'dying') { e.st += dt; if (e.st >= (D.boss ? 1.2 : 0.45)) e.state = 'dead'; return; }
  e.moving = false;
  if (e.state === 'pain') { e.st -= dt; if (e.st <= 0) { e.state = 'chase'; e.cool = 0.15 + Math.random() * 0.35; } return; }
  const dx = P.x - e.x, dy = P.y - e.y, dist = Math.hypot(dx, dy);
  if (e.state === 'stand' || e.state === 'patrol') {
    e.look -= dt;
    if (e.look <= 0) { e.look = 0.15; if (canSee(e, dist, dx, dy) || (D.zombie && dist < 4 && losClear(e.x, e.y, P.x, P.y))) { alertEnemy(e); return; } }
    if (e.state === 'patrol') patrol(e, dt, D);
    return;
  }
  if (e.state === 'react') { e.st -= dt; e.facing = Math.atan2(dy, dx); if (e.st <= 0) { e.state = 'chase'; e.tx = -1; e.cool = 0; } return; }
  if (e.state === 'attack') {
    e.facing = Math.atan2(dy, dx);
    e.st -= dt;
    if (e.st <= 0) {
      if (e.phase === 'aim') { e.phase = 'fire'; enemyShoot(e, D); e.shots--; e.st = 0.09; }
      else if (e.shots > 0 && (D.melee || losClear(e.x, e.y, P.x, P.y))) { e.phase = 'aim'; e.st = Math.max(0.01, D.rate - 0.09); }
      else { e.state = 'chase'; e.cool = D.cool * (0.6 + Math.random() * 0.8); e.tx = -1; }
    }
    return;
  }
  // jakt
  e.cool -= dt;
  if (D.zombie) { e.groan = (e.groan === undefined ? Math.random() * 4 : e.groan) - dt; if (e.groan <= 0) { e.groan = 3 + Math.random() * 5; Snd.play(D.sound, volTo(e.x, e.y) * 0.8, panTo(e.x, e.y)); } }
  if (D.melee) {
    if (dist < 1.1 && e.cool <= 0) { e.state = 'attack'; e.phase = 'aim'; e.st = D.aim; e.shots = 1; return; }
  } else if (e.cool <= 0 && dist < 24) {
    if (losClear(e.x, e.y, P.x, P.y)) {
      const chance = dist < 3 ? 0.95 : dist < 8 ? 0.7 : 0.4;
      if (Math.random() < chance) { e.state = 'attack'; e.phase = 'aim'; e.st = D.aim; e.shots = D.burst; e.tx = -1; return; }
    }
    e.cool = 0.25;
  }
  chase(e, dt, D, dist);
  if (M.stairLinks.length) enemyStairs(e);
}

// ---------- Banans slut ----------
function levelComplete() {
  Snd.play('exit');
  const time = stats.time;
  const pct = (a, b) => b ? Math.round(a * 100 / b) : 100;
  const k = pct(stats.kills, stats.killsT), s = pct(stats.secrets, stats.secretsT), e = pct(stats.ev, stats.evT);
  let bonus = 0;
  if (time < M.L.par) bonus += Math.round((M.L.par - time) * 50);
  if (k === 100) bonus += 10000; if (s === 100) bonus += 10000; if (e === 100) bonus += 10000;
  G.tally = { k, s, e, time, par: M.L.par, bonus, shown: { k: 0, s: 0, e: 0, b: 0 }, t: 0 };
  G.mode = 'tally'; G.modeT = 0;
  if (document.pointerLockElement) document.exitPointerLock();
}

// ---------- Huvudloop ----------
let lastTS = 0;
function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTS) / 1000 || 0.016); lastTS = ts;
  G.t += dt; G.modeT += dt;
  G.flash = Math.max(0, G.flash - dt * 9);
  if (G.stairT > 0) G.stairT -= dt;
  G.msgT = Math.max(0, G.msgT - dt);
  switch (G.mode) {
    case 'play':
      stats.time += dt;
      updatePlayer(dt);
      updateDoors(dt); updatePushwalls(dt);
      flowT -= dt; if (flowT <= 0) { updateFlow(); flowT = 0.2; }
      for (const e of enemies) updateEnemy(e, dt);
      updateSpits(dt); updateRide(dt);
      if (M.L.depart && stats.time > M.L.depart && G.mode === 'play') { message(M.L.departMsg || 'Tåget gick utan dig.'); G.msgT = 3; playerDies(null); }
      renderWorld(); drawSnow(dt); drawWeapon(); drawOverlays();
      if (G.showMap) drawAutomap();
      drawHUD();
      break;
    case 'dying': {
      G.deathT += dt; if (R) Snd.hum(0);
      if (G.killer && G.deathT < 0.8) {
        let da = Math.atan2(G.killer.y - P.y, G.killer.x - P.x) - P.a; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU;
        P.a += da * Math.min(1, dt * 5);
      }
      for (const e of enemies) if (e.state === 'attack') { e.state = 'chase'; e.cool = 5; }
      renderWorld(); drawSnow(dt);
      drawDeath();
      drawHUD();
      if (G.deathT > 2.6) afterDeath();
      break;
    }
    case 'paused':
      if (R) Snd.hum(0);
      renderWorld(); drawHUD(); drawMenu();
      break;
    default:
      // menyer över en långsamt roterande bakgrund
      if (R) Snd.hum(0);
      if (M) {
        if (G.mode !== 'briefing' && G.mode !== 'tally') P.a += dt * 0.08;
        updateDoors(dt);
        renderWorld(); drawSnow(dt);
        ctx.fillStyle = 'rgba(4,6,12,0.55)'; ctx.fillRect(0, 0, W, VH);
        ctx.fillStyle = '#05080d'; ctx.fillRect(0, VH, W, HUDH);
      }
      drawMenu();
  }
  requestAnimationFrame(frame);
}
// slumpvis upplösning av skärmen i rött när spelaren faller
let fizzle = null, fizzleN = 0;
function drawDeath() {
  const cell = Math.max(2, Math.round(W / 160)), cols = Math.ceil(W / cell), rows = Math.ceil(VH / cell), n = cols * rows;
  if (!fizzle || fizzleN !== n) {
    fizzleN = n; fizzle = new Uint32Array(n); for (let i = 0; i < n; i++) fizzle[i] = i;
    for (let i = n - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; const t = fizzle[i]; fizzle[i] = fizzle[j]; fizzle[j] = t; }
  }
  const k = Math.min(1, Math.max(0, (G.deathT - 0.6) / 1.4));
  ctx.fillStyle = '#7a0000';
  const m = (n * k) | 0;
  if (k >= 1) ctx.fillRect(0, 0, W, VH);
  else if (m > 0) {
    ctx.beginPath();
    for (let i = 0; i < m; i++) { const c = fizzle[i]; ctx.rect((c % cols) * cell, ((c / cols) | 0) * cell, cell, cell); }
    ctx.fill();
  }
  ctx.fillStyle = `rgba(120,0,0,${Math.min(0.4, G.deathT * 0.4)})`; ctx.fillRect(0, 0, W, VH);
}
function afterDeath() {
  if (G.lives > 0) {
    G.lives--; G.score = G.levelScore; G.nextLife = G.levelNextLife; resetPlayerForLife(); loadLevel(G.level); G.mode = 'play'; message('Försök igen.');
    saveCheckpoint(); // det förlorade livet och vapnen ska inte gå att få tillbaka genom att avsluta och fortsätta
  } else { G.mode = 'gameover'; G.modeT = 0; G.hasGame = false; clearCheckpoint(); }
}

// ---------- Sparning ----------
// Vid starten av varje bana sparas läget i webbläsaren, så att man kan fortsätta därifrån.
const SAVE_KEY = 'stadsholmen3d.save';
let savedCache;  // undefined = inte läst än; menyn frågar varje bildruta
function saveCheckpoint() {
  savedCache = undefined;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 3, level: G.level, diff: G.diff, score: G.score, lives: G.lives, nextLife: G.nextLife,
      health: P.health, ammo: P.ammo, weapons: P.weapons, cur: P.cur, best: P.best }));
  } catch (e) { /* privat läge eller full lagring: spelet fungerar utan sparning */ }
}
function loadCheckpoint() {
  if (savedCache !== undefined) return savedCache;
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    // version 1 hade inte Stockholm C och Gävle C (bana 4 och 5): flytta senare banor två steg
    if (d && d.v === 1 && Number.isInteger(d.level)) { if (d.level >= 3) d.level += 2; d.v = 2; }
    // version 2 hade inte Sandviken (bana 6) och Borlänge (bana 12): Regionaltåget–Falu gruva flyttas ett steg, Nattåget två
    if (d && d.v === 2 && Number.isInteger(d.level)) { if (d.level >= 10) d.level += 2; else if (d.level >= 5) d.level += 1; d.v = 3; }
    savedCache = d && d.v === 3 && Number.isInteger(d.level) && d.level >= 0 && d.level < LEVELS.length ? d : null;
  } catch (e) { savedCache = null; }
  return savedCache;
}
if (typeof addEventListener === 'function') addEventListener('storage', e => { if (e.key === SAVE_KEY || e.key === null) savedCache = undefined; });
function clearCheckpoint() { savedCache = null; try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* ingen lagring */ } }
function continueGame() {
  const d = loadCheckpoint(); if (!d) return;
  G.diff = Math.min(DIFFS.length - 1, Math.max(0, d.diff | 0));
  G.level = d.level; G.score = d.score | 0; G.lives = Math.max(0, d.lives | 0); G.nextLife = d.nextLife || 40000; G.hasGame = true;
  P = newPlayer();
  P.health = Math.min(100, Math.max(1, d.health | 0)); P.ammo = Math.min(99, Math.max(0, d.ammo | 0));
  if (Array.isArray(d.weapons) && d.weapons.length === 4) P.weapons = d.weapons.map(Boolean);
  P.weapons[0] = P.weapons[1] = true;
  P.best = P.weapons[d.best] ? d.best : 1; P.cur = P.weapons[d.cur] ? d.cur : P.best;
  G.mode = 'briefing'; G.modeT = 0;
  loadLevel(G.level);
  Snd.startMusic(G.level);
}

// ---------- Menyer och skärmar ----------
function startGame() {
  G.score = 0; G.lives = 3; G.nextLife = 40000; G.level = 0; G.hasGame = true;
  const startAt = parseInt(URLQ.get('bana'), 10); if (startAt >= 1 && startAt <= LEVELS.length) G.level = startAt - 1;
  P = newPlayer();
  G.mode = 'briefing'; G.modeT = 0;
  loadLevel(G.level);
  if (!(startAt >= 1)) saveCheckpoint(); // ?bana=N är ett testläge och skriver inte över den riktiga sparningen
  Snd.startMusic(0);
}
function beginLevel() {
  G.mode = 'play'; G.modeT = 0; G.showMap = false; G.pauseFrom = null;
  P.a = M.startA; G.levelScore = G.score; G.levelNextLife = G.nextLife;
  message(`${M.L.title}: ${M.L.name}`);
}
function nextLevel() {
  if (G.level + 1 >= LEVELS.length) { G.mode = 'victory'; G.modeT = 0; G.hasGame = false; clearCheckpoint(); return; }
  G.level++; P.keys = { '3': false, '4': false };
  loadLevel(G.level); G.mode = 'briefing'; G.modeT = 0; saveCheckpoint(); Snd.startMusic(G.level);
}
function menuItems() {
  if (G.mode === 'title') {
    const d = loadCheckpoint(), rest = ['Nytt spel', 'Kontroller', `Grafik: ${QUALITY[qIdx].name}`, `Musik: ${Snd.musicOn ? 'På' : 'Av'}`, 'Om spelet'];
    return d ? [`Fortsätt: ${LEVELS[d.level].title}, ${LEVELS[d.level].name}`].concat(rest) : rest;
  }
  if (G.mode === 'diff') return IS_TOUCH ? DIFFS.map(d => d.name).concat('Tillbaka') : DIFFS.map(d => d.name);
  if (G.mode === 'paused') return ['Fortsätt', `Grafik: ${QUALITY[qIdx].name}`, `Musik: ${Snd.musicOn ? 'På' : 'Av'}`, 'Avsluta till huvudmenyn'];
  return [];
}
function menuSelect() {
  const it = menuItems()[G.menu] || '';
  Snd.play('menu');
  if (G.mode === 'title') {
    if (it.startsWith('Fortsätt')) continueGame();
    else if (it === 'Nytt spel') { G.mode = 'diff'; G.menu = G.diff; }
    else if (it === 'Kontroller') G.mode = 'help';
    else if (it.startsWith('Grafik')) setQuality((qIdx + 1) % QUALITY.length);
    else if (it.startsWith('Musik')) Snd.toggleMusic();
    else if (it === 'Om spelet') G.mode = 'about';
  } else if (G.mode === 'diff') { if (G.menu >= DIFFS.length) { G.mode = 'title'; G.menu = 0; } else { G.diff = G.menu; startGame(); } }
  else if (G.mode === 'paused') {
    if (it === 'Fortsätt') { G.mode = G.pauseFrom === 'briefing' ? 'briefing' : 'play'; G.pauseFrom = null; }
    else if (it.startsWith('Grafik')) setQuality((qIdx + 1) % QUALITY.length);
    else if (it.startsWith('Musik')) Snd.toggleMusic();
    else { G.hasGame = false; toTitle(); }
  }
}
function toTitle() {
  G.mode = 'title'; G.menu = 0; G.modeT = 0;
  P = newPlayer(); loadLevel(0); P.x = 19.5; P.y = 17.2; P.a = -1.2;
}
function textCenter(t, y, size, col, weight) {
  const s = W / 640; ctx.font = `${weight || 700} ${Math.round(size * s)}px ${FONT}`; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillText(t, W / 2 + 2 * s, y * s + 2 * s);
  ctx.fillStyle = col || '#eef'; ctx.fillText(t, W / 2, y * s);
}
function wrapText(t, y, size, maxW, col) {
  const s = W / 640; ctx.font = `500 ${Math.round(size * s)}px ${FONT}`; ctx.textAlign = 'center';
  const words = t.split(' '); let line = ''; const lines = [];
  for (const w of words) { const tt = line ? line + ' ' + w : w; if (ctx.measureText(tt).width > maxW * s) { lines.push(line); line = w; } else line = tt; }
  if (line) lines.push(line);
  lines.forEach((l, i) => { ctx.fillStyle = col || '#cdd6e4'; ctx.fillText(l, W / 2, (y + i * size * 1.45) * s); });
  return y + lines.length * size * 1.45;
}
function drawTitleLogo(y) {
  const s = W / 640;
  ctx.save(); ctx.textAlign = 'center';
  ctx.font = `900 ${Math.round(58 * s)}px ${FONT}`;
  ctx.shadowColor = 'rgba(220,40,30,0.8)'; ctx.shadowBlur = 24 * s;
  const gr = ctx.createLinearGradient(0, (y - 50) * s, 0, y * s); gr.addColorStop(0, '#ffe8c8'); gr.addColorStop(1, '#d8a050');
  ctx.fillStyle = gr; ctx.fillText('STADSHOLMEN', W / 2, y * s);
  ctx.shadowBlur = 0;
  ctx.font = `800 ${Math.round(15 * s)}px ${FONT}`; ctx.fillStyle = '#c8d8f0'; ctx.fillText('3 D   ·   S I S T A   T Å G E T   N O R R U T', W / 2, (y + 24) * s);
  ctx.restore();
}
function drawMenu() {
  const s = W / 640;
  if (G.mode === 'paused') { ctx.fillStyle = 'rgba(4,6,12,0.6)'; ctx.fillRect(0, 0, W, VH); textCenter('PAUS', 110, 34, '#ffe8c8', 900); }
  if (G.mode === 'title') {
    drawTitleLogo(110);
  }
  if (G.mode === 'title' || G.mode === 'diff' || G.mode === 'paused') {
    const items = menuItems();
    if (G.mode === 'diff') textCenter('Välj svårighetsgrad', 120, 20, '#ffe8c8', 800);
    const y0 = G.mode === 'title' ? 175 : 165;
    items.forEach((it, i) => {
      const sel = i === G.menu, y = y0 + i * 30;
      if (sel) {
        const gr = ctx.createLinearGradient(W / 2 - 160 * s, 0, W / 2 + 160 * s, 0);
        gr.addColorStop(0, 'rgba(47,111,192,0)'); gr.addColorStop(0.5, 'rgba(47,111,192,0.55)'); gr.addColorStop(1, 'rgba(47,111,192,0)');
        ctx.fillStyle = gr; ctx.fillRect(W / 2 - 160 * s, (y - 19) * s, 320 * s, 26 * s);
      }
      textCenter(it, y, sel ? 19 : 17, sel ? '#ffffff' : '#9fb0c8', sel ? 800 : 600);
    });
    textCenter(IS_TOUCH ? 'Tryck på ett val' : '↑ ↓ välj   ·   Enter bekräfta   ·   Esc tillbaka', 372, 11, '#7f8ea4', 500);
  }
  if (G.mode === 'help') {
    textCenter('KONTROLLER', 60, 24, '#ffe8c8', 900);
    const rows = IS_TOUCH ? [
      ['Vänster sida', 'Styrspak: gå och sidsteg (längst ut = spring)'], ['Höger sida', 'Dra för att vrida'],
      ['Skjut-knappen', 'Skjut (dra på den för att sikta samtidigt)'], ['Öppna', 'Öppna dörr, skjut lönnvägg, dra spaken'],
      ['Vapen', 'Byt vapen'], ['Karta', 'Karta'], ['II', 'Paus'], ['', ''],
      ['Tangentbord', 'Fungerar också om ett är anslutet'],
    ] : [
      ['Piltangenter ↑ ↓ / W S', 'Gå framåt / bakåt'], ['Piltangenter ← →', 'Vrid'], ['A D  eller  Alt + ← →', 'Sidsteg'],
      ['F  /  vänster musknapp  /  Ctrl', 'Skjut'], ['Mellanslag  /  E', 'Öppna dörr, skjut lönnvägg, dra spaken'],
      ['Shift', 'Spring'], ['1 – 4  /  mushjul', 'Byt vapen'], ['Tab', 'Karta'], ['Klicka i spelet', 'Musstyrning (Esc släpper)'],
      ['M', 'Musik av/på'], ['Esc', 'Paus'],
    ];
    ctx.textAlign = 'left';
    rows.forEach(([k, v], i) => {
      const y = (100 + i * 24) * s;
      ctx.font = `700 ${Math.round(13 * s)}px ${FONT}`; ctx.fillStyle = '#ffd890'; ctx.textAlign = 'right'; ctx.fillText(k, W / 2 - 12 * s, y);
      ctx.font = `500 ${Math.round(13 * s)}px ${FONT}`; ctx.fillStyle = '#d8e0ec'; ctx.textAlign = 'left'; ctx.fillText(v, W / 2 + 12 * s, y);
    });
    if (!IS_TOUCH) textCenter('Tips: Ctrl + W stänger fliken i webbläsaren. Skjut med F eller musen om du går med WASD.', 372, 11, '#e0a070', 600);
  }
  if (G.mode === 'about') {
    textCenter('OM SPELET', 70, 24, '#ffe8c8', 900);
    let y = wrapText('Stadsholmen 3D är ett fristående spel i stil med 90-talets korridorskjutare. Grafik, banor, ljud och musik är gjorda från grunden och genereras i webbläsaren.', 110, 13, 480);
    y = wrapText('En smitta bryter ut i Stockholm en snöig decembernatt. Du är polis i Gamla stan när de första smittade går till anfall. Ta dig genom staden och ombord på nattåget norrut, genom Gävle och Sandviken i snöstorm, vidare till Robertsholm utanför Hofors, där det ska finnas en nödsändare, och därifrån med räddningståget till Falun, där lägret vid Stora Torget har fallit, ner i Falu gruva och till sist via Borlänge med nattåget mot Östersund. Smittan, tågbolaget Nordstjärnan och händelserna är påhittade.', y + 14, 13, 480);
    y = wrapText('Banorna Gävle C, Sandviken, Robertsholm, Falun och Borlänge bygger på kartdata från OpenStreetMap (© OpenStreetMap-bidragsgivare, openstreetmap.org/copyright), Robertsholm även på husdata från Microsoft Global ML Building Footprints, båda under ODbL.', y + 14, 12, 480, '#9fb0c8');
    wrapText(IS_TOUCH ? 'Tryck för att gå tillbaka.' : 'Tryck Enter eller Esc för att gå tillbaka.', y + 22, 12, 480, '#7f8ea4');
  }
  if (G.mode === 'briefing') {
    ctx.fillStyle = 'rgba(4,6,12,0.85)'; ctx.fillRect(0, 0, W, H);
    textCenter(M.L.title.toUpperCase(), 110, 16, '#7fb0f0', 800);
    textCenter(M.L.name, 150, 40, '#ffe8c8', 900);
    const y = wrapText(M.L.brief, 195, 14, 460);
    textCenter(`Svårighetsgrad: ${DIFFS[G.diff].name}`, y + 22, 12, '#9fb0c8', 600);
    if (G.modeT % 1 < 0.7) textCenter(IS_TOUCH ? 'Tryck för att börja' : 'Tryck Enter för att börja', y + 60, 15, '#ffffff', 700);
  }
  if (G.mode === 'tally') drawTally();
  if (G.mode === 'gameover') {
    ctx.fillStyle = 'rgba(40,0,0,0.75)'; ctx.fillRect(0, 0, W, H);
    textCenter('DU KLARADE DIG INTE', 170, 30, '#ff8070', 900);
    textCenter(`Poäng: ${G.score}`, 215, 18, '#ffe8c8', 700);
    if (G.modeT > 1 && G.modeT % 1 < 0.7) textCenter(OK_TXT, 280, 14, '#fff', 600);
  }
  if (G.mode === 'victory') {
    ctx.fillStyle = 'rgba(4,8,16,0.85)'; ctx.fillRect(0, 0, W, H);
    textCenter('NORRUT', 120, 32, '#ffe8c8', 900);
    const y = wrapText('Kopplet släpper, och de smittade vagnarna blir kvar i snön medan loket drar vidare genom natten. I gryningen rullar ni in i Östersund, där vakterna på perrongen bär reflexvästar och någon delar ut varm soppa. Smittan är inte över, men den här natten tog ni er hela vägen norrut.', 165, 14, 470);
    textCenter(`Slutpoäng: ${G.score}`, y + 30, 22, '#ffd060', 800);
    if (G.modeT > 1.5 && G.modeT % 1 < 0.7) textCenter(OK_TXT, y + 75, 14, '#fff', 600);
  }
}
function drawTally() {
  const T = G.tally; T.t += 1 / 60;
  ctx.fillStyle = 'rgba(4,6,12,0.88)'; ctx.fillRect(0, 0, W, H);
  textCenter(`${M.L.title} avklarat`, 80, 16, '#7fb0f0', 800);
  textCenter(M.L.name, 118, 34, '#ffe8c8', 900);
  // räkna upp
  const step = (key, target) => { if (T.shown[key] < target) { T.shown[key] = Math.min(target, T.shown[key] + (key === 'b' ? 400 : 2)); if ((G.modeT * 30 | 0) % 2) Snd.play('tally', 0.6); return false; } return true; };
  let done = step('k', T.k) && step('s', T.s) && step('e', T.e) && step('b', T.bonus);
  const fmt = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  const rows = [['Nedkämpade', T.shown.k + ' %'], ['Hemliga utrymmen', T.shown.s + ' %'], ['Fynd', T.shown.e + ' %'], ['Tid', fmt(T.time)], ['Riktvärde', fmt(T.par)], ['Bonus', String(T.shown.b)]];
  const s = W / 640;
  rows.forEach(([k, v], i) => {
    const y = (170 + i * 28) * s;
    ctx.font = `700 ${Math.round(16 * s)}px ${FONT}`; ctx.textAlign = 'right'; ctx.fillStyle = '#c8d4e8'; ctx.fillText(k, W / 2 - 10 * s, y);
    ctx.textAlign = 'left'; ctx.fillStyle = '#ffd890'; ctx.fillText(v, W / 2 + 10 * s, y);
  });
  if (done && !T.added) { T.added = true; addScore(T.bonus); }
  if (done && G.modeT % 1 < 0.7) textCenter(OK_TXT, 360, 14, '#fff', 600);
  T.done = done;
}

// ---------- Inmatning ----------
const PREVENT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'AltLeft', 'AltRight', 'ControlLeft', 'ControlRight', 'KeyS']);
addEventListener('keydown', e => {
  Snd.init();
  if (PREVENT.has(e.code) || (e.ctrlKey && e.code !== 'KeyR')) e.preventDefault();
  if (e.repeat && G.mode !== 'play') { if (!['ArrowUp', 'ArrowDown'].includes(e.code)) return; }
  keys[e.code] = true;
  const ok = e.code === 'Enter' || e.code === 'NumpadEnter' || (e.code === 'Space' && G.mode !== 'play');
  switch (G.mode) {
    case 'play':
      if (e.repeat) return;
      if (e.code === 'Space' || e.code === 'KeyE') useAction();
      else if (e.code === 'Escape' || e.code === 'KeyP') { G.mode = 'paused'; G.menu = 0; G.pauseFrom = 'play'; if (document.pointerLockElement) document.exitPointerLock(); }
      else if (e.code === 'Tab') G.showMap = !G.showMap;
      else if (e.code === 'KeyM') { const on = Snd.toggleMusic(); message(on ? 'Musik på' : 'Musik av'); }
      else if (/^Digit[1-4]$/.test(e.code)) selectWeapon(+e.code[5] - 1);
      break;
    case 'title': case 'diff': case 'paused': {
      const n = menuItems().length;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') { G.menu = (G.menu + n - 1) % n; Snd.play('menu', 0.5); }
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') { G.menu = (G.menu + 1) % n; Snd.play('menu', 0.5); }
      else if (ok) menuSelect();
      else if (e.code === 'Escape') {
        if (G.mode === 'diff') { G.mode = 'title'; G.menu = 0; }
        else if (G.mode === 'paused') { G.mode = G.pauseFrom === 'briefing' ? 'briefing' : 'play'; G.pauseFrom = null; }
      }
      break;
    }
    case 'help': case 'about': if (ok || e.code === 'Escape') { G.mode = 'title'; Snd.play('menu'); } break;
    case 'briefing': if (ok) beginLevel(); else if (e.code === 'Escape') { G.mode = 'paused'; G.menu = 0; G.pauseFrom = 'briefing'; } break;
    case 'tally':
      if (ok) {
        const T = G.tally;
        if (!T.done) { T.shown = { k: T.k, s: T.s, e: T.e, b: T.bonus }; }
        else nextLevel();
      }
      break;
    case 'gameover': if (ok && G.modeT > 1) toTitle(); break;
    case 'victory': if (ok && G.modeT > 1.5) toTitle(); break;
  }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; mouseFire = false; });
canvas.addEventListener('mousedown', e => {
  Snd.init();
  if (G.mode !== 'play') return;
  if (!document.pointerLockElement && canvas.requestPointerLock) { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) { /* musstyrning saknas, tangentbordet räcker */ } }
  if (e.button === 0) mouseFire = true;
});
addEventListener('mouseup', e => { if (e.button === 0) mouseFire = false; });
document.addEventListener('pointerlockchange', () => { pointerLocked = document.pointerLockElement === canvas; if (!pointerLocked) mouseFire = false; });
addEventListener('mousemove', e => { if (pointerLocked && G.mode === 'play') mouseDX += e.movementX; });
canvas.addEventListener('wheel', e => {
  if (G.mode !== 'play') return; e.preventDefault();
  const dir = e.deltaY > 0 ? 1 : -1; let i = P.cur;
  for (let k = 0; k < 4; k++) { i = (i + dir + 4) % 4; if (P.weapons[i] && (i === 0 || P.ammo > 0)) { selectWeapon(i); break; } }
}, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
// Ctrl+W kan inte stoppas av sidan, men webbläsaren frågar först om ett spel pågår
addEventListener('beforeunload', e => { if (G.hasGame) { e.preventDefault(); e.returnValue = ''; } });

// ---------- Start ----------
function boot() {
  setQuality(IS_TOUCH ? 0 : 1);
  ctx.fillStyle = '#05080d'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#c8d8f0'; ctx.font = `700 20px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('Bygger Gamla stan…', W / 2, H / 2);
  setTimeout(() => {
    Tex.init(); Spr.init();
    toTitle();
    requestAnimationFrame(t => { lastTS = t; requestAnimationFrame(frame); });
  }, 30);
}
boot();
