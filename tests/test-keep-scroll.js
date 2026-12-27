// Redrawing the screen you're on keeps your place on the page.
// Verifies, through the real UI:
//   - Athlete Career, Dynasty Points: scroll down, buy a rating point (the
//     screen redraws the whole shell), and the page stays where it was, on
//     desktop and on a phone: the clicked card doesn't move a pixel on
//     screen, frame by frame, and the redraw skips the slide-in animation
//   - The NIL shop: buying an item keeps the item's card in place
//   - Advancing the week while on a scrolled screen keeps the place too
//   - Going to a DIFFERENT screen still starts at the top
//   - Coach mode: a same-screen redraw (UI.renderShell) keeps the place
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

// The page scrolls inside #screen-container (desktop) or the window (some
// phone layouts): read both.
const where = (page) => page.evaluate(() => {
  const c = document.getElementById('screen-container');
  return { el: c ? Math.round(c.scrollTop) : 0, win: Math.round(window.scrollY), max: c ? c.scrollHeight - c.clientHeight : 0 };
});
const scrollDown = (page, px) => page.evaluate((px) => {
  const c = document.getElementById('screen-container');
  if (c && c.scrollHeight > c.clientHeight + 50) c.scrollTop = px; else window.scrollTo(0, px);
}, px);
const pos = (w) => Math.max(w.el, w.win);
const closePopups = (page) => page.evaluate(() => {
  const L = window.XCD.engine.AthleteLife, g = window.XCD.ui.state.game;
  for (let i = 0; i < 6; i++) {
    const v = L && L.pendingView && L.pendingView(g);
    if (v) L.resolve(g, Math.max(0, v.choices.findIndex((c) => c.affordable)));
    const m = document.getElementById('active-modal'); if (m) m.remove();
  }
});

async function athleteChecks(page, ok, label) {
  await page.evaluate(() => {
    const X = window.XCD, AC = X.engine.AthleteCareer;
    const spec = AC.defaultSpec(); spec.sandbox = true;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 41 });
    X.engine.AthletePoints && X.engine.AthletePoints.state ? (X.engine.AthletePoints.state(g).balance = 500) : (g.athleteCareer.points = { balance: 500, earned: 500, spent: 0, bought: {}, paid: {}, log: [] });
    X.ui.state.game = g;
    X.ui.state.currentScreen = 'athpoints';
    X.ui.renderShell();
  });
  await page.waitForTimeout(300);
  await closePopups(page);
  await page.waitForSelector('[data-ptbuy]');
  // Buy from the lowest buy button so the page has to be scrolled to reach it.
  await scrollDown(page, 400);
  await page.waitForTimeout(100);
  const before = await where(page);
  ok(pos(before) > 100, `${label}: the points screen scrolls (${JSON.stringify(before)})`);
  const btn = await page.evaluateHandle(() => {
    const all = [...document.querySelectorAll('[data-ptbuy]:not([disabled])')];
    const c = document.getElementById('screen-container').getBoundingClientRect();
    return all.find((b) => { const r = b.getBoundingClientRect(); return r.top > c.top + 40 && r.bottom < Math.min(c.bottom, window.innerHeight) - 40; }) || all[all.length - 1];
  });
  // What you see: the card you clicked stays put on screen, frame by frame,
  // and the redraw doesn't replay the screen's slide-in.
  const seen = await btn.evaluate((b) => new Promise((res) => {
    const cards = () => [...document.querySelectorAll('#screen-container .card')];
    const i = cards().indexOf(b.closest('.card'));
    const y0 = cards()[i].getBoundingClientRect().top;
    b.click();
    const shifts = [];
    const t0 = performance.now();
    const tick = () => {
      const c = cards()[i];
      if (c) shifts.push(Math.abs(c.getBoundingClientRect().top - y0));
      if (performance.now() - t0 < 400) requestAnimationFrame(tick);
      else res({ max: Math.round(Math.max(0, ...shifts)), anim: getComputedStyle(document.querySelector('#screen-container > .screen')).animationName });
    };
    requestAnimationFrame(tick);
  }));
  await page.waitForTimeout(100);
  const after = await where(page);
  ok(Math.abs(pos(after) - pos(before)) <= 4, `${label}: buying a point keeps the place (${pos(before)} → ${pos(after)})`);
  ok(seen.max <= 1 && seen.anim === 'none', `${label}: nothing moves on screen when you buy (${JSON.stringify(seen)})`);

  // Advance the week on a scrolled screen.
  await closePopups(page);
  await scrollDown(page, 350);
  await page.waitForTimeout(100);
  const b2 = await where(page);
  await page.evaluate(() => { const g = window.XCD.ui.state.game; g.advanceWeek(); window.XCD.ui.renderShell(); });
  await page.waitForTimeout(250);
  const a2 = await where(page);
  ok(Math.abs(pos(a2) - pos(b2)) <= 4, `${label}: advancing the week keeps the place (${pos(b2)} → ${pos(a2)})`);

  // A different screen starts at the top.
  await closePopups(page);
  await page.evaluate(() => window.XCD.ui.navigate('athlete'));
  await page.waitForTimeout(250);
  const other = await where(page);
  ok(pos(other) === 0, `${label}: a different screen starts at the top (${JSON.stringify(other)})`);
}

// The NIL shop: buying an item changes the cards around it (the item turns
// "owned", an Active perks card appears), but the item's card stays put.
async function shopCheck(page, ok, label) {
  await page.evaluate(() => {
    const X = window.XCD, g = X.ui.state.game;
    X.engine.AthleteLife.state(g).wallet.balance = 99999;
    X.ui.state.currentScreen = 'athlife'; X.ui.renderShell();
    // Phones split Life & NIL into tabs: the shop is on its own tab.
    const t = document.querySelector('[data-ltab="shop"]'); if (t) t.click();
  });
  await page.waitForTimeout(300);
  await closePopups(page);
  const seen = await page.evaluate(() => new Promise((res) => {
    const b = [...document.querySelectorAll('[data-buy]')][1];
    if (!b) { res({ none: true }); return; }
    b.scrollIntoView({ block: 'center' });
    const card = b.closest('.card');
    const title = card.querySelector('h2').textContent;
    const y0 = card.getBoundingClientRect().top;
    b.click();
    const shifts = [];
    const t0 = performance.now();
    const tick = () => {
      const c = [...document.querySelectorAll('#screen-container .card')].find((x) => (x.querySelector('h2') || {}).textContent === title);
      if (c) shifts.push(Math.abs(c.getBoundingClientRect().top - y0));
      if (performance.now() - t0 < 400) requestAnimationFrame(tick);
      else res({ max: Math.round(Math.max(0, ...shifts)), n: shifts.length });
    };
    requestAnimationFrame(tick);
  }));
  ok(!seen.none && seen.n > 0 && seen.max <= 1, `${label}: buying in the NIL shop keeps the shop card in place (${JSON.stringify(seen)})`);
}

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 700 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  await pinRandom(page, 13);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  await athleteChecks(page, ok, 'desktop');
  await shopCheck(page, ok, 'desktop');
  await page.setViewportSize({ width: 390, height: 700 });
  await athleteChecks(page, ok, 'phone');
  await shopCheck(page, ok, 'phone');
  await page.setViewportSize({ width: 1280, height: 700 });

  // Coach mode: a same-screen redraw keeps the place.
  await page.evaluate(() => {
    const X = window.XCD;
    // Any DI program will do.
    const world = X.engine.WorldGenerator.generate(42);
    const sid = Object.values(world.schools).find((s) => (s.division || 'DI') === 'DI').id;
    const g = X.engine.GameState.newGame({ schoolId: sid, seed: 42, world, coachFirstName: 'Test', coachLastName: 'Coach', archetype: 'Developer' });
    X.ui.state.game = g; X.ui.state.currentScreen = 'roster'; X.ui.renderShell();
  });
  const coachOk = await page.evaluate(() => !!(window.XCD.ui.state.game && !window.XCD.ui.state.game.isAthlete()));
  ok(coachOk, 'coach-mode game loads');
  if (coachOk) {
    await page.evaluate(() => { const m = document.getElementById('active-modal'); if (m) m.remove(); });
    await scrollDown(page, 300);
    await page.waitForTimeout(100);
    const b = await where(page);
    await page.evaluate(() => window.XCD.ui.renderShell());
    await page.waitForTimeout(250);
    const a = await where(page);
    ok(pos(b) > 100, `coach roster: the screen scrolls (${pos(b)})`);
    ok(Math.abs(pos(a) - pos(b)) <= 4, `coach roster: a redraw keeps the place (${pos(b)} → ${pos(a)})`);
  }

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-keep-scroll');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-keep-scroll: redrawing a screen keeps your place on the page');
}

run().catch((e) => { console.error(e); process.exit(1); });
