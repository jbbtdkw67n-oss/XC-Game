// Achievements: 22 coach + 15 athlete goals, their own page in the menu.
// Verifies:
//   - The definitions: 22 coach, 15 athlete, unique ids, every one with a
//     name, icon and description
//   - A real coach season advances with the check running every week (and
//     stays cheap), and nothing unlocks that isn't true
//   - Coach unlocks from real ledgers: titles in each division, Triple
//     Crown, Clean Sweep, Three-Peat, Dynasty progress; nationals-day ones
//     (Magnificent Seven, One-Two Punch, Double Gold, Pack Attack,
//     Cinderella, Diamond in the Rough: a one-star All-American); a
//     generational signing
//   - An unlock writes news + an Inbox item and is toasted once
//   - Athlete unlocks from the runner's accolades (AA in all three
//     divisions, four-time AA, NCAA champion, Back-to-Back, Double Gold,
//     Wire to Wire, Banner Raiser) and the walk-on flag
//   - The save round-trips; an older save without achievements catches up
//     quietly on load (no Inbox flood)
//   - UI: the Achievements entry in both menus, the Coach / Athlete tabs
//     (20 and 15 tiles), unlocked styling and progress meters, the phone
//     layout
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(600000);
  await pinRandom(page, 31);
  await newDynasty(page, {});

  // ---- 1) Definitions ----
  const defs = await page.evaluate(() => {
    const A = window.XCD.engine.Achievements;
    const ids = A.LIST.map((d) => d.id);
    return {
      coach: A.COACH.length, athlete: A.ATHLETE.length,
      unique: new Set(ids).size === ids.length,
      complete: A.LIST.every((d) => d.name && d.icon && d.desc && (d.test || (d.need && d.count))),
      modes: A.LIST.every((d) => d.mode === 'coach' || d.mode === 'athlete')
    };
  });
  ok(defs.coach === 22, 'there must be 22 coach achievements: ' + defs.coach);
  ok(defs.athlete === 15, 'there must be 15 athlete achievements: ' + defs.athlete);
  ok(defs.unique && defs.complete && defs.modes, 'every achievement needs a unique id, name, icon, description and test: ' + JSON.stringify(defs));

  // ---- 2) A real season: the check runs every week and stays cheap ----
  const season = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const A = window.XCD.engine.Achievements;
    const y0 = g.year;
    let guard = 0;
    while (g.year === y0 && guard++ < 30) {
      if (g.week1Complete && !g.week1Complete()) Object.keys(g.week1).forEach((k) => { g.week1[k] = true; });
      g.advanceWeek();
    }
    let worst = 0;
    for (let i = 0; i < 20; i++) {
      const t = performance.now();
      A.check(g);
      worst = Math.max(worst, performance.now() - t);
    }
    // Everything unlocked must actually be true.
    const u = A.unlocked(g);
    const wrong = Object.keys(u).filter((id) => {
      const d = A.BY_ID[id];
      if (d.seasonal) return false; // season-only checks read a season that has rolled over
      return d.need ? d.count(g) < d.need : !d.test(g);
    });
    return { years: g.year - y0, worst, unlocked: Object.keys(u), wrong, hasState: !!g.achievements };
  });
  ok(season.years === 1 && season.hasState, 'a full season advances with achievements saved: ' + JSON.stringify(season));
  ok(season.worst < 15, 'Achievements.check must stay cheap (ms): ' + season.worst.toFixed(2));
  ok(!season.wrong.length, 'nothing may unlock that is not true: ' + season.wrong.join(', '));

  // ---- 3) Coach unlocks from the ledgers ----
  const coach = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const A = window.XCD.engine.Achievements;
    const H = g.history;
    H.nationalChampions = H.nationalChampions || {};
    const me = g.playerCoachId;
    const add = (y, key, div) => {
      H.nationalChampions[y] = H.nationalChampions[y] || {};
      H.nationalChampions[y][key] = { team: 'X', teamId: g.playerSchoolId, division: div, coachId: me };
    };
    add(1990, 'DIII-M', 'DIII');
    // An unlock must not touch the id stream (counter + Math.random) that
    // later runners' ids, and so their personal noise, come from.
    const U = window.XCD.core.Utils;
    const before = U.generateId('probe').split('_')[1];
    const a1 = A.check(g);
    const after = U.generateId('probe').split('_')[1];
    const idStreamKept = parseInt(after, 36) === parseInt(before, 36) + 1;
    add(1991, 'DII-W', 'DII');
    add(1992, 'M', 'DI'); add(1992, 'W', 'DI');
    add(1993, 'M', 'DI'); add(1994, 'M', 'DI');
    const a2 = A.check(g);
    const dyn = A.progress(g, A.BY_ID.c_dynasty);
    const inbox = g.inbox.filter((i) => i.eventType === 'achievement:unlocked').length;
    const news = g.newsLog.some((n) => /ACHIEVEMENT UNLOCKED: Triple Crown/.test(n.text));
    // A generational talent signed this year.
    H.generational = (H.generational || []).concat([{ athleteId: 'x', name: 'Gen', schoolId: g.playerSchoolId, classYear: g.year }]);
    const a3 = A.check(g);
    // Fifteen straight nationals trips (women's), read from the final polls;
    // a 14-season run must not count.
    H.finalRanks = H.finalRanks || {};
    const row = (y, natW) => { H.finalRanks[y] = Object.assign({}, H.finalRanks[y] || {}, { [g.playerSchoolId]: [5, 5, me, 0, natW] }); };
    for (let y = 1960; y < 1974; y++) row(y, 8);
    row(1974, 0);
    const a4 = A.check(g);
    const p14 = A.progress(g, A.BY_ID.c_nats_streak);
    for (let y = 1975; y < 1990; y++) row(y, 3);
    const a5 = A.check(g);
    return { idStreamKept, a1, a2, a3, a4, a5, p14, dyn, inbox, news, fresh: (g.achievements.fresh || []).length };
  });
  ok(coach.idStreamKept, 'announcing an unlock must not advance the shared id stream');
  ok(coach.a1.includes('c_title_d3') && coach.a1.length === 1, 'one DIII title unlocks only the DIII achievement: ' + coach.a1.join(','));
  ['c_title_d2', 'c_title_d1', 'c_triple_crown', 'c_sweep', 'c_threepeat'].forEach((id) =>
    ok(coach.a2.includes(id), `${id} must unlock from the title ledger: ` + coach.a2.join(',')));
  ok(!coach.a2.includes('c_dynasty') && coach.dyn && coach.dyn.have === 6 && coach.dyn.need === 10, 'Dynasty shows 6 / 10 progress: ' + JSON.stringify(coach.dyn));
  ok(coach.a3.includes('c_generational'), 'signing a generational talent unlocks Once in a Generation');
  ok(!coach.a4.includes('c_nats_streak') && coach.p14 && coach.p14.have === 14, '14 straight nationals trips show 14 / 15: ' + JSON.stringify(coach.p14));
  ok(coach.a5.includes('c_nats_streak'), '15 straight nationals trips unlock Fifteen Straight: ' + coach.a5.join(','));
  ok(coach.inbox >= 6 && coach.news, 'unlocks write an Inbox item and news: ' + coach.inbox);

  // ---- 4) Nationals-day unlocks from a doctored nationals meet ----
  const nats = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const A = window.XCD.engine.Achievements;
    const s = g.season;
    // A fresh season: play to the awards week.
    let guard = 0;
    while (g.week < window.XCD.data.CALENDAR.AWARDS_WEEK && guard++ < 30) {
      if (g.week1Complete && !g.week1Complete()) Object.keys(g.week1).forEach((k) => { g.week1[k] = true; });
      g.advanceWeek();
    }
    const meet = g.season.meets[g.season.nationalsMeetId];
    if (!meet || !meet.results || !meet.results.M) return { skipped: true };
    const res = meet.results.M;
    const roster = g.getPlayerSchool().rosterM.slice(0, 7);
    roster.forEach((id) => { const a = g.world.athletes[id]; if (a) a.starRating = 3; });
    if (g.world.athletes[roster[3]]) g.world.athletes[roster[3]].starRating = 1;
    // Our seven take the first seven places; we win with 15 points.
    const ours = roster.map((id, i) => ({ athleteId: id, schoolId: g.playerSchoolId, place: i + 1, name: 'R' + i }));
    res.finishers = ours.concat(res.finishers.filter((f) => f.schoolId !== g.playerSchoolId));
    res.teamScores = [{ schoolId: g.playerSchoolId, place: 1, points: 15 }].concat(
      res.teamScores.filter((t) => t.schoolId !== g.playerSchoolId).map((t, i) => Object.assign({}, t, { place: i + 2 })));
    g.season.preseasonRanks.M[g.playerSchoolId] = 60;
    const got = A.check(g);
    return { got };
  });
  if (!nats.skipped) {
    ['c_seven_aa', 'c_one_two', 'c_podium_sweep', 'c_double_gold', 'c_pack', 'c_cinderella', 'c_one_star_aa'].forEach((id) =>
      ok(nats.got.includes(id), `${id} must unlock from the nationals results: ` + nats.got.join(',')));
  } else ok(false, 'the player squad must reach nationals results to test nationals unlocks');

  // ---- 4b) Perfect Season, and the coach-ledger goals the sections above
  //          don't reach ----
  const more = await page.evaluate(() => {
    const X = window.XCD, g = X.ui.state.game, A = X.engine.Achievements, H = g.history;
    // Perfect Season: every meet the men ran is a win, nationals included —
    // but not while one invitational is a loss.
    const run = Object.values(g.season.meets).filter((m) => m.results && m.results.M &&
      m.results.M.teamScores.some((t) => t.schoolId === g.playerSchoolId));
    const setPlace = (m, place) => {
      const ts = m.results.M.teamScores;
      const mine = ts.find((t) => t.schoolId === g.playerSchoolId);
      ts.forEach((t) => { if (t !== mine && t.place === place) t.place = mine.place; });
      mine.place = place;
    };
    run.forEach((m) => setPlace(m, 1));
    const loser = run.find((m) => m.type !== 'national');
    if (loser) setPlace(loser, 2);
    const perfectEarly = A.check(g).includes('c_perfect');
    if (loser) setPlace(loser, 1);
    const perfect = A.check(g).includes('c_perfect');
    // The Long Climb: the first job was in DIII (a DI title is on the books).
    const c = g.getPlayerCoach();
    const climbEarly = A.check(g).includes('c_climb');
    c.stints[0].division = 'DIII';
    const climb = A.check(g).includes('c_climb');
    // Redemption Arc: fired in 1991, titles after it.
    g.career.pendingFiring = { fromId: g.playerSchoolId, year: 1991 };
    const redemption = A.check(g).includes('c_redemption');
    g.career.pendingFiring = null;
    // Coach of the Decade and All-America Factory: counted, then earned.
    c.careerRecord.natCOY = 2; c.careerRecord.allAmericans = 99;
    const early = A.check(g);
    const coyP = A.progress(g, A.BY_ID.c_coy), aaP = A.progress(g, A.BY_ID.c_aa100);
    c.careerRecord.natCOY = 3; c.careerRecord.allAmericans = 100;
    const counted = A.check(g);
    // Signing Day Kings: the division's #1 class.
    // (Only classes signed while you held the job count, so this season's.)
    const realClass = H.recruitingClasses[g.year];
    H.recruitingClasses[1995] = [{ rank: 1, divisionRank: 1, division: 'DI', schoolId: g.playerSchoolId }];
    H.recruitingClasses[g.year] = [{ rank: 4, divisionRank: 2, division: 'DI', schoolId: g.playerSchoolId }];
    const class2 = A.check(g).includes('c_class1');
    H.recruitingClasses[g.year] = [{ rank: 1, divisionRank: 1, division: 'DI', schoolId: g.playerSchoolId }];
    const class1 = A.check(g).includes('c_class1');
    if (realClass) H.recruitingClasses[g.year] = realClass; else delete H.recruitingClasses[g.year];
    delete H.recruitingClasses[1995];
    // Full Circle: a coach who graduated from your Athlete Career in 1991
    // and won titles after.
    g.athleteCareer = { phase: 'coach', graduation: { done: true, y: 1991, runner: { accolades: [] } }, stops: [] };
    const circle = A.check(g).includes('a_full_circle');
    g.athleteCareer = null;
    return { raced: run.length, perfectEarly, perfect, climbEarly, climb, redemption,
      earlyCoy: early.includes('c_coy'), earlyAA: early.includes('c_aa100'), coyP, aaP,
      coy: counted.includes('c_coy'), aa: counted.includes('c_aa100'), class2, class1, circle };
  });
  ok(more.raced >= 5 && !more.perfectEarly && more.perfect, 'Perfect Season: one loss keeps it locked; winning every meet unlocks it: ' + JSON.stringify(more));
  ok(!more.climbEarly && more.climb, 'The Long Climb needs the first job to be in Division III: ' + JSON.stringify(more));
  ok(more.redemption, 'Redemption Arc unlocks with a title after a firing');
  ok(!more.earlyCoy && !more.earlyAA && more.coyP.have === 2 && more.aaP.have === 99 && more.coy && more.aa,
    'Coach of the Decade and All-America Factory count up and unlock at 3 and 100: ' + JSON.stringify(more));
  ok(!more.class2 && more.class1, "Signing Day Kings needs the division's #1 class (not #2), signed at your school");
  ok(more.circle, 'Full Circle unlocks for a graduated runner who wins a title as a coach');

  // ---- 5) Save round trip; an older save catches up quietly ----
  const trip = await page.evaluate(() => {
    const X = window.XCD;
    const g = X.ui.state.game;
    const before = Object.keys(X.engine.Achievements.unlocked(g)).sort();
    const json = JSON.parse(JSON.stringify(g.toJSON()));
    const g2 = X.engine.GameState.fromJSON(json);
    const after = Object.keys(X.engine.Achievements.unlocked(g2)).sort();
    // An "old" save: no achievements block at all.
    const old = JSON.parse(JSON.stringify(g.toJSON()));
    delete old.achievements;
    const inboxBefore = old.inbox.length;
    const g3 = X.engine.GameState.fromJSON(old);
    const caught = Object.values(X.engine.Achievements.unlocked(g3));
    return {
      same: JSON.stringify(before) === JSON.stringify(after), n: before.length,
      caught: caught.length, quiet: caught.every((u) => u.caughtUp) && g3.inbox.length === inboxBefore
    };
  });
  ok(trip.same && trip.n >= 8, 'achievements must survive a save round trip: ' + JSON.stringify(trip));
  ok(trip.caught >= 6 && trip.quiet, 'an older save catches up quietly on load: ' + JSON.stringify(trip));

  // ---- 6) UI: menu entry, tabs, tiles ----
  await page.evaluate(() => { window.XCD.ui.navigate('dashboard'); });
  const navHas = await page.evaluate(() => !!document.querySelector('#sidebar [data-nav="achievements"]'));
  ok(navHas, 'the coach sidebar must list Achievements');
  await page.click('#sidebar [data-nav="achievements"]');
  await page.waitForSelector('.ach-grid');
  const ui1 = await page.evaluate(() => ({
    title: (document.querySelector('.screen-title h1') || {}).textContent,
    tiles: document.querySelectorAll('.ach-tile').length,
    unlocked: document.querySelectorAll('.ach-tile.unlocked').length,
    meters: document.querySelectorAll('.ach-tile .meter').length,
    activeTab: (document.querySelector('[data-ach-tab].active') || {}).dataset?.achTab,
    firstUnlocked: (document.querySelector('.ach-tile') || { classList: { contains: () => false } }).classList.contains('unlocked')
  }));
  ok(ui1.title === 'Achievements', 'page title: ' + ui1.title);
  ok(ui1.tiles === 22 && ui1.activeTab === 'coach', 'a coach opens on the Coach tab with 22 tiles: ' + JSON.stringify(ui1));
  ok(ui1.unlocked >= 8 && ui1.firstUnlocked && ui1.meters >= 1, 'unlocked tiles first, counted goals show meters: ' + JSON.stringify(ui1));
  await page.click('[data-ach-tab="athlete"]');
  const ui2 = await page.evaluate(() => ({
    tiles: document.querySelectorAll('.ach-tile').length,
    note: !!document.querySelector('.ach-note')
  }));
  ok(ui2.tiles === 15 && ui2.note, 'the Athlete tab lists 15 tiles and explains how to earn them: ' + JSON.stringify(ui2));

  // ---- 7) Athlete Career ----
  const ath = await page.evaluate(() => {
    const X = window.XCD, AC = X.engine.AthleteCareer, A = X.engine.Achievements;
    const spec = AC.defaultSpec(); spec.stars = 1; spec.sandbox = true;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 12 });
    X.ui.state.game = g;
    const nav = X.ui.navItemsFor(g).some((n) => n.id === 'achievements');
    const r = g.world.recruits[g.playerAthleteId] || g.world.athletes[g.playerAthleteId];
    const none = A.check(g);
    r.accolades = (r.accolades || []).concat([
      { year: 2001, type: 'nxnChampion', division: null },
      { year: 2002, type: 'allAmerican', division: 'DIII' },
      { year: 2003, type: 'allAmerican', division: 'DII' },
      { year: 2004, type: 'allAmerican', division: 'DI' },
      { year: 2005, type: 'allAmerican', division: 'DI' },
      { year: 2004, type: 'natChampIndiv', division: 'DI' },
      { year: 2005, type: 'natChampIndiv', division: 'DI' },
      { year: 2005, type: 'natChampTeam', division: 'DI' }
    ]);
    const got = A.check(g);
    // State title and national record (from the runner's milestones), fame,
    // and Scholar-Athlete (Academic All-American plus a 3.70 GPA).
    const ac = g.athleteCareer;
    ac.milestones = (ac.milestones || []).concat([{ key: 'hs:state:2026', title: 'STATE CHAMPION' }, { key: 'nr:8k:2005', title: 'NATIONAL RECORD' }]);
    ac.social = Object.assign(ac.social || {}, { followers: 499999, peakFollowers: 499999 });
    r.accolades.push({ year: 2005, type: 'academicAllAmerican', division: 'DI' });
    ac.graduation = { done: false, runner: { gpa: 3.6, accolades: [] } };
    const mid = A.check(g);
    const fameP = A.progress(g, A.BY_ID.a_famous);
    ac.social.peakFollowers = 500000;
    g.achievements.track.gpa = null; ac.graduation.runner.gpa = 3.7;
    const got2 = A.check(g);
    const coachGot = Object.keys(A.unlocked(g)).filter((id) => id.startsWith('c_'));
    return { nav, none, got, mid, fameP, got2, coachGot };
  });
  ok(ath.nav, 'the athlete menu must list Achievements');
  ok(!ath.none.length, 'a brand-new runner has nothing unlocked: ' + ath.none.join(','));
  ['a_aa_three', 'a_four_aa', 'a_ncaa', 'a_repeat', 'a_double', 'a_wire', 'a_team', 'a_nxn', 'a_one_star', 'a_underdog'].forEach((id) =>
    ok(ath.got.includes(id), `${id} must unlock from the runner's record: ` + ath.got.join(',')));
  ok(ath.mid.includes('a_state') && ath.mid.includes('a_record'), 'a state title and a national record unlock from milestones: ' + ath.mid.join(','));
  ok(!ath.mid.includes('a_famous') && ath.fameP.have === 499999 && ath.got2.includes('a_famous'), 'Household Name unlocks at 500,000 followers, not 499,999');
  ok(!ath.mid.includes('a_scholar') && ath.got2.includes('a_scholar'), 'Scholar-Athlete needs a 3.70 GPA (3.60 is not enough)');
  ok(!ath.coachGot.length, 'a runner earns no coach achievements: ' + ath.coachGot.join(','));

  await page.evaluate(() => { window.XCD.ui.navigate('achievements'); });
  await page.waitForSelector('.ach-grid');
  const ui3 = await page.evaluate(() => ({
    side: !!document.querySelector('#sidebar [data-nav="achievements"]'),
    tab: (document.querySelector('[data-ach-tab].active') || {}).dataset?.achTab,
    tiles: document.querySelectorAll('.ach-tile').length,
    unlocked: document.querySelectorAll('.ach-tile.unlocked').length
  }));
  ok(ui3.side && ui3.tab === 'athlete' && ui3.tiles === 15 && ui3.unlocked >= 10, 'a runner opens on the Athlete tab: ' + JSON.stringify(ui3));

  // ---- 8) Phone layout ----
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { window.XCD.ui.renderShell(); });
  await page.waitForSelector('.ach-grid');
  const phone = await page.evaluate(() => {
    const grid = document.querySelector('.ach-grid');
    const tile = document.querySelector('.ach-tile');
    return { cols: getComputedStyle(grid).gridTemplateColumns.split(' ').length, fits: tile.getBoundingClientRect().right <= window.innerWidth + 1 };
  });
  ok(phone.cols === 1 && phone.fits, 'on a phone the tiles stack in one column and fit: ' + JSON.stringify(phone));
  // Phones swap emoji for line icons and drop the ones they have none for;
  // achievement icons must survive that on both tabs.
  const blank = [];
  for (const tab of ['athlete', 'coach']) {
    await page.click(`[data-ach-tab="${tab}"]`);
    await page.waitForTimeout(100);
    blank.push(...await page.evaluate(() => [...document.querySelectorAll('.ach-tile')]
      .filter((t) => { const ic = t.querySelector('.ach-icon'); return !ic || !(ic.querySelector('svg, img') || ic.textContent.trim()); })
      .map((t) => t.textContent.trim().slice(0, 30))));
  }
  const mobile = await page.evaluate(() => !!(window.XCD.ui.isMobile && window.XCD.ui.isMobile()));
  ok(mobile && !blank.length, 'every achievement keeps its icon on a phone: ' + JSON.stringify({ mobile, blank }));

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-achievements');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-achievements');
}

run().catch((e) => { console.error(e); process.exit(1); });
