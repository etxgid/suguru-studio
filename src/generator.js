// ===== Puzzle generator (from the original v10 code, now free of globals) and graded puzzle factory. =====
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function createBaseRegions(r, c) {
  for (let attempt = 0; attempt < 250; attempt++) {
    const regs = Array.from({ length: r }, () => Array(c).fill(0));
    const sizes = new Map();
    let nextId = 1;

    const allCells = [];
    for (let rr = 0; rr < r; rr++) {
      for (let cc = 0; cc < c; cc++) {
        allCells.push([rr, cc]);
      }
    }
    shuffle(allCells);

    for (const [sr, sc] of allCells) {
      if (regs[sr][sc] !== 0) continue;
      const roll = Math.random();
      const target = roll < 0.58 ? 5 : (roll < 0.90 ? 4 : 3);
      const group = [[sr, sc]];
      regs[sr][sc] = nextId;

      while (group.length < target) {
        const frontier = [];
        for (const [gr, gc] of group) {
          for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
            const nr = gr + dr, nc = gc + dc;
            if (nr >= 0 && nr < r && nc >= 0 && nc < c && regs[nr][nc] === 0) {
              let openNbrs = 0;
              for (const [dr2, dc2] of [[-1,0],[1,0],[0,-1],[0,1]]) {
                const nnr = nr + dr2, nnc = nc + dc2;
                if (nnr >= 0 && nnr < r && nnc >= 0 && nnc < c && regs[nnr][nnc] === 0) openNbrs++;
              }
              frontier.push({ nr, nc, openNbrs });
            }
          }
        }
        if (frontier.length === 0) break;
        frontier.sort((a, b) => a.openNbrs - b.openNbrs + (Math.random() - 0.5) * 1.1);
        const pick = frontier[0];
        regs[pick.nr][pick.nc] = nextId;
        group.push([pick.nr, pick.nc]);
      }
      sizes.set(nextId, group.length);
      nextId++;
    }

    let merged = true;
    while (merged) {
      merged = false;
      for (let rr = 0; rr < r; rr++) {
        for (let cc = 0; cc < c; cc++) {
          const id = regs[rr][cc];
          const sz = sizes.get(id);
          if (sz <= 2) {
            const neighbors = [];
            for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
              const nr = rr + dr, nc = cc + dc;
              if (nr >= 0 && nr < r && nc >= 0 && nc < c && regs[nr][nc] !== id) {
                const nid = regs[nr][nc];
                if (sizes.get(nid) + sz <= 5) {
                  neighbors.push(nid);
                }
              }
            }
            if (neighbors.length > 0) {
              neighbors.sort((a, b) => sizes.get(a) - sizes.get(b));
              const targetId = neighbors[0];
              for (let i = 0; i < r; i++) {
                for (let j = 0; j < c; j++) {
                  if (regs[i][j] === id) regs[i][j] = targetId;
                }
              }
              sizes.set(targetId, sizes.get(targetId) + sz);
              sizes.delete(id);
              merged = true;
            }
          }
        }
      }
    }

    for (let rr = 0; rr < r; rr++) {
      for (let cc = 0; cc < c; cc++) {
        const id = regs[rr][cc];
        if (sizes.get(id) === 1) {
          for (const [dr, dc] of shuffle([[-1,0],[1,0],[0,-1],[0,1]])) {
            const nr = rr + dr, nc = cc + dc;
            if (nr >= 0 && nr < r && nc >= 0 && nc < c) {
              const nid = regs[nr][nc];
              if (nid !== id && sizes.get(nid) >= 4) {
                const rem = [];
                for (let i = 0; i < r; i++) {
                  for (let j = 0; j < c; j++) {
                    if (regs[i][j] === nid && !(i === nr && j === nc)) rem.push([i, j]);
                  }
                }
                const visited = new Set([`${rem[0][0]},${rem[0][1]}`]);
                const q = [rem[0]];
                while (q.length > 0) {
                  const [cr, cc2] = q.shift();
                  for (const [dr2, dc2] of [[-1,0],[1,0],[0,-1],[0,1]]) {
                    const tr = cr + dr2, tc = cc2 + dc2;
                    const key = `${tr},${tc}`;
                    if (!visited.has(key) && rem.some(([ar, ac]) => ar === tr && ac === tc)) {
                      visited.add(key);
                      q.push([tr, tc]);
                    }
                  }
                }
                if (visited.size === rem.length) {
                  regs[nr][nc] = id;
                  sizes.set(id, 2);
                  sizes.set(nid, sizes.get(nid) - 1);
                  break;
                }
              }
            }
          }
        }
      }
    }

    let ones = 0, twos = 0;
    for (const sz of sizes.values()) {
      if (sz === 1) ones++;
      if (sz === 2) twos++;
    }
    if (ones === 0 && twos <= 3) {
      const map = new Map();
      let idx = 1;
      for (let rr = 0; rr < r; rr++) {
        for (let cc = 0; cc < c; cc++) {
          if (!map.has(regs[rr][cc])) map.set(regs[rr][cc], idx++);
          regs[rr][cc] = map.get(regs[rr][cc]);
        }
      }
      return regs;
    }
  }

  const regs = Array.from({ length: r }, () => Array(c).fill(0));
  let id = 1;
  for (let rr = 0; rr < r; rr++) {
    let cc = 0;
    while (cc < c) {
      const rem = c - cc;
      const span = rem === 6 ? 3 : (rem >= 5 ? 5 : rem);
      for (let k = 0; k < span; k++) regs[rr][cc + k] = id;
      id++;
      cc += span;
    }
  }
  return regs;
}

// ---- Area-size variety ----
// The base layout is mostly 4s and 5s. Small areas are hard to get right at random: every area holds one 1 and no two
// 1s may touch, so a layout with many small areas is almost never solvable (under 1% of random ones). Instead the base
// layout (always solvable) is nudged one cell at a time toward AREA_MIX: move a boundary cell, cut a cell loose as its
// own area, or merge two small neighbours. A change is kept only if a quick solve still finds a solution.
const AREA_MIX = [0, 0.04, 0.12, 0.18, 0.28, 0.38];
const D4 = [[-1,0],[1,0],[0,-1],[0,1]];

function areaMixScore(cnt) {
  const hist = [0, 0, 0, 0, 0, 0];
  const v = Object.values(cnt);
  for (const z of v) hist[z]++;
  let score = 0;
  for (let k = 1; k <= 5; k++) score += Math.abs(hist[k] / v.length - AREA_MIX[k]);
  return score;
}

function stillConnected(regs, id, r0, c0, r, c) {
  const cells = [];
  for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) if (regs[i][j] === id && !(i === r0 && j === c0)) cells.push(i * c + j);
  if (!cells.length) return true;
  const left = new Set(cells), q = [cells[0]];
  left.delete(cells[0]);
  while (q.length) {
    const k = q.pop(), a = (k / c) | 0, b = k % c;
    for (const [da, db] of D4) {
      const kk = (a + da) * c + (b + db);
      if (b + db >= 0 && b + db < c && left.has(kk)) { left.delete(kk); q.push(kk); }
    }
  }
  return left.size === 0;
}

// Returns { regions, solution } (a full solution of the final layout), or null if the base layout has none.
function varyAreaSizes(base, r, c, maxSteps) {
  const empty = Array.from({ length: r }, () => Array(c).fill(0));
  let solution = fastSolve(base, empty, 1, 60000, true);
  if (!solution) return null;
  const countAreas = (g) => { const m = {}; for (const row of g) for (const x of row) m[x] = (m[x] || 0) + 1; return m; };
  let regs = base, cnt = countAreas(regs), score = areaMixScore(cnt), nextId = Math.max(...base.flat()) + 1;
  for (let step = 0; step < maxSteps && score > 0.10; step++) {
    const i = (Math.random() * r) | 0, j = (Math.random() * c) | 0, A = regs[i][j], t = Math.random();
    const R = regs.map(row => [...row]);
    const nb = D4.map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < r && b < c && R[a][b] !== A);
    if (t < 0.45) {
      if (!nb.length) continue;
      const [a, b] = nb[(Math.random() * nb.length) | 0], B = R[a][b];
      if (cnt[A] < 2 || cnt[B] >= 5 || !stillConnected(R, A, i, j, r, c)) continue;
      R[i][j] = B;
    } else if (t < 0.75) {
      if (cnt[A] < 2 || !stillConnected(R, A, i, j, r, c)) continue;
      R[i][j] = nextId;
    } else {
      if (!nb.length) continue;
      const [a, b] = nb[(Math.random() * nb.length) | 0], B = R[a][b];
      if (cnt[A] + cnt[B] > 5) continue;
      for (let x = 0; x < r; x++) for (let y = 0; y < c; y++) if (R[x][y] === A) R[x][y] = B;
    }
    const nc = countAreas(R), ns = areaMixScore(nc);
    if (ns > score + 0.02) continue;
    const sol = fastSolve(R, empty, 1, 3000, true);
    if (!sol) continue;
    regs = R; cnt = nc; score = ns; solution = sol; nextId++;
  }
  const map = new Map();
  let idx = 1;
  return { regions: regs.map(row => row.map(x => { if (!map.has(x)) map.set(x, idx++); return map.get(x); })), solution };
}

function createLayout(r, c) {
  for (let k = 0; k < 6; k++) { const L = varyAreaSizes(createBaseRegions(r, c), r, c, 500); if (L) return L; }
  return null;
}
function createRealisticRegions(r, c) { const L = createLayout(r, c); return L && L.regions; }

function fastSolve(regs, startBoard, limit = 1, maxNodes = 60000, randomize = false) {
  const rows = regs.length, cols = regs[0].length;
  const numRegs = Math.max(...regs.flat());
  const regCells = Array.from({ length: numRegs + 1 }, () => []);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      regCells[regs[r][c]].push([r, c]);
    }
  }

  const board = startBoard.map(row => [...row]);
  const regUsedMask = new Uint16Array(numRegs + 1);
  const cellMaxMask = Array.from({ length: rows }, () => new Uint16Array(cols));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const sz = regCells[regs[r][c]].length;
      if (sz > 9) return limit === 1 ? null : 0;
      cellMaxMask[r][c] = (1 << sz) - 1;
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = board[r][c];
      if (v !== 0) {
        const bit = 1 << (v - 1);
        if (!(cellMaxMask[r][c] & bit)) return limit === 1 ? null : 0;
        const rid = regs[r][c];
        if (regUsedMask[rid] & bit) return limit === 1 ? null : 0;
        regUsedMask[rid] |= bit;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr, nc = c + dc;
            if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && board[nr][nc] === v) {
              return limit === 1 ? null : 0;
            }
          }
        }
      }
    }
  }

  function getCandidatesMask(r, c) {
    const rid = regs[r][c];
    let mask = cellMaxMask[r][c] & ~regUsedMask[rid];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
          const nv = board[nr][nc];
          if (nv !== 0) mask &= ~(1 << (nv - 1));
        }
      }
    }
    return mask;
  }

  function popcount(x) {
    let cnt = 0;
    while (x) { cnt += x & 1; x >>= 1; }
    return cnt;
  }

  let foundCount = 0;
  let solvedBoard = null;
  let nodes = 0;

  function dfs() {
    if (foundCount >= limit) return;
    if (++nodes > maxNodes) {
      if (limit > 1) foundCount = limit;
      return;
    }

    let bestR = -1, bestC = -1, bestMask = 0, bestCount = 99;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (board[r][c] === 0) {
          const m = getCandidatesMask(r, c);
          const cnt = popcount(m);
          if (cnt === 0) return;
          if (cnt < bestCount) {
            bestCount = cnt;
            bestR = r;
            bestC = c;
            bestMask = m;
            if (cnt === 1) break;
          }
        }
      }
      if (bestCount === 1) break;
    }

    if (bestR === -1) {
      foundCount++;
      if (limit === 1) solvedBoard = board.map(row => [...row]);
      return;
    }

    const digits = [];
    for (let d = 1; d <= 9; d++) {
      if (bestMask & (1 << (d - 1))) digits.push(d);
    }
    if (randomize) shuffle(digits);

    const rid = regs[bestR][bestC];
    for (const d of digits) {
      const bit = 1 << (d - 1);
      board[bestR][bestC] = d;
      regUsedMask[rid] |= bit;
      dfs();
      regUsedMask[rid] &= ~bit;
      board[bestR][bestC] = 0;
      if (foundCount >= limit) return;
    }
  }

  dfs();
  return limit === 1 ? solvedBoard : foundCount;
}


// Raw puzzle: random regions, a full solution, then clues removed while the solution stays unique.
function generateRawPuzzle(r, c, diff) {
  let regs = null, solved = null;
  for (let tryGen = 0; tryGen < 40; tryGen++) {
    const L = createLayout(r, c);
    if (!L) continue;
    regs = L.regions; solved = L.solution;
    break;
  }
  if (!regs || !solved) return null;
  const givens = solved.map(row => [...row]);
  const ratio = diff === 'easy' ? 0.46 : diff === 'medium' ? 0.34 : 0.24;
  const minClues = Math.floor(r * c * ratio);
  const coords = [];
  for (let rr = 0; rr < r; rr++) for (let cc = 0; cc < c; cc++) coords.push({ r: rr, c: cc });
  shuffle(coords);
  let clues = r * c;
  for (const { r: rr, c: cc } of coords) {
    if (clues <= minClues) break;
    const backup = givens[rr][cc];
    givens[rr][cc] = 0;
    if (fastSolve(regs, givens, 2, 3000, false) === 1) clues--; else givens[rr][cc] = backup;
  }
  return { rows: r, cols: c, regions: regs, givens, solution: solved };
}

// Hard puzzle search. Pairs and triples are rarely forced, so: strip clues while neighbour elimination alone
// still solves it (minimal set), then take one more clue away and let the full solver (with pairs and triples)
// repair the rest. If the repaired puzzle needs a pair or triple, it is hard. Stops at the time budget.
function makeHardPuzzle(r, c, budgetMs) {
  const t0 = Date.now(), E = SuguruEngine;
  let best = null;
  while (Date.now() - t0 < budgetMs) {
    const raw = generateRawPuzzle(r, c, 'hard');
    if (!raw) continue;
    const m = E.createModel(raw.regions, r, c), sol = Int8Array.from(raw.solution.flat());
    const g = Int8Array.from(sol);
    for (const i of shuffle([...g.keys()])) { const b = g[i]; g[i] = 0; if (!E.solveLogically(m, g, 2).solved) g[i] = b; }
    let pick = null;
    for (const i of shuffle([...g.keys()].filter(k => g[k]))) {
      const h = Int8Array.from(g); h[i] = 0;
      const rg = E.repairAndGrade(m, h, sol, 4);
      if (!pick || rg.subsetSteps > pick.subsetSteps || (rg.subsetSteps === pick.subsetSteps && rg.added < pick.added)) pick = rg;
      if (pick.subsetSteps >= 2 && Date.now() - t0 > budgetMs / 3) break;
    }
    if (!pick) continue;
    const cand = { rows: r, cols: c, regions: raw.regions, solution: raw.solution, tier: pick.tier, exact: pick.tier === 'hard',
                   subsetSteps: pick.subsetSteps, givens: raw.givens.map((row, ri) => row.map((_, ci) => pick.givens[ri * c + ci])) };
    if (!best || cand.subsetSteps > best.subsetSteps) best = cand;
    if (best.subsetSteps >= 2 || (best.subsetSteps >= 1 && Date.now() - t0 > budgetMs / 2)) break;
  }
  return best;
}

// Graded puzzle: easy = singles only, medium = needs neighbour elimination, hard = needs a pair or triple.
// Clues are added until the puzzle is solvable by logic. Returns null if it fails (caller retries).
function makePuzzle(r, c, diff) {
  if (diff === 'hard') { const h = makeHardPuzzle(r, c, 3500); if (h) return h; }
  const maxTech = diff === 'easy' ? 1 : 2;
  let best = null;
  for (let tries = 0; tries < 14; tries++) {
    const raw = generateRawPuzzle(r, c, diff);
    if (!raw) continue;
    const m = SuguruEngine.createModel(raw.regions, r, c);
    const info = SuguruEngine.repairAndGrade(m, Int8Array.from(raw.givens.flat()), Int8Array.from(raw.solution.flat()), maxTech);
    best = { rows: r, cols: c, regions: raw.regions, solution: raw.solution, tier: info.tier, exact: info.tier === diff,
             givens: raw.givens.map((row, ri) => row.map((_, ci) => info.givens[ri * c + ci])) };
    if (best.exact) break;
  }
  return best;
}
if (typeof module !== 'undefined') module.exports = { createBaseRegions, shuffle, createRealisticRegions, fastSolve, generateRawPuzzle, makePuzzle };
