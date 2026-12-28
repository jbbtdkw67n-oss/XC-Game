// Retire into an Athlete Career: a coach retires and starts over as a
// high-school senior in the same world.
// Verifies:
//   - the choice is offseason-only, saved with the dynasty, and can be
//     called off; the coach keeps coaching until the season ends
//   - at the rollover the coach's career is sealed into the record books
//     (registry, My Career lineage), the old program gets a new head coach,
//     and the runner's senior fall starts in week 1 of the new year
//   - the world carries on: same schools, same history, same dynasty id
//   - coaching achievements stay earned; the runner's own record starts at 0
//   - the runner plays on: high-school weeks advance, the Athlete screen and
//     Achievements draw, and a save round-trip keeps it all
//   - the UI: Retire on My Career offers both paths, and the runner path
//     opens the athlete creator and marks the coming retirement
const path = require('path');
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  page.setDefaultTimeout(600000);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };

  await newDynasty(page, { seed: 31 });

  // ---- 1) The choice ----
  const pre = await page.evaluate(() => {
    const X = window.XCD, g = X.ui.state.game, C = X.engine.Careers, AC = X.engine.AthleteCareer;
    const adv = () => {
      if (!g.week1Complete()) Object.keys(g.week1).forEach((k) => { g.week1[k] = true; });
      g.weeklyFlow = { trainingConfirmed: true, recruitingDone: true };
      g.advanceWeek();
    };
    const spec = Object.assign(AC.defaultSpec(), { first: 'Riley', last: 'Novak', gender: 'W', stars: 3, sandbox: true });
    const early = C.requestAthleteRetirement(g, spec);
    while (g.seasonPhase !== 'Offseason') adv();
    // Earn a coach achievement to see it survive.
    g.achievements.unlocked.c_title_d3 = { y: g.year, w: g.week };
    const coach = g.getPlayerCoach();
    const school = g.getPlayerSchool();
    const asked = C.requestAthleteRetirement(g, spec);
    const cancelled = C.cancelAthleteRetirement(g) && !g.pendingAthlete;
    C.requestAthleteRetirement(g, spec);
    const saved = JSON.parse(JSON.stringify(g.toJSON())).pendingAthlete;
    window.__ra = { coachId: coach.id, coachName: coach.fullName, schoolId: school.id, year: g.year,
      schools: Object.keys(g.world.schools).length, dyn: g.dynastyId,
      careers: (g.history.playerCareers || []).length };
    return { early: early.ok, asked: asked.ok, cancelled, saved: !!(saved && saved.spec && saved.spec.first === 'Riley'),
      stillCoach: g.playerRole !== 'Athlete' && g.playerCoachId === coach.id, week: g.week };
  });
  ok(!pre.early, 'retiring into an athlete is offseason-only');
  ok(pre.asked && pre.cancelled && pre.saved && pre.stillCoach, 'the choice is made, saved, can be called off, and the coach keeps coaching: ' + JSON.stringify(pre));

  // ---- 2) The rollover ----
  const roll = await page.evaluate(() => {
    const X = window.XCD, g = X.ui.state.game, R = window.__ra;
    const adv = () => {
      if (!g.week1Complete()) Object.keys(g.week1).forEach((k) => { g.week1[k] = true; });
      g.weeklyFlow = { trainingConfirmed: true, recruitingDone: true };
      g.advanceWeek();
    };
    while (g.week !== 1) adv();
    const ac = g.athleteCareer || {};
    const rec = g.world.recruits[g.playerAthleteId];
    const reg = (g.history.coachRegistry || []).find((c) => c.id === R.coachId || c.name === R.coachName);
    const lineage = (g.history.playerCareers || []).slice(-1)[0] || {};
    const oldSchool = g.world.schools[R.schoolId];
    return {
      role: g.playerRole, year: g.year, week: g.week, phase: ac.phase, startYear: ac.startYear,
      runner: rec ? rec.fullName : null, senior: rec ? rec.gradYear : null,
      coachGone: !g.world.coaches[R.coachId], coachIdNull: g.playerCoachId === null, schoolIdNull: g.playerSchoolId === null,
      registry: !!reg, lineage: lineage.retiredYear, careers: (g.history.playerCareers || []).length,
      newHead: !!(oldSchool.coachId && g.world.coaches[oldSchool.coachId] && oldSchool.coachId !== R.coachId),
      hs: !!(ac.hs && !ac.hs.skipped), pending: g.pendingAthlete,
      sameWorld: Object.keys(g.world.schools).length === R.schools && g.dynastyId === R.dyn,
      coachAch: !!g.achievements.unlocked.c_title_d3, acc: Object.keys(g.achievements.track.acc || {}).length,
      news: g.newsLog.slice(0, 40).some((n) => /A NEW LIFE/.test(n.text))
    };
  });
  const R = await page.evaluate(() => window.__ra);
  ok(roll.role === 'Athlete' && roll.year === R.year + 1 && roll.week === 1 && roll.phase === 'recruiting' && roll.startYear === R.year + 1,
    'the runner takes the seat in week 1 of the new year: ' + JSON.stringify(roll));
  ok(roll.runner === 'Riley Novak' && roll.hs, 'the runner is the one created, with a senior high-school season: ' + JSON.stringify(roll));
  ok(roll.coachGone && roll.coachIdNull && roll.schoolIdNull, 'the coach leaves the seat and the world');
  ok(roll.registry && roll.lineage === R.year && roll.careers === R.careers + 1, 'the coaching career is sealed in the record books (retired in the final season\'s year): ' + JSON.stringify(roll));
  ok(roll.newHead, 'the old program has a new head coach for the new season');
  ok(roll.sameWorld && !roll.pending, 'the same world carries on, and the choice is spent');
  ok(roll.coachAch && roll.acc === 0, 'coaching achievements stay; the runner\'s record starts at zero');
  ok(roll.news, 'the news tells the story');

  // ---- 3) The runner plays on ----
  const play = await page.evaluate(() => {
    const X = window.XCD, g = X.ui.state.game, L = X.engine.AthleteLife;
    const resolveAll = () => { for (let i = 0; i < 4; i++) { if (L.pendingView(g)) L.resolve(g, 0); } };
    for (let i = 0; i < 6; i++) { resolveAll(); g.advanceWeek(); }
    const bad = [];
    X.ui.navItemsFor(g).forEach((n) => { X.ui.navigate(n.id); if (document.querySelector('.screen-error')) bad.push(n.id); });
    const g2 = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    return { week: g.week, bad, round: g2.playerRole === 'Athlete' && g2.playerAthleteId === g.playerAthleteId && !!g2.athleteCareer };
  });
  ok(play.week === 7 && !play.bad.length, 'the senior season plays and every athlete screen draws: ' + JSON.stringify(play));
  ok(play.round, 'a save round-trip keeps the new runner');

  // ---- 4) The UI path ----
  await newDynasty(page, { seed: 32 });
  await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    while (g.seasonPhase !== 'Offseason') {
      if (!g.week1Complete()) Object.keys(g.week1).forEach((k) => { g.week1[k] = true; });
      g.weeklyFlow = { trainingConfirmed: true, recruitingDone: true };
      g.advanceWeek();
    }
    window.XCD.ui.navigate('school');
  });
  await page.waitForSelector('#btn-retire-coach');
  await page.click('#btn-retire-coach');
  await page.waitForSelector('#btn-retire-athlete');
  ok(!!(await page.$('#btn-retire-confirm')), 'the retire dialog still offers a successor coach');
  await page.click('#btn-retire-athlete');
  await page.waitForSelector('.ac-wiz, #ac-wizard, [data-ac-screen], .athlete-wizard', { timeout: 15000 }).catch(() => {});
  const wiz = await page.evaluate(() => !!document.querySelector('#root') && /runner|Quick Start|Talent/i.test(document.querySelector('#root').textContent));
  ok(wiz, 'the runner path opens the athlete creator');
  // Finish the creator from the engine side, as its Start button would.
  const ui = await page.evaluate(async () => {
    const X = window.XCD, g = X.ui.state.game, AC = X.engine.AthleteCareer;
    const r = X.ui.confirmAthleteRetirement(g, Object.assign(AC.defaultSpec(), { first: 'Sam', last: 'Ortiz', sandbox: true }));
    await new Promise((res) => setTimeout(res, 300));
    X.ui.navigate('school');
    await new Promise((res) => setTimeout(res, 200));
    const txt = document.querySelector('#screen-container, main, #root').textContent;
    return { ok: !!(r && r.ok), pending: !!g.pendingAthlete, banner: /Sam Ortiz/.test(txt), cancel: !!document.querySelector('#btn-cancel-retire') };
  });
  ok(ui.ok && ui.pending && ui.banner && ui.cancel, 'My Career shows the coming retirement with a way to call it off: ' + JSON.stringify(ui));
  await page.click('#btn-cancel-retire');
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => !window.XCD.ui.state.game.pendingAthlete), 'calling it off from My Career works');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-retire-athlete');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-retire-athlete');
}

run().catch((e) => { console.error(e); process.exit(1); });
