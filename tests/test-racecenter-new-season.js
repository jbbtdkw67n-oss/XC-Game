// Race Center at the start of a college season (Athlete Career).
// Verifies:
//   - In the senior fall the Race Center opens on the latest high-school race
//   - In college, before the season's first race, it does NOT open on the
//     senior-year NXN (or any high-school race): it shows "no races yet",
//     with the old races still in the picker
//   - A race picked last week doesn't stick once the week moves on
//   - After the first college race, it opens on that race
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
  await pinRandom(page, 91);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  const view = () => page.evaluate(() => {
    document.querySelectorAll('#active-modal, .modal-backdrop').forEach((m) => m.remove());
    const sel = document.getElementById('rc-meet-select');
    return {
      title: (document.querySelector('.screen-header') || {}).textContent || '',
      picked: sel ? sel.options[sel.selectedIndex].textContent : null,
      options: sel ? sel.options.length : 0,
      hs: !!document.querySelector('.hs-chip')
    };
  });
  const open = () => page.evaluate(() => {
    const X = window.XCD; X.ui.navigate('racecenter');
  });

  // Senior fall through NXN week.
  await page.evaluate(() => {
    const X = window.XCD, AC = X.engine.AthleteCareer;
    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 5, potential: 92 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 91 });
    window.__g = g;
    window.__step = () => {
      const L = X.engine.AthleteLife, C = X.engine.AthleteCoach, AR = X.engine.AthleteRecruiting;
      for (let i = 0; i < 4; i++) { const v = L.pendingView(g); if (v) L.resolve(g, 0); }
      const ch = C && C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay');
      if (AR.active(g) && !AR.state(g).committedTo && g.week >= 16 && AR.liveOffers(g).length) AR.commit(g, AR.liveOffers(g)[0]);
      g.advanceWeek();
    };
    while (g.week <= g.season.nationalWeek) window.__step();
    X.ui.state.game = g; X.ui.renderShell();
  });
  await open();
  const senior = await view();
  ok(senior.hs, 'in the senior fall the Race Center opens on a high-school race: ' + JSON.stringify(senior));
  // Pick an older HS race (as a player might) before moving on.
  await page.evaluate(() => {
    const sel = document.getElementById('rc-meet-select');
    if (sel && sel.options.length > 1) { sel.selectedIndex = sel.options.length - 1; sel.dispatchEvent(new Event('change')); }
  });

  // On to college, Week 1.
  await page.evaluate(() => {
    const g = window.__g; let n = 0;
    while (!(g.athleteCareer.phase === 'college' && g.week === 1) && n++ < 40) window.__step();
    window.XCD.ui.renderShell();
  });
  await open();
  const start = await view();
  ok(/No race footage yet/.test(start.title) && !start.hs, 'a new college season doesn\'t open on an old high-school race: ' + JSON.stringify(start));
  ok(start.options >= 2 && /no races yet/i.test(start.picked || ''), 'old races stay in the picker: ' + JSON.stringify(start));

  // After the first college race.
  await page.evaluate(() => {
    const X = window.XCD, g = window.__g, AR = X.engine.AthleteRaces;
    let n = 0;
    while (!AR.racedMeets(g).some((m) => !m.hs) && n++ < 12) window.__step();
    window.__firstCollege = (AR.racedMeets(g).find((m) => !m.hs) || {}).name || null;
    X.ui.renderShell();
  });
  await open();
  const first = await view();
  const name = await page.evaluate(() => window.__firstCollege);
  ok(name && first.title.includes(name) && !first.hs, `after the first college race it opens on it (${name}): ` + JSON.stringify(first));

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-racecenter-new-season');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-racecenter-new-season: a new college season doesn\'t open on old NXN results');
}

run().catch((e) => { console.error(e); process.exit(1); });
