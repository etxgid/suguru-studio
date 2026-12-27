// ===== Printing: 6 puzzles per A4 page (2 columns x 3 rows) =====
let printPuzzles = null;

function openPrintDialog() {
  closePrintDialog();
  const T = PR_T[S.lang];
  const d = document.createElement('div');
  d.id = 'printDlg';
  const sizeOpts = document.getElementById('playSizeSelect').innerHTML;
  const names = TIER_NAMES[S.lang];
  d.innerHTML = `<div class="pd-panel"><h2>🖨 ${T.title}</h2>
    <div class="pd-row"><label>${T.pages} <select id="pdPages">${[1, 2, 3, 4, 5].map(n => `<option value="${n}">${n}</option>`).join('')}</select></label>
    <label>${T.size} <select id="pdSize">${sizeOpts}</select></label>
    <label>${T.diff} <select id="pdDiff"><option value="easy">${names.easy}</option><option value="medium">${names.medium}</option><option value="hard">${names.hard}</option></select></label>
    <label><input type="checkbox" id="pdSol" checked> ${T.sol}</label>
    <label><input type="checkbox" id="pdCand"> ${T.cand}</label></div>
    <div class="pd-row"><button class="primary" id="pdGen">${T.gen}</button><button id="pdPrint" disabled>${T.print}</button><button id="pdClose">${T.close}</button><span id="pdMsg"></span></div>
    <div class="pd-hint">${T.hint}</div><div id="pdPreview"></div></div>`;
  document.body.appendChild(d);
  document.getElementById('pdSize').value = document.getElementById('playSizeSelect').value;
  document.getElementById('pdDiff').value = document.getElementById('playDiffSelect').value;
  document.getElementById('pdGen').onclick = buildPrintSheet;
  document.getElementById('pdPrint').onclick = () => window.print();
  document.getElementById('pdClose').onclick = closePrintDialog;
}
function closePrintDialog() {
  const d = document.getElementById('printDlg'); if (d) d.remove();
  const s = document.getElementById('printSheet'); if (s) s.remove();
}

async function createPrintPuzzles(n, size, diff, onProgress) {
  const [r, c] = size.split('x').map(Number), out = [];
  for (let i = 0; i < n; i++) {
    onProgress(i + 1);
    await new Promise(res => setTimeout(res, 20));
    const p = makePuzzle(r, c, diff);
    if (!p) { i--; continue; }
    out.push({ rows: p.rows, cols: p.cols, regions: p.regions, givens: p.givens, solution: p.solution, tier: p.tier });
  }
  return out;
}

function puzzleSvg(p, showSolution, showCands) {
  const cs = 10, W = p.cols * cs, H = p.rows * cs, pad = 0.6;
  if (!p.colors) deriveRegions(p);
  let fills = '', thin = '', thick = '', txt = '';
  for (let r = 0; r < p.rows; r++) for (let c = 0; c < p.cols; c++) {
    const x = c * cs, y = r * cs, id = p.regions[r][c];
    const right = c === p.cols - 1 || p.regions[r][c + 1] !== id, bottom = r === p.rows - 1 || p.regions[r + 1][c] !== id;
    fills += `<rect x="${x}" y="${y}" width="${cs}" height="${cs}" fill="${PALETTE[p.colors.get(id)]}"/>`;
    if (c < p.cols - 1 && !right) thin += `M${x + cs} ${y}V${y + cs}`;
    if (r < p.rows - 1 && !bottom) thin += `M${x} ${y + cs}H${x + cs}`;
    if (right && c < p.cols - 1) thick += `M${x + cs} ${y}V${y + cs}`;
    if (bottom && r < p.rows - 1) thick += `M${x} ${y + cs}H${x + cs}`;
    const g = p.givens[r][c];
    if (g) txt += `<text x="${x + cs / 2}" y="${y + cs / 2 + 3.3}" font-weight="700" fill="#000">${g}</text>`;
    else if (showCands && !showSolution) {
      for (let d = 1; d <= 9; d++) if (isValid(p, p.givens, r, c, d)) txt += `<text x="${x + 2.2 + ((d - 1) % 3) * 2.8}" y="${y + 3.1 + Math.floor((d - 1) / 3) * 2.8}" font-size="2.4" fill="#4b5563">${d}</text>`;
    } else if (showSolution) txt += `<text x="${x + cs / 2}" y="${y + cs / 2 + 3.3}" fill="#6b7280">${p.solution[r][c]}</text>`;
  }
  return `<svg viewBox="${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}" xmlns="http://www.w3.org/2000/svg" font-family="system-ui,Arial,sans-serif" font-size="6.4" text-anchor="middle">
    ${fills}<path d="${thin}" stroke="#9ca3af" stroke-width="0.25" fill="none"/><path d="${thick}" stroke="#000" stroke-width="0.9" fill="none" stroke-linecap="square"/>
    <rect x="0" y="0" width="${W}" height="${H}" stroke="#000" stroke-width="1.2" fill="none"/>${txt}</svg>`;
}

function sheetHtml(puzzles, solutions, cands) {
  const T = PR_T[S.lang], names = TIER_NAMES[S.lang];
  const pages = [];
  for (let i = 0; i < puzzles.length; i += 6) pages.push(puzzles.slice(i, i + 6).map((p, k) => ({ p, no: i + k + 1 })));
  const mk = (list, sol, pageNo) => `<section class="print-page"><div class="pp-head">${sol ? T.solPage : T.sheet} · ${T.page} ${pageNo}</div>` +
    list.map(({ p, no }) => `<figure><figcaption>${sol ? '' : ''}#${no} · ${p.rows}×${p.cols} · ${names[p.tier]}</figcaption>${puzzleSvg(p, sol, cands)}</figure>`).join('') + '</section>';
  let html = pages.map((l, i) => mk(l, false, i + 1)).join('');
  if (solutions) html += pages.map((l, i) => mk(l, true, i + 1)).join('');
  return html;
}

async function buildPrintSheet() {
  const T = PR_T[S.lang];
  const pages = parseInt(document.getElementById('pdPages').value, 10), n = pages * 6;
  const size = document.getElementById('pdSize').value, diff = document.getElementById('pdDiff').value, sol = document.getElementById('pdSol').checked;
  const msg = document.getElementById('pdMsg'), gen = document.getElementById('pdGen');
  gen.disabled = true; document.getElementById('pdPrint').disabled = true;
  try {
    printPuzzles = await createPrintPuzzles(n, size, diff, i => { msg.textContent = T.busy(i, n); });
  } finally { gen.disabled = false; }
  const html = sheetHtml(printPuzzles, sol, document.getElementById('pdCand').checked);
  document.getElementById('pdPreview').innerHTML = html;
  let sheet = document.getElementById('printSheet');
  if (!sheet) { sheet = document.createElement('div'); sheet.id = 'printSheet'; document.body.appendChild(sheet); }
  sheet.innerHTML = html;
  msg.textContent = T.ready(n);
  document.getElementById('pdPrint').disabled = false;
}
