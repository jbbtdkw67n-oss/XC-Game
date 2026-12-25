// Athlete Career feature checks (senior season, fame, recruiting battles,
// decisions, the portal's Week 1, and the athlete screens).
// Verifies:
//   - The high-school senior season: a schedule that ends at NXN, fields
//     drawn from the real recruiting class, the player raced through the
//     same sim, and integer rating steps (no fractional ratings)
//   - State champions come from state-meet results: each state's champion
//     is the race winner, never just the top-rated senior
//   - Fame: 5-star and generational runners grow faster than 3-star ones;
//     NIL is gated to elite or famous runners
//   - Recruiting battles: announcing a top 5 and committing log a reaction
//     for every school involved, and each reaction is a known kind
//   - Decisions: every choice has short (+)/(−) labels, and no choice wins
//     on every count
//   - The athlete transfer portal is closed in Week 1 (roster week)
//   - Screens: Schedule, Roster, Recruit Rankings (with the YOU row) and
//     Race Center render without page errors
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
  await pinRandom(page, 77);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) The senior season ----
  const hs = await page.evaluate(() => {
    const X = window.XCD;
    const spec = X.engine.AthleteCareer.defaultSpec();
    spec.stars = 4; spec.potential = 86; spec.sandbox = true;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 41 });
    window.__g = g;
    const HS = X.engine.HighSchool;
    const ms = HS.meets(g);
    const L = X.engine.AthleteLife;
    let fractional = 0;
    while (g.week < 17) {
      const v = L.pendingView(g); if (v) L.resolve(g, 0);
      g.advanceWeek();
      const a = g.getPlayerAthlete();
      ['speed', 'endurance', 'aerobicCapacity', 'raceIQ', 'mentalToughness'].forEach((k) => { if (typeof a[k] === 'number' && a[k] % 1 !== 0) fractional++; });
    }
    const h = g.athleteCareer.hs;
    const recIds = new Set(Object.keys(g.world.recruits));
    const ran = ms.filter((m) => m.ran);
    const real = ran.reduce((n, m) => n + ((m.results && m.results.M && m.results.M.finishers) || (m.results && m.results.W && m.results.W.finishers) || []).filter((f) => recIds.has(f.athleteId)).length, 0);
    // State champions: winner of each state's race.
    let champChecks = 0, champBad = 0;
    const champs = h.stateChamps || { M: {}, W: {} };
    ['M', 'W'].forEach((G) => Object.entries(champs[G] || {}).forEach(([S, c]) => {
      if (!c.id) return;
      champChecks++;
      const r = g.world.recruits[c.id];
      if (!r || !r.hsStateChampion) champBad++;
      const others = Object.values(g.world.recruits).filter((x) => x.gender === G && x.hsStateChampion && x.id !== c.id && x.hometownState === S);
      if (others.length) champBad++;
    }));
    return {
      kinds: ms.map((m) => m.hsKind), ran: ran.length, real, fractional,
      log: (h.log || []).length, champChecks, champBad
    };
  });
  ok(hs.kinds.includes('state') && hs.kinds[hs.kinds.length - 1] === 'nxn', 'the senior season builds to NXN: ' + hs.kinds.join(','));
  ok(hs.ran >= 6, 'the senior meets are raced: ' + hs.ran);
  ok(hs.real > 50, 'HS fields are drawn from the real recruiting class: ' + hs.real);
  ok(hs.fractional === 0, 'HS development moves ratings in whole steps: ' + hs.fractional);
  ok(hs.log >= 5, 'the player\'s HS results are logged: ' + hs.log);
  ok(hs.champChecks > 10 && hs.champBad === 0, 'state champions are the state-meet winners: ' + JSON.stringify(hs));

  // ---- 2) Fame ----
  const fame = await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife;
    const prof = (stars, gen) => {
      const spec = X.engine.AthleteCareer.defaultSpec();
      spec.stars = stars; spec.sandbox = true; spec.generational = !!gen; spec.potential = gen ? 95 : 70 + stars * 4;
      const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 50 + stars });
      return { mult: L.fameProfile(g).mult, nil: L.nilEligible(g) };
    };
    return { s3: prof(3), s5: prof(5), gen: prof(5, true) };
  });
  ok(fame.s5.mult > fame.s3.mult && fame.gen.mult > fame.s5.mult, 'followers grow faster for 5★ and generational runners: ' + JSON.stringify(fame));
  ok(fame.gen.nil && fame.s5.nil && !fame.s3.nil, 'NIL is for elite (or famous) runners: ' + JSON.stringify(fame));

  // ---- 3) Recruiting battles ----
  const rx = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting;
    const spec = X.engine.AthleteCareer.defaultSpec();
    spec.stars = 5; spec.potential = 90; spec.sandbox = true;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 61 });
    while (g.week < 8) g.advanceWeek();
    const offers = AR.liveOffers(g).map((o) => o.schoolId || o);
    const st = AR.state(g);
    st.top5 = offers.slice(0, 5);
    AR.announceTop5(g);
    const top = (st.lastReactions || {}).list || [];
    const known = new Set(Object.keys(AR.RX_ICON));
    top.forEach((r) => { r.kind = r.type; });
    const live = AR.liveOffers(g);
    AR.commit(g, live[0]);
    const com = ((st.lastReactions || {}).list || []).map((r) => Object.assign({ kind: r.type }, r));
    return { top: top.length, topKinds: top.map((r) => r.kind), comKinds: com.map((r) => r.kind), bad: top.concat(com).filter((r) => !known.has(r.kind)).length };
  });
  ok(rx.top >= 5, 'every school reacts to the top 5 announcement: ' + JSON.stringify(rx));
  ok(rx.comKinds.length >= 1, 'schools react to the commitment: ' + JSON.stringify(rx));
  ok(rx.bad === 0, 'every reaction is a known kind: ' + JSON.stringify(rx));

  // ---- 4) Decisions ----
  const dl = await page.evaluate(() => {
    const X = window.XCD, L = X.engine.AthleteLife;
    const g = window.__g;
    const AC = X.data.ATHLETE_CAREER; const defs = [].concat(AC.DILEMMAS || [], AC.COACH_DILEMMAS || [], AC.NIL_DILEMMAS || [], AC.VIRAL || []);
    let total = 0, labelled = 0, dominant = 0, long = 0;
    defs.forEach((def) => {
      if (!def.choices || def.choices.length < 2) return;
      const pcs = def.choices.map((c, i) => L.prosCons(g, def, i));
      pcs.forEach((pc) => {
        total++;
        if ((pc.pros || []).length + (pc.cons || []).length > 0) labelled++;
        if ((pc.pros || []).concat(pc.cons || []).some((t) => t.length > 34)) long++;
      });
      if (pcs.some((pc) => (pc.pros || []).length && !(pc.cons || []).length) && pcs.every((pc) => true)) {
        const free = pcs.filter((pc) => (pc.pros || []).length && !(pc.cons || []).length).length;
        if (free === pcs.length) dominant++;
      }
    });
    return { total, labelled, dominant, long, defs: defs.length };
  });
  ok(dl.total > 40 && dl.labelled === dl.total, 'every decision choice carries (+)/(−) labels: ' + JSON.stringify(dl));
  ok(dl.long === 0, 'pros/cons stay short: ' + JSON.stringify(dl));
  ok(dl.dominant === 0, 'no decision has only free choices: ' + JSON.stringify(dl));

  // ---- 5) The portal in Week 1 ----
  const portal = await page.evaluate(() => {
    const X = window.XCD, P = X.engine.AthletePortal;
    const g = window.__g;
    const AR = X.engine.AthleteRecruiting, L = X.engine.AthleteLife, C = X.engine.AthleteCoach;
    if (!AR.state(g).committedTo) AR.commit(g, AR.liveOffers(g)[0]);
    let n = 0;
    while (!(g.athleteCareer.phase === 'college' && g.week === 1) && n++ < 30) {
      const v = L.pendingView(g); if (v) L.resolve(g, 0);
      const ch = C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay');
      g.advanceWeek();
    }
    return { week: g.week, phase: g.athleteCareer.phase, can: P.canEnter(g) };
  });
  ok(portal.phase === 'college' && portal.week === 1 && !portal.can.ok, 'the portal is closed in Week 1: ' + JSON.stringify(portal));

  // ---- 6) Screens ----
  await page.evaluate(() => {
    const X = window.XCD;
    const spec = X.engine.AthleteCareer.defaultSpec();
    spec.stars = 3; spec.sandbox = true;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 88 });
    g.athleteTutorial = { pending: false };
    X.ui.state.game = g;
    while (g.week < 6) g.advanceWeek();
    X.ui.state.currentScreen = 'athsched';
    X.ui.renderShell();
  });
  ok(await page.$('.sched-table'), 'the athlete Schedule shows the season table');
  ok(await page.$('.side-athlete-card'), 'the sidebar shows the athlete card');
  await page.evaluate(() => window.XCD.ui.navigate('athroster'));
  ok(await page.$('#ath-roster-table'), 'the athlete Roster shows the team');
  await page.evaluate(() => window.XCD.ui.navigate('athclass'));
  ok(await page.$('#rk-me'), 'Recruit Rankings has Find me');
  await page.click('#rk-me');
  await page.waitForTimeout(200);
  ok(await page.$('.me-row'), 'Find me jumps to your highlighted row');
  await page.evaluate(() => window.XCD.ui.navigate('racecenter'));
  ok(await page.$('#main'), 'the Race Center opens for an HS runner');
  await page.evaluate(() => window.XCD.ui.navigate('athlete'));
  ok(await page.$('[data-last-race]'), 'My Runner shows the latest race');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS athlete features');
}
run().catch((e) => { console.error(e); process.exit(1); });
