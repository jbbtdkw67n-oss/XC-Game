// Athlete Career: an individual nationals qualifier.
// Verifies a runner whose team misses nationals but who earns an individual
// bid is treated as racing that week: the advance button reads Race, the
// advance cuts to the Race Center on the NCAA Championships with the runner
// marked YOU, and the race lands in their raced meets and race log.
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom, settleAdvance } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(600000);
  await pinRandom(page, 4242);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  const pre = await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife, AR = X.engine.AthleteRecruiting, C = X.engine.AthleteCoach, ARc = X.engine.AthleteRaces, CAL = X.data.CALENDAR;
    const spec = X.engine.AthleteCareer.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 90;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 98 });
    const answer = () => { const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable)); const ch = C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay'); };
    while (g.week < 19) { answer(); g.advanceWeek(); }
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') { answer(); g.advanceWeek(); }
    while (g.week < CAL.NATIONAL_WEEK) { answer(); g.advanceWeek(); }
    answer();
    const a = g.world.athletes[g.playerAthleteId];
    const s = g.season;
    const champ = s.championships[g.getSchool(a.schoolId).division || 'DI'];
    // The team stays home; the runner holds an individual bid.
    champ.fieldIds[a.gender] = (champ.fieldIds[a.gender] || []).filter((sid) => sid !== a.schoolId);
    if (!champ.individualQualifiers[a.gender].includes(a.id)) champ.individualQualifiers[a.gender].push(a.id);
    if (g.athleteCareer.recruiting.nxn) g.athleteCareer.recruiting.nxn.seen = true;
    if (g.athleteCareer.recruiting.signed) g.athleteCareer.recruiting.signed.seen = true;
    X.ui.state.game = g; X.ui.state.currentScreen = 'athlete'; X.ui.renderShell();
    window.__t = { g, champ };
    return { racing: ARc.racesThisWeek(g), meet: (ARc.meetThisWeek(g) || {}).id === champ.nationalsMeetId };
  });
  ok(pre.racing && pre.meet, 'an individual qualifier races nationals this week: ' + JSON.stringify(pre));
  const label = await page.$eval('#btn-advance-week', (e) => e.textContent);
  ok(/Race/.test(label), 'the advance button reads Race: ' + label);
  await page.evaluate(() => document.querySelectorAll('.modal-overlay').forEach((m) => m.remove()));
  await page.click('#btn-advance-week'); await settleAdvance(page);
  await page.waitForTimeout(2500);
  const ui = await page.evaluate(() => ({ screen: window.XCD.ui.state.currentScreen, id: window.XCD.ui.state.raceMeetId }));
  const natId = await page.evaluate(() => window.__t.champ.nationalsMeetId);
  ok(ui.screen === 'racecenter' && ui.id === natId, 'the advance cuts to the nationals broadcast: ' + JSON.stringify(ui));
  await page.click('#btn-skip').catch(() => {});
  await page.waitForTimeout(800);
  ok(await page.$('.me-row'), 'the runner is marked in the nationals results');
  const after = await page.evaluate(() => {
    const { g, champ } = window.__t;
    const a = g.world.athletes[g.playerAthleteId];
    const ARc = window.XCD.engine.AthleteRaces;
    return { raced: ARc.racedMeets(g).some((m) => m.id === champ.nationalsMeetId), log: (a.raceLog || [])[0] };
  });
  ok(after.raced && after.log && /NCAA|Championship/i.test(after.log.m), 'nationals is in the raced meets and race log: ' + JSON.stringify(after));

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS athlete nationals');
}
run().catch((e) => { console.error(e); process.exit(1); });
