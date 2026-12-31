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
  // Transfer caliber (percentile of Division I runners) for a bigger market.
  const ELITE_PCT = 0.9;
  const STRONG_PCT = 0.65;
  const levelScore = (spot) => (spot <= 3 ? 92 : spot <= 5 ? 82 : spot <= 7 ? 70 : spot <= 10 ? 52 : 30);

  /* ---------------- how programs see you ---------------- */
  function projectedSpot(gs, school, a, offseason) {
    const minElig = offseason ? 1 : 0; // offseason: next year's returners
    const roster = gs.getRoster(school.id, a.gender).filter((x) => x.id !== a.id && (x.eligibilityRemaining || 0) > minElig);
    return 1 + roster.filter((x) => x.currentOverall > a.currentOverall + 1).length;
  }

  // The same aid rules as senior-fall recruiting (AthleteRecruiting): a
  // proven college runner reads like a 4★ to a Division I staff.
  function scholarshipFor(gs, school, spot, interest, rng) {
    return window.XCD.engine.AthleteRecruiting.scholarshipFor(gs, school, {
      spot, want: interest, stars: 4, person: runner(gs), rng
    });
  }

  function nilFor(school, spot, rng) {
    if (!D().divisionFor(school).nil) return 0;
    const pool = (school.budget && school.budget.nil) || 0;
    const share = spot <= 2 ? 0.08 + rng.next() * 0.08 : spot <= 5 ? 0.03 + rng.next() * 0.04 : spot <= 7 ? 0.01 + rng.next() * 0.02 : rng.next() * 0.006;
    const amt = Math.round(pool * share / 250) * 250;
    return amt >= 500 ? amt : 0;
  }

  // Programs you transferred away from: once you leave, you cannot go back.
  function leftSchoolIds(gs, a) {
    const ac = gs.athleteCareer || {};
    const ids = new Set();
    (ac.stops || []).forEach((s) => { if (s.schoolId && s.schoolId !== a.schoolId) ids.add(s.schoolId); });
    // Older saves may only have names in the transfer history.
    const names = new Set((ac.transfers || []).filter((t) => t.outcome === 'transferred' && t.from).map((t) => t.from));
    if (names.size) Object.values(gs.world.schools).forEach((s) => { if (s.id !== a.schoolId && names.has(s.name)) ids.add(s.id); });
    return ids;
  }

  function candidates(gs, a, offseason, rng) {
    const st = state(gs);
    const taken = new Set((st ? st.offers : []).map((o) => o.schoolId));
    leftSchoolIds(gs, a).forEach((id) => taken.add(id));
    // A coach who holds a grudge from your recruitment won't take your call.
    const Drama = window.XCD.engine.AthleteDrama;
    // A summer move lands on this season's roster, so the program needs a
    // place for you now (fall moves arrive before rosters are trimmed).
    const Portal = window.XCD.engine.Portal;
    const key = a.gender === 'M' ? 'rosterM' : 'rosterW';
    const roomNow = (s) => offseason || !Portal || !Portal.hasRoomFor || Portal.hasRoomFor(gs, s, key, a.id);
    return Object.values(gs.world.schools)
      .filter((s) => s.id !== a.schoolId && !taken.has(s.id) && s[key].length && !(Drama && Drama.holdsGrudge(gs, s.coachId)) && roomNow(s))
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

  // How well a program matches what you said you want (Phase 2 recruiting
  // preferences), 0-100.
  function fitScore(gs, school) {
    const AR = window.XCD.engine.AthleteRecruiting;
    try { return AR && AR.fitFor ? AR.fitFor(gs, school, runner(gs), null).score : null; } catch (e) { return null; }
  }

  function makeOffer(gs, c, rng) {
    const s = c.school;
    const coach = gs.getCoach(s.coachId);
    return {
      schoolId: s.id, school: s.name, division: divOf(s), prestige: Math.round(s.prestige || 0), conference: s.conference || '',
      scholarship: scholarshipFor(gs, s, c.spot, c.interest, rng), nil: nilFor(s, c.spot, rng),
      spot: c.spot, role: AC().depthRole(c.spot).key,
      coachName: coach ? coach.fullName : 'Open position',
      fit: fitScore(gs, s),
      trainingPhilosophy: (coach && coach.trainingPhilosophy) || 'balanced',
      racePhilosophy: (coach && coach.racePhilosophy) || 'even',
      y: gs.year, w: gs.week
    };
  }

  // How good a transfer you are: your overall's percentile among Division I
  // runners of your gender (0-1).
  function caliber(gs, a) {
    const ovr = Object.values(gs.world.athletes).filter((x) => x.gender === a.gender && x.id !== a.id && x.schoolId &&
      divOf(gs.getSchool(x.schoolId) || {}) === 'DI').map((x) => x.currentOverall || 0);
    if (!ovr.length) return 0.5;
    return ovr.filter((v) => v < (a.currentOverall || 0)).length / ovr.length;
  }
  // The offers a window brings in all: the top tenth of Division I hears
  // from 30-40 programs across every division; a strong runner from 10-24;
  // everyone else from the usual handful (null: the classic waves).
  function offerTarget(pct) {
    if (pct >= ELITE_PCT) return Math.min(40, 30 + Math.round((pct - ELITE_PCT) * 100));
    if (pct >= STRONG_PCT) return Math.round(10 + (pct - STRONG_PCT) / (ELITE_PCT - STRONG_PCT) * 14);
    return null;
  }

  function wave(gs, count, rng) {
    const st = state(gs);
    const a = runner(gs);
    const all = candidates(gs, a, st.window === 'offseason', rng);
    const picks = [];
    const take = (pool, n) => {
      for (let i = 0; i < n && pool.length; i++) {
        const c = rng.weightedChoice(pool, (x) => Math.max(1, x.interest - 30));
        pool.splice(pool.indexOf(c), 1);
        picks.push(makeOffer(gs, c, rng));
      }
    };
    if (st.target) {
      // A big market spans every division: about half the offers from
      // Division I, a quarter each from II and III (as programs allow).
      const pools = { DI: [], DII: [], DIII: [] };
      all.forEach((c) => { const d = divOf(c.school); if (pools[d] && pools[d].length < 60) pools[d].push(c); });
      const share = { DI: Math.round(count * 0.5), DII: Math.round(count * 0.25) };
      share.DIII = count - share.DI - share.DII;
      ['DI', 'DII', 'DIII'].forEach((d) => take(pools[d], share[d]));
      // A division that ran short: the rest come from wherever there is room.
      take([].concat(pools.DI, pools.DII, pools.DIII).sort((x, y) => y.interest - x.interest).slice(0, 60), count - picks.length);
    } else {
      take(all.slice(0, 30), count);
    }
    st.offers.push(...picks);
    st.waves += 1;
    return picks;
  }

  /* ---------------- the window ---------------- */
  function open(gs, reason, opts) {
    const a = runner(gs);
    const ac = gs.athleteCareer;
    if (!a || !a.schoolId) return { ok: false, message: 'Only a college runner can transfer.' };
    if (ac.transfer && (ac.transfer.open || ac.transfer.committed)) return { ok: false, message: 'You are already in the portal.' };
    // Any meeting the coach called goes unanswered once you are in the portal.
    const life0 = window.XCD.engine.AthleteLife && window.XCD.engine.AthleteLife.state(gs);
    if (life0 && life0.pending && life0.pending.kind === 'coach') life0.pending = null;
    const offseason = gs.week > CAL().NATIONAL_WEEK;
    const deadlineWeek = offseason ? W() - 1 : Math.max(3, Math.min(gs.week + 2, CAL().REGULAR_SEASON_START - 1));
    ac.transfer = {
      open: true, reason, y: gs.year, w: gs.week, t: now(gs),
      window: offseason ? 'offseason' : 'summer',
      deadline: gs.year * W() + deadlineWeek,
      fromSchoolId: a.schoolId, offers: [], waves: 0, committed: null, moved: false,
      voluntary: !!(opts && opts.voluntary)
    };
    const rng = new window.XCD.core.SeededRNG((gs.seed + now(gs) * 17 + 5) >>> 0);
    const pct = caliber(gs, a);
    const target = offerTarget(pct);
    ac.transfer.caliber = Math.round(pct * 100);
    if (target) ac.transfer.target = target;
    // A big market: most offers land right away, the rest a week later.
    const first = wave(gs, target ? Math.ceil(target * 0.6) : 4 + rng.int(0, 3), rng);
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

  // opts.kept: you stayed on the coach's last-ditch offer (no penalty for
  // coming back).
  function withdraw(gs, opts) {
    const st = state(gs);
    if (!st || !st.open) return { ok: false, message: 'Not in the portal.' };
    close(gs, 'withdrew', opts);
    return { ok: true };
  }

  function close(gs, why, opts) {
    const ac = gs.athleteCareer;
    const st = ac.transfer;
    const a = runner(gs);
    const from = gs.getSchool(st.fromSchoolId);
    ac.transfers = ac.transfers || [];
    ac.transfers.push({ y: st.y, reason: st.reason, outcome: opts && opts.kept ? 'stayed on a last-ditch offer' : why, from: from ? from.name : '?', to: null, offers: st.offers.length, voluntary: !!st.voluntary });
    ac.transfer = null;
    // Coming back after shopping yourself around: your spot's money may be
    // gone (Phase 6).
    let lost = 0;
    if (st.voluntary && !(opts && opts.kept)) lost = returnPenalty(gs);
    gs.logNews(why === 'withdrew'
      ? `${a.fullName} pulls their name from the portal and stays at ${from ? from.name : 'school'}.`
      : `The portal window closes. ${a.fullName} stays at ${from ? from.name : 'school'}.`);
    Events().emit(gs, 'athlete:portalClosed', { why, school: from ? from.name : '', lost });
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
    // A summer arrival takes a surplus walk-on's spot, as any transfer does.
    const Portal = window.XCD.engine.Portal;
    if (st.window === 'summer' && Portal && Portal.releaseSurplusWalkOns) Portal.releaseSurplusWalkOns(gs, to, key, a.id);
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
      Object.assign(coachSt, { known: true, coachId: to.coachId || null, standing: 0, caseYear: null, blessUntil: -1, skipNext: false, change: null, goal: null, promises: [], notices: [] });
    }
    const L = window.XCD.engine.AthleteWeek && window.XCD.engine.AthleteWeek.state(gs);
    if (L) { L.bond = 40; L.buyIn = 60; }
    // A meeting the old coach called and you never answered goes with them.
    const life = window.XCD.engine.AthleteLife && window.XCD.engine.AthleteLife.state(gs);
    if (life && life.pending && life.pending.kind === 'coach') life.pending = null;
    // Storylines tied to the old school (its coach, teammates, boosters) end.
    if (window.XCD.engine.AthleteLife && window.XCD.engine.AthleteLife.onTransfer) window.XCD.engine.AthleteLife.onTransfer(gs);
    const aidHistory = (ac.contract && ac.contract.aidHistory) || [];
    ac.contract = Object.assign({ schoolId: to.id, school: to.name, transfer: true }, st.committed);
    // The aid history follows you; any bill still owed does too (Phase 5).
    ac.contract.aidHistory = [{ year: gs.year, from: null, to: window.XCD.engine.AthleteMoney ? window.XCD.engine.AthleteMoney.aidPct(gs) : 0, why: `transferred to ${to.name}` }].concat(aidHistory).slice(0, 12);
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

  /* ---------------- entering on your own (Phase 6) ---------------- */
  // The two windows: after nationals (Weeks 16-19, a move at the start of
  // next season) and the summer before the season (Weeks 2-3, a move right
  // away; only for a runner the coach cut). One entry per cycle.
  function windowNow(gs) {
    const C = CAL();
    if (gs.week > C.NATIONAL_WEEK && gs.week < W() - 1) return { key: 'offseason', cycle: gs.year };
    // The summer window matches the coaches' (it shuts after Week 3). Week 1
    // is roster week: only a runner who is cut goes into the portal then.
    if (gs.week >= 2 && gs.week <= C.REGULAR_SEASON_START - 1) return { key: 'summer', cycle: gs.year - 1 };
    return null;
  }

  function consequences(gs) {
    return [
      'Your coach finds out: a big hit to your relationship.',
      'Teammates notice too: your team bond drops.',
      'Withdraw or find no home, and you go back. Your scholarship money may be gone.'
    ];
  }

  function canEnter(gs) {
    const a = runner(gs);
    const ac = gs.athleteCareer;
    if (!a || !a.schoolId || !ac || ac.phase !== 'college') return { ok: false, reason: 'Once you are on a college team.' };
    if (ac.transfer && (ac.transfer.open || ac.transfer.committed)) return { ok: false, reason: 'You are already in the portal.' };
    const ch = ac.coach && ac.coach.change;
    if (ch && !ch.decided) return { ok: false, reason: 'Decide on your coaching change first.' };
    const win = windowNow(gs);
    if (!win) return { ok: false, closed: true, reason: `The portal is closed. It opens after nationals (Weeks ${CAL().NATIONAL_WEEK + 1}-${W() - 2}), and in the summer (Weeks 2-${CAL().REGULAR_SEASON_START - 1}) for a runner who was cut.` };
    const stop = (ac.stops || [])[ac.stops.length - 1];
    if (win.key === 'summer' && stop && stop.startYear === gs.year) return { ok: false, reason: 'You just got here. Run a season first.' };
    // The summer window is for runners who were cut: everyone else enters
    // after nationals.
    const Coach = window.XCD.engine.AthleteCoach;
    if (win.key === 'summer' && !(Coach && Coach.wasCut && Coach.wasCut(gs, win.cycle))) {
      return { ok: false, closed: true, reason: `The summer window is only for runners who were cut. Otherwise the portal opens after nationals (Weeks ${CAL().NATIONAL_WEEK + 1}-${W() - 2}).` };
    }
    const need = win.key === 'offseason' ? 2 : 1;
    if ((a.eligibilityRemaining || 0) < need) return { ok: false, reason: 'You have no eligibility left to use somewhere else.' };
    const AW = window.XCD.engine.AthleteWeek;
    if (AW && AW.isIneligible && AW.isIneligible(gs, a)) return { ok: false, reason: 'No program will take an academically ineligible runner.' };
    if ((ac.portalCycles || []).includes(win.cycle)) return { ok: false, reason: 'Once per offseason.' };
    return { ok: true, window: win.key, consequences: consequences(gs) };
  }

  function enter(gs) {
    const st = canEnter(gs);
    if (!st.ok) return { ok: false, message: st.reason };
    const ac = gs.athleteCareer;
    const win = windowNow(gs);
    ac.portalCycles = (ac.portalCycles || []).concat([win.cycle]);
    const Coach = window.XCD.engine.AthleteCoach;
    const AW0 = window.XCD.engine.AthleteWeek;
    const relBefore = (runner(gs) && runner(gs).coachRelationship) || 50;
    const bondBefore = ((AW0 && AW0.state(gs)) || {}).bond ?? 50;
    const res = open(gs, 'Your decision', { voluntary: true });
    if (!res.ok) return res;
    const lines = [];
    if (Coach && Coach.coachFx) Coach.coachFx(gs, { rel: -12, standing: -4 }, {}, lines);
    const AW = window.XCD.engine.AthleteWeek;
    const L = AW && AW.state(gs);
    if (L && L.bond != null) { L.bond = Utils.clamp(L.bond - 6, 0, 100); lines.push('Team bond -6'); }
    // On good terms, the coach may try to keep you (a pop-up).
    const lastDitch = !!(Coach && Coach.maybeLastDitch && Coach.maybeLastDitch(gs, relBefore, bondBefore));
    return { ok: true, offers: res.offers, lines, window: win.key, lastDitch };
  }

  function returnPenalty(gs) {
    const Coach = window.XCD.engine.AthleteCoach;
    if (!Coach || !Coach.scholarshipPct) return 0;
    const pct = Coach.scholarshipPct(gs);
    if (!pct) return 0;
    const a = runner(gs);
    const rel = (a && a.coachRelationship) || 50;
    const odds = rel < 45 ? 0.65 : rel < 65 ? 0.35 : 0.12;
    const rng = new window.XCD.core.SeededRNG((gs.seed + now(gs) * 41 + 9) >>> 0);
    if (!rng.bool(odds)) return 0;
    const d = Coach.setScholarship(gs, pct - 30, 'portal');
    return -d;
  }

  function processWeek(gs) {
    const st = state(gs);
    if (!st || !st.open) return;
    if (st.waves < 2 && now(gs) >= st.t) {
      const rng = new window.XCD.core.SeededRNG((gs.seed + now(gs) * 29 + 3) >>> 0);
      const left = st.target ? Math.max(0, st.target - st.offers.length) : 0;
      const more = wave(gs, st.target ? left : 1 + rng.int(0, 2), rng);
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
      open: st.open, reason: st.reason, window: st.window, committed: st.committed, voluntary: !!st.voluntary,
      weeksLeft: Math.max(0, st.deadline - now(gs)),
      offers: st.offers.slice().sort((x, y) => x.spot - y.spot || y.prestige - x.prestige)
    };
  }

  window.XCD.engine.AthletePortal = {
    state, open, commit, withdraw, move, processWeek, onRollover, blockingDecision, view,
    canEnter, enter, windowNow,
    _projectedSpot: projectedSpot, _makeOffer: makeOffer, _candidates: candidates, _leftSchoolIds: leftSchoolIds
  };
})();
