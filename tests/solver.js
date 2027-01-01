// Tests the step-by-step solver page. Usage: node solver.js <path to tectonic-studio-vX.html> [screenshot dir]
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
const file = 'file://' + process.argv[2], shots = process.argv[3];
let fails = 0, checks = 0;
const ok = (c, l, x) => { checks++; if (!c) { fails++; console.log('FAIL', l, x === undefined ? '' : JSON.stringify(x)); } };
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 950 } });
  const errs = [];
  const p = await ctx.newPage(); p.on('dialog', d => d.accept());
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error' && !/ERR_FILE_NOT_FOUND/.test(m.text())) errs.push(m.text()); });
  await p.goto(file); await p.waitForTimeout(400);
  const gameKey = () => p.evaluate(() => JSON.stringify({ v: SG.S.values, n: SG.S.notes.map(r => r.map(s => [...s])), u: SG.S.undo.length, m: SG.S.mode, sel: SG.S.selected }));
  for (const [size, diff] of [['6x6', 'easy'], ['7x7', 'medium'], ['8x8', 'hard']]) {
    await p.evaluate(([s, d]) => SG.newPuzzle(s, d), [size, diff]); await p.waitForTimeout(300); await p.waitForFunction((s) => !SG.S.busy && SG.S.rows === +s[0], size, { timeout: 60000 }); await p.waitForTimeout(200);
    // enter a few digits and a note first, so we can prove they survive
    await p.evaluate(() => { const { S, applyValue } = SG; let n = 0; for (let r = 0; r < S.rows && n < 2; r++) for (let c = 0; c < S.cols && n < 2; c++) if (!S.givens[r][c]) { applyValue(r, c, S.solution[r][c]); n++; } });
    const before = await gameKey();
    await p.click('#tabSolve'); await p.waitForTimeout(200);
    ok(await p.evaluate(() => document.body.classList.contains('solving')), size + ' solver opens');
    const cc = await p.locator('#solverPage .cell').count(); ok(cc === +size[0] * +size[0], size + ' board drawn', [cc, await p.evaluate(() => [SG.S.rows, SG.S.cols])]);
    const title0 = await p.innerText('#solverPage .lvl-title');
    ok(/1/.test(title0), size + ' first step title', title0);
    const n = await p.evaluate(() => SOLVER.data.steps.length);
    ok(n > 0, size + ' has steps', n);
    // step forward to the end, check each step shows a move and text
    let bad = 0, techs = new Set();
    for (let i = 0; i < n; i++) {
      const t = await p.innerText('#solverPage .exside'); if (!/Så tänker du/.test(t) || !/Så gör du/.test(t)) bad++;
      techs.add(await p.evaluate(() => SOLVER.data.steps[SOLVER.idx].tech));
      if (i === 0 && shots) await p.screenshot({ path: shots + '/solver-' + size + '-step1.png' });
      await p.click('#solverPage .solver-btns .primary');
    }
    ok(bad === 0, size + ' every step has reasoning + move', bad);
    const fin = await p.evaluate(() => { const D = SOLVER.data; return { left: D.left, idx: SOLVER.idx, vals: Array.from(D.states[D.steps.length].vals), sol: D.solution, giv: D.src.givens.flat() }; });
    ok(fin.idx === n, size + ' reaches the end');
    ok(fin.vals.every((v, i) => fin.left > 0 || v === fin.sol[i]), size + ' final board equals the unique solution');
    ok(fin.left === 0 || diff === 'hard', size + ' fully solved by logic', fin.left);
    ok(/Klart/.test(await p.innerText('#solverPage .exside')), size + ' done message');
    // the digits shown on the board at the end are the whole solution
    const shown = await p.evaluate(() => Array.from(document.querySelectorAll('#solverPage .cell .val')).map(e => +e.textContent || 0));
    ok(shown.every((v, i) => v === fin.sol[i]), size + ' board shows full solution', shown.slice(0, 8));
    // back
    await p.click('#solverPage .btns button:nth-child(2)');
    ok(await p.evaluate(() => SOLVER.idx) === n - 1, size + ' back one step');
    await p.click('#solverPage .btns button:nth-child(1)');
    ok(await p.evaluate(() => SOLVER.idx) === 0, size + ' back to start');
    // slider, keyboard (digits must not change the game), summary
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
    ok(await p.evaluate(() => SOLVER.idx) === Math.min(2, n), size + ' arrow keys step');
    await p.keyboard.press('5'); await p.keyboard.press('Backspace'); await p.keyboard.press('ArrowLeft');
    await p.click('#solverPage .linkbtn:last-of-type'); 
    ok((await p.innerText('#solverPage')).match(/Sammanfattning|Antal steg/), size + ' summary shows');
    ok(techs.size >= 1, size + ' techniques seen', [...techs]);
    // source switch "now": starts from my digits, still solvable
    await p.selectOption('#solverPage select', 'now'); await p.waitForTimeout(150);
    ok(await p.evaluate(() => SOLVER.data.steps.length) < n + 1, size + ' from-now has no more steps than from start');
    await p.selectOption('#solverPage select', 'puzzle');
    // leave: game unchanged
    await p.click('#tabPlay'); await p.waitForTimeout(200);
    ok(!(await p.evaluate(() => document.body.classList.contains('solving'))), size + ' solver closes');
    ok(await gameKey() === before, size + ' game unchanged after solver', null);
    ok(await p.locator('#grid .cell').count() === +size[0] * +size[0] && await p.isVisible('#grid'), size + ' play board is back');
  }
  // English + wrong entry as the start
  await p.evaluate(() => { document.getElementById('langSel').value = 'en'; document.getElementById('langSel').dispatchEvent(new Event('change')); });
  await p.click('#tabSolve'); await p.waitForTimeout(150);
  ok(/Reasoning/.test(await p.innerText('#solverPage')), 'English text');
  await p.click('#tabSolve');
  await p.evaluate(() => { const { S, applyValue } = SG; for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) if (!S.givens[r][c] && !S.values[r][c]) { applyValue(r, c, (S.solution[r][c] % S.sizes.get(S.regions[r][c])) + 1); return; } });
  await p.click('#tabSolve'); await p.selectOption('#solverPage select', 'now'); await p.waitForTimeout(150);
  const wrong = await p.evaluate(() => ({ fail: SOLVER.data.fail, t: document.querySelector('#solverPage .solver-note') && document.querySelector('#solverPage .solver-note').textContent }));
  ok(wrong.fail ? /do not fit/.test(wrong.t) : true, 'wrong entries explained', wrong);
  await p.click('#tabPlay');
  // Create mode: draw a tiny puzzle and solve it
  await p.click('#tabCreate'); await p.waitForTimeout(100);
  await p.evaluate(() => { const D = SG.S.draft; D.rows = 3; D.cols = 3; D.regions = [[1, 1, 2], [1, 3, 2], [3, 3, 2]]; D.givens = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; D.sizes = new Map(); });
  await p.click('#tabSolve'); await p.waitForTimeout(200);
  const cr = await p.evaluate(() => ({ open: SOLVER.open, fail: SOLVER.data && SOLVER.data.fail, steps: SOLVER.data && SOLVER.data.steps.length, mode: SG.S.mode }));
  ok(cr.open && cr.mode === 'create', 'solver opens from Create mode', cr);
  if (shots) await p.screenshot({ path: shots + '/solver-create.png' });
  await p.click('#tabCreate'); await p.waitForTimeout(100);
  ok(await p.evaluate(() => SG.S.mode) === 'create' && !(await p.evaluate(() => document.body.classList.contains('solving'))), 'back to Create from solver');
  // phone width
  await p.click('#tabPlay');
  await p.setViewportSize({ width: 390, height: 800 });
  await p.evaluate(() => SG.newPuzzle('9x9', 'medium')); await p.waitForTimeout(900);
  await p.click('#tabSolve'); await p.waitForTimeout(200);
  const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  ok(!ov, 'no horizontal scroll on phone');
  await p.click('#solverPage .solver-btns .primary'); await p.click('#solverPage .solver-btns .primary');
  if (shots) await p.screenshot({ path: shots + '/solver-phone.png', fullPage: true });
  ok(errs.length === 0, 'no page errors', errs.slice(0, 3));
  console.log(checks + ' checks, ' + fails + ' failed'); await b.close(); process.exit(fails ? 1 : 0);
})();
