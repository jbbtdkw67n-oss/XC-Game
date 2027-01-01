// "Needs you now": one to-do list at the top of the Dashboard. It merges the
// weekly steps (training, recruiting), the Week 1 season setup and the other
// live decisions, in the order the Advance button enforces, marks the step
// the button does next, and replaces the old separate Week 1 card. The
// Dashboard's Inbox card no longer repeats the decisions.
const { chromium, devices } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };

  /* ---------- Desktop ---------- */
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  await newDynasty(page, { seed: 157 });
  const dash = () => page.evaluate(() => window.XCD.ui.navigate('dashboard'));
  const read = () => page.evaluate(() => {
    const card = document.querySelector('#needs-now');
    const rows = card ? [...card.querySelectorAll('.nn-row')] : [];
    const next = card && card.querySelector('.nn-row.next');
    return {
      first: (document.querySelector('#screen-container .card') || {}).id,
      week1: !!(card && card.classList.contains('week1-card')),
      calm: !!(card && card.classList.contains('calm')),
      titles: rows.map((r) => r.querySelector('.nn-title').textContent.replace('Next', '').trim()),
      marks: rows.map((r) => r.querySelector('.nn-mark').textContent.trim()),
      next: next ? next.querySelector('.nn-title').textContent.replace('Next', '').trim() : null,
      nextPrimary: !!(next && next.querySelector('.nn-act .btn.primary')),
      nexts: card ? card.querySelectorAll('.nn-row.next').length : 0,
      text: card ? card.textContent : '',
      oldCards: document.querySelectorAll('#screen-container .card.week1-card:not(#needs-now)').length,
      inboxDecisions: document.querySelectorAll('.inbox-card .inbox-decision, .inbox-card .mi-go').length
    };
  });

  await dash();
  let s = await read();
  ok(s.first === 'needs-now', 'Needs you now is the first card on the Dashboard: ' + s.first);
  ok(s.week1 && s.oldCards === 0, 'Week 1 setup lives inside Needs you now, with no separate Week 1 card');
  ok(s.titles[0] === "Confirm this week's training plan" && s.titles[1] === 'Work your recruiting board',
    'weekly steps come first, in the Advance order: ' + s.titles.join(' | '));
  ok(s.next === "Confirm this week's training plan" && s.nexts === 1 && s.nextPrimary, 'training is the one Next step, with a primary button');
  ok(s.marks.join() === '1,2,3,4,5,6', 'gating steps are numbered in order: ' + s.marks.join());
  ok(/Week 1 — Season Setup/.test(s.text) && /Week 2 is locked/.test(s.text), 'the setup group says Week 2 is locked');
  ok(!/progression/i.test(s.text), 'a first season lists no progression report to review');
  ok(s.inboxDecisions === 0, 'the Dashboard Inbox card no longer repeats the live decisions');

  // The card's links go where the Inbox's do.
  await page.click('#needs-now [data-nn-go="training"]');
  ok(await page.evaluate(() => window.XCD.ui.state.currentScreen) === 'training', 'the Training button opens Training');

  // Training done: recruiting is Next. Recruiting done: the first open setup task is.
  await page.evaluate(() => { window.XCD.ui.state.game.weeklyFlow.trainingConfirmed = true; });
  await dash(); s = await read();
  ok(s.next === 'Work your recruiting board', 'after training, recruiting is Next: ' + s.next);
  await page.evaluate(() => { window.XCD.ui.state.game.weeklyFlow.recruitingDone = true; });
  await dash(); s = await read();
  ok(s.next === 'Finalize your roster' && s.nextPrimary, 'after recruiting, the first setup task is Next: ' + s.next);
  await page.click('#w1-roster');
  s = await read();
  ok(/Done: Roster/.test(s.text) && !s.titles.includes('Finalize your roster'), 'a finished setup task folds into the Done line');

  // An empty assistant chair in Week 1 is listed once, as the setup task.
  const dup = await page.evaluate(() => {
    const g = window.XCD.ui.state.game; const sch = g.getPlayerSchool();
    const keep = sch.assistantId; sch.assistantId = null;
    window.XCD.ui.navigate('dashboard');
    const titles = [...document.querySelectorAll('#needs-now .nn-title')].map((t) => t.textContent);
    sch.assistantId = keep; window.XCD.ui.navigate('dashboard');
    return { hire: titles.filter((t) => /Hire an assistant/.test(t)).length, chair: titles.filter((t) => /assistant chair/.test(t)).length };
  });
  ok(dup.hire === 1 && dup.chair === 0, 'an empty assistant chair shows once during setup: ' + JSON.stringify(dup));

  // Setup confirmed and the week handled: the calm state, and no Week 1 class.
  await page.evaluate(() => Object.assign(window.XCD.ui.state.game.week1, { scheduleFinalized: true, staffConfirmed: true }));
  await dash();
  await page.click('#w1-confirm');
  s = await read();
  ok(s.calm && !s.week1 && /Nothing needs you right now/.test(s.text) && /Week 2/.test(s.text), 'with nothing left, the card says so and names the next week');
  ok(errors.length === 0, 'desktop page errors: ' + errors.join(' | '));

  /* ---------- Phone: top of Home, and the gold button agrees ---------- */
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const phone = await ctx.newPage();
  const perrs = [];
  wireErrors(phone, perrs);
  await newDynasty(phone, { seed: 157 });
  await phone.evaluate(() => window.XCD.ui.navigate('dashboard'));
  const p1 = await phone.evaluate(() => {
    const home = document.querySelector('.m-home');
    const card = document.querySelector('#needs-now');
    return {
      firstInHome: !!(home && home.firstElementChild === card),
      next: (card.querySelector('.nn-row.next .nn-title') || {}).textContent || '',
      fab: (document.querySelector('.m-fab-label strong') || {}).textContent
    };
  });
  ok(p1.firstInHome, 'on a phone the card is the first thing on Home');
  ok(/training plan/.test(p1.next) && p1.fab === 'Training first', 'Next matches the gold button: ' + JSON.stringify(p1));
  await phone.evaluate(() => {
    const g = window.XCD.ui.state.game;
    Object.assign(g.weeklyFlow, { trainingConfirmed: true, recruitingDone: true });
    Object.assign(g.week1, { progressionReviewed: true, rosterConfirmed: true, scheduleFinalized: true, staffConfirmed: true, setupConfirmed: true });
    window.XCD.ui.navigate('dashboard');
  });
  const p2 = await phone.evaluate(() => ({
    calm: !!document.querySelector('#needs-now.calm'),
    fab: (document.querySelector('.m-fab-label strong') || {}).textContent
  }));
  ok(p2.calm && p2.fab === 'Advance', 'nothing left: calm card and the button says Advance: ' + JSON.stringify(p2));
  ok(perrs.length === 0, 'phone page errors: ' + perrs.join(' | '));

  await browser.close();
  if (fails.length) {
    console.error('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS test-needs-now');
}

run().catch((e) => { console.error('FAIL (crash)', e); process.exit(1); });
