// ===== Start-up and wiring =====
function wireControls() {
  $('tabPlay').onclick = () => { closeLearn(); solverClose(); backToPlay(); };
  $('tabCreate').onclick = () => { closeLearn(); solverClose(); enterCreate(); };
  $('tabLearn').onclick = () => { solverClose(); if (LEARN.open) closeLearn(); else openLearn(); };
  $('tabSolve').onclick = () => { if (SOLVER.open) solverClose(); else solverOpen(); };
  $('langSel').onchange = (e) => { S.lang = e.target.value === 'en' ? 'en' : 'sv'; applyStaticText(); paint(); if (LEARN.open) renderLearn(); if (SOLVER.open) renderSolver(); scheduleSave(); };
  $('playSizeSelect').onchange = (e) => newPuzzle(e.target.value, S.diff);
  $('playDiffSelect').onchange = (e) => newPuzzle(S.size, e.target.value);
  $('btnNew').onclick = () => newPuzzle(S.size, S.diff);
  $('btnUndo').onclick = undo; $('btnRedo').onclick = redo;
  $('btnPrint').onclick = openPrintDialog;
  $('inputOrderSelect').onchange = (e) => changeInputOrder(e.target.value);
  $('btnAutoFill').onclick = toggleAutofill;
  $('btnPencilMode').onclick = togglePencil;
  $('autoPrune').onchange = (e) => { S.autoPrune = e.target.checked; if (S.autofill) commit(); else scheduleSave(); };
  $('autoHighlight').onchange = (e) => { S.highlight = e.target.checked; paint(); scheduleSave(); };
  $('errModeSelect').onchange = (e) => { S.errMode = e.target.value; if (S.errMode === 'ask') S.mistakes = null; paint(); scheduleSave(); };
  $('btnHint').onclick = toggleHint;
  $('btnCheck').onclick = checkMistakes;
  $('btnReset').onclick = resetMoves;
  $('createSizePreset').onchange = (e) => {
    if (e.target.value === 'custom') return;
    const [r, c] = e.target.value.split('x').map(Number); $('inRows').value = r; $('inCols').value = c;
  };
  $('btnBlank').onclick = () => {
    const r = Math.max(3, Math.min(15, +$('inRows').value || 9)), c = Math.max(3, Math.min(15, +$('inCols').value || 9));
    blankDraft(r, c);
  };
  $('btnRegion').onclick = () => {
    if (!(draftInfo().sizes.get(S.activeRegion))) { createStatus(); paint(); return; }
    S.activeRegion = Math.max(...S.draft.regions.flat()) + 1; restyleDraft(); createStatus(); paint();
  };
  $('btnDrawUndo').onclick = drawUndo;
  $('btnPlayCustom').onclick = playCustom;
  $('btnExport').onclick = () => { $('ioCode').value = exportCode(); sayNow('codeMade'); };
  $('btnImport').onclick = () => {
    if (importCode($('ioCode').value)) { say('codeLoaded', [], 'ok'); commit(); S.status.fresh = true; paint(); }
    else sayNow('badCode', [], 'err');
  };
  wireInput(); wireTutor();
}

// A new version of the app is installed in the background; the player decides when to switch (so a game is never cut off).
function setupUpdates() {
  if (!('serviceWorker' in navigator) || !/^https?:/.test(location.protocol)) return;
  let asked = false;
  const banner = $('banner');
  const offer = (worker) => {
    $('bannerText').textContent = t('updateReady'); $('bannerBtn').textContent = t('reload');
    banner.classList.add('show');
    $('bannerBtn').onclick = () => { asked = true; saveNow(); worker.postMessage('SKIP_WAITING'); };
  };
  navigator.serviceWorker.register('sw.js').then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w); });
    });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    setInterval(() => reg.update().catch(() => {}), 3600 * 1000);
  }).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
}

function initApp() {
  loadSettings();
  wireControls();
  if (window.innerWidth > 640) document.querySelectorAll("details.drawer").forEach(d => { d.open = true; });
  applyStaticText();
  if (loadSavedGame()) {
    say('resumed');
  } else {
    const [r, c] = S.size.split('x').map(Number);
    let p = null;
    for (let i = 0; i < 3 && !p; i++) p = makePuzzle(r, c, S.diff);
    if (p) { startGame(p); say('ready'); }
  }
  buildGrid(); buildNumpad();
  paint();
  setupUpdates();
}
initApp();
// Small handle for automated tests.
window.SG = { S, paint, commit, applyValue, giveHint, tutorApply, undo, redo, newPuzzle, makePuzzle, fastSolve, isValid, checkMistakes, refreshAutofill, toggleAutofill, resetMoves, saveNow, loadSavedGame, exportCode, importCode, startGame, flatVals };
