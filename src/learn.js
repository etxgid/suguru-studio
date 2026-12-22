// ===== Technique page: teaches each technique the solver knows, with real examples. Never touches the game state S. =====
const LEARN = { open: false, lvl: {} };
const LT = {
  sv: {
    title: 'Tekniker', back: '◂ Tillbaka', next: 'Nästa ▸', again: '↺ Från början', step: 'Steg',
    intro: 'Här är teknikerna som hjälpen i spelet använder, från lättast till svårast. Varje teknik har en kort förklaring och riktiga exempel ur pussel som spelet har skapat. Tryck på <b>Nästa</b> under ett exempel för att följa resonemanget steg för steg. Ditt pågående spel finns kvar när du går tillbaka.',
    ex: 'Exempel', size: 'rutnät', when: 'När den används', spot: 'Så känner du igen den', why: 'Varför den fungerar',
    noex: 'Inget exempel just nu.', tryit: 'Öva i spelet', tryTip: 'Tryck på Hint när du kör fast. Hjälpen nämner tekniken vid namn.',
    lv: { easy: 'Lätt', medium: 'Medel', hard: 'Svår' },
    notes: 'Små siffror är kandidater: siffror som ännu kan stå i rutan. Röda överstrukna siffror kan strykas. Gröna siffror är svaret.',
    lg: [['focus', 'rgba(251,191,36,0.4)', 'Område'], ['look', '#f59e0b', 'Titta här'], ['cause', '#2563eb', 'Relevant'], ['blocked', '#94a3b8', 'Blockerad'], ['answer', '#22c55e', 'Svar'], ['elim', '#ef4444', 'Stryk']],
    learnMore: 'Läs om tekniken ▸'
  },
  en: {
    title: 'Techniques', back: '◂ Back', next: 'Next ▸', again: '↺ From the start', step: 'Step',
    intro: 'These are the techniques the game\'s hints use, from easiest to hardest. Each has a short explanation and real examples from puzzles the game made. Press <b>Next</b> under an example to follow the reasoning step by step. Your game in progress is still there when you go back.',
    ex: 'Example', size: 'grid', when: 'When to use it', spot: 'How to spot it', why: 'Why it works',
    noex: 'No example right now.', tryit: 'Practise in the game', tryTip: 'Press Hint when you get stuck. The hint names the technique.',
    lv: { easy: 'Easy', medium: 'Medium', hard: 'Hard' },
    notes: 'Small digits are candidates: digits that can still go in the cell. Red struck-through digits can be removed. Green digits are the answer.',
    lg: [['focus', 'rgba(251,191,36,0.4)', 'Region'], ['look', '#f59e0b', 'Look here'], ['cause', '#2563eb', 'Relevant'], ['blocked', '#94a3b8', 'Blocked'], ['answer', '#22c55e', 'Answer'], ['elim', '#ef4444', 'Remove']],
    learnMore: 'Learn this technique ▸'
  }
};
const LEARN_TECHS = [['naked_single', 'easy'], ['hidden_single', 'easy'], ['neighbour_elim', 'medium'], ['naked_pair', 'hard'], ['hidden_pair', 'hard'], ['naked_triple', 'hard'], ['hidden_triple', 'hard']];

function exampleModel(e) {
  const m = SuguruEngine.createModel(e.regions, e.rows, e.cols);
  const vals = Int8Array.from(e.vals), proven = new Uint16Array(m.n);
  e.proven.forEach(([i, v]) => { proven[i] = v; });
  const cand = SuguruEngine.candidates(m, vals, proven);
  return { m, vals, cand, ex: SuguruEngine.explain(m, vals, cand, e.ded, S.lang) };
}

// One board with the marks of explanation level `li` (0-based), drawn with the same classes as the game board.
function miniBoard(e, mod, li, opts) {
  opts = opts || {};
  const { m, vals, cand, ex } = mod, lvl = opts.lvl || ex.levels[li], mk = lvl.marks;
  const B = { rows: e.rows, cols: e.cols, regions: e.regions }; deriveRegions(B);
  const cs = opts.cs || Math.max(30, Math.min(48, Math.floor(((Math.min(window.innerWidth, 700)) - 90) / e.cols)));
  const frame = document.createElement('div'); frame.className = 'mframe'; frame.style.setProperty('--cs', cs + 'px');
  const grid = document.createElement('div'); grid.className = 'grid'; grid.style.setProperty('--cols', e.cols);
  const cls = new Map(), fset = new Set(mk.focus || []);
  const add = (i, c) => cls.set(i, (cls.get(i) || '') + ' ' + c);
  ['answer', 'elim', 'blocked', 'focus'].forEach(k => (mk[k] || []).forEach(i => add(i, 'to-' + k)));
  ['look', 'cause', 'ring'].forEach(k => (mk[k] || []).forEach(i => add(i, 'ol-' + k)));
  const hotR = new Set(), hotC = new Set();
  ['look', 'answer', 'elim'].forEach(k => (mk[k] || []).forEach(i => { hotR.add((i / e.cols) | 0); hotC.add(i % e.cols); }));
  for (let r = 0; r < e.rows; r++) for (let c = 0; c < e.cols; c++) {
    const i = r * e.cols + c, id = e.regions[r][c], el = document.createElement('div');
    let b = '';
    if (r > 0 && e.regions[r - 1][c] !== id) b += ' b-top';
    if (r < e.rows - 1 && e.regions[r + 1][c] !== id) b += ' b-bottom';
    if (c > 0 && e.regions[r][c - 1] !== id) b += ' b-left';
    if (c < e.cols - 1 && e.regions[r][c + 1] !== id) b += ' b-right';
    el.className = 'cell' + b + ((e.givens ? e.givens[i] : vals[i]) ? ' given' : '') + (cls.get(i) || '');
    el.style.backgroundColor = PALETTE[B.colors.get(id)];
    if (fset.has(i)) {
      const sh = [], out = (rr, cc) => rr < 0 || cc < 0 || rr >= e.rows || cc >= e.cols || !fset.has(rr * e.cols + cc);
      if (out(r - 1, c)) sh.push('inset 0 4px 0 0 #d97706'); if (out(r + 1, c)) sh.push('inset 0 -4px 0 0 #d97706');
      if (out(r, c - 1)) sh.push('inset 4px 0 0 0 #d97706'); if (out(r, c + 1)) sh.push('inset -4px 0 0 0 #d97706');
      el.style.boxShadow = sh.join(',');
    }
    const v = document.createElement('span'); v.className = 'val'; v.textContent = vals[i] || ''; el.appendChild(v);
    if (!vals[i] && lvl.cands.indexOf(i) >= 0) {
      const size = m.size[m.regionOf[i]], wrap = document.createElement('div'); wrap.className = 'candidates tut';
      for (let n = 1; n <= 9; n++) {
        const s = document.createElement('span');
        const keep = n <= size && (cand[i] & (1 << (n - 1))), struck = (lvl.strike[i] || []).indexOf(n) >= 0, isKey = (lvl.key[i] || []).indexOf(n) >= 0;
        if (struck) { s.textContent = n; s.className = 'ts'; } else if (keep) { s.textContent = n; s.className = isKey ? 'tk tk-key' : 'tk'; }
        wrap.appendChild(s);
      }
      el.appendChild(wrap);
    }
    grid.appendChild(el);
  }
  frame.appendChild(grid);
  for (let c = 0; c < e.cols; c++) {
    const q = document.createElement('div'); q.className = 'coord' + (hotC.has(c) ? ' hot' : ''); q.textContent = c + 1; q.style.top = '0px';
    q.style.left = `calc(var(--g) + 4px + ${c} * var(--cs) + var(--cs) / 2 - var(--gs) / 2)`; frame.appendChild(q);
  }
  for (let r = 0; r < e.rows; r++) {
    const q = document.createElement('div'); q.className = 'coord' + (hotR.has(r) ? ' hot' : ''); q.textContent = r + 1; q.style.left = '0px';
    q.style.top = `calc(var(--g) + 4px + ${r} * var(--cs) + var(--cs) / 2 - var(--gs) / 2)`; frame.appendChild(q);
  }
  return frame;
}

function renderExample(tech, k, host) {
  const e = EXAMPLES[tech][k], key = tech + k, T = LT[S.lang];
  const mod = exampleModel(e);
  const li = Math.max(1, Math.min(4, LEARN.lvl[key] || 1));      // level 1 (the nudge) is skipped; we start at "where to look"
  const lvl = mod.ex.levels[li];
  host.innerHTML = '';
  const cap = document.createElement('div'); cap.className = 'excap'; cap.textContent = `${T.ex} ${k + 1} · ${e.rows}×${e.cols}`; host.appendChild(cap);
  const row = document.createElement('div'); row.className = 'exrow';
  row.appendChild(miniBoard(e, mod, li));
  const side = document.createElement('div'); side.className = 'exside';
  side.innerHTML = `<div class="lvl-title">${T.step} ${li}/4: ${mod.ex.titles[li]}</div><div class="body">${lvl.body}</div>` + (lvl.items.length ? `<ul>${lvl.items.map(x => `<li>${x}</li>`).join('')}</ul>` : '');
  const btns = document.createElement('div'); btns.className = 'btns';
  const mk = (txt, fn, primary) => { const b = document.createElement('button'); b.textContent = txt; if (primary) b.className = 'primary'; b.onclick = fn; btns.appendChild(b); };
  if (li > 1) mk(T.back, () => { LEARN.lvl[key] = li - 1; renderExample(tech, k, host); });
  if (li < 4) mk(T.next, () => { LEARN.lvl[key] = li + 1; renderExample(tech, k, host); }, true);
  else mk(T.again, () => { LEARN.lvl[key] = 1; renderExample(tech, k, host); });
  side.appendChild(btns); row.appendChild(side); host.appendChild(row);
}

function renderLearn() {
  const page = $('learnPage'), T = LT[S.lang];
  const openId = LEARN.focus || (page.querySelector('details[open]') || {}).id;
  page.innerHTML = '';
  const h = document.createElement('h2'); h.textContent = T.title; page.appendChild(h);
  const p = document.createElement('p'); p.className = 'learn-intro'; p.innerHTML = T.intro; page.appendChild(p);
  const lg = document.createElement('div'); lg.className = 'legend learn-legend';
  lg.innerHTML = T.lg.map(([, col, name]) => `<span><i style="background:${col}"></i>${name}</span>`).join('') + `<span class="note">${T.notes}</span>`; page.appendChild(lg);
  LEARN_TECHS.forEach(([tech, tier]) => {
    const exs = EXAMPLES[tech] || [];
    const det = document.createElement('details'); det.className = 'tech'; det.id = 'tech-' + tech;
    if (openId === 'tech-' + tech) det.open = true;
    const card = exs.length ? exampleModel(exs[0]).ex.card : null;
    if (!card) return;
    const sm = document.createElement('summary'); sm.innerHTML = `<span>${card.name}</span><em class="badge ${tier}">${T.lv[tier]}</em>`; det.appendChild(sm);
    const cd = document.createElement('div'); cd.className = 'card';
    cd.innerHTML = `<b>${T.when}:</b> ${card.when}<br><b>${T.spot}:</b> ${card.spot}<br><b>${T.why}:</b> ${card.why}`; det.appendChild(cd);
    const filled = new Set();
    const fill = () => exs.forEach((_, k) => { if (filled.has(k)) return; filled.add(k); renderExample(tech, k, det.querySelector('.ex' + k)); });
    exs.forEach((_, k) => { const host = document.createElement('div'); host.className = 'ex ex' + k; det.appendChild(host); });
    if (!exs.length) { const n = document.createElement('p'); n.textContent = T.noex; det.appendChild(n); }
    det.addEventListener('toggle', () => { if (det.open) fill(); });
    page.appendChild(det);
    if (det.open) fill();
  });
  const tip = document.createElement('p'); tip.className = 'learn-intro'; tip.textContent = T.tryTip; page.appendChild(tip);
  const go = document.createElement('button'); go.className = 'primary'; go.textContent = T.tryit; go.onclick = () => { closeLearn(); }; page.appendChild(go);
  LEARN.focus = null;
}
function openLearn(tech) {
  if (typeof SOLVER !== 'undefined' && SOLVER.open) solverClose();
  LEARN.open = true; if (tech) LEARN.focus = 'tech-' + tech;
  if (!LEARN.focus) LEARN.focus = 'tech-naked_single';
  document.body.classList.add('learning');
  renderLearn(); paintChrome();
  const t = tech && $('tech-' + tech); window.scrollTo(0, t ? t.getBoundingClientRect().top + window.scrollY - 70 : 0);
}
function closeLearn() {
  if (!LEARN.open) return;
  LEARN.open = false; document.body.classList.remove('learning'); paintChrome();
  requestAnimationFrame(() => { fitBoard(); paint(); });
}
