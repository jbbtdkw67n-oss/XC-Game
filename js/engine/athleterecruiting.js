/*
 * Athlete Career, Phase 2: the senior-fall recruitment of the player's runner.
 *
 * The runner is a real recruit, so every CPU staff can already work them
 * through the normal recruiting economy. This module adds the runner's side
 * of the story on top of it:
 *
 *   - Contacts and offers arrive across the fall from the divisions you picked
 *     (all three by default; AthleteCareer.targetDivisions).
 *     Which schools reach out depends on your level (would you crack their
 *     lineup?), how realistic you are for them, where you're from, and your
 *     recruiting preferences and tendencies.
 *   - Every offer is a full pitch: NIL money, a scholarship (or walk-on /
 *     roster spot), your projected depth-chart spot and role, the coach's
 *     training and race philosophies, how competitive the team is, and how
 *     far it is from home.
 *   - Your Top 5 tells programs where they stand: schools on it push harder
 *     and offer sooner; schools left off it cool off and can pull offers.
 *   - Up to five interactive official visits: pick three activities, learn
 *     what you can't see from home, and leave with a grade for the school.
 *   - Commit, decommit (programs remember), and sign on Signing Day.
 *   - Nike Cross Nationals for 5★ runners and some 4★ runners.
 *
 * State lives on gs.athleteCareer.recruiting (saved with the game).
 *
 *   AthleteRecruiting.processWeek(gs, rng)          weekly tick (advanceWeek)
 *   AthleteRecruiting.state(gs)                     the recruiting state
 *   AthleteRecruiting.offers(gs) / contacts(gs)     school records, sorted
 *   AthleteRecruiting.pitch(gs, sid)                full detail for one school
 *   AthleteRecruiting.setTop5(gs, ids) / announceTop5(gs)
 *   AthleteRecruiting.canVisit(gs, sid) / visit(gs, sid, activityKeys)
 *   AthleteRecruiting.commit(gs, sid) / decommit(gs)
 *   AthleteRecruiting.setTargetDivisions(gs, list)  add / drop divisions mid-fall
 *   AthleteRecruiting.answerDivisionPrompt(gs, a)   DI-only, no offers: 'open' | 'walkon' | 'wait'
 *   AthleteRecruiting.onNXN(gs, rng, scoredByGender) hook from Awards.runNXN
 */
(function () {
  const D = window.XCD.data;
  const Utils = window.XCD.core.Utils;
  const AC = () => D.ATHLETE_CAREER;
  const R = () => AC().RECRUITING;
  const Rec = () => window.XCD.engine.Recruiting;
  const Events = () => window.XCD.engine.Events;

  /* ---------------- state ---------------- */
  function state(gs) {
    const ac = gs.athleteCareer;
    if (!ac) return null;
    if (!ac.recruiting) {
      ac.recruiting = {
        schools: {},
        top5: [],
        announced: null,
        visitsUsed: 0,
        visitWeek: null,
        committedTo: null,
        commitWeek: null,
        decommits: 0,
        history: [],
        nxn: null,
        signed: null,
        plan: null
      };
    }
    // Saves from before the list became a Top 5 carried a Top 10.
    if (ac.recruiting.top10) {
      if (!ac.recruiting.top5 || !ac.recruiting.top5.length) ac.recruiting.top5 = ac.recruiting.top10.slice(0, R().TOP5_SIZE);
      delete ac.recruiting.top10;
    }
    return ac.recruiting;
  }

  function runner(gs) {
    return (gs.world.recruits || {})[gs.playerAthleteId] || null;
  }

  function active(gs) {
    const ac = gs.athleteCareer;
    const rec = runner(gs);
    return !!(gs.isAthlete && gs.isAthlete() && ac && ac.phase === 'recruiting' && rec && !rec.signed);
  }

  function divOf(school) { return school.division || 'DI'; }

  // The divisions the runner wants to hear from (the creator's picks, or
  // changed on the Recruitment screen). Only those programs reach out.
  function targets(gs) { return window.XCD.engine.AthleteCareer.targetDivisions(gs); }
  function inTarget(gs, school) { return !!school && targets(gs).includes(divOf(school)); }

  /* ---------------- how a program sees you ---------------- */
  // Your projected spot on the team next fall: 1 + returning runners who'd
  // still be ahead of your projected freshman level.
  function projectedSpot(gs, school, rec) {
    const proj = Rec().projectedFreshmanOverall(rec);
    const returners = gs.getRoster(school.id, rec.gender)
      .filter((a) => (a.eligibilityRemaining || 0) > 1 && a.id !== rec.id);
    return 1 + returners.filter((a) => a.currentOverall > proj).length;
  }

  function levelScore(spot) {
    return spot <= 3 ? 92 : spot <= 5 ? 82 : spot <= 7 ? 70 : spot <= 10 ? 52 : spot <= 14 ? 36 : 22;
  }

  // How realistic you are for them, both ways: a program far below your
  // level knows a star won't come, and a power far above it rarely spends a
  // call on a runner it doesn't need. Each division measures you against its
  // own level. A DII/DIII program that knows you want its level (you left
  // Division I out) mostly drops the long-shot worry.
  function realism(gs, school, rec) {
    const div = divOf(school);
    const table = (R().STAR_PRESTIGE_BY_DIV || {})[div] || R().STAR_PRESTIGE;
    const gap = (table[rec.starRating] || 50) - school.prestige;
    if (gap >= 0) {
      const base = gap > 28 ? 0.12 : gap > 18 ? 0.35 : gap > 10 ? 0.7 : 1;
      if (div === 'DI' || base >= 1 || !inTarget(gs, school)) return base;
      const lift = targets(gs).includes('DI') ? 0.3 : 0.75;
      return Math.max(0.4, base + (1 - base) * lift);
    }
    const over = -gap;
    return over > 30 ? 0.06 : over > 20 ? 0.2 : over > 12 ? 0.5 : 1;
  }

  function distanceFor(rec, school) {
    return rec.hometownState === 'INT' ? 1500 : Math.round(Rec().distanceMiles(rec.hometownState, school.state));
  }

  // Running and personality tendencies that make a program like you more,
  // with the reason they'd give.
  function tendencyFit(gs, school, rec) {
    const coach = gs.getCoach(school.coachId);
    const tp = (coach && coach.trainingPhilosophy) || 'balanced';
    const rp = (coach && coach.racePhilosophy) || 'even';
    const t = rec.tendencies || [];
    const out = { bonus: 0, reasons: [] };
    const add = (n, why) => { out.bonus += n; if (why && n > 0) out.reasons.push(why); };
    if (t.includes('mileage') && tp === 'high-mileage') add(8, 'Their high-mileage program wants a runner who can handle the volume.');
    if (t.includes('aerobic') && (tp === 'norwegian' || tp === 'polarized' || tp === 'high-mileage')) add(6, 'Your aerobic engine fits their training.');
    if (t.includes('speed') && tp === 'speed') add(8, 'Their speed-development program loves your wheels.');
    if (t.includes('hills') && tp === 'strength-endurance') add(7, 'Their strength-endurance work suits a hill specialist.');
    if (t.includes('kicker') && rp === 'sit-and-kick') add(7, 'Their sit-and-kick race plans need a closer.');
    if (t.includes('kicker') && rp === 'aggressive') add(-3);
    if ((t.includes('consistent') || t.includes('bigmeet')) && school.prestige >= 75) add(5, 'Contenders need runners who deliver on the big day.');
    if (t.includes('inconsistent')) add(-4);
    if (t.includes('fragile')) add(-5);
    if (t.includes('hardworking') || t.includes('disciplined')) add(3, 'Coaches hear you are a worker.');
    if (t.includes('coachable')) add(3);
    if (t.includes('rebellious')) add(-4);
    if (t.includes('leader') && school.prestige < 60) add(4, 'They want a leader to build around.');
    if (t.includes('academic') && school.academics >= 78) add(4, 'Their academics match your goals.');
    if (t.includes('hills')) {
      const home = D.homeCourseFor ? D.homeCourseFor(school) : null;
      if (home && /hill|mountain|ridge|bluff/i.test(home.name || '')) add(3, 'Their hilly home course suits you.');
    }
    return out;
  }

  // The program's want for you, 0-100.
  function wantFor(gs, school, rec) {
    const spot = projectedSpot(gs, school, rec);
    const fit = Rec().fitScore(gs, school, rec, null);
    const tf = tendencyFit(gs, school, rec);
    const want = levelScore(spot) * 0.6 + fit * 0.4 + tf.bonus;
    return { want: Utils.clamp(Math.round(want), 1, 99), spot, fit, tend: tf };
  }

  function whyLines(gs, school, rec, w) {
    const lines = [];
    const role = AC().depthRole(w.spot);
    if (w.spot <= 5) lines.push(`You'd be a ${role.label.toLowerCase()} for them right away.`);
    else if (w.spot <= 7) lines.push('They see you in their championship seven as a freshman.');
    const dist = distanceFor(rec, school);
    if (dist < 150) lines.push('You\'re a local kid, and they want to keep you home.');
    return lines.concat(w.tend.reasons).slice(0, 3);
  }

  /* ---------------- offers ---------------- */
  // The runner's academic standing, 0-100: the GPA this school year (2.0 →
  // 20, 3.0 → 55, 4.0 → 95), blended with the Academics rating until enough
  // grades are in. Posted term grades count in full.
  function gpaScore(gpa) {
    if (gpa == null) return null;
    if (gpa <= 2) return Utils.clamp(gpa * 10, 0, 20);
    if (gpa <= 3) return 20 + (gpa - 2) * 35;
    return Utils.clamp(55 + (gpa - 3) * 40, 0, 100);
  }
  function academicStanding(gs, person) {
    const rating = (person && person.academics) ?? 55;
    const AW = window.XCD.engine.AthleteWeek;
    let sum = null;
    try { sum = AW && AW.academicsSummary ? AW.academicsSummary(gs) : null; } catch (e) { sum = null; }
    if (!sum) return rating;
    const L = AW.state(gs);
    const posted = (sum.history || []).filter((h) => h.level === sum.level && h.y === gs.year).slice(-1)[0];
    if (posted) return gpaScore(posted.gpa);
    const n = (L && L.academics && L.academics.term && L.academics.term.n) || 0;
    const g = gpaScore(sum.current ?? sum.cumulative);
    if (g == null) return rating;
    const wg = Utils.clamp(0.3 + n * 0.08, 0.3, 0.9);
    return g * wg + rating * (1 - wg);
  }

  // DIII academic aid in steps of 10%, 0-60.
  function aidFor(gs, school, person, want, rng) {
    const score = academicStanding(gs, person) * 0.5 + (school.academics || 50) * 0.3 + (want || 50) * 0.2;
    const band = (R().DIII_AID_BANDS.find(([min]) => score >= min) || [0, 0])[1];
    const jitter = rng ? rng.int(-1, 1) * 10 : 0;
    return band ? Utils.clamp(band + jitter, 0, R().DIII_AID_MAX) : 0;
  }
  function rosterSpot(aidPct) {
    return { type: 'roster', pct: 0, aidPct: aidPct || 0, aidKind: 'academic', label: aidPct ? `Roster spot · ${aidPct}% academic aid` : 'Roster spot' };
  }

  /* ---------------- offer tiers: the one source of offer labels ---------------- */
  // What a scholarship object is worth, in the board's terms. Older saves'
  // labels ("Roster spot (no athletic aid)") read the same way as new ones.
  function tierOfScholarship(sch) {
    const x = sch || {};
    if (x.type === 'scholarship' && (x.pct || 0) >= 100) return { key: 'full', label: 'Full scholarship', short: 'Full', rank: 1000, tone: 'gold' };
    if (x.type === 'scholarship' && x.pct > 0) return { key: 'pct', label: `${x.pct}% scholarship`, short: `${x.pct}%`, rank: 100 + x.pct, tone: x.pct >= 60 ? 'good' : 'ok' };
    if (x.type === 'roster') {
      const aid = x.aidPct || 0;
      return { key: 'roster', label: aid ? `Roster spot · ${aid}% academic aid` : 'Roster spot', short: aid ? `Roster+${aid}%` : 'Roster', rank: 80 + aid / 10, tone: aid >= 30 ? 'good' : 'ok' };
    }
    return { key: 'pwo', label: 'Preferred walk-on', short: 'PWO', rank: 80, tone: 'ok' };
  }
  // The label for an offer's aid (signing news, contracts, pop-ups).
  function offerLabel(offer) { return offer ? tierOfScholarship(offer.scholarship).label : 'No offer'; }

  // Each offer keeps a short history of what it was worth (made, raised,
  // cut), for the board's ↑ / ↓ and the pitch.
  function noteOffer(gs, s) {
    if (!s || !s.offer) return;
    const t = tierOfScholarship(s.offer.scholarship);
    const h = s.offerHistory || (s.offerHistory = []);
    const last = h[h.length - 1];
    if (last && last.label === t.label && last.nil === (s.offer.nil || 0)) return;
    h.push({ week: gs.week, label: t.label, rank: t.rank, nil: s.offer.nil || 0 });
    if (h.length > 6) h.splice(0, h.length - 6);
  }

  /*
   * The aid in an offer, by division, for recruits and transfers alike
   * (js/engine/athleteportal.js uses it too). opts: { spot, want, stars,
   * person, rng }.
   *   DI   full model: full rides for elite top-3 runners, partials below
   *   DII  partial: rarely a full ride for a top-2 runner at a strong DII
   *        program, 50-80% for a top 3, 30-60% top 7, 10-30% top 10
   *   DIII no athletic aid: a roster spot, plus academic aid
   */
  function scholarshipFor(gs, school, opts) {
    const { spot, rng } = opts;
    const want = opts.want ?? 60;
    const model = D.divisionFor(school).scholarshipModel;
    if (model === 'none') return rosterSpot(aidFor(gs, school, opts.person, want, rng));
    let pct;
    if (model === 'full') {
      pct = spot <= 3 && (opts.stars || 3) >= 4 ? 100 : spot <= 5 ? rng.int(6, 9) * 10 : spot <= 7 ? rng.int(4, 7) * 10 : spot <= 10 ? rng.int(2, 4) * 10 : 0;
      // A low-star recruit is a Division I project: small money at most.
      const cap = (R().DI_LOW_STAR_CAP || {})[opts.stars];
      if (cap != null) pct = Math.min(pct, cap);
    } else if (spot <= 2 && school.prestige >= 55 && want >= 80 && rng.bool(0.25)) {
      pct = 100;
    } else {
      pct = spot <= 2 ? rng.int(6, 9) * 10 : spot <= 3 ? rng.int(5, 8) * 10 : spot <= 7 ? rng.int(3, 6) * 10 : spot <= 10 ? rng.int(1, 3) * 10 : 0;
    }
    if (!pct) return { type: 'walkon', pct: 0, label: 'Preferred walk-on' };
    return { type: 'scholarship', pct, label: pct >= 100 ? 'Full scholarship' : `${pct}% scholarship` };
  }

  function nilFor(gs, school, rec, want, rng) {
    if (!D.divisionFor(school).nil) return 0;
    // NIL is for the elite: 5-star and generational recruits, or a runner
    // whose results have made them famous (they're paid like a 4-star).
    const Life = window.XCD.engine.AthleteLife;
    const elite = rec.generational || rec.starRating >= 5;
    if (!elite && !(Life && Life.nilEligible && Life.nilEligible(gs))) return 0;
    const pool = (school.budget && school.budget.nil) || 0;
    const band = rec.generational ? [0.3, 0.5] : R().NIL_SHARE[elite ? rec.starRating : Math.max(4, rec.starRating)] || [0, 0];
    const share = band[0] + (band[1] - band[0]) * Utils.clamp((want - 40) / 55, 0, 1) * (0.8 + rng.next() * 0.4);
    const st = state(gs);
    const wary = st && st.decommits >= 2 ? 0.85 : 1;
    const amt = Math.round(pool * share * wary / 250) * 250;
    return amt >= 500 ? amt : 0;
  }

  function makeOffer(gs, sid, rng, why) {
    const st = state(gs);
    const rec = runner(gs);
    const school = gs.getSchool(sid);
    const s = st.schools[sid];
    if (!school || !s || s.offer || s.pulled || !inTarget(gs, school)) return null;
    const w = wantFor(gs, school, rec);
    const coach = gs.getCoach(school.coachId);
    const row = (gs.rankings && gs.rankings[rec.gender] || []).find((r) => r.schoolId === sid);
    const forceWalkOn = why === 'fallback';
    const want = Math.max(s.want, w.want);
    const schol = forceWalkOn
      ? (D.divisionFor(school).scholarshipModel === 'none' ? rosterSpot(aidFor(gs, school, rec, want, rng)) : { type: 'walkon', pct: 0, label: 'Preferred walk-on' })
      : scholarshipFor(gs, school, { spot: w.spot, want, stars: rec.starRating, person: rec, rng });
    s.offer = {
      week: gs.week,
      year: gs.year,
      scholarship: schol,
      nil: forceWalkOn ? 0 : nilFor(gs, school, rec, Math.max(s.want, w.want), rng),
      spot: w.spot,
      role: AC().depthRole(w.spot).key,
      trainingPhilosophy: (coach && coach.trainingPhilosophy) || 'balanced',
      racePhilosophy: (coach && coach.racePhilosophy) || 'even',
      coachName: coach ? coach.fullName : '',
      rankAtOffer: row ? row.rank : null,
      distance: distanceFor(rec, school),
      division: divOf(school)
    };
    s.planOffer = null;
    s.offerHistory = [];
    noteOffer(gs, s);
    (st.newOffers || (st.newOffers = [])).push({ sid, week: gs.week });
    s.want = Math.max(s.want, 60);
    const ist = rec.getSchoolState(sid, true);
    ist.offered = true;
    ist.interest = Math.max(ist.interest || 0, 30);
    st.history.push({ week: gs.week, type: 'offer', sid });
    const money = s.offer.nil ? ` and $${s.offer.nil.toLocaleString()} in NIL` : '';
    Events().emit(gs, 'athlete:offer', {
      schoolId: sid, school: school.name, division: divOf(school),
      scholarship: offerLabel(s.offer), nil: s.offer.nil, money,
      onVisit: why === 'visit'
    });
    if (rec.starRating >= 4 || school.prestige >= 80) {
      gs.logNews(`🎓 ${rec.fullName} (${'★'.repeat(rec.starRating)}) picks up an offer from ${school.name}.`);
    }
    return s.offer;
  }

  function pullOffer(gs, sid, reason) {
    const st = state(gs);
    const s = st.schools[sid];
    const rec = runner(gs);
    if (!s || !s.offer || s.pulled || st.committedTo === sid) return;
    s.pulled = { week: gs.week, reason };
    const ist = rec.getSchoolState(sid, false);
    if (ist) ist.offered = false;
    st.top5 = st.top5.filter((x) => x !== sid);
    st.history.push({ week: gs.week, type: 'pulled', sid });
    const school = gs.getSchool(sid);
    Events().emit(gs, 'athlete:offerPulled', { schoolId: sid, school: school ? school.name : '?', reason });
  }

  function addContact(gs, sid, rng, source) {
    const st = state(gs);
    if (st.schools[sid]) return st.schools[sid];
    const school = gs.getSchool(sid);
    const rec = runner(gs);
    if (!school || !rec || !inTarget(gs, school) || (st.declined && st.declined[sid])) return null;
    const w = wantFor(gs, school, rec);
    const s = {
      contact: gs.week,
      want: w.want,
      planOffer: null,
      offer: null,
      pulled: null,
      visit: null,
      revealed: {},
      source: source || 'contact'
    };
    st.schools[sid] = s;
    const ist = rec.getSchoolState(sid, true);
    ist.relationship = Math.max(ist.relationship || 0, 8);
    // Will they offer? Programs that need you offer quickly; long shots
    // sometimes take the swing anyway.
    const real = realism(gs, school, rec);
    const lower = divOf(school) !== 'DI';
    // Lower divisions offer readily to a runner who'd crack their top 7.
    const boost = !lower ? 0 : w.spot <= 3 ? 0.25 : w.spot <= 7 ? 0.15 : 0;
    const p = Math.min(0.9, Utils.clamp((w.want - 48) / 38, 0.03, 0.9) * (real < 0.5 ? 0.5 : 1) + boost);
    if (rng.bool(p)) {
      const delay = lower && w.want >= 70
        ? Math.round((100 - w.want) / 20) + rng.int(0, 1)
        : Math.round((100 - w.want) / 16) + rng.int(0, 2);
      s.planOffer = Math.min(D.RECRUITING.SIGNING_WEEK - 1, gs.week + Math.max(1, delay));
    }
    return s;
  }

  /* ---------------- the weekly tick ---------------- */
  // Regional divisions recruit near home; a good runner gets called from
  // farther away.
  function geoWeight(school, rec, dist) {
    if (D.divisionFor(school).recruitingScope !== 'regional') return dist > 1500 ? 0.75 : 1;
    const g = dist < 400 ? 1 : dist < 700 ? 0.7 : dist < 1100 ? 0.35 : 0.12;
    return Math.min(1, g + (rec.starRating >= 3 && dist >= 400 ? 0.15 : 0));
  }

  // Programs in a division that would plausibly call: want ≥ 30, in range.
  function plausiblePool(gs, rec, div) {
    let n = 0;
    for (const school of Object.values(gs.world.schools)) {
      if (divOf(school) !== div) continue;
      if (geoWeight(school, rec, distanceFor(rec, school)) < 0.35) continue;
      if (wantFor(gs, school, rec).want >= 30) n++;
    }
    return n;
  }

  // How many programs from each targeted division reach out across the
  // fall. A left-out division hands most of its share to the ones you kept.
  function quotas(gs, rec, rng) {
    const T = R().CONTACT_TARGET_BY_DIV[rec.starRating] || R().CONTACT_TARGET_BY_DIV[3];
    const on = targets(gs);
    const off = AC().DIVISIONS.filter((d) => !on.includes(d));
    const moved = R().LEFT_OUT_SHARE * off.reduce((t, d) => t + T[d], 0);
    const base = on.reduce((t, d) => t + T[d], 0);
    const out = {};
    on.forEach((d) => {
      const share = base ? T[d] / base : 1 / on.length;
      let q = T[d] + moved * share;
      if (off.length) q = Math.min(q, Math.max(T[d], T[d] * R().QUOTA_CAP_MULT), Math.max(T[d], plausiblePool(gs, rec, d)));
      out[d] = Math.max(0, Math.round(q * (0.85 + rng.next() * 0.3)));
    });
    return out;
  }

  // The contact plan. Saves from before per-division quotas carried one
  // total: split it by the table's ratios.
  function plan(gs, rec, rng) {
    const st = state(gs);
    if (st.plan && st.plan.byDiv) return st.plan;
    if (st.plan && st.plan.target != null) {
      const T = R().CONTACT_TARGET_BY_DIV[rec.starRating] || R().CONTACT_TARGET_BY_DIV[3];
      const on = targets(gs);
      const sum = on.reduce((t, d) => t + T[d], 0) || 1;
      const byDiv = {};
      on.forEach((d) => { byDiv[d] = Math.round(st.plan.target * T[d] / sum); });
      st.plan = { byDiv, catchUp: st.plan.catchUp || null };
      return st.plan;
    }
    st.plan = Object.assign(st.plan || {}, { byDiv: quotas(gs, rec, rng) });
    return st.plan;
  }

  function contactsThisWeek(gs, rec, rng, div) {
    const st = state(gs);
    const P = plan(gs, rec, rng);
    const wk = gs.week;
    if (wk > 13) return 0;
    const lower = div !== 'DI';
    if (lower && wk < R().LOWER_DIV_START_WEEK) return 0;
    const made = Object.keys(st.schools).filter((sid) => { const sc = gs.getSchool(sid); return sc && divOf(sc) === div; }).length;
    const left = Math.max(0, (P.byDiv[div] || 0) - made);
    if (!left) return 0;
    // Big programs move early on top recruits and small ones come late;
    // DII and DIII keep a steady pace all fall.
    const early = rec.starRating >= 4 ? 1.45 : rec.starRating <= 2 ? 0.6 : 1;
    const w = lower ? 1 : wk <= 6 ? early : 2 - early;
    const weeksLeft = 14 - wk;
    const expect = left / weeksLeft * w;
    return Math.min(left, Math.floor(expect) + (rng.bool(expect % 1) ? 1 : 0));
  }

  function pickContacts(gs, rec, n, rng, filter) {
    const st = state(gs);
    const cand = [];
    for (const school of Object.values(gs.world.schools)) {
      if (st.schools[school.id] || !inTarget(gs, school) || (st.declined && st.declined[school.id])) continue;
      if (filter && !filter(school)) continue;
      const w = wantFor(gs, school, rec);
      if (w.want < 30) continue;
      const dist = distanceFor(rec, school);
      const geo = geoWeight(school, rec, dist);
      // A school near home always has a chance to shoot its shot.
      const real = Math.max(realism(gs, school, rec), dist < 150 ? 0.4 : 0);
      const weight = Math.pow(w.want / 100, 2.2) * real * geo;
      if (weight > 0.002) cand.push({ school, weight });
    }
    const picks = [];
    for (let i = 0; i < n && cand.length; i++) {
      const c = rng.weightedChoice(cand, (x) => x.weight);
      picks.push(c.school.id);
      cand.splice(cand.indexOf(c), 1);
    }
    return picks;
  }

  // Schools that already reach out through the normal recruiting economy
  // (CPU staffs calling and offering) join your recruitment.
  function syncFromEngine(gs, rec, rng) {
    const st = state(gs);
    for (const [sid, ist] of Object.entries(rec.interests || {})) {
      // CPU staffs outside your divisions can call all they like: you
      // aren't listening.
      if (!inTarget(gs, gs.getSchool(sid))) continue;
      const s = st.schools[sid];
      if (!s && (ist.offered || (ist.relationship || 0) >= 12)) addContact(gs, sid, rng, 'engine');
      const now = st.schools[sid];
      if (now && ist.offered && !now.offer && !now.pulled) makeOffer(gs, sid, rng, 'engine');
    }
  }

  function processWeek(gs, rng) {
    const ac = gs.athleteCareer;
    const rec = runner(gs);
    if (!ac || !rec || !gs.isAthlete || !gs.isAthlete()) return;
    const st = state(gs);
    const week = gs.week;

    // Signing Day just ran (Recruiting.processWeek signed the class).
    if (rec.signed && !st.signed) {
      recordSigning(gs, rec);
      return;
    }
    if (!active(gs) || week > D.RECRUITING.SIGNING_WEEK) return;

    syncFromEngine(gs, rec, rng);

    aidReview(gs, rec);
    preReads(gs, rec);

    // NXN fallout lands the week after the race.
    if (st.nxn && st.nxn.place && !st.nxn.applied) applyNxnFallout(gs, rec, rng);

    rivalMatches(gs, rng);

    // New programs reach out.
    targets(gs).forEach((div) => {
      const n = contactsThisWeek(gs, rec, rng, div);
      if (n) pickContacts(gs, rec, n, rng, (s) => divOf(s) === div).forEach((sid) => addContact(gs, sid, rng, 'contact'));
    });
    catchUp(gs, rec, rng);

    const top = st.top5;
    const committed = st.committedTo;
    for (const [sid, s] of Object.entries(st.schools)) {
      if (s.pulled) continue;
      const idx = top.indexOf(sid);
      if (committed) {
        // How each rival took the commitment shapes the weeks after it.
        const hold = s.afterCommit === 'hold' || s.afterCommit === 'pursue';
        if (sid !== committed && s.want < 75 && !hold) s.want = Math.max(0, s.want - 4);
        if (sid !== committed && s.afterCommit === 'hold') s.want = Math.max(40, s.want - 1);
        if (sid !== committed && s.want >= 75 && rng.bool(s.afterCommit === 'pursue' ? 0.3 : 0.12)) {
          const school = gs.getSchool(sid);
          Events().emit(gs, 'athlete:flipPitch', { schoolId: sid, school: school ? school.name : '?' });
        }
      } else if (idx >= 0) {
        if (s.want < 90) s.want = Math.min(90, s.want + (idx < 2 ? 2 : 1));
        if (!s.offer && !s.planOffer && s.want >= 58) s.planOffer = week + rng.int(1, 3);
      } else if (week >= 8 && top.length >= 3) {
        s.want = Math.max(0, s.want - 2.5);
        if (s.offer && s.want < 38 && rng.bool(0.25)) pullOffer(gs, sid, 'moved on to other targets');
        if (s.planOffer && s.want < 45) s.planOffer = null;
      }
      // DII and DIII staffs keep working a runner they need: one who'd crack
      // their top 7 can still earn an offer as the fall goes on.
      if (!committed && !s.offer && !s.planOffer && week <= 13 && s.want >= R().LOWER_REOFFER_WANT && rng.bool(R().LOWER_REOFFER_P)) {
        const sc = gs.getSchool(sid);
        if (sc && divOf(sc) !== 'DI' && projectedSpot(gs, sc, rec) <= 7) s.planOffer = week + rng.int(1, 2);
      }
      if (!s.offer && s.planOffer && week >= s.planOffer) makeOffer(gs, sid, rng, 'plan');
    }

    // A committed runner who keeps visiting elsewhere strains the commitment.
    if (committed && st.schools[committed] && st.schools[committed].want < 35 && rng.bool(0.35)) {
      const school = gs.getSchool(committed);
      gs.logNews(`${school ? school.name : 'Your school'} pulls its offer from ${rec.fullName} after the commitment wavered.`);
      st.committedTo = null; st.commitWeek = null;
      rec.committedTo = null; rec.commitWeek = null;
      pullOffer(gs, committed, 'your commitment wavered');
    }

    // Nobody should reach Signing Day without a place to run: walk-on and
    // roster-spot programs near home step in, from the divisions you picked.
    if (week >= R().FALLBACK_WEEK) fallback(gs, rec, rng);

    // With a raced senior season, NXN is earned at Nike Cross Regionals
    // (js/engine/highschool.js); otherwise a simulated regional race.
    const HSe = window.XCD.engine.HighSchool;
    if (week === R().NXN_DECISION_WEEK && !st.nxn && !(HSe && HSe.active(gs))) decideNxn(gs, rec, rng);
    if (week === D.RECRUITING.SIGNING_WEEK - 1 || week === D.RECRUITING.SIGNING_WEEK) {
      // Signing-week notice (the hold itself lives in blockingDecision).
    }
  }

  function liveOffers(gs) {
    const st = state(gs);
    return Object.keys(st.schools).filter((sid) => st.schools[sid].offer && !st.schools[sid].pulled);
  }

  // DIII admissions pre-read (weeks 5-7): strong academic schools tell a
  // runner with a 3.0 or better that they're likely in, and invite a visit.
  function preReads(gs, rec) {
    const [from, to] = R().PRE_READ_WEEKS;
    if (gs.week < from || gs.week > to) return;
    const AW = window.XCD.engine.AthleteWeek;
    let sum = null;
    try { sum = AW && AW.academicsSummary ? AW.academicsSummary(gs) : null; } catch (e) { sum = null; }
    const gpa = sum ? (sum.current ?? sum.cumulative) : null;
    if (gpa == null || gpa < R().PRE_READ_GPA) return;
    const st = state(gs);
    Object.entries(st.schools).forEach(([sid, s]) => {
      const school = gs.getSchool(sid);
      if (!school || divOf(school) !== 'DIII' || s.preRead || s.pulled || (school.academics || 0) < R().PRE_READ_ACADEMICS) return;
      s.preRead = { week: gs.week, gpa };
      s.want = Math.min(99, s.want + 6);
      st.history.push({ week: gs.week, type: 'preRead', sid });
      Events().emit(gs, 'athlete:preRead', { schoolId: sid, school: school.name });
    });
  }

  // Senior-fall grades post: each live DIII offer moves its academic aid
  // one step (10%) toward what the new GPA earns.
  function aidReview(gs, rec) {
    const st = state(gs);
    if (st.aidReviewed === gs.year) return;
    const AW = window.XCD.engine.AthleteWeek;
    let sum = null;
    try { sum = AW && AW.academicsSummary ? AW.academicsSummary(gs) : null; } catch (e) { sum = null; }
    const row = sum && (sum.history || []).find((h) => h.level === 'hs' && h.term === 'fall' && h.y === gs.year);
    if (!row) return;
    st.aidReviewed = gs.year;
    const lines = [];
    liveOffers(gs).forEach((sid) => {
      const school = gs.getSchool(sid);
      const o = st.schools[sid].offer;
      if (!school || D.divisionFor(school).scholarshipModel !== 'none') return;
      const cur = o.scholarship.aidPct || 0;
      const target = aidFor(gs, school, rec, st.schools[sid].want, null);
      const next = target > cur ? Math.min(R().DIII_AID_MAX, cur + 10) : target < cur ? cur - 10 : cur;
      if (next === cur) return;
      o.scholarship = rosterSpot(next);
      noteOffer(gs, st.schools[sid]);
      lines.push(`${school.name} ${next > cur ? 'raises' : 'lowers'} your academic aid to ${next}%.`);
    });
    if (lines.length) Events().emit(gs, 'athlete:aidReview', { gpa: row.gpa.toFixed(2), lines });
  }

  function fallbackOffer(gs, sid, rng) {
    if (!addContact(gs, sid, rng, 'fallback')) return false;
    return !!makeOffer(gs, sid, rng, 'fallback');
  }

  // Walk-on spots from programs whose roster you'd crack, best spot first,
  // whatever their prestige: the guaranteed place to run.
  function walkOnSpots(gs, rec, n, rng, divs) {
    const st = state(gs);
    const cand = Object.values(gs.world.schools)
      .filter((school) => divs.includes(divOf(school)) && inTarget(gs, school) && !(st.declined && st.declined[school.id]) &&
        !(st.schools[school.id] && (st.schools[school.id].offer || st.schools[school.id].pulled)))
      .map((school) => ({ school, spot: projectedSpot(gs, school, rec), dist: distanceFor(rec, school) }))
      .sort((a, b) => a.spot - b.spot || a.dist - b.dist)
      .slice(0, Math.max(6, n * 3));
    let made = 0;
    while (made < n && cand.length) {
      const c = rng.weightedChoice(cand, (x) => 1 / (1 + x.spot / 4 + x.dist / 900));
      cand.splice(cand.indexOf(c), 1);
      const sid = c.school.id;
      if (st.schools[sid] ? makeOffer(gs, sid, rng, 'fallback') : fallbackOffer(gs, sid, rng)) made++;
    }
    return made;
  }

  function fallback(gs, rec, rng) {
    const st = state(gs);
    const live = liveOffers(gs).length;
    if (live >= 2) return;
    const lower = targets(gs).filter((d) => d !== 'DI');
    if (lower.length) {
      const want = 2 - live;
      pickContacts(gs, rec, want + 1, rng, (s) => divOf(s) !== 'DI' && distanceFor(rec, s) < 600)
        .slice(0, want).forEach((sid) => fallbackOffer(gs, sid, rng));
      // Still short (a remote hometown): anywhere with a roster spot.
      if (liveOffers(gs).length < 1) {
        const last = lower.includes('DIII') ? 'DIII' : 'DII';
        const got = pickContacts(gs, rec, 1, rng, (s) => divOf(s) === last).filter((sid) => fallbackOffer(gs, sid, rng)).length;
        if (!got) walkOnSpots(gs, rec, 1, rng, lower);
      }
      return;
    }
    // Division I only. The game asks before it opens anything up.
    const p = st.divisionPrompt;
    if (!p) {
      if (live) return;
      st.divisionPrompt = { week: gs.week, answer: null };
      Events().emit(gs, 'athlete:divisionPrompt', {});
    } else if (p.answer === 'walkon') {
      walkOnSpots(gs, rec, 2 - live, rng, ['DI']);
    } else if (p.answer === 'wait' && !live && gs.week >= D.RECRUITING.SIGNING_WEEK - 1) {
      // Kept waiting to the end: one DI walk-on spot before Signing Day.
      walkOnSpots(gs, rec, 1, rng, ['DI']);
    }
  }

  // A division added mid-fall: its programs make up for lost weeks with a
  // burst of calls the week after.
  function catchUp(gs, rec, rng) {
    const st = state(gs);
    const cu = st.plan && st.plan.catchUp;
    if (!cu || gs.week < cu.week) return;
    st.plan.catchUp = null;
    // The fall so far, all at once: the share of the new quota the weeks
    // already gone would have brought (at least two calls).
    const P = plan(gs, rec, rng);
    const gone = Utils.clamp((gs.week - 1) / 13, 0, 1);
    cu.divs.forEach((div) => {
      const n = Math.max(2, Math.round((P.byDiv[div] || 0) * gone));
      pickContacts(gs, rec, n, rng, (s) => divOf(s) === div).forEach((sid) => addContact(gs, sid, rng, 'catchup'));
    });
  }

  /*
   * Change which divisions recruit you (the Recruitment screen, or the
   * DI-only prompt). Adding one starts a catch-up burst next week. Removing
   * one declines its live offers and ends its interest (those programs
   * remember, and stay gone if you add the division back); you can't remove the division you're committed in.
   *   -> { ok, why?, added, removed, declined: [sid] }
   */
  function removalCost(gs, div) {
    const st = state(gs);
    return Object.keys(st.schools).filter((sid) => {
      const school = gs.getSchool(sid);
      return school && divOf(school) === div && st.schools[sid].offer && !st.schools[sid].pulled;
    });
  }

  function setTargetDivisions(gs, list) {
    const st = state(gs);
    const AC_ = window.XCD.engine.AthleteCareer;
    const next = AC().DIVISIONS.filter((d) => (list || []).includes(d));
    if (!next.length) return { ok: false, why: 'Keep at least one division.' };
    const cur = targets(gs);
    const committed = st.committedTo && gs.getSchool(st.committedTo);
    if (committed && !next.includes(divOf(committed))) return { ok: false, why: `You're committed to ${committed.name} (${divOf(committed)}). Decommit first.` };
    const added = next.filter((d) => !cur.includes(d));
    const removed = cur.filter((d) => !next.includes(d));
    if (!added.length && !removed.length) return { ok: true, added, removed, declined: [] };
    // The contact quotas are re-planned for the new list next week.
    if (st.plan) delete st.plan.byDiv;
    const ac = gs.athleteCareer;
    ac.spec = ac.spec || {};
    ac.spec.targetDivisions = next;
    const rec = runner(gs);
    if (rec) rec.divisionPreference = AC_.divisionPreferenceFor(next);
    const declined = [];
    st.declined = st.declined || {};
    Object.keys(st.schools).forEach((sid) => {
      const school = gs.getSchool(sid);
      if (!school || !removed.includes(divOf(school))) return;
      const s = st.schools[sid];
      if (s.offer && !s.pulled) declined.push(sid);
      st.declined[sid] = gs.week;
      const ist = rec && rec.getSchoolState(sid, false);
      if (ist) { ist.offered = false; ist.relationship = Math.min(ist.relationship || 0, 4); }
      delete st.schools[sid];
    });
    st.top5 = st.top5.filter((sid) => st.schools[sid]);
    declined.forEach((sid) => st.history.push({ week: gs.week, type: 'declined', sid }));
    if (added.length) {
      st.plan = st.plan || {};
      const prev = (st.plan.catchUp && st.plan.catchUp.divs) || [];
      st.plan.catchUp = { divs: AC().DIVISIONS.filter((d) => added.includes(d) || prev.includes(d)), week: gs.week };
    }
    st.history.push({ week: gs.week, type: 'divisions', added, removed, list: next.slice() });
    return { ok: true, added, removed, declined };
  }

  // The DI-only runner's answer at the fallback week:
  //   'open'   — open your recruitment to DII and DIII
  //   'walkon' — Division I walk-on spots only (they arrive now)
  //   'wait'   — keep waiting; a DI walk-on spot is guaranteed by Signing Day
  function answerDivisionPrompt(gs, answer) {
    const st = state(gs);
    const p = st.divisionPrompt;
    if (!p || p.answer || !['open', 'walkon', 'wait'].includes(answer)) return { ok: false };
    p.answer = answer;
    p.answeredWeek = gs.week;
    if (answer === 'open') setTargetDivisions(gs, AC().DIVISIONS);
    if (answer === 'walkon') {
      const rng = new window.XCD.core.SeededRNG((gs.seed + gs.year * 53 + gs.week * 7919 + 0x5eed) >>> 0);
      walkOnSpots(gs, runner(gs), Math.max(1, 2 - liveOffers(gs).length), rng, ['DI']);
    }
    return { ok: true, offers: liveOffers(gs).length };
  }

  /* ---------------- Top 5 ---------------- */
  function setTop5(gs, ids) {
    const st = state(gs);
    if (!st) return [];
    const seen = new Set();
    st.top5 = (ids || []).filter((sid) => st.schools[sid] && !st.schools[sid].pulled && !seen.has(sid) && seen.add(sid))
      .slice(0, R().TOP5_SIZE);
    return st.top5;
  }

  function canAnnounce(gs) {
    const st = state(gs);
    if (!active(gs) || st.top5.length < 3) return false;
    return !st.announced || gs.week - st.announced.week >= 3;
  }

  // Going public with your list: schools on it push harder, the rest back off.
  function announceTop5(gs) {
    const st = state(gs);
    const rec = runner(gs);
    if (!canAnnounce(gs)) return false;
    st.announced = { week: gs.week, list: st.top5.slice() };
    const rng = new window.XCD.core.SeededRNG((gs.seed + gs.year * 53 + gs.week * 97 + st.history.length * 13) >>> 0);
    const rx = top5Reactions(gs, rng);
    st.lastReactions = { ctx: 'top5', week: gs.week, list: rx, seen: false };
    const names = st.top5.map((sid) => (gs.getSchool(sid) || {}).name).filter(Boolean);
    gs.logNews(`📋 ${rec.fullName} (${'★'.repeat(rec.starRating)}) releases a top ${names.length}: ${names.join(', ')}.`);
    rx.filter((r) => r.type === 'pull' || r.type === 'raise' || r.type === 'fight').slice(0, 3).forEach((r) => gs.logNews(`${RX_ICON[r.type]} ${r.text}`));
    st.history.push({ week: gs.week, type: 'top5' });
    Events().emit(gs, 'athlete:recruitReactions', { ctx: 'top5', lines: rx.map((r) => `${RX_ICON[r.type] || '•'} ${r.text}`) });
    return true;
  }

  /* ---------------- recruiting battles ---------------- */
  // How a program reads a moment in your recruitment: prestige (pride),
  // roster need (your projected spot), the relationship you've built, and
  // what it can spend.
  function rxFactors(gs, sid) {
    const st = state(gs);
    const rec = runner(gs);
    const school = gs.getSchool(sid);
    const s = st.schools[sid];
    const spot = projectedSpot(gs, school, rec);
    const need = Utils.clamp((12 - spot) / 10, 0, 1);
    const pride = Utils.clamp(((school.prestige || 50) - 35) / 60, 0, 1);
    const ist = rec.getSchoolState(sid, false);
    const rel = Utils.clamp((((ist && ist.relationship) || 0) * 0.5 + (s.want || 0) * 0.5 + (s.visit ? 15 : 0)) / 100, 0, 1);
    const coach = gs.getCoach(school.coachId);
    const craft = coach ? Utils.clamp(((coach.recruiting || coach.recruitingSkill || 60) - 40) / 50, 0, 1) : 0.5;
    const b = school.budget || {};
    const money = Utils.clamp(((b.recruiting || 0) / 110000) * 0.6 + ((b.nil || 0) / 120000) * 0.4, 0, 1);
    return { school, s, spot, need, pride, rel, craft, money };
  }

  function bumpOffer(gs, sid, dir, rng) {
    const st = state(gs);
    const s = st.schools[sid];
    const o = s && s.offer;
    if (!o) return null;
    const lines = [];
    const model = D.divisionFor(gs.getSchool(sid)).scholarshipModel;
    if (o.scholarship && o.scholarship.type === 'scholarship' && model !== 'none') {
      const old = o.scholarship.pct;
      const pct = Utils.clamp(old + dir * (rng.bool(0.5) ? 10 : 20), dir < 0 ? 10 : old, 100);
      if (pct !== old) {
        o.scholarship = { type: 'scholarship', pct, label: pct >= 100 ? 'Full scholarship' : `${pct}% scholarship` };
        lines.push(`${old}% → ${pct}% scholarship`);
      }
    } else if (dir > 0 && o.scholarship && o.scholarship.type === 'walkon' && model !== 'none') {
      o.scholarship = { type: 'scholarship', pct: 20, label: '20% scholarship' };
      lines.push('walk-on → 20% scholarship');
    } else if (o.scholarship && o.scholarship.type === 'roster') {
      // DIII: the coach pushes admissions for more (or less) academic aid.
      const old = o.scholarship.aidPct || 0;
      const aid = Utils.clamp(old + dir * (rng.bool(0.5) ? 10 : 20), 0, R().DIII_AID_MAX);
      if (aid !== old) {
        o.scholarship = rosterSpot(aid);
        lines.push(`${old}% → ${aid}% academic aid`);
      }
    }
    if (o.nil) {
      const old = o.nil;
      o.nil = Math.max(0, Math.round(old * (dir > 0 ? 1.12 + rng.next() * 0.15 : 0.7 + rng.next() * 0.15) / 250) * 250);
      if (o.nil !== old) lines.push(`NIL $${old.toLocaleString()} → $${o.nil.toLocaleString()}`);
    }
    if (lines.length) noteOffer(gs, s);
    return lines.length ? lines.join(', ') : null;
  }

  /* ---------------- Phase 4: offers you can work ---------------- */
  // The most a program could add: a full ride, plus (DI) NIL at the top of
  // what it pays a runner like you.
  function nilCeiling(gs, school, rec) {
    if (!D.divisionFor(school).nil) return 0;
    const pool = (school.budget && school.budget.nil) || 0;
    const top = rec.generational ? 0.5 : ((R().NIL_SHARE[Math.max(4, rec.starRating)] || [0, 0])[1]);
    return Math.round(pool * top / 250) * 250;
  }
  function maxedOut(gs, sid) {
    const st = state(gs);
    const s = st.schools[sid];
    const school = gs.getSchool(sid);
    const o = s.offer;
    const sch = o.scholarship || {};
    if (sch.type === 'roster') return (sch.aidPct || 0) >= R().DIII_AID_MAX;
    const full = sch.type === 'scholarship' && sch.pct >= 100;
    if (!full) return false;
    return !o.nil || o.nil >= nilCeiling(gs, school, runner(gs));
  }
  // Your best live offer that beats this one, from a school in its league.
  function leverageFor(gs, sid) {
    const st = state(gs);
    const school = gs.getSchool(sid);
    const mine = offerTier(gs, sid);
    let best = null;
    Object.keys(st.schools).forEach((x) => {
      const s = st.schools[x];
      if (x === sid || !s.offer || s.pulled) return;
      const sc = gs.getSchool(x);
      if (!sc || (sc.prestige || 0) < (school.prestige || 0) - R().ASK_LEVERAGE_PRESTIGE) return;
      const t = offerTier(gs, x);
      if (t.rank > mine.rank && (!best || t.rank > best.tier.rank)) best = { sid: x, school: sc, tier: t };
    });
    if (!best) return null;
    const gap = Utils.clamp((best.tier.rank - mine.rank) / 40, 0, 1);
    return Object.assign(best, { bonus: Math.round((R().ASK_LEVERAGE_MAX * (0.5 + 0.5 * gap)) * 100) / 100 });
  }

  function canAsk(gs, sid) {
    const st = state(gs);
    const s = st && st.schools[sid];
    if (!active(gs)) return { ok: false, why: 'Your recruitment is over.' };
    if (!s || !s.offer || s.pulled) return { ok: false, why: 'You can only ask a school that has offered.' };
    if (st.committedTo === sid) return { ok: false, why: 'You\'re committed here.' };
    if (s.asked) return { ok: false, why: 'You already asked this fall.' };
    if (st.asks && st.asks.week === gs.week && st.asks.n >= R().ASK_PER_WEEK) return { ok: false, why: 'Two asks a week at most. Try next week.' };
    if (maxedOut(gs, sid)) return { ok: false, why: 'They\'ve offered everything they can.' };
    return { ok: true };
  }

  // The chances of each answer, and what goes into them.
  function askOdds(gs, sid) {
    const st = state(gs);
    const s = st.schools[sid];
    const f = rxFactors(gs, sid);
    const div = divOf(f.school);
    const lev = leverageFor(gs, sid);
    const visit = s.visit && /^(A|B\+)/.test(s.visit.grade) ? R().ASK_VISIT_BONUS : 0;
    const top5 = st.top5.includes(sid) ? R().ASK_TOP5_BONUS : 0;
    // DIII aid isn't the athletic budget: the coach's pull with admissions
    // stands in for money.
    const money = div === 'DIII' ? 0.5 : f.money;
    const raise = Utils.clamp(R().ASK_BASE + 0.25 * f.need + 0.15 * money + 0.15 * f.rel + 0.1 * f.craft + (lev ? lev.bonus : 0) + visit + top5, 0.05, 0.85);
    const annoyed = (1 - raise) * Utils.clamp(0.2 + 0.35 * (1 - f.rel), 0.1, 0.5);
    return { raise, annoyed, hold: 1 - raise - annoyed, leverage: lev, visit, top5, factors: f };
  }

  function askForMore(gs, sid, rng) {
    const can = canAsk(gs, sid);
    if (!can.ok) return Object.assign({ ok: false }, can);
    const st = state(gs);
    const s = st.schools[sid];
    const school = gs.getSchool(sid);
    const name = school.name;
    rng = rng || new window.XCD.core.SeededRNG((gs.seed + gs.year * 61 + gs.week * 433 + sid.length * 17 + st.history.length * 7) >>> 0);
    const odds = askOdds(gs, sid);
    s.asked = gs.week;
    st.asks = st.asks && st.asks.week === gs.week ? { week: gs.week, n: st.asks.n + 1 } : { week: gs.week, n: 1 };
    const from = offerTier(gs, sid).label;
    const roll = rng.next();
    let row;
    if (roll < odds.raise) {
      let d = bumpOffer(gs, sid, 1, rng);
      if (!d) d = bumpOffer(gs, sid, 1, rng);
      if (d) {
        s.want = Math.min(99, s.want + 2);
        row = logReaction(gs, 'ask', sid, 'raise', `${name} finds more for you: ${d}.`);
      }
    }
    if (!row && roll < odds.raise + odds.annoyed) {
      s.want = Math.max(0, s.want - 8);
      if (s.want < R().ASK_PULL_WANT && rng.bool(R().ASK_PULL_P)) {
        pullOffer(gs, sid, 'they don\'t like being shopped');
        row = logReaction(gs, 'ask', sid, 'pull', `${name} pulls its offer. They don't like being shopped.`);
      } else {
        row = logReaction(gs, 'ask', sid, 'annoyed', `${name} didn't love the ask. Their interest cools a little.`);
      }
    }
    if (!row) row = logReaction(gs, 'ask', sid, 'hold', `${name}: "That's our best offer."`);
    st.history.push({ week: gs.week, type: 'ask', sid, result: row.type });
    st.lastReactions = { ctx: 'ask', week: gs.week, list: [row], seen: false };
    return { ok: true, result: row.type, row, from, to: offerTier(gs, sid).label, odds };
  }

  // A Top 5 school outbid by last week's new offer may match it.
  function rivalMatches(gs, rng) {
    const st = state(gs);
    const fresh = (st.newOffers || []).filter((n) => n.week < gs.week);
    st.newOffers = (st.newOffers || []).filter((n) => n.week >= gs.week);
    if (!fresh.length || st.committedTo) return;
    const [lo, hi] = R().MATCH_P;
    st.top5.forEach((sid) => {
      const s = st.schools[sid];
      if (!s || !s.offer || s.pulled) return;
      // The best of the new offers that beats this school's.
      const mine = offerTier(gs, sid).rank;
      const rival = fresh.map((n) => ({ sid: n.sid, t: offerTier(gs, n.sid) }))
        .filter((n) => n.sid !== sid && n.t.key !== 'pulled' && n.t.rank > mine)
        .sort((a, b) => b.t.rank - a.t.rank)[0];
      if (!rival) return;
      const f = rxFactors(gs, sid);
      if (!rng.bool(lo + (hi - lo) * (0.5 * f.need + 0.5 * f.money))) return;
      const before = offerTier(gs, sid).label;
      for (let i = 0; i < 3 && offerTier(gs, sid).rank < rival.t.rank; i++) if (!bumpOffer(gs, sid, 1, rng)) break;
      const after = offerTier(gs, sid).label;
      if (after === before) return;
      const name = gs.getSchool(sid).name, other = gs.getSchool(rival.sid).name;
      const verb = offerTier(gs, sid).rank > rival.t.rank ? 'beats it' : 'matches';
      logReaction(gs, 'match', sid, 'raise', `Hearing about your new offer from ${other}, ${name} ${verb}: ${before} → ${after}.`);
      st.history.push({ week: gs.week, type: 'match', sid, rival: rival.sid });
    });
  }

  function logReaction(gs, ctx, sid, type, text) {
    const st = state(gs);
    st.reactions = st.reactions || [];
    const school = gs.getSchool(sid);
    const row = { week: gs.week, ctx, sid, school: school ? school.name : '?', type, text };
    st.reactions.unshift(row);
    if (st.reactions.length > 60) st.reactions.length = 60;
    const sch = st.schools[sid];
    if (sch) sch.reaction = { week: gs.week, ctx, type };
    return row;
  }

  const RX_ICON = { annoyed: '😒', raise: '📈', offer: '🎁', push: '🔥', steady: '🤝', fight: '🥊', reduce: '📉', wait: '⏳', pull: '🚫', withdraw: '🚫', hold: '⏳', pursue: '🥊' };

  // Going public with a Top 5: programs on it go all in (or hold their
  // ground); programs left off fight, wait, cut the offer, or walk away.
  function top5Reactions(gs, rng) {
    const st = state(gs);
    const out = [];
    for (const [sid, s] of Object.entries(st.schools)) {
      if (s.pulled || st.committedTo === sid) continue;
      const f = rxFactors(gs, sid);
      const name = f.school.name;
      const idx = st.top5.indexOf(sid);
      if (idx >= 0) {
        const raiseW = (f.need * 0.6 + f.money * 0.5 + f.craft * 0.3) * (idx < 2 ? 1.2 : 0.9);
        const pick = rng.weightedChoice([
          { t: s.offer ? 'raise' : 'offer', w: s.offer ? raiseW : (s.want >= 50 ? 0.6 + f.need : 0.1) },
          { t: 'push', w: 0.5 + f.rel * 0.5 },
          { t: 'steady', w: 0.35 + f.pride * 0.6 }
        ], (x) => x.w).t;
        if (pick === 'raise') {
          const d = bumpOffer(gs, sid, 1, rng);
          out.push(logReaction(gs, 'top5', sid, d ? 'raise' : 'push', d ? `${name} sweetens the offer: ${d}.` : `${name} turns up the heat: calls every week now.`));
          s.want = Math.min(99, s.want + 5);
        } else if (pick === 'offer') {
          makeOffer(gs, sid, rng, 'top5');
          s.want = Math.min(99, s.want + 5);
          out.push(logReaction(gs, 'top5', sid, 'offer', `${name} answers your list with an offer.`));
        } else if (pick === 'push') {
          s.want = Math.min(99, s.want + 8);
          out.push(logReaction(gs, 'top5', sid, 'push', `${name}'s staff is thrilled: handwritten notes, a coach in the stands.`));
        } else {
          s.want = Math.min(99, s.want + 3);
          out.push(logReaction(gs, 'top5', sid, 'steady', `${name} plays it cool. "Our offer speaks for itself."`));
        }
      } else if (s.offer || s.want >= 45) {
        const pick = rng.weightedChoice([
          { t: 'fight', w: f.need * 0.4 + f.money * 0.2 + f.rel * 0.2 },
          { t: 'wait', w: 0.45 + f.rel * 0.3 },
          { t: 'reduce', w: s.offer ? 0.25 + (1 - f.need) * 0.35 : 0 },
          { t: 'pull', w: s.offer ? f.pride * 0.7 + (1 - f.rel) * 0.3 + (1 - f.need) * 0.3 : 0.4 + f.pride * 0.4 }
        ], (x) => x.w).t;
        if (pick === 'fight') {
          const d = s.offer ? bumpOffer(gs, sid, 1, rng) : null;
          s.want = Math.min(99, s.want + 4);
          out.push(logReaction(gs, 'top5', sid, 'fight', d ? `Left off your list, ${name} fights back: ${d}.` : `Left off your list, ${name} isn't giving up.`));
        } else if (pick === 'wait') {
          s.want = Math.max(0, s.want - 6);
          out.push(logReaction(gs, 'top5', sid, 'wait', `${name} keeps ${s.offer ? 'its offer on the table' : 'an eye on you'}, but backs off.`));
        } else if (pick === 'reduce') {
          const d = bumpOffer(gs, sid, -1, rng);
          s.want = Math.max(0, s.want - 8);
          out.push(logReaction(gs, 'top5', sid, d ? 'reduce' : 'wait', d ? `${name} cools: ${d}.` : `${name} cools off.`));
        } else {
          s.want = Math.max(0, s.want - 14);
          if (s.offer) {
            pullOffer(gs, sid, 'left off your top 5');
            out.push(logReaction(gs, 'top5', sid, 'pull', `${name} pulls its offer. They don't chase kids who don't want them.`));
          } else {
            if (s.planOffer) s.planOffer = null;
            out.push(logReaction(gs, 'top5', sid, 'pull', `${name} moves on.`));
          }
        }
      }
    }
    return out;
  }

  // After a commitment: rivals withdraw, cut the offer, keep it open in case
  // you decommit, or keep recruiting you hard.
  function commitReactions(gs, committedSid, rng) {
    const st = state(gs);
    const rec = runner(gs);
    const out = [];
    for (const [sid, s] of Object.entries(st.schools)) {
      if (sid === committedSid || s.pulled || !s.offer) continue;
      const f = rxFactors(gs, sid);
      const name = f.school.name;
      const star = (rec.starRating || 3) >= 4 ? 1 : 0;
      const pick = rng.weightedChoice([
        { t: 'withdraw', w: 0.55 + f.pride * 0.4 + (1 - f.need) * 0.6 },
        { t: 'reduce', w: 0.3 + (1 - f.money) * 0.2 },
        { t: 'hold', w: 0.25 + f.rel * 0.45 + f.need * 0.15 },
        { t: 'pursue', w: (f.need * 0.4 + f.money * 0.2 + star * 0.2 + f.craft * 0.15 - f.pride * 0.3) * 0.6 }
      ], (x) => Math.max(0.02, x.w)).t;
      s.afterCommit = pick;
      if (pick === 'withdraw') {
        pullOffer(gs, sid, 'you committed elsewhere');
        out.push(logReaction(gs, 'commit', sid, 'withdraw', `${name} withdraws its offer and wishes you well.`));
      } else if (pick === 'reduce') {
        const d = bumpOffer(gs, sid, -1, rng);
        s.want = Math.max(0, s.want - 10);
        out.push(logReaction(gs, 'commit', sid, d ? 'reduce' : 'hold', d ? `${name} keeps a smaller offer open: ${d}.` : `${name} keeps the door open.`));
      } else if (pick === 'hold') {
        out.push(logReaction(gs, 'commit', sid, 'hold', `${name} keeps its offer on the table, just in case.`));
      } else {
        s.want = Math.max(s.want, 78);
        out.push(logReaction(gs, 'commit', sid, 'pursue', `${name} keeps recruiting you hard. They think they can flip you.`));
      }
    }
    return out;
  }

  /* ---------------- commit / decommit ---------------- */
  function canCommit(gs, sid) {
    const st = state(gs);
    if (!active(gs)) return { ok: false, why: 'Your recruitment is over.' };
    const s = st.schools[sid];
    if (!s || !s.offer || s.pulled) return { ok: false, why: 'You need a standing offer to commit.' };
    if (st.committedTo === sid) return { ok: false, why: 'You are already committed here.' };
    return { ok: true };
  }

  function commit(gs, sid) {
    const chk = canCommit(gs, sid);
    if (!chk.ok) return chk;
    const st = state(gs);
    const rec = runner(gs);
    const flipFrom = st.committedTo;
    if (flipFrom) decommit(gs, { quiet: true, flipTo: sid });
    st.committedTo = sid;
    st.commitWeek = gs.week;
    rec.committedTo = sid;
    rec.commitWeek = gs.week;
    const s = st.schools[sid];
    s.want = Math.max(s.want, 85);
    if (!st.top5.includes(sid)) st.top5.unshift(sid);
    st.top5 = [sid].concat(st.top5.filter((x) => x !== sid)).slice(0, R().TOP5_SIZE);
    const school = gs.getSchool(sid);
    st.history.push({ week: gs.week, type: 'commit', sid });
    gs.logNews(flipFrom
      ? `🔄 FLIP: ${rec.fullName} (${'★'.repeat(rec.starRating)}) flips from ${(gs.getSchool(flipFrom) || {}).name} to ${school.name}!`
      : `✍️ ${rec.fullName} (${'★'.repeat(rec.starRating)}, ${rec.hometownState}) commits to ${school.name}!`);
    Events().emit(gs, 'athlete:committed', { schoolId: sid, school: school.name, flip: !!flipFrom });
    // A booked commitment show plays out now (js/engine/athletedrama.js).
    const Drama = window.XCD.engine.AthleteDrama;
    const show = Drama ? Drama.onCommit(gs, sid) : null;
    const rng = new window.XCD.core.SeededRNG((gs.seed + gs.year * 59 + gs.week * 101 + st.history.length * 17) >>> 0);
    const rx = commitReactions(gs, sid, rng);
    st.lastReactions = { ctx: 'commit', week: gs.week, list: rx, seen: false };
    if (rx.length) Events().emit(gs, 'athlete:recruitReactions', { ctx: 'commit', lines: rx.map((r) => `${RX_ICON[r.type] || '•'} ${r.text}`) });
    return { ok: true, reactions: rx, show };
  }

  function decommit(gs, opts) {
    const o = opts || {};
    const st = state(gs);
    const rec = runner(gs);
    if (!active(gs) || !st.committedTo) return { ok: false, why: 'You are not committed.' };
    const sid = st.committedTo;
    const school = gs.getSchool(sid);
    st.committedTo = null;
    st.commitWeek = null;
    rec.committedTo = null;
    rec.commitWeek = null;
    st.decommits += 1;
    const s = st.schools[sid];
    s.want = Math.max(0, s.want - 30);
    st.history.push({ week: gs.week, type: 'decommit', sid });
    // Programs remember: a second decommitment usually costs the offer.
    if (st.decommits >= 2 || s.want < 40) pullOffer(gs, sid, 'you decommitted');
    // Everyone else smells an opening.
    for (const [osid, os] of Object.entries(st.schools)) {
      if (osid !== sid && !os.pulled && os.want >= 50) os.want = Math.min(99, os.want + 5);
    }
    if (!o.quiet) {
      gs.logNews(`💔 ${rec.fullName} decommits from ${school ? school.name : 'school'} and reopens the recruitment.`);
      Events().emit(gs, 'athlete:decommitted', { schoolId: sid, school: school ? school.name : '?' });
    }
    return { ok: true };
  }

  /* ---------------- official visits ---------------- */
  function canVisit(gs, sid) {
    const st = state(gs);
    if (!active(gs)) return { ok: false, why: 'Your recruitment is over.' };
    const s = st.schools[sid];
    if (!s || s.pulled) return { ok: false, why: 'This program isn\'t recruiting you.' };
    if (s.visit) return { ok: false, why: 'You already visited.' };
    if (gs.week >= D.RECRUITING.SIGNING_WEEK) return { ok: false, why: 'Visits are over: it\'s Signing Day.' };
    if (st.visitsUsed >= R().MAX_VISITS) return { ok: false, why: `You've used all ${R().MAX_VISITS} official visits.` };
    if (st.visitWeek === gs.week) return { ok: false, why: 'One official visit per week.' };
    // DII and DIII staffs invite a little sooner, and a DIII pre-read
    // comes with an invitation.
    const school = gs.getSchool(sid);
    const lower = school && divOf(school) !== 'DI';
    if (!s.offer && !s.preRead && s.want < (lower ? 45 : 50)) return { ok: false, why: 'They haven\'t invited you yet. Offers and strong interest come with visit invites.' };
    return { ok: true };
  }

  function activityScore(gs, school, rec, key, spot) {
    const coach = gs.getCoach(school.coachId);
    const row = (gs.rankings && gs.rankings[rec.gender] || []).find((r) => r.schoolId === school.id);
    const dist = distanceFor(rec, school);
    const morale = Utils.average(gs.getRoster(school.id, rec.gender).map((a) => a.morale || 70)) || 70;
    let v;
    switch (key) {
      case 'coach': v = coach ? coach.training * 0.55 + (coach.relationships || 55) * 0.45 : 50; break;
      case 'teamrun': v = (coach ? coach.culture || 55 : 55) * 0.6 + levelScore(spot) * 0.4; break;
      case 'nightout': v = (coach ? coach.culture || 55 : 55) * 0.5 + morale * 0.5; break;
      case 'facilities': v = school.facilitiesOverall; break;
      case 'classes': v = school.academics; break;
      case 'nil': v = D.divisionFor(school).nil ? Utils.clamp(school.budget.nil / 1200, 10, 100) : 15; break;
      case 'campus': {
        const dir = (gs.athleteCareer.spec || {}).locationDir || 'any';
        const loc = dir === 'near' ? 100 - dist / 18 : dir === 'far' ? dist / 15 : 65;
        v = Utils.clamp(loc, 0, 100) * 0.55 + (school.campusAppeal || 60) * 0.45;
        break;
      }
      case 'meet': v = row ? Utils.clamp(100 - (row.rank - 1) * (60 / Math.max(25, row.divisionSize / 3)), 25, 100) : 40; break;
      default: v = 55;
    }
    const pers = AC().VISIT_PERSONALITY;
    (rec.tendencies || []).forEach((t) => { if (pers[t] && pers[t][key]) v += pers[t][key]; });
    return Utils.clamp(Math.round(v), 0, 100);
  }

  function activityLine(gs, school, rec, key, score, host) {
    const coach = gs.getCoach(school.coachId);
    const cname = coach ? `Coach ${coach.lastName}` : 'The coach';
    const tier = score >= 75 ? 0 : score >= 55 ? 1 : score >= 40 ? 2 : 3;
    const tp = D.TRAINING_PHILOSOPHIES.find((p) => p.key === (coach && coach.trainingPhilosophy)) || {};
    const L = {
      coach: [
        `${cname} lays out a detailed plan for you, built on ${tp.label || 'their'} training. You leave convinced you'd get better here.`,
        `${cname} is sharp and honest about where you'd fit. A solid conversation.`,
        `${cname} mostly talks about the program, not about you. You're not sure how you'd develop.`,
        `${cname} seems distracted and vague. You don't come away believing in the plan.`],
      teamrun: [
        `The team runs together, talks the whole way, and pulls you in. ${host} tells you this is the closest group they've been part of.`,
        `A good run. The group is friendly and ${host} shows you the loops.`,
        'The run is quiet and a little cliquey. You can\'t tell if you\'d fit.',
        'The pace is a mess and two guys argue the whole way. The culture worries you.'],
      nightout: [
        `Dinner turns into one of the best nights of your fall. ${host} and the team make you feel like one of them already.`,
        'A fun night. You get along with most of the team.',
        'The night drags. You end up checking your phone more than you want to.',
        'An awkward night. You leave early and feel out of place.'],
      facilities: [
        'The training center, weight room and recovery suite are as good as anything you\'ve seen.',
        'Good facilities: everything you need, nothing flashy.',
        'The facilities are dated. They work, but they won\'t wow anyone.',
        'The weight room is a closet and the track needs resurfacing.'],
      classes: [
        `The ${rec.major || 'major'} program is excellent, and the professor already knows your name.`,
        'A good class with a professor who clearly cares about athletes.',
        'An average lecture. The academics feel like an afterthought.',
        'The academic advisor can\'t answer basic questions about your major.'],
      nil: [
        'The collective is organized and generous: they talk real numbers and real deals.',
        'The collective is legit, with a few local deals lined up.',
        'NIL here is small. A few local businesses, not much more.',
        D.divisionFor(school).nil ? 'The NIL meeting is a handshake and a T-shirt.' : 'There\'s no NIL at this level. You get a tour of the bookstore instead.'],
      campus: [
        `You love ${school.city || 'the town'}. You could see yourself living here for five years.`,
        `${school.city || 'The town'} is nice. You could be happy here.`,
        `${school.city || 'The town'} is fine, but it doesn't feel like home.`,
        `You can't picture yourself in ${school.city || 'this town'} at all.`],
      meet: [
        'The film session is a masterclass. They know exactly how they\'ll win championships, and where you fit.',
        'A good session. They have a real plan for the postseason.',
        'The film session is generic. Titles don\'t seem to be the goal here.',
        'Nobody in the room expects to contend. It shows.']
    };
    return (L[key] || ['', '', '', ''])[tier];
  }

  function visit(gs, sid, keys, rng) {
    const chk = canVisit(gs, sid);
    if (!chk.ok) return chk;
    const picks = (keys || []).filter((k) => AC().VISIT_ACTIVITIES.some((a) => a.key === k)).slice(0, AC().VISIT_PICKS);
    if (picks.length < AC().VISIT_PICKS) return { ok: false, why: `Pick ${AC().VISIT_PICKS} activities.` };
    rng = rng || new window.XCD.core.SeededRNG((gs.seed + gs.year * 31 + gs.week * 977 + sid.length * 131) >>> 0);
    const st = state(gs);
    const rec = runner(gs);
    const school = gs.getSchool(sid);
    const s = st.schools[sid];
    const spot = projectedSpot(gs, school, rec);
    const roster = gs.getRoster(school.id, rec.gender).slice().sort((a, b) => b.currentOverall - a.currentOverall);
    const hostA = roster.length ? roster[Math.min(roster.length - 1, rng.int(0, Math.min(4, roster.length - 1)))] : null;
    const host = hostA ? `your host, ${hostA.fullName},` : 'your host';
    const hostName = hostA ? hostA.fullName : 'Your host';
    const prefs = (gs.athleteCareer.spec || {}).prefs || {};
    let tw = 0, tot = 0;
    const acts = picks.map((key) => {
      const def = AC().VISIT_ACTIVITIES.find((a) => a.key === key);
      const score = Utils.clamp(activityScore(gs, school, rec, key, spot) + Math.round(rng.gaussian(0, 6)), 0, 100);
      const w = 0.5 + ((prefs[def.pref] ?? 50) / 100) * 1.5;
      tw += w; tot += score * w;
      s.revealed[def.reveals] = true;
      let line = activityLine(gs, school, rec, key, score, key === 'teamrun' || key === 'nightout' ? hostName : host);
      return { key, label: def.label, icon: def.icon, score, line };
    });
    const feel = Math.round(tot / tw);
    const grade = AC().gradeFor(feel);
    // How the program feels about you after the weekend.
    const before = s.want;
    s.want = Math.min(99, s.want + 5 + Math.round(feel / 12));
    const ist = rec.getSchoolState(sid, true);
    ist.visited = true;
    ist.relationship = Math.min(100, (ist.relationship || 0) + 12 + Math.round(feel / 10));
    const result = { week: gs.week, year: gs.year, acts, feel, grade, wantBefore: before, wantAfter: s.want, effects: [] };
    // The collective can raise its number for a runner it really wants.
    if (picks.includes('nil') && s.offer && s.offer.nil && s.want >= 70 && !s.offer.nilRaised) {
      const old = s.offer.nil;
      s.offer.nil = Math.round(old * (1.12 + rng.next() * 0.14) / 250) * 250;
      s.offer.nilRaised = true;
      result.effects.push(`The collective raises your NIL number from $${old.toLocaleString()} to $${s.offer.nil.toLocaleString()}.`);
    }
    // An offer on the spot after a great weekend.
    if (!s.offer && s.want >= 58 && feel >= 55 && rng.bool(0.65)) {
      makeOffer(gs, sid, rng, 'visit');
      result.effects.push(`Before you leave, the coach offers you: ${offerLabel(s.offer)}${s.offer.nil ? ` and $${s.offer.nil.toLocaleString()} in NIL` : ''}.`);
      result.offered = true;
    } else if (!s.offer && !s.planOffer && s.want >= 55) {
      s.planOffer = gs.week + rng.int(1, 3);
      result.effects.push('The staff tells you an offer could be coming soon.');
    }
    // Committed elsewhere? Your school notices.
    if (st.committedTo && st.committedTo !== sid) {
      const cs = st.schools[st.committedTo];
      cs.want = Math.max(0, cs.want - 12);
      const cname = (gs.getSchool(st.committedTo) || {}).name;
      result.effects.push(cs.want < 50
        ? `${cname} hears about the visit, and the coach calls you, worried. Your commitment is on thin ice.`
        : `${cname} hears about the visit. The coach isn't thrilled.`);
    }
    s.visit = result;
    st.visitsUsed += 1;
    st.visitWeek = gs.week;
    st.history.push({ week: gs.week, type: 'visit', sid, grade });
    if (rec.starRating >= 4) gs.logNews(`🛫 ${rec.fullName} takes an official visit to ${school.name}.`);
    return Object.assign({ ok: true }, result);
  }

  /* ---------------- the pitch: everything about one school ---------------- */
  function prefScores(gs, school, rec, s) {
    const coach = gs.getCoach(school.coachId);
    const dist = distanceFor(rec, school);
    const spot = projectedSpot(gs, school, rec);
    const dir = (gs.athleteCareer.spec || {}).locationDir || 'any';
    const row = (gs.rankings && gs.rankings[rec.gender] || []).find((r) => r.schoolId === school.id);
    const yrs = coach ? coach.yearsAtSchool || 0 : 0;
    const seat = coach && D.seatStatus ? D.seatStatus(coach.hotSeat || 0).key : 'stable';
    const pipe = Rec().pipelineScore(school);
    const rev = (s && s.revealed) || {};
    return {
      prestige: { v: school.prestige },
      nil: { v: D.divisionFor(school).nil ? Utils.clamp(Math.round(school.budget.nil / 1200), 5, 100) : 5 },
      playingTime: { v: { 1: 98, 2: 96, 3: 94 }[spot] || levelScore(spot) },
      development: { v: coach ? Math.round(coach.training * 0.65 + school.facilities.trainingCenter * 0.35) : 50, hidden: !rev.development },
      stability: { v: Utils.clamp(40 + yrs * 6 - (seat === 'hot' ? 30 : seat === 'warm' ? 12 : 0) - (coach && coach.age >= 66 ? 10 : 0), 5, 98) },
      location: { v: Math.round(Utils.clamp(dir === 'near' ? 100 - dist / 18 : dir === 'far' ? dist / 15 : 65, 0, 100)) },
      culture: { v: coach ? Math.round(coach.culture || 55) : 55, hidden: !rev.culture },
      facilities: { v: Math.round(school.facilitiesOverall) },
      championships: { v: Math.round(Utils.clamp((row ? 100 - (row.rank - 1) * 2.2 : 30) * 0.6 + Math.min(100, pipe * 6) * 0.4, 5, 99)) },
      academics: { v: Math.round(school.academics) }
    };
  }

  // Your fit with a school: its score on each thing you care about, weighted
  // by how much you care. Hidden scores count at the program's reputation
  // until a visit reveals them.
  function fitFor(gs, school, rec, s) {
    const prefs = (gs.athleteCareer.spec || {}).prefs || {};
    const sc = prefScores(gs, school, rec, s);
    let tot = 0, w = 0;
    AC().RECRUITING_PREFS.forEach((p) => {
      const imp = prefs[p.key] ?? p.def;
      const e = sc[p.key];
      if (!e) return;
      const v = e.hidden ? (school.prestige * 0.6 + 25) : e.v;
      tot += v * imp; w += imp;
    });
    return { score: w ? Math.round(tot / w) : 50, parts: sc };
  }

  function pitch(gs, sid) {
    const st = state(gs);
    const rec = runner(gs) || gs.getPlayerAthlete();
    const school = gs.getSchool(sid);
    if (!school || !rec) return null;
    const s = st.schools[sid] || null;
    const coach = gs.getCoach(school.coachId);
    const spot = projectedSpot(gs, school, rec);
    const row = (gs.rankings && gs.rankings[rec.gender] || []).find((r) => r.schoolId === sid);
    const roster = gs.getRoster(sid, rec.gender).filter((a) => (a.eligibilityRemaining || 0) > 1)
      .sort((a, b) => b.currentOverall - a.currentOverall).slice(0, 10);
    const fit = fitFor(gs, school, rec, s);
    return {
      school, coach, s, spot,
      role: AC().depthRole(spot),
      rank: row ? row.rank : null,
      divisionSize: row ? row.divisionSize : null,
      distance: distanceFor(rec, school),
      projOverall: Rec().projectedFreshmanOverall(rec),
      roster: roster.map((a) => ({ id: a.id, name: a.fullName, ovr: a.currentOverall, cls: a.classYear })),
      tp: D.TRAINING_PHILOSOPHIES.find((p) => p.key === ((coach && coach.trainingPhilosophy) || 'balanced')),
      rp: D.RACE_PHILOSOPHIES.find((p) => p.key === ((coach && coach.racePhilosophy) || 'even')),
      fit,
      why: whyLines(gs, school, rec, wantFor(gs, school, rec)),
      interest: s ? interestLabel(s.want) : null,
      committed: st.committedTo === sid,
      inTop5: st.top5.indexOf(sid)
    };
  }

  function interestLabel(want) {
    return want >= 80 ? { key: 'hot', label: 'Top target', icon: '🔥' }
      : want >= 62 ? { key: 'high', label: 'High', icon: '📈' }
      : want >= 45 ? { key: 'warm', label: 'Interested', icon: '👀' }
      : { key: 'cool', label: 'Cooling', icon: '🧊' };
  }

  /*
   * offerTier(gs, sid): where a program stands with you, in one place:
   *   { key: full | pct | pwo | roster | likely | none | pulled,
   *     label, short, rank (sort key), tone (gold | good | ok | muted | bad),
   *     nil (DI only), change: { from, to, week, up } | null,
   *     prev (the label a pulled offer had), reason (why it was pulled) }
   */
  function offerTier(gs, sid) {
    const st = state(gs);
    const s = st && st.schools[sid];
    const none = { key: 'none', label: 'No offer', short: '—', rank: 0, tone: 'muted', nil: 0, change: null };
    if (!s) return none;
    if (s.offer && s.pulled) {
      return { key: 'pulled', label: 'Offer pulled', short: 'Pulled', rank: -10, tone: 'bad', nil: 0, change: null,
        prev: tierOfScholarship(s.offer.scholarship).label, reason: s.pulled.reason || '', week: s.pulled.week };
    }
    if (s.offer) {
      const t = tierOfScholarship(s.offer.scholarship);
      const h = s.offerHistory || [];
      const a = h[h.length - 2], b = h[h.length - 1];
      const change = a && b && a.label !== b.label ? { from: a.label, to: b.label, week: b.week, up: b.rank > a.rank } : null;
      const school = gs.getSchool(sid);
      return Object.assign(t, { nil: school && divOf(school) === 'DI' ? (s.offer.nil || 0) : 0, change });
    }
    if (s.planOffer) return { key: 'likely', label: 'Offer likely', short: 'Likely', rank: 20, tone: 'muted', nil: 0, change: null };
    return none;
  }

  // Every program recruiting you, best offer first, then your fit.
  function programs(gs) {
    const st = state(gs);
    const rec = runner(gs);
    return Object.keys(st.schools)
      .map((sid) => ({ sid, s: st.schools[sid], school: gs.getSchool(sid) }))
      .filter((x) => x.school)
      .map((x) => Object.assign(x, { tier: offerTier(gs, x.sid), fit: rec ? fitFor(gs, x.school, rec, x.s).score : 0 }))
      .sort((a, b) => b.tier.rank - a.tier.rank || b.fit - a.fit);
  }

  function offers(gs) { return programs(gs).filter((x) => x.s.offer); }

  function contacts(gs) { return programs(gs).filter((x) => !x.s.offer).sort((a, b) => b.s.want - a.s.want); }

  /* ---------------- Nike Cross Nationals ---------------- */
  // Without a raced senior season (older saves), Nike Cross Regionals is
  // simulated: everyone in the runner's NXR region races it on ability plus
  // race-day form, and only the finish counts. Star rating plays no part.
  // The top NXR_QUAL seniors go on, roughly the five individual spots plus
  // the seniors on the two qualifying teams.
  const NXR_QUAL = 8;
  function decideNxn(gs, rec, rng) {
    const st = state(gs);
    const HSD = D.HIGH_SCHOOL;
    const region = HSD && HSD.nxnRegionFor ? HSD.nxnRegionFor(rec.hometownState) : null;
    const inRegion = (r) => !region || region.states.includes(r.hometownState);
    const race = (r) => (r.currentOverall || 0) + rng.gaussian(0, 4) + ((r.mentalToughness || 60) - 60) * 0.05;
    const field = Object.values(gs.world.recruits || {})
      .filter((r) => r.gender === rec.gender && (r.source === 'HS' || r.id === rec.id) && inRegion(r))
      .map((r) => ({ id: r.id, score: race(r) }))
      .sort((a, b) => b.score - a.score);
    const nxrPlace = field.findIndex((e) => e.id === rec.id) + 1 || field.length + 1;
    const invited = nxrPlace <= NXR_QUAL;
    st.nxn = { decided: gs.week, invited, place: null, nxrPlace, seen: !invited ? true : false, inviteSeen: false };
    const where = region ? `NXR ${region.label}` : 'Nike Cross Regionals';
    if (invited) {
      gs.logNews(`👟 ${rec.fullName} qualifies for Nike Cross Nationals, ${Utils.ordinal(nxrPlace)} among seniors at ${where}.`);
      Events().emit(gs, 'athlete:nxnInvite', { invited: true });
    } else if (nxrPlace <= 30) {
      Events().emit(gs, 'athlete:nxnInvite', { invited: false });
    }
  }

  // Called by Awards.runNXN with each gender's scored field. Leaves a runner
  // who didn't qualify out of the race, and records the place of one who did.
  function onNXN(gs, gender, scored, rng) {
    if (!gs.isAthlete || !gs.isAthlete()) return scored;
    const rec = runner(gs);
    if (!rec || rec.gender !== gender) return scored;
    const st = state(gs);
    if (!st.nxn || !st.nxn.invited) return scored.filter((e) => e.r.id !== rec.id);
    const idx = scored.findIndex((e) => e.r.id === rec.id);
    if (idx < 0) return scored;
    const field = R().NXN_FIELD;
    const place = Math.min(field - 1, idx + 1);
    const winTime = (gender === 'M' ? 905 : 1030) + rng.gaussian(0, 6);
    const secs = (s) => winTime + (scored[0].score - s) * 1.4;
    const fmt = window.XCD.engine.Races.formatTime;
    const top = scored.slice(0, 10).map((e, i) => ({
      place: i + 1, name: e.r.fullName, state: e.r.hometownState === 'INT' ? e.r.country : e.r.hometownState,
      time: fmt(secs(e.score)), me: e.r.id === rec.id
    }));
    Object.assign(st.nxn, {
      place, field, year: gs.year,
      time: fmt(secs(scored[idx].score)),
      gap: Math.max(0, Math.round(secs(scored[idx].score) - winTime)),
      top, seen: false, applied: false,
      champion: place === 1, allAmerican: place <= 15
    });
    const tag = place === 1 ? 'WINS' : place <= 15 ? `finishes ${Utils.ordinal(place)} (All-American) at` : `finishes ${Utils.ordinal(place)} at`;
    gs.logNews(`👟 ${rec.fullName} ${tag} Nike Cross Nationals${place === 1 ? '!' : '.'}`);
    return scored;
  }

  function applyNxnFallout(gs, rec, rng) {
    const st = state(gs);
    const n = st.nxn;
    n.applied = true;
    const bump = n.place === 1 ? 15 : n.place <= 15 ? 10 : n.place <= 50 ? 4 : n.place > 120 ? -3 : 0;
    for (const s of Object.values(st.schools)) if (!s.pulled) s.want = Utils.clamp(s.want + bump, 0, 99);
    if (n.place <= 15 && rec.starRating === 4) {
      rec.starRating = 5;
      n.starBump = true;
      gs.logNews(`⭐ ${rec.fullName} is now a five-star recruit after an All-American run at NXN.`);
    }
    if (n.place <= 15) {
      // The big boys come calling after a breakout national race.
      const extra = n.place === 1 ? 5 : 3;
      pickContacts(gs, rec, extra, rng, (s) => s.prestige >= 75).forEach((sid) => addContact(gs, sid, rng, 'nxn'));
    }
  }

  /* ---------------- signing ---------------- */
  function recordSigning(gs, rec) {
    const st = state(gs);
    const sid = rec.committedTo;
    const s = st.schools[sid];
    const school = gs.getSchool(sid);
    const offer = s && s.offer ? Object.assign({}, s.offer) : null;
    st.signed = { schoolId: sid, week: gs.week, year: gs.year, seen: false };
    gs.athleteCareer.contract = offer ? Object.assign({ schoolId: sid, school: school ? school.name : '?' }, offer) : null;
    gs.athleteCareer.phase = 'signed';
    if (offer && (offer.scholarship.type === 'walkon')) rec.isWalkOn = true;
    gs.logNews(`✍️ SIGNED: ${rec.fullName} signs with ${school ? school.name : 'school'}${offer ? ` (${offerLabel(offer)}${offer.nil ? `, $${offer.nil.toLocaleString()} NIL` : ''})` : ''}.`);
    Events().emit(gs, 'athlete:signed', { schoolId: sid, school: school ? school.name : '?' });
  }

  /* ---------------- holds & reminders ---------------- */
  function blockingDecision(gs) {
    if (!active(gs)) return null;
    const st = state(gs);
    if (st.divisionPrompt && !st.divisionPrompt.answer) {
      return {
        key: 'divisionPrompt',
        title: 'No Division I offers yet',
        body: 'Open your recruitment to DII and DIII?',
        screen: 'athrecruit',
        choices: [
          { key: 'open', label: 'Open DII + DIII', desc: 'Lower-division programs start calling next week, with a catch-up burst.' },
          { key: 'walkon', label: 'DI walk-on only', desc: 'Preferred walk-on spots from Division I programs whose rosters you\'d crack.' },
          { key: 'wait', label: 'Keep waiting', desc: 'Hold out for a DI offer. You\'ll still have at least one DI walk-on spot by Signing Day.' }
        ]
      };
    }
    if (gs.week >= D.RECRUITING.SIGNING_WEEK && !st.committedTo) {
      const n = liveOffers(gs).length;
      return {
        key: 'signingDay',
        title: 'Signing Day: choose your school',
        body: n
          ? `Commit to one of your ${n} offer${n === 1 ? '' : 's'} on the Recruitment screen before Signing Day ends.`
          : 'You have no offers. Check the Recruitment screen for programs still interested.',
        screen: 'athrecruit'
      };
    }
    return null;
  }

  window.XCD.engine.AthleteRecruiting = {
    state, runner, active, processWeek, liveOffers,
    projectedSpot, wantFor, interestLabel, prefScores, fitFor, pitch, offers, contacts,
    offerTier, programs, offerLabel, tierOfScholarship, rxFactors,
    canAsk, askForMore, askOdds, leverageFor,
    setTop5, canAnnounce, announceTop5,
    targets, setTargetDivisions, removalCost, answerDivisionPrompt,
    canCommit, commit, decommit, top5Reactions, commitReactions, RX_ICON,
    canVisit, visit,
    onNXN, blockingDecision,
    // exposed for tests
    scholarshipFor, academicStanding, aidFor,
    _addContact: addContact, _makeOffer: makeOffer, _pullOffer: pullOffer, _bumpOffer: bumpOffer, _rivalMatches: rivalMatches
  };
})();
