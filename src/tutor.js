// ===== Tutor: five-level hints. Off until asked. Depends on SuguruEngine and the game state. =====
function tutorSnapshot() {
  const m = SuguruEngine.createModel(S.regions, S.rows, S.cols);
  const vals = flatVals();
  const proven = provenMask(m, vals);
  const cand = SuguruEngine.candidates(m, vals, proven);
  return { m, vals, proven, cand };
}
function rebuildTutorExplanation() {
  const { m, vals, cand } = tutorSnapshot();
  S.tutor.ex = SuguruEngine.explain(m, vals, cand, S.tutor.ded, S.lang);
  S.tutor.lang = S.lang;
}

// Removals [{cell, digits}] that an elimination step makes, or null for a placement.
function stepRemovals(ded) {
  if (ded.type === 'place') return null;
  if (ded.removals) return ded.removals;
  return ded.elims.map(x => ({ cell: x, digits: [ded.digit] }));
}
// True when the player has already crossed out every small digit this step would remove.
// Needs small digits in the cell: an empty note set says nothing (nothing was filled in).
function removalsAlreadyDone(ded) {
  const rem = stepRemovals(ded);
  if (!rem || !rem.length) return false;
  return rem.every(({ cell, digits }) => {
    const r = (cell / S.cols) | 0, c = cell % S.cols, set = S.notes[r][c];
    if (S.values[r][c] !== 0) return false;
    if (!S.autofill && set.size === 0) return false;
    return digits.every(d => !set.has(d));
  });
}

function giveHint() {
  if (S.mode !== 'play') return;
  const { m, vals, cand } = tutorSnapshot();
  S.tutorMsg = null; S.tutor = null;
  const sol = (S.solution && uniqueVerified()) ? Int8Array.from(S.solution.flat()) : null;
  let ded = SuguruEngine.findMistake(m, vals, cand, sol, Int8Array.from(S.givens.flat()));
  if (!ded) {
    if (!vals.some(v => v === 0)) { S.tutorMsg = 'done'; paint(); return; }
    const prefer = S.selected ? S.selected.r * S.cols + S.selected.c : -1;
    // Skip elimination steps the player has already made by hand. They are still sound deductions, so they count
    // as proven when looking for the next step. The player's own removals are never trusted (they may be wrong).
    let snap = { cand };
    for (let guard = 0; guard < 400; guard++) {
      ded = SuguruEngine.chooseStep(m, vals, snap.cand, { prefer, mode: S.hintStyle });
      if (!ded || !removalsAlreadyDone(ded)) break;
      const proven = provenMask(m, vals);
      SuguruEngine.applyStep(m, vals, proven, ded);
      snap = { cand: SuguruEngine.candidates(m, vals, proven) };
    }
  }
  if (!ded) { S.tutorMsg = 'stuck'; paint(); return; }
  S.tutor = { ded, ex: null, level: 1, lang: S.lang, sig: valsKey() };
  rebuildTutorExplanation();
  paint();
}
function tutorMore() { if (S.tutor && S.tutor.level < 5) { S.tutor.level++; paint(); } }
function tutorBack() { if (S.tutor && S.tutor.level > 1) { S.tutor.level--; paint(); } }
function tutorClose() { S.tutor = null; S.tutorMsg = null; paint(); }
function toggleHint() { if (S.tutor || S.tutorMsg) tutorClose(); else giveHint(); }
function setHintStyle(v) { S.hintStyle = v === 'simple' ? 'simple' : 'advanced'; scheduleSave(); }

function tutorApply() {
  if (!S.tutor) return;
  const act = S.tutor.ex.levels[4].action;
  if (!act) return;
  S.tutor = null;
  const cols = S.cols;
  if (act.kind === 'place') {
    const r = (act.cell / cols) | 0, c = act.cell % cols;
    const pm = S.pencil; S.pencil = false;
    if (S.inputOrder === 'cell-first') S.selected = { r, c };
    applyValue(r, c, act.digit);
    S.pencil = pm;
    S.hintCell = { r, c };
    if (!S.complete) say('placedMsg', [act.digit, r + 1, c + 1]);
    commit();
  } else if (act.kind === 'elim') {
    const m = SuguruEngine.createModel(S.regions, S.rows, S.cols), vals = flatVals(), proven = provenMask(m, vals);
    pushUndo(); S.hintCell = null;
    let gone = [];
    act.removals.forEach(({ cell: x, digits }) => digits.forEach(d => {
      if (S.autofill) S.manualOut.add(((x / cols) | 0) + ',' + (x % cols) + ',' + d);
      proven[x] |= 1 << (d - 1);
      S.notes[(x / cols) | 0][x % cols].delete(d);
      if (gone.indexOf(d) < 0) gone.push(d);
    }));
    S.proven.sig = vals;
    say('removedMsg', [gone.sort().join(', ')]);
    commit();
  } else if (act.kind === 'clear') {
    pushUndo(); S.hintCell = null;
    act.cells.forEach(x => { const r = (x / cols) | 0, c = x % cols; if (S.givens[r][c] === 0) { S.values[r][c] = 0; S.notes[r][c].clear(); } });
    commit();
  }
}

// "Reveal the answer instantly": fixes a wrong entry, otherwise fills the selected (or first) empty cell from the solution.
function revealAnswer() {
  if (!S.solution || !uniqueVerified()) { sayNow('noUnique', [], 'err'); return; }
  let target = null, fix = false;
  for (let r = 0; r < S.rows && !target; r++) for (let c = 0; c < S.cols; c++) {
    if (S.values[r][c] !== 0 && S.values[r][c] !== S.solution[r][c]) { target = { r, c }; fix = true; break; }
  }
  if (!target) {
    if (S.selected && S.values[S.selected.r][S.selected.c] === 0) target = { r: S.selected.r, c: S.selected.c };
    else for (let r = 0; r < S.rows && !target; r++) for (let c = 0; c < S.cols; c++) if (S.values[r][c] === 0) { target = { r, c }; break; }
  }
  if (!target) { sayNow('complete'); return; }
  const ans = S.solution[target.r][target.c];
  S.tutor = null; S.tutorMsg = null;
  edit(() => {
    S.values[target.r][target.c] = ans; S.notes[target.r][target.c].clear(); pruneAround(target.r, target.c, ans);
    if (S.inputOrder === 'cell-first') S.selected = { r: target.r, c: target.c };
    S.hintCell = { r: target.r, c: target.c };
    say(fix ? 'corrected' : 'revealed', [target.r + 1, target.c + 1, ans]);
  });
}

function paintTutorPanel(ov) {
  const panel = $('tutor');
  const T = TUI[S.lang];
  if (S.mode !== 'play' || (!S.tutor && !S.tutorMsg)) { panel.style.display = 'none'; panel.innerHTML = ''; panel._sig = ''; return; }
  panel.style.display = '';
  let html;
  if (!S.tutor) {
    html = `<h2>${T.head}</h2><div class="body">${T[S.tutorMsg] || ''}</div><div class="btns"><button data-act="close">${T.close}</button></div>`;
  } else {
    const lvl = ov.lvl, mk = lvl.marks, tu = S.tutor;
    if (tu.lang !== S.lang) rebuildTutorExplanation();
    const dots = [1, 2, 3, 4, 5].map(n => `<span class="dot ${n <= tu.level ? 'on' : ''}"></span>`).join('');
    html = `<h2><span>${T.head}</span><span class="dots" title="${T.level} ${tu.level}/5">${dots}</span></h2>`;
    html += `<div class="lvl-title">${T.level} ${tu.level}: ${tu.ex.titles[tu.level - 1]}</div><div class="body">${lvl.body}</div>`;
    if (lvl.items.length) html += `<ul>${lvl.items.map(x => `<li>${x}</li>`).join('')}</ul>`;
    if (tu.level >= 3 && tu.ex.card) {
      const c = tu.ex.card;
      html += `<div class="card"><b class="name">${T.card}: ${c.name}</b><b>${T.when}:</b> ${c.when}<br><b>${T.spot}:</b> ${c.spot}<br><b>${T.why}:</b> ${c.why}<br><button class="linkbtn" data-act="learn">${LT[S.lang].learnMore}</button></div>`;
    }
    const act = lvl.action;
    html += '<div class="btns">';
    if (tu.level > 1) html += `<button data-act="back">${T.back}</button>`;
    if (tu.level < 5) html += `<button class="primary" data-act="more">${T.more}</button>`;
    if (act) html += `<button class="primary" data-act="apply">${act.kind === 'place' ? T.apply : act.kind === 'elim' ? T.applyElim : T.applyClear}</button>`;
    html += `<button data-act="close">${tu.level === 5 ? T.solo : T.close}</button></div>`;
    const used = [];
    const LG = [['focus', 'rgba(251,191,36,0.4)', T.lgFocus], ['look', '#f59e0b', T.lgLook], ['cause', '#2563eb', T.lgCause], ['ring', '#64748b', T.lgRing], ['blocked', '#94a3b8', T.lgBlocked], ['answer', '#22c55e', T.lgAnswer], ['elim', '#ef4444', T.lgElim]];
    LG.forEach(([k, col, name]) => { if ((mk[k] || []).length) used.push(`<span><i style="background:${col}"></i>${name}</span>`); });
    if (used.length) html += `<div class="legend">${used.join('')}</div>`;
    html += `<div><button class="linkbtn" data-act="reveal">${T.reveal}</button></div>`;
    html += `<div class="hs" title="${T.hsTip}"><label>${T.hs} <select data-act="style"><option value="advanced" ${S.hintStyle === 'advanced' ? 'selected' : ''}>${T.hsAdv}</option><option value="simple" ${S.hintStyle === 'simple' ? 'selected' : ''}>${T.hsSimple}</option></select></label></div>`;
  }
  if (panel._sig !== html) { panel.innerHTML = html; panel._sig = html; }
}
function wireTutor() {
  const panel = $('tutor');
  panel.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT') return;
    ({ close: tutorClose, back: tutorBack, more: tutorMore, apply: tutorApply, reveal: revealAnswer, learn: () => openLearn(S.tutor && S.tutor.ex.tech) })[b.dataset.act]();
  });
  panel.addEventListener('change', (e) => { if (e.target.dataset.act === 'style') setHintStyle(e.target.value); });
}
