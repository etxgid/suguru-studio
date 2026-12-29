// ===== Board, controls and input. The grid is built once per board; paint() only updates what changed. =====
const $ = (id) => document.getElementById(id);
let CELLS = [];
let toastTimer = null, refuseIdx = -1, refuseTimer = null;

// ---------- sizing ----------
function fitBoard() {
  const B = board();
  const pa = document.querySelector('.play-area');
  const cap = B.cols >= 10 ? 46 : 52;
  let cs = cap;
  if (pa && pa.clientWidth) {
    const gutter = window.innerWidth <= 640 ? 18 : 22;
    cs = Math.min(cap, Math.floor((pa.clientWidth - gutter - 8 - 4) / B.cols));
  }
  const byHeight = Math.floor((window.innerHeight - 330) / B.rows);
  if (byHeight >= 34) cs = Math.min(cs, byHeight);
  cs = Math.max(24, cs);
  $('gridFrame').style.setProperty('--cs', cs + 'px');
  $('gridFrame').style.setProperty('--cols', B.cols);
}
let lastWidth = window.innerWidth, resizeTimer = null;
window.addEventListener('resize', () => {
  if (window.innerWidth === lastWidth) return; // the phone address bar only changes the height
  lastWidth = window.innerWidth;
  clearTimeout(resizeTimer); resizeTimer = setTimeout(fitBoard, 100);
});

// ---------- build ----------
function regionColor(B, id) { return id === 0 ? '#f1f5f9' : PALETTE[B.colors.has(id) ? B.colors.get(id) : id % PALETTE.length]; }
// Create mode: after a change only colours and borders are updated (the grid is not rebuilt, so the page never jumps)
function restyleDraft() {
  const B = S.draft; deriveRegions(B);
  for (let r = 0; r < B.rows; r++) for (let c = 0; c < B.cols; c++) {
    const el = CELLS[r * B.cols + c], id = B.regions[r][c]; if (!el) continue;
    el.style.backgroundColor = regionColor(B, id);
    let b = '';
    if (id === S.activeRegion) b += ' draw-act';
    if (r > 0 && B.regions[r - 1][c] !== id) b += ' b-top';
    if (r < B.rows - 1 && B.regions[r + 1][c] !== id) b += ' b-bottom';
    if (c > 0 && B.regions[r][c - 1] !== id) b += ' b-left';
    if (c < B.cols - 1 && B.regions[r][c + 1] !== id) b += ' b-right';
    el._b = b;
  }
}
// Facts about the drawing: free squares, size of each area, whether each is in one piece
function draftInfo() {
  const D = S.draft, sizes = new Map(), seen = new Set(), pieces = new Map(); let free = 0;
  for (let r = 0; r < D.rows; r++) for (let c = 0; c < D.cols; c++) {
    const id = D.regions[r][c]; if (id === 0) { free++; continue; }
    sizes.set(id, (sizes.get(id) || 0) + 1);
    const k = r * D.cols + c; if (seen.has(k)) continue;
    pieces.set(id, (pieces.get(id) || 0) + 1);
    const st = [[r, c]]; seen.add(k);
    while (st.length) { const [a, b] = st.pop(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dr, dc]) => {
      const x = a + dr, y = b + dc, kk = x * D.cols + y;
      if (x >= 0 && y >= 0 && x < D.rows && y < D.cols && D.regions[x][y] === id && !seen.has(kk)) { seen.add(kk); st.push([x, y]); } }); }
  }
  const ids = [...sizes.keys()].sort((a, b) => a - b);
  const bad = ids.find(id => sizes.get(id) > 9 || pieces.get(id) > 1);
  return { free, sizes, pieces, ids, bad, areas: ids.length };
}
function drawUndo() {
  if (S.mode !== 'create' || !S.draftUndo || !S.draftUndo.length) return;
  S.draft.regions = S.draftUndo.pop(); restyleDraft(); createStatus(); paint();
}
function createStatus() {
  const I = draftInfo(), a = S.activeRegion, n = I.sizes.get(a) || 0, rank = I.ids.indexOf(a) + 1 || I.areas + 1;
  if (!n) { say('drawEmpty', [rank, I.areas, I.free]); return; }
  if (n > 9) say('drawBig', [rank, n], 'err');
  else if (I.pieces.get(a) > 1) say('drawSplit', [rank], 'err');
  else say('drawDone', [rank, n, I.areas, I.free], 'ok');
}
function buildGrid() {
  const B = board(), g = $('grid');
  g.innerHTML = ''; CELLS = [];
  const frame = $('gridFrame');
  frame.querySelectorAll('.coord').forEach(e => e.remove());
  fitBoard();
  for (let r = 0; r < B.rows; r++) for (let c = 0; c < B.cols; c++) {
    const el = document.createElement('div');
    el.dataset.r = r; el.dataset.c = c;
    const id = B.regions[r][c];
    el.style.backgroundColor = regionColor(B, id);
    let b = '';
    if (B === S.draft && id === S.activeRegion) b += ' draw-act';
    if (r > 0 && B.regions[r - 1][c] !== id) b += ' b-top';
    if (r < B.rows - 1 && B.regions[r + 1][c] !== id) b += ' b-bottom';
    if (c > 0 && B.regions[r][c - 1] !== id) b += ' b-left';
    if (c < B.cols - 1 && B.regions[r][c + 1] !== id) b += ' b-right';
    el._b = b; el._cls = null; el._cand = null; el._val = null;
    const v = document.createElement('span'); v.className = 'val'; el.appendChild(v);
    const cw = document.createElement('div'); cw.className = 'candidates'; cw.style.display = 'none';
    for (let n = 1; n <= 9; n++) { const s = document.createElement('span'); s.dataset.n = n; cw.appendChild(s); }
    el.appendChild(cw);
    g.appendChild(el); CELLS.push(el);
  }
  for (let c = 0; c < B.cols; c++) {
    const e = document.createElement('div'); e.className = 'coord'; e.textContent = c + 1; e.dataset.col = c;
    e.style.top = '0px'; e.style.left = `calc(var(--g) + 4px + ${c} * var(--cs) + var(--cs) / 2 - var(--gs) / 2)`; frame.appendChild(e);
  }
  for (let r = 0; r < B.rows; r++) {
    const e = document.createElement('div'); e.className = 'coord'; e.textContent = r + 1; e.dataset.row = r;
    e.style.left = '0px'; e.style.top = `calc(var(--g) + 4px + ${r} * var(--cs) + var(--cs) / 2 - var(--gs) / 2)`; frame.appendChild(e);
  }
}
function buildNumpad() {
  const pad = $('numpad'); pad.innerHTML = '';
  const max = S.mode === 'play' ? maxDigit(S) : 9;
  for (let n = 1; n <= max; n++) {
    const b = document.createElement('button'); b.textContent = n; b.dataset.n = n;
    b.onclick = (e) => digitPress(n, e.shiftKey);
    pad.appendChild(b);
  }
  const x = document.createElement('button'); x.textContent = '⌫'; x.dataset.n = 0; x.title = t('clearTip');
  x.onclick = () => digitPress(0);
  pad.appendChild(x);
}

// ---------- tutor overlay computed from the open hint ----------
function tutorOverlay() {
  const ov = { cls: new Map(), shadow: new Map(), cands: new Map(), hotR: new Set(), hotC: new Set(), lvl: null };
  if (!S.tutor || S.mode !== 'play') return ov;
  const lvl = S.tutor.ex.levels[S.tutor.level - 1], mk = lvl.marks;
  ov.lvl = lvl;
  const add = (i, c) => { ov.cls.set(i, (ov.cls.get(i) || '') + ' ' + c); };
  const used = new Set();
  ['answer', 'elim', 'blocked', 'focus'].forEach(k => (mk[k] || []).forEach(i => { if (!used.has('to' + i)) { used.add('to' + i); add(i, 'to-' + k); } }));
  ['look', 'cause', 'ring'].forEach(k => (mk[k] || []).forEach(i => { if (!used.has('ol' + i)) { used.add('ol' + i); add(i, 'ol-' + k); } }));
  const cols = S.cols, rows = S.rows, fset = new Set(mk.focus || []);
  fset.forEach(i => {
    const r = (i / cols) | 0, c = i % cols, sh = [];
    const out = (rr, cc) => rr < 0 || cc < 0 || rr >= rows || cc >= cols || !fset.has(rr * cols + cc);
    if (out(r - 1, c)) sh.push('inset 0 4px 0 0 #d97706');
    if (out(r + 1, c)) sh.push('inset 0 -4px 0 0 #d97706');
    if (out(r, c - 1)) sh.push('inset 4px 0 0 0 #d97706');
    if (out(r, c + 1)) sh.push('inset -4px 0 0 0 #d97706');
    if (sh.length) ov.shadow.set(i, sh.join(','));
  });
  ['look', 'answer', 'elim'].forEach(k => (mk[k] || []).forEach(i => { ov.hotR.add((i / cols) | 0); ov.hotC.add(i % cols); }));
  if (lvl.cands.length) {
    const { m, vals, cand } = tutorSnapshot();
    lvl.cands.forEach(i => {
      if (vals[i] !== 0) return;
      const size = m.size[m.regionOf[i]], arr = [];
      for (let n = 1; n <= 9; n++) {
        const keep = n <= size && (cand[i] & (1 << (n - 1)));
        const struck = (lvl.strike[i] || []).indexOf(n) >= 0, isKey = (lvl.key[i] || []).indexOf(n) >= 0;
        arr.push(struck ? ['ts', n] : keep ? [isKey ? 'tk tk-key' : 'tk', n] : ['', '']);
      }
      ov.cands.set(i, arr);
    });
  }
  return ov;
}

// ---------- paint ----------
function paint() {
  $('grid').classList.toggle('creating', S.mode === 'create');
  const B = board();
  if (S.mistakes && S.mistakes.sig !== valsKey()) S.mistakes = null;
  if (S.tutor && S.tutor.sig !== valsKey()) { S.tutor = null; S.tutorMsg = 'stale'; }
  if (S.mode === 'play' && S.errMode === 'live') {
    const m = findMistakes();
    S.mistakes = m.idx.length ? { sig: valsKey(), idx: m.idx, partners: [...m.partners].filter(j => m.idx.indexOf(j) < 0) } : null;
  }
  const ov = tutorOverlay();
  const play = S.mode === 'play';
  const hl = play && S.highlight;
  const matchVal = play ? (S.inputOrder === 'digit-first' ? (S.activeDigit || 0) : (S.selected ? S.values[S.selected.r][S.selected.c] : 0)) : 0;
  const sel = S.selected, selReg = sel ? B.regions[sel.r][sel.c] : null;
  const errSet = new Set(S.mistakes ? S.mistakes.idx : []), partSet = new Set(S.mistakes ? S.mistakes.partners : []);
  for (let r = 0; r < B.rows; r++) for (let c = 0; c < B.cols; c++) {
    const i = r * B.cols + c, el = CELLS[i];
    if (!el) continue;
    const val = play ? S.values[r][c] : B.givens[r][c];
    let cls = 'cell' + el._b;
    if (B.givens[r][c] !== 0) cls += ' given';
    if (play && S.hintCell && S.hintCell.r === r && S.hintCell.c === c) cls += ' hint-flash';
    const isSel = sel && sel.r === r && sel.c === c;
    if (isSel) cls += ' selected';
    else if (hl) {
      if (matchVal !== 0 && val === matchVal) cls += ' hl-match';
      else if (sel && (B.regions[r][c] === selReg || (Math.abs(r - sel.r) <= 1 && Math.abs(c - sel.c) <= 1))) cls += ' hl-peer';
    }
    if (errSet.has(i)) cls += ' error';
    if (partSet.has(i)) cls += ' error-partner';
    if (i === refuseIdx) cls += ' refuse';
    if (ov.cls.has(i)) cls += ov.cls.get(i);
    if (cls !== el._cls) { el.className = cls; el._cls = cls; }
    const sh = ov.shadow.get(i) || '';
    if (el.style.boxShadow !== sh) el.style.boxShadow = sh;
    // value
    const vEl = el.firstChild, vt = val ? String(val) : '';
    if (el._val !== vt) { vEl.textContent = vt; el._val = vt; }
    // candidates
    const cw = el.lastChild, tc = ov.cands.get(i);
    let sig = '';
    if (!val && tc) sig = 'T' + tc.map(x => x[0] + x[1]).join('|');
    else if (!val && play && S.notes[r][c].size) sig = 'N' + [...S.notes[r][c]].sort().join('') + (hl && matchVal ? 'm' + matchVal : '');
    if (el._cand !== sig) {
      el._cand = sig;
      if (!sig) { cw.style.display = 'none'; }
      else {
        cw.style.display = ''; cw.className = 'candidates' + (tc ? ' tut' : '');
        for (let n = 1; n <= 9; n++) {
          const s = cw.children[n - 1];
          if (tc) { s.textContent = tc[n - 1][1]; s.className = tc[n - 1][0]; s.title = ''; }
          else if (S.notes[r][c].has(n)) { s.textContent = n; s.className = (hl && matchVal && n === matchVal) ? 'cand-match' : ''; s.title = t('candTip'); }
          else { s.textContent = ''; s.className = ''; s.title = ''; }
        }
      }
    }
  }
  document.querySelectorAll('.coord').forEach(e => {
    const hot = e.dataset.col !== undefined ? ov.hotC.has(+e.dataset.col) : ov.hotR.has(+e.dataset.row);
    e.classList.toggle('hot', hot);
  });
  paintChrome();
  paintTutorPanel(ov);
}

function paintChrome() {
  const play = S.mode === 'play';
  const lrn = typeof LEARN !== 'undefined' && LEARN.open;
  const slv = typeof SOLVER !== 'undefined' && SOLVER.open;
  $('tabPlay').classList.toggle('active-tab', play && !lrn && !slv); $('tabCreate').classList.toggle('active-tab', !play && !lrn && !slv); $('tabLearn').classList.toggle('active-tab', !!lrn); $('tabSolve').classList.toggle('active-tab', !!slv);
  $('playToolbar').style.display = play ? '' : 'none'; $('quickRow').style.display = play ? '' : 'none'; $('createToolbar').style.display = play ? 'none' : '';
  $('btnDrawUndo').disabled = !(S.draftUndo && S.draftUndo.length); $('btnUndo').disabled = !S.undo.length; $('btnRedo').disabled = !S.redo.length;
  const af = $('btnAutoFill'); af.textContent = t(S.autofill ? 'autofillOn' : 'autofillOff'); af.classList.toggle('autofill-active', S.autofill);
  const pm = $('btnPencilMode'); pm.textContent = t(S.pencil ? 'pencilOn' : 'pencilOff'); pm.classList.toggle('pencil-active', S.pencil);
  $('btnHint').classList.toggle('hint-active', !!(S.tutor || S.tutorMsg));
  $('btnHint').disabled = S.busy; $('btnNew').disabled = S.busy;
  $('playSizeSelect').value = S.size; $('playDiffSelect').value = S.diff; $('inputOrderSelect').value = S.inputOrder;
  $('autoHighlight').checked = S.highlight; $('errModeSelect').value = S.errMode;
  const cb = $('autoPrune'), label = cb.closest('label');
  cb.checked = S.autoPrune; cb.disabled = false; label.title = t(S.autofill ? 'pruneAf' : 'pruneTip');
  const B = board();
  $('inRows').value = B.rows; $('inCols').value = B.cols;
  const key = play ? (S.inputOrder === 'digit-first' ? 'instrDigit' : 'instrCell') : 'instrCreate';
  const html = t(key).replace(/1–N/g, '1–' + (play ? maxDigit(S) : 9));
  if ($('modeInstructions').innerHTML !== html) { $('modeInstructions').innerHTML = html; $('modeHelp').innerHTML = html; }
  $('modeInstructions').style.display = play ? 'none' : '';
  // digits already used in the selected square's area (its region and the 8 touching squares): dimmed, still pressable
  const used = new Set();
  if (play && S.selected) {
    const B2 = board(), sr = S.selected.r, sc = S.selected.c, reg = B2.regions[sr][sc];
    for (let r = 0; r < B2.rows; r++) for (let c = 0; c < B2.cols; c++) {
      if (r === sr && c === sc) continue;
      if (B2.regions[r][c] === reg || (Math.abs(r - sr) <= 1 && Math.abs(c - sc) <= 1)) { const v = S.values[r][c]; if (v) used.add(v); }
    }
  }
  $('numpad').querySelectorAll('button').forEach(b => {
    const n = +b.dataset.n;
    b.classList.toggle('pencil-num', play && S.pencil && n !== 0);
    b.classList.toggle('digit-selected', play && S.inputOrder === 'digit-first' && S.activeDigit === n);
    if (n === 0) b.title = t('clearTip');
    b.classList.toggle('used', play && n !== 0 && used.has(n));
  });
  // status line
  const st = $('status'); st.style.minHeight = S.mode === 'create' ? '3.4em' : '';
  const msg = t(S.status.key, ...S.status.args);
  if (st.textContent !== msg) st.textContent = msg;
  const wantCls = 'status ' + S.status.type;
  if (!S.status.fresh && st.className.indexOf(wantCls) !== 0) st.className = wantCls;
  if (S.status.fresh) {
    S.status.fresh = false;
    const isCheck = S.status.key === 'noMistakes' || S.status.key === 'mistakes', isWin = S.status.key === 'win';
    st.className = wantCls;
    if (isCheck || isWin) {
      void st.offsetWidth; st.classList.add('flash'); if (isWin) st.classList.add('win');
      st.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      if (isWin) { const g = $('grid'); g.classList.remove('win-flash'); void g.offsetWidth; g.classList.add('win-flash'); setTimeout(() => g.classList.remove('win-flash'), 4000); }
    }
  }
}

// ---------- messages ----------
function toast(key, args) {
  const el = $('toast');
  el.textContent = t(key, ...(args || [])); el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}
function refuse(r, c, num, size) {
  toast('refuse', [r + 1, c + 1, num, size]);
  refuseIdx = r * S.cols + c; paint();
  clearTimeout(refuseTimer); refuseTimer = setTimeout(() => { refuseIdx = -1; paint(); }, 900);
}
function sayNow(key, args, type) { say(key, args, type); S.status.fresh = true; paint(); }

// ---------- input ----------
function digitPress(num, force) {
  if (S.mode === 'create') {
    const D = S.draft; if (!S.selected) S.selected = { r: 0, c: 0 };
    D.givens[S.selected.r][S.selected.c] = num; paint(); return;
  }
  if (S.inputOrder === 'digit-first') {
    S.selected = null;
    if (S.activeDigit === num) { S.activeDigit = null; say('digitCleared'); }
    else { S.activeDigit = num; say(num === 0 ? 'eraserSel' : 'digitSel', num === 0 ? [] : [num, S.pencil || force]); }
    paint(); return;
  }
  if (!S.selected) { say('selectCellFirst'); paint(); return; }
  applyValue(S.selected.r, S.selected.c, num, force);
}
function cellPress(r, c, shift, spanN) {
  if (S.mode === 'create') {
    S.selected = { r, c }; S.dragging = true;
    const id = S.draft.regions[r][c];
    (S.draftUndo = S.draftUndo || []).push(copy2(S.draft.regions)); if (S.draftUndo.length > 100) S.draftUndo.shift();
    if (id === 0) { S.stroke = 'paint'; S.draft.regions[r][c] = S.activeRegion; }
    else if (id === S.activeRegion) { S.stroke = 'erase'; S.draft.regions[r][c] = 0; }
    else { S.activeRegion = id; S.stroke = 'paint'; }
    restyleDraft(); paint(); createStatus(); paint(); return;
  }
  if (S.inputOrder === 'digit-first') {
    S.selected = null;
    if (S.activeDigit === null) { say('digitFirstPick'); paint(); return; }
    applyValue(r, c, S.activeDigit, shift); return;
  }
  const same = S.selected && S.selected.r === r && S.selected.c === c;
  // a tap on a small candidate removes it, but only in an already selected cell (so a tap never removes one by accident)
  if (same && spanN && S.notes[r][c].has(spanN) && !S.tutor) { toggleNote(r, c, spanN); return; }
  S.selected = same ? null : { r, c };
  paint();
}
function wireInput() {
  const g = $('grid');
  // Mouse/pen act on press. A finger acts only on a short tap that did not move, so a swipe to scroll the page
  // (or a touch that the browser turns into a scroll) never places a digit by accident.
  let tap = null;
  g.addEventListener('pointerdown', (e) => {
    const el = e.target.closest('.cell'); if (!el) return;
    const sp = e.target.closest('.candidates span');
    const args = [+el.dataset.r, +el.dataset.c, e.shiftKey, sp ? +sp.dataset.n : 0];
    if (e.pointerType === 'touch' && S.mode !== 'create') { tap = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId, args }; return; }
    if (e.pointerType === 'touch') e.preventDefault();
    cellPress(...args);
  });
  g.addEventListener('pointermove', (e) => {
    if (tap && e.pointerId === tap.id && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 10) tap = null;
  });
  g.addEventListener('pointerup', (e) => {
    const t = tap; tap = null;
    if (t && e.pointerId === t.id && Date.now() - t.t < 600 && Math.hypot(e.clientX - t.x, e.clientY - t.y) <= 10) cellPress(...t.args);
  });
  g.addEventListener('pointercancel', () => { tap = null; });
  window.addEventListener('pointermove', (e) => {
    if (!S.dragging || S.mode !== 'create') return;
    const target = document.elementFromPoint(e.clientX, e.clientY), el = target ? target.closest('.cell') : null;
    if (!el) return;
    const r = +el.dataset.r, c = +el.dataset.c;
    const D = S.draft, id = D.regions[r][c];
    if (S.stroke === 'paint' && id === 0) D.regions[r][c] = S.activeRegion;
    else if (S.stroke === 'erase' && id === S.activeRegion) D.regions[r][c] = 0;
    else return;
    S.selected = { r, c }; restyleDraft(); paint();
  });
  const up = () => { if (S.dragging && S.mode === 'create') { S.dragging = false; createStatus(); paint(); } S.dragging = false; };
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);

  window.addEventListener('keydown', (e) => {
    if (document.body.classList.contains('learning') || document.body.classList.contains('solving')) return;   // the game must not react while a study page is open
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'SELECT') return;
    const k = e.key;
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (S.mode === 'play' && k.toLowerCase() === 'p') { e.preventDefault(); togglePencil(); return; }
    if (k === 'Escape') { S.selected = null; if (S.inputOrder === 'digit-first') S.activeDigit = null; paint(); return; }
    let digit = -1;
    if (e.code && /^Digit[1-9]$/.test(e.code)) digit = +e.code.slice(5); else if (k >= '1' && k <= '9' && k.length === 1) digit = +k;
    if (digit > 0) { e.preventDefault(); digitPress(digit, e.shiftKey); return; }
    if (k === 'Backspace' || k === 'Delete' || k === '0') { digitPress(0); return; }
    if (k.indexOf('Arrow') === 0) {
      e.preventDefault();
      const B = board();
      if (!S.selected) { S.selected = { r: 0, c: 0 }; paint(); return; }
      if (k === 'ArrowUp' && S.selected.r > 0) S.selected.r--;
      if (k === 'ArrowDown' && S.selected.r < B.rows - 1) S.selected.r++;
      if (k === 'ArrowLeft' && S.selected.c > 0) S.selected.c--;
      if (k === 'ArrowRight' && S.selected.c < B.cols - 1) S.selected.c++;
      paint();
    }
  });
}

// ---------- toggles and commands ----------
function togglePencil() { S.pencil = !S.pencil; say(S.pencil ? 'pencilMsgOn' : 'pencilMsgOff'); paint(); scheduleSave(); }
function toggleAutofill() {
  edit(() => {
    S.autofill = !S.autofill; S.manualOut.clear();
    if (!S.autofill) S.notes = grid2(S.rows, S.cols, () => new Set());
    say(S.autofill ? 'afOn' : 'afOff');
  });
}
function changeInputOrder(v) {
  S.inputOrder = v;
  if (v === 'digit-first') { S.selected = null; if (S.activeDigit === null) S.activeDigit = 1; say('digitFirstOn', [S.activeDigit]); }
  else { S.activeDigit = null; say('cellFirstOn'); }
  paint(); scheduleSave();
}

// Mark wrong entries and say why (rule broken, against which cell). Marks stay until the board changes.
function findMistakes() {
  const judge = uniqueVerified();
  const idx = [], partners = new Set(), parts = [];
  const cn = (i) => t('row') + ' ' + (((i / S.cols) | 0) + 1) + ', ' + t('col') + ' ' + (i % S.cols + 1);
  for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) {
    const v = S.values[r][c];
    if (v === 0 || S.givens[r][c] !== 0) continue;
    const bad = !isValid(S, S.values, r, c, v) || (judge && S.solution[r][c] !== v);
    if (!bad) continue;
    const i = r * S.cols + c; idx.push(i);
    let why = null;
    for (let rr = 0; rr < S.rows && !why; rr++) for (let cc = 0; cc < S.cols && !why; cc++) {
      if ((rr === r && cc === c) || S.values[rr][cc] !== v) continue;
      const j = rr * S.cols + cc;
      if (S.regions[rr][cc] === S.regions[r][c]) why = t('sameRegion', cn(j));
      else if (Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1) why = t('sameTouch', cn(j));
      if (why) partners.add(j);
    }
    parts.push(cn(i) + ' (' + v + '): ' + (why || t('notSolution')));
  }
  return { idx, partners, parts };
}
function checkMistakes() {
  const { idx, partners, parts } = findMistakes();
  if (!idx.length) { S.mistakes = null; sayNow('noMistakes', [], 'ok'); return; }
  const shown = parts.slice(0, 3).join('; ') + (parts.length > 3 ? ' …' : '');
  S.mistakes = { sig: valsKey(), idx, partners: [...partners].filter(j => idx.indexOf(j) < 0) };
  sayNow('mistakes', [idx.length, shown], 'err');
}

// ---------- new puzzle (generated off the click so the button feels responsive) ----------
function newPuzzle(size, diff) {
  if (S.busy) return;
  size = size || S.size; diff = diff || S.diff;
  const started = S.regions.length && S.values.some((row, r) => row.some((v, c) => v !== S.givens[r][c]));
  if (started && !S.complete && typeof window.confirm === 'function' && !window.confirm(t('confirmNew'))) { paint(); return; }
  S.size = size; S.diff = diff;
  const [r, c] = size.split('x').map(Number);
  S.busy = true; S.tutor = null; S.tutorMsg = null; sayNow('creating');
  $('grid').classList.add('busy');
  setTimeout(() => {
    let p = null;
    try { p = makePuzzle(r, c, diff); } catch (e) { p = null; }
    S.busy = false; $('grid').classList.remove('busy');
    if (!p) { sayNow('genFail', [], 'err'); return; }
    startGame(p);
    const clues = p.givens.flat().filter(v => v).length;
    say('newInfo', [r, c, TIER_NAMES[S.lang][p.tier], t('tech' + p.tier[0].toUpperCase() + p.tier.slice(1)), clues, p.exact]);
    S.status.tierKey = p.tier;
    commit();
  }, 30);
}

// ---------- create mode (works on its own draft; the game in progress is untouched) ----------
function enterCreate() {
  if (S.mode === 'create') return;
  S.tutor = null; S.tutorMsg = null;
  S.mode = 'create'; S.selected = null;
  blankDraft(S.rows, S.cols);
}
function blankDraft(r, c) {
  S.draftUndo = [];
  S.draft = { rows: r, cols: c, regions: grid2(r, c, () => 0), givens: grid2(r, c, () => 0), values: null, sizes: new Map(), colors: new Map() };
  deriveRegions(S.draft); S.activeRegion = 1; S.selected = null;
  buildGrid(); buildNumpad(); say('blank', [r, c]); paint();
}
function backToPlay() {
  if (S.mode === 'play') return;
  S.mode = 'play'; S.selected = null; S.dragging = false;
  buildGrid(); buildNumpad(); say('ready'); commit();
}
function playCustom() {
  const I = draftInfo();
  if (I.free) { sayNow('drawFree', [I.free], 'err'); return; }
  if (I.bad) { S.activeRegion = I.bad; restyleDraft(); paint(); createStatus(); S.status.fresh = true; paint(); return; }
  const D = S.draft, idMap = new Map(); let n = 1;
  const regs = D.regions.map(row => row.map(id => { if (!idMap.has(id)) idMap.set(id, n++); return idMap.get(id); }));
  const sizes = {}; regs.flat().forEach(id => sizes[id] = (sizes[id] || 0) + 1);
  const givens = D.givens.map((row, r) => row.map((v, c) => (v > sizes[regs[r][c]] ? 0 : v)));
  const solution = fastSolve(regs, givens, 1, 80000, false);
  startGame({ rows: D.rows, cols: D.cols, regions: regs, givens, solution, tier: 'custom' });
  say(solution ? 'customOk' : 'customUnverified', [], solution ? 'ok' : 'info');
  commit();
}
