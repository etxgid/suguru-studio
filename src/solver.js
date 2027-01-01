// ===== Step-by-step solver: replays the logical solution of a puzzle one technique at a time. Never touches the game state S (only reads it). =====
const SOLVER = { open: false, src: 'puzzle', data: null, idx: 0, timer: null, summary: false, rest: false };
const SV = {
  sv: {
    title: 'Steg-för-steg-lösare', intro: 'Lösaren löser pusslet med samma tekniker som hjälpen i spelet och visar ett steg i taget. Använd <b>Nästa</b> och <b>Bakåt</b>, eller dra i reglaget. Ditt pågående spel ändras inte.',
    srcLbl: 'Utgå från:', srcPuzzle: 'Pusslets ledtrådar', srcNow: 'Mina siffror just nu', srcDraft: 'Pusslet i Skapa-läget',
    first: '⏮ Början', back: '◂ Bakåt', next: 'Nästa ▸', play: '▶ Spela', pause: '⏸ Paus', sum: 'Sammanfattning', sumHide: 'Dölj sammanfattning', stepWord: 'Steg', of: 'av',
    idea: 'Så tänker du', move: 'Så gör du', done: 'Klart! Pusslet är löst.', doneN: (n) => `Klart! Pusslet löstes i ${n} steg.`,
    stuck: (n) => `Logiken tar slut här: ${n} rutor återstår och inga av teknikerna hittar något mer.`,
    rest: 'Visa facit för resten', restHide: 'Dölj facit', restNote: 'Grå siffror är facit för rutorna som logiken inte nådde.',
    noEmpty: 'Det finns inget att lösa: alla rutor är redan ifyllda.', none: 'Pusslet har ingen lösning. Kontrollera områden och siffror.',
    badNow: 'Dina nuvarande siffror passar inte ihop med någon lösning. Välj "Pusslets ledtrådar" för att se lösningen från början.',
    multi: 'Obs: pusslet har fler än en lösning. Lösaren visar bara vad som går att dra med säkerhet.',
    sumHead: 'Sammanfattning', sumSteps: 'Antal steg', sumHard: 'Svåraste tekniken', sumGrade: 'Bedömd svårighet', sumBy: 'Steg per teknik',
    lv: { easy: 'Lätt', medium: 'Medel', hard: 'Svår' }, learn: 'Läs om tekniken ▸', startAt: 'Start',
    legend: [['focus', 'rgba(251,191,36,0.4)', 'Område'], ['look', '#f59e0b', 'Titta här'], ['cause', '#2563eb', 'Viktig'], ['blocked', '#94a3b8', 'Spärrad'], ['answer', '#22c55e', 'Svar'], ['elim', '#ef4444', 'Stryk']]
  },
  en: {
    title: 'Step-by-step solver', intro: 'The solver solves the puzzle with the same techniques as the hints in the game and shows one step at a time. Use <b>Next</b> and <b>Back</b>, or drag the slider. Your game in progress is not changed.',
    srcLbl: 'Start from:', srcPuzzle: 'The puzzle\'s clues', srcNow: 'My digits right now', srcDraft: 'The puzzle in Create mode',
    first: '⏮ Start', back: '◂ Back', next: 'Next ▸', play: '▶ Play', pause: '⏸ Pause', sum: 'Summary', sumHide: 'Hide summary', stepWord: 'Step', of: 'of',
    idea: 'Reasoning', move: 'The move', done: 'Done! The puzzle is solved.', doneN: (n) => `Done! The puzzle was solved in ${n} steps.`,
    stuck: (n) => `Logic runs out here: ${n} cells remain and none of the techniques finds anything more.`,
    rest: 'Show the answer for the rest', restHide: 'Hide the answer', restNote: 'Grey digits are the answer for the cells logic did not reach.',
    noEmpty: 'Nothing to solve: every cell is already filled.', none: 'The puzzle has no solution. Check the regions and digits.',
    badNow: 'Your current digits do not fit any solution. Choose "The puzzle\'s clues" to see the solution from the start.',
    multi: 'Note: the puzzle has more than one solution. The solver only shows what can be deduced for certain.',
    sumHead: 'Summary', sumSteps: 'Number of steps', sumHard: 'Hardest technique', sumGrade: 'Estimated difficulty', sumBy: 'Steps per technique',
    lv: { easy: 'Easy', medium: 'Medium', hard: 'Hard' }, learn: 'Learn this technique ▸', startAt: 'Start',
    legend: [['focus', 'rgba(251,191,36,0.4)', 'Region'], ['look', '#f59e0b', 'Look here'], ['cause', '#2563eb', 'Relevant'], ['blocked', '#94a3b8', 'Blocked'], ['answer', '#22c55e', 'Answer'], ['elim', '#ef4444', 'Remove']]
  }
};

// Reads the puzzle to solve. Create mode solves the drawing; play mode solves the clues, or the digits entered so far.
function solverSource() {
  if (S.mode === 'create') {
    const D = S.draft, idMap = new Map(); let n = 1;
    const regions = D.regions.map(row => row.map(id => { if (!idMap.has(id)) idMap.set(id, n++); return idMap.get(id); }));
    const sizes = {}; regions.flat().forEach(id => sizes[id] = (sizes[id] || 0) + 1);
    const givens = D.givens.map((row, r) => row.map((v, c) => (v > sizes[regions[r][c]] ? 0 : v)));
    return { rows: D.rows, cols: D.cols, regions, givens, start: givens };
  }
  const start = SOLVER.src === 'now' ? S.values.map((row, r) => row.map((v, c) => S.givens[r][c] || v)) : S.givens;
  return { rows: S.rows, cols: S.cols, regions: S.regions, givens: S.givens, start };
}

function solverCompute() {
  const src = solverSource(), m = SuguruEngine.createModel(src.regions, src.rows, src.cols);
  const vals = Int8Array.from(src.start.flat()), proven = new Uint16Array(m.n);
  const D = { src, m, states: [], steps: [], note: null, solution: null, final: null, nonEmpty: vals.some(v => v === 0) };
  const count = fastSolve(src.regions, src.start, 2, 300000, false);
  if (count === 0) { D.note = SOLVER.src === 'now' && S.mode === 'play' ? 'badNow' : 'none'; D.fail = true; return D; }
  if (count > 1) D.note = 'multi';
  const sol = fastSolve(src.regions, src.start, 1, 300000, false);
  D.solution = sol ? sol.flat() : null;
  for (let guard = 0; guard < 3000; guard++) {
    const cand = SuguruEngine.candidates(m, vals, proven);
    const ded = SuguruEngine.nextStep(m, vals, cand, -1);
    if (!ded) break;
    D.states.push({ vals: Int8Array.from(vals), proven: Uint16Array.from(proven) });
    D.steps.push(ded);
    SuguruEngine.applyStep(m, vals, proven, ded);
  }
  D.states.push({ vals: Int8Array.from(vals), proven: Uint16Array.from(proven) });
  D.left = Array.from(vals).filter(v => v === 0).length;
  return D;
}

function solverOpen() {
  if (typeof LEARN !== 'undefined' && LEARN.open) closeLearn();
  SOLVER.open = true; SOLVER.idx = 0; SOLVER.summary = false; SOLVER.rest = false;
  if (S.mode === 'create') SOLVER.src = 'puzzle';
  document.body.classList.add('solving');
  SOLVER.data = solverCompute();
  renderSolver(); paintChrome(); window.scrollTo(0, 0);
}
function solverClose() {
  if (!SOLVER.open) return;
  solverStop(); SOLVER.open = false; SOLVER.data = null; document.body.classList.remove('solving'); paintChrome();
  requestAnimationFrame(() => { fitBoard(); paint(); });
}
function solverStop() { if (SOLVER.timer) { clearInterval(SOLVER.timer); SOLVER.timer = null; } }
function solverGo(i) {
  const D = SOLVER.data; if (!D) return;
  SOLVER.idx = Math.max(0, Math.min(D.steps.length, i)); renderSolver();
}
function solverPlay() {
  if (SOLVER.timer) { solverStop(); renderSolver(); return; }
  const D = SOLVER.data; if (!D || !D.steps.length) return;
  if (SOLVER.idx >= D.steps.length) SOLVER.idx = 0;
  SOLVER.timer = setInterval(() => {
    if (SOLVER.idx >= SOLVER.data.steps.length - 1) { solverStop(); SOLVER.idx = SOLVER.data.steps.length; }
    else SOLVER.idx++;
    renderSolver();
  }, 2200);
  renderSolver();
}

function solverBoard(D, i) {
  const src = D.src, st = D.states[i], ded = D.steps[i];
  const m = D.m, vals = st.vals, cand = SuguruEngine.candidates(m, vals, st.proven);
  const e = { rows: src.rows, cols: src.cols, regions: src.regions, givens: src.givens.flat() };
  const cs = Math.max(26, Math.min(56, Math.floor((Math.min(window.innerWidth, 780) - 70) / src.cols)));
  if (!ded) {
    const mod = { m, vals, cand, ex: null };
    const lvl = { marks: {}, cands: [], strike: {}, key: {}, body: '', items: [] };
    return { frame: miniBoard(e, mod, 0, { lvl, cs }), ex: null };
  }
  const ex = SuguruEngine.explain(m, vals, cand, ded, S.lang), L = ex.levels, a = L[3], b = L[4];
  const marks = Object.assign({}, a.marks, b.marks);
  const lvl = { marks, cands: a.cands, strike: a.strike, key: a.key, body: '', items: [] };
  const frame = miniBoard(e, { m, vals, cand, ex }, 0, { lvl, cs });
  if (ded.type === 'place') {
    const cell = frame.querySelectorAll('.cell')[ded.cell];
    if (cell) { cell.querySelector('.val').textContent = ded.digit; const cw = cell.querySelector('.candidates'); if (cw) cw.remove(); }
  }
  return { frame, ex, a, b };
}

function solverTechNames(D) {
  const names = {};
  D.steps.forEach((ded, i) => {
    if (names[ded.tech]) return;
    const st = D.states[i], cand = SuguruEngine.candidates(D.m, st.vals, st.proven);
    const ex = SuguruEngine.explain(D.m, st.vals, cand, ded, S.lang);
    names[ded.tech] = ex.card ? ex.card.name : ded.tech;
  });
  return names;
}

function renderSolver() {
  const page = $('solverPage'), T = SV[S.lang], D = SOLVER.data;
  if (!SOLVER.open || !D) { page.innerHTML = ''; return; }
  page.innerHTML = '';
  const el = (tag, cls, html) => { const x = document.createElement(tag); if (cls) x.className = cls; if (html != null) x.innerHTML = html; return x; };
  page.appendChild(el('h2', '', T.title));
  page.appendChild(el('p', 'learn-intro', T.intro));
  // source choice (play mode only; Create mode solves the drawing)
  const srow = el('div', 'solver-src');
  if (S.mode === 'play') {
    const lab = el('label', '', T.srcLbl + ' '), sel = el('select');
    [['puzzle', T.srcPuzzle], ['now', T.srcNow]].forEach(([v, n]) => { const o = el('option', '', n); o.value = v; if (SOLVER.src === v) o.selected = true; sel.appendChild(o); });
    sel.onchange = () => { SOLVER.src = sel.value; solverStop(); SOLVER.idx = 0; SOLVER.summary = false; SOLVER.rest = false; SOLVER.data = solverCompute(); renderSolver(); };
    lab.appendChild(sel); srow.appendChild(lab);
  } else srow.appendChild(el('span', 'badge', T.srcDraft));
  page.appendChild(srow);
  if (D.fail) { page.appendChild(el('div', 'status err solver-note', T[D.note])); return; }
  if (!D.nonEmpty) { page.appendChild(el('div', 'status info solver-note', T.noEmpty)); return; }
  if (D.note) page.appendChild(el('div', 'status info solver-note', T[D.note]));

  const n = D.steps.length, i = Math.min(SOLVER.idx, n);
  const atEnd = i >= n, { frame, ex, a, b } = solverBoard(D, i);
  if (atEnd && SOLVER.rest && D.solution && D.left) {
    const cells = frame.querySelectorAll('.cell'), vals = D.states[i].vals;
    cells.forEach((c, k) => { if (!vals[k] && D.solution[k]) { const v = c.querySelector('.val'); v.textContent = D.solution[k]; v.classList.add('rest'); } });
  }
  const row = el('div', 'exrow'); row.appendChild(frame);
  const side = el('div', 'exside');
  const names = solverTechNames(D);
  if (!atEnd) {
    const ded = D.steps[i], card = ex && ex.card;
    side.appendChild(el('div', 'lvl-title', `${T.stepWord} ${i + 1} ${T.of} ${n}: ${card ? card.name : ded.tech}`));
    side.appendChild(el('div', 'body', `<b>${T.idea}.</b> ${ex.levels[2].body}`));
    if (a.items.length) side.appendChild(el('ul', '', a.items.map(x => `<li>${x}</li>`).join('')));
    side.appendChild(el('div', 'body solver-move', `<b>${T.move}.</b> ${b.body}`));
    const lb = el('button', 'linkbtn', T.learn); lb.onclick = () => { solverClose(); openLearn(ded.tech); }; side.appendChild(lb);
  } else {
    const msg = D.left ? T.stuck(D.left) : (n ? T.doneN(n) : T.done);
    side.appendChild(el('div', 'lvl-title', msg));
    if (D.left && D.solution) {
      const rb = el('button', '', SOLVER.rest ? T.restHide : T.rest); rb.onclick = () => { SOLVER.rest = !SOLVER.rest; renderSolver(); }; side.appendChild(rb);
      if (SOLVER.rest) side.appendChild(el('p', 'solver-restnote', T.restNote));
    }
  }
  // controls
  const btns = el('div', 'btns solver-btns');
  const mk = (txt, fn, primary, dis) => { const x = el('button', primary ? 'primary' : '', txt); x.onclick = fn; if (dis) x.disabled = true; btns.appendChild(x); return x; };
  mk(T.first, () => { solverStop(); solverGo(0); }, false, i === 0);
  mk(T.back, () => { solverStop(); solverGo(i - 1); }, false, i === 0);
  mk(T.next, () => { solverStop(); solverGo(i + 1); }, true, atEnd);
  mk(SOLVER.timer ? T.pause : T.play, solverPlay, false, !n);
  const ctl = el('div', 'solver-ctl'); ctl.appendChild(btns);
  const rg = el('input', 'solver-range'); rg.type = 'range'; rg.min = 0; rg.max = n; rg.value = i; rg.setAttribute('aria-label', T.stepWord);
  rg.oninput = () => { solverStop(); SOLVER.idx = +rg.value; renderSolver(); rg.focus(); };
  ctl.appendChild(rg);
  const sb = el('button', 'linkbtn', SOLVER.summary ? T.sumHide : T.sum); sb.onclick = () => { SOLVER.summary = !SOLVER.summary; renderSolver(); }; ctl.appendChild(sb);
  side.insertBefore(ctl, side.firstChild);   // controls first, so they stay put while the text length changes
  row.appendChild(side); page.appendChild(row);
  const lg = el('div', 'legend', T.legend.map(([, col, name]) => `<span><i style="background:${col}"></i>${name}</span>`).join('')); page.appendChild(lg);
  if (SOLVER.summary) {
    const cnt = {}; D.steps.forEach(d => { cnt[d.tech] = (cnt[d.tech] || 0) + 1; });
    const elim = cnt.neighbour_elim || 0, sub = D.steps.filter(d => SuguruEngine.isSubset(d.tech)).length;
    const hardest = D.steps.reduce((h, d) => SuguruEngine.techLevel(d.tech) > SuguruEngine.techLevel(h) ? d.tech : h, D.steps[0] ? D.steps[0].tech : null);
    const box = el('div', 'solver-sum');
    box.appendChild(el('h3', '', T.sumHead));
    let h = `<p>${T.sumSteps}: <b>${n}</b>` + (D.left ? ` · ${T.stuck(D.left)}` : '') + '</p>';
    if (hardest) h += `<p>${T.sumHard}: <b>${names[hardest]}</b> · ${T.sumGrade}: <b>${T.lv[SuguruEngine.tierOf(elim, sub)]}</b></p>`;
    h += `<p>${T.sumBy}:</p><ul>` + ['naked_single', 'hidden_single', 'neighbour_elim', 'naked_pair', 'hidden_pair', 'naked_triple', 'hidden_triple'].filter(t => cnt[t]).map(t => `<li>${names[t]}: <b>${cnt[t]}</b></li>`).join('') + '</ul>';
    box.appendChild(el('div', '', h)); page.appendChild(box);
  }
}
document.addEventListener('keydown', (e) => {
  if (!SOLVER.open || !SOLVER.data || e.target.tagName === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'ArrowRight') { solverStop(); solverGo(SOLVER.idx + 1); e.preventDefault(); }
  else if (e.key === 'ArrowLeft') { solverStop(); solverGo(SOLVER.idx - 1); e.preventDefault(); }
});
