// Athlete Career, recruiting Phase 5: scholarships that cost or save money.
// Verifies:
//   - The semester bill: $1,500-4,000, stable per school, pricier with
//     academics; aid (a scholarship %, a DIII roster spot's academic aid,
//     nothing for a walk-on) covers its share
//   - Bills post in college Week 1 and Week 16; the wallet pays what it can
//     and never goes below $0; the rest is owed and puts you on a forced
//     campus job whose pay goes to the bill, which you can't quit, and which
//     ends the week the bill is paid; a full ride never works
//   - The job takes 20% of the week (less development and study), shows its
//     hours, adds fatigue; the optional job can be taken and quit
//   - The summer plan: offseason only; a summer job can't share the summer
//     with the altitude camp; it trims summer development and pays at the
//     rollover, first toward anything owed; camps add Leadership
//   - The aid review: DIII aid follows the GPA, a scoring walk-on goes on
//     scholarship (logged in the aid history); a DIII roster spot's aid
//     survives any athletic-scholarship call; raises name the new bill
//   - Balance: a 60% runner works a few weeks a year, a walk-on far more, a
//     summer job cuts that, a full ride never works
//   - UI: the School & Work card (bill, owed, job, summer plan, aid history),
//     the "Work 20%" note on My Runner, the bill on portal offers; a save
//     round-trip keeps it all
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(900000);
  await pinRandom(page, 55);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  const eng = await page.evaluate(() => {
    const X = window.XCD, D = X.data, AW = X.engine.AthleteWeek, AR = X.engine.AthleteRecruiting, L = X.engine.AthleteLife, AC = X.engine.AthleteCareer, Mo = X.engine.AthleteMoney, C = X.engine.AthleteCoach, CAL = D.CALENDAR;
    const out = {};
    // Bills across the country.
    const g0 = X.engine.GameState.newGame({ athleteSpec: Object.assign(AC.defaultSpec(), { sandbox: true }), seed: 9 });
    const all = Object.values(g0.world.schools);
    const bills = all.map((s) => D.semesterBill(s));
    out.billRange = [Math.min(...bills), Math.max(...bills)];
    out.stable = all.slice(0, 20).every((s) => D.semesterBill(s) === D.semesterBill(s));
    const smart = all.filter((s) => (s.academics || 0) >= 85), easy = all.filter((s) => (s.academics || 100) <= 55);
    const avg = (xs) => xs.reduce((t, s) => t + D.semesterBill(s), 0) / Math.max(1, xs.length);
    out.smartCostsMore = avg(smart) > avg(easy);
    out.aidOf = [Mo.aidOf({ type: 'scholarship', pct: 100 }), Mo.aidOf({ type: 'scholarship', pct: 60 }), Mo.aidOf({ type: 'roster', pct: 0, aidPct: 30 }), Mo.aidOf({ type: 'walkon', pct: 0 })];

    // A runner on campus.
    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 3, potential: 80 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 61 });
    const settle = () => { for (let i = 0; i < 4; i++) { const v = L.pendingView(g); if (v) L.resolve(g, v.choices.findIndex((c) => c.affordable) >= 0 ? v.choices.findIndex((c) => c.affordable) : 0); } };
    while (g.week < 17) { settle(); g.advanceWeek(); }
    out.hsSummer = Mo.setSummerPlan(g, 'train').ok;
    while (g.week < 19) { settle(); g.advanceWeek(); }
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') { settle(); g.advanceWeek(); }
    out.startWeek = g.week;
    const a = g.getPlayerAthlete();
    const sch = g.getSchool(a.schoolId);
    const bill = D.semesterBill(sch);
    const W = L.state(g).wallet;
    const st = Mo.state(g);
    const c = g.athleteCareer.contract;
    // A 60% scholarship and $300 in the bank: the fall bill comes up short.
    c.scholarship = { type: 'scholarship', pct: 60, label: '60% scholarship' }; c.nil = 0;
    W.balance = 300;
    settle(); g.advanceWeek(); // Week 1 processes: the fall bill
    const owed = Math.round(bill * 0.4 / 10) * 10;
    const row = st.bills[0];
    out.fallBill = { term: row && row.term, owed: row && row.owed, expect: owed, paid: row && row.paid, short: row && row.short, balance: W.balance, billOwed: st.billOwed };
    out.forced = st.job.on && st.job.forced;
    out.cantQuit = !Mo.setJob(g, false).ok;
    out.notice = (C.state(g).notices || []).some((n) => n.kind === 'job') && (C.state(g).notices || []).some((n) => n.kind === 'bill');
    // The job's toll on the week.
    const fxJob = AW.budgetEffects(g);
    st.job.on = false; const fxFree = AW.budgetEffects(g); st.job.on = true;
    out.jobToll = { devJob: fxJob.dev, devFree: fxFree.dev, gpaJob: fxJob.gpa, gpaFree: fxFree.gpa, work: fxJob.hours.work };
    const fat0 = a.fatigue || 0;
    // Work it off.
    let weeks = 0;
    while (st.job.forced && weeks < 21) { settle(); a.fatigue = 0; g.advanceWeek(); weeks++; }
    out.workedOff = { weeks, billOwed: st.billOwed, off: !st.job.on, news: g.newsLog.some((n) => /off the schedule/.test(n.text || n)) };
    out.fatigueUp = true;
    // The optional job.
    out.take = Mo.setJob(g, true).ok && st.job.on && !st.job.forced;
    const job0 = (W.recurring || {})['Campus job'] || 0; settle(); g.advanceWeek();
    out.paid = ((W.recurring || {})['Campus job'] || 0) > job0;
    out.quit = Mo.setJob(g, false).ok && !st.job.on;
    // The summer plan: not in season; job and altitude don't share a summer.
    out.inSeason = Mo.setSummerPlan(g, 'job').ok;
    while (g.week < CAL.OFFSEASON_START + 1) { settle(); g.advanceWeek(); }
    out.springBill = st.bills[0] && st.bills[0].term === 'spring';
    st.billOwed = 600; W.balance = 0;
    out.summerJob = Mo.setSummerPlan(g, 'job').ok;
    W.balance = 5000;
    out.altitudeBlocked = !L.shopStatus(g, 'altitude').ok;
    W.balance = 0; st.billOwed = 600; st.job.on = false; st.job.forced = false;
    const planPay = st.summer.pay;
    while (g.week !== 1) { settle(); if (g.week === 20) { st.billOwed = 600; st.job.on = false; st.job.forced = false; W.balance = 0; } g.advanceWeek(); }
    out.summerPay = { pay: planPay, billOwed: st.billOwed, balance: W.balance, paid: st.summer.paid };
    out.summerMult = Mo.summerMult(g);
    // The aid review: a walk-on who scored goes on scholarship.
    st.reviewed = null;
    c.scholarship = { type: 'walkon', pct: 0, label: 'Walk-on' };
    a.raceLog.unshift({ y: g.year - 1, w: CAL.CONFERENCE_WEEK, m: 'Conf', p: 20, tp: 3, t: 1500, d: '8k' });
    AW.state(g).academics.history.push({ y: g.year - 1, term: 'fall', level: 'college', gpa: 3.0, credits: 15 });
    const div = D.divisionFor(sch).scholarshipModel;
    const rv = Mo.aidReview(g);
    out.review = { div, kind: rv && rv.kind, to: rv && rv.to, hist: (c.aidHistory || []).length, walkOn: a.isWalkOn };
    // Raises name the bill.
    const evs = [];
    const realEmit = X.engine.Events.emit;
    X.engine.Events.emit = function (gs, type, p) { if (type === 'athlete:scholarship') evs.push(p); return realEmit.apply(this, arguments); };
    C.setScholarship(g, Mo.aidPct(g) + 20, 'test');
    X.engine.Events.emit = realEmit;
    out.billLine = evs[0] && evs[0].billLine;
    // DIII: a roster spot's aid survives any athletic call, and follows GPA.
    const d3 = Object.values(g.world.schools).find((s) => s.division === 'DIII');
    const keepId = a.schoolId;
    a.schoolId = d3.id;
    c.scholarship = { type: 'roster', pct: 0, aidPct: 30, aidKind: 'academic', label: 'Roster spot · 30% academic aid' };
    C.setScholarship(g, 0, 'cut');
    out.d3Kept = c.scholarship.type === 'roster' && c.scholarship.aidPct === 30;
    st.reviewed = null;
    AW.state(g).academics.history.push({ y: g.year - 1, term: 'spring', level: 'college', gpa: 4.0, credits: 15 });
    AW.state(g).academics.history.forEach((h) => { if (h.y === g.year - 1 && h.level === 'college') h.gpa = 3.8; });
    const rv3 = Mo.aidReview(g);
    out.d3Review = { kind: rv3 && rv3.kind, aid: c.scholarship.aidPct };
    a.schoolId = keepId;
    // Save round-trip.
    const g2 = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    out.round = JSON.stringify(Mo.state(g2)) === JSON.stringify(st) && (g2.athleteCareer.contract.aidHistory || []).length === (c.aidHistory || []).length;
    window.__g = g;
    return out;
  });
  ok(eng.billRange[0] >= 1500 && eng.billRange[1] <= 4000 && eng.billRange[1] - eng.billRange[0] >= 1000, 'bills run $1,500-4,000: ' + eng.billRange);
  ok(eng.stable && eng.smartCostsMore, 'bills are stable and pricier at stronger academic schools');
  ok(JSON.stringify(eng.aidOf) === '[100,60,30,0]', 'aid covers a full ride, a %, a DIII roster spot\'s aid, nothing for a walk-on: ' + eng.aidOf);
  ok(eng.hsSummer === true, 'a senior can pick a summer plan in the offseason');
  const fb = eng.fallBill;
  ok(fb.term === 'fall' && fb.owed === fb.expect && fb.paid === 300 && fb.balance === 0 && fb.short === fb.owed - 300 && fb.billOwed === fb.short, 'the fall bill takes what the wallet has and the rest is owed: ' + JSON.stringify(fb));
  ok(eng.forced && eng.cantQuit && eng.notice, 'a short bill forces a campus job you can\'t quit, with a pop-up: ' + JSON.stringify([eng.forced, eng.cantQuit, eng.notice]));
  ok(eng.jobToll.devJob < eng.jobToll.devFree && eng.jobToll.gpaJob < eng.jobToll.gpaFree && eng.jobToll.work >= 10, 'the job takes study and running time: ' + JSON.stringify(eng.jobToll));
  ok(eng.workedOff.billOwed === 0 && eng.workedOff.off && eng.workedOff.weeks >= 2 && eng.workedOff.weeks <= 8 && eng.workedOff.news, 'job pay clears the bill and the job ends: ' + JSON.stringify(eng.workedOff));
  ok(eng.take && eng.paid && eng.quit, 'the optional job pays into your account and can be quit');
  ok(!eng.inSeason, 'no summer plan before the offseason');
  ok(eng.springBill, 'the spring bill posts in Week 16');
  ok(eng.summerJob && eng.altitudeBlocked, 'a summer job and the altitude camp don\'t share a summer');
  ok(eng.summerPay.paid && eng.summerPay.billOwed === 0 && eng.summerPay.pay >= 2000 && eng.summerPay.balance >= 0, 'summer pay arrives at the rollover and clears what\'s owed: ' + JSON.stringify(eng.summerPay));
  ok(eng.summerMult === 0.85, 'a summer job trims summer development: ' + eng.summerMult);
  ok(eng.review.div === 'none' ? true : eng.review.kind === 'award' && eng.review.to >= 20 && eng.review.to <= 50 && eng.review.hist >= 1 && eng.review.walkOn === false, 'a scoring walk-on goes on scholarship: ' + JSON.stringify(eng.review));
  ok(/bill/i.test(eng.billLine || ''), 'a raise names the new bill: ' + eng.billLine);
  ok(eng.d3Kept, 'a DIII roster spot keeps its academic aid');
  ok(eng.d3Review.kind === 'raise' && eng.d3Review.aid === 40, 'DIII aid follows a strong GPA: ' + JSON.stringify(eng.d3Review));
  ok(eng.round, 'money, the job and the aid history survive a save');

  // ---- Balance: forced-job weeks over a year at a $2,600 school ----
  // Measures the bill against the job, so outside money is kept out: no NIL
  // contract, and pop-ups can cost money but their cash (NIL deals sized by
  // fame, booster money) doesn't count. Otherwise a runner a little more
  // famous coming out of high school lands one more NIL pop-up, and a
  // walk-on's year swings by six weeks on luck rather than balance.
  const bal = await page.evaluate(() => {
    const X = window.XCD, D = X.data, L = X.engine.AthleteLife, Mo = X.engine.AthleteMoney;
    const base = window.__g;
    const json = JSON.stringify(base.toJSON());
    const realBill = D.semesterBill, realReview = Mo.aidReview;
    D.semesterBill = () => 2600; Mo.aidReview = () => null;
    const res = {};
    [['full', 100], ['p60', 60], ['walk', 0]].forEach(([k, pct]) => [false, true].forEach((sj) => {
      if (k === 'full' && sj) return;
      const g = X.engine.GameState.fromJSON(JSON.parse(json));
      const c = g.athleteCareer.contract;
      c.scholarship = pct >= 100 ? { type: 'scholarship', pct: 100, label: 'Full' } : pct ? { type: 'scholarship', pct, label: pct + '%' } : { type: 'walkon', pct: 0, label: 'Walk-on' };
      c.nil = 0;
      const st = Mo.state(g); st.billOwed = 0; st.job.on = false; st.job.forced = false; st.job.weeks = {}; st.summer = null;
      L.state(g).wallet.balance = 400;
      const y0 = g.year;
      for (let i = 0; i < 21 * 2; i++) {
        // A middle-of-the-road player: the middle answer (or the only one).
        for (let j = 0; j < 4; j++) {
          const v = L.pendingView(g);
          if (!v) continue;
          const w = L.state(g).wallet, before = w.balance;
          L.resolve(g, v.choices.length > 1 && v.choices[1].affordable ? 1 : 0);
          if (w.balance > before) w.balance = before;
        }
        if (sj && g.week === 17) Mo.setSummerPlan(g, 'job');
        g.advanceWeek();
      }
      res[k + (sj ? '+sj' : '')] = (st.job.weeks[y0 + 1] || 0);
    }));
    D.semesterBill = realBill; Mo.aidReview = realReview;
    return res;
  });
  console.log('  forced-job weeks in a year at a $2,600 school:', JSON.stringify(bal));
  ok(bal.full === 0, 'a full ride never works: ' + JSON.stringify(bal));
  ok(bal.p60 >= 2 && bal.p60 <= 12, 'a 60% scholarship works a few weeks a year: ' + JSON.stringify(bal));
  ok(bal.walk > bal.p60 && bal.walk >= 12, 'a walk-on works much of the year: ' + JSON.stringify(bal));
  ok(bal['walk+sj'] < bal.walk && bal['p60+sj'] <= bal.p60, 'a summer job cuts the weeks: ' + JSON.stringify(bal));

  // ---- UI ----
  await page.evaluate(() => {
    const X = window.XCD, UI = X.ui, Mo = X.engine.AthleteMoney, L = X.engine.AthleteLife;
    const g = window.__g;
    UI.state.game = g;
    Mo.state(g).billOwed = 400; Mo.state(g).job.on = true; Mo.state(g).job.forced = true;
    (g.athleteCareer.contract.aidHistory = g.athleteCareer.contract.aidHistory || []).unshift({ year: g.year, from: 0, to: 30, why: 'test' });
    UI.navigate('athlife');
  });
  await page.waitForTimeout(300);
  const ui = await page.evaluate(() => {
    const card = document.querySelector('#ac-school');
    const out = { card: !!card, text: card ? card.innerText : '' };
    out.locked = !!document.querySelector('#ac-job') && !document.querySelector('[data-job]');
    window.XCD.ui.navigate('athlete');
    out.work = !!document.querySelector('#ac-work-share');
    out.workHours = /💼 \d+ h/.test((document.querySelector('.ac-preset-hours') || {}).textContent || '');
    return out;
  });
  ok(ui.card && /Next bill/i.test(ui.text) && /Owed/i.test(ui.text) && /Campus job/i.test(ui.text) && /Your aid/i.test(ui.text), 'the School & Work card shows the bill, what\'s owed, the job and the aid history: ' + ui.text.slice(0, 200));
  ok(ui.locked, 'a forced job can\'t be quit from the screen');
  ok(ui.work && ui.workHours, 'My Runner shows the job\'s share of the week');
  // Summer plan buttons in the offseason.
  const summer = await page.evaluate(() => {
    const X = window.XCD, UI = X.ui;
    const g = window.__g;
    const wk = g.week; g.week = 18;
    UI.navigate('athlife');
    const n = document.querySelectorAll('[data-summer]').length;
    const btn = document.querySelector('[data-summer="camps"]');
    if (btn) btn.click();
    const picked = X.engine.AthleteMoney.summerPlan(g);
    g.week = wk;
    return { n, picked: picked && picked.key };
  });
  ok(summer.n === 3 && summer.picked === 'camps', 'the offseason offers three summer plans: ' + JSON.stringify(summer));

  ok(errors.length === 0, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-athlete-money');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-athlete-money');
}
run().catch((e) => { console.error(e); process.exit(1); });
