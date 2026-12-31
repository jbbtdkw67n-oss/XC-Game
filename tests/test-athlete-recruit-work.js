// Athlete Career, recruiting Phase 4: offers you can work.
// Verifies:
//   - Ask for more: only a live offer you aren't committed to, once per
//     school per fall, two asks a week, and not when they've offered all
//     they can. A raise moves the offer (a DIII roster spot gains 10-20%
//     academic aid, capped; a walk-on becomes 20%); an annoyed staff loses
//     8 interest and, when lukewarm, may pull the offer; leverage (a better
//     offer from a comparable school), a good visit and a Top 5 spot raise
//     the odds; the answer is logged and survives a save
//   - Rival matching: a Top 5 school outbid by a new offer matches it the
//     next week 20-35% of the time, never once you've committed
//   - UI: the 💬 Ask button and its confirm (with the leverage line), the
//     answer pop-up, the timeline line; Compare with 2-3 ticked schools
//     (columns, rows, best-in-row highlight, "?" until a visit); the "How
//     divisions differ" note; phone cards keep Ask and Compare
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(300000);
  await pinRandom(page, 93);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) Engine ----
  const eng = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer, L = X.engine.AthleteLife;
    const RNG = X.core.SeededRNG;
    const clone = (g) => X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 3, potential: 80 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 31 });
    while (g.week < 11) {
      for (let i = 0; i < 4; i++) { const v = L.pendingView(g); if (v) L.resolve(g, 0); }
      g.advanceWeek();
    }
    window.__g = g;
    const out = {};
    const st = AR.state(g);
    // Many tries on the same fall: restore just the recruiting state (a
    // whole-game clone per try is far too slow).
    const rec0 = AR.runner(g);
    const base = { rs: JSON.stringify(g.athleteCareer.recruiting), ints: JSON.stringify(rec0.interests), inbox: g.inbox.length, news: g.newsLog.length,
      committedTo: rec0.committedTo, commitWeek: rec0.commitWeek, prest: Object.fromEntries(Object.keys(st.schools).map((sid) => [sid, [g.getSchool(sid).prestige, g.getSchool(sid).division]])) };
    const reset = () => {
      g.athleteCareer.recruiting = JSON.parse(base.rs);
      rec0.interests = JSON.parse(base.ints);
      g.inbox.length = base.inbox; g.newsLog.splice(0, g.newsLog.length - base.news);
      Object.entries(base.prest).forEach(([sid, [pr, dv]]) => { g.getSchool(sid).prestige = pr; g.getSchool(sid).division = dv; });
      rec0.committedTo = base.committedTo; rec0.commitWeek = base.commitWeek;
      return g;
    };
    const live = AR.liveOffers(g);
    const noOffer = Object.keys(st.schools).find((sid) => !st.schools[sid].offer);
    out.noOffer = AR.canAsk(g, noOffer).ok;
    const g0 = g;
    out.liveCan = AR.canAsk(g, live[0]).ok;

    // Once per school, two asks a week.
    const a = clone(g);
    const la = AR.liveOffers(a);
    const r1 = AR.askForMore(a, la[0], new RNG(1));
    out.once = r1.ok && !AR.canAsk(a, la[0]).ok && /already asked/.test(AR.canAsk(a, la[0]).why);
    AR.askForMore(a, la[1], new RNG(2));
    const third = AR.canAsk(a, la[2]);
    out.perWeek = !third.ok && /Two asks a week/.test(third.why);
    a.advanceWeek();
    const after = AR.liveOffers(a).find((sid) => sid !== la[0] && sid !== la[1]);
    out.nextWeek = after ? AR.canAsk(a, after).ok : true;
    out.historyAsk = AR.state(a).history.some((h) => h.type === 'ask');
    const rt = clone(a);
    out.saved = !!AR.state(rt).schools[la[0]].asked && AR.state(rt).history.some((h) => h.type === 'ask');

    // Committed school: no asking.
    const c = clone(g);
    AR.commit(c, AR.liveOffers(c)[0]);
    out.committed = /committed/.test(AR.canAsk(c, AR.state(c).committedTo).why);

    // Maxed out: a full ride with no NIL for a 3★.
    const m = clone(g);
    const ms = AR.state(m).schools[AR.liveOffers(m)[0]];
    ms.offer.scholarship = { type: 'scholarship', pct: 100, label: 'Full scholarship' }; ms.offer.nil = 0;
    out.maxed = AR.canAsk(m, AR.liveOffers(m)[0]).why;

    // Outcomes and odds over many tries.
    const sid0 = live.find((sid) => AR.offerTier(g, sid).key === 'pct' && AR.offerTier(g, sid).rank < 170) || live[0];
    const tally = (prep, n) => {
      const res = { raise: 0, hold: 0, annoyed: 0, pull: 0, wantDrop: true, raised: true };
      for (let i = 0; i < n; i++) {
        const h = reset();
        if (prep) prep(h);
        const s = AR.state(h).schools[sid0];
        const w0 = s.want, t0 = AR.offerTier(h, sid0).rank;
        const r = AR.askForMore(h, sid0, new RNG(1000 + i));
        res[r.result]++;
        if (r.result === 'annoyed' && Math.round(w0 - s.want) !== 8) res.wantDrop = false;
        if (r.result === 'raise' && !(AR.offerTier(h, sid0).rank > t0)) res.raised = false;
      }
      return res;
    };
    out.base = tally(null, 60);
    // Strip the leverage, Top 5 and visit vs. give all three.
    const strip = (h) => {
      const S = AR.state(h);
      Object.keys(S.schools).forEach((x) => { if (x !== sid0 && S.schools[x].offer) S.schools[x].offer.scholarship = { type: 'walkon', pct: 0, label: 'Preferred walk-on' }; });
      S.top5 = []; S.schools[sid0].visit = null;
    };
    const boost = (h) => {
      strip(h);
      const S = AR.state(h);
      const peer = Object.keys(S.schools).find((x) => x !== sid0 && S.schools[x].offer && !S.schools[x].pulled);
      S.schools[peer].offer.scholarship = { type: 'scholarship', pct: 100, label: 'Full scholarship' };
      h.getSchool(peer).prestige = h.getSchool(sid0).prestige;
      S.top5 = [sid0];
      S.schools[sid0].visit = { week: 9, grade: 'A', feel: 85, acts: [] };
    };
    const o0 = (() => { const h = reset(); strip(h); return AR.askOdds(h, sid0); })();
    const o1 = (() => { const h = reset(); boost(h); return AR.askOdds(h, sid0); })();
    out.odds = { plain: o0.raise, boosted: o1.raise, lev: o1.leverage ? o1.leverage.bonus : 0, levName: o1.leverage && o1.leverage.tier.label };
    out.plainT = tally(strip, 60);
    out.boostT = tally(boost, 60);
    // Leverage needs a comparable school: one 20 points less prestigious doesn't count.
    const far = reset(); boost(far);
    const FS = AR.state(far);
    const peer = Object.keys(FS.schools).find((x) => FS.schools[x].offer && FS.schools[x].offer.scholarship.pct === 100);
    far.getSchool(peer).prestige = far.getSchool(sid0).prestige - 20;
    out.farLev = !!AR.leverageFor(far, sid0);

    // A lukewarm staff that's annoyed may pull.
    const pulls = tally((h) => { strip(h); AR.state(h).schools[sid0].want = 35; }, 80);
    out.lukewarm = pulls;

    // DIII aid and walk-on raises.
    const d = reset();
    const DS = AR.state(d);
    const sidD = AR.liveOffers(d)[0];
    DS.schools[sidD].offer.scholarship = { type: 'roster', pct: 0, aidPct: 30, aidKind: 'academic', label: 'Roster spot · 30% academic aid' };
    AR._bumpOffer(d, sidD, 1, new RNG(5));
    out.d3aid = DS.schools[sidD].offer.scholarship.aidPct;
    DS.schools[sidD].offer.scholarship = { type: 'roster', pct: 0, aidPct: 60, aidKind: 'academic', label: 'x' };
    out.d3cap = AR.canAsk(d, sidD).why;
    DS.schools[sidD].offer.scholarship = { type: 'walkon', pct: 0, label: 'Preferred walk-on' };
    d.getSchool(sidD).division = 'DI';
    AR._bumpOffer(d, sidD, 1, new RNG(6));
    out.walkon = AR.offerTier(d, sidD).label;

    // Rival matching.
    const match = { n: 0, hit: 0, text: '', committed: 0, beat: true };
    for (let i = 0; i < 200; i++) {
      const h = reset();
      const S = AR.state(h);
      // A scholarship program (DI/DII) on both ends: DIII can't match money.
      const offs = AR.liveOffers(h).filter((sid) => h.getSchool(sid).division !== 'DIII');
      const mine = offs[offs.length - 1], rival = offs[0];
      S.schools[mine].offer.scholarship = { type: 'scholarship', pct: 30, label: '30% scholarship' };
      S.schools[rival].offer.scholarship = { type: 'scholarship', pct: 80, label: '80% scholarship' };
      S.top5 = [mine];
      S.newOffers = [{ sid: rival, week: h.week - 1 }];
      AR._rivalMatches(h, new RNG(500 + i));
      match.n++;
      if (AR.offerTier(h, mine).rank > 130) {
        match.hit++;
        match.text = match.text || (S.reactions[0] || {}).text || '';
        if (AR.offerTier(h, mine).rank < AR.offerTier(h, rival).rank) match.beat = false;
      }
      if (!S.newOffers.length === false) match.beat = false;
    }
    for (let i = 0; i < 60; i++) {
      const h = reset();
      const S = AR.state(h);
      // A scholarship program (DI/DII) on both ends: DIII can't match money.
      const offs = AR.liveOffers(h).filter((sid) => h.getSchool(sid).division !== 'DIII');
      const mine = offs[offs.length - 1], rival = offs[0];
      S.schools[mine].offer.scholarship = { type: 'scholarship', pct: 30, label: '30% scholarship' };
      S.schools[rival].offer.scholarship = { type: 'scholarship', pct: 80, label: '80% scholarship' };
      AR.commit(h, offs[1]);
      S.top5 = [mine];
      S.newOffers = [{ sid: rival, week: h.week - 1 }];
      AR._rivalMatches(h, new RNG(900 + i));
      if (AR.offerTier(h, mine).rank > 130) match.committed++;
    }
    out.match = match;
    reset();
    return out;
  });
  ok(!eng.noOffer && eng.liveCan, 'you can ask a school that offered, not one that hasn\'t');
  ok(eng.once, 'once per school per fall');
  ok(eng.perWeek && eng.nextWeek, 'two asks a week, more the next week');
  ok(eng.historyAsk && eng.saved, 'the ask is logged and survives a save');
  ok(eng.committed, 'no asking the school you\'re committed to');
  ok(/everything they can/.test(eng.maxed), 'a full ride with nothing more to give can\'t be asked about: ' + eng.maxed);
  const b = eng.base;
  ok(b.raise > 0 && b.hold > 0 && b.raise + b.hold + b.annoyed + b.pull === 60, 'asking can raise or hold: ' + JSON.stringify(b));
  ok(b.wantDrop && b.raised, 'a raise moves the offer up; an annoyed staff loses 8 interest');
  ok(eng.odds.boosted - eng.odds.plain >= 0.3 && eng.odds.lev > 0.12 && eng.odds.lev <= 0.25, 'leverage, a B+ visit and a Top 5 spot raise the odds: ' + JSON.stringify(eng.odds));
  ok(eng.boostT.raise > eng.plainT.raise + 10, 'and it shows in the answers: ' + eng.plainT.raise + ' → ' + eng.boostT.raise + ' raises of 60');
  ok(!eng.farLev, 'a better offer from a much smaller school isn\'t leverage');
  ok(eng.lukewarm.pull > 0 && eng.lukewarm.pull < eng.lukewarm.annoyed + eng.lukewarm.pull, 'a lukewarm, annoyed staff sometimes pulls the offer: ' + JSON.stringify(eng.lukewarm));
  ok(eng.d3aid === 40 || eng.d3aid === 50, 'a DIII raise adds 10-20% academic aid: ' + eng.d3aid);
  ok(/everything they can/.test(eng.d3cap), 'DIII aid tops out at the cap: ' + eng.d3cap);
  ok(eng.walkon === '20% scholarship', 'a walk-on raise becomes a 20% scholarship: ' + eng.walkon);
  const mr = eng.match.hit / eng.match.n;
  ok(mr >= 0.15 && mr <= 0.42, 'an outbid Top 5 school matches about 20-35% of the time: ' + (mr * 100).toFixed(0) + '%');
  ok(/Hearing about your new offer from .+, .+ (matches|beats it): 30% scholarship → \d+% scholarship\./.test(eng.match.text), 'the match reads as a raise: ' + eng.match.text);
  ok(eng.match.committed === 0, 'no matching once you\'ve committed');

  // ---- 2) UI ----
  await page.evaluate(() => {
    const X = window.XCD;
    X.ui.state.athRecruitView = null;
    X.ui.state.game = window.__g; X.ui.state.currentScreen = 'athrecruit'; X.ui.renderShell();
    const m = document.getElementById('active-modal'); if (m) m.remove();
  });
  await page.waitForSelector('#ac-programs [data-ask]');
  // Give the asked school a comparable better offer to point to.
  const askSid = await page.evaluate(() => {
    const AR = window.XCD.engine.AthleteRecruiting, g = window.__g;
    // Ask the weakest offer you can still ask, and point to the strongest
    // (live offers come in the order they arrived, not by strength).
    const live = AR.liveOffers(g);
    const byTier = live.slice().sort((x, y) => AR.offerTier(g, x).rank - AR.offerTier(g, y).rank);
    const sid = byTier.find((x) => AR.canAsk(g, x).ok);
    const peer = byTier[byTier.length - 1];
    g.getSchool(peer).prestige = Math.max(g.getSchool(peer).prestige, g.getSchool(sid).prestige);
    return sid;
  });
  await page.click(`#ac-programs tr[data-row-id="${askSid}"] [data-ask]`);
  await page.waitForSelector('#ask-go');
  const lev = await page.$eval('#active-modal', (m) => (m.querySelector('#ask-leverage') || {}).textContent || '');
  ok(/You'll mention your .+ offer from .+\./.test(lev), 'the confirm names your leverage: ' + lev);
  await page.click('#ask-go');
  await page.waitForSelector('#active-modal .rx-list');
  const ans = await page.$eval('#active-modal', (m) => m.textContent.replace(/\s+/g, ' '));
  ok(/found more|held firm|didn't love it|pulled the offer/.test(ans), 'the answer pops up: ' + ans.slice(0, 160));
  await page.evaluate(() => window.XCD.ui.closeModal());
  await page.waitForTimeout(150);
  const afterAsk = await page.evaluate((sid) => ({
    btn: !!document.querySelector(`#ac-programs tr[data-row-id="${sid}"] [data-ask]`),
    timeline: [...document.querySelectorAll('.card')].some((c) => /Asked .+ for more: they/.test(c.textContent))
  }), askSid);
  ok(!afterAsk.btn && afterAsk.timeline, 'the Ask button goes and the timeline logs it: ' + JSON.stringify(afterAsk));

  // Compare.
  ok(await page.$eval('#ac-compare', (b) => b.disabled), 'Compare is off until two schools are ticked');
  const boxes = await page.$$('#ac-programs [data-cmp]');
  await boxes[0].click();
  await boxes[1].click();
  await boxes[2].click();
  await boxes[3].click();
  const ticked = await page.evaluate(() => ({ n: document.querySelectorAll('#ac-programs [data-cmp]:checked').length, view: window.XCD.ui.state.athRecruitView.compare.length, on: !document.querySelector('#ac-compare').disabled }));
  ok(ticked.n === 3 && ticked.view === 3 && ticked.on, 'up to 3 schools can be ticked: ' + JSON.stringify(ticked));
  await page.click('#ac-compare');
  await page.waitForSelector('#ac-compare-table');
  const cmp = await page.evaluate(() => {
    const t = document.querySelector('#ac-compare-table');
    const rows = [...t.querySelectorAll('tbody tr')].map((r) => r.querySelector('th').textContent.trim());
    const cols = t.querySelectorAll('thead th').length - 1;
    const best = [...t.querySelectorAll('tbody tr')].find((r) => r.querySelector('th').textContent.trim() === 'Your fit').querySelectorAll('td.ac-best').length;
    const q = [...t.querySelectorAll('tbody td')].some((td) => td.textContent.trim() === '?');
    const wrap = t.closest('.table-wrap');
    return { rows, cols, best, q, fits: wrap.scrollWidth <= wrap.clientWidth + 1 };
  });
  ok(cmp.cols === 3, 'Compare shows one column per school: ' + cmp.cols);
  ok(['Offer', 'NIL', 'Depth chart', 'Training', 'Racing', 'Team', 'From home', 'Visit', 'Your fit'].every((r) => cmp.rows.includes(r)), 'Compare has the offer, NIL, depth, philosophy, team, distance, visit and fit rows: ' + cmp.rows);
  ok(cmp.rows.length > 12, 'and the fit breakdown by priority');
  ok(cmp.best >= 1, 'the best value in a row is highlighted');
  ok(cmp.q, 'unvisited fit lines show "?"');
  ok(cmp.fits, 'Compare fits the window');
  await page.evaluate(() => window.XCD.ui.closeModal());

  // Divisions help.
  await page.click('#ac-div-help summary');
  const help = await page.$eval('#ac-div-help', (d) => ({ open: d.open, text: d.textContent }));
  ok(help.open && /Division III/.test(help.text) && /NIL/.test(help.text) && /Walk-ons/.test(help.text) && /Academic aid/.test(help.text), 'the "How divisions differ" note covers scholarships, NIL, walk-ons and academic aid');

  // Phone.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { window.XCD.ui.renderShell(); const m = document.getElementById('active-modal'); if (m) m.remove(); });
  await page.waitForSelector('#ac-programs .m-card');
  const phone = await page.evaluate(() => ({
    ask: !!document.querySelector('#ac-programs .m-card [data-ask]'),
    cmp: document.querySelectorAll('#ac-programs .m-card [data-cmp]:checked').length,
    wide: document.documentElement.scrollWidth <= 391
  }));
  ok(phone.ask && phone.cmp === 3 && phone.wide, 'phone cards keep Ask and the Compare ticks: ' + JSON.stringify(phone));

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-athlete-recruit-work');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-athlete-recruit-work: ask for more, rival matching and Compare');
}

run().catch((e) => { console.error(e); process.exit(1); });
