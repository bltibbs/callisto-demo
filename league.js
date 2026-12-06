/* ============================================================
   CALLISTO ONE — CREW + LEADERBOARD RULES
   Shared by the mission server (Node) and the sim (browser), so the
   rules are written once. Pure functions over a plain "db" object.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.League = factory();
})(this, function () {
  'use strict';
  const ORDER = ['launch', 'dock', 'walk', 'land', 'rover', 'home', 'earth'];       // the whole story
  const TRAIN = ORDER.filter(m => m !== 'rover');                                      // the flight school trains these; the Ice Rover is only driven out in the dome
  const RANKS = ['cadet', 'pilot', 'commander'];
  const LABEL = { recruit: 'Recruit', cadet: 'Cadet', pilot: 'Pilot', commander: 'Commander' };
  // lower is better for time and fuel used, higher is better for accuracy
  const METRICS = {
    time: { label: 'Fastest', better: -1, unit: 's' },
    accuracy: { label: 'Most accurate', better: 1, unit: '%' },
    fuel: { label: 'Least fuel', better: -1, unit: '%' }
  };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const ri = r => RANKS.indexOf(r);

  function cleanFirst(s) {
    s = String(s || '').replace(/[^A-Za-z'\- ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 12);
    return s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : '';
  }
  function cleanInitial(s) { return String(s || '').replace(/[^A-Za-z]/g, '').slice(0, 1).toUpperCase(); }

  /* ---------- keep crew names kid-friendly ----------
     WORDS: blocked anywhere inside a name (none of these hide inside real first names).
     EXACT: blocked only as the whole name, so real names like Cassie, Analia or Dixon still work.
     Repeated letters are squashed first, so "fuuuuck" is caught too. */
  const WORDS = ['fuck', 'fuk', 'fck', 'phuk', 'shit', 'shyt', 'cunt', 'bitch', 'biatch', 'bastard', 'nigg', 'nigr', 'niga', 'whore', 'slut', 'penis',
    'vagina', 'pussy', 'cock', 'twat', 'wank', 'dildo', 'porn', 'boob', 'tits', 'jizz', 'retard', 'fagg', 'faggot', 'kkk', 'hitler',
    'asshole', 'jackass', 'dumbass', 'badass', 'dickhead', 'piss', 'crap', 'sexy', 'horny', 'testicle', 'scrotum', 'rapist', 'molest', 'pedo',
    'chink', 'gook', 'tranny', 'queer', 'damnit', 'goddam', 'motherf', 'bollock', 'bugger', 'puta', 'mierda', 'pendejo', 'culo',
    'poop', 'fart', 'suck', 'frick', 'frik', 'frig', 'freak', 'fuc', 'fux', 'fcuk', 'fukc', 'phuck', 'shiz', 'butthole', 'weiner', 'wiener', 'peepee', 'poopoo', 'shart', 'skank', 'hoe', 'thot', 'milf', 'cum',
    'pnis', 'pnus', 'penus'];   // misspellings a kid used on 2026-12-04 ("Pnis P"), blocked at Brian's request
  const EXACT = ['ass', 'arse', 'anal', 'butt', 'poo', 'pee', 'fag', 'tit', 'dick', 'damn', 'hell', 'sex', 'nut', 'nuts', 'balls', 'ho', 'kys', 'die',
    'kill', 'nazi', 'kike', 'spic', 'anus', 'orgy', 'gay', 'homo', 'lesbo', 'dyke', 'turd', 'barf', 'vomit', 'puke', 'stupid', 'idiot', 'dumb', 'loser', 'ugly', 'fat', 'pig', 'nob', 'knob',
    'pens', 'peen'];
  const SAFE = ['hoel', 'shoel', 'rhoe', 'phoebe', 'chloe', 'zoe', 'hoeun', 'cumber', 'cuming', 'cumming', 'cummins', 'scott', 'escott']; // real names that contain a blocked bit
  function squash(s) { return s.replace(/(.)\1+/g, '$1'); }
  /* letters kids swap in for a vowel to sneak a word past ("fxck", "fvck", "shyt"): try each one as every vowel */
  const SWAPS = /[xvyqwz]/;
  function swaps(s) {
    const out = [s]; if (!SWAPS.test(s)) return out;
    for (const v of 'aeiou') out.push(s.replace(/[xvyqwz]/g, v));
    if (s.includes('z')) out.push(s.replace(/z/g, 's'), squash(s.replace(/z/g, 's')));     // "azz" for a word with s
    return out;
  }
  function isClean(first, initial) {
    const raw = String(first || '').toLowerCase().replace(/[^a-z]/g, ''), whole = raw + String(initial || '').toLowerCase().replace(/[^a-z]/g, '');
    for (const form of new Set([raw, squash(raw), whole, squash(whole)].flatMap(swaps))) {
      if (!form) continue;
      if (EXACT.includes(form) && form.length >= 2 && form.length <= raw.length) return false;
      let probe = form; for (const ok of SAFE) probe = probe.split(ok).join('_');
      if (WORDS.some(w => probe.includes(w))) return false;
    }
    return true;
  }
  function emptyDb(now) { return { v: 1, players: {}, runs: [], stay: { id: 's' + now, started: now }, stays: [] }; }
  function display(p) { return p.first + ' ' + p.initial + '.'; }

  /* title: Recruit until every training mission has been won at any level; then the hardest level won on any mission.
     (Before, it was the level at which EVERY mission had been won, so a Commander win on the last mission could still say Cadet.) */
  function title(p) {
    if (!TRAIN.every(m => p.wins[m] && RANKS.some(r => p.wins[m][r]))) return 'recruit';
    let best = 'cadet';
    for (const m of ORDER) for (const r of RANKS) if (p.wins[m] && p.wins[m][r] && ri(r) > ri(best)) best = r;
    return best;
  }
  /* story order: the next mission opens once the one before it has been won at any rank */
  function unlocked(p) {
    let i = 0;
    while (i < ORDER.length - 1 && (!TRAIN.includes(ORDER[i]) || (p.wins[ORDER[i]] && Object.keys(p.wins[ORDER[i]]).length))) i++;
    return i;
  }
  function done(p) { return TRAIN.filter(m => p.wins[m] && Object.keys(p.wins[m]).length).length; }
  function pub(p) {
    return { id: p.id, name: display(p), first: p.first, initial: p.initial, title: title(p),
      wins: p.wins, unlocked: unlocked(p), done: done(p), last: p.last, real: p.real || 0 };   // real = how many real missions flown from the ship, in story order
  }

  function addPlayer(db, first, initial, now) {
    first = cleanFirst(first); initial = cleanInitial(initial);
    if (!first || !initial || !isClean(first, initial)) return null;
    const id = (first + '|' + initial).toLowerCase();
    let p = db.players[id];
    if (p && p.archived) {                               // a guest from an earlier stay had this name: keep their records under an archived id, and start this kid fresh
      const old = id + '#' + (p.stay || p.created);
      for (const r of db.runs) if (r.player === id) r.player = old;
      p.id = old; db.players[old] = p; delete db.players[id]; p = null;
    }
    if (!p) p = db.players[id] = { id, first, initial, created: now, last: now, wins: {}, stay: db.stay && db.stay.id };
    else p.last = now;
    return pub(p);
  }
  function crew(db) {
    return Object.values(db.players).filter(p => !p.archived).sort((a, b) => b.last - a.last).map(pub);      // only this stay's crew
  }

  /* one row per kid: only their highest-rank win counts, then their best number at that rank */
  function board(db, mission, stayId, n) {
    const out = {};
    const mine = {};
    for (const r of db.runs) {
      if (!r.win || r.mission !== mission || (stayId && r.stay !== stayId)) continue;
      (mine[r.player] || (mine[r.player] = [])).push(r);
    }
    for (const m in METRICS) {
      const rows = [];
      for (const id in mine) {
        const top = Math.max(...mine[id].map(r => ri(r.rank)));
        let best = null;
        for (const r of mine[id]) if (ri(r.rank) === top && (!best || METRICS[m].better * (r[m] - best[m]) > 0)) best = r;
        if (best) rows.push(best);
      }
      rows.sort((a, b) => ri(b.rank) - ri(a.rank) || METRICS[m].better * (b[m] - a[m]) || a.at - b.at);
      out[m] = rows.slice(0, n || 5).map(r => ({ player: r.player, name: db.players[r.player] ? display(db.players[r.player]) : '?',
        rank: r.rank, value: r[m], at: r.at }));
    }
    return out;
  }
  function leader(b, m) { return b[m] && b[m][0] ? b[m][0] : null; }

  function recordRun(db, r, now) {
    const p = db.players[r.player];
    if (!p || !ORDER.includes(r.mission) || !RANKS.includes(r.rank)) return null;
    const num = (v, lo, hi) => { v = Number(v); return isFinite(v) ? clamp(v, lo, hi) : hi; };
    const run = { player: p.id, mission: r.mission, rank: r.rank, win: !!r.win,
      time: Math.round(num(r.time, 0, 3600) * 10) / 10, accuracy: Math.round(num(r.accuracy, 0, 100)),
      fuel: Math.round(num(r.fuel, 0, 100)), stars: clamp(r.stars | 0, 0, 3), at: now, stay: db.stay.id };
    const before = title(p), records = [];
    if (run.win) {
      const boards = { stay: board(db, run.mission, db.stay.id, 1), all: board(db, run.mission, null, 1) };
      db.runs.push(run);
      const after = { stay: board(db, run.mission, db.stay.id, 1), all: board(db, run.mission, null, 1) };
      for (const scope of ['all', 'stay']) for (const m in METRICS) {
        const was = leader(boards[scope], m), now1 = leader(after[scope], m);
        if (now1 && now1.player === p.id && now1.at === now && (!was || was.player !== p.id || was.value !== now1.value || was.rank !== now1.rank))
          records.push({ scope, metric: m });
      }
      const w = p.wins[run.mission] || (p.wins[run.mission] = {});
      w[run.rank] = Math.max(w[run.rank] || 0, run.stars);
    } else db.runs.push(run);
    p.last = now;
    const after = title(p);
    return { run, records, promoted: after !== before ? after : null, player: pub(p) };
  }
  function newStay(db, now) {
    db.stays.push(db.stay);
    for (const p of Object.values(db.players)) p.archived = true;      // the next guests start with an empty crew list; all-time records keep these names
    db.stay = { id: 's' + now, started: now };
    return db.stay;
  }
  return { ORDER, TRAIN, RANKS, LABEL, METRICS, cleanFirst, cleanInitial, isClean, emptyDb, display, title, unlocked, pub,
    addPlayer, crew, board, recordRun, newStay };
});
