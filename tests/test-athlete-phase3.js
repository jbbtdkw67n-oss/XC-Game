// Athlete Career, Phase 3: the runner's week, and season-performance lineups
// in every mode.
// Verifies:
//   - All modes: the whole healthy squad races regular-season invitationals
//     (a runner on fumes rests), only the Top 7 race championships, and the
//     Top 7 comes from season performance (results against teammates), not
//     overall alone
//   - The time budget: shares stay multiples of 5 summing to 100, presets,
//     the rebalancing slider, and its effects (development, fatigue, GPA)
//   - Academics: weekly grades roll into semester GPAs; a fall under 2.0
//     makes the runner ineligible for the postseason (no championship
//     races), a passing spring restores eligibility, and a freshman under a
//     2.3 high-school GPA sits until a passing midterm
//   - The coach's plan: follow / push / ease / own thing with a focus, and
//     the coach's read on your buy-in
//   - Race strategy: your own plan changes your race tactic; one that suits
//     your tendencies adds an edge
//   - Grades, ineligibility and the Top 7 call reach the Inbox; the state
//     survives a save round-trip; the My Runner hub drives it all
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom, settlePopups, settleAdvance } = require('./helpers');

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

  // ---- 1) Lineups in a coach dynasty ----
  const lineup = await page.evaluate(() => {
    const X = window.XCD, R = X.engine.Races, CAL = X.data.CALENDAR;
    const world = X.engine.WorldGenerator.generate(5);
    const sid = Object.values(world.schools).find((s) => (s.division || 'DI') === 'DI' && s.prestige > 65).id;
    const g = X.engine.GameState.newGame({ seed: 5, world, archetype: 'Developer', coachFirstName: 'Pat', coachLastName: 'Lee', schoolId: sid });
    const out = {};
    const raced = (a, w) => (a.raceLog || []).some((r) => r.y === g.year && r.w === w);
    // Before any race the board follows overall.
    const cpu = Object.values(g.world.schools).filter((s) => s.id !== sid && s.rosterM.length >= 10).slice(0, 60);
    while (g.week < CAL.CONFERENCE_WEEK) g.advanceWeek();
    // Invitationals: whole squads raced (CPU teams too).
    const deep = cpu.filter((s) => g.getRoster(s.id, 'M').filter((a) => (a.seasonRaces || 0) > 0).length > 7).length;
    out.deepSquads = deep / cpu.length;
    // The board moved off pure overall for many teams.
    let differs = 0;
    cpu.forEach((s) => {
      const t7 = R.topSeven(g, s, 'M').map((a) => a.id).sort().join();
      const byOvr = g.getRoster(s.id, 'M').filter((a) => !a.injury).sort((a, b) => b.currentOverall - a.currentOverall).slice(0, 7).map((a) => a.id).sort().join();
      if (t7 !== byOvr) differs++;
    });
    out.boardDiffers = differs;
    const someone = g.getRoster(cpu[0].id, 'M').find((a) => a.seasonPerf);
    out.perf = someone ? someone.seasonPerf : null;
    // Resting at invitationals.
    const school = cpu[0];
    const top = new Set(R.topSeven(g, school, 'M').map((a) => a.id));
    const benchGuy = g.getRoster(school.id, 'M').find((a) => !top.has(a.id) && !a.injury);
    const invite = { type: 'invite' };
    if (benchGuy) {
      const f = benchGuy.fatigue;
      benchGuy.fatigue = 90;
      out.rested = !R.raceSquad(g, school, 'M', 8000, invite).includes(benchGuy);
      benchGuy.fatigue = 10;
      out.racesFresh = R.raceSquad(g, school, 'M', 8000, invite).includes(benchGuy);
      benchGuy.fatigue = f;
    }
    // Conference week: only the Top 7 race.
    const champ7 = {};
    cpu.forEach((s) => { champ7[s.id] = R.topSeven(g, s, 'M').map((a) => a.id); });
    g.advanceWeek();
    let overSeven = 0, offBoard = 0;
    cpu.forEach((s) => {
      const ran = g.getRoster(s.id, 'M').filter((a) => raced(a, CAL.CONFERENCE_WEEK));
      if (ran.length > 7) overSeven++;
      if (ran.some((a) => !champ7[s.id].includes(a.id))) offBoard++;
    });
    out.overSeven = overSeven;
    out.offBoard = offBoard;
    return out;
  });
  ok(lineup.deepSquads > 0.6, 'whole squads race the invitationals: ' + lineup.deepSquads);
  ok(lineup.boardDiffers >= 5, 'season performance reshapes some Top 7s: ' + lineup.boardDiffers);
  ok(lineup.perf && lineup.perf.n >= 1 && lineup.perf.avg >= 0 && lineup.perf.avg <= 100, 'runners carry a season-performance record: ' + JSON.stringify(lineup.perf));
  ok(lineup.rested && lineup.racesFresh, 'a reserve on fumes rests at an invitational');
  ok(lineup.overSeven === 0 && lineup.offBoard === 0, 'only the season-board Top 7 race the conference meet: ' + JSON.stringify(lineup));

  // ---- 2) The athlete's week (engine) ----
  const wk = await page.evaluate(() => {
    const X = window.XCD, AW = X.engine.AthleteWeek, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer, CAL = X.data.CALENDAR;
    const out = {};
    const spec = AC.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 84; spec.major = 'Engineering';
    spec.running = ['kicker'];
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 61 });
    // Budget rules.
    const L = AW.state(g);
    out.defaultPreset = L.preset;
    AW.setShare(g, 'running', 62);
    const b1 = Object.assign({}, L.budget);
    out.shareOk = b1.running === 60 && b1.academics + b1.running + b1.social === 100 && [b1.academics, b1.social].every((v) => v >= 5 && v % 5 === 0);
    AW.setShare(g, 'social', 100);
    out.clamped = L.budget.social === 90 && L.budget.academics >= 5 && L.budget.running >= 5;
    AW.applyPreset(g, 'student');
    out.preset = L.preset === 'student' && L.budget.academics === 55;
    out.custom = (AW.setShare(g, 'academics', 50), L.preset === 'custom');
    // Effects: more running means more development and fatigue; more study a better GPA.
    AW.applyPreset(g, 'runner'); const fxRun = AW.budgetEffects(g);
    AW.applyPreset(g, 'student'); const fxStu = AW.budgetEffects(g);
    out.fx = fxRun.dev > fxStu.dev && fxRun.fatigue > fxStu.fatigue && fxStu.gpa > fxRun.gpa;
    // High school: a 'Student First' fall, then sign.
    AW.applyPreset(g, 'student');
    while (g.week < 19) g.advanceWeek();
    AR.commit(g, AR.liveOffers(g)[0]);
    out.hsFall = L.academics.history.find((h) => h.level === 'hs' && h.term === 'fall');
    while (g.athleteCareer.phase !== 'college') g.advanceWeek();
    out.hsGpa = L.hsGpa;
    out.freshEligible = !L.academics.ineligible;
    // College: neglect the books in Engineering and fail the fall. (Since
    // Phase 4B a first failed semester is probation; this runner is already
    // on it, so the fall makes them ineligible. Probation's study plan holds
    // academics at 35%, so a run of bad choices sinks the grades.)
    const a = g.getPlayerAthlete();
    a.academics = 30;
    L.academics.probation = { since: { y: g.year - 1, w: 21, term: 'spring' }, gpa: 1.9, fails: 1 };
    X.engine.AthleteLife.state(g).mods.push({ kind: 'gpa', value: -1.6, until: 1e9, src: 'test' });
    AW.setBudget(g, { academics: 5, running: 65, social: 30 });
    AW.setTraining(g, 'follow');
    const buy0 = L.buyIn;
    while (g.week <= X.data.ATHLETE_CAREER.ACADEMICS.FALL_POST_WEEK) g.advanceWeek();
    const fall = L.academics.history.find((h) => h.level === 'college' && h.term === 'fall');
    out.fall = fall && fall.gpa;
    out.ineligible = L.academics.ineligible && L.academics.ineligible.until;
    out.buyUp = L.buyIn > buy0;
    const school = g.getSchool(a.schoolId);
    out.notInSquad = !X.engine.Races.raceSquad(g, school, a.gender, 8000, null).includes(a) && !X.engine.Races.raceSquad(g, school, a.gender, 8000, { type: 'invite' }).includes(a);
    while (g.week <= CAL.NATIONAL_WEEK) g.advanceWeek();
    out.champRaces = (a.raceLog || []).filter((r) => r.y === g.year && r.w >= CAL.CONFERENCE_WEEK && r.w <= CAL.NATIONAL_WEEK).length;
    // A passing spring restores eligibility at the rollover.
    X.engine.AthleteLife.state(g).mods = [];
    a.academics = 80;
    AW.applyPreset(g, 'student');
    while (g.week !== 1) g.advanceWeek();
    const spring = L.academics.history.find((h) => h.level === 'college' && h.term === 'spring');
    out.spring = spring && spring.gpa;
    out.restored = !L.academics.ineligible;
    // Partial qualifier: a freshman under 2.3 sits until a passing midterm.
    L.academics.ineligible = null; L.enrolledYear = null;
    L.academics.history = [{ y: g.year - 2, term: 'fall', level: 'hs', gpa: 1.9, credits: 15 }, { y: g.year - 2, term: 'spring', level: 'hs', gpa: 2.1, credits: 15 }];
    AW.onRollover(g);
    out.partial = L.academics.ineligible && L.academics.ineligible.until;
    while (g.week <= X.data.ATHLETE_CAREER.ACADEMICS.MIDTERM_WEEK) g.advanceWeek();
    out.midterm = L.academics.midterm && L.academics.midterm.gpa;
    out.midtermClears = !L.academics.ineligible;
    // Training choices: buy-in falls when you freelance; the plan meta changes.
    const b2 = L.buyIn;
    AW.setTraining(g, 'own', 'speed');
    const base = { devMult: 1, fatigue: 20, injuryMult: 1, quality: { label: 'x' } };
    const own = AW.trainingMods(g, a, base, 50, ['easy']);
    out.ownFocus = !!own.meta.focusWeights && own.meta.focusWeights.speed > 0;
    out.buyDown = L.buyIn < b2;
    AW.setTraining(g, 'push'); const push = AW.trainingMods(g, a, base, 50, []);
    AW.setTraining(g, 'ease'); const ease = AW.trainingMods(g, a, base, 50, []);
    out.pushEase = push.meta.devMult > ease.meta.devMult && push.meta.fatigue > ease.meta.fatigue && push.miles > ease.miles && base.devMult === 1;
    // Race strategy: own plan, with the tendency edge.
    const teamT = X.data.racePhilosophy('even').tactic;
    out.teamPlan = AW.raceTactic(g, a, teamT) === teamT;
    AW.setRaceStrategy(g, 'sit-and-kick');
    const kick = AW.raceTactic(g, a, teamT);
    out.kickPlan = kick !== teamT && kick.kick > X.data.racePhilosophy('sit-and-kick').tactic.kick && AW.strategyFits(g);
    out.badStrategy = AW.setRaceStrategy(g, 'teleport');
    // Your own "go out hard" is bolder than a conservative coach's plan, and
    // bolder than the same philosophy run by a whole team.
    AW.setRaceStrategy(g, 'aggressive');
    const hard = AW.raceTactic(g, a, X.data.racePhilosophy('conservative').tactic);
    const teamHard = X.data.racePhilosophy('aggressive').tactic;
    out.ownHard = hard.earlyPace < teamHard.earlyPace && hard.packBias < teamHard.packBias && hard.reserveBonus > teamHard.reserveBonus;
    AW.setRaceStrategy(g, 'sit-and-kick');
    // Inbox: grades, ineligibility, reinstatement, the Top 7 call.
    const types = new Set((g.inbox || []).map((m) => m.type || (m.payload && m.payload.type)).filter(Boolean));
    out.inboxTitles = (g.inbox || []).map((m) => m.title).filter((t) => /grades|Midterm|ineligible|Eligible again|Top 7/i.test(t)).slice(0, 8);
    // Save round-trip.
    const g2 = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    const L2 = g2.athleteCareer.life;
    out.roundTrip = L2.raceStrategy === 'sit-and-kick' && L2.training.choice === 'ease' && L2.academics.history.length === L.academics.history.length && L2.budget.academics === L.budget.academics;
    return out;
  });
  ok(wk.defaultPreset === 'balanced', 'the week starts Balanced');
  ok(wk.shareOk && wk.clamped, 'shares stay multiples of 5 that sum to 100: ' + JSON.stringify(wk));
  ok(wk.preset && wk.custom, 'presets apply and a manual change reads Custom');
  ok(wk.fx, 'running speeds development and adds fatigue; study raises the GPA');
  ok(wk.hsFall && wk.hsFall.gpa > 3, 'a studious senior fall posts strong grades: ' + JSON.stringify(wk.hsFall));
  ok(wk.hsGpa >= 2.3 && wk.freshEligible, 'a qualifying freshman is eligible: ' + wk.hsGpa);
  ok(wk.fall < 2 && wk.ineligible === 'springPost', 'a failed fall makes the runner ineligible: ' + wk.fall + ' ' + wk.ineligible);
  ok(wk.notInSquad && wk.champRaces === 0, 'an ineligible runner sits out the championships');
  ok(wk.buyUp, 'following the plan raises buy-in');
  ok(wk.spring >= 2 && wk.restored, 'a passing spring restores eligibility: ' + wk.spring);
  ok(wk.partial === 'midterm' && wk.midterm >= 2 && wk.midtermClears, 'a partial qualifier sits until a passing midterm: ' + JSON.stringify([wk.partial, wk.midterm]));
  ok(wk.ownFocus && wk.buyDown, 'doing your own thing trains the focus and costs buy-in');
  ok(wk.pushEase, 'push and ease shape development, fatigue and miles (on a copy of the plan)');
  ok(wk.teamPlan && wk.kickPlan && !wk.badStrategy, 'race strategy swaps the tactic, with the tendency edge');
  ok(wk.ownHard, 'your own go-out-hard plan goes out harder than a team running it');
  ok(wk.inboxTitles.some((t) => /grades/i.test(t)) && wk.inboxTitles.some((t) => /ineligible/i.test(t)) && wk.inboxTitles.some((t) => /Eligible again/.test(t)), 'grades and eligibility reach the inbox: ' + JSON.stringify(wk.inboxTitles));
  ok(wk.roundTrip, 'the week survives a save round-trip');

  // ---- 3) Own-thing speed focus really develops speed (controlled) ----
  const focus = await page.evaluate(() => {
    const X = window.XCD, AW = X.engine.AthleteWeek, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer;
    const spec = AC.defaultSpec(); spec.stars = 3; spec.sandbox = true; spec.potential = 86;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 62 });
    while (g.week < 19) g.advanceWeek();
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') g.advanceWeek();
    const snap = JSON.stringify(g.toJSON());
    // Controlled: no dilemmas (injuries, suspensions) muddying the comparison.
    const rate = X.data.ATHLETE_CAREER.DILEMMA_RATE;
    X.data.ATHLETE_CAREER.DILEMMA_RATE = 0;
    const run = (choice, focusKey) => {
      let speed = 0;
      // Ratings move in whole points, so average enough runs to see it.
      for (let k = 0; k < 16; k++) {
        const h = X.engine.GameState.fromJSON(JSON.parse(snap));
        h.seed += k * 37;
        AW.setTraining(h, choice, focusKey);
        const s0 = h.getPlayerAthlete().speed;
        while (h.week <= 12) h.advanceWeek();
        speed += h.getPlayerAthlete().speed - s0;
      }
      return speed / 16;
    };
    const res = { follow: run('follow'), speed: run('own', 'speed') };
    X.data.ATHLETE_CAREER.DILEMMA_RATE = rate;
    return res;
  });
  ok(focus.speed > focus.follow, 'a speed focus builds more speed than the plan: ' + JSON.stringify(focus));

  // ---- 4) The My Runner hub ----
  await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting;
    const spec = X.engine.AthleteCareer.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 84;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 63 });
    X.ui.state.game = g; X.ui.state.currentScreen = 'athlete';
    while (g.week < 19) g.advanceWeek();
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') g.advanceWeek();
    while (g.week < 8) g.advanceWeek();
    // Settle any off-course decision (Phase 4) so no pop-up covers the hub.
    const Life = X.engine.AthleteLife;
    const pd = Life && Life.pendingView(g);
    if (pd) Life.resolve(g, pd.choices.findIndex((c) => c.affordable));
    if (g.athleteCareer.recruiting.nxn) g.athleteCareer.recruiting.nxn.seen = true;
    if (g.athleteCareer.recruiting.signed) g.athleteCareer.recruiting.signed.seen = true;
    X.ui.renderShell();
  });
  ok(await page.$('.ac-preset') && !(await page.$('input[type=range][data-share]')) && await page.$('[data-train]') && await page.$('[data-strategy]'), 'This Week shows the budget, plan and race cards');
  ok(await page.$('.ac-board-row.me'), 'the season board marks your spot');
  await page.click('[data-preset="grind"]');
  await page.click('[data-train="own"]');
  await page.click('[data-focus="hills"]');
  await page.click('[data-strategy="aggressive"]');
  const ui = await page.evaluate(() => {
    const L = window.XCD.ui.state.game.athleteCareer.life;
    return { b: L.budget, t: L.training, r: L.raceStrategy, preset: L.preset };
  });
  ok(ui.preset === 'grind' && ui.b.social === 5 && ui.b.academics + ui.b.running + ui.b.social === 100, 'a preset sets the week: ' + JSON.stringify(ui.b));
  ok(await page.$$eval('.ac-preset', (els) => els.length === 5 && els.every((e) => /\d+ h/.test(e.textContent) && /Dev \d+%/.test(e.textContent))), 'every preset shows its hours and effects');
  ok(ui.t.choice === 'own' && ui.t.focus === 'hills' && ui.r === 'aggressive', 'training and race choices stick: ' + JSON.stringify(ui));
  await page.click('#btn-advance-week'); await settleAdvance(page);
  // Close any pop-up the week brought (they open on timers, one after another).
  await settlePopups(page);
  if (await page.evaluate(() => window.XCD.ui.state.currentScreen) !== 'athlete') await page.evaluate(() => window.XCD.ui.navigate('athlete'));
  // Leaving the Race Center opens the pop-ups it held back.
  await settlePopups(page);
  ok(await page.$('.ac-days'), "the coach's plan shows after a week");
  await page.click('#ac-tab-profile');
  ok(await page.$('.ac-hero'), 'the Profile tab still shows the runner');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS athlete phase 3');
}
run().catch((e) => { console.error(e); process.exit(1); });
