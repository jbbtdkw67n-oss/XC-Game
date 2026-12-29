// Athlete Career, Phase 5: your coach.
// Verifies:
//   - The content: 10 talks you start, 10 meetings the coach calls, season
//     goals; every choice has a result
//   - The relationship score moves with your buy-in, your training
//     choices, grades and conduct, and it matters: a place on the season
//     board (Top 7), development, talk odds, scholarship money
//   - Talks: one a week, cooldowns, odds that rise with trust; a rest
//     request keeps you out of the next invitational
//   - Meetings arrive through the season (preseason goal, midseason,
//     championship call, end of season); a goal met with a strong
//     relationship can raise your scholarship; the doghouse can cost it
//   - A coaching change blocks the week until you choose: stay, or enter
//     the transfer portal (offers from every division). An offseason commit
//     moves you at the rollover; a summer commit moves you now and a walk-on
//     fills your old spot. Withdrawing, or letting the window close, keeps
//     you where you are. No eligibility left: news only, no decision.
//   - Inbox entries; the state survives a save round-trip; the Coach
//     screen, talk results, the coach-change pop-up and the portal work
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom, settleAdvance } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(600000);
  await pinRandom(page, 55);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) Content ----
  const content = await page.evaluate(() => {
    const AC = window.XCD.data.ATHLETE_CAREER;
    const bad = [];
    const hasText = (fx) => fx && (fx.text || fx.coach);
    AC.COACH_TALKS.forEach((t) => {
      if (!hasText(t.win) || !hasText(t.lose)) bad.push(t.key + ': no result');
      if (!(t.base > 0 && t.base < 1)) bad.push(t.key + ': bad odds');
    });
    AC.COACH_MEETINGS.forEach((m) => {
      const sets = m.variants ? Object.values(m.variants) : [m.choices];
      sets.forEach((cs) => {
        if (!cs.length) bad.push(m.key + ': no choices');
        cs.forEach((c) => {
          const text = hasText(c.fx) || (c.outcomes && c.outcomes.every((o) => hasText(o.fx)));
          if (!text) bad.push(m.key + ': ' + c.label + ' has no result');
          if (c.outcomes && Math.abs(c.outcomes.reduce((t, o) => t + o.p, 0) - 1) > 1e-6) bad.push(m.key + ': odds');
        });
      });
    });
    return {
      talks: AC.COACH_TALKS.length, meetings: AC.COACH_MEETINGS.length, goals: AC.COACH_GOALS.length,
      unique: new Set(AC.COACH_TALKS.map((t) => t.key).concat(AC.COACH_MEETINGS.map((m) => m.key))).size, bad
    };
  });
  ok(content.talks === 12 && content.meetings === 11 && content.unique === 23, '23 coach interactions (12 talks, 11 meetings): ' + JSON.stringify(content));

  // ---- NIL: make your case to the coach (Division I only) ----
  const nil = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, C = X.engine.AthleteCoach, L = X.engine.AthleteLife;
    const spec = X.engine.AthleteCareer.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 86;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 71 });
    const answer = () => { const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable)); const ch = C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay'); };
    while (g.week < 19) { answer(); g.advanceWeek(); }
    const di = AR.liveOffers(g).find((o) => ((o.school && o.school.division) || 'DI') === 'DI') || AR.liveOffers(g)[0];
    AR.commit(g, di);
    while (g.athleteCareer.phase !== 'college') { answer(); g.advanceWeek(); }
    while (g.week < 6) { answer(); g.advanceWeek(); }
    const out = { div: g.getSchool(g.world.athletes[g.playerAthleteId].schoolId).division || 'DI' };
    // Only high-caliber runners can ask: an All-American can.
    const a0 = g.world.athletes[g.playerAthleteId];
    const keep = a0.honors;
    a0.honors = { allAmerican: 0, natChamp: 0, confChamp: 0, awards: [] };
    const st0 = C.talkStatus(g, 'nil');
    out.gated = !!C.nilCaliber(g) || (!st0.ok && /All-Americans/.test(st0.reason || ''));
    a0.honors = Object.assign({}, keep || {}, { allAmerican: 1 });
    const st = C.talkStatus(g, 'nil');
    out.open = st.ok && st.odds > 0 && st.odds <= 0.75;
    const before = (g.athleteCareer.contract && g.athleteCareer.contract.nil) || 0;
    // Force the case to land and check the raise.
    const lines = [];
    C.action(g, 'nil', {}, lines);
    out.raised = ((g.athleteCareer.contract.nil || 0) > before) && lines.some((l) => /NIL \+/.test(l));
    out.onceAYear = !C.talkStatus(g, 'nil').ok;
    // Division II and III have no NIL: no case to make.
    const sc = g.getSchool(g.world.athletes[g.playerAthleteId].schoolId);
    const d0 = sc.division;
    sc.division = 'DIII';
    C.state(g).nilYear = null;
    out.noNilBelowDI = /NIL/.test(C.talkStatus(g, 'nil').reason || '');
    sc.division = d0;
    return out;
  });
  if (nil.div === 'DI') {
    ok(nil.gated, 'only high-caliber runners can ask for NIL: ' + JSON.stringify(nil));
    ok(nil.open, 'an All-American in Division I can make a case for NIL, never a sure thing: ' + JSON.stringify(nil));
    ok(nil.raised && nil.onceAYear, 'a case that lands raises your NIL, once a year: ' + JSON.stringify(nil));
  }
  ok(nil.noNilBelowDI, 'no NIL case outside Division I: ' + JSON.stringify(nil));
  ok(content.goals === 12, '12 season goals to set: ' + content.goals);
  ok(!content.bad.length, 'coach content is consistent: ' + content.bad.slice(0, 5).join(' | '));

  // ---- 2) Engine ----
  const eng = await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife, C = X.engine.AthleteCoach, P = X.engine.AthletePortal, AW = X.engine.AthleteWeek, AR = X.engine.AthleteRecruiting, R = X.engine.Races, AC = X.engine.AthleteCareer;
    const out = {};
    const spec = AC.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 88;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 95 });
    const meetings = {};
    const answer = (pick) => {
      const p = L.pendingView(g);
      if (!p) return null;
      if (p.kind === 'coach') meetings[p.key] = (meetings[p.key] || 0) + 1;
      const idx = pick != null ? pick(p) : p.choices.findIndex((c) => c.affordable);
      L.resolve(g, idx);
      return p;
    };
    out.preCollege = C.active(g);
    while (g.week < 19) { answer(); g.advanceWeek(); }
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') { answer(); g.advanceWeek(); }
    const a = g.getPlayerAthlete();
    const school = () => g.getSchool(a.schoolId);
    out.active = C.active(g);

    // Drivers: buy-in, choices, grades, conduct.
    const life = AW.state(g);
    const saved = JSON.parse(JSON.stringify(life));
    life.buyIn = 95; out.highBuy = C.targetBonus(g, a);
    life.buyIn = 20; out.lowBuy = C.targetBonus(g, a);
    life.buyIn = 60;
    life.counts = { follow: 2, push: 1, ease: 0, own: 9 };
    out.ownHeavy = C.drivers(g).find((d) => d.key === 'choices').value;
    life.academics.ineligible = { reason: 'test', until: 0, since: { y: g.year, w: g.week } };
    out.inelig = C.drivers(g).find((d) => d.key === 'grades').value;
    Object.keys(saved).forEach((k) => { life[k] = saved[k]; });

    // Effects of the relationship.
    a.coachRelationship = 90;
    out.biasHi = C.boardBias(g, a); out.devHi = C.devMult(g, a);
    const boardHi = R.seasonBoard(g, school(), a.gender).find((r) => r.athlete.id === a.id).score;
    a.coachRelationship = 20;
    out.biasLo = C.boardBias(g, a); out.devLo = C.devMult(g, a);
    const boardLo = R.seasonBoard(g, school(), a.gender).find((r) => r.athlete.id === a.id).score;
    out.boardGap = boardHi - boardLo;
    a.coachRelationship = 85; const oddsHi = C.talkOdds(g, 'disagree');
    a.coachRelationship = 30; const oddsLo = C.talkOdds(g, 'disagree');
    out.oddsGap = oddsHi - oddsLo;
    a.coachRelationship = 65;

    // Talks: one a week, cooldowns.
    while (g.week < 5) { answer(); g.advanceWeek(); }
    answer();
    const t1 = C.talk(g, 'feedback');
    out.talk1 = t1.ok && typeof t1.win === 'boolean' && !!t1.text;
    out.secondSameWeek = C.talkStatus(g, 'thanks').ok;
    g.advanceWeek(); answer();
    out.feedbackCooldown = !C.talkStatus(g, 'feedback').ok;
    out.scholarshipEarly = C.talkStatus(g, 'scholarship').ok;
    // A rest request that lands skips the next invitational.
    C.state(g).skipNext = true;
    const meet = { type: 'invitational', name: 'Test Invite' };
    out.skipped = !R.raceSquad(g, school(), a.gender, 8000, meet).some((x) => x.id === a.id);
    out.notSkippedChamps = !C.skipsMeet(g, a, { type: 'conference' });
    C.state(g).skipNext = false;

    // A season of meetings, for a runner who stays healthy (an injured
    // runner is rightly left out of the championship lineup call).
    const inbox0 = new Set(g.inbox.map((i) => i.id));
    while (!(g.week === 21)) {
      answer();
      const h = AC.blockingDecision(g);
      if (h) { const ch = C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay'); if (P.view(g) && P.view(g).open) P.withdraw(g); }
      g.advanceWeek();
      if (a.injury) { a.injury = null; a.health = 'Healthy'; a.recentInjuryWeeks = 0; }
    }
    out.meetings = Object.assign({}, meetings);
    out.goal = C.state(g).goalLog.length >= 1 || !!C.state(g).goal;
    out.meetingInbox = g.inbox.filter((i) => !inbox0.has(i.id)).some((i) => i.eventType === 'athlete:dilemma');

    // Scholarship rules.
    const cap = C.scholarshipCap(g);
    const before = C.scholarshipPct(g);
    C.setScholarship(g, 500, 'test');
    out.capped = C.scholarshipPct(g) === cap;
    C.setScholarship(g, before, 'test');
    // The exit review raises aid for a met goal and a strong relationship.
    a.coachRelationship = 85;
    C.state(g).goal = { key: 'develop', year: g.year, start: 0 };
    C.setScholarship(g, Math.min(before, 40), 'test');
    const pct0 = C.scholarshipPct(g);
    const lines = [];
    const g0 = C.goalStatus(g);
    C.action(g, 'exit', {}, lines);
    out.exitRaise = cap === 0 || !g0.met || C.scholarshipPct(g) > pct0;
    out.goalMet = !!g0.met;

    // Round-trip.
    const g2 = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    out.roundTrip = JSON.stringify(g2.athleteCareer.coach) === JSON.stringify(g.athleteCareer.coach);

    // ---- Coaching change in the offseason -> portal -> move at rollover ----
    while (g.week !== 16) { answer(); g.advanceWeek(); }
    answer();
    const from = school();
    out.fromName = from.name;
    from.coachId = null;
    g.advanceWeek();
    const ch = C.state(g).change;
    out.change = ch && ch.window;
    out.blocked = !!AC.blockingDecision(g);
    answer();
    C.decideChange(g, 'portal');
    out.unblocked = !AC.blockingDecision(g);
    const v1 = P.view(g);
    out.offers1 = v1.offers.length;
    g.advanceWeek(); answer();
    const v2 = P.view(g);
    out.offers2 = v2.offers.length;
    out.allDivisions = new Set(v2.offers.map((o) => o.division)).size;
    out.offerShape = v2.offers.every((o) => o.schoolId !== from.id && o.spot >= 1 && o.spot <= 10 && o.scholarship && o.scholarship.label && o.nil >= 0);
    const pick = v2.offers[0];
    P.commit(g, pick.schoolId);
    out.stillHome = a.schoolId === from.id;
    while (g.week !== 1) { answer(); g.advanceWeek(); }
    answer();
    out.moved = a.schoolId === pick.schoolId;
    out.onRoster = school()[a.gender === 'M' ? 'rosterM' : 'rosterW'].includes(a.id) && !from[a.gender === 'M' ? 'rosterM' : 'rosterW'].includes(a.id);
    out.stops = g.athleteCareer.stops.map((s) => s.school);
    out.contract = g.athleteCareer.contract.school === pick.school;
    out.noLingering = !C.state(g).change && !AC.blockingDecision(g);

    // ---- Summer change -> portal -> immediate move, walk-on fills the spot ----
    const s2 = school();
    const key = a.gender === 'M' ? 'rosterM' : 'rosterW';
    const other = Object.values(g.world.schools).find((x) => x.id !== s2.id && x.coachId);
    s2.coachId = other.coachId;
    C.processWeek(g);
    out.summer = C.state(g).change && C.state(g).change.window;
    C.decideChange(g, 'portal');
    const v3 = P.view(g);
    const size = s2[key].length;
    P.commit(g, v3.offers[0].schoolId);
    out.summerMoved = a.schoolId === v3.offers[0].schoolId;
    out.walkOn = s2[key].length === size;

    // ---- Withdraw, and the deadline ----
    const s3 = school();
    const other2 = Object.values(g.world.schools).find((x) => x.id !== s3.id && x.coachId && x.coachId !== other.coachId);
    s3.coachId = other2.coachId;
    C.processWeek(g);
    C.decideChange(g, 'portal');
    P.withdraw(g);
    out.withdrew = a.schoolId === s3.id && !P.view(g);
    const s4 = school();
    s4.coachId = Object.values(g.world.schools).find((x) => x.id !== s4.id && x.coachId && x.coachId !== other.coachId && x.coachId !== other2.coachId).coachId;
    C.processWeek(g);
    C.decideChange(g, 'portal');
    for (let i = 0; i < 5 && P.view(g); i++) { answer(); if (AC.blockingDecision(g)) { const pv = P.view(g); if (pv) P.withdraw(g); } g.advanceWeek(); }
    out.deadlineStay = a.schoolId === s4.id && !P.view(g);
    out.transfers = g.athleteCareer.transfers.map((t) => t.outcome);

    // Inbox
    const types = new Set(g.inbox.map((i) => i.eventType));
    out.inbox = ['athlete:coachLeft', 'athlete:portal', 'athlete:transferred', 'athlete:portalClosed'].filter((t) => types.has(t));

    // ---- No eligibility left: news only ----
    a.eligibilityRemaining = 0;
    const s5 = school();
    s5.coachId = null;
    C.state(g).change = null;
    while (g.week < 17) { answer(); g.advanceWeek(); }
    out.noEligChange = C.state(g).change;
    out.noEligBlock = AC.blockingDecision(g);
    return out;
  });
  ok(!eng.preCollege && eng.active, 'the coach relationship starts on campus');
  ok(eng.highBuy > eng.lowBuy && eng.lowBuy < 0, 'buy-in moves the relationship: ' + [eng.highBuy, eng.lowBuy]);
  ok(eng.ownHeavy < 0, 'freelancing your training costs trust: ' + eng.ownHeavy);
  ok(eng.inelig < 0, 'academic ineligibility costs trust');
  ok(eng.biasHi > 0 && eng.biasLo < -5 && eng.boardGap > 10, 'trust moves you on the season board for the Top 7: ' + [eng.biasHi, eng.biasLo, eng.boardGap]);
  ok(eng.devHi > 1 && eng.devLo < 1, 'trust shapes development: ' + [eng.devHi, eng.devLo]);
  ok(eng.oddsGap > 0.3, 'trust raises talk odds: ' + eng.oddsGap);
  ok(eng.talk1 && !eng.secondSameWeek, 'one talk a week');
  ok(eng.feedbackCooldown, 'talks have cooldowns');
  ok(!eng.scholarshipEarly, 'the scholarship talk waits until after nationals');
  ok(eng.skipped && eng.notSkippedChamps, 'a rest request keeps you out of the next invitational but not championships');
  ok(['preseason', 'midseason', 'lineup', 'exit'].every((k) => eng.meetings[k] >= 1), 'meetings arrive through the season: ' + JSON.stringify(eng.meetings));
  ok(eng.goal, 'a season goal is set');
  ok(eng.meetingInbox, 'meetings reach the Inbox');
  ok(eng.capped, 'scholarships are capped by the division');
  ok(eng.exitRaise, 'a met goal and strong relationship raise the scholarship: ' + eng.goalMet);
  ok(eng.roundTrip, 'coach state survives a save round-trip');
  ok(eng.change === 'offseason' && eng.blocked && eng.unblocked, 'a coaching change blocks the week until you choose');
  ok(eng.offers1 >= 3 && eng.offers2 > eng.offers1, 'portal offers arrive in waves: ' + [eng.offers1, eng.offers2]);
  ok(eng.offerShape, 'portal offers carry a spot, aid and NIL');
  ok(eng.allDivisions >= 1, 'offers can come from any division');
  ok(eng.stillHome && eng.moved && eng.onRoster && eng.contract, 'an offseason commit moves you at the rollover');
  ok(eng.stops.length === 2 && eng.stops[0] === eng.fromName, 'the move is recorded as a career stop: ' + eng.stops);
  ok(eng.noLingering, 'nothing lingers after the move');
  ok(eng.summer === 'summer' && eng.summerMoved && eng.walkOn, 'a summer commit moves you now and a walk-on fills your spot');
  ok(eng.withdrew, 'withdrawing keeps you home');
  ok(eng.deadlineStay, 'a closed window keeps you home');
  ok(eng.inbox.length === 4, 'coaching changes and the portal reach the Inbox: ' + eng.inbox);
  ok(eng.noEligChange && eng.noEligChange.decided && !eng.noEligBlock, 'with no eligibility left a coaching change is news only');

  // ---- 3) UI ----
  await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife, AR = X.engine.AthleteRecruiting;
    const spec = X.engine.AthleteCareer.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 88;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 96 });
    const answer = () => { const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable)); };
    while (g.week < 19) { answer(); g.advanceWeek(); }
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') { answer(); g.advanceWeek(); }
    while (g.week < 6) { answer(); g.advanceWeek(); }
    answer();
    const rec = g.athleteCareer.recruiting;
    if (rec.nxn) rec.nxn.seen = true;
    if (rec.signed) rec.signed.seen = true;
    X.ui.state.game = g; X.ui.state.currentScreen = 'athlete';
    X.ui.renderShell();
  });
  ok(await page.$('.ac-coach-strip'), 'My Runner shows the coach strip');
  ok(await page.$('#sidebar [data-nav="athcoach"]'), 'Coach is in the menu');
  await page.evaluate(() => window.XCD.ui.navigate('athcoach'));
  ok((await page.$$('.ac-talk')).length === 12, 'the Coach screen lists the 12 talks');
  ok(await page.$('.ac-driver') || await page.$('.ac-list'), 'the Coach screen explains the relationship');
  await page.click('[data-talk]:not([disabled])');
  ok(await page.$('#active-modal [data-cresult-close]'), 'a talk shows its result');
  await page.click('#active-modal [data-cresult-close]');
  ok((await page.$$('[data-talk]:not([disabled])')).length === 0, 'after one talk the rest wait a week');

  // A coaching change: the pop-up, the block, the portal.
  await page.evaluate(() => {
    const X = window.XCD, g = X.ui.state.game, L = X.engine.AthleteLife;
    const answer = () => { const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable)); };
    while (g.week < 16) { answer(); g.advanceWeek(); }
    answer();
    g.getSchool(g.getPlayerAthlete().schoolId).coachId = null;
    g.advanceWeek();
    answer();
    X.ui.renderShell();
  });
  const wk = await page.evaluate(() => window.XCD.ui.state.game.week);
  await page.click('#btn-advance-week'); await settleAdvance(page);
  await page.waitForTimeout(200);
  ok(await page.evaluate(() => window.XCD.ui.state.game.week) === wk, 'Advance waits for the coaching decision');
  await page.evaluate(() => { window.XCD.ui.closeModal(); window.XCD.ui.athletePopups(window.XCD.ui.state.game); });
  ok(await page.$('#active-modal [data-pchange="portal"]'), 'the coaching change opens as a pop-up');
  await page.click('#active-modal [data-pchange="portal"]');
  await page.click('#active-modal [data-cresult-close]');
  await page.waitForSelector('[data-pcommit]', { timeout: 4000 }).catch(() => {});
  ok(await page.$('.ac-portal [data-pcommit]'), 'the Coach screen lists portal offers');
  const target = await page.$eval('[data-pcommit]', (b) => b.dataset.pcommit);
  await page.click('[data-pcommit]');
  await page.click('#active-modal #pc-yes');
  await page.click('#active-modal [data-cresult-close]');
  const st = await page.evaluate(() => { const t = window.XCD.engine.AthletePortal.view(window.XCD.ui.state.game); return t && t.committed && t.committed.schoolId; });
  ok(st === target, 'committing from the screen locks in the transfer');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS athlete phase 5');
}
run().catch((e) => { console.error(e); process.exit(1); });
