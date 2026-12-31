// Career realism pass: the hot seat, the coaching job market, and assistant
// coaches' careers.
// Verifies:
//   Phase 1 — hot seat
//   - The firing clock: a Hot Seat season adds a year, a Warm Seat season
//     pauses it, a Stable season resets it; two Hot Seat seasons fire the
//     player on Normal, Rookie patience allows three, and the podium-miss
//     rule keeps its three-season count; CPU coaches run the same clock
//   - One season's cooling is capped; a merely good squad no longer covers
//     for a buried one, but a truly elite squad still keeps the seat cool
//   - The player's seat heats deterministically (no rng drawn)
//   - The program standard falls back to today's prestige (old saves)
//   Phase 2 — how schools judge you
//   - Interest is a whole 1-95, deterministic, and rises with the résumé;
//     a poor track record, job-hopping and a hot seat (at bigger programs
//     only) lower it; open chairs draft the field biggest-first; division
//     jumps are capped; the résumé log keeps three seasons; leaving after one
//     season costs 3 reputation
//   Phase 3 — the market moves week to week (rivals leave → odds rise; big
//     programs cool on waiting; closed listings and direct offers hold; news
//     capped at two a week; old markets still evolve)
//   Phase 4 — after a firing: bigger programs pass, rebuilding ones lean in,
//     one or two assistant posts arrive (none at 75+ reputation), taking one
//     cancels the forced placement, and the fallback lands at the most
//     interested open chair without pushing anyone out
//   Phase 5 — assistant pedigree: a decorated staff brings more calls
//   Phase 6 — assistant retention: seasons served, minimum stays before a
//     bigger assistant job (unless +20 prestige) or a first head job, and
//     recruiting releases judged over three classes, unranked = 61st
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const errors = [];
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };

  const page = await browser.newPage();
  wireErrors(page, errors);
  page.setDefaultTimeout(120000);
  await newDynasty(page, { seed: 311 });

  const seat = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const A = window.XCD.engine.Awards;
    const C = window.XCD.engine.Coaching;
    const S = window.XCD.engine.Settings;
    const ps = g.getPlayerSchool();
    const pc = g.getPlayerCoach();
    const div = ps.division || 'DI';
    const total = C.divisionSize(g, div);
    const out = { total };

    const drop = (list, id) => list.filter((r) => r.schoolId !== id);
    const place = (id, gd, rank) => {
      const list = drop(g.rankings[gd], id);
      const at = list.findIndex((r) => (r.division || 'DI') === div && r.rank === rank);
      list.splice(Math.max(0, at), 0, { schoolId: id, rank, division: div });
      g.rankings[gd] = list;
    };
    const bury = (id, gd) => { g.rankings[gd] = drop(g.rankings[gd], id); };
    // Pin the expectation to the program's prestige (and neutralize the
    // prestige-at-hire anchor) so every case reads an exact target.
    const pin = (s, prestige) => {
      s.prestige = prestige;
      const p = 1 - prestige / 100;
      const part = { last: p, poll: p, talent: p };
      s.expectation = { year: g.year, M: { ...part }, W: { ...part } };
      const coach = g.world.coaches[s.coachId];
      (coach.stints || []).forEach((st) => { if (st.schoolId === s.id && st.endYear == null) st.prestigeStart = 0; });
    };
    const reset = (hot, yrs) => {
      pc.hotSeat = hot; pc.hotSeatYears = yrs; pc.yearsAtSchool = 4;
      pc.seatTrack = null; pc._podiumPressure = 0; pc.podiumMissStreak = 0;
      g.career.pendingFiring = null;
    };
    const season = (seed) => A.coachFirings(g, new window.XCD.core.SeededRNG(seed || 5));
    const firedNow = () => !!(g.career.pendingFiring && g.career.pendingFiring.fromId === ps.id);

    out.limit = S.hotSeatLimit(g);
    out.podiumLimit = S.podiumLimit(g);

    // --- Clock ---
    pin(ps, 50);
    const atTarget = Math.round(total * 0.48); // a hair better than the 0.5 target
    // Hot Seat season: the clock starts.
    reset(70, 0); bury(ps.id, 'M'); bury(ps.id, 'W'); season();
    out.hotYear = { yrs: pc.hotSeatYears, fired: firedNow() };
    // Warm season: the clock pauses.
    reset(50, 1); place(ps.id, 'M', atTarget); place(ps.id, 'W', atTarget); season();
    out.warmPause = { seat: pc.hotSeat, yrs: pc.hotSeatYears };
    // Stable season: the clock resets.
    reset(20, 1); place(ps.id, 'M', atTarget); place(ps.id, 'W', atTarget); season();
    out.stableReset = { seat: pc.hotSeat, yrs: pc.hotSeatYears };
    // Second Hot Seat season on Normal: fired.
    reset(70, 1); bury(ps.id, 'M'); bury(ps.id, 'W'); season();
    out.secondHot = { yrs: pc.hotSeatYears, fired: firedNow() };
    // Rookie-level patience: two Hot Seat seasons are survivable.
    const keepPatience = S.get(g, 'hotSeatPatience');
    S.set(g, 'hotSeatPatience', 1.6);
    out.rookieLimit = S.hotSeatLimit(g);
    reset(70, 1); bury(ps.id, 'M'); bury(ps.id, 'W'); season();
    out.rookieSecondHot = { yrs: pc.hotSeatYears, fired: firedNow() };
    S.set(g, 'hotSeatPatience', keepPatience);

    // --- Determinism: the player's heat ignores the rng ---
    reset(30, 0); bury(ps.id, 'M'); bury(ps.id, 'W'); season(1);
    const seatA = pc.hotSeat;
    reset(30, 0); bury(ps.id, 'M'); bury(ps.id, 'W'); season(987654);
    out.deterministic = { a: seatA, b: pc.hotSeat };

    // --- Cooling cap: a big climb outside the Top 25 cools at most 30 ---
    const strong = Math.max(26, Math.round(total * 0.1));
    reset(90, 0); pc.seatTrack = { schoolId: ps.id, pct: 0.9 };
    place(ps.id, 'M', strong); place(ps.id, 'W', strong); season();
    out.cooledFrom90 = pc.hotSeat;

    // --- One strong squad vs a buried one (high-expectation program) ---
    pin(ps, 85);
    // Merely good (top ~12%) + the other squad dead last: the seat heats.
    reset(40, 0); place(ps.id, 'M', Math.max(2, Math.round(total * 0.12))); bury(ps.id, 'W'); season();
    out.goodPlusBuried = pc.hotSeat;
    // Elite (#1) + the other squad dead last: still cools.
    reset(40, 0); place(ps.id, 'M', 1); bury(ps.id, 'W'); season();
    out.elitePlusBuried = pc.hotSeat;
    g.career.pendingFiring = null;

    // --- CPU coaches: two Hot Seat seasons and they're gone ---
    const cs = Object.values(g.world.schools).find((s) => s.id !== ps.id && s.coachId &&
      g.world.coaches[s.coachId] && !g.world.coaches[s.coachId].isPlayer && (s.division || 'DI') === div);
    const cc = g.world.coaches[cs.coachId];
    pin(cs, 90);
    cc.yearsAtSchool = 4; cc.hotSeat = 70; cc.hotSeatYears = 1; cc.seatTrack = null; cc._podiumPressure = 0; cc.podiumMissStreak = 0;
    bury(cs.id, 'M'); bury(cs.id, 'W'); season();
    out.cpuFired = cs.coachId !== cc.id;

    // --- Old saves: no stint record → today's prestige ---
    const fake = { id: 'sch_fake', prestige: 44, coachId: 'coach_fake' };
    g.world.coaches.coach_fake = { id: 'coach_fake', yearsAtSchool: 3 };
    out.noStints = C.programStandard(g, fake);
    g.world.coaches.coach_fake.stints = [{ schoolId: 'sch_fake', endYear: null }];
    out.noPrestigeStart = C.programStandard(g, fake);
    delete g.world.coaches.coach_fake;
    return out;
  });
  console.log('hot seat:', JSON.stringify(seat));
  ok(seat.limit === 2 && seat.podiumLimit === 3, 'Normal: two Hot Seat seasons, three missed podiums: ' + JSON.stringify(seat));
  ok(seat.hotYear.yrs === 1 && !seat.hotYear.fired, 'a first Hot Seat season starts the clock without a firing: ' + JSON.stringify(seat.hotYear));
  ok(seat.warmPause.seat >= 34 && seat.warmPause.seat < 62 && seat.warmPause.yrs === 1, 'a warm season pauses the clock: ' + JSON.stringify(seat.warmPause));
  ok(seat.stableReset.seat < 34 && seat.stableReset.yrs === 0, 'a stable season resets the clock: ' + JSON.stringify(seat.stableReset));
  ok(seat.secondHot.fired, 'a second Hot Seat season fires the player on Normal: ' + JSON.stringify(seat.secondHot));
  ok(seat.rookieLimit === 3 && seat.rookieSecondHot.yrs === 2 && !seat.rookieSecondHot.fired, 'Rookie patience survives two Hot Seat seasons: ' + JSON.stringify(seat));
  ok(seat.deterministic.a === seat.deterministic.b && seat.deterministic.a > 30, 'the player\'s seat heats the same whatever the rng: ' + JSON.stringify(seat.deterministic));
  ok(seat.cooledFrom90 >= 60 && seat.cooledFrom90 < 90, 'one season cools the seat by at most 30: ' + seat.cooledFrom90);
  ok(seat.goodPlusBuried > 40, 'a merely good squad does not cover for a buried one: ' + seat.goodPlusBuried);
  ok(seat.elitePlusBuried < 40, 'an elite squad still keeps the seat cool: ' + seat.elitePlusBuried);
  ok(seat.cpuFired, 'a CPU coach is fired after two Hot Seat seasons');
  ok(seat.noStints === 44 && seat.noPrestigeStart === 44, 'with no stint record the standard is today\'s prestige: ' + JSON.stringify(seat));
  await page.close();

  // ================= Phase 2: how schools judge you =================
  const jp = await browser.newPage();
  wireErrors(jp, errors);
  jp.setDefaultTimeout(120000);
  await newDynasty(jp, { seed: 312 });
  const judge = await jp.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const K = window.XCD.engine.Careers;
    const A = window.XCD.engine.Awards;
    const home = g.getPlayerSchool();
    const c = g.getPlayerCoach();
    const out = {};
    // Open a spread of chairs (their coaches hit the free-agent pool).
    const pool = Object.values(g.world.schools).filter((s) => s.id !== home.id && (s.division || 'DI') === 'DI' &&
      s.coachId && g.world.coaches[s.coachId] && !g.world.coaches[s.coachId].isPlayer)
      .sort((a, b) => a.prestige - b.prestige);
    const chairs = [];
    for (let i = 0; i < 10; i++) chairs.push(pool[Math.floor(i * (pool.length - 1) / 9)]);
    const dii = Object.values(g.world.schools).find((s) => s.division === 'DII' && s.coachId && !g.world.coaches[s.coachId].isPlayer);
    chairs.push(dii);
    chairs.forEach((s) => { const co = g.world.coaches[s.coachId]; co.schoolId = null; s.coachId = null; });
    // A résumé to judge.
    const profile = (p) => {
      c.reputation = p.rep; c.recruiting = p.rec; c.training = p.tr; c.yearsAtSchool = p.yrs; c.hotSeat = p.hs;
      home.prestige = p.hp; home.division = p.div || 'DI';
      c.careerRecord = Object.assign({}, c.careerRecord, { seasons: p.seasons, conferenceTitles: p.conf || 0, nationalTitles: p.nat || 0, allAmericans: p.aa || 0 });
      c.resumeLog = (p.log || []).map((d, i) => ({ y: 2000 + i, s: home.id, a: 0.5 - d, t: 0.5 })).reverse();
      g.career.pendingFiring = null;
    };
    const solid = { rep: 40, rec: 68, tr: 68, seasons: 7, conf: 1, aa: 6, log: [0.08, 0.06, 0.05], yrs: 6, hs: 0, hp: 45 };
    const interestAt = (s) => K.candidacyInterest(K.candidacyContext(g), s);

    // Bounds + determinism.
    profile(solid);
    const ctxA = K.candidacyContext(g), ctxB = K.candidacyContext(g);
    const all = chairs.map((s) => K.candidacyInterest(ctxA, s));
    out.all = all;
    out.inBounds = all.every((x) => Number.isInteger(x) && x >= 1 && x <= 95);
    out.deterministic = chairs.every((s, i) => K.candidacyInterest(ctxB, s) === all[i]);
    // A mid-market chair to compare résumés at (interest well off both ends).
    const mid = chairs.filter((s) => s.division !== 'DII').find((s) => { const x = interestAt(s); return x >= 15 && x <= 80; }) || chairs[3];
    out.midPrestige = mid.prestige;
    out.solidMid = interestAt(mid);
    // A stronger résumé gets more interest.
    profile(Object.assign({}, solid, { rep: 55, rec: 78, tr: 78, conf: 3, aa: 12 }));
    out.strongerMid = interestAt(mid);
    // Track record: missing targets three years running sinks the résumé.
    profile(Object.assign({}, solid, { log: [-0.1, -0.08, -0.06] }));
    out.badTrackMid = interestAt(mid);
    // Job-hopping: one season in.
    profile(Object.assign({}, solid, { yrs: 0 }));
    out.hopperMid = interestAt(mid);
    // Hot-seat stigma at a bigger program, none at a smaller one.
    const bigger = chairs.filter((s) => s.division !== 'DII').find((s) => s.prestige >= 45 + 15);
    const smaller = chairs.find((s) => s.division !== 'DII' && s.prestige <= 40);
    profile(solid); out.stableBig = interestAt(bigger); out.stableSmall = interestAt(smaller);
    profile(Object.assign({}, solid, { hs: 70 })); out.hotBig = interestAt(bigger); out.hotSmall = interestAt(smaller);
    // The field matters: a decorated free agent joins the market. The open
    // chairs draft biggest-first, so the top chair's field gets stronger and a
    // small chair's field is untouched (the star is gone before it picks).
    profile(solid);
    const top = chairs.filter((s) => s.division !== 'DII').reduce((a, b) => (b.prestige > a.prestige ? b : a));
    const ctx0 = K.candidacyContext(g);
    const before = { top: K.fieldScore(ctx0, top), mid: K.fieldScore(ctx0, mid) };
    const ace = Object.assign(JSON.parse(JSON.stringify(g.world.coaches[Object.values(g.world.schools).find((s) => s.coachId && !g.world.coaches[s.coachId].isPlayer).coachId])),
      { id: 'coach_ace_test', schoolId: null, role: 'Head', reputation: 85, recruiting: 90, training: 90, isPlayer: false });
    ace.careerRecord = Object.assign({}, ace.careerRecord, { nationalTitles: 3, conferenceTitles: 8, allAmericans: 30, seasons: 18 });
    g.world.coaches[ace.id] = ace;
    const ctx1 = K.candidacyContext(g);
    out.fieldBefore = before; out.fieldAfter = { top: K.fieldScore(ctx1, top), mid: K.fieldScore(ctx1, mid) };
    delete g.world.coaches[ace.id];
    // Division realism: a DIII coach (even a star) is a long shot for DI.
    const star = { rep: 65, rec: 80, tr: 80, seasons: 12, conf: 4, aa: 20, log: [0.15, 0.12, 0.1], yrs: 8, hs: 0, hp: 60 };
    const diChair = chairs[2];
    profile(Object.assign({}, star, { div: 'DIII' })); out.diiiToDi = interestAt(diChair); out.diiiToDii = interestAt(dii);
    profile(Object.assign({}, star, { div: 'DIII', nat: 1 })); out.diiiChampToDi = interestAt(diChair);
    profile(Object.assign({}, star, { div: 'DII' })); out.diiToDi = interestAt(diChair);
    profile(solid);

    // Track record is logged at grading: one entry per season, newest three.
    c.resumeLog = [{ y: 1990, s: home.id, a: 0.5, t: 0.5 }, { y: 1991, s: home.id, a: 0.5, t: 0.5 }, { y: 1992, s: home.id, a: 0.5, t: 0.5 }];
    A.coachFirings(g, new window.XCD.core.SeededRNG(3));
    A.coachFirings(g, new window.XCD.core.SeededRNG(3));
    g.career.pendingFiring = null;
    out.log = c.resumeLog.map((e) => e.y);
    out.year = g.year;
    out.logEntryOk = c.resumeLog.every((e) => typeof e.a === 'number' && typeof e.t === 'number');

    // One-and-done: leaving after one season costs reputation (save copy).
    const leave = (yrs) => {
      const g0 = window.XCD.ui.state.game;
      const gc = window.XCD.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g0.toJSON())));
      window.XCD.ui.state.game = gc;
      const pc = gc.getPlayerCoach();
      pc.yearsAtSchool = yrs; pc.reputation = 40; gc.career.pendingFiring = null;
      const target = Object.values(gc.world.schools).find((s) => s.id !== gc.playerSchoolId && s.division === 'DI' && !s.coachId);
      gc.jobOffers = { year: gc.year, expiresWeek: 99, offers: [{ schoolId: target.id, schoolName: target.name }] };
      const res = K.acceptOffer(gc, target.id);
      window.XCD.ui.state.game = g0;
      return { ok: res.ok, rep: pc.reputation };
    };
    out.quickLeave = leave(0);
    out.settledLeave = leave(3);

    // Old saves: no résumé log → the board still builds.
    delete c.resumeLog;
    out.noLogCtx = K.candidacyInterest(K.candidacyContext(g), mid);
    return out;
  });
  console.log('candidacy:', JSON.stringify(judge));
  ok(judge.inBounds, 'interest is a whole percent between 1 and 95: ' + JSON.stringify(judge.all));
  ok(judge.deterministic, 'the same market gives the same interest');
  ok(judge.strongerMid > judge.solidMid, 'a stronger résumé earns more interest: ' + JSON.stringify(judge));
  ok(judge.badTrackMid < judge.solidMid, 'three seasons short of target sink the résumé: ' + JSON.stringify(judge));
  ok(judge.hopperMid < judge.solidMid, 'one season in, schools are wary: ' + JSON.stringify(judge));
  ok(judge.hotBig < judge.stableBig && judge.hotSmall === judge.stableSmall, 'a hot seat scares bigger programs only: ' + JSON.stringify(judge));
  ok(judge.fieldAfter.top > judge.fieldBefore.top && judge.fieldAfter.mid === judge.fieldBefore.mid,
    'a star joining the market strengthens the top chair\'s field, not the small chair drafting after it: ' + JSON.stringify(judge));
  ok(judge.diiiToDi <= 10 && judge.diiiChampToDi <= 25 && judge.diiiChampToDi >= judge.diiiToDi, 'DIII to DI is a long shot (a title helps): ' + JSON.stringify(judge));
  ok(judge.diiiToDii <= 55 && judge.diiToDi <= 55, 'one division up is capped: ' + JSON.stringify(judge));
  ok(JSON.stringify(judge.log) === JSON.stringify([1991, 1992, judge.year]) && judge.logEntryOk,
    'the résumé log keeps the newest three seasons, one per year: ' + JSON.stringify(judge.log));
  ok(judge.quickLeave.ok && judge.quickLeave.rep === 37 && judge.settledLeave.ok && judge.settledLeave.rep === 40,
    'leaving after a single season costs 3 reputation, a settled move costs nothing: ' + JSON.stringify(judge));
  ok(Number.isInteger(judge.noLogCtx), 'a coach with no résumé log (old save) still gets judged');
  await jp.close();

  // ================= Phase 3: a market that moves =================
  const mp = await browser.newPage();
  wireErrors(mp, errors);
  mp.setDefaultTimeout(120000);
  await newDynasty(mp, { seed: 313 });
  const moving = await mp.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const K = window.XCD.engine.Careers;
    const CAL = window.XCD.data.CALENDAR;
    const home = g.getPlayerSchool();
    const c = g.getPlayerCoach();
    const out = {};
    // A solid head coach, a fresh offseason, and a spread of open chairs.
    c.reputation = 45; c.recruiting = 72; c.training = 72; c.yearsAtSchool = 6; c.hotSeat = 0;
    c.careerRecord = Object.assign({}, c.careerRecord, { seasons: 8, conferenceTitles: 2, allAmericans: 8 });
    c.resumeLog = [];
    g.career.pendingFiring = null; g.jobSearchClosedYear = null;
    g.week = CAL.AWARDS_WEEK;
    const pool = Object.values(g.world.schools).filter((s) => s.id !== home.id && (s.division || 'DI') === 'DI' &&
      s.coachId && g.world.coaches[s.coachId] && !g.world.coaches[s.coachId].isPlayer).sort((a, b) => a.prestige - b.prestige);
    for (let i = 0; i < 12; i++) {
      const s = pool[Math.floor(i * (pool.length - 1) / 11)];
      g.world.coaches[s.coachId].schoolId = null; s.coachId = null;
    }
    K.generateOffers(g, new window.XCD.core.SeededRNG(1));
    const m = g.jobOffers;
    out.opened = m && m.openedWeek === CAL.AWARDS_WEEK;
    // A closed listing and a direct offer that must not move.
    const heads = m.offers.filter((o) => !o.assistantRole);
    const closed = heads[heads.length - 1];
    closed.rejected = true; closed.interest = 33;
    m.offers.push({ schoolId: 'sch_direct_test', schoolName: 'Direct', assistantRole: true, prestige: 1 });
    // The field thins: every sitting head coach just took a job (off the poach
    // board) and the free agents sign elsewhere.
    const before = {};
    heads.forEach((o) => { before[o.schoolId] = o.interest; });
    Object.values(g.world.schools).forEach((s) => { if (s.coachId) s.coachChangedYear = g.year; });
    Object.values(g.world.coaches).forEach((co) => { if (!co.isPlayer && !co.schoolId && co.role === 'Head') co.role = 'Retired-test'; });
    g.newsLog = [];
    g.week = CAL.AWARDS_WEEK + 1;
    // No behind-the-scenes fill this week: an rng whose bool() always says no.
    const quiet = { bool: () => false, choice: (a) => a[0], next: () => 0.99, int: (a) => a, shuffle: (a) => a };
    K.evolveJobMarket(g, quiet);
    const after = {};
    m.offers.forEach((o) => { after[o.schoolId] = o.interest; });
    out.rose = heads.filter((o) => !o.rejected && after[o.schoolId] > before[o.schoolId]).length;
    out.fell = heads.filter((o) => !o.rejected && after[o.schoolId] < before[o.schoolId]).length;
    out.closedKept = after[closed.schoolId] === 33;
    out.directKept = m.offers.find((o) => o.schoolId === 'sch_direct_test').interest === undefined;
    const news = g.newsLog.filter((n) => n.week === g.week).map((n) => n.text);
    out.moveNews = news.filter((t) => /📈|📉/.test(t)).length;
    out.allBounded = m.offers.filter((o) => !o.assistantRole).every((o) => o.interest >= 1 && o.interest <= 95);
    // Waiting cools big programs: six weeks in, a 70+ chair is up to 6 points cooler.
    const big = heads.find((o) => !o.rejected && o.prestige >= 70);
    out.hasBig = !!big;
    if (big) {
      m.openedWeek = g.week; K.evolveJobMarket(g, quiet); const fresh = big.interest;
      m.openedWeek = g.week - 6; K.evolveJobMarket(g, quiet); const waited = big.interest;
      out.wait = { fresh, waited, expect: Math.max(1, fresh - 6) };
    }
    // An old save's market (no openedWeek) still evolves.
    delete m.openedWeek;
    try { K.evolveJobMarket(g, quiet); out.oldMarketOk = true; } catch (e) { out.oldMarketOk = String(e); }
    return out;
  });
  console.log('moving market:', JSON.stringify(moving));
  ok(moving.opened, 'the market records the week it opened');
  ok(moving.rose > 0 && moving.fell === 0, 'when rivals take other jobs, interest rises (and none falls): ' + JSON.stringify(moving));
  ok(moving.closedKept, 'a school that turned you down stays closed at its old number');
  ok(moving.directKept, 'a direct offer is not re-judged');
  ok(moving.moveNews >= 1 && moving.moveNews <= 2, 'big swings make the news, at most two a week: ' + moving.moveNews);
  ok(moving.allBounded, 'weekly interest stays between 1 and 95');
  ok(moving.hasBig && moving.wait.waited === moving.wait.expect, 'a big program cools on a candidate who keeps it waiting: ' + JSON.stringify(moving.wait));
  ok(moving.oldMarketOk === true, 'an old save\'s market evolves: ' + moving.oldMarketOk);
  await mp.close();

  // ================= Phase 4: the market after a firing =================
  const fp = await browser.newPage();
  wireErrors(fp, errors);
  fp.setDefaultTimeout(120000);
  await newDynasty(fp, { seed: 314 });
  const fired = await fp.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const K = window.XCD.engine.Careers;
    const CAL = window.XCD.data.CALENDAR;
    const home = g.getPlayerSchool();
    const c = g.getPlayerCoach();
    const out = {};
    home.prestige = 55; home.division = 'DI';
    c.reputation = 40; c.recruiting = 68; c.training = 68; c.yearsAtSchool = 5; c.hotSeat = 0;
    c.careerRecord = Object.assign({}, c.careerRecord, { seasons: 7, conferenceTitles: 1, allAmericans: 5 });
    c.resumeLog = [];
    g.jobSearchClosedYear = null; g.week = CAL.AWARDS_WEEK;
    const pool = Object.values(g.world.schools).filter((s) => s.id !== home.id && (s.division || 'DI') === 'DI' &&
      s.coachId && g.world.coaches[s.coachId] && !g.world.coaches[s.coachId].isPlayer).sort((a, b) => a.prestige - b.prestige);
    for (let i = 0; i < 12; i++) {
      const s = pool[Math.floor(i * (pool.length - 1) / 11)];
      g.world.coaches[s.coachId].schoolId = null; s.coachId = null;
    }
    const open = Object.values(g.world.schools).filter((s) => s.id !== home.id && !s.coachId);
    const rebuild = open.filter((s) => (s.division || 'DI') === 'DI' && s.prestige <= 40)[0];
    // Judged as fired vs. not, same résumé — at the bigger chair where the
    // calm résumé has the most going for it (so a drop is visible).
    g.career.pendingFiring = null;
    const calm = K.candidacyContext(g);
    const bigger = open.filter((s) => (s.division || 'DI') === 'DI' && s.prestige > home.prestige)
      .sort((a, b) => K.candidacyInterest(calm, b) - K.candidacyInterest(calm, a))[0];
    out.biggerPrestige = bigger.prestige;
    out.calm = { big: K.candidacyInterest(calm, bigger), rebuild: K.candidacyInterest(calm, rebuild) };
    g.career.pendingFiring = { fromId: home.id, year: g.year };
    const hot = K.candidacyContext(g);
    out.fired = { big: K.candidacyInterest(hot, bigger), rebuild: K.candidacyInterest(hot, rebuild) };
    // The awards-week board: assistant posts arrive for the fired coach.
    K.generateOffers(g, new window.XCD.core.SeededRNG(9));
    const asst = g.jobOffers.offers.filter((o) => o.assistantRole);
    out.asst = asst.map((o) => ({ p: o.prestige, kind: o.kind }));
    // Stature: a 75+ reputation coach gets no assistant offers.
    g.jobOffers = null; g.jobSearchClosedYear = null; g.marketStirredYear = g.year;
    c.reputation = 80;
    K.generateOffers(g, new window.XCD.core.SeededRNG(9));
    out.starAsst = g.jobOffers ? g.jobOffers.offers.filter((o) => o.assistantRole).length : 0;
    c.reputation = 40;

    // Taking a fresh-start assistant post cancels the forced placement (copy).
    {
      g.jobOffers = null; g.jobSearchClosedYear = null;
      K.generateOffers(g, new window.XCD.core.SeededRNG(9));
      const g0 = window.XCD.ui.state.game;
      const gc = window.XCD.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g0.toJSON())));
      window.XCD.ui.state.game = gc;
      const offer = gc.jobOffers.offers.find((o) => o.assistantRole);
      const res = offer ? K.acceptOffer(gc, offer.schoolId) : { ok: false };
      const placed = K.firePlayer(gc, new window.XCD.core.SeededRNG(4));
      out.tookAsst = { ok: res.ok, assistant: gc.isAssistant(), atOffer: offer && gc.playerSchoolId === offer.schoolId, placed };
      window.XCD.ui.state.game = g0;
    }

    // Untaken: the rollover places them at the open chair most interested
    // in a just-fired coach (own division) — nobody already in a job moves.
    g.jobOffers = null;
    g.career.pendingFiring = { fromId: home.id, year: g.year };
    const ctx = K.candidacyContext(g, { fired: true });
    const sameDiv = Object.values(g.world.schools).filter((s) => s.id !== home.id && !s.coachId && (s.division || 'DI') === 'DI');
    const expect = sameDiv.map((s) => ({ s, i: K.candidacyInterest(ctx, s) }))
      .sort((a, b) => (b.i - a.i) || (b.s.prestige - a.s.prestige) || (a.s.id < b.s.id ? -1 : 1))[0].s;
    const seated = Object.values(g.world.schools).filter((s) => s.coachId).map((s) => s.id + ':' + s.coachId);
    const moved = K.firePlayer(g, new window.XCD.core.SeededRNG(4));
    out.place = { moved, at: g.playerSchoolId, expect: expect.id, wasOpen: !seated.some((x) => x.startsWith(expect.id + ':')) };
    // Every coach who had a chair still has it, except the player's old one.
    const now = new Set(Object.values(g.world.schools).filter((s) => s.coachId).map((s) => s.id + ':' + s.coachId));
    out.nobodyPushedOut = seated.filter((x) => !x.startsWith(home.id + ':')).every((x) => now.has(x));
    out.timesFired = g.career.timesFired;
    return out;
  });
  console.log('after a firing:', JSON.stringify(fired));
  ok(fired.fired.big < fired.calm.big, 'a just-fired coach draws less interest from bigger programs: ' + JSON.stringify(fired));
  ok(fired.fired.rebuild > fired.calm.rebuild || fired.calm.rebuild >= 95, 'a rebuilding program sees a proven coach available: ' + JSON.stringify(fired));
  ok(fired.asst.length >= 1 && fired.asst.length <= 2 && fired.asst.every((o) => o.p >= 55), 'a fired coach gets one or two assistant posts at bigger programs: ' + JSON.stringify(fired.asst));
  ok(fired.asst.some((o) => o.kind === 'Assistant post — a fresh start'), 'the fresh-start posts are labeled: ' + JSON.stringify(fired.asst));
  ok(fired.starAsst === 0, 'nobody offers a 75+ reputation coach an assistant job');
  ok(fired.tookAsst.ok && fired.tookAsst.assistant && fired.tookAsst.atOffer && fired.tookAsst.placed === false,
    'taking a fresh-start post cancels the forced placement: ' + JSON.stringify(fired.tookAsst));
  ok(fired.place.moved && fired.place.at === fired.place.expect && fired.place.wasOpen, 'the fallback lands at the most interested open chair: ' + JSON.stringify(fired.place));
  ok(fired.nobodyPushedOut, 'no sitting coach is pushed out to make room');
  ok(fired.timesFired >= 1, 'the firing is recorded on the career');
  await fp.close();

  // ================= Phase 5: assistant pedigree =================
  const ap = await browser.newPage();
  wireErrors(ap, errors);
  ap.setDefaultTimeout(120000);
  await newDynasty(ap, { role: 'Assistant', seed: 315 });
  const ped = await ap.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const K = window.XCD.engine.Careers;
    const home = g.getPlayerSchool();
    const head = g.world.coaches[home.coachId];
    const c = g.getPlayerCoach();
    const out = { assistant: g.isAssistant() };
    // A young recruiter whose calls are still scarce (well under the cap of
    // three head-job offers), so the staff they come from can matter.
    c.reputation = 8; c.recruiting = 55; c.careerRecord = Object.assign({}, c.careerRecord, { bestClassRank: null });
    const pool = Object.values(g.world.schools).filter((s) => s.id !== home.id && (s.division || 'DI') === 'DI' &&
      s.coachId && g.world.coaches[s.coachId] && !g.world.coaches[s.coachId].isPlayer).sort((a, b) => a.prestige - b.prestige);
    for (let i = 0; i < 14; i++) {
      const s = pool[Math.floor(i * (pool.length - 1) / 13)];
      g.world.coaches[s.coachId].schoolId = null; s.coachId = null;
    }
    g.marketStirredYear = g.year; // no extra market churn between runs
    const keepRanks = { M: g.rankings.M, W: g.rankings.W };
    const plain = () => {
      head.careerRecord = Object.assign({}, head.careerRecord, { nationalTitles: 0, conferenceTitles: 0 });
      head.coachingTree = [];
      g.rankings.M = keepRanks.M.filter((r) => r.schoolId !== home.id);
      g.rankings.W = keepRanks.W.filter((r) => r.schoolId !== home.id);
    };
    const decorated = () => {
      head.careerRecord = Object.assign({}, head.careerRecord, { nationalTitles: 2, conferenceTitles: 5 });
      head.coachingTree = [1, 2, 3, 4, 5, 6].map((i) => ({ name: 'T' + i, coachId: 't' + i, year: 2000, school: 'X' }));
      g.rankings.M = [{ schoolId: home.id, rank: 1, division: home.division || 'DI' }].concat(keepRanks.M.filter((r) => r.schoolId !== home.id));
      g.rankings.W = keepRanks.W;
    };
    const offersOver = (setup) => {
      setup();
      let n = 0;
      for (let seed = 1; seed <= 20; seed++) {
        g.jobOffers = null; g.jobSearchClosedYear = null;
        K.generateAssistantOffers(g, new window.XCD.core.SeededRNG(seed));
        n += g.jobOffers ? g.jobOffers.offers.filter((o) => !o.internal).length : 0;
      }
      return n;
    };
    plain(); out.plainPed = K.staffPedigree(g, home);
    decorated(); out.decoratedPed = K.staffPedigree(g, home);
    out.plainOffers = offersOver(plain);
    out.decoratedOffers = offersOver(decorated);
    g.rankings.M = keepRanks.M; g.rankings.W = keepRanks.W;
    return out;
  });
  console.log('assistant pedigree:', JSON.stringify(ped));
  ok(ped.assistant, 'the pedigree dynasty is an assistant career');
  ok(ped.plainPed === 0, 'an undecorated, unranked staff carries no pedigree: ' + ped.plainPed);
  ok(ped.decoratedPed === 12, 'a decorated staff carries the full (capped) pedigree: ' + ped.decoratedPed);
  ok(ped.decoratedOffers > ped.plainOffers, 'a winning staff brings its assistant more calls: ' + JSON.stringify(ped));
  await ap.close();

  // ================= Phase 6: assistant retention =================
  const rp = await browser.newPage();
  wireErrors(rp, errors);
  rp.setDefaultTimeout(120000);
  await newDynasty(rp, { seed: 316 });
  const keep = await rp.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const K = window.XCD.engine.Careers;
    const CAL = window.XCD.data.CALENDAR;
    const out = {};
    // Seasons served counts the season just finished during the offseason.
    const probe = { yearsAtSchool: 1 };
    g.week = 1; out.servedSummer = K.seasonsServed(g, probe);
    g.week = CAL.AWARDS_WEEK + 2; out.servedOffseason = K.seasonsServed(g, probe);
    g.week = 1; // the rollover runs at week 1

    // Every CPU assistant: steady, mid-career, just hired, and (for the
    // recruiting check) two classes already on the books.
    const schools = Object.values(g.world.schools);
    const asstOf = (s) => s.assistantId && g.world.coaches[s.assistantId];
    const prestigeAt = {};
    schools.forEach((s) => {
      const a = asstOf(s);
      if (!a || a.isPlayer) return;
      a.reputation = 30; a.age = 40; a.yearsAtSchool = 0; a.poorRecruitingYears = 0;
      a.classGaps = s.prestige >= 65 ? [2, 2] : [0.11, 0.11];
      prestigeAt[a.id] = { p: s.prestige, sid: s.id };
    });
    // Nobody lands a ranked class this cycle.
    g.history.recruitingClasses = g.history.recruitingClasses || {};
    g.history.recruitingClasses[g.year - 1] = [];
    // Seed some open assistant seats at bigger programs to tempt movers.
    schools.filter((s) => s.prestige >= 60 && s.id !== g.playerSchoolId).slice(0, 25).forEach((s) => {
      const a = asstOf(s); if (a && !a.isPlayer) { delete prestigeAt[a.id]; delete g.world.coaches[a.id]; s.assistantId = null; }
    });
    const ids = Object.keys(prestigeAt);
    K.runAssistantCarousel(g, new window.XCD.core.SeededRNG(77));
    let highJudged = 0, highGone = 0, midJudged = 0, midGone = 0, moves = [];
    ids.forEach((id) => {
      const before = prestigeAt[id];
      const c = g.world.coaches[id];
      const high = before.p >= 65, midTier = before.p >= 38 && before.p < 50;
      if (high) highJudged++;
      if (midTier) midJudged++;
      if (!c) { if (high) highGone++; if (midTier) midGone++; return; }
      if (c.role === 'Assistant' && c.schoolId && c.schoolId !== before.sid) {
        const to = g.getSchool(c.schoolId);
        moves.push({ from: before.p, to: to.prestige, gaps: (c.classGaps || []).length });
      }
    });
    out.recruit = { highJudged, highGone, midJudged, midGone };
    out.moves = moves;
    out.moveOk = moves.every((m) => m.to >= m.from + 20);
    out.moverFreshLog = moves.every((m) => m.gaps === 0);

    // A first head job needs a season on staff (outside promotions).
    const trial = (yrs) => {
      let outsidePromos = 0;
      const target = schools.find((s) => s.id !== g.playerSchoolId && s.prestige < 40 && s.prestige > 25 && s.coachId);
      for (let seed = 1; seed <= 12; seed++) {
        Object.values(g.world.coaches).forEach((c) => { if (c.role === 'Assistant' && !c.isPlayer) { c.yearsAtSchool = yrs; c.reputation = 40; c.age = 40; } });
        const own = asstOf(target); if (own) own.reputation = 0; // keep the in-house path out of it
        const old = g.world.coaches[target.coachId];
        if (old) { old.schoolId = null; old.role = 'Retired-test'; }
        target.coachId = null;
        const outsideAssts = new Set(schools.filter((s) => s.id !== target.id).map((s) => s.assistantId).filter(Boolean));
        const hired = K.fillVacancy(g, target, new window.XCD.core.SeededRNG(seed), 0);
        if (hired && outsideAssts.has(hired.id)) outsidePromos++;
      }
      return outsidePromos;
    };
    out.promosRookies = trial(0);
    out.promosVeterans = trial(3);
    return out;
  });
  console.log('assistant retention:', JSON.stringify(keep));
  ok(keep.servedSummer === 1 && keep.servedOffseason === 2, 'seasons served counts the finished season in the offseason: ' + JSON.stringify(keep));
  ok(keep.recruit.midJudged > 0 && keep.recruit.midGone === 0, 'a mid program whose class falls just outside the top 60 is not a clear miss: ' + JSON.stringify(keep.recruit));
  ok(keep.recruit.highJudged > 0 && keep.recruit.highGone > 0 && keep.recruit.highGone < keep.recruit.highJudged * 0.6,
    'a big program\'s clear three-class miss releases some coordinators, not all at once: ' + JSON.stringify(keep.recruit));
  ok(keep.moveOk, 'an assistant with under two seasons only moves for a much bigger program: ' + JSON.stringify(keep.moves));
  ok(keep.moverFreshLog, 'a mover starts a fresh class record');
  ok(keep.promosRookies === 0 && keep.promosVeterans > 0, 'outside head-job promotions wait for a season on staff: ' + JSON.stringify(keep));
  await rp.close();

  await browser.close();
  if (errors.length) fails.push('page errors:\n' + errors.join('\n---\n'));
  if (fails.length) {
    console.log('FAILURES:\n' + fails.map((f) => ' ✗ ' + f).join('\n'));
    console.log('FAIL test-career-realism');
    process.exit(1);
  }
  console.log('PASS test-career-realism');
}

run().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
