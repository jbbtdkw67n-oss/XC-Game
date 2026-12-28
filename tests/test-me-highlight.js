// Athlete Career "You" highlighting: only the player's own runner is marked.
// A recruit who shares the runner's exact name must not turn gold.
// Verifies, through the real UI:
//   - Recruit Rankings: the player's row (and name) is highlighted; the
//     same-named twin's row and name are not
//   - Same on the phone card layout
//   - A plain (non-link) name rendered by UI.personName for the twin is not
//     highlighted, while the player's is
//   - Free text with no owner (a news-style sentence) still highlights
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function check(page, label) {
  return page.evaluate((label) => {
    const X = window.XCD, g = X.ui.state.game;
    const me = g.playerAthleteId, twin = window.__twinId;
    const marked = [...document.querySelectorAll('.me-name, .me-hl, tr.me-row, .m-card.me-row')];
    const ownerOf = (el) => {
      const o = el.closest('[data-row-id], [data-ath], [data-rec], [data-pid]');
      return o ? (o.dataset.rowId || o.dataset.ath || o.dataset.rec || o.dataset.pid) : null;
    };
    const onTwin = marked.filter((el) => ownerOf(el) === twin).length;
    const onMe = marked.filter((el) => ownerOf(el) === me).length;
    // Independent of row ids: of the rows showing the shared name, exactly
    // one (yours) may carry any highlight.
    const name = g.world.recruits[me].fullName;
    const rows = [...document.querySelectorAll('#rk-table tr, #rk-table .m-card')].filter((x) => x.textContent.includes(name));
    const lit = rows.filter((x) => x.matches('.me-row') || x.querySelector('.me-name, .me-hl')).length;
    return { label, onTwin, onMe, rows: rows.length, lit };
  }, label);
}

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  await pinRandom(page, 77);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // An athlete game, with one CPU recruit in the same class renamed to the
  // player's exact name, ranked right next to them.
  await page.evaluate(() => {
    const X = window.XCD, AC = X.engine.AthleteCareer;
    const spec = AC.defaultSpec();
    spec.sandbox = true;
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 77 });
    const me = g.world.recruits[g.playerAthleteId];
    const twin = Object.values(g.world.recruits)
      .find((r) => r.id !== me.id && r.gender === me.gender && r.source === 'HS' && (r.gradYear || 0) === (me.gradYear || 0));
    twin.firstName = me.firstName; twin.lastName = me.lastName;
    if ('fullName' in twin && Object.getOwnPropertyDescriptor(twin, 'fullName') && Object.getOwnPropertyDescriptor(twin, 'fullName').writable) twin.fullName = me.fullName;
    window.__twinId = twin.id;
    X.ui.state.game = g;
    X.ui.state.currentScreen = 'athclass';
    X.ui.renderShell();
  });
  await page.waitForSelector('#rk-table');
  const names = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    return [g.world.recruits[g.playerAthleteId].fullName, g.world.recruits[window.__twinId].fullName];
  });
  ok(names[0] === names[1], 'the twin has the player\'s exact name: ' + names);

  // Put both rows on screen: search for the shared last name.
  await page.fill('#rk-search', names[0].split(' ').slice(-1)[0]);
  await page.waitForTimeout(150);
  const twinRow = await page.evaluate(() => !!document.querySelector(`#rk-table [data-row-id="${window.__twinId}"]`));
  ok(twinRow, 'the twin\'s row is on screen');
  let r = await check(page, 'desktop rankings');
  ok(r.onMe > 0, 'the player\'s row is highlighted: ' + JSON.stringify(r));
  ok(r.onTwin === 0, 'the same-named twin is not highlighted: ' + JSON.stringify(r));
  ok(r.rows >= 2 && r.lit === 1, 'of the rows with the shared name, only one is highlighted: ' + JSON.stringify(r));

  // Phone layout (card list).
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.XCD.ui.renderShell());
  await page.waitForSelector('#rk-table');
  await page.fill('#rk-search', names[0].split(' ').slice(-1)[0]);
  await page.waitForTimeout(150);
  r = await check(page, 'phone rankings');
  ok(r.onTwin === 0, 'phone: the twin is not highlighted: ' + JSON.stringify(r));
  ok(r.rows >= 2 && r.lit === 1, 'phone: of the cards with the shared name, only one is highlighted: ' + JSON.stringify(r));
  ok(r.onMe > 0, 'phone: the player is highlighted: ' + JSON.stringify(r));
  await page.setViewportSize({ width: 1280, height: 900 });

  // Plain names from UI.personName, and ownerless free text.
  const plain = await page.evaluate(async () => {
    const X = window.XCD, UI = X.ui, g = UI.state.game;
    const me = g.world.recruits[g.playerAthleteId], twin = g.world.recruits[window.__twinId];
    const box = document.createElement('div');
    box.id = 'hl-probe';
    box.innerHTML = `
      <div id="p-me">${UI.personName(g, 'ath', me.id, me.fullName, { link: false })}</div>
      <div id="p-twin">${UI.personName(g, 'ath', twin.id, twin.fullName, { link: false })}</div>
      <div id="p-free">Headline: ${me.fullName} wins the invitational.</div>`;
    document.getElementById('root').appendChild(box);
    UI.highlightMe();
    const hl = (sel) => !!document.querySelector(`${sel} .me-name, ${sel} .me-hl`);
    const out = { me: hl('#p-me'), twin: hl('#p-twin'), free: hl('#p-free') };
    box.remove();
    return out;
  });
  ok(plain.me, 'a plain name for the player is highlighted');
  ok(!plain.twin, 'a plain name for the twin is not highlighted');
  ok(plain.free, 'ownerless free text with the player\'s name still highlights');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-me-highlight');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-me-highlight: only the player\'s runner is highlighted');
}

run().catch((e) => { console.error(e); process.exit(1); });
