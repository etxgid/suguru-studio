/* SuguruEngine: explainable logical solver for Suguru / Tectonic.
 * Pure (no DOM). Rules: a region of n cells holds 1..n once each; equal digits may not
 * touch, including diagonally, even across region borders.
 * A deduction is a plain object that drives both the text and the board highlighting. */
var SuguruEngine = (function () {
  'use strict';

  // ---------- model ----------
  function createModel(regions, rows, cols) {
    var n = rows * cols, idMap = new Map(), ids = [];
    var regionOf = new Int32Array(n);
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var id = regions[r][c];
      if (!idMap.has(id)) { idMap.set(id, ids.length); ids.push(id); }
      regionOf[r * cols + c] = idMap.get(id);
    }
    var regionCells = ids.map(function () { return []; });
    for (var i = 0; i < n; i++) regionCells[regionOf[i]].push(i);
    var size = regionCells.map(function (a) { return a.length; });
    var nbrs = [];
    for (var r2 = 0; r2 < rows; r2++) for (var c2 = 0; c2 < cols; c2++) {
      var list = [];
      for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        var nr = r2 + dr, nc = c2 + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) list.push(nr * cols + nc);
      }
      nbrs.push(list);
    }
    return { rows: rows, cols: cols, n: n, regionOf: regionOf, regionCells: regionCells, size: size, nbrs: nbrs };
  }

  function bits(mask) { var out = []; for (var d = 1; mask >> (d - 1); d++) if (mask & (1 << (d - 1))) out.push(d); return out; }
  function touches(m, a, b) { return a !== b && Math.abs(((a / m.cols) | 0) - ((b / m.cols) | 0)) <= 1 && Math.abs(a % m.cols - b % m.cols) <= 1; }

  // Candidates from placed digits (rules only) minus eliminations proven earlier.
  function candidates(m, vals, proven) {
    var cand = new Uint16Array(m.n);
    for (var i = 0; i < m.n; i++) {
      if (vals[i] !== 0) continue;
      var reg = m.regionOf[i], mask = (1 << m.size[reg]) - 1, j, v;
      var rc = m.regionCells[reg];
      for (var k = 0; k < rc.length; k++) { v = vals[rc[k]]; if (v > 0) mask &= ~(1 << (v - 1)); }
      var nb = m.nbrs[i];
      for (var k2 = 0; k2 < nb.length; k2++) { v = vals[nb[k2]]; if (v > 0) mask &= ~(1 << (v - 1)); }
      if (proven) mask &= ~proven[i];
      cand[i] = mask;
    }
    return cand;
  }

  function regionHas(m, vals, reg, d) {
    var rc = m.regionCells[reg];
    for (var k = 0; k < rc.length; k++) if (vals[rc[k]] === d) return true;
    return false;
  }

  // ---------- finders (one per technique, easiest first) ----------
  function findNakedSingles(m, vals, cand) {
    var out = [];
    for (var i = 0; i < m.n; i++) {
      var cm = cand[i];
      if (vals[i] === 0 && cm !== 0 && (cm & (cm - 1)) === 0)
        out.push({ tech: 'naked_single', type: 'place', cell: i, digit: bits(cm)[0], region: m.regionOf[i] });
    }
    return out;
  }

  function findHiddenSingles(m, vals, cand) {
    var out = [];
    for (var R = 0; R < m.regionCells.length; R++) {
      var rc = m.regionCells[R];
      for (var d = 1; d <= m.size[R]; d++) {
        if (regionHas(m, vals, R, d)) continue;
        var spots = rc.filter(function (i) { return vals[i] === 0 && (cand[i] & (1 << (d - 1))); });
        if (spots.length === 1) {
          var cm = cand[spots[0]];
          if ((cm & (cm - 1)) === 0) continue; // already a naked single
          out.push({ tech: 'hidden_single', type: 'place', cell: spots[0], digit: d, region: R });
        }
      }
    }
    return out;
  }

  function findNeighbourElims(m, vals, cand) {
    var out = [];
    for (var R = 0; R < m.regionCells.length; R++) {
      var rc = m.regionCells[R];
      for (var d = 1; d <= m.size[R]; d++) {
        if (regionHas(m, vals, R, d)) continue;
        var bit = 1 << (d - 1);
        var spots = rc.filter(function (i) { return vals[i] === 0 && (cand[i] & bit); });
        if (spots.length < 2) continue;
        var elims = [];
        var firstNb = m.nbrs[spots[0]];
        for (var q = 0; q < firstNb.length; q++) {
          var x = firstNb[q];
          if (m.regionOf[x] === R || vals[x] !== 0 || !(cand[x] & bit)) continue;
          if (spots.every(function (s) { return touches(m, s, x); })) elims.push(x);
        }
        if (elims.length) out.push({ tech: 'neighbour_elim', type: 'elim', region: R, digit: d, spots: spots, elims: elims });
      }
    }
    return out;
  }

  function combos(arr, k) {
    var out = [];
    (function rec(start, cur) {
      if (cur.length === k) { out.push(cur.slice()); return; }
      for (var i = start; i < arr.length; i++) { cur.push(arr[i]); rec(i + 1, cur); cur.pop(); }
    })(0, []);
    return out;
  }
  function popcount(x) { var n = 0; while (x) { x &= x - 1; n++; } return n; }

  // Pairs and triples inside one region. Naked: k cells whose candidates together hold only k digits, so those
  // digits are used up and go from the region's other cells. Hidden: k digits that fit in only k cells, so those
  // cells keep nothing else. A deduction carries `removals` = [{cell, digits}], `cells` = the k cells, `digits`.
  function findSubsets(k) {
    return function (m, vals, cand) {
      var out = [];
      var open = [];
      for (var q = 0; q < m.n; q++) if (vals[q] === 0 && popcount(cand[q]) >= 2) open.push(q);
      function distinct(a, b) { return m.regionOf[a] === m.regionOf[b] || touches(m, a, b); }
      // naked: k cells that must all differ (same region or touching) holding only k digits between them
      var dist = {};
      open.forEach(function (a) { dist[a] = open.filter(function (b) { return b > a && distinct(a, b); }); });
      open.forEach(function (a) {
        dist[a].forEach(function (b, bi) {
          var cs = [a, b];
          if (k === 3) { dist[a].slice(bi + 1).forEach(function (c3) { if (distinct(b, c3)) nakedTry([a, b, c3]); }); }
          else nakedTry(cs);
        });
      });
      function nakedTry(cs) {
        var u = 0; cs.forEach(function (i) { u |= cand[i]; });
        if (popcount(u) !== k) return;
        var rem = [];
        for (var x = 0; x < m.n; x++) {
          if (vals[x] !== 0 || cs.indexOf(x) >= 0 || !(cand[x] & u)) continue;
          if (cs.every(function (cc) { return distinct(x, cc); })) rem.push({ cell: x, digits: bits(cand[x] & u) });
        }
        if (rem.length) out.push(subsetDed(k === 2 ? 'naked_pair' : 'naked_triple', k, m.regionOf[cs[0]], cs, bits(u), rem, cs.every(function (c) { return m.regionOf[c] === m.regionOf[cs[0]]; })));
      }
      for (var R = 0; R < m.regionCells.length; R++) {
        var empties = m.regionCells[R].filter(function (i) { return vals[i] === 0 && cand[i] !== 0; });
        if (empties.length <= k) continue;
        var missing = [];
        for (var d = 1; d <= m.size[R]; d++) if (!regionHas(m, vals, R, d)) missing.push(d);
        var spotsOf = {};
        missing.forEach(function (d) { spotsOf[d] = empties.filter(function (i) { return cand[i] & (1 << (d - 1)); }); });
        var usable = missing.filter(function (d) { return spotsOf[d].length >= 2; });
        combos(usable, k).forEach(function (ds) {
          var cs = [], dm = 0;
          ds.forEach(function (d) { dm |= 1 << (d - 1); spotsOf[d].forEach(function (i) { if (cs.indexOf(i) < 0) cs.push(i); }); });
          if (cs.length !== k) return;
          cs.sort(function (a, b) { return a - b; });
          var rem = [];
          cs.forEach(function (i) { if (cand[i] & ~dm) rem.push({ cell: i, digits: bits(cand[i] & ~dm) }); });
          if (rem.length) out.push(subsetDed(k === 2 ? 'hidden_pair' : 'hidden_triple', k, R, cs, ds, rem, true));
        });
      }
      return out;
    };
  }
  function subsetDed(tech, k, R, cs, ds, rem, same) {
    return { tech: tech, type: 'elim', size: k, region: R, sameRegion: same, cells: cs, digits: ds, removals: rem, spots: cs, elims: rem.map(function (r) { return r.cell; }) };
  }

  var FINDERS = [findNakedSingles, findHiddenSingles, findNeighbourElims, findSubsets(2), findSubsets(3)];
  var TECH_ORDER = ['naked_single', 'hidden_single', 'neighbour_elim', 'pair', 'triple'];
  function techLevel(t) { return t === 'naked_single' ? 0 : t === 'hidden_single' ? 1 : t === 'neighbour_elim' ? 2 : /^(naked|hidden)_pair$/.test(t) ? 3 : /^(naked|hidden)_triple$/.test(t) ? 4 : -1; }
  function isSubset(t) { return techLevel(t) >= 3; }

  function distance(m, ded, prefer) {
    if (prefer == null || prefer < 0) return 0;
    var cells = ded.type === 'place' ? [ded.cell] : ded.spots.concat(ded.elims);
    var pr = (prefer / m.cols) | 0, pc = prefer % m.cols, best = 1e9;
    cells.forEach(function (i) { best = Math.min(best, Math.max(Math.abs(((i / m.cols) | 0) - pr), Math.abs(i % m.cols - pc))); });
    return best;
  }

  // The simplest next step; among equals, the one nearest `prefer` (a cell index) if given.
  function nextStep(m, vals, cand, prefer, maxTech) {
    var lim = maxTech == null ? FINDERS.length - 1 : maxTech;
    for (var f = 0; f <= lim; f++) {
      var found = FINDERS[f](m, vals, cand);
      if (!found.length) continue;
      if (prefer != null && prefer >= 0) found.sort(function (a, b) { return distance(m, a, prefer) - distance(m, b, prefer); });
      return found[0];
    }
    return null;
  }

  // All available steps, grouped by technique tier.
  function allSteps(m, vals, cand) { return FINDERS.map(function (f) { return f(m, vals, cand); }); }
  function involves(ded, cell) {
    return ded.type === 'place' ? ded.cell === cell : (ded.spots.indexOf(cell) >= 0 || ded.elims.indexOf(cell) >= 0);
  }
  // Pick the hint. opts.prefer: selected cell (hint about that cell if any step touches it);
  // opts.mode: 'simple' = easiest technique first, 'advanced' = most advanced technique available.
  function chooseStep(m, vals, cand, opts) {
    opts = opts || {};
    var tiers = allSteps(m, vals, cand), prefer = opts.prefer != null ? opts.prefer : -1, k;
    if (prefer >= 0) {
      for (k = 0; k < tiers.length; k++) {
        var hit = tiers[k].filter(function (d) { return involves(d, prefer); });
        if (hit.length) return hit[0];
      }
    }
    var order = opts.mode === 'advanced' ? [4, 3, 2, 1, 0] : [0, 1, 2, 3, 4];
    for (var q = 0; q < order.length; q++) {
      var list = tiers[order[q]];
      if (list.length) {
        if (prefer >= 0) list.sort(function (a, b) { return distance(m, a, prefer) - distance(m, b, prefer); });
        return list[0];
      }
    }
    return null;
  }

  function applyStep(m, vals, proven, ded) {
    if (ded.type === 'place') vals[ded.cell] = ded.digit;
    else if (ded.removals) ded.removals.forEach(function (r) { r.digits.forEach(function (d) { proven[r.cell] |= 1 << (d - 1); }); });
    else ded.elims.forEach(function (x) { proven[x] |= 1 << (ded.digit - 1); });
  }

  // Full logical solve (used by tests and difficulty grading). maxTech limits techniques (index into TECH_ORDER).
  function solveLogically(m, startVals, maxTech) {
    var vals = Int8Array.from(startVals), proven = new Uint16Array(m.n), steps = [], hardest = -1;
    for (;;) {
      var cand = candidates(m, vals, proven);
      var ded = nextStep(m, vals, cand, -1, maxTech);
      if (!ded) break;
      steps.push(ded);
      hardest = Math.max(hardest, techLevel(ded.tech));
      applyStep(m, vals, proven, ded);
    }
    var solved = true;
    for (var i = 0; i < m.n; i++) if (vals[i] === 0) solved = false;
    var elimSteps = steps.filter(function (d) { return d.tech === 'neighbour_elim'; }).length;
    var subsetSteps = steps.filter(function (d) { return isSubset(d.tech); }).length;
    return { solved: solved, vals: vals, proven: proven, steps: steps, elimSteps: elimSteps, subsetSteps: subsetSteps, hardest: hardest >= 0 ? TECH_ORDER[hardest] : null };
  }

  // Difficulty by technique: easy = singles only, medium = needs neighbour elimination, hard = needs a pair or triple.
  function tierOf(elimSteps, subsetSteps) { return subsetSteps > 0 ? 'hard' : elimSteps === 0 ? 'easy' : 'medium'; }

  // Make a unique puzzle solvable by logic: while the engine is stuck, reveal the solution digit of the
  // most constrained empty cell as an extra given. Uniqueness is kept (only solution digits are added).
  function repairAndGrade(m, givenVals, solution, maxTech) {
    var g = Int8Array.from(givenVals), added = 0;
    for (;;) {
      var r = solveLogically(m, g, maxTech);
      if (r.solved) return { givens: g, added: added, elimSteps: r.elimSteps, subsetSteps: r.subsetSteps, steps: r.steps.length, hardest: r.hardest, tier: tierOf(r.elimSteps, r.subsetSteps) };
      var cand = candidates(m, r.vals, r.proven), best = -1, bc = 99;
      for (var i = 0; i < m.n; i++) if (r.vals[i] === 0) {
        var pc = bits(cand[i]).length;
        if (pc < bc) { bc = pc; best = i; }
      }
      // reveal in the original givens: the cell is empty there too (placed digits are not givens)
      g[best] = solution[best]; added++;
    }
  }

  // ---------- mistakes ----------
  // Returns a deduction-like object of type 'mistake', or null.
  function findMistake(m, vals, cand, solution, givens) {
    var i, j;
    for (i = 0; i < m.n; i++) {
      var v = vals[i];
      if (v === 0) continue;
      var reg = m.regionOf[i];
      if (v > m.size[reg]) return { tech: 'conflict', type: 'mistake', kind: 'toobig', cells: [i], digit: v, region: reg };
      var rc = m.regionCells[reg];
      for (var k = 0; k < rc.length; k++) { j = rc[k]; if (j > i && vals[j] === v) return { tech: 'conflict', type: 'mistake', kind: 'region', cells: [i, j], digit: v, region: reg }; }
      var nb = m.nbrs[i];
      for (var k2 = 0; k2 < nb.length; k2++) { j = nb[k2]; if (j > i && vals[j] === v) return { tech: 'conflict', type: 'mistake', kind: 'touch', cells: [i, j], digit: v, region: reg }; }
    }
    if (solution) {
      for (i = 0; i < m.n; i++) if (vals[i] !== 0 && vals[i] !== solution[i] && !(givens && givens[i]))
        return { tech: 'wrong', type: 'mistake', cells: [i], digit: vals[i], region: m.regionOf[i] };
    }
    for (i = 0; i < m.n; i++) if (vals[i] === 0 && cand[i] === 0)
      return { tech: 'deadend', type: 'mistake', kind: 'nocand', cells: [i], region: m.regionOf[i] };
    for (var R = 0; R < m.regionCells.length; R++) {
      for (var d = 1; d <= m.size[R]; d++) {
        if (regionHas(m, vals, R, d)) continue;
        var any = m.regionCells[R].some(function (c) { return vals[c] === 0 && (cand[c] & (1 << (d - 1))); });
        if (!any) return { tech: 'deadend', type: 'mistake', kind: 'nospot', cells: m.regionCells[R].slice(), region: R, digit: d };
      }
    }
    return null;
  }

  // ---------- explanations ----------
  var TITLES = {
    en: ['Nudge', 'Where to look', 'The idea', 'Candidates', 'The move'],
    sv: ['Liten ledtråd', 'Var du ska titta', 'Så tänker du', 'Möjliga siffror', 'Så gör du']
  };

  var CARDS = {
    naked_single: {
      name: { en: 'Naked single', sv: 'Bara en siffra passar' },
      when: { en: 'Any time an empty cell has run out of alternatives.', sv: 'När en tom ruta bara kan vara en enda siffra.' },
      spot: { en: 'Strike the digits already used in the cell\'s region and in the 8 cells touching it. If one digit is left, that is your single.', sv: 'Titta på en tom ruta. Vilka siffror finns redan i dess område? Vilka finns i rutorna som rör vid den (även i hörnen)? Stryk dem. Om bara en siffra blir över är det den.' },
      why: { en: 'Every cell must hold some digit. If all but one are impossible, the last one has to be it.', sv: 'Rutan måste ha någon siffra. Om alla andra är omöjliga måste det bli den sista.' }
    },
    hidden_single: {
      name: { en: 'Hidden single in a region', sv: 'Enda platsen i området' },
      when: { en: 'When a region still misses a digit.', sv: 'När ett område saknar en siffra.' },
      spot: { en: 'Pick a digit the region still needs and check each empty cell of the region: is it blocked by a neighbour or already ruled out? If only one cell is left, the digit goes there.', sv: 'Välj en siffra som området ännu saknar. Gå igenom områdets tomma rutor och se var siffran inte kan stå, för att den redan finns i området eller i en ruta som rör vid rutan. Om bara en ruta är kvar är det dit siffran ska.' },
      why: { en: 'A region of n cells must contain every digit from 1 to n exactly once, so a missing digit has to go somewhere. If only one cell can take it, it goes there.', sv: 'Ett område med n rutor ska ha siffrorna 1 till n, en av varje. Siffran som saknas måste stå någonstans. Om bara en ruta kan ta den måste den stå där.' }
    },
    neighbour_elim: {
      name: { en: 'Neighbour elimination', sv: 'Stryk med hjälp av grannar' },
      when: { en: 'When a digit a region still needs can only go in a few cells, and all of them touch the same cell outside the region.', sv: 'När en siffra som området behöver bara kan stå i några få rutor, och en ruta utanför området rör vid alla dem.' },
      spot: { en: 'Take a digit the region still needs and mark every cell where it can still go. Look for an empty cell outside the region that touches all of them (diagonals count).', sv: 'Välj en siffra som området ännu saknar och markera alla rutor där den kan stå. Leta efter en tom ruta utanför området som rör vid alla de rutorna (hörn räknas).' },
      why: { en: 'The digit must end up in one of those cells. Wherever it lands, it touches the outside cell, and touching cells may not hold the same digit. So the outside cell can never be that digit.', sv: 'Siffran måste stå i en av de rutorna. Vilken den än väljer rör den vid rutan utanför, och rutor som rör vid varandra får inte ha samma siffra. Då kan rutan utanför aldrig vara den siffran.' }
    }
  };

  function subsetCard(kind, n) {
    var N = { 2: ['pair', 'två'], 3: ['triple', 'tre'] }[n];
    if (kind === 'naked') return {
      name: { en: 'Naked ' + N[0], sv: N[1][0].toUpperCase() + N[1].slice(1) + ' rutor delar ' + N[1] + ' siffror' },
      when: { en: 'When ' + n + ' cells that must all differ (same region, or touching) have candidates among only ' + n + ' digits, and a cell that sees all of them still lists those digits.', sv: 'När ' + n + ' rutor som inte kan ha samma siffra (de ligger i samma område eller rör vid varandra) tillsammans bara kan vara ' + n + ' olika siffror, och en annan ruta som ligger intill eller i samma område som alla dem fortfarande kan vara de siffrorna.' },
      spot: { en: 'Look for ' + n + ' empty cells that cannot repeat each other (in one region, or touching, such as a 2×2 block) whose candidates together are just ' + n + ' different digits.', sv: 'Leta efter ' + n + ' tomma rutor som inte kan ha samma siffra (samma område, eller de rör vid varandra, till exempel i ett 2×2-block). Skriv upp vilka siffror de kan vara. Är det bara ' + n + ' olika siffror tillsammans har du hittat dem.' },
      why: { en: 'The ' + n + ' cells have to use up those ' + n + ' digits between them, so any cell that sees all of them can hold none of those digits.', sv: 'De ' + n + ' rutorna måste dela på de ' + n + ' siffrorna, en var. Då finns siffrorna inte kvar för någon annan ruta som ligger intill eller i samma område som alla dem.' }
    };
    return {
      name: { en: 'Hidden ' + N[0], sv: N[1][0].toUpperCase() + N[1].slice(1) + ' siffror som bara passar på ' + N[1] + ' platser' },
      when: { en: 'When ' + n + ' digits a region still needs fit in only ' + n + ' cells, and those cells list other digits too.', sv: 'När ' + n + ' siffror som området behöver bara kan stå i ' + n + ' rutor, och de rutorna även kan vara andra siffror.' },
      spot: { en: 'For the digits a region still needs, mark where each can go. Look for ' + n + ' digits that together use only ' + n + ' cells.', sv: 'Markera var varje siffra som området saknar kan stå. Leta efter ' + n + ' siffror som tillsammans bara kan stå i ' + n + ' rutor.' },
      why: { en: 'Those ' + n + ' digits must go in those ' + n + ' cells, one each, so every other candidate in those cells can be removed.', sv: 'De ' + n + ' siffrorna måste stå i just de ' + n + ' rutorna, en var. Därför kan inga andra siffror stå där, och de kan strykas.' }
    };
  }
  CARDS.naked_pair = subsetCard('naked', 2); CARDS.naked_triple = subsetCard('naked', 3);
  CARDS.hidden_pair = subsetCard('hidden', 2); CARDS.hidden_triple = subsetCard('hidden', 3);

  var POS = {
    en: [['in the upper left', 'at the top', 'in the upper right'], ['on the left', 'in the middle', 'on the right'], ['in the lower left', 'at the bottom', 'in the lower right']],
    sv: [['uppe till vänster', 'uppe i mitten', 'uppe till höger'], ['mitt till vänster', 'i mitten', 'mitt till höger'], ['nere till vänster', 'nere i mitten', 'nere till höger']]
  };

  function explain(m, vals, cand, ded, lang) {
    lang = lang === 'sv' ? 'sv' : 'en';
    var P = function (en, sv) { return lang === 'sv' ? sv : en; };
    function cn(i) { return P('row ' + (((i / m.cols) | 0) + 1) + ', column ' + (i % m.cols + 1), 'rad ' + (((i / m.cols) | 0) + 1) + ', kolumn ' + (i % m.cols + 1)); }
    function list(a) {
      a = a.map(String);
      if (a.length <= 1) return a.join('');
      return a.slice(0, -1).join(', ') + P(' and ', ' och ') + a[a.length - 1];
    }
    function cells(a) { return list(a.map(cn)); }
    function regDesc(R) {
      var rc = m.regionCells[R], sr = 0, sc = 0;
      rc.forEach(function (i) { sr += ((i / m.cols) | 0) + 0.5; sc += i % m.cols + 0.5; });
      var pr = Math.min(2, Math.floor(sr / rc.length / m.rows * 3)), pc = Math.min(2, Math.floor(sc / rc.length / m.cols * 3));
      var s = rc.length, pos = POS[lang][pr][pc];
      return P('the ' + s + '-cell region ' + pos, 'området med ' + s + (s === 1 ? ' ruta ' : ' rutor ') + pos);
    }
    function whyNot(i, d) {
      var reg = m.regionOf[i], rc = m.regionCells[reg], k, j;
      for (k = 0; k < rc.length; k++) if (vals[rc[k]] === d) return { kind: 'region', cell: rc[k] };
      for (k = 0; k < m.nbrs[i].length; k++) { j = m.nbrs[i][k]; if (vals[j] === d) return { kind: 'touch', cell: j }; }
      return { kind: 'deduced' };
    }
    function reasonText(w, d) {
      if (w.kind === 'region') return P('a ' + d + ' is already in this region (' + cn(w.cell) + ')', d + ' finns redan i området (' + cn(w.cell) + ')');
      if (w.kind === 'touch') return P('it touches a ' + d + ' (' + cn(w.cell) + ')', 'rutan rör vid en ' + d + ' (' + cn(w.cell) + ')');
      return P('ruled out by an earlier step', 'redan struken i ett tidigare steg');
    }
    function lv(body, marks, extra) {
      var o = { body: body, marks: marks || {}, cands: [], strike: {}, key: {}, items: [], action: null };
      for (var k in (extra || {})) o[k] = extra[k];
      return o;
    }
    function causeOf(ws) { var s = []; ws.forEach(function (w) { if (w.cell != null && s.indexOf(w.cell) < 0) s.push(w.cell); }); return s; }

    var out = { tech: ded.tech, titles: TITLES[lang], card: null, levels: [], ded: ded };
    var card = CARDS[ded.tech];
    if (card) out.card = { name: card.name[lang], when: card.when[lang], spot: card.spot[lang], why: card.why[lang] };
    var R = ded.region, rc = m.regionCells[R], s = m.size[R];

    if (ded.tech === 'naked_single') {
      var t = ded.cell, d = ded.digit, ex = [], ws = [];
      for (var e = 1; e <= s; e++) if (e !== d) { var w = whyNot(t, e); ex.push(e); ws.push(w); }
      var causes = causeOf(ws);
      var strike = {}; strike[t] = ex;
      var items = ex.map(function (e2, k) { return '<b>' + e2 + '</b>: ' + reasonText(ws[k], e2); });
      out.levels = [
        lv(P('Take a look at ' + regDesc(R) + '. One of its empty cells has only a single possibility left.', 'Titta på ' + regDesc(R) + '. En av de tomma rutorna där kan bara vara en enda siffra.'), { focus: rc }),
        lv(P('The cell at <b>' + cn(t) + '</b> is the one to study. Its answer depends on the digits already in its region and in the 8 cells touching it. Which digits from 1 to ' + s + ' are used up there?',
             'Titta på rutan <b>' + cn(t) + '</b>. Vilka siffror mellan 1 och ' + s + ' finns redan i dess område, eller i rutorna som rör vid den (även i hörnen)? De kan inte stå här.'),
           { focus: rc, look: [t], ring: m.nbrs[t], cause: causes }),
        lv(P('Two rules decide this cell: each digit 1 to ' + s + ' appears once in the region, and equal digits may not touch. That rules out <b>' + list(ex) + '</b>. Only one digit survives.',
             'Två regler gäller: varje siffra från 1 till ' + s + ' finns bara en gång i området, och lika siffror får inte röra vid varandra. Därför kan rutan inte vara <b>' + list(ex) + '</b>. Bara en siffra är kvar.'),
           { focus: rc, look: [t], cause: causes }),
        lv(P('Here is what is left in <b>' + cn(t) + '</b> and why the others are out. Which digit remains?', 'Här ser du vilka siffror som är kvar i <b>' + cn(t) + '</b>, och varför de andra är borta. Vilken siffra är kvar?'),
           { focus: rc, look: [t], cause: causes }, { cands: [t], strike: strike, items: items }),
        lv(P('Place <b>' + d + '</b> at <b>' + cn(t) + '</b>. Every other digit is blocked, so ' + d + ' is the only valid choice.', 'Skriv <b>' + d + '</b> i <b>' + cn(t) + '</b>. Alla andra siffror är omöjliga här, så det måste bli ' + d + '.'),
           { answer: [t], cause: causes }, { cands: [t], strike: strike, key: (function () { var k = {}; k[t] = [d]; return k; })(), items: items, action: { kind: 'place', cell: t, digit: d } })
      ];
    } else if (ded.tech === 'hidden_single') {
      var t2 = ded.cell, d2 = ded.digit;
      var others = rc.filter(function (i) { return vals[i] === 0 && i !== t2; });
      var ws2 = others.map(function (i) { return whyNot(i, d2); });
      var causes2 = causeOf(ws2);
      var missing = []; for (var q = 1; q <= s; q++) if (!regionHas(m, vals, R, q)) missing.push(q);
      var strike2 = {}; others.forEach(function (i) { strike2[i] = [d2]; });
      var key2 = {}; key2[t2] = [d2];
      var items2 = others.map(function (i, k) { return '<b>' + cn(i) + '</b>: ' + reasonText(ws2[k], d2); });
      var empties = rc.filter(function (i) { return vals[i] === 0; });
      out.levels = [
        lv(P('Take a look at ' + regDesc(R) + '. One of the digits it still needs can only go in a single cell.', 'Titta på ' + regDesc(R) + '. En siffra som området saknar kan bara stå i en enda av rutorna.'), { focus: rc }),
        lv(P('This region still needs <b>' + list(missing) + '</b>. For each of those digits, check which empty cells could still take it. Watch for digits sitting in touching cells.',
             'Området saknar ännu <b>' + list(missing) + '</b>. Välj en av siffrorna och se i vilka tomma rutor den kan stå. Den kan inte stå i en ruta som rör vid en likadan siffra.'),
           { focus: rc }),
        lv(P('Take the digit <b>' + d2 + '</b>. It must appear in this region exactly once. In the hatched cells it is blocked, so only one cell is left that can hold it.',
             'Ta siffran <b>' + d2 + '</b>. Området måste ha den en gång. I de streckade rutorna kan den inte stå, så bara en ruta är kvar.'),
           { focus: rc, blocked: others, cause: causes2 }),
        lv(P('Candidates of the region. Only one cell still lists <b>' + d2 + '</b>. Why is it gone from the others?', 'Här är de möjliga siffrorna i området. Bara en ruta har kvar <b>' + d2 + '</b>. Varför är den struken i de andra?'),
           { focus: rc, blocked: others, cause: causes2 }, { cands: empties, strike: strike2, key: key2, items: items2 }),
        lv(P('Place <b>' + d2 + '</b> at <b>' + cn(t2) + '</b>. The region needs a ' + d2 + ' and this is the only cell that can take it.', 'Skriv <b>' + d2 + '</b> i <b>' + cn(t2) + '</b>. Området behöver en ' + d2 + ', och det här är den enda rutan där den kan stå.'),
           { answer: [t2], blocked: others, cause: causes2 }, { cands: empties, strike: strike2, key: key2, items: items2, action: { kind: 'place', cell: t2, digit: d2 } })
      ];
    } else if (ded.tech === 'neighbour_elim') {
      var d3 = ded.digit, S = ded.spots, E = ded.elims;
      var strike3 = {}, key3 = {};
      E.forEach(function (x) { strike3[x] = [d3]; });
      S.forEach(function (x) { key3[x] = [d3]; });
      var one = E.length === 1;
      var items3 = E.map(function (x) { return '<b>' + cn(x) + '</b>: ' + P('touches all of ' + cells(S), 'rör vid alla dessa: ' + cells(S)); });
      out.levels = [
        lv(P('Take a look at ' + regDesc(R) + '. A digit it still needs has only a few places left, and they all sit close together.', 'Titta på ' + regDesc(R) + '. En siffra som området saknar kan bara stå på några få platser, och de ligger alla nära varandra.'), { focus: rc }),
        lv(P('Find a digit this region still needs that fits in only ' + S.length + ' cells. Then look at ' + (one ? 'the cell at <b>' + cn(E[0]) + '</b>' : 'the marked cells <b>' + cells(E) + '</b>') + ' outside the region: does ' + (one ? 'it' : 'each of them') + ' touch all of those cells?',
             'Hitta en siffra som området saknar och som bara kan stå i ' + S.length + ' rutor. Titta sedan på ' + (one ? 'rutan <b>' + cn(E[0]) + '</b>' : 'de markerade rutorna <b>' + cells(E) + '</b>') + ' utanför området: rör ' + (one ? 'den' : 'var och en') + ' vid alla de rutorna?'),
           { focus: rc, look: E }),
        lv(P('The digit <b>' + d3 + '</b> must go in one of the blue cells (' + cells(S) + '). ' + (one ? 'The cell' : 'Each marked cell') + ' <b>' + cells(E) + '</b> touches every one of them. Wherever the ' + d3 + ' lands, it would touch ' + (one ? 'that cell' : 'these cells') + ', and touching cells cannot match. So ' + d3 + ' can be removed there.',
             'Siffran <b>' + d3 + '</b> måste stå i en av de blå rutorna (' + cells(S) + '). ' + (one ? 'Rutan' : 'Varje markerad ruta') + ' <b>' + cells(E) + '</b> rör vid alla de blå rutorna. Vilken blå ruta ' + d3 + ' än hamnar i, rör den vid ' + (one ? 'den rutan' : 'dessa rutor') + ', och rutor som rör vid varandra kan inte ha samma siffra. Därför kan ' + d3 + ' strykas där.'),
           { focus: rc, cause: S, elim: E }),
        lv(P('In the blue cells <b>' + d3 + '</b> is still possible. In the red cells it is not, because of this: ', 'I de blå rutorna kan <b>' + d3 + '</b> fortfarande stå. I de röda kan den inte det, eftersom: ') , { focus: rc, cause: S, elim: E }, { cands: S.concat(E), strike: strike3, key: key3, items: items3 }),
        lv(P('Remove <b>' + d3 + '</b> from the candidates at <b>' + cells(E) + '</b>. It cannot go there, whichever cell in the region ends up with the ' + d3 + '.', 'Stryk <b>' + d3 + '</b> bland de möjliga siffrorna i <b>' + cells(E) + '</b>. Den kan inte stå där, oavsett vilken ruta i området som får ' + d3 + '.'),
           { cause: S, elim: E }, { cands: S.concat(E), strike: strike3, key: key3, items: items3, action: { kind: 'elim', cells: E, digit: d3, removals: E.map(function (x) { return { cell: x, digits: [d3] }; }) } })
      ];
    } else if (isSubset(ded.tech)) {
      var kk = ded.size, SC = ded.cells, DG = ded.digits, RM = ded.removals, hidden = ded.tech.indexOf('hidden') === 0;
      var nm = P(kk === 2 ? 'pair' : 'triple', kk === 2 ? 'paret' : 'trion');
      var strikeS = {}, keyS = {}, itemsS = [], RC = RM.map(function (r) { return r.cell; });
      RM.forEach(function (r) { strikeS[r.cell] = r.digits; });
      if (hidden) {
        SC.forEach(function (i) { keyS[i] = DG; });
        itemsS = RM.map(function (r) { return '<b>' + cn(r.cell) + '</b>: ' + P('can drop ' + list(r.digits) + ', the digits ' + list(DG) + ' must use these cells', '' + list(r.digits) + ' kan strykas, för siffrorna ' + list(DG) + ' måste stå i de blå rutorna'); });
      } else {
        SC.forEach(function (i) { keyS[i] = bits(cand[i]); });
        itemsS = RM.map(function (r) { return '<b>' + cn(r.cell) + '</b>: ' + P('cannot hold ' + list(r.digits) + ', used up by ' + cells(SC), 'kan inte vara ' + list(r.digits) + ', för de siffrorna tas av ' + cells(SC)); });
      }
      var showCells = SC.concat(RC);
      out.levels = hidden ? [
        lv(P('Take a look at ' + regDesc(R) + '. A few of the digits it still needs have very few places left, and they share the same cells.', 'Titta på ' + regDesc(R) + '. Några siffror som området saknar kan bara stå på ett fåtal platser, och de delar på samma rutor.'), { focus: rc }),
        lv(P('Find ' + kk + ' digits in this region that between them fit in only ' + kk + ' cells. Mark where each digit can still go and compare.', 'Hitta ' + kk + ' siffror i området som tillsammans bara kan stå i ' + kk + ' rutor. Markera var varje siffra kan stå och jämför.'), { focus: rc, look: SC }),
        lv(P('The digits <b>' + list(DG) + '</b> can only go in <b>' + cells(SC) + '</b>. That is ' + kk + ' digits for ' + kk + ' cells, so these cells must hold exactly these digits. Any other candidate in them can be removed.', 'Siffrorna <b>' + list(DG) + '</b> kan bara stå i <b>' + cells(SC) + '</b>. Det är ' + kk + ' siffror och ' + kk + ' rutor, så rutorna måste ha just de siffrorna. Alla andra siffror i de rutorna kan strykas.'), { focus: rc, cause: SC, elim: RC }),
        lv(P('The blue digits are the hidden ' + nm + '. The red candidates cannot be right, because: ', 'De blå siffrorna hör ihop. De röda siffrorna kan inte stämma, eftersom: '), { focus: rc, cause: SC, elim: RC }, { cands: showCells, strike: strikeS, key: keyS, items: itemsS }),
        lv(P('Remove the red candidates. The hidden ' + nm + ' <b>' + list(DG) + '</b> at <b>' + cells(SC) + '</b> claims these cells.', 'Stryk de röda siffrorna. Siffrorna <b>' + list(DG) + '</b> tar upp rutorna <b>' + cells(SC) + '</b> helt.'), { cause: SC, elim: RC }, { cands: showCells, strike: strikeS, key: keyS, items: itemsS, action: { kind: 'elim', cells: RC, removals: RM } })
      ] : [
        lv(ded.sameRegion ? P('Take a look at ' + regDesc(R) + '. Some of its cells share the same few candidates.', 'Titta på ' + regDesc(R) + '. Några rutor där kan bara vara samma få siffror.')
                          : P('Look for cells that cannot repeat each other (they touch, or share a region) and share the same few candidates.', 'Leta efter rutor som inte kan ha samma siffra (de rör vid varandra eller ligger i samma område) och som kan vara samma få siffror.'),
           ded.sameRegion ? { focus: rc } : { look: SC }),
        lv(P('Find ' + kk + ' cells that all differ from each other (same region or touching) and whose candidates together are only ' + kk + ' different digits. Then check whether another cell that sees all of them still lists those digits.', 'Hitta ' + kk + ' rutor som alla måste ha olika siffror (samma område, eller de rör vid varandra) och som tillsammans bara kan vara ' + kk + ' olika siffror. Titta sedan om en annan ruta som ligger intill eller i samma område som alla dem fortfarande kan vara de siffrorna.'), { focus: ded.sameRegion ? rc : [], look: SC }),
        lv(P('The cells <b>' + cells(SC) + '</b> can only hold the digits <b>' + list(DG) + '</b>, and no two of them can be equal. That is ' + kk + ' cells for ' + kk + ' digits, so they use up all of them. A cell that ' + (ded.sameRegion ? 'shares the region with them' : 'touches or shares a region with every one of them') + ' cannot hold ' + list(DG) + '.', 'Rutorna <b>' + cells(SC) + '</b> kan bara vara <b>' + list(DG) + '</b>, och inga två av dem kan ha samma siffra. Det är ' + kk + ' rutor och ' + kk + ' siffror, så de tar alla siffrorna. En ruta som ' + (ded.sameRegion ? 'ligger i samma område som dem' : 'rör vid eller ligger i samma område som var och en av dem') + ' kan därför inte vara någon av siffrorna ' + list(DG) + '.'), { focus: ded.sameRegion ? rc : [], cause: SC, elim: RC }),
        lv(P('The blue cells form the naked ' + nm + '. The red candidates cannot be right, because: ', 'De blå rutorna hör ihop. De röda siffrorna kan inte stämma, eftersom: '), { focus: ded.sameRegion ? rc : [], cause: SC, elim: RC }, { cands: showCells, strike: strikeS, key: keyS, items: itemsS }),
        lv(P('Remove the red candidates. The naked ' + nm + ' <b>' + list(DG) + '</b> at <b>' + cells(SC) + '</b> uses those digits up for every cell that sees all of them.', 'Stryk de röda siffrorna. Siffrorna <b>' + list(DG) + '</b> i <b>' + cells(SC) + '</b> tas upp av de rutorna, så de kan inte stå i de andra rutorna som rör vid alla dem.'), { cause: SC, elim: RC }, { cands: showCells, strike: strikeS, key: keyS, items: itemsS, action: { kind: 'elim', cells: RC, removals: RM } })
      ];
    } else if (ded.tech === 'conflict') {
      var cs = ded.cells, dg = ded.digit;
      var what = ded.kind === 'toobig'
        ? P('The ' + dg + ' at ' + cn(cs[0]) + ' is too large: a region with ' + m.size[R] + ' cells only holds 1 to ' + m.size[R] + '.', 'Siffran ' + dg + ' på ' + cn(cs[0]) + ' är för stor: ett område med ' + m.size[R] + ' rutor kan bara ha siffrorna 1 till ' + m.size[R] + '.')
        : ded.kind === 'region'
          ? P('Two cells in the same region both hold ' + dg + ': ' + cells(cs) + '. A region holds each digit once.', 'Två rutor i samma område har siffran ' + dg + ': ' + cells(cs) + '. I ett område får varje siffra bara finnas en gång.')
          : P('Two touching cells both hold ' + dg + ': ' + cells(cs) + '. Equal digits may not touch, even diagonally.', 'Två rutor som rör vid varandra har siffran ' + dg + ': ' + cells(cs) + '. Lika siffror får inte röra vid varandra, inte heller i hörnen.');
      out.titles = TITLES[lang];
      out.card = null;
      out.levels = [
        lv(P('Something on the board breaks a rule. Take a look at ' + regDesc(R) + ' and its surroundings.', 'Något på brädet bryter mot en regel. Titta på ' + regDesc(R) + ' och rutorna runt omkring.'), { focus: m.regionCells[R] }),
        lv(P('The marked cells are involved. Which rule do they break?', 'De markerade rutorna är inblandade. Vilken regel bryter de mot?'), { focus: m.regionCells[R], look: cs }),
        lv(what, { look: cs }),
        lv(what + ' ' + P('One of them has to change.', 'En av dem måste ändras.'), { look: cs }),
        lv(P('Clear the entries you placed that are marked, or use Undo. Given clues cannot be changed.', 'Ta bort de markerade siffrorna du själv skrivit, eller tryck på Ångra. Givna siffror kan inte ändras.'), { elim: cs }, { action: { kind: 'clear', cells: cs } })
      ];
    } else if (ded.tech === 'wrong') {
      var c0 = ded.cells[0];
      out.levels = [
        lv(P('Something placed earlier does not fit. Take a look at ' + regDesc(R) + '.', 'Något du skrivit tidigare stämmer inte. Titta på ' + regDesc(R) + '.'), { focus: m.regionCells[R] }),
        lv(P('One entry in the marked region is not part of the solution. No rule is broken yet, so check the digits you placed.', 'En siffra i det markerade området är fel. Ingen regel är bruten ännu, så titta på siffrorna du skrivit där.'), { focus: m.regionCells[R] }),
        lv(P('The ' + ded.digit + ' at <b>' + cn(c0) + '</b> cannot be right: this puzzle has exactly one solution and it is not in it. It will eventually lead to a dead end.', 'Siffran ' + ded.digit + ' på <b>' + cn(c0) + '</b> är fel: pusslet har bara en lösning, och den siffran hör inte dit. Förr eller senare leder den till ett läge där det inte går att komma vidare.'), { look: [c0], focus: m.regionCells[R] }),
        lv(P('Try to see why ' + ded.digit + ' fails at <b>' + cn(c0) + '</b>: look at the candidates in its region and around it.', 'Försök se varför ' + ded.digit + ' inte passar på <b>' + cn(c0) + '</b>: titta på vilka siffror som kan stå i området och runt rutan.'), { look: [c0], ring: m.nbrs[c0] }),
        lv(P('Clear the ' + ded.digit + ' at <b>' + cn(c0) + '</b> and carry on from there.', 'Ta bort ' + ded.digit + ' från <b>' + cn(c0) + '</b> och fortsätt därifrån.'), { elim: [c0] }, { action: { kind: 'clear', cells: [c0] } })
      ];
    } else if (ded.tech === 'deadend') {
      var who = ded.kind === 'nocand'
        ? P('The cell at <b>' + cn(ded.cells[0]) + '</b> has no digit left that fits.', 'Rutan <b>' + cn(ded.cells[0]) + '</b> kan inte vara någon siffra.')
        : P('The digit <b>' + ded.digit + '</b> has nowhere left to go in ' + regDesc(R) + '.', 'Siffran <b>' + ded.digit + '</b> har ingen plats kvar i ' + regDesc(R) + '.');
      var tgt = ded.kind === 'nocand' ? ded.cells : [];
      var strikeD = {}, itemsD = [], causesD = [];
      if (ded.kind === 'nocand') {
        var ci = ded.cells[0], wsD = [], exD = [];
        for (var e4 = 1; e4 <= m.size[R]; e4++) { var w4 = whyNot(ci, e4); exD.push(e4); wsD.push(w4); itemsD.push('<b>' + e4 + '</b>: ' + reasonText(w4, e4)); }
        strikeD[ci] = exD; causesD = causeOf(wsD);
      }
      out.levels = [
        lv(P('The board has hit a dead end near ' + regDesc(R) + '. An earlier entry must be wrong.', 'Det har kört fast nära ' + regDesc(R) + '. En siffra du skrivit tidigare måste vara fel.'), { focus: m.regionCells[R] }),
        lv(who, { focus: m.regionCells[R], look: tgt }),
        lv(who + ' ' + P('That cannot happen in a valid solution, so at least one digit you placed nearby is wrong.', 'Det kan inte hända i en riktig lösning, så minst en siffra du skrivit i närheten är fel.'), { focus: m.regionCells[R], look: tgt, cause: causesD }),
        lv(who, { focus: m.regionCells[R], look: tgt, cause: causesD }, { cands: tgt, strike: strikeD, items: itemsD }),
        lv(P('Use Undo, or Check for Mistakes, to find the wrong entry. The cells marked blue are the ones blocking this spot.', 'Tryck på Ångra, eller Kolla, för att hitta den felaktiga siffran. De blå rutorna är de som spärrar platsen.'), { cause: causesD, look: tgt }, { action: null })
      ];
    }
    return out;
  }

  return {
    createModel: createModel, candidates: candidates, nextStep: nextStep, chooseStep: chooseStep, applyStep: applyStep,
    solveLogically: solveLogically, techLevel: techLevel, isSubset: isSubset, repairAndGrade: repairAndGrade, tierOf: tierOf, findMistake: findMistake, explain: explain,
    allSteps: allSteps, findNakedSingles: findNakedSingles, findHiddenSingles: findHiddenSingles, findNeighbourElims: findNeighbourElims,
    TECH_ORDER: TECH_ORDER, bits: bits, touches: touches
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SuguruEngine;
