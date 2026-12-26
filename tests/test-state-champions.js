// HS state champions are the winners of the actual state meets.
// Verifies, in an Athlete Career save with the senior season raced:
//   - Before the state meets (week 12) nobody, not even the #1 recruit in
//     the class, is a state champion
//   - After them, each title holder is the winner recorded for that state's
//     meet, with one champion per state per gender
//   - Older saves: a title stamped at class creation (the old behavior) is
//     taken back from anyone who didn't win the meet
// Coach mode's simulated state meets are covered by tests/test-hspb.js.
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage();
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  await pinRandom(page, 17);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  const res = await page.evaluate(() => {
    const X = window.XCD, AC = X.engine.AthleteCareer, L = X.engine.AthleteLife, HS = X.engine.HighSchool;
    const spec = AC.defaultSpec(); spec.sandbox = true; spec.stars = 5; spec.potential = 90;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 61 });
    const recs = () => Object.values(g.world.recruits);
    const top = recs().filter((r) => r.gender === 'M' && r.source === 'HS').sort((a, b) => a.nationalRank - b.nationalRank)[0];
    const early = recs().filter((r) => r.hsStateChampion).length;
    // An older save: a stale title on a runner who won't win the meet.
    const stale = recs().filter((r) => r.gender === 'M' && r.source === 'HS' && r.hometownState === top.hometownState && r.id !== top.id)
      .sort((a, b) => a.currentOverall - b.currentOverall)[0];
    if (stale) { stale.hsStateChampion = true; stale.honorYears = { hsStateChamp: [stale.gradYear] }; }
    const raced = HS && HS.active && HS.active(g);
    while (g.week <= X.data.RECRUITING.STATE_MEET_WEEK) {
      const v = L.pendingView(g); if (v) L.resolve(g, 0);
      g.advanceWeek();
    }
    const h = g.athleteCareer.hs || {};
    const champs = h.stateChamps || { M: {}, W: {} };
    let bad = 0, checked = 0;
    ['M', 'W'].forEach((G) => {
      const byState = {};
      recs().filter((r) => r.gender === G && r.hsStateChampion).forEach((r) => { (byState[r.hometownState] = byState[r.hometownState] || []).push(r); });
      Object.entries(byState).forEach(([S, list]) => {
        checked++;
        const winner = champs[G] && champs[G][S] && champs[G][S].id;
        if (list.length !== 1 || (winner && list[0].id !== winner)) bad++;
      });
    });
    return {
      raced, early, topWasChamp: !!top.hsStateChampion, checked, bad,
      staleKept: !!(stale && stale.hsStateChampion && !(champs.M[stale.hometownState] && champs.M[stale.hometownState].id === stale.id))
    };
  });

  ok(res.raced, 'the senior season is raced in this save');
  ok(res.early === 0, 'nobody is a state champion before the state meets: ' + res.early);
  ok(res.checked >= 20 && res.bad === 0, 'every title holder won their state meet, one per state: ' + JSON.stringify(res));
  ok(!res.staleKept, 'a stale title (older saves) is taken back from a non-winner');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-state-champions');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-state-champions: titles go to state-meet winners only');
}

run().catch((e) => { console.error(e); process.exit(1); });
