/*
 * The high school world (docs/HS-WORLD-PLAN.md).
 *
 * A persistent prep cross country world that runs in every save, coach or
 * athlete:
 *
 *   - Permanent schools. Built once per world from the town data, each with
 *     colors, a mascot, a home course, a fixed league and sectional, an NXR
 *     region and a slowly drifting program strength per gender. IDs keep the
 *     old `hs-ST-town` format.
 *   - The seniors are the real recruiting class. Recruits.generateClass is
 *     untouched, so the star balance is exactly what it was; each domestic
 *     high school recruit is placed at a real school near home and gets a
 *     made-up freshman-to-junior record (PBs and league finishes). The
 *     underclassmen on every team are made up each season from the school's
 *     program strength (deterministic from the seed, never saved).
 *   - A full season everywhere. Regular-season meets (locals, invitationals,
 *     marquee invites, league meets) run a quick results-only sim; the
 *     sectionals, every state meet, the nine Nike Cross Regionals and NXN
 *     run the full race engine. Qualifying is real at every step.
 *   - Rankings (national, NXR region, state; team and individual), titles,
 *     honors, school history, records, and a few national news stories.
 *   - Ten seasons of starting history for a new world (the current seniors
 *     race the last three as underclassmen).
 *
 * The Athlete Career senior season (js/engine/highschool.js) stays the
 * player's own season and plays into this world: it uses these schools,
 * leagues and sectionals, the world runs everything else, and each of the
 * player's races is booked here too.
 *
 *   HSWorld.ensure(gs)                 build gs.hs if missing (new or old save)
 *   HSWorld.onNewClass(gs)             place a new class at its schools
 *   HSWorld.processWeek(gs)            this week's world meets (before the senior season)
 *   HSWorld.afterWeek(gs)              book the player's meet, rankings, news
 *   HSWorld.onRollover(gs)             close the season into history
 *   HSWorld.entriesFor(gs, meet, g)    a full-engine field (Races.simulateRace)
 *   HSWorld.school(gs, sid)            a school (GameState.getSchool)
 *   HSWorld.roster(gs, sid, g)         a school's runners this season
 *   HSWorld.teamRankings / indRankings the rankings
 *   HSWorld.history / records / titles school and meet history
 *   HSWorld.follow / isFollowed        the ★ Following list
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};
  const D = window.XCD.data;
  const Utils = window.XCD.core.Utils;
  const RNG = window.XCD.core.SeededRNG;
  const HSD = () => D.HIGH_SCHOOL;
  const Races = () => window.XCD.engine.Races;
  const HSe = () => window.XCD.engine.HighSchool;
  const Settings = () => window.XCD.engine.Settings;

  const V = 1;
  const BACKFILL_YEARS = 10;
  const SUFFIX = ['High School', 'North High School', 'South High School', 'Central High School', 'East High School', 'West High School', 'Senior High School'];
  const MASCOTS = ['Eagles', 'Tigers', 'Panthers', 'Wildcats', 'Bulldogs', 'Mustangs', 'Falcons', 'Knights', 'Spartans', 'Warriors', 'Lions', 'Rams',
    'Hawks', 'Cougars', 'Bears', 'Trojans', 'Vikings', 'Pirates', 'Raiders', 'Titans', 'Chargers', 'Huskies', 'Patriots', 'Wolves', 'Hornets',
    'Bobcats', 'Broncos', 'Cardinals', 'Comets', 'Coyotes', 'Ducks', 'Dragons', 'Foxes', 'Gators', 'Grizzlies', 'Jaguars', 'Lancers', 'Lynx',
    'Mavericks', 'Owls', 'Pioneers', 'Rangers', 'Rockets', 'Saints', 'Scots', 'Sharks', 'Stallions', 'Thunder', 'Timberwolves', 'Wolverines'];
  const PARKS = ['Community Park', 'Golf Course', 'Regional Park', 'Sports Complex', 'Memorial Park', 'State Park', 'Country Club', 'Farm', 'Nature Preserve', 'Fairgrounds'];
  // Big invitational kinds that count as school-history wins.
  const INVITE_KINDS = { invite: true, big: true };
  // Kept finishers per stored meet result.
  const KEEP = { local: 3, invite: 6, big: 15, league: 8, regional: 25, state: 400, nxr: 400, nxn: 400 };
  const KEEP_ARCHIVE = { state: 15, nxr: 30, nxn: 50 };

  /* ---------------- small helpers ---------------- */
  function hash(str) {
    let h = 2166136261 >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  const rngFor = (gs, key) => new RNG(((gs.seed >>> 0) ^ hash(key)) >>> 0);
  const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const meetState = (s) => (s === 'DC' ? 'MD' : s);
  const stateName = (s) => (D.STATE_NAMES && D.STATE_NAMES[s]) || s;
  const r1 = (x) => Math.round(x * 10) / 10;
  const fmt = (t) => Races().formatTime(t);

  function st(gs) { return gs && gs.hs && gs.hs.v ? gs.hs : null; }
  function setting(gs) { const S = Settings(); return S ? S.get(gs, 'hsWorld') : 'full'; }

  // The Athlete Career senior season this year, if any.
  function athleteSeason(gs) {
    const H = HSe();
    if (!H || !H.active || !H.active(gs)) return null;
    return gs.athleteCareer.hs;
  }

  /* ================================================================ *
   * Phase 1: permanent schools
   * ================================================================ */
  function townPoint(city, s) {
    const t = D.townInfo ? D.townInfo(city, s) : null;
    if (t) return { lat: t.lat, lon: t.lon };
    const big = D.townsFor ? D.townsFor(s)[0] : null;
    const j = hash(city + s);
    if (big) return { lat: big.lat + ((j % 100) - 50) / 120, lon: big.lon + (((j >> 8) % 100) - 50) / 120 };
    return { lat: 39, lon: -95 };
  }
  const dist = (a, b) => (D.townDistance ? D.townDistance({ lat: a.la, lon: a.lo }, { lat: b.la, lon: b.lo }) : null) ?? 9999;

  function newSchool(gs, sid, name, city, s, rng) {
    const H = HSD();
    const p = townPoint(city, s);
    const col = H.COLORS[hash(sid) % H.COLORS.length];
    const base = Utils.clamp(rng.gaussian(50, 15), 12, 95);
    return {
      n: name, c: city, s, la: r1(p.lat), lo: r1(p.lon),
      col: col.slice(), m: MASCOTS[hash(sid + 'm') % MASCOTS.length],
      hc: `${city} ${PARKS[hash(sid + 'park') % PARKS.length]}`,
      hh: 15 + (hash(sid + 'hill') % 50),
      ps: [Math.round(base), Math.round(Utils.clamp(base * 0.5 + rng.gaussian(25, 12), 12, 95))],
      lg: null, sc: null, rg: H.nxnRegionFor(meetState(s)).key
    };
  }

  function buildSchools(gs) {
    const rng = rngFor(gs, 'hsw:schools');
    const counts = {};
    Object.values(gs.world.recruits || {}).forEach((r) => {
      if (r.source !== 'HS' || !r.hometownState || r.hometownState === 'INT') return;
      const k = meetState(r.hometownState);
      counts[k] = (counts[k] || 0) + 1;
    });
    const schools = {};
    const byState = {};
    (D.US_TOWN_STATES || []).forEach((s) => {
      if (s === 'DC') return;
      const target = Utils.clamp(Math.round((counts[s] || 0) / 3), 16, 44);
      const towns = (D.townsFor ? D.townsFor(s) : []);
      const ids = [];
      for (let ti = 0; ti < towns.length && ids.length < target; ti++) {
        const t = towns[ti];
        // The biggest cities field more than one school.
        const per = ti === 0 && target >= 30 ? 3 : ti < 3 && target >= 24 ? 2 : 1;
        for (let i = 0; i < per && ids.length < target; i++) {
          const sid = `hs-${s}-${slug(t.name)}${i ? `-${i}` : ''}`;
          if (schools[sid]) continue;
          schools[sid] = newSchool(gs, sid, `${t.name} ${SUFFIX[i % SUFFIX.length]}`, t.name, s, rng);
          ids.push(sid);
        }
      }
      byState[s] = ids;
    });
    const h = { v: V, schools, byState, leagues: {}, sects: {} };
    Object.keys(byState).forEach((s) => groupState(h, s, rng));
    return h;
  }

  // Leagues (about 8 nearest schools) and sectionals (two neighbouring
  // leagues, up to 16 schools), fixed for the life of the world.
  function groupState(h, s, rng) {
    const ids = h.byState[s].slice();
    if (!ids.length) return;
    const S = h.schools;
    const H = HSD();
    const leagues = [];
    const left = new Set(ids);
    const order = ids.slice().sort((a, b) => S[a].lo - S[b].lo);
    order.forEach((sid) => {
      if (!left.has(sid)) return;
      left.delete(sid);
      const near = Array.from(left).map((o) => ({ o, d: dist(S[sid], S[o]) })).sort((a, b) => a.d - b.d).slice(0, 7).map((x) => x.o);
      near.forEach((o) => left.delete(o));
      leagues.push([sid].concat(near));
    });
    // A tiny last league joins its nearest neighbour.
    for (let i = leagues.length - 1; i > 0; i--) {
      if (leagues[i].length >= 4) continue;
      const c = leagues[i];
      let best = 0, bd = Infinity;
      leagues.forEach((L, j) => { if (j === i) return; const d = dist(S[c[0]], S[L[0]]); if (d < bd) { bd = d; best = j; } });
      leagues[best] = leagues[best].concat(c);
      leagues.splice(i, 1);
    }
    const usedNames = new Set();
    leagues.forEach((L, i) => {
      let word = H.LEAGUE_WORDS[(hash(s + i) + i) % H.LEAGUE_WORDS.length];
      let name = `${word} League`;
      for (let k = 1; usedNames.has(name); k++) name = k === 1 ? `${word} Conference` : k === 2 ? `${word} Athletic League` : `${word} League ${k}`;
      usedNames.add(name);
      const id = `lg-${s}-${i}`;
      h.leagues[id] = { n: name, s, ids: L };
      L.forEach((sid) => { S[sid].lg = id; });
    });
    // Sectionals: pair each league with its nearest unpaired neighbour.
    const lgIds = Object.keys(h.leagues).filter((id) => h.leagues[id].s === s);
    const free = new Set(lgIds);
    let n = 0;
    lgIds.forEach((id) => {
      if (!free.has(id)) return;
      free.delete(id);
      const a = h.leagues[id];
      let mate = null, bd = Infinity;
      free.forEach((o) => {
        const b = h.leagues[o];
        if (a.ids.length + b.ids.length > 18) return;
        const d = dist(S[a.ids[0]], S[b.ids[0]]);
        if (d < bd) { bd = d; mate = o; }
      });
      const members = a.ids.slice();
      if (mate) { free.delete(mate); members.push(...h.leagues[mate].ids); }
      const sid0 = members.slice().sort((x, y) => hash(x) - hash(y))[0];
      const sc = `sc-${s}-${n++}`;
      h.sects[sc] = { n: `${S[sid0].c} Sectional`, s, ids: members };
      members.forEach((sid) => { S[sid].sc = sc; });
    });
  }

  // A school for a town that has none yet (the player's hometown).
  function addSchool(gs, city, s) {
    const h = st(gs);
    const ms = meetState(s);
    const sid = `hs-${s}-${slug(city)}`;
    if (h.schools[sid]) return sid;
    const sc = newSchool(gs, sid, `${city} High School`, city, s, rngFor(gs, 'hsw:add:' + sid));
    const peers = (h.byState[ms] || []).map((o) => ({ o, d: dist(sc, h.schools[o]) })).sort((a, b) => a.d - b.d);
    h.schools[sid] = sc;
    (h.byState[ms] = h.byState[ms] || []).push(sid);
    const near = peers[0] && h.schools[peers[0].o];
    if (near) {
      sc.lg = near.lg; sc.sc = near.sc;
      if (h.leagues[near.lg]) h.leagues[near.lg].ids.push(sid);
      if (h.sects[near.sc]) h.sects[near.sc].ids.push(sid);
    }
    bumpIndex(gs);
    return sid;
  }

  /* ---------------- expanded school objects (for every screen) ---------------- */
  const mem = { key: null, school: {}, recs: null, roster: {}, rr: {} };
  function memFor(gs) {
    const h = st(gs);
    const key = `${gs.dynastyId}:${h ? h.ix || 0 : 0}`;
    if (mem.key !== key) { mem.key = key; mem.school = {}; mem.recs = null; mem.roster = {}; mem.rr = {}; }
    return mem;
  }
  function bumpIndex(gs) { const h = st(gs); if (h) h.ix = (h.ix || 0) + 1; mem.key = null; }

  function school(gs, sid) {
    const h = st(gs);
    if (!h || !h.schools[sid]) return undefined;
    const M = memFor(gs);
    if (M.school[sid]) return M.school[sid];
    const s = h.schools[sid];
    const lg = h.leagues[s.lg];
    const out = {
      id: sid, hs: true, name: s.n, shortName: s.n.replace(/ High School$/, ' HS'),
      city: s.c, state: s.s, lat: s.la, lon: s.lo,
      colors: s.col.slice(), primaryColor: s.col[0], secondaryColor: s.col[1],
      mascot: s.m, homeCourse: s.hc, league: lg ? lg.n : '', leagueId: s.lg, sectionalId: s.sc,
      sectional: (h.sects[s.sc] || {}).n || '', region: s.rg,
      programStrength: { M: s.ps[0], W: s.ps[1] },
      weather: { altitude: D.altitudeCategory ? D.altitudeCategory(HSD().elevationFor(s.s)) : 'Low' },
      get recruits() { return seniorsAt(gs, sid, null).map((r) => r.id); },
      fillerOnly: false
    };
    M.school[sid] = out;
    return out;
  }

  /* ================================================================ *
   * Phase 2 (revised): the seniors are the real class
   * ================================================================ */
  function nearestSchool(gs, city, s) {
    const h = st(gs);
    const ms = meetState(s);
    const pool = h.byState[ms] || [];
    if (!pool.length) return null;
    const exact = pool.filter((sid) => h.schools[sid].c.toLowerCase() === String(city || '').toLowerCase());
    if (exact.length) return exact[hash(city + s) % exact.length];
    const p = townPoint(city, s);
    const at = { la: p.lat, lo: p.lon };
    let best = pool[0], bd = Infinity;
    pool.forEach((sid) => { const d = dist(at, h.schools[sid]); if (d < bd) { bd = d; best = sid; } });
    return best;
  }

  // Place every domestic high school recruit at a school, and give each a
  // made-up freshman, sophomore and junior season. Star ratings, ranks and
  // ratings are never touched.
  function onNewClass(gs, opts) {
    const h = st(gs);
    if (!h) return;
    const year = gs.year;
    const playerId = gs.playerAthleteId;
    Object.values(gs.world.recruits || {}).forEach((r) => {
      if (r.source !== 'HS' || !r.hometownState || r.hometownState === 'INT') return;
      if (!r.hsSchoolId || !h.schools[r.hsSchoolId]) {
        r.hsSchoolId = r.id === playerId && !nearestExact(gs, r.hometownCity, r.hometownState)
          ? addSchool(gs, r.hometownCity, r.hometownState)
          : nearestSchool(gs, r.hometownCity, r.hometownState);
      }
      if (!r.hsPast && !(opts && opts.noPast)) r.hsPast = madeUpPast(gs, r, year);
      // The senior state title is decided at the state meet this fall.
      if (h.live !== false && r.hsStateChampion && !(r.hsStateTitle && r.hsStateTitle < year)) {
        r.hsStateChampion = false;
        if (r.accolades) r.accolades = r.accolades.filter((x) => x.type !== 'hsStateChamp' && x.type !== 'hsStateChampion');
        if (r.honorYears) delete r.honorYears.hsStateChamp;
      }
    });
    bumpIndex(gs);
  }
  function nearestExact(gs, city, s) {
    const h = st(gs);
    return (h.byState[meetState(s)] || []).some((sid) => h.schools[sid].c.toLowerCase() === String(city || '').toLowerCase());
  }

  // [year, grade, pb (s), league place] for grades 9-11.
  function madeUpPast(gs, r, year) {
    const rng = rngFor(gs, 'hsw:past:' + r.id);
    const pb = typeof r.hsPB === 'number' ? r.hsPB : (r.gender === 'M' ? 1000 : 1150);
    const late = r.devProfile === 'late' ? 1.5 : r.devProfile === 'early' ? 0.6 : 1;
    const rr = Races().raceRating(r, 5000);
    const out = [];
    for (let g = 9; g <= 11; g++) {
      const yrs = 12 - g;
      const slower = (0.022 * yrs * late + rng.gaussian(0, 0.008)) * (0.8 + rng.next() * 0.4);
      const t = Math.round(pb * (1 + Math.max(0.004, slower)));
      const lgPlace = Utils.clamp(Math.round(1 + Math.max(0, (66 - rr) / 4.5) + yrs * 1.4 + rng.gaussian(0, 2)), 1, 60);
      out.push([year - yrs, g, t, lgPlace]);
    }
    return out;
  }

  function seniorIndex(gs) {
    const M = memFor(gs);
    if (M.recs) return M.recs;
    const idx = {};
    Object.values(gs.world.recruits || {}).forEach((r) => {
      if (!r.hsSchoolId || r.source !== 'HS') return;
      (idx[r.hsSchoolId] = idx[r.hsSchoolId] || []).push(r);
    });
    M.recs = idx;
    return idx;
  }
  function seniorsAt(gs, sid, G) {
    const list = seniorIndex(gs)[sid] || [];
    return G ? list.filter((r) => r.gender === G) : list;
  }

  /* ---------------- underclassmen (made up each season) ---------------- */
  const GRADES = [9, 10, 11];
  function underclassmen(gs, sid, G, year, n) {
    const h = st(gs);
    const s = h.schools[sid];
    const rng = rngFor(gs, `hsw:uc:${sid}:${G}:${year}`);
    const ps = s.ps[G === 'M' ? 0 : 1];
    const names = D.namesFor('USA');
    const out = [];
    for (let i = 0; i < n; i++) {
      const grade = GRADES[(i + (hash(sid + year) % 3)) % 3];
      const lvl = 11 + ps * 0.22 + (grade - 9) * 1.8 + rng.gaussian(0, 4.5) - i * 0.45;
      const first = rng.choice(G === 'M' ? names.M : names.W);
      const last = rng.choice(names.last);
      out.push({ id: `hsf-${sid}-${G}${i}`, uc: true, name: `${first} ${last}`, first, last, g: grade, rr: Utils.clamp(lvl, 6, 58), sid });
    }
    return out;
  }

  // A school's runners this season: the seniors (real recruits) and the
  // made-up underclassmen, best first. Light entries for the quick sim.
  function roster(gs, sid, G, year) {
    const h = st(gs);
    if (!h || !h.schools[sid]) return [];
    const y = year || gs.year;
    const M = memFor(gs);
    const key = `${sid}:${G}:${y}`;
    if (M.roster[key]) return M.roster[key];
    const seniors = y === gs.year ? seniorsAt(gs, sid, G) : [];
    const n = Math.max(5, HSD().ROSTER + 2 - seniors.length);
    const list = underclassmen(gs, sid, G, y, n);
    seniors.forEach((r) => list.push({ id: r.id, rec: true, name: r.fullName, g: 12, rr: null, sid }));
    M.roster[key] = list;
    return list;
  }
  // Race rating of a light entry (recruits are read fresh: they develop).
  function rrOf(gs, e) {
    if (!e.rec) return e.rr;
    const r = gs.world.recruits[e.id];
    return r ? Races().raceRating(r, 5000) : 0;
  }
  function isOut(gs, id) {
    const a = gs.athleteCareer && gs.athleteCareer.hs;
    return !!(a && a.inj && a.inj[id] > 0);
  }
  // The seven who race (healthy, best first).
  function seven(gs, sid, G, year, opts) {
    const list = roster(gs, sid, G, year).filter((e) => !isOut(gs, e.id) && !(opts && opts.skip && opts.skip.has(e.id)));
    return list.map((e) => ({ e, rr: rrOf(gs, e) })).sort((a, b) => b.rr - a.rr).slice(0, HSD().ROSTER);
  }
  function teamStrength(gs, sid, G, year) {
    const s7 = seven(gs, sid, G, year);
    if (s7.length < 5) return 0;
    return s7.slice(0, 5).reduce((t, x) => t + x.rr, 0) / 5;
  }

  // A full athlete object for an underclassman (full race engine).
  function expand(gs, e, G, week) {
    const rng = new RNG(hash(e.id + ':x:' + gs.year) >>> 0);
    const mt = Utils.clamp(e.rr * 0.7 + 14 + rng.gaussian(0, 8), 8, 90);
    const iq = Utils.clamp(rng.gaussian(30, 9), 8, 80);
    const cons = Utils.clamp(rng.gaussian(52, 12), 15, 95);
    const x = (e.rr - 0.06 * mt - 0.04 * iq - 0.03 * cons) / 0.83;
    const at = () => Utils.clamp(x + rng.gaussian(0, 4), 3, 80);
    const a = {
      id: e.id, filler: true, hs: true, firstName: e.first, lastName: e.last, fullName: e.name, gender: G,
      classYear: ['Freshman', 'Sophomore', 'Junior'][e.g - 9] || 'Junior',
      vo2Max: at(), lactateThreshold: at(), runningEconomy: at(), stamina: at(), speed: at(),
      injuryResistance: Utils.clamp(rng.gaussian(58, 12), 20, 95), hillAdaptation: Utils.clamp(rng.gaussian(38, 12), 10, 80),
      consistency: cons, mentalToughness: mt, raceIQ: iq, confidence: Utils.clamp(rng.gaussian(56, 12), 20, 95),
      fitness: Utils.clamp(e.rr * 0.55 + 18 + (week || 10) * 1.1, 15, 90), fatigue: 14 + (hash(e.id + week) % 12),
      morale: 72, sharpness: 55, preferredClimate: 'Any', tendencies: [], schoolId: e.sid
    };
    // Settle the physical ratings so raceRating lands on the entry's rating.
    const got = Races().raceRating(a, 5000);
    const fix = (e.rr - got) / 0.83;
    ['vo2Max', 'lactateThreshold', 'runningEconomy', 'stamina', 'speed'].forEach((k) => { a[k] = Utils.clamp(a[k] + fix, 1, 90); });
    a.currentOverall = Math.round(a.vo2Max * 0.24 + a.lactateThreshold * 0.18 + a.runningEconomy * 0.18 + a.stamina * 0.18 + a.speed * 0.14 + a.injuryResistance * 0.08);
    return a;
  }
  function proxy(rec, sid) {
    const p = Object.create(rec);
    p.schoolId = sid;
    if (typeof rec.fitness !== 'number') p.fitness = 60;
    if (typeof rec.fatigue !== 'number') p.fatigue = 18;
    return p;
  }
  // An underclassman by id, this season.
  function byId(gs, id, year) {
    if (typeof id !== 'string' || !id.startsWith('hsf-')) return null;
    const cut = id.lastIndexOf('-');
    const sid = id.slice(4, cut);
    const G = id.charAt(cut + 1);
    return roster(gs, sid, G, year).find((e) => e.id === id) || null;
  }

  /* ================================================================ *
   * Phase 3: a full season everywhere
   * ================================================================ */
  function season(gs) {
    const h = st(gs);
    if (!h) return null;
    if (!h.season || h.season.y !== gs.year) {
      h.season = {
        y: gs.year, meets: {}, order: [], done: {},
        quals: { M: { state: {}, nxr: {}, nxn: null }, W: { state: {}, nxr: {}, nxn: null } },
        titles: { M: emptyTitles(), W: emptyTitles() },
        elo: { M: {}, W: {} }, ib: { M: {}, W: {} }, prev: { M: {}, W: {} }, peak: { M: {}, W: {} },
        sum: {}, news: {}
      };
      seedElo(gs, h.season);
    }
    return h.season;
  }
  function emptyTitles() { return { league: {}, sect: {}, state: {}, nxr: {}, nxn: null, inv: {} }; }

  // Calibration: prep 5K time from race rating (shared with the senior season).
  function calib(gs, G) {
    const h = st(gs);
    if (!h.calib || h.calib.y !== gs.year) h.calib = { y: gs.year };
    if (!h.calib[G]) {
      const H = HSe();
      h.calib[G] = H && H._calibrate ? H._calibrate(gs, G) : (G === 'M' ? { a: 1153, b: -3.9 } : { a: 1310, b: -4.4 });
    }
    return h.calib[G];
  }
  function baseTime(gs, rating, G) {
    const c = calib(gs, G);
    const r = rating > 70 ? 70 + (rating - 70) * 0.6 : rating;
    return Math.max(G === 'M' ? 780 : 880, c.a + c.b * r);
  }
  function courseFactor(cm, cond) {
    let f = 1 + (cm.slow || 0) + ((cm.hilliness || 40) - 40) * 0.0006 + Math.max(0, (cm.altitudeFt || 0) - 1000) / 1000 * 0.006;
    if (cond && cond.ground === 'Muddy') f *= 1.012;
    if (cond && typeof cond.tempF === 'number') f *= 1 + Math.max(0, cond.tempF - 62) * 0.0012;
    if (cond && cond.rain) f *= 1.006;
    return f;
  }

  function conditionsFor(gs, cm, week, rng) {
    const R = Races();
    const wx = R.raceDayWeather ? R.raceDayWeather(rng, { state: cm.state, altitudeFt: cm.altitudeFt }, week) : { tempF: 60, windMph: 5, rain: false, ground: 'Firm' };
    if (cm.wet && rng.next() < cm.wet) { wx.ground = 'Muddy'; wx.rain = true; }
    return Object.assign(wx, { slow: cm.slow || 0, hilliness: cm.hilliness, altitudeFt: cm.altitudeFt, altitude: D.altitudeCategory ? D.altitudeCategory(cm.altitudeFt || 0) : 'Low' });
  }
  function homeCourse(gs, sid) {
    const s = st(gs).schools[sid];
    return { course: s.hc, city: s.c, state: s.s, hilliness: s.hh, altitudeFt: HSD().elevationFor(s.s) };
  }
  function stateCourse(S) {
    const sm = HSD().STATE_MEETS[S];
    const big = D.townsFor ? D.townsFor(S)[0] : null;
    return sm ? { course: sm.course, city: sm.city, state: S, hilliness: sm.hilliness, altitudeFt: sm.altitudeFt }
      : { course: `${big ? big.name : stateName(S)} State Championship Course`, city: big ? big.name : '', state: S, hilliness: 30 + (hash(S) % 30), altitudeFt: HSD().elevationFor(S) };
  }

  function newMeet(gs, sea, G, w, kind, name, cm, rng, extra) {
    const id = `hw-${sea.y}-${w}-${G}${sea.order.length}`;
    const m = Object.assign({
      id, k: kind, n: name, w, G, y: sea.y, cm, cond: conditionsFor(gs, cm, w, rng),
      teams: [], indiv: [], res: null, full: false
    }, extra || {});
    sea.meets[id] = m;
    sea.order.push(id);
    return m;
  }

  // Who's in the player's senior-season meet this week (they race there).
  function athleteBusy(gs, G, week) {
    const a = athleteSeason(gs);
    if (!a || a.gender !== G) return null;
    const m = HSe().meetForWeek(gs, week);
    if (!m) return null;
    return { m, teams: new Set(m.field.teams), indiv: new Set(m.field.indiv) };
  }

  // The week's world meets for one gender.
  function scheduleWeek(gs, sea, G, w, rng) {
    const row = HSD().SCHEDULE.find((r) => r.week === w);
    if (!row || row.kind === 'preseason' || row.kind === 'rest') return [];
    const h = st(gs);
    const busy = athleteBusy(gs, G, w);
    const free = (sid) => !busy || !busy.teams.has(sid);
    const out = [];
    const S = h.schools;
    if (row.kind === 'local') {
      const size = { 'Season Opener': 8, 'Tri-Meet': 3, 'Dual Meet': 2, 'Quad Meet': 4 }[row.name] || 3;
      Object.keys(h.leagues).forEach((lid) => {
        const L = h.leagues[lid].ids.filter(free);
        const sh = rng.shuffle(L.slice());
        for (let i = 0; i < sh.length; i += size) {
          let grp = sh.slice(i, i + size);
          if (grp.length < 2 && out.length && out[out.length - 1].lg === lid) { out[out.length - 1].teams.push(...grp); continue; }
          if (grp.length < 2) continue;
          const host = grp[0];
          const label = row.name === 'Season Opener' ? `${h.leagues[lid].n} Opener`
            : row.name === 'Dual Meet' && grp.length === 2 ? `${S[grp[0]].n.replace(/ High School$/, '')} vs ${S[grp[1]].n.replace(/ High School$/, '')}`
              : `${S[host].c} ${row.name}`;
          const m = newMeet(gs, sea, G, w, 'local', label, homeCourse(gs, host), rng, { lg: lid, host });
          m.teams = grp;
          out.push(m);
        }
      });
    } else if (row.kind === 'invite' || row.kind === 'big') {
      const taken = new Set();
      if (row.kind === 'big') {
        HSD().FAMOUS_INVITES.forEach((f) => {
          const at = townPoint(f.city, f.state);
          const cand = Object.keys(S).filter((sid) => free(sid) && !taken.has(sid) && dist({ la: at.lat, lo: at.lon }, S[sid]) < 600)
            .map((sid) => ({ sid, s: teamStrength(gs, sid, G) + rng.gaussian(0, 2) })).sort((a, b) => b.s - a.s)
            .slice(0, f.size || 22).map((x) => x.sid);
          if (cand.length < 6) return;
          cand.forEach((sid) => taken.add(sid));
          const m = newMeet(gs, sea, G, w, 'big', f.name, { course: f.course, city: f.city, state: f.state, hilliness: f.hilliness, altitudeFt: f.altitudeFt }, rng);
          m.teams = cand;
          out.push(m);
        });
      }
      Object.keys(h.sects).forEach((sc) => {
        const ids = h.sects[sc].ids.filter((sid) => free(sid) && !taken.has(sid));
        if (ids.length < 3) return;
        const host = ids[(w * 3 + hash(sc)) % ids.length];
        const pat = HSD().INVITE_PATTERNS[hash(host + w) % HSD().INVITE_PATTERNS.length];
        const m = newMeet(gs, sea, G, w, 'invite', pat.replace('{town}', S[host].c).replace('{state}', stateName(S[host].s)), homeCourse(gs, host), rng, { host });
        m.teams = ids;
        out.push(m);
      });
    } else if (row.kind === 'league') {
      Object.keys(h.leagues).forEach((lid) => {
        const ids = h.leagues[lid].ids.filter(free);
        if (ids.length < 2) return;
        const host = ids[hash(lid + sea.y) % ids.length];
        const m = newMeet(gs, sea, G, w, 'league', `${h.leagues[lid].n} Championship`, homeCourse(gs, host), rng, { lg: lid, host });
        m.teams = ids;
        out.push(m);
      });
    } else if (row.kind === 'regional') {
      const mine = busy && busy.m.hsKind === 'regional' ? S[athleteSeason(gs).schoolId].sc : null;
      Object.keys(h.sects).forEach((sc) => {
        if (sc === mine) return;
        const sec = h.sects[sc];
        const host = sec.ids[hash(sc + sea.y) % sec.ids.length];
        const m = newMeet(gs, sea, G, w, 'regional', `${stateName(sec.s)} Regional: ${sec.n}`, homeCourse(gs, host), rng, { sc, st: sec.s, host });
        m.teams = sec.ids.slice();
        out.push(m);
      });
    } else if (row.kind === 'state') {
      const a = athleteSeason(gs);
      Object.keys(h.byState).forEach((S2) => {
        if (a && a.gender === G && a.state === S2) return; // raced by the senior season
        const q = sea.quals[G].state[S2];
        if (!q || q.teams.length < 2) return;
        const m = newMeet(gs, sea, G, w, 'state', `${stateName(S2)} State Championship`, stateCourse(S2), rng, { st: S2 });
        m.teams = q.teams.slice();
        m.indiv = q.indiv.slice();
        out.push(m);
      });
    } else if (row.kind === 'nxr') {
      const a = athleteSeason(gs);
      HSD().NXN_REGIONS.forEach((r) => {
        if (a && a.gender === G && a.region === r.key) return;
        const q = nxrField(gs, sea, G, r);
        if (q.teams.length < 4) return;
        const m = newMeet(gs, sea, G, w, 'nxr', `Nike Cross Regionals ${r.label}`, Object.assign({}, r.venue), rng, { rg: r.key });
        m.teams = q.teams;
        m.indiv = q.indiv;
        out.push(m);
      });
    } else if (row.kind === 'nxn') {
      const a = athleteSeason(gs);
      if (a && a.gender === G) return out;
      const q = nxnField(gs, sea, G);
      if (q.teams.length >= 4) {
        const m = newMeet(gs, sea, G, w, 'nxn', 'Nike Cross Nationals', Object.assign({}, HSD().NXN_VENUE), rng);
        m.teams = q.teams;
        m.indiv = q.indiv;
        out.push(m);
      }
    }
    return out;
  }

  // Full engine at every championship, and wherever a followed school runs.
  function needsFull(gs, m) {
    if (m.k === 'regional' || m.k === 'state' || m.k === 'nxr' || m.k === 'nxn') return true;
    const f = st(gs).follow || [];
    return f.length ? m.teams.some((sid) => f.includes(sid)) : false;
  }

  function processWeek(gs) {
    const h = st(gs);
    if (!h || h.live === false) return;
    const sea = season(gs);
    const w = gs.week;
    if (sea.done[w]) return;
    sea.done[w] = true;
    const champsOnly = setting(gs) === 'championships';
    ['M', 'W'].forEach((G) => {
      const rng = rngFor(gs, `hsw:wk:${sea.y}:${w}:${G}`);
      const list = scheduleWeek(gs, sea, G, w, rng);
      list.forEach((m) => {
        const full = needsFull(gs, m);
        if (champsOnly && !full) { m.skipped = true; return; }
        runMeet(gs, sea, m, rng, full);
      });
    });
  }

  // Run one world meet (quick or full) and book everything it decides.
  function runMeet(gs, sea, m, rng, full) {
    let res;
    if (full) {
      const meet = engineMeet(gs, m);
      const r = Races().simulateRace(gs, meet, m.G, rng, true);
      if (r) res = { finishers: r.finishers, teamScores: r.teamScores, finisherCount: r.finisherCount };
      m.full = true;
    } else {
      res = quickRace(gs, m, rng);
    }
    if (!res) return;
    book(gs, sea, m, res);
  }

  // The shape Races.simulateRace expects for a world meet.
  function engineMeet(gs, m) {
    return {
      id: m.id, hs: true, world: true, hsKind: m.k, type: 'hs', championship: !!HSD().CHAMPIONSHIP[m.k],
      name: m.n, week: m.w, year: m.y, gender: m.G, courseMeta: m.cm, venue: m.cm.course,
      conditions: m.cond, distances: { M: HSD().DISTANCE, W: HSD().DISTANCE },
      schoolIds: m.teams.slice(), field: { teams: m.teams.slice(), indiv: m.indiv.slice() }, results: {}
    };
  }

  // The full-engine field (HighSchool.entriesFor hands world meets here).
  function entriesFor(gs, meet, G) {
    const out = [];
    const seen = new Set();
    (meet.field.teams || []).forEach((sid) => {
      seven(gs, sid, G).forEach(({ e }) => {
        seen.add(e.id);
        out.push({ athlete: e.rec ? proxy(gs.world.recruits[e.id], sid) : expand(gs, e, G, meet.week), schoolId: sid });
      });
    });
    (meet.field.indiv || []).forEach((id) => {
      if (seen.has(id) || isOut(gs, id)) return;
      const r = gs.world.recruits[id];
      if (r && r.hsSchoolId) { out.push({ athlete: proxy(r, r.hsSchoolId), schoolId: r.hsSchoolId, individual: true }); return; }
      const e = byId(gs, id);
      if (e) out.push({ athlete: expand(gs, e, G, meet.week), schoolId: e.sid, individual: true });
    });
    return out;
  }

  // The quick sim: ability, course and conditions, early-season form and a
  // race-day swing; teams scored exactly like the full engine.
  function quickRace(gs, m, rng) {
    const cf = courseFactor(m.cm, m.cond);
    const form = 1 + Math.max(0, 10 - m.w) * 0.0035;
    const finishers = [];
    const add = (e, rr, sid, individual) => {
      const t = baseTime(gs, rr, m.G) * cf * form * 1.018 * (1 + rng.gaussian(0, 0.017));
      finishers.push({ athleteId: e.id, name: e.name, schoolId: sid, time: t, individual: !!individual });
    };
    const seen = new Set();
    m.teams.forEach((sid) => seven(gs, sid, m.G, m.y).forEach(({ e, rr }) => { seen.add(e.id); add(e, rr, sid); }));
    m.indiv.forEach((id) => {
      if (seen.has(id)) return;
      const r = gs.world.recruits[id];
      if (r) { add({ id, name: r.fullName }, Races().raceRating(r, 5000), r.hsSchoolId, true); return; }
      const e = byId(gs, id, m.y);
      if (e) add(e, e.rr, e.sid, true);
    });
    if (!finishers.length) return null;
    finishers.sort((a, b) => a.time - b.time);
    finishers.forEach((f, i) => { f.place = i + 1; f.time = r1(f.time); });
    const teamScores = Races().scoreRace(finishers.filter((f) => !f.individual));
    return { finishers, teamScores, finisherCount: finishers.length };
  }

  // Book a result: store it, qualifying, titles, elo, individual bests,
  // honors, records.
  function book(gs, sea, m, res) {
    const keep = KEEP[m.k] || 10;
    m.res = {
      t: res.teamScores.map((t) => [t.schoolId, t.points]),
      f: res.finishers.slice(0, keep).map((f) => [f.athleteId, f.name, f.schoolId, r1(f.time)]),
      n: res.finisherCount
    };
    const G = m.G;
    const tt = sea.titles[G];
    const win = res.teamScores[0];
    if (m.k === 'league' && win) tt.league[m.lg] = win.schoolId;
    if (m.k === 'regional' && win) tt.sect[m.sc] = win.schoolId;
    if (INVITE_KINDS[m.k] && win && m.teams.length >= 8) (tt.inv[win.schoolId] = tt.inv[win.schoolId] || []).push(m.n);
    if (m.k === 'regional') qualifyState(gs, sea, m, res);
    if (m.k === 'state') awardState(gs, sea, m, res);
    if (m.k === 'nxr') awardNxr(gs, sea, m, res);
    if (m.k === 'nxn') awardNxn(gs, sea, m, res);
    summarize(gs, sea, m, res);
    rateMeet(gs, sea, m, res);
    // (A past season's bests only feed its final top 25: championships do.)
    if (!sea.backfill || m.k === 'state' || m.k === 'nxr' || m.k === 'nxn') noteBests(gs, sea, m, res);
    noteRecords(gs, m, res);
  }

  /* ---------------- qualifying ---------------- */
  function stateQuota(gs, S) {
    const Q = HSD().QUAL;
    const n = (st(gs).byState[S] || []).length;
    return { n, teams: Math.min(Q.stateTeams, Math.max(6, Math.round(n * 0.5))), indiv: Math.min(Q.stateIndiv, Math.max(10, Math.round(n * 1.1))) };
  }
  function qualifyState(gs, sea, m, res) {
    const Q = HSD().QUAL;
    const S = m.st;
    const q = stateQuota(gs, S);
    const size = m.teams.length;
    const tMine = Utils.clamp(Math.round(q.teams * size / Math.max(1, q.n)), 2, Q.regionalTeams);
    const iMine = Utils.clamp(Math.round(q.indiv * size / Math.max(1, q.n)), 3, Q.regionalIndiv);
    const teams = res.teamScores.slice(0, tMine).map((t) => t.schoolId);
    const indiv = res.finishers.filter((f) => !teams.includes(f.schoolId)).slice(0, iMine).map((f) => f.athleteId);
    const cur = sea.quals[m.G].state[S] || (sea.quals[m.G].state[S] = { teams: [], indiv: [] });
    cur.teams.push(...teams);
    cur.indiv.push(...indiv);
    m.q = { teams, indiv };
  }
  // State qualifiers from every world sectional except one (the player's).
  function stateQualifiers(gs, G, S) {
    const sea = season(gs);
    return sea.quals[G].state[S] || { teams: [], indiv: [] };
  }

  function nxrField(gs, sea, G, region) {
    const Q = HSD().QUAL;
    const states = region.states.map(meetState).filter((s, i, a) => a.indexOf(s) === i);
    const perTeams = Math.max(2, Math.floor(Q.nxrFieldTeams / Math.max(1, states.length)));
    const perIndiv = Math.ceil(Q.nxrFieldIndiv / Math.max(1, states.length));
    let teams = [];
    let indiv = [];
    states.forEach((S) => {
      const r = stateResult(gs, sea, G, S);
      if (!r) return;
      const t = r.t.slice(0, perTeams).map((x) => x[0]);
      teams = teams.concat(t);
      indiv = indiv.concat(r.f.filter((f) => !t.includes(f[2])).slice(0, perIndiv).map((f) => f[0]));
    });
    return { teams: teams.slice(0, Q.nxrFieldTeams + 4), indiv };
  }
  function stateResult(gs, sea, G, S) {
    const id = sea.order.find((mid) => { const x = sea.meets[mid]; return x.k === 'state' && x.G === G && x.st === S && x.res; });
    return id ? sea.meets[id].res : null;
  }
  function nxrResult(gs, sea, G, key) {
    const id = sea.order.find((mid) => { const x = sea.meets[mid]; return x.k === 'nxr' && x.G === G && x.rg === key && x.res; });
    return id ? sea.meets[id].res : null;
  }
  function nxnField(gs, sea, G) {
    const Q = HSD().QUAL;
    let teams = [];
    let indiv = [];
    const thirds = [];
    HSD().NXN_REGIONS.forEach((r) => {
      const res = nxrResult(gs, sea, G, r.key);
      if (!res) return;
      const t = res.t.slice(0, Q.nxrTeams).map((x) => x[0]);
      teams = teams.concat(t);
      indiv = indiv.concat(res.f.filter((f) => !t.includes(f[2])).slice(0, Q.nxrIndiv).map((f) => f[0]));
      res.t.slice(Q.nxrTeams, Q.nxrTeams + 3).forEach((x, i) => thirds.push({ sid: x[0], v: x[1] / Math.max(1, res.t[0][1]) + i * 0.15 }));
    });
    thirds.sort((a, b) => a.v - b.v);
    teams = teams.concat(thirds.slice(0, Q.nxnAtLargeTeams).map((x) => x.sid));
    const onTeam = new Set();
    teams.forEach((sid) => seven(gs, sid, G).forEach(({ e }) => onTeam.add(e.id)));
    return { teams, indiv: indiv.filter((id) => !onTeam.has(id)) };
  }

  /* ---------------- honors and titles ---------------- */
  function acc(gs, r, type, label, year) {
    const Legacy = window.XCD.engine.Legacy;
    if (!r || !Legacy || !Legacy.recordAccolade) return;
    if ((r.accolades || []).some((x) => x.type === type && x.year === year && x.label === label)) return;
    Legacy.recordAccolade(r, { year, division: null, conference: null, type, label, schoolId: null });
  }
  function nameOf(h, sid) { return (h.schools[sid] || {}).n || sid; }

  function awardState(gs, sea, m, res) {
    const h = st(gs);
    const G = m.G;
    const S = m.st;
    const champ = res.finishers[0];
    const team = res.teamScores[0];
    sea.titles[G].state[S] = {
      t: team ? team.schoolId : null, tp: team ? team.points : null,
      i: champ ? [champ.athleteId, champ.name, champ.schoolId, r1(champ.time)] : null
    };
    if (sea.backfill) return;
    const year = sea.y;
    // The title goes to the race winner.
    Object.values(gs.world.recruits).forEach((r) => {
      if (r.gender !== G || !r.hsSchoolId || meetState(h.schools[r.hsSchoolId] ? h.schools[r.hsSchoolId].s : '') !== S) return;
      if (champ && r.id === champ.athleteId) return;
      if (r.hsStateChampion && r.hsStateTitle === year) {
        r.hsStateChampion = false;
        if (r.accolades) r.accolades = r.accolades.filter((x) => !((x.type === 'hsStateChamp' || x.type === 'hsStateChampion') && x.year === (r.gradYear || year + 1)));
      }
    });
    const cr = champ && gs.world.recruits[champ.athleteId];
    if (cr) {
      cr.hsStateChampion = true;
      cr.hsStateTitle = year;
      cr.honorYears = cr.honorYears || {};
      cr.honorYears.hsStateChamp = [cr.gradYear || year + 1];
      if (!(cr.accolades || []).some((x) => x.type === 'hsStateChamp' && x.year === (cr.gradYear || year + 1))) acc(gs, cr, 'hsStateChamp', `${S} HS State Champion`, cr.gradYear || year + 1);
    }
    res.finishers.slice(0, 10).forEach((f) => acc(gs, gs.world.recruits[f.athleteId], 'hsAllState', `All-State (${Utils.ordinal(f.place)} at State)`, year));
    if (team) res.finishers.filter((f) => f.schoolId === team.schoolId).forEach((f) => acc(gs, gs.world.recruits[f.athleteId], 'hsStateTeamChamp', 'State Team Champion', year));
    // The senior season keeps its own champion list for its screens.
    const a = gs.athleteCareer && gs.athleteCareer.hs;
    if (a && a.year === year && !a.skipped) {
      a.stateChamps = a.stateChamps || { M: {}, W: {} };
      a.stateChamps[G] = a.stateChamps[G] || {};
      a.stateChamps[G][S] = { id: champ ? champ.athleteId : null, name: champ ? champ.name : null, time: champ ? champ.time : null, team: team ? nameOf(h, team.schoolId) : null, meet: m.n };
    }
  }
  function awardNxr(gs, sea, m, res) {
    const champ = res.finishers[0];
    const team = res.teamScores[0];
    sea.titles[m.G].nxr[m.rg] = { t: team ? team.schoolId : null, i: champ ? [champ.athleteId, champ.name, champ.schoolId, r1(champ.time)] : null };
    if (sea.backfill) return;
    const label = m.n.replace('Nike Cross Regionals', 'NXR');
    acc(gs, champ && gs.world.recruits[champ.athleteId], 'nxrChampion', `${label} Champion`, sea.y);
    if (team) res.finishers.filter((f) => f.schoolId === team.schoolId).forEach((f) => acc(gs, gs.world.recruits[f.athleteId], 'nxrTeamChamp', `${label} Team Champion`, sea.y));
  }
  function awardNxn(gs, sea, m, res) {
    const champ = res.finishers[0];
    const team = res.teamScores[0];
    sea.titles[m.G].nxn = { t: team ? team.schoolId : null, tp: team ? team.points : null, i: champ ? [champ.athleteId, champ.name, champ.schoolId, r1(champ.time)] : null };
    if (sea.backfill) return;
    // NXN Champion / All-American honors are given by Awards.runNXN from
    // this finish order (nxnOrder); the team title is given here.
    if (team) res.finishers.filter((f) => f.schoolId === team.schoolId).forEach((f) => acc(gs, gs.world.recruits[f.athleteId], 'nxnTeamChamp', 'NXN Team Champion', sea.y));
  }

  // A school's season, one compact summary per gender (for history).
  function summarize(gs, sea, m, res) {
    const G = m.G;
    res.teamScores.forEach((t) => {
      const k = `${t.schoolId}:${G}`;
      const s = sea.sum[k] || (sea.sum[k] = { w: 0, r: 0 });
      s.r++;
      if (t.place === 1) s.w++;
      const pl = t.place;
      if (m.k === 'league') s.lg = pl;
      else if (m.k === 'regional') s.sec = pl;
      else if (m.k === 'state') s.st = pl;
      else if (m.k === 'nxr') s.nxr = pl;
      else if (m.k === 'nxn') s.nxn = pl;
    });
    // Each team's top finisher at its biggest meet so far.
    const RANK = { local: 0, invite: 1, big: 2, league: 3, regional: 4, state: 5, nxr: 6, nxn: 7 };
    const seenTeam = new Set();
    res.finishers.forEach((f) => {
      if (seenTeam.has(f.schoolId)) return;
      seenTeam.add(f.schoolId);
      const k = `${f.schoolId}:${G}`;
      const s = sea.sum[k] || (sea.sum[k] = { w: 0, r: 0 });
      if (!s.top || RANK[m.k] >= s.topK) { s.top = [f.name, r1(f.time), m.k]; s.topK = RANK[m.k]; }
    });
  }

  /* ================================================================ *
   * Phase 4: rankings
   * ================================================================ */
  function seedElo(gs, sea) {
    const h = st(gs);
    ['M', 'W'].forEach((G) => {
      const e = sea.elo[G];
      Object.keys(h.schools).forEach((sid) => { e[sid] = Math.round(1500 + (teamStrength(gs, sid, G, sea.y) - 30) * 22); });
    });
  }
  // Margin-aware head to head: every pair of teams in a scored meet.
  function rateMeet(gs, sea, m, res) {
    const e = sea.elo[m.G];
    const t = res.teamScores;
    if (t.length < 2) return;
    const K = { local: 10, invite: 14, big: 18, league: 14, regional: 18, state: 24, nxr: 24, nxn: 28 }[m.k] || 12;
    const delta = {};
    const lim = Math.min(t.length, 30);
    for (let i = 0; i < lim; i++) {
      for (let j = i + 1; j < lim; j++) {
        const a = t[i].schoolId, b = t[j].schoolId;
        const ea = e[a] ?? 1500, eb = e[b] ?? 1500;
        const exp = 1 / (1 + Math.pow(10, (eb - ea) / 400));
        const margin = Math.log(1 + Math.abs(t[j].points - t[i].points) / 15) * 0.8 + 0.4;
        const d = K * margin * (1 - exp) / Math.sqrt(lim - 1);
        delta[a] = (delta[a] || 0) + d;
        delta[b] = (delta[b] || 0) - d;
      }
    }
    Object.keys(delta).forEach((sid) => { e[sid] = Math.round((e[sid] ?? 1500) + delta[sid]); });
  }
  // Season bests, course-adjusted (kept to the best 40 per state).
  function noteBests(gs, sea, m, res) {
    if (!res.finishers.length) return;
    const cf = courseFactor(m.cm, m.cond) * (1 + Math.max(0, 10 - m.w) * 0.0035);
    const ib = sea.ib[m.G];
    res.finishers.forEach((f) => {
      const adj = r1(f.time / cf);
      const cur = ib[f.athleteId];
      if (!cur || adj < cur[0]) ib[f.athleteId] = [adj, f.name, f.schoolId, r1(f.time), m.n];
    });
  }
  function pruneBests(gs, sea) {
    const h = st(gs);
    ['M', 'W'].forEach((G) => {
      const ib = sea.ib[G];
      const byS = {};
      Object.keys(ib).forEach((id) => {
        const s = h.schools[ib[id][2]];
        const k = s ? meetState(s.s) : '?';
        (byS[k] = byS[k] || []).push(id);
      });
      Object.values(byS).forEach((ids) => {
        if (ids.length <= 40) return;
        ids.sort((a, b) => ib[a][0] - ib[b][0]).slice(40).forEach((id) => delete ib[id]);
      });
    });
  }

  const rankMemo = { key: null, team: {}, ind: {} };
  function memoKey(gs) { const sea = season(gs); return `${gs.dynastyId}:${sea.y}:${gs.week}:${Object.keys(sea.meets).length}`; }
  function memo(gs) { const k = memoKey(gs); if (rankMemo.key !== k) { rankMemo.key = k; rankMemo.team = {}; rankMemo.ind = {}; } return rankMemo; }

  // Teams: scope 'nat' | 'region' | 'state'; key = region key or state.
  function teamRankings(gs, G, scope, key, limit) {
    const h = st(gs);
    if (!h) return [];
    const sea = season(gs);
    const M = memo(gs);
    const mk = `${G}:${scope}:${key || ''}`;
    if (!M.team[mk]) {
      const e = sea.elo[G];
      let ids = Object.keys(h.schools);
      if (scope === 'region') ids = ids.filter((sid) => h.schools[sid].rg === key);
      if (scope === 'state') ids = ids.filter((sid) => meetState(h.schools[sid].s) === key);
      M.team[mk] = ids.sort((a, b) => (e[b] ?? 0) - (e[a] ?? 0) || (a < b ? -1 : 1)).map((sid, i) => ({ rank: i + 1, sid, name: h.schools[sid].n, state: h.schools[sid].s, rating: e[sid] ?? 0, prev: (sea.prev[G][sid] || null), peak: (sea.peak[G][sid] || null) }));
    }
    const lim = limit || (scope === 'nat' ? 50 : scope === 'region' ? 25 : stateListSize(gs, key));
    return M.team[mk].slice(0, lim);
  }
  function stateListSize(gs, S) { const n = (st(gs).byState[S] || []).length; return Utils.clamp(Math.round(n / 2), 10, 25); }

  // Individuals: season bests; before any race, ratings.
  function indRankings(gs, G, scope, key, limit) {
    const h = st(gs);
    if (!h) return [];
    const sea = season(gs);
    const M = memo(gs);
    const mk = `${G}:${scope}:${key || ''}`;
    if (!M.ind[mk]) {
      const inScope = (sid) => {
        const s = h.schools[sid];
        if (!s) return false;
        return scope === 'nat' || (scope === 'region' ? s.rg === key : meetState(s.s) === key);
      };
      let rows = Object.keys(sea.ib[G]).map((id) => ({ id, b: sea.ib[G][id] })).filter((x) => inScope(x.b[2]))
        .sort((a, b) => a.b[0] - b.b[0]).map((x) => ({ id: x.id, name: x.b[1], sid: x.b[2], time: x.b[3], adj: x.b[0], meet: x.b[4] }));
      if (rows.length < 10) {
        // Preseason: the class by rating.
        rows = Object.values(gs.world.recruits || {}).filter((r) => r.gender === G && r.hsSchoolId && inScope(r.hsSchoolId))
          .map((r) => ({ id: r.id, name: r.fullName, sid: r.hsSchoolId, rr: Races().raceRating(r, 5000) }))
          .sort((a, b) => b.rr - a.rr).map((x) => ({ id: x.id, name: x.name, sid: x.sid, time: null, pre: true }));
      }
      M.ind[mk] = rows.map((x, i) => Object.assign({ rank: i + 1, school: nameOf(h, x.sid), state: (h.schools[x.sid] || {}).s, grade: gradeOf(gs, x.id) }, x));
    }
    const lim = limit || (scope === 'nat' ? 100 : scope === 'region' ? 50 : 25);
    return M.ind[mk].slice(0, lim);
  }
  function gradeOf(gs, id) {
    if (gs.world.recruits && gs.world.recruits[id]) return 12;
    const e = byId(gs, id);
    return e ? e.g : null;
  }

  // Weekly: keep last week's national ranks (movement), peaks.
  function snapshotRanks(gs, sea) {
    ['M', 'W'].forEach((G) => {
      const list = teamRankings(gs, G, 'nat', null, 100);
      const prev = {};
      list.forEach((x) => {
        prev[x.sid] = x.rank;
        const pk = sea.peak[G][x.sid];
        if (!pk || x.rank < pk) sea.peak[G][x.sid] = x.rank;
      });
      sea.prev[G] = prev;
    });
  }

  /* ================================================================ *
   * The player's senior season plays into the world
   * ================================================================ */
  function afterWeek(gs) {
    const h = st(gs);
    if (!h || h.live === false) return;
    const sea = season(gs);
    const a = athleteSeason(gs) || (gs.athleteCareer && gs.athleteCareer.hs && gs.athleteCareer.hs.year === gs.year ? gs.athleteCareer.hs : null);
    if (a && !a.skipped && a.meets) {
      const m = HSe().meetForWeek(gs, gs.week);
      const res = m && m.ran && m.results && m.results[a.gender];
      if (res && !sea.meets['ath-' + m.id]) importAthleteMeet(gs, sea, a, m, res);
    }
    pruneBests(gs, sea);
    snapshotRanks(gs, sea);
    news(gs, sea);
    compactWeek(gs, sea);
  }

  // Once a week is over its meets are slimmed for the save: a meet keeps its
  // name, course name, team scores and top finishers. Dual, tri and quad
  // meets are dropped (their wins and losses live on in each school's
  // season summary) unless a followed school or the player's school ran.
  function compactWeek(gs, sea) {
    const f = st(gs).follow || [];
    const a = gs.athleteCareer && gs.athleteCareer.hs;
    const mine = a && a.year === sea.y ? a.schoolId : null;
    const keepIds = new Set(f.concat(mine ? [mine] : []));
    const order = [];
    sea.order.forEach((id) => {
      const m = sea.meets[id];
      if (!m || m.slim || m.w > gs.week) { if (m) order.push(id); return; }
      if (m.k === 'local' && !m.ath && !(m.teams || []).some((sid) => keepIds.has(sid))) { delete sea.meets[id]; return; }
      m.nt = (m.teams || []).length;
      delete m.teams; delete m.indiv; delete m.cond; delete m.full;
      if (m.cm) m.cm = { course: m.cm.course };
      m.slim = 1;
      order.push(id);
    });
    sea.order = order;
  }
  // A meet's teams (a slimmed meet keeps them in its scores).
  function teamsOf(m) { return m.teams || (m.res ? m.res.t.map((x) => x[0]) : []); }

  function importAthleteMeet(gs, sea, a, m, res) {
    const h = st(gs);
    const me = h.schools[a.schoolId] || {};
    const wm = {
      id: 'ath-' + m.id, k: m.hsKind, n: m.name, w: m.week, G: a.gender, y: sea.y, cm: m.courseMeta, cond: m.conditions,
      teams: m.field.teams.slice(), indiv: m.field.indiv.slice(), res: null, full: true, ath: true,
      lg: m.hsKind === 'league' ? me.lg : undefined, sc: m.hsKind === 'regional' ? me.sc : undefined,
      st: m.hsKind === 'state' || m.hsKind === 'regional' ? a.state : undefined, rg: m.hsKind === 'nxr' ? a.region : undefined
    };
    sea.meets[wm.id] = wm;
    sea.order.push(wm.id);
    const keepAward = { state: true };
    if (m.hsKind === 'state') {
      // The senior season already crowned this state's champion; book the
      // title for the world without touching honors twice.
      const champ = res.finishers[0], team = res.teamScores[0];
      sea.titles[a.gender].state[a.state] = { t: team ? team.schoolId : null, tp: team ? team.points : null, i: champ ? [champ.athleteId, champ.name, champ.schoolId, r1(champ.time)] : null };
      bookNoAward(gs, sea, wm, res);
      return;
    }
    if (m.hsKind === 'nxr' || m.hsKind === 'nxn') {
      if (m.hsKind === 'nxr') awardNxr(gs, sea, wm, res); else awardNxn(gs, sea, wm, res);
      bookNoAward(gs, sea, wm, res);
      return;
    }
    if (keepAward[m.hsKind]) return;
    book(gs, sea, wm, res);
  }
  function bookNoAward(gs, sea, m, res) {
    m.res = { t: res.teamScores.map((t) => [t.schoolId, t.points]), f: res.finishers.slice(0, KEEP[m.k] || 10).map((f) => [f.athleteId, f.name, f.schoolId, r1(f.time)]), n: res.finisherCount };
    summarize(gs, sea, m, res);
    rateMeet(gs, sea, m, res);
    noteBests(gs, sea, m, res);
    noteRecords(gs, m, res);
  }

  // The player's senior-season meet, booked into the world as soon as it is
  // raced, so the next round's field is drawn from every meet in the country.
  function importNow(gs, m) {
    const h = st(gs);
    const a = gs.athleteCareer && gs.athleteCareer.hs;
    if (!h || h.live === false || !a || !m) return null;
    const res = m.results && m.results[a.gender];
    if (!res) return null;
    const sea = season(gs);
    if (!sea.meets['ath-' + m.id]) importAthleteMeet(gs, sea, a, m, res);
    return sea.meets['ath-' + m.id];
  }
  // Fields for the senior season's next round.
  function nxrFieldFor(gs, G, key) {
    const r = HSD().NXN_REGIONS.find((x) => x.key === key);
    return r ? nxrField(gs, season(gs), G, r) : { teams: [], indiv: [] };
  }
  function nxnFieldFor(gs, G) { return nxnField(gs, season(gs), G); }

  // Forget the in-memory caches (a save was loaded: new recruit objects).
  function reset() {
    mem.key = null; mem.school = {}; mem.recs = null; mem.roster = {}; mem.rr = {};
    rankMemo.key = null; rankMemo.team = {}; rankMemo.ind = {};
  }

  // NXN finish order for Awards.runNXN (recruits only, with race place).
  function nxnOrder(gs, G) {
    const h = st(gs);
    if (!h || !h.season || h.season.y !== gs.year) return null;
    const sea = h.season;
    const id = sea.order.find((mid) => sea.meets[mid].k === 'nxn' && sea.meets[mid].G === G && sea.meets[mid].res);
    if (!id) return null;
    return sea.meets[id].res.f.map((f, i) => ({ r: gs.world.recruits[f[0]], place: i + 1, time: f[3] })).filter((x) => x.r);
  }

  /* ================================================================ *
   * Phase 5: records and history
   * ================================================================ */
  function noteRecords(gs, m, res) {
    const h = st(gs);
    if (!res.finishers.length) return;
    const G = m.G;
    const gi = G === 'M' ? 0 : 1;
    h.rec = h.rec || {};
    const y = m.y;
    // School top five, per gender.
    const seen = new Set();
    res.finishers.forEach((f) => {
      if (seen.has(f.athleteId) || !h.schools[f.schoolId]) return;
      seen.add(f.athleteId);
      const k = f.schoolId;
      const r = h.rec[k] || (h.rec[k] = [[], []]);
      const list = r[gi];
      const t = r1(f.time);
      if (list.length >= 5 && t >= list[list.length - 1][1]) return;
      const old = list.findIndex((x) => x[0] === f.name);
      if (old >= 0) { if (list[old][1] <= t) return; list.splice(old, 1); }
      list.push([f.name, t, y]);
      list.sort((a, b) => a[1] - b[1]);
      if (list.length > 5) list.length = 5;
    });
    // Meet records: state, NXR, NXN.
    if (m.k === 'state' || m.k === 'nxr' || m.k === 'nxn') {
      h.meetRec = h.meetRec || {};
      const key = `${m.k}:${m.k === 'state' ? m.st : m.k === 'nxr' ? m.rg : 'us'}:${G}`;
      const best = res.finishers[0];
      const cur = h.meetRec[key];
      if (best && (!cur || best.time < cur[1])) h.meetRec[key] = [best.name, r1(best.time), y, best.schoolId];
    }
  }

  // Close the season: one history row per school per gender, the titles
  // ledger, the championship results archive; program strength drifts.
  function closeSeason(gs, sea) {
    const h = st(gs);
    h.hist = h.hist || {};
    h.titles = h.titles || {};
    h.archive = h.archive || {};
    const y = sea.y;
    // Final national ranks, from this season's own ratings (never the new
    // season's: closing runs after the year has turned).
    const finalRank = { M: {}, W: {} };
    ['M', 'W'].forEach((G) => {
      const e = sea.elo[G];
      Object.keys(e).sort((a, b) => e[b] - e[a] || (a < b ? -1 : 1)).slice(0, 50).forEach((sid, i) => { finalRank[G][sid] = i + 1; });
    });
    Object.keys(h.schools).forEach((sid) => {
      ['M', 'W'].forEach((G, gi) => {
        const s = sea.sum[`${sid}:${G}`];
        const tt = sea.titles[G];
        const titles = [];
        const sc = h.schools[sid];
        if (tt.league[sc.lg] === sid) titles.push('league');
        if (tt.sect[sc.sc] === sid) titles.push('sect');
        if (tt.state[meetState(sc.s)] && tt.state[meetState(sc.s)].t === sid) titles.push('state');
        if (tt.nxr[sc.rg] && tt.nxr[sc.rg].t === sid) titles.push('nxr');
        if (tt.nxn && tt.nxn.t === sid) titles.push('nxn');
        const inv = tt.inv[sid] || [];
        const nr = finalRank[G][sid] || null;
        if (!s && !titles.length && !nr) return;
        const row = { y, g: G };
        if (s) {
          if (s.w) row.w = s.w;
          if (s.r) row.r = s.r;
          if (s.lg) row.lg = s.lg;
          if (s.sec) row.sec = s.sec;
          if (s.st) row.st = s.st;
          if (s.nxr) row.nxr = s.nxr;
          if (s.nxn) row.nxn = s.nxn;
          if (s.top && (s.st || s.nxr || s.nxn || titles.length)) row.top = s.top.slice(0, 2);
        }
        if (nr) row.nr = nr;
        if (titles.length) row.t = titles;
        if (inv.length) row.inv = inv.slice(0, 4);
        const hl = (h.hist[sid] = h.hist[sid] || []);
        hl.push(row);
        // Thirty seasons of rows; older ones stay only for a title.
        if (hl.length > 60) h.hist[sid] = hl.filter((x) => x.y >= y - 30 || x.t);
        // Program strength: success builds it, everyone drifts to the middle.
        const bonus = (titles.includes('nxn') ? 4 : 0) + (titles.includes('state') ? 2.5 : 0) + (titles.includes('league') ? 0.6 : 0) + (nr && nr <= 25 ? 1.2 : 0);
        const rng = rngFor(gs, `hsw:ps:${sid}:${G}:${y}`);
        sc.ps[gi] = Math.round(Utils.clamp(sc.ps[gi] + (50 - sc.ps[gi]) * 0.04 + bonus + rng.gaussian(0, 2.2), 10, 97));
      });
    });
    h.titles[y] = sea.titles;
    // Championship results (state, NXR, NXN), trimmed.
    const arch = [];
    sea.order.forEach((id) => {
      const m = sea.meets[id];
      if (!m.res || !KEEP_ARCHIVE[m.k]) return;
      arch.push({ k: m.k, n: m.n, G: m.G, st: m.st, rg: m.rg, cm: m.cm.course, t: m.res.t.slice(0, m.k === 'nxn' ? 30 : 15), f: m.res.f.slice(0, KEEP_ARCHIVE[m.k]), nf: m.res.n });
    });
    h.archive[y] = arch;
    // Keep the archive to the last 15 seasons of full lists; older seasons
    // keep only their titles (h.titles) and history rows.
    Object.keys(h.archive).map(Number).filter((yy) => yy < y - 15).forEach((yy) => delete h.archive[yy]);
    // Final individual top 25 nationally, for history.
    h.finals = h.finals || {};
    const finals = (G) => Object.keys(sea.ib[G]).map((id) => sea.ib[G][id]).sort((a, b) => a[0] - b[0]).slice(0, 25).map((b) => [b[1], nameOf(h, b[2]), b[3]]);
    h.finals[y] = { M: finals('M'), W: finals('W') };
    Object.keys(h.finals).map(Number).filter((yy) => yy < y - 25).forEach((yy) => delete h.finals[yy]);
  }

  function onRollover(gs) {
    const h = st(gs);
    if (!h) return;
    if (h.season && h.season.y < gs.year && !h.season.closed) {
      h.season.closed = true;
      closeSeason(gs, h.season);
    }
    h.season = null;
    h.live = true; // a world added mid-season joins in from this fall
    bumpIndex(gs);
  }

  function history(gs, sid) { const h = st(gs); return h && h.hist ? (h.hist[sid] || []) : []; }
  function records(gs, sid) { const h = st(gs); return h && h.rec ? (h.rec[sid] || [[], []]) : [[], []]; }
  function titlesFor(gs, year) { const h = st(gs); if (!h) return null; if (year === gs.year) return season(gs).titles; return h.titles ? h.titles[year] : null; }
  // A school's trophy case: counts by title and gender.
  function trophies(gs, sid) {
    const out = { M: {}, W: {} };
    history(gs, sid).forEach((row) => (row.t || []).forEach((t) => { out[row.g][t] = (out[row.g][t] || 0) + 1; }));
    return out;
  }

  /* ================================================================ *
   * Phase 6: ten seasons of starting history
   * ================================================================ */
  // Quick-sim the championship rounds of BACKFILL_YEARS past seasons. The
  // current seniors race the last three as underclassmen, so their
  // freshman-to-junior records (and any titles) are real history.
  function backfill(gs) {
    const h = st(gs);
    const Y = gs.year;
    const realYear = gs.year;
    const seniors = { M: {}, W: {} };
    Object.values(gs.world.recruits || {}).forEach((r) => {
      if (!r.hsSchoolId) return;
      (seniors[r.gender][r.hsSchoolId] = seniors[r.gender][r.hsSchoolId] || []).push(r);
    });
    const raced = {}; // recruit id -> { y: [grade, statePlace, time] }
    for (let y = Y - BACKFILL_YEARS; y < Y; y++) {
      const sea = {
        y, meets: {}, order: [], done: {}, backfill: true,
        quals: { M: { state: {}, nxr: {}, nxn: null }, W: { state: {}, nxr: {}, nxn: null } },
        titles: { M: emptyTitles(), W: emptyTitles() },
        elo: { M: {}, W: {} }, ib: { M: {}, W: {} }, prev: { M: {}, W: {} }, peak: { M: {}, W: {} }, sum: {}, news: {}
      };
      const yearsBack = Y - y;
      ['M', 'W'].forEach((G) => {
        // This season's rosters: made-up runners, plus the current seniors
        // in their underclass years.
        const extra = {};
        if (yearsBack <= 3) {
          Object.keys(seniors[G]).forEach((sid) => {
            extra[sid] = seniors[G][sid].map((r) => ({ id: r.id, rec: true, name: r.fullName, g: 12 - yearsBack, rr: Races().raceRating(r, 5000) - yearsBack * 3.6 - (r.devProfile === 'late' ? yearsBack * 1.5 : 0), sid }));
          });
        }
        const rosterFor = (sid) => {
          const ex = extra[sid] || [];
          const base = underclassmen(gs, sid, G, y, Math.max(5, 9 - ex.length));
          return base.concat(ex);
        };
        const sevens = {};
        const sevenOf = (sid) => sevens[sid] || (sevens[sid] = rosterFor(sid).slice().sort((a, b) => b.rr - a.rr).slice(0, 7));
        Object.keys(h.schools).forEach((sid) => { sea.elo[G][sid] = Math.round(1500 + (sevenOf(sid).slice(0, 5).reduce((t, e) => t + e.rr, 0) / 5 - 30) * 22); });
        const rng = rngFor(gs, `hsw:bf:${y}:${G}`);
        const run = (kind, name, cm, teams, indiv, extraProps) => {
          const m = { id: `bf-${y}-${G}-${sea.order.length}`, k: kind, n: name, w: { league: 10, regional: 11, state: 12, nxr: 13, nxn: 15 }[kind], G, y, cm, cond: { tempF: 55 + rng.int(-8, 10), rain: rng.bool(0.15) }, teams, indiv: indiv || [] };
          Object.assign(m, extraProps || {});
          const cf = courseFactor(cm, m.cond);
          const fin = [];
          const seen = new Set();
          const add = (e, ind) => fin.push({ athleteId: e.id, name: e.name, schoolId: e.sid, time: r1(baseTime(gs, e.rr, G) * cf * 1.018 * (1 + rng.gaussian(0, 0.017))), individual: ind });
          teams.forEach((sid) => sevenOf(sid).forEach((e) => { seen.add(e.id); add(e, false); }));
          (indiv || []).forEach((x) => { if (!seen.has(x.id)) add(x, true); });
          fin.sort((a, b) => a.time - b.time);
          fin.forEach((f, i) => { f.place = i + 1; });
          const res = { finishers: fin, teamScores: Races().scoreRace(fin.filter((f) => !f.individual)), finisherCount: fin.length };
          sea.meets[m.id] = m;
          sea.order.push(m.id);
          book(gs, sea, m, res);
          // Remember the current seniors' underclass championship races.
          if (yearsBack <= 3 && (kind === 'state' || kind === 'nxr' || kind === 'nxn')) {
            fin.forEach((f) => {
              if (!gs.world.recruits[f.athleteId]) return;
              const rec = raced[f.athleteId] || (raced[f.athleteId] = {});
              const cur = rec[y] || (rec[y] = { g: 12 - yearsBack });
              cur[kind] = f.place;
              cur.t = Math.min(cur.t || Infinity, f.time);
            });
          }
          return { m, res, fin };
        };
        const extraById = {};
        Object.keys(extra).forEach((sid) => extra[sid].forEach((x) => { extraById[x.id] = x; }));
        const entryOf = (id) => extraById[id] || null;
        // League meets.
        Object.keys(h.leagues).forEach((lid) => run('league', `${h.leagues[lid].n} Championship`, homeCourse(gs, h.leagues[lid].ids[0]), h.leagues[lid].ids.slice(), [], { lg: lid }));
        // Sectionals → state fields.
        const stateField = {};
        Object.keys(h.sects).forEach((sc) => {
          const sec = h.sects[sc];
          const { res } = run('regional', `${stateName(sec.s)} Regional: ${sec.n}`, homeCourse(gs, sec.ids[0]), sec.ids.slice(), [], { sc, st: sec.s });
          const q = stateQuota(gs, sec.s);
          const tMine = Utils.clamp(Math.round(q.teams * sec.ids.length / Math.max(1, q.n)), 2, HSD().QUAL.regionalTeams);
          const iMine = Utils.clamp(Math.round(q.indiv * sec.ids.length / Math.max(1, q.n)), 3, HSD().QUAL.regionalIndiv);
          const teams = res.teamScores.slice(0, tMine).map((t) => t.schoolId);
          const ind = res.finishers.filter((f) => !teams.includes(f.schoolId)).slice(0, iMine);
          const sf = stateField[sec.s] || (stateField[sec.s] = { teams: [], indiv: [] });
          sf.teams.push(...teams);
          ind.forEach((f) => sf.indiv.push(entryOf(f.athleteId) || { id: f.athleteId, name: f.name, sid: f.schoolId, rr: rrLookup(rosterFor, f) }));
        });
        // State meets → NXR → NXN.
        const stateRes = {};
        Object.keys(stateField).forEach((S) => {
          const sf = stateField[S];
          if (sf.teams.length < 2) return;
          stateRes[S] = run('state', `${stateName(S)} State Championship`, stateCourse(S), sf.teams, sf.indiv, { st: S }).res;
        });
        const nxrRes = {};
        HSD().NXN_REGIONS.forEach((r) => {
          const states = r.states.map(meetState).filter((s, i, a) => a.indexOf(s) === i);
          const per = Math.max(2, Math.floor(HSD().QUAL.nxrFieldTeams / states.length));
          const perI = Math.ceil(HSD().QUAL.nxrFieldIndiv / states.length);
          let teams = [], ind = [];
          states.forEach((S) => {
            const res = stateRes[S];
            if (!res) return;
            const t = res.teamScores.slice(0, per).map((x) => x.schoolId);
            teams = teams.concat(t);
            res.finishers.filter((f) => !t.includes(f.schoolId)).slice(0, perI).forEach((f) => ind.push(entryOf(f.athleteId) || { id: f.athleteId, name: f.name, sid: f.schoolId, rr: rrLookup(rosterFor, f) }));
          });
          if (teams.length < 4) return;
          nxrRes[r.key] = run('nxr', `Nike Cross Regionals ${r.label}`, Object.assign({}, r.venue), teams, ind, { rg: r.key }).res;
        });
        let nt = [], ni = [];
        Object.values(nxrRes).forEach((res) => {
          const t = res.teamScores.slice(0, 2).map((x) => x.schoolId);
          nt = nt.concat(t);
          res.finishers.filter((f) => !t.includes(f.schoolId)).slice(0, 5).forEach((f) => ni.push(entryOf(f.athleteId) || { id: f.athleteId, name: f.name, sid: f.schoolId, rr: rrLookup(rosterFor, f) }));
        });
        if (nt.length >= 4) run('nxn', 'Nike Cross Nationals', Object.assign({}, HSD().NXN_VENUE), nt, ni);
      });
      closeSeason(gs, sea);
    }
    // The current seniors carry their underclass record and titles.
    Object.keys(raced).forEach((id) => {
      const r = gs.world.recruits[id];
      if (!r) return;
      const past = r.hsPast || [];
      Object.keys(raced[id]).map(Number).forEach((y) => {
        const x = raced[id][y];
        const row = past.find((p) => p[0] === y);
        if (row) {
          row[4] = x.state || null;
          if (x.t && x.t < row[2]) row[2] = Math.round(x.t);
        }
        if (x.state === 1) acc(gs, r, 'hsStateChamp', `${meetState(st(gs).schools[r.hsSchoolId].s)} HS State Champion (${['freshman', 'sophomore', 'junior'][x.g - 9] || 'junior'})`, y);
        else if (x.state && x.state <= 10) acc(gs, r, 'hsAllState', `All-State (${Utils.ordinal(x.state)} at State, ${['freshman', 'sophomore', 'junior'][x.g - 9] || 'junior'})`, y);
        if (x.nxr === 1) acc(gs, r, 'nxrChampion', `NXR Champion (${['freshman', 'sophomore', 'junior'][x.g - 9] || 'junior'})`, y);
        if (x.nxn === 1) acc(gs, r, 'nxnChampion', `NXN Champion (${['freshman', 'sophomore', 'junior'][x.g - 9] || 'junior'})`, y);
        else if (x.nxn && x.nxn <= 15) acc(gs, r, 'nxnAllAmerican', `NXN All-American (${['freshman', 'sophomore', 'junior'][x.g - 9] || 'junior'})`, y);
      });
    });
    gs.year = realYear;
  }
  function rrLookup(rosterFor, f) {
    const e = rosterFor(f.schoolId).find((x) => x.id === f.athleteId); // (rare: individual qualifiers only)
    return e ? e.rr : 20;
  }

  /* ================================================================ *
   * Phase 8: national news (about two stories a week, at most)
   * ================================================================ */
  function news(gs, sea) {
    const h = st(gs);
    const w = gs.week;
    const out = [];
    const add = (text) => out.push(text);
    const gl = (G) => (G === 'M' ? "boys'" : "girls'");
    ['M', 'W'].forEach((G) => {
      // NXN: champions and streaks.
      const nx = sea.titles[G].nxn;
      if (nx && !sea.news['nxn' + G]) {
        sea.news['nxn' + G] = 1;
        if (nx.t) {
          let streak = 1;
          for (let y = sea.y - 1; h.titles && h.titles[y] && h.titles[y][G] && h.titles[y][G].nxn && h.titles[y][G].nxn.t === nx.t; y--) streak++;
          add(`🏆 NXN: ${nameOf(h, nx.t)} wins the ${gl(G)} team title${streak >= 2 ? ` for the ${Utils.ordinal(streak)} straight year` : ''}.`);
        }
      }
      // A new national #1, and #1 losing.
      const top = teamRankings(gs, G, 'nat', null, 1)[0];
      const was = sea.news['top' + G];
      if (top && w >= 4 && was && was !== top.sid) add(`📈 ${nameOf(h, top.sid)} moves to No. 1 in the national ${gl(G)} high school rankings.`);
      if (top) sea.news['top' + G] = top.sid;
      if (was && w >= 4) {
        const lost = sea.order.some((id) => {
          const m = sea.meets[id];
          return m.w === w && m.G === G && m.res && teamsOf(m).includes(was) && m.res.t.length >= 3 && m.res.t[0][0] !== was && m.k !== 'local';
        });
        if (lost && !sea.news['upset' + G + w]) { sea.news['upset' + G + w] = 1; add(`😮 Upset: national No. 1 ${nameOf(h, was)} is beaten this week.`); }
      }
    });
    // A generational phenom to watch (once, early).
    if (w === 3 && !sea.news.gen) {
      sea.news.gen = 1;
      const g = Object.values(gs.world.recruits || {}).find((r) => r.generational && r.hsSchoolId);
      if (g) add(`⭐ Phenom watch: ${g.fullName} of ${nameOf(h, g.hsSchoolId)} opens a senior season the whole country is watching.`);
    }
    out.slice(0, 2).forEach((t) => gs.logNews(t));
  }

  /* ================================================================ *
   * Setup, saves and the Following list
   * ================================================================ */
  // Build the world for a save that has none (new games, older saves).
  function ensure(gs, opts) {
    if (!gs || !gs.world) return null;
    if (st(gs)) return gs.hs;
    const t0 = Date.now();
    gs.hs = buildSchools(gs);
    gs.hs.follow = [];
    gs.hs.created = gs.year;
    onNewClass(gs, { noPast: false });
    if (!(opts && opts.noBackfill)) {
      try { backfill(gs); } catch (e) { if (window.console) console.warn('HS backfill failed', e); }
    }
    gs.hs.buildMs = Date.now() - t0;
    bumpIndex(gs);
    return gs.hs;
  }

  function follow(gs, sid, on) {
    const h = st(gs);
    if (!h || !h.schools[sid]) return false;
    h.follow = (h.follow || []).filter((x) => x !== sid);
    if (on) h.follow.push(sid);
    return true;
  }
  function isFollowed(gs, sid) { const h = st(gs); return !!(h && (h.follow || []).includes(sid)); }

  // This season's meets (newest first), optionally for one school.
  function meetsList(gs, opts) {
    const sea = season(gs);
    let list = sea.order.map((id) => sea.meets[id]).filter((m) => m.res);
    if (opts && opts.G) list = list.filter((m) => m.G === opts.G);
    if (opts && opts.sid) list = list.filter((m) => teamsOf(m).includes(opts.sid) || m.res.f.some((f) => f[2] === opts.sid));
    if (opts && opts.kind) list = list.filter((m) => opts.kind.includes(m.k));
    return list.sort((a, b) => b.w - a.w);
  }
  function meetById(gs, id) { const sea = season(gs); return sea.meets[id] || null; }
  function archive(gs, year) { const h = st(gs); return h && h.archive ? (h.archive[year] || []) : []; }
  function states(gs) { const h = st(gs); return h ? Object.keys(h.byState).sort((a, b) => stateName(a).localeCompare(stateName(b))) : []; }
  function schoolsIn(gs, S) { const h = st(gs); return h ? (h.byState[S] || []).slice() : []; }
  function isWorldId(gs, id) { const h = st(gs); return !!(h && typeof id === 'string' && h.schools[id]); }

  window.XCD.engine.HSWorld = {
    ensure, onNewClass, processWeek, afterWeek, onRollover, entriesFor,
    school, roster, seven, teamStrength, schoolsIn, states, isWorldId, nearestSchool,
    stateQualifiers, nxnOrder, season, meetsList, meetById, archive,
    importNow, nxrFieldFor, nxnFieldFor, reset,
    teamRankings, indRankings, history, records, titlesFor, trophies,
    follow, isFollowed, baseTime, calib,
    _hash: hash, _byId: byId, _expand: expand, _quickRace: quickRace, BACKFILL_YEARS
  };
})();
