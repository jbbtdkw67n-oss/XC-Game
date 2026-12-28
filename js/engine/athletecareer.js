/*
 * Athlete Career mode: the engine side of creating your runner (Phase 1).
 *
 * The creator screens build a `spec`; this module prices it against the
 * creation budget, validates it, previews the ratings it produces, and
 * finally builds the player's runner as a real recruit in the current
 * national class, so every CPU staff recruits them through the same
 * recruiting engine as everyone else.
 *
 *   AthleteCareer.defaultSpec()             a fresh spec
 *   AthleteCareer.cost(spec)                { spent, budget, left, lines }
 *   AthleteCareer.validate(spec)            [error messages]
 *   AthleteCareer.baseRatings(spec)         { physical, mental } before shifts
 *   AthleteCareer.previewRatings(spec)      { physical, mental, overall }
 *   AthleteCareer.buildPlayerRecruit(gs, spec, rng)
 *   AthleteCareer.has(athlete, key)         does this runner carry a tendency?
 *   AthleteCareer.applyTemplate(spec, key)  fill a spec from a quick-start template
 *   AthleteCareer.applyPriorities(spec)     college priorities → preference values
 *   AthleteCareer.targetDivisions(gsOrSpec) the divisions that recruit you (all three if unset)
 */
(function () {
  const D = window.XCD.data;
  const M = window.XCD.models;
  const Utils = window.XCD.core.Utils;
  const AC = () => D.ATHLETE_CAREER;

  const CORE = ['vo2Max', 'lactateThreshold', 'runningEconomy', 'stamina', 'speed'];
  const OVR_WEIGHTS = { vo2Max: 0.24, lactateThreshold: 0.18, runningEconomy: 0.18, stamina: 0.18, speed: 0.14, injuryResistance: 0.08 };

  function defaultSpec() {
    const prefs = {};
    AC().RECRUITING_PREFS.forEach((p) => { prefs[p.key] = p.def; });
    return {
      first: 'Jordan', last: 'Reyes', dynName: '',
      gender: 'M',
      appearance: { gender: 'M', skin: 2, hair: 5, hairStyle: 2, beard: 0, expression: 0, polo: 1 },
      hometownCity: 'Eugene', hometownState: 'OR',
      major: 'Undecided',
      stars: 3,
      potential: 72,
      devType: 'normal',
      generational: false,
      running: [],
      personality: [],
      prefs,
      locationDir: 'any',
      targetDivisions: AC().DIVISIONS.slice(),
      shifts: { physical: {}, mental: {} },
      sandbox: false
    };
  }

  // Generational talent overrides stars, potential and development type.
  function effective(spec) {
    if (!spec.generational) return spec;
    const G = AC().GENERATIONAL;
    return Object.assign({}, spec, { stars: G.stars, potential: G.potential, devType: G.devType });
  }

  function tendencyDefs(spec) {
    const R = AC().RUNNING_TENDENCIES, P = AC().PERSONALITY_TENDENCIES;
    return [
      ...(spec.running || []).map((k) => AC().byKey(R, k)).filter(Boolean),
      ...(spec.personality || []).map((k) => AC().byKey(P, k)).filter(Boolean)
    ];
  }

  /* ---------------- The creation budget ---------------- */
  function cost(spec) {
    const s = effective(spec);
    const lines = [];
    const star = AC().starInfo(s.stars);
    lines.push({ label: `${s.stars}-star recruit`, pts: star.cost });
    lines.push({ label: `Potential ${s.potential}`, pts: Math.round(AC().potentialCost(s.potential) * 10) / 10 });
    const dev = AC().devType(s.devType);
    if (dev.cost) lines.push({ label: dev.label, pts: dev.cost });
    if (spec.generational) lines.push({ label: AC().GENERATIONAL.label, pts: AC().GENERATIONAL.cost });
    tendencyDefs(spec).forEach((t) => { if (t.cost) lines.push({ label: t.label, pts: t.cost }); });
    const spent = Math.round(lines.reduce((t, l) => t + l.pts, 0) * 10) / 10;
    const budget = AC().BUDGET;
    return { spent, budget, left: Math.round((budget - spent) * 10) / 10, lines, sandbox: !!spec.sandbox };
  }

  /* ---------------- Ratings ---------------- */
  // The ratings a spec starts from, before the player's own shifts: the
  // star band's typical level, shaped by running and personality tendencies.
  function baseRatings(spec) {
    const s = effective(spec);
    const star = AC().starInfo(s.stars);
    const physical = {
      vo2Max: star.ovr, lactateThreshold: star.ovr, runningEconomy: star.ovr,
      stamina: star.ovr, speed: star.ovr,
      injuryResistance: 56 + s.stars * 2,
      hillAdaptation: 38
    };
    if (spec.generational) CORE.forEach((k) => { physical[k] = 83; });
    const mental = AC().mentalBase(s.stars);
    if (spec.generational) {
      mental.workEthic = 90; mental.mentalToughness = 88; mental.raceIQ = 86; mental.consistency = 84;
    }
    tendencyDefs(spec).forEach((t) => {
      Object.entries(t.build || {}).forEach(([k, v]) => { physical[k] = (physical[k] || 50) + v; });
      Object.entries(t.mental || {}).forEach(([k, v]) => { mental[k] = (mental[k] || 50) + v; });
    });
    Object.keys(physical).forEach((k) => { physical[k] = Utils.clamp(Math.round(physical[k]), 8, 95); });
    Object.keys(mental).forEach((k) => { mental[k] = Utils.clamp(Math.round(mental[k]), 8, 99); });
    return { physical, mental };
  }

  function overallOf(r) {
    let t = 0;
    for (const k in OVR_WEIGHTS) t += (r[k] || 0) * OVR_WEIGHTS[k];
    return Math.round(Utils.clamp(t, 1, 99));
  }

  // Shifts are zero-sum within each group and capped per rating.
  function shiftsBalance(shifts) {
    return Object.values(shifts || {}).reduce((t, v) => t + (v || 0), 0);
  }

  function previewRatings(spec) {
    const base = baseRatings(spec);
    const cap = AC().SHIFT_MAX;
    const apply = (group, shifts, lo, hi) => {
      const out = {};
      Object.keys(group).forEach((k) => {
        const d = Utils.clamp((shifts && shifts[k]) || 0, -cap, cap);
        out[k] = Utils.clamp(group[k] + d, lo, hi);
      });
      return out;
    };
    const physical = apply(base.physical, spec.shifts && spec.shifts.physical, 5, 97);
    const mental = apply(base.mental, spec.shifts && spec.shifts.mental, 5, 99);
    return { physical, mental, overall: overallOf(physical), base };
  }

  /* ---------------- Validation ---------------- */
  function validate(spec) {
    const errors = [];
    const s = effective(spec);
    const all = tendencyDefs(spec);
    const keys = new Set([...(spec.running || []), ...(spec.personality || [])]);
    all.forEach((t) => (t.conflicts || []).forEach((c) => {
      if (keys.has(c) && t.key < c) {
        const other = all.find((x) => x.key === c);
        errors.push(`${t.label} and ${other ? other.label : c} can't be combined.`);
      }
    }));
    const preview = previewRatings(spec);
    if (!spec.generational && s.potential < preview.overall + 2) {
      errors.push(`Potential must be at least ${preview.overall + 2}: your ceiling can't sit below your current ability.`);
    }
    if (s.potential < AC().POTENTIAL_MIN || s.potential > AC().POTENTIAL_MAX) errors.push('Potential is out of range.');
    if (shiftsBalance(spec.shifts && spec.shifts.physical) !== 0) errors.push('Physical rating adjustments must balance out to zero.');
    if (shiftsBalance(spec.shifts && spec.shifts.mental) !== 0) errors.push('Mental rating adjustments must balance out to zero.');
    if (!spec.sandbox) {
      const c = cost(spec);
      if (c.left < 0) errors.push(`Over the creation budget by ${Math.abs(c.left)} points. Lower something, add a flaw, or turn on Sandbox.`);
    }
    if (!(spec.first || '').trim() || !(spec.last || '').trim()) errors.push('Your runner needs a first and last name.');
    if (!spec.hometownState) errors.push('Pick a home state.');
    const divs = spec.targetDivisions;
    if (divs && (!Array.isArray(divs) || !divs.length || divs.some((d) => !AC().DIVISIONS.includes(d)))) errors.push('Pick at least one division.');
    if (!(spec.hometownCity || '').trim()) errors.push('Pick your hometown.');
    return errors;
  }

  /* ---------------- Building the player's recruit ---------------- */
  // The composite (0.82 × overall + 0.18 × perceived potential) at the middle
  // of a star band in this real class, so the chosen star rating lands where
  // the national rankings put it.
  const BAND_MID = { 5: 0.005, 4: 0.035, 3: 0.16, 2: 0.46, 1: 0.83 };
  function bandComposite(gs, gender, stars) {
    const comps = Object.values(gs.world.recruits || {})
      .filter((r) => r.gender === gender && !r.isPlayerAthlete)
      .map((r) => r.currentOverall * 0.82 + (r.perceivedPotential ?? r.potential) * 0.18)
      .sort((a, b) => b - a);
    if (!comps.length) return null;
    const idx = Math.min(comps.length - 1, Math.floor(comps.length * (BAND_MID[stars] || 0.16)));
    return comps[idx];
  }

  // Raise or lower the five core ratings together until the overall hits
  // the target, keeping the shape the player built.
  function calibrate(rec, target) {
    for (let i = 0; i < 6; i++) {
      const gap = target - rec.recalculateOverall();
      if (!gap) break;
      const step = gap / 0.92; // the core five carry 92% of the overall weight
      CORE.forEach((k) => { rec[k] = Utils.clamp(Math.round(rec[k] + step), 5, 97); });
    }
    rec.recalculateOverall();
  }

  function prefsToRecruit(spec) {
    const imp = { playingTime: 50, development: 55, prestige: 50, location: 50, nil: 30, academics: 45, facilities: 55 };
    const motivations = [];
    AC().RECRUITING_PREFS.forEach((p) => {
      const v = Utils.clamp(Math.round((spec.prefs || {})[p.key] ?? p.def), 0, 100);
      if (p.importance) imp[p.importance] = Utils.clamp(v, 15, 100);
      if (p.motivation && v >= AC().MOTIVATION_THRESHOLD) motivations.push(p.motivation);
    });
    if (spec.locationDir === 'near' && ((spec.prefs || {}).location ?? 50) >= AC().MOTIVATION_THRESHOLD) motivations.push('homebody');
    if (spec.locationDir === 'any') imp.location = 15;
    return { importance: imp, motivations: Array.from(new Set(motivations)) };
  }

  function preferredDistanceFor(spec) {
    const run = spec.running || [];
    if (run.includes('speed') || run.includes('kicker')) return '5K';
    if (run.includes('aerobic') || run.includes('mileage')) return '10K';
    if (run.includes('hills')) return '8K';
    return 'All-Around';
  }

  function personalityLabelFor(spec) {
    const P = AC().PERSONALITY_TENDENCIES;
    const first = (spec.personality || []).map((k) => AC().byKey(P, k)).find(Boolean);
    return first ? first.personality : 'Grinder';
  }

  function buildPlayerRecruit(gs, spec, rng) {
    const s = effective(spec);
    const preview = previewRatings(spec);
    const gradYear = gs.year + 1;
    const { importance, motivations } = prefsToRecruit(spec);
    const region = (D.STATE_REGION && D.STATE_REGION[spec.hometownState]) || 'Midwest';
    const dev = AC().devType(s.devType);

    const rec = new M.Recruit({
      firstName: (spec.first || 'Jordan').trim(),
      lastName: (spec.last || 'Reyes').trim(),
      gender: spec.gender === 'W' ? 'W' : 'M',
      hometownCity: Utils.capitalize(spec.hometownCity || ''),
      hometownState: spec.hometownState || 'OR',
      region,
      classYear: 'Freshman',
      age: 17,
      heightIn: spec.gender === 'W' ? 65 : 70,
      weightLb: spec.gender === 'W' ? 115 : 138,
      major: AC().majorInfo(spec.major).key,
      ...preview.mental,
      raceIQProgress: 0,
      personality: personalityLabelFor(spec),
      preferredDistance: preferredDistanceFor(spec),
      preferredClimate: 'No Preference',
      preferredSchoolSize: 'No Preference',
      ...preview.physical,
      potential: s.potential,
      peakOverall: s.potential,
      fatigue: 5,
      morale: 75,
      devProfile: dev.profile,
      eligibilityRemaining: 5,
      source: 'HS',
      country: 'USA',
      gradYear,
      motivations,
      philosophyPref: null,
      parentsInfluence: 35,
      importance,
      decisionWeek: D.RECRUITING.SIGNING_WEEK,
      breakout: false,
      appearance: Object.assign({}, spec.appearance || {}, { gender: spec.gender === 'W' ? 'W' : 'M' }),
      tendencies: [...(spec.running || []), ...(spec.personality || [])],
      isPlayerAthlete: true
    });

    // Land the chosen star band in this year's real class.
    const comp = bandComposite(gs, rec.gender, s.stars);
    if (comp != null) {
      const target = Utils.clamp(Math.round((comp - 0.18 * s.potential) / 0.82), 10, Math.min(92, s.potential));
      calibrate(rec, target);
    }
    if (rec.potential < rec.currentOverall) { rec.potential = rec.currentOverall; rec.peakOverall = rec.potential; }
    rec.fitness = Utils.clamp(rec.currentOverall - 4, 10, 85);

    if (spec.generational) {
      rec.generational = true;
      rec.genProfile = 'complete';
      rec.potential = 99;
      rec.peakOverall = 99;
      rec.devProfile = 'legend';
    }

    rec.divisionPreference = divisionPreferenceFor(targetDivisions(spec));
    gs.world.recruits[rec.id] = rec;

    // Re-rank the class with the player in it, then pin the chosen stars.
    const pool = Object.values(gs.world.recruits).filter((r) => r.gender === rec.gender);
    window.XCD.engine.Recruiting.rerankPool(pool);
    rec.starRating = s.stars;
    window.XCD.engine.Recruiting.assignHsCredentialsFor(rec, pool, rng);
    return rec;
  }

  /*
   * Year rollover (after signees enroll): track where the player's runner is
   * in their career. Enrolling, or arriving at a new school, starts a stop.
   */
  function onRollover(gs) {
    const ac = gs.athleteCareer;
    if (!ac) return;
    // A transfer committed in the offseason portal moves now (Phase 5).
    if (window.XCD.engine.AthletePortal) window.XCD.engine.AthletePortal.onRollover(gs);
    const a = gs.world.athletes[gs.playerAthleteId];
    if (a && a.schoolId) {
      if (ac.schoolId !== a.schoolId) {
        const school = gs.getSchool(a.schoolId);
        ac.stops.push({ schoolId: a.schoolId, school: school ? school.name : '?', division: school ? (school.division || 'DI') : 'DI', startYear: gs.year });
        ac.schoolId = a.schoolId;
        gs.logNews(`${a.fullName} arrives on campus at ${school ? school.name : 'school'} as a ${a.classYear.toLowerCase()}.`);
      }
      const fromHs = ac.phase !== 'college';
      ac.phase = 'college';
      if (ac.recruiting && ac.recruiting.signed) ac.recruiting.signed.seen = true;
      // High-school decisions stay in high school: one still open settles now.
      if (fromHs && window.XCD.engine.AthleteLife && window.XCD.engine.AthleteLife.settleLeftover) window.XCD.engine.AthleteLife.settleLeftover(gs);
    } else if (!a && !(gs.world.recruits || {})[gs.playerAthleteId]) {
      ac.phase = ac.phase === 'college' ? 'graduated' : 'unsigned';
    }
    // Spring grades, initial eligibility (js/engine/athleteweek.js).
    if (window.XCD.engine.AthleteWeek) window.XCD.engine.AthleteWeek.onRollover(gs);
  }

  /*
   * A decision that must be made before the week can advance, or null:
   * Signing Day, until the runner commits (js/engine/athleterecruiting.js).
   */
  function blockingDecision(gs) {
    if (!gs || !gs.isAthlete || !gs.isAthlete()) return null;
    const AR = window.XCD.engine.AthleteRecruiting;
    const rec = AR ? AR.blockingDecision(gs) : null;
    if (rec) return rec;
    const Grad = window.XCD.engine.AthleteGrad;
    const grad = Grad ? Grad.blockingDecision(gs) : null;
    if (grad) return grad;
    const Coach = window.XCD.engine.AthleteCoach;
    return Coach ? Coach.blockingDecision(gs) : null;
  }

  function has(athlete, key) {
    return !!(athlete && athlete.tendencies && athlete.tendencies.includes(key));
  }

  /* ---------------- College priorities and templates (the creator) ---------------- */
  // The top priorities (up to three, in order) a spec's preference values
  // already express: the highest values at or above the motivation line.
  function prioritiesFromPrefs(prefs) {
    const T = AC().MOTIVATION_THRESHOLD;
    return AC().RECRUITING_PREFS
      .filter((p) => p.key !== 'location' && ((prefs || {})[p.key] ?? p.def) >= T)
      .sort((a, b) => ((prefs || {})[b.key] ?? b.def) - ((prefs || {})[a.key] ?? a.def))
      .slice(0, AC().PRIORITY_PICKS)
      .map((p) => p.key);
  }

  // Write `spec.priorities` and `spec.locationDir` into `spec.prefs`: picks
  // at 95 / 85 / 75, everything else at its default, and Distance From Home
  // high when a direction was chosen.
  function applyPriorities(spec) {
    const picks = (spec.priorities || []).filter((k) => k !== 'location').slice(0, AC().PRIORITY_PICKS);
    spec.priorities = picks;
    const prefs = {};
    AC().RECRUITING_PREFS.forEach((p) => { prefs[p.key] = p.def; });
    picks.forEach((k, i) => { if (k in prefs) prefs[k] = AC().PRIORITY_VALUES[i]; });
    prefs.location = spec.locationDir === 'near' || spec.locationDir === 'far' ? AC().LOCATION_VALUE : AC().RECRUITING_PREFS.find((p) => p.key === 'location').def;
    spec.prefs = prefs;
    return spec;
  }

  // Fill Talent, Style and College from a quick-start template. Name,
  // gender, hometown, major and look are kept.
  function applyTemplate(spec, key) {
    const t = (AC().TEMPLATES || []).find((x) => x.key === key);
    if (!t) return spec;
    const v = t.set;
    spec.stars = v.stars;
    spec.potential = v.potential;
    spec.devType = v.devType;
    spec.generational = false;
    spec.running = (v.running || []).slice();
    spec.personality = (v.personality || []).slice();
    spec.priorities = (v.priorities || []).slice();
    spec.locationDir = v.locationDir || 'any';
    spec.shifts = { physical: {}, mental: {} };
    if (v.targetDivisions) spec.targetDivisions = v.targetDivisions.slice();
    spec.template = t.key;
    return applyPriorities(spec);
  }

  // The divisions that recruit the runner, from a game or a spec. Old saves
  // (and specs without the list) hear from all three.
  function targetDivisions(gsOrSpec) {
    const spec = gsOrSpec && gsOrSpec.athleteCareer ? gsOrSpec.athleteCareer.spec : gsOrSpec;
    const list = spec && Array.isArray(spec.targetDivisions) ? spec.targetDivisions.filter((d) => AC().DIVISIONS.includes(d)) : [];
    return list.length ? AC().DIVISIONS.filter((d) => list.includes(d)) : AC().DIVISIONS.slice();
  }

  // The CPU side of the runner's own recruit: a runner who only wants one
  // lower division reads like a recruit who prefers it.
  function divisionPreferenceFor(divs) {
    const low = divs.filter((d) => d !== 'DI');
    return !divs.includes('DI') && low.length === 1 ? low[0] : null;
  }

  window.XCD.engine.AthleteCareer = {
    targetDivisions, divisionPreferenceFor,
    defaultSpec, effective, cost, validate, baseRatings, previewRatings,
    buildPlayerRecruit, has, overallOf, onRollover, blockingDecision,
    prioritiesFromPrefs, applyPriorities, applyTemplate
  };
})();
