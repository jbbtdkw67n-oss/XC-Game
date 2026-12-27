/*
 * XC Dynasty - Athlete Career, Phase 5: you and your coach.
 *
 * Your relationship with your head coach is the runner's Coach Relationship
 * (athlete.coachRelationship, 10-99), the same bond every runner in the
 * world has. For your runner it also answers to what you do:
 *   - its weekly target (js/engine/training.js) adds targetBonus(): your
 *     buy-in to the plan (Phase 3), how often you go your own way, your
 *     grades and eligibility, a suspension, and lasting credit ("standing")
 *     earned in talks and meetings
 *   - talks and meetings move it directly
 * And it pays off (or costs you):
 *   - the season board: a trusted runner gets the benefit of the doubt for
 *     the Top 7 (boardBias); in the doghouse (under 28) the coach buries you
 *   - development: a coach who trusts you tailors the plan (devMult)
 *   - scholarship money at the end of the year, or losing it
 *   - talks succeed more often
 *
 * Twenty interactions: ten talks you start (one a week, with cooldowns) and
 * ten meetings the coach calls (delivered through AthleteLife's decision
 * pop-up). A coach who leaves triggers a decision: stay, or enter the
 * transfer portal (js/engine/athleteportal.js).
 *
 * State: gs.athleteCareer.coach.
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};
  const Utils = window.XCD.core.Utils;
  const AC = () => window.XCD.data.ATHLETE_CAREER;
  const CAL = () => window.XCD.data.CALENDAR;
  const AW = () => window.XCD.engine.AthleteWeek;
  const Life = () => window.XCD.engine.AthleteLife;
  const Portal = () => window.XCD.engine.AthletePortal;
  const Events = () => window.XCD.engine.Events;
  const W = () => CAL().WEEKS_PER_YEAR;
  const now = (gs) => gs.year * W() + gs.week;

  /* ---------------- state ---------------- */
  function runner(gs) {
    return gs && gs.world ? gs.world.athletes[gs.playerAthleteId] || null : null;
  }
  function inCollege(gs) { const a = runner(gs); return !!(a && a.schoolId); }
  function active(gs) { return !!(gs && gs.isAthlete && gs.isAthlete() && gs.athleteCareer && inCollege(gs)); }
  const isPlayer = (gs, a) => !!(a && gs && gs.playerAthleteId && a.id === gs.playerAthleteId);

  function state(gs) {
    const ac = gs && gs.athleteCareer;
    if (!ac) return null;
    if (!ac.coach) {
      ac.coach = {
        coachId: null, standing: 0, caseYear: null, blessUntil: -1, excuseWeek: -1, restoreChoice: null,
        skipNext: false, talkWeek: -1, cool: {}, met: {}, goal: null, goalLog: [], log: [], change: null, seq: 0,
        promises: [], notices: []
      };
    }
    if (!ac.coach.promises) ac.coach.promises = [];
    if (!ac.coach.notices) ac.coach.notices = [];
    return ac.coach;
  }

  function school(gs) { const a = runner(gs); return a && a.schoolId ? gs.getSchool(a.schoolId) : null; }
  function headCoach(gs) {
    const s = school(gs);
    return s && s.coachId ? gs.getCoach(s.coachId) || null : null;
  }
  function coachName(c) { return c ? `Coach ${c.lastName || c.fullName || ''}`.trim() : 'your coach'; }

  function rel(gs) { const a = runner(gs); return a ? (a.coachRelationship ?? 60) : 60; }
  function setRel(gs, v) { const a = runner(gs); if (a) a.coachRelationship = Utils.clamp(v, 10, 99); }

  /* ---------------- personality ---------------- */
  // Fixed for the coach: people skills lean a coach toward the players'
  // coach, the rest is who they are.
  function personalityOf(c) {
    const list = AC().COACH_PERSONALITIES;
    if (!c) return list[0];
    let h = 0;
    String(c.id).split('').forEach((ch) => { h = (h * 33 + ch.charCodeAt(0)) >>> 0; });
    const people = c.relationships ?? 55;
    if (people >= 74 && h % 3 !== 0) return list[0];
    if (people <= 34 && h % 3 !== 0) return list[1];
    return list[h % list.length];
  }
  function personality(gs) { return personalityOf(headCoach(gs)); }

  /* ---------------- promises ---------------- */
  // A promise the coach makes at the preseason meeting, kept or broken when
  // it comes due. Kept builds trust; broken costs it (and your morale).
  function makePromise(gs, lines) {
    const st = state(gs);
    if (st.promises.some((p) => p.y === gs.year)) return;
    const spot = AW().teamSpot(gs);
    let key = null;
    if (spot && !spot.inTop7 && spot.rank <= 12) key = 'top7';
    else if (scholarshipCap(gs) > scholarshipPct(gs)) key = 'aid';
    else if (nilPool(gs) && nilNow(gs) < nilCap(gs) && nilCaliber(gs)) key = 'nil';
    if (!key) return;
    const def = AC().COACH_PROMISES[key];
    st.promises.unshift({ key, y: gs.year, text: def.text, status: 'open', note: null });
    if (st.promises.length > 12) st.promises.length = 12;
    lines.push(`Promise: "${def.text}"`);
  }
  function openPromise(gs, key) { return state(gs).promises.find((p) => p.key === key && p.y === gs.year && p.status === 'open') || null; }
  function settlePromise(gs, p, status, note, lines) {
    p.status = status; p.note = note;
    const a = runner(gs);
    if (status === 'kept') { setRel(gs, rel(gs) + 3); lines.push('Promise kept: relationship +3'); }
    else if (status === 'broken') {
      setRel(gs, rel(gs) - 6);
      if (a) a.morale = Utils.clamp((a.morale ?? 70) - 5, 0, 100);
      lines.push('Promise broken: relationship -6, morale -5');
    }
  }
  // Close the open promises of a coach who is gone.
  function voidPromises(gs, why) { state(gs).promises.forEach((p) => { if (p.status === 'open') { p.status = 'void'; p.note = why; } }); }

  /* ---------------- what drives it ---------------- */
  function drivers(gs) {
    const a = runner(gs);
    const st = state(gs);
    const L = AW() ? AW().state(gs) : null;
    const out = [];
    if (!a || !L) return out;
    out.push({ key: 'buyIn', label: 'Buy-in to the plan', value: (L.buyIn - 60) * (L.buyIn >= 60 ? 0.15 : 0.3) });
    const c = L.counts || {};
    const total = (c.follow || 0) + (c.push || 0) + (c.ease || 0) + (c.own || 0);
    if (total >= 4) {
      const own = (c.own || 0) / total;
      const follow = ((c.follow || 0) + (c.push || 0)) / total;
      out.push({ key: 'choices', label: 'Your training choices', value: own > 0.3 ? -(own - 0.3) * 20 : follow > 0.6 ? 2 : 0 });
    }
    const acad = AW().academicsSummary(gs);
    const gpa = acad.current ?? acad.cumulative;
    out.push({ key: 'grades', label: 'Grades', value: acad.ineligible ? -10 : gpa == null ? 0 : gpa >= 3.3 ? 2 : gpa < 2.3 ? -4 : 0 });
    if (Life() && Life().isSuspended(gs, a) && !Life().isCleanSuspension(gs)) out.push({ key: 'conduct', label: 'Suspension', value: -12 });
    out.push({ key: 'standing', label: 'Talks and meetings', value: st.standing });
    return out.map((d) => Object.assign(d, { value: Math.round(d.value * 10) / 10 }));
  }

  // Added to the runner's weekly coach-relationship target (training.js).
  function targetBonus(gs, a) {
    if (!isPlayer(gs, a) || !gs.athleteCareer) return 0;
    return Utils.clamp(drivers(gs).reduce((t, d) => t + d.value, 0), -25, 8);
  }

  // Season-board points: the benefit of the doubt (or the doghouse).
  function boardBias(gs, a) {
    if (!isPlayer(gs, a) || !gs.athleteCareer || !gs.athleteCareer.coach) return 0;
    const st = gs.athleteCareer.coach;
    const r = a.coachRelationship ?? 60;
    let b = Utils.clamp((r - 55) * 0.1, -3, 4);
    if (st.caseYear === gs.year) b += AC().COACH.CASE_BONUS;
    if (r < AC().COACH.DOGHOUSE) b -= 12;
    return Math.round(b * 10) / 10;
  }

  function blessed(gs) { const st = gs.athleteCareer && gs.athleteCareer.coach; return !!(st && st.blessUntil >= now(gs)); }

  // Development: a coach who trusts you tailors the work.
  function devMult(gs, a) {
    if (!isPlayer(gs, a) || !gs.athleteCareer || !gs.athleteCareer.coach) return 1;
    let m = Utils.clamp(1 + ((a.coachRelationship ?? 60) - 55) * 0.0015, 0.94, 1.06);
    const L = AW().state(gs);
    if (blessed(gs) && L.training.choice === 'own') m *= 1.04;
    return m;
  }

  // Buy-in change for this week's training choice, after the coach's okay.
  function compliance(gs, choiceKey, base) {
    const st = gs.athleteCareer && gs.athleteCareer.coach;
    if (!st) return base;
    if (choiceKey === 'own' && blessed(gs)) return 0.5;
    if (choiceKey === 'ease' && st.excuseWeek === now(gs)) return 1;
    return base;
  }

  // Resting through the next invitational (a talk that landed).
  function skipsMeet(gs, a, meet) {
    if (!isPlayer(gs, a)) return false;
    const st = gs.athleteCareer && gs.athleteCareer.coach;
    return !!(st && st.skipNext && meet && !window.XCD.engine.Races.isTopSevenMeet(meet));
  }

  /* ---------------- notes ---------------- */
  function buyInNote(gs) {
    const b = AW().state(gs).buyIn;
    if (b >= 75) return 'They love how you are buying into the plan.';
    if (b >= 55) return 'They think you are mostly on board with the plan.';
    if (b >= 40) return 'They want you to trust the plan more.';
    return 'They are worried you keep doing your own thing.';
  }

  function relLabel(r) {
    const F = window.XCD.engine.Followers;
    return F && F.bondLabel ? F.bondLabel(r) : { label: r >= 70 ? 'Strong' : r >= 50 ? 'Solid' : 'Strained', color: 'var(--text)' };
  }

  /* ---------------- scholarships ---------------- */
  function scholarshipModel(gs) {
    const s = school(gs);
    return s ? window.XCD.data.divisionFor(s).scholarshipModel : 'none';
  }
  function scholarshipCap(gs) { const m = scholarshipModel(gs); return m === 'full' ? 100 : m === 'none' ? 0 : 80; }
  function scholarshipPct(gs) {
    const c = gs.athleteCareer.contract;
    return c && c.scholarship ? (c.scholarship.pct || 0) : 0;
  }
  function setScholarship(gs, pct, why) {
    const ac = gs.athleteCareer;
    ac.contract = ac.contract || { scholarship: null, nil: 0 };
    // DIII has no athletic aid: never touch a roster spot's academic aid.
    if (scholarshipModel(gs) === 'none') return 0;
    const old = scholarshipPct(gs);
    pct = Utils.clamp(Math.round(pct / 10) * 10, 0, scholarshipCap(gs));
    ac.contract.scholarship = pct > 0
      ? { type: 'scholarship', pct, label: pct >= 100 ? 'Full scholarship' : `${pct}% scholarship` }
      : { type: 'walkon', pct: 0, label: 'Walk-on (no athletic aid)' };
    if (pct !== old) {
      // Aid is real money now (Phase 5): a raise lowers the next bill.
      const Money = window.XCD.engine.AthleteMoney;
      let billLine = '';
      if (Money) {
        Money.noteAid(gs, old, pct, why || '');
        const b = Money.myBill(gs);
        billLine = b.owed ? `Your bill ${pct > old ? 'drops' : 'rises'} to ${money(b.owed)} a semester.` : 'Your scholarship now covers the whole bill.';
      }
      Events().emit(gs, 'athlete:scholarship', { from: old, to: pct, label: ac.contract.scholarship.label, why, billLine });
      gs.logNews(`🎓 ${runner(gs).fullName}'s aid ${pct > old ? 'rises' : 'falls'} to: ${ac.contract.scholarship.label.toLowerCase()}.`);
    }
    return pct - old;
  }
  // What a raise does to the semester bill (Phase 5).
  function billNote(gs) {
    const Money = window.XCD.engine.AthleteMoney;
    if (!Money) return null;
    const b = Money.myBill(gs);
    return b.owed ? `Bill now ${money(b.owed)} a semester` : 'Bill fully covered';
  }

  // In the transfer portal, or committed to a new school and not moved yet.
  function leaving(gs) {
    const t = gs.athleteCareer && gs.athleteCareer.transfer;
    return !!(t && (t.open || (t.committed && !t.moved)));
  }

  /* ---------------- NIL (Division I) ---------------- */
  const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;
  function nilPool(gs) { const sc = school(gs); return (sc && sc.budget && sc.budget.nil) || 0; }
  function nilNow(gs) { const c = gs.athleteCareer.contract; return (c && c.nil) || 0; }
  // One runner can't take more than a fifth of the program's NIL money.
  function nilCap(gs) { return Math.round(nilPool(gs) * 0.2 / 250) * 250; }
  // A won case: a raise sized by your spot on the team and the pool.
  function raiseNil(gs, mult) {
    const ac = gs.athleteCareer;
    ac.contract = ac.contract || { scholarship: null, nil: 0 };
    const spot = AW().teamSpot(gs);
    const rank = spot ? spot.rank : 8;
    const share = (rank <= 2 ? 0.05 : rank <= 5 ? 0.03 : rank <= 7 ? 0.015 : 0.008) * (mult || 1);
    const add = Math.max(500, Math.round(nilPool(gs) * share / 250) * 250);
    const old = nilNow(gs);
    ac.contract.nil = Math.min(nilCap(gs), old + add);
    const d = ac.contract.nil - old;
    if (d > 0) gs.logNews(`💵 ${runner(gs).fullName} lands a bigger NIL deal: ${money(ac.contract.nil)} a year.`);
    return d;
  }

  // NIL money goes to high-caliber runners: an All-American, a national or
  // conference champion, or one of the team's top two. The reason, or null.
  function nilCaliber(gs) {
    const a = runner(gs);
    const h = (a && a.honors) || {};
    if (h.natChamp > 0) return 'National champion';
    if (h.allAmerican > 0) return 'All-American';
    if (h.confChamp > 0) return 'Conference champion';
    const spot = AW().teamSpot(gs);
    if (spot && spot.rank <= 2 && (a.raceLog || []).some((r) => r.y === gs.year)) return spot.rank === 1 ? "Your team's top runner" : "One of your team's top runners";
    return null;
  }

  /* ---------------- after nationals ---------------- */
  // A big day at the NCAA Championships pays on its own: more scholarship
  // money, or (with the aid maxed) an NIL deal. A pop-up says so.
  function nationalsBump(gs) {
    const st = state(gs);
    if (st.natYear === gs.year || leaving(gs)) return;
    const a = runner(gs);
    const r = (a.raceLog || []).find((x) => x.y === gs.year && !x.dnf && typeof x.p === 'number' && (() => { const m = bigMeet(gs, x); return m && m.type === 'national'; })());
    if (!r) return;
    const sc = school(gs);
    const champ = (window.XCD.data.divisionFor(sc ? (sc.division || 'DI') : 'DI') || {}).championship || { allAmericans: 40 };
    const tier = r.p === 1 ? 3 : r.p <= 10 ? 2 : r.p <= (champ.allAmericans || 40) ? 1 : 0;
    if (!tier) return;
    st.natYear = gs.year;
    const lines = [];
    const what = r.p === 1 ? 'You won the NCAA Championships' : r.p <= 10 ? `You finished ${ordinal(r.p)} at the NCAA Championships` : `You earned All-America honors in ${ordinal(r.p)} at the NCAA Championships`;
    let got = null;
    if (scholarshipCap(gs) > scholarshipPct(gs)) {
      const d = setScholarship(gs, scholarshipPct(gs) + [0, 10, 20, 40][tier], 'nationals');
      if (d > 0) { lines.push(`Scholarship +${d}% (now ${scholarshipPct(gs)}%)`); got = 'scholarship'; }
    }
    if ((!got || tier === 3) && nilPool(gs) && nilNow(gs) < nilCap(gs)) {
      const d = raiseNil(gs, [0, 1, 1.6, 2.5][tier]);
      if (d > 0) { lines.push(`NIL +${money(d)} a year (now ${money(nilNow(gs))})`); got = got ? 'both' : 'nil'; }
    }
    if (!got) return;
    setRel(gs, rel(gs) + 2); lines.push('Coach relationship +2');
    const name = coachName(headCoach(gs));
    const text = got === 'scholarship' ? `${what}. ${name} called the next morning: the program is raising your scholarship.`
      : got === 'nil' ? `${what}. Your aid is already maxed, so ${name} went to the collective, and they came through with an NIL deal.`
        : `${what}. ${name} raised your scholarship, and the collective added an NIL deal on top.`;
    notice(gs, { kind: 'nationals', icon: got === 'scholarship' ? '🎓' : '💵', title: got === 'scholarship' ? 'Scholarship raised' : got === 'nil' ? 'A new NIL deal' : 'Scholarship raised and a new NIL deal', text, lines });
  }

  /* ---------------- goals ---------------- */
  function ordinal(n) { const v = n % 100; return n + (v >= 11 && v <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); }
  function goalLabel(key) { const g = AC().COACH_GOALS.find((x) => x.key === key); return g ? g.label : key; }

  function bigMeet(gs, r) {
    const m = gs.season && Object.values(gs.season.meets).find((x) => x.name === r.m && x.week === r.w);
    return m || null;
  }

  function goalStatus(gs) {
    const st = state(gs);
    const g = st.goal;
    if (!g || g.year !== gs.year) return null;
    const a = runner(gs);
    const log = (a.raceLog || []).filter((r) => r.y === gs.year && !r.dnf);
    let met = false, progress = '';
    if (g.key === 'natchamp' || g.key === 'confchamp') {
      // An individual title: win the NCAA or the conference championship.
      const type = g.key === 'natchamp' ? 'national' : 'conference';
      const name = type === 'national' ? 'the NCAA Championships' : 'the conference championship';
      const wkDone = type === 'national' ? CAL().NATIONAL_WEEK : CAL().CONFERENCE_WEEK;
      const r = log.find((x) => { const m = bigMeet(gs, x); return m && m.type === type; });
      met = !!(r && r.p === 1);
      progress = r ? (r.p === 1 ? `Champion at ${name}` : `${ordinal(r.p)} at ${name}`) : gs.week > wkDone ? `You did not race at ${name}` : `${name.replace(/^./, (c) => c.toUpperCase())} still to come`;
    } else if (g.key === 'allamerican') {
      const nat = log.find((r) => { const m = bigMeet(gs, r); return m && m.type === 'national'; });
      met = !!(nat && nat.p <= 40);
      progress = nat ? `${ordinal(nat.p)} at the NCAA Championships` : gs.week > CAL().NATIONAL_WEEK ? 'You did not race at the NCAA Championships' : 'NCAA Championships still to come';
    } else if (g.key === 'top7') {
      met = log.some((r) => { const m = bigMeet(gs, r); return m && window.XCD.engine.Races.isTopSevenMeet(m); });
      progress = met ? 'You raced a championship' : gs.week > CAL().NATIONAL_WEEK ? 'You did not race a championship' : 'No championship race yet';
    } else if (g.key === 'develop') {
      const d = Math.round(a.currentOverall - g.startOvr);
      met = d >= 3;
      progress = `${d >= 0 ? '+' : ''}${d} overall since the goal was set`;
    } else if (g.key === 'nationals') {
      const nat = log.find((r) => { const m = bigMeet(gs, r); return m && m.type === 'national'; });
      met = !!nat;
      progress = nat ? `${ordinal(nat.p)} at the NCAA Championships` : gs.week > CAL().NATIONAL_WEEK ? 'You did not race at the NCAA Championships' : 'NCAA Championships still to come';
    } else if (g.key === 'allconf' || g.key === 'allregion') {
      const type = g.key === 'allconf' ? 'conference' : 'regional';
      const cut = g.key === 'allconf' ? 14 : 25;
      const r = log.find((x) => { const m = bigMeet(gs, x); return m && m.type === type; });
      met = !!(r && r.p <= cut);
      const name = type === 'conference' ? 'the conference championship' : 'regionals';
      const wkDone = type === 'conference' ? CAL().CONFERENCE_WEEK : CAL().REGIONAL_WEEK;
      progress = r ? `${ordinal(r.p)} at ${name}` : gs.week > wkDone ? `You did not race at ${name}` : `${name.replace(/^./, (c) => c.toUpperCase())} still to come`;
    } else if (g.key === 'winrace') {
      const w = log.find((r) => r.p === 1);
      met = !!w;
      const best = log.reduce((m, r) => Math.min(m, r.p || 999), 999);
      progress = w ? `Won ${w.m}` : best < 999 ? `Best finish: ${ordinal(best)}` : 'No races yet';
    } else if (g.key === 'teamlead') {
      const spot = AW().teamSpot(gs);
      met = !!(spot && spot.rank === 1 && log.length);
      progress = spot ? `#${spot.rank} on the team's season board` : 'No board yet';
    } else if (g.key === 'healthy') {
      met = !g.hurt && log.length > 0;
      progress = g.hurt ? 'An injury ended it' : log.length ? 'Healthy so far' : 'No races yet';
    } else if (g.key === 'grades') {
      const fall = AW().state(gs).academics.history.find((h) => h.y === gs.year && h.term === 'fall' && h.level === 'college');
      const cur = AW().academicsSummary(gs).current;
      met = !!(fall && fall.gpa >= 3.0);
      progress = fall ? `${fall.gpa.toFixed(2)} fall GPA` : cur != null ? `${cur.toFixed(2)} so far this term` : 'Fall grades not in yet';
    }
    return { key: g.key, label: goalLabel(g.key), met, progress };
  }

  /* ---------------- coach actions (fx.coach) ---------------- */
  // Returns a result line override, if any.
  function action(gs, name, vars, lines) {
    const st = state(gs);
    const t = now(gs);
    if (!name) return null;
    if (name.startsWith('fire:')) return fireCoach(gs, name.slice(5), vars, lines);
    if (name.startsWith('goal:')) {
      const key = name.slice(5);
      st.goal = { key, year: gs.year, startOvr: runner(gs).currentOverall };
      lines.push(`Goal: ${goalLabel(key)}`);
      makePromise(gs, lines);
      return null;
    }
    switch (name) {
      case 'case': st.caseYear = gs.year; lines.push(`Season board +${AC().COACH.CASE_BONUS}`); return null;
      case 'excuseEase': {
        const L = AW().state(gs);
        if (L.training.choice !== 'ease') st.restoreChoice = L.training.choice;
        AW().setTraining(gs, 'ease');
        st.excuseWeek = t;
        lines.push('Easy week, coach approved');
        return null;
      }
      case 'bless': st.blessUntil = t + 3; lines.push('Your own plan, blessed for 4 wk'); return null;
      case 'skip': st.skipNext = true; lines.push('Resting at the next invitational'); return null;
      case 'follow': AW().setTraining(gs, 'follow'); lines.push('Training: follow the plan'); return null;
      case 'studyHall': AW().applyPreset(gs, 'student'); lines.push('Your week: Student First'); return null;
      // Race week: the coach's plan is worth more with buy-in and with a
      // tactician; this week's race only.
      case 'prerace:plan': case 'tactics': {
        const L = AW().state(gs);
        const pers = personality(gs);
        const gain = (name === 'tactics' ? 0.004 : 0.003 + Utils.clamp((L.buyIn - 50) / 50, -0.5, 1) * 0.002) * pers.race;
        if (Life()) Life()._applyFx(gs, { race: [Math.round((1 - Math.max(0.001, gain)) * 10000) / 10000, 1] }, vars, 0, lines, null);
        if (name === 'tactics') return null;
        setRel(gs, rel(gs) + 1); lines.push('Coach relationship +1');
        return L.buyIn >= 60 ? 'You trust the plan, and it shows: {coach} has you ready.' : 'You will run the plan, though you are not sure you buy it.';
      }
      // A rival brand's deal: the coach signs off, or doesn't. Trust,
      // standing and a blessing all help.
      case 'brandAsk': {
        const r = rel(gs);
        const odds = Utils.clamp(0.1 + (r - 50) * 0.018 + st.standing * 0.01 + (blessed(gs) ? 0.1 : 0), 0.05, 0.85);
        const rng = new window.XCD.core.SeededRNG((gs.seed + t * 53 + 11) >>> 0);
        if (rng.bool(odds)) {
          const amt = (vars && vars.deals && vars.deals.find((x) => x != null)) || (vars && vars.deal) || 0;
          if (amt && Life()) { Life().addMoney(gs, amt, `NIL deal: ${(vars && vars.brand) || 'brand'}`); lines.push(`+${money(amt)} NIL`); }
          setRel(gs, rel(gs) + 1); lines.push('Coach relationship +1');
          return '{coach} called compliance and the {sponsor} rep, and signed off. The deal is yours.';
        }
        setRel(gs, rel(gs) - 1); lines.push('Coach relationship -1');
        return '{coach} said no: the {sponsor} contract comes first.';
      }
      case 'nil': {
        const d = raiseNil(gs);
        lines.push(d > 0 ? `NIL +${money(d)} a year (now ${money(nilNow(gs))})` : 'NIL maxed');
        st.nilYear = gs.year;
        return null;
      }
      case 'raise': {
        const d = setScholarship(gs, scholarshipPct(gs) + 20, 'raise');
        lines.push(d > 0 ? `Scholarship +${d}%` : 'Scholarship maxed');
        if (d > 0) { const bn = billNote(gs); if (bn) lines.push(bn); }
        st.raiseYear = gs.year;
        return null;
      }
      case 'exit': return exitReview(gs, lines);
      case 'exitAsk': {
        const g = goalStatus(gs);
        const r = rel(gs);
        const rng = new window.XCD.core.SeededRNG((gs.seed + gs.year * 97 + 13) >>> 0);
        const odds = Utils.clamp(0.15 + (r - 60) * 0.02 + (g && g.met ? 0.3 : 0), 0.03, 0.9);
        const review = exitReview(gs, lines);
        if (scholarshipCap(gs) > scholarshipPct(gs) && rng.bool(odds)) {
          const d = setScholarship(gs, scholarshipPct(gs) + 20, 'exit');
          lines.push(`Scholarship +${d}%`);
          return `${review ? review + ' ' : ''}${coachName(headCoach(gs))} agreed: more scholarship money next year.`;
        }
        setRel(gs, rel(gs) - 2); lines.push('Coach relationship -2');
        return `${review ? review + ' ' : ''}${scholarshipCap(gs) ? 'They said not this year.' : 'There is no athletic aid at this level.'}`;
      }
      case 'exitCut': {
        const d = setScholarship(gs, 0, 'cut');
        if (d < 0) lines.push('Scholarship lost');
        return null;
      }
      case 'portal':
        if (Portal()) Portal().open(gs, "Not in the coach's plans");
        lines.push('In the transfer portal');
        return null;
      default: return null;
    }
  }

  /* ---------------- a coach fired over a scandal ---------------- */
  // The school dismisses the coach a storyline started with (vars.coachId):
  // a dismissal like the carousel's shock exits (a free agent with a damaged
  // name, never rehired there), then the search fills the chair at once and
  // you get the usual decision: stay with the new staff, or enter the portal.
  const FIRE_WHY = {
    doping: 'after an investigation into injections given to its runners',
    cover: 'for covering up a doping program'
  };
  function fireCoach(gs, why, vars, lines) {
    const s = school(gs);
    const c = headCoach(gs);
    if (!s || !c || c.isPlayer) return null;
    if (vars && vars.coachId && vars.coachId !== c.id) return null; // that coach is already gone
    const Legacy = window.XCD.engine.Legacy;
    const Careers = window.XCD.engine.Careers;
    if (Legacy && Legacy.closeStint) Legacy.closeStint(gs, c, s, gs.year, 'dismissed');
    c.schoolId = null; c.hotSeat = 0; c.hotSeatYears = 0; c.podiumMissStreak = 0; c.poolYears = 0;
    c.reputation = Utils.clamp((c.reputation || 20) - 15, 1, 99);
    s.coachId = null;
    s.coachChangedYear = gs.year;
    gs.logNews(`🚨 FIRED: ${s.name} dismisses ${c.fullName} ${FIRE_WHY[why] || 'after an internal investigation'}.`);
    lines.push(`${coachName(c)} fired`);
    if (Careers && Careers.fillVacancy) {
      const rng = new window.XCD.core.SeededRNG((gs.seed + now(gs) * 41 + 3) >>> 0);
      Careers.fillVacancy(gs, s, rng, 0);
    }
    checkCoachChange(gs);
    return null;
  }

  // Judge the season goal; a strong relationship and a met goal earn a bump.
  function exitReview(gs, lines) {
    const st = state(gs);
    if (st.exitDone === gs.year) return null;
    st.exitDone = gs.year;
    const g = goalStatus(gs);
    let text = null;
    // The goal itself was judged at the Week 17 review (or is judged now, if
    // that review never ran).
    if (g && st.reviewYear !== gs.year) text = goalReview(gs, lines).text;
    else if (g) text = g.met ? `You hit your goal (${g.label}).` : `You came up short of your goal (${g.label}).`;
    let raised = 0;
    if (rel(gs) >= 75 && g && g.met && scholarshipCap(gs) > scholarshipPct(gs)) {
      raised = setScholarship(gs, scholarshipPct(gs) + 10, 'exit');
      if (raised > 0) lines.push(`Scholarship +${raised}%`);
    }
    // Promises that come due now: money, if you held up your end.
    const pers = personality(gs);
    const rng = new window.XCD.core.SeededRNG((gs.seed + gs.year * 61 + 7) >>> 0);
    ['aid', 'nil'].forEach((key) => {
      const p = openPromise(gs, key);
      if (!p) return;
      if (!(g && g.met)) { p.status = 'void'; p.note = 'You did not hit your goal, so the promise was off.'; return; }
      if (key === 'aid' && raised > 0) { settlePromise(gs, p, 'kept', 'They kept their word.', lines); return; }
      const room = key === 'aid' ? scholarshipCap(gs) > scholarshipPct(gs) : nilNow(gs) < nilCap(gs);
      if (!room) { p.status = 'void'; p.note = 'You were already at the most they can give.'; return; }
      if (rng.bool(pers.keep)) {
        if (key === 'aid') { const d = setScholarship(gs, scholarshipPct(gs) + 15, 'promise'); if (d > 0) { lines.push(`Scholarship +${d}%`); const bn = billNote(gs); if (bn) lines.push(bn); } }
        else { const d = raiseNil(gs); if (d > 0) lines.push(`NIL +${money(d)} a year`); }
        settlePromise(gs, p, 'kept', 'They kept their word.', lines);
        text = `${text ? text + ' ' : ''}And ${coachName(headCoach(gs))} kept their promise.`;
      } else {
        settlePromise(gs, p, 'broken', 'The money never came.', lines);
        text = `${text ? text + ' ' : ''}The ${key === 'aid' ? 'scholarship money' : 'NIL deal'} ${coachName(headCoach(gs))} promised never came.`;
      }
    });
    return text;
  }

  /* ---------------- the Week 17 review ---------------- */
  // Your season goal, judged: a reward for a goal met (more for a hard
  // one), lost trust for a goal missed (more for an easy one).
  function goalReview(gs, lines) {
    const st = state(gs);
    const g = goalStatus(gs);
    if (!g || st.reviewYear === gs.year) return { text: null };
    st.reviewYear = gs.year;
    const def = AC().COACH_GOALS.find((x) => x.key === g.key) || { tier: 1 };
    const tier = def.tier || 1;
    const a = runner(gs);
    st.goalLog.unshift({ year: gs.year, key: g.key, label: g.label, met: g.met, progress: g.progress });
    let text;
    if (g.met) {
      const up = [3, 5, 8, 12][tier - 1];
      setRel(gs, rel(gs) + up); lines.push(`Coach relationship +${up}`);
      st.standing = Utils.clamp(st.standing + tier * 2, -AC().COACH.STANDING_MAX, AC().COACH.STANDING_MAX);
      const mo = tier >= 4 ? 6 : 4;
      a.morale = Utils.clamp((a.morale ?? 70) + mo, 0, 100); lines.push(`Morale +${mo}`);
      a.confidence = Utils.clamp((a.confidence ?? 60) + tier, 10, 99); lines.push(`Confidence +${tier}`);
      text = `You hit your goal: ${g.label} (${g.progress}). ${coachName(headCoach(gs))} is proud of you.`;
      if (tier >= 3) {
        // A national title (tier 4) is worth twice the money of a tier-3 goal.
        if (scholarshipCap(gs) > scholarshipPct(gs)) { const d = setScholarship(gs, scholarshipPct(gs) + (tier >= 4 ? 20 : 10), 'goal'); if (d > 0) { lines.push(`Scholarship +${d}%`); const bn = billNote(gs); if (bn) lines.push(bn); text += ' A goal that big earned you more scholarship money.'; } }
        else if (nilPool(gs) && nilNow(gs) < nilCap(gs)) { const d = raiseNil(gs, tier >= 4 ? 2 : 1); if (d > 0) { lines.push(`NIL +${money(d)} a year`); text += ' A goal that big earned you more NIL money.'; } }
      }
    } else {
      // Missing a long shot costs the least trust.
      const down = [6, 4, 3, 2][tier - 1];
      setRel(gs, rel(gs) - down); lines.push(`Coach relationship -${down}`);
      const L = AW().state(gs);
      if (L) { L.buyIn = Utils.clamp(L.buyIn - 3, 0, 100); lines.push('Coach buy-in -3'); }
      const mo = tier >= 4 ? 2 : 4;
      a.morale = Utils.clamp((a.morale ?? 70) - mo, 0, 100); lines.push(`Morale -${mo}`);
      text = `You came up short of your goal: ${g.label} (${g.progress}). ${tier === 1 ? `${coachName(headCoach(gs))} expected you to get there.` : `${coachName(headCoach(gs))} is disappointed.`}`;
    }
    return { text, met: g.met, label: g.label };
  }

  /* ---------------- the last-ditch offer ---------------- */
  // You entered the portal on good terms with the coach and the team: the
  // coach may call with an offer to keep you (more money, or a bigger role).
  // relBefore and bondBefore are from before the portal's own penalty.
  function maybeLastDitch(gs, relBefore, bondBefore) {
    const st = state(gs);
    const c = headCoach(gs);
    if (!c || relBefore < 62 || bondBefore < 55) return false;
    const spot = AW().teamSpot(gs);
    const rank = spot ? spot.rank : 10;
    const odds = Utils.clamp(0.3 + (relBefore - 62) * 0.015 + (bondBefore - 55) * 0.01 + st.standing * 0.01 + (rank <= 3 ? 0.15 : rank <= 7 ? 0.05 : -0.1), 0.15, 0.8);
    const rng = new window.XCD.core.SeededRNG((gs.seed + now(gs) * 67 + 23) >>> 0);
    if (!rng.bool(odds)) return false;
    const offer = {};
    const room = scholarshipCap(gs) - scholarshipPct(gs);
    if (room > 0) offer.aid = Math.min(scholarshipCap(gs), scholarshipPct(gs) + Math.min(room, rank <= 3 ? 30 : 20));
    else if (nilPool(gs) && nilNow(gs) < nilCap(gs)) {
      const share = (rank <= 2 ? 0.05 : rank <= 5 ? 0.03 : rank <= 7 ? 0.015 : 0.008) * 1.5;
      offer.nil = Math.min(nilCap(gs), nilNow(gs) + Math.max(500, Math.round(nilPool(gs) * share / 250) * 250));
    } else offer.role = true;
    const name = coachName(c);
    const what = offer.aid ? `a scholarship raise to ${offer.aid}%` : offer.nil ? `an NIL deal worth ${money(offer.nil)} a year` : 'a bigger role: a featured spot in the race plans and a voice on the team';
    const lines = [offer.aid ? `Scholarship ${scholarshipPct(gs)}% → ${offer.aid}%` : offer.nil ? `NIL ${money(nilNow(gs))} → ${money(offer.nil)} a year` : 'Standing with the coach +8', 'Coach relationship back up +10', 'Team bond +4', 'No penalty for coming back'];
    notice(gs, { kind: 'lastditch', icon: '🙏', title: 'A last-ditch offer', text: `${name} called as soon as your name hit the portal. "We don't want to lose you." They're offering ${what} if you pull your name out.`, lines, offer, decided: false });
    return true;
  }

  function answerLastDitch(gs, id, stay) {
    const st = state(gs);
    const n = st.notices.find((x) => x.id === id && x.kind === 'lastditch');
    if (!n || n.decided) return { ok: false, message: 'That offer is gone.' };
    const P = window.XCD.engine.AthletePortal;
    const t = gs.athleteCareer.transfer;
    n.shown = true; n.decided = true;
    if (!t || !t.open || t.committed) return { ok: false, message: 'You are no longer in the portal.' };
    const lines = [];
    if (!stay) {
      setRel(gs, rel(gs) - 2); lines.push('Coach relationship -2');
      gs.logNews(`${runner(gs).fullName} turns down a last-ditch offer to stay and keeps shopping in the portal.`);
      return { ok: true, text: `${coachName(headCoach(gs))} wished you luck. The offers keep coming in.`, lines };
    }
    const o = n.offer || {};
    P.withdraw(gs, { kept: true });
    if (o.aid) { const d = setScholarship(gs, o.aid, 'kept'); if (d > 0) { lines.push(`Scholarship +${d}% (now ${scholarshipPct(gs)}%)`); const bn = billNote(gs); if (bn) lines.push(bn); } }
    if (o.nil) { gs.athleteCareer.contract.nil = Math.max(nilNow(gs), o.nil); lines.push(`NIL now ${money(nilNow(gs))} a year`); }
    if (o.role) { st.standing = Utils.clamp(st.standing + 8, -AC().COACH.STANDING_MAX, AC().COACH.STANDING_MAX); lines.push('Standing with the coach +8'); }
    setRel(gs, rel(gs) + 10); lines.push('Coach relationship +10');
    const L = AW().state(gs);
    if (L && L.bond != null) { L.bond = Utils.clamp(L.bond + 4, 0, 100); lines.push('Team bond +4'); }
    gs.logNews(`${runner(gs).fullName} pulls out of the transfer portal after a last-ditch offer and stays put.`);
    return { ok: true, text: `You pulled your name out of the portal. ${coachName(headCoach(gs))} kept their word.`, lines };
  }

  // A pop-up from the coach (the review, a raise): shown once.
  function notice(gs, n) {
    const st = state(gs);
    st.seq += 1;
    st.notices.unshift(Object.assign({ id: st.seq, y: gs.year, w: gs.week, shown: false }, n));
    if (st.notices.length > 12) st.notices.length = 12;
  }
  function pendingNotice(gs) {
    const st = gs && gs.athleteCareer && gs.athleteCareer.coach;
    if (!st || !st.notices) return null;
    // In the portal, the old coach's only pop-up is a last-ditch offer, and
    // that offer lapses once you are out of the portal.
    const out = leaving(gs);
    return st.notices.find((n) => !n.shown && n.y === gs.year && (n.kind === 'lastditch' ? out && !gs.athleteCareer.transfer.committed : !out)) || null;
  }
  function markNotice(gs, id) { const n = state(gs).notices.find((x) => x.id === id); if (n) n.shown = true; }

  /* ---------------- talks ---------------- */
  function talkDef(key) { return AC().COACH_TALKS.find((t) => t.key === key) || null; }

  function talkStatus(gs, key) {
    const def = talkDef(key);
    if (!def) return { ok: false, reason: 'Unknown.' };
    if (!active(gs)) return { ok: false, reason: 'Once you are on a college team.' };
    if (!headCoach(gs)) return { ok: false, reason: 'Your coach\'s chair is empty.' };
    const st = state(gs);
    const t = now(gs);
    if (st.talkWeek === t) return { ok: false, reason: 'One conversation a week.' };
    const last = st.cool[key];
    if (last != null && t - last < def.cooldown) return { ok: false, reason: `Again in ${def.cooldown - (t - last)} wk.` };
    const C = CAL();
    const wk = gs.week;
    const spot = AW().teamSpot(gs);
    switch (key) {
      case 'top7':
        if (wk < C.REGULAR_SEASON_START || wk >= C.CONFERENCE_WEEK) return { ok: false, reason: 'During the regular season.' };
        if (spot && spot.inTop7) return { ok: false, reason: 'You are already in the Top 7.' };
        if (st.caseYear === gs.year) return { ok: false, reason: 'Your case is already in.' };
        break;
      case 'scholarship':
        if (wk <= C.NATIONAL_WEEK) return { ok: false, reason: 'After nationals.' };
        if (!scholarshipCap(gs)) return { ok: false, reason: 'No athletic aid at this level.' };
        if (scholarshipPct(gs) >= scholarshipCap(gs)) return { ok: false, reason: 'You are at the maximum.' };
        if (st.raiseYear === gs.year || st.askedRaise === gs.year) return { ok: false, reason: 'Once a year.' };
        break;
      case 'nil': {
        const sc = school(gs);
        if (!sc || !window.XCD.data.divisionFor(sc).nil) return { ok: false, reason: 'No NIL at this level.' };
        if (!nilPool(gs)) return { ok: false, reason: 'The program has no NIL money.' };
        if (st.nilYear === gs.year) return { ok: false, reason: 'Once a year.' };
        if (nilNow(gs) >= nilCap(gs)) return { ok: false, reason: 'You are at the top of what they pay.' };
        if (!nilCaliber(gs)) return { ok: false, reason: "NIL deals go to All-Americans, conference champions and the team's top runners." };
        break;
      }
      case 'tactics': {
        const AR = window.XCD.engine.AthleteRaces;
        if (!(AR && AR.meetThisWeek(gs))) return { ok: false, reason: 'In a week you race.' };
        if (runner(gs).injury || (Life() && Life().isSuspended(gs, runner(gs)))) return { ok: false, reason: 'Not while you are sidelined.' };
        break;
      }
      case 'skip':
        if (wk < C.REGULAR_SEASON_START - 1 || wk >= C.CONFERENCE_WEEK - 1) return { ok: false, reason: 'Regular season only.' };
        if (st.skipNext) return { ok: false, reason: 'Already resting at the next one.' };
        break;
      default: break;
    }
    return { ok: true, odds: talkOdds(gs, key) };
  }

  function talkOdds(gs, key) {
    const def = talkDef(key);
    const a = runner(gs);
    const c = headCoach(gs);
    const r = rel(gs);
    let p = def.base + (r - 55) * 0.012 + (((c && c.relationships) ?? 55) - 55) * 0.006;
    const spot = AW().teamSpot(gs);
    const fat = a.fatigue || 0;
    switch (key) {
      case 'top7': p += spot ? (spot.rank <= 8 ? 0.25 : spot.rank === 9 ? 0.12 : -0.12) : 0; break;
      case 'downweek': p += (fat - 45) * 0.012; break;
      case 'scholarship': {
        const g = goalStatus(gs);
        if (g && g.met) p += 0.25;
        if (spot && spot.rank <= 3) p += 0.15;
        if (r < 60) p *= 0.3;
        break;
      }
      case 'nil': {
        // Your spot, your season's racing, your name, and the money there is.
        if (spot) p += spot.rank <= 2 ? 0.22 : spot.rank <= 5 ? 0.12 : spot.rank <= 7 ? 0.03 : -0.12;
        const best = (a.raceLog || []).filter((x) => x.y === gs.year && typeof x.p === 'number').reduce((m, x) => Math.min(m, x.p), Infinity);
        p += best <= 3 ? 0.15 : best <= 10 ? 0.08 : best <= 25 ? 0.02 : -0.05;
        const L = Life() && Life().state(gs);
        if (L && typeof L.fame === 'number') p += Utils.clamp((L.fame - 35) * 0.004, -0.08, 0.15);
        p += Utils.clamp((nilPool(gs) - 150000) / 1500000, -0.1, 0.12);
        p *= personality(gs).nil;
        // Even a top runner has to make the case: never a sure thing.
        p = Math.min(p, 0.75);
        break;
      }
      case 'pitch': p += (AW().state(gs) && (a.tendencies || []).includes('independent') ? 0.15 : 0) + ((a.raceIQ ?? 55) - 60) * 0.005; break;
      case 'study': { const g = AW().academicsSummary(gs); if ((g.current ?? g.cumulative ?? 3) < 2.5) p += 0.15; break; }
      case 'disagree': p += ((a.leadership ?? 50) - 55) * 0.006; break;
      case 'skip': p += (fat - 40) * 0.012 - (spot && spot.inTop7 ? 0.1 : 0); break;
      case 'tactics': p += (personality(gs).race - 1) * 0.3; break;
      default: break;
    }
    return Math.round(Utils.clamp(p, 0.05, 0.95) * 100) / 100;
  }

  function talk(gs, key) {
    const status = talkStatus(gs, key);
    if (!status.ok) return { ok: false, message: status.reason };
    const def = talkDef(key);
    const st = state(gs);
    st.seq += 1;
    const rng = new window.XCD.core.SeededRNG((gs.seed + now(gs) * 131 + st.seq * 7) >>> 0);
    const win = rng.bool(status.odds);
    const fx = Object.assign({}, win ? def.win : def.lose);
    const lines = [];
    const vars = { note: buyInNote(gs) };
    if (key === 'scholarship') st.askedRaise = gs.year;
    if (key === 'nil') st.nilYear = gs.year;
    const over = applyFx(gs, fx, vars, lines);
    const text = Life()._fill(gs, fx.text || over || (win ? 'It went well.' : 'It did not go your way.'), vars);
    st.cool[key] = now(gs);
    st.talkWeek = now(gs);
    st.log.unshift({ y: gs.year, w: gs.week, kind: 'talk', key, icon: def.icon, title: def.label, win, text, lines });
    if (st.log.length > 40) st.log.length = 40;
    return { ok: true, win, text, lines, odds: status.odds };
  }

  // Shared effect application (dilemma keys plus rel / standing / coach).
  function applyFx(gs, fx, vars, lines) {
    const L = Life();
    const plain = Object.assign({}, fx);
    delete plain.rel; delete plain.standing; delete plain.coach; delete plain.text;
    L._applyFx(gs, plain, vars, 0, lines, null);
    return coachFx(gs, fx, vars, lines);
  }

  // rel / standing / coach keys (also called from AthleteLife.applyFx).
  function coachFx(gs, fx, vars, lines) {
    if (!fx || !gs.athleteCareer) return null;
    const st = state(gs);
    if (fx.rel) {
      // Gains come harder near the top: trust is easy to lose, slow to max.
      // The coach's personality: some warm up faster, some hold a grudge.
      const pers = personality(gs);
      const d = fx.rel > 0 ? Math.max(1, Math.round(fx.rel * pers.relUp * Utils.clamp((95 - rel(gs)) / 40, 0.15, 1))) : Math.min(-1, Math.round(fx.rel * pers.relDown));
      setRel(gs, rel(gs) + d);
      lines.push(`Coach relationship ${d > 0 ? '+' : ''}${d}`);
    }
    if (fx.standing) { st.standing = Utils.clamp(st.standing + fx.standing, -AC().COACH.STANDING_MAX, AC().COACH.STANDING_MAX); }
    return fx.coach ? action(gs, fx.coach, vars, lines) : null;
  }

  /* ---------------- meetings ---------------- */
  function meetingDef(key) { return AC().COACH_MEETINGS.find((m) => m.key === key) || null; }

  // The meeting due this week, or null: { key, variant, vars }.
  function dueMeeting(gs, rng) {
    if (!active(gs) || !headCoach(gs)) return null;
    // On your way out (in the portal, or committed elsewhere): the coach you
    // are leaving calls no more meetings, the end-of-season one included.
    if (leaving(gs)) return null;
    const st = state(gs);
    const a = runner(gs);
    const C = CAL();
    const wk = gs.week, y = gs.year, t = now(gs);
    const once = (k) => st.met[k] === y;
    const life = Life() ? Life().state(gs) : null;
    const spot = AW().teamSpot(gs);
    const acad = AW().academicsSummary(gs);
    const cName = coachName(headCoach(gs));
    // 1) Conduct: a suspension started.
    if (life && life.suspension && !life.suspension.clean && st.met.conductFor !== life.suspension.until) {
      st.met.conductFor = life.suspension.until;
      return { key: 'conduct' };
    }
    // 2) Grades: ineligible, or a weak term past the midterm.
    const termKey = `${y}-${acad.term}`;
    if (st.met.grades !== termKey && (acad.ineligible || (wk >= 5 && acad.current != null && acad.current < 2.3))) {
      st.met.grades = termKey;
      const note = acad.ineligible ? "You're academically ineligible. That hurts the whole team." : `A ${acad.current.toFixed(2)} won't keep you eligible.`;
      return { key: 'grades', vars: { note } };
    }
    // 2b) A Top 7 promise, two weeks out: a coach who keeps their word
    //     makes the case for you on the season board.
    const p7 = openPromise(gs, 'top7');
    if (p7 && wk === C.CONFERENCE_WEEK - 2 && spot && !spot.inTop7 && spot.rank <= 9 && st.caseYear !== y && rng.bool(personality(gs).keep)) {
      st.caseYear = y;
    }
    // 3) The championship call.
    if (wk === C.CONFERENCE_WEEK - 1 && !once('lineup') && spot && !a.injury && !acad.ineligible) {
      st.met.lineup = y;
      if (p7) {
        const pl = [];
        if (spot.inTop7) settlePromise(gs, p7, 'kept', 'You are racing the championships, as promised.', pl);
        else if (spot.rank <= 9) settlePromise(gs, p7, 'broken', 'You were close, and they left you out anyway.', pl);
        else { p7.status = 'void'; p7.note = 'You were not close enough to hold them to it.'; }
        if (pl.length) gs.logNews(`🤝 ${pl.join(' · ')}`);
      }
      return spot.inTop7
        ? { key: 'lineup', variant: 'in', vars: { note: `${cName} names the championship Top 7, and you are in it at #${spot.rank} on the season board.` } }
        : { key: 'lineup', variant: 'out', vars: { note: `${cName} names the championship Top 7. You are #${spot.rank} on the season board, outside the seven.` } };
    }
    // 3b) Race week at the regional and national championships, if you
    //     are on the line (this meeting opens the week of the race).
    const AR = window.XCD.engine.AthleteRaces;
    const nextMeet = AR && (wk === C.REGIONAL_WEEK - 1 || wk === C.NATIONAL_WEEK - 1) ? AR.meetThisWeek(gs, wk + 1) : null;
    const entered = nextMeet && (!nextMeet.individualEntries || (nextMeet.schoolIds || []).includes(a.schoolId) || ((nextMeet.individualEntries[a.gender] || []).includes(a.id)));
    if (entered && !once('prerace' + (wk + 1)) && !a.injury && !(life && life.suspension && life.suspension.until >= t + 1)) {
      st.met['prerace' + (wk + 1)] = y;
      const big = wk + 1 === C.NATIONAL_WEEK ? 'the national championship' : 'the regional championship';
      const pers = personality(gs);
      return { key: 'prerace', vars: { note: `It is ${big} week. ${cName} (${pers.label.toLowerCase()}) pulls you aside before practice to talk about the race.` } };
    }
    // 4) End of season.
    // (A three-week window: a conduct or grades meeting the same week only
    // pushes it back, never wipes it out.)
    if (wk >= C.AWARDS_WEEK + 1 && wk <= C.AWARDS_WEEK + 3 && !once('exit')) {
      st.met.exit = y;
      const g = goalStatus(gs);
      // Your final season: a farewell, not a plan for next year.
      const Grad = window.XCD.engine.AthleteGrad;
      if (Grad && Grad.finalSeason && Grad.finalSeason(gs, a)) {
        const done = g ? (g.met ? `You set out to ${g.label.toLowerCase()} and you did it.` : `You set out to ${g.label.toLowerCase()} and came up short.`) : '';
        return { key: 'exit', variant: 'farewell', vars: { note: `${done} Your college career is over, and they want to say thank you.`.trim() } };
      }
      const cut = rel(gs) < 25 && (a.eligibilityRemaining || 0) >= 2;
      // Remembered for the portal: only a cut runner may enter in the summer.
      if (cut) st.cutYear = y;
      const goalNote = g ? (g.met ? `You set out to ${g.label.toLowerCase()} and you did it.` : `You set out to ${g.label.toLowerCase()} and came up short.`) : 'You never set a goal together.';
      const note = cut ? `${goalNote} Then, bluntly: you are not in their plans for next year, and your athletic aid is going away.` : `${goalNote} ${rel(gs) >= 70 ? 'They clearly like having you here.' : rel(gs) >= 45 ? 'They want more from you next year.' : 'Things have been tense between you.'}`;
      return { key: 'exit', variant: cut ? 'cut' : 'ok', vars: { note } };
    }
    // 5) Preseason goals.
    if (wk >= 1 && wk <= 3 && !once('preseason')) {
      st.met.preseason = y;
      const variant = spot && spot.rank <= 2 ? 'elite' : spot && spot.rank <= 10 ? 'contender' : 'depth';
      return { key: 'preseason', variant };
    }
    // 6) Midseason review.
    if ((wk === 8 || wk === 9) && !once('midseason')) { st.met.midseason = y; return { key: 'midseason', vars: { note: buyInNote(gs) } }; }
    // 7) After a race: a bad one, or a great one.
    const r = a.raceLog && a.raceLog[0];
    if (r && r.y === y && r.w === wk && (st.met.raceT == null || t - st.met.raceT >= 4) && spot) {
      const m = bigMeet(gs, r);
      const big = m && (m.type === 'national' || m.type === 'regional' || m.type === 'conference');
      const tp = r.tp || null;
      if (r.dnf || (tp && tp >= spot.rank + 3 && tp > 5)) { st.met.raceT = t; return { key: 'bad_race' }; }
      if ((tp && tp <= 3 && tp <= spot.rank - 2) || (big && r.p <= 15) || r.p === 1) { st.met.raceT = t; return { key: 'great_race' }; }
    }
    // 8) Mentor a freshman (sophomores and up).
    if (wk >= 3 && wk <= 10 && !once('mentor') && (a.yearsOnCampus || 1) >= 2 && rng.bool(0.3)) {
      const fresh = gs.getRoster(a.schoolId, a.gender).filter((x) => x.id !== a.id && (x.yearsOnCampus || 1) <= 1);
      if (fresh.length) { st.met.mentor = y; return { key: 'mentor', vars: { freshman: rng.choice(fresh).fullName } }; }
    }
    // 9) Coaching rumors (not for a runner in their last season).
    const lastYear = window.XCD.engine.AthleteGrad && window.XCD.engine.AthleteGrad.finalSeason && window.XCD.engine.AthleteGrad.finalSeason(gs, a);
    if (wk >= 14 && wk <= 18 && !once('job_rumor') && !lastYear) {
      const c = headCoach(gs);
      const hot = (c.reputation || 0) >= 60 || (school(gs).prestige || 0) >= 72;
      if (rng.bool(hot ? 0.2 : 0.05)) { st.met.job_rumor = y; return { key: 'job_rumor' }; }
    }
    return null;
  }

  /* ---------------- coach changes ---------------- */
  // Called weekly and right after the rollover.
  function checkCoachChange(gs) {
    if (!active(gs)) return;
    const st = state(gs);
    const s = school(gs);
    const cur = s && s.coachId && gs.getCoach(s.coachId) ? s.coachId : null;
    if (!st.known) { st.known = true; st.coachId = cur; return; } // first look
    if (cur === st.coachId) return;
    const t = now(gs);
    const prevId = st.coachId;
    const recent = st.change && t - st.change.t <= 10;
    st.coachId = cur;
    if (!prevId || recent) {
      // An open chair is filled: news, no new decision.
      if (cur) {
        if (st.change && recent) { st.change.newId = cur; st.change.newName = gs.getCoach(cur).fullName; }
        gs.logNews(`🧢 ${gs.getCoach(cur).fullName} is the new head coach at ${s.name}.`);
        Events().emit(gs, 'athlete:newCoach', { coach: gs.getCoach(cur).fullName, school: s.name });
      }
      return;
    }
    const a = runner(gs);
    const old = gs.getCoach(prevId);
    const oldName = old ? old.fullName : (st.lastCoachName || 'Your coach');
    // On your way out (in the portal, or committed elsewhere): the school
    // you are leaving changing coaches is news, not your decision.
    if (leaving(gs)) {
      gs.logNews(`🧢 ${oldName} is out as head coach at ${s.name}.${cur ? ` ${gs.getCoach(cur).fullName} takes over.` : ' The search is on.'}`);
      st.change = null;
      return;
    }
    const offseason = gs.week > CAL().NATIONAL_WEEK;
    const canMove = offseason ? (a.eligibilityRemaining || 0) >= 2 : (a.eligibilityRemaining || 0) >= 1;
    st.change = {
      t, y: gs.year, w: gs.week, oldName, newId: cur, newName: cur ? gs.getCoach(cur).fullName : null,
      window: offseason ? 'offseason' : 'summer', decided: !canMove, choice: null, shown: false, canMove
    };
    st.standing = 0; st.caseYear = null; st.blessUntil = -1; st.skipNext = false;
    voidPromises(gs, `${oldName} left before it came due.`);
    gs.logNews(`🧢 ${oldName} is out as head coach at ${s.name}.${cur ? ` ${gs.getCoach(cur).fullName} takes over.` : ' The search is on.'}`);
    Events().emit(gs, 'athlete:coachLeft', { coach: oldName, school: s.name, canMove, newCoach: st.change.newName });
  }

  function decideChange(gs, choice) {
    const st = state(gs);
    const ch = st.change;
    if (!ch || ch.decided) return { ok: false, message: 'Nothing to decide.' };
    ch.decided = true;
    ch.choice = choice;
    if (choice === 'portal') {
      const r = Portal() ? Portal().open(gs, 'Coach change') : { ok: false };
      return r.ok ? { ok: true, text: 'You entered the transfer portal. Offers will come in over the next week or two.' } : r;
    }
    st.standing = Utils.clamp(st.standing + 4, -20, 20);
    return { ok: true, text: 'You are staying. The new staff will remember that you stuck around.' };
  }

  function blockingDecision(gs) {
    if (!gs || !gs.athleteCareer || !gs.athleteCareer.coach) return null;
    const ch = gs.athleteCareer.coach.change;
    if (ch && !ch.decided) {
      return {
        title: 'Your coach is gone',
        body: `${ch.oldName} is out. Decide whether to stay or enter the transfer portal before the week can advance.`,
        screen: 'athcoach'
      };
    }
    return Portal() ? Portal().blockingDecision(gs) : null;
  }

  /* ---------------- the week ---------------- */
  function processWeek(gs) {
    if (!active(gs)) return;
    const st = state(gs);
    const t = now(gs);
    st.standing = Math.round(st.standing * AC().COACH.STANDING_DECAY * 100) / 100;
    // A coach-approved easy week ends: back to what you were doing.
    if (st.excuseWeek === t && st.restoreChoice) { AW().setTraining(gs, st.restoreChoice); st.restoreChoice = null; }
    // Rested through an invitational? The favor is used.
    if (st.skipNext) {
      const s = school(gs);
      const raced = gs.season && Object.values(gs.season.meets).some((m) => m.week === gs.week && m.results && (m.results.M || m.results.W) &&
        (m.schoolIds || []).includes(s.id) && !window.XCD.engine.Races.isTopSevenMeet(m));
      if (raced) { st.skipNext = false; gs.logNews(`${runner(gs).fullName} rested this week with the coach's blessing.`); }
    }
    const c = headCoach(gs);
    if (c) st.lastCoachName = c.fullName;
    // A "stay healthy" goal ends with the first injury of the season.
    if (st.goal && st.goal.year === gs.year && st.goal.key === 'healthy' && runner(gs).injury && gs.week <= CAL().NATIONAL_WEEK) st.goal.hurt = true;
    // A big day at nationals pays on its own (pop-up as Week 16 begins).
    if (gs.week === CAL().NATIONAL_WEEK) nationalsBump(gs);
    // Week 17: the season goal is reviewed (the pop-up opens as Week 17
    // begins). Not by a coach you are leaving.
    if (gs.week === CAL().AWARDS_WEEK && st.goal && st.goal.year === gs.year && st.reviewYear !== gs.year && !leaving(gs)) {
      const lines = [];
      const r = goalReview(gs, lines);
      if (r.text) notice(gs, { kind: 'review', icon: r.met ? '🎯' : '📉', title: r.met ? 'Season review: goal met' : 'Season review: goal missed', text: r.text, lines });
    }
    checkCoachChange(gs);
    if (Portal()) Portal().processWeek(gs);
  }

  function afterRollover(gs) {
    if (!gs.athleteCareer) return;
    const st = state(gs);
    st.caseYear = null; st.skipNext = false;
    checkCoachChange(gs);
  }

  /* ---------------- read model ---------------- */
  function summary(gs) {
    const a = runner(gs);
    const c = headCoach(gs);
    const r = rel(gs);
    const st = state(gs);
    const L = AW().state(gs);
    const tp = c ? window.XCD.data.trainingPhilosophy && window.XCD.data.trainingPhilosophy(c.trainingPhilosophy) : null;
    return {
      coach: c ? { id: c.id, name: c.fullName, short: coachName(c), relationships: c.relationships ?? 55, philosophy: tp ? tp.label : c.trainingPhilosophy, age: c.age, personality: personalityOf(c) } : null,
      promises: st.promises.slice(0, 6),
      rel: Math.round(r), label: relLabel(r), buyIn: Math.round(L.buyIn),
      drivers: drivers(gs), target: Math.round(targetBonus(gs, a)),
      bias: boardBias(gs, a), dev: Math.round((devMult(gs, a) - 1) * 1000) / 10,
      doghouse: r < AC().COACH.DOGHOUSE, blessed: blessed(gs), skipNext: st.skipNext, caseIn: st.caseYear === gs.year,
      goal: goalStatus(gs), goalLog: st.goalLog.slice(0, 6),
      scholarship: gs.athleteCareer.contract ? gs.athleteCareer.contract.scholarship : null,
      nil: gs.athleteCareer.contract ? gs.athleteCareer.contract.nil || 0 : 0,
      change: st.change, log: st.log.slice(0, 20), talkedThisWeek: st.talkWeek === now(gs)
    };
  }

  function markChangeShown(gs) { const st = state(gs); if (st.change) st.change.shown = true; }

  // Cut by the coach at the end of `year`'s season ("not in their plans").
  function wasCut(gs, year) {
    const st = gs && gs.athleteCareer && gs.athleteCareer.coach;
    return !!(st && st.cutYear != null && st.cutYear === year);
  }

  window.XCD.engine.AthleteCoach = {
    wasCut, state, active, summary, drivers, targetBonus, boardBias, devMult, compliance, skipsMeet, blessed,
    talkStatus, talkOdds, talk, dueMeeting, meetingDef, coachFx, action, goalStatus, fireCoach,
    checkCoachChange, decideChange, blockingDecision, markChangeShown,
    processWeek, afterRollover, scholarshipPct, scholarshipCap, setScholarship, headCoach, coachName,
    personality, personalityOf, goalReview, maybeLastDitch, answerLastDitch, leaving, nilCaliber, nationalsBump, pendingNotice, markNotice, notice
  };
})();
