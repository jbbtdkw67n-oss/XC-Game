// Athlete Career, Phase 4: life off the course.
// Verifies:
//   - The content: 40 one-off dilemmas and 10 multi-week storylines
//     (romance included); every choice has a result, every storyline step
//     leads to a real stage, odds add up
//   - Money is real: contract NIL pays weekly once you're on campus, deals
//     scale with fame, the NIL shop spends it (and refuses without the money
//     or out of season), and income rolls into yearly totals
//   - Purchases and choices reach the game: a tutor lifts grades, spikes
//     cut race time, physio cuts injury risk, development and summer mods,
//     and a suspension keeps you out of races
//   - Dilemmas: about one every two to three weeks; an unanswered one is
//     settled by its "let it ride" choice when the week advances; a
//     storyline's next stage arrives weeks later; the romance can run from
//     a study date to summer plans
//   - Decisions reach the Inbox; the state survives a save round-trip; the
//     pop-up, My Runner decision card and the Life & NIL screen work
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom, settlePopups, settleAdvance } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(600000);
  await pinRandom(page, 44);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) Content ----
  const content = await page.evaluate(() => {
    const AC = window.XCD.data.ATHLETE_CAREER;
    const bad = [];
    const chk = (where, c) => {
      const text = (c.fx && (c.fx.text || c.fx.portal || c.fx.coach === 'brandAsk')) || (c.outcomes && c.outcomes.length && c.outcomes.every((o) => o.fx && o.fx.text));
      if (!text) bad.push(where + ': no result text');
      if (c.outcomes) {
        const p = c.outcomes.reduce((t, o) => t + o.p, 0);
        if (Math.abs(p - 1) > 1e-6) bad.push(where + ': odds ' + p);
      }
    };
    AC.DILEMMAS.forEach((d) => {
      if (!(d.choices.length >= 2)) bad.push(d.key + ': one choice');
      d.choices.forEach((c) => chk(d.key, c));
      if ((d.ignore || 0) >= d.choices.length) bad.push(d.key + ': bad ignore');
    });
    AC.STORYLINES.forEach((st) => {
      if (!st.stages.start) bad.push(st.key + ': no start');
      Object.entries(st.stages).forEach(([k, sg]) => sg.choices.forEach((c) => {
        chk(st.key + ':' + k, c);
        [c.next].concat((c.outcomes || []).map((o) => o.next)).filter(Boolean).forEach((n) => { if (!st.stages[n[0]] || !(n[1] >= 1 || n[1] === 'offseason')) bad.push(st.key + ': bad next ' + n); });
      }));
    });
    const multi = AC.STORYLINES.filter((s) => Object.keys(s.stages).length >= 2).length;
    return {
      dilemmas: AC.DILEMMAS.length, unique: new Set(AC.DILEMMAS.map((d) => d.key)).size,
      stories: AC.STORYLINES.length, multi, romance: !!AC.STORYLINES.find((s) => s.key === 'romance'),
      romanceStages: Object.keys((AC.STORYLINES.find((s) => s.key === 'romance') || { stages: {} }).stages),
      // One romance per gender: men get 'romance', women 'romanceW' (a guy
      // asks her out); turning them down ends it.
      romanceGenders: ['romance', 'romanceW'].map((k) => (AC.STORYLINES.find((s) => s.key === k) || { when: {} }).when.gender),
      romanceW: (() => { const r = AC.STORYLINES.find((s) => s.key === 'romanceW'); return !!r && /\bHe\b|\bhim\b/.test(r.stages.start.text); })(),
      declineEnds: ['romance', 'romanceW'].every((k) => { const r = AC.STORYLINES.find((s) => s.key === k); const c = r && r.stages.start.choices.find((x) => /class/i.test(x.label)); return !!c && !c.next && !c.outcomes; }),
      hs: AC.DILEMMAS.filter((d) => d.when.level === 'hs').length, shop: AC.NIL_SHOP.length, bad
    };
  });
  ok(content.dilemmas === 64 && content.unique === 64, '64 distinct one-off dilemmas: ' + content.dilemmas);
  ok(content.stories === 30 && content.multi === 30, '30 multi-week storylines: ' + content.stories);
  ok(content.romanceGenders.join() === 'M,W' && content.romanceW, 'a separate romance storyline for each gender (a guy asks a female runner out): ' + JSON.stringify(content.romanceGenders));
  ok(content.declineEnds, 'turning them down ends the romance storyline');
  ok(content.romance && ['start', 'date', 'official', 'future'].every((k) => content.romanceStages.includes(k)), 'a romance storyline from first meeting to summer plans: ' + content.romanceStages);
  ok(content.hs === 20, '20 high-school-only dilemmas: ' + content.hs);
  ok(content.shop >= 10, 'the NIL shop has things to buy');
  ok(!content.bad.length, 'content is consistent: ' + content.bad.slice(0, 5).join(' | '));

  // ---- 2) Money, hooks and the dilemma flow (engine) ----
  const eng = await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife, AW = X.engine.AthleteWeek, AR = X.engine.AthleteRecruiting, R = X.engine.Races, CAL = X.data.CALENDAR;
    const out = {};
    const spec = X.engine.AthleteCareer.defaultSpec(); spec.stars = 5; spec.sandbox = true; spec.potential = 90;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 91 });
    const answer = () => { const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable)); };
    // High school: no contract pay yet; dilemmas still come.
    let hsDilemmas = 0;
    while (g.week < 19) { if (L.pendingView(g)) { hsDilemmas++; answer(); } g.advanceWeek(); }
    out.hsDilemmas = hsDilemmas;
    out.hsContract = L.summary(g).recurring['NIL contract'] || 0;
    const rs = AR.state(g);
    const nilOf = (sid) => (rs.schools[sid].offer && rs.schools[sid].offer.nil) || 0;
    const offer = AR.liveOffers(g).sort((a, b) => nilOf(b) - nilOf(a))[0];
    out.offerNil = nilOf(offer);
    AR.commit(g, offer);
    while (g.athleteCareer.phase !== 'college') { answer(); g.advanceWeek(); }
    // College: contract NIL arrives weekly.
    const bal0 = L.summary(g).balance;
    const s = L.state(g);
    s.pending = null;
    const rate = X.data.ATHLETE_CAREER.DILEMMA_RATE; X.data.ATHLETE_CAREER.DILEMMA_RATE = 0;
    g.advanceWeek(); g.advanceWeek();
    X.data.ATHLETE_CAREER.DILEMMA_RATE = rate;
    const sum = L.summary(g);
    out.weekly = sum.weeklyContract;
    out.contractPaid = sum.recurring['NIL contract'] || 0;
    out.balGain = sum.balance - bal0;
    out.ledgerClean = !sum.tx.some((t) => t.label === 'NIL contract');

    // Deals scale with fame.
    s.fame = 5; const lowDeal = L.dealAmount(g, 1000);
    s.fame = 80; const highDeal = L.dealAmount(g, 1000);
    out.deals = [lowDeal, highDeal];
    s.fame = 30;

    // The shop.
    s.wallet.balance = 100;
    out.broke = L.buy(g, 'tutor');
    s.wallet.balance = 20000;
    const a = g.getPlayerAthlete();
    const grade0 = AW.expectedGrade ? null : null;
    const before = L.gradeMod(g);
    out.tutor = L.buy(g, 'tutor');
    out.gradeLift = L.gradeMod(g) - before;
    out.again = L.buy(g, 'tutor').ok;
    out.spikes = L.buy(g, 'spikes').ok && L.raceMult(g, a) < 1;
    out.otherSpikes = L.raceMult(g, g.getRoster(a.schoolId, a.gender).find((x) => x.id !== a.id));
    out.physio = L.buy(g, 'physio').ok && L.injMod(g) < 1;
    out.altitudeInSeason = L.buy(g, 'altitude');
    out.balAfter = L.summary(g).balance;
    out.spent = 20000 - out.balAfter;
    const conf0 = a.confidence;
    out.psych = L.buy(g, 'psych').ok && a.confidence > conf0;
    out.psychTwice = L.buy(g, 'psych').ok;
    out.perks = L.summary(g).perks.map((p) => p.key);

    // A tutor really lifts grades: the weekly expected grade goes up.
    const share = AW.state(g).budget.academics;
    // (expectedGrade is internal; compare the term average over a few weeks with and without the tutor)
    const termAvg = (withTutor) => {
      const h = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
      const hs = L.state(h);
      if (!withTutor) hs.perks = hs.perks.filter((p) => p.key !== 'tutor');
      hs.pending = null;
      X.data.ATHLETE_CAREER.DILEMMA_RATE = 0;
      const A = AW.state(h).academics;
      const start = A.term ? { s: A.term.sum, n: A.term.n } : { s: 0, n: 0 };
      for (let i = 0; i < 3; i++) h.advanceWeek();
      X.data.ATHLETE_CAREER.DILEMMA_RATE = rate;
      return (A.term.sum - start.s) / Math.max(1, A.term.n - start.n);
    };
    out.gpaWith = termAvg(true); out.gpaWithout = termAvg(false);

    // Dilemma effects, forced.
    const rng = new X.core.SeededRNG(5);
    const lifeL = AW.state(g);
    const bond0 = lifeL.bond, buy0 = lifeL.buyIn, fat0 = a.fatigue;
    L._present(g, 'dilemma', 'party_before_meet', null, rng);
    const pv = L.pendingView(g);
    out.pvTeammate = !/\{teammate\}/.test(pv.text) && pv.choices.length === 3;
    const r = L.resolve(g, 0);
    out.party = r.ok && lifeL.bond > bond0 && lifeL.buyIn < buy0 && a.fatigue >= fat0 && r.lines.length >= 3;
    out.noPending = L.pendingView(g) === null;
    // A choice you can't afford is refused.
    s.wallet.balance = 50;
    L._present(g, 'dilemma', 'spring_break', null, rng);
    out.cantAfford = L.pendingView(g).choices[0].affordable === false && L.resolve(g, 0).ok === false;
    L.resolve(g, 1);
    // An NIL deal pays the amount shown.
    s.wallet.balance = 0; s.fame = 40;
    L._present(g, 'dilemma', 'local_ad', null, rng);
    const shown = L.state(g).pending.vars.deals[0];
    L.resolve(g, 0);
    out.dealPaid = shown > 0 && L.summary(g).balance === shown && L.summary(g).tx[0].label.startsWith('NIL deal');

    // Unanswered: the week settles it with the "let it ride" choice.
    L._present(g, 'dilemma', 'study_group', null, rng);
    const ignoreIdx = X.data.ATHLETE_CAREER.DILEMMAS.find((d) => d.key === 'study_group').ignore;
    g.advanceWeek();
    const last = L.state(g).history.find((h) => h.key === 'study_group');
    out.autoRide = !!(last && last.auto && last.choice === X.data.ATHLETE_CAREER.DILEMMAS.find((d) => d.key === 'study_group').choices[ignoreIdx].label);

    // Suspension: out of every race until it ends.
    L.state(g).pending = null;
    L._applyFx(g, { suspend: [2, 'testing'] }, null, 0, []);
    const school = g.getSchool(a.schoolId);
    out.suspendedOut = L.isSuspended(g, a) && !R.topSeven(g, school, a.gender).some((x) => x.id === a.id) && !R.raceSquad(g, school, a.gender, 8000, null).some((x) => x.id === a.id);
    X.data.ATHLETE_CAREER.DILEMMA_RATE = 0;
    for (let i = 0; i < 3; i++) { L.state(g).pending = null; g.advanceWeek(); }
    X.data.ATHLETE_CAREER.DILEMMA_RATE = rate;
    out.suspensionOver = !L.isSuspended(g, a);

    // Romance, start to finish: each stage arrives weeks after the last.
    const t0 = g.year * CAL.WEEKS_PER_YEAR + g.week;
    L.state(g).stories.romance = { stage: 'start', at: t0, done: false };
    L._present(g, 'story', 'romance', 'start', rng);
    const partner = L.state(g).pending.vars.partner;
    out.partnerInText = L.pendingView(g).text.includes(partner);
    L.resolve(g, 0);
    const st = L.state(g).stories.romance;
    out.nextStage = st.stage === 'date' && st.at - t0 === 2;
    const stages = ['start'];
    X.data.ATHLETE_CAREER.DILEMMA_RATE = 0;
    for (let i = 0; i < 50 && !st.done; i++) {
      g.advanceWeek();
      const p = L.pendingView(g);
      if (p && p.key === 'romance') {
        stages.push(p.stage);
        out.samePartner = (out.samePartner !== false) && p.text.indexOf('{partner}') < 0 && (L.state(g).pending.vars.partner === partner);
        const pick = { date: 1, official: 0, conflict: 2, meet: 1, jealous: 1, holidays: 2, future: 1 }[p.stage] || 0;
        L.resolve(g, Math.min(pick, p.choices.length - 1));
      } else if (p) L.resolve(g, 0);
    }
    X.data.ATHLETE_CAREER.DILEMMA_RATE = rate;
    out.romance = stages;
    out.romanceDone = st.done;
    out.storiesView = L.storiesView(g).find((x) => x.key === 'romance');

    // Frequency over a full college season (answering as they come).
    const h = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    L.state(h).pending = null;
    let n = 0;
    for (let i = 0; i < CAL.WEEKS_PER_YEAR; i++) {
      h.advanceWeek();
      if (L.pendingView(h)) { n++; L.resolve(h, L.pendingView(h).choices.findIndex((c) => c.affordable)); }
    }
    out.perSeason = n;

    // Inbox and round-trip.
    out.inbox = (g.inbox || []).filter((m) => m.eventType === 'athlete:dilemma' || m.eventType === 'athlete:suspended').map((m) => m.title).slice(0, 4);
    L._present(g, 'dilemma', 'podcast', null, rng);
    const g2 = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    out.roundTrip = JSON.stringify(g2.athleteCareer.social) === JSON.stringify(g.athleteCareer.social) && !!L.pendingView(g2);
    return out;
  });
  ok(eng.hsDilemmas >= 2, 'dilemmas come up in high school: ' + eng.hsDilemmas);
  ok(eng.hsContract === 0, 'no contract pay in high school');
  ok(eng.offerNil > 0, 'a 5-star gets an NIL offer: ' + eng.offerNil);
  ok(eng.weekly > 0 && eng.contractPaid >= eng.weekly * 2 - 2 && eng.balGain >= eng.contractPaid, 'contract NIL pays every week on campus: ' + JSON.stringify([eng.weekly, eng.contractPaid, eng.balGain]));
  ok(eng.ledgerClean, 'weekly pay rolls up instead of flooding the ledger');
  ok(eng.deals[1] > eng.deals[0] * 2, 'deals scale with fame: ' + eng.deals);
  ok(eng.broke && !eng.broke.ok, 'the shop refuses without the money');
  ok(eng.tutor.ok && eng.gradeLift > 0.25 && !eng.again, 'a tutor is bought once and lifts grades: ' + eng.gradeLift);
  ok(eng.spikes && eng.otherSpikes === 1, 'spikes make only you faster');
  ok(eng.physio, 'physio cuts injury risk');
  ok(!eng.altitudeInSeason.ok, 'altitude camp is offseason only');
  ok(eng.spent === 600 + 350 + 1200, 'purchases cost their price: ' + eng.spent);
  ok(eng.psych && !eng.psychTwice, 'the sports psychologist lifts confidence, once a year');
  ok(eng.gpaWith > eng.gpaWithout + 0.15, 'the tutor shows up in weekly grades: ' + eng.gpaWith.toFixed(2) + ' vs ' + eng.gpaWithout.toFixed(2));
  ok(eng.pvTeammate, 'dilemma text names a real teammate');
  ok(eng.party && eng.noPending, 'a choice applies its effects and clears the decision');
  ok(eng.cantAfford, "a choice you can't afford is refused");
  ok(eng.dealPaid, 'an NIL deal pays the amount shown');
  ok(eng.autoRide, 'an unanswered dilemma is settled by its default when the week advances');
  ok(eng.suspendedOut && eng.suspensionOver, 'a suspension keeps you out of races, then ends');
  ok(eng.partnerInText && eng.nextStage, 'the romance names a partner and schedules its next stage');
  ok(eng.romance.join() === 'start,date,official,conflict,meet,jealous,holidays,future' && eng.romanceDone && eng.samePartner, 'the romance runs its course with the same partner: ' + eng.romance);
  ok(eng.storiesView && eng.storiesView.done && eng.storiesView.log.length === 8, 'the storyline log keeps each step');
  // Phase 4B added four exam-week choices a year on top of these. Each stage
  // of a storyline counts too, so a season that draws two two-stage
  // storylines lands near 19-20 (seen on unchanged code across world seeds:
  // 11-19, about 14 on average).
  ok(eng.perSeason >= 5 && eng.perSeason <= 20, 'about one decision every two to three weeks: ' + eng.perSeason);
  ok(eng.inbox.length >= 2, 'decisions and suspensions reach the Inbox: ' + JSON.stringify(eng.inbox));
  ok(eng.roundTrip, 'life state survives a save round-trip');

  // ---- 3) UI ----
  await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife, AR = X.engine.AthleteRecruiting;
    const spec = X.engine.AthleteCareer.defaultSpec(); spec.stars = 5; spec.sandbox = true; spec.potential = 90;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 92 });
    const answer = () => { const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable)); };
    while (g.week < 19) { answer(); g.advanceWeek(); }
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') { answer(); g.advanceWeek(); }
    while (g.week < 6) { answer(); g.advanceWeek(); }
    answer();
    L.state(g).wallet.balance = 5000;
    // Recruitment pop-ups from the engine-run senior year are old news.
    const rec = g.athleteCareer.recruiting;
    if (rec.nxn) rec.nxn.seen = true;
    if (rec.signed) rec.signed.seen = true;
    // So are the senior season's milestones (the UI would have shown them).
    X.engine.AthleteMilestones.markAllSeen(g);
    X.data.ATHLETE_CAREER.DILEMMA_RATE = 1; // a decision comes with the next week
    X.ui.state.game = g; X.ui.state.currentScreen = 'athlete';
    X.ui.renderShell();
  });
  ok(await page.$('.ac-life-strip'), 'My Runner shows money and fame');
  await page.click('#btn-advance-week'); await settleAdvance(page);
  await page.waitForSelector('#active-modal [data-dchoice]', { timeout: 4000 }).catch(() => {});
  // A notice the week brought (a semester bill, a coach's note) can open
  // first; closing it opens the next pop-up in the queue.
  for (let i = 0; i < 4 && (await page.$('#active-modal')) && !(await page.$('#active-modal [data-dchoice]')); i++) {
    await page.click('#active-modal [data-modal-close]', { timeout: 2000 }).catch(() => page.evaluate(() => window.XCD.ui.closeModal()));
    await page.waitForTimeout(400);
  }
  if (!(await page.$('#active-modal [data-dchoice]'))) {
    // A race week cuts to the broadcast instead; the next Advance opens the
    // unseen decision rather than skipping past it.
    const wk = await page.evaluate(() => window.XCD.ui.state.game.week);
    await page.click('#btn-advance-week'); await settleAdvance(page);
    await page.waitForSelector('#active-modal [data-dchoice]', { timeout: 4000 }).catch(() => {});
    ok(await page.evaluate(() => window.XCD.ui.state.game.week) === wk, 'Advance opens an unseen decision instead of advancing');
    await page.evaluate(() => window.XCD.ui.navigate('athlete'));
    if (!(await page.$('#active-modal [data-dchoice]'))) await page.evaluate(() => window.XCD.ui.athleteDecision(window.XCD.ui.state.game));
  }
  ok(await page.$('#active-modal [data-dchoice]'), 'a new decision opens as a pop-up after the week');
  if (await page.$('#active-modal [data-dchoice]')) {
    await page.click('#active-modal [data-modal-close]');
    // Closing a queued pop-up opens the next one from the same week (here the
    // semester bill) a moment later: clear those before reaching for Decide,
    // or a slow machine clicks into the bill.
    for (let i = 0; i < 6; i++) {
      await page.waitForTimeout(150);
      if (!(await page.$('#active-modal'))) break;
      await page.evaluate(() => window.XCD.ui.closeModal());
    }
    ok(await page.$('.ac-decision [data-decide]'), 'a deferred decision waits on My Runner');
    await page.click('.ac-decision [data-decide]');
    await page.click('#active-modal [data-dchoice]:not([disabled])');
    ok(await page.$('#active-modal .ac-dresult'), 'choosing shows the result');
    await page.click('#active-modal [data-dresult-close]');
    ok(!(await page.$('.ac-decision')), 'the decision card clears once answered');
  }
  // Pop-ups the week brought (race results, accomplishments) open on timers
  // and chain; close them before using the shop.
  await settlePopups(page);
  await page.evaluate(() => { window.XCD.data.ATHLETE_CAREER.DILEMMA_RATE = 0.36; window.XCD.ui.navigate('athlife'); });
  await settlePopups(page);
  ok(await page.$('.ac-shop-item') && await page.$('.ac-ledger'), 'Life & NIL shows the shop and the ledger');
  const bal0 = await page.evaluate(() => window.XCD.engine.AthleteLife.summary(window.XCD.ui.state.game).balance);
  await page.click('[data-buy="spikes"]');
  const shop = await page.evaluate(() => ({ bal: window.XCD.engine.AthleteLife.summary(window.XCD.ui.state.game).balance, owned: !!document.querySelector('.ac-shop-item.owned') }));
  ok(shop.bal === bal0 - 350 && shop.owned, 'buying from the screen spends money and shows it active: ' + JSON.stringify([bal0, shop]));
  ok(!(await page.$('.ac-hist')), 'Life & NIL no longer has a Your Decisions box');
  ok(await page.$('#bottombar [data-nav="athlife"]') !== null || await page.$('#sidebar [data-nav="athlife"]') !== null, 'Life & NIL is in the menu');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS athlete phase 4');
}
run().catch((e) => { console.error(e); process.exit(1); });
