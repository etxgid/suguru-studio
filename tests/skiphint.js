// Hint skips elimination steps the player already made by hand. Usage: node skiphint.js <html>
const { chromium } = require('/opt/node22/lib/node_modules/playwright');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await (await b.newContext({ viewport: { width: 1100, height: 950 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + process.argv[2]); await p.waitForTimeout(400);
  const res = await p.evaluate(() => {
    const { S, applyValue } = SG; const out = [];
    S.autofill = false; S.hintStyle = 'simple';
    for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) if (!S.values[r][c]) for (let d = 1; d <= 9; d++) if (d <= S.rows * 0 + 9) S.notes[r][c].add(d);
    let n = 0, repeats = 0;
    for (let i = 0; i < 200; i++) {
      giveHint(); if (!S.tutor) break;
      const ded = S.tutor.ded; const rem = stepRemovals(ded);
      if (!rem) { applyValue((ded.cell / S.cols) | 0, ded.cell % S.cols, ded.digit); continue; }
      if (removalsAlreadyDone(ded)) repeats++;
      rem.forEach(({ cell, digits }) => digits.forEach(d => S.notes[(cell / S.cols) | 0][cell % S.cols].delete(d)));
      n++;
    }
    return { n, repeats };
  });
  console.log(JSON.stringify(res), errs.length ? errs : 'no page errors');
  await b.close();
})();
// second check: crossing out the hinted elimination by hand makes the next hint a different step
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const p = await (await b.newContext()).newPage();
  await p.goto('file://' + process.argv[2]); await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const { S, applyValue } = SG; S.autofill = false; S.hintStyle = 'simple';
    for (let r = 0; r < S.rows; r++) for (let c = 0; c < S.cols; c++) if (!S.values[r][c]) for (let d = 1; d <= 9; d++) S.notes[r][c].add(d);
    let guard = 0, checked = 0, bad = 0;
    for (;;) {
      if (guard++ > 300) break;
      giveHint(); if (!S.tutor) break;
      const ded = S.tutor.ded, rem = stepRemovals(ded);
      if (rem) {
        if (removalsAlreadyDone(ded)) bad++;
        rem.forEach(({ cell, digits }) => digits.forEach(d => S.notes[(cell / S.cols) | 0][cell % S.cols].delete(d)));
        giveHint(); checked++;
        if (S.tutor && S.tutor.ded.cell === ded.cell && S.tutor.ded.tech === ded.tech && JSON.stringify(stepRemovals(S.tutor.ded)) === JSON.stringify(rem)) bad++;
      } else applyValue((ded.cell / S.cols) | 0, ded.cell % S.cols, ded.digit);
    }
    return { checked, bad, guard };
  });
  console.log('second', JSON.stringify(r)); await b.close();
})();
