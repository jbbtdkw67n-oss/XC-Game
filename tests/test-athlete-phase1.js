// Athlete Career, Phase 1: foundation and athlete creation.
// Verifies:
//   - The main menu offers a New Athlete Career, and the creator walks all
//     eight steps through the real UI (identity, look, talent, running,
//     personality, ratings, recruiting, summary)
//   - The creation budget: going over it disables Start, Sandbox lifts it,
//     flaws refund points, conflicting tendencies can't be combined
//   - The new game is an Athlete dynasty: no player school or coach, and the
//     runner is a real recruit in the current class with the chosen star
//     rating, tendencies, look, hometown, major, potential, development type
//     and recruiting motivations
//   - The athlete shell: runner-only nav, the My Runner screen, and every
//     allowed screen renders cleanly; the sim holds at Signing Day
//   - Save round-trip keeps the role, the runner and the career state
//   - Engine rules: generational overrides, validation, calibration lands
//     each star band where it should, and the running tendencies change the
//     race and training math
//   - A full career runs: a committed runner enrolls, races, progresses
//     and graduates with the stop recorded, with no errors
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
  await pinRandom(page, 4242);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) The creator, through the UI ----
  await page.click('#btn-new-athlete');
  await page.waitForSelector('#ac-first');
  await page.fill('#ac-first', 'Maya');
  await page.fill('#ac-last', 'Okafor');
  await page.click('#ac-gender [data-g="W"]');
  await page.fill('#ac-town-search', 'boul');
  await page.waitForSelector('#ac-town-results [data-town]');
  await page.click('#ac-town-results [data-town="Boulder"][data-st="CO"]');
  const town = await page.$eval('#ac-town-picked', (s) => s.textContent);
  ok(/Boulder/.test(town) && /Colorado/.test(town), 'a hometown must be picked from the search results: ' + town);
  await page.selectOption('#ac-major', 'Engineering');
  await page.click('#btn-next');
  await page.waitForSelector('#ac-avatar-preview');
  await page.click('#btn-next');

  // Talent: 5★ + Phenom + a high ceiling blows the budget.
  await page.waitForSelector('[data-stars]');
  await page.click('[data-stars="5"]');
  await page.click('[data-dev="phenom"]');
  await page.$eval('#ac-pot', (el) => { el.value = 99; el.dispatchEvent(new Event('input')); });
  const overText = await page.$eval('#ac-budget', (el) => el.className);
  ok(/over/.test(overText), 'budget bar must flag an over-budget build: ' + overText);
  // Back down to a legal build: 4★, Late Bloomer, ceiling 78.
  await page.click('[data-stars="4"]');
  await page.click('[data-dev="late"]');
  await page.$eval('#ac-pot', (el) => { el.value = 76; el.dispatchEvent(new Event('input')); });
  // The − / + buttons pick an exact ceiling (76 → 79 → 78), slider and label in step.
  for (let i = 0; i < 3; i++) await page.click('#ac-pot-up');
  await page.click('#ac-pot-dn');
  const potUi = await page.evaluate(() => ({ label: document.querySelector('#ac-pot-val').textContent, slider: document.querySelector('#ac-pot').value }));
  ok(potUi.label === '78' && potUi.slider === '78', 'the − / + buttons set the potential: ' + JSON.stringify(potUi));
  // The buttons stop at the slider's ends.
  const potEnds = await page.evaluate(() => {
    const el = document.querySelector('#ac-pot');
    const up = document.querySelector('#ac-pot-up'), dn = document.querySelector('#ac-pot-dn');
    const keep = el.value;
    for (let i = 0; i < 60; i++) up.click();
    const top = el.value;
    for (let i = 0; i < 60; i++) dn.click();
    const bottom = el.value;
    el.value = keep; el.dispatchEvent(new Event('input'));
    return { top, bottom, max: el.max, min: el.min };
  });
  ok(potEnds.top === potEnds.max && potEnds.bottom === potEnds.min, 'the − / + buttons stop at the ends: ' + JSON.stringify(potEnds));
  await page.click('#btn-next');

  // Running: a strength, a flaw (refund), and a conflict that stays locked.
  await page.waitForSelector('[data-tend="kicker"]');
  await page.click('[data-tend="kicker"]');
  await page.click('[data-tend="hills"]');
  await page.click('[data-tend="consistent"]');
  const inconsistentBlocked = await page.$eval('[data-tend="inconsistent"]', (el) => el.classList.contains('blocked'));
  ok(inconsistentBlocked, 'Inconsistent must be blocked once Consistent is picked');
  await page.click('[data-tend="inconsistent"]');
  await page.click('#btn-next');

  // Personality.
  await page.waitForSelector('[data-tend="hardworking"]');
  await page.click('[data-tend="hardworking"]');
  await page.click('[data-tend="rebellious"]');
  const coachableBlocked = await page.$eval('[data-tend="coachable"]', (el) => el.classList.contains('blocked'));
  ok(coachableBlocked, 'Coachable must be blocked by Rebellious');
  await page.click('#btn-next');

  // Ratings: an unbalanced shift blocks Start until it's balanced.
  await page.waitForSelector('[data-shift]');
  await page.click('[data-shift="physical:speed:1"]');
  await page.click('[data-shift="physical:speed:1"]');
  await page.click('#btn-next');
  await page.waitForSelector('[data-pref]');
  await page.$eval('[data-pref="nil"]', (el) => { el.value = 90; el.dispatchEvent(new Event('input')); });
  await page.$eval('[data-pref="location"]', (el) => { el.value = 80; el.dispatchEvent(new Event('input')); });
  await page.click('[data-loc="near"]');
  await page.click('#btn-next');
  await page.waitForSelector('.wizard-summary-box');
  let disabled = await page.$eval('#btn-next', (b) => b.disabled);
  const errs = await page.$$eval('.ac-errors div', (d) => d.map((x) => x.textContent));
  ok(disabled && errs.some((e) => /balance|shift|zero/i.test(e)), 'unbalanced shifts must block Start: ' + JSON.stringify(errs));
  // Go back and balance them.
  for (let i = 0; i < 2; i++) await page.click('#btn-back');
  await page.waitForSelector('[data-shift]');
  await page.click('[data-shift="physical:stamina:-1"]');
  await page.click('[data-shift="physical:stamina:-1"]');
  await page.click('#btn-next');
  await page.click('#btn-next');
  await page.waitForSelector('.wizard-summary-box');
  disabled = await page.$eval('#btn-next', (b) => b.disabled);
  const errs2 = await page.$$eval('.ac-errors div', (d) => d.map((x) => x.textContent));
  ok(!disabled && !errs2.length, 'a legal build must enable Start: ' + JSON.stringify(errs2));
  const cost = await page.evaluate(() => {
    // The refund for Rebellious shows in the points breakdown.
    return [...document.querySelectorAll('.wizard-summary-box div')].map((d) => d.textContent).find((t) => /Rebellious/.test(t)) || '';
  });
  ok(/−4/.test(cost), 'flaws must refund points in the breakdown: ' + cost);
  await page.click('#btn-next');
  await page.waitForSelector('#sidebar');
  // Phase 7: a new runner is offered the Athlete Career walkthrough.
  await page.waitForSelector('#atut-skip');
  await page.click('#atut-skip');
  await page.waitForTimeout(80);
  ok(!(await page.$('#tutorial-overlay')), 'skipping the athlete walkthrough closes it');

  // ---- 2) The new Athlete dynasty ----
  const g1 = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const a = g.getPlayerAthlete();
    return {
      role: g.playerRole, school: g.playerSchoolId, coach: g.playerCoachId,
      screen: window.XCD.ui.state.currentScreen,
      inClass: !!g.world.recruits[g.playerAthleteId], isRecruit: a.isRecruit, flag: a.isPlayerAthlete,
      name: a.fullName, gender: a.gender, stars: a.starRating, pot: a.potential, dev: a.devProfile,
      tend: a.tendencies, state: a.hometownState, town: a.hometownCity, major: a.major,
      app: !!a.appearance, nilImp: a.importance && a.importance.nil, motiv: a.motivations,
      pers: a.personality, phase: g.athleteCareer.phase, rank: a.nationalRank, hsPB: a.hsPB,
      decision: a.decisionWeek
    };
  });
  ok(g1.role === 'Athlete' && !g1.school && !g1.coach, 'athlete game has no player school/coach: ' + JSON.stringify([g1.role, g1.school, g1.coach]));
  ok(g1.screen === 'athlete', 'starts on My Runner');
  ok(g1.inClass && g1.isRecruit && g1.flag, 'runner must be a real recruit in the class');
  ok(g1.name === 'Maya Okafor' && g1.gender === 'W', 'name/gender kept');
  ok(g1.stars === 4, 'star rating kept: ' + g1.stars);
  ok(g1.pot === 78 && g1.dev === 'late', 'potential/devProfile kept: ' + g1.pot + ' ' + g1.dev);
  ok(['kicker', 'hills', 'consistent', 'hardworking', 'rebellious'].every((t) => g1.tend.includes(t)), 'tendencies stored: ' + g1.tend);
  ok(g1.state === 'CO' && g1.town, 'hometown kept');
  ok(g1.major === 'Engineering', 'major kept: ' + g1.major);
  ok(g1.app, 'appearance kept');
  ok(g1.phase === 'recruiting', 'career phase is recruiting');
  ok(g1.rank > 0 && g1.rank <= 400, '4★ national rank in band: ' + g1.rank);
  ok(g1.hsPB > 0, 'runner has a high-school PB');

  // ---- 3) Athlete shell ----
  const nav = await page.$$eval('#sidebar [data-nav]', (els) => els.map((e) => e.dataset.nav));
  ok(nav.includes('athlete') && !nav.includes('roster') && !nav.includes('training') && !nav.includes('recruiting') && !nav.includes('dashboard'),
    'athlete nav is runner-only: ' + nav);
  // Sim to Race works for athletes too (it stops at your next race).
  ok(!!(await page.$('#btn-sim-race')), 'Sim to Race is offered to an athlete');
  const tag = await page.$eval('.school-tag', (e) => e.textContent);
  ok(/Maya Okafor/.test(tag), 'sidebar shows the runner: ' + tag);
  for (const id of nav) {
    await page.click(`#sidebar [data-nav="${id}"]`);
    await page.waitForTimeout(80);
  }
  // A non-athlete screen redirects home.
  await page.evaluate(() => window.XCD.ui.navigate('roster'));
  ok(await page.evaluate(() => window.XCD.ui.state.currentScreen) === 'athlete', 'program screens redirect to My Runner');
  ok(await page.$('.ac-slider'), 'My Runner opens on This Week');
  await page.click('#ac-tab-profile');
  ok(await page.$('.ac-hero'), 'My Runner renders the profile');
  await page.click('#ac-tab-week');

  // Advance through the UI a few weeks.
  // (A decision pop-up can open after a week: "Decide later" closes it.)
  const closeModals = async () => {
    for (let k = 0; k < 3 && await page.$('#active-modal'); k++) {
      await page.click('#active-modal [data-modal-close]').catch(() => page.evaluate(() => window.XCD.ui.closeModal()));
      await page.waitForTimeout(60);
    }
  };
  for (let i = 0; i < 3; i++) { await closeModals(); await page.click('#btn-advance-week'); await page.waitForTimeout(150); }
  await closeModals();
  ok(await page.evaluate(() => window.XCD.ui.state.game.week) === 4, 'advance week works for an athlete');

  // ---- 4) Save round-trip ----
  const rt = await page.evaluate(() => {
    const GS = window.XCD.engine.GameState;
    const g = window.XCD.ui.state.game;
    const g2 = GS.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    const a = g2.getPlayerAthlete();
    const meta = window.XCD.engine.SaveManager.buildRecord ? window.XCD.engine.SaveManager.buildRecord(g2, 'x') : null;
    return { role: g2.playerRole, id: g2.playerAthleteId === g.playerAthleteId, name: a && a.fullName,
      tend: a && a.tendencies, app: !!(a && a.appearance), flag: a && a.isPlayerAthlete, phase: g2.athleteCareer && g2.athleteCareer.phase,
      spec: !!(g2.athleteCareer && g2.athleteCareer.spec), town: a && a.hometownCity, origTown: g.getPlayerAthlete().hometownCity,
      meta: meta && (meta.meta || meta) };
  });
  ok(rt.role === 'Athlete' && rt.id && rt.name === 'Maya Okafor', 'round-trip keeps role and runner');
  ok(rt.flag && rt.app && rt.tend && rt.tend.includes('kicker'), 'round-trip keeps flag, look, tendencies');
  ok(rt.phase === 'recruiting' && rt.spec, 'round-trip keeps career state');
  ok(rt.town === rt.origTown, 'round-trip keeps the real hometown');

  // ---- 5) The sim holds at Signing Day ----
  const hold = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const r = window.XCD.engine.Sim.advanceUntil(g, 'signingDay');
    const r2 = window.XCD.engine.Sim.advanceUntil(g, 'nextSeason');
    return { week: g.week, reason: r2.reason, first: r.reason, sign: window.XCD.data.RECRUITING.SIGNING_WEEK };
  });
  ok(hold.week === hold.sign && hold.reason === 'athleteDecision', 'sim must hold at Signing Day: ' + JSON.stringify(hold));
  await page.evaluate(() => window.XCD.ui.renderShell());
  await closeModals();
  await page.click('#btn-advance-week');
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => window.XCD.ui.state.game.week) === hold.sign, 'advance button holds at Signing Day too');

  // ---- 6) Engine rules ----
  const eng = await page.evaluate(() => {
    const X = window.XCD, AC = X.engine.AthleteCareer;
    const out = {};
    const s = AC.defaultSpec();
    s.generational = true; s.stars = 2; s.potential = 60; s.devType = 'normal';
    const e = AC.effective(s);
    out.gen = [e.stars, e.potential, e.devType];
    const c = AC.defaultSpec(); c.running = ['consistent', 'inconsistent'];
    out.conflict = AC.validate(c).length > 0;
    const b = AC.defaultSpec(); b.stars = 5; b.devType = 'phenom'; b.potential = 99; b.running = ['kicker', 'aerobic', 'speed', 'bigmeet'];
    out.overBudget = AC.validate(b).some((m) => /budget|points/i.test(m));
    b.sandbox = true;
    out.sandboxOk = !AC.validate(b).some((m) => /budget|points/i.test(m));
    const f = AC.defaultSpec(); const base = AC.cost(f).spent; f.running = ['fragile'];
    out.refund = AC.cost(f).spent < base;
    // Calibration per star band (each in a fresh game).
    out.bands = {};
    for (const stars of [1, 2, 3, 4, 5]) {
      const sp = AC.defaultSpec(); sp.stars = stars; sp.potential = Math.max(sp.potential, AC.previewRatings(sp).overall + 6);
      sp.sandbox = true;
      const g = X.engine.GameState.newGame({ athleteSpec: sp, seed: 100 + stars });
      const a = g.getPlayerAthlete();
      out.bands[stars] = { stars: a.starRating, ovr: a.currentOverall, rank: a.nationalRank };
    }
    // Tendency multipliers.
    const M = X.engine.Races.tendencyMods;
    const r = { hillAdaptation: 50, runningEconomy: 60, speed: 60 };
    out.hills = M.hillAbility(Object.assign({ tendencies: ['hills'] }, r)) - M.hillAbility(Object.assign({ tendencies: [] }, r));
    out.kick = M.kickPowerMult({ tendencies: ['kicker'] });
    out.swing = [M.swingMult({ tendencies: ['consistent'] }), M.swingMult({ tendencies: ['inconsistent'] }), M.swingMult({ tendencies: [] })];
    const T = X.engine.Training;
    const g = X.ui.state.game;
    const ath = Object.values(g.world.athletes).find((x) => !x.isPlayerAthlete);
    const t0 = ath.tendencies; ath.tendencies = [];
    const m0 = T.safeMileage(ath);
    ath.tendencies = ['mileage'];
    const m1 = T.safeMileage(ath);
    ath.tendencies = t0;
    out.mileage = m1 / m0;
    return out;
  });
  ok(JSON.stringify(eng.gen) === JSON.stringify([5, 99, 'phenom']), 'generational forces 5★/99/phenom: ' + eng.gen);
  ok(eng.conflict, 'conflicting tendencies fail validation');
  ok(eng.overBudget && eng.sandboxOk, 'budget enforced, Sandbox lifts it');
  ok(eng.refund, 'flaws refund points');
  for (const s of [1, 2, 3, 4, 5]) ok(eng.bands[s].stars === s, `star band ${s} pinned: ${JSON.stringify(eng.bands[s])}`);
  ok(eng.bands[5].rank <= 40, '5★ ranks in the top 40: ' + eng.bands[5].rank);
  ok(eng.bands[5].ovr > eng.bands[3].ovr && eng.bands[3].ovr > eng.bands[1].ovr, 'overall rises with stars: ' + JSON.stringify(eng.bands));
  ok(eng.hills === 12 && eng.kick === 1.3, 'hill/kick tendency effects');
  ok(eng.swing[0] < 1 && eng.swing[1] > 1 && eng.swing[2] === 1, 'consistency tendency effects: ' + eng.swing);
  ok(Math.abs(eng.mileage - 1.12) < 0.01, 'high-mileage raises safe mileage 12%: ' + eng.mileage);

  // ---- 7) A full career (engine, forced commit) ----
  const career = await page.evaluate(() => {
    const X = window.XCD;
    const spec = X.engine.AthleteCareer.defaultSpec();
    spec.stars = 5; spec.potential = 92; spec.running = ['kicker', 'bigmeet']; spec.personality = ['hardworking'];
    spec.sandbox = true;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 999 });
    const me = g.getPlayerAthlete();
    const school = Object.values(g.world.schools).filter((s) => (s.division || 'DI') === 'DI').sort((a, b) => b.prestige - a.prestige)[3];
    me.committedTo = school.id;
    const errs = [];
    const years = [];
    let lastY = g.year;
    for (let i = 0; i < 140 && errs.length < 3; i++) {
      try { g.advanceWeek(); } catch (e) { errs.push(e.message); }
      if (g.year !== lastY) {
        lastY = g.year;
        const a = g.getPlayerAthlete();
        years.push({ phase: g.athleteCareer.phase, sid: a && a.schoolId, cls: a && a.classYear, races: a && a.careerStats && a.careerStats.races, ovr: a && a.currentOverall });
      }
    }
    return { errs, years, stops: g.athleteCareer.stops, school: school.id, phase: g.athleteCareer.phase };
  });
  ok(!career.errs.length, 'career sim must not throw: ' + career.errs);
  const fr = career.years[0] || {};
  ok(fr.phase === 'college' && fr.sid === career.school && fr.cls === 'Freshman', 'enrolls as a freshman at the committed school: ' + JSON.stringify(fr));
  ok(career.stops.length === 1 && career.stops[0].schoolId === career.school, 'career stop recorded');
  const raced = career.years.filter((y) => y.races > 0).length;
  ok(raced >= 4, 'races across college seasons: ' + JSON.stringify(career.years));
  ok(career.phase === 'graduated', 'graduates after five seasons: ' + career.phase);

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS athlete phase 1');
}
run().catch((e) => { console.error(e); process.exit(1); });
