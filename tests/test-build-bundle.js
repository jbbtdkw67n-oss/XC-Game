// Release bundle (npm run build:www): every script index.html loads is
// joined into www/js/app.js, comments and whitespace stripped.
// Verifies:
//   - the build runs; www/index.html loads one script (the bundle) in place
//     of the ~110 separate tags, and keeps its inline boot script
//   - www/sw.js precaches the bundle, lists none of the separate files, and
//     its cache version carries the bundle's hash
//   - the bundle is smaller than the sources
//   - the game runs from the bundle: a new coach dynasty, three weeks, every
//     menu screen draws, achievements load, no page errors
// Skips (passes) when esbuild isn't installed (run `npm install`).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

const root = path.resolve(__dirname, '..');

async function run() {
  try { require.resolve('esbuild', { paths: [root] }); } catch (e) {
    console.log('PASS test-build-bundle (skipped: esbuild not installed; run npm install)');
    return;
  }
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };

  const log = execFileSync(process.execPath, [path.join(root, 'scripts/build-www.js')], { cwd: root }).toString();
  const www = path.join(root, 'www');
  const html = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
  const sw = fs.readFileSync(path.join(www, 'sw.js'), 'utf8');
  const srcHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const srcFiles = [...srcHtml.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map((m) => m[1]);
  const tags = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map((m) => m[1]);
  const hash = (tags[0] || '').split('?v=')[1] || '';

  ok(/scripts → js\/app\.js/.test(log), 'build log names the bundle: ' + log.trim());
  ok(tags.length === 1 && /^js\/app\.js\?v=[0-9a-f]{10}$/.test(tags[0]), 'www/index.html loads exactly the bundle: ' + tags.join(', '));
  ok(/serviceWorker/.test(html), 'the inline boot script stays in www/index.html');
  ok(sw.includes(`'./js/app.js?v=${hash}'`), 'sw.js precaches the bundle');
  ok(!srcFiles.some((f) => sw.includes(`'./${f}'`)), 'sw.js lists none of the separate script files');
  ok(new RegExp(`CACHE_VERSION = '[^']+-${hash}'`).test(sw), 'the cache version carries the bundle hash');
  const srcBytes = srcFiles.reduce((s, f) => s + fs.statSync(path.join(root, f)).size, 0);
  const bundleBytes = fs.statSync(path.join(www, 'js/app.js')).size;
  ok(bundleBytes < srcBytes * 0.85, `the bundle is smaller than the sources (${bundleBytes} vs ${srcBytes})`);

  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  page.setDefaultTimeout(600000);
  await pinRandom(page, 7);
  await page.goto('file://' + path.join(www, 'index.html'));
  await page.waitForFunction(() => window.XCD && window.XCD.ui && document.querySelector('#root').children.length);
  const smoke = await page.evaluate(() => {
    const X = window.XCD;
    const world = X.engine.WorldGenerator.generate(77);
    const s = Object.values(world.schools).find((x) => (x.division || 'DI') === 'DI');
    const g = X.engine.GameState.newGame({ world, schoolId: s.id, seed: 77, coachFirstName: 'A', coachLastName: 'B', archetype: 'Developer' });
    X.ui.state.game = g;
    for (let i = 0; i < 3; i++) { if (!g.week1Complete()) Object.keys(g.week1).forEach((k) => { g.week1[k] = true; }); g.advanceWeek(); }
    const bad = [];
    X.ui.NAV_ITEMS.forEach((n) => { X.ui.navigate(n.id); if (document.querySelector('.screen-error')) bad.push(n.id); });
    return { week: g.week, bad, ach: X.engine.Achievements.LIST.length, version: X.VERSION };
  });
  ok(smoke.week === 4 && !smoke.bad.length, 'the bundled game plays and every screen draws: ' + JSON.stringify(smoke));
  ok(smoke.ach === 37, 'achievements load from the bundle: ' + smoke.ach);
  ok(!errors.length, 'no page errors from the bundle: ' + errors.slice(0, 3).join(' | '));
  await browser.close();

  if (fails.length) {
    console.log('FAIL test-build-bundle');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-build-bundle');
}

run().catch((e) => { console.error(e); process.exit(1); });
