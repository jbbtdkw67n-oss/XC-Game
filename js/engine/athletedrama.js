/*
 * XC Dynasty - Athlete Career: recruiting drama.
 *
 * Schedules the decisions in js/data/athletedrama.js and applies what they
 * do to your recruitment:
 *
 *   - The ultimatum (every recruit): about a third of careers, at most once,
 *     two Top 5 programs with offers give you a deadline in weeks 6-12. Each
 *     program decides on its own whether it's bluffing: the more it wants
 *     you, the likelier it's a bluff (almost always for a generational
 *     talent). A program that wasn't bluffing pulls its offer for good, and
 *     its coach holds a grudge.
 *   - Generational talents: an envelope of booster cash, a documentary of
 *     your senior season, the biggest podcast in running, a commitment show
 *     on national TV, and the "overrated" crowd after a loss.
 *   - The booster's cash can come back in college: an NCAA probe (you signed
 *     with the school that paid you) or a booster who talks (you didn't).
 *   - Grudges: a coach whose offer you burned won't take you in the transfer
 *     portal, and if they ever end up coaching you, your relationship
 *     starts in a hole.
 *
 * State lives on gs.athleteCareer.drama (saved with the game).
 *
 *   AthleteDrama.due(gs, rng)        the drama decision due this week, or null
 *                                    (AthleteLife.processWeek presents it)
 *   AthleteDrama.applyFx(gs, key, vars, lines, rng)   a choice's fx.drama
 *   AthleteDrama.onCommit(gs, sid)   the commitment show, when you commit
 *   AthleteDrama.holdsGrudge(gs, coachId) / grudgeFor(gs, schoolId)
 *   AthleteDrama.processWeek(gs)     college: a grudge coach becomes yours
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};
  const Utils = window.XCD.core.Utils;
  const AC = () => window.XCD.data.ATHLETE_CAREER;
  const DR = () => AC().DRAMA;
  const CAL = () => window.XCD.data.CALENDAR;
  const AR = () => window.XCD.engine.AthleteRecruiting;
  const Life = () => window.XCD.engine.AthleteLife;
  const Events = () => window.XCD.engine.Events;

  const W = () => CAL().WEEKS_PER_YEAR;
  const now = (gs) => gs.year * W() + gs.week;
  const money = (n) => `$${Math.round(Math.abs(n)).toLocaleString()}`;

  /* ---------------- state ---------------- */
  function state(gs) {
    const ac = gs && gs.athleteCareer;
    if (!ac) return null;
    if (!ac.drama) {
      ac.drama = { last: null, ult: null, ultRoll: null, bag: null, show: null, doc: false, pod: false, overrated: false, probe: {}, grudges: {} };
    }
    return ac.drama;
  }

  function runner(gs) {
    const id = gs.playerAthleteId;
    return (gs.world.athletes || {})[id] || (gs.world.recruits || {})[id] || null;
  }
  function generational(gs) {
    const a = runner(gs);
    return !!((a && a.generational) || (gs.athleteCareer && gs.athleteCareer.spec && gs.athleteCareer.spec.generational));
  }
  function inCollege(gs) {
    const a = (gs.world.athletes || {})[gs.playerAthleteId];
    return !!(a && a.schoolId);
  }
  function recruiting(gs) {
    const R = AR();
    return !!(R && R.active(gs));
  }
  function inWeeks(gs, w) { return gs.week >= w[0] && gs.week <= w[1]; }

  function coachLabel(gs, school) {
    const c = school ? gs.getCoach(school.coachId) : null;
    return c ? `Coach ${c.lastName || c.fullName || ''}`.trim() : `${school ? school.name : 'Their'} head coach`;
  }

  // A program you're still talking to, with a standing offer.
  function liveOffer(rs, sid) {
    const s = rs.schools[sid];
    return !!(s && s.offer && !s.pulled);
  }

  /* ---------------- grudges ---------------- */
  // Keyed by the head coach: the grudge follows them to a new job.
  function addGrudge(gs, sid, why) {
    const d = state(gs);
    const school = gs.getSchool(sid);
    if (!school || !school.coachId) return null;
    const coach = gs.getCoach(school.coachId);
    const g = { schoolId: sid, school: school.name, coach: coach ? coach.fullName : '', why, y: gs.year, w: gs.week, applied: false };
    d.grudges[school.coachId] = g;
    return g;
  }
  function holdsGrudge(gs, coachId) {
    const d = gs && gs.athleteCareer && gs.athleteCareer.drama;
    return !!(d && coachId && d.grudges[coachId]);
  }
  // The grudge held by a school's current head coach, if any.
  function grudgeFor(gs, sid) {
    const school = gs.getSchool(sid);
    const d = gs && gs.athleteCareer && gs.athleteCareer.drama;
    return school && d && school.coachId ? d.grudges[school.coachId] || null : null;
  }

  /* ---------------- scheduling ---------------- */
  function ultRolled(gs, d) {
    if (d.ultRoll == null) {
      const rng = new window.XCD.core.SeededRNG(((gs.seed || 1) ^ 0x5171a) >>> 0);
      d.ultRoll = rng.bool(DR().ULT_CAREER_P);
    }
    return d.ultRoll;
  }

  // Two Top 5 programs with standing offers, the ones that want you most.
  function ultimatumPair(gs, rng) {
    const rs = AR().state(gs);
    const list = rs.top5.filter((sid) => liveOffer(rs, sid) && gs.getSchool(sid));
    if (list.length < 2) return null;
    const a = rng.weightedChoice(list, (sid) => Math.max(5, rs.schools[sid].want || 0));
    const rest = list.filter((x) => x !== a);
    const b = rng.weightedChoice(rest, (sid) => Math.max(5, rs.schools[sid].want || 0));
    const sa = gs.getSchool(a), sb = gs.getSchool(b);
    return { sidA: a, sidB: b, schoolA: sa.name, schoolB: sb.name, coachA: coachLabel(gs, sa), coachB: coachLabel(gs, sb) };
  }

  // The school behind the envelope: a Top 5 program with NIL that you
  // haven't committed to, else the NIL program that wants you most.
  function bagSchool(gs, rng) {
    const rs = AR().state(gs);
    const D = window.XCD.data;
    const ok = (sid) => { const s = gs.getSchool(sid); return s && rs.schools[sid] && !rs.schools[sid].pulled && D.divisionFor(s).nil && sid !== rs.committedTo; };
    const top = rs.top5.filter(ok);
    if (top.length) return rng.choice(top);
    const any = Object.keys(rs.schools).filter((sid) => ok(sid) && (rs.schools[sid].offer || rs.schools[sid].want >= 55))
      .sort((x, y) => rs.schools[y].want - rs.schools[x].want);
    return any[0] || null;
  }

  // A program recruiting you that isn't at the top of your list (a podcast
  // clip about them stings).
  function clipSchool(gs, rng) {
    const rs = AR().state(gs);
    const list = Object.keys(rs.schools).filter((sid) => !rs.schools[sid].pulled && sid !== rs.committedTo && gs.getSchool(sid));
    if (!list.length) return null;
    const off = list.filter((sid) => !rs.top5.includes(sid));
    return rng.choice(off.length ? off : list);
  }

  // The best other senior of your gender: the one who reposts the take.
  function rivalPhenom(gs) {
    const me = runner(gs);
    const pool = Object.values(gs.world.recruits || {}).filter((r) => r && r.id !== gs.playerAthleteId && r.gender === (me && me.gender) && !r.signed && r.fullName);
    pool.sort((x, y) => (y.starRating || 0) - (x.starRating || 0) || (y.currentOverall || 0) - (x.currentOverall || 0));
    const r = pool[0];
    return r ? { rivalPhenom: r.fullName, rivalState: r.hometownState && r.hometownState !== 'INT' ? r.hometownState : 'overseas' } : { rivalPhenom: 'a rival senior', rivalState: 'out of state' };
  }

  // This week's HS race, if you raced it and didn't win.
  function lostThisWeek(gs) {
    const HS = window.XCD.engine.HighSchool;
    const e = HS && HS.lastResult ? HS.lastResult(gs) : null;
    return e && e.w === gs.week && !e.dnf && e.place > 1 ? e : null;
  }

  /*
   * The drama decision due this week: { kind: 'dilemma' | 'story', key, vars }
   * or null. Called by AthleteLife.processWeek before the random pool.
   */
  function due(gs, rng) {
    const d = state(gs);
    if (!d) return null;
    const t = now(gs);
    const gap = d.last == null || t - d.last >= DR().MIN_GAP;
    const pick = (kind, key, vars) => { d.last = t; return { kind, key, vars: vars || null }; };

    if (inCollege(gs)) {
      // The booster's cash, once a year in weeks 3-12, at most once.
      const bag = d.bag;
      if (!bag || !bag.took || bag.settled || !gap || !inWeeks(gs, DR().PROBE_WEEKS)) return null;
      if (d.probe[gs.year] != null) return null;
      const a = runner(gs);
      const there = a && a.schoolId === bag.sid;
      d.probe[gs.year] = rng.bool(there ? DR().PROBE_P : DR().LEAK_P);
      if (!d.probe[gs.year]) return null;
      bag.settled = { y: gs.year, w: gs.week };
      return pick('dilemma', there ? 'gen_bag_probe' : 'gen_bag_leak', { bagSchool: bag.school, bagCash: money(bag.cash), bagAmt: bag.cash });
    }

    if (!recruiting(gs) || !gap) return null;
    const rs = AR().state(gs);

    // The ultimatum: any recruit, about a third of careers, at most once.
    if (!d.ult && !rs.committedTo && inWeeks(gs, DR().ULT_WEEKS) && ultRolled(gs, d) && rng.bool(DR().ULT_WEEK_P)) {
      const pair = ultimatumPair(gs, rng);
      if (pair) {
        d.ult = { y: gs.year, w: gs.week, a: pair.sidA, b: pair.sidB, result: null };
        return pick('dilemma', 'rec_ultimatum', pair);
      }
    }
    if (!generational(gs)) return null;

    // A loss brings out the critics.
    const loss = !d.overrated && lostThisWeek(gs);
    if (loss && rng.bool(DR().LOSS_P)) {
      d.overrated = { y: gs.year, w: gs.week };
      return pick('dilemma', 'gen_overrated', Object.assign({ lostMeet: loss.name || 'your last race' }, rivalPhenom(gs)));
    }
    if (!d.bag && inWeeks(gs, DR().BAG_WEEKS) && rng.bool(DR().BAG_P)) {
      const sid = bagSchool(gs, rng);
      if (sid) {
        const school = gs.getSchool(sid);
        d.bag = { sid, school: school.name, cash: DR().BAG_CASH, y: gs.year, w: gs.week, took: false };
        return pick('dilemma', 'gen_bag', { bagSchool: school.name, bagSid: sid, bagCash: money(DR().BAG_CASH), bagAmt: DR().BAG_CASH });
      }
    }
    if (!d.doc && inWeeks(gs, DR().DOC_WEEKS) && rng.bool(DR().DOC_P)) {
      d.doc = { y: gs.year, w: gs.week };
      return pick('story', 'gen_doc', null);
    }
    if (!d.show && !rs.committedTo && inWeeks(gs, DR().SHOW_WEEKS) && AR().liveOffers(gs).length >= 2 && rng.bool(DR().SHOW_P)) {
      d.show = { y: gs.year, w: gs.week, mode: null, done: false };
      return pick('dilemma', 'gen_show', null);
    }
    if (!d.pod && inWeeks(gs, DR().POD_WEEKS) && rng.bool(DR().POD_P)) {
      const sid = clipSchool(gs, rng);
      d.pod = { y: gs.year, w: gs.week };
      return pick('dilemma', 'gen_podcast', { clipSchool: sid ? gs.getSchool(sid).name : 'a program recruiting you', clipSid: sid });
    }
    return null;
  }

  /*
   * A spotlight moment due this very week, ahead of coach meetings and the
   * rest: the interview after an individual NCAA title (once a season).
   */
  function urgent(gs) {
    const d = state(gs);
    if (!d || !inCollege(gs)) return null;
    const a = runner(gs);
    const r = a && a.raceLog && a.raceLog[0];
    if (!r || r.y !== gs.year || r.w !== gs.week || r.dnf || r.p !== 1) return null;
    const m = gs.season && Object.values(gs.season.meets).find((x) => x.name === r.m && x.week === r.w);
    if (!m || m.type !== 'national') return null;
    d.interviews = d.interviews || {};
    if (d.interviews[gs.year]) return null;
    d.interviews[gs.year] = { w: gs.week, meet: r.m };
    return { kind: 'dilemma', key: 'champ_interview', vars: { meet: r.m } };
  }

  /* ---------------- effects ---------------- */
  function bluffOdds(gs, want) {
    if (generational(gs)) return DR().ULT_BLUFF_GEN;
    const B = DR().ULT_BLUFF;
    return Utils.clamp(B.base + (B.max - B.base) * ((want || 0) - B.from) / B.span, B.base, B.max);
  }
  function timeOdds(gs, sid) {
    const T = DR().ULT_TIME;
    const rs = AR().state(gs);
    const s = rs.schools[sid];
    const f = AR().rxFactors(gs, sid);
    const visit = s && s.visit && /^(A|B\+)/.test(s.visit.grade || '') ? T.visit : 0;
    return Utils.clamp(T.base + T.rel * f.rel + visit + (generational(gs) ? T.gen : 0), 0.05, T.max);
  }

  // One program's answer when the deadline passes without a commitment.
  function deadline(gs, sid, rng, mode, lines) {
    const rs = AR().state(gs);
    const s = rs.schools[sid];
    const school = gs.getSchool(sid);
    if (!s || !school) return null;
    const name = school.name;
    const coach = coachLabel(gs, school);
    if (rs.committedTo === sid) return { sid, result: 'committed', text: `You're already committed to ${name}.` };
    if (!liveOffer(rs, sid)) return { sid, result: 'gone', text: `${name}'s offer was already off the table.` };
    if (mode === 'time' && rng.bool(timeOdds(gs, sid))) {
      s.want = Math.max(0, s.want - 2);
      lines.push(`${name}: more time`);
      return { sid, result: 'time', text: `${coach} at ${name} gives you two more weeks: "Take the time. We'll be here."` };
    }
    // Asking for time and not getting it reads as a no.
    const odds = bluffOdds(gs, s.want - (mode === 'time' ? 5 : 0));
    if (rng.bool(odds)) {
      s.want = Math.max(0, s.want - 3);
      lines.push(`${name}: offer stands`);
      return { sid, result: 'bluff', text: `Friday comes and goes. ${name} blinks: the offer stands.` };
    }
    AR()._pullOffer(gs, sid, 'gave you a deadline, and you let it pass');
    s.want = Math.max(0, s.want - 40);
    const g = addGrudge(gs, sid, 'you let their deadline pass');
    const me = runner(gs);
    gs.logNews(`😤 ${coach} after ${name} pulls its offer from ${me ? me.fullName : 'a top recruit'}: "We want kids who want to be here."`);
    lines.push(`${name}: offer pulled`);
    if (g) lines.push(`${coach} holds a grudge`);
    return { sid, result: 'pulled', text: `${name} wasn't bluffing. ${coach} pulls the offer and won't return your calls.` };
  }

  function bumpWant(gs, sid, by) {
    const rs = AR().state(gs);
    const s = rs && rs.schools[sid];
    if (s) s.want = Utils.clamp((s.want || 0) + by, 0, 99);
  }

  /*
   * A choice's fx.drama. Returns the result text when the effect decides it
   * (the ultimatum, the envelope), else null.
   */
  function applyFx(gs, key, vars, lines, rng) {
    const d = state(gs);
    const v = vars || {};
    rng = rng || new window.XCD.core.SeededRNG((gs.seed + now(gs) * 37) >>> 0);
    const R = AR();
    const rs = R ? R.state(gs) : null;
    switch (key) {
      /* ---- the ultimatum ---- */
      case 'ult:a':
      case 'ult:b': {
        const sid = key === 'ult:a' ? v.sidA : v.sidB;
        const other = key === 'ult:a' ? v.sidB : v.sidA;
        const name = (gs.getSchool(sid) || {}).name || 'them';
        if (d.ult) d.ult.result = key.slice(4);
        if (rs && rs.committedTo === sid) return `You're already committed to ${name}.`;
        const r = R.commit(gs, sid);
        if (!r.ok) {
          // Their offer is gone: the other deadline still runs out.
          const o = deadline(gs, other, rng, 'bluff', lines);
          return `You can't commit to ${name}: ${r.why} ${o ? o.text : ''}`.trim();
        }
        lines.push(`Committed to ${name}`);
        const otherName = (gs.getSchool(other) || {}).name || 'The other program';
        return `You call ${coachLabel(gs, gs.getSchool(sid))} first: you're coming to ${name}. ${otherName} hears it on social media.`;
      }
      case 'ult:time':
      case 'ult:bluff': {
        const mode = key === 'ult:time' ? 'time' : 'bluff';
        const res = [v.sidA, v.sidB].map((sid) => deadline(gs, sid, rng, mode, lines)).filter(Boolean);
        if (d.ult) d.ult.result = res.map((x) => x.result).join('/');
        return res.map((x) => x.text).join(' ');
      }

      /* ---- the envelope ---- */
      case 'bag:take': {
        const amt = v.bagAmt || DR().BAG_CASH;
        const got = Life().addMoney(gs, amt, 'Cash from a booster');
        lines.push(`+${money(got)}`);
        if (d.bag) d.bag.took = true;
        if (v.bagSid) {
          bumpWant(gs, v.bagSid, 12);
          const up = rs && rs.schools[v.bagSid] && rs.schools[v.bagSid].offer ? R._bumpOffer(gs, v.bagSid, 1, rng) : null;
          if (up) lines.push(`${v.bagSchool}: ${up}`);
        }
        return `You take the envelope. ${v.bagSchool || 'The program'} calls every day now, and nobody mentions the money again. For now.`;
      }
      case 'bag:decline':
        return 'You slide the envelope back across the table. He shrugs: "Offer stands, whatever you decide."';
      case 'bag:report': {
        if (v.bagSid) bumpWant(gs, v.bagSid, -25);
        Life().state(gs).fame = Utils.clamp(Life().state(gs).fame + 3, 0, 100);
        lines.push('Fame +3', `${v.bagSchool}: interest down`);
        gs.logNews(`🧾 ${v.bagSchool} self-reports a booster violation involving a top recruit's family. The booster is banned from the program.`);
        return `Compliance thanks you, and ${v.bagSchool} bans the booster. Their staff is embarrassed, and the calls slow down. The word on you: clean.`;
      }

      /* ---- the podcast ---- */
      case 'pod:clip':
        if (v.clipSid) { bumpWant(gs, v.clipSid, -12); lines.push(`${v.clipSchool}: interest down`); }
        return null;
      case 'pod:humble':
        if (rs) Object.keys(rs.schools).forEach((sid) => { if (liveOffer(rs, sid)) bumpWant(gs, sid, 2); });
        lines.push('Offers: interest up');
        return null;

      /* ---- the commitment show ---- */
      case 'show:tv':
      case 'show:fake':
      case 'show:quiet':
        if (d.show) d.show.mode = key.slice(5);
        return null;

      /* ---- the booster's cash, in college ---- */
      case 'probe:repay': {
        const amt = v.bagAmt || (d.bag && d.bag.cash) || DR().BAG_CASH;
        const paid = -Life().addMoney(gs, -amt, 'Repaid booster cash');
        lines.push(paid ? `−${money(paid)} repaid` : 'Nothing left to repay');
        if (d.bag) d.bag.repaid = paid;
        return null;
      }
      default:
        return null;
    }
  }

  // The commitment show plays out the day you commit (the first time).
  function onCommit(gs, sid) {
    const d = state(gs);
    if (!d || !d.show || !d.show.mode || d.show.done) return null;
    d.show.done = true;
    const school = gs.getSchool(sid);
    const me = runner(gs);
    const name = school ? school.name : 'your school';
    const who = me ? me.fullName : 'The No. 1 recruit';
    if (d.show.mode === 'quiet') {
      if (me) me.morale = Utils.clamp((me.morale ?? 70) + 4, 0, 100);
      gs.logNews(`📸 ${who} announces a commitment to ${name} with a photo at the family's kitchen table.`);
      d.show.result = 'quiet';
      return { mode: 'quiet' };
    }
    const rs = AR().state(gs);
    let decoy = null;
    if (d.show.mode === 'fake') {
      // A finalist: your Top 5 first, else the offer that wanted you most.
      const ok = (x) => x !== sid && gs.getSchool(x) && liveOffer(rs, x);
      const offers = AR().liveOffers(gs).filter(ok).sort((x, y) => rs.schools[y].want - rs.schools[x].want);
      decoy = rs.top5.filter(ok)[0] || offers[0] || null;
    }
    if (decoy) {
      const dn = gs.getSchool(decoy).name;
      bumpFame(gs, 14, `📺 The hat fake-out: ${dn}'s hat on, then off, for ${name}. It's everywhere.`);
      gs.logNews(`📺 LIVE: ${who} picks up a ${dn} hat... and tosses it aside for ${name}! ${dn}'s fans are furious.`);
      AR()._pullOffer(gs, decoy, 'were humiliated on live TV');
      addGrudge(gs, decoy, 'you faked them out on live TV');
      d.show.result = 'fake';
      d.show.decoy = dn;
      return { mode: 'fake', decoy: dn };
    }
    bumpFame(gs, 9, `📺 Live on national TV: ${who} commits to ${name}.`);
    gs.logNews(`📺 LIVE: ${who} commits to ${name} on national TV.`);
    d.show.result = 'tv';
    return { mode: 'tv' };
  }

  function bumpFame(gs, n, text) {
    const L = Life();
    const s = L.state(gs);
    if (L._bump) L._bump(gs, n, text, '📺');
    else s.fame = Utils.clamp(s.fame + n, 0, 100);
  }

  /* ---------------- college: grudges come due ---------------- */
  function processWeek(gs) {
    const d = gs.athleteCareer && gs.athleteCareer.drama;
    if (!d || !inCollege(gs)) return;
    const a = runner(gs);
    const school = a && gs.getSchool(a.schoolId);
    const g = school && school.coachId ? d.grudges[school.coachId] : null;
    if (!g || g.applied) return;
    g.applied = { y: gs.year, w: gs.week };
    a.coachRelationship = Utils.clamp((a.coachRelationship ?? 60) - DR().GRUDGE_REL, 10, 99);
    const coach = gs.getCoach(school.coachId);
    gs.logNews(`😒 ${coach ? coach.fullName : 'Your new coach'} hasn't forgotten: ${g.why} back in high school.`);
    if (Events()) Events().emit(gs, 'athlete:grudge', { coach: coach ? coach.fullName : '', school: school.name, why: g.why });
  }

  window.XCD.engine.AthleteDrama = {
    state, due, urgent, applyFx, onCommit, processWeek,
    holdsGrudge, grudgeFor, addGrudge, bluffOdds, timeOdds,
    _ultRolled: ultRolled
  };
})();
