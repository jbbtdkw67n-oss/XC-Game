/*
 * TrainingEngine — Update 2.
 *
 * Two layers now drive every athlete's week:
 *
 *  1) The day-by-day plan (Update 1): seven days, seven workout types.
 *     Balanced plans (2-3 quality days, a long run, real recovery)
 *     develop athletes fastest; stacked hard days cause overtraining.
 *
 *  2) Weekly mileage (Update 2, Part 6): an independent volume dial,
 *     30-120 miles/week, set per squad with per-athlete overrides.
 *     Mileage is NOT fitness — it influences fitness, fatigue, injury
 *     risk, adaptation, and race sharpness:
 *       - High volume: bigger aerobic development (Stamina, Threshold,
 *         VO₂ Max), more long-term improvement — but more fatigue, more
 *         injuries, less sharpness, slightly blunted speed.
 *       - Low volume: fresher legs, sharper racing, better speed work,
 *         lower injury risk — but weak aerobic growth and fading fitness.
 *       - Durability gates volume: only durable runners survive
 *         100-120-mile weeks; fragile ones break down.
 *       - Adaptation (high-mileage rework): volume a durable runner has
 *         built up to carries little extra fatigue or injury risk and pays
 *         a real dividend — faster development, a bigger taper peak, and a
 *         stronger summer (see VOLUME).
 *       - Tapering: cutting volume below the recent chronic load sheds
 *         fatigue and spikes sharpness while fitness holds — time it
 *         right and your squad flies at championships; taper too long
 *         and fitness leaks away, too little and they race tired.
 */
(function () {
  const D = window.XCD.data;
  const Utils = window.XCD.core.Utils;

  const HARD_KEYS = Object.keys(D.WORKOUTS).filter((k) => D.WORKOUTS[k].hard);
  const CAL = D.CALENDAR;

  /*
   * A runner's own natural level for a trait that drifts week to week
   * (confidence, hill strength). Stable per athlete (hashed from the id, so
   * no save field), bell-shaped around `mean`. Drifting toward one shared
   * target made everyone end up the same; each runner now settles at theirs.
   */
  // The bell is fixed per athlete + trait, and every athlete asks for theirs
  // every week, so it is remembered instead of re-hashed (bounded: cleared
  // once it outgrows a few worlds' worth of runners).
  const naturalBells = {};
  function naturalLevel(athlete, tag, mean, spread, min, max) {
    const F = window.XCD.engine.Followers;
    if (!F || !F.noise || !athlete.id) return mean;
    const bells = naturalBells[tag] || (naturalBells[tag] = new Map());
    let bell = bells.get(athlete.id);
    if (bell === undefined) {
      const k = athlete.id + '|' + tag;
      bell = (F.noise(k + '1') + F.noise(k + '2') + F.noise(k + '3')) / 3 - 0.5; // sd ~0.167
      if (bells.size > 60000) bells.clear();
      bells.set(athlete.id, bell);
    }
    return Utils.clamp(mean + bell * spread * 6, min, max);
  }

  // Global development-rate dial (Update 21). The career shape now comes from
  // the progression core (PROG below); PROG.DRIVE_SCALE is the dial tuned
  // against whole-world simulations.
  const DEV_RATE = 0.53;
  // Summer development dial: the offseason is where grinders make their
  // biggest jumps (a 90+ work ethic with headroom can gain +4/+5 overall).
  const OFFSEASON_DEV_RATE = 1.0;
  const OFFSEASON_MAX_POINTS = 30;

  /* ================================================================ *
   * Plans
   * ================================================================ */
  function defaultPlan() {
    return D.DEFAULT_WEEK_PLAN.slice();
  }

  /*
   * A plan nobody has touched follows the calendar: each new week it becomes
   * the Ideal plan for that week's phase, so a coach who hasn't designed a
   * week yet isn't left on one fixed block all season (no taper, no
   * recovery). Changing any day hands the plan to the coach for good;
   * pressing Ideal hands it back to the calendar. Saves from before this
   * have no flag: their plans stay exactly as they were.
   */
  // Following = the flag is on AND the plan is still exactly the one the
  // calendar last set (any other change — the plan editor, a copied plan,
  // code that writes a plan — means someone took it over).
  const planSig = (plan) => (Array.isArray(plan) ? plan.join(',') : '');
  function planIsAuto(gameState, gender) {
    const t = gameState.training;
    const auto = t && t.planAuto && t.planAuto[gender];
    return !!(auto && auto === planSig(t[gender]));
  }
  function setPlanAuto(gameState, gender, on) {
    const t = gameState.training;
    if (!t) return;
    t.planAuto = t.planAuto || {};
    if (on) t.planAuto[gender] = planSig(t[gender]); else delete t.planAuto[gender];
  }
  // A fresh program's plan: the Ideal week for the current phase, following
  // the calendar.
  function startAutoPlans(gameState) {
    ['M', 'W'].forEach((g) => {
      gameState.training[g] = idealPlanForPhase(gameState);
      setPlanAuto(gameState, g, true);
    });
  }
  // New week: untouched plans move with the calendar.
  function refreshAutoPlans(gameState) {
    if (!gameState.training) return;
    ['M', 'W'].forEach((g) => {
      if (planIsAuto(gameState, g)) {
        gameState.training[g] = idealPlanForPhase(gameState);
        setPlanAuto(gameState, g, true);
      } else setPlanAuto(gameState, g, false);
    });
  }

  /*
   * Reset Ideal Training (Update 13, Phase 7): a smart default that generates
   * a plan appropriate for the CURRENT periodization phase, so the "reset"
   * button no longer just drops a generic balanced week onto a taper or a
   * postseason recovery week. Full day-by-day customization is untouched — this
   * is only a better starting point. Each template is built to satisfy its
   * phase's `fit` check (see D.TRAINING_PHASES).
   */
  const IDEAL_PHASE_PLANS = {
    base:         ['easy', 'tempo', 'easy', 'easy', 'easy', 'long', 'easy'],       // aerobic base, 1 quality + long
    build:        ['easy', 'intervals', 'easy', 'tempo', 'easy', 'long', 'easy'],  // 2 quality + long — textbook build
    specific:     ['easy', 'intervals', 'easy', 'speed', 'easy', 'long', 'easy'],  // race-specific quality
    peak:         ['easy', 'speed', 'rest', 'easy', 'easy', 'long', 'easy'],       // sharpen while shedding load
    championship: ['easy', 'tempo', 'easy', 'rest', 'easy', 'rest', 'easy'],       // the taper (session early, fresh run-in)
    recovery:     ['easy', 'easy', 'rest', 'easy', 'easy', 'rest', 'easy'],        // mandatory postseason down week
    trackprep:    ['easy', 'intervals', 'easy', 'tempo', 'easy', 'easy', 'easy']   // 2-3 quality — track prep
  };

  // Race weeks (race inside the week): the meet takes Saturday, so the week
  // holds one workout early, an easy run-in, and the long run on Sunday.
  // Saturday's entry is what runners who aren't racing do.
  const IDEAL_RACE_WEEK_PLANS = {
    build:    ['easy', 'intervals', 'easy', 'easy', 'easy', 'tempo', 'long'],
    specific: ['easy', 'intervals', 'easy', 'easy', 'easy', 'tempo', 'long'],
    peak:     ['easy', 'speed', 'easy', 'easy', 'rest', 'tempo', 'easy']
  };

  function idealPlanForPhase(gameState) {
    const phase = D.trainingPhaseForWeek(gameState.week);
    const school = gameState.world && gameState.world.schools && gameState.world.schools[gameState.playerSchoolId];
    const coach = school && gameState.getCoach ? gameState.getCoach(school.coachId) : null;
    const raceWeek = IDEAL_RACE_WEEK_PLANS[phase.key] && gameState.week >= CAL.REGULAR_SEASON_START &&
      racesThisWeek(gameState, coach);
    return ((raceWeek ? IDEAL_RACE_WEEK_PLANS : IDEAL_PHASE_PLANS)[phase.key] || D.DEFAULT_WEEK_PLAN).slice();
  }

  function normalizePlan(plan) {
    const days = Array.isArray(plan) ? plan.slice(0, 7) : [];
    while (days.length < 7) days.push('easy');
    // 'recovery' merged into 'easy' (Update 6, Section 4) — legacy saves and
    // any unknown key both land on the easy run.
    // The race slot is never part of a stored plan (see withRaceDay).
    return days.map((k) => (D.WORKOUTS[k] && !D.WORKOUTS[k].raceOnly ? k : 'easy'));
  }

  /*
   * Race inside the week. In a week a runner races, the meet takes the
   * Saturday slot (D.RACE_DAY) of the squad's plan: whatever the plan has
   * there is what the runners who DIDN'T race do. The race counts as one of
   * the week's hard sessions, so a race week holds one workout and the long
   * run, not two workouts and the long run on top of the race.
   */
  function withRaceDay(plan) {
    const days = normalizePlan(plan);
    days[D.RACE_DAY] = 'race';
    return days;
  }

  /*
   * The run-in: the share of race time a runner gives up for hard work in
   * the two days before the race (0 = fresh legs). The plan's own days
   * before D.RACE_DAY; a reduced load costs less, a rest week nothing.
   */
  function runInCost(plan, override) {
    if (override === 'rest') return 0;
    const days = normalizePlan(plan);
    const cost = (i, share) => (i >= 0 ? ((D.RUN_IN.COST[days[i]] || 0) * share) : 0);
    const c = cost(D.RACE_DAY - 1, 1) + cost(D.RACE_DAY - 2, D.RUN_IN.TWO_DAYS_OUT);
    return override === 'reduced' ? c * 0.55 : c;
  }

  // What the run-in looks like, for the planner: [{ day, key, cost }].
  function runInIssues(plan) {
    const days = normalizePlan(plan);
    const out = [];
    [[D.RACE_DAY - 1, 1], [D.RACE_DAY - 2, D.RUN_IN.TWO_DAYS_OUT]].forEach(([i, share]) => {
      const c = (D.RUN_IN.COST[days[i]] || 0) * share;
      if (c > 0) out.push({ day: i, key: days[i], cost: c });
    });
    return out;
  }

  // Weeks in which meets run (invites + championship rounds).
  const MEET_WEEKS = new Set([...CAL.MEET_WEEKS, CAL.CONFERENCE_WEEK, CAL.REGIONAL_WEEK, CAL.NATIONAL_WEEK]);

  // Does this coach's program race this week? Regular-season schedules are
  // per program (Real Schedules), so the taper follows the team's own meets.
  function racesThisWeek(gameState, coach) {
    const MC = window.XCD.engine.MeetCalendar;
    if (MC && coach && coach.schoolId && gameState.season) return MC.schoolRacesWeek(gameState, coach.schoolId, gameState.week);
    return MEET_WEEKS.has(gameState.week);
  }

  // AI weekly plans: the calendar picks the template, the coach's identity
  // nudges the emphasis.
  // AI templates now use scheduled rest days as a real tool (Update 3):
  // race/taper weeks and the championship taper bank a rest day for freshness.
  const AI_TEMPLATES = {
    race:      ['easy', 'tempo', 'rest', 'easy', 'easy', 'easy', 'easy'],            // taper into the meet
    taper:     ['easy', 'tempo', 'easy', 'rest', 'easy', 'rest', 'easy'],            // championship taper (fresh run-in)
    build:     ['easy', 'intervals', 'easy', 'tempo', 'easy', 'long', 'easy'],       // classic in-season week
    double:    ['easy', 'double', 'easy', 'tempo', 'easy', 'long', 'easy'],          // elite threshold-block week
    sharpen:   ['easy', 'speed', 'easy', 'intervals', 'rest', 'long', 'easy'],       // late-season sharpening
    sharpsim:  ['easy', 'racesim', 'easy', 'speed', 'rest', 'long', 'easy'],         // elite: rehearse the championship
    strength:  ['easy', 'hills', 'easy', 'tempo', 'easy', 'long', 'easy'],           // hill/strength emphasis
    base:      ['easy', 'easy', 'easy', 'tempo', 'easy', 'long', 'easy'],            // aerobic base
    recovery:  ['easy', 'easy', 'rest', 'easy', 'easy', 'easy', 'easy'],             // absorb the work
    // Season styles (Update 25, Stage 3):
    early:     ['easy', 'intervals', 'easy', 'intervals', 'easy', 'long', 'easy'],   // sharp fast — thin base, goes stale
    threshold: ['easy', 'tempo', 'easy', 'tempo', 'easy', 'long', 'easy'],           // build the ceiling, sharpen late
    champ:     ['easy', 'tempo', 'rest', 'easy', 'easy', 'easy', 'easy'],            // between championship rounds
    // Training through a regular-season meet (Version 15.16; race inside the
    // week): the meet takes Saturday and counts as a session, so the week is
    // one workout early, an easy run-in, the race, and the long run Sunday.
    // Saturday's tempo is for the runners who don't race.
    raceweek:  ['easy', 'intervals', 'easy', 'easy', 'easy', 'tempo', 'long'],
    // An interval-first staff's race week: a second, lighter speed session.
    racesharp: ['easy', 'intervals', 'easy', 'speed', 'easy', 'tempo', 'long']
  };

  /*
   * CPU season plan (Update 25, Stage 3). Each staff picks a season style
   * once a year — speed-minded and poor staffs chase early sharpness with
   * interval blocks; threshold-minded staffs build Base and sharpen late —
   * and reads where its team stands to pick the meet worth peaking for:
   * contenders peak for Nationals, bubble teams for Regionals (they have to
   * earn the bid), the rest for their Conference meet. The read is noisier
   * for poor staffs, and the taper itself can be botched — a week early
   * (peaked for the wrong meet), a week late (the peak lands after the
   * race), or never at all. Better staffs botch it far less often.
   */
  function seasonStyle(coach, year) {
    const craft = coachCraft(coach);
    const philo = coach && coach.trainingPhilosophy;
    const roll = coachRoll(coach, year, 71);
    if (philo === 'speed') return roll < 0.7 ? 'early' : 'classic';
    if (craft < 45 && roll < 0.4) return 'early';
    if (['norwegian', 'polarized', 'high-mileage'].includes(philo)) return 'threshold';
    return 'classic';
  }

  function cpuPeakPlan(gameState, school, gender, coach) {
    const year = gameState.year;
    school.peakPlan = school.peakPlan || {};
    let p = school.peakPlan[gender];
    if (!p || p.year !== year) {
      const craft = coachCraft(coach);
      const botchChance = Utils.clamp((62 - craft) / 70, 0.03, 0.4);
      const salt = gender === 'W' ? 5 : 0;
      let botch = null;
      if (coachRoll(coach, year, 61 + salt) < botchChance) {
        const r = coachRoll(coach, year, 67 + salt);
        botch = r < 0.5 ? 'early' : r < 0.8 ? 'late' : 'none';
      }
      p = school.peakPlan[gender] = { year, target: CAL.NATIONAL_WEEK, taperWeek: CAL.NATIONAL_WEEK - 1, botch };
    }
    // Re-read the team's standing each week until the plan locks.
    if (gameState.week <= CAL.CONFERENCE_WEEK - 2) {
      const row = gameState.rankings && (gameState.rankings[gender] || []).find((r) => r.schoolId === school.id);
      const field = ((D.divisionFor(school) || {}).championship || {}).nationalsFieldSize || 31;
      const craft = coachCraft(coach);
      // Poor staffs misjudge their own team (deterministic per coach-week).
      const noise = (coachRoll(coach, gameState.week + year * 31, 73) - 0.5) * Utils.clamp((70 - craft) / 50, 0.05, 0.8);
      const perceived = (row ? row.rank : 999) * (1 + noise);
      p.target = perceived <= field * 0.7 ? CAL.NATIONAL_WEEK
        : perceived <= field * 1.5 ? CAL.REGIONAL_WEEK : CAL.CONFERENCE_WEEK;
      p.taperWeek = p.botch === 'none' ? -1
        : p.target - 1 + (p.botch === 'early' ? -1 : p.botch === 'late' ? 1 : 0);
    }
    return p;
  }

  /*
   * CPU coaching intelligence (Update 6, Section 5). A staff's training +
   * peaking craft decides how well they run the calendar:
   *   - Elite staffs peak correctly, schedule recovery weeks, and rehearse
   *     championships with race simulations.
   *   - Average staffs are mostly sound with occasional mistakes.
   *   - Poor staffs overtrain, skip recovery, and peak too early — they keep
   *     hammering quality straight through championship weeks.
   * Mistakes are deterministic per coach+week (no save-scumming the CPU).
   */
  function coachCraft(coach) {
    if (!coach) return 50;
    return ((coach.training ?? 50) + (coach.peaking ?? 50)) / 2;
  }

  function coachRoll(coach, week, salt) {
    // Cheap deterministic hash → [0, 1). Stable for a coach-week.
    let h = (salt || 0) + week * 2654435761;
    const id = (coach && coach.id) || 'x';
    for (let i = 0; i < id.length; i++) h = (h ^ id.charCodeAt(i)) * 16777619 >>> 0;
    return (h % 1000) / 1000;
  }

  /*
   * `avgFatigue` (Update X, Part 6): CPU staffs now monitor their squad's
   * fatigue and schedule recovery instead of hammering a tired room. Elite
   * staffs react early, average staffs react a little late, and even poor
   * staffs finally back off a truly exhausted roster — the CPU no longer
   * arrives at championship season running on empty.
   */
  function aiPlan(gameState, coach, avgFatigue = 0, ctx = {}) {
    const week = gameState.week;
    const craft = coachCraft(coach);
    const peak = ctx.peak;
    const style = seasonStyle(coach, gameState.year);

    // The season's one taper (Update 25): the week before the target meet
    // (or whenever a botched plan puts it).
    if (peak && week === peak.taperWeek) return AI_TEMPLATES.taper.slice();

    // Championship weeks between rounds: light, sharp, rested. Poor staffs
    // still overtrain into the biggest meets sometimes.
    if (week >= CAL.CONFERENCE_WEEK && week <= CAL.NATIONAL_WEEK) {
      if (craft < 45 && coachRoll(coach, week, 11) < 0.25) return AI_TEMPLATES.build.slice(); // overtrains into the biggest meets
      // A squad still carrying real fatigue gets a genuine recovery week.
      if (avgFatigue >= 62 && craft >= 45) return AI_TEMPLATES.recovery.slice();
      return AI_TEMPLATES.champ.slice();
    }
    if (racesThisWeek(gameState, coach)) {
      // Regular-season meets (Version 15.16): the week's training runs after
      // the race, so a competent staff trains through it — the meet is a
      // workout, not a taper. An interval-first staff sharpens; everyone else
      // runs the threshold race week. Only poor staffs still waste the week
      // on a mini-taper (more often if they're conservative by nature).
      const restful = coach && (coach.archetype === 'Developer' ||
        (coach.hasTendency && coach.hasTendency('conservative')));
      if (craft >= 45) return (style === 'early' ? AI_TEMPLATES.racesharp : AI_TEMPLATES.raceweek).slice();
      if (coachRoll(coach, week, 13) < (restful ? 0.3 : 0.55)) return AI_TEMPLATES.raceweek.slice();
      return (restful ? AI_TEMPLATES.taper : AI_TEMPLATES.race).slice();
    }
    // Postseason recovery (Update 13, Phase 8): the week immediately after
    // Nationals is a mandatory complete recovery week. Any competent staff
    // takes it; a poor staff sometimes skips it and pays the price (stalled
    // development, eroded durability — enforced in processAthlete).
    if (week === CAL.OFFSEASON_START) {
      if (craft >= 45 || coachRoll(coach, week, 41) < 0.7) return AI_TEMPLATES.recovery.slice();
      return AI_TEMPLATES.base.slice();
    }
    // Track prep (weeks 17+) and the summer base block: aerobic base with a
    // little quality — after the mandated down week, 2-3 quality days are fine.
    if (week > CAL.OFFSEASON_START) return AI_TEMPLATES.base.slice();
    // Interval-first staffs start sharpening in the summer (Update 25).
    if (week <= CAL.SUMMER_WEEKS) return (style === 'early' ? AI_TEMPLATES.early : AI_TEMPLATES.base).slice();
    // Staleness watch: a good staff sees a flat squad and backs off the
    // intervals; a poor one keeps hammering.
    if (craft >= 60 && (ctx.avgStale || 0) >= 16) return AI_TEMPLATES.threshold.slice();
    // Double Threshold (Update 13, Phase 8): elite threshold-minded staffs work
    // a controlled double day through the build/specific phases — big lactate-
    // threshold gains their advanced athletes can absorb. Norwegian staffs, who
    // handle the load best, reach for it a little more often. Lesser staffs
    // leave it alone (they don't understand when to use it).
    const philoKey = coach && coach.trainingPhilosophy;
    if (craft >= 68 && philoKey === 'norwegian' &&
        week < CAL.CONFERENCE_WEEK - 2 &&
        coachRoll(coach, week, 37) < 0.40) {
      return AI_TEMPLATES.double.slice();
    }
    // Fatigue-responsive recovery (Update X): a tired squad gets an easy
    // week to absorb the work. Better staffs notice at a lower threshold.
    const recoveryTrigger = craft >= 65 ? 60 : craft >= 45 ? 66 : 76;
    if (avgFatigue >= recoveryTrigger) return AI_TEMPLATES.recovery.slice();
    if (week >= CAL.CONFERENCE_WEEK - 4) { // the late-season sharpening block
      if (craft < 45) return (coachRoll(coach, week, 29) < 0.5 ? AI_TEMPLATES.sharpen : AI_TEMPLATES.build).slice();
      if (craft >= 65) return AI_TEMPLATES.sharpsim.slice();         // rehearses the championship
      return AI_TEMPLATES.sharpen.slice();
    }
    // Elite staffs bank a genuine recovery week mid-season to absorb work.
    if (craft >= 65 && week > CAL.SUMMER_WEEKS + 2 && coachRoll(coach, week, 17) < 0.18) {
      return AI_TEMPLATES.recovery.slice();
    }
    // Season style (Update 25): interval blocks early, or threshold first.
    if (style === 'early' && week <= 8) return AI_TEMPLATES.early.slice();
    if (style === 'threshold' && week <= 9) return AI_TEMPLATES.threshold.slice();
    // Poor staffs peak too early: quality sharpening long before it matters.
    if (craft < 45 && coachRoll(coach, week, 19) < 0.3) return AI_TEMPLATES.sharpen.slice();
    // Average staffs make the occasional odd call.
    if (craft < 65 && coachRoll(coach, week, 23) < 0.08) return AI_TEMPLATES.strength.slice();
    const t = coach && (coach.archetype === 'Developer') ? AI_TEMPLATES.strength : AI_TEMPLATES.build;
    return t.slice();
  }

  /*
   * A CPU staff's plan for one squad this week: it reads the room's fatigue
   * and staleness, and (in season) where it means to peak. The training
   * step and the race-day run-in (raceRunIn) both ask for it.
   */
  function cpuSquadPlan(gameState, school, gender, coach) {
    const roster = gender === 'M' ? school.rosterM : school.rosterW;
    let avgFatigue = 0, avgStale = 0;
    let peak = null;
    if (roster.length) {
      let sum = 0, st = 0, n = 0;
      roster.forEach((id) => {
        const a = gameState.world.athletes[id];
        if (a && !a.injury) { sum += a.fatigue; st += a.staleness || 0; n++; }
      });
      avgFatigue = n ? sum / n : 0;
      avgStale = n ? st / n : 0;
      if (gameState.week <= CAL.NATIONAL_WEEK) peak = cpuPeakPlan(gameState, school, gender, coach);
    }
    return { plan: aiPlan(gameState, coach, avgFatigue, { peak, avgStale }), peak };
  }

  // AI staffs rest struggling athletes (Update 6, Section 5; buffed in
  // Update X): a runner deep in the red gets a reduced-load week. Competent
  // staffs react early; even poor ones finally notice a runner who is
  // completely cooked. Competent staffs also ease a runner back from injury
  // on a reduced load (Update 25).
  function cpuEasesOff(athlete, craft) {
    return (athlete.fatigue > 74 && craft >= 50) || athlete.fatigue > 86 ||
      (athlete.health === 'Recovering' && craft >= 45);
  }

  /*
   * Race day's run-in for one runner (race inside the week): the share of
   * race time their squad's Thursday and Friday cost them. `cache` (one per
   * race) holds each squad's plan so it is worked out once.
   */
  function raceRunIn(gameState, athlete, school, cache) {
    if (!athlete || !school) return 0;
    const g = genderKey(athlete);
    const key = school.id + '|' + g;
    let sq = cache && cache[key];
    if (!sq) {
      const coach = gameState.getCoach(school.coachId);
      const playerPlans = school.id === gameState.playerSchoolId && gameState.controlsTraining();
      const plan = playerPlans ? (gameState.training[g] || defaultPlan()) : cpuSquadPlan(gameState, school, g, coach).plan;
      sq = { plan, playerPlans, craft: coachCraft(coach) };
      if (cache) cache[key] = sq;
    }
    let override;
    if (sq.playerPlans) override = gameState.training.overrides && gameState.training.overrides[athlete.id];
    else if (cpuEasesOff(athlete, sq.craft)) override = 'reduced';
    return runInCost(sq.plan, override);
  }

  /*
   * A freshman's high-school volume (freshman ramp). Incoming runners carry
   * the weekly miles they ran in high school as their recent load, so a jump
   * to college volume reads as the load spike it is: Ideal Mileage and good
   * CPU staffs build them up over a few weeks, and a coach who drops them
   * straight into the varsity's miles pays in injuries. A typical boy ran
   * ~30-45 mpw, the best and hungriest 55-70; girls ~25-38, up to ~55. JUCO
   * transfers and international recruits arrive on more.
   */
  function highSchoolMileage(athlete, source) {
    const men = athlete.gender !== 'W';
    let m = men ? 34 : 27;
    m += ((athlete.currentOverall ?? 34) - 34) * (men ? 0.4 : 0.32);
    m += ((athlete.workEthic ?? 60) - 60) * 0.2;
    m += ((athlete.injuryResistance ?? 60) - 60) * 0.08;
    if (tend(athlete, 'mileage')) m += 8;
    if (source === 'JUCO') m += men ? 18 : 14;
    else if (athlete.hometownState === 'INT') m += men ? 8 : 6;
    m += naturalLevel(athlete, 'hsmiles', 0, 4, -10, 10);
    return Math.round(Utils.clamp(m, men ? 25 : 20, men ? 75 : 62));
  }

  /*
   * AI mileage (Part 6): a coach's volume philosophy (tendencies) sets the
   * baseline; the calendar shapes the season — summer base, race-week
   * trims, and a genuine championship taper. Poor staffs (Update 6) miss
   * the taper: they keep the volume high straight into championships.
   */
  function aiMileage(gameState, coach, gender, peak) {
    const Coaching = window.XCD.engine.Coaching;
    let m = Coaching ? Coaching.preferredMileage(coach, gender) : 70;
    const week = gameState.week;
    if (week >= CAL.OFFSEASON_START) m = Math.round(m * 0.8);        // offseason maintenance
    // The season's one taper (Update 25): the Championship Taper cut.
    else if (peak && week === peak.taperWeek) m = Math.round(m * 0.58);
    else if (week <= CAL.SUMMER_WEEKS) m += 8;                       // summer volume block
    // Championship rounds: a race-week trim — the peak comes from the taper.
    else if (week >= CAL.CONFERENCE_WEEK) m = Math.round(m * 0.85);
    else if (racesThisWeek(gameState, coach)) m = Math.round(m * 0.85); // race-week trim
    return Utils.clamp(m, D.MILEAGE.MIN, D.MILEAGE.MAX);
  }

  // Resolve the weekly miles for one athlete.
  function mileageFor(gameState, school, gender, athlete, coach) {
    // Only a head-coach player sets mileage manually; an assistant's program
    // is run by its AI head coach, so it follows the AI mileage plan.
    if (school.id === gameState.playerSchoolId && gameState.controlsTraining()) {
      const t = gameState.training;
      const override = t.mileageOverrides && t.mileageOverrides[athlete.id];
      const m = override !== undefined ? override
        : (t.mileage && t.mileage[gender] !== undefined ? t.mileage[gender] : D.MILEAGE.DEFAULT[gender]);
      return Utils.clamp(Math.round(m), D.MILEAGE.MIN, D.MILEAGE.MAX);
    }
    const peak = school.peakPlan && school.peakPlan[gender] && school.peakPlan[gender].year === gameState.year
      ? school.peakPlan[gender] : null;
    let m = aiMileage(gameState, coach, gender, peak);
    // Individual volume (Version 15.16): a competent staff doesn't run the
    // whole squad at one number. Like the player's Ideal Mileage, it builds
    // each runner toward what their own body can absorb (durable runners up,
    // fragile ones down). Better staffs get closer; a low-mileage believer
    // only goes part of the way. Taper weeks and the championship rounds
    // keep the plan's own number.
    const week = gameState.week;
    const shaping = !(peak && week === peak.taperWeek) && !(week >= CAL.CONFERENCE_WEEK && week <= CAL.NATIONAL_WEEK);
    if (shaping) {
      const craft = coachCraft(coach);
      let smart = Utils.clamp((craft - 30) / 45, 0.15, 0.9);
      if (coach && coach.hasTendency && coach.hasTendency('low-mileage')) smart *= 0.4;
      let ideal = safeMileage(athlete) - 3;
      if (week >= CAL.OFFSEASON_START) ideal *= 0.8;
      m = Math.round(m + (ideal - m) * smart);
    }
    // Smart AI staffs protect fragile runners from crushing volume —
    // poor talent evaluators don't notice until it's too late.
    const safe = safeMileage(athlete);
    const buffer = coach && coach.talentEval >= 55 ? 4 : 16;
    if (m > safe + buffer) m = safe + buffer;
    // Competent staffs ramp volume instead of spiking it (Update 25) — most
    // visibly when bringing a runner back from injury. Poor staffs don't.
    if (coachCraft(coach) >= 50) m = Math.min(m, rampLimit(athlete));
    return Utils.clamp(m, D.MILEAGE.MIN, D.MILEAGE.MAX);
  }

  /*
   * The volume a runner's body can absorb (rebalanced — gendered capacity).
   * Men generally tolerate more weekly volume than women: a typical man
   * lives at 65-90 mpw, a durable one 90-110, an exceptional workhorse
   * 110-120; women run 50-75 / 75-95 / 95-105 on the same durability curve.
   * Gender only shifts the BASELINE and the absolute ceiling — the tolerance
   * itself is still driven by durability (the dominant factor), current
   * fitness, recovery state (fatigue), and injury history, so an elite,
   * durable woman comfortably out-absorbs a fragile man.
   */
  // Athlete Career tendencies (js/data/athletecareer.js) carried by a runner.
  function tend(athlete, key) {
    return !!(athlete && athlete.tendencies && athlete.tendencies.includes(key));
  }

  function safeMileage(athlete) {
    const men = athlete.gender !== 'W';
    const base = men ? 64 : 52;              // gendered baseline tolerance
    const cap = D.MILEAGE.SAFE_CAP ? D.MILEAGE.SAFE_CAP[men ? 'M' : 'W'] : (men ? 120 : 105);
    let safe = base + athlete.injuryResistance * (men ? 0.56 : 0.53);
    // A fit engine absorbs volume; an unfit one breaks under it.
    safe += ((athlete.fitness ?? 50) - 50) * 0.08;
    // Recovery state: a body deep in fatigue can't soak up big weeks.
    if (athlete.fatigue > 60) safe -= (athlete.fatigue - 60) * 0.15;
    // Injury history: recent layoffs and accumulated major injuries
    // permanently shave what the legs can handle.
    if ((athlete.recentInjuryWeeks || 0) > 0) safe -= 8;
    safe -= majorInjuryCount(athlete) * 3;
    // High-Mileage Runner tendency: the body absorbs 12% more.
    if (tend(athlete, 'mileage')) safe *= 1.12;
    return Math.round(Utils.clamp(safe, D.MILEAGE.MIN + 5, cap));
  }

  /*
   * Volume adaptation (high-mileage rework). A body adapts to the volume it
   * has built up to: miles the runner has carried for weeks (their chronic
   * load) AND that sit inside their durable limit are "adapted" miles. They
   * cost far less fatigue, add far less injury risk and blunt sharpness only
   * modestly — and above the high-volume line they pay a real development
   * dividend, now, at the taper, and over the next summer. Miles past the
   * chronic load (a ramp) or past the durable limit carry the full old cost,
   * so the payoff belongs to DURABLE runners built up patiently; fragile
   * runners still break down when pushed there. Women's high-volume line
   * sits lower, matching their lower volume ceiling.
   */
  const VOLUME = {
    FATIGUE_FROM: 62,   // volume fatigue starts here
    FATIGUE_RATE: 0.22, // per mile
    // Adaptation only discounts volume above a program's normal load (the
    // default mileage), so ordinary programs play exactly as before.
    ADAPT_FROM: { M: 75, W: 60 },
    ADAPT_RELIEF: 1.0,  // share of the fatigue an adapted mile sheds
    INJ_RELIEF: 0.7,    // share of the volume injury slope it sheds
    SHARP_RELIEF: 0.5,  // share of the sharpness blunting it sheds
    HIGH: { M: 80, W: 66 },     // where high-mileage dividends begin
    DEV_PER_MILE: 0.03,         // in-season development per adapted mile above HIGH
    PEAK_PER_MILE: 0.5, PEAK_MAX_FORM: 15,      // a bigger base, a bigger taper peak (form points)
    // The speed road: race-specific quality (intervals, speed, race
    // simulations) on FRESH, lower-volume legs keeps a squad sharp all
    // regular season — but without a base under it, the same work goes stale
    // by championship season. Full credit at QUALITY_FRESH below the
    // high-volume line, none by the line itself.
    QUALITY_PER_STIM: 4.2, QUALITY_MAX_FORM: 15, QUALITY_FRESH: 25,
    QUALITY_SHARP: 0.55,  // share of that quality credit that sharpens every week
    QUALITY_STALE_FROM: 1.5, QUALITY_STALE: 0.55, // extra staleness per week per unit of quality load above FROM
    SUMMER_FULL: 420, SUMMER_MAX: 0.3           // season base → summer development
  };

  const genderKey = (athlete) => (athlete && athlete.gender === 'W' ? 'W' : 'M');

  // Adapted miles: this week's volume the body has built up to and can absorb.
  function adaptedMiles(mileage, chronicMileage, athlete) {
    if (!athlete) return 0;
    return Math.max(0, Math.min(mileage, chronicMileage || mileage, safeMileage(athlete)));
  }

  // Adapted miles above the high-volume line (0 for everyone else).
  function highVolumeMiles(adapted, athlete) {
    return Math.max(0, adapted - VOLUME.HIGH[genderKey(athlete)]);
  }

  /*
   * Mileage meta: cheap per-athlete arithmetic layered onto the plan meta.
   *   fatigueAdd  — weekly fatigue from volume
   *   fitnessMult — scales the plan's fitness build
   *   injuryMult  — volume multiplier (durability applied at roll time)
   *   devMult     — long-term adaptation bonus/penalty
   *   sharpTarget — where race sharpness drifts at this volume
   *   taper       — true when cutting well below chronic load
   *   adapted / highVolume — see VOLUME above (0 without an athlete)
   */
  function mileageMeta(mileage, chronicMileage, athlete) {
    const v = mileage / 70;
    const chronic = chronicMileage || mileage;
    const taper = mileage <= chronic - 15;
    const adapted = adaptedMiles(mileage, chronic, athlete);
    const highVolume = highVolumeMiles(adapted, athlete);
    // Adapted miles above the program-normal load get the discounts below.
    const relief = athlete ? Math.max(0, adapted - VOLUME.ADAPT_FROM[genderKey(athlete)]) : 0;
    // Freshness from volume. (The old flat taper pop is gone: a real taper
    // now spends the season's one peak — see applyForm.) High volume still
    // leaves legs a little flat before the taper, adapted or not.
    const sharpTarget = Utils.clamp(133 - mileage * 0.85 + relief * 0.85 * VOLUME.SHARP_RELIEF, 20, 95);
    return {
      mileage,
      fatigueAdd: (mileage - VOLUME.FATIGUE_FROM) * VOLUME.FATIGUE_RATE -
        relief * VOLUME.FATIGUE_RATE * VOLUME.ADAPT_RELIEF - (taper ? 3 : 0),
      fitnessMult: 0.55 + v * 0.45,
      injuryMult: v <= 1 ? 0.55 + v * 0.45 : 1 + ((mileage - 70) - relief * VOLUME.INJ_RELIEF) / 95,
      devMult: 0.82 + v * 0.22 + highVolume * VOLUME.DEV_PER_MILE,
      sharpTarget,
      taper,
      adapted,
      highVolume
    };
  }

  /* ================================================================ *
   * Weekly plan analysis
   * ================================================================ */

  /*
   * Turn a 7-day plan into weekly effects. Returned meta:
   *   fatigue     — net weekly fatigue load (before recovery rate)
   *   fitness     — weekly fitness build
   *   injuryMult  — injury-risk multiplier
   *   devMult     — development multiplier (balanced plans peak)
   *   attrWeights — which core ratings this week develops
   *   hardDays, hasLong, quality — for the UI
   */
  // `raced`: this runner raced this week, so the race takes the race-day
  // slot (see withRaceDay).
  function planMetaFor(plan, override, raced) {
    if (override === 'rest') {
      return {
        fatigue: -16, fitness: 0, injuryMult: 0.2, devMult: 0.15,
        attrWeights: {}, hardDays: 0, hasLong: false, easyDays: 0,
        quality: { label: 'Resting', tone: 'warn' }, hillsDays: 0, speedDays: 0,
        tempoDays: 0, doubleDays: 0, racesimDays: 0, raceDays: 0, intensity: 0,
        baseStim: 0, sharpStim: 0, trackSharp: 0, staleStim: 0, counts: {}, qualityDays: 0, sessionDays: 0
      };
    }
    const loadMult = override === 'reduced' ? 0.55 : 1;

    const days = raced ? withRaceDay(plan) : normalizePlan(plan);
    let fatigue = 0;
    let injurySum = 0;
    let hardDays = 0;
    let easyDays = 0;
    let hillsDays = 0;
    let speedDays = 0;
    let racesimDays = 0;
    let tempoDays = 0;
    let doubleDays = 0;
    let raceDays = 0;
    let restDays = 0;
    let intensity = 0; // the week's quality load (load-spike tracking)
    // Season-form stimuli (Update 25, Stage 3): Base built, Sharpening
    // (split so the indoor track can amplify track sessions), staleness.
    let baseStim = 0, sharpStim = 0, trackSharp = 0, staleStim = 0;
    const counts = {};
    const attrWeights = {};

    days.forEach((key) => {
      const w = D.WORKOUTS[key];
      fatigue += w.fatigue;
      injurySum += w.injury;
      counts[key] = (counts[key] || 0) + 1;
      baseStim += w.base || 0;
      if (w.track) trackSharp += w.sharp || 0;
      else sharpStim += w.sharp || 0;
      staleStim += w.stale || 0;
      if (w.hard) { hardDays++; intensity += w.intensity ?? w.fatigue; }
      if (w.isRest) restDays++;
      if (key === 'easy') easyDays++;
      if (key === 'hills') hillsDays++;
      if (key === 'speed' || key === 'intervals') speedDays++;
      if (key === 'tempo') tempoDays++;
      if (key === 'double') doubleDays++;
      if (key === 'racesim') racesimDays++;
      if (key === 'race') raceDays++;
      for (const [attr, wt] of Object.entries(w.attrs)) {
        attrWeights[attr] = (attrWeights[attr] || 0) + wt;
      }
    });

    // Background load (Update 6 rebalance): merging the old fatigue-positive
    // Easy Run into the restorative one made every plan ~8 raw points lighter;
    // a flat weekly cost of simply being in training restores the previous
    // equilibrium so the injury/fatigue/race-time balance holds.
    fatigue += 8;

    // Back-to-back quality days pound the legs.
    let backToBack = 0;
    for (let i = 1; i < 7; i++) {
      // The long run the day after a race is the standard college weekend,
      // not two hard days in a row.
      if (days[i] === 'long' && days[i - 1] === 'race') continue;
      if (D.WORKOUTS[days[i]].hard && D.WORKOUTS[days[i - 1]].hard) backToBack++;
    }

    let injuryMult = (injurySum / 7) * (1 + backToBack * 0.18);
    // Easy runs are the recovery currency now (Update 6): a week with no easy
    // running and no rest day gives the body nothing to adapt with.
    const recoveryDays = easyDays + restDays;
    if (recoveryDays === 0) { injuryMult *= 1.25; fatigue += 4; } // no true recovery all week
    if (restDays > 0) injuryMult *= Math.max(0.6, 1 - restDays * 0.12); // rest keeps runners healthy
    // Multiple race simulations in one week is reckless — the body can only
    // absorb one full championship effort. A race is one of those efforts:
    // a simulation in a race week counts as the second.
    const raceEfforts = racesimDays + raceDays;
    if (raceEfforts >= 2) { injuryMult *= 1 + (raceEfforts - 1) * 0.35; fatigue += (raceEfforts - 1) * 5; }
    // Double Threshold overuse (Update 13, Phase 7): one double is a potent,
    // manageable stimulus; stacking two or more in a week sharply raises injury
    // risk and fatigue — it can't simply replace every tempo day.
    if (doubleDays >= 2) { injuryMult *= 1 + (doubleDays - 1) * 0.30; fatigue += (doubleDays - 1) * 4; }
    // Stacking limits (Update 25, Stage 3): threshold work stacks deeper
    // than intervals. Each session past a workout's weekly limit costs extra
    // injury risk and fatigue — and piles on staleness if it is sharp work.
    ['tempo', 'intervals', 'speed', 'hills', 'long'].forEach((key) => {
      const excess = (counts[key] || 0) - (D.WORKOUTS[key].stack || 7);
      if (excess <= 0) return;
      injuryMult *= 1 + excess * 0.22;
      fatigue += excess * 4;
      staleStim += excess * (D.WORKOUTS[key].stale || 0) * 0.5;
    });

    // Development quality: 2-3 hard days is the sweet spot; more is
    // overtraining, fewer is undertraining.
    let devMult;
    switch (hardDays) {
      case 0: devMult = 0.40; break;
      case 1: devMult = 0.75; break;
      case 2: devMult = 1.05; break;
      case 3: devMult = 1.15; break;
      case 4: devMult = 0.95; break;
      case 5: devMult = 0.78; break;
      default: devMult = 0.60;
    }
    const hasLong = days.includes('long');
    const hardVariety = new Set(days.filter((d) => D.WORKOUTS[d].hard)).size;
    const balanced = hardDays >= 2 && hardDays <= 3 && hasLong && easyDays >= 3;
    if (balanced) devMult += 0.12;               // the reward for a textbook week
    // Build-phase advice/eval fix (Update 13, Phase 7): "2-3 quality sessions
    // PLUS the long run" is a textbook week, not overtraining. The long run is
    // aerobic, not a fourth quality stressor — so a week of 3 quality days and
    // a long run (4 hard total including the long run) develops like an optimal
    // block rather than being penalized as "very heavy".
    const qualityPlusLong = hasLong && hardDays === 4 && easyDays >= 2;
    if (qualityPlusLong) devMult = Math.max(devMult, 1.15) + 0.10;
    // Aggressive block (Update 25, Stage 3): four quality sessions plus the
    // long run is a legitimate gamble, not plain overtraining — the biggest
    // development of any week, paid for in fatigue, injury risk, and (if the
    // quality is interval-heavy) staleness that can leave a squad cooked
    // by the championships.
    const qualityDays = hardDays - (hasLong ? 1 : 0);
    const aggressive = hasLong && qualityDays === 4 && easyDays + restDays >= 2;
    if (aggressive) devMult = 1.32;
    if (hardVariety >= 3) devMult += 0.05;       // varied stimulus
    if (hardDays >= 5) fatigue += 6;             // overtraining tax

    // Rest days (Update 3): one well-placed rest day sharpens without cost;
    // stacking them cuts weekly stimulus and slows long-term aerobic
    // development, threshold, and endurance gains.
    // Base build (Update 25): each session builds Base by its own weight —
    // threshold and long runs build it most, intervals and speed little.
    let fitnessBuild = 1.2 + baseStim;
    if (restDays >= 2) {
      const excess = restDays - 1;
      devMult *= Math.max(0.45, 1 - excess * 0.12);   // slowed development
      fitnessBuild *= Math.max(0.5, 1 - excess * 0.14); // reduced stimulus
    }

    // Workouts on the plan, the race not counted: the taper needs one, and a
    // cut week with only the race in it is still a recovery week for the peak.
    const sessionDays = qualityDays - raceDays;

    let quality;
    if (raceDays && hardDays === 3 && hasLong && sessionDays === 1 && easyDays + restDays >= 3) quality = { label: 'Textbook race week — one workout, the race, and the long run', tone: 'good' };
    else if (raceDays && qualityPlusLong) quality = { label: 'Heavy race week — two workouts on top of the race and the long run: more fatigue for no extra development', tone: 'warn' };
    else if (aggressive) quality = { label: 'Aggressive block — 4 quality sessions: big gains now; watch fatigue, injuries & staleness', tone: 'warn' };
    else if (hardDays >= 5) quality = { label: 'Overtraining — injuries & burnout likely', tone: 'bad' };
    else if (qualityPlusLong) quality = { label: 'Textbook build week — 3 quality sessions + a long run', tone: 'good' };
    else if (hardDays === 4) quality = { label: 'Very heavy — watch fatigue closely', tone: 'warn' };
    else if (restDays >= 3) quality = { label: 'Rest-heavy — fresh, but development stalls', tone: 'warn' };
    else if (balanced) quality = { label: `Balanced — optimal development${restDays ? ' (rest day included)' : ''}`, tone: 'good' };
    else if (hardDays >= 2) quality = { label: `Solid training week${restDays ? ' with rest' : ''}`, tone: 'good' };
    else if (hardDays === 1) quality = { label: 'Light — slow development', tone: 'warn' };
    else quality = { label: 'Recovery week — absorb the work, recharge body & mind', tone: 'good' };

    return {
      fatigue: fatigue * 0.42 * loadMult,
      fitness: fitnessBuild * loadMult,
      injuryMult: injuryMult * loadMult,
      devMult: devMult * loadMult,
      attrWeights,
      hardDays, hasLong, hillsDays, speedDays, tempoDays, doubleDays, racesimDays, raceDays, restDays, easyDays, quality,
      intensity: intensity * loadMult,
      baseStim: baseStim * loadMult, sharpStim: sharpStim * loadMult, trackSharp: trackSharp * loadMult,
      staleStim: staleStim * loadMult, counts, qualityDays, sessionDays,
      loadMult
    };
  }

  /* ================================================================ *
   * Training philosophy (Update 4, Part 2)
   * ================================================================ *
   * A coach's training philosophy shapes HOW a program develops.
   * Effectiveness scales with the coach's Training rating: a great trainer
   * executes the philosophy near its full potential, a poor one realizes
   * only a fraction of its bonuses. The scaling is centered so an average
   * (55) trainer runs the philosophy at ~85% strength. Every philosophy is a
   * balanced trade-off, so none is objectively best.
   */
  function philosophyEffect(coach) {
    const def = D.trainingPhilosophy(coach ? coach.trainingPhilosophy : 'balanced');
    // Execution strength 0.55 (weak trainer) → ~1.05 (elite trainer).
    const training = coach ? (coach.training ?? 55) : 55;
    const strength = Utils.clamp(0.55 + training / 130, 0.55, 1.1);
    const e = def.effects || {};
    // Scale each multiplier's DISTANCE from 1.0 by execution strength, so a
    // weak trainer barely realizes the philosophy and an elite one fully does.
    const scaleMult = (m) => 1 + ((m ?? 1) - 1) * strength;
    const attrMult = {};
    Object.entries(e.attrMult || {}).forEach(([k, v]) => { attrMult[k] = scaleMult(v); });
    return {
      key: def.key,
      attrMult,
      devMult: scaleMult(e.devMult),
      fatigueMult: scaleMult(e.fatigueMult),
      injuryMult: scaleMult(e.injuryMult),
      // Season form: how fast Base and Sharpening build, how fast hard work
      // goes stale, how big the taper peak is, how fast hill strength builds.
      baseMult: scaleMult(e.baseMult),
      sharpMult: scaleMult(e.sharpMult),
      staleMult: scaleMult(e.staleMult),
      peakMult: scaleMult(e.peakMult),
      hillMult: scaleMult(e.hillMult),
      durability: (e.durability || 1),
      strength
    };
  }

  /*
   * Signature fatigue relief (Update 13, Phase 7). Every training philosophy
   * inflicts a little less fatigue on the work it is BUILT around — Norwegian
   * staffs handle double-threshold and tempo sessions more efficiently, high-
   * mileage programs tolerate big weeks better, speed staffs recover from
   * intervals faster, and so on. Returns a multiplier (≤1) applied to the
   * week's positive fatigue, so each philosophy has a genuine comfort zone.
   */
  function philoFatigueRelief(philoKey, planMeta, mileage, athlete) {
    let relief = 0; // fraction of positive weekly fatigue to shave off
    switch (philoKey) {
      case 'norwegian':
        relief = (planMeta.doubleDays || 0) * 0.07 + (planMeta.tempoDays || 0) * 0.03;
        break;
      case 'speed':
        relief = (planMeta.speedDays || 0) * 0.045; // speed + intervals
        break;
      case 'high-mileage': {
        // A big week starts lower for women (their volume range sits lower).
        const line = athlete && athlete.gender === 'W' ? 68 : 82;
        relief = mileage >= line ? Math.min(0.16, 0.06 + (mileage - line) / 220) : 0;
        break;
      }
      case 'strength-endurance':
        relief = (planMeta.hillsDays || 0) * 0.055 + (planMeta.hasLong ? 0.03 : 0);
        break;
      case 'polarized':
        relief = (planMeta.easyDays || 0) >= 4 ? 0.05 : 0.02;
        break;
      case 'balanced':
        relief = 0.025; // a little comfort everywhere, a signature nowhere
        break;
      default:
        relief = 0;
    }
    return Utils.clamp(1 - relief, 0.72, 1);
  }

  /*
   * Signature staleness. Polarized training only works when the easy days
   * are truly easy: with five or more easy/rest days in the week (two hard
   * sessions) the quality stays fresh; with four it goes stale a touch
   * faster than normal; cram more quality in and it goes flat faster than
   * for anyone else. Returns a multiplier on the week's staleness build.
   */
  function philoStaleRelief(philoKey, planMeta) {
    if (philoKey !== 'polarized') return 1;
    const easy = (planMeta.easyDays || 0) + (planMeta.restDays || 0);
    return easy >= 5 ? 0.9 : easy >= 4 ? 1.05 : 1.25;
  }

  // Apply a philosophy's attribute emphasis to a plan's dev weights.
  function applyPhilosophyWeights(attrWeights, philo) {
    if (!philo || !philo.attrMult) return attrWeights;
    const w = { ...attrWeights };
    Object.entries(philo.attrMult).forEach(([k, mult]) => {
      if (w[k] !== undefined) w[k] *= mult;
      else if (mult > 1) w[k] = (mult - 1) * 1.5; // introduce a small bias even if the plan omits it
    });
    return w;
  }

  /* ================================================================ *
   * Development
   * ================================================================ */

  /*
   * THE DEVELOPMENT CORE (Progression Realism). Every athlete in the world —
   * the player's and the CPU's — grows by the same rules, in season and over
   * the summer alike. What slows a runner down is years of training, not age:
   *
   *   1. TRAINING AGE. Years of serious training, built week by week from
   *      healthy miles (65 a week for men, 55 for women, is one full week)
   *      and seeded from high-school mileage. A low-mileage high schooler
   *      arrives raw, with a lot of untapped response.
   *   2. EACH RATING HAS ITS OWN PACE (attrRate). VO2max responds fast and
   *      levels off after two or three serious years; threshold and economy
   *      improve slowly but keep climbing; stamina follows the volume the
   *      runner carries; speed is mostly natural. Young runners gain through
   *      VO2max, upperclassmen through threshold, economy and stamina, so
   *      seniors and fifth-years still improve. A rating grows at its full
   *      pace until it is within a few points of its cap, so most runners are
   *      still improving when they graduate; only a runner with little
   *      training behind them and a huge gap surges (rawBoost).
   *   3. TRAINING RESPONSE (hidden, learned by the coach over time). Runners
   *      respond differently to the same training: some to volume, some to
   *      intensity. The athlete's development profile now sets this response
   *      instead of scripting the career, so a late bloomer is a volume
   *      responder (often still maturing) who needs mileage and patience.
   *   4. YEAR QUALITY. Each summer rolls how well the coming year goes,
   *      shifted by last year's continuity — weeks healthy, steady mileage,
   *      weeks spent overtrained, morale, grades — and linked to the year
   *      before. A first year at a school or under a new coach is slower.
   *   5. PROGRAM and TRAINING QUALITY. The coach's development rating, the
   *      facilities, and how well the weekly plan is built and executed.
   *
   * Setbacks (regression) are banked, not erased: injuries, overtraining,
   * underfueling and a summer out of shape take ratings into a deficit that
   * comes back faster than it was built once the cause is fixed (see the
   * deficit bank below). Permanent loss is rare: repeated major injuries.
   */
  const PROG = {
    TA_REF: { M: 65, W: 55 },   // miles a week that count as one full training week
    TA_WEEK_MAX: 1.5,           // a huge week still counts as at most 1.5 weeks
    // Calibrated by simulating whole worlds (tests/test-progression-realism.js):
    // a typical runner gains about +3 as a freshman, +4 as a sophomore and
    // junior, +2-3 as a senior and +2 in a fifth year — roughly 15-18 overall
    // (75-90 seconds over 8K) across a healthy career.
    DRIVE_SCALE: 0.5,           // calibration dial on growth, season and summer
    SUMMER_POINTS: 14,          // summer rating points per unit of growth drive
    ROOM_FULL: 4,               // a rating grows at full pace until it is this close to its cap
    GATE: 2,                    // growth fades out over this many overall under the ceiling
    ROOM_SLACK: 5,              // pace is measured against the rating cap plus this (the cap itself still holds)
    RAW_ROOM: 30,               // room past which an untrained runner surges (rawBoost)
    IN_SEASON: 0.4,             // share of meet-season (weeks 4-15) growth that lands as ratings
    OFF_SEASON: 2.1,            // summer block and spring track-prep weeks build more
    ADAPT_RELEASE: 0.35,        // weekly share of pending adaptation that lands (about 3 weeks' lag)
    TRANSITION: { freshman: 0.58, transfer: 0.85, newCoach: 0.9, incomingSummer: 0.6 },
    SETBACK_YEAR_CAP: 3         // most overall non-injury setbacks can take in one year
  };
  const DEV_ATTRS = ['vo2Max', 'lactateThreshold', 'runningEconomy', 'stamina', 'speed'];

  // Training response by hidden profile. vol / int: response to volume and to
  // intensity. vo2Tau: training years until VO2max response has mostly faded
  // (early responders cash in big and fast and level off; late ones keep
  // finding it). vo2Amp: how big that early VO2max response is.
  // mature: a late maturer's body is still filling out in years one and two.
  const RESPONSE = {
    normal: { vol: 1.00, int: 1.00, vo2Amp: 1.25, vo2Tau: 2.6, mature: 1.00 },
    early:  { vol: 0.95, int: 1.40, vo2Amp: 3.00, vo2Tau: 1.5, mature: 1.00 },
    late:   { vol: 1.35, int: 0.90, vo2Amp: 0.90, vo2Tau: 4.0, mature: 0.55 },
    bust:   { vol: 0.70, int: 0.70, vo2Amp: 1.00, vo2Tau: 2.6, mature: 1.00 },
    legend: { vol: 1.40, int: 1.40, vo2Amp: 1.60, vo2Tau: 3.0, mature: 1.00 }
  };
  function responseOf(athlete) {
    return RESPONSE[athlete.devProfile] || RESPONSE.normal;
  }

  // Years of serious training. Seeded the first time the engine sees the
  // runner: about two high-school years scaled by their high-school volume,
  // plus a year for every year already on campus.
  function trainingAgeOf(athlete) {
    if (athlete.trainingAge == null) {
      const g = athlete.gender === 'W' ? 'W' : 'M';
      const hs = highSchoolMileage(athlete, athlete.source);
      const hsYears = 2.0 * Utils.clamp(hs / PROG.TA_REF[g], 0.35, 1.3);
      athlete.trainingAge = Math.round((hsYears + Math.max(0, (athlete.yearsOnCampus || 1) - 1) * 0.95) * 100) / 100;
    }
    return athlete.trainingAge;
  }

  // One week of training banked into training age (healthy weeks only).
  function addTrainingWeek(athlete, mileage) {
    const ref = PROG.TA_REF[athlete.gender === 'W' ? 'W' : 'M'];
    const wk = Utils.clamp(mileage / ref, 0.2, PROG.TA_WEEK_MAX) / CAL.WEEKS_PER_YEAR;
    athlete.trainingAge = Math.round((trainingAgeOf(athlete) + wk) * 1000) / 1000;
  }

  // How much of the volume stimulus the body can use: the miles it has been
  // carrying lately (a freshman on high-school mileage gets less from it).
  function volumeFit(athlete) {
    const ref = PROG.TA_REF[athlete.gender === 'W' ? 'W' : 'M'];
    return Utils.clamp(Math.sqrt((athlete.chronicMileage || ref * 0.8) / ref), 0.7, 1.25);
  }

  // Yearly pace of each rating (share of its open room taken per unit drive).
  function attrRate(key, ta, r, vf) {
    switch (key) {
      case 'vo2Max': return (0.20 + r.vo2Amp * Math.exp(-ta / r.vo2Tau)) * (r.vol + r.int) / 2;
      case 'lactateThreshold': return 0.50 * r.vol * vf;
      case 'stamina': return 0.55 * r.vol * vf;
      case 'runningEconomy': return (0.40 + 0.03 * Math.min(ta, 8)) * (r.vol + r.int) / 2;
      case 'speed': return 0.22 * r.int;
      default: return 0.3;
    }
  }
  function roomTerm(room) {
    return room <= 0 ? 0 : Math.min(1.3, room / PROG.ROOM_FULL);
  }
  /*
   * Raw talent (Progression Realism). A huge gap only speeds growth when the
   * runner has little training behind them: a gifted kid off low high-school
   * mileage has a lot of untapped response and surges (up to 3x on a rating
   * with a huge gap), while an equally gifted runner who has already done the
   * work does not. The surge fades as training age builds.
   */
  function rawBoost(room, ta) {
    const untrained = Utils.clamp((3 - ta) / 2, 0, 1);
    if (!untrained || room <= PROG.RAW_ROOM) return 1;
    return 1 + Utils.clamp((room - PROG.RAW_ROOM) / 20, 0, 2) * untrained;
  }
  // A rating's healthy level: banked setback points count as already built.
  function healthyRating(athlete, key) {
    const d = athlete.injuryDeficit;
    return (athlete[key] || 0) + (d && d[key] ? d[key] : 0);
  }

  /*
   * Growth drive: the weighted sum of every rating's pace on its own room,
   * gated so growth fades out over the last points under the open ceiling.
   * ~0.7-0.9 for a typical freshman with real room, less once VO2max has
   * levelled off, near zero at the ceiling.
   */
  function growthDrive(athlete, cap, gap) {
    const ta = trainingAgeOf(athlete), r = responseOf(athlete), vf = volumeFit(athlete);
    let s = 0;
    for (let i = 0; i < DEV_ATTRS.length; i++) {
      const k = DEV_ATTRS[i];
      const room = cap + PROG.ROOM_SLACK - healthyRating(athlete, k);
      s += OVR_WEIGHTS[k] * attrRate(k, ta, r, vf) * roomTerm(room) * rawBoost(room, ta);
    }
    s /= 0.92;
    const gate = Utils.clamp((gap + 1) / PROG.GATE, 0, 1);
    return s * gate * PROG.DRIVE_SCALE;
  }

  // Where each point of growth lands: the plan's emphasis times that
  // rating's own pace and room (so VO2max takes most of a raw runner's
  // gains and threshold/economy most of a veteran's).
  function attrLandingWeights(athlete, weights, cap) {
    const ta = trainingAgeOf(athlete), r = responseOf(athlete), vf = volumeFit(athlete);
    const out = {};
    Object.keys(weights).forEach((k) => {
      const pace = DEV_ATTRS.includes(k)
        ? attrRate(k, ta, r, vf) * Math.max(0.05, roomTerm(cap + PROG.ROOM_SLACK - healthyRating(athlete, k))) *
          rawBoost(cap + PROG.ROOM_SLACK - healthyRating(athlete, k), ta)
        : 0.5;
      out[k] = (weights[k] || 0) * pace;
    });
    return out;
  }

  // A late maturer's body is still filling out in its first two years.
  function maturityMult(athlete) {
    return (athlete.yearsOnCampus || 1) <= 2 ? responseOf(athlete).mature : 1;
  }

  // The first year somewhere new develops more slowly: a freshman's jump
  // to college mileage, distance and life; a transfer's new program; a new
  // head coach's system.
  function transitionMult(gameState, athlete) {
    if ((athlete.yearsOnCampus || 1) <= 1) return PROG.TRANSITION.freshman;
    if (gameState && athlete.transferGraceYear === gameState.year) return PROG.TRANSITION.transfer;
    if (gameState && athlete.newCoachYear === gameState.year) return PROG.TRANSITION.newCoach;
    return 1;
  }

  // Everything about this athlete's year (not their week): maturity, year
  // quality and the transition. Feeds the season and the summer alike.
  function yearMult(gameState, athlete) {
    return maturityMult(athlete) * (athlete.yearQ ?? 1) * transitionMult(gameState, athlete);
  }

  // Kept for callers of the old development-curve API: the share of the
  // year's growth pace the profile sets (now maturity only).
  function devProfileMult(athlete) {
    return maturityMult(athlete);
  }

  // Where the athlete's development started: their overall the first time
  // the engine sees them. Never moves after that.
  function devBaseOf(athlete) {
    if (athlete.devBase == null) athlete.devBase = athlete.currentOverall;
    return athlete.devBase;
  }

  // The ceiling open to the athlete this year. Nothing is scripted shut any
  // more: the whole effective ceiling is open, and how fast it is reached is
  // up to training age, response, the program and the year.
  function openCeiling(athlete, ceil) {
    return ceil;
  }

  /*
   * Year quality (Progression Realism). Rolled every summer for the coming
   * year, from how the year just finished went: weeks healthy (the biggest
   * factor), steady mileage (no sudden jumps), weeks spent overtrained,
   * morale and grades, plus luck — and linked to last year's roll, so good
   * and bad years run in loose streaks. Returns the cause that moved it most.
   */
  const YEAR_Q = { MIN: 0.4, MAX: 1.6, NOISE: 0.3, LINK: 0.25 };
  function rollYearQuality(athlete, rng) {
    const wk = athlete.yrWeeks || 0;
    const healthShare = wk >= 4 ? (athlete.yrHealthy || 0) / wk : 0.92;
    const parts = [
      ['health', (healthShare - 0.88) * 0.8],
      ['spikes', -Math.min(0.15, Math.max(0, (athlete.yrSpikes || 0) - 1) * 0.04)], // one jump a year is free
      ['overtrained', -Math.min(0.2, (athlete.yrOver || 0) * 0.025)],
      ['morale', ((athlete.morale ?? 70) - 65) / 350],
      ['grades', (athlete.academics ?? 70) < 45 ? -0.06 : 0]
    ];
    const prev = athlete.yearQ ?? 1;
    const noise = rng.gaussian(0, YEAR_Q.NOISE);
    let shift = YEAR_Q.LINK * (prev - 1) + noise;
    parts.forEach((p) => { shift += p[1]; });
    athlete.yearQ = Math.round(Utils.clamp(1 + shift, YEAR_Q.MIN, YEAR_Q.MAX) * 1000) / 1000;
    let why = null;
    const big = parts.slice().sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
    if (Math.abs(big[1]) >= 0.05 && Math.sign(big[1]) === Math.sign(athlete.yearQ - 1)) why = big[0];
    else if (Math.abs(noise) >= 0.15) why = noise > 0 ? 'clicking' : 'flat';
    athlete.yearQWhy = why;
    return athlete.yearQ;
  }

  /*
   * The deficit bank (regression). Every temporary loss — an injury layoff,
   * overtraining, underfueling, a summer out of shape — moves rating points
   * into athlete.injuryDeficit, tagged with its cause. They come back much
   * faster than they were first built (weeklyComeback), but only once the
   * cause is fixed: an underfueled or overtrained runner rebuilds nothing.
   * Non-injury setbacks take at most SETBACK_YEAR_CAP overall in a year.
   */
  function bankSetback(athlete, points, cause, keys) {
    const d = athlete.injuryDeficit || (athlete.injuryDeficit = {});
    const ks = keys || ['vo2Max', 'stamina', 'lactateThreshold', 'runningEconomy'];
    let taken = 0;
    for (let i = 0; i < points; i++) {
      if (cause !== 'injury') {
        if ((athlete.yrSetback || 0) >= PROG.SETBACK_YEAR_CAP) break;
      }
      if (injuryDeficitOverall(athlete) >= MAX_INJURY_DEFICIT) break;
      const k = ks[i % ks.length];
      if ((athlete[k] || 0) <= 15) continue;
      athlete[k] -= 1;
      d[k] = (d[k] || 0) + 1;
      taken++;
      if (cause !== 'injury') athlete.yrSetback = Math.round(((athlete.yrSetback || 0) + (OVR_WEIGHTS[k] || 0)) * 100) / 100;
    }
    if (!Object.keys(d).length) athlete.injuryDeficit = null;
    if (taken) athlete.setbackCause = cause;
    return taken;
  }

  // Is the cause of a banked setback still there? (No comeback until fixed.)
  function setbackBlocked(athlete) {
    return (athlete.lowEnergyWeeks || 0) > 0 || (athlete.overreachWeeks || 0) >= OVERREACH.WEEKS;
  }

  /*
   * Overtraining (sustained overreaching): weeks on end deep in fatigue stop
   * building the runner and start taking them apart, a rating point at a
   * time, until the load comes down.
   */
  const OVERREACH = { FATIGUE: 80, CLEAR: 62, WEEKS: 3 };

  /*
   * Underfueling (low energy availability / RED-S): high volume on a body
   * that isn't eating enough for it. Risk builds with miles near or past the
   * durable limit and fatigue that won't clear; it is more common in women
   * distance runners, and a strong sports-nutrition setup (part of the
   * training center) cuts it. While underfueled a runner barely develops,
   * slowly loses fitness, and is far more prone to bone injuries. Cutting the
   * volume ends it sooner.
   */
  const LOW_ENERGY = { BASE: 0.012, WEEKS: [4, 8], DEV: 0.35, INJURY: 1.6, WOMEN: 2.2 };
  function lowEnergyRisk(athlete, school, mileage) {
    const safe = safeMileage(athlete);
    let load = Utils.clamp((mileage - safe * 0.85) / 20, 0, 1.5);
    if (athlete.fatigue > 70) load += 0.5;
    if (load <= 0) return 0;
    const fac = Utils.clamp(1.3 - ((school.facilities && school.facilities.trainingCenter) ?? 50) / 170, 0.6, 1.2);
    return LOW_ENERGY.BASE * load * fac * (athlete.gender === 'W' ? LOW_ENERGY.WOMEN : 1);
  }

  /*
   * The development core in player-facing terms (player card): how much room
   * the athlete has to grow right now, how much more their curve unlocks
   * later, and the ceiling their current program will realize.
   */
  function growthOutlook(gameState, athlete) {
    const school = gameState.getSchool && gameState.getSchool(athlete.schoolId);
    if (!school) return null;
    const coach = gameState.getCoach ? gameState.getCoach(school.coachId) : null;
    const ceil = effectiveCeiling(athlete, devEnvQuality(athlete, coach, school));
    const ovr = athlete.currentOverall;
    return {
      ceiling: Math.round(ceil),                         // the most this program will realize
      roomNow: Math.max(0, Math.round(ceil - ovr)),      // headroom left
      locked: 0,                                         // nothing is scripted shut any more
      unlockYear: null,
      foundation: ovr < FOUNDATION_OVR,                  // the below-75 boost applies
      trainingAge: Math.round(trainingAgeOf(athlete) * 10) / 10
    };
  }

  /*
   * Training response as the coach comes to know it (player card). Hidden
   * until the runner has trained under the player's program for a while —
   * the coach learns how each athlete responds by watching them train.
   */
  const RESPONSE_REVEAL_WEEKS = 8;
  function responseRead(gameState, athlete) {
    const own = athlete.isPlayerAthlete ||
      (gameState && athlete.schoolId === gameState.playerSchoolId && (athlete.respSeen || 0) >= RESPONSE_REVEAL_WEEKS);
    if (!own) {
      const mine = gameState && athlete.schoolId === gameState.playerSchoolId;
      return {
        known: false, icon: '❔', label: 'Unknown',
        desc: mine
          ? `You will learn how this runner responds to training after about ${RESPONSE_REVEAL_WEEKS} weeks with your program (${athlete.respSeen || 0} so far).`
          : 'How a runner responds to training is only learned by coaching them.'
      };
    }
    return Object.assign({ known: true }, D.growthCurve(athlete.devProfile));
  }

  /*
   * Natural-aptitude weighting (Update 21). A runner develops fastest along
   * the lines of their natural gift: a speed-based athlete sharpens speed and
   * economy quicker, while an aerobic engine adds VO₂, threshold, and stamina
   * quicker. We read the lean from their current ratings and nudge the plan's
   * development weights toward it — a modest bias, so training focus still
   * matters most, but two runners on the same plan grow differently.
   *
   * Lactate threshold is also deliberately SLOWED here: in reality a big
   * threshold engine is one of the last adaptations to arrive, so it lags
   * early and fills in over a career (applyDevelopment re-rolls past capped
   * ratings, so a slow attribute still reaches its ceiling eventually).
   */
  function biasWeightsForAthlete(weights, athlete) {
    const w = { ...weights };
    const aero = ((athlete.vo2Max || 55) + (athlete.lactateThreshold || 55) + (athlete.stamina || 55)) / 3;
    const spd = ((athlete.speed || 55) + (athlete.runningEconomy || 55)) / 2;
    const lean = Utils.clamp((spd - aero) / 30, -1, 1); // + = speed type, − = aerobic type
    const speedBias = 1 + Math.max(0, lean) * 0.6;
    const aeroBias = 1 + Math.max(0, -lean) * 0.6;
    if (w.speed) w.speed *= speedBias;
    if (w.runningEconomy) w.runningEconomy *= speedBias;
    if (w.vo2Max) w.vo2Max *= aeroBias;
    if (w.stamina) w.stamina *= aeroBias;
    // Threshold is a slow-arriving adaptation — develop it at ~half rate.
    if (w.lactateThreshold) w.lactateThreshold *= 0.5;
    // Athlete Career tendencies: Aerobic Monsters build the engine faster,
    // Speed-Based runners the foot speed.
    if (tend(athlete, 'aerobic')) {
      if (w.vo2Max) w.vo2Max *= 1.2;
      if (w.stamina) w.stamina *= 1.2;
    }
    if (tend(athlete, 'speed') && w.speed) w.speed *= 1.2;
    return w;
  }

  /*
   * Weekly development points for one athlete. A point converts into +1 on
   * a plan-weighted attribute via the fractional devProgress accumulator.
   */
  /*
   * Development ENVIRONMENT quality (0..1). How much of an athlete's true
   * potential they actually realize is diversified by their surroundings:
   * the coach's development rating and how well training is executed dominate,
   * with facilities and the athlete's own makeup contributing. A 45-rated coach
   * running sloppy, phase-mismatched training leaves real ability on the table;
   * a master developer executing textbook, well-periodized training unlocks it.
   * `devExecAvg` is the athlete's rolling training-execution quality (updated
   * weekly in processAthlete) so the ceiling reflects a career of coaching, not
   * a single week.
   */
  function devEnvQuality(athlete, coach, school) {
    const coachSkill = coach ? (coach.training ?? coach.development ?? 55) : 50;
    const execAvg = athlete.devExecAvg ?? 1.0;
    const coachQ = Utils.clamp((coachSkill - 35) / 55, 0, 1);   // 35→0 … 90→1
    const execQ = Utils.clamp((execAvg - 0.72) / 0.5, 0, 1);    // sloppy→0 … textbook→1
    const facQ = Utils.clamp(((school.facilities.trainingCenter ?? 50) - 35) / 55, 0, 1);
    const makeupQ = Utils.clamp(((athlete.workEthic ?? 60) - 55) / 40, 0, 1);
    return coachQ * 0.40 + execQ * 0.30 + facQ * 0.15 + makeupQ * 0.15;
  }

  /*
   * The overall an athlete will actually PLATEAU at, given their environment —
   * a fraction of their true potential. Poor environments realize ~84%; an
   * excellent one realizes 100%. Only a near-perfect environment on a near-max
   * potential nudges past it toward 99, so a genuine 99-overall runner requires
   * everything to line up and is extraordinarily rare.
   */
  function effectiveCeiling(athlete, env) {
    const pot = athlete.potential;
    // A well-run program realizes ~95%+ of an athlete's potential; a poor one
    // plateaus them meaningfully short (~86-88%). The slope keeps the top near
    // full attainment (so elite depth and championship calibration hold) while
    // the bottom falls away — a genuinely diversified spread.
    let ceil = pot * (0.86 + 0.15 * env);
    if (env >= 0.88 && pot >= 96) ceil += (env - 0.88) * (pot - 95) * 3.4; // perfect-storm overshoot toward 99
    return Utils.clamp(ceil, 20, 99);
  }

  /*
   * Foundation boost (Development Rework, rule 1). The basics come quickly:
   * below 75 overall every athlete grows faster — up to +40% at 50 overall and
   * under, tapering to nothing at 75. Because growth is still driven by
   * headroom, the boost does the most for the athletes with the most room
   * (low overall, high potential) and next to nothing for a runner already at
   * a low ceiling. From 75 up, development runs at the ordinary rate.
   */
  const FOUNDATION_OVR = 75;
  function foundationBoost(overall) {
    return 1 + 0.40 * Utils.clamp((FOUNDATION_OVR - overall) / 25, 0, 1);
  }

  function devPoints(athlete, coach, school, planMeta, rng, gameState) {
    const coachSkill = coach ? (coach.training ?? coach.development ?? 55) : 50;
    // Environment quality sets the athlete's EFFECTIVE ceiling — how much of
    // their potential the program actually unlocks (diversified attainment).
    const env = devEnvQuality(athlete, coach, school);
    const ceil = effectiveCeiling(athlete, env);
    const open = openCeiling(athlete, ceil);
    // Kept to one decimal: these ride along in every save for every athlete.
    athlete._devCeiling = Math.round(ceil * 10) / 10; // consumed by applyDevelopment (elite polish)
    athlete._devOpen = Math.round(open * 10) / 10;    // consumed by applyDevelopment's cap + portal stagnation
    // Headroom (rule 1) is measured to the ceiling the development curve has
    // opened this year. Development slows to a crawl near it. Banked injury
    // losses come back separately, so the gap is measured from the runner's
    // healthy level (no double-speed rebuild past the ceiling).
    const healthyOvr = athlete.currentOverall + injuryDeficitOverall(athlete);
    const gap = open - healthyOvr;
    // Growth drive (Progression Realism): every rating's own pace — set by
    // training age and the runner's training response — on its own room.
    const gapFactor = growthDrive(athlete, devRatingCap(open), gap) * foundationBoost(healthyOvr);
    // Perfect-storm finishing kick: only a near-max potential unlocked by a
    // near-perfect program (effective ceiling ~98-99) gets a boost on the final,
    // otherwise glacial climb — enough that a genuine 99 overall is reachable
    // within a career. It requires everything to align (elite potential + elite
    // coach + textbook execution + top facilities + elite makeup), so a 99 is
    // extraordinarily rare. Ordinary athletes (ceiling < 97) never see it.
    const eliteFinish = ceil >= 97 ? 1 + (ceil - 97) * 0.9 : 1;
    // Coach development quality also drives the SPEED of progression: an average
    // coach (~55) is neutral, an elite developer accelerates growth, a poor one
    // (~25) is a real drag — compounding with the lower ceiling above so a weak
    // program develops athletes both slower AND less far.
    // Compressed spread (Update 21): the environment still clearly rewards a
    // strong program, but not by a runaway multiple — a perfect setup grows an
    // athlete ~1.7× as fast as a bare-bones one, not 3×+, so ordinary programs
    // still develop real runners.
    const coachFactor = 0.82 + coachSkill / 300;
    // Facilities matter: training center + sports science drive development.
    const facFactor = 0.85 + school.facilities.trainingCenter / 430;
    const makeupFactor = 0.85 + (athlete.workEthic || 60) / 475;
    const moraleFactor = 0.75 + athlete.morale / 280;
    const fatiguePenalty = athlete.fatigue > 75 ? 0.50 : athlete.fatigue > 55 ? 0.85 : 1.0;
    const academicStress = athlete.academics < 45 ? 0.85 : 1.0;
    const noise = 0.75 + rng.next() * 0.5;

    // Altitude training (Realism Update): programs at elevation build bigger
    // aerobic engines over a career — a small, compounding fitness edge — but
    // incoming athletes pay a real adaptation cost their first season on
    // campus before the thin-air gains kick in. Low-altitude programs see none
    // of this. (Race day adds a separate live-high / race-low advantage.)
    const alt = (school.weather && school.weather.altitude) || 'Low';
    let altitudeFactor = 1.0;
    if (alt === 'High' || alt === 'Medium') {
      const firstYear = (athlete.yearsOnCampus || 1) <= 1;
      if (firstYear) altitudeFactor = 0.95;                       // hard to adapt at first
      else altitudeFactor = alt === 'High' ? 1.07 : 1.035;         // then the engine grows
    }

    // DEV_RATE (Update 21) and PROG.DRIVE_SCALE together set how fast overall
    // climbs; the year (maturity, year quality, transition) shapes the career.
    return DEV_RATE * 3.4 * planMeta.devMult * gapFactor * eliteFinish * coachFactor * facFactor * makeupFactor *
      moraleFactor * fatiguePenalty * academicStress * altitudeFactor *
      yearMult(gameState, athlete) * careerInjuryDevMult(athlete) * noise;
  }

  // The highest any developed rating may climb: the open ceiling plus a small
  // headroom so the weighted overall can actually reach it. One cap for the
  // season and the summer alike.
  function devRatingCap(openCeil) {
    return Utils.clamp(Math.round(openCeil) + 4, 20, 99);
  }

  // Spend accumulated development on attributes weighted by the plan.
  // Injury Resistance is essentially innate — it only inches up (rarely) for an
  // athlete who has already maxed everything else at a truly elite program,
  // which is the last piece needed to reach a 99 overall.
  function applyDevelopment(athlete, attrWeights, rng) {
    const keys = Object.keys(attrWeights);
    if (!keys.length) return;
    // Individual ratings can climb toward 99, but only as far as the athlete's
    // environment-driven effective ceiling allows (plus a small headroom so the
    // weighted overall can actually reach that ceiling). A 99 overall therefore
    // needs a near-max effective ceiling — i.e. a near-max potential unlocked by
    // a near-perfect program — making it extraordinarily rare.
    const ceil = athlete._devCeiling ?? athlete.potential;
    const cap = devRatingCap(athlete._devOpen ?? ceil);
    // Each rating's own pace and room decide where the points land
    // (Progression Realism): VO2max first for a raw runner, threshold and
    // economy for a veteran, never a rating that is already full.
    attrWeights = attrLandingWeights(athlete, attrWeights, cap);
    while (athlete.devProgress >= 1) {
      athlete.devProgress -= 1;
      // Prefer an uncapped rating so no development point is wasted — this lets
      // deliberately slow attributes (e.g. lactate threshold) lag early yet
      // still fill in over a career once the faster ratings top out.
      const open = keys.filter((k) => athlete[k] < cap);
      const key = open.length
        ? rng.weightedChoice(open, (k) => attrWeights[k] || 0.0001)
        : rng.weightedChoice(keys, (k) => attrWeights[k] || 0.0001);
      if (athlete[key] < cap) athlete[key] += 1;
      // Final polish toward 99: once an elite athlete at an elite program has
      // driven their developed ratings to the top, the innate Injury Resistance
      // very occasionally inches up too — the only path to a true 99 overall.
      else if (ceil >= 97 && (athlete.injuryResistance ?? 55) < cap && rng.next() < 0.12) {
        athlete.injuryResistance = Math.min(99, (athlete.injuryResistance ?? 55) + 1);
      }
    }
  }

  // Mileage-adjusted development weights: volume drives aerobic
  // adaptation; low mileage sharpens the fast stuff (Part 6).
  function mileageAttrWeights(attrWeights, mileage) {
    if (mileage >= 85) {
      const boost = (mileage - 70) / 50; // 0.3 at 85, 1.0 at 120
      const w = { ...attrWeights };
      w.stamina = (w.stamina || 0) + 2.2 * boost;
      w.lactateThreshold = (w.lactateThreshold || 0) + 1.5 * boost;
      w.vo2Max = (w.vo2Max || 0) + 0.8 * boost;
      if (w.speed) w.speed *= Utils.clamp(1.25 - boost * 0.75, 0.4, 1); // volume blunts speed work
      return w;
    }
    if (mileage <= 55) {
      const boost = (60 - mileage) / 30; // ~0.17 at 55, 1.0 at 30
      const w = { ...attrWeights };
      w.speed = (w.speed || 0) + 1.4 * boost;
      w.runningEconomy = (w.runningEconomy || 0) + 0.7 * boost;
      if (w.stamina) w.stamina *= Utils.clamp(1 - boost * 0.5, 0.5, 1);
      return w;
    }
    return attrWeights;
  }

  /* ================================================================ *
   * Load spikes (Update 25, Stage 2)
   * ================================================================ *
   * The body adapts to the load it has recently carried, not to the load a
   * coach wishes it could carry. A week well above the recent norm — miles
   * jumping more than ~20% over the rolling average, or quality work jumping
   * ~30% over it — raises injury risk, the bigger the jump the bigger the
   * risk. Cutting load is never penalized. The rolling averages fade during
   * an injury layoff, so rushing a runner straight back to full load is a
   * spike too; ramping back up over a few weeks is not.
   */
  const SPIKE_MILES = 1.2;
  const SPIKE_INTENSITY = 1.3;

  function loadSpike(mileage, chronicMileage, intensity, chronicIntensity) {
    const miRatio = mileage / Math.max(25, chronicMileage || mileage);
    const intRatio = intensity / Math.max(12, chronicIntensity ?? intensity);
    const mult = 1 + Math.max(0, miRatio - SPIKE_MILES) * 1.8 + Math.max(0, intRatio - SPIKE_INTENSITY) * 0.9;
    return {
      miRatio: Math.round(miRatio * 100) / 100,
      intRatio: Math.round(intRatio * 100) / 100,
      mult: Math.round(Utils.clamp(mult, 1, 2.6) * 100) / 100
    };
  }

  // The most miles a runner can take on next week without a spike.
  function rampLimit(athlete) {
    return Math.round(Math.max(25, athlete.chronicMileage || D.MILEAGE.DEFAULT[athlete.gender === 'W' ? 'W' : 'M']) * SPIKE_MILES + 2);
  }

  /* ================================================================ *
   * Injury detraining & the comeback (Update 25, Stage 2)
   * ================================================================ *
   * Every week out costs about 2 overall (aerobic systems fade fastest),
   * up to a 20-overall hole. The lost ratings are banked as a deficit and
   * come back much faster than they were first built once the runner is
   * training again: a quarter of the remaining hole each week (never less
   * than 4 rating points), so a six-week layoff is rebuilt in roughly nine.
   * Whatever is still missing at season's end comes back over the summer.
   */
  const DETRAIN_PER_WEEK = { vo2Max: 3, stamina: 3, lactateThreshold: 2, runningEconomy: 1, speed: 1 };
  const OVR_WEIGHTS = { vo2Max: 0.24, lactateThreshold: 0.18, runningEconomy: 0.18, stamina: 0.18, speed: 0.14 };
  const MAX_INJURY_DEFICIT = 20; // overall

  function injuryDeficitOverall(athlete) {
    const d = athlete.injuryDeficit;
    if (!d) return 0;
    let s = 0;
    for (const k in d) s += d[k] * (OVR_WEIGHTS[k] || 0);
    return s;
  }

  function injuryDeficitPoints(athlete) {
    const d = athlete.injuryDeficit;
    if (!d) return 0;
    let s = 0;
    for (const k in d) s += d[k];
    return s;
  }

  function detrain(athlete) {
    const d = athlete.injuryDeficit || (athlete.injuryDeficit = {});
    for (const [k, per] of Object.entries(DETRAIN_PER_WEEK)) {
      if (injuryDeficitOverall(athlete) >= MAX_INJURY_DEFICIT) break;
      const take = Math.max(0, Math.min(per, (athlete[k] || 0) - 15));
      if (!take) continue;
      athlete[k] -= take;
      d[k] = (d[k] || 0) + take;
      athlete.setbackCause = 'injury';
    }
  }

  // Give back up to `points` banked rating points (largest holes first).
  function restoreDeficit(athlete, points, rng) {
    const d = athlete.injuryDeficit;
    if (!d) return;
    let left = Math.round(points);
    while (left > 0) {
      const open = Object.keys(d).filter((k) => d[k] > 0);
      if (!open.length) break;
      const k = rng ? rng.weightedChoice(open, (x) => d[x]) : open.sort((a, b) => d[b] - d[a])[0];
      d[k] -= 1;
      if (athlete[k] < 99) athlete[k] += 1;
      left--;
    }
    Object.keys(d).forEach((k) => { if (d[k] <= 0) delete d[k]; });
    if (!Object.keys(d).length) { athlete.injuryDeficit = null; athlete.setbackCause = null; }
  }

  function weeklyComeback(athlete, planMeta, rng) {
    const pts = injuryDeficitPoints(athlete);
    if (!pts) return;
    let give = Math.max(4, Math.ceil(pts * 0.25));
    if ((planMeta.fitness || 0) <= 0) give = Math.ceil(give * 0.5);   // resting, not rebuilding
    if (athlete.fatigue > 75) give = Math.ceil(give * 0.6);           // too tired to absorb it
    restoreDeficit(athlete, Math.min(pts, give), rng);
  }

  /* ================================================================ *
   * Injuries
   * ================================================================ */
  // A difficulty slider as a multiplier (1 when the settings module is absent).
  function settingMult(gameState, key) {
    const S = window.XCD.engine.Settings;
    return S ? S.mult(gameState, key) : 1;
  }

  /*
   * CPU development (Version 15.16): every CPU program develops runners 5%
   * faster than before on top of its smarter training (individual mileage,
   * training through regular-season meets). The difficulty slider scales on
   * top, so Rookie, Normal, Veteran and Legend keep their spacing. The
   * player's roster is never scaled.
   */
  const CPU_DEV_BASE = 1.05;
  function cpuDevMult(gameState) {
    return CPU_DEV_BASE * settingMult(gameState, 'cpuDevelopment');
  }

  // Why a CPU program's injury is news to the player (or null if it isn't).
  function notableInjury(gameState, athlete, school) {
    const r = gameState.rankings;
    if (!r) return null;
    const g = athlete.gender === 'W' ? 'W' : 'M';
    const div = school.division || 'DI';
    const short = (D.DIVISION_SHORT || {})[div] || div;
    const mine = gameState.getPlayerSchool && gameState.getPlayerSchool();
    const rival = !!(mine && mine.conference === school.conference);
    // Only the player's own division (and conference rivals) — not every
    // ranked program in the country.
    if (!rival && mine && (mine.division || 'DI') !== div) return null;
    const indiv = (r.individuals && r.individuals[g] || []).find((x) => x.athleteId === athlete.id);
    if (indiv && indiv.rank <= 25) return `#${indiv.rank} ${short} individual`;
    const team = (r[g] || []).find((x) => x.schoolId === school.id);
    const roster = (g === 'M' ? school.rosterM : school.rosterW)
      .map((id) => gameState.world.athletes[id]).filter(Boolean)
      .sort((a, b) => b.currentOverall - a.currentOverall);
    const slot = roster.findIndex((a) => a.id === athlete.id) + 1;
    if (slot < 1 || slot > 3) return null;
    if (team && team.rank <= 25) return `No. ${slot} runner for the #${team.rank} ${short} ${g === 'M' ? 'men' : 'women'}`;
    if (rival) return `conference rival's No. ${slot} runner`;
    return null;
  }

  function rollInjury(athlete, school, planMeta, mMeta, rng, philoInjuryMult = 1, rateMult = 1, spikeMult = 1) {
    // Rebalanced (Update 6, Phase 2). Injury risk is now driven far more
    // strongly by how much a runner is being pushed: severe fatigue,
    // consecutive weeks of heavy workload, recent race intensity, a recent
    // injury, low durability, and overtraining all compound. A healthy,
    // well-rested, durable runner on a sane plan is still rarely hurt; a
    // severely fatigued athlete raced or trained hard week after week becomes
    // genuinely risky.
    const base = 0.011; // ~1.1% per athlete-week at neutral settings

    // Severe fatigue is the dominant driver, escalating steeply once a runner
    // is deep in the red. Fresh legs (≤45) carry no fatigue penalty at all.
    const fatigueMult = 1 + Math.max(0, athlete.fatigue - 45) / 40
      + Math.max(0, athlete.fatigue - 75) / 18;

    // Low durability (Injury Resistance) breaks down far sooner.
    const resistMult = 1.7 - athlete.injuryResistance / 100;

    // Consecutive weeks of high workload accumulate structural risk.
    const loadWeeks = athlete.highLoadWeeks || 0;
    const chronicMult = 1 + Math.min(1.3, loadWeeks * 0.15);

    // Recent race intensity leaves the body vulnerable (decays weekly).
    const raceMult = 1 + (athlete.raceLoad || 0) / 100 * 0.7;

    // A recently-healed runner is markedly more likely to break down again.
    const reinjuryMult = (athlete.recentInjuryWeeks || 0) > 0 ? 1.7 : 1;

    // The weight room keeps runners healthy (facilities overhaul).
    const facilityMult = 1.14 - school.facilities.weightRoom / 400;

    let chance = base * planMeta.injuryMult * fatigueMult * resistMult
      * chronicMult * raceMult * reinjuryMult * facilityMult * philoInjuryMult * spikeMult;

    // Mileage abuse (Update 3): the further past a body's durable limit the
    // volume goes, the sharper the breakdown risk — and the more it skews to
    // chronic overuse injuries. Only exceptionally durable runners tolerate
    // 100-120 mile weeks; fragile ones break down well before that.
    let excess = 0;
    if (mMeta) {
      chance *= mMeta.injuryMult;
      excess = mMeta.mileage - safeMileage(athlete);
      if (excess > 0) chance *= 1 + excess * 0.085 + Math.pow(excess / 22, 2) * 0.12;
    }

    // Freak injuries (Update 21): training can never guarantee health. Even a
    // perfectly rested, durable runner on a flawless plan can roll an ankle,
    // catch an illness, or tweak something in a workout. A small irreducible
    // per-week chance — only lightly softened by durability and the weight
    // room, never to zero — keeps every season genuinely unpredictable and
    // means a good program still loses runners to bad luck now and then.
    // Athlete Career tendencies: Injury-Prone bodies break down 35% more;
    // High-Mileage runners carry heavy weeks with 20% less risk.
    if (tend(athlete, 'fragile')) chance *= 1.35;
    if (tend(athlete, 'mileage') && (loadWeeks > 0 || (mMeta && excess > -10))) chance *= 0.8;

    const freak = 0.0062 * (1.25 - athlete.injuryResistance / 200)
      * (1.1 - school.facilities.weightRoom / 500);
    chance += Math.max(0.0018, freak);

    // Difficulty: the Injury frequency slider scales the whole chance (0 =
    // no injuries at all). The roll is always drawn so the RNG stream — and
    // with it the rest of the world — stays identical at the default of 1.
    const roll = rng.bool(Utils.clamp(chance * rateMult, 0.0018 * rateMult, 0.42));
    if (!roll || rateMult <= 0) return null;

    // Over the limit — by mileage or by sustained overtraining while deeply
    // fatigued — skews to overuse breakdowns (stress reactions/fractures,
    // Achilles, plantar fasciitis, shin splints). Otherwise the usual mix.
    const overLimit = excess > 6 || (loadWeeks >= 6 && athlete.fatigue >= 80);
    const table = overLimit ? D.OVERUSE_INJURIES : D.INJURIES;
    const injury = rng.weightedChoice(table, (i) => i.weight);
    let weeks = rng.int(injury.weeks[0], injury.weeks[1]);
    // Chronic overuse from big mileage overreach means longer layoffs.
    if (overLimit && excess > 14) weeks = Math.round(weeks * (1 + Math.min(0.6, (excess - 14) * 0.03)));
    // Good recovery centers and natural resilience shorten layoffs.
    const rehab = 1.15 - athlete.injuryResistance / 500 - school.facilities.rehabCenter / 450;
    weeks = Math.max(1, Math.round(weeks * rehab));
    return { type: injury.type, weeksRemaining: weeks, totalWeeks: weeks, overuse: !!injury.overuse };
  }

  /* ================================================================ *
   * Career injury history & the long-term toll (Injury System Expansion)
   * ================================================================ */
  // A layoff this long is a MAJOR injury — the kind a career remembers.
  const MAJOR_INJURY_WEEKS = 5;

  function majorInjuryCount(athlete) {
    const list = athlete.careerInjuries;
    if (!list || !list.length) return 0;
    let n = 0;
    for (let i = 0; i < list.length; i++) if (list[i].major) n++;
    return n;
  }

  /*
   * Growth-rate multiplier from accumulated major injuries. One major
   * injury leaves almost no scar; a second slightly slows future
   * progression; three or more noticeably shrink what's left of the
   * upside. Never a sudden ability loss — the future just gets smaller.
   * Feeds both weekly development and offseason progression, so durable
   * athletes genuinely reach higher long-term potential.
   */
  function careerInjuryDevMult(athlete) {
    const majors = majorInjuryCount(athlete);
    if (majors <= 1) return 1;
    if (majors === 2) return 0.92;
    return Math.max(0.62, 0.84 - (majors - 3) * 0.07);
  }

  /*
   * Stamp a new injury into the permanent career ledger. Major injuries
   * accumulate: the second starts eroding the development ceiling, and
   * every one after that cuts deeper — slowly and believably, never a
   * sudden collapse. potentialLostToInjury records the toll for the UI.
   */
  function recordCareerInjury(gameState, athlete, injury, isPlayerSchool) {
    athlete.careerInjuries = athlete.careerInjuries || [];
    const entry = {
      year: gameState.year, week: gameState.week, type: injury.type,
      weeks: injury.totalWeeks, major: injury.totalWeeks >= MAJOR_INJURY_WEEKS
    };
    athlete.careerInjuries.push(entry);
    if (!entry.major) return;
    const majors = majorInjuryCount(athlete);
    const toll = majors === 2 ? 1 : majors >= 3 ? 2 : 0;
    if (toll > 0 && athlete.potential > 35) {
      const cut = Math.min(toll, athlete.potential - 35);
      athlete.potential -= cut;
      athlete.potentialLostToInjury = (athlete.potentialLostToInjury || 0) + cut;
      if (isPlayerSchool) {
        gameState.logNews(majors === 2
          ? `Medical staff worry a second major injury will limit ${athlete.fullName}'s long-term development.`
          : `Another major injury for ${athlete.fullName} — repeated breakdowns are taking a real toll on the long-term outlook.`);
      }
    }
  }

  /* ================================================================ *
   * Season form (Update 25, Stage 3)
   * ================================================================ *
   * Three layers sit on top of an athlete's permanent ratings:
   *   Base (stored as `fitness`) — the aerobic support built by volume,
   *     threshold work, and long runs. Slow to build, slow to fade. It sets
   *     the CEILING for sharpening.
   *   Sharpening (stored as `sharpness`) — race readiness from intervals,
   *     speed, race simulations, and racing itself. Builds fast, fades fast,
   *     and can never climb past what the Base supports.
   *   Staleness — intensity held too long goes flat. Interval-heavy weeks
   *     pile it on; easy and recovery weeks bleed it off. It drags
   *     sharpening down and costs race-day form.
   * So intervals early make a squad sharp by mid-season, but on a thin base
   * and going stale by November; threshold work builds a higher ceiling to
   * sharpen into late.
   *
   * The peak — ONE per season. Training normally banks a taper charge
   * (full after ~4 weeks). Running the Championship Taper miles (≤72% of the
   * recent load) with at least one quality session spends it: the squad
   * peaks for the NEXT week's race, keeps about a third of it the week
   * after, then it is gone, with a little post-peak flatness. Another taper
   * that season just sheds fatigue. A cut with no quality session is a
   * recovery week and saves the peak.
   */
  const TAPER_RATIO = 0.72;
  const PEAK_MAX = 22;

  /*
   * The Down Week (user request): a deliberate cutback that sheds fatigue
   * WITHOUT being the taper. One click cuts every runner to ~75% of their
   * recent load for the week (a quality session can stay in), then their
   * mileage is restored. It never spends the peak, keeps the taper charge
   * building slowly, sheds extra fatigue and staleness, and cashes in the
   * absorption bank below. The cost: the week's fresh development is a
   * little lighter, and it can't be run back to back (every 3 weeks at most).
   * The shed scales with how deep in the red the runner is (DEEP_*): a flat
   * cut barely dented a chronically tired squad, so it never got back under
   * the fatigue where banked work lands — and it doesn't count as a
   * high-load week, so it actually resets the overload clock.
   */
  const DOWN_WEEK = { MILES: 0.75, SHED: 6, DEEP_FROM: 35, DEEP_SHED: 0.4, STALE: 4, DEV: 0.8, COOLDOWN: 3, CHARGE: 0.1 };

  /*
   * The absorption bank (user request): training is absorbed while the body
   * recovers. Above ~35 fatigue part of each week's development is banked
   * instead of landing (up to 60% when deep in the red); it lands as fatigue
   * comes down — slowly in a normal week, in big pieces in a recovery or
   * down week. Gains left unabsorbed fade, faster under chronic overload,
   * so grinding without ever backing off wastes work.
   * Banking starts at 35 (was 45): a squad on a genuinely high-mileage block
   * sits in the high 30s/40s for weeks, and at 45 the bank stayed empty the
   * whole time — the Absorbing bar never moved under real training.
   * FULL_WEEKS: the Squad Form bar reads full at ~3 weeks of the squad's own
   * training waiting to land (a Down Week is clearly worth it there).
   */
  const ABSORB = { FROM: 35, SPAN: 50, MAX_HOLD: 0.6, DECAY: 0.96, OVERLOAD_DECAY: 0.94, RECOVERY: 0.5, FULL_WEEKS: 3 };

  // How many weeks of the group's own training sit in the bank (0 when empty).
  function absorbWeeks(runners) {
    const bank = runners.reduce((sum, a) => sum + (a.absorbBank || 0), 0);
    if (bank <= 0) return 0;
    const rate = runners.reduce((sum, a) => sum + (a.devRate || 0), 0);
    return Math.round(bank / Math.max(rate, runners.length * 0.05) * 100) / 100;
  }

  function absorbRelease(athlete, planMeta, mMeta) {
    const recovery = planMeta.downWeek || ((planMeta.hardDays || 0) === 0 && (planMeta.easyDays || 0) + (planMeta.restDays || 0) >= 5);
    if (recovery) return ABSORB.RECOVERY;
    if (mMeta && mMeta.taper && athlete.fatigue < 45) return 0.35;
    if (athlete.fatigue < 35) return 0.25;
    if (athlete.fatigue < 50) return 0.12;
    return 0;
  }

  function weekIndex(gameState) {
    return gameState.year * CAL.WEEKS_PER_YEAR + gameState.week;
  }

  // { active, available, weeksUntil } for one of the player's squads.
  function downWeekStatus(gameState, gender) {
    const t = gameState.training || {};
    const dw = t.downWeek && t.downWeek[gender];
    const active = !!(dw && dw.year === gameState.year && dw.week === gameState.week);
    const last = t.lastDownWeek && t.lastDownWeek[gender];
    const since = last != null ? weekIndex(gameState) - last : Infinity;
    const weeksUntil = Math.max(0, DOWN_WEEK.COOLDOWN - since);
    return { active, available: active || weeksUntil === 0, weeksUntil };
  }

  // Turn this week's Down Week on or off for one squad. On: every healthy
  // runner drops to ~75% of their recent load (their own mileage comes back
  // after the week). Returns { ok, reason, runners }.
  function setDownWeek(gameState, gender, on) {
    const t = gameState.training;
    t.downWeek = t.downWeek || {};
    t.mileageOverrides = t.mileageOverrides || {};
    const st = downWeekStatus(gameState, gender);
    const cur = t.downWeek[gender];
    if (!on) {
      if (st.active && cur.restore) {
        Object.entries(cur.restore).forEach(([id, v]) => {
          if (v === null) delete t.mileageOverrides[id]; else t.mileageOverrides[id] = v;
        });
      }
      t.downWeek[gender] = null;
      return { ok: true, runners: 0 };
    }
    if (st.active) return { ok: true, runners: Object.keys(cur.restore || {}).length };
    if (!st.available) return { ok: false, reason: `Your squad needs ${st.weeksUntil} more week${st.weeksUntil === 1 ? '' : 's'} of training before another down week.` };
    const restore = {};
    gameState.getRoster(gameState.playerSchoolId, gender).forEach((a) => {
      if (a.injury) return;
      const prev = t.mileageOverrides[a.id];
      restore[a.id] = prev === undefined ? null : prev;
      const recent = a.chronicMileage || prev || (t.mileage && t.mileage[gender]) || D.MILEAGE.DEFAULT[gender];
      t.mileageOverrides[a.id] = Utils.clamp(Math.round(recent * DOWN_WEEK.MILES), D.MILEAGE.MIN, D.MILEAGE.MAX);
    });
    t.downWeek[gender] = { year: gameState.year, week: gameState.week, restore };
    return { ok: true, runners: Object.keys(restore).length };
  }

  // After the week runs: put each runner's own mileage back and start the cooldown.
  function finishDownWeek(gameState, gender) {
    const t = gameState.training;
    const cur = t.downWeek && t.downWeek[gender];
    if (!cur) return;
    if (cur.year === gameState.year && cur.week === gameState.week) {
      Object.entries(cur.restore || {}).forEach(([id, v]) => {
        if (v === null) delete t.mileageOverrides[id]; else t.mileageOverrides[id] = v;
      });
      t.lastDownWeek = t.lastDownWeek || {};
      t.lastDownWeek[gender] = weekIndex(gameState);
    }
    t.downWeek[gender] = null; // one week only
  }

  // Ceiling points a philosophy's sharpening edge (sharpMult − 1) is worth.
  const SHARP_CEIL_PER_MULT = 40;

  function sharpCeiling(athlete) {
    return Math.round(45 + (athlete.fitness ?? 50) * 0.55);
  }

  // What race day actually sees: sharpening + any peak − staleness.
  function formScore(athlete) {
    return Utils.clamp((athlete.sharpness ?? 55) + (athlete.peakBonus || 0) - (athlete.staleness || 0) * 0.4, 0, 120);
  }

  function peakUsed(gameState, athlete) {
    return athlete.peakSeason === gameState.year;
  }

  // The speed road (see VOLUME): race-specific work carried week to week,
  // credited in full on fresh lower-volume legs, fading to nothing at the
  // high-volume line (where the aerobic base takes over). Sharpens every
  // week (applyForm) — and, held without a base, goes stale.
  // How fresh (low-volume) the legs are for the speed road: 1 well below the
  // high-volume line, 0 at it.
  function qualityFreshness(athlete, chronic) {
    const line = VOLUME.HIGH[genderKey(athlete)] + 5;
    return Utils.clamp((line - (chronic || line)) / VOLUME.QUALITY_FRESH, 0, 1);
  }

  function qualityCredit(athlete, chronic) {
    return Math.min(VOLUME.QUALITY_MAX_FORM, (athlete.qualityLoad || 0) * VOLUME.QUALITY_PER_STIM) *
      qualityFreshness(athlete, chronic);
  }

  // Extra weekly staleness from sustained quality on low volume (0 on a base).
  function qualityStale(athlete) {
    return Math.max(0, (athlete.qualityLoad || 0) - VOLUME.QUALITY_STALE_FROM) * VOLUME.QUALITY_STALE *
      qualityFreshness(athlete, athlete.chronicMileage);
  }

  // Would this week's miles + plan count as the season's taper?
  function isTaperWeek(mileage, chronic, planMeta) {
    if (planMeta && planMeta.downWeek) return false; // a down week saves the peak
    if (planMeta && planMeta.holdPeak) return false; // a CPU round between championships (see processWeek)
    return mileage <= (chronic || mileage) * TAPER_RATIO && (planMeta.sessionDays ?? planMeta.qualityDays ?? 0) >= 1;
  }

  function applyForm(gameState, athlete, school, planMeta, mMeta, chronicBefore, philo) {
    // The coach's training philosophy shapes the form model too (how fast
    // sharp work lands, how fast it goes stale, how big the peak is).
    const sharpMult = (philo && philo.sharpMult) || 1;
    const staleMult = ((philo && philo.staleMult) || 1) * philoStaleRelief(philo && philo.key, planMeta);
    const peakMult = (philo && philo.peakMult) || 1;
    const week = gameState.week;
    const inSeason = week <= CAL.NATIONAL_WEEK;
    const raced = athlete.lastRaced === gameState.year * 100 + week;

    // Staleness: sharp work held week after week goes flat.
    let stale = athlete.staleness || 0;
    stale += (planMeta.staleStim + (raced ? 0.3 : 0)) * 3 * staleMult - 3.5;
    // The speed road's price: quality-heavy weeks on low volume, held week
    // after week with no aerobic base under them, flatten out by November.
    stale += qualityStale(athlete) * staleMult;
    if ((planMeta.hardDays || 0) === 0) stale -= 5; // a true recovery week
    if (planMeta.downWeek) stale -= DOWN_WEEK.STALE;
    athlete.staleness = Math.round(Utils.clamp(stale, 0, 40) * 10) / 10;

    // Sharpening: fast up, fast down, capped by the Base.
    const trackQual = 1 + (school.facilities.indoorTrack - 45) / 160; // indoor track amplifies track work
    const stim = (planMeta.sharpStim + planMeta.trackSharp * trackQual) * sharpMult + (raced ? 2.0 : 0); // racing sharpens
    let target = mMeta.sharpTarget * 0.5 + 18 + stim * 7 + (planMeta.restDays || 0) * 3 - athlete.staleness * 0.6;
    // A real indoor track lets track work push a little past the usual
    // ceiling; a dirt loop holds it back (about −3 to +5).
    const trackLift = planMeta.trackSharp > 0 ? (school.facilities.indoorTrack - 45) * 0.1 : 0;
    // Quality on fresh legs keeps a runner race-sharp all season (the quality
    // road — see VOLUME): up to ~+8 on the target and the ceiling.
    const qualitySharp = qualityCredit(athlete, athlete.chronicMileage) * VOLUME.QUALITY_SHARP;
    target += qualitySharp;
    // A sharpening-minded staff squeezes more race sharpness out of the same
    // Base; a strength- or volume-minded one leaves legs a little flat.
    const philoLift = (sharpMult - 1) * SHARP_CEIL_PER_MULT;
    target = Math.min(target, sharpCeiling(athlete) + trackLift + qualitySharp + philoLift);
    // Race rust (Injury System Expansion): a runner rebuilding from injury
    // can't be fully race-sharp until the Recovering window closes.
    if (athlete.health === 'Recovering') target = Math.min(target, 72);
    target = Utils.clamp(target, 15, 96);
    const cur = athlete.sharpness ?? 55;
    athlete.sharpness = Math.round(Utils.clamp(cur + (target - cur) * (target > cur ? 0.45 : 0.30), 0, 100));

    // The peak fades: full for one race week, a third the next, then gone.
    if (athlete.peakBonus > 0) {
      if (athlete.peakFresh) {
        athlete.peakFresh = false;
        athlete.peakBonus = Math.round(athlete.peakBonus * 0.35);
        athlete.sharpness = Math.max(15, athlete.sharpness - 6); // post-peak flatness
      } else {
        athlete.peakBonus = 0;
      }
    }

    if (!inSeason) return;
    // The taper spends the season's one peak.
    if (week >= 2 && isTaperWeek(mMeta.mileage, chronicBefore, planMeta)) {
      if (!peakUsed(gameState, athlete)) {
        const strength = (athlete.taperCharge ?? 0) * Utils.clamp((athlete.fitness ?? 50) / 70, 0.6, 1.15);
        // A bigger base, a bigger peak: the adapted volume carried into the
        // taper (high-mileage rework) adds up to ~15 form points, scaled by
        // how well the taper was earned — enough to win back the flat legs
        // that volume cost through the regular season.
        const base = highVolumeMiles(adaptedMiles(chronicBefore || 0, chronicBefore, athlete), athlete);
        const baseForm = Math.min(VOLUME.PEAK_MAX_FORM, base * VOLUME.PEAK_PER_MILE) * Utils.clamp(strength, 0, 1);
        athlete.peakBonus = Math.round((PEAK_MAX * Utils.clamp(strength, 0.15, 1.15) + baseForm) * peakMult);
        athlete.peakFresh = true;
        athlete.peakSeason = gameState.year;
        athlete.peakWeek = week + 1; // it lands on next week's race
        athlete.taperCharge = 0;
      }
    } else if ((planMeta.hardDays || 0) >= 1 && mMeta.mileage >= (chronicBefore || mMeta.mileage) * 0.85) {
      // Normal training banks the taper charge (full after ~4 weeks).
      athlete.taperCharge = Math.min(1, (athlete.taperCharge ?? 0) + 0.25);
    } else if (planMeta.downWeek && (planMeta.hardDays || 0) >= 1) {
      // A down week with a session in it keeps the charge building, slowly.
      athlete.taperCharge = Math.min(1, (athlete.taperCharge ?? 0) + DOWN_WEEK.CHARGE);
    }
  }

  // A squad's form at a glance (top 7 healthy runners) — the Squad Form card,
  // the schedule's peak marker, and the player's weekly form log read this.
  function squadForm(gameState, school, gender) {
    const roster = (gender === 'W' ? school.rosterW : school.rosterM)
      .map((id) => gameState.world.athletes[id]).filter((a) => a && !a.injury)
      .sort((a, b) => b.currentOverall - a.currentOverall).slice(0, 7);
    if (!roster.length) return null;
    const avg = (f) => Math.round(roster.reduce((sum, a) => sum + f(a), 0) / roster.length * 10) / 10;
    // The absorption numbers are small week to week — keep two decimals so
    // the bar visibly moves as the bank fills.
    const avg2 = (f) => Math.round(roster.reduce((sum, a) => sum + f(a), 0) / roster.length * 100) / 100;
    const used = roster.filter((a) => a.peakSeason === gameState.year);
    const byWeek = {};
    used.forEach((a) => { byWeek[a.peakWeek] = (byWeek[a.peakWeek] || 0) + 1; });
    const peakWeek = Object.keys(byWeek).sort((x, y) => byWeek[y] - byWeek[x])[0];
    return {
      base: avg((a) => a.fitness ?? 50),
      sharp: avg((a) => a.sharpness ?? 55),
      ceiling: avg(sharpCeiling),
      stale: avg((a) => a.staleness || 0),
      peak: avg((a) => a.peakBonus || 0),
      form: avg(formScore),
      charge: avg((a) => a.taperCharge ?? 0),
      absorb: avg2((a) => a.absorbBank || 0),
      banked: avg2((a) => a.lastBanked || 0),
      landed: avg2((a) => a.lastAbsorbed || 0),
      // The bank in weeks of this squad's own training: a fixed points scale
      // read empty for a mature squad (top runners gain ~0.1 a week), however
      // hard they were working.
      absorbWeeks: absorbWeeks(roster),
      fatigue: avg((a) => a.fatigue || 0),
      peakUsed: used.length * 2 >= roster.length,
      peakWeek: peakWeek ? Number(peakWeek) : null,
      peaking: roster.some((a) => a.peakBonus > 0 && a.peakFresh)
    };
  }

  /*
   * One runner's fatigue change for the week: the squad's plan sets the
   * session load, the runner's OWN miles add the volume load, and their
   * resilience and the program's facilities set what they recover.
   * processAthlete applies it and the planner previews it (projectedFatigue),
   * so the number on screen is the number that lands.
   */
  function weeklyFatigueDelta(athlete, school, planMeta, mMeta, philo) {
    // High-altitude programs (Update 5, Part 3): training at elevation is a
    // real physiological edge — a bigger aerobic engine and stronger
    // threshold — but the thin air taxes the body, so fatigue builds faster
    // and recovery is a touch slower. A realistic advantage a coach must
    // manage, never a free win.
    const alt = (school.weather && school.weather.altitude) || 'Low';
    const altFatigue = alt === 'High' ? 1.6 : alt === 'Medium' ? 0.6 : 0;
    const altRecovery = alt === 'High' ? 0.7 : alt === 'Medium' ? 0.3 : 0;

    // Volume adds its own load; recovery rate scales with innate resilience
    // and the program's recovery facilities.
    const recoveryRate = 4 + athlete.injuryResistance / 30 +
      school.facilities.rehabCenter / 27 - altRecovery;
    let weeklyFatigue = planMeta.fatigue + mMeta.fatigueAdd * (planMeta.loadMult ?? 1);
    // Training philosophy shifts how much fatigue the work accumulates (only
    // the load side — recovery is unaffected).
    if (weeklyFatigue > 0) weeklyFatigue *= philo.fatigueMult;
    // Signature fatigue relief (Update 13, Phase 7): the philosophy's own
    // bread-and-butter work tires its athletes a little less.
    if (weeklyFatigue > 0) weeklyFatigue *= philoFatigueRelief(philo.key, planMeta, mMeta.mileage, athlete);
    if (weeklyFatigue > 0) weeklyFatigue += altFatigue;
    if (planMeta.downWeek) { // the down week's whole point
      weeklyFatigue -= DOWN_WEEK.SHED + Math.max(0, athlete.fatigue - DOWN_WEEK.DEEP_FROM) * DOWN_WEEK.DEEP_SHED;
    }
    return weeklyFatigue - recoveryRate;
  }

  // Where one of the player's runners will finish this week's fatigue on the
  // current plan, their load setting, and their own mileage (race-day fatigue
  // not included). The planner shows this per runner.
  // `racers` (optional): expectedRacers for the squad, when the caller
  // already has it (the planner previews a whole roster at once).
  function projectedFatigue(gameState, athlete, racers) {
    const f = athlete.fatigue || 0;
    if (athlete.injury) return Utils.clamp(f - 12, 0, 100);
    const school = gameState.world.schools[gameState.playerSchoolId];
    const coach = gameState.getCoach(school.coachId);
    const gender = athlete.gender === 'W' ? 'W' : 'M';
    const plan = gameState.training[gender] || defaultPlan();
    const override = gameState.training.overrides && gameState.training.overrides[athlete.id];
    if (racers === undefined) racers = expectedRacers(gameState, school, gender);
    const meta = planMetaFor(plan, override, !!(racers && racers.has(athlete.id)));
    if (downWeekStatus(gameState, gender).active) meta.downWeek = true;
    const miles = mileageFor(gameState, school, gender, athlete, coach);
    const mMeta = mileageMeta(miles, athlete.chronicMileage, athlete);
    let after = Math.round(Utils.clamp(f + weeklyFatigueDelta(athlete, school, meta, mMeta, philosophyEffect(coach)), 0, 100));
    // Running past the durable limit grinds on top (see processAthlete).
    athlete.fatigue = after;
    const overBy = miles - safeMileage(athlete);
    athlete.fatigue = f;
    if (overBy > 6) after = Utils.clamp(after + Math.min(6, overBy * 0.15), 0, 100);
    return Math.round(after);
  }

  /*
   * The meet a school runs this week, if any (for the planner: the engine
   * itself reads who actually raced).
   */
  function meetThisWeek(gameState, school, gender) {
    const season = gameState.season;
    if (!season || !season.meets || !school) return null;
    const week = gameState.week;
    if (school.id === gameState.playerSchoolId) {
      const id = season.playerMeetByWeek && season.playerMeetByWeek[week];
      if (id && season.meets[id]) return season.meets[id];
    }
    const inField = (m) => {
      if (m.type === 'national') {
        const champ = (season.championships || {})[m.division || 'DI'];
        const field = champ ? champ.fieldIds : season.nationalsFieldIds;
        return ['M', 'W'].some((g) => (!gender || g === gender) && ((field && field[g]) || []).includes(school.id));
      }
      return !!(m.schoolIds && m.schoolIds.includes(school.id));
    };
    return Object.values(season.meets).find((m) => m.week === week && !m.hs && inField(m)) || null;
  }

  // Who on a squad is set to race this week (the meet's lineup, plus any
  // individual qualifiers), or null in a week without a meet.
  function expectedRacers(gameState, school, gender) {
    const season = gameState.season;
    if (!season || !season.meets || gameState.week > CAL.NATIONAL_WEEK) return null;
    const meet = meetThisWeek(gameState, school, gender);
    const Races = window.XCD.engine.Races;
    const ids = new Set();
    if (meet && Races && Races.raceSquad && !(meet.results && meet.results[gender])) {
      const dist = (meet.distances && meet.distances[gender]) || 8000;
      Races.raceSquad(gameState, school, gender, dist, meet).forEach((a) => ids.add(a.id));
    }
    Object.values(season.meets).forEach((m) => {
      if (m.week !== gameState.week || (m.results && m.results[gender])) return;
      let indiv = (m.individualEntries && m.individualEntries[gender]) || [];
      if (m.type === 'national') {
        const champ = (season.championships || {})[m.division || 'DI'];
        indiv = ((champ ? champ.individualQualifiers : season.individualQualifiers) || {})[gender] || indiv;
      }
      indiv.forEach((id) => {
        const a = gameState.world.athletes[id];
        if (a && a.schoolId === school.id && !a.injury) ids.add(id);
      });
    });
    return ids.size ? ids : null;
  }

  /* ================================================================ *
   * Weekly processing
   * ================================================================ */
  function processAthlete(gameState, athlete, coach, school, planMeta, mMeta, rng, isPlayerSchool, culture, philo) {
    philo = philo || philosophyEffect(coach);
    // The year's continuity ledger (Progression Realism): feeds next
    // summer's year-quality roll. Reset every summer.
    athlete.yrWeeks = (athlete.yrWeeks || 0) + 1;
    // Injured athletes rehab instead of training — and the layoff has real
    // costs (Injury System Expansion). Fitness bleeds far faster than a
    // healthy runner's (durability and the recovery center slow the slide),
    // race sharpness deteriorates all recovery long, confidence sinks while
    // unable to compete, and morale grinds down harder the longer the
    // layoff drags on.
    if (athlete.injury) {
      athlete.injury.weeksRemaining -= 1;
      athlete.seasonInjuryWeeks = (athlete.seasonInjuryWeeks || 0) + 1;
      athlete.fatigue = Utils.clamp(athlete.fatigue - 12, 0, 100);
      const fitnessSlide = Utils.clamp(
        5.5 - athlete.injuryResistance / 40 - school.facilities.rehabCenter / 120, 2, 6);
      athlete.fitness = Utils.clamp(athlete.fitness - fitnessSlide, 0, 100);
      athlete.sharpness = Utils.clamp((athlete.sharpness ?? 55) - 4, 0, 100);
      athlete.peakBonus = 0; // a peak doesn't survive a layoff
      athlete.absorbBank = (athlete.absorbBank || 0) * 0.85; // unabsorbed work fades in a layoff
      if (athlete.adaptPending) athlete.adaptPending = Math.round(athlete.adaptPending * 0.85 * 1000) / 1000;
      athlete.confidence = Utils.clamp((athlete.confidence ?? 60) - 1.3, 10, 99);
      const weeksOut = (athlete.injury.totalWeeks || 2) - athlete.injury.weeksRemaining;
      athlete.morale = Utils.clamp(athlete.morale - (weeksOut >= 3 ? 2 : 1), 0, 100);
      athlete.chronicMileage = Math.round((athlete.chronicMileage || 60) * 0.7); // detraining
      athlete.chronicIntensity = Math.round((athlete.chronicIntensity ?? 30) * 0.7 * 10) / 10;
      // Ratings fade too (Update 25): ~2 overall per week out, banked for a
      // fast comeback (see detrain / weeklyComeback).
      const ovrBefore = athlete.currentOverall;
      detrain(athlete);
      athlete.recalculateOverall();
      const drop = athlete.currentOverall - ovrBefore;
      athlete.seasonDev = (athlete.seasonDev || 0) + drop;
      if (athlete.injury.weeksRemaining <= 0) {
        // A recently-healed runner is fragile: a reinjury window where the
        // body is still adapting back to full load (longer for the injury
        // that just cost more weeks). Feeds rollInjury below — and is now a
        // visible Recovering phase: the runner trains and races again, but
        // at reduced quality, rebuilding fitness, sharpness, and confidence
        // over several weeks before full race form returns.
        athlete.recentInjuryWeeks = Math.min(8, 2 + Math.round((athlete.injury.totalWeeks || 2) / 2));
        athlete.injury = null;
        athlete.health = 'Recovering';
        if (isPlayerSchool) {
          const lost = Math.round(injuryDeficitOverall(athlete));
          gameState.logNews(`${athlete.fullName} returns to training after injury — expect ~${athlete.recentInjuryWeeks} week${athlete.recentInjuryWeeks > 1 ? 's' : ''} of rebuilding before full race form${lost > 0 ? `, and about ${lost} overall to win back (it returns much faster than it was built)` : ''}.`);
        }
      }
      athlete.lastDelta = drop;
      return;
    }

    const before = athlete.currentOverall;
    // Load-spike check against the load carried BEFORE this week.
    const spike = loadSpike(mMeta.mileage, athlete.chronicMileage, planMeta.intensity || 0, athlete.chronicIntensity);
    athlete.loadSpike = spike.mult;
    const chronicBefore = athlete.chronicMileage || mMeta.mileage;
    // Progression Realism: a healthy week of miles adds to training age; a
    // sudden jump in MILEAGE counts against next year's continuity (the
    // calendar's own intensity changes — the first meet, spring track work —
    // don't); the coach learns the runner's response by watching them train.
    athlete.yrHealthy = (athlete.yrHealthy || 0) + 1;
    addTrainingWeek(athlete, mMeta.mileage);
    if (spike.miRatio > SPIKE_MILES) athlete.yrSpikes = (athlete.yrSpikes || 0) + 1;
    if (isPlayerSchool && (athlete.respSeen || 0) < 99) athlete.respSeen = (athlete.respSeen || 0) + 1;

    // Fatigue & fitness: the squad's plan plus this runner's own miles.
    const alt = (school.weather && school.weather.altitude) || 'Low';
    athlete.fatigue = Math.round(Utils.clamp(athlete.fatigue + weeklyFatigueDelta(athlete, school, planMeta, mMeta, philo), 0, 100));

    // Altitude's aerobic payoff: a small, steady boost to the stamina and
    // threshold engines (the systems that adapt to thin air).
    if (alt !== 'Low' && rng.bool(alt === 'High' ? 0.10 : 0.04)) {
      const k = rng.bool(0.5) ? 'stamina' : 'lactateThreshold';
      const cap = Math.min(97, athlete.potential + 8);
      if (athlete[k] < cap) athlete[k] += 1;
    }
    // Training effectiveness: a modern training center makes every week count.
    const fitnessMult = (0.85 + school.facilities.trainingCenter / 300) * mMeta.fitnessMult;
    // The philosophy's Base edge is applied on its own, by chance in
    // proportion to its size: Base is a whole number, and folding a small
    // edge into the rounding either lost it completely or doubled it.
    const baseBuild = planMeta.fitness * fitnessMult;
    let philoBase = baseBuild * ((philo.baseMult ?? 1) - 1);
    if (philoBase) {
      const whole = Math.trunc(philoBase);
      philoBase = whole + (rng.bool(Math.abs(philoBase - whole)) ? Math.sign(philoBase) : 0);
    }
    athlete.fitness = Math.round(Utils.clamp(athlete.fitness + baseBuild - 1.8 + philoBase, 0, 100));

    // Race sharpness (Part 6 + Update 3): drifts toward what this volume
    // allows. Speed work sharpens; tapering off a real base sharpens fastest;
    // scheduled rest days add freshness; a championship simulation (Update 6)
    // is the sharpest single stimulus there is.
    // Indoor track (facilities overhaul): a real indoor facility makes every
    // speed session and race rehearsal count for more — all-weather, banked,
    // fast. A dirt loop in the rain blunts the same work.
    applyForm(gameState, athlete, school, planMeta, mMeta, chronicBefore, philo);

    // Chronic load: the rolling base that makes tapers work — and fade.
    // A down week is a planned dip: it dents the rolling load less, so the
    // week after doesn't read as a load spike.
    const keep = planMeta.downWeek ? 0.85 : 0.7;
    athlete.chronicMileage = Math.round((athlete.chronicMileage || mMeta.mileage) * keep + mMeta.mileage * (1 - keep));
    // The season's aerobic base (high-mileage rework): adapted high-volume
    // miles banked through Nationals pay off again over the summer.
    if (gameState.week <= CAL.NATIONAL_WEEK && mMeta.highVolume > 0) {
      athlete.seasonBase = Math.round(((athlete.seasonBase || 0) + mMeta.highVolume) * 10) / 10;
    }
    athlete.chronicIntensity = Math.round(((athlete.chronicIntensity ?? (planMeta.intensity || 0)) * 0.7 +
      (planMeta.intensity || 0) * 0.3) * 10) / 10;
    // Race-specific quality carried week to week (the quality road to a peak).
    athlete.qualityLoad = Math.round(((athlete.qualityLoad ?? 0) * 0.75 +
      ((planMeta.sharpStim || 0) + (planMeta.trackSharp || 0)) * 0.25) * 100) / 100;

    // Workload history (Update 6, Phase 2): a week counts as "high load" when
    // the runner is carrying real fatigue, stacking hard days, or pushing past
    // their durable mileage limit. Consecutive high-load weeks compound injury
    // risk; a genuinely easy/taper week lets the body recover the counter.
    const hardDayCount = planMeta.hardDays || 0;
    const highLoadWeek = !planMeta.downWeek && (athlete.fatigue >= 70 || hardDayCount >= 5 ||
      (mMeta.mileage - safeMileage(athlete)) > 4);
    if (highLoadWeek) athlete.highLoadWeeks = Math.min(24, (athlete.highLoadWeeks || 0) + 1);
    else athlete.highLoadWeeks = Math.max(0, (athlete.highLoadWeeks || 0) - 2);

    // Recent race intensity and the post-injury fragility window both fade
    // week over week as the body absorbs and recovers. When the Recovering
    // window closes the athlete is finally back to full strength.
    athlete.raceLoad = Math.max(0, Math.round((athlete.raceLoad || 0) - 22));
    if (athlete.recentInjuryWeeks > 0) {
      athlete.recentInjuryWeeks -= 1;
      if (athlete.recentInjuryWeeks <= 0 && athlete.health === 'Recovering') {
        athlete.health = 'Healthy';
        if (isPlayerSchool) gameState.logNews(`${athlete.fullName} is back to full strength.`);
      }
    } else if (athlete.health === 'Recovering') {
      athlete.health = 'Healthy'; // defensive: never strand a runner in Recovering
    }

    // Chronic exhaustion erodes stamina — the cost of overtraining.
    if (athlete.fatigue > 85 && rng.bool(0.35) && athlete.stamina > 20) {
      athlete.stamina -= 1;
    }

    // Mileage abuse consequences (Update 3): running well past a body's
    // durable limit doesn't just risk injury — it grinds runners down.
    // Confidence erodes, burnout builds, and severe overreach causes a
    // temporary regression the athlete must rebuild. Durable runners
    // (high injury resistance) shrug off far more before this bites.
    const overBy = mMeta.mileage - safeMileage(athlete);
    if (overBy > 6) {
      athlete.overuseLoad = (athlete.overuseLoad || 0) + overBy * 0.5;
      athlete.fatigue = Utils.clamp(athlete.fatigue + Math.min(6, overBy * 0.15), 0, 100);
      if (rng.bool(Utils.clamp(overBy * 0.02, 0.02, 0.4))) {
        athlete.confidence = Utils.clamp(athlete.confidence - 1, 10, 99);
        athlete.morale = Utils.clamp(athlete.morale - 2, 0, 100);
      }
      // Burnout / temporary regression when the overreach is sustained.
      if (overBy > 16 && rng.bool(Utils.clamp((overBy - 16) * 0.03, 0.03, 0.3))) {
        // Ground down: banked as a setback, rebuilt once the volume is sane.
        bankSetback(athlete, 1, 'overtraining', [rng.choice(['vo2Max', 'stamina', 'lactateThreshold', 'runningEconomy'])]);
        if (isPlayerSchool && rng.bool(0.5)) {
          gameState.logNews(`${athlete.fullName} is showing signs of burnout under a punishing mileage load — form is slipping.`);
        }
      }
    } else if (athlete.overuseLoad) {
      athlete.overuseLoad = Math.max(0, athlete.overuseLoad - 3); // recovers when volume is sane
    }

    // Overtraining (Progression Realism): weeks on end deep in fatigue stop
    // building a runner and start taking them apart — a rating point a week,
    // banked, until the fatigue clears. Each such week also counts against
    // next year's continuity.
    if (athlete.fatigue >= OVERREACH.FATIGUE) {
      athlete.overreachWeeks = (athlete.overreachWeeks || 0) + 1;
      athlete.yrOver = (athlete.yrOver || 0) + 1;
      if (athlete.overreachWeeks >= OVERREACH.WEEKS) {
        const took = bankSetback(athlete, 1, 'overtraining', [rng.choice(['vo2Max', 'stamina', 'lactateThreshold'])]);
        if (took && isPlayerSchool && athlete.overreachWeeks === OVERREACH.WEEKS) {
          gameState.logNews(`⚠️ ${athlete.fullName} is overtrained: ${athlete.overreachWeeks} straight weeks deep in fatigue, and fitness is slipping. A lighter load lets it come back.`);
        }
      }
    } else if (athlete.fatigue < OVERREACH.CLEAR) {
      athlete.overreachWeeks = 0;
    } else if (athlete.overreachWeeks) {
      athlete.overreachWeeks = Math.max(0, athlete.overreachWeeks - 1);
    }

    // Underfueling (Progression Realism): high volume on a body that isn't
    // fuelled for it. A spell lasts weeks; cutting the miles ends it sooner.
    if ((athlete.lowEnergyWeeks || 0) > 0) {
      const eased = mMeta.mileage <= safeMileage(athlete) * 0.8;
      athlete.lowEnergyWeeks = Math.max(0, athlete.lowEnergyWeeks - (eased ? 2 : 1));
      athlete.fatigue = Utils.clamp(athlete.fatigue + 3, 0, 100);
      athlete.confidence = Utils.clamp((athlete.confidence ?? 60) - 0.5, 10, 99);
      bankSetback(athlete, 1, 'underfueling', [rng.choice(['vo2Max', 'stamina'])]);
      if (!athlete.lowEnergyWeeks && isPlayerSchool) {
        gameState.logNews(`${athlete.fullName} is eating and recovering properly again — the lost fitness will come back with normal training.`);
      }
    } else {
      const risk = lowEnergyRisk(athlete, school, mMeta.mileage);
      if (risk > 0 && rng.bool(risk)) {
        athlete.lowEnergyWeeks = rng.int(LOW_ENERGY.WEEKS[0], LOW_ENERGY.WEEKS[1]);
        athlete.yrLowEnergy = (athlete.yrLowEnergy || 0) + 1;
        if (isPlayerSchool) {
          gameState.logNews(`⚠️ ${athlete.fullName} is underfueled for this training load — fatigue isn't clearing, fitness is fading and the risk of a bone injury is up. Cutting their mileage speeds the recovery.`);
        }
      }
    }

    // Hills adaptation: builds with hill work, slowly fades without it.
    if (planMeta.hillsDays > 0) {
      athlete.hillAdaptation = Utils.clamp((athlete.hillAdaptation || 40) + 1.2 * planMeta.hillsDays * (philo.hillMult ?? 1) * (tend(athlete, 'hills') ? 1.5 : 1), 0, 95);
    } else {
      // ...back down to the runner's natural hill strength, never below it.
      const hillBase = naturalLevel(athlete, 'hills', 36, 12, 12, 70);
      const h = athlete.hillAdaptation || 40;
      if (h > hillBase) athlete.hillAdaptation = Math.max(hillBase, h - 0.3);
    }

    // Development — chemistry lifts everyone; strong captains mentor freshmen;
    // a confident team (high morale) responds more positively to training.
    // Rolling training-execution quality: how well this program executes its
    // training week to week (plan quality, phase fit, and the philosophy run to
    // the coach's skill), smoothed over the athlete's time on campus. Feeds the
    // effective development ceiling so well-executed programs realize more of an
    // athlete's potential and sloppy ones realize less.
    const execWk = Utils.clamp((planMeta.devMult ?? 1) * (planMeta.phaseFit ? 1.05 : 1) * (philo.devMult ?? 1), 0.3, 1.6);
    athlete.devExecAvg = (athlete.devExecAvg == null) ? execWk : (athlete.devExecAvg * 0.9 + execWk * 0.1);

    let dev = devPoints(athlete, coach, school, planMeta, rng, gameState) * mMeta.devMult;
    // Difficulty: CPU athlete development (the player's own roster is never scaled).
    if (!isPlayerSchool) dev *= cpuDevMult(gameState);
    if (culture) {
      dev *= 0.88 + culture.chemistry / 450; // 0.88–1.10
      // Strong captains bring the young runners along: underclassmen develop
      // faster under a real leader (up to +10% for freshmen, +6% sophomores).
      const lead = Math.max(0, (culture.captainLeadership || 0) - 65) / 30; // 0 at 65, 1 at 95
      if (athlete.classYear === 'Freshman') dev *= 1 + Math.min(1, lead) * 0.10;
      else if (athlete.classYear === 'Sophomore') dev *= 1 + Math.min(1, lead) * 0.06;
    }
    dev *= 0.94 + (school.teamMorale ?? 65) / 1100; // ~0.96–1.03 by team morale
    dev *= philo.devMult; // the coach's training philosophy, executed to skill

    // Returning from injury (Injury System Expansion): the body is rebuilding,
    // not adapting — training quality stays reduced until full strength.
    if (athlete.health === 'Recovering') dev *= 0.65;
    // An underfueled body can't build on the work.
    if ((athlete.lowEnergyWeeks || 0) > 0) dev *= LOW_ENERGY.DEV;
    // Overtrained: nothing is being built until the fatigue clears.
    if ((athlete.overreachWeeks || 0) >= OVERREACH.WEEKS) dev *= 0.3;


    // The assistant's development craft (Section 12): an elite assistant
    // measurably accelerates the whole room; a poor one drags on it.
    if (culture && culture.asstDev) dev *= culture.asstDev;

    // Training adaptation (Update 6, Section 4): the body habituates.
    // Week after week of heavy load dulls the stimulus — constant maximum
    // intensity stops working — while a fresh, healthy athlete soaks up
    // training fastest of all.
    const loadWeeksNow = athlete.highLoadWeeks || 0;
    if (loadWeeksNow >= 5) dev *= Math.max(0.6, 1 - (loadWeeksNow - 4) * 0.05);
    else if (athlete.fatigue < 30 && loadWeeksNow === 0) dev *= 1.08;

    // Periodization (Update 6): a plan that matches the season's training
    // phase develops athletes a touch faster — intelligent planning pays.
    if (planMeta.phaseFit) dev *= 1.06;

    // Recovery weeks are legitimate strategy (Update 6): a genuinely easy
    // week lets athletes ABSORB banked hard work — converting accumulated
    // load into development — while body and mind recharge.
    const recoveryWeek = planMeta.hardDays === 0 && (planMeta.easyDays || 0) >= 4;
    if (planMeta.downWeek) dev *= DOWN_WEEK.DEV; // a lighter week builds a little less
    // The absorption bank: tired bodies bank part of the week's gains;
    // recovery cashes them in (replaces the old flat recovery-week bonus).
    let banked = 0;
    // The runner's gross weekly gain (before banking), smoothed — the yardstick
    // the Squad Form bar measures the bank against ("weeks of training waiting").
    athlete.devRate = Math.round(((athlete.devRate ?? Math.max(0, dev)) * 0.75 + Math.max(0, dev) * 0.25) * 1000) / 1000;
    if (dev > 0) {
      const hold = Utils.clamp((athlete.fatigue - ABSORB.FROM) / ABSORB.SPAN, 0, ABSORB.MAX_HOLD);
      banked = dev * hold;
      athlete.absorbBank = (athlete.absorbBank || 0) + banked;
      dev -= banked;
    }
    const release = (athlete.absorbBank || 0) * absorbRelease(athlete, planMeta, mMeta);
    dev += release;
    athlete.absorbBank = (athlete.absorbBank || 0) - release;
    athlete.absorbBank *= ABSORB.DECAY * (loadWeeksNow >= 4 ? ABSORB.OVERLOAD_DECAY : 1);
    athlete.absorbBank = Math.round(athlete.absorbBank * 1000) / 1000;
    athlete.lastAbsorbed = Math.round(release * 100) / 100;
    athlete.lastBanked = Math.round(banked * 100) / 100;
    // When ability is built (Progression Realism): in the meet season most
    // of a week's training shows up as fitness and sharpness (race form),
    // and less as new ability; the summer block and spring track prep are
    // where the base — and the ratings — are built. Applied to what lands,
    // so the absorption bank and its yardstick stay in plain training units.
    const wkNow = gameState.week;
    if (dev > 0) dev *= (wkNow >= CAL.REGULAR_SEASON_START && wkNow <= CAL.NATIONAL_WEEK) ? PROG.IN_SEASON : PROG.OFF_SEASON;
    if (recoveryWeek) {
      athlete.morale = Utils.clamp(athlete.morale + 2, 0, 100);     // mental recovery
      if (athlete.health !== 'Injured') {
        athlete.confidence = Utils.clamp((athlete.confidence ?? 60) + 1, 10, 99);
      }
    }

    // Postseason recovery (Update 13, Phase 7): the week immediately after
    // Nationals must be a COMPLETE recovery week. Take it and the body absorbs
    // the season (the recoveryWeek bonus above). Skip it — pile quality onto a
    // depleted athlete the week after the championship — and development stalls
    // while injury resistance slips. After this one week the trackprep phase
    // welcomes 2-3 quality sessions again.
    if (gameState.week === CAL.OFFSEASON_START && athlete.health !== 'Injured') {
      if (recoveryWeek) {
        dev += 0.5; // banked championship fatigue converts cleanly to development
      } else {
        dev *= 0.4; // development stalls without the mandated down week
        athlete.injuryResistance = Utils.clamp(athlete.injuryResistance - 1, 10, 99);
        if (isPlayerSchool && !gameState._skippedRecoveryLogged) {
          gameState.logNews('⚠️ No postseason recovery week: skipping the mandatory down week after Nationals stalls development and chips away at your runners\' durability. Bank an easy week before starting track prep.');
          gameState._skippedRecoveryLogged = true;
        }
      }
    }

    // A championship simulation is a confidence rehearsal too: a fit runner
    // comes out believing; a buried one just gets more tired.
    if ((planMeta.racesimDays || 0) > 0 && athlete.health !== 'Injured') {
      if (athlete.fitness >= 60 && athlete.fatigue < 70) {
        athlete.confidence = Utils.clamp((athlete.confidence ?? 60) + 1.2, 10, 99);
      } else if (athlete.fatigue > 80) {
        athlete.morale = Utils.clamp(athlete.morale - 1, 0, 100);
      }
    }
    // Adaptation lags the training (Progression Realism): a week's work
    // lands in the ratings over the next few weeks, not the same week.
    // Setbacks and the absorption bank above act on the raw week; only the
    // positive build waits.
    if (dev > 0) {
      const pending = (athlete.adaptPending || 0) + dev;
      dev = pending * PROG.ADAPT_RELEASE;
      athlete.adaptPending = Math.round((pending - dev) * 1000) / 1000;
    } else if (athlete.adaptPending) {
      const land = athlete.adaptPending * PROG.ADAPT_RELEASE;
      dev += land;
      athlete.adaptPending = Math.round((athlete.adaptPending - land) * 1000) / 1000;
    }
    athlete.devProgress = (athlete.devProgress || 0) + dev;
    if (athlete.devProgress >= 1) {
      let weights = applyPhilosophyWeights(mileageAttrWeights(planMeta.attrWeights, mMeta.mileage), philo);
      // Natural aptitude + slow-threshold realism (Update 21): bias growth
      // toward the athlete's gift and hold lactate threshold to a slow climb.
      weights = biasWeightsForAthlete(weights, athlete);
      // Athlete Career "do my own thing": the chosen focus areas develop
      // about twice as fast as the plan would have them.
      if (planMeta.focusWeights) {
        const tot = Object.values(weights).reduce((t, v) => t + v, 0) || 1;
        const ftot = Object.values(planMeta.focusWeights).reduce((t, v) => t + v, 0) || 1;
        const mixed = Object.assign({}, weights);
        Object.keys(planMeta.focusWeights).forEach((k) => {
          const share = planMeta.focusWeights[k] / ftot;
          mixed[k] = (mixed[k] || 0) * (1 + 1.2 * share) + tot * 0.06 * share;
        });
        weights = mixed;
      }
      // Indoor track (facilities overhaul): speed work on a real indoor
      // facility develops Speed noticeably faster than a cinder loop.
      if ((planMeta.speedDays || 0) > 0 && weights.speed) {
        weights.speed *= 1 + (school.facilities.indoorTrack - 45) / 140;
      }
      applyDevelopment(athlete, weights, rng);
    }

    // Tiny chance of a durability gain — Injury Resistance barely moves.
    // Strength-Endurance philosophies build fatigue resistance a bit faster.
    if (rng.bool(0.01 * (philo.durability || 1)) && athlete.injuryResistance < 95) athlete.injuryResistance += 1;
    // Intelligent workload management builds durable runners over time
    // (Update 13, Phase 7): a healthy week at sane fatigue, at or below the
    // body's safe mileage, with no accumulated overload, slowly reinforces
    // Injury Resistance. This is how a patient coach forges iron-legged
    // athletes over a career rather than breaking them down.
    const wellManaged = athlete.health === 'Healthy' && athlete.fatigue < 58 &&
      (athlete.highLoadWeeks || 0) === 0 && (mMeta.mileage - safeMileage(athlete)) <= 0;
    if (wellManaged && athlete.injuryResistance < 95 &&
        rng.bool(0.02 * (philo.durability || 1))) {
      athlete.injuryResistance += 1;
    }

    // The comeback (Update 25): banked losses return fast — once the cause
    // (underfueling, overtraining) is fixed.
    if (!setbackBlocked(athlete)) weeklyComeback(athlete, planMeta, rng);

    athlete.recalculateOverall();
    athlete.lastDelta = athlete.currentOverall - before;
    athlete.seasonDev = (athlete.seasonDev || 0) + athlete.lastDelta;

    if (isPlayerSchool && athlete.lastDelta >= 2) {
      gameState.logNews(`${athlete.fullName} is making a leap in training (+${athlete.lastDelta} overall this week).`);
    }

    // Injury roll (philosophy adjusts overtraining risk — Norwegian/
    // strength-endurance staffs manage load better).
    const injury = rollInjury(athlete, school, planMeta, mMeta, rng, philo.injuryMult,
      settingMult(gameState, 'injuryRate') * ((athlete.lowEnergyWeeks || 0) > 0 ? LOW_ENERGY.INJURY : 1), spike.mult);
    if (injury) {
      athlete.injury = injury;
      athlete.health = 'Injured';
      // Injuries dent confidence (Update 5, Part 7) — the longer the layoff,
      // the bigger the hit to belief — and a serious layoff also shakes mental
      // toughness (Update 21), so a rash of injuries visibly erodes a runner's
      // head, not just their body.
      athlete.confidence = Utils.clamp((athlete.confidence ?? 60) - Math.min(8, 2 + injury.totalWeeks), 10, 99);
      if (injury.totalWeeks >= 4) {
        athlete.mentalToughness = Utils.clamp((athlete.mentalToughness ?? 60) - Math.min(4, injury.totalWeeks * 0.4), 10, 99);
      }
      // Each injury slightly erodes Injury Resistance (Update 13, Phase 7):
      // an injured body is a touch more fragile afterward — more so after a
      // major layoff — so repeated breakdowns compound while smart management
      // (above) slowly rebuilds durability.
      const irHit = injury.totalWeeks >= MAJOR_INJURY_WEEKS ? 2 : 1;
      athlete.injuryResistance = Utils.clamp(athlete.injuryResistance - irHit, 10, 99);
      if (isPlayerSchool) {
        gameState.logNews(`Injury: ${athlete.fullName} — ${injury.type}, out ~${injury.totalWeeks} week${injury.totalWeeks > 1 ? 's' : ''}.`);
        const Events = window.XCD.engine.Events;
        if (Events) Events.emit(gameState, 'athlete:injured', { athleteId: athlete.id, name: athlete.fullName, weeks: injury.totalWeeks, injury: injury.type });
      } else if (injury.totalWeeks >= 2 && gameState.week <= CAL.NATIONAL_WEEK) {
        // Around the league: injuries hit every program, and the ones that
        // matter to the player — a ranked runner, a ranked team's front
        // runner, a conference rival's best — make the news.
        const note = notableInjury(gameState, athlete, school);
        if (note) gameState.logNews(`🩹 ${school.name}: ${athlete.fullName} (${note}) — ${injury.type}, out ~${injury.totalWeeks} weeks.`);
      }
      // Permanent career ledger + long-term toll of repeated major injuries.
      recordCareerInjury(gameState, athlete, injury, isPlayerSchool);
    }

    // Morale drifts with load and general program health.
    let moraleShift = 0;
    if (athlete.fatigue > 80) moraleShift -= 2;
    else if (athlete.fatigue < 30) moraleShift += 1;
    moraleShift += athlete.morale < 65 ? 1 : athlete.morale > 82 ? -1 : 0;
    // A great motivator on staff lifts struggling athletes (Section 12);
    // a checked-out assistant lets them stew.
    if (culture && athlete.morale < 62) {
      if (culture.asstMotivation >= 75) moraleShift += 1;
      else if (culture.asstMotivation <= 35 && rng.bool(0.5)) moraleShift -= 1;
      // A strong captain picks teammates up when they're down.
      if (culture.captainLeadership >= 75 && rng.bool(culture.captainLeadership >= 85 ? 0.8 : 0.5)) moraleShift += 1;
    }
    athlete.morale = Utils.clamp(athlete.morale + moraleShift, 0, 100);

    // Relationship drift (Update 5, Part 7). Both bonds slowly converge on a
    // target set by how the athlete is being treated. Coach relationship
    // follows the staff's culture/relationship craft and genuine development;
    // injuries and stagnation strain it. Team relationship follows squad
    // chemistry. Drift is gentle so a bond is built (or lost) over a season,
    // not a single week.
    //
    // Coach relationship is personal, so it differs between teammates:
    // each athlete has their own rapport with this head coach (a new coach
    // means a fresh start), racing in the Top 7 builds trust while sitting
    // behind it erodes it (most of all when benched behind weaker runners),
    // and the week-to-week moments of a season (a talk that lands, a
    // decision that stings) swing it, more often for the better under a
    // coach who communicates well.
    const Followers = window.XCD.engine.Followers;
    if (coach) Followers.syncBond(athlete, coach);
    let playing = 0;
    if (culture && culture.lineup) {
      if (culture.lineup.has(athlete.id)) playing = 5;
      else if (!athlete.injury && athlete.currentOverall > 45) {
        playing = athlete.currentOverall > (culture.lineupFloor || 0) + 2 ? -12 : -5;
      }
    }
    const rapport = coach ? (athlete.coachRapport ?? Followers.rapport(athlete, coach)) : 0;
    const coachTarget = Utils.clamp(
      (coach ? (coach.culture * 0.35 + (coach.relationships ?? 55) * 0.35) : 35) + 22 +
      rapport + playing +
      (athlete.lastDelta >= 2 ? 6 : athlete.lastDelta <= 0 ? -3 : 0) +
      (athlete.health === 'Injured' ? -8 : 0) +
      (athlete.fatigue > 80 ? -4 : 0) +
      ((athlete.morale ?? 70) - 65) * 0.12 +
      // Athlete Career (Phase 5): your buy-in, grades, conduct and talks.
      (athlete.isPlayerAthlete && window.XCD.engine.AthleteCoach ? window.XCD.engine.AthleteCoach.targetBonus(gameState, athlete) : 0), 10, 95);
    let coachRel = (athlete.coachRelationship ?? 60) + (coachTarget - (athlete.coachRelationship ?? 60)) * 0.10;
    if (coach) {
      const key = `${athlete.id}|${coach.id}|${gameState.year}|${gameState.week}`;
      if (Followers.noise(key + '|moment') < 0.18) {
        const pGood = Utils.clamp(0.5 + ((coach.relationships ?? 55) - 55) / 120 + rapport / 60, 0.2, 0.85);
        const size = 2 + Math.floor(Followers.noise(key + '|size') * 5); // 2..6
        coachRel += Followers.noise(key + '|sign') < pGood ? size : -size;
      }
    }
    athlete.coachRelationship = Utils.clamp(coachRel, 10, 99);
    const teamTarget = Utils.clamp((culture && culture.chemistry ? culture.chemistry : 55) + 6, 10, 95);
    athlete.teamRelationship = Utils.clamp(
      (athlete.teamRelationship ?? 60) + (teamTarget - (athlete.teamRelationship ?? 60)) * 0.08, 10, 99);

    // Confidence (Update 5, Part 7) also builds through consistent, healthy
    // training and erodes when a runner is buried by fatigue or unfit — a
    // gentle reversion toward a fitness-anchored baseline keeps belief
    // dynamic without letting it drift permanently to the floor or ceiling.
    if (athlete.health !== 'Injured') {
      const selfBelief = naturalLevel(athlete, 'belief', 52, 13, 22, 82);
      const confTarget = Utils.clamp(selfBelief + (athlete.fitness - 50) * 0.35 - (athlete.fatigue > 78 ? 10 : 0), 15, 92);
      athlete.confidence = Utils.clamp(
        (athlete.confidence ?? 60) + (confTarget - (athlete.confidence ?? 60)) * 0.06, 10, 99);
    }
  }

  /*
   * Team culture: captains lead, chemistry binds. Chemistry blends squad
   * morale, discipline, captain leadership, and the coach's Culture rating.
   */
  function squadCulture(gameState, school, gender, coach) {
    const roster = (gender === 'M' ? school.rosterM : school.rosterW)
      .map((id) => gameState.world.athletes[id])
      .filter(Boolean);
    // Assistant coach impact (spec Part 2, Section 12): a real staff matters.
    // The assistant's culture craft feeds squad chemistry; their development
    // and motivation crafts ride along for the weekly training loop.
    const asstRaw = school.assistantId && gameState.world.coaches[school.assistantId];
    const asst = asstRaw && (!coach || asstRaw.id !== coach.id) ? asstRaw : null;
    const asstFx = {
      asstDev: asst ? 1 + ((asst.training - 55) / 55) * 0.12 : 1,
      asstMotivation: asst ? (asst.motivation ?? 55) : 55
    };
    if (!roster.length) return { chemistry: 50, captainLeadership: 50, ...asstFx };

    let captains = [];
    if (school.id === gameState.playerSchoolId && gameState.culture) {
      captains = (gameState.culture.captains[gender] || [])
        .map((id) => gameState.world.athletes[id])
        .filter((a) => a && a.schoolId === school.id);
    }
    if (!captains.length) {
      captains = roster
        .filter((a) => ['Junior', 'Senior', 'Graduate'].includes(a.classYear))
        .sort((a, b) => b.leadership - a.leadership)
        .slice(0, 2);
    }
    // Athlete Career: a runner voted captain leads their team.
    const AT = window.XCD.engine.AthleteTeam;
    const athleteMode = AT && gameState.isAthlete && gameState.isAthlete();
    if (athleteMode && AT.isCaptain(gameState)) {
      const me = gameState.world.athletes[gameState.playerAthleteId];
      if (me && me.schoolId === school.id && me.gender === gender) captains = [me].concat(captains.filter((c) => c.id !== me.id)).slice(0, 2);
    }
    const captainLeadership = captains.length
      ? Math.round(Utils.average(captains.map((a) => a.leadership)))
      : 45;

    // Strong captains carry real weight in the locker room.
    const chemistry = Math.round(Utils.clamp(
      Utils.average(roster.map((a) => a.morale)) * 0.35 +
      Utils.average(roster.map((a) => a.workEthic ?? 60)) * 0.20 +
      captainLeadership * 0.30 +
      (coach ? coach.culture : 50) * 0.15 +
      (asst ? (asst.culture - 55) * 0.06 : 0) + // the assistant's locker-room touch
      (athleteMode ? AT.chemistryNudge(gameState, school, gender) : 0), // the runner's team bond
      0, 100));
    return { chemistry, captainLeadership, ...asstFx };
  }

  // Every school's week as a generator that pauses after each program, so
  // the UI can run a week in slices (GameState.advanceWeekAsync).
  // processWeek runs the same steps straight through — identical results.
  function processWeek(gameState, rng) {
    const it = processWeekSteps(gameState, rng);
    while (!it.next().done) { /* run every step */ }
  }

  function* processWeekSteps(gameState, rng) {
    const playerId = gameState.playerSchoolId;
    const phase = D.trainingPhaseForWeek(gameState.week);
    // Reset the once-per-postseason skipped-recovery notice outside week 16.
    if (gameState.week !== CAL.OFFSEASON_START) gameState._skippedRecoveryLogged = false;

    for (const school of Object.values(gameState.world.schools)) {
      yield;
      const coach = gameState.getCoach(school.coachId);
      const isPlayer = school.id === playerId;
      // A head-coach player designs the plan; an assistant's program follows
      // its AI head coach's plan (the assistant only runs recruiting).
      const playerPlans = isPlayer && gameState.controlsTraining();
      school.chemistry = school.chemistry || {};
      const philo = philosophyEffect(coach);
      const craft = coachCraft(coach);

      ['M', 'W'].forEach((gender) => {
        const roster = gender === 'M' ? school.rosterM : school.rosterW;
        // CPU squad monitoring (Update X): the staff reads the room's fatigue
        // before writing the week — a tired squad earns a recovery week.
        let plan, peak = null;
        if (playerPlans) plan = gameState.training[gender] || defaultPlan();
        else ({ plan, peak } = cpuSquadPlan(gameState, school, gender, coach));
        const baseMeta = planMetaFor(plan);
        // Periodization fit (Update 6): does this week's plan match the phase?
        baseMeta.phaseFit = !!(phase.fit && phase.fit(baseMeta));
        if (playerPlans && downWeekStatus(gameState, gender).active) baseMeta.downWeek = true;
        // A CPU staff's championship rounds are a race-week trim, not the
        // taper: the peak comes from the planned taper week alone. The rounds
        // run the plan's raw number while the squad's chronic volume was built
        // toward each runner's ideal, so the cut read as a taper and spent the
        // peak a round early (Conference instead of the Nationals target).
        if (!playerPlans && gameState.week >= CAL.CONFERENCE_WEEK && gameState.week <= CAL.NATIONAL_WEEK &&
            !(peak && gameState.week === peak.taperWeek)) baseMeta.holdPeak = true;
        const culture = squadCulture(gameState, school, gender, coach);
        school.chemistry[gender] = culture.chemistry;
        // In season, who's racing: the coach's Top 7 earns the bond, the rest
        // of the depth chart feels the cold shoulder (see the relationship drift).
        if (gameState.week >= CAL.REGULAR_SEASON_START && gameState.week <= CAL.NATIONAL_WEEK && roster.length) {
          const squad = window.XCD.engine.Races.topSeven(gameState, school, gender);
          culture.lineup = new Set(squad.map((a) => a.id));
          culture.lineupFloor = squad.length ? Math.min(...squad.map((a) => a.currentOverall)) : 0;
        }
        // Captain leadership rides into race day (see Races.simulateRace).
        school.captainLeadership = school.captainLeadership || {};
        school.captainLeadership[gender] = culture.captainLeadership;

        // Race inside the week: the runners who raced this week ran the meet
        // in the Saturday slot (built on the first one who did).
        const thisWeek = gameState.year * 100 + gameState.week;
        let raceMeta = null;
        const racedMeta = () => {
          if (!raceMeta) {
            raceMeta = planMetaFor(plan, undefined, true);
            raceMeta.phaseFit = !!(phase.fit && phase.fit(raceMeta));
            raceMeta.downWeek = baseMeta.downWeek;
            raceMeta.holdPeak = baseMeta.holdPeak;
          }
          return raceMeta;
        };
        roster.forEach((id) => {
          const athlete = gameState.world.athletes[id];
          if (!athlete) return;
          const raced = !athlete.injury && athlete.lastRaced === thisWeek;
          const own = raced ? racedMeta() : baseMeta;
          let meta = own;
          if (playerPlans) {
            const override = gameState.training.overrides[id];
            if (override) { meta = planMetaFor(plan, override, raced); meta.phaseFit = own.phaseFit; meta.downWeek = baseMeta.downWeek; }
          } else if (cpuEasesOff(athlete, craft)) {
            meta = planMetaFor(plan, 'reduced', raced);
            meta.phaseFit = own.phaseFit;
            meta.holdPeak = baseMeta.holdPeak;
          }
          let miles = mileageFor(gameState, school, gender, athlete, coach);
          // Athlete Career: the player's runner shapes their own week (time
          // budget, follow / push / ease / own plan). See athleteweek.js.
          if (id === gameState.playerAthleteId && window.XCD.engine.AthleteWeek) {
            const o = window.XCD.engine.AthleteWeek.trainingMods(gameState, athlete, meta, miles, raced ? withRaceDay(plan) : normalizePlan(plan));
            meta = o.meta; miles = o.miles;
          }
          const mMeta = mileageMeta(miles, athlete.chronicMileage, athlete);
          processAthlete(gameState, athlete, coach, school, meta, mMeta, rng, isPlayer, culture, philo);
        });
        if (playerPlans) finishDownWeek(gameState, gender);
        // The player's weekly form log feeds the Squad Form chart.
        if (isPlayer && gameState.week <= CAL.NATIONAL_WEEK) {
          if (!school.formLog || school.formLog.year !== gameState.year) school.formLog = { year: gameState.year, M: [], W: [] };
          const f = squadForm(gameState, school, gender);
          if (f) {
            const log = school.formLog[gender];
            const row = { w: gameState.week, base: f.base, sharp: f.sharp, form: f.form, stale: f.stale, peak: f.peak };
            if (log.length && log[log.length - 1].w === gameState.week) log[log.length - 1] = row; else log.push(row);
          }
        }
      });
    }
  }

  /* ================================================================ *
   * Offseason development (Part 12)
   * ================================================================ */
  /*
   * Between seasons every athlete in the world progresses or regresses.
   * Runs at the year rollover (after aging, before enrollment): potential
   * gap, work ethic, the coach's Training rating, the season's injuries,
   * burnout, confidence, consistency, and hidden dev profiles all matter —
   * and regression is genuinely possible.
   */
  // Summer dividend of the season's adapted high-volume base: up to +30%.
  function summerBaseMult(athlete) {
    return 1 + Utils.clamp((athlete.seasonBase || 0) / VOLUME.SUMMER_FULL, 0, 1) * VOLUME.SUMMER_MAX;
  }

  /*
   * Why a summer went the way it did, in a few words (Offseason Report).
   * A decline always names its cause; a gain names what drove it.
   */
  const YEAR_WHY = {
    health: ['A healthy, unbroken year of training', 'Too many weeks lost to injury'],
    spikes: [null, 'Mileage jumped around too much last year'],
    overtrained: [null, 'Too many weeks overtrained last year'],
    morale: ['Happy and motivated', 'Unhappy, and it shows in training'],
    grades: [null, 'Struggling in the classroom'],
    clicking: ['Everything is clicking', null],
    flat: [null, 'A flat year — nothing clicking']
  };
  function summerWhy(a, delta, setback, injuryWeeks, incoming) {
    const deficit = Math.round(injuryDeficitOverall(a));
    const back = deficit > 0 ? ` (about ${deficit} to win back)` : '';
    if (setback === 'summer') return `Reported out of shape${back}`;
    if (setback === 'burnout') return `Burned out from last season${back}`;
    if (incoming) return 'First summer on campus — still on high-school training';
    const yq = a.yearQWhy && YEAR_WHY[a.yearQWhy];
    if (delta < 0 || (delta === 0 && (a.yearQ ?? 1) < 0.9)) {
      if (injuryWeeks >= 4) return `${injuryWeeks} weeks injured last season`;
      if (yq && yq[1]) return yq[1];
      if ((a._devOpen ?? 99) - a.currentOverall <= 2) return 'At their ceiling here';
      return delta < 0 ? 'Lost a little fitness over the break' : null;
    }
    if (delta >= 4 && yq && yq[0]) return yq[0];
    if (delta >= 4 && (a.workEthic || 0) >= 80) return 'Big summer of miles';
    return null;
  }

  function offseasonDevelopment(gameState, rng) {
    const improvers = [];
    // Offseason Progression Report (spec Part 2, Section 11): every returning
    // athlete's summer development is captured — overall and each attribute,
    // before → after — and shown to the player before Week 1.
    const report = [];
    const REPORT_ATTRS = ['vo2Max', 'runningEconomy', 'stamina', 'lactateThreshold', 'speed', 'consistency', 'raceIQ'];
    Object.values(gameState.world.schools).forEach((school) => {
      const coach = gameState.getCoach(school.coachId);
      const coachSkill = coach ? coach.training : 50;
      const philo = philosophyEffect(coach);
      ['rosterM', 'rosterW'].forEach((key) => {
        school[key].forEach((id) => {
          const a = gameState.world.athletes[id];
          if (!a) return;
          const isPlayerSchool = school.id === gameState.playerSchoolId;
          const snapshot = isPlayerSchool
            ? REPORT_ATTRS.reduce((s, k) => { s[k] = a[k]; return s; }, {})
            : null;
          // The new year begins (Progression Realism): a new head coach is a
          // new system; the year just finished rolls the coming year's
          // quality; the continuity ledger starts over.
          if (a.lastCoachId && a.lastCoachId !== school.coachId) a.newCoachYear = gameState.year;
          a.lastCoachId = school.coachId;
          const incoming = (a.yearsOnCampus || 1) <= 1;
          const lastInjuryWeeks = a.seasonInjuryWeeks || 0;
          rollYearQuality(a, rng);
          a.yrWeeks = 0; a.yrHealthy = 0; a.yrSpikes = 0; a.yrOver = 0; a.yrLowEnergy = 0; a.yrSetback = 0;
          // A summer of rest ends an overtrained or underfueled spell.
          a.overreachWeeks = 0;
          a.lowEnergyWeeks = 0;

          // Whatever an injury (or any setback) took and the season didn't
          // give back returns over the summer (Update 25).
          if (a.injuryDeficit) restoreDeficit(a, injuryDeficitPoints(a));
          // The summer absorbs what the season banked: half lands, the rest is gone.
          if (a.absorbBank) { a.devProgress = (a.devProgress || 0) + a.absorbBank * 0.5; a.absorbBank = 0; }
          // Adaptation still in the pipeline lands over the summer.
          if (a.adaptPending) { a.devProgress = (a.devProgress || 0) + a.adaptPending; a.adaptPending = 0; }

          // Attribute points, not overall: ~5.5 points across the five
          // physical ratings move the overall by 1. The SAME core as the
          // season (Progression Realism): every rating's own pace — training
          // age and training response — on its own room under the ceiling,
          // with the miles the runner has been carrying (volume fit).
          const ceil = effectiveCeiling(a, devEnvQuality(a, coach, school));
          const open = openCeiling(a, ceil);
          const gap = open - a.currentOverall;
          const cap = devRatingCap(open);
          let pts = growthDrive(a, cap, gap) * foundationBoost(a.currentOverall) * PROG.SUMMER_POINTS * OFFSEASON_DEV_RATE;
          if (gap <= 0) pts = 0;                            // nothing open this summer
          // Work Ethic is the LARGEST factor (Section 11): summer is
          // unsupervised, so the grinders separate themselves. The curve is
          // steep — a 90 work ethic gains ~2.5x what a 60 does, ~5x a 40.
          const we = Utils.clamp(a.workEthic ?? 60, 0, 100) / 100;
          pts *= 0.10 + Math.pow(we, 2.5) * 2;
          if (a.workEthic >= 88) pts *= 1.15;               // elite grinders (90+) make the biggest summer leaps (Update 5, Part 7)
          pts *= 0.70 + coachSkill / 180;                   // the program's summer plan
          // The year (maturity, year quality, a new coach or school). An
          // incoming freshman's summer is still a high-school summer.
          pts *= incoming
            ? maturityMult(a) * (a.yearQ ?? 1) * PROG.TRANSITION.incomingSummer
            : yearMult(gameState, a);
          pts *= philo.devMult;                             // the coach's philosophy
          pts *= 0.85 + a.consistency / 400;
          if (a.morale < 45) pts *= 0.75;                   // shaken confidence
          else if (a.morale > 78) pts *= 1.1;
          if (lastInjuryWeeks >= 4) pts *= Math.max(0.35, 1 - lastInjuryWeeks * 0.07);
          pts *= careerInjuryDevMult(a);                    // repeated major injuries shrink the upside
          pts *= summerBaseMult(a);                         // a big, healthy season base pays off again
          if (a.fatigue > 70) pts *= 0.65;                  // burnout eats the summer
          pts *= 0.7 + rng.next() * 0.6;
          if (!isPlayerSchool) pts *= cpuDevMult(gameState); // CPU base rate + difficulty
          // Athlete Career: the runner's spring running share shapes the summer.
          if (id === gameState.playerAthleteId && window.XCD.engine.AthleteWeek) pts *= window.XCD.engine.AthleteWeek.summerMult(gameState, a);
          // One summer can't remake a runner: ~30 points is a +5/+6 ceiling,
          // except a raw talent with a huge gap, whose summer cap stretches
          // (up to ~45 points, about +8) while the gap lasts.
          pts = Math.min(pts, OFFSEASON_MAX_POINTS + Math.min(15, Math.max(0, gap - 25) * 0.5));

          // Summer setbacks (Progression Realism). Nothing is lost to age any
          // more; what costs a runner over the summer is not running. A
          // runner who coasted (low work ethic, or a low mood) reports out of
          // shape: the summer's gains mostly evaporate and a point or two of
          // fitness is banked, to come back over the first weeks of the
          // season. A burned-out runner loses some of the summer too.
          let setback = null;
          if (!incoming) {
            const coast = (a.workEthic < 45 ? 0.35 : a.workEthic < 55 ? 0.12 : a.workEthic < 70 ? 0.04 : 0.01) + (a.morale < 40 ? 0.2 : 0);
            if (rng.bool(coast)) {
              pts *= 0.25;
              if (bankSetback(a, rng.int(4, 10), 'summer')) setback = 'summer';
            } else if (a.fatigue > 82 && rng.bool(0.3)) {
              if (bankSetback(a, 3, 'burnout')) setback = 'burnout';
            }
          }

          // The philosophy biases WHICH attributes summer gains land on;
          // natural aptitude and the slow-threshold rule (Update 21) bias them
          // further, and each rating's own pace and room decide the rest.
          const bias = attrLandingWeights(a, biasWeightsForAthlete(
            DEV_ATTRS.reduce((o, k) => { o[k] = (philo.attrMult && philo.attrMult[k]) || 1; return o; }, {}), a), cap);
          const attrWeight = (k) => bias[k] || 0.0001;
          const gain = Math.round(pts);
          for (let i = 0; i < gain; i++) {
            const roomy = DEV_ATTRS.filter((k) => a[k] < cap);
            if (!roomy.length) break;
            const k = rng.weightedChoice(roomy, attrWeight);
            a[k] += 1;
          }

          // Summer maturity beyond the stopwatch (Section 11): a season of
          // reflection steadies a racer's head. Hard workers tighten their
          // consistency; anyone with real races banked sharpens their race IQ
          // over the film sessions, and a healthy season of competition slowly
          // rebuilds mental toughness (Update 21) — so a runner who took some
          // knocks can grow back a little tougher heading into the next year.
          if (a.consistency < 92 && rng.bool(0.10 + a.workEthic / 400)) a.consistency += 1;
          // Film study and time trials: everyone learns a little each summer,
          // runners with real races to study learn more.
          if (a.learnRaceCraft) a.learnRaceCraft((a.careerStats.races || 0) > 0 ? 1.4 : 0.6);
          if ((a.seasonRaces || 0) >= 3 && a.mentalToughness < 88 && (a.seasonInjuryWeeks || 0) < 5 && rng.bool(0.35)) {
            a.mentalToughness = Utils.clamp((a.mentalToughness ?? 60) + 1, 10, 99);
          }

          const before = a.currentOverall;
          a.recalculateOverall();
          const delta = a.currentOverall - before;
          const why = summerWhy(a, delta, setback, lastInjuryWeeks, incoming);
          if (snapshot) {
            report.push({
              why,
              id: a.id, name: a.fullName, gender: key === 'rosterM' ? 'M' : 'W',
              classYear: a.classYear, workEthic: a.workEthic,
              incoming: (a.yearsOnCampus || 1) <= 1, // signee who just enrolled
              before, after: a.currentOverall,
              // Ratings are stored fractionally (race-day swings move
              // consistency by tenths) but always shown as whole numbers.
              attrs: REPORT_ATTRS.map((k) => ({ key: k, from: Math.round(snapshot[k]), to: Math.round(a[k]) }))
                .filter((r) => r.from !== r.to)
            });
          }
          // Season-by-season career progression ledger (Update 4, Part 10).
          a.overallHistory = a.overallHistory || [];
          a.overallHistory.push({ year: gameState.year, overall: a.currentOverall });
          if (a.overallHistory.length > 8) a.overallHistory.shift();

          // Summer reset: rested legs, refreshed heads, race rust.
          a.fatigue = Utils.clamp(a.fatigue - 35, 0, 100);
          a.morale = Utils.clamp(a.morale + 4, 0, 100);
          a.fitness = Utils.clamp(a.fitness - 8, 0, 100);
          a.sharpness = Utils.clamp((a.sharpness ?? 55) * 0.8 + 8, 0, 100);
          // A new season: staleness gone, a fresh peak to earn (Update 25).
          a.staleness = 0;
          a.taperCharge = 0;
          a.peakBonus = 0;
          a.peakFresh = false;

          if (school.id === gameState.playerSchoolId && delta !== 0) {
            improvers.push({ a, delta, why });
          }
        });
      });
    });

    improvers.sort((x, y) => y.delta - x.delta);
    const up = improvers.filter((x) => x.delta > 0).slice(0, 3);
    const down = improvers.filter((x) => x.delta <= -2).slice(0, 2);
    if (up.length) {
      gameState.logNews(`Offseason report: ${up.map((x) => `${x.a.fullName} +${x.delta}`).join(', ')} led the summer improvement.`);
    }
    down.forEach((x) => {
      gameState.logNews(`Offseason concern: ${x.a.fullName} regressed over the summer (${x.delta} overall)${x.why ? ` — ${x.why.toLowerCase()}` : ''}.`);
    });

    // Publish the full progression report (Section 11): sorted biggest gain
    // first, stamped with the NEW season's year (rolloverYear increments the
    // year before calling us), surfaced on the dashboard before Week 1.
    report.sort((x, y) => (y.after - y.before) - (x.after - x.before));
    gameState.offseasonReport = { year: gameState.year, entries: report };
  }

  /*
   * Ideal mileage (Update 23): the most volume a runner's body can absorb
   * right now — their durable limit, less a small cushion because fatigue
   * and fitness move that limit week to week — trimmed for the season's
   * phase: a championship taper (conference through nationals) and lighter
   * offseason maintenance. Every runner gets their own number.
   */
  function idealMileage(gameState, athlete) {
    let m = safeMileage(athlete) - 3;
    const week = gameState.week;
    if (week >= CAL.OFFSEASON_START) m *= 0.8;
    // Championship weeks get a race-week trim only — the season's one taper
    // is the coach's call, through the Championship Taper preset (Update 25).
    else if (week >= CAL.CONFERENCE_WEEK && week <= CAL.NATIONAL_WEEK) m *= 0.88;
    m = Math.min(m, rampLimit(athlete));
    // Ideal Mileage never spends the peak by accident.
    if (week <= CAL.NATIONAL_WEEK) m = Math.max(m, (athlete.chronicMileage || m) * TAPER_RATIO + 3); // build gradually — no load spikes (Update 25)
    return Utils.clamp(Math.round(m), D.MILEAGE.MIN, D.MILEAGE.MAX);
  }

  // Set every runner (one squad, or both when gender is null) on the
  // player's roster to their ideal mileage. Returns how many were set.
  function applyIdealMileage(gameState, gender = null) {
    const t = gameState.training;
    t.mileageOverrides = t.mileageOverrides || {};
    let n = 0;
    (gender ? [gender] : ['M', 'W']).forEach((g) => {
      gameState.getRoster(gameState.playerSchoolId, g).forEach((a) => {
        const v = idealMileage(gameState, a);
        if (t.mileage && v === t.mileage[g]) delete t.mileageOverrides[a.id];
        else t.mileageOverrides[a.id] = v;
        n++;
      });
    });
    return n;
  }

  // Race readiness (used by the race engine, shown in the UI): fitness,
  // freshness, and race sharpness in one number.
  function readiness(athlete) {
    return Math.round(Utils.clamp(
      athlete.fitness * 0.50 + (100 - athlete.fatigue) * 0.30 + Math.min(100, formScore(athlete)) * 0.20,
      0, 100));
  }

  window.XCD.engine.Training = {
    processWeek,
    processWeekSteps,
    planIsAuto,
    setPlanAuto,
    startAutoPlans,
    refreshAutoPlans,
    offseasonDevelopment,
    defaultPlan,
    idealPlanForPhase,
    philoFatigueRelief,
    normalizePlan,
    withRaceDay,
    runInCost,
    runInIssues,
    raceRunIn,
    highSchoolMileage,
    meetThisWeek,
    expectedRacers,
    aiPlan,
    aiMileage,
    mileageFor,
    mileageMeta,
    adaptedMiles,
    summerBaseMult,
    qualityCredit,
    qualityStale,
    VOLUME,
    projectedFatigue,
    safeMileage,
    idealMileage,
    applyIdealMileage,
    planMetaFor,
    readiness,
    squadCulture,
    devProfileMult,
    growthOutlook,
    foundationBoost,
    PROG,
    RESPONSE,
    trainingAgeOf,
    attrRate,
    growthDrive,
    rawBoost,
    responseRead,
    rollYearQuality,
    YEAR_Q,
    bankSetback,
    transitionMult,
    yearMult,
    lowEnergyRisk,
    LOW_ENERGY,
    OVERREACH,
    careerInjuryDevMult,
    majorInjuryCount,
    recordCareerInjury,
    MAJOR_INJURY_WEEKS,
    loadSpike,
    rampLimit,
    formScore,
    sharpCeiling,
    squadForm,
    isTaperWeek,
    DOWN_WEEK,
    ABSORB,
    downWeekStatus,
    setDownWeek,
    peakUsed,
    TAPER_RATIO,
    injuryDeficitOverall,
    philosophyEffect,
    coachCraft,
    cpuPeakPlan,
    seasonStyle,
    MEET_WEEKS,
    CPU_DEV_BASE,
    cpuDevMult
  };
})();
