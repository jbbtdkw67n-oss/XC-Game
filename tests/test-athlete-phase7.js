// Athlete Career, Phase 7: from runner to coach.
// Verifies:
//   - Offers arrive after nationals in the final season (never earlier),
//     reach the Inbox, and always include your alma mater
//   - The other offers sit near your alma mater's prestige (from school
//     prestige, not results), from any division
//   - The choice blocks the last week of the year until made; it can be
//     changed before the rollover
//   - At the rollover the runner graduates (into the alumni ledger) and you
//     become that program's assistant coach: standard starting ratings with
//     the archetype bump, reputation 12, your name, hometown and alma mater,
//     the chosen philosophies, and every saved athlete point as a coach point
//     (1 for 1); the old assistant is gone; your career starts fresh
//   - Spent points don't carry over
//   - A coach season plays through; the save round-trips
//   - A graduate with no choice gets offers and a hold
//   - UI: the offers pop-up, the Graduation screen, the accept modal, the
//     coaching intro, the Running Career section in My Career, and the former
//     runner line on the coach card; the athlete walkthrough opens and closes
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(600000);
  await pinRandom(page, 77);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) Engine: a full career into coaching ----
  const eng = await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife, C = X.engine.AthleteCoach, P = X.engine.AthletePortal, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer, PT = X.engine.AthletePoints, G = X.engine.AthleteGrad, CAL = X.data.CALENDAR;
    const out = { early: [] };
    const spec = AC.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 86;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 71 });
    const settle = () => {
      const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable));
      if (g.athleteCareer.phase === 'recruiting' && g.week === CAL.WEEKS_PER_YEAR - 2) AR.commit(g, AR.liveOffers(g)[0]);
      const ch = C.state(g) && C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay');
      const pv = P.view(g); if (pv && pv.open) P.withdraw(g);
    };
    let guard = 0;
    while (!G.state(g) && guard++ < 200) {
      settle();
      g.advanceWeek();
      const a = g.getPlayerAthlete();
      if (G.state(g) && a && !G.finalSeason(g, a)) out.early.push(g.year);
    }
    const gs = G.state(g);
    const a = g.getPlayerAthlete();
    out.offerAt = { week: gs.w, year: gs.y, elig: a.eligibilityRemaining, final: G.finalSeason(g, a), cls: a.classYear };
    out.offers = gs.offers.map((o) => ({ id: o.schoolId, alma: o.almaMater, p: o.prestige, div: o.division }));
    out.almaId = a.schoolId;
    out.almaP = Math.round(g.getSchool(a.schoolId).prestige);
    out.inbox = g.inbox.some((i) => i.eventType === 'athlete:coachingOffers');
    out.nav = X.ui.navItemsFor(g).some((n) => n.id === 'athgrad');
    // Spend a couple of points, save the rest.
    const rv = PT.ratingsView(g).filter((r) => r.ok);
    if (rv[0]) PT.buy(g, rv[0].key);
    // Run to the last week: the choice holds the week.
    while (g.week < CAL.WEEKS_PER_YEAR) { settle(); g.advanceWeek(); }
    const hold = AC.blockingDecision(g);
    out.hold = hold && hold.screen;
    out.bad = G.choose(g, 'nope').ok;
    const other = gs.offers.find((o) => !o.almaMater);
    G.choose(g, other.schoolId, { archetype: 'Tactician', trainingPhilosophy: 'norwegian', racePhilosophy: 'sit-and-kick' });
    out.changed = gs.chosen.schoolId === other.schoolId;
    const alma = gs.offers.find((o) => o.almaMater);
    G.choose(g, alma.schoolId, { archetype: 'Tactician', trainingPhilosophy: 'norwegian', racePhilosophy: 'sit-and-kick' });
    out.holdAfter = !!AC.blockingDecision(g);
    out.saved = PT.state(g).balance;
    out.spent = PT.state(g).spent;
    const school = g.getSchool(alma.schoolId);
    out.oldAsst = school.assistantId;
    out.runnerId = g.playerAthleteId;
    const runner = { first: a.firstName, last: a.lastName, home: [a.hometownCity, a.hometownState].filter(Boolean).join(', ') };
    settle();
    g.advanceWeek(); // the rollover
    const coach = g.getPlayerCoach();
    out.after = {
      athlete: g.isAthlete(), role: g.playerRole, assistant: g.isAssistant(), school: g.playerSchoolId === alma.schoolId,
      seat: school.assistantId === coach.id, oldGone: !g.world.coaches[out.oldAsst] || (g.world.coaches[out.oldAsst].schoolId !== alma.schoolId && school.assistantId !== out.oldAsst),
      name: coach.firstName === runner.first && coach.lastName === runner.last, home: coach.hometown === runner.home,
      almaMater: coach.almaMater === school.name, age: coach.age,
      ratings: [coach.recruiting, coach.training, coach.peaking, coach.culture], rep: coach.reputation,
      arch: coach.archetype, tp: coach.trainingPhilosophy, rp: coach.racePhilosophy,
      pts: coach.upgradePoints, converted: PT.state(g).converted, balance: PT.state(g).balance,
      former: !!coach.formerRunner && coach.formerRunner.athleteId === out.runnerId,
      alumni: (g.history.alumni || []).some((x) => x.athleteId === out.runnerId),
      inWorld: !!g.world.athletes[out.runnerId],
      phase: g.athleteCareer.phase, intro: g.athleteCareer.coachIntro && g.athleteCareer.coachIntro.pending,
      career: g.career.stops.length === 1 && g.career.stops[0].role === 'Assistant' && g.career.seasons === 0,
      week1: g.week1 && g.week1.scheduleFinalized === false,
      inbox: g.inbox.some((i) => i.eventType === 'athlete:coaching'),
      tutorial: g.tutorial, pointsActive: PT.active(g)
    };
    // A coach season plays through.
    let err = null;
    try { for (let i = 0; i < CAL.WEEKS_PER_YEAR + 1; i++) g.advanceWeek(); } catch (e) { err = e.message; }
    out.season = { err, year: g.year, role: g.playerRole, seasons: g.career.seasons, coach: !!g.getPlayerCoach() };
    const g2 = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    out.rt = g2.playerCoachId === g.playerCoachId && g2.athleteCareer.graduation.done && g2.getPlayerCoach().formerRunner.athleteId === out.runnerId && !g2.isAthlete();
    return out;
  });
  ok(!eng.early.length, 'no offers before the final season: ' + eng.early);
  ok(eng.offerAt.week === X_AWARDS() && eng.offerAt.final, 'offers arrive the week after nationals in the final season: ' + JSON.stringify(eng.offerAt));
  ok(eng.offers.some((o) => o.alma && o.id === eng.almaId), 'your alma mater always offers: ' + JSON.stringify(eng.offers));
  ok(eng.offers.length >= 4, 'several programs offer: ' + eng.offers.length);
  ok(eng.offers.filter((o) => !o.alma).every((o) => o.p <= eng.almaP + 7 && o.p >= eng.almaP - 21), 'other offers sit near the alma mater\'s prestige: ' + JSON.stringify([eng.almaP, eng.offers]));
  ok(eng.inbox && eng.nav, 'offers reach the Inbox and the Graduation screen appears');
  ok(eng.hold === 'athgrad', 'the last week waits on the choice: ' + eng.hold);
  ok(eng.bad === false && eng.changed && !eng.holdAfter, 'a choice is checked, can change, and clears the hold');
  const A = eng.after;
  ok(!A.athlete && A.role === 'Assistant' && A.assistant && A.school && A.seat && A.oldGone, 'you become the alma mater\'s assistant coach: ' + JSON.stringify(A));
  ok(A.name && A.home && A.almaMater && A.age >= 21 && A.age <= 30, 'your name, hometown and alma mater carry over: ' + JSON.stringify([A.name, A.home, A.almaMater, A.age]));
  ok(A.ratings.join() === '58,50,64,50' && A.rep === 12 && A.arch === 'Tactician', 'standard assistant ratings with the archetype bump: ' + JSON.stringify([A.ratings, A.rep]));
  ok(A.tp === 'norwegian' && A.rp === 'sit-and-kick', 'your philosophies carry over');
  ok(A.pts === eng.saved && A.converted === eng.saved && A.balance === 0 && eng.saved > 0, 'saved athlete points become coach points 1 for 1: ' + JSON.stringify([eng.saved, A.pts, A.converted]));
  ok(eng.spent > 0, 'spent points stay spent (not converted)');
  ok(A.former && A.alumni && !A.inWorld, 'the runner graduates into the record books');
  ok(A.phase === 'coach' && A.intro && A.career && A.week1 && A.inbox && !A.tutorial && !A.pointsActive, 'a fresh coaching career begins: ' + JSON.stringify(A));
  ok(!eng.season.err && eng.season.coach && eng.season.role === 'Assistant' && eng.season.seasons >= 1, 'a coach season plays through: ' + JSON.stringify(eng.season));
  ok(eng.rt, 'the save round-trips');

  // ---- 2) A graduate who never chose gets offers and a hold ----
  const late = await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife, C = X.engine.AthleteCoach, P = X.engine.AthletePortal, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer, G = X.engine.AthleteGrad, CAL = X.data.CALENDAR;
    const spec = AC.defaultSpec(); spec.stars = 2; spec.sandbox = true; spec.potential = 70;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 72 });
    const settle = () => {
      const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable));
      if (g.athleteCareer.phase === 'recruiting' && g.week === CAL.WEEKS_PER_YEAR - 2) AR.commit(g, AR.liveOffers(g)[0]);
      const ch = C.state(g) && C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay');
      const pv = P.view(g); if (pv && pv.open) P.withdraw(g);
    };
    let guard = 0;
    while (!G.state(g) && guard++ < 200) { settle(); g.advanceWeek(); }
    // An older save: offers lost, runner graduates without them.
    delete g.athleteCareer.graduation;
    while (g.isAthlete() && g.getPlayerAthlete() && guard++ < 260) { settle(); g.advanceWeek(); }
    const out = { phase: g.athleteCareer.phase, offers: !!G.state(g), hold: (AC.blockingDecision(g) || {}).screen };
    const off = G.state(g) ? G.state(g).offers : [];
    out.alma = off.some((o) => o.almaMater);
    const r = off.length ? G.choose(g, off[0].schoolId, {}) : { ok: false };
    out.now = r.now; out.role = g.playerRole; out.arch = g.getPlayerCoach() && g.getPlayerCoach().archetype;
    out.rec = g.getPlayerCoach() && g.getPlayerCoach().recruiting;
    return out;
  });
  ok(late.phase === 'coach' || (late.offers && late.hold === 'athgrad'), 'a graduate without a choice gets offers and a hold: ' + JSON.stringify(late));
  ok(late.alma && late.now && late.role === 'Assistant' && late.arch === 'Recruiter' && late.rec === 64, 'choosing after graduation starts the job right away: ' + JSON.stringify(late));

  // ---- 3) UI ----
  await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife, C = X.engine.AthleteCoach, P = X.engine.AthletePortal, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer, G = X.engine.AthleteGrad, CAL = X.data.CALENDAR;
    const spec = AC.defaultSpec(); spec.stars = 5; spec.sandbox = true; spec.potential = 90;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 73 });
    let guard = 0;
    while (!G.state(g) && guard++ < 200) {
      const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable));
      if (g.athleteCareer.phase === 'recruiting' && g.week === CAL.WEEKS_PER_YEAR - 2) AR.commit(g, AR.liveOffers(g)[0]);
      const ch = C.state(g) && C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay');
      const pv = P.view(g); if (pv && pv.open) P.withdraw(g);
      g.advanceWeek();
    }
    X.ui.state.game = g; X.ui.state.currentScreen = 'athlete';
    X.ui.renderShell();
    X.ui.offerJobsAfter(g, false);
  });
  ok(await page.$('#active-modal #g-go'), 'the offers pop-up opens');
  await page.click('#active-modal #g-go');
  await page.waitForSelector('[data-gaccept]');
  ok(await page.$('.ac-grad-recap') && await page.$$eval('.ac-grad-offer', (c) => c.length) >= 4, 'the Graduation screen shows the career and the offers');
  await page.click('input[name="g-arch"][value="Developer"]', { force: true });
  await page.selectOption('#g-tp', 'norwegian');
  await page.click('[data-gaccept]', { timeout: 20000 });
  await page.click('#active-modal #g-yes');
  const chosen = await page.evaluate(() => { const g = window.XCD.ui.state.game.athleteCareer.graduation; return { s: !!g.chosen, a: g.setup.archetype, t: g.setup.trainingPhilosophy }; });
  ok(chosen.s && chosen.a === 'Developer' && chosen.t === 'norwegian', 'accepting stores the job and your coaching identity: ' + JSON.stringify(chosen));
  await page.evaluate(() => { window.XCD.ui.navigate('athlete'); });
  ok(await page.$('.ac-grad-card'), 'My Runner shows the job you accepted');
  await page.evaluate(() => {
    const X = window.XCD, g = X.ui.state.game, L = X.engine.AthleteLife;
    let guard = 0;
    while (g.isAthlete() && guard++ < 10) { const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable)); g.advanceWeek(); }
    X.ui.renderShell();
  });
  await page.waitForSelector('#ctut-start', { timeout: 5000 }).catch(() => {});
  ok(await page.$('#ctut-start'), 'the coaching intro opens');
  ok(await page.evaluate(() => window.XCD.ui.state.currentScreen) === 'dashboard', 'the new coach lands on the Dashboard');
  await page.click('#ctut-start');
  for (let i = 0; i < 3; i++) await page.click('#tut-next');
  ok(!(await page.$('#tutorial-overlay')), 'the coaching intro closes');
  ok(await page.evaluate(() => window.XCD.ui.state.game.athleteCareer.coachIntro.pending) === false, 'the intro is shown once');
  await page.evaluate(() => window.XCD.ui.navigate('history'));
  ok(await page.$('[data-runner]'), 'My Career shows the running career');
  await page.click('[data-runner]');
  ok(await page.$('#active-modal'), 'the running career opens the runner\'s profile');
  await page.evaluate(() => window.XCD.ui.closeModal());
  const card = await page.evaluate(() => { const X = window.XCD, g = X.ui.state.game; X.ui.showCoachCard(g.getPlayerCoach(), g); return document.querySelector('#active-modal').textContent; });
  ok(/Former runner/.test(card), 'the coach card remembers the runner');
  await page.evaluate(() => window.XCD.ui.closeModal());

  // The athlete walkthrough.
  await page.evaluate(() => {
    const X = window.XCD, AC = X.engine.AthleteCareer;
    const spec = AC.defaultSpec(); spec.sandbox = true;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 74 });
    g.athleteTutorial = { pending: true };
    X.ui.state.game = g; X.ui.state.currentScreen = 'athlete'; X.ui.renderShell();
  });
  await page.click('#atut-start');
  const steps = await page.$$eval('.tutorial-dot', (d) => d.length);
  ok(steps >= 6, 'the athlete walkthrough has a step per system: ' + steps);
  for (let i = 0; i < steps; i++) await page.click('#tut-next');
  ok(!(await page.$('#tutorial-overlay')) && await page.evaluate(() => window.XCD.ui.state.game.athleteTutorial.pending === false), 'the athlete walkthrough finishes');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS athlete phase 7');
}
function X_AWARDS() { return 16; }
run().catch((e) => { console.error(e); process.exit(1); });
