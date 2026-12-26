/*
 * The high-school senior season (Athlete Career).
 *
 * Before college, the player's runner races a full senior fall: preseason,
 * small local meets, invitationals, a marquee invitational, the league meet,
 * the sectional regional, the state meet, Nike Cross Regionals and Nike
 * Cross Nationals. Every race runs through the SAME race engine as college
 * (Races.simulateRace with meet.hs) and plays in the same Race Center.
 *
 * The fields are the shared recruiting class: every domestic high-school
 * recruit of the runner's gender races for a high school in their real
 * hometown. Each school's roster is filled out to seven with generated
 * underclassmen (deterministic, never saved), and small towns with no
 * recruit field all-underclass teams so meets are full-sized.
 *
 * Fair by construction: every high-school recruit (CPU or player) develops,
 * tires, recovers and gets hurt through the same weekly function. The
 * player's choices (time budget, NIL gear, life events) only modify it.
 *
 *   HighSchool.build(gs)                     the season (newAthleteGame)
 *   HighSchool.active(gs)                    senior fall in progress
 *   HighSchool.processWeek(gs)               race day + the weekly update
 *   HighSchool.entriesFor(gs, meet, gender)  race field (Races.simulateRace)
 *   HighSchool.baseTime(gs, rating, g, m)    calibrated prep 5K time
 *   HighSchool.teamTactic(gs, sid)           a high school's race plan
 *   HighSchool.schoolInfo(gs, sid)           a high school (GameState.getSchool)
 *   HighSchool.meets(gs) / meet(gs, id)      the season's meets
 *   HighSchool.nxnOrder(gs, gender)          NXN finish order (Awards.runNXN)
 *   HighSchool.roster(gs, sid)               a school's seven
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
  const Events = () => window.XCD.engine.Events;

  /* ---------------- small helpers ---------------- */
  function hash(str) {
    let h = 2166136261 >>> 0;
    const s = String(str);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  const rngFor = (gs, key) => new RNG(((gs.seed >>> 0) ^ hash(key)) >>> 0);
  const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const meetState = (st) => (st === 'DC' ? 'MD' : st);
  const stateName = (st) => (D.STATE_NAMES && D.STATE_NAMES[st]) || st;

  function st(gs) { return gs && gs.athleteCareer && gs.athleteCareer.hs; }
  // The high school world (js/engine/hsworld.js). A senior season built
  // while the world exists (h.world) uses its schools, leagues, sectionals,
  // underclassmen and fields; older seasons keep their own registry.
  const HSW = () => window.XCD.engine.HSWorld;
  function hasWorld(gs) { return !!(HSW() && gs && gs.hs && gs.hs.v); }
  function worldOn(gs) {
    if (!hasWorld(gs)) return false;
    const h = st(gs);
    return !h || h.skipped || !h.meets || !!h.world;
  }
  function player(gs) {
    const id = gs.playerAthleteId;
    return (gs.world.recruits || {})[id] || (gs.world.athletes || {})[id] || null;
  }
  function active(gs) {
    const h = st(gs);
    return !!(h && !h.skipped && h.year === gs.year && gs.isAthlete && gs.isAthlete() && (gs.world.recruits || {})[gs.playerAthleteId]);
  }
  // A season exists to show (this year or a finished one kept for history).
  function has(gs) { const h = st(gs); return !!(h && !h.skipped && h.meets); }
  function isHsId(id) { return typeof id === 'string' && (id.startsWith('hs-') || id.startsWith('hsf-')); }

  /* ---------------- the school registry ---------------- */
  // Derived from the recruiting class (deterministic), cached in memory.
  const cache = {};

  function townPoint(city, stt) {
    const t = D.townInfo ? D.townInfo(city, stt) : null;
    if (t) return { lat: t.lat, lon: t.lon };
    const big = D.townsFor ? D.townsFor(stt)[0] : null;
    const j = hash(city + stt);
    if (big) return { lat: big.lat + ((j % 100) - 50) / 120, lon: big.lon + (((j >> 8) % 100) - 50) / 120 };
    return { lat: 39, lon: -95 };
  }

  function makeSchool(sid, name, city, stt, recIds, filler) {
    const H = HSD();
    const p = townPoint(city, stt);
    const col = H.COLORS[hash(sid) % H.COLORS.length];
    const elev = H.elevationFor(stt);
    return {
      id: sid, hs: true, name, shortName: name.replace(/ High School$/, ' HS'),
      city, state: stt, lat: p.lat, lon: p.lon,
      colors: col.slice(), primaryColor: col[0], secondaryColor: col[1],
      recruits: recIds, fillerOnly: !!filler,
      weather: { altitude: D.altitudeCategory ? D.altitudeCategory(elev) : 'Low' },
      mascot: ''
    };
  }

  function registry(gs, gender) {
    const h = st(gs);
    if (worldOn(gs)) return worldRegistry(gs, gender || (h && h.gender) || 'M');
    if (!h) return null;
    const G = gender || h.gender;
    const key = `${gs.dynastyId}:${h.year}:${G}:${h.v || 1}`;
    if (cache[G] && cache[G].key === key) return cache[G].reg;
    const H = HSD();
    const recs = Object.values(gs.world.recruits || {})
      .filter((r) => r.source === 'HS' && r.gender === G && r.hometownState && r.hometownState !== 'INT' && !r.hsRetired)
      .sort((a, b) => (a.id < b.id ? -1 : 1));
    const groups = {};
    recs.forEach((r) => {
      const k = `${r.hometownState}|${r.hometownCity}`;
      (groups[k] = groups[k] || []).push(r);
    });
    const schools = {};
    const byRec = {};
    const byState = {};
    const SUFFIX = ['High School', 'North High School', 'South High School', 'Central High School', 'East High School', 'West High School', 'Senior High School'];
    Object.keys(groups).sort().forEach((k) => {
      const [stt, city] = k.split('|');
      const g = groups[k];
      const n = Math.max(1, Math.ceil(g.length / 4));
      for (let i = 0; i < n; i++) {
        const ids = g.filter((_, j) => j % n === i).map((r) => r.id);
        const sid = `hs-${stt}-${slug(city)}${i ? `-${i}` : ''}`;
        const school = makeSchool(sid, `${city} ${SUFFIX[i % SUFFIX.length]}`, city, stt, ids, false);
        schools[sid] = school;
        ids.forEach((id) => { byRec[id] = sid; });
        (byState[meetState(stt)] = byState[meetState(stt)] || []).push(sid);
      }
    });
    // Towns with no recruit still field a team of underclassmen, so every
    // state's meets are full-sized.
    (D.US_TOWN_STATES || Object.keys(byState)).forEach((stt) => {
      const ms = meetState(stt);
      const have = (byState[ms] || []).length;
      const target = Utils.clamp(Math.round(have * 1.6), 16, 44);
      if (have >= target || stt === 'DC') return;
      const used = new Set((byState[ms] || []).map((sid) => schools[sid].city));
      const towns = (D.townsFor ? D.townsFor(stt) : []).slice(0, 160);
      let added = have;
      for (const t of towns) {
        if (added >= target) break;
        if (used.has(t.name)) continue;
        const sid = `hs-${stt}-${slug(t.name)}`;
        if (schools[sid]) continue;
        schools[sid] = makeSchool(sid, `${t.name} High School`, t.name, stt, [], true);
        (byState[ms] = byState[ms] || []).push(sid);
        used.add(t.name);
        added++;
      }
    });
    cache[G] = { key, reg: { schools, byRec, byState, gender: G } };
    return cache[G].reg;
  }

  // The registry, read from the world: every school, its seniors of one
  // gender, and each senior's school.
  function worldRegistry(gs, G) {
    const hw = gs.hs;
    const key = `${gs.dynastyId}:w:${hw.ix || 0}:${gs.year}:${G}`;
    if (cache[G] && cache[G].key === key) return cache[G].reg;
    const W = HSW();
    const byRec = {};
    const recsBy = {};
    Object.values(gs.world.recruits || {}).forEach((r) => {
      if (r.gender !== G || r.source !== 'HS' || !r.hsSchoolId || r.hsRetired) return;
      byRec[r.id] = r.hsSchoolId;
      (recsBy[r.hsSchoolId] = recsBy[r.hsSchoolId] || []).push(r.id);
    });
    const schools = {};
    Object.keys(hw.schools).forEach((sid) => {
      const o = Object.assign({}, W.school(gs, sid));
      o.recruits = (recsBy[sid] || []).sort();
      o.fillerOnly = false;
      schools[sid] = o;
    });
    const byState = {};
    Object.keys(hw.byState).forEach((S) => { byState[S] = hw.byState[S].slice(); });
    cache[G] = { key, reg: { schools, byRec, byState, gender: G, world: true } };
    return cache[G].reg;
  }

  function schoolInfo(gs, sid) {
    if (!isHsId(sid)) return undefined;
    if (worldOn(gs)) return HSW().school(gs, sid);
    const h = st(gs);
    if (!h) return undefined;
    const reg = h.year === gs.year || h.year === gs.year - 1 ? safeRegistry(gs) : null;
    if (reg && reg.schools[sid]) return reg.schools[sid];
    const other = reg ? safeRegistry(gs, h.gender === 'M' ? 'W' : 'M') : null;
    if (other && other.schools[sid]) return other.schools[sid];
    const t = h.teamNames && h.teamNames[sid];
    if (t) return makeSchool(sid, t.name, t.city || '', t.state || '', [], true);
    return undefined;
  }
  function safeRegistry(gs, g) { try { return registry(gs, g); } catch (e) { return null; } }

  function playerSchoolId(gs) {
    const h = st(gs);
    return h ? h.schoolId : null;
  }

  /* ---------------- rosters ---------------- */
  // Underclass teammates, generated from the school id: stable every load.
  function fillerBase(gs, school) {
    const rr = school.recruits.map((id) => gs.world.recruits[id]).filter(Boolean).map((r) => Races().raceRating(r, 5000));
    const best = rr.length ? Math.max(...rr) : 18;
    const j = (hash(school.id + 'lvl') % 100) / 100;
    return Utils.clamp(15 + (best - 22) * 0.18 + (j - 0.5) * 10 + (school.fillerOnly ? -2 : 0), 8, 34);
  }

  const fillerCache = {};
  function fillers(gs, school, count, G) {
    const h = st(gs);
    const key = `${gs.dynastyId}:${h.year}:${school.id}:${G}:${count}`;
    if (fillerCache[key]) return fillerCache[key];
    const rng = rngFor(gs, `fill:${school.id}:${G}:${h.year}`);
    const base = fillerBase(gs, school);
    const names = D.namesFor('USA');
    const out = [];
    for (let i = 0; i < count; i++) {
      const lvl = base + rng.gaussian(0, 4) - i * 0.6;
      const at = () => Utils.clamp(lvl + rng.gaussian(0, 6), 4, 70);
      const first = rng.choice(G === 'M' ? names.M : names.W);
      const last = rng.choice(names.last);
      const a = {
        id: `hsf-${school.id}-${G}${i}`, filler: true, hs: true,
        firstName: first, lastName: last, fullName: `${first} ${last}`,
        gender: G, classYear: rng.choice(['Freshman', 'Sophomore', 'Junior', 'Junior', 'Senior']),
        vo2Max: at(), lactateThreshold: at(), runningEconomy: at(), stamina: at(), speed: at(),
        injuryResistance: Utils.clamp(rng.gaussian(58, 12), 20, 95), hillAdaptation: Utils.clamp(rng.gaussian(38, 12), 10, 80),
        consistency: Utils.clamp(rng.gaussian(52, 13), 15, 95), mentalToughness: Utils.clamp(lvl * 0.65 + 12 + rng.gaussian(0, 10), 8, 90),
        raceIQ: Utils.clamp(rng.gaussian(30, 10), 8, 80), confidence: Utils.clamp(rng.gaussian(56, 12), 20, 95),
        fitness: 0, fatigue: 0, morale: 72, sharpness: 55, preferredClimate: 'Any', tendencies: [],
        schoolId: school.id, hometownCity: school.city, hometownState: school.state
      };
      a.currentOverall = Math.round(a.vo2Max * 0.24 + a.lactateThreshold * 0.18 + a.runningEconomy * 0.18 + a.stamina * 0.18 + a.speed * 0.14 + a.injuryResistance * 0.08);
      out.push(a);
    }
    fillerCache[key] = out;
    return out;
  }

  // A school's full seven (recruits first by rating, then underclassmen).
  function roster(gs, sid, gender) {
    const reg = registry(gs, gender);
    const school = reg && reg.schools[sid];
    if (!school) return [];
    const recs = school.recruits.map((id) => gs.world.recruits[id]).filter(Boolean);
    const need = Math.max(0, HSD().ROSTER + 2 - recs.length);
    const fill = reg.world ? worldFillers(gs, school, need, reg.gender) : fillers(gs, school, need, reg.gender);
    return recs.concat(fill);
  }

  // The world's made-up underclassmen, as full runners (stable all season).
  function worldFillers(gs, school, count, G) {
    const key = `${gs.dynastyId}:w:${gs.year}:${school.id}:${G}:${count}`;
    if (fillerCache[key]) return fillerCache[key];
    const W = HSW();
    const out = W.roster(gs, school.id, G).filter((e) => e.uc).slice(0, count).map((e) => {
      const a = W._expand(gs, e, G, 10);
      a.hometownCity = school.city;
      a.hometownState = school.state;
      return a;
    });
    fillerCache[key] = out;
    return out;
  }

  function isInjured(gs, id) { const h = st(gs); return !!(h && h.inj && h.inj[id] > 0); }

  // The fitness a filler carries into a given week of the fall.
  function fillerForm(gs, a, week) {
    const p = Object.create(a);
    p.fitness = Utils.clamp(a.currentOverall * 0.55 + 18 + week * 1.1, 15, 90);
    p.fatigue = 14 + (hash(a.id + week) % 12);
    return p;
  }

  // A recruit's race-day self (the real record is never written by the sim).
  function proxyOf(rec, sid) {
    const p = Object.create(rec);
    p.schoolId = sid;
    return p;
  }

  // The seven who race (healthy, quickest first), as race entrants.
  function raceSeven(gs, sid, week, opts, gender) {
    const out = [];
    roster(gs, sid, gender).forEach((a) => {
      if (a.filler) { out.push(fillerForm(gs, a, week)); return; }
      if (isInjured(gs, a.id)) return;
      if (a.id === gs.playerAthleteId && (opts && opts.playerOut)) return;
      out.push(proxyOf(a, sid));
    });
    out.sort((x, y) => Races().raceRating(y, 5000) - Races().raceRating(x, 5000));
    // The player always races for their school when healthy and entered.
    const seven = out.slice(0, HSD().ROSTER);
    const me = out.find((a) => a.id === gs.playerAthleteId);
    if (me && !seven.includes(me)) { seven.pop(); seven.push(me); }
    return seven;
  }

  // An underclassman by id (hsf-<school>-<n>).
  function fillerById(gs, id) {
    if (typeof id !== 'string' || !id.startsWith('hsf-')) return null;
    const cut = id.lastIndexOf('-');
    const sid = id.slice(4, cut);
    const G = id.charAt(cut + 1);
    return roster(gs, sid, G === 'W' || G === 'M' ? G : null).find((a) => a.id === id) || null;
  }

  function teamStrength(gs, sid, week, gender) {
    const seven = raceSeven(gs, sid, week || 1, null, gender);
    if (seven.length < 5) return 0;
    const rr = seven.map((a) => Races().raceRating(a, 5000)).sort((a, b) => b - a).slice(0, 5);
    return rr.reduce((t, v) => t + v, 0) / 5;
  }

  /* ---------------- calibration: rating → prep 5K time ---------------- */
  function calibrate(gs, gender) {
    const R = Races();
    const pts = Object.values(gs.world.recruits || {})
      .filter((r) => r.gender === gender && r.source === 'HS' && typeof r.hsPB === 'number' && r.id !== gs.playerAthleteId)
      .map((r) => [R.raceRating(r, 5000), r.hsPB]);
    if (pts.length < 30) return gender === 'M' ? { a: 1153, b: -3.9 } : { a: 1310, b: -4.4 };
    const n = pts.length;
    const mx = pts.reduce((t, p) => t + p[0], 0) / n;
    const my = pts.reduce((t, p) => t + p[1], 0) / n;
    let sxy = 0, sxx = 0;
    pts.forEach(([x, y]) => { sxy += (x - mx) * (y - my); sxx += (x - mx) * (x - mx); });
    const b = sxx ? sxy / sxx : -3.9;
    // A PB is a best day on a fast course. The race engine's own costs
    // (course, weather, form, early-season fitness) add ~4%, so the base
    // sits a little under the PB line: an ordinary race lands ~2% slower
    // than a best, a great day on a fast course beats it.
    return { a: (my - b * mx) * 0.978, b: b * 0.978 };
  }

  function baseTime(gs, rating, gender, distanceM) {
    const h = st(gs);
    if (h && h.calib && !h.calib[gender]) h.calib[gender] = calibrate(gs, gender);
    // Outside the senior season (world meets, coach mode) the world keeps
    // the calibration, so it is worked out once a year, not every runner.
    const c = (h && h.calib && h.calib[gender]) || (hasWorld(gs) ? HSW().calib(gs, gender) : calibrate(gs, gender));
    // The very top of the class runs a little closer together than a
    // straight line predicts (prep 5K bests flatten out near 14 minutes).
    const r = rating > 70 ? 70 + (rating - 70) * 0.6 : rating;
    const t = c.a + c.b * r;
    return Math.max(gender === 'M' ? 780 : 880, t) * (distanceM / 5000);
  }

  function teamTactic(gs, sid) {
    const keys = ['even', 'even', 'pack', 'aggressive', 'sit-and-kick', 'conservative'];
    return keys[hash(sid) % keys.length];
  }

  /* ---------------- meets ---------------- */
  function courseFor(gs, kind, school, rng) {
    const H = HSD();
    const stt = school.state;
    const elev = H.elevationFor(stt);
    const parks = ['Community Park', 'Golf Course', 'Regional Park', 'Sports Complex', 'Memorial Park', 'State Park', 'Country Club', 'Farm'];
    return {
      course: kind === 'local' ? `${school.name} Course` : `${school.city} ${parks[hash(school.id + kind) % parks.length]}`,
      city: school.city, state: stt,
      hilliness: 15 + (hash(school.id + 'hill' + kind) % 50),
      altitudeFt: Math.max(0, Math.round(elev * (0.75 + rng.next() * 0.5)))
    };
  }

  function nearest(gs, fromSid, pool, n) {
    const reg = registry(gs);
    const from = reg.schools[fromSid];
    return pool
      .filter((sid) => sid !== fromSid)
      .map((sid) => ({ sid, d: D.townDistance(from, reg.schools[sid]) ?? 9999 }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n)
      .map((x) => x.sid);
  }

  function baseMeet(gs, h, week, kind, name, host, cm) {
    const H = HSD();
    return {
      id: `hsm-${h.year}-${week}`, hs: true, hsKind: kind, type: 'hs', championship: !!H.CHAMPIONSHIP[kind],
      name, week, year: h.year, gender: h.gender,
      hostId: host || null, venue: cm.course, courseMeta: Object.assign({ prestige: kind === 'nxn' ? 'Elite' : kind === 'big' || kind === 'nxr' || kind === 'state' ? 'High' : 'Standard' }, cm),
      conditions: null, distances: { M: H.DISTANCE, W: H.DISTANCE },
      schoolIds: [], field: { teams: [], indiv: [] }, fieldSet: false,
      teams: {}, results: {}, ran: false, playerIn: null, qual: null
    };
  }

  function build(gs) {
    const ac = gs.athleteCareer;
    const rec = player(gs);
    if (!ac || !rec || !gs.world.recruits || !gs.world.recruits[rec.id]) return null;
    const H = HSD();
    const h = ac.hs = {
      v: 1, year: gs.year, gender: rec.gender, state: meetState(rec.hometownState),
      region: H.nxnRegionFor(meetState(rec.hometownState)).key,
      schoolId: null, calib: {}, meets: {}, order: [], log: [], inj: {}, rest: {}, records: {},
      teamNames: {}, status: { stage: 'season', state: null, nxr: null, nxn: null }, done: false,
      world: hasWorld(gs)
    };
    h.calib[rec.gender] = calibrate(gs, rec.gender);
    const reg = registry(gs);
    h.schoolId = reg.byRec[rec.id];
    if (!h.schoolId) { ac.hs = { skipped: true }; return null; }
    const me = reg.schools[h.schoolId];
    const rng = rngFor(gs, `hsbuild:${h.year}`);
    const allIds = Object.keys(reg.schools);
    const inState = (reg.byState[h.state] || []).slice();
    const near = (n) => nearest(gs, h.schoolId, allIds, n);
    const nearIn = (n) => nearest(gs, h.schoolId, inState, n);
    const leagueWord = H.LEAGUE_WORDS[hash(h.schoolId) % H.LEAGUE_WORDS.length];
    // The league: the nearest in-state schools (the world's fixed league).
    let league = [h.schoolId].concat(nearIn(Math.min(7, inState.length - 1)));
    h.league = { name: `${leagueWord} League`, schools: league };
    // The sectional (state qualifier).
    const sectSize = Math.min(16, inState.length);
    let sectional = [h.schoolId].concat(nearIn(sectSize - 1));
    if (h.world) {
      const lg = gs.hs.leagues[me.leagueId];
      const sc = gs.hs.sects[me.sectionalId];
      if (lg) { league = [h.schoolId].concat(lg.ids.filter((x) => x !== h.schoolId)); h.league = { name: lg.n, schools: league }; }
      if (sc) sectional = [h.schoolId].concat(sc.ids.filter((x) => x !== h.schoolId));
    }
    h.sectional = sectional;

    H.SCHEDULE.forEach((row) => {
      const w = row.week;
      if (row.kind === 'preseason' || row.kind === 'rest') return;
      let m;
      if (row.kind === 'local') {
        const n = { 'Season Opener': 5, 'Tri-Meet': 2, 'Dual Meet': 1, 'Quad Meet': 3 }[row.name] || 3;
        const others = near(Math.max(n, 8)).filter((sid) => reg.schools[sid].state === me.state || true).slice(0, n);
        const hostSid = row.name === 'Dual Meet' ? others[0] : h.schoolId;
        const host = reg.schools[hostSid];
        const label = row.name === 'Season Opener' ? `${me.city} Season Opener` : row.name === 'Dual Meet' ? `${me.shortName} vs ${host.shortName}` : `${host.city} ${row.name}`;
        m = baseMeet(gs, h, w, 'local', label, hostSid, courseFor(gs, 'local', host, rng));
        m.field.teams = [h.schoolId].concat(others);
        m.fieldSet = true;
      } else if (row.kind === 'invite') {
        const pool = near(26);
        const hostSid = pool[(w * 3) % Math.min(8, pool.length)];
        const host = reg.schools[hostSid];
        const pat = H.INVITE_PATTERNS[hash(hostSid + w) % H.INVITE_PATTERNS.length];
        m = baseMeet(gs, h, w, 'invite', pat.replace('{town}', host.city).replace('{state}', stateName(host.state)), hostSid, courseFor(gs, 'invite', host, rng));
        m.field.teams = [h.schoolId].concat(rng.shuffle(pool.slice()).slice(0, 13 + rng.int(0, 5)));
        m.fieldSet = true;
      } else if (row.kind === 'big') {
        const fam = H.FAMOUS_INVITES.filter((f) => f.state === me.state);
        const pick = fam.length ? fam[hash(h.schoolId) % fam.length]
          : H.FAMOUS_INVITES.map((f) => ({ f, d: D.townDistance(me, townPoint(f.city, f.state)) ?? 9999 })).sort((a, b) => a.d - b.d)[0].f;
        m = baseMeet(gs, h, w, 'big', pick.name, null, { course: pick.course, city: pick.city, state: pick.state, hilliness: pick.hilliness, altitudeFt: pick.altitudeFt });
        // The championship race: the strongest teams within a long bus ride.
        const at = townPoint(pick.city, pick.state);
        const cands = allIds.filter((sid) => sid !== h.schoolId && (D.townDistance(at, reg.schools[sid]) ?? 9999) < 700)
          .map((sid) => ({ sid, s: teamStrength(gs, sid, w) + rng.gaussian(0, 2) })).sort((a, b) => b.s - a.s);
        m.field.teams = [h.schoolId].concat(cands.slice(0, (pick.size || 22) - 1).map((x) => x.sid));
        m.fieldSet = true;
      } else if (row.kind === 'league') {
        const hostSid = league[hash(h.league.name + h.year) % league.length];
        m = baseMeet(gs, h, w, 'league', `${h.league.name} Championship`, hostSid, courseFor(gs, 'league', reg.schools[hostSid], rng));
        m.field.teams = league.slice();
        m.fieldSet = true;
      } else if (row.kind === 'regional') {
        const hostSid = sectional[hash('sect' + h.year) % sectional.length];
        const secName = h.world && gs.hs.sects[me.sectionalId] ? gs.hs.sects[me.sectionalId].n : `${reg.schools[hostSid].city} Sectional`;
        m = baseMeet(gs, h, w, 'regional', `${stateName(h.state)} Regional: ${secName}`, hostSid, courseFor(gs, 'regional', reg.schools[hostSid], rng));
        m.field.teams = sectional.slice();
        m.fieldSet = true;
      } else if (row.kind === 'state') {
        const sm = H.STATE_MEETS[h.state];
        const big = D.townsFor ? D.townsFor(h.state)[0] : null;
        const cm = sm ? { course: sm.course, city: sm.city, state: h.state, hilliness: sm.hilliness, altitudeFt: sm.altitudeFt }
          : { course: `${big ? big.name : stateName(h.state)} State Championship Course`, city: big ? big.name : '', state: h.state, hilliness: 30 + (hash(h.state) % 30), altitudeFt: H.elevationFor(h.state) };
        m = baseMeet(gs, h, w, 'state', `${stateName(h.state)} State Championship`, null, cm);
      } else if (row.kind === 'nxr') {
        const r = H.NXN_REGIONS.find((x) => x.key === h.region);
        m = baseMeet(gs, h, w, 'nxr', `Nike Cross Regionals ${r.label}`, null, Object.assign({}, r.venue));
      } else if (row.kind === 'nxn') {
        m = baseMeet(gs, h, w, 'nxn', 'Nike Cross Nationals', null, Object.assign({}, H.NXN_VENUE));
      }
      if (!m) return;
      m.conditions = conditionsFor(gs, m, rng);
      h.meets[m.id] = m;
      h.order.push(m.id);
    });

    return h;
  }

  function conditionsFor(gs, m, rng) {
    const cm = m.courseMeta;
    const R = Races();
    const wx = R.raceDayWeather ? R.raceDayWeather(rng, { state: cm.state, altitudeFt: cm.altitudeFt }, m.week) : { tempF: 60, windMph: 5, rain: false, ground: 'Firm' };
    // A course known for mud (NXN) is often muddy, and slow even when dry.
    if (cm.wet && rng.next() < cm.wet) { wx.ground = 'Muddy'; wx.rain = true; }
    return Object.assign(wx, {
      slow: cm.slow || 0,
      hilliness: cm.hilliness,
      altitudeFt: cm.altitudeFt,
      altitude: D.altitudeCategory ? D.altitudeCategory(cm.altitudeFt || 0) : 'Low'
    });
  }

  function meets(gs) {
    const h = st(gs);
    if (!h || !h.order) return [];
    return h.order.map((id) => h.meets[id]).filter(Boolean);
  }
  function meet(gs, id) { const h = st(gs); return h && h.meets ? h.meets[id] : null; }
  function meetForWeek(gs, week) { return meets(gs).find((m) => m.week === week) || null; }
  function scheduleRow(week) { return HSD().SCHEDULE.find((r) => r.week === week) || null; }

  /* ---------------- the field ---------------- */
  function entriesFor(gs, m, gender) {
    // A world meet brings its own field (js/engine/hsworld.js).
    if (m.world) return HSW() ? HSW().entriesFor(gs, m, gender) : [];
    const h = st(gs);
    if (!h) return [];
    const out = [];
    const playerOut = gender !== h.gender || !playerEntered(gs, m);
    m.field.teams.forEach((sid) => {
      raceSeven(gs, sid, m.week, { playerOut }, gender).forEach((a) => out.push({ athlete: a, schoolId: sid }));
    });
    const reg = registry(gs, gender);
    m.field.indiv.forEach((id) => {
      if (out.some((e) => e.athlete.id === id)) return;
      const f = fillerById(gs, id);
      if (f) { out.push({ athlete: fillerForm(gs, f, m.week), schoolId: f.schoolId, individual: true }); return; }
      const r = gs.world.recruits[id];
      if (!r || isInjured(gs, id)) return;
      if (id === gs.playerAthleteId && playerOut) return;
      const sid = reg.byRec[id];
      out.push({ athlete: proxyOf(r, sid), schoolId: sid, individual: true });
    });
    return out;
  }

  // Is the runner on the line for this meet?
  function playerEntered(gs, m) {
    const h = st(gs);
    if (!h || isInjured(gs, gs.playerAthleteId)) return false;
    if (h.rest && h.rest[m.week] && !m.championship) return false;
    if (m.field.indiv.includes(gs.playerAthleteId)) return true;
    return m.field.teams.includes(h.schoolId);
  }

  function setRest(gs, week, on) {
    const h = st(gs);
    const m = meetForWeek(gs, week);
    if (!h || !m || m.championship || m.ran) return false;
    h.rest[week] = !!on;
    return true;
  }

  /* ---------------- weekly ---------------- */
  function processWeek(gs) {
    if (!active(gs)) return;
    const h = st(gs);
    const rng = rngFor(gs, `hsweek:${h.year}:${gs.week}`);
    const m = meetForWeek(gs, gs.week);
    if (m && !m.ran) runMeet(gs, m, rng);
    weekly(gs, rng);
    if (gs.week >= 15 && !h.done) h.done = true;
  }

  // The shared weekly update for every high-school recruit: development
  // toward potential, fitness, fatigue, injuries. The player's runner goes
  // through the same function; only their choices change the inputs.
  function weekly(gs, rng) {
    const h = st(gs);
    const inSeason = gs.week <= 15;
    const raced = new Set();
    const m = meetForWeek(gs, gs.week);
    if (m && m.ran && m.results[h.gender]) m.results[h.gender].finishers.forEach((f) => raced.add(f.athleteId));
    const Life = window.XCD.engine.AthleteLife;
    const AW = window.XCD.engine.AthleteWeek;
    const life = AW && AW.state ? AW.state(gs) : null;
    Object.values(gs.world.recruits || {}).forEach((r) => {
      if (r.source !== 'HS') return;
      const me = r.id === gs.playerAthleteId;
      const running = me && life ? life.budget.running : 40;
      const mods = {
        dev: me ? Utils.clamp((0.75 + running * 0.00625) * (Life && Life.devMod ? Life.devMod(gs) : 1), 0.55, 1.2) : 1,
        inj: me ? (running > 55 ? 1 + (running - 55) * 0.02 : 1) * (Life && Life.injMod ? Life.injMod(gs) : 1) : 1,
        load: (running - 35) * 0.25
      };
      developWeek(gs, r, mods, inSeason, raced.has(r.id), rng);
    });
  }

  const DEV_PROFILE_MULT = { normal: 1, early: 1.3, late: 0.7, bust: 0.45, legend: 1.6 };
  // Each runner's arc this fall: some surge, some plateau (fixed per season).
  function seasonArc(gs, r) {
    const h = st(gs);
    const u = (hash(`${r.id}:${h.year}:arc`) % 1000) / 1000;
    return 0.25 + Math.pow(u, 0.8) * 1.45; // 0.25 (stuck) … 1.7 (breakout)
  }

  function developWeek(gs, r, mods, inSeason, raced, rng) {
    const h = st(gs);
    const inj = h.inj || (h.inj = {});
    // Injuries: heal, or happen (fatigue and fragility raise the odds).
    if (inj[r.id] > 0) {
      inj[r.id] -= 1;
      r.fitness = Utils.clamp((r.fitness || 40) - 2.5, 10, 99);
      r.fatigue = Utils.clamp((r.fatigue || 0) * 0.5, 0, 100);
      if (inj[r.id] <= 0) {
        delete inj[r.id];
        if (r.id === gs.playerAthleteId) {
          gs.logNews(`🩹 ${r.fullName} is cleared to race again.`);
          if (Events()) Events().emit(gs, 'athlete:hsInjury', { healed: true });
        }
      }
      return;
    }
    const fat = r.fatigue || 0;
    const pInj = 0.0032 * (1 + Math.max(0, fat - 35) / 20) * (1.35 - (r.injuryResistance ?? 55) / 100) * mods.inj * (raced ? 1.3 : 1);
    if (inSeason && rng.bool(Utils.clamp(pInj, 0, 0.08))) {
      const weeks = rng.int(1, 4);
      inj[r.id] = weeks;
      if (r.id === gs.playerAthleteId) {
        const what = rng.choice(['a sore Achilles', 'shin splints', 'a rolled ankle', 'a tight hamstring', 'a stress reaction scare']);
        h.injuryNote = { what, weeks, y: gs.year, w: gs.week };
        gs.logNews(`🩹 ${r.fullName} is out about ${weeks} week${weeks === 1 ? '' : 's'} with ${what}.`);
        if (Events()) Events().emit(gs, 'athlete:hsInjury', { what, weeks });
      }
      return;
    }
    // Development: the gap to potential closes a little each week, shaped by
    // work ethic, development curve, the runner's arc this fall and luck.
    const gap = Math.max(0, (r.potential || r.currentOverall) - r.currentOverall);
    const work = 0.6 + (r.workEthic ?? 60) / 155;
    const prof = DEV_PROFILE_MULT[r.devProfile] ?? 1;
    const setback = rng.bool(0.04);
    let gain = setback ? -0.15 : gap * 0.0062 * work * prof * seasonArc(gs, r) * mods.dev * (inSeason ? 1 : 0.6) * (0.5 + rng.next());
    if (fat > 70) gain *= 0.5; // buried in fatigue, nothing sticks
    if (gain) {
      const keys = ['vo2Max', 'lactateThreshold', 'runningEconomy', 'stamina', 'speed'];
      const room = keys.map((k) => Math.max(0.5, (r.potential || 70) + 4 - (r[k] || 0)));
      const tot = room.reduce((t, v) => t + v, 0);
      // Progress banks in fractions and lands as whole points, the way
      // the college training engine moves ratings.
      const acc = (h.devAcc || (h.devAcc = {}))[r.id] || (h.devAcc[r.id] = [0, 0, 0, 0, 0]);
      let moved = false;
      keys.forEach((k, i) => {
        acc[i] += (gain / 0.92) * 5 * (room[i] / tot);
        while (acc[i] >= 1 && (r[k] || 0) < 99) { r[k] = Math.round(r[k] || 0) + 1; acc[i] -= 1; moved = true; }
        while (acc[i] <= -1 && (r[k] || 0) > 1) { r[k] = Math.round(r[k] || 0) - 1; acc[i] += 1; moved = true; }
        acc[i] = Math.round(acc[i] * 1000) / 1000;
      });
      if (moved && r.recalculateOverall) r.recalculateOverall();
    }
    // Fitness builds toward what the runner's training supports.
    const target = Utils.clamp(r.currentOverall * 0.55 + 22 + mods.load * 0.5 + (inSeason ? Math.min(gs.week, 12) * 0.6 : 0), 15, 95);
    r.fitness = Utils.clamp((r.fitness || 40) + (target - (r.fitness || 40)) * 0.18, 5, 99);
    // Fatigue: the week's load, recovery, and race day.
    r.fatigue = Utils.clamp(fat * 0.55 + 9 + mods.load + (raced ? 8 : 0), 0, 100);
  }

  /* ---------------- race day ---------------- */
  function runMeet(gs, m, rng) {
    const h = st(gs);
    if (!m.fieldSet) setField(gs, m, rng);
    m.playerIn = playerEntered(gs, m) ? (m.field.indiv.includes(gs.playerAthleteId) && !m.field.teams.includes(h.schoolId) ? 'indiv' : 'team') : null;
    m.schoolIds = m.field.teams.slice();
    const reg = registry(gs);
    m.field.teams.concat(m.field.indiv.map((id) => reg.byRec[id]).filter(Boolean)).forEach((sid) => {
      const s = reg.schools[sid];
      if (!s) return;
      m.teams[sid] = { name: s.name, colors: s.colors };
      h.teamNames[sid] = { name: s.name, city: s.city, state: s.state };
    });
    const res = Races().simulateRace(gs, m, h.gender, rng, true);
    m.ran = true;
    if (!res) return;
    m.results[h.gender] = res;
    stampRecords(gs, m, res);
    afterRace(gs, m, res, rng);
    qualify(gs, m, res, rng);
    // Keep the broadcast for the runner's own races and NXN; trim the rest.
    if (!m.playerIn && m.hsKind !== 'nxn') { delete res.splits; delete res.events; }
    if (m.playerIn || m.hsKind === 'nxn') h.lastMeetId = m.id;
  }

  // Course records for prep courses (separate from the college book).
  function seedRecord(gs, m) {
    const h = st(gs);
    const key = slug(m.courseMeta.course);
    if (!h.records[key]) {
      const rng = rngFor(gs, `rec:${key}`);
      const tier = { local: 56, invite: 63, league: 60, regional: 63, big: 72, state: 70, nxr: 74, nxn: 79 }[m.hsKind] || 62;
      const names = D.namesFor('USA');
      const c = h.calib[h.gender];
      let time = (c.a + c.b * (tier + rng.gaussian(0, 3))) * 0.985;
      time *= 1 + ((m.courseMeta.hilliness || 40) - 40) * 0.0005 + Math.max(0, (m.courseMeta.altitudeFt || 0) - 1000) / 1000 * 0.004;
      h.records[key] = {
        course: m.courseMeta.course, time: Math.round(time * 10) / 10,
        name: `${rng.choice(h.gender === 'M' ? names.M : names.W)} ${rng.choice(names.last)}`,
        year: rng.int(1998, h.year - 1), seeded: true
      };
    }
    return h.records[key];
  }

  function stampRecords(gs, m, res) {
    const rec = seedRecord(gs, m);
    m.recordBefore = Object.assign({}, rec);
    const best = res.finishers[0];
    if (best && best.time < rec.time) {
      best.cr = 'NCR';
      Object.assign(rec, { time: best.time, name: best.name, athleteId: best.athleteId, year: m.year, seeded: false });
      if (best.athleteId === gs.playerAthleteId) {
        milestone(gs, { key: `hscr:${m.id}`, icon: '🏁', tier: 2, title: 'Course Record!', body: `You ran ${fmt(best.time)} at ${m.name}, the fastest time ever run on ${m.courseMeta.course}.` });
      } else {
        gs.logNews(`🏁 ${best.name} breaks the ${m.courseMeta.course} course record at ${m.name} (${fmt(best.time)}).`);
      }
    }
  }

  const fmt = (t) => Races().formatTime(t);

  function milestone(gs, m) {
    const MS = window.XCD.engine.AthleteMilestones;
    if (MS) MS.add(gs, m);
  }

  function afterRace(gs, m, res, rng) {
    const h = st(gs);
    const H = HSD();
    const field = res.finisherCount;
    // Every recruit who raced: PB, confidence, race craft. Same for everyone.
    // Confidence follows the result against expectation (rank by rating
    // among the field's recruits vs rank at the finish).
    const recs = res.finishers.filter((f) => gs.world.recruits[f.athleteId]);
    const expRank = {};
    recs.slice().sort((a, b) => Races().raceRating(gs.world.recruits[b.athleteId], 5000) - Races().raceRating(gs.world.recruits[a.athleteId], 5000))
      .forEach((f, i) => { expRank[f.athleteId] = i + 1; });
    recs.forEach((f, i) => {
      const r = gs.world.recruits[f.athleteId];
      if (typeof r.hsPB !== 'number' || f.time < r.hsPB) { if (r.id === gs.playerAthleteId) f.pb = true; r.hsPB = Math.round(f.time); }
      const delta = (expRank[f.athleteId] - (i + 1)) / Math.max(6, recs.length * 0.2);
      r.confidence = Utils.clamp((r.confidence ?? 60) + Utils.clamp(delta * 1.5, -2, 2), 15, 99);
      if (r.learnRaceCraft) r.learnRaceCraft(m.championship ? 0.4 : 0.25);
    });
    const me = res.finishers.find((f) => f.athleteId === gs.playerAthleteId);
    const dnf = (res.dnfs || []).find((d) => d.athleteId === gs.playerAthleteId);
    const team = res.teamScores.find((t) => t.schoolId === h.schoolId);
    if (!me && !dnf) {
      if (m.hsKind && (m.field.teams.includes(h.schoolId))) {
        h.log.unshift({ y: h.year, w: m.week, meetId: m.id, name: m.name, kind: m.hsKind, place: null, field, time: null, teamPlace: team ? team.place : null, teams: res.teamScores.length, sat: true, why: isInjured(gs, gs.playerAthleteId) ? 'injured' : 'rested' });
      }
      return;
    }
    const entry = {
      y: h.year, w: m.week, meetId: m.id, name: m.name, kind: m.hsKind,
      place: me ? me.place : null, field, time: me ? me.time : null, dnf: !!dnf,
      teamPlace: team ? team.place : null, teams: res.teamScores.length,
      pb: !!(me && me.pb), cr: !!(me && me.cr), indiv: m.playerIn === 'indiv',
      gap: me && res.finishers[0] ? Math.round((me.time - res.finishers[0].time) * 10) / 10 : null
    };
    h.log.unshift(entry);
    // Fame from the result (AthleteLife reads the weight by kind).
    const Life = window.XCD.engine.AthleteLife;
    if (Life && Life.onRaceResult) Life.onRaceResult(gs, { level: 'hs', kind: m.hsKind, place: entry.place, field, dnf: entry.dnf, cr: entry.cr, weight: H.FAME_WEIGHT[m.hsKind] || 0.5, meet: m.name, teamWin: team && team.place === 1 });
    if (Events()) Events().emit(gs, 'athlete:hsRace', { meet: m.name, place: entry.place, field, time: entry.time ? fmt(entry.time) : null, dnf: entry.dnf, pb: entry.pb });
    const p = player(gs);
    if (dnf) { gs.logNews(`😣 ${p.fullName} does not finish at ${m.name}.`); return; }
    if (entry.place === 1) gs.logNews(`🥇 ${p.fullName} wins ${m.name} in ${fmt(entry.time)}.`);
    else if (entry.place <= 3 && m.hsKind !== 'local') gs.logNews(`🏃 ${p.fullName} takes ${Utils.ordinal(entry.place)} at ${m.name} (${fmt(entry.time)}).`);
    // Accomplishment pop-ups.
    const win = entry.place === 1;
    if (m.hsKind === 'league' && win) milestone(gs, { key: `hs:league:${h.year}`, icon: '🏆', tier: 1, title: 'League Champion', body: `You won the ${m.name} in ${fmt(entry.time)}.` });
    if (m.hsKind === 'regional' && win) milestone(gs, { key: `hs:reg:${h.year}`, icon: '🥇', tier: 1, title: 'Regional Champion', body: `You won the ${m.name} (${fmt(entry.time)}) and punched your ticket to State.` });
    if (m.hsKind === 'big' && win) milestone(gs, { key: `hs:big:${h.year}`, icon: '🌟', tier: 2, title: `${m.name} Champion`, body: `You beat the best teams in the region at one of the country's marquee meets (${fmt(entry.time)}). Recruiters noticed.` });
    if (m.hsKind === 'state' && win) milestone(gs, { key: `hs:state:${h.year}`, icon: '🏆', tier: 3, title: 'STATE CHAMPION', body: `You are the ${stateName(h.state)} state champion (${fmt(entry.time)}).` });
    else if (m.hsKind === 'state' && entry.place <= 3) milestone(gs, { key: `hs:statepod:${h.year}`, icon: '🥈', tier: 1, title: `${Utils.ordinal(entry.place)} at State`, body: `A state-meet podium at ${m.name} (${fmt(entry.time)}).` });
    if (m.hsKind === 'nxr' && win) milestone(gs, { key: `hs:nxrwin:${h.year}`, icon: '👟', tier: 2, title: 'Nike Cross Regionals Champion', body: `You won ${m.name} (${fmt(entry.time)}).` });
    // NXN itself opens the Nike Cross Nationals result pop-up (athrecruit).
    if (team && team.place === 1 && ['league', 'regional', 'state', 'nxr', 'nxn', 'big'].includes(m.hsKind)) {
      const sch = registry(gs).schools[h.schoolId];
      milestone(gs, { key: `hs:team:${m.hsKind}:${h.year}`, icon: '🏆', tier: m.hsKind === 'state' || m.hsKind === 'nxn' ? 3 : 1, title: `${sch ? sch.shortName : 'Your team'} wins ${m.hsKind === 'state' ? 'the state title' : m.hsKind === 'nxn' ? 'NXN' : m.name}`, body: `A team title: ${team.points} points.` });
    }
  }

  /* ---------------- qualification ---------------- */
  // Fields for the championship meets are set when the previous round ends.
  function setField(gs, m) { m.fieldSet = true; }

  function qualify(gs, m, res, rng) {
    const h = st(gs);
    const Q = HSD().QUAL;
    const reg = registry(gs);
    const inState = (reg.byState[h.state] || []).slice();
    const week = m.week;
    const indivNotOn = (list, teams) => list.filter((f) => !teams.includes(f.schoolId));
    const strengthRank = (pool) => pool.map((sid) => ({ sid, s: teamStrength(gs, sid, week) + rng.gaussian(0, 2.5) })).sort((a, b) => b.s - a.s).map((x) => x.sid);
    const runnerRank = (sids, exclude) => {
      const out = [];
      sids.forEach((sid) => (reg.schools[sid] ? reg.schools[sid].recruits : []).forEach((id) => {
        const r = gs.world.recruits[id];
        if (r && !exclude.has(id) && !isInjured(gs, id)) out.push({ id, s: Races().raceRating(r, 5000) + rng.gaussian(0, 3) });
      }));
      return out.sort((a, b) => b.s - a.s).map((x) => x.id);
    };
    const playerName = () => (player(gs) || {}).fullName;
    const stateMeet = meets(gs).find((x) => x.hsKind === 'state');
    const nxr = meets(gs).find((x) => x.hsKind === 'nxr');
    const nxn = meets(gs).find((x) => x.hsKind === 'nxn');

    if (m.hsKind === 'regional') {
      const n = inState.length;
      const S = m.field.teams.length;
      const stateTeams = Math.min(Q.stateTeams, Math.max(6, Math.round(n * 0.5)));
      const stateIndiv = Math.min(Q.stateIndiv, Math.max(10, Math.round(n * 1.1)));
      const tMine = Utils.clamp(Math.round(stateTeams * S / n), 2, Q.regionalTeams);
      const iMine = Utils.clamp(Math.round(stateIndiv * S / n), 3, Q.regionalIndiv);
      let teams = res.teamScores.slice(0, tMine).map((t) => t.schoolId);
      let indiv = indivNotOn(res.finishers, teams).slice(0, iMine).map((f) => f.athleteId);
      // The world: this sectional's qualifiers join every other sectional's.
      const wm = h.world && HSW() ? HSW().importNow(gs, m) : null;
      if (wm && wm.q) { teams = wm.q.teams.slice(); indiv = wm.q.indiv.slice(); }
      res.teamScores.forEach((t) => { if (teams.includes(t.schoolId)) t.stateBid = true; });
      res.finishers.forEach((f) => { if (indiv.includes(f.athleteId)) f.stateIndividual = true; if (teams.includes(f.schoolId)) f.stateTeam = true; });
      if (wm) {
        // Every sectional in the state raced this week: the real field.
        const q = HSW().stateQualifiers(gs, h.gender, h.state);
        stateMeet.field.teams = q.teams.slice();
        stateMeet.field.indiv = q.indiv.slice();
      } else {
        // The other sectionals send their best (by strength, with upsets).
        const others = inState.filter((sid) => !m.field.teams.includes(sid));
        const oTeams = strengthRank(others).slice(0, Math.max(0, stateTeams - teams.length));
        const exclude = new Set(indiv);
        const oIndiv = runnerRank(others.filter((sid) => !oTeams.includes(sid)), exclude).slice(0, Math.max(0, stateIndiv - indiv.length));
        // Fillers that qualified individually race as individuals too.
        stateMeet.field.teams = teams.concat(oTeams);
        stateMeet.field.indiv = indiv.concat(oIndiv);
      }
      stateMeet.fieldSet = true;
      const meIn = teams.includes(h.schoolId) || indiv.includes(gs.playerAthleteId);
      h.status.state = meIn ? (teams.includes(h.schoolId) ? 'team' : 'indiv') : 'out';
      milestoneQual(gs, 'state', meIn, h.status.state, m);
      if (meIn) gs.logNews(`🎟 ${playerName()} qualifies for the ${stateMeet.name}${h.status.state === 'team' ? ' with the team' : ' as an individual'}.`);
    } else if (m.hsKind === 'state') {
      // The state title changes hands: the winner of the race is champion.
      const champ = stateMeetAwards(gs, h.state, h.gender, res, m);
      if (champ && champ.athleteId !== gs.playerAthleteId) gs.logNews(`🏆 ${champ.name} wins the ${m.name}.`);
      // Every other state crowns its champions the same weekend (in the
      // world, those meets already ran this week).
      const wState = h.world && HSW() ? HSW().importNow(gs, m) : null;
      if (!wState) otherStateMeets(gs, rng);
      h.status.stateResult = res.finishers.findIndex((f) => f.athleteId === gs.playerAthleteId) + 1 || null;
      // Nike Cross Regionals: the state's best teams and runners, plus the
      // region's other states (by strength).
      const region = HSD().NXN_REGIONS.find((r) => r.key === h.region);
      const myTeams = res.teamScores.slice(0, 4).map((t) => t.schoolId);
      const myIndiv = indivNotOn(res.finishers, myTeams).slice(0, 18).map((f) => f.athleteId).filter((id) => gs.world.recruits[id]);
      let teams = myTeams.slice();
      let indiv = myIndiv.slice();
      const otherStates = region.states.map(meetState).filter((s, i, a) => s !== h.state && a.indexOf(s) === i);
      const perState = Math.max(2, Math.floor((Q.nxrFieldTeams - teams.length) / Math.max(1, otherStates.length)));
      otherStates.forEach((s) => {
        const pool = reg.byState[s] || [];
        const best = strengthRank(pool).slice(0, perState);
        teams = teams.concat(best);
        const ex = new Set(indiv);
        indiv = indiv.concat(runnerRank(pool.filter((sid) => !best.includes(sid)), ex).slice(0, Math.ceil((Q.nxrFieldIndiv - myIndiv.length) / Math.max(1, otherStates.length))));
      });
      nxr.field.teams = teams.slice(0, Q.nxrFieldTeams + 2);
      nxr.field.indiv = indiv;
      if (wState) {
        // The region's real state results.
        const q = HSW().nxrFieldFor(gs, h.gender, h.region);
        nxr.field.teams = q.teams.slice();
        nxr.field.indiv = q.indiv.slice();
      }
      nxr.fieldSet = true;
      const onTeam = wState ? nxr.field.teams.includes(h.schoolId) : myTeams.includes(h.schoolId);
      const meIn = onTeam || (wState ? nxr.field.indiv.includes(gs.playerAthleteId) : myIndiv.includes(gs.playerAthleteId));
      h.status.nxr = meIn ? (onTeam ? 'team' : 'indiv') : 'out';
      if (h.status.state !== 'out') milestoneQual(gs, 'nxr', meIn, h.status.nxr, m);
      if (!meIn) nxnDecision(gs, false);
    } else if (m.hsKind === 'nxr') {
      const wNxr = h.world && HSW() ? HSW().importNow(gs, m) : null;
      const w1 = res.finishers.find((f) => gs.world.recruits[f.athleteId]);
      const Legacy = window.XCD.engine.Legacy;
      // (The world gives the NXR titles when it books the race.)
      if (!wNxr && w1 && Legacy && Legacy.recordAccolade) Legacy.recordAccolade(gs.world.recruits[w1.athleteId], { year: h.year, division: null, conference: null, type: 'nxrChampion', label: m.name.replace('Nike Cross Regionals', 'NXR') + ' Champion', schoolId: null });
      const teams = res.teamScores.slice(0, Q.nxrTeams).map((t) => t.schoolId);
      const indiv = indivNotOn(res.finishers, teams).filter((f) => gs.world.recruits[f.athleteId]).slice(0, Q.nxrIndiv).map((f) => f.athleteId);
      res.teamScores.forEach((t, i) => { if (i < Q.nxrTeams) t.nationalsBid = 'auto'; });
      res.finishers.forEach((f) => {
        if (indiv.includes(f.athleteId)) { f.nationalsIndividual = true; }
        if (teams.includes(f.schoolId)) f.nationalsTeamQualifier = true;
      });
      // The other eight regions, by strength; then four at-large teams.
      let nTeams = teams.slice();
      let nIndiv = indiv.slice();
      const used = new Set(nxr.field.teams);
      HSD().NXN_REGIONS.filter((r) => r.key !== h.region).forEach((r) => {
        const pool = [].concat(...r.states.map(meetState).filter((s, i, a) => a.indexOf(s) === i).map((s) => reg.byState[s] || []));
        const ranked = strengthRank(pool);
        const best = ranked.slice(0, Q.nxrTeams);
        nTeams = nTeams.concat(best);
        const ex = new Set(nIndiv);
        nIndiv = nIndiv.concat(runnerRank(pool.filter((sid) => !best.includes(sid)), ex).slice(0, Q.nxrIndiv));
        ranked.slice(Q.nxrTeams, Q.nxrTeams + 3).forEach((sid) => used.add(sid));
      });
      // At-large: the strongest teams left nationally (this region's third
      // place at NXR included, judged on its NXR finish).
      const third = res.teamScores[Q.nxrTeams];
      const pool = Object.keys(reg.schools).filter((sid) => !nTeams.includes(sid) && !reg.schools[sid].fillerOnly);
      const ranked = strengthRank(pool).filter((sid) => !nxr.field.teams.includes(sid) || (third && sid === third.schoolId));
      const atLarge = ranked.slice(0, Q.nxnAtLargeTeams);
      if (third && !atLarge.includes(third.schoolId) && third.points < (res.teamScores[0].points * 2.4)) atLarge[atLarge.length - 1] = third.schoolId;
      res.teamScores.forEach((t) => { if (atLarge.includes(t.schoolId)) t.nationalsBid = 'atlarge'; });
      nTeams = nTeams.concat(atLarge);
      nIndiv = nIndiv.filter((id) => !nTeams.includes(reg.byRec[id]));
      if (wNxr) {
        // All nine regionals raced this week: the real NXN field.
        const q = HSW().nxnFieldFor(gs, h.gender);
        nTeams = q.teams.slice();
        nIndiv = q.indiv.slice();
        res.teamScores.forEach((t, i) => { t.nationalsBid = i < Q.nxrTeams ? 'auto' : nTeams.includes(t.schoolId) ? 'atlarge' : undefined; if (!t.nationalsBid) delete t.nationalsBid; });
        res.finishers.forEach((f) => { f.nationalsIndividual = nIndiv.includes(f.athleteId); });
      }
      nxn.field.teams = nTeams;
      nxn.field.indiv = nIndiv;
      nxn.fieldSet = true;
      const meIn = nTeams.includes(h.schoolId) || nIndiv.includes(gs.playerAthleteId);
      h.status.nxn = meIn ? (nTeams.includes(h.schoolId) ? 'team' : 'indiv') : 'out';
      milestoneQual(gs, 'nxn', meIn, h.status.nxn, m);
      nxnDecision(gs, meIn);
    } else if (m.hsKind === 'nxn') {
      if (h.world && HSW()) HSW().importNow(gs, m);
      const me = res.finishers.find((f) => f.athleteId === gs.playerAthleteId);
      const AR = window.XCD.engine.AthleteRecruiting;
      if (AR && me) {
        const ars = AR.state(gs);
        const win = res.finishers[0];
        ars.nxn = Object.assign(ars.nxn || {}, {
          decided: ars.nxn && ars.nxn.decided || gs.week, invited: true, inviteSeen: true,
          place: me.place, field: res.finisherCount, year: gs.year,
          time: fmt(me.time), gap: Math.max(0, Math.round(me.time - win.time)),
          top: res.finishers.slice(0, 10).map((f, i) => {
            const r = gs.world.recruits[f.athleteId];
            return { place: i + 1, name: f.name, state: r ? r.hometownState : (registry(gs).schools[f.schoolId] || {}).state, time: fmt(f.time), me: f.athleteId === gs.playerAthleteId };
          }),
          seen: false, applied: false, champion: me.place === 1, allAmerican: me.place <= 15, real: true
        });
      }
    }
  }

  /*
   * A state meet's honors, for every state: the race winner is the state
   * champion (the title on every recruit's profile), the top ten are
   * All-State, and the winning team's runners are team champions.
   */
  function stateMeetAwards(gs, S, G, res, m) {
    const h = st(gs);
    const Legacy = window.XCD.engine.Legacy;
    const recs = res.finishers.filter((f) => gs.world.recruits[f.athleteId]);
    const champ = recs[0] || null;
    // The title goes to the race winner: whoever held it on ratings alone
    // (the class generator's pick) gives it up, accolade and all.
    const gradYear = (gs.world.recruits[(champ || {}).athleteId] || {}).gradYear || h.year + 1;
    Object.values(gs.world.recruits).forEach((r) => {
      if (r.gender !== G || meetState(r.hometownState) !== S || (champ && r.id === champ.athleteId)) return;
      if (r.hsStateChampion) r.hsStateChampion = false;
      if (r.honorYears && r.honorYears.hsStateChamp) delete r.honorYears.hsStateChamp;
      if (r.accolades && r.accolades.length) r.accolades = r.accolades.filter((x) => x.type !== 'hsStateChamp' && x.type !== 'hsStateChampion');
    });
    const acc = (r, type, label, year) => { if (Legacy && Legacy.recordAccolade) Legacy.recordAccolade(r, { year: year || h.year, division: null, conference: null, type, label, schoolId: null }); };
    if (champ) {
      const cr = gs.world.recruits[champ.athleteId];
      cr.hsStateChampion = true;
      cr.hsStateTitle = h.year;
      cr.honorYears = cr.honorYears || {};
      cr.honorYears.hsStateChamp = [cr.gradYear || gradYear];
      // Same accolade CPU recruits carry ("XX HS State Champion").
      if (!(cr.accolades || []).some((x) => x.type === 'hsStateChamp')) acc(cr, 'hsStateChamp', `${S} HS State Champion`, cr.gradYear || gradYear);
    }
    res.finishers.slice(0, 10).forEach((f) => {
      const r = gs.world.recruits[f.athleteId];
      if (r) acc(r, 'hsAllState', `All-State (${Utils.ordinal(f.place)} at State)`);
    });
    const team = res.teamScores[0];
    if (team) {
      res.finishers.filter((f) => f.schoolId === team.schoolId).forEach((f) => {
        const r = gs.world.recruits[f.athleteId];
        if (r) acc(r, 'hsStateTeamChamp', 'State Team Champion');
      });
    }
    h.stateChamps = h.stateChamps || { M: {}, W: {} };
    const reg = registry(gs, G);
    h.stateChamps[G][S] = {
      id: champ ? champ.athleteId : null, name: champ ? champ.name : null, time: champ ? champ.time : null,
      team: team ? ((reg.schools[team.schoolId] || {}).name || null) : null, meet: m ? m.name : null
    };
    return champ;
  }

  // The other states' championships (and both genders'): a real race on the
  // state's course between its strongest teams and runners.
  function otherStateMeets(gs, rng) {
    const h = st(gs);
    const Q = HSD().QUAL;
    ['M', 'W'].forEach((G) => {
      const reg = registry(gs, G);
      Object.keys(reg.byState).sort().forEach((S) => {
        if (G === h.gender && S === h.state) return;
        const pool = reg.byState[S];
        if (!pool || pool.length < 3) return;
        const n = pool.length;
        const nT = Math.min(Q.stateTeams, Math.max(6, Math.round(n * 0.5)));
        const nI = Math.min(Q.stateIndiv, Math.max(10, Math.round(n * 1.1)));
        const teams = pool.map((sid) => ({ sid, s: teamStrength(gs, sid, 12, G) + rng.gaussian(0, 2.5) }))
          .sort((a, b) => b.s - a.s).slice(0, nT).map((x) => x.sid);
        const indiv = [];
        pool.filter((sid) => !teams.includes(sid)).forEach((sid) => (reg.schools[sid].recruits || []).forEach((id) => {
          const r = gs.world.recruits[id];
          if (r && !isInjured(gs, id)) indiv.push({ id, s: Races().raceRating(r, 5000) + rng.gaussian(0, 3) });
        }));
        indiv.sort((a, b) => b.s - a.s);
        const sm = HSD().STATE_MEETS[S];
        const big = D.townsFor ? D.townsFor(S)[0] : null;
        const cm = sm ? { course: sm.course, city: sm.city, state: S, hilliness: sm.hilliness, altitudeFt: sm.altitudeFt }
          : { course: `${big ? big.name : stateName(S)} State Championship Course`, city: big ? big.name : '', state: S, hilliness: 30 + (hash(S) % 30), altitudeFt: HSD().elevationFor(S) };
        const m = {
          id: `hsstate-${h.year}-${S}-${G}`, hs: true, hsKind: 'state', type: 'hs', championship: true,
          name: `${stateName(S)} State Championship`, week: 12, year: h.year, gender: G,
          courseMeta: cm, venue: cm.course, distances: { M: HSD().DISTANCE, W: HSD().DISTANCE },
          schoolIds: teams, field: { teams, indiv: indiv.slice(0, nI).map((x) => x.id) }, results: {}
        };
        m.conditions = conditionsFor(gs, m, rng);
        const res = Races().simulateRace(gs, m, G, rng, false);
        if (res) stateMeetAwards(gs, S, G, res, m);
      });
    });
  }

  // NXN invitation status in the recruitment state (the same fields the
  // recruitment screen and its pop-ups already read).
  function nxnDecision(gs, invited) {
    const AR = window.XCD.engine.AthleteRecruiting;
    if (!AR) return;
    const ars = AR.state(gs);
    if (ars.nxn && ars.nxn.decided) return;
    ars.nxn = { decided: gs.week, invited, place: null, seen: !invited, inviteSeen: false, real: true };
    if (invited) gs.logNews(`👟 ${(player(gs) || {}).fullName} qualifies for Nike Cross Nationals at Nike Cross Regionals.`);
    // Where the run ended: at State (never reached Nike Cross Regionals) or at NXR.
    const outAt = invited ? null : (st(gs).status && st(gs).status.nxr === 'out') || !(st(gs).status && st(gs).status.nxr) ? 'state' : 'nxr';
    if (Events()) Events().emit(gs, 'athlete:nxnInvite', { invited, outAt });
  }

  function milestoneQual(gs, stage, inField, how, m) {
    const h = st(gs);
    const label = { state: 'the State Championship', nxr: 'Nike Cross Regionals', nxn: 'Nike Cross Nationals' }[stage];
    h.quals = h.quals || [];
    h.quals.push({ stage, in: inField, how, w: m.week });
    if (!inField) return;
    milestone(gs, {
      key: `hs:q:${stage}:${h.year}`, icon: stage === 'nxn' ? '👟' : '🎟', tier: stage === 'nxn' ? 3 : 1,
      title: stage === 'nxn' ? 'Qualified for Nike Cross Nationals!' : `Qualified for ${label}`,
      body: `${how === 'team' ? 'Your team is in' : 'You earned an individual spot'}: ${m.name} sent you on to ${label}.`
    });
  }

  /* ---------------- NXN hook for Awards.runNXN ---------------- */
  // The real NXN finish order (recruits only), with each one's race place.
  function nxnOrder(gs, gender) {
    const h = st(gs);
    if (!h || h.skipped || gender !== h.gender || h.year !== gs.year) return null;
    const m = meets(gs).find((x) => x.hsKind === 'nxn');
    const res = m && m.results[gender];
    if (!res) return null;
    return res.finishers.map((f) => ({ r: gs.world.recruits[f.athleteId], place: f.place, time: f.time })).filter((x) => x.r);
  }

  /* ---------------- queries for the UI ---------------- */
  function upcoming(gs) {
    if (!active(gs)) return null;
    return meets(gs).find((m) => !m.ran && m.week >= gs.week) || null;
  }
  function lastResult(gs) {
    const h = st(gs);
    return h && h.log ? h.log.find((e) => !e.sat) || null : null;
  }
  function meetStatus(gs, m) {
    const h = st(gs);
    if (!h) return '';
    if (m.ran) return m.playerIn ? 'raced' : 'done';
    if (!m.fieldSet) {
      const need = { state: 'Qualify at Regionals', nxr: 'Qualify at State', nxn: 'Qualify at Nike Cross Regionals' }[m.hsKind];
      return need || 'Field TBD';
    }
    if (!playerEntered(gs, m)) return isInjured(gs, gs.playerAthleteId) ? 'Injured' : h.rest[m.week] ? 'Resting' : 'Not qualified';
    return 'Entered';
  }
  function injury(gs) {
    const h = st(gs);
    if (!h || !h.inj || !(h.inj[gs.playerAthleteId] > 0)) return null;
    return Object.assign({ weeks: h.inj[gs.playerAthleteId] }, h.injuryNote || {});
  }

  // The prep season summary that follows the runner into college.
  function summary(gs) {
    const h = st(gs);
    if (!h || h.skipped || !h.log) return null;
    const raced = h.log.filter((e) => !e.sat && !e.dnf && e.place);
    const wins = raced.filter((e) => e.place === 1).length;
    const stateRow = raced.find((e) => e.kind === 'state');
    const nxnRow = raced.find((e) => e.kind === 'nxn');
    const pb = raced.length ? Math.min(...raced.map((e) => e.time)) : null;
    const s = registry(gs) && registry(gs).schools[h.schoolId];
    return { races: raced.length, wins, state: stateRow ? stateRow.place : null, nxn: nxnRow ? nxnRow.place : null, pb, school: s ? s.name : (h.teamNames[h.schoolId] || {}).name, year: h.year };
  }

  // Old saves (from before the senior season) keep the old recruitment flow.
  function migrate(gs) {
    const ac = gs.athleteCareer;
    if (!ac || ac.hs) return;
    if (ac.phase === 'recruiting' && gs.week <= 2 && gs.world.recruits && gs.world.recruits[gs.playerAthleteId]) {
      try { build(gs); } catch (e) { ac.hs = { skipped: true }; }
    } else ac.hs = { skipped: true };
  }

  // Year rollover: keep the results, drop the heavy replay data.
  function onRollover(gs) {
    const h = st(gs);
    if (!h || h.skipped || !h.meets) return;
    if (gs.year - h.year >= 2) {
      Object.values(h.meets).forEach((m) => Object.values(m.results || {}).forEach((r) => { delete r.splits; delete r.events; if (r.finishers) r.finishers = r.finishers.slice(0, 60); }));
    }
  }

  window.XCD.engine.HighSchool = {
    build, active, has, migrate, onRollover, processWeek, entriesFor, baseTime, teamTactic,
    schoolInfo, playerSchoolId, roster, registry, meets, meet, meetForWeek, scheduleRow,
    nxnOrder, fillerById, upcoming, lastResult, meetStatus, playerEntered, setRest, injury, summary,
    isHsId, teamStrength,
    _calibrate: calibrate, _developWeek: developWeek, _hash: hash
  };
})();
