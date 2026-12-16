'use strict';
// Banor byggs av rektanglar ('r') och enskilda rutor ('s').
// Väggar:   # ockra  R röd  Y gul  P ljus  C kyrka  G slott  B tegel  X utgångsspak
// Lönnväggar (skjuts med Mellanslag): a=# p=P r=R y=Y b=B q=G
// Dörrar:   D vanlig  1 röd nyckel  2 blå nyckel
// Golv:     . utomhus (gatsten, himmel)  , inomhus
// Spelare:  ^ > v <   (riktning)
// Fiender:  g rekryt  h rekryt patrull  m milis  n milis patrull  d hund (patrull)  o elit  Z ledaren
// Statiska: L gatlykta  H hänglampa  W brunn  T julgran  O soptunna  F cykel  K cafébord  J pelare  I bänk  U lådor  Q flygblad
// Upplock:  f bulle  x förband  c magasin  w automatkarbin  k kulspruta  e USB  u hårddisk  l laptop  s pärm  j extra liv  3 röd nyckel  4 blå nyckel

const LEVELS = [
  {
    name: 'Stortorget', title: 'Uppdrag 1', w: 40, h: 30, fill: 'P',
    brief: 'Järnkorpen har tagit över kvarteren runt Stortorget. Hitta det röda nyckelkortet och ta dig ut genom servicegången i det röda huset vid Österlånggatan.',
    outFloor: 'cobbleSnow', inFloor: 'planks', inCeil: 'beams', snow: true, par: 150,
    fog: [14, 18, 34], fogD: 0.075, ambOut: [70, 78, 112], ambIn: [62, 56, 50],
    ops: [
      ['r', 4, 3, 13, 13, '#'], ['r', 14, 3, 18, 10, 'Y'], ['r', 21, 3, 35, 10, 'R'],
      ['r', 14, 19, 18, 26, '#'], ['r', 20, 19, 35, 26, 'Y'], ['r', 26, 11, 35, 14, 'C'], ['r', 26, 16, 35, 18, 'R'],
      ['r', 2, 1, 37, 2, '.'], ['r', 2, 1, 3, 28, '.'], ['r', 36, 1, 37, 28, '.'], ['r', 2, 27, 37, 28, '.'],
      ['r', 14, 11, 25, 18, '.'], ['r', 4, 14, 13, 14, '.'], ['r', 26, 15, 35, 15, '.'],
      ['r', 19, 3, 20, 10, '.'], ['r', 19, 19, 19, 26, '.'],
      ['r', 5, 4, 12, 12, ','], ['s', 8, 3, 'D'],
      ['r', 22, 4, 28, 9, ','], ['s', 21, 7, 'D'],
      ['r', 30, 4, 33, 9, ','], ['s', 29, 6, '1'], ['s', 34, 6, 'X'],
      ['r', 5, 16, 12, 25, ','], ['s', 8, 15, 'D'],
      ['s', 13, 22, 'p'], ['r', 14, 20, 17, 25, ','],
      ['r', 21, 20, 34, 25, ','], ['s', 28, 26, 'D'],
      // spelare
      ['s', 2, 26, '^'],
      // gatumöbler
      ['s', 3, 10, 'L'], ['s', 3, 20, 'L'], ['s', 36, 9, 'L'], ['s', 36, 21, 'L'], ['s', 10, 1, 'L'], ['s', 28, 1, 'L'],
      ['s', 12, 28, 'L'], ['s', 30, 28, 'L'], ['s', 14, 11, 'L'], ['s', 25, 11, 'L'], ['s', 14, 18, 'L'], ['s', 25, 18, 'L'],
      ['s', 20, 15, 'W'], ['s', 16, 13, 'K'], ['s', 17, 16, 'K'], ['s', 23, 16, 'K'], ['s', 23, 13, 'T'],
      ['s', 2, 5, 'O'], ['s', 37, 12, 'F'], ['s', 24, 14, 'I'], ['s', 5, 14, 'Q'], ['s', 30, 2, 'Q'],
      ['s', 8, 8, 'H'], ['s', 25, 6, 'H'], ['s', 31, 6, 'H'], ['s', 8, 20, 'H'], ['s', 27, 22, 'H'], ['s', 16, 23, 'H'],
      // fiender
      ['s', 14, 2, 'h'], ['s', 21, 12, 'g'], ['s', 16, 17, 'g'], ['s', 24, 17, 'm'], ['s', 31, 15, 'd'], ['s', 37, 18, 'h'],
      ['s', 20, 5, 'g'], ['s', 10, 8, 'g'], ['s', 24, 5, 'g'], ['s', 27, 8, 'm'], ['s', 32, 8, 'o'],
      ['s', 10, 19, 'm'], ['s', 6, 23, 'g'], ['s', 30, 22, 'm'], ['s', 24, 24, 'g'],
      // upplock
      ['s', 6, 5, 'e'], ['s', 11, 11, 'u'], ['s', 6, 11, 'f'], ['s', 23, 9, 'c'], ['s', 30, 4, 'e'],
      ['s', 11, 24, '3'], ['s', 5, 16, 'x'], ['s', 15, 21, 'l'], ['s', 16, 24, 's'], ['s', 17, 25, 'c'],
      ['s', 22, 21, 'w'], ['s', 33, 24, 'x'], ['s', 26, 21, 'c'], ['s', 2, 15, 'c'], ['s', 20, 9, 'c'], ['s', 19, 23, 'f'],
    ],
  },
  {
    name: 'Källarvalven', title: 'Uppdrag 2', w: 32, h: 32, fill: 'B',
    brief: 'Cellen har gömt vapen och servrar i medeltidsvalven under Prästgatan. Röda kortet öppnar arkivet, blå kortet leder vidare ut.',
    outFloor: 'flags', inFloor: 'flags', inCeil: 'vault', snow: false, par: 180,
    fog: [10, 8, 7], fogD: 0.085, ambOut: [84, 74, 66], ambIn: [84, 74, 66],
    ops: [
      ['r', 2, 26, 7, 29, ','], ['r', 4, 4, 5, 25, ','], ['r', 2, 2, 29, 3, ','],
      ['r', 6, 15, 8, 15, ','], ['s', 9, 15, 'D'],
      ['r', 10, 10, 21, 21, ','], ['s', 12, 12, 'J'], ['s', 19, 12, 'J'], ['s', 12, 19, 'J'], ['s', 19, 19, 'J'],
      ['s', 15, 9, 'D'], ['r', 15, 4, 16, 8, ','],
      ['s', 27, 4, ','], ['s', 27, 5, 'D'], ['r', 25, 6, 29, 12, ','],
      ['s', 22, 15, 'D'], ['r', 23, 15, 27, 15, ','], ['r', 27, 16, 27, 23, ','], ['s', 27, 24, '2'],
      ['r', 24, 25, 29, 29, ','], ['s', 30, 27, 'X'],
      ['s', 6, 7, '1'], ['r', 7, 5, 12, 8, ','],
      ['s', 8, 27, 'b'], ['r', 9, 26, 12, 28, ','],
      ['s', 15, 22, 'D'], ['r', 15, 23, 16, 28, ','], ['r', 17, 26, 22, 29, ','],
      ['s', 4, 28, '^'],
      ['s', 6, 26, 'c'], ['s', 6, 28, 'w'],
      ['s', 4, 18, 'h'], ['s', 4, 10, 'H'], ['s', 5, 20, 'H'], ['s', 5, 8, 'U'],
      ['s', 20, 2, 'n'], ['s', 10, 3, 'g'], ['s', 12, 2, 'H'], ['s', 24, 2, 'H'],
      ['s', 17, 13, 'm'], ['s', 13, 17, 'g'], ['s', 20, 20, 'o'], ['s', 14, 11, 'd'], ['s', 18, 18, 'd'],
      ['s', 15, 15, 'H'], ['s', 11, 20, 'f'], ['s', 20, 11, 'c'], ['s', 16, 17, 'Q'],
      ['s', 26, 8, 'm'], ['s', 28, 10, 'o'], ['s', 28, 7, '3'], ['s', 25, 12, 'u'], ['s', 29, 12, 'x'], ['s', 27, 9, 'H'],
      ['s', 10, 6, 'g'], ['s', 12, 8, '4'], ['s', 7, 5, 'e'], ['s', 11, 5, 'l'], ['s', 9, 7, 'H'],
      ['s', 27, 20, 'm'], ['s', 25, 15, 'c'],
      ['s', 25, 27, 'o'], ['s', 28, 28, 'g'], ['s', 26, 26, 'H'],
      ['s', 19, 27, 'd'], ['s', 21, 28, 'm'], ['s', 18, 29, 'x'], ['s', 22, 26, 'c'], ['s', 19, 28, 'H'], ['s', 17, 29, 'U'],
      ['s', 10, 26, 's'], ['s', 12, 26, 'j'], ['s', 11, 28, 'e'],
    ],
  },
  {
    name: 'Slottsbacken', title: 'Uppdrag 3', w: 36, h: 30, fill: 'G',
    brief: 'Ledaren, kallad Korpen, har barrikaderat sig i slottets norra sal. Röda kortet finns i östra flygeln. Stoppa honom innan gryningen.',
    outFloor: 'cobbleSnow', inFloor: 'marble', inCeil: 'palaceCeil', snow: true, par: 200,
    fog: [14, 18, 34], fogD: 0.065, ambOut: [72, 80, 116], ambIn: [70, 62, 56],
    ops: [
      ['r', 2, 26, 33, 27, '.'], ['r', 17, 21, 18, 25, '.'], ['r', 10, 8, 25, 20, '.'],
      ['r', 3, 8, 8, 20, ','], ['s', 9, 14, 'D'],
      ['r', 27, 8, 32, 20, ','], ['s', 26, 14, 'D'],
      ['r', 8, 2, 27, 6, ','], ['s', 17, 7, '1'],
      ['s', 11, 3, 'J'], ['s', 11, 5, 'J'], ['s', 23, 3, 'J'], ['s', 23, 5, 'J'],
      ['s', 28, 4, 'D'], ['r', 29, 2, 32, 6, ','], ['s', 33, 4, 'X'],
      ['s', 5, 25, 'q'], ['r', 4, 22, 6, 24, ','],
      ['s', 3, 26, '>'],
      ['s', 8, 27, 'L'], ['s', 26, 27, 'L'], ['s', 12, 27, 'h'], ['s', 30, 26, 'c'],
      ['s', 18, 23, 'g'],
      ['s', 10, 8, 'L'], ['s', 25, 8, 'L'], ['s', 10, 20, 'L'], ['s', 25, 20, 'L'], ['s', 14, 19, 'I'], ['s', 21, 19, 'I'],
      ['s', 13, 11, 'm'], ['s', 22, 11, 'm'], ['s', 17, 10, 'o'], ['s', 12, 18, 'g'], ['s', 23, 18, 'g'], ['s', 15, 15, 'd'], ['s', 20, 15, 'd'],
      ['s', 4, 10, 'k'], ['s', 6, 12, 'm'], ['s', 4, 18, 'g'], ['s', 7, 19, 'x'], ['s', 5, 9, 'c'], ['s', 5, 14, 'H'],
      ['s', 31, 10, '3'], ['s', 29, 12, 'o'], ['s', 31, 18, 'm'], ['s', 28, 9, 'f'], ['s', 30, 19, 'c'], ['s', 29, 14, 'H'],
      ['s', 17, 3, 'Z'], ['s', 9, 2, 'x'], ['s', 26, 2, 'x'], ['s', 9, 6, 'c'], ['s', 26, 6, 'c'], ['s', 13, 4, 'H'], ['s', 21, 4, 'H'],
      ['s', 30, 4, 'H'],
      ['s', 5, 22, 'j'], ['s', 4, 24, 's'], ['s', 6, 24, 'l'],
    ],
  },
];

function buildGrid(L) {
  const g = [];
  for (let y = 0; y < L.h; y++) { g.push(new Array(L.w).fill(L.fill)); }
  for (const op of L.ops) {
    if (op[0] === 'r') {
      const [, x0, y0, x1, y1, ch] = op;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = ch;
    } else if (op[0] === 's') {
      g[op[2]][op[1]] = op[3];
    }
  }
  // ytterkanten är alltid vägg
  for (let x = 0; x < L.w; x++) { if (!isWallChar(g[0][x])) g[0][x] = L.fill; if (!isWallChar(g[L.h - 1][x])) g[L.h - 1][x] = L.fill; }
  for (let y = 0; y < L.h; y++) { if (!isWallChar(g[y][0])) g[y][0] = L.fill; if (!isWallChar(g[y][L.w - 1])) g[y][L.w - 1] = L.fill; }
  return g;
}
const WALL_CHARS = { '#': 1, R: 2, Y: 3, P: 4, C: 5, G: 6, B: 7, X: 8 };
const PUSH_CHARS = { a: 1, r: 2, y: 3, p: 4, b: 7, q: 6 };
function isWallChar(ch) { return ch in WALL_CHARS || ch in PUSH_CHARS; }

if (typeof module !== 'undefined') module.exports = { LEVELS, buildGrid, WALL_CHARS, PUSH_CHARS, isWallChar };
