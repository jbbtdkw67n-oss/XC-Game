/*
 * XC Dynasty - Athlete Career, Phase 3: the runner's week.
 *
 * Everything the player decides about their own runner from week to week,
 * high school and college alike:
 *
 *   - The time budget: a free week split between Academics, Running and
 *     Social (shares sum to 100). It persists until changed and applies
 *     all year. Running speeds development (and adds fatigue and injury
 *     risk), Academics drives the GPA, Social keeps morale up and builds
 *     bonds with the team. Personality tendencies change how each share
 *     lands, and a week with no life outside work starts a burnout clock.
 *   - Academics: a weekly grade from study time, the Academics rating, the
 *     major's difficulty and fatigue rolls into a semester GPA. Fall grades
 *     post before conference week, spring grades at the year rollover. A
 *     semester under 2.0 makes the runner academically ineligible: a failed
 *     fall costs the postseason, a failed spring costs next fall until the
 *     midterm report. A freshman who left high school under 2.3 sits until
 *     midterms too.
 *   - The coach's plan: follow it, push harder, ease off, or do your own
 *     thing with a chosen focus. The choice shapes this week's training and
 *     is remembered (buy-in) for the coach relationship.
 *   - Race strategy: run the coach's race plan or your own; a plan that
 *     suits your running tendencies adds a small edge.
 *
 * State lives on gs.athleteCareer.life. Hooks: Training (per-runner plan and
 * mileage, summer development), Races (race tactic, eligibility), GameState
 * (processWeek after training; onRollover through AthleteCareer.onRollover).
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};
  const Utils = window.XCD.core.Utils;
  const AC = () => window.XCD.data.ATHLETE_CAREER;
  const CAL = () => window.XCD.data.CALENDAR;
  const Events = () => window.XCD.engine.Events;
  // Your own race plan, against a team philosophy (see raceTactic).
  const OWN_PLAN_EARLY = 1.8;
  const OWN_PLAN_PACK = 1.5;
  const OWN_AGGRESSIVE_RESERVE = 0.07;

  /* ---------------- state ---------------- */
  function state(gs) {
    const ac = gs && gs.athleteCareer;
    if (!ac) return null;
    if (!ac.life) {
      const p = AC().TIME_PRESETS[0];
      ac.life = {
        budget: { academics: p.academics, running: p.running, social: p.social },
        preset: p.key,
        training: { choice: 'follow', focus: 'aerobic' },
        raceStrategy: 'team',
        academics: { term: null, history: [], ineligible: null, midterm: null },
        buyIn: 60,
        counts: { follow: 0, push: 0, ease: 0, own: 0, raceTeam: 0, raceOwn: 0 },
        bond: 40,
        burnout: 0,
        springRun: { sum: 0, n: 0 },
        lastPlan: null,
        log: []
      };
    }
    return ac.life;
  }

  function runner(gs) {
    const id = gs.playerAthleteId;
    return (gs.world.athletes || {})[id] || (gs.world.recruits || {})[id] || null;
  }

  function active(gs) {
    return !!(gs && gs.isAthlete && gs.isAthlete() && gs.athleteCareer && runner(gs));
  }

  function inCollege(gs) {
    const a = gs.world.athletes[gs.playerAthleteId];
    return !!(a && a.schoolId);
  }

  function isPlayer(gs, a) {
    return !!(a && gs && gs.playerAthleteId && a.id === gs.playerAthleteId);
  }

  function tend(a, key) {
    return !!(a && a.tendencies && a.tendencies.includes(key));
  }

  /* ---------------- the time budget ---------------- */
  // Normalize three shares to multiples of TIME_STEP, each >= TIME_MIN,
  // summing to 100.
  function normalizeBudget(b) {
    const step = AC().TIME_STEP, min = AC().TIME_MIN;
    const keys = ['academics', 'running', 'social'];
    const raw = keys.map((k) => Math.max(0, Number(b && b[k]) || 0));
    const tot = raw.reduce((t, v) => t + v, 0) || 1;
    let vals = raw.map((v) => Math.max(min, Math.round((v / tot) * 100 / step) * step));
    // Fix the rounding drift on the largest share(s).
    let diff = 100 - vals.reduce((t, v) => t + v, 0);
    let guard = 0;
    while (diff !== 0 && guard++ < 40) {
      const order = vals.map((v, i) => i).sort((x, y) => (diff > 0 ? vals[x] - vals[y] : vals[y] - vals[x]));
      const i = diff > 0 ? order[0] : order.find((j) => vals[j] - step >= min);
      if (i == null) break;
      vals[i] += diff > 0 ? step : -step;
      diff += diff > 0 ? -step : step;
    }
    return { academics: vals[0], running: vals[1], social: vals[2] };
  }

  // Set one share and rebalance the other two in proportion.
  function setShare(gs, key, value) {
    const life = state(gs);
    if (!life || !['academics', 'running', 'social'].includes(key)) return null;
    const min = AC().TIME_MIN;
    const v = Utils.clamp(Math.round(Number(value) / AC().TIME_STEP) * AC().TIME_STEP, min, 100 - 2 * min);
    const others = ['academics', 'running', 'social'].filter((k) => k !== key);
    const rest = 100 - v;
    const curr = others.map((k) => life.budget[k]);
    const sum = curr[0] + curr[1] || 1;
    const b = {};
    b[key] = v;
    b[others[0]] = Math.max(min, rest * (curr[0] / sum));
    b[others[1]] = Math.max(min, rest - b[others[0]]);
    // Normalize the two others while pinning the chosen share.
    const n = normalizeBudget(b);
    if (n[key] !== v) {
      const delta = n[key] - v;
      n[key] = v;
      const big = n[others[0]] >= n[others[1]] ? others[0] : others[1];
      n[big] += delta;
    }
    life.budget = n;
    applyFloor(gs);
    life.preset = matchPreset(life.budget);
    return life.budget;
  }

  function setBudget(gs, b) {
    const life = state(gs);
    if (!life) return null;
    life.budget = normalizeBudget(b);
    applyFloor(gs);
    life.preset = matchPreset(life.budget);
    return life.budget;
  }

  // Academic probation's study plan: the academics share can't drop under
  // the floor (35%, or 25% with an academic coach) until it clears.
  function studyFloor(gs) {
    const L = state(gs);
    const pr = L && L.academics.probation;
    if (!pr) return 0;
    const Life = window.XCD.engine.AthleteLife;
    const coached = Life && Life.hasPerk && Life.hasPerk(gs, 'acadcoach');
    return coached ? AC().ACADEMICS.PROBATION_FLOOR_COACHED : AC().ACADEMICS.PROBATION_FLOOR;
  }
  function applyFloor(gs) {
    const life = state(gs);
    const f = studyFloor(gs);
    const b = life.budget;
    if (!f || b.academics >= f) return false;
    let need = f - b.academics;
    const min = AC().TIME_MIN;
    // Take the time from the bigger of running and social first.
    ['running', 'social'].sort((x, y) => b[y] - b[x]).forEach((k) => {
      const give = Math.min(need, Math.max(0, b[k] - min));
      b[k] -= give; need -= give;
    });
    b.academics = f - need;
    life.preset = matchPreset(b);
    return true;
  }

  function applyPreset(gs, key) {
    const p = AC().TIME_PRESETS.find((x) => x.key === key);
    if (!p) return null;
    return setBudget(gs, p);
  }

  function matchPreset(b) {
    const p = AC().TIME_PRESETS.find((x) => x.academics === b.academics && x.running === b.running && x.social === b.social);
    return p ? p.key : 'custom';
  }

  /* ---------------- choices ---------------- */
  function setTraining(gs, choice, focus) {
    const life = state(gs);
    if (!life || !AC().TRAINING_CHOICES.some((c) => c.key === choice)) return false;
    life.training.choice = choice;
    if (focus && AC().TRAINING_FOCUS.some((f) => f.key === focus)) life.training.focus = focus;
    return true;
  }

  function setRaceStrategy(gs, key) {
    const life = state(gs);
    if (!life || !AC().RACE_STRATEGIES.some((s) => s.key === key)) return false;
    life.raceStrategy = key;
    return true;
  }

  function choiceInfo(gs) {
    const life = state(gs);
    const c = AC().TRAINING_CHOICES.find((x) => x.key === life.training.choice) || AC().TRAINING_CHOICES[0];
    const f = AC().TRAINING_FOCUS.find((x) => x.key === life.training.focus) || AC().TRAINING_FOCUS[0];
    return { choice: c, focus: f };
  }

  /* ---------------- training hook ---------------- */
  // Called by Training for the player's runner each in-season week with the
  // squad's plan meta and the runner's planned miles. Returns the adjusted
  // { meta, miles } (meta is a copy; the squad's stays untouched).
  // How far the player's own choices can move development (both ways).
  const DEV_CAP = 1.2;
  const DEV_FLOOR = 0.55;

  // The time you really have for each area: a campus job takes 20% of the
  // week from all three (Phase 5).
  function work(gs, b) {
    const Money = window.XCD.engine.AthleteMoney;
    const k = Money ? Money.timeScale(gs) : 1;
    if (k === 1) return b;
    return { academics: b.academics * k, running: b.running * k, social: b.social * k };
  }

  function trainingMods(gs, a, meta, miles, days) {
    const life = state(gs);
    if (!life || !isPlayer(gs, a)) return { meta, miles };
    const r = work(gs, life.budget).running;
    const { choice, focus } = choiceInfo(gs);
    const own = choice.key === 'own';
    const m = Object.assign({}, meta);
    let dev = (0.6 + r * 0.01) * choice.devMult;
    let fat = (r - 35) * 0.08 + choice.fatigue;
    let inj = (r > 55 ? 1 + (r - 55) * 0.02 : 1) * choice.injuryMult;
    if (own) {
      dev *= focus.devMult || 1;
      fat += focus.fatigue || 0;
      inj *= focus.injuryMult || 1;
      if (focus.weights && Object.keys(focus.weights).length) m.focusWeights = focus.weights;
    }
    // Personality: coachable runners get more out of the plan, independent
    // ones out of their own; hard workers carry a heavy week better.
    if (choice.key === 'follow' && tend(a, 'coachable')) dev *= 1.05;
    if (own && tend(a, 'independent')) dev *= 1.08;
    if (choice.key === 'push' && tend(a, 'hardworking')) inj *= 0.9;
    if (choice.key === 'push' && tend(a, 'laidback')) dev *= 0.95;
    // Off-course life (Phase 4): dilemmas and NIL purchases.
    const Life = window.XCD.engine.AthleteLife;
    if (Life) { dev *= Life.devMod(gs); inj *= Life.injMod(gs); }
    // A training partner who pushes you.
    const Team = window.XCD.engine.AthleteTeam;
    if (Team) dev *= Team.devMod(gs);
    // Your coach (Phase 5): trust shapes the plan.
    const Coach = window.XCD.engine.AthleteCoach;
    if (Coach) dev *= Coach.devMult(gs, a);
    // Parity with CPU runners: choices trade development against fatigue,
    // injuries, grades and the coach, but they never stack into an edge no
    // CPU runner could have. The player's runner develops on the same
    // engine, within the range CPU training produces.
    dev = Utils.clamp(dev, DEV_FLOOR, DEV_CAP);
    m.devMult = (m.devMult ?? 1) * dev;
    m.fatigue = (m.fatigue || 0) + fat;
    m.injuryMult = (m.injuryMult ?? 1) * inj;
    const outMiles = Math.max(10, Math.round(miles * (0.85 + r * 0.0045) * choice.miles * (own && focus.key === 'recovery' ? 0.7 : 1)));
    life.lastPlan = { y: gs.year, w: gs.week, days: days || null, miles: outMiles, teamMiles: miles, label: meta.quality ? meta.quality.label : null, choice: choice.key, focus: own ? focus.key : null };
    // Buy-in: the coach notices what you do with the plan.
    life.counts[choice.key] = (life.counts[choice.key] || 0) + 1;
    const comp = Coach ? Coach.compliance(gs, choice.key, choice.compliance) : choice.compliance;
    life.buyIn = Utils.clamp(life.buyIn + comp, 0, 100);
    return { meta: m, miles: outMiles };
  }

  // Summer development multiplier from the running share over the spring.
  function summerMult(gs, a) {
    const life = state(gs);
    if (!life || !isPlayer(gs, a)) return 1;
    const avg = life.springRun.n ? life.springRun.sum / life.springRun.n : work(gs, life.budget).running;
    const Life = window.XCD.engine.AthleteLife;
    return Utils.clamp((0.7 + avg * 0.0085) * (Life ? Life.summerMod(gs) : 1), DEV_FLOOR, DEV_CAP);
  }

  /* ---------------- race hooks ---------------- */
  function raceTactic(gs, a, teamTactic) {
    const life = state(gs);
    if (!life || !isPlayer(gs, a) || life.raceStrategy === 'team') return teamTactic;
    const strat = AC().RACE_STRATEGIES.find((s) => s.key === life.raceStrategy);
    const D = window.XCD.data;
    const t = Object.assign({}, D.racePhilosophy(life.raceStrategy).tactic);
    // One runner's own plan is bolder than a team philosophy: going out hard
    // alone means really going (and really paying for it), and a
    // conservative start alone means truly sitting back. The early-race
    // levers are pushed further from neutral than a whole team would run.
    if (t.earlyPace) t.earlyPace = 1 + (t.earlyPace - 1) * OWN_PLAN_EARLY;
    if (t.packBias) t.packBias *= OWN_PLAN_PACK;
    // Going out hard on your own is a choice you make with your legs under
    // you: a little more in the tank than a whole team running that way, so
    // it isn't a near-certain fade for an ordinary runner.
    if (life.raceStrategy === 'aggressive') t.reserveBonus = (t.reserveBonus || 0) + OWN_AGGRESSIVE_RESERVE;
    if (strat && strat.fits && strat.fits.some((k) => tend(a, k))) {
      t.kick = (t.kick || 1) * 1.04;
      t.reserveBonus = (t.reserveBonus || 0) + 0.03;
    }
    return t;
  }

  function strategyFits(gs) {
    const life = state(gs), a = runner(gs);
    const strat = AC().RACE_STRATEGIES.find((s) => s.key === life.raceStrategy);
    return !!(strat && strat.fits && strat.fits.some((k) => tend(a, k)));
  }

  function isIneligible(gs, a) {
    if (!isPlayer(gs, a) || !gs.athleteCareer || !gs.athleteCareer.life) return false;
    return !!gs.athleteCareer.life.academics.ineligible;
  }

  /* ---------------- academics ---------------- */
  function majorDifficulty(gs) {
    const ac = gs.athleteCareer;
    if (!inCollege(gs)) return 2; // high school
    const a = runner(gs);
    const key = (a && a.major) || (ac.spec && ac.spec.major) || 'Undecided';
    return AC().majorInfo(key).difficulty;
  }

  // Expected weekly grade before noise (it can run past 4.0: a strong week
  // still has room for a bad day). A laptop counts as extra study time.
  function expectedGrade(gs, a, share) {
    const G = AC().ACADEMICS;
    const Life0 = window.XCD.engine.AthleteLife;
    const study = share + (Life0 && Life0.studyMod && gs.athleteCareer.social ? Life0.studyMod(gs) : 0);
    const ability = Utils.clamp(((a.academics ?? 55) - 30) / 70, 0, 1);
    const effort = 1 - Math.exp(-study / G.EFFORT_SCALE);
    let g = G.GRADE_BASE + G.GRADE_ABILITY * ability + G.GRADE_EFFORT * effort - G.GRADE_DIFFICULTY * (majorDifficulty(gs) - 2);
    if (tend(a, 'academic')) g += 0.15;
    if (tend(a, 'laidback')) g -= 0.08;
    if ((a.fatigue || 0) > 70) g -= 0.25;
    const Life = window.XCD.engine.AthleteLife;
    if (Life && gs.athleteCareer.social) g += Life.gradeMod(gs);
    if (life(gs).burnout >= 3) g -= 0.2;
    return Utils.clamp(g, 0, G.GRADE_CAP);
  }
  const life = (gs) => state(gs);

  function termKey(week) {
    return week <= AC().ACADEMICS.FALL_POST_WEEK ? 'fall' : 'spring';
  }

  // The semester grade: weekly work, with the exams counting 25%.
  function termGpa(t) {
    if (!t || !t.n) return null;
    const wk = t.sum / t.n;
    const ex = t.exam && t.exam.length ? t.exam.reduce((s, e) => s + e.grade, 0) / t.exam.length : null;
    const W = AC().ACADEMICS.EXAM_WEIGHT;
    return Math.round((ex == null ? wk : (1 - W) * wk + W * ex) * 100) / 100;
  }

  function currentTerm(gs, rng) {
    const A = state(gs).academics;
    const key = termKey(gs.week);
    const level = inCollege(gs) ? 'college' : 'hs';
    if (!A.term || A.term.key !== key || A.term.y !== gs.year || A.term.level !== level) {
      A.term = { y: gs.year, key, level, sum: 0, n: 0, exam: [], offset: Math.round((rng ? rng.gaussian(0, AC().ACADEMICS.TERM_SPREAD) : 0) * 100) / 100 };
    }
    if (!A.term.exam) A.term.exam = [];
    if (A.term.offset == null) A.term.offset = 0;
    return A.term;
  }

  /*
   * An exam: this week's expected grade plus the exam choice's effect, a
   * tutor's exam help (+0.2) and the exam prep course (+0.6, used up here).
   * Returns the exam row { w, kind, grade, effect, bonus }.
   */
  function recordExam(gs, effect, rng, kind) {
    const a = runner(gs);
    if (!a) return null;
    const t = currentTerm(gs, rng);
    const Life = window.XCD.engine.AthleteLife;
    const bonus = Life && Life.examBonus ? Life.examBonus(gs, true) : 0;
    const raw = expectedGrade(gs, a, work(gs, state(gs).budget).academics) + t.offset + (effect || 0) + bonus + (rng ? rng.gaussian(0, AC().ACADEMICS.WEEK_NOISE) : 0);
    const row = { w: gs.week, kind: kind || AC().ACADEMICS.EXAM_WEEKS[gs.week] || 'exam', grade: AC().gradePoints(raw), effect: Math.round((effect || 0) * 100) / 100, bonus };
    t.exam.push(row);
    return row;
  }

  // The semester grade if this exam goes with `effect`: the weeks so far,
  // the rest at the expected grade, and the other exams at the expected grade.
  function projectTerm(gs, effect, extraBonus, extraWeekly) {
    const a = runner(gs);
    const L = state(gs);
    if (!a) return null;
    const t = L.academics.term && L.academics.term.y === gs.year && L.academics.term.key === termKey(gs.week) ? L.academics.term : { sum: 0, n: 0, exam: [], offset: 0 };
    const exp = expectedGrade(gs, a, work(gs, L.budget).academics) + (t.offset || 0) + (extraWeekly || 0);
    const pts = AC().gradePoints;
    const fall = termKey(gs.week) === 'fall';
    const weeks = fall ? AC().ACADEMICS.FALL_POST_WEEK : CAL().WEEKS_PER_YEAR - AC().ACADEMICS.FALL_POST_WEEK;
    const left = Math.max(0, weeks - t.n);
    const wk = (t.sum + Math.min(4, Math.max(0, exp)) * left) / Math.max(1, t.n + left);
    const Life = window.XCD.engine.AthleteLife;
    const bonus = (Life && Life.examBonus ? Life.examBonus(gs, false) : 0) + (extraBonus || 0);
    const exams = t.exam.map((e) => e.grade).concat([pts(exp + (effect || 0) + bonus)]);
    if (exams.length < 2) exams.push(Math.min(4, Math.max(0, exp)));
    const ex = exams.reduce((s, v) => s + v, 0) / exams.length;
    const W = AC().ACADEMICS.EXAM_WEIGHT;
    return Math.round(((1 - W) * wk + W * ex) * 100) / 100;
  }

  function cumulative(gs, level) {
    const L = state(gs);
    const rows = L.academics.history.filter((h) => !level || h.level === level);
    if (!rows.length) return null;
    const cr = rows.reduce((t, h) => t + (h.credits || 15), 0);
    return Math.round((rows.reduce((t, h) => t + h.gpa * (h.credits || 15), 0) / cr) * 100) / 100;
  }

  function postTerm(gs, t) {
    const L = state(gs);
    const gpa = termGpa(t);
    if (gpa == null) return null;
    const row = { y: t.y, term: t.key, level: t.level, gpa, credits: AC().ACADEMICS.CREDITS };
    L.academics.history.push(row);
    return row;
  }

  function setIneligible(gs, reason, until) {
    const L = state(gs);
    const was = L.academics.ineligible;
    L.academics.ineligible = { reason, until, since: { y: gs.year, w: gs.week } };
    if (!was) {
      gs.logNews(`📚 Academic ineligibility: ${reason}. You can't race until ${untilLabel(until)}.`);
      Events().emit(gs, 'athlete:ineligible', { reason, until: untilLabel(until) });
    }
  }

  /*
   * A posted college semester: under 2.0 puts you on probation the first
   * time (you still race) and makes you ineligible the second time; a 2.3
   * or better clears probation.
   */
  function judgeTerm(gs, row, failUntil, clearsUntil) {
    const A = state(gs).academics;
    const ACD = AC().ACADEMICS;
    const term = row.term === 'fall' ? 'fall' : 'spring';
    if (row.gpa < ACD.ELIGIBLE_GPA) {
      if (A.probation) {
        setIneligible(gs, `a second semester under 2.0 (${row.gpa.toFixed(2)} this ${term}) while on probation`, failUntil);
        A.probation.fails = (A.probation.fails || 1) + 1;
      } else {
        startProbation(gs, row);
      }
      return;
    }
    if (A.ineligible && A.ineligible.until === clearsUntil) clearIneligible(gs, `a ${row.gpa.toFixed(2)} ${term} GPA`);
    if (A.probation && row.gpa >= ACD.PROBATION_CLEAR) {
      A.probation = null;
      gs.logNews(`🎓 Off academic probation: a ${row.gpa.toFixed(2)} ${term} semester.`);
      Events().emit(gs, 'athlete:probation', { cleared: true, gpa: row.gpa });
    }
  }

  function startProbation(gs, row) {
    const A = state(gs).academics;
    const ACD = AC().ACADEMICS;
    A.probation = { since: { y: gs.year, w: gs.week, term: row.term }, gpa: row.gpa, fails: 1 };
    applyFloor(gs);
    // The coach isn't thrilled: probation costs relationship (at least a
    // point unless it is already at the floor, more under a coach who holds a
    // grudge). The change the runner took is kept on the probation record
    // and told in the notice.
    const C = window.XCD.engine.AthleteCoach;
    const a = gs.getPlayerAthlete && gs.getPlayerAthlete();
    if (a && C && C.coachFx && C.active && C.active(gs)) {
      const before = a.coachRelationship ?? 60;
      C.coachFx(gs, { rel: -4 }, null, []);
      A.probation.coachHit = Math.round(((a.coachRelationship ?? 60) - before) * 100) / 100;
    }
    gs.logNews(`📚 Academic probation: a ${row.gpa.toFixed(2)} ${row.term} semester. You can still race, but another semester under 2.0 makes you ineligible.`);
    Events().emit(gs, 'athlete:probation', { gpa: row.gpa, floor: studyFloor(gs), clear: ACD.PROBATION_CLEAR, coachHit: A.probation.coachHit || 0 });
  }

  function clearIneligible(gs, why) {
    const L = state(gs);
    if (!L.academics.ineligible) return;
    L.academics.ineligible = null;
    gs.logNews(`✅ Back in good standing: ${why}. You're eligible to race again.`);
    Events().emit(gs, 'athlete:reinstated', { why });
  }

  function untilLabel(until) {
    return until === 'midterm' ? 'the fall midterm report (if your grades are up)'
      : until === 'fallPost' ? 'fall grades post (if you pass)'
      : 'spring grades post (if you pass)';
  }

  function academicsWeek(gs, a, rng) {
    const L = state(gs);
    const A = L.academics;
    applyFloor(gs);
    const share = work(gs, L.budget).academics;
    const key = termKey(gs.week);
    const level = inCollege(gs) ? 'college' : 'hs';
    const t = currentTerm(gs, rng);
    // A week graded like a transcript: A 4.0, A− 3.7, B+ 3.3 ...
    const g = AC().gradePoints(expectedGrade(gs, a, share) + t.offset + rng.gaussian(0, AC().ACADEMICS.WEEK_NOISE));
    t.sum += g;
    t.n += 1;
    // An academic coach: +1 Academics every third week of the semester.
    const Life = window.XCD.engine.AthleteLife;
    const coachWeeks = Life && Life.perkWeeks ? Life.perkWeeks(gs, 'acadcoach') : null;
    if (coachWeeks && coachWeeks % 3 === 0 && (a.academics ?? 55) < 99) a.academics = (a.academics ?? 55) + 1;
    // Study time slowly sharpens (or dulls) the Academics rating.
    if (share >= 45 && rng.bool(0.08) && (a.academics ?? 55) < 95) a.academics = (a.academics ?? 55) + 1;
    else if (share <= 15 && rng.bool(0.04) && (a.academics ?? 55) > 25) a.academics = (a.academics ?? 55) - 1;
    const ACD = AC().ACADEMICS;
    // Midterm progress reports, fall and spring.
    if ((gs.week === ACD.MIDTERM_WEEK && key === 'fall') || (gs.week === ACD.SPRING_MIDTERM_WEEK && key === 'spring')) {
      const mid = termGpa(A.term);
      A.midterm = { y: gs.year, gpa: mid, level, term: key };
      const warn = mid < ACD.ELIGIBLE_GPA + 0.2 || (A.probation && mid < ACD.PROBATION_CLEAR);
      Events().emit(gs, 'athlete:grades', { kind: `${key === 'fall' ? 'Fall' : 'Spring'} midterm report`, gpa: mid, letter: AC().gpaLetter(mid), warn,
        note: A.probation ? (mid < ACD.ELIGIBLE_GPA ? 'You\'re on probation: another semester under 2.0 makes you ineligible.' : mid < ACD.PROBATION_CLEAR ? `You're on probation: a ${ACD.PROBATION_CLEAR.toFixed(1)} clears it.` : 'On track to clear probation.') : (warn && level === 'college' ? 'A semester under 2.0 puts you on academic probation.' : '') });
    }
    if (gs.week === ACD.MIDTERM_WEEK && key === 'fall') {
      const mid = termGpa(A.term);
      if (level === 'college' && A.ineligible && A.ineligible.until === 'midterm') {
        if (mid >= ACD.ELIGIBLE_GPA) clearIneligible(gs, `a ${mid.toFixed(2)} at midterms`);
        else { A.ineligible.until = 'fallPost'; gs.logNews(`📚 Midterms came back at ${mid.toFixed(2)}. Still ineligible until fall grades post.`); }
      }
    }
    // Fall grades post before conference week.
    if (gs.week === ACD.FALL_POST_WEEK && key === 'fall') {
      const row = postTerm(gs, A.term);
      if (row) {
        Events().emit(gs, 'athlete:grades', { kind: `${level === 'hs' ? 'Senior fall' : 'Fall semester'} grades`, gpa: row.gpa, letter: AC().gpaLetter(row.gpa), warn: row.gpa < ACD.ELIGIBLE_GPA });
        if (level === 'college') judgeTerm(gs, row, 'springPost', 'fallPost');
      }
    }
  }

  /* ---------------- the week ---------------- */
  // Runs after Training each week (before the week number advances).
  function processWeek(gs, rng) {
    if (!active(gs)) return;
    const L = state(gs);
    const a = runner(gs);
    const college = inCollege(gs);
    const raw = L.budget;
    const b = work(gs, raw);

    // An exam question left unanswered settles before the week's grades.
    const Life = window.XCD.engine.AthleteLife;
    if (Life && Life.settleExam) Life.settleExam(gs);

    academicsWeek(gs, a, rng);

    // Social life and personality.
    let mor = (b.social - 22) * 0.06;
    if (tend(a, 'social')) mor += b.social < 25 ? -1 : b.social >= 35 ? 0.5 : 0;
    if (tend(a, 'introverted')) mor += b.social > 40 ? -0.8 : b.social < 15 ? 0.6 : 0;
    if (tend(a, 'academic') && b.academics >= 40) mor += 0.5;
    if ((tend(a, 'hardworking') || tend(a, 'disciplined')) && b.running >= 50) mor += 0.5;
    if (tend(a, 'laidback') && b.running >= 60) mor -= 0.7;
    // Burnout: weeks with no life outside work and study.
    if (raw.social <= 10 && raw.running + raw.academics >= 85) L.burnout = Math.min(8, L.burnout + 1);
    else L.burnout = Math.max(0, L.burnout - 1);
    if (L.burnout === 3) {
      gs.logNews(`🥵 ${a.fullName} is running on empty: weeks without a break are catching up.`);
      Events().emit(gs, 'athlete:burnout', {});
    }
    if (L.burnout >= 3) {
      mor -= 1.5;
      if (college) a.fatigue = Utils.clamp((a.fatigue || 0) + 3, 0, 100);
    }
    a.morale = Utils.clamp((a.morale ?? 70) + mor, 0, 100);
    if (college) {
      if (b.social >= 40) a.fatigue = Utils.clamp((a.fatigue || 0) + 1.5, 0, 100);
      L.bond = Utils.clamp(L.bond + (b.social - 25) * 0.08, 0, 100);
      if (L.bond > 70 && b.social >= 30 && rng.bool(0.04) && (a.leadership ?? 50) < 95) a.leadership = (a.leadership ?? 50) + 1;
    }
    // High school: development, fitness, fatigue and injuries come from the
    // same weekly function every high-school recruit runs through
    // (HighSchool.developWeek); the time budget only shapes its inputs.
    // Spring running share feeds the summer.
    if (gs.week > CAL().NATIONAL_WEEK) { L.springRun.sum += b.running; L.springRun.n += 1; }

    afterRaces(gs, a, L);
    lineupNotice(gs, a);

    // The weekly log for My Runner.
    const term = L.academics.term;
    L.log.unshift({ y: gs.year, w: gs.week, ovr: Math.round(a.currentOverall * 10) / 10, morale: Math.round(a.morale), fatigue: Math.round(a.fatigue || 0), gpa: termGpa(term), choice: college ? L.training.choice : null });
    if (L.log.length > 24) L.log.length = 24;
  }

  // Count race-plan choices and note a missed championship.
  function afterRaces(gs, a, L) {
    if (!inCollege(gs) || !gs.season) return;
    const raced = a.raceLog && a.raceLog[0] && a.raceLog[0].y === gs.year && a.raceLog[0].w === gs.week;
    if (raced) {
      if (L.raceStrategy === 'team') { L.counts.raceTeam++; L.buyIn = Utils.clamp(L.buyIn + 0.5, 0, 100); }
      else { L.counts.raceOwn++; L.buyIn = Utils.clamp(L.buyIn - 1, 0, 100); }
      return;
    }
    const Races = window.XCD.engine.Races;
    const meet = (gs.season.byWeek[gs.week] || []).map((id) => gs.season.meets[id])
      .find((m) => m && m.schoolIds && m.schoolIds.includes(a.schoolId));
    if (!meet || a.injury) return;
    if (isIneligible(gs, a)) gs.logNews(`📚 ${meet.name}: academically ineligible, you watch from the team tent.`);
    else if (Races.isTopSevenMeet(meet)) gs.logNews(`🧢 ${meet.name}: you weren't in the Top 7 and watched from the sideline.`);
  }

  // The week before the championship stretch: did you make the Top 7?
  function lineupNotice(gs, a) {
    if (!inCollege(gs) || gs.week !== CAL().CONFERENCE_WEEK - 1) return;
    const school = gs.getSchool(a.schoolId);
    if (!school) return;
    const Races = window.XCD.engine.Races;
    const board = Races.seasonBoard(gs, school, a.gender);
    const rank = board.findIndex((r) => r.athlete.id === a.id) + 1;
    const made = Races.topSeven(gs, school, a.gender).some((x) => x.id === a.id);
    Events().emit(gs, 'athlete:lineup', { made, rank, ineligible: isIneligible(gs, a), injured: !!a.injury });
  }

  // Year rollover (called from AthleteCareer.onRollover, after enrollment).
  function onRollover(gs) {
    if (!gs.athleteCareer) return;
    const L = state(gs);
    const A = L.academics;
    const a = runner(gs);
    const ACD = AC().ACADEMICS;
    // Spring grades post.
    if (A.term && A.term.key === 'spring' && A.term.y === gs.year - 1) {
      const row = postTerm(gs, A.term);
      A.term = null;
      if (row) {
        Events().emit(gs, 'athlete:grades', { kind: `${row.level === 'hs' ? 'Senior spring' : 'Spring semester'} grades`, gpa: row.gpa, letter: AC().gpaLetter(row.gpa), warn: row.level === 'college' && row.gpa < ACD.ELIGIBLE_GPA });
        if (row.level === 'college') judgeTerm(gs, row, 'midterm', 'springPost');
      }
    }
    // A freshman's initial eligibility: the high-school GPA.
    const enrolledNow = inCollege(gs) && !L.enrolledYear;
    if (enrolledNow) {
      L.enrolledYear = gs.year;
      const hs = cumulative(gs, 'hs');
      L.hsGpa = hs;
      if (hs != null && hs < ACD.QUALIFIER_GPA) {
        setIneligible(gs, `a ${hs.toFixed(2)} high-school GPA (2.3 needed to compete as a freshman)`, 'midterm');
      }
    }
    L.springRun = { sum: 0, n: 0 };
    if (a && !inCollege(gs)) L.bond = 40;
  }

  /* ---------------- read models for the UI ---------------- */
  function nextExam(gs) {
    const E = AC().ACADEMICS.EXAM_WEEKS;
    const w = Object.keys(E).map(Number).filter((x) => x >= gs.week).sort((x, y) => x - y)[0];
    return w ? { week: w, kind: E[w], weeksAway: w - gs.week } : null;
  }
  function academicsSummary(gs) {
    const L = state(gs);
    const A = L.academics;
    const a = runner(gs);
    const level = inCollege(gs) ? 'college' : 'hs';
    const cur = A.term && A.term.y === gs.year && A.term.level === level ? termGpa(A.term) : null;
    const projected = a ? Math.round(expectedGrade(gs, a, work(gs, L.budget).academics) * 100) / 100 : null;
    return {
      level,
      term: A.term ? A.term.key : termKey(gs.week),
      current: cur,
      projected,
      cumulative: cumulative(gs, level),
      hsGpa: L.hsGpa ?? cumulative(gs, 'hs'),
      history: A.history.slice(),
      midterm: A.midterm,
      ineligible: A.ineligible,
      untilLabel: A.ineligible ? untilLabel(A.ineligible.until) : null,
      probation: A.probation || null,
      studyFloor: studyFloor(gs),
      exams: cur != null && A.term && A.term.exam ? A.term.exam.slice() : [],
      nextExam: nextExam(gs),
      difficulty: majorDifficulty(gs),
      postWeek: AC().ACADEMICS.FALL_POST_WEEK
    };
  }

  // The runner's spot on their team's season-performance board.
  function teamSpot(gs) {
    const a = gs.world.athletes[gs.playerAthleteId];
    if (!a || !a.schoolId) return null;
    const school = gs.getSchool(a.schoolId);
    if (!school) return null;
    const Races = window.XCD.engine.Races;
    const board = Races.seasonBoard(gs, school, a.gender);
    const idx = board.findIndex((r) => r.athlete.id === a.id);
    const top7 = Races.topSeven(gs, school, a.gender).map((x) => x.id);
    const cut = board.filter((r) => top7.includes(r.athlete.id)).reduce((m, r) => Math.min(m, r.score), Infinity);
    return {
      rank: idx + 1, size: board.length, row: board[idx] || null,
      inTop7: top7.includes(a.id), cutScore: Number.isFinite(cut) ? cut : null,
      board: board.slice(0, 12).map((r, i) => ({ id: r.athlete.id, name: r.athlete.fullName, ovr: r.athlete.currentOverall, score: r.score, races: r.races, rank: i + 1, injured: !!r.athlete.injury, me: r.athlete.id === a.id, top7: top7.includes(r.athlete.id) }))
    };
  }

  // Effects of the current budget, for the UI.
  // What a split does each week: the current one, or any preset's.
  function budgetEffects(gs, split) {
    const L = state(gs);
    const a = runner(gs);
    const raw = split || L.budget;
    const b = work(gs, raw);
    const job = b !== raw;
    return {
      job,
      dev: Math.round((0.6 + b.running * 0.01) * 100),
      fatigue: Math.round(((b.running - 35) * 0.08 + (b.social >= 40 ? 1.5 : 0)) * 10) / 10,
      injury: Math.round((b.running > 55 ? 1 + (b.running - 55) * 0.02 : 1) * 100),
      gpa: a ? Math.round(expectedGrade(gs, a, b.academics) * 100) / 100 : null,
      morale: Math.round((b.social - 22) * 0.06 * 10) / 10,
      burnoutRisk: raw.social <= 10 && raw.running + raw.academics >= 85,
      hours: ['academics', 'running', 'social'].reduce((o, k) => { o[k] = Math.round(b[k] / 100 * AC().WEEK_HOURS); return o; }, job ? { work: Math.round(AC().WEEK_HOURS * (1 - window.XCD.engine.AthleteMoney.timeScale(gs))) } : {})
    };
  }

  window.XCD.engine.AthleteWeek = {
    state, active, inCollege,
    normalizeBudget, setShare, setBudget, applyPreset, matchPreset,
    setTraining, setRaceStrategy, choiceInfo, strategyFits,
    trainingMods, summerMult, raceTactic, isIneligible,
    processWeek, onRollover,
    academicsSummary, teamSpot, budgetEffects, expectedGrade,
    work, recordExam, projectTerm, termGpa, studyFloor, applyFloor, nextExam,
    _academicsWeek: academicsWeek, _judgeTerm: judgeTerm
  };
})();
