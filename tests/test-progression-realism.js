// Progression Realism: how much athletes improve, and when.
// Simulates three whole seasons of a pinned world and verifies:
//   - The career shape: freshmen gain less than sophomores (transition year),
//     juniors keep improving, and seniors still improve meaningfully
//   - Bad years happen: a real share of seasons are flat or worse, and some
//     are worse — but permanent loss is rare
//   - Training age grows about a year per year of healthy training
//   - Late bloomers emerge from training (trail as freshmen, grow as juniors)
//   - In-season weeks build fewer ratings than the off-season weeks
//   - Underfueling happens, more often to women
// And, directly:
//   - No regression from age alone: the same runner on the same dice has the
//     same summer at 19 and at 23, and a 23-year-old with room still improves
//   - The setback bank: banked losses come back fast once the cause is fixed,
//     not while an underfueled runner is still underfueled; non-injury
//     setbacks are capped per year
//   - Year quality follows its causes (an injury-riddled year rolls lower)
//   - A raw runner with little training surges; a trained twin does not
//   - The transition year, the player card's training response, the cause
//     on every summer decline, and a save round trip of the new fields
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage();
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(900000);
  await newDynasty(page, { seed: 7 });

  // ---- 1) Three seasons of the whole world ----
  await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const T = window.XCD.engine.Training;
    const track = window.__track = {};
    window.__weekOf = [];
    window.__snap = (tick) => {
      for (const a of Object.values(g.world.athletes)) {
        if (!a.schoolId || !g.world.schools[a.schoolId]) continue;
        const t = track[a.id] || (track[a.id] = { prof: a.devProfile, g: a.gender, w: {}, yoc: {}, healthy: {}, ta: {}, le: {} });
        t.w[tick] = a.currentOverall;
        if (g.week === 1) {
          t.yoc[tick] = a.yearsOnCampus;
          t.healthy[tick] = a.currentOverall + T.injuryDeficitOverall(a);
          t.ta[tick] = a.trainingAge;
        }
        if (g.week === 21) t.le[tick] = a.yrLowEnergy || 0;
      }
    };
    window.__snap(0);
  });
  const W = await page.evaluate(() => window.XCD.data.CALENDAR.WEEKS_PER_YEAR);
  const YEARS = 3;
  for (let tick = 0; tick < W * YEARS; tick++) {
    await page.evaluate((tick) => {
      const g = window.XCD.ui.state.game;
      window.__weekOf[tick] = g.week;
      g.advanceWeek();
      window.__snap(tick + 1);
    }, tick);
  }
  const sim = await page.evaluate((YEARS) => {
    const W = window.XCD.data.CALENDAR.WEEKS_PER_YEAR;
    const track = window.__track, weekOf = window.__weekOf;
    const T = weekOf.length;
    const starts = []; for (let t = 0; t < T; t++) if (weekOf[t] === 1) starts.push(t); starts.push(T);
    const mean = (a) => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
    const share = (a, f) => a.length ? a.filter(f).length / a.length : NaN;
    const byYr = {}, profYr = {}, seasonDiff = [], healthyDrop = [], taGrowth = [];
    const le = { M: [], W: [] };
    const seasonAvg = (t, s0) => {
      let n = 0, m = 0;
      for (let k = s0 + 3; k <= s0 + 14 && k < T; k++) if (t.w[k] != null) { m += t.w[k]; n++; }
      return n >= 10 ? m / n : null;
    };
    for (const t of Object.values(track)) {
      for (let y = 0; y + 1 < starts.length; y++) {
        const a = starts[y], b = starts[y + 1];
        if (t.w[a] == null || t.w[b] == null || t.yoc[a] == null) continue;
        const yr = Math.min(5, t.yoc[a]);
        if (y === 0 && yr > 1) continue; // upperclassmen of the generated world: judge from year two on
        (byYr[yr] || (byYr[yr] = [])).push(t.w[b] - t.w[a]);
        const pk = (t.prof || 'normal') + yr;
        (profYr[pk] || (profYr[pk] = [])).push(t.w[b] - t.w[a]);
        if (t.healthy[b] != null) healthyDrop.push(t.healthy[b] - t.healthy[a]);
        if (t.ta[a] != null && t.ta[b] != null) taGrowth.push(t.ta[b] - t.ta[a]);
      }
      for (let y = 1; y + 1 < starts.length; y++) {
        const p0 = seasonAvg(t, starts[y - 1]), p1 = seasonAvg(t, starts[y]);
        if (p0 != null && p1 != null) seasonDiff.push(p1 - p0);
      }
      Object.values(t.le).forEach((v) => le[t.g === 'W' ? 'W' : 'M'].push(v > 0 ? 1 : 0));
    }
    const wk = {};
    for (const t of Object.values(track)) for (let k = 0; k < T; k++) {
      if (t.w[k] != null && t.w[k + 1] != null) (wk[weekOf[k]] || (wk[weekOf[k]] = [])).push(t.w[k + 1] - t.w[k]);
    }
    const inSeason = mean(Object.keys(wk).filter((k) => k >= 4 && k <= 15).map((k) => mean(wk[k])));
    const offWeeks = mean(Object.keys(wk).filter((k) => (k >= 1 && k <= 3) || (k >= 16 && k <= 20)).map((k) => mean(wk[k])));
    const yrs = {};
    Object.keys(byYr).forEach((k) => { yrs[k] = { n: byYr[k].length, mean: +mean(byYr[k]).toFixed(2) }; });
    const prof = {};
    Object.keys(profYr).forEach((k) => { prof[k] = +mean(profYr[k]).toFixed(2); });
    return {
      W, yrs, prof,
      flatOrWorse: +share(seasonDiff, (x) => x < 0.5).toFixed(3),
      worse: +share(seasonDiff, (x) => x < 0).toFixed(3),
      permanentLoss: +share(healthyDrop, (x) => x <= -2).toFixed(4),
      taPerYear: +mean(taGrowth).toFixed(2),
      inSeason: +inSeason.toFixed(3), offWeeks: +offWeeks.toFixed(3),
      lowEnergy: { M: +mean(le.M).toFixed(3), W: +mean(le.W).toFixed(3) }
    };
  }, YEARS);
  console.log('sim:', JSON.stringify(sim));
  const y = sim.yrs;
  ok(y[1] && y[1].mean >= 2.0 && y[1].mean <= 4.8, 'freshmen should gain about +2-4 (a transition year): ' + JSON.stringify(y[1]));
  ok(y[2] && y[2].mean >= 3.0 && y[2].mean <= 5.8, 'sophomores should gain about +4: ' + JSON.stringify(y[2]));
  ok(y[3] && y[3].mean >= 2.8 && y[3].mean <= 5.5, 'juniors should keep improving (about +4): ' + JSON.stringify(y[3]));
  ok(y[4] && y[4].mean >= 1.6, 'seniors must still improve meaningfully (old engine: +1.1): ' + JSON.stringify(y[4]));
  ok(y[1] && y[2] && y[1].mean < y[2].mean, 'the freshman year must be slower than the sophomore year: ' + JSON.stringify(y));
  ok(y[4] && y[2] && y[4].mean >= 0.4 * y[2].mean, 'seniors must not flatten out (at least 40% of a sophomore gain): ' + JSON.stringify(y));
  ok(sim.flatOrWorse >= 0.08 && sim.flatOrWorse <= 0.35, 'a real share of seasons must be flat or worse (8-35%): ' + sim.flatOrWorse);
  ok(sim.worse >= 0.02, 'some seasons must be outright worse than the last (≥2%; old engine 0.4%): ' + sim.worse);
  ok(sim.permanentLoss < 0.01, 'permanent loss must be rare (<1% of athlete-years lose 2+ healthy overall): ' + sim.permanentLoss);
  ok(sim.taPerYear >= 0.6 && sim.taPerYear <= 1.4, 'training age should grow about a year per year: ' + sim.taPerYear);
  ok(sim.prof.late1 < sim.prof.normal1, 'late bloomers must trail steady runners as freshmen: ' + JSON.stringify(sim.prof));
  ok(sim.prof.late3 > sim.prof.late1, 'late bloomers must grow more as juniors than as freshmen: ' + JSON.stringify(sim.prof));
  ok(sim.prof.early1 > sim.prof.normal1, 'early risers must gain more than steady runners as freshmen: ' + JSON.stringify(sim.prof));
  ok(sim.inSeason < sim.offWeeks, 'meet-season weeks must build fewer ratings than off-season weeks: ' + sim.inSeason + ' vs ' + sim.offWeeks);
  ok(sim.lowEnergy.M + sim.lowEnergy.W > 0.01, 'underfueling must happen: ' + JSON.stringify(sim.lowEnergy));
  ok(sim.lowEnergy.W >= sim.lowEnergy.M, 'underfueling must be at least as common in women: ' + JSON.stringify(sim.lowEnergy));

  // ---- 2) Direct checks ----
  const direct = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const T = window.XCD.engine.Training;
    const RNG = window.XCD.core.SeededRNG;
    const K = ['vo2Max', 'lactateThreshold', 'runningEconomy', 'stamina', 'speed'];
    const out = {};
    const school = g.getPlayerSchool();
    const roster = g.getRoster(school.id, 'M');

    // No regression from age alone. Each summer runs on a one-runner world
    // (the rest of the world would otherwise change the dice between runs),
    // restoring the runner exactly each time.
    const old = roster[0];
    K.forEach((k) => { old[k] = 55; }); old.injuryResistance = 60; old.potential = 80;
    old.classYear = 'Senior'; old.yearsOnCampus = 4; old.workEthic = 80; old.morale = 80;
    old.fatigue = 20; old.injuryDeficit = null; old.yearQ = 1; old.trainingAge = 4;
    old.yrWeeks = 21; old.yrHealthy = 21; old.yrSpikes = 0; old.yrOver = 0; old.seasonInjuryWeeks = 0;
    old.recalculateOverall();
    const snapshot = JSON.parse(JSON.stringify(old));
    const mini = Object.create(g);
    mini.world = Object.assign({}, g.world, { schools: { [school.id]: Object.assign({}, school, { rosterM: [old.id], rosterW: [] }) }, athletes: { [old.id]: old } });
    mini.logNews = () => {};
    const summer = (age, seed) => {
      Object.assign(old, JSON.parse(JSON.stringify(snapshot)), { age });
      const before = old.currentOverall;
      T.offseasonDevelopment(mini, new RNG(seed));
      return old.currentOverall - before;
    };
    out.ageDeltas = [];
    out.youngDeltas = [];
    for (let i = 0; i < 6; i++) { out.youngDeltas.push(summer(19, 100 + i)); out.ageDeltas.push(summer(23, 100 + i)); }
    Object.assign(old, JSON.parse(JSON.stringify(snapshot)));

    // The setback bank: capped, banked, and back once the cause is fixed.
    const a = roster[1];
    K.forEach((k) => { a[k] = 60; }); a.injuryDeficit = null; a.yrSetback = 0; a.recalculateOverall();
    a.injury = null; a.health = 'Healthy'; a.fatigue = 30; a.lowEnergyWeeks = 0; a.overreachWeeks = 0;
    T.bankSetback(a, 100, 'summer');
    a.recalculateOverall();
    out.capped = { yrSetback: a.yrSetback, deficit: T.injuryDeficitOverall(a), cause: a.setbackCause };
    const b = roster[2];
    K.forEach((k) => { b[k] = 60; }); b.injuryDeficit = null; b.yrSetback = 0;
    b.injury = null; b.health = 'Healthy'; b.fatigue = 30; b.overreachWeeks = 0;
    b.lowEnergyWeeks = 6; // still underfueled: no comeback
    T.bankSetback(b, 10, 'underfueling');
    b.recalculateOverall();
    out.blockedBefore = T.injuryDeficitOverall(b);
    out.bankBefore = T.injuryDeficitOverall(a);
    g.advanceWeek();
    out.blockedAfter = T.injuryDeficitOverall(b);
    for (let i = 0; i < 7; i++) { a.fatigue = 30; a.injury = null; a.health = 'Healthy'; a.lowEnergyWeeks = 0; a.overreachWeeks = 0; g.advanceWeek(); }
    out.bankAfter = T.injuryDeficitOverall(a);

    // Year quality follows its causes.
    const c = roster[3];
    const rollMean = (healthy) => {
      let s = 0;
      for (let i = 0; i < 300; i++) {
        c.yearQ = 1; c.yrWeeks = 21; c.yrHealthy = healthy; c.yrSpikes = 0; c.yrOver = 0; c.morale = 70; c.academics = 70;
        s += T.rollYearQuality(c, new RNG(7000 + i));
      }
      return s / 300;
    };
    out.yqHealthy = rollMean(21);
    out.yqInjured = rollMean(9);
    c.yrWeeks = 21; c.yrHealthy = 6; c.yearQ = 0.8;
    let whyHit = 0;
    for (let i = 0; i < 50; i++) { c.yearQ = 0.8; T.rollYearQuality(c, new RNG(9000 + i)); if (c.yearQ < 1 && c.yearQWhy === 'health') whyHit++; }
    out.whyHealth = whyHit;

    // Raw talent: little training behind them surges; a trained twin doesn't.
    const cap = 99;
    const raw = { trainingAge: 0.8 }, trained = { trainingAge: 3.0 };
    [raw, trained].forEach((x) => Object.assign(x, { devProfile: 'normal', gender: 'M', chronicMileage: 50,
      vo2Max: 23, lactateThreshold: 23, runningEconomy: 23, stamina: 23, speed: 23 }));
    out.rawDrive = T.growthDrive(raw, cap, 70);
    out.trainedDrive = T.growthDrive(trained, cap, 70);

    // Transition multipliers.
    const fr = { yearsOnCampus: 1 }, tr = { yearsOnCampus: 3, transferGraceYear: g.year }, nc = { yearsOnCampus: 3, newCoachYear: g.year }, vet = { yearsOnCampus: 3 };
    out.transition = [fr, tr, nc, vet].map((x) => T.transitionMult(g, x));

    // Training response on the card: unknown for other programs, learned at home.
    const cpuSchool = Object.values(g.world.schools).find((s) => s.id !== g.playerSchoolId && s.rosterM.length);
    const cpu = g.world.athletes[cpuSchool.rosterM[0]];
    const mine = roster[4];
    mine.respSeen = 0;
    out.cpuRead = T.responseRead(g, cpu);
    out.mineEarly = T.responseRead(g, mine);
    mine.respSeen = 8;
    out.mineKnown = T.responseRead(g, mine);
    window.__cardAthlete = mine.id;

    // Every summer decline in the latest report names its cause.
    const rep = g.offseasonReport;
    out.report = rep ? { n: rep.entries.length, declines: rep.entries.filter((e) => e.after < e.before).length,
      unexplained: rep.entries.filter((e) => e.after < e.before && !e.why).length, hasWhyKey: rep.entries.every((e) => 'why' in e) } : null;

    // The new fields survive a save round trip.
    const GS = window.XCD.engine.GameState;
    const probe = roster[5];
    probe.trainingAge = 3.456; probe.yearQ = 1.234; probe.lowEnergyWeeks = 3; probe.setbackCause = 'underfueling'; probe.respSeen = 5;
    const back = GS.fromJSON(JSON.parse(JSON.stringify(g.toJSON()))).world.athletes[probe.id];
    out.save = { trainingAge: back.trainingAge, yearQ: back.yearQ, lowEnergyWeeks: back.lowEnergyWeeks, setbackCause: back.setbackCause, respSeen: back.respSeen };
    return out;
  });
  console.log('direct:', JSON.stringify(direct));
  ok(direct.ageDeltas.join() === direct.youngDeltas.join(), 'age alone must not change a summer (23 vs 19): ' + direct.ageDeltas + ' vs ' + direct.youngDeltas);
  ok(direct.ageDeltas.reduce((t, d) => t + d, 0) > 0, 'a healthy 23-year-old with room must still improve over the summer: ' + direct.ageDeltas);
  ok(direct.capped.yrSetback <= 3.2 && direct.capped.deficit > 1 && direct.capped.cause === 'summer',
    'non-injury setbacks must be banked and capped at about 3 overall a year: ' + JSON.stringify(direct.capped));
  ok(direct.blockedAfter >= direct.blockedBefore, 'an underfueled runner must not rebuild until refuelled: ' + direct.blockedBefore + ' → ' + direct.blockedAfter);
  ok(direct.bankAfter <= direct.bankBefore * 0.1, 'banked losses must come back within weeks once the cause is fixed: ' + direct.bankBefore + ' → ' + direct.bankAfter);
  ok(direct.yqHealthy > direct.yqInjured + 0.08, 'an injury-riddled year must roll a lower year quality: ' + direct.yqHealthy + ' vs ' + direct.yqInjured);
  ok(direct.whyHealth >= 25, 'a low roll after an injury-riddled year must usually name injuries as the cause: ' + direct.whyHealth + '/50');
  ok(direct.rawDrive > direct.trainedDrive * 1.8, 'a raw, untrained talent must surge well past a trained twin: ' + direct.rawDrive + ' vs ' + direct.trainedDrive);
  const [fr, tr, nc, vet] = direct.transition;
  ok(fr < tr && tr < nc && nc < vet && vet === 1, 'transition: freshman < transfer < new coach < settled veteran: ' + direct.transition);
  ok(!direct.cpuRead.known && direct.cpuRead.label === 'Unknown', 'another program\'s runner must show an unknown training response');
  ok(!direct.mineEarly.known && direct.mineKnown.known && /Responder/.test(direct.mineKnown.label),
    'your own runner\'s response must be learned after 8 weeks: ' + JSON.stringify([direct.mineEarly.label, direct.mineKnown.label]));
  ok(direct.report && direct.report.n > 0 && direct.report.hasWhyKey && direct.report.unexplained === 0,
    'every summer decline in the Offseason Report must name its cause: ' + JSON.stringify(direct.report));
  ok(Math.abs(direct.save.trainingAge - 3.456) < 0.01 && Math.abs(direct.save.yearQ - 1.234) < 0.001 &&
    direct.save.lowEnergyWeeks === 3 && direct.save.setbackCause === 'underfueling' && direct.save.respSeen === 5,
    'the new fields must survive a save round trip: ' + JSON.stringify(direct.save));

  // ---- 3) The player card and the Offseason Report render ----
  await page.evaluate(() => window.XCD.ui.openAthlete(window.XCD.ui.state.game, window.__cardAthlete));
  await page.waitForSelector('#pc-response');
  const card = await page.evaluate(() => ({
    resp: document.querySelector('#pc-response').innerText,
    ta: (document.querySelector('#pc-training-age') || {}).innerText || ''
  }));
  console.log('card:', JSON.stringify(card));
  ok(/Training Response/.test(card.resp) && /Responder/.test(card.resp), 'the card must show the learned training response: ' + card.resp);
  ok(/Training Age\s*[\d.]+ yrs/.test(card.ta), 'the card must show training age: ' + card.ta);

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
