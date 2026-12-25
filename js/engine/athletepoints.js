/*
 * XC Dynasty - Athlete Career, Phase 6: athlete dynasty points.
 *
 * Earning: every week the engine looks over the runner's record and pays
 * each accomplishment once: honors in the accolade ledger (titles,
 * All-American, Runner of the Year, NXN, course records, Academic
 * All-American), regular-season wins and podiums, a Dean's List term, a
 * season goal met with the coach, and overall milestones.
 *
 * Spending: +1 to a physical or mental rating. The price climbs with the
 * rating (1 point below 60, up to 8 at 90+). Your potential is the ceiling:
 * no rating goes more than a few points past it, and points can't lift your
 * overall above it.
 *
 * Saving: unspent points carry over; each becomes one coach dynasty point
 * when the runner starts coaching (Phase 7).
 *
 * State: gs.athleteCareer.points = { balance, earned, spent, bought{},
 *   paid{}, log[], seenYears }
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};
  const Utils = window.XCD.core.Utils;
  const AC = () => window.XCD.data.ATHLETE_CAREER;
  const CAL = () => window.XCD.data.CALENDAR;
  const Events = () => window.XCD.engine.Events;
  const W = () => CAL().WEEKS_PER_YEAR;
  const OVR_KEYS = ['vo2Max', 'lactateThreshold', 'runningEconomy', 'stamina', 'speed', 'injuryResistance'];

  function runner(gs) { return gs && gs.getPlayerAthlete ? gs.getPlayerAthlete() : null; }

  function state(gs) {
    const ac = gs && gs.athleteCareer;
    if (!ac) return null;
    if (!ac.points) ac.points = { balance: 0, earned: 0, spent: 0, bought: {}, paid: {}, log: [] };
    return ac.points;
  }

  function active(gs) {
    return !!(gs && gs.isAthlete && gs.isAthlete() && runner(gs) && gs.athleteCareer && gs.athleteCareer.phase !== 'graduated');
  }

  /* ---------------- earning ---------------- */
  function pay(gs, key, pts, icon, label, found) {
    const s = state(gs);
    if (s.paid[key] || !(pts > 0)) return;
    s.paid[key] = 1;
    s.balance += pts;
    s.earned += pts;
    const row = { y: gs.year, w: gs.week, pts, icon, label };
    s.log.unshift(row);
    if (s.log.length > 60) s.log.length = 60;
    if (found) found.push(row);
  }

  function scan(gs) {
    const a = runner(gs);
    if (!a) return [];
    const P = AC().POINTS;
    const found = [];
    // Honors.
    (a.accolades || []).forEach((h) => {
      const def = P.ACCOLADES[h.type];
      if (def) pay(gs, `acc:${h.type}:${h.year}:${h.label}`, def.pts, def.icon, String(h.label || def.label).replace('Course Course', 'Course'), found);
    });
    // Regular-season wins and podiums.
    const champ = CAL().CONFERENCE_WEEK;
    (a.raceLog || []).forEach((r) => {
      if (typeof r.p !== 'number' || r.w >= champ || r.p > 3) return;
      const win = r.p === 1;
      pay(gs, `race:${r.y}:${r.w}:${r.m}`, win ? P.RACE.win : P.RACE.podium, win ? '🥇' : '🥉', `${win ? 'Won' : `${Utils.ordinal ? Utils.ordinal(r.p) : '#' + r.p} at`} ${r.m}`, found);
    });
    // The championship Top 7.
    (a.raceLog || []).forEach((r) => {
      if (r.w === champ && r.y === gs.year) pay(gs, `squad:${r.y}`, P.CHAMP_SQUAD, '7️⃣', 'Raced the conference championship in the Top 7', found);
    });
    // A breakthrough season (checked once the season's racing is done).
    if (!a.isRecruit && gs.week >= W() - 1 && (a.seasonDev || 0) >= P.BREAKTHROUGH.gain) {
      pay(gs, `dev:${gs.year}`, P.BREAKTHROUGH.pts, '🚀', `Breakthrough season (+${Math.round(a.seasonDev)} overall)`, found);
    }
    // The Dean's List.
    const AW = window.XCD.engine.AthleteWeek;
    const L = AW && gs.athleteCareer.life ? AW.state(gs) : null;
    if (L && L.academics) {
      L.academics.history.forEach((t) => {
        if (t.level !== 'hs' && t.gpa >= P.DEANS_LIST.gpa) pay(gs, `dean:${t.y}:${t.term}`, P.DEANS_LIST.pts, '📚', `Dean's List (${t.gpa.toFixed(2)} GPA)`, found);
      });
    }
    // A season goal met with the coach.
    const coach = gs.athleteCareer.coach;
    if (coach && coach.goalLog) {
      coach.goalLog.forEach((g) => { if (g.met) pay(gs, `goal:${g.year}`, P.GOAL_MET, '🎯', `Season goal met: ${g.label}`, found); });
    }
    // Overall milestones.
    P.MILESTONES.forEach((m) => {
      if ((a.currentOverall || 0) >= m.at) pay(gs, `ovr:${m.at}`, m.pts, '📈', `Reached ${m.at} overall`, found);
    });
    return found;
  }

  function processWeek(gs) {
    if (!active(gs)) return;
    const found = scan(gs);
    if (found.length) {
      const pts = found.reduce((t, r) => t + r.pts, 0);
      Events().emit(gs, 'athlete:points', { pts, items: found.map((r) => r.label).slice(0, 3), more: Math.max(0, found.length - 3) });
    }
  }

  /* ---------------- spending ---------------- */
  function ratingDef(key) { return AC().POINT_RATINGS.find((r) => r.key === key) || null; }

  function costOf(value) {
    const row = AC().POINTS.COST.find((c) => value < c.below);
    return row ? row.cost : 8;
  }

  function capOf(a, def) {
    const P = AC().POINTS;
    const pot = a.potential || 60;
    return Math.min(P.MAX, pot + (def.group === 'physical' ? P.PHYS_HEADROOM : P.MENTAL_HEADROOM));
  }

  function overallWith(a, key, v) {
    const w = { vo2Max: 0.24, lactateThreshold: 0.18, runningEconomy: 0.18, stamina: 0.18, speed: 0.14, injuryResistance: 0.08 };
    let t = 0;
    for (const k in w) t += (k === key ? v : a[k] || 0) * w[k];
    return Math.round(Utils.clamp(t, 1, 99));
  }

  function canBuy(gs, key) {
    const a = runner(gs);
    const def = ratingDef(key);
    if (!a || !def) return { ok: false, reason: 'Unknown rating.' };
    if (!active(gs)) return { ok: false, reason: 'Your running career is over.' };
    const v = Math.round(a[key] || 0);
    const cost = costOf(v);
    const cap = capOf(a, def);
    if (v >= cap) return { ok: false, cost, cap, reason: `At your ceiling (${cap}).` };
    // At potential, ratings that make up the overall are closed: a point adds
    // under one overall, so rounding alone would let them creep past it.
    if (OVR_KEYS.includes(key) && (a.currentOverall >= a.potential || overallWith(a, key, v + 1) > Math.max(a.currentOverall, a.potential))) {
      return { ok: false, cost, cap, reason: 'Your overall is at your potential.' };
    }
    if (state(gs).balance < cost) return { ok: false, cost, cap, reason: `Needs ${cost} point${cost === 1 ? '' : 's'}.` };
    return { ok: true, cost, cap };
  }

  function buy(gs, key) {
    const st = canBuy(gs, key);
    if (!st.ok) return { ok: false, message: st.reason };
    const a = runner(gs);
    const s = state(gs);
    a[key] = Math.round(a[key] || 0) + 1;
    if (OVR_KEYS.includes(key) && a.recalculateOverall) {
      a.recalculateOverall();
      if (a.peakOverall != null && a.currentOverall > a.peakOverall) a.peakOverall = a.currentOverall;
    }
    s.balance -= st.cost;
    s.spent += st.cost;
    s.bought[key] = (s.bought[key] || 0) + 1;
    s.log.unshift({ y: gs.year, w: gs.week, pts: -st.cost, icon: ratingDef(key).icon, label: `${ratingDef(key).label} → ${a[key]}` });
    if (s.log.length > 60) s.log.length = 60;
    return { ok: true, value: a[key], cost: st.cost, overall: a.currentOverall };
  }

  /* ---------------- read models ---------------- */
  function ratingsView(gs) {
    const a = runner(gs);
    const s = state(gs);
    if (!a) return [];
    return AC().POINT_RATINGS.map((def) => {
      const st = canBuy(gs, def.key);
      return Object.assign({}, def, { value: Math.round(a[def.key] || 0), cost: st.cost ?? costOf(a[def.key] || 0), cap: st.cap ?? capOf(a, def), ok: st.ok, reason: st.reason || '', bought: s.bought[def.key] || 0 });
    });
  }

  function summary(gs) {
    const s = state(gs);
    const a = runner(gs);
    if (!s || !a) return null;
    const seasonStart = gs.year;
    return {
      balance: s.balance, earned: s.earned, spent: s.spent,
      thisSeason: s.log.filter((r) => r.y === seasonStart && r.pts > 0).reduce((t, r) => t + r.pts, 0),
      coachValue: s.balance,
      overall: a.currentOverall, potential: a.potential,
      log: s.log.slice(0, 30)
    };
  }

  // What earns points, for the screen's guide.
  function guide() {
    const P = AC().POINTS;
    const rows = Object.values(P.ACCOLADES).map((d) => ({ icon: d.icon, label: d.label, pts: d.pts }));
    rows.push({ icon: '🥇', label: 'Regular-season win', pts: P.RACE.win });
    rows.push({ icon: '🥉', label: 'Regular-season podium (2nd or 3rd)', pts: P.RACE.podium });
    rows.push({ icon: '7️⃣', label: 'Race the conference championship in the Top 7', pts: P.CHAMP_SQUAD });
    rows.push({ icon: '🚀', label: `Breakthrough season (+${P.BREAKTHROUGH.gain} overall in a season)`, pts: P.BREAKTHROUGH.pts });
    rows.push({ icon: '📚', label: `Dean's List (${P.DEANS_LIST.gpa.toFixed(1)}+ term GPA)`, pts: P.DEANS_LIST.pts });
    rows.push({ icon: '🎯', label: 'Season goal met with your coach', pts: P.GOAL_MET });
    P.MILESTONES.forEach((m) => rows.push({ icon: '📈', label: `Reach ${m.at} overall (once)`, pts: m.pts }));
    return rows.sort((x, y) => y.pts - x.pts);
  }

  window.XCD.engine.AthletePoints = {
    state, active, processWeek, scan, canBuy, buy, costOf, capOf, ratingsView, summary, guide,
    _pay: pay
  };
})();
