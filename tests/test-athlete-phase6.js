// Athlete Career, Phase 6: dynasty points and the transfer portal.
// Verifies:
//   - What points buy: physical ratings (Lactate Threshold included,
//     Durability = Injury Resistance, Strength = Hill Adaptation) and mental
//     ratings (Composure = Mental Toughness)
//   - Earning: honors, regular-season wins and podiums, racing the
//     championship in the Top 7, the Dean's List, a season goal met and
//     overall milestones each pay once, and reach the Inbox
//   - Spending: the price climbs with the rating; potential is the ceiling
//     (per rating, and for your overall); no points, no purchase; spent
//     ratings move your overall
//   - Saving: unspent points show as coach points for later
//   - The portal on your own: closed during the season and in your first
//     summer; open after nationals, and in the summer only for a runner the coach cut; once per cycle; not
//     while ineligible or out of eligibility; entering costs trust and team
//     bond; offers from any division come with a fit score; withdrawing can
//     cost aid; a commit moves you
//   - Save round-trip; the Dynasty Points screen, the My Runner strip and
//     the portal entry on the Coach screen
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(600000);
  await pinRandom(page, 66);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) Content ----
  const content = await page.evaluate(() => {
    const AC = window.XCD.data.ATHLETE_CAREER;
    const by = (k) => AC.POINT_RATINGS.find((r) => r.key === k) || {};
    return {
      physical: AC.POINT_RATINGS.filter((r) => r.group === 'physical').map((r) => r.key),
      mental: AC.POINT_RATINGS.filter((r) => r.group === 'mental').map((r) => r.key),
      labels: [by('injuryResistance').label, by('hillAdaptation').label, by('mentalToughness').label],
      honors: Object.keys(AC.POINTS.ACCOLADES).length,
      costs: [55, 65, 75, 82, 87, 95].map((v) => window.XCD.engine.AthletePoints.costOf(v))
    };
  });
  ok(['vo2Max', 'lactateThreshold', 'runningEconomy', 'stamina', 'speed', 'injuryResistance', 'hillAdaptation'].every((k) => content.physical.includes(k)), 'points buy every physical rating: ' + content.physical);
  ok(['mentalToughness', 'raceIQ', 'consistency', 'confidence'].every((k) => content.mental.includes(k)), 'points buy mental ratings: ' + content.mental);
  ok(content.labels.join() === 'Durability,Strength,Composure', 'folded ratings keep their names: ' + content.labels);
  ok(content.honors >= 12, 'honors pay points');
  ok(content.costs.join() === '1,2,3,4,6,8', 'the price climbs with the rating: ' + content.costs);

  // ---- 2) Engine ----
  const eng = await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife, C = X.engine.AthleteCoach, P = X.engine.AthletePortal, AW = X.engine.AthleteWeek, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer, PT = X.engine.AthletePoints, CAL = X.data.CALENDAR;
    const out = {};
    const spec = AC.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 85;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 97 });
    const answer = () => { const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable)); };
    const settle = () => {
      answer();
      const ch = C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay');
      const pv = P.view(g); if (pv && pv.open && AC.blockingDecision(g)) P.withdraw(g);
    };
    while (g.week < 19) { settle(); g.advanceWeek(); }
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') { settle(); g.advanceWeek(); }
    const a = g.getPlayerAthlete();
    const s = PT.state(g);

    // Earning, each once.
    const b0 = s.balance;
    a.accolades.push({ year: g.year, division: 'DI', type: 'allAmerican', label: 'First Team All-American' });
    a.raceLog.unshift({ y: g.year, w: 5, m: 'Test Invitational', p: 1, t: 1500, d: '8k' });
    a.raceLog.unshift({ y: g.year, w: 6, m: 'Test Classic', p: 3, t: 1510, d: '8k' });
    a.raceLog.unshift({ y: g.year, w: CAL.CONFERENCE_WEEK, m: 'Test Conference', p: 12, t: 1520, d: '8k' });
    // Only the injected term counts (a real one may already be on file).
    AW.state(g).academics.history = AW.state(g).academics.history.filter((h) => h.level !== 'college');
    AW.state(g).academics.history.push({ y: g.year, term: 'fall', level: 'college', gpa: 3.8, credits: 15 });
    C.state(g).goalLog.push({ year: g.year - 1, key: 'develop', label: 'Develop', met: true });
    const inbox0 = new Set(g.inbox.map((i) => i.id));
    const log0 = s.log.length;
    PT.processWeek(g);
    // A rating milestone the runner happened to reach on their own isn't
    // one of the injected honors.
    const own = s.log.slice(0, s.log.length - log0).filter((r) => /^Reached \d+ overall/.test(r.label)).reduce((t, r) => t + r.pts, 0);
    out.earned = s.balance - b0 - own;
    out.expected = 4 + 2 + 1 + 1 + 1 + 2;
    PT.processWeek(g);
    out.again = s.balance - b0 - own;
    out.inbox = g.inbox.filter((i) => !inbox0.has(i.id)).some((i) => i.eventType === 'athlete:points');
    out.logLabels = s.log.slice(0, 6).map((r) => r.label);

    // Spending.
    s.balance = 100;
    a.vo2Max = 64; a.recalculateOverall();
    const ovr0 = a.currentOverall;
    const r1 = PT.buy(g, 'vo2Max');
    out.buy = [r1.ok, r1.cost, a.vo2Max, s.balance];
    for (let i = 0; i < 6; i++) PT.buy(g, 'vo2Max');
    out.ovrUp = a.currentOverall > ovr0;
    out.escalates = PT.costOf(a.vo2Max) > r1.cost;
    // Per-rating ceiling.
    a.potential = 70; a.raceIQ = 82;
    out.mentalCap = PT.canBuy(g, 'raceIQ');
    // Overall ceiling.
    a.potential = a.currentOverall;
    out.ovrCap = PT.canBuy(g, 'vo2Max');
    out.strengthOk = PT.canBuy(g, 'hillAdaptation').ok; // not part of the overall
    a.potential = 85;
    s.balance = 0;
    out.broke = PT.canBuy(g, 'leadership');
    s.balance = 9;
    out.coachValue = PT.summary(g).coachValue;

    // The portal on your own. Week 1 is roster week: closed unless you're cut.
    out.weekOne = g.week === 1 ? P.canEnter(g) : { ok: false, closed: true };
    while (g.week < 2) { settle(); g.advanceWeek(); }
    settle();
    out.firstSummer = P.canEnter(g);
    while (g.week !== 8) { settle(); g.advanceWeek(); }
    out.inSeason = P.canEnter(g);
    while (g.week !== 17) { settle(); g.advanceWeek(); }
    settle();
    AW.state(g).academics.ineligible = { reason: 'test', until: 0, since: { y: g.year, w: g.week } };
    out.inelig = P.canEnter(g);
    AW.state(g).academics.ineligible = null;
    const el = a.eligibilityRemaining; a.eligibilityRemaining = 1;
    out.noElig = P.canEnter(g);
    a.eligibilityRemaining = el;
    out.open = P.canEnter(g);
    const rel0 = a.coachRelationship, bond0 = AW.state(g).bond;
    const e = P.enter(g);
    out.enter = e.ok && e.offers >= 3;
    // The coach you are leaving calls no meetings (no end-of-season one).
    const met0 = C.state(g).met.exit; C.state(g).met.exit = null;
    out.noMeetingLeaving = g.week === CAL.AWARDS_WEEK + 1 && C.dueMeeting(g, new X.core.SeededRNG(5)) === null;
    C.state(g).met.exit = met0;
    out.relDrop = rel0 - a.coachRelationship;
    out.bondDrop = bond0 - AW.state(g).bond;
    const v = P.view(g);
    out.voluntary = v.voluntary && v.reason === 'Your decision';
    out.fit = v.offers.every((o) => typeof o.fit === 'number' && o.fit >= 0 && o.fit <= 100);
    out.twice = P.canEnter(g);
    const pct0 = C.scholarshipPct(g);
    P.withdraw(g);
    out.withdrew = !P.view(g) && a.schoolId === g.athleteCareer.schoolId;
    out.aidNotUp = C.scholarshipPct(g) <= pct0;
    out.sameCycle = P.canEnter(g);
    // The summer after is the same offseason; the one after that is new.
    while (g.week !== 2) { settle(); g.advanceWeek(); }
    settle();
    out.sameSummer = P.canEnter(g);
    g.advanceWeek();
    while (g.week !== 1) { settle(); g.advanceWeek(); }
    settle();
    out.weekOneLater = P.canEnter(g);
    g.advanceWeek();
    settle();
    // The summer window is only for a runner the coach cut.
    out.summerUncut = P.canEnter(g);
    C.state(g).cutYear = g.year - 1;
    out.summer = P.canEnter(g);
    const from = a.schoolId;
    const e2 = P.enter(g);
    const pick = P.view(g).offers[0];
    const c = P.commit(g, pick.schoolId);
    out.summerMove = e2.ok && c.ok && c.now && a.schoolId === pick.schoolId && a.schoolId !== from;
    out.justArrived = P.canEnter(g);
    // Once you transfer away, the old program is off the board for good.
    const cands = P._candidates(g, a, true, new X.core.SeededRNG(7));
    out.noGoingBack = P._leftSchoolIds(g, a).has(from) && !cands.some((x) => x.school.id === from) && cands.length > 0;
    out.transfers = g.athleteCareer.transfers.map((t) => `${t.outcome}${t.voluntary ? '*' : ''}`);

    // Round-trip.
    const g2 = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    out.roundTrip = JSON.stringify(g2.athleteCareer.points) === JSON.stringify(g.athleteCareer.points) && JSON.stringify(g2.athleteCareer.portalCycles) === JSON.stringify(g.athleteCareer.portalCycles);
    return out;
  });
  ok(eng.earned === eng.expected, 'honors, wins, podiums, the Top 7, the Dean\'s List and goals pay points: ' + eng.earned + ' vs ' + eng.expected + ' ' + JSON.stringify(eng.logLabels));
  ok(eng.again === eng.earned, 'each accomplishment pays once');
  ok(eng.inbox, 'points reach the Inbox');
  ok(eng.buy[0] && eng.buy[1] === 2 && eng.buy[2] === 65, 'buying raises a rating and costs points: ' + eng.buy);
  ok(eng.ovrUp, 'bought physical ratings move your overall');
  ok(eng.escalates, 'the next point costs more as the rating climbs');
  ok(!eng.mentalCap.ok && /ceiling/i.test(eng.mentalCap.reason), 'potential sets each rating\'s ceiling: ' + JSON.stringify(eng.mentalCap));
  ok(!eng.ovrCap.ok && /potential/i.test(eng.ovrCap.reason), 'points cannot lift your overall above your potential: ' + JSON.stringify(eng.ovrCap));
  ok(eng.strengthOk, 'Strength (hills) can still be bought at your overall ceiling');
  ok(!eng.broke.ok, 'no points, no purchase');
  ok(eng.coachValue === 9, 'saved points show as coach points');
  ok(!eng.firstSummer.ok && /season first/.test(eng.firstSummer.reason), 'no portal in your first summer: ' + JSON.stringify(eng.firstSummer));
  ok(!eng.inSeason.ok, 'no portal during the season');
  ok(!eng.weekOne.ok && eng.weekOne.closed && !eng.weekOneLater.ok && eng.weekOneLater.closed, 'the portal is closed in Week 1 (roster week): ' + JSON.stringify([eng.weekOne, eng.weekOneLater]));
  ok(!eng.inelig.ok && !eng.noElig.ok, 'no portal while ineligible or without eligibility to use');
  ok(eng.open.ok && eng.open.window === 'offseason' && eng.open.consequences.length >= 3, 'the portal opens after nationals and spells out the cost');
  ok(eng.enter && eng.voluntary, 'you can enter on your own and get offers');
  ok(eng.noMeetingLeaving, 'the coach you are leaving calls no end-of-season meeting');
  ok(eng.relDrop >= 10 && eng.bondDrop > 0, 'entering costs trust and team bond: ' + [eng.relDrop, eng.bondDrop]);
  ok(eng.fit, 'offers show how well each program fits what you want');
  ok(!eng.twice.ok && !eng.sameCycle.ok && !eng.sameSummer.ok, 'once per offseason (the summer after counts as the same one)');
  ok(eng.withdrew && eng.aidNotUp, 'withdrawing sends you back (aid can only go down)');
  ok(!eng.summerUncut.ok && /cut/.test(eng.summerUncut.reason), 'the summer window is closed to a runner who was not cut: ' + JSON.stringify(eng.summerUncut));
  ok(eng.summer.ok && eng.summer.window === 'summer' && eng.summerMove, 'a runner cut last season can enter in the summer; a commit moves you now');
  ok(!eng.justArrived.ok, 'a new transfer cannot re-enter right away');
  ok(eng.noGoingBack, 'a program you transferred away from never offers you again');
  ok(eng.transfers.join() === 'withdrew*,transferred', 'the transfer ledger records each trip: ' + eng.transfers);
  ok(eng.roundTrip, 'points and portal state survive a save round-trip');

  // ---- 3) UI ----
  await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife, AR = X.engine.AthleteRecruiting, C = X.engine.AthleteCoach;
    const spec = X.engine.AthleteCareer.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 88;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 98 });
    const answer = () => { const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable)); const ch = C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay'); };
    while (g.week < 19) { answer(); g.advanceWeek(); }
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') { answer(); g.advanceWeek(); }
    while (g.week < 17) { answer(); g.advanceWeek(); }
    answer();
    X.engine.AthletePoints.state(g).balance = 20;
    const rec = g.athleteCareer.recruiting;
    if (rec.nxn) rec.nxn.seen = true;
    if (rec.signed) rec.signed.seen = true;
    X.ui.state.game = g; X.ui.state.currentScreen = 'athlete';
    X.ui.renderShell();
  });
  ok(await page.$('.ac-points-strip'), 'My Runner shows dynasty points');
  ok(await page.$('#sidebar [data-nav="athpoints"]'), 'Dynasty Points is in the menu');
  await page.evaluate(() => window.XCD.ui.navigate('athpoints'));
  ok((await page.$$('.ac-pt-row')).length === 13, 'the screen lists every rating you can buy');
  ok(await page.$('.ac-pt-guide'), 'the screen explains how to earn points');
  const key = await page.$eval('[data-ptbuy]:not([disabled])', (b) => b.dataset.ptbuy);
  const before = await page.evaluate((k) => window.XCD.ui.state.game.getPlayerAthlete()[k], key);
  await page.click(`[data-ptbuy="${key}"]`);
  const after = await page.evaluate((k) => ({ v: window.XCD.ui.state.game.getPlayerAthlete()[k], bal: window.XCD.engine.AthletePoints.state(window.XCD.ui.state.game).balance }), key);
  ok(after.v === before + 1 && after.bal < 20, 'buying from the screen raises the rating: ' + JSON.stringify([before, after]));
  await page.evaluate(() => window.XCD.ui.navigate('athcoach'));
  ok(await page.$('[data-penter]'), 'the Coach screen offers the portal after nationals');
  const entryRoom = await page.evaluate(() => {
    const c = document.querySelector('[data-penter]').closest('.card');
    const top = c.closest('.ac-coach-top');
    const next = top && top.nextElementSibling;
    const text = c.querySelector('.ac-pe-text');
    return { gap: next ? Math.round(next.getBoundingClientRect().top - c.getBoundingClientRect().bottom) : null, inner: text ? Math.round(document.querySelector('[data-penter]').getBoundingClientRect().top - text.getBoundingClientRect().bottom) : null };
  });
  ok(entryRoom.gap >= 24 && entryRoom.inner >= 24, 'the "Enter the transfer portal" card has room inside and below: ' + JSON.stringify(entryRoom));
  await page.click('[data-penter]');
  await page.click('#active-modal #pe-yes');
  await page.click('#active-modal [data-cresult-close]');
  // On good terms the coach may make a last-ditch offer: keep shopping.
  await page.waitForTimeout(200);
  if (await page.$('#active-modal [data-ld="go"]')) {
    await page.click('#active-modal [data-ld="go"]');
    await page.click('#active-modal [data-cresult-close]');
  }
  await page.waitForSelector('[data-pdiv]', { timeout: 4000 }).catch(() => {});
  ok(await page.$('[data-pdiv="all"]') && await page.$('.ac-portal [data-pcommit]'), 'portal offers list with a division filter');
  // Room around the portal: a clear gap before the coach tiles below it,
  // and "Withdraw" in its own footer under the offers.
  const room = await page.evaluate(() => {
    const p = document.querySelector('.ac-portal');
    const top = p && p.closest('.ac-coach-top');
    const next = top && top.nextElementSibling;
    const foot = p && p.querySelector('.ac-po-foot');
    const grid = p && p.querySelector('.ac-po-grid');
    return { gap: top && next ? Math.round(next.getBoundingClientRect().top - p.getBoundingClientRect().bottom) : null, foot: foot && grid ? Math.round(foot.getBoundingClientRect().top - grid.getBoundingClientRect().bottom) : null };
  });
  ok(room.gap >= 20 && room.foot >= 16, 'the portal has room: a gap before the tiles and a footer for Withdraw: ' + JSON.stringify(room));
  const divs = await page.$$eval('[data-pdiv]', (bs) => bs.map((b) => b.dataset.pdiv));
  if (divs.length > 1) {
    await page.click(`[data-pdiv="${divs[1]}"]`);
    const shown = await page.$$eval('.ac-po-card', (rs) => rs.length);
    const want = await page.evaluate((d) => window.XCD.engine.AthletePortal.view(window.XCD.ui.state.game).offers.filter((o) => o.division === d).length, divs[1]);
    ok(shown === want, 'the division filter narrows the offers: ' + [shown, want]);
  }

  // The last-ditch offer: on good terms the coach may try to keep you; on
  // poor terms never. Taking it pulls you out with no penalty for coming
  // back, and no old-coach meeting waits while you are in the portal.
  const ld = await page.evaluate(() => {
    const X = window.XCD, g = X.ui.state.game, C = X.engine.AthleteCoach, P = X.engine.AthletePortal, AW = X.engine.AthleteWeek, L = X.engine.AthleteLife;
    const a = g.getPlayerAthlete();
    const base = g.seed;
    const reset = () => { g.athleteCareer.transfer = null; g.athleteCareer.portalCycles = []; C.state(g).notices = []; };
    const tries = (r, bond) => { let n = 0; for (let i = 0; i < 20; i++) { reset(); a.coachRelationship = r; AW.state(g).bond = bond; g.seed = base + i * 11; const e = P.enter(g); if (e.ok && e.lastDitch) n++; } reset(); g.seed = base; return n; };
    const out = { good: tries(88, 78), poor: tries(48, 50) };
    for (let i = 0; i < 30; i++) {
      reset(); a.coachRelationship = 90; AW.state(g).bond = 80; g.seed = base + i * 13;
      L._present(g, 'coach', 'exit', null, new X.core.SeededRNG(3), null);
      const e = P.enter(g);
      out.meetingDropped = !(L.state(g).pending && L.state(g).pending.kind === 'coach');
      if (!e.lastDitch) continue;
      const n = C.pendingNotice(g);
      const r = C.answerLastDitch(g, n.id, true);
      const t = (g.athleteCareer.transfers || []).slice(-1)[0];
      out.stayed = r.ok && !g.athleteCareer.transfer && t && t.outcome === 'stayed on a last-ditch offer' && !C.pendingNotice(g);
      break;
    }
    g.seed = base;
    return out;
  });
  ok(ld.good >= 4 && ld.poor === 0, 'a last-ditch offer comes only on good terms: ' + JSON.stringify(ld));
  ok(ld.stayed, 'taking the last-ditch offer pulls you out of the portal: ' + JSON.stringify(ld));
  ok(ld.meetingDropped, 'no old-coach meeting waits once you are in the portal');
  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS athlete phase 6');
}
run().catch((e) => { console.error(e); process.exit(1); });
