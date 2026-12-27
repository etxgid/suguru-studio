// Usage: node soundness.js [puzzlesPerConfig]
// Uses the game's own generator (src/generator.js) and checks the engine against known solutions.
const path = require('path');
const Engine = require(path.join(__dirname, '../src/engine.js'));
global.SuguruEngine = Engine;
const G = require(path.join(__dirname, '../src/generator.js'));
const N = parseInt(process.argv[2] || '20', 10);
let cfg = { size: '7x7', diff: 'medium' };
const g = {
  p: null,
  gen() { const [r, c] = cfg.size.split('x').map(Number); const p = G.makePuzzle(r, c, cfg.diff); this.p = Object.assign({}, p, { values: p.givens }); },
  get() { return this.p; }, fastSolve: G.fastSolve
};

let stats = { puzzles: 0, solved: 0, steps: 0, bad: 0, byHardest: {}, explained: 0, techSteps: {} };
function check(label, p) {
  const m = Engine.createModel(p.regions, p.rows, p.cols);
  const sol = Int8Array.from(p.solution.flat());
  const vals = Int8Array.from(p.values.flat());
  const proven = new Uint16Array(m.n);
  let guard = 0;
  for (;;) {
    const cand = Engine.candidates(m, vals, proven);
    if (Engine.findMistake(m, vals, cand, sol, null)) { console.log('FALSE MISTAKE', label); stats.bad++; break; }
    const ded = Engine.chooseStep(m, vals, cand, { prefer: Math.random() < 0.5 ? Math.floor(Math.random() * m.n) : -1, mode: Math.random() < 0.5 ? 'advanced' : 'simple' });
    if (!ded) break;
    stats.steps++; stats.techSteps[ded.tech] = (stats.techSteps[ded.tech] || 0) + 1;
    if (ded.type === 'place') {
      if (sol[ded.cell] !== ded.digit) { console.log('UNSOUND place', label, ded); stats.bad++; break; }
    } else {
      if (ded.removals) ded.removals.forEach(r => { if (r.digits.includes(sol[r.cell]) || !r.digits.length) { console.log('UNSOUND subset', label, ded); stats.bad++; } });
      else {
        ded.elims.forEach(x => { if (sol[x] === ded.digit) { console.log('UNSOUND elim', label, ded); stats.bad++; } });
        if (!ded.spots.every(s => ded.elims.every(x => Engine.touches(m, s, x)))) { console.log('BAD ADJ', label); stats.bad++; }
      }
    }
    for (const lang of ['en', 'sv']) {
      const ex = Engine.explain(m, vals, cand, ded, lang);
      if (ex.levels.length !== 5 || ex.levels.some(l => !l.body || /undefined|NaN/.test(l.body + l.items.join(''))) || !ex.levels[4].action) { console.log('BAD EXPLAIN', label, lang, ded.tech); stats.bad++; }
      stats.explained++;
    }
    Engine.applyStep(m, vals, proven, ded);
    if (++guard > 1000) break;
  }
  const r = Engine.solveLogically(m, p.values.flat());
  // candidates vs an independent, naive reading of the rules, on random partial boards
  for (let t = 0; t < 3; t++) {
    const part = Int8Array.from(sol.map(v => (Math.random() < 0.5 ? v : 0)));
    const cd = Engine.candidates(m, part, null);
    for (let i = 0; i < m.n; i++) {
      const r = (i / p.cols) | 0, c = i % p.cols; let want = 0;
      if (part[i] === 0) for (let d = 1; d <= m.regionCells[m.regionOf[i]].length; d++) {
        let ok = true;
        for (let j = 0; j < m.n; j++) if (part[j] === d && j !== i) { const rr = (j / p.cols) | 0, cc = j % p.cols; if (p.regions[rr][cc] === p.regions[r][c] || (Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1)) ok = false; }
        if (ok) want |= 1 << (d - 1);
      }
      if (want !== cd[i]) { console.log('CANDIDATE MISMATCH', label, i); stats.bad++; break; }
    }
  }
  // repair/grade: result must be logic-solvable, keep the solution, and only add solution digits
  for (const mt of [1, 2, 4]) {
    const rg = Engine.repairAndGrade(m, (p.givens || p.values).flat(), sol, mt);
    const rs = Engine.solveLogically(m, rg.givens, mt);
    if (!rs.solved || !rs.vals.every((v, i) => v === sol[i]) || rg.givens.some((v, i) => v && v !== sol[i])) { console.log('BAD REPAIR', label, mt); stats.bad++; }
    if (mt === 1 && rg.tier !== 'easy') { console.log('EASY NOT EASY', label); stats.bad++; }
    stats.repaired = (stats.repaired || 0) + 1;
  }
  stats.puzzles++;
  if (r.solved) { stats.solved++; if (!r.vals.every((v, i) => v === sol[i])) { console.log('WRONG SOLVE', label); stats.bad++; } }
  stats.byHardest[r.hardest || 'none'] = (stats.byHardest[r.hardest || 'none'] || 0) + 1;
}
// mistake detection
function mistakeTests(p) {
  const m = Engine.createModel(p.regions, p.rows, p.cols), sol = Int8Array.from(p.solution.flat());
  const vals = Int8Array.from(p.values.flat());
  const i = vals.findIndex((v, k) => v === 0 && m.size[m.regionOf[k]] > 1); if (i < 0) return; // a 1-cell area has no 'other digit'
  const bad = (sol[i] % m.size[m.regionOf[i]]) + 1; // some other digit
  vals[i] = bad;
  const cand = Engine.candidates(m, vals, null);
  const mk = Engine.findMistake(m, vals, cand, sol, null);
  if (!mk) { console.log('MISSED MISTAKE'); stats.bad++; return; }
  for (const lang of ['en', 'sv']) { const ex = Engine.explain(m, vals, cand, mk, lang); if (ex.levels.length !== 5 || ex.levels.some(l => /undefined|NaN/.test(l.body + l.items.join('')))) { console.log('BAD MISTAKE EXPLAIN', mk.tech, lang); stats.bad++; } }
}
for (const size of ['5x5', '7x7', '9x9', '10x10']) for (const diff of ['easy', 'medium', 'hard']) {
  cfg = { size, diff };
  for (let k = 0; k < N; k++) { g.gen(); const p = g.get(); if (p.regions.length !== p.rows || p.regions[0].length !== p.cols) { k--; continue; } check(size + diff, p); mistakeTests(p); }
}
// big regions (3x3 blocks, size 9) and custom shapes
{
  cfg = { size: '9x9', diff: 'easy' }; g.gen();
  const regs = Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => Math.floor(r / 3) * 3 + Math.floor(c / 3) + 1));
  const sol = g.fastSolve(regs, Array.from({ length: 9 }, () => Array(9).fill(0)), 1, 60000, true);
  // fastSolve uses globals rows/cols: set via gen first
  if (sol) { const vals = sol.map((r, i) => r.map((v, j) => ((i + j) % 3 === 0 ? v : 0))); check('blocks9', { rows: 9, cols: 9, regions: regs, values: vals, solution: sol }); }
}
console.log(JSON.stringify(stats));
process.exit(stats.bad ? 1 : 0);
