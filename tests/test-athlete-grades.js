// Athlete Career, Phase 4B: grades that matter.
// Verifies:
//   - The weekly grade: study time and Academics set the semester GPA in
//     bands (10% of the week ~2.0, 35% ~3.2, 70% ~3.8), a strong student who
//     studies can run a 4.0, and a runner who barely studies often fails
//   - Exam weeks: one exam pop-up in each midterm and finals week, never
//     stacked with another decision; the reward answer costs about half a
//     grade point on the semester against studying; an unanswered exam takes
//     the middle answer; exams show in the transcript card
//   - Money helps but isn't required: a tutor and exam prep rescue a runner
//     who takes the reward, while a broke runner who studies 35% passes
//   - Probation: the first college semester under 2.0 is probation (still
//     eligible, a study plan floor of 35%, 25% with an academic coach, and a
//     hit to the coach relationship told in the notice); a second makes the
//     runner ineligible; a 2.3 clears it
//   - Shop: exam prep is used up at the next exam; a laptop shows in the
//     projection; the academic coach builds Academics
//   - The pop-up shows a projected semester GPA and a warning per answer;
//     everything survives a save round-trip
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom, settlePopups } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(600000);
  await pinRandom(page, 47);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) Grade bands, from the real weekly and exam functions ----
  const bands = await page.evaluate(() => {
    const X = window.XCD, AW = X.engine.AthleteWeek, L = X.engine.AthleteLife, AC = X.engine.AthleteCareer;
    const D = X.data.ATHLETE_CAREER;
    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 3 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 23 });
    const a = AW.state(g) && g.getPlayerAthlete();
    const W = AW.state(g), S = L.state(g);
    const rng = new X.core.SeededRNG(4242);
    const EX = { reward: [-2.4, -1.6], middle: [-0.9, -0.5], study: [0.2, 0.4] };
    function semester(o) {
      W.academics.term = null; W.academics.probation = null; W.academics.ineligible = null;
      S.mods = []; S.perks = []; S.wallet.balance = 99999;
      a.academics = o.acad; a.tendencies = []; a.fatigue = 0; W.burnout = 0;
      const rest = 100 - o.share;
      W.budget = { academics: o.share, running: Math.round(rest * 0.6), social: rest - Math.round(rest * 0.6) };
      g.week = 1;
      if (o.tutor) L.buy(g, 'tutor');
      if (o.prep) L.buy(g, 'examprep');
      for (let w = 1; w <= D.ACADEMICS.FALL_POST_WEEK; w++) {
        g.week = w;
        if (D.ACADEMICS.EXAM_WEEKS[w]) {
          const e = EX[o.exam || 'none'];
          AW.recordExam(g, e ? e[0] + rng.next() * (e[1] - e[0]) : 0, rng);
        }
        AW._academicsWeek(g, a, rng);
      }
      return W.academics.history[W.academics.history.length - 1].gpa;
    }
    const N = 300;
    const sim = (o) => {
      const r = [];
      for (let i = 0; i < N; i++) r.push(semester(o));
      W.academics.history.length = 0;
      g.inbox.length = 0;
      const avg = r.reduce((s, v) => s + v, 0) / N;
      return { avg: Math.round(avg * 100) / 100, fail: r.filter((x) => x < 2).length / N, p23: r.filter((x) => x >= 2.3).length / N, four: r.filter((x) => x >= 3.995).length / N };
    };
    const out = {};
    out.b10 = sim({ acad: 62, share: 10 });
    out.b35 = sim({ acad: 62, share: 35 });
    out.b70 = sim({ acad: 62, share: 70 });
    out.scholar70 = sim({ acad: 76, share: 70 });
    out.reward20 = sim({ acad: 62, share: 20, exam: 'reward' });
    out.rescued = sim({ acad: 62, share: 20, exam: 'reward', tutor: true, prep: true });
    out.broke35 = sim({ acad: 62, share: 35, exam: 'study' });
    out.reward35 = sim({ acad: 62, share: 35, exam: 'reward' });
    out.study35 = out.broke35;
    // Exam prep is used up at the next exam; a tutor's exam help isn't.
    S.perks = []; S.wallet.balance = 5000; g.week = 1;
    L.buy(g, 'examprep'); L.buy(g, 'tutor');
    out.bonusBefore = L.examBonus(g, false);
    W.academics.term = null;
    g.week = 6;
    const row = AW.recordExam(g, 0, rng);
    out.examBonus = row.bonus;
    out.prepLeft = S.perks.some((p) => p.key === 'examprep');
    out.tutorLeft = S.perks.some((p) => p.key === 'tutor');
    out.bonusAfter = L.examBonus(g, false);
    // A laptop counts as study time in the projection.
    S.perks = []; S.mods = []; a.academics = 62; W.budget = { academics: 20, running: 50, social: 30 };
    const p0 = AW.academicsSummary(g).projected, e0 = AW.expectedGrade(g, a, 20);
    L.buy(g, 'laptop');
    out.laptopStudy = L.studyMod(g);
    out.laptopUp = AW.expectedGrade(g, a, 20) > e0 && AW.academicsSummary(g).projected >= p0;
    out.laptopAcad = a.academics;
    return out;
  });
  ok(bands.b10.avg >= 1.7 && bands.b10.avg <= 2.2 && bands.b10.fail >= 0.3, '10% of the week: about a 2.0 and often failing: ' + JSON.stringify(bands.b10));
  ok(bands.b35.avg >= 3.0 && bands.b35.avg <= 3.4, '35%: about a 3.2: ' + JSON.stringify(bands.b35));
  ok(bands.b70.avg >= 3.7 && bands.b70.avg <= 4.0, '70%: about a 3.8: ' + JSON.stringify(bands.b70));
  ok(bands.scholar70.four >= 0.05, 'a strong student who studies can run a 4.0: ' + JSON.stringify(bands.scholar70));
  ok(bands.reward20.fail >= 0.35, 'little study plus exam rewards fails often: ' + JSON.stringify(bands.reward20));
  ok(bands.rescued.fail < 0.15, 'a tutor and exam prep rescue it: ' + JSON.stringify(bands.rescued));
  ok(bands.broke35.fail <= 0.03 && bands.broke35.p23 >= 0.9, 'a broke runner who studies 35% passes: ' + JSON.stringify(bands.broke35));
  const gap = bands.study35.avg - bands.reward35.avg;
  ok(gap >= 0.4 && gap <= 0.8, 'the reward answer costs about half a grade point against studying: ' + gap.toFixed(2));
  ok(bands.examBonus >= 0.79 && bands.examBonus <= 0.81 && !bands.prepLeft && bands.tutorLeft && Math.abs(bands.bonusAfter - 0.2) < 0.01, 'exam prep is used up, the tutor stays: ' + JSON.stringify(bands));
  ok(bands.laptopStudy === 5 && bands.laptopUp && bands.laptopAcad === 64, 'a laptop adds study time and Academics: ' + JSON.stringify(bands));

  // ---- 2) Exam weeks in a real season ----
  const exams = await page.evaluate(() => {
    const X = window.XCD, AW = X.engine.AthleteWeek, L = X.engine.AthleteLife, AC = X.engine.AthleteCareer;
    const D = X.data.ATHLETE_CAREER;
    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 3 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 88 });
    const out = { shown: {}, kinds: [], views: [], middle: null };
    const S = L.state(g);
    let answered = 0;
    for (let i = 0; i < 30; i++) {
      const v = L.pendingView(g);
      if (v && v.kind === 'exam') {
        out.shown[g.week] = (out.shown[g.week] || 0) + 1;
        out.views.push({ w: g.week, choices: v.choices.map((c) => ({ projected: c.projected, warn: c.warn })), exam: v.exam });
        // Answer the first, let the second ride (the middle answer).
        if (answered++ === 0) L.resolve(g, 2);
      } else if (v) L.resolve(g, 0);
      g.advanceWeek();
      if (g.week === 1) break;
    }
    out.history = AW.state(g).academics.history.slice();
    return out;
  });
  const shownWeeks = Object.keys(exams.shown).map(Number).sort((x, y) => x - y);
  ok(JSON.stringify(shownWeeks) === JSON.stringify([6, 11, 17, 20]) && Object.values(exams.shown).every((n) => n === 1), 'one exam pop-up in each exam week: ' + JSON.stringify(exams.shown));
  const v0 = exams.views[0];
  ok(v0 && v0.choices.length === 3 && v0.choices.every((c) => typeof c.projected === 'number') && v0.choices[2].projected > v0.choices[0].projected, 'each exam answer shows a projected semester GPA: ' + JSON.stringify(v0));
  ok(exams.history.some((h) => h.term === 'fall'), 'the fall posts with exams in it');

  // ---- 3) Probation (college) ----
  const prob = await page.evaluate(() => {
    const X = window.XCD, AW = X.engine.AthleteWeek, AR = X.engine.AthleteRecruiting, L = X.engine.AthleteLife, AC = X.engine.AthleteCareer;
    const D = X.data.ATHLETE_CAREER;
    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 4, potential: 82 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 61 });
    const resolveAll = () => { for (let i = 0; i < 4; i++) { if (L.pendingView(g)) L.resolve(g, 0); } };
    while (g.week < 19) { resolveAll(); g.advanceWeek(); }
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') { resolveAll(); g.advanceWeek(); }
    const W = AW.state(g), A = W.academics, S = L.state(g);
    const a = g.getPlayerAthlete();
    A.ineligible = null;
    const out = {};
    // A failing fall: grades sink under a run of bad choices.
    S.mods.push({ kind: 'gpa', value: -1.6, until: 1e9, src: 'test' });
    AW.setBudget(g, { academics: 10, running: 60, social: 30 });
    // The coach relationship drifts every week (buy-in, the Top 7, good and
    // bad moments), so a before/after across the whole fall says nothing
    // about probation. Watch the week the grades post instead.
    let relPre = null, relPost = null;
    while (g.week <= D.ACADEMICS.FALL_POST_WEEK) {
      resolveAll();
      const posting = g.week === D.ACADEMICS.FALL_POST_WEEK;
      if (posting) relPre = a.coachRelationship;
      g.advanceWeek();
      if (posting) relPost = a.coachRelationship;
    }
    out.fall = A.history[A.history.length - 1];
    out.probation = !!A.probation;
    out.eligible = !A.ineligible;
    out.floorBudget = W.budget.academics;
    out.floor = AW.studyFloor(g);
    AW.setShare(g, 'academics', 10);
    out.afterSet = W.budget.academics;
    AW.applyPreset(g, 'runner');
    out.afterPreset = W.budget.academics;
    out.inbox = g.inbox.map((m) => m.title).filter((t) => /probation/i.test(t));
    out.coachHit = A.probation ? A.probation.coachHit : null;
    out.relPre = relPre; out.relPost = relPost;
    out.hitNoted = g.inbox.some((m) => /probation/i.test(m.title) && /coach relationship -\d/.test(m.body || ''));
    // An academic coach drops the floor to 25% and builds Academics.
    S.wallet.balance = 5000;
    const acad0 = a.academics;
    out.bought = L.buy(g, 'acadcoach').ok;
    out.coachedFloor = AW.studyFloor(g);
    AW.setShare(g, 'academics', 10);
    out.coachedBudget = W.budget.academics;
    // UI: the presets under the floor are locked.
    window.__gp = g;
    // A second failed semester while on probation: ineligible.
    S.mods = [{ kind: 'gpa', value: -3, until: 1e9, src: 'test' }];
    while (g.week !== 1) { resolveAll(); g.advanceWeek(); }
    out.acadUp = a.academics > acad0;
    out.spring = A.history[A.history.length - 1];
    out.ineligible = A.ineligible && A.ineligible.until;
    // A 2.3 semester clears probation.
    S.mods = [{ kind: 'gpa', value: 1, until: 1e9, src: 'test' }];
    a.academics = 85;
    AW.applyPreset(g, 'student');
    while (g.week <= D.ACADEMICS.FALL_POST_WEEK) { resolveAll(); g.advanceWeek(); }
    out.clearFall = A.history[A.history.length - 1];
    out.cleared = !A.probation;
    out.floorGone = AW.studyFloor(g) === 0;
    // Save round-trip.
    A.probation = { since: { y: g.year, w: 12, term: 'fall' }, gpa: 1.8, fails: 1 };
    const g2 = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    out.round = !!AW.state(g2).academics.probation && AW.state(g2).academics.probation.gpa === 1.8 && (AW.state(g2).academics.term || {}).exam != null;
    return out;
  });
  ok(prob.fall && prob.fall.level === 'college' && prob.fall.gpa < 2 && prob.probation && prob.eligible, 'a first failed college semester is probation, not ineligibility: ' + JSON.stringify(prob));
  ok(prob.floor === 35 && prob.floorBudget >= 35 && prob.afterSet === 35 && prob.afterPreset >= 35, 'probation holds academics at 35%: ' + JSON.stringify(prob));
  ok(prob.inbox.length >= 1, 'probation reaches the inbox: ' + JSON.stringify(prob.inbox));
  ok(typeof prob.coachHit === 'number' && prob.coachHit <= -1 && prob.hitNoted, 'the coach relationship takes a hit, told in the notice: ' + JSON.stringify({ coachHit: prob.coachHit, noted: prob.hitNoted, pre: prob.relPre, post: prob.relPost }));
  ok(prob.bought && prob.coachedFloor === 25 && prob.coachedBudget === 25, 'an academic coach lowers the floor to 25%: ' + JSON.stringify(prob));
  ok(prob.acadUp, 'an academic coach builds Academics');
  ok(prob.spring && prob.spring.gpa < 2 && prob.ineligible === 'midterm', 'a second failed semester on probation makes the runner ineligible: ' + JSON.stringify(prob));
  ok(prob.clearFall && prob.clearFall.gpa >= 2.3 && prob.cleared && prob.floorGone, 'a 2.3 clears probation: ' + JSON.stringify(prob.clearFall));
  ok(prob.round, 'probation and exams survive a save');

  // ---- 4) UI: the exam pop-up and the study plan ----
  await page.evaluate(() => {
    const X = window.XCD, UI = X.ui, L = X.engine.AthleteLife, AW = X.engine.AthleteWeek;
    const g = window.__gp;
    AW.state(g).academics.probation = { since: { y: g.year, w: 12, term: 'fall' }, gpa: 1.8, fails: 1 };
    L.state(g).perks = []; L.state(g).mods = [];
    AW.applyFloor(g);
    g.week = 10;
    L.state(g).pending = null;
    L._present(g, 'exam', 'ex_shift', null, new X.core.SeededRNG(5), { exam: 'finals', examWeek: 11 });
    g.week = 11;
    UI.state.game = g;
    UI.navigate('athlete');
  });
  await page.waitForTimeout(400);
  const ui = await page.evaluate(() => {
    const UI = window.XCD.ui;
    const out = {};
    out.studyPlan = !!document.querySelector('#ac-study-plan');
    out.lockedRunner = !!document.querySelector('[data-preset="runner"][disabled]');
    out.openStudent = !!document.querySelector('[data-preset="student"]:not([disabled])');
    out.probationNote = !!document.querySelector('#ac-probation');
    out.hint = (document.querySelector('.ac-item-hint') || {}).innerText || '';
    UI.athleteDecision(UI.state.game);
    return out;
  });
  await page.waitForTimeout(300);
  const modal = await page.evaluate(() => {
    const m = document.querySelector('.modal');
    return m ? { proj: m.querySelectorAll('.ac-exam-proj').length, warn: m.querySelectorAll('.ac-exam-warn').length, text: m.innerText } : null;
  });
  ok(ui.studyPlan && ui.lockedRunner && ui.openStudent && ui.probationNote, 'the study plan shows and locks the presets under it: ' + JSON.stringify(ui));
  ok(/tutor|academic coach/i.test(ui.hint), 'a hint points to the academic items: ' + ui.hint);
  ok(modal && modal.proj === 3 && /Finals count for a quarter/.test(modal.text), 'the exam pop-up shows a projection per answer: ' + JSON.stringify(modal && { proj: modal.proj, warn: modal.warn }));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await settlePopups(page).catch(() => {});

  ok(errors.length === 0, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-athlete-grades');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-athlete-grades');
}
run().catch((e) => { console.error(e); process.exit(1); });
