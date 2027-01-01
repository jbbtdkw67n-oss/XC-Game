// Raw talents surge (Update 25, reworked for Progression Realism): the surge
// comes from UNTRAINED capacity — a gifted runner off low high-school
// mileage — not from a low overall alone.
// Verifies:
//   - The raw boost: none for an ordinary gap or a trained runner, up to 3x
//     on a huge gap for a runner with little training behind them
//   - Over one full year (season + summer) a 20-overall freshman with 99
//     potential and almost no training jumps ~+8-18 overall (one to
//     one-and-a-half minutes over 8K), an identical runner with three years
//     of training behind them gains far less, and a 46/70 runner develops at
//     the ordinary pace
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage();
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(600000);
  // A pinned world. The planted freshmen join whichever school sits at the
  // 30th prestige percentile, and the program sets the pace (the coach's
  // training rating most of all), so the world is pinned. On seeds 137, 5 and
  // 99 a raw 20/99 freshman gained +9 to +12, the trained twin +3 to +4 and
  // the 46/70 runner +4 to +6.
  await newDynasty(page, { seed: 137 });

  const curve = await page.evaluate(() => {
    const T = window.XCD.engine.Training;
    return { ordinary: T.rawBoost(20, 0.8), trained: T.rawBoost(80, 3.2), raw: T.rawBoost(80, 0.8), half: T.rawBoost(80, 2), huge: T.rawBoost(200, 0) };
  });
  ok(curve.ordinary === 1 && curve.trained === 1, 'no surge for an ordinary gap or a trained runner: ' + JSON.stringify(curve));
  ok(curve.raw > 2 && curve.half > 1 && curve.half < curve.raw && curve.huge <= 3, 'an untrained runner with a huge gap surges, capped at 3x: ' + JSON.stringify(curve));
  console.log('curve:', JSON.stringify(curve));

  const year = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    window.XCD.engine.Settings.set(g, 'injuryRate', 0);
    const K = ['vo2Max', 'lactateThreshold', 'runningEconomy', 'stamina', 'speed'];
    const plant = (a, attr, pot, trainingAge) => {
      K.forEach((k) => { a[k] = attr; }); a.injuryResistance = 60; a.potential = pot; a.workEthic = 65;
      a.devProfile = 'normal'; a.classYear = 'Freshman'; a.yearsOnCampus = 1; a.age = 18; a.eligibilityRemaining = 5;
      a.trainingAge = trainingAge; a.yearQ = 1; a.adaptPending = 0; a.injuryDeficit = null; a.devProgress = 0; a.absorbBank = 0;
      a.recalculateOverall();
    };
    const schools = Object.values(g.world.schools).filter((s) => s.id !== g.playerSchoolId && s.rosterM.length >= 4)
      .sort((a, b) => b.prestige - a.prestige);
    const s = schools[Math.floor(schools.length * 0.3)];
    const r = s.rosterM.map((id) => g.world.athletes[id]).filter(Boolean);
    plant(r[0], 20, 99, 0.8); plant(r[1], 45, 70, 1.3); plant(r[2], 20, 99, 3.0);
    const raw = r[0], mid = r[1], twin = r[2];
    const start = { raw: raw.currentOverall, mid: mid.currentOverall, twin: twin.currentOverall };
    for (let w = 0; w < window.XCD.data.CALENDAR.WEEKS_PER_YEAR; w++) g.advanceWeek();
    return { prestige: s.prestige, rawGain: raw.currentOverall - start.raw, midGain: mid.currentOverall - start.mid, twinGain: twin.currentOverall - start.twin };
  });
  // Bounds: measured on three worlds (raw +11-12, trained twin +3-4, mid +4-6), widened.
  ok(year.rawGain >= 7 && year.rawGain <= 18, 'a raw, untrained 20/99 freshman should jump ~+8-18 overall in a year: ' + JSON.stringify(year));
  ok(year.twinGain <= year.rawGain - 4, 'the same talent with years of training behind them must gain far less: ' + JSON.stringify(year));
  ok(year.midGain >= 2 && year.midGain <= 10, 'a 46/70 runner should develop at the ordinary pace: ' + JSON.stringify(year));
  console.log('one year:', JSON.stringify(year));

  ok(errors.length === 0, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL');
    fails.forEach((f) => console.log(' - ' + f));
    process.exit(1);
  }
  console.log('PASS');
}

run().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
