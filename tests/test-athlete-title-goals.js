// Athlete Career: individual title goals, the champion's interview, and
// pop-ups that arrive the week they happen.
// Verifies:
//   - The preseason meeting's elite goals include "Win the national title"
//     (the only tier-4 goal) and "Win the conference title" (tier 3)
//   - Each is met only by winning that championship; progress reads the
//     finish; the Week 17 review pays the national title most (relationship,
//     morale, money) and a miss costs the least trust of any goal
//   - Winning the individual NCAA title brings a live interview (once a
//     season, never for 2nd or a conference win); every answer builds fame
//   - Pop-ups chain: closing the injury pop-up opens the race-win pop-up from
//     the same week; a coach notice, the injury and a decision open one
//     after another; the interview waits for the title's own pop-up
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(30000);
  await pinRandom(page, 71);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  const eng = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, L = X.engine.AthleteLife, C = X.engine.AthleteCoach, Dr = X.engine.AthleteDrama, AC = X.engine.AthleteCareer;
    const D = X.data.ATHLETE_CAREER;
    const clone = (g) => X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    const out = {};
    // Content.
    const goals = D.COACH_GOALS;
    const nat = goals.find((x) => x.key === 'natchamp'), conf = goals.find((x) => x.key === 'confchamp');
    out.goals = { n: goals.length, nat: nat && nat.tier, conf: conf && conf.tier, onlyTop: goals.filter((x) => x.tier >= 4).length };
    const pre = D.COACH_MEETINGS.find((m) => m.key === 'preseason');
    out.elite = pre.variants.elite.map((c) => c.fx.coach);
    out.ignoreOk = pre.variants.elite[pre.ignore].fx.coach === 'goal:teamlead';

    // A college runner.
    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 5, potential: 92 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 61 });
    const answer = (gg) => { const v = L.pendingView(gg); if (v) L.resolve(gg, v.choices.findIndex((c) => c.affordable)); };
    while (g.week < 15) { answer(g); g.advanceWeek(); }
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') { answer(g); g.advanceWeek(); }
    while (g.week < 3) { answer(g); g.advanceWeek(); }
    L.state(g).pending = null;
    const a = g.getPlayerAthlete();
    const meetOf = (type) => Object.values(g.season.meets).find((m) => m.type === type);
    const natMeet = meetOf('national'), confMeet = meetOf('conference');
    out.meets = !!(natMeet && confMeet);
    const race = (gg, m, p) => { const r = gg.getPlayerAthlete(); r.raceLog = [{ y: gg.year, w: m.week, m: m.name, p }].concat((r.raceLog || []).filter((x) => x.m !== m.name)); };
    const setGoal = (gg, key) => { C.state(gg).goal = { key, year: gg.year, startOvr: gg.getPlayerAthlete().currentOverall }; C.state(gg).reviewYear = null; };

    // Status.
    const s1 = clone(g); setGoal(s1, 'natchamp');
    out.natBefore = C.goalStatus(s1);
    race(s1, natMeet, 3); out.natThird = C.goalStatus(s1);
    race(s1, natMeet, 1); out.natWin = C.goalStatus(s1);
    const s2 = clone(g); setGoal(s2, 'confchamp');
    race(s2, confMeet, 2); out.confSecond = C.goalStatus(s2);
    race(s2, confMeet, 1); out.confWin = C.goalStatus(s2);

    // The review: what each goal is worth, met and missed.
    const review = (key, meet, p) => {
      const gg = clone(g);
      setGoal(gg, key);
      if (meet) race(gg, meet, p);
      const r0 = gg.getPlayerAthlete();
      r0.coachRelationship = 60; r0.morale = 60;
      // A met goal pays in scholarship or, on a full ride, NIL: give the
      // program NIL room so the payout doesn't hinge on this world's budgets.
      const sc = gg.getSchool(r0.schoolId);
      if (sc && sc.budget) sc.budget.nil = Math.max(sc.budget.nil || 0, 40000);
      const lines = [];
      const res = C.goalReview(gg, lines);
      return { met: res.met, rel: Math.round(gg.getPlayerAthlete().coachRelationship - 60), morale: Math.round(gg.getPlayerAthlete().morale - 60), money: lines.some((l) => /Scholarship|NIL/.test(l)) };
    };
    out.rev = {
      nat: review('natchamp', natMeet, 1), conf: review('confchamp', confMeet, 1), aa: review('allamerican', natMeet, 20),
      natMiss: review('natchamp', natMeet, 9), confMiss: review('confchamp', confMeet, 5), aaMiss: review('allamerican', natMeet, 80), develop: review('develop', null)
    };

    // The interview.
    const iv = clone(g);
    iv.week = natMeet.week;
    race(iv, natMeet, 2); out.ivSecond = Dr.urgent(iv);
    race(iv, confMeet, 1); iv.getPlayerAthlete().raceLog[0].w = iv.week; out.ivConf = Dr.urgent(iv);
    race(iv, natMeet, 1);
    const due = Dr.urgent(iv);
    out.ivKey = due && due.key;
    out.ivOnce = !Dr.urgent(iv);
    const fames = [0, 1, 2, 3].map((i) => {
      const gg = clone(iv);
      L._present(gg, 'dilemma', 'champ_interview', null, new X.core.SeededRNG(5 + i), due.vars);
      const v = L.pendingView(gg);
      const f0 = L.state(gg).fame;
      const r = L.resolve(gg, i);
      return { label: v.choices[i].label, gain: Math.round((L.state(gg).fame - f0) * 10) / 10, named: v.text.includes(natMeet.name), ok: r.ok };
    });
    out.fames = fames;
    window.__college = g;
    window.__iv = iv;
    window.__ivVars = due.vars;
    return out;
  });
  ok(eng.goals.n === 12 && eng.goals.nat === 4 && eng.goals.conf === 3 && eng.goals.onlyTop === 1, 'two title goals: national (tier 4, the only one) and conference (tier 3): ' + JSON.stringify(eng.goals));
  ok(eng.elite.includes('goal:natchamp') && eng.elite.includes('goal:confchamp') && eng.ignoreOk, 'the preseason meeting offers both to a team leader: ' + eng.elite);
  ok(eng.meets, 'the season has a national and a conference meet');
  ok(!eng.natBefore.met && /still to come/.test(eng.natBefore.progress), 'before nationals: still to come: ' + eng.natBefore.progress);
  ok(!eng.natThird.met && /3rd/.test(eng.natThird.progress) && eng.natWin.met && /Champion/.test(eng.natWin.progress), 'national title: only a win counts: ' + eng.natThird.progress + ' / ' + eng.natWin.progress);
  ok(!eng.confSecond.met && eng.confWin.met, 'conference title: only a win counts');
  const R = eng.rev;
  ok(R.nat.met && R.nat.rel > R.conf.rel && R.conf.rel === R.aa.rel && R.nat.morale > R.conf.morale && R.nat.money && R.conf.money, 'met: the national title pays the most, the conference title like All-American: ' + JSON.stringify(R));
  ok(!R.natMiss.met && -R.natMiss.rel < -R.aaMiss.rel && -R.natMiss.rel < -R.develop.rel && -R.natMiss.morale < -R.aaMiss.morale && R.confMiss.rel === R.aaMiss.rel, 'missed: a long shot costs the least trust: ' + JSON.stringify(R));
  ok(!eng.ivSecond && !eng.ivConf, 'no interview for 2nd, or for a conference title');
  ok(eng.ivKey === 'champ_interview' && eng.ivOnce, 'winning the NCAA title brings the interview, once: ' + eng.ivKey);
  ok(eng.fames.every((f) => f.ok && f.gain > 0 && f.named), 'every interview answer builds fame: ' + JSON.stringify(eng.fames));
  ok(eng.fames[1].gain > eng.fames[3].gain && eng.fames[2].gain > eng.fames[3].gain, 'the bold answers build the most fame');

  // ---- UI: pop-ups arrive the week they happen ----
  const shot = async () => page.evaluate(() => {
    const m = document.getElementById('active-modal');
    return m ? (m.querySelector('.ms-popup') ? 'milestone' : /You're hurt/.test(m.innerText) ? 'injury' : m.querySelector('[data-dchoice]') ? 'decision:' + (m.innerText.includes('National champion') ? 'interview' : 'other') : 'other') : null;
  });
  // Open and discard everything already waiting (NXN, signing, coach news...).
  const drain = () => page.evaluate(() => {
    const X = window.XCD, g = X.ui.state.game;
    for (let i = 0; i < 30; i++) {
      const m = document.getElementById('active-modal'); if (m) m.remove();
      if (!X.ui.athletePopups(g)) break;
    }
    const m = document.getElementById('active-modal'); if (m) m.remove();
    X.engine.AthleteMilestones.markAllSeen(g);
  });
  const closeIt = async () => {
    await page.evaluate(() => { const b = document.querySelector('#active-modal [data-modal-close]'); if (b) b.click(); });
    await page.waitForTimeout(300);
  };
  await page.evaluate(() => {
    const X = window.XCD, g = window.__college;
    X.ui.state.game = g; X.ui.state.currentScreen = 'athlete';
    const m = document.getElementById('active-modal'); if (m) m.remove();
    X.engine.AthleteLife.state(g).pending = null;
  });
  await drain();
  await page.evaluate(() => {
    const X = window.XCD, g = window.__college;
    const a = g.getPlayerAthlete();
    a.injury = { type: 'Stress reaction', weeksRemaining: 3, totalWeeks: 3 };
    a.health = 'Injured';
    X.engine.AthleteMilestones.add(g, { key: 'test-win', icon: '🥇', title: 'You won the invitational', body: 'First place.', tier: 2 });
    X.ui.renderShell();
    const m2 = document.getElementById('active-modal'); if (m2) m2.remove();
    X.ui.athletePopups(g);
  });
  await page.waitForTimeout(200);
  const first = await shot();
  await closeIt();
  const second = await shot();
  ok(first === 'injury' && second === 'milestone', `injured the week you won: the injury pop-up, then the win right after it (${first} → ${second})`);
  await closeIt();

  // A coach notice, then the injury, then a decision: each one opens as the
  // last one closes, the same week.
  await page.evaluate(() => {
    const X = window.XCD, g = window.__college;
    const m = document.getElementById('active-modal'); if (m) m.remove();
    const a = g.getPlayerAthlete();
    a.injury = { type: 'Minor strain', weeksRemaining: 2, totalWeeks: 2 };
    X.engine.AthleteCoach.notice(g, { kind: 'test', icon: '🧢', title: 'A word from your coach', text: 'Test notice.', lines: [] });
    X.engine.AthleteLife._present(g, 'dilemma', 'podcast', null, new X.core.SeededRNG(3), null);
    X.ui.athletePopups(g);
  });
  await page.waitForTimeout(200);
  const d1 = await page.evaluate(() => { const m = document.getElementById('active-modal'); return m && m.innerText.includes('A word from your coach') ? 'notice' : null; });
  await page.click('#active-modal [data-cresult-close]');
  await page.waitForTimeout(400);
  const d2 = await shot();
  await closeIt();
  const d3 = await shot();
  ok(d1 === 'notice' && d2 === 'injury' && d3 === 'decision:other', `a coach notice, the injury, then a decision, one after another (${d1} → ${d2} → ${d3})`);
  await page.evaluate(() => { const m = document.getElementById('active-modal'); if (m) m.remove(); window.XCD.engine.AthleteLife.state(window.__college).pending = null; });

  // The interview waits for the title pop-up.
  await page.evaluate(() => {
    const X = window.XCD, g = window.__iv;
    const m = document.getElementById('active-modal'); if (m) m.remove();
    X.ui.state.game = g; X.ui.renderShell();
    X.engine.AthleteLife.state(g).pending = null;
  });
  await drain();
  await page.evaluate(() => {
    const X = window.XCD, g = window.__iv;
    X.engine.AthleteMilestones.add(g, { key: 'test-natchamp', icon: '🏆', title: 'National champion', body: 'You won the NCAA title.', tier: 4 });
    X.engine.AthleteLife._present(g, 'dilemma', 'champ_interview', null, new X.core.SeededRNG(9), window.__ivVars);
    X.ui.athletePopups(g);
  });
  await page.waitForTimeout(200);
  const i1 = await shot();
  await closeIt();
  const i2 = await shot();
  ok(i1 === 'milestone' && i2 === 'decision:interview', `the title pop-up, then the interview (${i1} → ${i2})`);

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-athlete-title-goals');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-athlete-title-goals: title goals, the champion\'s interview and same-week pop-ups');
}

run().catch((e) => { console.error(e); process.exit(1); });
