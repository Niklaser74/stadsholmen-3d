// Kontrollerar banorna: ritar dem som ASCII, kollar att start finns och att utgången går att nå.
// Kör: node tools/check-levels.js
const { LEVELS, buildGrid, WALL_CHARS, PUSH_CHARS } = require('../js/levels.js');
let bad = 0;
LEVELS.forEach((L, li) => {
  const g = buildGrid(L);
  console.log(`\n== ${L.title}: ${L.name} (${L.w}x${L.h})`);
  console.log(g.map((r, y) => String(y).padStart(2) + ' ' + r.join('')).join('\n'));
  let start = null; const exits = []; const keys = {}; const blockers = new Set('LWTOFKJIU');
  g.forEach((r, y) => r.forEach((c, x) => {
    if ('^>v<'.includes(c)) start = [x, y];
    if (c === 'X') exits.push([x, y]);
    if (c === '3' || c === '4') keys[c] = [x, y];
    if ((c === 'D' || c === '1' || c === '2')) {
      const wl = (xx, yy) => (g[yy][xx] in WALL_CHARS) || (g[yy][xx] in PUSH_CHARS);
      const ok = (wl(x, y - 1) && wl(x, y + 1)) || (wl(x - 1, y) && wl(x + 1, y));
      if (!ok) { console.log(`  FEL: dörr på ${x},${y} saknar väggar på två motsatta sidor`); bad++; }
    }
  }));
  if (!start) { console.log('  FEL: ingen start'); bad++; return; }
  // BFS med nycklar: plocka nycklar när de nås
  const have = new Set();
  let reached;
  for (let pass = 0; pass < 4; pass++) {
    reached = new Set([start.join(',')]); const q = [start];
    while (q.length) {
      const [x, y] = q.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = nx + ',' + ny; if (reached.has(k)) continue;
        const c = g[ny][nx];
        if (c in WALL_CHARS || blockers.has(c)) continue;
        if (c === '1' && !have.has('3')) continue;
        if (c === '2' && !have.has('4')) continue;
        reached.add(k); q.push([nx, ny]);
        if (c === '3' || c === '4') have.add(c);
        // lönnvägg: passerbar om cellen bakom (i samma riktning) är fri
      }
    }
  }
  const exitOk = exits.some(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => reached.has((x + dx) + ',' + (y + dy))));
  console.log(`  start ${start}, utgångar ${JSON.stringify(exits)}, nycklar ${JSON.stringify(keys)}, nådda rutor ${reached.size}`);
  // lönnväggar måste kunna glida två rutor (motorn stannar vid väggar, dörrar och alla föremål)
  g.forEach((r, y) => r.forEach((c, x) => {
    if (!(c in PUSH_CHARS)) return;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const from = g[y - dy] && g[y - dy][x - dx];
      if (!from || from in WALL_CHARS || from in PUSH_CHARS) continue;
      const free = (xx, yy) => g[yy] && ['.', ','].includes(g[yy][xx]);
      const steps = free(x + dx, y + dy) ? (free(x + 2 * dx, y + 2 * dy) ? 2 : 1) : 0;
      if (steps < 2 && free(x + dx, y + dy)) { console.log(`  FEL: lönnvägg ${x},${y} glider bara ${steps} ruta och kan stänga in rummet`); bad++; }
    }
  }));
  if (!exitOk) { console.log('  FEL: utgången nås inte'); bad++; }
  // utgångsspaken får inte nås från utomhus
  exits.forEach(([x, y]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => { if (g[y + dy][x + dx] === '.') { console.log('  FEL: spaken nås från gatan'); bad++; } }));
  // allt som inte nås (utöver lönnrum) listas
  const unreachable = [];
  g.forEach((r, y) => r.forEach((c, x) => { if (!(c in WALL_CHARS) && !(c in PUSH_CHARS) && !blockers.has(c) && !reached.has(x + ',' + y)) unreachable.push(`${x},${y}:${c}`); }));
  console.log(`  ej nådda (ska bara vara lönnrum): ${unreachable.join(' ')}`);
});
process.exit(bad ? 1 : 0);
