// Athlete Career, Phase 2: senior-fall recruiting.
// Verifies:
//   - Programs reach out and offer across the fall, from more than one
//     division, scaled by star rating (a 5★ hears from far more programs
//     than a 2★, and from bigger ones); every runner reaches Signing Day
//     with at least one offer
//   - Every offer carries NIL (DI only), a scholarship / walk-on / roster
//     spot that fits the division, a projected depth-chart spot and role,
//     the coach's philosophies, the team's standing and the distance home
//   - Top 5: schools on it gain interest, announcing it boosts them and
//     cools the rest, and late in the fall schools left off can pull offers
//   - Official visits: three activities, a grade, revealed info, rising
//     interest, a raised NIL number, a five-visit limit, one per week
//   - Commit / flip / decommit, with programs remembering decommitments
//   - Signing Day holds until the runner commits, then signs them with the
//     contract, and they enroll as a freshman with five seasons
//   - NXN: a 5★ qualifies and gets a place, time and result pop-up; a 2★
//     doesn't race
//   - The Recruitment screen, school pitch, visit modal and pop-ups render
//     through the real UI; the state survives a save round-trip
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
  await pinRandom(page, 2024);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) A full fall at several star levels (engine) ----
  const falls = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer;
    const out = {};
    for (const [stars, st, seed] of [[5, 'CO', 41], [4, 'PA', 42], [2, 'KS', 43], [1, 'WY', 44]]) {
      const spec = AC.defaultSpec();
      spec.stars = stars; spec.hometownState = st; spec.hometownCity = X.data.REAL_TOWNS[st][0];
      spec.potential = Math.max(60, AC.previewRatings(spec).overall + 10); spec.sandbox = true;
      const g = X.engine.GameState.newGame({ athleteSpec: spec, seed });
      const errs = [];
      while (g.week < X.data.RECRUITING.SIGNING_WEEK) {
        try { g.advanceWeek(); } catch (e) { errs.push(e.message); break; }
      }
      const s = AR.state(g);
      const offs = AR.offers(g).filter((o) => !o.s.pulled);
      const divs = new Set(Object.keys(s.schools).map((sid) => g.getSchool(sid).division || 'DI'));
      const bad = [];
      offs.forEach(({ school, s: rs }) => {
        const o = rs.offer;
        const div = school.division || 'DI';
        if (div !== 'DI' && o.nil) bad.push('NIL outside DI: ' + school.name);
        if (div === 'DIII' && o.scholarship.type !== 'roster') bad.push('DIII scholarship: ' + school.name);
        if (div !== 'DIII' && o.scholarship.type === 'roster') bad.push('roster spot outside DIII: ' + school.name);
        if (!(o.spot >= 1) || !o.role || !o.trainingPhilosophy || !o.racePhilosophy || !(o.distance >= 0)) bad.push('missing offer detail: ' + school.name);
        if (o.scholarship.type === 'scholarship' && !(o.scholarship.pct > 0 && o.scholarship.pct <= 100)) bad.push('bad pct');
      });
      const prestige = offs.length ? Math.round(offs.reduce((t, o) => t + o.school.prestige, 0) / offs.length) : 0;
      out[stars] = {
        contacts: Object.keys(s.schools).length, offers: offs.length, divs: [...divs], prestige,
        nil: Math.max(0, ...offs.map((o) => o.s.offer.nil || 0)), bad: bad.slice(0, 3), errs,
        nxn: s.nxn ? { invited: s.nxn.invited, place: s.nxn.place, time: s.nxn.time } : null,
        hold: !!AC.blockingDecision(g)
      };
    }
    return out;
  });
  for (const s of [5, 4, 2, 1]) {
    const f = falls[s];
    ok(!f.errs.length, `${s}★ fall must not throw: ${f.errs}`);
    ok(f.offers >= 1, `${s}★ reaches Signing Day with an offer: ${JSON.stringify(f)}`);
    ok(!f.bad.length, `${s}★ offers are well formed: ${f.bad}`);
    ok(f.hold, `${s}★ uncommitted runner is held at Signing Day`);
  }
  ok(falls[5].contacts > falls[2].contacts && falls[5].offers > falls[2].offers, 'a 5★ hears from more programs than a 2★: ' + JSON.stringify([falls[5], falls[2]]));
  ok(falls[5].prestige > falls[2].prestige + 10, '5★ offers come from bigger programs: ' + falls[5].prestige + ' vs ' + falls[2].prestige);
  ok(falls[5].nil > 10000, '5★ gets real NIL money: ' + falls[5].nil);
  ok(falls[5].offers >= 15 && falls[4].offers >= 8, 'top recruits collect many offers: ' + falls[5].offers + '/' + falls[4].offers);
  ok(new Set([...falls[4].divs, ...falls[2].divs, ...falls[1].divs]).size >= 2, 'contacts come from more than one division');
  ok(falls[5].nxn && falls[5].nxn.invited && falls[5].nxn.place >= 1 && /\d+:\d\d/.test(falls[5].nxn.time), 'a 5★ earns NXN at Nike Cross Regionals: ' + JSON.stringify(falls[5].nxn));
  ok(!falls[2].nxn || !falls[2].nxn.invited, '2★ does not race NXN');

  // ---- 2) Top 5, visits, commit, decommit, signing (engine) ----
  const flow = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer;
    const spec = AC.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 82;
    spec.personality = ['social'];
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 77 });
    const out = {};
    while (g.week < 6) g.advanceWeek();
    const st = AR.state(g);
    const ids = Object.keys(st.schools);
    // Top 5 raises interest; announcing helps listed schools and cools the rest.
    const listed = ids.slice(0, 4);
    AR.setTop5(g, listed.concat(['nope', listed[0]]));
    out.top5Clean = st.top5.length === 4;
    // The list holds five schools at most.
    const saved = st.top5.slice();
    AR.setTop5(g, ids.slice(0, 8));
    out.top5Cap = st.top5.length === Math.min(5, ids.length);
    // An older save's Top 10 becomes a Top 5.
    st.top10 = ids.slice(0, 8); st.top5 = [];
    out.migrated = AR.state(g).top5.length === Math.min(5, ids.length) && !('top10' in AR.state(g));
    AR.setTop5(g, saved);
    const offList = ids.find((sid) => !listed.includes(sid));
    const before = { on: st.schools[listed[2]].want, off: offList ? st.schools[offList].want : null };
    // Each program reacts its own way (a left-off school may fight back),
    // so compare the averages of listed and left-off schools.
    const wants0 = Object.fromEntries(ids.map((sid) => [sid, st.schools[sid].want]));
    out.announced = AR.announceTop5(g);
    out.announceAgain = AR.announceTop5(g);
    const delta = (list) => (list.length ? list.reduce((t, sid) => t + st.schools[sid].want - wants0[sid], 0) / list.length : 0);
    const offIds = ids.filter((sid) => !listed.includes(sid) && !(st.committedTo === sid));
    out.annOn = delta(listed) > 0 || before.on >= 90;
    out.annOff = offIds.length ? delta(offIds) < 0 : true;
    // Visits.
    const visitable = ids.filter((sid) => AR.canVisit(g, sid).ok);
    out.visitable = visitable.length;
    const v1 = visitable[0];
    const w0 = st.schools[v1].want;
    const r = AR.visit(g, v1, ['coach', 'teamrun', 'nil']);
    out.visit = r.ok && r.acts.length === 3 && /^[A-F]/.test(r.grade) && r.acts.every((a) => a.line);
    out.revealed = !!(st.schools[v1].revealed.development && st.schools[v1].revealed.culture);
    out.wantUp = st.schools[v1].want > w0 || w0 >= 99;
    out.twoInWeek = AR.canVisit(g, visitable[1]).ok;
    out.badPicks = AR.visit(g, visitable[1], ['coach']).ok;
    out.again = AR.canVisit(g, v1).ok;
    // The visit limit.
    let used = st.visitsUsed;
    for (const sid of visitable.slice(1)) {
      if (used >= 5) break;
      st.visitWeek = null; // pretend a new week
      if (AR.visit(g, sid, ['facilities', 'campus', 'classes']).ok) used++;
    }
    st.visitWeek = null;
    const extra = ids.find((sid) => !st.schools[sid].visit && (st.schools[sid].offer || st.schools[sid].want >= 50));
    out.limit = st.visitsUsed === 5 && (!extra || !AR.canVisit(g, extra).ok);
    // Commit / flip / decommit.
    while (AR.liveOffers(g).length < 3 && g.week < 17) g.advanceWeek();
    const live = AR.liveOffers(g);
    out.noOfferCommit = AR.commit(g, ids.find((sid) => !st.schools[sid].offer) || 'x').ok;
    out.commit = AR.commit(g, live[0]).ok && g.world.recruits[g.playerAthleteId].committedTo === live[0] && st.top5[0] === live[0];
    // Committing makes the other schools react, and some withdraw: flip to
    // one that still has an offer on the table.
    const flipTo = AR.liveOffers(g).find((sid) => sid !== live[0]);
    out.flip = !!flipTo && AR.commit(g, flipTo).ok && st.committedTo === flipTo && st.decommits === 1;
    out.decommit = !!flipTo && AR.decommit(g).ok && st.decommits === 2 && !!st.schools[flipTo].pulled;
    out.pulledCommit = !!flipTo && AR.commit(g, flipTo).ok;
    // Signing Day: held until committed, then signed.
    while (g.week < X.data.RECRUITING.SIGNING_WEEK) g.advanceWeek();
    out.held = !!AC.blockingDecision(g);
    const pick = AR.liveOffers(g)[0];
    out.lastCommit = AR.commit(g, pick).ok;
    out.released = !AC.blockingDecision(g);
    g.advanceWeek();
    out.signed = !!(st.signed && st.signed.schoolId === pick) && g.athleteCareer.phase === 'signed' && !!g.athleteCareer.contract;
    out.contract = g.athleteCareer.contract && g.athleteCareer.contract.scholarship.label;
    // Round-trip the save mid-offseason.
    const g2 = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    out.roundTrip = g2.athleteCareer.recruiting.signed.schoolId === pick && Object.keys(g2.athleteCareer.recruiting.schools).length === Object.keys(st.schools).length;
    while (g.week !== 1) g.advanceWeek();
    const a = g.getPlayerAthlete();
    out.enrolled = a && a.schoolId === pick && a.classYear === 'Freshman' && a.eligibilityRemaining === 5 && g.athleteCareer.phase === 'college';
    return out;
  });
  ok(flow.top5Clean, 'top 5 drops unknown and duplicate schools');
  ok(flow.top5Cap, 'the list holds five schools at most');
  ok(flow.migrated, 'an old save\'s Top 10 becomes a Top 5');
  ok(flow.announced && !flow.announceAgain, 'announce works once per three weeks');
  ok(flow.annOn && flow.annOff, 'announcing boosts listed schools and cools the rest');
  ok(flow.visitable >= 1 && flow.visit, 'an official visit runs three activities with a grade');
  ok(flow.revealed && flow.wantUp, 'a visit reveals hidden info and raises interest');
  ok(!flow.twoInWeek && !flow.badPicks && !flow.again, 'one visit a week, three picks, no repeat visits');
  ok(flow.limit, 'five official visits at most');
  ok(!flow.noOfferCommit && flow.commit, 'commit needs an offer and works');
  ok(flow.flip && flow.decommit && !flow.pulledCommit, 'flip and decommit, and a second decommitment costs the offer: ' + JSON.stringify(flow));
  ok(flow.held && flow.lastCommit && flow.released, 'Signing Day holds until a commitment');
  ok(flow.signed && flow.contract, 'signing records the contract: ' + flow.contract);
  ok(flow.roundTrip, 'recruiting state survives a save round-trip');
  ok(flow.enrolled, 'enrolls as a freshman with five seasons at the signed school');

  // ---- 3) Late-fall pulls for schools left off the Top 5 ----
  const pulls = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer;
    const spec = AC.defaultSpec(); spec.stars = 4; spec.sandbox = true; spec.potential = 82;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 88 });
    while (g.week < 8) g.advanceWeek();
    const st = AR.state(g);
    const offered = AR.liveOffers(g);
    AR.setTop5(g, offered.slice(0, 5));
    const outside = offered.slice(5);
    outside.forEach((sid) => { st.schools[sid].want = 30; });
    for (let i = 0; i < 6; i++) g.advanceWeek();
    return { outside: outside.length, pulled: outside.filter((sid) => st.schools[sid].pulled).length, kept: offered.slice(0, 5).filter((sid) => !st.schools[sid].pulled).length };
  });
  ok(pulls.outside === 0 || pulls.pulled >= 1, 'cooling schools left off the top 5 pull offers: ' + JSON.stringify(pulls));
  ok(pulls.kept === 5 || pulls.outside === 0, 'top-10 schools keep their offers: ' + JSON.stringify(pulls));

  // ---- 4) The UI ----
  await page.evaluate(() => {
    const X = window.XCD;
    const spec = X.engine.AthleteCareer.defaultSpec();
    spec.stars = 5; spec.potential = 90; spec.sandbox = true;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 31 });
    X.ui.state.game = g; X.ui.state.currentScreen = 'athrecruit';
    while (g.week < 9) g.advanceWeek();
    X.ui.renderShell();
  });
  // Waiting pop-ups (decisions, accomplishments) open on the first screen.
  const dismiss = async () => {
    for (let k = 0; k < 12; k++) {
      await page.waitForTimeout(150);
      const has = await page.evaluate(() => {
        const L = window.XCD.engine.AthleteLife, g = window.XCD.ui.state.game;
        const v = L.pendingView(g); if (v) L.resolve(g, Math.max(0, v.choices.findIndex((c) => c.affordable)));
        const m = document.getElementById('active-modal'); if (m) m.remove();
        return !!m || !!v;
      });
      if (!has) break;
    }
  };
  await dismiss();
  await page.evaluate(() => window.XCD.ui.navigate('athrecruit'));
  await dismiss();
  const nav = await page.$$eval('#sidebar [data-nav]', (els) => els.map((e) => e.dataset.nav));
  ok(nav.includes('athrecruit'), 'Recruitment is in the athlete nav: ' + nav);
  ok(await page.$('.ac-board #ac-programs tbody tr[data-row-id]'), 'Recruitment shows the programs board');
  await page.click('#t5-auto');
  ok((await page.$$('[data-t5-rm]')).length >= 3, 'auto-fill builds a top 5');
  await page.click('[data-t5-down="0"]');
  await page.click('#t5-announce');
  // Going public shows how each school reacted.
  ok(await page.$('#active-modal .rx-list'), 'announcing the top 5 shows the schools\' reactions');
  await page.click('#active-modal [data-modal-close]').catch(() => {});
  await page.click('#ac-programs tbody tr[data-row-id] td:first-child');
  await page.waitForSelector('.ac-pitch-head');
  ok(await page.$('.ac-offer-box'), 'the pitch shows the offer');
  await page.click('#p-visit');
  await page.waitForSelector('[data-act]');
  for (const k of ['coach', 'nightout', 'nil']) await page.click(`[data-act="${k}"]`);
  await page.click('#v-go');
  await page.waitForSelector('#v-done');
  ok(await page.$eval('.ac-grade', (e) => /^[A-F]/.test(e.textContent)), 'the visit shows a grade');
  await page.click('#v-done');
  // Advance through NXN with the button; the result pops up.
  let sawNxn = false;
  // Pop-ups open on timers and chain (the NXN result 700 ms after the race
  // final), so a fixed wait races them on a slow or busy machine: one can
  // open just after the check and block the next click. Close them until
  // none has opened for a while, noting the NXN result on the way.
  const settleWeek = async () => {
    const t0 = Date.now();
    let quietSince = Date.now();
    while (Date.now() - t0 < 20000) {
      await page.waitForTimeout(120);
      // A raced meet cuts to the Race Center; its pop-ups open at the final.
      if (await page.evaluate(() => !!document.getElementById('btn-skip') && !document.getElementById('active-modal') && !window.XCD.ui.state.raceFinalShown)) {
        await page.click('#btn-skip', { timeout: 2000 }).catch(() => {});
        quietSince = Date.now();
        continue;
      }
      const m = await page.$('#active-modal');
      if (m) {
        const t = (await m.textContent().catch(() => '')) || '';
        if (/Nike Cross Nationals/.test(t)) sawNxn = true;
        const closed = await page.click('#active-modal [data-modal-close]', { timeout: 1500 }).then(() => true).catch(() => false);
        // A decision with no close button: take its first affordable choice.
        if (!closed) await page.evaluate(() => {
          const L = window.XCD.engine.AthleteLife, g = window.XCD.ui.state.game;
          const v = L.pendingView(g); if (v) L.resolve(g, Math.max(0, v.choices.findIndex((c) => c.affordable)));
          const el = document.getElementById('active-modal'); if (el) el.remove();
        });
        quietSince = Date.now();
      } else if (Date.now() - quietSince >= 900) {
        return;
      }
    }
  };
  for (let i = 0; i < 10; i++) {
    for (let tries = 0; ; tries++) {
      await settleWeek();
      // "Race & Advance" runs the race before the click returns, so give it
      // time. Retry only when a pop-up blocked the click: retrying a slow
      // click that did land would advance twice.
      const went = await page.click('#btn-advance-week', { timeout: 20000 }).then(() => true).catch((e) => {
        if (tries >= 3 || !/intercepts pointer events/.test(String(e && e.message))) throw e;
        return false;
      });
      if (went) { await settleAdvance(page); break; }
    }
  }
  await settleWeek();
  // NXN is earned at Nike Cross Regionals now: no invitation, no result.
  const invited = await page.evaluate(() => { const n = window.XCD.engine.AthleteRecruiting.state(window.XCD.ui.state.game).nxn; return !!(n && n.invited); });
  ok(sawNxn || !invited, 'the NXN result pops up after the race');
  // Signing Day through the UI.
  await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    while (g.week < window.XCD.data.RECRUITING.SIGNING_WEEK) g.advanceWeek();
    // Weeks advanced off-screen never showed their pop-ups: an NXN result
    // earned in them (it depends on the seed's path) would otherwise open
    // ahead of the Signing Day pop-up checked below.
    const nxn = window.XCD.engine.AthleteRecruiting.state(g).nxn;
    if (nxn && nxn.place) nxn.seen = true;
    // Settle any off-course decision (Phase 4) so Advance goes to signing.
    const L = window.XCD.engine.AthleteLife;
    const p = L && L.pendingView(g);
    if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable));
    window.XCD.ui.navigate('athrecruit');
  });
  await dismiss();
  ok(await page.$('.ac-hold'), 'Signing Day shows the hold card');
  await page.click('#btn-advance-week'); await settleAdvance(page);
  await dismiss();
  ok(await page.evaluate(() => window.XCD.ui.state.game.week) === 19, 'advance is held at Signing Day');
  await page.evaluate(() => window.XCD.ui.navigate('athrecruit'));
  await page.click('[data-commit]');
  await page.click('#do-commit');
  // Committing shows how the other schools took it (the pop-up opens a
  // moment after the commit closes).
  ok(await page.waitForSelector('#active-modal .rx-list', { timeout: 5000 }).catch(() => null), 'committing shows the schools\' reactions');
  await page.click('#active-modal [data-modal-close]').catch(() => {});
  await page.waitForTimeout(150);
  await page.click('#btn-advance-week'); await settleAdvance(page);
  await page.waitForTimeout(150);
  if (await page.evaluate(() => !!document.getElementById('btn-skip') && !document.getElementById('active-modal') && !window.XCD.ui.state.raceFinalShown)) { await page.click('#btn-skip'); await page.waitForTimeout(900); }
  await page.waitForFunction(() => /You signed with/.test((document.getElementById('active-modal') || {}).textContent || ''), null, { timeout: 5000 }).catch(() => {});
  const popup = await page.$eval('#active-modal', (e) => e.textContent).catch(() => '');
  ok(/You signed with/.test(popup), 'the signing pop-up opens: ' + popup.slice(0, 80));
  await page.click('#active-modal [data-modal-close]').catch(() => {});
  // After enrollment, Recruitment leaves the menu.
  await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    while (g.week !== 1) g.advanceWeek();
    window.XCD.ui.renderShell();
  });
  const nav2 = await page.$$eval('#sidebar [data-nav]', (els) => els.map((e) => e.dataset.nav));
  ok(!nav2.includes('athrecruit'), 'Recruitment leaves the nav once enrolled');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS athlete phase 2');
}
run().catch((e) => { console.error(e); process.exit(1); });
