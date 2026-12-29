// ===== Texts: Swedish (default) and English. Static markup uses data-i / data-i-title / data-i-ph keys. =====
const I18N = {
  sv: {
    language: 'Språk:', tabPlay: 'Spela', tabLearn: 'Tekniker', tabSolve: 'Lösare', tabCreate: 'Skapa / Papperspussel', size: 'Storlek:', difficulty: 'Svårighet:',
    easy: 'Lätt', medium: 'Medel', hard: 'Svår', newPuzzle: 'Nytt slumpat pussel', newShort: 'Nytt', checkShort: 'Kolla', drSize: 'Storlek och svårighet', drSet: 'Inställningar och verktyg', drSave: 'Spara och skriv ut', undo: '↶ Ångra', redo: '↷ Gör om', print: '🖨 Skriv ut',
    undoTip: 'Ångra (Ctrl+Z)', redoTip: 'Gör om (Ctrl+Y)', inputStyle: 'Inmatning:', cellFirst: 'Ruta först (välj ruta → siffra)', digitFirst: 'Siffra först (välj siffra → rutor)',
    autofillOn: 'Autofyll kandidater: PÅ', autofillOff: 'Autofyll kandidater: AV', autofillTip: 'Slå automatiska kandidater på/av',
    pencilOn: '✎ Kandidatläge: PÅ', pencilOff: '✎ Kandidatläge: AV', pencilTip: 'Växla kandidatläge (P)',
    autoPrune: 'Ta bort små siffror automatiskt', autoHighlight: 'Automatisk markering', errMode: 'Visa fel:', errAsk: 'när jag trycker Kolla', errLive: 'direkt', hint: 'Hint', hintTip: 'Hjälp steg för steg, av och på',
    check: 'Kontrollera fel', reset: 'Återställ drag', preset: 'Förinställning:', custom: 'Eget...', rowsLbl: 'Rader:', colsLbl: 'Kolumner:',
    blankGrid: 'Nytt tomt rutnät', newRegion: '+ Nytt område', playThis: 'Spela detta pussel', exportCode: 'Exportera sparkod', loadCode: 'Läs in kod',
    codePh: 'Klistra in sparkod här för att läsa in ett pussel...', candTip: 'Klicka för att ta bort kandidaten', clearTip: 'Rensa ruta och kandidater',
    pruneAf: 'På: dina siffror tar bort små siffror automatiskt. Av: små siffror räknas bara från de givna siffrorna och du tar bort resten själv.', pruneTip: 'Ta bort en siffra från grannarnas och områdets anteckningar när du sätter den',
    instrCreate: 'Välj rutnätets storlek, dra över rutor för att rita ett område (högst 9 rutor, sammanhängande), tryck <b>+ Nytt område</b> för nästa. Klicka på ett färdigt område för att ändra det: dra över grå rutor för att utöka, eller börja i en ruta i det valda området och dra för att ta bort rutor och skriv in eventuella startsiffror från ditt papper.',
    instrDigit: '<b>Siffra först:</b> Välj en siffra (1–N eller ⌫) på knappsatsen eller tangentbordet. Ingen ruta ändras förrän du klickar på en ruta. Håll <b>Shift</b> medan du klickar (eller slå på <b>Kandidatläge</b>) för små anteckningar.',
    instrCell: '<b>Ruta först:</b> Klicka på en ruta för att markera den (inget ändras förrän du väljer en siffra) och tryck sedan på <b>1–N</b>. Håll <b>Shift + 1–N</b> (eller tryck <b>P</b>) för små anteckningar.',
    ready: 'Klar.', digitFirstOn: (d) => `Siffra först: aktiv siffra är ${d === 0 ? 'Radera (⌫)' : d}. Klicka på rutor för att sätta den, eller välj en annan siffra nedan.`,
    cellFirstOn: 'Ruta först: klicka på en ruta (inget fylls i än) och välj sedan en siffra.',
    afOn: 'Autofyll kandidater PÅ: alla giltiga små siffror visas och hålls uppdaterade.', afOff: 'Autofyll kandidater AV: små kandidatsiffror rensade.',
    pencilMsgOn: 'Kandidatläge PÅ: siffror växlar små anteckningar.', pencilMsgOff: 'Kandidatläge AV: siffror sätter stora svar.',
    tooBig: (n, s) => `Siffran ${n} är större än områdets storlek (${s}).`, undid: 'Ångrade senaste åtgärden.', redid: 'Gjorde om åtgärden.',
    genFail: 'Kunde inte skapa ett pussel just nu. Tryck på "Nytt slumpat pussel" igen.', creating: 'Skapar pussel...',
    newInfo: (r, c, tier, tech, clues, exact) => `Nytt ${r}×${c}-pussel: ${tier} (${tech}), ${clues} ledtrådar. Går att lösa med logik.${exact ? '' : ' (Närmaste nivå som hittades.)'}`,
    techEasy: 'löses med bara ensamma kandidater', techMedium: 'kräver grannelimination', techHard: 'kräver par eller trior',
    noUnique: 'Rättning och facit kan inte användas eftersom pusslet saknar verifierad unik lösning.',
    revealed: (r, c, d) => `Visade svaret: ${d} på rad ${r}, kolumn ${c}.`, corrected: (r, c, d) => `Rättade rad ${r}, kolumn ${c} till ${d}.`,
    complete: 'Brädet är redan komplett!', blank: (r, c) => `Skapade tomt ${r}×${c}-rutnät. Dra över de grå rutorna för att rita första området och tryck sedan på "+ Nytt område".`,
    drawUndo: '↶ Ångra ritning',
    drawEmpty: (n, a, f) => `Område ${n} är tomt. Dra över lediga (grå) rutor för att rita det. ${a} klara områden, ${f} rutor kvar.`,
    drawDone: (n, k, a, f) => `Område ${n}: ${k} rutor – ritat. ${a} områden klara, ${f} rutor kvar. Tryck "+ Nytt område" för nästa, eller klicka ett annat område för att ändra det.`,
    drawBig: (n, k) => `Område ${n} har ${k} rutor – högst 9 får ingå. Klicka på en ruta i området och dra för att ta bort rutor.`,
    drawSplit: (n) => `Område ${n} hänger inte ihop. Alla rutor i ett område måste ligga intill varandra.`,
    drawFree: (f) => `${f} rutor saknar område (grå). Rita klart alla områden först.`,
    drawing: (n) => `Ritar område ${n}. Klicka eller dra över rutor för att gruppera dem.`,
    customUnverified: 'Eget pussel inläst. Obs: lösaren kunde inte bekräfta en unik lösning ännu (kontrollera områden och ledtrådar), men regelkontrollen fungerar.',
    customOk: 'Eget pussel verifierat! Slå på "Autofyll kandidater" när du vill se små siffror.',
    digitCleared: 'Aktiv siffra avmarkerad. Välj en siffra nedan för att börja stämpla.', eraserSel: 'Raderaren (⌫) vald: klicka på en ruta för att rensa den.',
    digitSel: (n, note) => `Siffran ${n} vald: klicka på en ruta för att ${note ? 'växla kandidat' : 'sätta'} ${n}.`,
    selectCellFirst: 'Välj först en ruta på brädet och skriv sedan en siffra.', digitFirstPick: 'Siffra först: välj en siffra på knappsatsen eller tangentbordet och klicka sedan på en ruta.',
    noMistakes: 'Inga fel hittade hittills!', mistakes: (n, shown) => `Hittade ${n} fel, markerade i rött. ${shown}.`,
    win: 'Grattis! Du löste pusslet!', resetDone: 'Brädet återställt till startledtrådarna.', codeMade: 'Sparkod skapad! Kopiera och spara den var du vill för att fortsätta senare.',
    codeLoaded: 'Pussel inläst från sparkod!', badCode: 'Ogiltig sparkod.', resumed: 'Fortsätter där du slutade.',
    refuse: (r, c, n, s) => `Rad ${r}, kolumn ${c} ligger i ett område med ${s} rutor, så där kan bara 1–${s} stå. ${n} gick inte att sätta.`,
    updateReady: 'En ny version finns.', reload: 'Ladda om', row: 'rad', col: 'kolumn',
    sameRegion: (cn) => `samma siffra finns redan i området (${cn})`, sameTouch: (cn) => `samma siffra ligger intill (${cn})`, notSolution: 'stämmer inte med pusslets lösning',
    placedMsg: (d, r, c) => `Satte ${d} → rad ${r}, kolumn ${c}.`, removedMsg: (d) => `Strök kandidat ${d}.`,
    confirmNew: 'Du har ett pågående pussel. Vill du börja ett nytt?'
  },
  en: {
    language: 'Language:', tabPlay: 'Play', tabLearn: 'Techniques', tabSolve: 'Solver', tabCreate: 'Create / Paper Input', size: 'Size:', difficulty: 'Difficulty:',
    easy: 'Easy', medium: 'Medium', hard: 'Hard', newPuzzle: 'New Random Puzzle', newShort: 'New', checkShort: 'Check', drSize: 'Size and difficulty', drSet: 'Settings and tools', drSave: 'Save and print', undo: '↶ Undo', redo: '↷ Redo', print: '🖨 Print',
    undoTip: 'Undo (Ctrl+Z)', redoTip: 'Redo (Ctrl+Y)', inputStyle: 'Input Style:', cellFirst: 'Cell First (Select Cell → Digit)', digitFirst: 'Digit First (Select Digit → Cells)',
    autofillOn: 'Auto-Fill Candidates: ON', autofillOff: 'Auto-Fill Candidates: OFF', autofillTip: 'Toggle automatic candidate pencil marks on/off',
    pencilOn: '✎ Candidate Mode: ON', pencilOff: '✎ Candidate Mode: OFF', pencilTip: 'Toggle Candidate Input Mode (P)',
    autoPrune: 'Auto-Remove Small Numbers', autoHighlight: 'Auto-Highlight', errMode: 'Show errors:', errAsk: 'when I press Check', errLive: 'immediately', hint: 'Hint', hintTip: 'Step-by-step help on/off',
    check: 'Check for Mistakes', reset: 'Reset Moves', preset: 'Preset:', custom: 'Custom...', rowsLbl: 'Rows:', colsLbl: 'Cols:',
    blankGrid: 'New Blank Grid', newRegion: '+ New Box / Region', playThis: 'Play This Puzzle', exportCode: 'Export Save Code', loadCode: 'Load Code',
    codePh: 'Paste save code here to load a puzzle...', candTip: 'Click to remove this candidate', clearTip: 'Clear cell & candidates',
    pruneAf: 'On: your digits remove small digits automatically. Off: small digits come only from the given numbers and you remove the rest yourself.', pruneTip: 'Remove a digit from the notes of its region and neighbours when you place it',
    instrCreate: 'Select your grid size, click or touch-drag across cells to draw boxes/regions, click <b>+ New Box / Region</b> for the next box, and type any starting numbers from your paper copy.',
    instrDigit: '<b>Digit First:</b> Select a digit (1–N or ⌫) on the keypad or keyboard—no cell changes until you click a square. Hold <b>Shift</b> while clicking (or toggle <b>Candidate Mode</b>) to toggle small pencil marks.',
    instrCell: '<b>Cell First:</b> Click a square to select it (nothing changes until you choose a digit), then press/click <b>1–N</b>. Hold <b>Shift + 1–N</b> (or press <b>P</b>) to toggle small pencil marks.',
    ready: 'Ready.', digitFirstOn: (d) => `Digit First mode: Active digit is ${d === 0 ? 'Clear (⌫)' : d}. Click cells to apply it, or pick another digit below.`,
    cellFirstOn: 'Cell First mode: Click a cell first (nothing fills yet), then choose a digit.',
    afOn: 'Auto-Fill Candidates ON: all valid small digits shown and kept updated.', afOff: 'Auto-Fill Candidates OFF: small candidate digits cleared.',
    pencilMsgOn: 'Candidate Mode ON: digits toggle small pencil marks.', pencilMsgOff: 'Candidate Mode OFF: digits place big answers.',
    tooBig: (n, s) => `Digit ${n} is larger than this box size (${s}).`, undid: 'Undid last action.', redid: 'Redid action.',
    genFail: 'Could not create a puzzle just now. Press "New Random Puzzle" again.', creating: 'Creating puzzle...',
    newInfo: (r, c, tier, tech, clues, exact) => `New ${r}×${c} puzzle: ${tier} (${tech}), ${clues} clues. Solvable by logic.${exact ? '' : ' (Closest level found.)'}`,
    techEasy: 'solvable with single candidates only', techMedium: 'needs neighbour elimination', techHard: 'needs pairs or triples',
    noUnique: 'Correcting and revealing are unavailable because this puzzle has no verified unique solution.',
    revealed: (r, c, d) => `Revealed: ${d} at row ${r}, column ${c}.`, corrected: (r, c, d) => `Corrected row ${r}, column ${c} to ${d}.`,
    complete: 'The board is already complete!', blank: (r, c) => `Created blank ${r}×${c} grid. Drag across the grey squares to draw the first box, then click "+ New Box / Region".`,
    drawUndo: '↶ Undo drawing',
    drawEmpty: (n, a, f) => `Box ${n} is empty. Drag over free (grey) squares to draw it. ${a} boxes done, ${f} squares left.`,
    drawDone: (n, k, a, f) => `Box ${n}: ${k} squares - drawn. ${a} boxes done, ${f} squares left. Press "+ New Box" for the next, or click another box to edit it.`,
    drawBig: (n, k) => `Box ${n} has ${k} squares - at most 9 allowed. Press a square inside it and drag to remove squares.`,
    drawSplit: (n) => `Box ${n} is not connected. All squares in a box must touch.`,
    drawFree: (f) => `${f} squares have no box (grey). Finish drawing all boxes first.`,
    drawing: (n) => `Drawing Box #${n}. Click or drag across cells to group them.`,
    customUnverified: 'Custom puzzle loaded. Note: the solver could not confirm a unique solution yet (check boxes/clues), but rule-checking still works.',
    customOk: 'Custom puzzle verified! Toggle "Auto-Fill Candidates" anytime to show small numbers.',
    digitCleared: 'Cleared active digit selection. Pick a digit below to start stamping.', eraserSel: 'Clear tool (⌫) selected: click any cell to erase it.',
    digitSel: (n, note) => `Digit ${n} selected: click any cell on the grid to ${note ? 'toggle candidate' : 'place'} ${n}.`,
    selectCellFirst: 'Select a cell on the grid first, then enter a digit.', digitFirstPick: 'Digit First mode: pick a digit on the keypad or keyboard first, then click a cell.',
    noMistakes: 'No mistakes found so far!', mistakes: (n, shown) => `Found ${n} mistake(s), marked in red. ${shown}.`,
    win: 'Congratulations! You solved the puzzle!', resetDone: 'Board reset to starting clues.', codeMade: 'Save code generated! Copy and store it anywhere to resume later.',
    codeLoaded: 'Puzzle loaded from save code!', badCode: 'Invalid save code.', resumed: 'Continuing where you left off.',
    refuse: (r, c, n, s) => `Row ${r}, column ${c} is in a region of ${s} cells, so only 1–${s} fit there. ${n} was not placed.`,
    updateReady: 'A new version is available.', reload: 'Reload', row: 'row', col: 'column',
    sameRegion: (cn) => `the same digit is already in the region (${cn})`, sameTouch: (cn) => `the same digit touches it (${cn})`, notSolution: 'does not match the puzzle solution',
    placedMsg: (d, r, c) => `Placed ${d} → row ${r}, column ${c}.`, removedMsg: (d) => `Removed candidate ${d}.`,
    confirmNew: 'You have a puzzle in progress. Start a new one?'
  }
};
function t(key) {
  const v = (I18N[S.lang] || I18N.sv)[key];
  if (typeof v === 'function') return v.apply(null, Array.prototype.slice.call(arguments, 1));
  return v === undefined ? key : v;
}
function applyStaticText() {
  document.documentElement.lang = S.lang;
  document.querySelectorAll('[data-i]').forEach(e => { e.textContent = t(e.getAttribute('data-i')); });
  document.querySelectorAll('[data-i-title]').forEach(e => { e.title = t(e.getAttribute('data-i-title')); });
  document.querySelectorAll('[data-i-ph]').forEach(e => { e.placeholder = t(e.getAttribute('data-i-ph')); });
  const sel = document.getElementById('langSel'); if (sel) sel.value = S.lang;
}

// ---- Tutor panel texts ----
const TUI = {
  en: { head: '💡 Tutor', more: 'More help ▸', back: '◂ Back',
        close: 'Close', apply: 'Apply move', applyElim: 'Remove candidates', applyClear: 'Clear entry', solo: "I'll solve it myself", reveal: 'Reveal the answer instantly',
        card: 'Technique', when: 'When to use it', spot: 'How to spot it', why: 'Why it works',
        stuck: 'I cannot find a step with the techniques I know so far (single candidates, hidden singles, neighbour elimination, pairs and triples). This puzzle may need harder techniques or trial and error.',
        done: 'The board is complete.', stale: 'Board changed, so the hint was closed.', level: 'Level',
        lgFocus: 'Region', lgLook: 'Look here', lgCause: 'Relevant', lgRing: 'Neighbours', lgBlocked: 'Blocked', lgAnswer: 'Answer', lgElim: 'Remove',
        hs: 'Next hint:', hsAdv: 'most instructive technique', hsSimple: 'easiest technique', hsTip: 'Which step the next hint picks: the easiest one, or the most instructive technique available' },
  sv: { head: '💡 Handledare', more: 'Mer hjälp ▸', back: '◂ Tillbaka',
        close: 'Stäng', apply: 'Gör draget', applyElim: 'Stryk kandidater', applyClear: 'Rensa siffra', solo: 'Jag löser själv', reveal: 'Visa svaret direkt',
        card: 'Teknik', when: 'När den används', spot: 'Så känner du igen den', why: 'Varför den fungerar',
        stuck: 'Jag hittar inget steg med teknikerna jag kan hittills (ensam kandidat, dold ensam, grannelimination, par och trior). Pusslet kan kräva svårare tekniker eller prövning.',
        done: 'Brädet är komplett.', stale: 'Brädet ändrades, så tipset stängdes.', level: 'Nivå',
        lgFocus: 'Område', lgLook: 'Titta här', lgCause: 'Relevant', lgRing: 'Grannar', lgBlocked: 'Blockerad', lgAnswer: 'Svar', lgElim: 'Stryk',
        hs: 'Nästa hint:', hsAdv: 'mest lärorika tekniken', hsSimple: 'lättaste tekniken', hsTip: 'Vilket steg nästa hint väljer: det lättaste, eller den mest lärorika tekniken som finns' }
};

const TIER_NAMES = { sv: { easy: 'Lätt', medium: 'Medel', hard: 'Svår' }, en: { easy: 'Easy', medium: 'Medium', hard: 'Hard' } };

// ---- Print dialog texts ----
const PR_T = {
  en: { title: 'Print puzzles', pages: 'Pages (6 puzzles each)', size: 'Size', diff: 'Difficulty', sol: 'Include solution pages', cand: 'Pencil in all candidates', gen: 'Create puzzles', print: 'Print', close: 'Close',
        busy: (i, n) => `Creating puzzle ${i} of ${n}...`, ready: (n) => `${n} puzzles ready. Check the preview, then press Print.`, sheet: 'Puzzle', solPage: 'Solutions', page: 'Page',
        hint: 'Tip: choose A4, portrait, and scale 100% in the print dialog.' },
  sv: { title: 'Skriv ut pussel', pages: 'Sidor (6 pussel per sida)', size: 'Storlek', diff: 'Svårighet', sol: 'Ta med lösningssidor', cand: 'Förifyll alla kandidater', gen: 'Skapa pussel', print: 'Skriv ut', close: 'Stäng',
        busy: (i, n) => `Skapar pussel ${i} av ${n}...`, ready: (n) => `${n} pussel klara. Titta på förhandsvisningen och tryck sedan på Skriv ut.`, sheet: 'Pussel', solPage: 'Lösningar', page: 'Sida',
        hint: 'Tips: välj A4, stående och skala 100 % i utskriftsdialogen.' }
};
