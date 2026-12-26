// HS state champions are the winners of the actual state meets.
// Verifies, in an Athlete Career save with the senior season raced:
//   - Before the state meets (week 12) nobody, not even the #1 recruit in
//     the class, is a state champion
//   - After them, each title holder is the winner recorded for that state's
//     meet, with one champion per state per gender
//   - Older saves: a title stamped at class creation (the old behavior) is
//     taken back from anyone who didn't win the meet
//   - The title carries the year the meet was raced, the same year NXN
//     carries (not the graduation year a year later); saves stamped the old
//     way move back a year, once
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
    // Year stamps: the state title, its honor year and NXN all read the fall.
    const fall = g.year;
    const champsNow = recs().filter((r) => r.hsStateChampion);
    const yearBad = champsNow.filter((r) => {
      const a = (r.accolades || []).find((x) => x.type === 'hsStateChamp');
      return !a || a.year !== fall || (r.honorYears.hsStateChamp || [])[0] !== fall || r.hsStateTitle !== fall;
    }).length;
    while (g.week <= g.season.nationalWeek) {
      const v = L.pendingView(g); if (v) L.resolve(g, 0);
      g.advanceWeek();
    }
    const both = recs().filter((r) => r.hsStateChampion && r.nxn && r.nxn.year);
    const nxnMismatch = both.filter((r) => r.nxn.year !== (r.accolades.find((x) => x.type === 'hsStateChamp') || {}).year).length;
    // An old save (titles a year ahead, no fix flag): fixed on load, once.
    const sample = champsNow[0].id;
    const G = X.engine.GameState;
    const oldGame = G.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    Object.values(oldGame.world.recruits).forEach((r) => (r.accolades || []).forEach((x) => { if (x.type === 'hsStateChamp') x.year += 1; }));
    Object.values(oldGame.world.recruits).forEach((r) => { if (r.honorYears && r.honorYears.hsStateChamp) r.honorYears.hsStateChamp = r.honorYears.hsStateChamp.map((y) => y + 1); });
    const oldJson = JSON.parse(JSON.stringify(oldGame.toJSON()));
    delete oldJson.world.hsStateYearFix;
    const fixed = G.fromJSON(oldJson);
    const again = G.fromJSON(JSON.parse(JSON.stringify(fixed.toJSON())));
    const yr = (gg) => { const r = gg.world.recruits[sample] || gg.world.athletes[sample]; return ((r.accolades || []).find((x) => x.type === 'hsStateChamp') || {}).year; };
    const migrate = { fixed: yr(fixed), again: yr(again), fall };
    return {
      yearBad, both: both.length, nxnMismatch, migrate,
      raced, early, topWasChamp: !!top.hsStateChampion, checked, bad,
      staleKept: !!(stale && stale.hsStateChampion && !(champs.M[stale.hometownState] && champs.M[stale.hometownState].id === stale.id))
    };
  });

  ok(res.raced, 'the senior season is raced in this save');
  ok(res.early === 0, 'nobody is a state champion before the state meets: ' + res.early);
  ok(res.checked >= 20 && res.bad === 0, 'every title holder won their state meet, one per state: ' + JSON.stringify(res));
  ok(!res.staleKept, 'a stale title (older saves) is taken back from a non-winner');
  ok(res.yearBad === 0, 'every state title carries the year its meet was raced: ' + res.yearBad + ' wrong');
  ok(res.nxnMismatch === 0, `state titles and NXN finishes carry the same year (${res.both} runners with both)`);
  ok(res.migrate.fixed === res.migrate.fall && res.migrate.again === res.migrate.fall, 'an old save\'s titles move back a year, once: ' + JSON.stringify(res.migrate));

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
