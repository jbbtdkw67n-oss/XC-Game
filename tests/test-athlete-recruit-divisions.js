// Athlete Career, recruiting Phase 1: you pick which divisions recruit you.
// Verifies:
//   - Engine: only the picked divisions contact you or offer, all fall long
//     (DI only, DIII only), and a DIII-only runner reads as DIII-preferring
//     to CPU staffs; old saves without a list hear from all three
//   - The DI-only prompt: a DI-only runner with no offers at the fallback
//     week is asked (it holds the week), and each answer does what it says:
//     Open DII + DIII, DI walk-on only, Keep waiting (a DI walk-on spot by
//     Signing Day)
//   - Mid-fall: dropping a division declines its offers and ends its
//     interest; you can't drop the division you're committed in; adding one
//     brings a catch-up burst of calls the next week
//   - UI: the creator's three division cards (keep at least one, the honest
//     2★ DI-only warning, the Review line) and the Recruitment screen's
//     Divisions bar and prompt buttons
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(300000);
  await pinRandom(page, 77);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // Helpers inside the page.
  await page.evaluate(() => {
    const X = window.XCD;
    window.__mk = (opts) => {
      const spec = Object.assign(X.engine.AthleteCareer.defaultSpec(), { sandbox: true }, opts);
      return X.engine.GameState.newGame({ athleteSpec: spec, seed: opts.seed || 5 });
    };
    window.__adv = (g, toWeek) => {
      const L = X.engine.AthleteLife;
      while (g.week < toWeek) {
        for (let i = 0; i < 4; i++) { const v = L.pendingView && L.pendingView(g); if (v) L.resolve(g, 0); }
        g.advanceWeek();
      }
    };
    window.__divs = (g) => {
      const st = X.engine.AthleteRecruiting.state(g);
      const out = {};
      Object.keys(st.schools).forEach((sid) => { const d = g.getSchool(sid).division || 'DI'; out[d] = (out[d] || 0) + 1; });
      return out;
    };
    window.__clone = (g) => X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
  });

  // ---- 1) Engine: strict targeting ----
  const strict = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting;
    const di = window.__mk({ stars: 3, targetDivisions: ['DI'], seed: 11 });
    window.__adv(di, 14);
    const d3 = window.__mk({ stars: 4, potential: 84, targetDivisions: ['DIII'], seed: 12 });
    window.__adv(d3, 14);
    const old = window.__mk({ stars: 2, seed: 13 });
    delete old.athleteCareer.spec.targetDivisions; // a save from before the picker
    window.__adv(old, 14);
    const offersDiv = (g) => AR.liveOffers(g).map((sid) => g.getSchool(sid).division || 'DI');
    return {
      di: window.__divs(di), diOffers: offersDiv(di),
      d3: window.__divs(d3), d3Offers: offersDiv(d3), d3Pref: AR.runner(d3).divisionPreference,
      allPref: AR.runner(old).divisionPreference || null,
      old: window.__divs(old), oldTargets: AR.targets(old)
    };
  });
  ok(Object.keys(strict.di).length === 1 && strict.di.DI > 0 && strict.diOffers.every((d) => d === 'DI'),
    'a DI-only runner hears from DI programs only: ' + JSON.stringify(strict.di));
  ok(Object.keys(strict.d3).length === 1 && strict.d3.DIII > 0 && strict.d3Offers.length > 0 && strict.d3Offers.every((d) => d === 'DIII'),
    'a DIII-only runner hears from (and gets offers from) DIII programs only: ' + JSON.stringify(strict));
  ok(strict.d3Pref === 'DIII', 'a DIII-only runner reads as DIII-preferring to CPU staffs: ' + strict.d3Pref);
  ok(strict.allPref === null, 'an all-divisions runner has no division preference');
  ok(strict.oldTargets.length === 3, 'an old save hears from all three divisions: ' + strict.oldTargets);
  console.log('targeting:', JSON.stringify(strict));

  // ---- 2) The DI-only prompt and its three answers ----
  const prompt = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer;
    const R = X.data.ATHLETE_CAREER.RECRUITING;
    const g = window.__mk({ stars: 1, potential: 60, targetDivisions: ['DI'], hometownState: 'AK', hometownCity: 'Juneau', seed: 21 });
    window.__adv(g, R.FALLBACK_WEEK);
    // Make sure no Division I offer came, so the fallback week has to ask.
    const st = AR.state(g), rec = AR.runner(g);
    Object.keys(st.schools).forEach((sid) => { st.schools[sid].offer = null; st.schools[sid].planOffer = null; });
    Object.values(rec.interests || {}).forEach((i) => { i.offered = false; });
    st.top5 = [];
    window.__adv(g, R.FALLBACK_WEEK + 1);
    const hold = AC.blockingDecision(g);
    const out = { asked: !!st.divisionPrompt, holdKey: hold && hold.key, choices: hold && hold.choices ? hold.choices.map((c) => c.key) : [] };
    const quiet = (x) => {
      const s2 = AR.state(x), r2 = AR.runner(x);
      Object.values(s2.schools).forEach((s) => { s.planOffer = null; });
      Object.values(r2.interests || {}).forEach((i) => { i.offered = false; i.relationship = 0; });
    };
    // Walk-on only: DI walk-on offers now.
    const w = window.__clone(g);
    AR.answerDivisionPrompt(w, 'walkon');
    out.walkon = AR.liveOffers(w).map((sid) => ({ div: w.getSchool(sid).division || 'DI', type: AR.state(w).schools[sid].offer.scholarship.type }));
    out.walkonHold = (AC.blockingDecision(w) || {}).key || null;
    // Open DII + DIII: the list opens, and lower-division programs call next week.
    const o = window.__clone(g);
    AR.answerDivisionPrompt(o, 'open');
    out.openTargets = AR.targets(o);
    window.__adv(o, o.week + 1);
    out.openDivs = window.__divs(o);
    out.openOffers = AR.liveOffers(o).length;
    // Keep waiting: nothing opens, but a DI walk-on spot is there by Signing Day.
    const k = window.__clone(g);
    AR.answerDivisionPrompt(k, 'wait');
    out.waitTargets = AR.targets(k);
    const SW = X.data.RECRUITING.SIGNING_WEEK;
    while (k.week < SW) { quiet(k); window.__adv(k, k.week + 1); }
    out.waitOffers = AR.liveOffers(k).map((sid) => ({ div: k.getSchool(sid).division || 'DI', type: AR.state(k).schools[sid].offer.scholarship.type }));
    out.waitWeek = k.week;
    return out;
  });
  ok(prompt.asked && prompt.holdKey === 'divisionPrompt', 'a DI-only runner with no offers is asked, and it holds the week: ' + JSON.stringify(prompt));
  ok(JSON.stringify(prompt.choices) === JSON.stringify(['open', 'walkon', 'wait']), 'the prompt offers three answers: ' + prompt.choices);
  ok(prompt.walkon.length >= 1 && prompt.walkon.every((o) => o.div === 'DI' && o.type === 'walkon') && !prompt.walkonHold,
    'DI walk-on only brings DI walk-on offers right away: ' + JSON.stringify(prompt.walkon));
  ok(prompt.openTargets.length === 3 && ((prompt.openDivs.DII || 0) + (prompt.openDivs.DIII || 0)) > 0 && prompt.openOffers >= 1,
    'Open DII + DIII opens the list and lower-division programs come in: ' + JSON.stringify(prompt.openDivs));
  ok(JSON.stringify(prompt.waitTargets) === '["DI"]' && prompt.waitOffers.length >= 1 && prompt.waitOffers.every((o) => o.div === 'DI'),
    'Keep waiting stays DI-only and still has a DI spot by Signing Day: ' + JSON.stringify(prompt.waitOffers));
  console.log('prompt:', JSON.stringify(prompt));

  // ---- 3) Mid-fall changes ----
  const mid = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting;
    const g = window.__mk({ stars: 2, potential: 70, seed: 31 });
    window.__adv(g, 9);
    const st = AR.state(g);
    const before = window.__divs(g);
    // Make sure there's a DIII offer to decline.
    let d3 = Object.keys(st.schools).find((sid) => (g.getSchool(sid).division || 'DI') === 'DIII');
    if (d3 && !st.schools[d3].offer) AR._makeOffer(g, d3, new X.core.SeededRNG(9), 'plan');
    const toDecline = AR.removalCost(g, 'DIII').length;
    const r = AR.setTargetDivisions(g, ['DI', 'DII']);
    const after = window.__divs(g);
    const declinedLogged = st.history.filter((h) => h.type === 'declined').length;
    // Commit to a DII offer (make one if needed), then try to drop DII.
    let d2 = Object.keys(st.schools).find((sid) => (g.getSchool(sid).division || 'DI') === 'DII');
    if (!d2) {
      d2 = Object.values(g.world.schools).find((sc) => sc.division === 'DII' && !(st.declined || {})[sc.id]).id;
      AR._addContact(g, d2, new X.core.SeededRNG(11), 'contact');
    }
    if (!st.schools[d2].offer) AR._makeOffer(g, d2, new X.core.SeededRNG(10), 'plan');
    const c = d2 ? AR.commit(g, d2) : { ok: false };
    const blocked = AR.setTargetDivisions(g, ['DI']);
    // Add DIII back: a catch-up burst of calls next week (not from the declined programs).
    const declined = Object.keys(st.declined || {});
    const r2 = AR.setTargetDivisions(g, ['DI', 'DII', 'DIII']);
    window.__adv(g, g.week + 1);
    const back = Object.keys(st.schools).filter((sid) => (g.getSchool(sid).division || 'DI') === 'DIII');
    return {
      before, after, toDecline, declined: r.declined.length, declinedLogged,
      committed: c.ok, blockedOk: blocked.ok, blockedWhy: blocked.why || '',
      added: r2.added, back: back.length, backDeclined: back.filter((sid) => declined.includes(sid)).length,
      log: st.history.filter((h) => h.type === 'divisions').length,
      spec: g.athleteCareer.spec.targetDivisions
    };
  });
  ok(mid.before.DIII > 0 && !mid.after.DIII && mid.declined === mid.toDecline && mid.toDecline >= 1 && mid.declinedLogged === mid.declined,
    'dropping DIII declines its offers and ends its interest: ' + JSON.stringify(mid));
  ok(mid.committed && !mid.blockedOk && /committed/i.test(mid.blockedWhy), 'you can\'t drop the division you\'re committed in: ' + mid.blockedWhy);
  ok(JSON.stringify(mid.added) === '["DIII"]' && mid.back >= 1 && mid.backDeclined === 0, 'adding DIII back brings a catch-up burst, not the declined programs: ' + JSON.stringify(mid));
  ok(mid.log === 2 && mid.spec.length === 3, 'changes are logged and saved on the spec: ' + JSON.stringify(mid));
  console.log('mid-fall:', JSON.stringify(mid));

  // ---- 4) UI: the creator ----
  await page.click('#btn-new-athlete');
  await page.waitForSelector('[data-template]');
  await page.click('[data-template]');
  await page.waitForSelector('#ac-first');
  for (let i = 0; i < 3 && !(await page.$('[data-div]')); i++) { await page.click('#btn-next'); await page.waitForTimeout(150); }
  await page.waitForSelector('[data-div]');
  const cards = await page.$$eval('[data-div]', (els) => els.map((e) => e.dataset.div + ':' + e.getAttribute('aria-pressed')));
  ok(JSON.stringify(cards) === JSON.stringify(['DI:true', 'DII:true', 'DIII:true']), 'three division cards, all on by default: ' + cards);
  await page.click('[data-div="DII"]');
  await page.click('[data-div="DIII"]');
  await page.click('[data-div="DI"]'); // the last one stays on
  const one = await page.$$eval('[data-div][aria-pressed="true"]', (els) => els.map((e) => e.dataset.div));
  ok(JSON.stringify(one) === '["DI"]', 'the last division can\'t be turned off: ' + one);
  // A 2★: the honest DI-only warning.
  const warn = await page.evaluate(() => {
    const s = window.XCD.ui.athleteWizardSpec ? window.XCD.ui.athleteWizardSpec() : null;
    return s ? null : (document.getElementById('ac-div-hint') || {}).textContent || '';
  });
  const lean = await page.$eval('#ac-lean', (e) => e.textContent);
  ok(/Only Division I programs will recruit you/.test(lean), 'the lean line names the divisions: ' + lean);
  // Step back to Talent, pick 2 stars, and return.
  await page.click('#btn-back');
  await page.click('#btn-back');
  await page.waitForSelector('[data-stars]');
  await page.click('[data-stars="2"]');
  await page.click('#btn-next');
  await page.click('#btn-next');
  await page.waitForSelector('[data-div]');
  const hint = await page.$eval('#ac-div-hint', (e) => e.textContent).catch(() => '');
  ok(/2★/.test(hint) && /walk-on/.test(hint), 'a 2★ DI-only runner sees the honest warning: ' + (hint || warn));
  await page.click('[data-div="DII"]');
  await page.click('#btn-next');
  await page.waitForSelector('.wizard-summary-box');
  const review = await page.$eval('.wizard-root, #root', (e) => e.textContent);
  ok(/Divisions: DI · DII/.test(review), 'Review lists the divisions');

  // ---- 5) UI: the Recruitment screen ----
  await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting;
    const R = X.data.ATHLETE_CAREER.RECRUITING;
    const g = window.__mk({ stars: 1, potential: 60, targetDivisions: ['DI'], hometownState: 'AK', hometownCity: 'Juneau', seed: 21 });
    window.__adv(g, R.FALLBACK_WEEK);
    const st = AR.state(g), rec = AR.runner(g);
    Object.keys(st.schools).forEach((sid) => { st.schools[sid].offer = null; st.schools[sid].planOffer = null; });
    Object.values(rec.interests || {}).forEach((i) => { i.offered = false; });
    window.__adv(g, R.FALLBACK_WEEK + 1);
    X.ui.state.game = g; X.ui.state.currentScreen = 'athrecruit'; X.ui.renderShell();
    const m = document.getElementById('active-modal'); if (m) m.remove();
  });
  await page.waitForSelector('[data-divprompt]');
  const bar = await page.$$eval('[data-divtoggle]', (els) => els.map((e) => e.dataset.divtoggle + ':' + e.getAttribute('aria-pressed') + ':' + e.disabled));
  ok(JSON.stringify(bar) === JSON.stringify(['DI:true:true', 'DII:false:false', 'DIII:false:false']), 'the Divisions bar shows DI on (locked, the last one) and DII/DIII off: ' + bar);
  await page.click('[data-divprompt="walkon"]');
  await page.waitForTimeout(200);
  const afterAnswer = await page.evaluate(() => ({
    prompt: !!document.querySelector('[data-divprompt]'),
    offers: window.XCD.engine.AthleteRecruiting.liveOffers(window.XCD.ui.state.game).length
  }));
  ok(!afterAnswer.prompt && afterAnswer.offers >= 1, 'answering on the screen clears the prompt and brings the walk-on offers: ' + JSON.stringify(afterAnswer));
  // Add DII from the bar.
  await page.click('[data-divtoggle="DII"]');
  await page.waitForSelector('#div-add');
  await page.click('#div-add');
  await page.waitForTimeout(200);
  const added = await page.evaluate(() => window.XCD.engine.AthleteRecruiting.targets(window.XCD.ui.state.game));
  ok(JSON.stringify(added) === '["DI","DII"]', 'the bar adds a division after a confirm: ' + added);

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-athlete-recruit-divisions');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-athlete-recruit-divisions: you pick the divisions that recruit you');
}

run().catch((e) => { console.error(e); process.exit(1); });
