// Rubik's Cube Kociemba Solver - Part 1: Model, Moves, and Facelets
// Fully deterministic graph search with zero clock reads
// Pure TypeScript implementation adhering strictly to erasable syntax rules

import * as fs from 'node:fs';
import * as path from 'node:path';

type Cubie = {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
};

const BASIC_CP = [[3,0,1,2,4,5,6,7],[4,1,2,0,7,5,6,3],[1,5,2,3,0,4,6,7],[0,1,2,3,5,6,7,4],[0,2,6,3,4,1,5,7],[0,1,3,7,4,5,2,6]];
const BASIC_CO = [[0,0,0,0,0,0,0,0],[2,0,0,1,1,0,0,2],[1,2,0,0,2,1,0,0],[0,0,0,0,0,0,0,0],[0,1,2,0,0,2,1,0],[0,0,1,2,0,0,2,1]];
const BASIC_EP = [[3,0,1,2,4,5,6,7,8,9,10,11],[8,1,2,3,11,5,6,7,4,9,10,0],[0,9,2,3,4,8,6,7,1,5,10,11],[0,1,2,3,5,6,7,4,8,9,10,11],[0,1,10,3,4,5,9,7,8,2,6,11],[0,1,2,11,4,5,6,10,8,9,3,7]];
const BASIC_EO = [[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,1,0,0,0,1,0,0,1,1,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0,0,0],[0,0,0,1,0,0,0,1,0,0,1,1]];

const CORNER_COLOR = ['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
const EDGE_COLOR = ['UR','UF','UL','UB','DR','DF','DL','DB','FR','FL','BL','BR'];
const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];

function FACE_OF(m: number): number {
  return (m / 3) | 0;
}

const AXIS_OF = [0, 1, 2, 0, 1, 2];

function identityCube(): Cubie {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  };
}

function cloneCube(c: Cubie): Cubie {
  return {
    cp: [...c.cp],
    co: [...c.co],
    ep: [...c.ep],
    eo: [...c.eo]
  };
}

function applyBasic(c: Cubie, f: number): void {
  const nextCp = new Array(8);
  const nextCo = new Array(8);
  const cpMap = BASIC_CP[f];
  const coMap = BASIC_CO[f];
  for (let i = 0; i < 8; i++) {
    const src = cpMap[i];
    nextCp[i] = c.cp[src];
    nextCo[i] = (c.co[src] + coMap[i]) % 3;
  }
  c.cp = nextCp;
  c.co = nextCo;

  const nextEp = new Array(12);
  const nextEo = new Array(12);
  const epMap = BASIC_EP[f];
  const eoMap = BASIC_EO[f];
  for (let i = 0; i < 12; i++) {
    const src = epMap[i];
    nextEp[i] = c.ep[src];
    nextEo[i] = (c.eo[src] + eoMap[i]) % 2;
  }
  c.ep = nextEp;
  c.eo = nextEo;
}

function applyMove(c: Cubie, m: number): void {
  const f = FACE_OF(m);
  const power = (m % 3) + 1;
  for (let i = 0; i < power; i++) {
    applyBasic(c, f);
  }
}

function fIndex(faceName: string, n: number): number {
  const faceIdx = FACES.indexOf(faceName);
  return faceIdx * 9 + n - 1;
}

const CORNER_FACELET = [
  [fIndex('U',9), fIndex('R',1), fIndex('F',3)],
  [fIndex('U',7), fIndex('F',1), fIndex('L',3)],
  [fIndex('U',1), fIndex('L',1), fIndex('B',3)],
  [fIndex('U',3), fIndex('B',1), fIndex('R',3)],
  [fIndex('D',3), fIndex('F',9), fIndex('R',7)],
  [fIndex('D',1), fIndex('L',9), fIndex('F',7)],
  [fIndex('D',7), fIndex('B',9), fIndex('L',7)],
  [fIndex('D',9), fIndex('R',9), fIndex('B',7)]
];

const EDGE_FACELET = [
  [fIndex('U',6), fIndex('R',2)],
  [fIndex('U',8), fIndex('F',2)],
  [fIndex('U',4), fIndex('L',2)],
  [fIndex('U',2), fIndex('B',2)],
  [fIndex('D',6), fIndex('R',8)],
  [fIndex('D',2), fIndex('F',8)],
  [fIndex('D',4), fIndex('L',8)],
  [fIndex('D',8), fIndex('B',8)],
  [fIndex('F',6), fIndex('R',4)],
  [fIndex('F',4), fIndex('L',6)],
  [fIndex('B',6), fIndex('L',4)],
  [fIndex('B',4), fIndex('R',6)]
];

function cubeFromFacelets(s: string): Cubie {
  if (s.length !== 54) {
    throw new Error('Facelet string must be exactly 54 characters.');
  }

  const cp = new Array(8);
  const co = new Array(8);
  const ep = new Array(12);
  const eo = new Array(12);

  for (let i = 0; i < 8; i++) {
    const fIdxs = CORNER_FACELET[i];
    const colors = fIdxs.map(idx => s[idx]);
    
    let foundCubie = -1;
    let foundCo = -1;

    for (let c = 0; c < 8; c++) {
      const cStr = CORNER_COLOR[c];
      for (let orientation = 0; orientation < 3; orientation++) {
        const match =
          colors[orientation % 3] === cStr[0] &&
          colors[(orientation + 1) % 3] === cStr[1] &&
          colors[(orientation + 2) % 3] === cStr[2];
        if (match) {
          foundCubie = c;
          foundCo = orientation;
          break;
        }
      }
      if (foundCubie !== -1) break;
    }

    if (foundCubie === -1) {
      throw new Error(`Invalid corner colors at position ${i}`);
    }

    cp[i] = foundCubie;
    co[i] = foundCo;
  }

  for (let i = 0; i < 12; i++) {
    const fIdxs = EDGE_FACELET[i];
    const colors = fIdxs.map(idx => s[idx]);

    let foundEdge = -1;
    let foundEo = -1;

    for (let e = 0; e < 12; e++) {
      const eStr = EDGE_COLOR[e];
      if (colors[0] === eStr[0] && colors[1] === eStr[1]) {
        foundEdge = e;
        foundEo = 0;
        break;
      }
      if (colors[0] === eStr[1] && colors[1] === eStr[0]) {
        foundEdge = e;
        foundEo = 1;
        break;
      }
    }

    if (foundEdge === -1) {
      throw new Error(`Invalid edge colors at position ${i}`);
    }

    ep[i] = foundEdge;
    eo[i] = foundEo;
  }

  return { cp, co, ep, eo };
}

function faceletsOf(c: Cubie): string {
  const f = new Array(54);
  for (let i = 0; i < 6; i++) {
    f[i * 9 + 4] = FACES[i];
  }

  for (let i = 0; i < 8; i++) {
    const cubieColors = CORNER_COLOR[c.cp[i]];
    const fIdxs = CORNER_FACELET[i];
    for (let n = 0; n < 3; n++) {
      const targetFaceletIdx = fIdxs[(n + c.co[i]) % 3];
      f[targetFaceletIdx] = cubieColors[n];
    }
  }

  for (let i = 0; i < 12; i++) {
    const edgeColors = EDGE_COLOR[c.ep[i]];
    const fIdxs = EDGE_FACELET[i];
    for (let n = 0; n < 2; n++) {
      const targetFaceletIdx = fIdxs[(n + c.eo[i]) % 2];
      f[targetFaceletIdx] = edgeColors[n];
    }
  }

  return f.join('');
}
function permIndex(p: number[], n: number): number {
  let idx = 0;
  for (let i = 0; i < n; i++) {
    let count = 0;
    for (let j = i + 1; j < n; j++) {
      if (p[j] < p[i]) count++;
    }
    idx = idx * (n - i) + count;
  }
  return idx;
}

const FACTORIAL = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function permFromIndex(idx: number, n: number): number[] {
  const p = new Array(n);
  const avail = new Array(n);
  for (let i = 0; i < n; i++) avail[i] = i;
  let rem = idx;
  for (let i = 0; i < n; i++) {
    const fact = FACTORIAL[n - 1 - i];
    const count = Math.floor(rem / fact);
    rem %= fact;
    p[i] = avail[count];
    avail.splice(count, 1);
  }
  return p;
}

function twistOf(co: number[]): number {
  let t = 0;
  let p3 = 1;
  for (let i = 0; i < 7; i++) {
    t += co[i] * p3;
    p3 *= 3;
  }
  return t;
}

function coFromTwist(t: number): number[] {
  const co = new Array(8);
  let sum = 0;
  let rem = t;
  for (let i = 0; i < 7; i++) {
    co[i] = rem % 3;
    rem = Math.floor(rem / 3);
    sum += co[i];
  }
  co[7] = (3 - (sum % 3)) % 3;
  return co;
}

function flipOf(eo: number[]): number {
  let f = 0;
  let p2 = 1;
  for (let i = 0; i < 11; i++) {
    f += eo[i] * p2;
    p2 *= 2;
  }
  return f;
}

function eoFromFlip(f: number): number[] {
  const eo = new Array(12);
  let sum = 0;
  let rem = f;
  for (let i = 0; i < 11; i++) {
    eo[i] = rem % 2;
    rem = Math.floor(rem / 2);
    sum += eo[i];
  }
  eo[11] = sum % 2;
  return eo;
}

const C = (() => {
  const table: number[][] = Array.from({ length: 13 }, () => new Array(13).fill(0));
  for (let n = 0; n <= 12; n++) {
    table[n][0] = 1;
    for (let k = 1; k <= n; k++) {
      table[n][k] = table[n - 1][k - 1] + table[n - 1][k];
    }
  }
  return (n: number, k: number) => (n >= 0 && k >= 0 && k <= n ? table[n][k] : 0);
})();

function sliceOf(ep: number[]): number {
  const sliceEdges = [];
  for (let i = 0; i < 12; i++) {
    if (ep[i] >= 8) sliceEdges.push(i);
  }
  const [a, b, c, d] = sliceEdges;
  return C(11 - d, 1) + C(11 - c, 2) + C(11 - b, 3) + C(11 - a, 4);
}

function epFromSlice(s: number): number[] {
  const ep = new Array(12).fill(-1);
  let rem = s;
  const positions = new Array(4);
  let qVal = 11;
  for (let k = 4; k >= 1; k--) {
    while (true) {
      const cval = C(qVal, k);
      if (cval <= rem) {
        rem -= cval;
        positions[4 - k] = 11 - qVal;
        break;
      }
      qVal--;
    }
    qVal--;
  }
  const [p0, p1, p2, p3] = positions;
  ep[p0] = 8;
  ep[p1] = 9;
  ep[p2] = 10;
  ep[p3] = 11;
  let nextOther = 0;
  for (let i = 0; i < 12; i++) {
    if (ep[i] === -1) {
      ep[i] = nextOther++;
    }
  }
  return ep;
}

function cpOf(cp: number[]): number {
  return permIndex(cp, 8);
}

function epUDOf(ep: number[]): number {
  return permIndex(ep.slice(0, 8), 8);
}

function slice2Of(ep: number[]): number {
  const p = [ep[8] - 8, ep[9] - 8, ep[10] - 8, ep[11] - 8];
  return permIndex(p, 4);
}

const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];

const twistMove = Array.from({ length: 18 }, () => new Int32Array(2187));
const flipMove = Array.from({ length: 18 }, () => new Int32Array(2048));
const sliceMove = Array.from({ length: 18 }, () => new Int32Array(495));
const cpMove = Array.from({ length: 10 }, () => new Int32Array(40320));
const epMove = Array.from({ length: 10 }, () => new Int32Array(40320));
const slice2Move = Array.from({ length: 10 }, () => new Int32Array(24));

function buildMoveTables() {
  for (let m = 0; m < 18; m++) {
    for (let t = 0; t < 2187; t++) {
      const c: Cubie = {
        cp: [0, 1, 2, 3, 4, 5, 6, 7],
        co: coFromTwist(t),
        ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      };
      applyMove(c, m);
      twistMove[m][t] = twistOf(c.co);
    }
    for (let f = 0; f < 2048; f++) {
      const c: Cubie = {
        cp: [0, 1, 2, 3, 4, 5, 6, 7],
        co: [0, 0, 0, 0, 0, 0, 0, 0],
        ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        eo: eoFromFlip(f)
      };
      applyMove(c, m);
      flipMove[m][f] = flipOf(c.eo);
    }
    for (let sl = 0; sl < 495; sl++) {
      const c: Cubie = {
        cp: [0, 1, 2, 3, 4, 5, 6, 7],
        co: [0, 0, 0, 0, 0, 0, 0, 0],
        ep: epFromSlice(sl),
        eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      };
      applyMove(c, m);
      sliceMove[m][sl] = sliceOf(c.ep);
    }
  }

  for (let i = 0; i < 10; i++) {
    const m = P2_MOVES[i];
    for (let cpIdx = 0; cpIdx < 40320; cpIdx++) {
      const c: Cubie = {
        cp: permFromIndex(cpIdx, 8),
        co: [0, 0, 0, 0, 0, 0, 0, 0],
        ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      };
      applyMove(c, m);
      cpMove[i][cpIdx] = cpOf(c.cp);
    }
    for (let epIdx = 0; epIdx < 40320; epIdx++) {
      const p = permFromIndex(epIdx, 8);
      const ep = [p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], 8, 9, 10, 11];
      const c: Cubie = {
        cp: [0, 1, 2, 3, 4, 5, 6, 7],
        co: [0, 0, 0, 0, 0, 0, 0, 0],
        ep: ep,
        eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      };
      applyMove(c, m);
      epMove[i][epIdx] = epUDOf(c.ep);
    }
    for (let s2 = 0; s2 < 24; s2++) {
      const p = permFromIndex(s2, 4);
      const ep = [0, 1, 2, 3, 4, 5, 6, 7, p[0] + 8, p[1] + 8, p[2] + 8, p[3] + 8];
      const c: Cubie = {
        cp: [0, 1, 2, 3, 4, 5, 6, 7],
        co: [0, 0, 0, 0, 0, 0, 0, 0],
        ep: ep,
        eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
      };
      applyMove(c, m);
      slice2Move[i][s2] = slice2Of(c.ep);
    }
  }
}

function bfsPrune(size: number, moveTable: Int32Array[], numMoves: number): Int8Array {
  const prun = new Int8Array(size);
  prun.fill(-1);
  prun[0] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;

  while (head < tail) {
    const curr = queue[head++];
    const d = prun[curr];
    for (let m = 0; m < numMoves; m++) {
      const nxt = moveTable[m][curr];
      if (prun[nxt] === -1) {
        prun[nxt] = d + 1;
        queue[tail++] = nxt;
      }
    }
  }
  return prun;
}

function bfsPrune2(sizeA: number, sizeB: number, moveTableA: Int32Array[], moveTableB: Int32Array[], numMoves: number): Int8Array {
  const size = sizeA * sizeB;
  const prun = new Int8Array(size);
  prun.fill(-1);
  prun[0] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;

  while (head < tail) {
    const curr = queue[head++];
    const d = prun[curr];
    const a = Math.floor(curr / sizeB);
    const b = curr % sizeB;
    for (let m = 0; m < numMoves; m++) {
      const na = moveTableA[m][a];
      const nb = moveTableB[m][b];
      const nxt = na * sizeB + nb;
      if (prun[nxt] === -1) {
        prun[nxt] = d + 1;
        queue[tail++] = nxt;
      }
    }
  }
  return prun;
}

let twistPrun: Int8Array;
let flipPrun: Int8Array;
let slicePrun: Int8Array;
let cpPrun: Int8Array;
let epPrun: Int8Array;
let slice2Prun: Int8Array;
let flipSlicePrun: Int8Array;
let twistSlicePrun: Int8Array;
let cpSlice2Prun: Int8Array;
let epSlice2Prun: Int8Array;

function buildPruneTables() {
  twistPrun = bfsPrune(2187, twistMove, 18);
  flipPrun = bfsPrune(2048, flipMove, 18);
  slicePrun = bfsPrune(495, sliceMove, 18);
  cpPrun = bfsPrune(40320, cpMove, 10);
  epPrun = bfsPrune(40320, epMove, 10);
  slice2Prun = bfsPrune(24, slice2Move, 10);
  flipSlicePrun = bfsPrune2(2048, 495, flipMove, sliceMove, 18);
  twistSlicePrun = bfsPrune2(2187, 495, twistMove, sliceMove, 18);
  cpSlice2Prun = bfsPrune2(40320, 24, cpMove, slice2Move, 10);
  epSlice2Prun = bfsPrune2(40320, 24, epMove, slice2Move, 10);
}function heuristic1(tw: number, fl: number, sl: number): number {
  const m1 = twistPrun[tw];
  const m2 = flipPrun[fl];
  if (m1 > m2) {
    const m3 = slicePrun[sl];
    const m4 = flipSlicePrun[fl * 495 + sl];
    const m5 = twistSlicePrun[tw * 495 + sl];
    let max = m1;
    if (m3 > max) max = m3;
    if (m4 > max) max = m4;
    if (m5 > max) max = m5;
    return max;
  } else {
    const m3 = slicePrun[sl];
    const m4 = flipSlicePrun[fl * 495 + sl];
    const m5 = twistSlicePrun[tw * 495 + sl];
    let max = m2;
    if (m3 > max) max = m3;
    if (m4 > max) max = m4;
    if (m5 > max) max = m5;
    return max;
  }
}

function heuristic2(cp: number, ep: number, sl2: number): number {
  const m1 = cpPrun[cp];
  const m2 = epPrun[ep];
  const m3 = slice2Prun[sl2];
  const m4 = cpSlice2Prun[cp * 24 + sl2];
  const m5 = epSlice2Prun[ep * 24 + sl2];
  let max = m1;
  if (m2 > max) max = m2;
  if (m3 > max) max = m3;
  if (m4 > max) max = m4;
  if (m5 > max) max = m5;
  return max;
}
const MOVE_NAMES = [
  'U', 'U2', "U'", 'R', 'R2', "R'", 'F', 'F2', "F'",
  'D', 'D2', "D'", 'L', 'L2', "L'", 'B', 'B2', "B'"
];

const ORDER_FWD18 = Array.from({ length: 18 }, (_, i) => i);
const ORDER_REV18 = Array.from({ length: 18 }, (_, i) => 17 - i);
const ORDER_FWD10 = Array.from({ length: 10 }, (_, i) => i);
const ORDER_REV10 = Array.from({ length: 10 }, (_, i) => 9 - i);

interface Budget {
  nodes: number;
  cap: number;
  exceeded: boolean;
}

const P1_WANT = 400
const P1_CAP_PER_DEPTH = 1000000
const P2_CAP_PER_CALL = 2000000
const CUBE_NODE_CAP = 20000000

// AXIS_OF is defined in part 1; the search functions reuse it here.

function searchPhase1(
  tw: number,
  fl: number,
  sl: number,
  maxDepth: number,
  want: number,
  budget: Budget,
  order: number[],
  solutions: number[][],
  currentSeq: number[],
  depth: number,
  prevMove: number
): void {
  if (budget.exceeded) return
  const h = heuristic1(tw, fl, sl)
  if (depth + h > maxDepth) return
  if (h === 0) {
    solutions.push(currentSeq.slice(0, depth))
    if (solutions.length >= want) return
  }
  if (depth >= maxDepth) return

  const prevAxis = prevMove === -1 ? -1 : AXIS_OF[(prevMove / 3) | 0]
  const prevFace = prevMove === -1 ? -1 : (prevMove / 3) | 0

  for (let i = 0; i < order.length; i++) {
    const m = order[i]
    const axis = AXIS_OF[(m / 3) | 0]
    const face = (m / 3) | 0
    if (axis === prevAxis && face <= prevFace) continue

    budget.nodes++
    if (budget.nodes > budget.cap) {
      budget.exceeded = true
      return
    }

    currentSeq[depth] = m
    searchPhase1(
      twistMove[m][tw],
      flipMove[m][fl],
      sliceMove[m][sl],
      maxDepth,
      want,
      budget,
      order,
      solutions,
      currentSeq,
      depth + 1,
      m
    )
    if (solutions.length >= want || budget.exceeded) return
  }
}

function searchPhase2(
  cp: number,
  ep: number,
  sl2: number,
  maxDepth: number,
  budget: Budget,
  order: number[],
  seq: number[],
  depth: number,
  prevMove: number,
  foundDepthObj: { val: number }
): boolean {
  if (budget.exceeded) return false
  const h = heuristic2(cp, ep, sl2)
  if (depth + h > maxDepth) return false
  if (h === 0) {
    foundDepthObj.val = depth
    return true
  }
  if (depth >= maxDepth) return false

  const prevAxis = prevMove === -1 ? -1 : AXIS_OF[(P2_MOVES[prevMove] / 3) | 0]
  const prevFace = prevMove === -1 ? -1 : (P2_MOVES[prevMove] / 3) | 0

  for (let idx = 0; idx < order.length; idx++) {
    const i = order[idx]
    const m = P2_MOVES[i]
    const axis = AXIS_OF[(m / 3) | 0]
    const face = (m / 3) | 0
    if (axis === prevAxis && face <= prevFace) continue

    budget.nodes++
    if (budget.nodes > budget.cap) {
      budget.exceeded = true
      return false
    }

    seq[depth] = i
    if (
      searchPhase2(
        cpMove[i][cp],
        epMove[i][ep],
        slice2Move[i][sl2],
        maxDepth,
        budget,
        order,
        seq,
        depth + 1,
        i,
        foundDepthObj
      )
    ) {
      return true
    }
    if (budget.exceeded) return false
  }
  return false
}

function simplify(moves: number[]): number[] {
  const res: number[] = []
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i]
    let face = (m / 3) | 0
    let p = (m % 3) + 1
    let j = i + 1
    while (j < moves.length && ((moves[j] / 3) | 0) === face) {
      p = (p + (moves[j] % 3) + 1) % 4
      j++
    }
    i = j - 1
    if (p !== 0) {
      res.push(face * 3 + (p - 1))
    }
  }
  return res
}

function movesToString(moves: number[]): string {
  return moves.map((m) => MOVE_NAMES[m]).join(' ')
}

function invertCube(c: Cubie): Cubie {
  const cp2 = new Array(8).fill(0)
  const co2 = new Array(8).fill(0)
  const ep2 = new Array(12).fill(0)
  const eo2 = new Array(12).fill(0)
  for (let i = 0; i < 8; i++) {
    const dest = c.cp[i]
    cp2[dest] = i
    co2[dest] = (3 - c.co[i]) % 3
  }
  for (let i = 0; i < 12; i++) {
    const dest = c.ep[i]
    ep2[dest] = i
    eo2[dest] = c.eo[i]
  }
  return { cp: cp2, co: co2, ep: ep2, eo: eo2 }
}

function invertMoves(moves: number[]): number[] {
  const res = new Array(moves.length)
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i]
    const face = (m / 3) | 0
    const pow = m % 3
    const invPow = pow === 1 ? 1 : 2 - pow
    res[moves.length - 1 - i] = face * 3 + invPow
  }
  return res
}

function solveCubeOnce(
  c: Cubie,
  rev: boolean,
  budget: Budget
): number[] {
  const h1 = heuristic1(twistOf(c.co), flipOf(c.eo), sliceOf(c.ep))
  let bestLen = 99
  let bestSeq: number[] = []
  const order1 = rev ? ORDER_REV18 : ORDER_FWD18
  const order2 = rev ? ORDER_REV10 : ORDER_FWD10

  for (let d1 = h1; d1 <= 12; d1++) {
    if (budget.exceeded || d1 + 1 >= bestLen) break
    const s1List: number[][] = []
    const currentSeq = new Array(d1).fill(0)
    searchPhase1(
      twistOf(c.co),
      flipOf(c.eo),
      sliceOf(c.ep),
      d1,
      P1_WANT,
      budget,
      order1,
      s1List,
      currentSeq,
      0,
      -1
    )
    if (budget.exceeded) break

    for (let sIdx = 0; sIdx < s1List.length; sIdx++) {
      const s1 = s1List[sIdx]
      let clone = cloneCube(c)
      for (let k = 0; k < s1.length; k++) {
        applyMove(clone, s1[k])
      }
      const cp = cpOf(clone.cp)
      const ep = epUDOf(clone.ep)
      const sl2 = slice2Of(clone.ep)
      const limit = bestLen - 1 - s1.length
      const h2 = heuristic2(cp, ep, sl2)
      if (limit < h2) continue

      const foundDepthObj = { val: -1 }
      const seq = new Array(limit + 1).fill(0)
      for (let limit2 = h2; limit2 <= limit; limit2++) {
        foundDepthObj.val = -1
        const subBudgetCap = budget.nodes + P2_CAP_PER_CALL
        const subBudget: Budget = {
          nodes: budget.nodes,
          cap: Math.min(budget.cap, subBudgetCap),
          exceeded: budget.exceeded,
        }
        searchPhase2(
          cp,
          ep,
          sl2,
          limit2,
          subBudget,
          order2,
          seq,
          0,
          -1,
          foundDepthObj
        )
        budget.nodes = subBudget.nodes
        budget.exceeded = subBudget.exceeded
        if (budget.exceeded) break
        if (foundDepthObj.val !== -1) {
          const s2Indices = seq.slice(0, foundDepthObj.val)
          const s2 = s2Indices.map((i) => P2_MOVES[i])
          const cand = simplify(s1.concat(s2))
          if (cand.length < bestLen) {
            bestLen = cand.length
            bestSeq = cand
          }
          break
        }
      }
      if (budget.exceeded) break
    }
  }

  if (bestSeq.length === 0 && !budget.exceeded) {
    for (let d1 = h1; d1 <= 12; d1++) {
      if (budget.exceeded || d1 + 1 >= bestLen) break
      const s1List: number[][] = []
      const currentSeq = new Array(d1).fill(0)
      searchPhase1(
        twistOf(c.co),
        flipOf(c.eo),
        sliceOf(c.ep),
        d1,
        1,
        budget,
        order1,
        s1List,
        currentSeq,
        0,
        -1
      )
      if (budget.exceeded) break

      for (let sIdx = 0; sIdx < s1List.length; sIdx++) {
        const s1 = s1List[sIdx]
        let clone = cloneCube(c)
        for (let k = 0; k < s1.length; k++) {
          applyMove(clone, s1[k])
        }
        const cp = cpOf(clone.cp)
        const ep = epUDOf(clone.ep)
        const sl2 = slice2Of(clone.ep)
        const limit = Math.min(18, bestLen - 1 - s1.length)
        const h2 = heuristic2(cp, ep, sl2)
        if (limit < h2) continue

        const foundDepthObj = { val: -1 }
        const seq = new Array(limit + 1).fill(0)
        for (let limit2 = h2; limit2 <= limit; limit2++) {
          foundDepthObj.val = -1
          const subBudgetCap = budget.nodes + 2000000
          const subBudget: Budget = {
            nodes: budget.nodes,
            cap: Math.min(budget.cap, subBudgetCap),
            exceeded: budget.exceeded,
          }
          searchPhase2(
            cp,
            ep,
            sl2,
            limit2,
            subBudget,
            order2,
            seq,
            0,
            -1,
            foundDepthObj
          )
          budget.nodes = subBudget.nodes
          budget.exceeded = subBudget.exceeded
          if (budget.exceeded) break
          if (foundDepthObj.val !== -1) {
            const s2Indices = seq.slice(0, foundDepthObj.val)
            const s2 = s2Indices.map((i) => P2_MOVES[i])
            const cand = simplify(s1.concat(s2))
            if (cand.length < bestLen) {
              bestLen = cand.length
              bestSeq = cand
            }
            break
          }
        }
        if (budget.exceeded) break
      }
    }
  }

  return bestSeq
}

function solveCube(c: Cubie): number[] {
  const budget: Budget = { nodes: 0, cap: CUBE_NODE_CAP, exceeded: false }
  let best: number[] = []

  const r1 = solveCubeOnce(c, false, budget)
  if (r1.length > 0 && (best.length === 0 || r1.length < best.length)) {
    best = r1
  }

  const r2 = invertMoves(solveCubeOnce(invertCube(c), false, budget))
  if (r2.length > 0 && (best.length === 0 || r2.length < best.length)) {
    best = r2
  }

  const r3 = solveCubeOnce(c, true, budget)
  if (r3.length > 0 && (best.length === 0 || r3.length < best.length)) {
    best = r3
  }

  const r4 = invertMoves(solveCubeOnce(invertCube(c), true, budget))
  if (r4.length > 0 && (best.length === 0 || r4.length < best.length)) {
    best = r4
  }

  return best
}

function run(): void {
  buildMoveTables()
  buildPruneTables()
  const I = process.env.MAKEFUN_INPUT_DIR ?? '/input'
  const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output'
  const ids = fs.readdirSync(I).sort()
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]
    const cubePath = path.join(I, id, 'cube.txt')
    const faceletsStr = fs.readFileSync(cubePath, 'utf8').trim()
    const cube = cubeFromFacelets(faceletsStr)
    const verif = faceletsOf(cube)
    if (verif !== faceletsStr) {
      throw new Error('Facelet mismatch')
    }
    const solution = solveCube(cube)
    const outDir = path.join(O, id)
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(path.join(outDir, 'solution.txt'), movesToString(solution) + '\n')
  }
}

run()