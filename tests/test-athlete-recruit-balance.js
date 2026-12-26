// Athlete Career, recruiting Phase 2: DII and DIII recruit for real.
// Simulates the senior fall for 8 seeds per profile (hometowns spread across
// the map) and asserts the plan's acceptance bands
// (docs/ATHLETE-RECRUITING-DIVISIONS-PLAN.md, Phase 2):
//   - Underdog 2★: ≥ 60% of contacts DII+DIII, ≥ 4 DII+DIII offers on
//     average, both lower divisions call in ≥ 90% of runs, DI offers ≤ 3 on
//     average and mostly walk-on / ≤ 40%
//   - 3★: DII+DIII share of contacts 30-55%
//   - 4★: DI the majority, 3-10 DII+DIII contacts on average
//   - 5★: DII+DIII contacts ≤ 3 on average
//   - 3★ DIII only: ≥ 12 DIII contacts and ≥ 6 DIII offers on average, no
//     other division
//   - 2★ DII + DIII: no DI contact or offer, even when CPU staffs offer
//   - 2★ DI only: no DII/DIII contact; the prompt fires when the fallback
//     week (14) ends with no offer, and Keep waiting still gives a DI walk-on by
//     Signing Day
//   - Every runner has a live offer in a targeted division after the
//     fallback week (or a division prompt to answer)
// Plus the offer rules: DII partials (a rare full ride), DIII roster spots
// with academic aid that grades move, DIII pre-reads, and transfer-portal
// offers using the same aid rules.
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

const SEEDS = 8;
const PROFILES = [
  ['2★', { stars: 2, potential: 70 }],
  ['3★', { stars: 3, potential: 76 }],
  ['4★', { stars: 4, potential: 84 }],
  ['5★', { stars: 5, potential: 92 }],
  ['3★ DIII', { stars: 3, potential: 76, targetDivisions: ['DIII'] }],
  ['2★ DII+DIII', { stars: 2, potential: 70, targetDivisions: ['DII', 'DIII'] }],
  ['2★ DI', { stars: 2, potential: 70, targetDivisions: ['DI'] }]
];

async function simProfile(browser, name, opts, errors) {
  const page = await browser.newPage();
  wireErrors(page, errors);
  page.setDefaultTimeout(900000);
  await pinRandom(page, 7);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));
  const out = await page.evaluate(({ opts, SEEDS, diOnly, lowOnly }) => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, L = X.engine.AthleteLife;
    const states = ['OR', 'TX', 'OH', 'MT', 'NY', 'GA', 'CO', 'PA', 'WY', 'CA'];
    const runs = [];
    const step = (g) => { for (let i = 0; i < 4; i++) { const v = L.pendingView(g); if (v) L.resolve(g, 0); } g.advanceWeek(); };
    for (let s = 0; s < SEEDS; s++) {
      const spec = Object.assign(X.engine.AthleteCareer.defaultSpec(), { sandbox: true, hometownState: states[s % states.length], hometownCity: 'Town' }, opts);
      const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 1000 + s * 17 });
      const st = AR.state(g), rec = AR.runner(g);
      while (g.week < 14) {
        // CPU staffs outside the targets offering must not get through.
        if (lowOnly && g.week === 6) {
          const di = Object.values(g.world.schools).filter((sc) => (sc.division || 'DI') === 'DI').slice(0, 3);
          di.forEach((sc) => { const ist = rec.getSchoolState(sc.id, true); ist.offered = true; ist.relationship = 40; });
        }
        step(g);
      }
      const tally = () => {
        const c = { DI: 0, DII: 0, DIII: 0 }, o = { DI: 0, DII: 0, DIII: 0 };
        let diLow = 0;
        Object.entries(st.schools).forEach(([sid, sc]) => {
          const d = g.getSchool(sid).division || 'DI'; c[d]++;
          if (sc.offer && !sc.pulled) {
            o[d]++;
            if (d === 'DI' && (sc.offer.scholarship.type === 'walkon' || sc.offer.scholarship.pct <= 40)) diLow++;
          }
        });
        return { c, o, diLow };
      };
      const at14 = tally();
      const liveBefore = AR.liveOffers(g).length;
      step(g); // the fallback week
      const liveAfter = AR.liveOffers(g).length;
      const prompt = !!st.divisionPrompt;
      let waitOffers = null;
      if (diOnly && prompt) {
        AR.answerDivisionPrompt(g, 'wait');
        while (g.week < X.data.RECRUITING.SIGNING_WEEK) {
          Object.values(st.schools).forEach((sc) => { sc.planOffer = null; });
          Object.values(rec.interests || {}).forEach((i) => { i.offered = false; });
          step(g);
        }
        waitOffers = AR.liveOffers(g).map((sid) => ({ div: g.getSchool(sid).division || 'DI', type: st.schools[sid].offer.scholarship.type }));
      }
      const end = tally();
      const targets = AR.targets(g);
      const liveOk = AR.liveOffers(g).every((sid) => targets.includes(g.getSchool(sid).division || 'DI'));
      runs.push({ at14, end, liveBefore, liveAfter, live: AR.liveOffers(g).length, prompt, waitOffers, liveOk });
    }
    return runs;
  }, { opts, SEEDS, diOnly: name === '2★ DI', lowOnly: name === '2★ DII+DIII' });
  await page.close();
  return out;
}

async function run() {
  const browser = await chromium.launch(launchOpts());
  const errors = [];
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };

  // Three pages at a time.
  const results = {};
  for (let i = 0; i < PROFILES.length; i += 3) {
    const chunk = PROFILES.slice(i, i + 3);
    const res = await Promise.all(chunk.map(([n, o]) => simProfile(browser, n, o, errors)));
    chunk.forEach(([n], j) => { results[n] = res[j]; });
  }
  const avg = (runs, f) => runs.reduce((t, r) => t + f(r), 0) / runs.length;
  const low = (x) => x.DII + x.DIII;
  const all = (x) => x.DI + x.DII + x.DIII;
  const share = (runs) => runs.reduce((t, r) => t + low(r.at14.c), 0) / Math.max(1, runs.reduce((t, r) => t + all(r.at14.c), 0));
  const summary = {};
  Object.entries(results).forEach(([n, runs]) => {
    summary[n] = {
      cDI: +avg(runs, (r) => r.at14.c.DI).toFixed(1), cDII: +avg(runs, (r) => r.at14.c.DII).toFixed(1), cDIII: +avg(runs, (r) => r.at14.c.DIII).toFixed(1),
      oDI: +avg(runs, (r) => r.end.o.DI).toFixed(1), oDII: +avg(runs, (r) => r.end.o.DII).toFixed(1), oDIII: +avg(runs, (r) => r.end.o.DIII).toFixed(1),
      share: +share(runs).toFixed(2)
    };
  });
  console.log(JSON.stringify(summary));

  const u = results['2★'];
  ok(share(u) >= 0.6, '2★: ≥ 60% of contacts DII+DIII: ' + share(u).toFixed(2));
  ok(avg(u, (r) => low(r.end.o)) >= 4, '2★: ≥ 4 DII+DIII offers on average: ' + avg(u, (r) => low(r.end.o)).toFixed(1));
  ok(u.filter((r) => r.at14.c.DII && r.at14.c.DIII).length >= Math.ceil(SEEDS * 0.9), '2★: DII and DIII both call in ≥ 90% of runs');
  ok(avg(u, (r) => r.end.o.DI) <= 3, '2★: DI offers ≤ 3 on average: ' + avg(u, (r) => r.end.o.DI).toFixed(1));
  const diOffers = u.reduce((t, r) => t + r.end.o.DI, 0);
  ok(!diOffers || u.reduce((t, r) => t + r.end.diLow, 0) / diOffers >= 0.5, '2★: DI offers are mostly walk-on or ≤ 40%');

  const s3 = share(results['3★']);
  ok(s3 >= 0.3 && s3 <= 0.55, '3★: DII+DIII share of contacts 30-55%: ' + s3.toFixed(2));
  const f4 = results['4★'];
  ok(avg(f4, (r) => r.at14.c.DI) > avg(f4, (r) => low(r.at14.c)), '4★: DI is the majority');
  const l4 = avg(f4, (r) => low(r.at14.c));
  ok(l4 >= 3 && l4 <= 10, '4★: 3-10 DII+DIII contacts on average: ' + l4.toFixed(1));
  ok(avg(results['5★'], (r) => low(r.at14.c)) <= 3, '5★: DII+DIII contacts ≤ 3 on average: ' + avg(results['5★'], (r) => low(r.at14.c)).toFixed(1));

  const d3 = results['3★ DIII'];
  ok(avg(d3, (r) => r.at14.c.DIII) >= 12 && avg(d3, (r) => r.end.o.DIII) >= 6, '3★ DIII only: ≥ 12 DIII contacts and ≥ 6 offers: ' + JSON.stringify(summary['3★ DIII']));
  ok(d3.every((r) => !r.end.c.DI && !r.end.c.DII), '3★ DIII only: no other division');
  const lo = results['2★ DII+DIII'];
  ok(lo.every((r) => !r.end.c.DI && !r.end.o.DI), '2★ DII+DIII: no DI contact or offer, even when CPU staffs offer');
  const di = results['2★ DI'];
  ok(di.every((r) => !low(r.end.c)), '2★ DI only: no DII/DIII contact');
  ok(di.every((r) => r.liveAfter >= 1 || r.prompt), '2★ DI only: the prompt fires when the fallback week ends with no offer');
  ok(di.every((r) => !r.prompt || r.liveBefore === 0), '2★ DI only: a runner with an offer is never asked');
  ok(di.filter((r) => r.waitOffers).every((r) => r.waitOffers.length >= 1 && r.waitOffers.every((o) => o.div === 'DI')), '2★ DI only: Keep waiting still gives a DI spot by Signing Day');

  const everyone = Object.values(results).flat();
  ok(everyone.every((r) => (r.live >= 1 || r.prompt) && r.liveOk), 'every runner has a live offer in a targeted division after the fallback week (or a prompt)');

  // ---- Offer rules ----
  const page = await browser.newPage();
  wireErrors(page, errors);
  await pinRandom(page, 8);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));
  const rules = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, L = X.engine.AthleteLife;
    const spec = Object.assign(X.engine.AthleteCareer.defaultSpec(), { sandbox: true, stars: 3, potential: 76 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 55 });
    const rec = AR.runner(g);
    const rng = new X.core.SeededRNG(3);
    const schools = Object.values(g.world.schools);
    const d2 = schools.filter((s) => s.division === 'DII').sort((a, b) => b.prestige - a.prestige)[0];
    const d3 = schools.filter((s) => s.division === 'DIII').sort((a, b) => b.academics - a.academics)[0];
    // DII: a top-2 runner at a strong program sometimes gets a full ride.
    const dii = []; for (let i = 0; i < 400; i++) dii.push(AR.scholarshipFor(g, d2, { spot: 1, want: 90, stars: 3, person: rec, rng }).pct);
    const diiDeep = []; for (let i = 0; i < 100; i++) diiDeep.push(AR.scholarshipFor(g, d2, { spot: 12, want: 60, stars: 3, person: rec, rng }).type);
    // DIII: academic aid follows academics.
    rec.academics = 95; const hiAid = AR.scholarshipFor(g, d3, { spot: 5, want: 80, person: rec, rng: null });
    rec.academics = 30; const loAid = AR.scholarshipFor(g, d3, { spot: 5, want: 80, person: rec, rng: null });
    rec.academics = 60;
    // Pre-read and grade re-check, through the fall.
    const st = AR.state(g);
    AR._addContact(g, d3.id, rng, 'contact');
    X.engine.AthleteWeek.state(g).budget.academics = 60; // study hard: a strong GPA
    while (g.week <= 13) { for (let i = 0; i < 4; i++) { const v = L.pendingView(g); if (v) L.resolve(g, 0); } g.advanceWeek(); }
    const s = st.schools[d3.id];
    const preRead = !!(s && s.preRead);
    const canV = AR.canVisit(g, d3.id);
    return {
      diiFull: dii.filter((p) => p === 100).length, diiMin: Math.min(...dii), diiMax: Math.max(...dii),
      diiDeepWalkOn: diiDeep.every((t) => t === 'walkon'),
      hi: hiAid, lo: loAid, preRead, preReadVisit: canV.ok || !!(s && s.visit) || canV.why !== 'They haven\'t invited you yet. Offers and strong interest come with visit invites.',
      reviewed: st.aidReviewed === g.year,
      // Transfer-portal offers use the same aid rules (a DIII offer is a
      // roster spot with academic aid, a DII one never a DI-style full ride
      // outside the top 2).
      portal: (() => {
        const P = X.engine.AthletePortal;
        const o3 = P._makeOffer(g, { school: d3, spot: 2, interest: 80 }, rng).scholarship;
        const o2 = P._makeOffer(g, { school: d2, spot: 6, interest: 60 }, rng).scholarship;
        return { o3, o2 };
      })()
    };
  });
  ok(rules.diiFull >= 40 && rules.diiFull <= 160 && rules.diiMin >= 60, 'DII top-2 at a strong program: 60-90%, with a ~25% chance of a full ride: ' + JSON.stringify(rules));
  ok(rules.diiDeepWalkOn, 'DII below the top 10 is a preferred walk-on');
  ok(rules.hi.type === 'roster' && rules.hi.aidKind === 'academic' && rules.hi.aidPct > rules.lo.aidPct && /academic aid/.test(rules.hi.label),
    'DIII offers a roster spot with academic aid that follows academics: ' + JSON.stringify([rules.hi, rules.lo]));
  ok(rules.hi.aidPct <= 60 && rules.hi.aidPct % 10 === 0, 'DIII aid is in steps of 10, at most 60%');
  ok(rules.preRead && rules.preReadVisit, 'a strong-academics DIII school sends a pre-read to a 3.0+ student, with a visit invite: ' + JSON.stringify(rules));
  ok(rules.reviewed, 'the senior-fall grade report reviews DIII aid');
  ok(rules.portal.o3.type === 'roster' && rules.portal.o3.aidKind === 'academic' && rules.portal.o2.pct >= 30 && rules.portal.o2.pct <= 60,
    'transfer-portal offers follow the same aid rules: ' + JSON.stringify(rules.portal));
  await page.close();

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-athlete-recruit-balance');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-athlete-recruit-balance: DII and DIII recruit for real');
}

run().catch((e) => { console.error(e); process.exit(1); });
