// Race inside the week + the freshman ramp. Verifies:
//   - In a week a runner races, the meet takes the Saturday slot of the plan
//     and counts as one of the week's hard sessions (one workout + the race
//     + the long run is the textbook race week); stored plans never hold it,
//     and the planner never offers it
//   - A championship simulation in a race week counts as a second race
//     effort; a cut week with only the race in it doesn't spend the peak
//   - The run-in: hard work on Thursday/Friday costs race-day time (Friday
//     in full, Thursday about a third), a reduced load less, rest nothing
//   - The race engine applies it (same seed, a heavy Friday → slower times)
//     and tells the coach in the news
//   - The training step gives racers the race in their week, and non-racers
//     the plan's own Saturday
//   - Ideal plans in race weeks keep Thursday and Friday easy; the CPU's
//     race-week and taper templates have fresh run-ins too
//   - Freshmen enroll carrying their high-school mileage, so a jump to
//     college volume reads as a load spike; Ideal Mileage and competent CPU
//     staffs ramp them
//   - The planner shows the race on Saturday, what non-racers do, and the
//     run-in verdict
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(600000);
  await newDynasty(page, { seed: 211 });

  const res = await page.evaluate(() => {
    const g0 = window.XCD.ui.state.game;
    const GS = window.XCD.engine.GameState;
    const T = window.XCD.engine.Training;
    const R = window.XCD.engine.Races;
    const D = window.XCD.data;
    const RNG = window.XCD.core.SeededRNG;
    window.XCD.engine.Settings.set(g0, 'injuryRate', 0);
    const clone = () => GS.fromJSON(JSON.parse(JSON.stringify(g0.toJSON())));
    const out = {};

    // --- The race slot -------------------------------------------------
    const textbook = ['easy', 'intervals', 'easy', 'easy', 'easy', 'tempo', 'long'];
    const m = T.planMetaFor(textbook, undefined, true);
    out.textbook = { hard: m.hardDays, race: m.raceDays, sessions: m.sessionDays, long: m.hasLong, label: m.quality.label, dev: m.devMult };
    const heavyWeek = T.planMetaFor(['easy', 'intervals', 'easy', 'tempo', 'easy', 'easy', 'long'], undefined, true);
    out.heavyWeek = { label: heavyWeek.quality.label, dev: heavyWeek.devMult, fatigue: heavyWeek.fatigue, textbookFatigue: m.fatigue };
    const off = T.planMetaFor(textbook);
    out.nonRacer = { race: off.raceDays, hard: off.hardDays, tempo: off.tempoDays };
    out.stored = T.normalizePlan(['race', 'easy', 'easy', 'easy', 'easy', 'race', 'easy']);
    out.withRace = T.withRaceDay(textbook);
    // A simulation in a race week counts as a second race effort.
    const simWeek = ['easy', 'racesim', 'easy', 'easy', 'easy', 'easy', 'easy'];
    out.simRatio = T.planMetaFor(simWeek, undefined, true).injuryMult / T.planMetaFor(simWeek).injuryMult;
    // The long run the day after the race isn't back-to-back hard days.
    const raceThenLong = T.planMetaFor(['easy', 'easy', 'easy', 'easy', 'easy', 'easy', 'long'], undefined, true);
    const longBeforeRace = T.planMetaFor(['easy', 'easy', 'easy', 'easy', 'long', 'easy', 'easy'], undefined, true);
    out.b2b = { after: raceThenLong.injuryMult, before: longBeforeRace.injuryMult };
    // Taper: only the race in a cut week saves the peak; a workout spends it.
    const onlyRace = T.planMetaFor(['easy', 'easy', 'rest', 'easy', 'easy', 'easy', 'easy'], undefined, true);
    const tempoRace = T.planMetaFor(['easy', 'tempo', 'easy', 'rest', 'easy', 'easy', 'easy'], undefined, true);
    out.taper = { onlyRace: T.isTaperWeek(50, 75, onlyRace), tempoRace: T.isTaperWeek(50, 75, tempoRace) };
    // Phase fit counts the race (Specific phase: race-specific work).
    const specific = D.TRAINING_PHASES.find((p) => p.key === 'specific');
    const champ = D.TRAINING_PHASES.find((p) => p.key === 'championship');
    out.fit = { specific: specific.fit(T.planMetaFor(['easy', 'tempo', 'easy', 'easy', 'easy', 'easy', 'long'], undefined, true)),
      champ: champ.fit(tempoRace) };

    // --- The run-in ----------------------------------------------------
    out.runIn = {
      fresh: T.runInCost(textbook),
      friInt: T.runInCost(['easy', 'easy', 'easy', 'easy', 'intervals', 'easy', 'easy']),
      thuInt: T.runInCost(['easy', 'easy', 'easy', 'intervals', 'easy', 'easy', 'easy']),
      reduced: T.runInCost(['easy', 'easy', 'easy', 'easy', 'intervals', 'easy', 'easy'], 'reduced'),
      rest: T.runInCost(['easy', 'easy', 'easy', 'easy', 'intervals', 'easy', 'easy'], 'rest'),
      issues: T.runInIssues(['easy', 'easy', 'easy', 'tempo', 'racesim', 'easy', 'easy']).map((x) => x.day + ':' + x.key)
    };

    // --- Templates -----------------------------------------------------
    const raceWeek = Number(Object.keys(g0.season.playerMeetByWeek).find((w) => +w >= 5 && +w <= 11 && g0.season.playerMeetByWeek[w]));
    out.raceWeek = raceWeek;
    const gi = clone(); gi.week = raceWeek;
    out.idealRace = T.idealPlanForPhase(gi);
    out.idealRunIn = T.runInCost(out.idealRace);
    const gc = clone(); gc.week = D.CALENDAR.CONFERENCE_WEEK;
    out.idealChamp = T.idealPlanForPhase(gc);
    out.idealChampRunIn = T.runInCost(out.idealChamp);
    // Every CPU program racing this week: a competent staff's plan has a fresh run-in.
    const gw = clone(); gw.week = raceWeek;
    const cpu = Object.values(gw.world.schools).filter((s) => s.id !== gw.playerSchoolId).slice(0, 400);
    let competent = 0, competentCost = 0;
    cpu.forEach((s) => {
      const c = gw.getCoach(s.coachId);
      if (!c || T.coachCraft(c) < 45) return;
      if (!window.XCD.engine.MeetCalendar.schoolRacesWeek(gw, s.id, raceWeek)) return;
      const plan = T.aiPlan(gw, c, 30, {});
      competent++; competentCost += T.runInCost(plan);
    });
    out.cpu = { competent, competentCost };

    // --- The race engine applies it -----------------------------------
    const raceWith = (plan) => {
      const g = clone();
      g.week = raceWeek;
      const r = g.getRoster(g.playerSchoolId, 'M');
      r.forEach((a) => { a.injury = null; a.health = 'Healthy'; a.fatigue = 25; });
      g.training.overrides = {};
      g.training.M = plan.slice();
      g.newsLog = [];
      R.processWeek(g, new RNG(77));
      const meet = g.season.meets[g.season.playerMeetByWeek[raceWeek]];
      const res = meet.results.M;
      const times = {};
      (res.finishers || res.results || []).forEach((f) => { if (f.schoolId === g.playerSchoolId) times[f.athleteId] = f.time; });
      const heavy = (g.newsLog || []).some((n) => /Heavy legs/.test(n.text));
      return { times, heavy };
    };
    const fresh = raceWith(textbook);
    const heavy = raceWith(['easy', 'easy', 'easy', 'easy', 'racesim', 'easy', 'easy']);
    const ratios = Object.keys(fresh.times).filter((id) => heavy.times[id]).map((id) => heavy.times[id] / fresh.times[id]);
    out.race = { n: ratios.length, avg: ratios.reduce((t, v) => t + v, 0) / Math.max(1, ratios.length), freshNews: fresh.heavy, heavyNews: heavy.heavy };

    // --- The training step: racers race Saturday -----------------------
    const gt = clone();
    gt.week = raceWeek;
    gt.training.overrides = {}; gt.training.mileageOverrides = {};
    gt.training.M = ['easy', 'easy', 'easy', 'easy', 'easy', 'long', 'easy'];
    const rt = gt.getRoster(gt.playerSchoolId, 'M').filter((a) => !a.injury);
    rt.forEach((a, i) => {
      a.chronicIntensity = 0; a.health = 'Healthy'; a.recentInjuryWeeks = 0;
      a.lastRaced = i % 2 === 0 ? gt.year * 100 + raceWeek : 0;
    });
    T.processWeek(gt, new RNG(5));
    out.intensity = {
      racers: [...new Set(rt.filter((a, i) => i % 2 === 0).map((a) => a.chronicIntensity))],
      others: [...new Set(rt.filter((a, i) => i % 2 === 1).map((a) => a.chronicIntensity))]
    };

    // --- Freshmen arrive on high-school miles --------------------------
    const gf = clone();
    const school = gf.getPlayerSchool();
    const recs = Object.values(gf.world.recruits).filter((r) => r.gender === 'M' && !r.signed).slice(0, 40);
    recs.forEach((r) => { r.signed = true; r.committedTo = school.id; });
    Object.values(gf.world.recruits).forEach((r) => { if (!recs.includes(r)) r.signed = false; });
    window.XCD.engine.Recruiting.enrollSignees(gf);
    gf.week = 1;
    const fr = recs.map((r) => gf.world.athletes[r.id]).filter(Boolean);
    const miles = fr.map((a) => a.chronicMileage).sort((x, y) => x - y);
    const coach = gf.getCoach(school.coachId);
    out.fresh = {
      n: fr.length,
      min: miles[0], med: miles[Math.floor(miles.length / 2)], max: miles[miles.length - 1],
      allSet: fr.every((a) => a.chronicMileage > 0),
      idealWithinRamp: fr.every((a) => T.idealMileage(gf, a) <= T.rampLimit(a)),
      spikeAtTeamMiles: fr.filter((a) => T.loadSpike(75, a.chronicMileage, 30, 30).mult > 1.05).length,
      // A competent CPU staff ramps them (the same runner at a CPU program).
      cpuRamp: (() => {
        const cpuSchool = Object.values(gf.world.schools).find((s) => s.id !== gf.playerSchoolId && T.coachCraft(gf.getCoach(s.coachId)) >= 55);
        const cc = gf.getCoach(cpuSchool.coachId);
        return fr.every((a) => T.mileageFor(gf, cpuSchool, 'M', a, cc) <= T.rampLimit(a));
      })(),
      hsFn: [T.highSchoolMileage({ gender: 'M', currentOverall: 34, workEthic: 60, injuryResistance: 60 }),
        T.highSchoolMileage({ gender: 'W', currentOverall: 34, workEthic: 60, injuryResistance: 60 }),
        T.highSchoolMileage({ gender: 'M', currentOverall: 80, workEthic: 90, injuryResistance: 75 }),
        T.highSchoolMileage({ gender: 'M', currentOverall: 50, workEthic: 60, injuryResistance: 60 }, 'JUCO')]
    };
    void coach;
    return out;
  });

  ok(res.textbook.hard === 3 && res.textbook.race === 1 && res.textbook.sessions === 1 && res.textbook.long,
    'textbook race week: the race is one of 3 hard days, 1 workout + long run: ' + JSON.stringify(res.textbook));
  ok(/Textbook race week/.test(res.textbook.label), 'the planner calls it a textbook race week: ' + res.textbook.label);
  ok(res.textbook.dev >= 1.3, 'a textbook race week develops like a balanced week: ' + res.textbook.dev);
  ok(/Heavy race week/.test(res.heavyWeek.label) && res.heavyWeek.dev <= res.textbook.dev && res.heavyWeek.fatigue > res.heavyWeek.textbookFatigue,
    'two workouts on top of the race: a heavy week, more fatigue, no extra development: ' + JSON.stringify(res.heavyWeek));
  ok(res.nonRacer.race === 0 && res.nonRacer.tempo === 1, 'non-racers do the plan\'s own Saturday: ' + JSON.stringify(res.nonRacer));
  ok(!res.stored.includes('race'), 'a stored plan never holds the race slot: ' + res.stored);
  ok(res.withRace[5] === 'race' && res.withRace.filter((d) => d === 'race').length === 1, 'the race takes Saturday: ' + res.withRace);
  ok(res.simRatio > 1.3, 'a championship simulation in a race week is a second race effort: ×' + res.simRatio.toFixed(2));
  ok(res.b2b.after < res.b2b.before, 'the long run after the race is the standard weekend, the day before it is back-to-back: ' + JSON.stringify(res.b2b));
  ok(!res.taper.onlyRace && res.taper.tempoRace, 'a cut week with only the race saves the peak; with a workout it tapers: ' + JSON.stringify(res.taper));
  ok(res.fit.specific && res.fit.champ, 'phase fits count the race: ' + JSON.stringify(res.fit));

  ok(res.runIn.fresh === 0, 'easy Thursday and Friday cost nothing: ' + res.runIn.fresh);
  ok(Math.abs(res.runIn.friInt - 0.014) < 1e-9, 'intervals the day before cost 1.4%: ' + res.runIn.friInt);
  ok(res.runIn.thuInt > 0 && res.runIn.thuInt < res.runIn.friInt * 0.5, 'two days out costs about a third: ' + res.runIn.thuInt);
  ok(res.runIn.reduced < res.runIn.friInt && res.runIn.reduced > 0, 'a reduced load costs less: ' + res.runIn.reduced);
  ok(res.runIn.rest === 0, 'a resting runner pays nothing: ' + res.runIn.rest);
  ok(res.runIn.issues.join() === '4:racesim,3:tempo', 'the planner names each costly day: ' + res.runIn.issues.join());

  ok(res.raceWeek >= 5, 'found a regular-season race week: ' + res.raceWeek);
  ok(res.idealRace[5] !== 'race' && res.idealRunIn === 0 && res.idealRace[6] === 'long', 'Ideal race week: fresh run-in, long run Sunday: ' + res.idealRace);
  ok(res.idealChampRunIn === 0, 'Ideal championship week has a fresh run-in: ' + res.idealChamp);
  ok(res.cpu.competent > 20 && res.cpu.competentCost / res.cpu.competent < 0.002,
    'competent CPU staffs race on fresh legs: ' + JSON.stringify(res.cpu));

  ok(res.race.n >= 5, 'the player raced: ' + res.race.n);
  ok(res.race.avg > 1.012 && res.race.avg < 1.03, 'a Friday race simulation costs ~2% on race day: ×' + res.race.avg.toFixed(4));
  ok(res.race.heavyNews && !res.race.freshNews, 'the coach hears about heavy legs (and only then): ' + JSON.stringify(res.race));

  ok(res.intensity.racers.length === 1 && res.intensity.others.length === 1 && res.intensity.racers[0] > res.intensity.others[0],
    'racers trained the race on Saturday, the rest the long run: ' + JSON.stringify(res.intensity));

  ok(res.fresh.n >= 20 && res.fresh.allSet, 'freshmen arrive with a recent load: ' + JSON.stringify(res.fresh));
  ok(res.fresh.med >= 30 && res.fresh.med <= 50 && res.fresh.max <= 75 && res.fresh.min >= 25,
    'men\'s high-school miles land 25-75, median 30-50: ' + JSON.stringify(res.fresh));
  ok(res.fresh.spikeAtTeamMiles >= res.fresh.n * 0.8, 'college miles are a load spike for most freshmen: ' + res.fresh.spikeAtTeamMiles + '/' + res.fresh.n);
  ok(res.fresh.idealWithinRamp, 'Ideal Mileage ramps freshmen');
  ok(res.fresh.cpuRamp, 'a competent CPU staff ramps freshmen');
  const [boy, girl, star, juco] = res.fresh.hsFn;
  ok(girl < boy && star > boy + 10 && juco > boy + 10, 'high-school miles by gender, ability and JUCO: ' + res.fresh.hsFn.join(', '));

  // --- The planner ----------------------------------------------------
  const ui = await page.evaluate(async (raceWeek) => {
    const g = window.XCD.ui.state.game;
    g.week = raceWeek;
    g.training.M = ['easy', 'intervals', 'easy', 'easy', 'easy', 'tempo', 'long'];
    window.XCD.engine.Training.setPlanAuto(g, 'M', false);
    window.XCD.ui.navigate('training');
    await new Promise((r) => setTimeout(r, 150));
    const q = (s) => document.querySelector(s);
    const out = {
      chip: !!q('.day-slot.race-day .race-chip'),
      raceSlotSelect: !!q('.day-slot.race-day select[data-day="5"]'),
      noRaceOption: ![...document.querySelectorAll('select[data-day] option')].some((o) => o.value === 'race'),
      banner: (document.body.innerText.match(/RACE WEEK[^\n]*/) || [''])[0],
      runIn: (q('#run-in-note') || {}).innerText || '',
      preview: (q('#plan-preview') || {}).innerText || ''
    };
    const fri = q('select[data-day="4"]');
    fri.value = 'intervals';
    fri.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 80));
    out.runInHeavy = (q('#run-in-note') || {}).innerText || '';
    return out;
  }, res.raceWeek);
  ok(ui.chip && ui.raceSlotSelect, 'the planner shows the race on Saturday with the non-racers\' session: ' + JSON.stringify(ui));
  ok(ui.noRaceOption, 'the race is never offered as a workout');
  ok(/Saturday/.test(ui.banner) && /hard sessions/.test(ui.banner), 'the race-week banner explains the slot: ' + ui.banner);
  ok(/Fresh legs/.test(ui.runIn), 'a fresh run-in reads as fresh: ' + ui.runIn);
  ok(/Heavy legs/.test(ui.runInHeavy) && /Friday/.test(ui.runInHeavy), 'Friday intervals read as heavy legs: ' + ui.runInHeavy);
  ok(/the race/.test(ui.preview), 'the preview counts the race: ' + ui.preview);

  ok(errors.length === 0, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-race-week');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-race-week');
}

run().catch((e) => { console.log('FAIL (crash)', e); process.exit(1); });
