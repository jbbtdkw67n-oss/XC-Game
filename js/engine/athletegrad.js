/*
 * XC Dynasty - Athlete Career, Phase 7: graduation into coaching.
 *
 * Your runner uses all five seasons. After nationals in the final season,
 * programs offer a spot on their staff as an assistant coach (recruiting
 * coordinator). Every school you ran for makes an offer: your alma mater is
 * always an option. The rest come from programs near your alma mater's
 * prestige: a degree from a big program opens bigger doors, whatever your
 * times were.
 *
 * Pick one (with your coaching archetype and philosophies) before the last
 * week of the year. At the rollover the runner graduates into the record
 * books and the same dynasty carries on with you as that program's
 * assistant coach:
 *   - Coach ratings start at the standard levels for a new assistant
 *   - Every unspent athlete dynasty point becomes one coach dynasty point
 *   - Your alma mater, hometown and look carry over, and your running career
 *     stays on your coach profile and in My Career
 *
 * State: gs.athleteCareer.graduation = { offers[], chosen, setup, runner,
 *   y, w, done, coachId, points }
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};
  const Utils = window.XCD.core.Utils;
  const D = () => window.XCD.data;
  const CAL = () => window.XCD.data.CALENDAR;
  const Events = () => window.XCD.engine.Events;
  const W = () => CAL().WEEKS_PER_YEAR;
  const OFFERS = 4;

  function state(gs) { return (gs && gs.athleteCareer && gs.athleteCareer.graduation) || null; }
  function runner(gs) { return gs && gs.world ? gs.world.athletes[gs.playerAthleteId] || null : null; }

  // The runner's last college season: eligibility or the five-year clock runs
  // out at this rollover.
  function finalSeason(gs, a) {
    if (!a || !a.schoolId) return false;
    const school = gs.getSchool(a.schoolId);
    const elig = D().eligibilityFor && school ? D().eligibilityFor(school) : { clockYears: 5 };
    return a.eligibilityRemaining <= 1 || a.classYear === 'Graduate' || (a.yearsOnCampus || 1) + 1 > elig.clockYears;
  }

  function tierFor(prestige) {
    return prestige >= 85 ? 'Blue blood' : prestige >= 72 ? 'National power' : prestige >= 58 ? 'Strong program' : prestige >= 42 ? 'Solid program' : 'Building program';
  }

  /* ---------------- the runner, for the record ---------------- */
  function snapshot(gs) {
    const a = runner(gs);
    const ac = gs.athleteCareer;
    const g = state(gs);
    if (!a) return g ? g.runner : null;
    const hy = a.honorYears || {};
    return {
      athleteId: a.id, first: a.firstName, last: a.lastName, name: a.fullName, gender: a.gender, age: a.age,
      hometown: [a.hometownCity, a.hometownState].filter(Boolean).join(', '),
      appearance: a.appearance || (ac.spec && ac.spec.appearance) || null,
      stars: a.starRating || (ac.spec && ac.spec.stars) || null,
      stops: (ac.stops || []).map((s) => ({ school: s.school, schoolId: s.schoolId, division: s.division, startYear: s.startYear })),
      lastSchoolId: a.schoolId,
      lastSchool: (gs.getSchool(a.schoolId) || {}).name || '',
      overall: a.currentOverall, peak: Math.max(a.currentOverall || 0, ...((a.overallHistory || []).map((h) => h.overall))),
      potential: a.potential,
      careerStats: JSON.parse(JSON.stringify(a.careerStats || {})),
      honors: {
        allAmerican: (hy.allAmerican || []).length, natChamp: (hy.natChamp || []).length,
        confChamp: (hy.confChamp || []).length, allConference: (hy.allConference || []).length
      },
      accolades: (a.accolades || []).map((x) => ({ year: x.year, type: x.type, label: x.label, division: x.division || null })),
      gpa: (() => { const AW = window.XCD.engine.AthleteWeek; try { return AW ? AW.academicsSummary(gs).cumulative : null; } catch (e) { return null; } })(),
      transfers: (ac.transfers || []).filter((t) => t.outcome === 'transferred').length
    };
  }

  /* ---------------- offers ---------------- */
  function createOffers(gs) {
    const ac = gs.athleteCareer;
    const a = runner(gs);
    const lastId = (a && a.schoolId) || ac.schoolId;
    const almaIds = [...new Set((ac.stops || []).map((s) => s.schoolId).concat(lastId ? [lastId] : []))]
      .filter((id) => gs.getSchool(id));
    const almas = almaIds.map((id) => gs.getSchool(id));
    const base = almas.length ? Math.max(...almas.map((s) => s.prestige || 40)) : 45;
    const rng = new window.XCD.core.SeededRNG((gs.seed + gs.year * 131 + 77) >>> 0);
    // Doors open near your alma mater's standing: a little above it at
    // best, and down from there.
    const pool = Object.values(gs.world.schools)
      .filter((s) => !almaIds.includes(s.id) && (s.prestige || 40) <= base + 6 && (s.prestige || 40) >= base - 20)
      .map((s) => ({ s, w: Math.max(1, 30 - Math.abs((s.prestige || 40) - (base - 4))) + rng.float(0, 8) }));
    const picks = [];
    while (picks.length < OFFERS && pool.length) {
      const c = rng.weightedChoice(pool, (x) => x.w);
      pool.splice(pool.indexOf(c), 1);
      picks.push(c.s);
    }
    const offerFor = (s, alma) => {
      const head = gs.getCoach(s.coachId);
      const tp = head && D().trainingPhilosophy(head.trainingPhilosophy);
      return {
        schoolId: s.id, school: s.name, division: s.division || 'DI', conference: s.conference || '',
        prestige: Math.round(s.prestige || 0), tier: tierFor(s.prestige || 0), almaMater: !!alma,
        headCoach: head ? head.fullName : 'Vacant', headId: head ? head.id : null,
        headRatings: head ? { recruiting: Math.round(head.recruiting), training: Math.round(head.training), peaking: Math.round(head.peaking), culture: Math.round(head.culture) } : null,
        philosophy: tp ? tp.label : '',
        budget: Math.round((s.budget && s.budget.recruiting) || 0)
      };
    };
    const offers = almas.map((s) => offerFor(s, true)).concat(picks.map((s) => offerFor(s, false)))
      .sort((x, y) => (y.almaMater - x.almaMater) || (y.prestige - x.prestige));
    ac.graduation = {
      offers, chosen: null, setup: null, y: gs.year, w: gs.week, done: false,
      runner: snapshot(gs), basePrestige: Math.round(base)
    };
    gs.logNews(`🎓 ${a ? a.fullName : 'Your runner'} weighs coaching offers ahead of graduation: ${offers.map((o) => o.school).join(', ')}.`);
    Events().emit(gs, 'athlete:coachingOffers', { count: offers.length, alma: almas.map((s) => s.name) });
    return offers;
  }

  /* ---------------- the choice ---------------- */
  function defaultSetup() {
    return { archetype: 'Recruiter', trainingPhilosophy: 'balanced', racePhilosophy: 'even' };
  }

  function choose(gs, sid, setup) {
    const g = state(gs);
    if (!g || g.done) return { ok: false, message: 'No coaching offers to accept.' };
    const offer = g.offers.find((o) => o.schoolId === sid);
    if (!offer) return { ok: false, message: 'No offer from that program.' };
    const s = Object.assign(defaultSetup(), setup || {});
    if (!(D().COACH_ARCHETYPES || []).some((x) => x.key === s.archetype)) s.archetype = 'Recruiter';
    if (!D().trainingPhilosophy(s.trainingPhilosophy)) s.trainingPhilosophy = 'balanced';
    if (!D().racePhilosophy(s.racePhilosophy)) s.racePhilosophy = 'even';
    g.chosen = offer;
    g.setup = s;
    g.runner = snapshot(gs);
    const a = runner(gs);
    gs.logNews(`🧢 ${a ? a.fullName : g.runner.name} will join ${offer.school}'s staff as an assistant coach after graduation.`);
    // Already graduated (or out of the world)? Start now.
    if (!a) becomeCoach(gs);
    return { ok: true, offer, now: !a };
  }

  // A decision the week can't advance past: the last week of the final
  // year, or a graduate who hasn't picked yet.
  function blockingDecision(gs) {
    const g = state(gs);
    if (!g || g.done || g.chosen) return null;
    if (gs.week >= W() || !runner(gs)) {
      return { title: 'Choose your first coaching job', body: 'Your running career ends with this season. Pick a staff to join before the year rolls over.', screen: 'athgrad' };
    }
    return null;
  }

  /* ---------------- the week ---------------- */
  function processWeek(gs) {
    if (!gs.isAthlete || !gs.isAthlete()) return;
    const ac = gs.athleteCareer;
    const a = runner(gs);
    if (!ac || ac.phase !== 'college' || !a) return;
    const g = state(gs);
    if (!g && finalSeason(gs, a) && gs.week >= CAL().AWARDS_WEEK) createOffers(gs);
    else if (g && !g.done) g.runner = snapshot(gs);
  }

  // Right after the rollover: the runner has graduated; the coach begins.
  function afterRollover(gs) {
    if (!gs.isAthlete || !gs.isAthlete()) return;
    const ac = gs.athleteCareer;
    if (!ac || runner(gs) || ac.phase !== 'graduated') return;
    const g = state(gs);
    if (!g) {
      // Graduated without offers (an older save): make them now.
      if ((ac.stops || []).length) createOffers(gs);
      return;
    }
    if (g.chosen && !g.done) becomeCoach(gs);
  }

  /* ---------------- the switch ---------------- */
  function becomeCoach(gs) {
    const ac = gs.athleteCareer;
    const g = state(gs);
    if (!g || !g.chosen || g.done) return { ok: false };
    const Legacy = window.XCD.engine.Legacy;
    const M = window.XCD.models;
    const school = gs.getSchool(g.chosen.schoolId);
    if (!school) return { ok: false, message: 'That program no longer exists.' };
    const year = gs.year;
    const r = g.runner || {};
    const setup = g.setup || defaultSetup();

    // The assistant who held the chair moves on.
    const old = school.assistantId && gs.world.coaches[school.assistantId];
    if (old && !old.isPlayer) {
      Legacy.closeStint(gs, old, school, year, 'released');
      Legacy.recordRetiredCoach(gs, old, 'released');
      delete gs.world.coaches[old.id];
    }
    school.assistantId = null;

    const arch = (D().COACH_ARCHETYPES || []).find((x) => x.key === setup.archetype) || { key: 'Recruiter', rating: 'recruiting' };
    const gender = r.gender === 'W' ? 'W' : 'M';
    const coach = new M.Coach({
      firstName: r.first || 'Alex', lastName: r.last || 'Carter',
      age: Utils.clamp(Math.round((r.age || 22) + 1), 21, 30),
      hometown: r.hometown || '',
      almaMater: r.lastSchool || '',
      archetype: arch.key,
      portrait: '🧢',
      gender,
      appearance: r.appearance && r.appearance.skin !== undefined ? Object.assign({}, r.appearance, { gender }) : null,
      // The standard starting line for a new assistant coach.
      recruiting: 50, training: 50, peaking: 50, culture: 50,
      trainingPhilosophy: setup.trainingPhilosophy, racePhilosophy: setup.racePhilosophy,
      schoolId: school.id, role: 'Assistant', isPlayer: true, yearsAtSchool: 0
    });
    coach[arch.rating] = 64;
    coach.recruiting = Math.max(coach.recruiting, 58);
    coach.reputation = 12;
    // Saved athlete dynasty points carry over one for one.
    const P = ac.points;
    const saved = P ? Math.max(0, Math.round(P.balance || 0)) : 0;
    coach.upgradePoints = (coach.upgradePoints || 0) + saved;
    if (P) { P.converted = saved; P.balance = 0; }
    coach.formerRunner = {
      athleteId: r.athleteId, name: r.name, schools: (r.stops || []).map((s) => s.school),
      years: r.stops && r.stops.length ? [r.stops[0].startYear, year - 1] : null,
      honors: r.honors || {}, peak: r.peak || r.overall || null
    };
    gs.world.coaches[coach.id] = coach;
    school.assistantId = coach.id;

    // The dynasty is a coaching dynasty again.
    gs.playerRole = 'Assistant';
    gs.playerCoachId = coach.id;
    gs.playerSchoolId = school.id;
    Legacy.openStint(gs, coach, school, year);
    Legacy.linkStaff(gs, school, year);
    if (window.XCD.engine.Portal && window.XCD.engine.Portal.resetPlayerPortal) window.XCD.engine.Portal.resetPlayerPortal(gs, null, school.id);
    gs.career = {
      seasons: 0, conferenceTitles: 0, nationalTitles: 0,
      nationalsAppearances: 0, podiums: 0, bestFinish: null, awards: [],
      stops: [{ school: school.name, startYear: year, role: 'Assistant' }]
    };
    const Dd = D();
    gs.training.M = Dd.DEFAULT_WEEK_PLAN.slice();
    gs.training.W = Dd.DEFAULT_WEEK_PLAN.slice();
    gs.training.overrides = {};
    gs.training.mileage = { M: Dd.MILEAGE.DEFAULT.M, W: Dd.MILEAGE.DEFAULT.W };
    gs.training.mileageOverrides = {};
    gs.training.lineup = { M: { mode: 'season', ids: [], v: 2 }, W: { mode: 'season', ids: [], v: 2 } };
    gs.culture.captains = { M: [], W: [] };
    gs.recruiting.board = { M: [], W: [] };
    gs.recruiting.auto = false;
    gs.recruiting.budgetLeft = (school.budget && school.budget.recruiting) || 0;
    window.XCD.engine.Recruiting.startNewWeek(gs);
    gs.lastPlayerMeetId = null;
    gs.jobOffers = null;
    gs.weeklyFlow = { trainingConfirmed: true, recruitingDone: false };
    gs.week1 = window.XCD.engine.GameState.freshWeek1();
    gs.tutorial = null;

    g.done = true;
    g.coachId = coach.id;
    g.startYear = year;
    g.points = saved;
    ac.phase = 'coach';
    ac.coachIntro = { pending: true };
    const head = gs.getCoach(school.coachId);
    gs.logNews(`🧢 A NEW CHAPTER: ${coach.fullName}, ${r.lastSchool ? `a ${r.lastSchool} graduate` : 'a former college runner'}, joins ${school.name} as recruiting coordinator under head coach ${head ? head.fullName : 'the staff'}.`);
    Events().emit(gs, 'athlete:coaching', { school: school.name, points: saved });
    return { ok: true, coachId: coach.id };
  }

  /* ---------------- read model ---------------- */
  function view(gs) {
    const g = state(gs);
    if (!g) return null;
    return {
      offers: g.offers, chosen: g.chosen, setup: g.setup || defaultSetup(), done: g.done,
      runner: g.runner, basePrestige: g.basePrestige,
      points: (gs.athleteCareer.points && gs.athleteCareer.points.balance) || 0,
      weeksLeft: Math.max(0, W() - gs.week)
    };
  }

  window.XCD.engine.AthleteGrad = {
    state, finalSeason, createOffers, choose, blockingDecision, processWeek, afterRollover, becomeCoach, view, snapshot, tierFor
  };
})();
