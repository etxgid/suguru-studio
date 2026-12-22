// End-to-end test of the built app in Chrome. Usage: node e2e.js <path to tectonic-studio-vX.html>
// Covers: start-up, autosave/resume, candidates obey the rules, five-level hints, elimination hint, mistakes, language,
// create mode, save codes, print, undo, phone layouts. Exits non-zero on any failure.
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const file = 'file://' + process.argv[2];
let fails = 0, checks = 0;
const ok = (cond, label, extra) => { checks++; if (!cond) { fails++; console.log('FAIL', label, extra === undefined ? '' : JSON.stringify(extra)); } };

(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 950 } });
  const errs = [];
  const open = async () => {
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/ERR_FILE_NOT_FOUND/.test(m.text())) errs.push(m.text()); });
    p.on('dialog', d => d.accept());
    await p.goto(file); await p.waitForTimeout(400);
    return p;
  };
  let p = await open();
  const S = (fn, arg) => p.evaluate(fn, arg);

  // ---- start-up
  ok(await p.locator('#grid .cell').count() === 81, 'boots with a 9x9 board');
  ok((await p.innerText('#status')).length > 0, 'status line has text');

  // ---- autosave and resume
  await p.selectOption('#playSizeSelect', '6x6'); await p.waitForTimeout(500);
  await S(() => { const { S, applyValue } = SG; for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) if (!S.givens[r][c]) { applyValue(r, c, S.solution[r][c]); return; } });
  const snap = () => S(() => JSON.stringify({ r: SG.S.rows, c: SG.S.cols, reg: SG.S.regions, g: SG.S.givens, v: SG.S.values }));
  const before = await snap();
  await S(() => SG.saveNow());
  p = await (async () => { await p.close(); return open(); })();
  ok(await snap() === before, 'game resumes after reload (puzzle and entries)');
  ok((await p.innerText('#status')).match(/Fortsätter|Continuing/), 'resume message shown');
  ok(await p.evaluate(() => document.getElementById('playSizeSelect').value) === '6x6', 'size setting remembered');
  // a corrupt save must not break start-up
  await S(() => localStorage.setItem('suguru.game', '{"v":1,"rows":6,"cols":6,"regions":"x"}'));
  p = await (async () => { await p.close(); return open(); })();
  ok(await p.locator('#grid .cell').count() > 0, 'corrupt save is ignored, new puzzle created');

  // ---- candidates always obey the rules (random play, Auto-Fill on/off, undo/redo, hints)
  await p.evaluate(() => {
    window.__bad = (label) => {
      const { S, isValid } = SG, out = [], G = S.autoPrune ? S.values : S.givens;
      for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) {
        for (const d of S.notes[r][c]) if (S.values[r][c] !== 0 || !isValid(S, G, r, c, d)) out.push(`${label}: r${r + 1}c${c + 1} shows ${d}`);
        if (S.autofill && S.values[r][c] === 0) for (let d = 1; d <= S.sizes.get(S.regions[r][c]); d++) {
          if (isValid(S, G, r, c, d) && !S.notes[r][c].has(d) && !S.manualOut.has(`${r},${c},${d}`) && !(S.autoPrune && S.proven && (S.proven.mask[r * S.cols + c] & (1 << (d - 1))))) out.push(`${label}: r${r + 1}c${c + 1} missing ${d}`);
        }
      }
      return out;
    };
  });
  for (const autoPrune of [false, true]) for (const size of ['5x5', '7x7']) {
    await p.selectOption('#playSizeSelect', size); await p.waitForFunction(() => !SG.S.busy); await p.waitForTimeout(400);
    await S((ap) => { SG.S.autoPrune = ap; if (!SG.S.autofill) SG.toggleAutofill(); }, autoPrune);
    for (let step = 0; step < 40; step++) {
      const act = Math.floor(Math.random() * 8);
      await S((act) => {
        const { S, applyValue, undo, redo } = SG, empt = [];
        for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) if (!S.givens[r][c]) empt.push([r, c]);
        const [r, c] = empt[Math.floor(Math.random() * empt.length)], sz = S.sizes.get(S.regions[r][c]);
        S.pencil = false;
        if (act <= 2) applyValue(r, c, 1 + Math.floor(Math.random() * sz));
        else if (act === 3) applyValue(r, c, S.solution[r][c]);
        else if (act === 4) applyValue(r, c, 0);
        else if (act === 5) undo(); else if (act === 6) redo();
        else applyValue(r, c, 1 + Math.floor(Math.random() * sz), true);
      }, act);
      const bad = await S(() => window.__bad('rnd'));
      ok(bad.length === 0, `candidates valid (${size} prune=${autoPrune} step ${step} act ${act})`, bad.slice(0, 3));
      if (bad.length) break;
    }
    await S(() => SG.toggleAutofill());
  }
  // solving the puzzle must trigger the win flash
  await S(() => { const { S } = SG; S.values = S.solution.map(r => [...r]); S.complete = false; SG.commit(); });
  ok(await p.evaluate(() => document.getElementById('grid').classList.contains('win-flash') && document.getElementById('status').classList.contains('win')), 'win flash starts when the puzzle is solved');
  // Auto-remove off with Auto-Fill on: a placed digit must NOT remove small digits from its neighbours; turning it on again does
  await p.selectOption('#playSizeSelect', '6x6'); await p.waitForFunction(() => !SG.S.busy); await p.waitForTimeout(400);
  await S(() => { SG.S.autoPrune = false; if (!SG.S.autofill) SG.toggleAutofill(); });
  const pr = await S(() => {
    const { S, applyValue } = SG; let pick = null;
    for (let r = 0; r < S.rows && !pick; r++) for (let c = 0; c < S.cols && !pick; c++) if (!S.givens[r][c]) {
      const d = S.solution[r][c];
      for (let rr = 0; rr < S.rows && !pick; rr++) for (let cc = 0; cc < S.cols; cc++)
        if (!S.givens[rr][cc] && (rr !== r || cc !== c) && S.regions[rr][cc] === S.regions[r][c] && S.notes[rr][cc].has(d)) { pick = [r, c, d, rr, cc]; break; }
    }
    if (!pick) return null;
    const [r, c, d, rr, cc] = pick; applyValue(r, c, d);
    const kept = S.notes[rr][cc].has(d); S.autoPrune = true; SG.commit(); const gone = !S.notes[rr][cc].has(d);
    return { kept, gone };
  });
  ok(pr && pr.kept && pr.gone, 'auto-remove off keeps neighbours small digits with Auto-Fill on; on removes them', JSON.stringify(pr));
  await S(() => SG.toggleAutofill());

  // ---- hints: five levels, apply, then continue
  await p.selectOption('#playSizeSelect', '7x7'); await p.waitForTimeout(500);
  for (let step = 0; step < 6; step++) {
    await p.click('#btnHint');
    for (let lvl = 1; lvl <= 5; lvl++) {
      const t = await p.innerText('#tutor');
      ok(t.length > 20 && !/undefined|NaN/.test(t), `hint step ${step} level ${lvl} has clean text`, t.slice(0, 80));
      if (lvl < 5) await p.click('#tutor [data-act=more]');
    }
    const apply = await p.$('#tutor [data-act=apply]');
    ok(!!apply, `level 5 offers an action (step ${step})`);
    if (!apply) break;
    await apply.click();
  }
  ok(!(await p.locator('#tutor').isVisible()), 'hint closes after applying');

  // ---- elimination hint on a hard puzzle
  let found = false;
  await p.selectOption('#playDiffSelect', 'hard'); await p.waitForTimeout(600);
  for (let t = 0; t < 25 && !found; t++) {
    found = await S(() => {
      const { S, startGame, makePuzzle } = SG;
      startGame(makePuzzle(7, 7, 'hard'));
      const m = SuguruEngine.createModel(S.regions, S.rows, S.cols), vals = Int8Array.from(S.values.flat()), proven = new Uint16Array(m.n);
      for (;;) {
        const cand = SuguruEngine.candidates(m, vals, proven), d = SuguruEngine.nextStep(m, vals, cand, -1);
        if (!d) return false;
        if (d.tech === 'neighbour_elim') { for (let i = 0; i < m.n; i++) S.values[(i / S.cols) | 0][i % S.cols] = vals[i]; SG.commit(); return true; }
        SuguruEngine.applyStep(m, vals, proven, d);
      }
    });
  }
  ok(found, 'found a position needing neighbour elimination');
  if (found) {
    await p.click('#btnHint');
    for (let l = 1; l < 5; l++) await p.click('#tutor [data-act=more]');
    const nNotesBefore = await S(() => SG.S.notes.flat().reduce((a, s) => a + s.size, 0));
    await p.click('#tutor [data-act=apply]');
    ok((await p.innerText('#status')).match(/Strök|Removed/), 'elimination applied, status says so');
    await S(() => SG.undo());
    ok(await S(() => !SG.S.proven || SG.S.proven.mask.every(v => v === 0)), 'undo also takes back the proven elimination');
  }

  // ---- pair/triple hint on a hard puzzle: every hard puzzle must need one; apply it and check it was sound
  {
    const t0 = Date.now();
    const r = await S(() => {
      const { S, startGame, makePuzzle } = SG;
      const t = Date.now(); const pz = makePuzzle(7, 7, 'hard'); const ms = Date.now() - t;
      startGame(pz);
      const m = SuguruEngine.createModel(S.regions, S.rows, S.cols), vals = Int8Array.from(S.values.flat()), proven = new Uint16Array(m.n);
      for (;;) {
        const cand = SuguruEngine.candidates(m, vals, proven), d = SuguruEngine.nextStep(m, vals, cand, -1);
        if (!d) return { ok: false, ms, exact: pz.exact };
        if (SuguruEngine.isSubset(d.tech)) { for (let i = 0; i < m.n; i++) S.values[(i / S.cols) | 0][i % S.cols] = vals[i]; SG.commit(); return { ok: true, ms, exact: pz.exact, tech: d.tech }; }
        SuguruEngine.applyStep(m, vals, proven, d);
      }
    });
    ok(r.ok && r.exact, 'a hard puzzle needs a pair or triple', r);
    if (r.ok) {
      await p.click('#btnHint'); 
      const first = await p.innerText('#tutor');
      for (let l = 1; l < 5; l++) { await p.click('#tutor [data-act=more]'); const tx = await p.innerText('#tutor'); ok(!/undefined|NaN/.test(tx), 'pair/triple hint text clean, level ' + (l + 1), tx.slice(0, 60)); }
      await p.click('#tutor [data-act=apply]');
      ok((await p.innerText('#status')).match(/Strök|Removed/), 'pair/triple elimination applied');
      ok(!(await S(() => { const sol = SG.S.solution; const m = SuguruEngine.createModel(SG.S.regions, SG.S.rows, SG.S.cols); const mk = SuguruEngine.findMistake(m, Int8Array.from(SG.S.values.flat()), SuguruEngine.candidates(m, Int8Array.from(SG.S.values.flat()), SG.S.proven && SG.S.proven.mask), Int8Array.from(sol.flat()), null); return !!mk; })), 'board still consistent after the elimination');
    }
  }

  // ---- mistakes
  await S(() => { const { S, startGame, makePuzzle, commit } = SG; startGame(makePuzzle(6, 6, 'easy'));
    for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) if (!S.givens[r][c]) { S.values[r][c] = (S.solution[r][c] % S.sizes.get(S.regions[r][c])) + 1; commit(); return; } });
  await p.click('#btnCheck');
  ok(await p.locator('.cell.error').count() >= 1, 'wrong entry is marked red');
  ok((await p.innerText('#status')).match(/fel|mistake/i), 'mistake message');
  await S(() => SG.paint());
  ok(await p.locator('.cell.error').count() >= 1, 'mark survives a redraw');
  await S(() => { SG.S.values = SG.S.givens.map(r => [...r]); SG.commit(); });
  ok(await p.locator('.cell.error').count() === 0, 'mark disappears once the board changes');

  // ---- language
  await p.selectOption('#langSel', 'en'); await p.waitForTimeout(100);
  ok((await p.innerText('#btnCheck')) === 'Check', 'English switch');
  await p.click('#btnPencilMode'); ok((await p.innerText('#status')).match(/Candidate Mode ON/), 'status text follows language');
  await p.click('#btnPencilMode');
  await p.selectOption('#langSel', 'sv'); await p.waitForTimeout(100);
  ok((await p.innerText('#btnCheck')) === 'Kolla', 'Swedish switch');

  // ---- save code round trip
  const code = await S(() => SG.exportCode());
  const same = await snap();
  await S(() => SG.startGame(SG.makePuzzle(5, 5, 'easy')));
  await p.fill('#ioCode', code); await p.click('#btnImport');
  ok(await snap() === same, 'save code round trip');
  await p.fill('#ioCode', '%%%'); await p.click('#btnImport');
  ok((await p.innerText('#status')).match(/Ogiltig|Invalid/), 'bad code rejected');

  // ---- create mode keeps the game in progress untouched
  const gameBefore = await snap();
  await p.click('#tabCreate');
  ok(await p.locator('#createToolbar').isVisible(), 'create toolbar shown');
  await p.selectOption('#createSizePreset', '5x5'); await p.click('#btnBlank');
  ok(await p.locator('#grid .cell').count() === 25, 'blank 5x5 draft');
  await p.click('#grid .cell:nth-child(1)'); await p.click('#grid .cell:nth-child(2)'); await p.click('#grid .cell:nth-child(6)');
  await p.click('#tabPlay');
  ok(await snap() === gameBefore, 'game in progress unchanged after visiting create mode');

  // ---- print dialog does not disturb the game
  await p.click('#btnPrint');
  await p.selectOption('#pdSize', '5x5'); await p.selectOption('#pdDiff', 'easy');
  await p.click('#pdGen'); await p.waitForSelector('#pdPrint:not([disabled])', { timeout: 120000 });
  ok(await p.evaluate(() => document.querySelectorAll('#printSheet .print-page').length) >= 2, 'print sheet has puzzle and solution pages');
  ok(await snap() === gameBefore, 'print leaves the game untouched');
  await p.click('#pdClose');

  // ---- phone layouts
  // ---- play helpers: dimmed digits on the pad, errors on request or immediately
  p = await (async () => { await p.close(); return open(); })();
  await S(() => { SG.S.errMode = 'ask'; });
  const helper = await S(() => {
    const { S } = SG; let pick = null;
    for (let r = 0; r < S.rows && !pick; r++) for (let c = 0; c < S.cols && !pick; c++) if (!S.givens[r][c]) pick = [r, c];
    S.selected = { r: pick[0], c: pick[1] }; SG.paint();
    const dim = [...document.querySelectorAll('#numpad button.used')].map(b => +b.dataset.n).sort();
    const expect = new Set();
    for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) {
      if (r === pick[0] && c === pick[1]) continue;
      if (S.regions[r][c] === S.regions[pick[0]][pick[1]] || (Math.abs(r - pick[0]) <= 1 && Math.abs(c - pick[1]) <= 1)) if (S.values[r][c]) expect.add(S.values[r][c]);
    }
    return { dim, expect: [...expect].sort(), pick, wrong: [1,2,3,4,5,6].find(n => n !== S.solution[pick[0]][pick[1]]) };
  });
  ok(JSON.stringify(helper.dim) === JSON.stringify(helper.expect), 'pad dims exactly the digits used in the area', helper);
  ok(helper.dim.length > 0, 'at least one digit is dimmed in a real puzzle');
  const bad = await S((h) => { const { S, applyValue } = SG; applyValue(h.pick[0], h.pick[1], S.solution[h.pick[0]][h.pick[1]] % 6 + 1); SG.paint(); return document.querySelectorAll('#grid .cell.error').length; }, helper);
  ok(bad === 0, 'errors stay hidden until asked when mode is "ask"');
  ok(await S(() => { const { applyValue } = SG; return typeof applyValue === 'function'; }), 'applyValue exported');
  await p.selectOption('#errModeSelect', 'live'); await p.waitForTimeout(100);
  const live = await S((h) => { const { S, applyValue } = SG; applyValue(h.pick[0], h.pick[1], S.solution[h.pick[0]][h.pick[1]]); SG.paint(); const fixed = document.querySelectorAll('#grid .cell.error').length; applyValue(h.pick[0], h.pick[1], S.solution[h.pick[0]][h.pick[1]] % 6 + 1); SG.paint(); return { fixed, wrong: document.querySelectorAll('#grid .cell.error').length, setting: JSON.parse(localStorage.getItem('suguru.settings') || '{}') }; }, helper);
  ok(live.fixed === 0 && live.wrong >= 1, 'live mode marks a wrong entry at once and clears when fixed', live);
  await S(() => SG.saveNow());
  p = await (async () => { await p.close(); return open(); })();
  ok(await p.evaluate(() => document.getElementById('errModeSelect').value) === 'live', 'error mode remembered');
  await S(() => { SG.S.errMode = 'ask'; SG.saveNow(); });

  for (const [w, h] of [[320, 640], [360, 740], [412, 915]]) {
    const mc = await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const mp = await mc.newPage(); mp.on('pageerror', e => errs.push(String(e)));
    await mp.goto(file); await mp.waitForTimeout(400);
    await mp.evaluate(() => document.querySelectorAll('details.drawer').forEach(d => { d.open = true; }));
    for (const size of ['9x9', '10x10']) {
      await mp.selectOption('#playSizeSelect', size); await mp.waitForTimeout(size === '10x10' ? 3500 : 700);
      await mp.click('#btnHint'); await mp.click('#tutor [data-act=more]'); await mp.waitForTimeout(150);
      const m = await mp.evaluate(() => { const g = document.getElementById('grid').getBoundingClientRect(); return { l: Math.round(g.left), r: Math.round(g.right), docW: document.documentElement.scrollWidth, vw: window.innerWidth, cell: document.querySelector('.cell').offsetWidth }; });
      ok(m.l >= 0 && m.r <= m.vw && m.docW <= m.vw, `phone ${w}x${h} ${size} fits`, m);
      if (w === 360) await mp.screenshot({ path: `/tmp/shots/m${w}_${size}.png`, fullPage: true });
      await mp.click('#tutor [data-act=close]').catch(() => {});
    }
    await mc.close();
  }

  console.log(`checks: ${checks}, failures: ${fails}, page errors: ${JSON.stringify(errs)}`);
  await b.close(); process.exit(fails || errs.length ? 1 : 0);
})();
