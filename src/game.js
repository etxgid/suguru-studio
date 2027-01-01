// ===== Game state and rules. One state object (S), one place where every change is committed. =====
const PALETTE = ['#fef9c3', '#dcfce7', '#e0f2fe', '#fae8ff', '#ffedd5', '#f3e8ff', '#ccfbf1', '#fce7f3', '#ecfccb', '#e0e7ff'];
const GAME_KEY = 'suguru.game', SETTINGS_KEY = 'suguru.settings', SAVE_VERSION = 1;

const S = {
  lang: 'sv', mode: 'play',
  rows: 9, cols: 9, regions: [], givens: [], values: [], notes: [], solution: null, tier: 'medium',
  selected: null, activeDigit: null, inputOrder: 'cell-first', pencil: false, autofill: false,
  autoPrune: true, highlight: true, errMode: 'ask', hintStyle: 'simple', hintCell: null,
  undo: [], redo: [], manualOut: new Set(), proven: null,
  sizes: new Map(), colors: new Map(),
  status: { key: 'ready', args: [], type: 'info' }, mistakes: null, tutor: null, tutorMsg: null,
  complete: false, size: '9x9', diff: 'medium',
  draft: null, activeRegion: 1, dragging: false, busy: false
};

// ---------- helpers ----------
const grid2 = (r, c, f) => Array.from({ length: r }, (_, ri) => Array.from({ length: c }, (_, ci) => f(ri, ci)));
const copy2 = (a) => a.map(row => [...row]);
const flatVals = (B) => Int8Array.from((B || S).values.flat());
const valsKey = () => S.values.flat().join('');
function board() { return S.mode === 'create' ? S.draft : S; }

function deriveRegions(B) {
  B.sizes = new Map();
  B.regions.forEach(row => row.forEach(id => B.sizes.set(id, (B.sizes.get(id) || 0) + 1)));
  // colour regions so that neighbours differ (greedy, most-connected first)
  const adj = new Map();
  for (let r = 0; r < B.rows; r++) for (let c = 0; c < B.cols; c++) {
    const id = B.regions[r][c];
    if (!adj.has(id)) adj.set(id, new Set());
    [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(([dr, dc]) => {
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < B.rows && nc >= 0 && nc < B.cols && B.regions[nr][nc] !== id) adj.get(id).add(B.regions[nr][nc]);
    });
  }
  const colors = new Map(), usage = new Array(PALETTE.length).fill(0);
  [...adj.keys()].sort((a, b) => adj.get(b).size - adj.get(a).size).forEach(id => {
    const used = new Set();
    adj.get(id).forEach(n => { if (colors.has(n)) used.add(colors.get(n)); });
    let best = 0, bu = Infinity;
    for (let i = 0; i < PALETTE.length; i++) if (!used.has(i) && usage[i] < bu) { bu = usage[i]; best = i; }
    colors.set(id, best); usage[best]++;
  });
  B.colors = colors;
}
const sizeAt = (B, r, c) => B.sizes.get(B.regions[r][c]);
const maxDigit = (B) => Math.max(1, Math.min(9, Math.max(...(B || S).sizes.values())));

// Rule check for placing num at (r,c) given the board vals (2-D array).
function isValid(B, vals, r, c, num) {
  if (num < 1 || num > sizeAt(B, r, c)) return false;
  const id = B.regions[r][c];
  for (let rr = 0; rr < B.rows; rr++) for (let cc = 0; cc < B.cols; cc++) {
    if (rr === r && cc === c) continue;
    if (vals[rr][cc] !== num) continue;
    if (B.regions[rr][cc] === id) return false;
    if (Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1) return false;
  }
  return true;
}

// ---------- eliminations proven by the tutor (kept while the placed digits stay the same) ----------
function provenMask(m, vals) {
  const key = S.rows + 'x' + S.cols + ':' + S.regions.flat().join(',');
  const ok = S.proven && S.proven.key === key && S.proven.sig.every((v, i) => v === 0 || v === vals[i]);
  if (!ok) S.proven = { key, sig: new Int8Array(m.n), mask: new Uint16Array(m.n) };
  return S.proven.mask;
}

// ---------- candidates (Auto-Fill) ----------
function refreshAutofill() {
  const m = SuguruEngine.createModel(S.regions, S.rows, S.cols);
  // Auto-remove ON: candidates follow the rules and the player's entries. OFF: they follow the given numbers only,
  // so the player's own entries never remove a small digit (the player does that by hand).
  const grid = S.autoPrune ? S.values : S.givens;
  const proven = S.autoPrune ? provenMask(m, flatVals()) : null;
  for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) {
    const set = S.notes[r][c]; set.clear();
    if (S.values[r][c] !== 0) continue;
    for (let d = 1; d <= sizeAt(S, r, c); d++) {
      if (!isValid(S, grid, r, c, d)) continue;
      if (S.manualOut.has(r + ',' + c + ',' + d) || (proven && (proven[r * S.cols + c] & (1 << (d - 1))))) continue;
      set.add(d);
    }
  }
}

// ---------- undo / redo ----------
function snapshot() {
  return {
    values: copy2(S.values), notes: S.notes.map(row => row.map(s => [...s])), autofill: S.autofill, manualOut: [...S.manualOut],
    proven: S.proven ? { key: S.proven.key, sig: S.proven.sig.slice(), mask: S.proven.mask.slice() } : null
  };
}
function restore(sn) {
  S.values = copy2(sn.values); S.notes = sn.notes.map(row => row.map(a => new Set(a)));
  S.manualOut = new Set(sn.manualOut);
  S.proven = sn.proven ? { key: sn.proven.key, sig: sn.proven.sig.slice(), mask: sn.proven.mask.slice() } : null;
}
// Compact form of the undo/redo lists for autosave (the "proven" cache is dropped; it is recomputed on demand).
const SAVED_STEPS = 100;
function packSnap(sn) {
  return { v: sn.values.map(row => row.join('')).join('|'), n: sn.notes.map(row => row.map(a => a.reduce((m, d) => m | (1 << d), 0)).join(',')).join('|'),
           m: sn.manualOut, a: sn.autofill ? 1 : 0 };
}
function unpackSnap(o, rows, cols) {
  const v = o.v.split('|').map(r => r.split('').map(Number)), n = o.n.split('|').map(r => r.split(',').map(Number));
  if (v.length !== rows || n.length !== rows || v.some(r => r.length !== cols) || n.some(r => r.length !== cols)) throw new Error('bad undo');
  return { values: v, notes: n.map(row => row.map(m => { const a = []; for (let d = 1; d <= 9; d++) if (m & (1 << d)) a.push(d); return a; })),
           manualOut: Array.isArray(o.m) ? o.m : [], autofill: !!o.a, proven: null };
}
function pushUndo() { S.undo.push(snapshot()); if (S.undo.length > 200) S.undo.shift(); S.redo = []; }
function undo() { if (!S.undo.length) return; S.redo.push(snapshot()); restore(S.undo.pop()); S.hintCell = null; say('undid'); commit(); }
function redo() { if (!S.redo.length) return; S.undo.push(snapshot()); restore(S.redo.pop()); S.hintCell = null; say('redid'); commit(); }

// ---------- status / commit ----------
function say(key, args, type) { S.status = { key, args: args || [], type: type || 'info' }; }
let saveTimer = null;
function commit() {
  if (S.mode === 'play') {
    if (S.autofill) refreshAutofill();
    const done = isComplete();
    if (done && !S.complete) { say('win', [], 'ok'); S.status.fresh = true; }
    S.complete = done;
  }
  paint();
  scheduleSave();
}
function edit(fn) { pushUndo(); S.hintCell = null; fn(); commit(); }

function isComplete() {
  for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) {
    if (S.values[r][c] === 0 || !isValid(S, S.values, r, c, S.values[r][c])) return false;
  }
  return true;
}

// ---------- moves ----------
function pruneAround(r, c, num) {
  if (!S.autoPrune || num === 0) return;
  const id = S.regions[r][c];
  for (let rr = 0; rr < S.rows; rr++) for (let cc = 0; cc < S.cols; cc++) {
    if (S.regions[rr][cc] === id || (Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1)) S.notes[rr][cc].delete(num);
  }
}
function toggleNote(r, c, num) {
  if (S.mode !== 'play' || S.givens[r][c] !== 0 || S.values[r][c] !== 0) return;
  const size = sizeAt(S, r, c);
  if (num < 1 || num > size) { say('tooBig', [num, size], 'err'); paint(); return; }
  edit(() => {
    const had = S.notes[r][c].has(num);
    if (had) S.notes[r][c].delete(num); else S.notes[r][c].add(num);
    if (S.autofill) { const k = r + ',' + c + ',' + num; if (had) S.manualOut.add(k); else S.manualOut.delete(k); }
  });
}
function applyValue(r, c, num, forceNote) {
  if (S.givens[r][c] !== 0) return;
  if ((forceNote || S.pencil) && num !== 0) { toggleNote(r, c, num); return; }
  const size = sizeAt(S, r, c);
  if (num > size) { refuse(r, c, num, size); return; }
  if (S.inputOrder === 'digit-first' && num !== 0 && S.values[r][c] === num) num = 0;
  if (S.values[r][c] === num && S.notes[r][c].size === 0) return;
  edit(() => {
    S.values[r][c] = num; S.notes[r][c].clear();
    if (num !== 0) pruneAround(r, c, num);
  });
}
function resetMoves() {
  edit(() => { S.values = copy2(S.givens); S.notes = grid2(S.rows, S.cols, () => new Set()); S.manualOut.clear(); say('resetDone'); });
}

// ---------- puzzles ----------
function startGame(p) {
  S.rows = p.rows; S.cols = p.cols; S.regions = copy2(p.regions); S.givens = copy2(p.givens);
  S.values = copy2(p.givens); S.notes = grid2(S.rows, S.cols, () => new Set());
  S.solution = p.solution ? copy2(p.solution) : null; S.tier = p.tier || 'custom';
  S.selected = null; S.hintCell = null; S.undo = []; S.redo = []; S.manualOut = new Set(); S.proven = null;
  S.mistakes = null; S.tutor = null; S.tutorMsg = null; S.complete = false; S.uniqueCache = null;
  if (S.inputOrder === 'digit-first' && S.activeDigit === null) S.activeDigit = 1;
  deriveRegions(S);
  S.mode = 'play';
  buildGrid(); buildNumpad();
}
// The stored solution is only used to judge entries when the puzzle is known to have exactly one solution.
function uniqueVerified() {
  if (!S.solution) return false;
  const key = S.rows + 'x' + S.cols + S.regions.flat().join(',') + S.givens.flat().join('');
  if (S.uniqueCache && S.uniqueCache.key === key) return S.uniqueCache.ok;
  const ok = fastSolve(S.regions, S.givens, 2, 300000, false) === 1;
  S.uniqueCache = { key, ok };
  return ok;
}

// ---------- save codes (also accepts v10 codes) ----------
function exportCode() {
  return btoa(JSON.stringify({ rows: S.rows, cols: S.cols, regions: S.regions, givens: S.givens, values: S.values }));
}
function validBoard(d) {
  if (!d || !Number.isInteger(d.rows) || !Number.isInteger(d.cols) || d.rows < 3 || d.cols < 3 || d.rows > 15 || d.cols > 15) return false;
  const okGrid = (g, lo, hi) => Array.isArray(g) && g.length === d.rows && g.every(row => Array.isArray(row) && row.length === d.cols && row.every(v => Number.isInteger(v) && v >= lo && v <= hi));
  return okGrid(d.regions, 1, 999) && okGrid(d.givens, 0, 9) && (d.values === undefined || okGrid(d.values, 0, 9));
}
function importCode(code) {
  let d;
  try { d = JSON.parse(atob(code.trim())); } catch (e) { return false; }
  if (!validBoard(d)) return false;
  startGame({ rows: d.rows, cols: d.cols, regions: d.regions, givens: d.givens, solution: fastSolve(d.regions, d.givens, 1, 80000, false), tier: 'custom' });
  if (d.values) S.values = copy2(d.values.map((row, r) => row.map((v, c) => (d.givens[r][c] ? d.givens[r][c] : v))));
  return true;
}

// ---------- autosave: one ongoing game + settings, on this device ----------
function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 250); }
function saveNow() {
  clearTimeout(saveTimer);
  try {
    if (S.regions.length) {
      localStorage.setItem(GAME_KEY, JSON.stringify({
        v: SAVE_VERSION, rows: S.rows, cols: S.cols, regions: S.regions, givens: S.givens, solution: S.solution, tier: S.tier,
        values: S.values, notes: S.notes.map(row => row.map(s => [...s])), manualOut: [...S.manualOut],
        proven: S.proven ? { key: S.proven.key, sig: [...S.proven.sig], mask: [...S.proven.mask] } : null,
        autofill: S.autofill, pencil: S.pencil,
        undo: S.undo.slice(-SAVED_STEPS).map(packSnap), redo: S.redo.slice(-SAVED_STEPS).map(packSnap)
      }));
    }
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ sv: 2, lang: S.lang, hintStyle: S.hintStyle, inputOrder: S.inputOrder, autoPrune: S.autoPrune, highlight: S.highlight, errMode: S.errMode, size: S.size, diff: S.diff }));
  } catch (e) { /* private mode or full storage: the game still works, it just won't be remembered */ }
}
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
    if (!s) return;
    if (s.lang === 'sv' || s.lang === 'en') S.lang = s.lang;
    // Settings before v12.19 stored the old default ('advanced') without the player choosing it, so it is ignored once.
    if (s.sv >= 2 && (s.hintStyle === 'simple' || s.hintStyle === 'advanced')) S.hintStyle = s.hintStyle;
    if (s.inputOrder === 'digit-first' || s.inputOrder === 'cell-first') S.inputOrder = s.inputOrder;
    if (typeof s.autoPrune === 'boolean') S.autoPrune = s.autoPrune;
    if (typeof s.highlight === 'boolean') S.highlight = s.highlight;
    if (s.errMode === 'ask' || s.errMode === 'live') S.errMode = s.errMode;
    if (/^\d+x\d+$/.test(s.size || '')) S.size = s.size;
    if (['easy', 'medium', 'hard'].indexOf(s.diff) >= 0) S.diff = s.diff;
  } catch (e) {}
}
function loadSavedGame() {
  try {
    const d = JSON.parse(localStorage.getItem(GAME_KEY) || 'null');
    if (!d || d.v !== SAVE_VERSION || !validBoard(d) || !d.values) return false;
    startGame({ rows: d.rows, cols: d.cols, regions: d.regions, givens: d.givens, solution: validSolution(d) ? d.solution : null, tier: d.tier });
    S.values = copy2(d.values.map((row, r) => row.map((v, c) => (d.givens[r][c] ? d.givens[r][c] : v))));
    if (Array.isArray(d.notes) && d.notes.length === S.rows) S.notes = d.notes.map(row => row.map(a => new Set(a.filter(n => n >= 1 && n <= 9))));
    S.manualOut = new Set(d.manualOut || []);
    if (d.proven && d.proven.sig && d.proven.sig.length === S.rows * S.cols) S.proven = { key: d.proven.key, sig: Int8Array.from(d.proven.sig), mask: Uint16Array.from(d.proven.mask) };
    S.autofill = !!d.autofill; S.pencil = !!d.pencil;
    S.complete = isComplete();
    try {   // games saved by older versions have no lists: Ångra then simply starts empty
      if (Array.isArray(d.undo)) S.undo = d.undo.map(o => unpackSnap(o, S.rows, S.cols));
      if (Array.isArray(d.redo)) S.redo = d.redo.map(o => unpackSnap(o, S.rows, S.cols));
    } catch (e) { S.undo = []; S.redo = []; }
    return true;
  } catch (e) { return false; }
}
function validSolution(d) {
  return Array.isArray(d.solution) && d.solution.length === d.rows && d.solution.every(row => Array.isArray(row) && row.length === d.cols);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveNow(); });
}
