/*
 * XC Dynasty - Athlete Career: your runner in the transfer portal.
 *
 * Phase 5 opens it when your coach leaves (or tells you that you are not
 * in their plans). Programs from every division that have room for you make
 * offers over the next week or two: a projected spot, a scholarship and,
 * where the division allows it, NIL. Commit to one and you move:
 *   - from the offseason window (after nationals): at the year rollover
 *   - from a summer window (a coach change at the rollover): right away,
 *     before the season's racing starts
 * Withdraw, or let the window close, and you stay where you are. (Phase 6
 * builds on this for transfers you start yourself.)
 *
 * State: gs.athleteCareer.transfer (the open window) and
 * gs.athleteCareer.transfers (history).
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};
  const Utils = window.XCD.core.Utils;
  const D = () => window.XCD.data;
  const AC = () => window.XCD.data.ATHLETE_CAREER;
  const CAL = () => window.XCD.data.CALENDAR;
  const Events = () => window.XCD.engine.Events;
  const W = () => CAL().WEEKS_PER_YEAR;
  const now = (gs) => gs.year * W() + gs.week;

  function runner(gs) { return gs && gs.world ? gs.world.athletes[gs.playerAthleteId] || null : null; }
  function state(gs) { return (gs && gs.athleteCareer && gs.athleteCareer.transfer) || null; }
  const divOf = (s) => s.division || 'DI';
  const levelScore = (spot) => (spot <= 3 ? 92 : spot <= 5 ? 82 : spot <= 7 ? 70 : spot <= 10 ? 52 : 30);

  /* ---------------- how programs see you ---------------- */
  function projectedSpot(gs, school, a, offseason) {
    const minElig = offseason ? 1 : 0; // offseason: next year's returners
    const roster = gs.getRoster(school.id, a.gender).filter((x) => x.id !== a.id && (x.eligibilityRemaining || 0) > minElig);
    return 1 + roster.filter((x) => x.currentOverall > a.currentOverall + 1).length;
  }

  function scholarshipFor(school, spot, rng) {
    const model = D().divisionFor(school).scholarshipModel;
    if (model === 'none') return { type: 'roster', pct: 0, label: 'Roster spot (no aid)' };
    let pct;
    if (model === 'full') pct = spot <= 2 ? 100 : spot <= 5 ? rng.int(6, 9) * 10 : spot <= 7 ? rng.int(4, 7) * 10 : rng.int(1, 3) * 10;
    else pct = spot <= 3 ? rng.int(6, 8) * 10 : spot <= 7 ? rng.int(4, 6) * 10 : rng.int(1, 3) * 10;
    return { type: 'scholarship', pct, label: pct >= 100 ? 'Full scholarship' : `${pct}% scholarship` };
  }

  function nilFor(school, spot, rng) {
    if (!D().divisionFor(school).nil) return 0;
    const pool = (school.budget && school.budget.nil) || 0;
    const share = spot <= 2 ? 0.08 + rng.next() * 0.08 : spot <= 5 ? 0.03 + rng.next() * 0.04 : spot <= 7 ? 0.01 + rng.next() * 0.02 : rng.next() * 0.006;
    const amt = Math.round(pool * share / 250) * 250;
    return amt >= 500 ? amt : 0;
  }

  function candidates(gs, a, offseason, rng) {
    const st = state(gs);
    const taken = new Set((st ? st.offers : []).map((o) => o.schoolId));
    return Object.values(gs.world.schools)
      .filter((s) => s.id !== a.schoolId && !taken.has(s.id) && (a.gender === 'M' ? s.rosterM : s.rosterW).length)
      .map((s) => {
        const spot = projectedSpot(gs, s, a, offseason);
        if (spot > 10) return null;
        // Programs want a runner who helps them, and a big program also
        // weighs the name on the jersey.
        const interest = levelScore(spot) * 0.7 + (s.prestige || 40) * 0.3 * (spot <= 7 ? 1 : 0.6) + rng.float(-10, 10);
        return { school: s, spot, interest };
      })
      .filter(Boolean)
      .sort((x, y) => y.interest - x.interest);
  }

  function makeOffer(gs, c, rng) {
    const s = c.school;
    const coach = gs.getCoach(s.coachId);
    return {
      schoolId: s.id, school: s.name, division: divOf(s), prestige: Math.round(s.prestige || 0), conference: s.conference || '',
      scholarship: scholarshipFor(s, c.spot, rng), nil: nilFor(s, c.spot, rng),
      spot: c.spot, role: AC().depthRole(c.spot).key,
      coachName: coach ? coach.fullName : 'Open position',
      trainingPhilosophy: (coach && coach.trainingPhilosophy) || 'balanced',
      racePhilosophy: (coach && coach.racePhilosophy) || 'even',
      y: gs.year, w: gs.week
    };
  }

  function wave(gs, count, rng) {
    const st = state(gs);
    const a = runner(gs);
    const pool = candidates(gs, a, st.window === 'offseason', rng).slice(0, 30);
    const picks = [];
    for (let i = 0; i < count && pool.length; i++) {
      const c = rng.weightedChoice(pool, (x) => Math.max(1, x.interest - 30));
      pool.splice(pool.indexOf(c), 1);
      picks.push(makeOffer(gs, c, rng));
    }
    st.offers.push(...picks);
    st.waves += 1;
    return picks;
  }

  /* ---------------- the window ---------------- */
  function open(gs, reason) {
    const a = runner(gs);
    const ac = gs.athleteCareer;
    if (!a || !a.schoolId) return { ok: false, message: 'Only a college runner can transfer.' };
    if (ac.transfer && (ac.transfer.open || ac.transfer.committed)) return { ok: false, message: 'You are already in the portal.' };
    const offseason = gs.week > CAL().NATIONAL_WEEK;
    const deadlineWeek = offseason ? W() - 1 : Math.max(3, Math.min(gs.week + 2, CAL().REGULAR_SEASON_START - 1));
    ac.transfer = {
      open: true, reason, y: gs.year, w: gs.week, t: now(gs),
      window: offseason ? 'offseason' : 'summer',
      deadline: gs.year * W() + deadlineWeek,
      fromSchoolId: a.schoolId, offers: [], waves: 0, committed: null, moved: false
    };
    const rng = new window.XCD.core.SeededRNG((gs.seed + now(gs) * 17 + 5) >>> 0);
    const first = wave(gs, 4 + rng.int(0, 3), rng);
    const from = gs.getSchool(a.schoolId);
    gs.logNews(`🔁 ${a.fullName} (${from ? from.name : ''}) enters the transfer portal: ${reason.toLowerCase()}.`);
    Events().emit(gs, 'athlete:portal', { reason, offers: first.length, deadline: deadlineWeek });
    return { ok: true, offers: first.length };
  }

  function commit(gs, sid) {
    const st = state(gs);
    if (!st || !st.open) return { ok: false, message: 'The portal is closed.' };
    const offer = st.offers.find((o) => o.schoolId === sid);
    if (!offer) return { ok: false, message: 'No offer from that program.' };
    st.committed = offer;
    st.open = false;
    const a = runner(gs);
    gs.logNews(`✍️ ${a.fullName} commits to ${offer.school} out of the transfer portal.`);
    Events().emit(gs, 'athlete:transferCommit', { school: offer.school, when: st.window === 'summer' ? 'now' : 'next season' });
    if (st.window === 'summer') move(gs);
    return { ok: true, offer, now: st.window === 'summer' };
  }

  function withdraw(gs) {
    const st = state(gs);
    if (!st || !st.open) return { ok: false, message: 'Not in the portal.' };
    close(gs, 'withdrew');
    return { ok: true };
  }

  function close(gs, why) {
    const ac = gs.athleteCareer;
    const st = ac.transfer;
    const a = runner(gs);
    const from = gs.getSchool(st.fromSchoolId);
    ac.transfers = ac.transfers || [];
    ac.transfers.push({ y: st.y, reason: st.reason, outcome: why, from: from ? from.name : '?', to: null, offers: st.offers.length });
    ac.transfer = null;
    gs.logNews(why === 'withdrew'
      ? `${a.fullName} pulls their name from the portal and stays at ${from ? from.name : 'school'}.`
      : `The portal window closes. ${a.fullName} stays at ${from ? from.name : 'school'}.`);
    Events().emit(gs, 'athlete:portalClosed', { why, school: from ? from.name : '' });
  }

  function move(gs) {
    const ac = gs.athleteCareer;
    const st = ac.transfer;
    if (!st || !st.committed || st.moved) return false;
    const a = runner(gs);
    const from = gs.getSchool(st.fromSchoolId);
    const to = gs.getSchool(st.committed.schoolId);
    if (!a || !from || !to) return false;
    const key = a.gender === 'M' ? 'rosterM' : 'rosterW';
    from[key] = from[key].filter((id) => id !== a.id);
    if (!to[key].includes(a.id)) to[key].push(a.id);
    a.schoolId = to.id;
    // A summer move leaves a hole: a walk-on fills it.
    if (st.window === 'summer' && from[key].length < 14) {
      const rng = new window.XCD.core.SeededRNG((gs.seed + now(gs) * 23) >>> 0);
      const walkOn = window.XCD.engine.WorldGenerator.buildWalkOn(rng, from, a.gender);
      gs.world.athletes[walkOn.id] = walkOn;
      from[key].push(walkOn.id);
    }
    const F = window.XCD.engine.Followers;
    if (F && F.recordTransfer) F.recordTransfer(gs, a, from, to, null);
    a.transferGraceYear = gs.year;
    a.coachRelationship = 62;
    a.teamRelationship = 58;
    const head = gs.getCoach(to.coachId);
    if (head && F) { a.coachBondId = head.id; a.coachRapport = F.rapport(a, head); }
    // A fresh start with the new staff and team.
    const coachSt = ac.coach;
    if (coachSt) {
      Object.assign(coachSt, { known: true, coachId: to.coachId || null, standing: 0, caseYear: null, blessUntil: -1, skipNext: false, change: null, goal: null });
    }
    const L = window.XCD.engine.AthleteWeek && window.XCD.engine.AthleteWeek.state(gs);
    if (L) { L.bond = 40; L.buyIn = 60; }
    ac.contract = Object.assign({ schoolId: to.id, school: to.name, transfer: true }, st.committed);
    ac.stops.push({ schoolId: to.id, school: to.name, division: divOf(to), startYear: st.window === 'summer' ? gs.year : gs.year, transfer: true });
    ac.schoolId = to.id;
    ac.transfers = ac.transfers || [];
    ac.transfers.push({ y: st.y, reason: st.reason, outcome: 'transferred', from: from.name, to: to.name, offers: st.offers.length });
    st.moved = true;
    ac.transfer = null;
    gs.logNews(`🎒 ${a.fullName} arrives at ${to.name} (${divOf(to)}) as a transfer.`);
    Events().emit(gs, 'athlete:transferred', { school: to.name, division: divOf(to) });
    return true;
  }

  function processWeek(gs) {
    const st = state(gs);
    if (!st || !st.open) return;
    if (st.waves < 2 && now(gs) >= st.t) {
      const rng = new window.XCD.core.SeededRNG((gs.seed + now(gs) * 29 + 3) >>> 0);
      const more = wave(gs, 1 + rng.int(0, 2), rng);
      if (more.length) Events().emit(gs, 'athlete:portalOffers', { count: more.length, schools: more.map((o) => o.school).slice(0, 3) });
    }
    if (now(gs) >= st.deadline) close(gs, 'deadline');
  }

  // At the rollover (before the new season's stop is recorded).
  function onRollover(gs) {
    const st = state(gs);
    if (!st) return;
    if (st.committed && !st.moved) move(gs);
    else if (st.open) close(gs, 'deadline');
  }

  // An open portal with offers holds the week at the deadline week only if
  // you have not decided; otherwise the window closes and you stay.
  function blockingDecision(gs) {
    const st = state(gs);
    if (st && st.open && now(gs) >= st.deadline && st.offers.length) {
      return { title: 'Portal decision', body: 'This is the last week of your portal window. Commit to a program or withdraw.', screen: 'athcoach' };
    }
    return null;
  }

  function view(gs) {
    const st = state(gs);
    if (!st) return null;
    return {
      open: st.open, reason: st.reason, window: st.window, committed: st.committed,
      weeksLeft: Math.max(0, st.deadline - now(gs)),
      offers: st.offers.slice().sort((x, y) => x.spot - y.spot || y.prestige - x.prestige)
    };
  }

  window.XCD.engine.AthletePortal = {
    state, open, commit, withdraw, move, processWeek, onRollover, blockingDecision, view,
    _projectedSpot: projectedSpot
  };
})();
