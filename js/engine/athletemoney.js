/*
 * XC Dynasty - Athlete Career, recruiting Phase 5: scholarships that cost or
 * save real money.
 *
 *   - The semester bill: a school costs $1,500-4,000 a semester
 *     (data.semesterBill). Your aid (the scholarship %, or a DIII roster
 *     spot's academic aid) covers part of it; the fall bill posts in college
 *     Week 1 and the spring bill in Week 16. What the wallet can't cover is
 *     owed (billOwed), and the wallet never goes below $0.
 *   - The part-time job: $200-280 a week (set by the town) for 20% of your
 *     week, taken from all three time shares, and +1 fatigue. A bill you
 *     can't pay puts you on it (forced: the pay goes to the bill and you can't
 *     quit until it's paid); otherwise it's yours to take.
 *   - The summer plan (offseason): train full-time, a summer job or youth
 *     camps. Summer pay arrives at the rollover, before the fall bill.
 *   - The yearly aid review at the rollover: raises, holds, the rare DII cut,
 *     a walk-on put on scholarship, and DIII academic aid that follows your
 *     GPA. contract.aidHistory keeps every change.
 */
(function () {
  'use strict';
  const Utils = window.XCD.core.Utils;
  const D = () => window.XCD.data;
  const AC = () => window.XCD.data.ATHLETE_CAREER;
  const M = () => window.XCD.data.ATHLETE_CAREER.MONEY;
  const CAL = () => window.XCD.data.CALENDAR;
  const Life = () => window.XCD.engine.AthleteLife;
  const AW = () => window.XCD.engine.AthleteWeek;
  const Coach = () => window.XCD.engine.AthleteCoach;
  const Events = () => window.XCD.engine.Events;
  const money = (n) => `$${Math.round(Math.abs(n || 0)).toLocaleString()}`;

  function state(gs) {
    const ac = gs && gs.athleteCareer;
    if (!ac) return null;
    if (!ac.money) {
      ac.money = { billOwed: 0, job: { on: false, forced: false, since: null, weeks: {} }, summer: null, bills: [], explained: {}, reviewed: null };
    }
    const m = ac.money;
    if (!m.job.weeks) m.job.weeks = {};
    if (!m.explained) m.explained = {};
    return m;
  }

  function runner(gs) { return gs.world.athletes[gs.playerAthleteId] || null; }
  function active(gs) { return !!(gs && gs.isAthlete && gs.isAthlete() && gs.athleteCareer && Life() && Life().active(gs)); }
  function inCollege(gs) { const a = runner(gs); return !!(a && a.schoolId); }
  function school(gs) { const a = runner(gs); return a && a.schoolId ? gs.getSchool(a.schoolId) : null; }

  /* ---------------- aid and the bill ---------------- */
  // The share of the bill your aid covers: a scholarship's %, a DIII roster
  // spot's academic aid, nothing for a walk-on.
  function aidOf(sch) {
    if (!sch) return 0;
    if (sch.type === 'roster') return sch.aidPct || 0;
    if (sch.type === 'full') return 100;
    return sch.pct || 0;
  }
  function aidPct(gs) {
    const c = gs.athleteCareer && gs.athleteCareer.contract;
    return Utils.clamp(aidOf(c && c.scholarship), 0, 100);
  }
  // One semester at a school with a given aid share: the bill, what aid
  // covers, and what you pay.
  function billFor(schoolObj, aid) {
    const bill = D().semesterBill(schoolObj);
    const owed = Math.round((bill * (1 - Utils.clamp(aid, 0, 100) / 100)) / 10) * 10;
    return { bill, aid: Utils.clamp(aid, 0, 100), covered: bill - owed, owed };
  }
  function myBill(gs) { return billFor(school(gs), aidPct(gs)); }

  function nextBill(gs) {
    if (!inCollege(gs)) return null;
    const m = M();
    const w = gs.week;
    const week = w < m.SPRING_BILL_WEEK ? m.SPRING_BILL_WEEK : m.FALL_BILL_WEEK;
    const term = week === m.SPRING_BILL_WEEK ? 'spring' : 'fall';
    const weeksAway = week === m.SPRING_BILL_WEEK ? week - w : CAL().WEEKS_PER_YEAR - w + week;
    return Object.assign({ week, term, weeksAway }, myBill(gs));
  }

  // A bill posts: the wallet pays what it can, the rest is owed.
  function postBill(gs, term) {
    const st = state(gs);
    const b = myBill(gs);
    const sch = school(gs);
    const row = { y: gs.year, w: gs.week, term, school: sch ? sch.name : '?', bill: b.bill, aid: b.aid, owed: b.owed, paid: 0, short: 0 };
    if (b.owed > 0) {
      row.paid = -Life().addMoney(gs, -b.owed, 'School bill');
      row.short = b.owed - row.paid;
      st.billOwed += row.short;
    }
    st.bills.unshift(row);
    if (st.bills.length > 12) st.bills.length = 12;
    const lines = [`Bill: ${money(b.bill)}`];
    if (b.aid) lines.push(`${b.aid >= 100 ? 'Scholarship' : `Your ${b.aid}% aid`} covers ${money(b.covered)}`);
    if (b.owed) lines.push(`You paid ${money(row.paid)}`);
    if (row.short) lines.push(`Still owed: ${money(row.short)}`);
    const text = b.owed === 0 ? `Your ${term} bill at ${row.school} is in. Your scholarship covers the whole bill.`
      : row.short ? `Your ${term} bill at ${row.school} is in. You're ${money(row.short)} short, so you're on the schedule at a campus job until it's paid.`
        : `Your ${term} bill at ${row.school} is in: ${money(row.paid)} out of your account.`;
    gs.logNews(`🧾 ${term === 'fall' ? 'Fall' : 'Spring'} bill: ${b.owed ? `${money(b.owed)} after aid` : 'covered by your scholarship'}${row.short ? `, ${money(row.short)} still owed` : ''}.`);
    notify(gs, { kind: 'bill', icon: '🧾', title: `${term === 'fall' ? 'Fall' : 'Spring'} semester bill`, text, lines });
    return row;
  }

  function notify(gs, n) {
    const C = Coach();
    if (C && C.notice) C.notice(gs, n);
  }

  /* ---------------- the job ---------------- */
  function jobPay(gs) { return D().jobPay(school(gs)); }
  function jobOn(gs) { const st = gs.athleteCareer && gs.athleteCareer.money; return !!(st && st.job.on && inCollege(gs)); }
  // The share of each time area left after the job: 0.8 with a job.
  function timeScale(gs) { return jobOn(gs) ? 1 - M().JOB_SHARE / 100 : 1; }

  function jobStatus(gs) {
    if (!active(gs) || !inCollege(gs)) return { ok: false, reason: 'Once you are on campus.' };
    const st = state(gs);
    if (st.job.forced) return { ok: false, forced: true, reason: `You can't quit until the bill is paid (${money(st.billOwed)} left).` };
    const champ = gs.week >= CAL().CONFERENCE_WEEK && gs.week <= CAL().NATIONAL_WEEK;
    return { ok: true, on: st.job.on, warn: champ ? 'Championship weeks: the job costs training time when it matters most.' : '' };
  }
  function setJob(gs, on) {
    const s = jobStatus(gs);
    if (!s.ok) return { ok: false, message: s.reason };
    const st = state(gs);
    st.job.on = !!on;
    st.job.forced = false;
    st.job.since = on ? { y: gs.year, w: gs.week } : null;
    return { ok: true, message: on ? `💼 You took a campus job: ${money(jobPay(gs))} a week for 20% of your week.` : '💼 You quit the campus job.' };
  }

  function startForced(gs) {
    const st = state(gs);
    st.job.on = true; st.job.forced = true; st.job.since = { y: gs.year, w: gs.week };
    if (!st.explained.forced) {
      st.explained.forced = true;
      notify(gs, { kind: 'job', icon: '💼', title: 'On the schedule',
        text: `You owe ${money(st.billOwed)} on your school bill. Financial aid set you up with a campus job at ${money(jobPay(gs))} a week until it's paid. It takes 20% of your week (less study, running and social time) and adds a little fatigue. It ends on its own the week the bill is paid.`,
        lines: ['Pay goes to the bill first', 'A better scholarship, NIL money or a summer job pays it faster'] });
    }
  }

  // The week's money: job pay (to the bill first), then the bills.
  function processWeek(gs) {
    if (!active(gs)) return;
    const st = state(gs);
    const a = runner(gs);
    const m = M();
    if (!inCollege(gs)) { st.job.on = false; st.job.forced = false; return; }
    if (st.job.on) {
      const pay = jobPay(gs);
      const toBill = Math.min(st.billOwed, pay);
      st.billOwed -= toBill;
      if (pay - toBill > 0) Life().addMoney(gs, pay - toBill, 'Campus job');
      st.job.weeks[gs.year] = (st.job.weeks[gs.year] || 0) + 1;
      a.fatigue = Utils.clamp((a.fatigue || 0) + m.JOB_FATIGUE, 0, 100);
      if (st.job.forced && st.billOwed <= 0) {
        st.job.on = false; st.job.forced = false;
        gs.logNews('💼 Bill paid. You\'re off the schedule.');
        Events().emit(gs, 'athlete:billPaid', {});
      }
    }
    if (gs.week === m.FALL_BILL_WEEK) postBill(gs, 'fall');
    if (gs.week === m.SPRING_BILL_WEEK) postBill(gs, 'spring');
    // Money owed and the wallet can cover it: pay it off; otherwise work.
    if (st.billOwed > 0) {
      const paid = -Life().addMoney(gs, -st.billOwed, 'School bill');
      st.billOwed -= paid;
      if (st.billOwed > 0 && !st.job.forced) startForced(gs);
      else if (st.billOwed <= 0 && st.job.forced) { st.job.on = false; st.job.forced = false; gs.logNews('💼 Bill paid. You\'re off the schedule.'); }
    }
    // The week before a bill: a heads-up.
    const a2 = a;
    const nb = nextBill(gs);
    const graduating = nb && nb.term === 'fall' && (a2.eligibilityRemaining ?? 2) <= 1;
    if (nb && nb.weeksAway === 1 && !graduating) {
      gs.logNews(`🧾 ${nb.term === 'fall' ? 'Fall' : 'Spring'} bill due next week: ${nb.owed ? `about ${money(nb.owed)}${nb.aid ? ` after your ${nb.aid}% aid` : ''}` : 'your scholarship covers it'}.`);
    }
  }

  /* ---------------- the summer plan ---------------- */
  function planDef(key) { return M().SUMMER_PLANS.find((p) => p.key === key) || null; }
  function summerStatus(gs, key) {
    if (!active(gs)) return { ok: false, reason: 'Not available.' };
    if (gs.week < CAL().OFFSEASON_START) return { ok: false, reason: 'Pick a summer plan in the offseason (after nationals).' };
    const a = runner(gs);
    if (inCollege(gs) && (a.eligibilityRemaining ?? 2) <= 1) return { ok: false, reason: 'You graduate this spring.' };
    if (key === 'job' && Life().hasPerk(gs, 'altitude')) return { ok: false, reason: 'Your altitude camp takes the summer.' };
    return { ok: true };
  }
  function setSummerPlan(gs, key) {
    const def = planDef(key);
    if (!def) return { ok: false, message: 'Unknown plan.' };
    const s = summerStatus(gs, key);
    if (!s.ok) return { ok: false, message: s.reason };
    const st = state(gs);
    const rng = new window.XCD.core.SeededRNG((gs.seed || 1) + gs.year * 131 + key.length * 17);
    const pay = def.pay[1] ? Math.round(rng.int(def.pay[0], def.pay[1]) / 50) * 50 : 0;
    st.summer = { year: gs.year, key, pay };
    return { ok: true, message: `${def.icon} Summer plan: ${def.label}${pay ? ` (about ${money(pay)})` : ''}.` };
  }
  function summerPlan(gs) {
    const st = gs.athleteCareer && gs.athleteCareer.money;
    return st && st.summer && st.summer.year === gs.year ? st.summer : null;
  }
  // Summer development (Life.summerMod): read at the rollover, a year on.
  function summerMult(gs) {
    const st = gs.athleteCareer && gs.athleteCareer.money;
    if (!st || !st.summer || st.summer.year !== gs.year - 1) return 1;
    const def = planDef(st.summer.key);
    return def ? def.dev : 1;
  }

  /* ---------------- the rollover: summer pay, then the aid review ---------------- */
  function afterRollover(gs) {
    if (!active(gs)) return;
    const st = state(gs);
    const a = runner(gs);
    const sp = st.summer && st.summer.year === gs.year - 1 ? st.summer : null;
    if (sp && sp.pay && !sp.paid) {
      sp.paid = true;
      const def = planDef(sp.key);
      const toBill = Math.min(st.billOwed, sp.pay);
      st.billOwed -= toBill;
      if (sp.pay - toBill > 0) Life().addMoney(gs, sp.pay - toBill, def.key === 'camps' ? 'Summer camps' : 'Summer job');
      if (def.leadership && a) a.leadership = Math.min(99, (a.leadership ?? 50) + def.leadership);
      if (def.fame) Life()._applyFx(gs, { fame: def.fame }, null, 0, []);
      gs.logNews(`${def.icon} Summer ${def.key === 'camps' ? 'camps' : 'job'}: ${money(sp.pay)} earned${toBill ? `, ${money(toBill)} of it to your school bill` : ''}.`);
      if (st.billOwed <= 0 && st.job.forced) { st.job.on = false; st.job.forced = false; }
    }
    aidReview(gs);
  }

  // Last season's work: championship results and the year's GPA.
  function seasonRecord(gs, year) {
    const a = runner(gs);
    const C = CAL();
    const log = ((a && a.raceLog) || []).filter((r) => r.y === year && !r.dnf);
    const at = (w) => log.find((r) => r.w === w);
    const conf = at(C.CONFERENCE_WEEK), reg = at(C.REGIONAL_WEEK), nat = at(C.NATIONAL_WEEK);
    const honors = [];
    if (nat && nat.p <= 40) honors.push('All-American');
    if (reg && reg.p <= 25) honors.push('All-Region');
    if (conf && conf.p <= 15) honors.push('All-Conference');
    const scorer = [conf, reg, nat].some((r) => r && r.tp && r.tp <= 5);
    const rows = (AW().state(gs).academics.history || []).filter((h) => h.level === 'college' && h.y === year);
    const gpa = rows.length ? rows.reduce((s, h) => s + h.gpa, 0) / rows.length : null;
    const score = (scorer ? 1 : 0) + (honors.includes('All-American') ? 2 : honors.length ? 1 : 0) + (log.length >= 4 ? 0.5 : 0);
    return { honors, scorer, gpa, score, races: log.length };
  }

  function noteAid(gs, from, to, why) {
    const c = gs.athleteCareer.contract;
    if (!c) return;
    c.aidHistory = c.aidHistory || [];
    c.aidHistory.unshift({ year: gs.year, from, to, why });
    if (c.aidHistory.length > 12) c.aidHistory.length = 12;
  }

  function aidReview(gs) {
    const st = state(gs);
    const c = gs.athleteCareer.contract;
    const sch = school(gs);
    const a = runner(gs);
    if (!inCollege(gs) || !c || !sch || st.reviewed === gs.year) return null;
    const last = gs.year - 1;
    const rec = seasonRecord(gs, last);
    // Only after a college season with this program.
    if (!rec.races && rec.gpa == null) return null;
    st.reviewed = gs.year;
    const model = D().divisionFor(sch).scholarshipModel;
    const rng = new window.XCD.core.SeededRNG((gs.seed || 1) + gs.year * 977);
    const from = aidPct(gs);
    const MM = M();
    let to = from, why = '', kind = 'hold';
    if (model === 'none') {
      // DIII: academic aid follows the year's GPA.
      const g = rec.gpa;
      if (g != null && g >= 3.5 && from < MM.DIII_AID_MAX) { to = Math.min(MM.DIII_AID_MAX, from + MM.DIII_AID_STEP); why = `a ${g.toFixed(2)} GPA`; kind = 'raise'; }
      else if (g != null && g < 2.5 && from > 0) { to = Math.max(0, from - MM.DIII_AID_STEP); why = `a ${g.toFixed(2)} GPA`; kind = 'cut'; }
      if (to !== from) {
        c.scholarship = { type: 'roster', pct: 0, aidPct: to, aidKind: 'academic', label: to ? `Roster spot · ${to}% academic aid` : 'Roster spot' };
        noteAid(gs, from, to, why);
      }
    } else {
      const C = Coach();
      const sum = C.summary(gs);
      const cap = C.scholarshipCap(gs);
      const gpa = rec.gpa;
      const tilt = gpa != null && gpa >= 3.5 ? 0.5 : 0;
      const strong = rec.score + tilt >= 1.5 && sum.buyIn >= 55 && sum.rel >= 45;
      const blocked = gpa != null && gpa < 2.5;
      if (from === 0 && rec.scorer && !blocked) {
        to = rng.int(MM.WALKON_AWARD[0] / 10, MM.WALKON_AWARD[1] / 10) * 10;
        why = 'a walk-on who scores for the team';
        kind = 'award';
      } else if (strong && !blocked && from < cap) {
        const steps = Math.round(Utils.clamp(rec.score + tilt, 1, 3));
        to = Math.min(cap, from + Math.max(MM.REVIEW_RAISE[0], Math.min(MM.REVIEW_RAISE[1], steps * 10)));
        why = rec.honors.length ? rec.honors[0] : 'a strong season';
        kind = 'raise';
      } else if (model === 'partial' && from > 0 && rec.score === 0 && sum.buyIn < 40 && rng.bool(0.35)) {
        to = Math.max(0, from - rng.int(MM.REVIEW_CUT[0] / 10, MM.REVIEW_CUT[1] / 10) * 10);
        why = 'a quiet season and low buy-in';
        kind = 'cut';
      }
      if (to !== from) {
        C.setScholarship(gs, to, why);
        to = aidPct(gs);
        if (kind === 'award' && a) a.isWalkOn = false;
      }
      if (blocked && kind === 'hold') why = `a ${gpa.toFixed(2)} GPA held up any raise`;
    }
    const bill = billFor(sch, to);
    const lines = [`Aid: ${from}% → ${to}%`, bill.owed ? `Your bill: ${money(bill.owed)} a semester` : 'Your bill: fully covered'];
    if (rec.honors.length) lines.unshift(rec.honors.join(', '));
    if (rec.gpa != null) lines.push(`Last year's GPA: ${rec.gpa.toFixed(2)}`);
    const coachName = Life()._fill(gs, '{coach}');
    const texts = {
      award: `${coachName} calls you in after practice. "You came here with nothing promised and you score for us. That's worth something." You're on scholarship.`,
      raise: `Your yearly aid review: ${why} earns a raise.`,
      cut: `Your yearly aid review: ${why} costs you some aid.`,
      hold: `Your yearly aid review: your aid stays where it is${why ? ` (${why})` : ''}.`
    };
    notify(gs, { kind: 'aid', icon: kind === 'award' ? '🎉' : kind === 'raise' ? '🎓' : kind === 'cut' ? '📉' : '🗂️', title: kind === 'award' ? 'You\'re on scholarship' : 'Aid review', text: texts[kind], lines });
    return { kind, from, to, why, rec };
  }

  /* ---------------- read model ---------------- */
  function view(gs) {
    if (!active(gs)) return null;
    const st = state(gs);
    const nb = nextBill(gs);
    return {
      inCollege: inCollege(gs),
      aid: aidPct(gs),
      next: nb,
      billOwed: st.billOwed,
      job: { on: jobOn(gs), forced: st.job.forced, pay: inCollege(gs) ? jobPay(gs) : 0, status: jobStatus(gs), weeksThisYear: st.job.weeks[gs.year] || 0 },
      summer: summerPlan(gs),
      summerOpen: gs.week >= CAL().OFFSEASON_START,
      plans: M().SUMMER_PLANS.map((p) => Object.assign({}, p, { status: summerStatus(gs, p.key) })),
      bills: st.bills.slice(0, 6),
      aidHistory: ((gs.athleteCareer.contract || {}).aidHistory || []).slice(0, 6)
    };
  }

  window.XCD.engine.AthleteMoney = {
    state, aidOf, aidPct, billFor, myBill, nextBill, postBill, jobPay, jobOn, timeScale, jobStatus, setJob,
    processWeek, setSummerPlan, summerStatus, summerPlan, summerMult, afterRollover, aidReview, seasonRecord, noteAid, view
  };
})();
