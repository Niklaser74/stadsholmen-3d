#!/usr/bin/env node
// Bygger en bana till Stadsholmen 3D ur OpenStreetMap-data.
//
//   node tools/osm-to-level.js --center 60.57102,16.27043 --cell 4 --size 48 --ms --min-house 16 \
//        --name Robertsholm --cache tools/osm/robertsholm.json --out bana.json
//
// Flaggor
//   --center LAT,LON   mittpunkt                      (eller --bbox S,W,N,E)
//   --radius M         halva sidan i meter; ger storleken om --size saknas
//   --cell M           meter per ruta (2–4), standard 3
//   --size N | WxH     rutnätets storlek, högst 48x48
//   --cache FIL        rådata från Overpass sparas här och återanvänds (ingen nätverkstrafik då)
//   --refresh          hämta på nytt även om cachen finns
//   --name, --title    banans namn och rubrik ("Uppdrag N")
//   --seed N           slumpfrö (samma frö + samma data = samma bana)
//   --synth auto|on|off  hitta på villor i bostadskvarter som saknar byggnader i OSM (standard auto)
//   --ms               komplettera med Microsofts maskinritade huskonturer (ODbL) där OSM saknar hus
//   --wood P           andel villor som blir trähus (V faluröd, E gul), standard 0.5; resten blir stenhus
//   --review FIL       skriv en granskningslista (markdown) över husen: karta, gata, länkar och en
//                      kolumn för material som fylls i för hand (röd, gul eller sten)
//   --materials FIL    läs en ifylld granskningslista; husen får det angivna materialet i stället för
//                      slumpen. Tomma rader slumpas som vanligt.
//   --storeys N        våningar på fasader mot gatan, standard 2 (Gamla stan-banorna har 3)
//   --min-house M      förstora små hus kring sin mittpunkt till minst M meter i sida (högst dubbla
//                      storleken), så att villor får plats med ett rum innanför väggarna
//   --out FIL          skriv banan som JSON (går att köra med tools/check-levels.js FIL)
//   --js               skriv banan som JS-objekt för LEVELS i js/levels.js på stdout
//   --preview          rita kartan i terminalen
//
// Kartdata © OpenStreetMap-bidragsgivare, tillgänglig under ODbL (https://www.openstreetmap.org/copyright).
// Använd inte Google Maps eller andra källor vars villkor förbjuder att man härleder innehåll ur kartan.
'use strict';
const fs = require('fs');
const path = require('path');
const { WALL_CHARS, PUSH_CHARS } = require('../js/levels.js');
const { checkLevel } = require('./check-levels.js');

// ---------- argument ----------
function parseArgs(argv) {
  const a = { cell: 3, seed: 1, synth: 'auto', title: 'Uppdrag', name: 'OSM-bana' };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = () => argv[++i];
    if (k === '--center') a.center = v().split(',').map(Number);
    else if (k === '--bbox') a.bbox = v().split(',').map(Number);
    else if (k === '--radius') a.radius = +v();
    else if (k === '--cell') a.cell = +v();
    else if (k === '--size') { const s = v().split('x').map(Number); a.w = s[0]; a.h = s[1] || s[0]; }
    else if (k === '--cache') a.cache = v();
    else if (k === '--refresh') a.refresh = true;
    else if (k === '--name') a.name = v();
    else if (k === '--title') a.title = v();
    else if (k === '--seed') a.seed = +v();
    else if (k === '--synth') a.synth = v();
    else if (k === '--ms') a.ms = true;
    else if (k === '--wood') a.wood = +v();
    else if (k === '--storeys') a.storeys = +v();
    else if (k === '--review') a.review = v();
    else if (k === '--materials') a.materials = v();
    else if (k === '--min-house') a.minHouse = +v();
    else if (k === '--out') a.out = v();
    else if (k === '--js') a.js = true;
    else if (k === '--preview') a.preview = true;
    else if (k === '--help' || k === '-h') { a.help = true; }
    else throw new Error('Okänd flagga: ' + k);
  }
  return a;
}

// ---------- slump ----------
function rng(seed) {
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
  return r;
}

// ---------- Overpass ----------
const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
function overpassQuery([s, w, n, e]) {
  const bb = `${s},${w},${n},${e}`;
  return `[out:json][timeout:60][bbox:${bb}];(way["building"];relation["building"];way["highway"];way["railway"];way["natural"];relation["natural"="water"];way["waterway"];way["landuse"];relation["landuse"];way["leisure"];way["amenity"];);out geom;`;
}
async function fetchOverpass(bbox) {
  const body = 'data=' + encodeURIComponent(overpassQuery(bbox));
  let lastErr;
  for (let round = 0; round < 4; round++) {
    for (const url of ENDPOINTS) {
      try {
        const res = await fetch(url, { method: 'POST', body, headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'stadsholmen-3d-osm-to-level/1.0' } });
        const txt = await res.text();
        if (res.ok && txt.trim().startsWith('{')) { const j = JSON.parse(txt); if (j.elements) return { endpoint: url, data: j }; }
        lastErr = new Error(`${url}: HTTP ${res.status}`);
      } catch (e) { lastErr = e; }
      process.stderr.write(`  ${lastErr.message}\n`);
    }
    const wait = 5000 * 2 ** round; process.stderr.write(`  Overpass upptaget, väntar ${wait / 1000} s…\n`);
    await new Promise(r => setTimeout(r, wait));
  }
  throw lastErr;
}

// ---------- Microsoft Global ML Building Footprints ----------
// Hus per land och quadkey (zoom 9), en gzippad fil med en GeoJSON-feature per rad. Licens ODbL.
const MS_LINKS = 'https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv';
function quadkey(lat, lon, z) {
  const x = (lon + 180) / 360, sn = Math.sin(lat * Math.PI / 180), y = 0.5 - Math.log((1 + sn) / (1 - sn)) / (4 * Math.PI);
  const tx = Math.floor(x * 2 ** z), ty = Math.floor(y * 2 ** z); let q = '';
  for (let i = z; i > 0; i--) { const m = 1 << (i - 1); q += ((tx & m) ? 1 : 0) + ((ty & m) ? 2 : 0); }
  return q;
}
async function fetchMs([s, w, n, e]) {
  const zlib = require('zlib');
  const links = (await (await fetch(MS_LINKS)).text()).split('\n');
  const keys = new Set([[s, w], [s, e], [n, w], [n, e]].map(([la, lo]) => quadkey(la, lo, 9)));
  const urls = links.map(l => l.split(',')).filter(c => keys.has(c[1])).map(c => c[2]);
  if (!urls.length) throw new Error('Microsoft har inga hus för quadkey ' + [...keys].join(', '));
  const out = [];
  for (const url of urls) {
    process.stderr.write(`  hämtar ${url.split('/').slice(-3, -1).join(' ')} …\n`);
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    for (const line of zlib.gunzipSync(buf).toString('utf8').split('\n')) {
      if (!line.trim()) continue;
      const ring = JSON.parse(line).geometry.coordinates[0];
      if (!ring.some(([lo, la]) => la >= s && la <= n && lo >= w && lo <= e)) continue;
      out.push({ type: 'ms', id: 'ms' + out.length, tags: { building: 'yes', source: 'microsoft' }, polys: [{ outer: ring.map(([lo, la]) => [+la.toFixed(7), +lo.toFixed(7)]), holes: [] }] });
    }
  }
  return out;
}

// ---------- geometri ----------
const M_LAT = 110540;
function projector(lat0, lon0) { const kx = Math.cos(lat0 * Math.PI / 180) * 111320; return p => [(p.lon - lon0) * kx, (lat0 - p.lat) * M_LAT]; }
function pointInPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function segDist(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
  let t = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0; t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
// relationer (multipolygon): ytterringar som egna polygoner, innerringar som hål
function polygonsOf(el, P) {
  const pt = ([lat, lon]) => P({ lat, lon });
  if (el.polys) return el.polys.map(p => ({ outer: p.outer.map(pt), holes: p.holes.map(hh => hh.map(pt)) }));
  if (el.type === 'way' && el.geometry && el.geometry.length > 2) return [{ outer: el.geometry.map(P), holes: [] }];
  return [];
}
// Rådata görs om innan den cachas: multipolygonernas vägar sätts ihop till ringar och alla ytor
// klipps mot utsnittet. Då blir cachen liten även när en skogsrelation sträcker sig över hela kommunen.
const AREA_KEYS = ['building', 'landuse', 'natural', 'leisure', 'amenity'];
function assembleRings(ways) {
  const key = p => p[0] + ',' + p[1];
  const left = ways.map(wy => wy.slice()), rings = [];
  while (left.length) {
    const ring = left.shift();
    for (let guard = 0; guard < 10000 && key(ring[0]) !== key(ring[ring.length - 1]); guard++) {
      const end = key(ring[ring.length - 1]);
      const j = left.findIndex(wy => key(wy[0]) === end || key(wy[wy.length - 1]) === end);
      if (j < 0) break;
      const nx = left.splice(j, 1)[0];
      if (key(nx[0]) !== end) nx.reverse();
      ring.push(...nx.slice(1));
    }
    if (ring.length > 3) rings.push(ring);
  }
  return rings;
}
function clipRing(ring, [s, w, n, e]) {
  let pts = ring;
  const edges = [[p => p[0] >= s, (a, b) => lerp(a, b, (s - a[0]) / (b[0] - a[0]))], [p => p[0] <= n, (a, b) => lerp(a, b, (n - a[0]) / (b[0] - a[0]))],
    [p => p[1] >= w, (a, b) => lerp(a, b, (w - a[1]) / (b[1] - a[1]))], [p => p[1] <= e, (a, b) => lerp(a, b, (e - a[1]) / (b[1] - a[1]))]];
  function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
  for (const [inside, cut] of edges) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      if (inside(a)) { out.push(a); if (!inside(b)) out.push(cut(a, b)); } else if (inside(b)) out.push(cut(a, b));
    }
    pts = out; if (!pts.length) break;
  }
  return pts.map(p => [+p[0].toFixed(7), +p[1].toFixed(7)]);
}
function normalize(elements, bbox) {
  const out = [];
  for (const el of elements) {
    const t = el.tags || {};
    const isArea = AREA_KEYS.some(k => t[k]) && !t.highway && !t.waterway && !(t.railway && t.railway !== 'platform');
    if (el.type === 'relation') {
      if (!el.members) continue;
      const geo = role => el.members.filter(m => m.type === 'way' && m.geometry && (role === 'inner' ? m.role === 'inner' : m.role !== 'inner')).map(m => m.geometry.filter(Boolean).map(p => [p.lat, p.lon]));
      const outers = assembleRings(geo('outer')).map(r => clipRing(r, bbox)).filter(r => r.length > 2);
      const holes = assembleRings(geo('inner')).map(r => clipRing(r, bbox)).filter(r => r.length > 2);
      if (outers.length) out.push({ type: 'relation', id: el.id, tags: t, polys: outers.map(o => ({ outer: o, holes })) });
    } else if (el.type === 'way' && el.geometry) {
      const g = el.geometry.filter(Boolean).map(p => [p.lat, p.lon]);
      const closed = g.length > 3 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1];
      if (isArea && closed) { const r = clipRing(g, bbox); if (r.length > 2) out.push({ type: 'way', id: el.id, tags: t, polys: [{ outer: r, holes: [] }] }); }
      else out.push({ type: 'way', id: el.id, tags: t, geometry: el.geometry.filter(Boolean).map(p => ({ lat: +p.lat.toFixed(7), lon: +p.lon.toFixed(7) })) });
    }
  }
  return out;
}
function polyArea(r) { let A = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) A += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return Math.abs(A / 2); }
function centroid(r) { return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]; }
function inPolys(x, y, polys) { return polys.some(p => pointInPoly(x, y, p.outer) && !p.holes.some(h => pointInPoly(x, y, h))); }

const ROAD_W = { motorway: 14, trunk: 11, primary: 10, secondary: 8, tertiary: 7, unclassified: 6, residential: 6, living_street: 5, pedestrian: 5, service: 4, track: 4, footway: 2.5, cycleway: 2.5, path: 2, steps: 2, bridleway: 2.5 };
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIR8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

// ---------- huvudsak ----------
// Celltyper i rasterlagret
const OPEN = 0, ROAD = 1, BLD = 2, WATER = 3, WOOD = 4;

function generate(raw, opt, debug = {}) {
  const R = rng(opt.seed);
  const { w, h, cell } = opt;
  const [lat0, lon0] = opt.center;
  const P = projector(lat0, lon0);
  const ox = -w * cell / 2, oy = -h * cell / 2;
  const cx = x => ox + (x + 0.5) * cell, cy = y => oy + (y + 0.5) * cell;
  const n = w * h, I = (x, y) => y * w + x, inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;

  const kind = new Uint8Array(n);           // OPEN/ROAD/BLD/WATER/WOOD
  const bid = new Int32Array(n).fill(-1);   // byggnadsindex
  const land = new Array(n).fill(null);     // markanvändning (residential, industrial, forest …)
  const roadClass = new Array(n).fill(null);
  const buildings = [];                     // { tags, cells: [], wall, synth }

  const els = raw.elements;
  // 1) markanvändning och vatten/skog
  for (const el of els) {
    const t = el.tags || {};
    const lu = t.landuse || (t.natural && t.natural !== 'water' ? t.natural : null) || (t.leisure || null);
    const water = t.natural === 'water' || t.waterway === 'riverbank' || t.landuse === 'reservoir' || t.landuse === 'basin';
    if (!lu && !water) continue;
    const polys = polygonsOf(el, P); if (!polys.length) continue;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!inPolys(cx(x), cy(y), polys)) continue;
      if (water) kind[I(x, y)] = WATER;
      else {
        land[I(x, y)] = lu;
        if (['forest', 'wood', 'scrub', 'wetland'].includes(lu) && kind[I(x, y)] === OPEN) kind[I(x, y)] = WOOD;
      }
    }
  }
  // 2) vattendrag som linjer
  for (const el of els) {
    const t = el.tags || {}; if (!t.waterway || !el.geometry || t.tunnel) continue;
    const wd = { river: 12, canal: 8, stream: 3, ditch: 1.5, drain: 1.5 }[t.waterway]; if (!wd) continue;
    const line = el.geometry.map(P);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      for (let i = 1; i < line.length; i++) if (segDist(cx(x), cy(y), line[i - 1], line[i]) <= Math.max(wd / 2, cell * 0.5)) { kind[I(x, y)] = WATER; break; }
    }
  }
  // 3) vägar (en bro över vatten blir väg)
  for (const el of els) {
    const t = el.tags || {}; if (!el.geometry) continue;
    let wd = t.highway ? ROAD_W[t.highway] : null;
    if (!wd && t.railway && ['rail', 'platform'].includes(t.railway)) wd = 4;
    if (!wd || t.tunnel === 'yes' || t.area === 'yes') continue;
    const half = Math.max(wd / 2, wd >= 4 ? cell : cell * 0.6);
    const line = el.geometry.map(P);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = I(x, y);
      if (kind[i] === WATER && t.bridge !== 'yes') continue;
      for (let s = 1; s < line.length; s++) if (segDist(cx(x), cy(y), line[s - 1], line[s]) <= half) { kind[i] = ROAD; roadClass[i] = t.highway || t.railway; break; }
    }
  }
  // 4) byggnader: en ruta räknas om minst hälften av den täcks (3x3 stickprov)
  const bEls = els.filter(el => el.tags && el.tags.building && el.tags.building !== 'roof');
  bEls.sort((a, b) => (a.tags.source === 'microsoft') - (b.tags.source === 'microsoft'));
  for (const el of bEls) {
    let t = el.tags, polys = polygonsOf(el, P); if (!polys.length) continue;
    const ms = t.source === 'microsoft';
    const area = polyArea(polys[0].outer);
    if (ms) t = { ...t, building: area < 25 ? 'shed' : area > 300 ? 'barn' : 'house' };
    if (opt.minHouse && Math.sqrt(area) < opt.minHouse) {
      const f = Math.min(2, opt.minHouse / Math.sqrt(area)), [mx, my] = centroid(polys[0].outer);
      const sc = ([x, y]) => [mx + (x - mx) * f, my + (y - my) * f];
      polys = polys.map(p => ({ outer: p.outer.map(sc), holes: p.holes.map(hh => hh.map(sc)) }));
    }
    // rätas upp: motorn har bara raka väggar i rutnätet, så sneda hus blir trappklumpar utan rum.
    // Huset ersätts av en axelparallell rektangel med samma mittpunkt, yta och proportioner.
    if (polyArea(polys[0].outer) < 1500 && !polys[0].holes.length) {
      const r = polys[0].outer, [mx, my] = centroid(r);
      let best = 0, ang = 0;
      for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > best) { best = L; ang = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
      const ux = Math.cos(ang), uy = Math.sin(ang);
      const us = r.map(([x, y]) => (x - mx) * ux + (y - my) * uy), vs = r.map(([x, y]) => -(x - mx) * uy + (y - my) * ux);
      let L = Math.max(...us) - Math.min(...us), W = Math.max(...vs) - Math.min(...vs);
      const k = Math.sqrt(polyArea(r) / Math.max(1, L * W)); L *= k; W *= k;
      const alongX = Math.abs(ux) >= Math.abs(uy);
      // små hus får minst --min-house i båda riktningarna, annars ryms inget rum mellan väggarna
      if (opt.minHouse && polyArea(r) < 400) { L = Math.max(L, opt.minHouse); W = Math.max(W, opt.minHouse); }
      const hx = (alongX ? L : W) / 2, hy = (alongX ? W : L) / 2;
      polys = [{ outer: [[mx - hx, my - hy], [mx + hx, my - hy], [mx + hx, my + hy], [mx - hx, my + hy]], holes: [] }];
    }
    const b = { tags: t, cells: [], synth: false, ms, ...houseKey(el) };
    let clash = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let hit = 0;
      for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++) if (inPolys(ox + (x + (sx + 0.5) / 3) * cell, oy + (y + (sy + 0.5) / 3) * cell, polys)) hit++;
      if (hit >= 4) { if (bid[I(x, y)] < 0) b.cells.push(I(x, y)); else if (!buildings[bid[I(x, y)]].ms) clash++; }
    }
    if (!b.cells.length || (ms && clash)) continue; // OSM-huset vinner
    for (const c of b.cells) { kind[c] = BLD; bid[c] = buildings.length; }
    // en tomt runt huset: ingen skog tätt inpå väggarna
    for (const c of b.cells) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = c % w + dx, y = ((c / w) | 0) + dy; if (inside(x, y) && kind[I(x, y)] === WOOD) kind[I(x, y)] = OPEN; }
    buildings.push(b);
  }

  // 5) kvarter = sammanhängande öppen mark; hitta på villor där OSM saknar hus
  const block = new Int32Array(n).fill(-1), blocks = [];
  for (let i0 = 0; i0 < n; i0++) {
    if ((kind[i0] !== OPEN && kind[i0] !== WOOD) || block[i0] >= 0) continue;
    const cells = [i0]; block[i0] = blocks.length;
    for (let q = 0; q < cells.length; q++) {
      const c = cells[q], x = c % w, y = (c / w) | 0;
      for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (!inside(nx, ny)) continue; const ni = I(nx, ny); if ((kind[ni] === OPEN || kind[ni] === WOOD) && block[ni] < 0) { block[ni] = blocks.length; cells.push(ni); } }
    }
    blocks.push(cells);
  }
  const resLand = new Set(['residential', 'farmyard', 'allotments']);
  const roadDist = bfsDist(w, h, i => kind[i] === ROAD, i => kind[i] === OPEN || kind[i] === WOOD);
  // OSM saknar ofta villor. I läge auto hittas hus på där marken är bostadsområde eller där närmaste
  // väg är en bostadsgata, men aldrig närmare än tre rutor från ett riktigt OSM-hus.
  const RES_ROADS = new Set(['residential', 'living_street']);
  const nearRoad = new Array(n).fill(null);
  { const q = []; for (let i = 0; i < n; i++) if (kind[i] === ROAD) { nearRoad[i] = roadClass[i]; q.push(i); }
    for (let k = 0; k < q.length; k++) { const c = q[k], x = c % w, y = (c / w) | 0; for (const [dx, dy] of DIRS) { if (!inside(x + dx, y + dy)) continue; const ni = I(x + dx, y + dy); if ((kind[ni] !== OPEN && kind[ni] !== WOOD) || nearRoad[ni] !== null) continue; nearRoad[ni] = nearRoad[c]; q.push(ni); } } }
  const osmDist = bfsDist(w, h, i => bid[i] >= 0, () => true);
  const synthOk = c => opt.synth === 'on' || (realHouses && osmDist[c] > 2) || ((resLand.has(land[c]) || RES_ROADS.has(nearRoad[c])) && (osmDist[c] < 0 || osmDist[c] > 3));
  // duger huset som spakhus? det behöver ett inre på minst 5 rutors längd som går att dela
  const spanOk = b => {
    const k = buildings.indexOf(b);
    const inner = b.cells.filter(c => { const x = c % w, y = (c / w) | 0; return x > 0 && y > 0 && x < w - 1 && y < h - 1 && DIR8.every(([dx, dy]) => bid[I(x + dx, y + dy)] === k); });
    if (inner.length < 8) return false;
    const xs = inner.map(c => c % w), ys = inner.map(c => (c / w) | 0);
    return Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 1 >= 5;
  };
  const realHouses = buildings.some(b => b.ms);
  const synthMode = opt.synth !== 'auto' ? opt.synth : realHouses ? (buildings.some(spanOk) ? 'off' : 'big') : 'auto';
  let bigDone = false;
  blocks.forEach((cells, bi) => {
    if (synthMode === 'off' || cells.length < 30 || (synthMode === 'big' && bigDone)) return;
    synthHouses(cells, bi);
  });
  function synthHouses(cells, bi) {
    const taken = new Uint8Array(n); // hus + en rutas tomtgräns
    for (const c of cells) if (!synthOk(c)) taken[c] = 1;
    const cand = R.shuffle(cells.filter(c => roadDist[c] >= 2 && roadDist[c] <= 3 && synthOk(c)));
    let big = true; // första huset i kvarteret blir en större gård eller ett magasin
    for (const c of cand) {
      if (synthMode === 'big' && (bigDone || !big)) break;
      // husstorlek i meter, omräknad till rutor (villa 12–17 m, gård/magasin 24–30 m)
      const m = v => Math.max(4, Math.round(v / cell));
      const hw = big ? Math.max(7, m(R.int(24, 30))) : m(R.int(12, 17)), hh = big ? Math.max(6, m(R.int(20, 24))) : m(R.int(11, 14));
      for (const [ww, hhh] of [[hw, hh], [hh, hw]]) {
        // försök lägga huset så att hörnet c är närmast vägen
        let placed = false;
        for (const [sx, sy] of [[0, 0], [-(ww - 1), 0], [0, -(hhh - 1)], [-(ww - 1), -(hhh - 1)]]) {
          const x0 = c % w + sx, y0 = ((c / w) | 0) + sy;
          let ok = true;
          for (let y = y0 - 1; y <= y0 + hhh && ok; y++) for (let x = x0 - 1; x <= x0 + ww && ok; x++) {
            if (!inside(x, y)) { ok = false; break; }
            const i = I(x, y), edge = x === x0 - 1 || y === y0 - 1 || x === x0 + ww || y === y0 + hhh;
            if (edge) { if (kind[i] === BLD || taken[i] === 2) ok = false; }
            else if (block[i] !== bi || taken[i] || roadDist[i] < 1) ok = false;
          }
          if (!ok) continue;
          const b = { tags: { building: big ? R.pick(['barn', 'house', 'warehouse']) : 'house' }, cells: [], synth: true };
          if (big) bigDone = true;
          big = false;
          for (let y = y0; y <= y0 + hhh - 1; y++) for (let x = x0; x <= x0 + ww - 1; x++) { const i = I(x, y); b.cells.push(i); kind[i] = BLD; bid[i] = buildings.length; taken[i] = 2; }
          for (let y = y0 - 2; y <= y0 + hhh + 1; y++) for (let x = x0 - 2; x <= x0 + ww + 1; x++) if (inside(x, y) && kind[I(x, y)] === WOOD) kind[I(x, y)] = OPEN;
          for (let y = y0 - 1; y <= y0 + hhh; y++) for (let x = x0 - 1; x <= x0 + ww; x++) if (inside(x, y) && !taken[I(x, y)]) taken[I(x, y)] = 1;
          buildings.push(b); placed = true; break;
        }
        if (placed) break;
      }
    }
    // uthus längre in på tomterna
    if (synthMode === 'big') return;
    for (const c of R.shuffle(cells.filter(c => roadDist[c] >= 5 && !taken[c]))) {
      const x0 = c % w, y0 = (c / w) | 0; let ok = true;
      for (let y = y0 - 1; y <= y0 + 2 && ok; y++) for (let x = x0 - 1; x <= x0 + 2 && ok; x++) if (!inside(x, y) || taken[I(x, y)] || (kind[I(x, y)] !== OPEN && kind[I(x, y)] !== WOOD)) ok = false;
      if (!ok || R() < 0.5) continue;
      const b = { tags: { building: 'shed' }, cells: [], synth: true };
      for (let y = y0; y <= y0 + 1; y++) for (let x = x0; x <= x0 + 1; x++) { const i = I(x, y); b.cells.push(i); kind[i] = BLD; bid[i] = buildings.length; }
      for (let y = y0 - 1; y <= y0 + 2; y++) for (let x = x0 - 1; x <= x0 + 2; x++) if (inside(x, y) && !taken[I(x, y)]) taken[I(x, y)] = 1;
      buildings.push(b);
    }
  }

  // 6) väggtyper per byggnad
  buildings.forEach(b => {
    const t = b.tags.building;
    if (['church', 'chapel', 'cathedral'].includes(t) || b.tags.amenity === 'place_of_worship') b.wall = 'C';
    else if (['train_station', 'transportation'].includes(t)) b.wall = '#';
    else if (['industrial', 'warehouse', 'factory', 'commercial', 'retail'].includes(t)) b.wall = 'B';
    else if (['shed', 'barn', 'farm_auxiliary', 'garage', 'garages', 'stable', 'cabin'].includes(t)) b.wall = 'R';
    else if (['castle', 'palace', 'public', 'civic', 'school', 'townhall'].includes(t)) b.wall = R.pick(['P', 'G']);
    else b.wall = R.pick(['R', 'R', 'R', 'Y', 'P', '#']);
  });

  const rasterStr = () => { const raster = []; for (let y = 0; y < h; y++) { let r = ''; for (let x = 0; x < w; x++) { const i = I(x, y); r += kind[i] === ROAD ? '=' : kind[i] === BLD ? (buildings[bid[i]].synth ? 'h' : buildings[bid[i]].ms ? 'M' : 'H') : kind[i] === WATER ? '~' : kind[i] === WOOD ? 't' : land[i] ? '_' : ' '; } raster.push(String(y).padStart(2) + ' ' + r); } return raster.join('\n'); };
  debug.raster = rasterStr;

  // trähus: villor och uthus blir slumpvis trähus, små hus oftare än stora. Eget slumpfrö,
  // så att dörrar, fiender och föremål hamnar likadant oavsett andel trähus.
  {
    const RW = rng(opt.seed * 7919 + 17), share = opt.wood === undefined ? 0.5 : opt.wood;
    buildings.forEach(b => {
      const t = b.tags.building, roll = RW(), colour = RW();
      b.stoneWall = b.wall; // väggen före slumpen, om granskningen säger sten
      if (!share || b.wall === 'C' || b.wall === 'G' || b.wall === 'B' || b.wall === '#' && ['train_station', 'transportation'].includes(t)) return;
      const villa = ['house', 'detached', 'semidetached_house', 'residential', 'yes', 'bungalow', 'cabin', 'farm', 'terrace'].includes(t);
      const outhouse = ['shed', 'barn', 'farm_auxiliary', 'garage', 'garages', 'stable'].includes(t);
      if (!villa && !outhouse) return;
      const p = outhouse ? Math.min(1, share * 1.6) : b.cells.length <= 20 ? Math.min(1, share * 1.2) : share * 0.8;
      if (roll < p) b.wall = outhouse || colour < 0.7 ? 'V' : 'E';
    });
  }
  // handgranskat material går före slumpen (--materials)
  if (opt.materialMap) buildings.forEach(b => {
    const m = b.key && opt.materialMap[b.key]; if (!m) return;
    if (m === 'V' || m === 'E') b.wall = m;
    else if (b.wall === 'V' || b.wall === 'E') b.wall = b.stoneWall === 'V' || b.stoneWall === 'E' ? 'R' : b.stoneWall;
  });

  // ---------- teckenrutnät ----------
  const FILL = opt.fill || 'B';
  const g = new Array(n).fill(FILL);
  for (let i = 0; i < n; i++) {
    if (kind[i] === ROAD || kind[i] === OPEN || kind[i] === WOOD) g[i] = '.';
    else if (kind[i] === BLD) g[i] = buildings[bid[i]].wall;
  }
  // ytterkanten är vägg
  for (let x = 0; x < w; x++) { g[I(x, 0)] = edgeWall(g[I(x, 0)]); g[I(x, h - 1)] = edgeWall(g[I(x, h - 1)]); }
  for (let y = 0; y < h; y++) { g[I(0, y)] = edgeWall(g[I(0, y)]); g[I(w - 1, y)] = edgeWall(g[I(w - 1, y)]); }
  function edgeWall(c) { return c in WALL_CHARS ? c : FILL; }
  const isWall = i => g[i] in WALL_CHARS || g[i] in PUSH_CHARS;
  const wallAt = (x, y) => !inside(x, y) || isWall(I(x, y));

  // 7) interiörer: byggnadsrutor vars åtta grannar hör till samma hus
  buildings.forEach((b, k) => {
    b.rooms = [];
    const inner = b.cells.filter(c => { const x = c % w, y = (c / w) | 0; return x > 0 && y > 0 && x < w - 1 && y < h - 1 && DIR8.every(([dx, dy]) => bid[I(x + dx, y + dy)] === k); });
    const set = new Set(inner), seen = new Set();
    for (const c of inner) {
      if (seen.has(c)) continue;
      const room = [c]; seen.add(c);
      for (let q = 0; q < room.length; q++) { const x = room[q] % w, y = (room[q] / w) | 0; for (const [dx, dy] of DIRS) { const ni = I(x + dx, y + dy); if (set.has(ni) && !seen.has(ni)) { seen.add(ni); room.push(ni); } } }
      if (room.length >= 4) b.rooms.push(room);
    }
  });
  // vilka hus öppnas? alla stora, ungefär hälften av de små
  const candidates = buildings.filter(b => b.rooms.length);
  candidates.forEach(b => { const a = b.rooms.reduce((s, r) => s + r.length, 0); b.open = a >= 12 || !!b.tags.name || R() < 0.6; });

  // dörrkandidater för ett rum: väggruta med rummet på ena sidan och gata på den andra
  function doorCands(room, outsideOk) {
    const set = new Set(room), out = [];
    for (const c of room) {
      const x = c % w, y = (c / w) | 0;
      for (const [dx, dy] of DIRS) {
        const wx = x + dx, wy = y + dy, ox2 = x + 2 * dx, oy2 = y + 2 * dy;
        if (!inside(ox2, oy2)) continue;
        const wi = I(wx, wy), oi = I(ox2, oy2);
        if (!(g[wi] in WALL_CHARS) || set.has(oi) || !outsideOk(oi)) continue;
        if (!(wallAt(wx + dy, wy + dx) && wallAt(wx - dy, wy - dx))) continue;
        out.push({ wall: wi, room: c, out: oi, dx, dy, score: (kind[oi] === ROAD ? 2 : 0) + (roadClass[oi] ? 1 : 0) });
      }
    }
    return out;
  }
  const outdoorFree = oi => g[oi] === '.';
  candidates.forEach(b => {
    b.rooms = b.rooms.filter(r => doorCands(r, outdoorFree).length || r.length >= 4);
    if (!b.open) return;
    for (const r of b.rooms) for (const c of r) g[c] = ',';
  });

  // 8) spelets struktur: spakhus, nyckelhus, lönnrum
  const openB = candidates.filter(b => b.open && b.rooms.length);
  // gatunätets avstånd från kanten: start där vägen lämnar kartan
  const startCands = [];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (g[I(x, y)] === '.' && (x <= 2 || y <= 2 || x >= w - 3 || y >= h - 3) && kind[I(x, y)] === ROAD) startCands.push(I(x, y));
  if (!startCands.length) for (let i = 0; i < n; i++) if (g[i] === '.') startCands.push(i);
  const outDist = (src) => bfsDist(w, h, i => i === src, i => g[i] === '.');

  // spakhuset: stort hus långt från starten (räknat från bästa start)
  const roomArea = b => b.rooms.reduce((s, r) => s + r.length, 0);
  let best = null;
  for (const s of R.shuffle(startCands.slice()).slice(0, 12)) {
    const d = outDist(s);
    for (const b of openB) {
      if (roomArea(b) < 8) continue;
      const room = b.rooms.slice().sort((a, b2) => b2.length - a.length)[0];
      { const xs = room.map(c => c % w), ys = room.map(c => (c / w) | 0); if (Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 1 < 5) continue; }
      const dc = doorCands(room, outdoorFree).filter(dc => d[dc.out] >= 0);
      if (!dc.length) continue;
      const far = Math.max(...dc.map(c => d[c.out]));
      const score = far + roomArea(b) * 0.3 + (b.tags.name ? 25 : 0); // namngivna hus (t.ex. stationen) blir gärna mål
      if (!best || score > best.score) best = { score, start: s, b, room };
    }
  }
  if (!best) throw new Error('Hittar inget hus som duger som spakhus. Prova större område, mindre --cell eller --synth on.');
  const startI = best.start, leverB = best.b;
  const dist0 = outDist(startI);
  const doors = [];
  const reserved = new Set(); // rutor där inget får stå (framför dörrar, lönnväggens glidbana)
  const reserveAround = i => { reserved.add(i); for (const [dx, dy] of DIRS) { const x = i % w + dx, y = ((i / w) | 0) + dy; if (inside(x, y)) reserved.add(I(x, y)); } };

  // dela spakhusets största rum i ett främre rum och ett inre, låst rum
  {
    const room = best.room;
    const xs = room.map(c => c % w), ys = room.map(c => (c / w) | 0);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const horiz = (x1 - x0) >= (y1 - y0); // dela längs längsta axeln
    const len = horiz ? x1 - x0 + 1 : y1 - y0 + 1;
    if (len < 5) throw new Error('Spakhuset är för litet för att delas');
    const cut = (horiz ? x0 : y0) + Math.floor(len / 2);
    const coord = c => horiz ? c % w : (c / w) | 0;
    const part = room.filter(c => coord(c) === cut);
    part.forEach(c => { g[c] = leverB.wall; });
    const sideA = room.filter(c => coord(c) < cut), sideB = room.filter(c => coord(c) > cut);
    // gatudörr: bästa kandidat i den del som ligger närmast starten
    const pick = side => doorCands(side, outdoorFree).filter(dc => dist0[dc.out] >= 0).sort((a, b) => (b.score - a.score) || (dist0[a.out] - dist0[b.out]));
    const dA = pick(sideA), dB = pick(sideB);
    let front, back, fd;
    if (dA.length && (!dB.length || dist0[dA[0].out] <= dist0[dB[0].out])) { front = sideA; back = sideB; fd = dA[0]; }
    else if (dB.length) { front = sideB; back = sideA; fd = dB[0]; }
    else throw new Error('Spakhuset saknar dörrläge');
    g[fd.wall] = 'D'; doors.push(fd.wall); reserveAround(fd.out); reserveAround(fd.room);
    // låst dörr i mellanväggen
    const backSet = new Set(back), frontSet = new Set(front);
    const lockC = part.filter(c => { const x = c % w, y = (c / w) | 0; const [dx, dy] = horiz ? [1, 0] : [0, 1]; return (frontSet.has(I(x - dx, y - dy)) && backSet.has(I(x + dx, y + dy))) || (frontSet.has(I(x + dx, y + dy)) && backSet.has(I(x - dx, y - dy))); });
    if (!lockC.length) throw new Error('Ingen plats för låst dörr i spakhuset');
    const lock = lockC[Math.floor(lockC.length / 2)];
    g[lock] = '1'; doors.push(lock); reserveAround(lock);
    // spaken: helst i en yttervägg som inte vetter mot gatan, annars längst in i rummet
    const lockDist = bfsDist(w, h, i => i === lock, i => backSet.has(i));
    let lever = null;
    for (const c of back.slice().sort((a, b) => lockDist[b] - lockDist[a])) {
      const x = c % w, y = (c / w) | 0;
      for (const [dx, dy] of DIRS) {
        const wi = I(x + dx, y + dy); if (!(g[wi] in WALL_CHARS) || backSet.has(wi)) continue;
        const nb = DIRS.map(([ex, ey]) => [x + dx + ex, y + dy + ey]).filter(([ex, ey]) => inside(ex, ey)).map(([ex, ey]) => g[I(ex, ey)]);
        if (nb.every(ch => ch !== '.' && ch !== ',' || true) && nb.every(ch => ch !== '.')) { lever = wi; break; }
      }
      if (lever !== null) break;
    }
    if (lever === null) {
      // ingen yttervägg i skydd: ställ spaken längst in i rummet
      const far = back.filter(c => c !== lock).sort((a, b) => lockDist[b] - lockDist[a]);
      for (const c of far) { const rest = back.filter(x => x !== c); if (rest.length && connected(rest)) { lever = c; break; } }
    }
    g[lever] = 'X';
    leverB.back = back.filter(c => g[c] === ','); leverB.front = front;
    // övriga rum i spakhuset får gatudörr som vanligt (behandlas nedan), men aldrig det inre
  }
  function connected(cells) {
    const set = new Set(cells), seen = new Set([cells[0]]), q = [cells[0]];
    while (q.length) { const c = q.pop(); const x = c % w, y = (c / w) | 0; for (const [dx, dy] of DIRS) { const ni = I(x + dx, y + dy); if (set.has(ni) && !seen.has(ni)) { seen.add(ni); q.push(ni); } } }
    return seen.size === set.size;
  }

  // 9) dörrar till övriga rum; ett mindre hus blir lönnrum i stället
  const PUSH_OF = { '#': 'a', P: 'p', R: 'r', Y: 'y', B: 'b', G: 'q' };
  const others = openB.filter(b => b !== leverB);
  let secretB = null;
  for (const b of R.shuffle(others.slice()).sort((a, b2) => roomArea(a) - roomArea(b2))) {
    if (b.rooms.length !== 1 || roomArea(b) > 12) continue;
    const cands = pushCands(b.rooms[0]);
    if (cands.length) { const pc = R.pick(cands); g[pc.wall] = PUSH_OF[b.wall]; pc.slide.forEach(c => reserved.add(c)); reserveAround(pc.out); secretB = b; break; }
  }
  for (const b of openB) {
    if (b === secretB) continue;
    const rooms = b === leverB ? b.rooms.filter(r => r !== best.room) : b.rooms;
    for (const r of rooms) {
      const dc = doorCands(r, outdoorFree).sort((a, b2) => b2.score - a.score);
      if (!dc.length) { r.forEach(c => { g[c] = b.wall; }); continue; }
      const top = dc.filter(d => d.score === dc[0].score);
      const d = top[Math.floor(top.length / 2)];
      g[d.wall] = 'D'; doors.push(d.wall); reserveAround(d.out); reserveAround(d.room);
      // stora rum får en andra dörr på andra sidan
      if (r.length >= 20) {
        const far = dc.filter(e => Math.abs(e.wall % w - d.wall % w) + Math.abs(((e.wall / w) | 0) - ((d.wall / w) | 0)) > 5);
        if (far.length) { const e = far[0]; g[e.wall] = 'D'; doors.push(e.wall); reserveAround(e.out); reserveAround(e.room); }
      }
    }
  }
  function pushCands(room) {
    const set = new Set(room), out = [];
    for (const c of room) {
      const x = c % w, y = (c / w) | 0;
      for (const [dx, dy] of DIRS) {
        // väggen ligger mellan gatan och rummet; den glider in i rummet två rutor
        const wx = x - dx, wy = y - dy, ox2 = x - 2 * dx, oy2 = y - 2 * dy;
        if (!inside(ox2, oy2) || !set.has(I(x + dx, y + dy))) continue;
        const wi = I(wx, wy);
        if (!(g[wi] in PUSH_OF && g[wi] in WALL_CHARS) || g[I(ox2, oy2)] !== '.') continue;
        if (!(wallAt(wx + dy, wy + dx) && wallAt(wx - dy, wy - dx))) continue;
        out.push({ wall: wi, out: I(ox2, oy2), slide: [c, I(x + dx, y + dy)] });
      }
    }
    return out;
  }

  // 10) stäng in utomhusfickor som inte nås från starten
  {
    const d = bfsDist(w, h, i => i === startI, i => g[i] === '.' || g[i] === ',' || g[i] === 'D' || g[i] === '1');
    for (let i = 0; i < n; i++) if (g[i] === '.' && d[i] < 0) g[i] = FILL;
  }

  // ---------- spelinnehåll ----------
  const ents = new Map(); // cell -> tecken
  const free = i => (g[i] === '.' || g[i] === ',') && !ents.has(i) && !reserved.has(i) && i !== startI;
  const reachCount = () => { const d = bfsDist(w, h, i => i === startI, i => (g[i] === '.' || g[i] === ',' || g[i] === 'D' || g[i] === '1' || g[i] === 'X') && !(ents.has(i) && BLOCK.includes(ents.get(i)))); let k = 0; for (let i = 0; i < n; i++) if (d[i] >= 0) k++; return k; };
  const BLOCK = 'LWTOFKJIU';
  let baseReach = reachCount();
  function placeBlocker(i, ch) { ents.set(i, ch); const r = reachCount(); if (r < baseReach - 1) { ents.delete(i); return false; } baseReach = r; return true; }

  // startriktning: längsta fria sträcka
  const sx = startI % w, sy = (startI / w) | 0;
  let bestDir = 0, bestLen = -1;
  [[1, 0, '>'], [0, 1, 'v'], [-1, 0, '<'], [0, -1, '^']].forEach(([dx, dy], k) => { let L = 0; while (inside(sx + dx * (L + 1), sy + dy * (L + 1)) && g[I(sx + dx * (L + 1), sy + dy * (L + 1))] === '.') L++; if (L > bestLen) { bestLen = L; bestDir = k; } });
  ents.set(startI, '>v<^'[bestDir]);
  for (const [dx, dy] of DIR8) { const x = sx + dx, y = sy + dy; if (inside(x, y)) reserved.add(I(x, y)); }

  const D = bfsDist(w, h, i => i === startI, i => g[i] === '.' || g[i] === ',' || g[i] === 'D' || g[i] === '1');
  const roomsOf = b => b === leverB ? [leverB.front, leverB.back, ...b.rooms.filter(r => r !== best.room)] : b.rooms;
  const floorOf = cells => cells.filter(c => g[c] === ',');
  // röda nyckeln: i ett annat hus, helst långt från både start och spakhus
  const keyB = others.filter(b => b !== secretB && floorOf(b.rooms.flat()).some(c => D[c] >= 0))
    .sort((a, b) => Math.max(...floorOf(b.rooms.flat()).map(c => D[c])) - Math.max(...floorOf(a.rooms.flat()).map(c => D[c])))[0];
  function putIn(cells, ch, far) {
    const f = cells.filter(free); if (!f.length) return false;
    const c = far ? f.sort((a, b) => D[b] - D[a])[0] : R.pick(f); ents.set(c, ch); return true;
  }
  if (keyB) putIn(floorOf(keyB.rooms.flat()), '3', true);
  else putIn(floorOf(leverB.front), '3', true);

  // fiender
  const enemyCount = { in: 0, out: 0 };
  const okEnemy = c => free(c) && D[c] >= 7;
  for (const b of openB) {
    for (const r of roomsOf(b)) {
      const f = floorOf(r).filter(okEnemy); if (!f.length) continue;
      const k = Math.min(f.length, Math.max(1, Math.round(f.length / 9)));
      for (let j = 0; j < k; j++) { const c = R.pick(f.filter(free)); if (c === undefined) break; ents.set(c, r === leverB.back ? 'o' : R.pick(['g', 'g', 'm'])); enemyCount.in++; }
      if (b !== secretB && f.length >= 4) { const c = R.pick(floorOf(r).filter(free)); if (c !== undefined) ents.set(c, 'H'); }
    }
  }
  const outdoor = []; for (let i = 0; i < n; i++) if (g[i] === '.' && D[i] >= 9) outdoor.push(i);
  const nOut = Math.max(3, Math.round(outdoor.length / 110));
  for (let j = 0; j < nOut; j++) { const f = outdoor.filter(free); if (!f.length) break; ents.set(R.pick(f), R.pick(['h', 'h', 'n', 'd', 'g'])); enemyCount.out++; }

  // föremål: varje öppet hus får förnödenheter och gärna ett bevis
  const EVID = ['e', 'u', 'l', 's'];
  for (const b of openB) {
    const f = floorOf(b === leverB ? leverB.front : b.rooms.flat());
    if (b === secretB) { putIn(f, 'j', false); putIn(f, 'k', false); putIn(f, 'c', false); continue; }
    putIn(f, R.pick(['f', 'x', 'c', 'c']), false);
    if (R() < 0.6) putIn(f, EVID[(R() * 4) | 0], false);
  }
  putIn(floorOf(leverB.back), 'x', false); putIn(floorOf(leverB.back), 'e', false);
  // automatkarbinen i ett hus på halva vägen
  const mid = openB.filter(b => b !== leverB && b !== secretB && b !== keyB).sort((a, b) => Math.abs(avgD(a) - maxD() / 2) - Math.abs(avgD(b) - maxD() / 2))[0];
  function avgD(b) { const f = floorOf(b.rooms.flat()).filter(c => D[c] >= 0); return f.reduce((s, c) => s + D[c], 0) / Math.max(1, f.length); }
  function maxD() { let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, D[i]); return m; }
  if (mid) putIn(floorOf(mid.rooms.flat()), 'w', false); else putIn(outdoor, 'w', false);
  putIn(outdoor.filter(c => D[c] < 20), 'c', false);

  // gatumöbler: lyktor längs vägarna, granar i skogsmark och på stora tomter
  let lastLamp = [];
  for (let i = 0; i < n; i++) {
    if (g[i] !== '.' || kind[i] !== ROAD || !free(i)) continue;
    const x = i % w, y = (i / w) | 0;
    const edge = DIRS.some(([dx, dy]) => inside(x + dx, y + dy) && kind[I(x + dx, y + dy)] !== ROAD);
    if (!edge || lastLamp.some(j => Math.abs(j % w - x) + Math.abs(((j / w) | 0) - y) < 9)) continue;
    if (placeBlocker(i, 'L')) lastLamp.push(i);
  }
  for (let i = 0; i < n; i++) {
    if (g[i] !== '.' || !free(i) || kind[i] === ROAD) continue;
    const x = i % w, y = (i / w) | 0;
    const brim = DIRS.some(([dx, dy]) => inside(x + dx, y + dy) && kind[I(x + dx, y + dy)] !== WOOD && g[I(x + dx, y + dy)] === '.');
    const dens = kind[i] === WOOD ? (brim ? 0.3 : 0.1) : (roadDist[i] >= 4 ? 0.04 : 0.01);
    if (R() < dens && !DIR8.some(([dx, dy]) => inside(x + dx, y + dy) && BLOCK.includes(ents.get(I(x + dx, y + dy)) || '-'))) placeBlocker(i, 'T');
  }
  for (let j = 0; j < 4; j++) { const f = outdoor.filter(c => free(c) && kind[c] !== ROAD); if (f.length) placeBlocker(R.pick(f), R.pick(['O', 'F', 'U', 'I'])); }
  if (R() < 0.8) { const f = outdoor.filter(free); if (f.length) ents.set(R.pick(f), 'Q'); }

  // ---------- banobjekt ----------
  const grid = []; for (let y = 0; y < h; y++) { const row = []; for (let x = 0; x < w; x++) row.push(g[I(x, y)]); grid.push(row); }
  const ops = rectOps(grid, FILL);
  const entOps = [...ents.entries()].sort((a, b) => a[0] - b[0]).map(([i, ch]) => ['s', i % w, (i / w) | 0, ch]);
  const nEn = [...ents.values()].filter(c => 'ghmndoZ'.includes(c)).length;
  const L = {
    name: opt.name, title: opt.title, w, h, fill: FILL,
    brief: `Smittan har nått ${opt.name}. Hitta det röda nyckelkortet och slå om spaken i det inre rummet.`,
    tall: opt.storeys || 2, outFloor: 'cobbleSnow', inFloor: 'planks', inCeil: 'beams', snow: true, par: Math.round((90 + nEn * 6) / 10) * 10,
    fog: [14, 18, 34], fogD: 0.07, ambOut: [70, 78, 112], ambIn: [62, 56, 50],
    ops: [...ops, ...entOps],
  };
  const houses = buildings.map((b, i) => ({ i, key: b.key, lat: b.lat, lon: b.lon, ms: b.ms, synth: b.synth, type: b.tags.building, name: b.tags.name || '', wall: b.wall, cells: b.cells.map(c => [c % w, (c / w) | 0]) }));
  const stats = { houses, grid: g, raster: rasterStr(), buildings: buildings.length, osmBuildings: buildings.filter(b => !b.synth).length, msBuildings: buildings.filter(b => b.ms).length, synth: buildings.filter(b => b.synth).length, open: openB.length, enemies: nEn, secret: !!secretB, key: !!keyB };
  return { L, stats };
}

// avstånd i rutsteg från källor genom passerbara rutor (-1 = nås inte)
function bfsDist(w, h, isSrc, passable) {
  const n = w * h, d = new Int32Array(n).fill(-1), q = [];
  for (let i = 0; i < n; i++) if (isSrc(i)) { d[i] = 0; q.push(i); }
  for (let k = 0; k < q.length; k++) {
    const c = q[k], x = c % w, y = (c / w) | 0;
    for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const ni = ny * w + nx; if (d[ni] >= 0 || !passable(ni)) continue; d[ni] = d[c] + 1; q.push(ni); }
  }
  return d;
}

// slå ihop lika tecken till rektanglar; allt som inte är fyllnadsvägg skrivs ut
function rectOps(grid, fill) {
  const h = grid.length, w = grid[0].length, used = grid.map(r => r.map(() => false)), ops = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = grid[y][x]; if (used[y][x] || ch === fill) continue;
    let x1 = x; while (x1 + 1 < w && grid[y][x1 + 1] === ch && !used[y][x1 + 1]) x1++;
    let y1 = y; outer: while (y1 + 1 < h) { for (let xx = x; xx <= x1; xx++) if (grid[y1 + 1][xx] !== ch || used[y1 + 1][xx]) break outer; y1++; }
    for (let yy = y; yy <= y1; yy++) for (let xx = x; xx <= x1; xx++) used[yy][xx] = true;
    ops.push(x1 === x && y1 === y ? ['s', x, y, ch] : ['r', x, y, x1, y1, ch]);
  }
  return ops;
}

function levelToJs(L, meta) {
  const q = s => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const op = o => '[' + o.map(v => typeof v === 'string' ? q(v) : v).join(', ') + ']';
  const lines = [];
  for (let i = 0; i < L.ops.length; i += 6) lines.push('      ' + L.ops.slice(i, i + 6).map(op).join(', ') + ',');
  return `  {
    // Genererad av tools/osm-to-level.js ur OpenStreetMap-data (© OpenStreetMap-bidragsgivare, ODbL).
    // ${meta}
    name: ${q(L.name)}, title: ${q(L.title)}, w: ${L.w}, h: ${L.h}, fill: ${q(L.fill)},
    brief: ${q(L.brief)},
    tall: ${L.tall}, outFloor: ${q(L.outFloor)}, inFloor: ${q(L.inFloor)}, inCeil: ${q(L.inCeil)}, snow: ${L.snow}, par: ${L.par},
    fog: [${L.fog}], fogD: ${L.fogD}, ambOut: [${L.ambOut}], ambIn: [${L.ambIn}],
    ops: [
${lines.join('\n')}
    ],
  },`;
}

// stabil nyckel per hus: OSM-id, eller mittpunkten för Microsofts hus (som saknar id)
function houseKey(el) {
  const r = el.polys && el.polys[0] && el.polys[0].outer; if (!r || !r.length) return {};
  const lat = r.reduce((s, p) => s + p[0], 0) / r.length, lon = r.reduce((s, p) => s + p[1], 0) / r.length;
  const key = el.tags && el.tags.source === 'microsoft' ? `ms/${lat.toFixed(5)},${lon.toFixed(5)}` : `${el.type}/${el.id}`;
  return { key, lat, lon };
}

const MATERIAL_WORDS = { röd: 'V', faluröd: 'V', trä: 'V', r: 'V', v: 'V', gul: 'E', g: 'E', e: 'E', sten: 'S', puts: 'S', tegel: 'S', s: 'S' };
function readMaterials(file) {
  const map = {}, bad = [];
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const c = line.split('|').map(x => x.trim()); if (c.length < 4 || !/^\d+$/.test(c[1])) continue;
    const key = c[c.length - 2].replace(/`/g, ''), word = c[2].toLowerCase();
    if (!word) continue;
    if (!MATERIAL_WORDS[word]) { bad.push(`hus ${c[1]}: "${c[2]}"`); continue; }
    map[key] = MATERIAL_WORDS[word];
  }
  if (bad.length) process.stderr.write(`Okänt material (använd röd, gul eller sten), hoppar över: ${bad.join(', ')}\n`);
  return map;
}

// granskningslista: varje verkligt hus får ett nummer på kartan och en rad att fylla i
function writeReview(file, raw, res, a) {
  const { houses, grid } = res.stats, L = res.L;
  const corner = h => h.cells.reduce((m, c) => (c[1] < m[1] || (c[1] === m[1] && c[0] < m[0]) ? c : m));
  // numrering uppifrån och ned i band om fyra rader, vänster till höger inom bandet
  const list = houses.filter(h => h.key && !h.synth).sort((p, q) => { const a = corner(p), b = corner(q); return ((a[1] >> 2) - (b[1] >> 2)) || (a[0] - b[0]) || (a[1] - b[1]); });
  const roads = raw.elements.filter(e => e.tags && e.tags.highway && e.tags.name && e.geometry);
  const P = projector(list[0] ? list[0].lat : 0, list[0] ? list[0].lon : 0);
  const street = h => { let best = null, bd = 1e9; const p = P(h); for (const r of roads) { const pts = r.geometry.map(P); for (let i = 1; i < pts.length; i++) { const d = segDist(p[0], p[1], pts[i - 1], pts[i]); if (d < bd) { bd = d; best = r.tags.name; } } } return best ? `${best} (${Math.round(bd)} m)` : ''; };
  const WALL = { V: 'röd (slump)', E: 'gul (slump)' };
  const map = [...Array(L.h)].map((_, y) => [...Array(L.w)].map((_, x) => { const ch = grid[y * L.w + x]; return ch === '.' ? '·' : ch === ',' ? ' ' : '#'; }));
  // hus vägg i vägg får olika tecken, så att gränsen syns
  const owner = new Map(); list.forEach((h, n) => h.cells.forEach(([x, y]) => owner.set(y * L.w + x, n)));
  const shade = [];
  list.forEach((h, n) => {
    const near = new Set();
    h.cells.forEach(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { const o = owner.get((y + dy) * L.w + x + dx); if (o !== undefined && o !== n && shade[o] !== undefined) near.add(shade[o]); }));
    shade[n] = [0, 1, 2, 3].find(c => !near.has(c)) || 0;
    h.cells.forEach(([x, y]) => { if (map[y][x] === '#') map[y][x] = '▓▒░█'[shade[n]]; });
  });
  // numret skrivs i första lediga läge inom huset, uppifrån vänster
  const used = new Set();
  list.forEach((h, n) => {
    const lbl = String(n + 1), mine = new Set(h.cells.map(([x, y]) => y * L.w + x));
    const cells = [...h.cells].sort((p, q) => p[1] - q[1] || p[0] - q[0]);
    const free = (x, y) => [...lbl].every((_, k) => mine.has(y * L.w + x + k) && !used.has(y * L.w + x + k));
    const apart = (x, y) => !used.has(y * L.w + x - 1) && !used.has(y * L.w + x + lbl.length); // inga siffror kant i kant
    const spot = cells.find(([x, y]) => free(x, y) && apart(x, y)) || cells.find(([x, y]) => free(x, y)) || cells[0];
    [...lbl].forEach((ch, k) => { if (spot[0] + k < L.w) { map[spot[1]][spot[0] + k] = ch; used.add(spot[1] * L.w + spot[0] + k); } });
  });
  const out = [];
  out.push(`# Granskning av husen i ${L.name}`, '');
  out.push('Skriv **röd**, **gul** eller **sten** i kolumnen Material för de hus du vet något om. Låt resten stå tomma: de slumpas som förut. Läs sedan in listan:', '');
  out.push('```', `node tools/osm-to-level.js --cache ${a.cache || 'CACHE'} --cell ${a.cell} --size ${a.w}x${a.h}${a.ms ? ' --ms' : ''}${a.minHouse ? ' --min-house ' + a.minHouse : ''} --seed ${res.seed} --materials ${/\s/.test(file) ? JSON.stringify(file) : file} --js`, '```', '');
  out.push('Fyll i bara det du själv har sett eller vet. Inget från Google Street View: Googles villkor förbjuder att man tar fram data ur deras bilder. Mapillary-bilder går bra (CC BY-SA), men i Robertsholm finns de bara längs Bruksvägen.', '');
  out.push('## Karta', '', 'Norr är uppåt. `▓ ▒ ░ █` är hus (hus vägg i vägg har olika tecken), `#` är kantmur, `·` är mark ute och blankt är rum inne. Siffran står inne i huset, uppe till vänster.', '', '```');
  out.push('    ' + [...Array(L.w)].map((_, x) => x % 10 === 0 ? String(x / 10) : ' ').join(''));
  map.forEach((r, y) => out.push(String(y).padStart(3) + ' ' + r.join('')));
  out.push('```', '');
  out.push('## Hus', '', '| Nr | Material | Nu | Storlek | Närmaste gata | Länkar | Id |', '| --- | --- | --- | --- | --- | --- | --- |');
  list.forEach((h, n) => {
    const ll = `${h.lat.toFixed(5)},${h.lon.toFixed(5)}`;
    const links = `[karta](https://www.openstreetmap.org/?mlat=${h.lat.toFixed(6)}&mlon=${h.lon.toFixed(6)}#map=19/${ll.replace(',', '/')}) · [mapillary](https://www.mapillary.com/app/?lat=${h.lat.toFixed(6)}&lng=${h.lon.toFixed(6)}&z=19)`;
    const now = WALL[h.wall] || 'sten';
    out.push(`| ${n + 1} |  | ${now} | ${h.cells.length} rutor${h.type === 'shed' ? ', uthus' : h.type === 'barn' ? ', stort' : ''} | ${street(h)} | ${links} | \`${h.key}\` |`);
  });
  out.push('', 'Kartdata © OpenStreetMap-bidragsgivare (ODbL). Hus: Microsoft Global ML Building Footprints (ODbL).', '');
  fs.writeFileSync(file, out.join('\n'));
  process.stderr.write(`Skrev granskningslista med ${list.length} hus till ${file}\n`);
}

async function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.help || (!a.center && !a.bbox && !a.cache)) { console.log(fs.readFileSync(__filename, 'utf8').split('\n').slice(1).filter((l, i, arr) => arr.slice(0, i + 1).every(x => x.startsWith('//'))).join('\n').replace(/^\/\/ ?/gm, '')); return; }
  let raw = null;
  if (a.cache && fs.existsSync(a.cache) && !a.refresh) {
    raw = JSON.parse(fs.readFileSync(a.cache, 'utf8'));
    if (!a.center && !a.bbox) { a.center = raw.meta.center; a.cell = a.cell || raw.meta.cell; }
    process.stderr.write(`Läser cachad OSM-data från ${a.cache} (hämtad ${raw.meta.fetched})\n`);
  }
  if (a.bbox && !a.center) a.center = [(a.bbox[0] + a.bbox[2]) / 2, (a.bbox[1] + a.bbox[3]) / 2];
  if (!a.w) {
    if (a.bbox) { const P = projector(a.center[0], a.center[1]); const [x0, y0] = P({ lat: a.bbox[2], lon: a.bbox[1] }), [x1, y1] = P({ lat: a.bbox[0], lon: a.bbox[3] }); a.w = Math.round((x1 - x0) / a.cell); a.h = Math.round((y1 - y0) / a.cell); }
    else { a.w = a.h = Math.round(2 * (a.radius || 70) / a.cell); }
  }
  if (a.w > 48 || a.h > 48) { process.stderr.write(`Rutnätet ${a.w}x${a.h} är för stort; kapar till 48. Öka --cell eller minska området.\n`); a.w = Math.min(a.w, 48); a.h = Math.min(a.h, 48); }
  if (!raw) {
    // hämta med 40 m marginal så att vägar och hus som korsar kanten kommer med
    const halfW = a.w * a.cell / 2 + 40, halfH = a.h * a.cell / 2 + 40;
    const dLat = halfH / M_LAT, dLon = halfW / (Math.cos(a.center[0] * Math.PI / 180) * 111320);
    const bbox = [a.center[0] - dLat, a.center[1] - dLon, a.center[0] + dLat, a.center[1] + dLon].map(v => +v.toFixed(6));
    process.stderr.write(`Hämtar OSM-data för ${bbox.join(',')} …\n`);
    const { endpoint, data } = await fetchOverpass(bbox);
    raw = { meta: { center: a.center, cell: a.cell, bbox, fetched: new Date().toISOString(), endpoint, attribution: '© OpenStreetMap-bidragsgivare, ODbL 1.0', osm3s: data.osm3s }, elements: normalize(data.elements, bbox) };
    if (a.cache) { fs.mkdirSync(path.dirname(a.cache), { recursive: true }); fs.writeFileSync(a.cache, JSON.stringify(raw)); process.stderr.write(`Sparade ${raw.elements.length} element i ${a.cache}\n`); }
  }
  if (a.ms && !raw.meta.ms) {
    process.stderr.write('Hämtar Microsofts huskonturer …\n');
    const ms = await fetchMs(raw.meta.bbox);
    raw.elements.push(...ms);
    raw.meta.ms = { fetched: new Date().toISOString(), source: MS_LINKS, attribution: 'Microsoft Global ML Building Footprints, ODbL 1.0', count: ms.length };
    if (a.cache) { fs.writeFileSync(a.cache, JSON.stringify(raw)); process.stderr.write(`Sparade ${ms.length} hus från Microsoft i ${a.cache}\n`); }
  }
  if (!a.ms) raw = { ...raw, elements: raw.elements.filter(e => !(e.tags && e.tags.source === 'microsoft')) };
  if (a.materials) { a.materialMap = readMaterials(a.materials); process.stderr.write(`Läser material för ${Object.keys(a.materialMap).length} hus från ${a.materials}\n`); }
  // prova frön tills banan klarar kontrollen
  let res = null, used = a.seed; const debug = {};
  for (let k = 0; k < 25 && !res; k++) {
    used = a.seed + k;
    try {
      const r = generate(raw, { ...a, seed: used }, debug);
      const bad = checkLevel(r.L, () => {}, true);
      if (!bad) { res = r; res.seed = used; } else process.stderr.write(`  frö ${used}: ${bad} fel i kontrollen, provar nästa\n`);
    } catch (e) { process.stderr.write(`  frö ${used}: ${e.message}\n`); }
  }
  if (!res) {
    if (a.preview && debug.raster) process.stderr.write('\nRaster (= väg, H hus ur OSM, M hus från Microsoft, h påhittat hus, ~ vatten, t skog, _ annan mark):\n' + debug.raster() + '\n');
    process.stderr.write('Hittade ingen giltig bana. Prova annat område eller andra flaggor.\n'); process.exit(1);
  }
  const { L, stats } = res;
  const meta = `--center ${a.center.join(',')} --cell ${a.cell} --size ${a.w}x${a.h} --seed ${used}; OSM-data hämtad ${raw.meta.fetched.slice(0, 10)}`;
  process.stderr.write(`Bana ${L.w}x${L.h}, frö ${used}: ${stats.osmBuildings - stats.msBuildings} hus ur OSM, ${stats.msBuildings} från Microsoft, ${stats.synth} påhittade, ${stats.open} med interiör, ${stats.enemies} fiender${stats.secret ? ', ett lönnrum' : ''}\n`);
  if (a.preview) { process.stderr.write('\nRaster (= väg, H hus ur OSM, M hus från Microsoft, h påhittat hus, ~ vatten, t skog, _ annan mark):\n' + stats.raster + '\n'); checkLevel(L, s => process.stderr.write(s + '\n')); }
  if (a.review) writeReview(a.review, raw, res, a);
  if (a.out) fs.writeFileSync(a.out, JSON.stringify({ ...L, osm: meta }, null, 0));
  if (a.js || !a.out) console.log(levelToJs(L, meta));
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { generate, rectOps };
