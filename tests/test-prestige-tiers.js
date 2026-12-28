// Prestige Tiers update: blue-blood floors, division ceilings, and the
// title-screen import button's removal.
// Verifies:
//   - The title screen has no Import Save File button
//   - Blue bloods open at or above the 85 floor; DII/DIII open under caps
//   - D.clampPrestige enforces the floor and the caps
//   - The yearly update and the generational-commit bump respect them
//   - A save from before the rules is clamped when loaded
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage();
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(300000);

  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));
  await page.waitForSelector('#btn-new');
  ok(!(await page.$('#btn-import')), 'title screen must not offer Import Save File');
  ok(!(await page.$('#import-file')), 'title screen must not carry the hidden import input');
  ok(!!(await page.$('#btn-load')), 'Load Dynasty stays');
  ok(!(await page.$('#btn-custom')), 'Custom League moved off the title screen (League Editor + New Dynasty league box)');

  await newDynasty(page, { seed: 4242 });

  const r = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const D = window.XCD.data;
    const schools = Object.values(g.world.schools);
    const byName = (n) => schools.find((s) => s.name === n);
    const out = {};
    out.blueBloods = D.BLUE_BLOOD_PROGRAMS.map((n) => ({ n, p: byName(n) && byName(n).prestige, div: byName(n) && byName(n).division }));
    out.maxD2 = Math.max(...schools.filter((s) => s.division === 'DII').map((s) => s.prestige));
    out.maxD3 = Math.max(...schools.filter((s) => s.division === 'DIII').map((s) => s.prestige));

    const d2 = schools.find((s) => s.division === 'DII');
    const d3 = schools.find((s) => s.division === 'DIII');
    const d1 = schools.find((s) => (s.division || 'DI') === 'DI' && !D.BLUE_BLOOD_PROGRAMS.includes(s.name));
    const nau = byName('Northern Arizona');
    out.clamp = {
      d2High: D.clampPrestige(d2, 99), d3High: D.clampPrestige(d3, 99),
      d1High: D.clampPrestige(d1, 99), d1Low: D.clampPrestige(d1, 2),
      bbLow: D.clampPrestige(nau, 40), bbHigh: D.clampPrestige(nau, 120)
    };

    // The yearly update can't push past the bounds, whatever the evidence.
    const saved = schools.map((s) => [s, s.prestige, s.heritage, s.poorSeasons, s.prestigeMomentum]);
    nau.prestige = 85; nau.heritage = 0; nau.poorSeasons = 9; nau.prestigeMomentum = -3.5;
    d2.prestige = 85; d2.prestigeMomentum = 3.5;
    d3.prestige = 75; d3.prestigeMomentum = 3.5;
    const rng = new window.XCD.core.SeededRNG(7);
    for (let i = 0; i < 3; i++) window.XCD.engine.Prestige.yearlyUpdate(g, rng);
    out.afterUpdate = { nau: nau.prestige, d2: d2.prestige, d3: d3.prestige };
    out.allInBounds = schools.every((s) => {
      const [lo, hi] = D.prestigeBounds(s);
      return s.prestige >= lo && s.prestige <= hi;
    });
    saved.forEach(([s, p, h, ps, m]) => { s.prestige = p; s.heritage = h; s.poorSeasons = ps; s.prestigeMomentum = m; s.prestigeHistory = (s.prestigeHistory || []).slice(0, -3); });

    // An old save with out-of-bounds values is clamped on load.
    const json = JSON.parse(JSON.stringify(g.toJSON ? g.toJSON() : g));
    json.world.schools[d2.id].prestige = 97;
    json.world.schools[d3.id].prestige = 92;
    json.world.schools[nau.id].prestige = 41;
    const loaded = window.XCD.engine.GameState.fromJSON(json);
    out.loaded = {
      d2: loaded.world.schools[d2.id].prestige,
      d3: loaded.world.schools[d3.id].prestige,
      nau: loaded.world.schools[nau.id].prestige
    };
    return out;
  });

  r.blueBloods.forEach((b) => ok(b.p >= 85 && b.div === 'DI', `blue blood ${b.n} must open DI at 85+: ${JSON.stringify(b)}`));
  ok(r.blueBloods.length === 8, 'eight blue bloods (the seven named plus BYU)');
  ok(r.maxD2 <= 85, 'DII opens at or under 85: ' + r.maxD2);
  ok(r.maxD3 <= 75, 'DIII opens at or under 75: ' + r.maxD3);
  ok(r.clamp.d2High === 85 && r.clamp.d3High === 75, 'caps: ' + JSON.stringify(r.clamp));
  ok(r.clamp.d1High === 99 && r.clamp.d1Low === 5, 'DI bounds unchanged: ' + JSON.stringify(r.clamp));
  ok(r.clamp.bbLow === 85 && r.clamp.bbHigh === 99, 'blue-blood floor: ' + JSON.stringify(r.clamp));
  ok(r.afterUpdate.nau >= 85, 'a collapsing blue blood holds at 85: ' + JSON.stringify(r.afterUpdate));
  ok(r.afterUpdate.d2 <= 85 && r.afterUpdate.d3 <= 75, 'hot DII/DIII programs stay capped: ' + JSON.stringify(r.afterUpdate));
  ok(r.allInBounds, 'every program stays within its bounds after yearly updates');
  ok(r.loaded.d2 === 85 && r.loaded.d3 === 75 && r.loaded.nau === 85, 'old saves are clamped on load: ' + JSON.stringify(r.loaded));
  console.log(JSON.stringify(r));

  ok(errors.length === 0, 'page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS');
}

run().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
