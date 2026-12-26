#!/usr/bin/env node
/*
 * Performance benchmark (phone performance pass, docs/HS-WORLD-PLAN.md).
 *
 * Plays an Athlete Career in headless Chromium and reports:
 *   - time to create a world
 *   - time per sim week (and the high school races inside it)
 *   - the real autosave: how long it freezes the screen, how long it takes in
 *     total, and how big the stored record is
 *   - save size by section, and memory in use
 *
 * Run before and after a change and compare. Numbers come from this machine's
 * Chromium, not a phone: use them for before/after, and confirm on a device
 * with Safari Web Inspector.
 *
 *   node scripts/bench.js                 one season (default)
 *   node scripts/bench.js --seasons 3     several seasons (save growth)
 *   node scripts/bench.js --seed 7        another world
 *   node scripts/bench.js --json          machine-readable output only
 */
const path = require('path');
const { chromium } = require('playwright');
const { pinRandom, launchOpts } = require('../tests/helpers');

const arg = (name, def) => {
  const i = process.argv.indexOf('--' + name);
  return i > 0 ? process.argv[i + 1] : def;
};
const SEASONS = Number(arg('seasons', 1));
const SEED = Number(arg('seed', 99));
const JSON_ONLY = process.argv.includes('--json');

(async () => {
  const browser = await chromium.launch(Object.assign({ args: ['--enable-precise-memory-info', '--js-flags=--expose-gc'] }, launchOpts()));
  const page = await browser.newPage();
  page.setDefaultTimeout(1800000);
  await pinRandom(page, 777);
  await page.goto('file://' + path.resolve(__dirname, '../index.html'));

  const out = await page.evaluate(async ({ seasons, seed }) => {
    const X = window.XCD, AC = X.engine.AthleteCareer, GS = X.engine.GameState, R = X.engine.Races, SM = X.engine.SaveManager;
    const mb = (n) => +(n / 1048576).toFixed(2);
    const res = { seasons: [] };

    // Count and time the full race engine's high school races.
    const orig = R.simulateRace;
    let hsN = 0, hsMs = 0;
    R.simulateRace = function (gs, meet) {
      const t = performance.now();
      const r = orig.apply(this, arguments);
      if (meet && meet.hs) { hsN++; hsMs += performance.now() - t; }
      return r;
    };

    const spec = AC.defaultSpec();
    spec.stars = 4; spec.hometownState = 'PA'; spec.hometownCity = X.data.REAL_TOWNS.PA[0];
    spec.potential = Math.max(60, AC.previewRatings(spec).overall + 10); spec.sandbox = true;
    let t0 = performance.now();
    const g = GS.newGame({ athleteSpec: spec, seed });
    g.dynastyId = 'bench_' + seed;
    res.createMs = Math.round(performance.now() - t0);

    // One real save, watching the longest gap between 10 ms timer ticks
    // (the longest the screen would freeze).
    async function timedSave() {
      let last = performance.now(), maxGap = 0;
      const iv = setInterval(() => { const n = performance.now(); maxGap = Math.max(maxGap, n - last); last = n; }, 10);
      const t = performance.now();
      const rec = await SM.save(g, 'auto');
      const total = performance.now() - t;
      clearInterval(iv);
      maxGap = Math.max(maxGap, performance.now() - last);
      const stored = rec.dataGz ? rec.dataGz.byteLength : JSON.stringify(rec.data).length;
      return { totalMs: Math.round(total), freezeMs: Math.round(maxGap), storedMB: mb(stored), gzip: !!rec.dataGz };
    }

    // Live memory after garbage collection (leftovers from a save don't count).
    async function heapNow() {
      if (!performance.memory) return null;
      if (window.gc) { window.gc(); await new Promise((r) => setTimeout(r, 50)); window.gc(); }
      return mb(performance.memory.usedJSHeapSize);
    }

    for (let s = 0; s < seasons; s++) {
      const year = g.year;
      const weeks = [];
      let autosaves = 0, autosaveMs = 0;
      while (g.year === year && weeks.length < 40) {
        const w = g.week;
        hsN = 0; hsMs = 0;
        t0 = performance.now();
        g.advanceWeek();
        const simMs = performance.now() - t0;
        // The real autosave call the game makes after every week.
        const t1 = performance.now();
        const wrote = await SM.autoSave(g);
        if (wrote) { autosaves++; autosaveMs += performance.now() - t1; }
        weeks.push({ week: w, simMs: Math.round(simMs), hsRaces: hsN, hsRaceMs: Math.round(hsMs), saved: !!wrote });
      }
      const j = g.toJSON();
      const sections = {};
      Object.keys(j).forEach((k) => { const n = JSON.stringify(j[k] ?? null).length; if (n > 200000) sections[k] = mb(n); });
      Object.keys(j.world || {}).forEach((k) => { const n = JSON.stringify(j.world[k] ?? null).length; if (n > 200000) sections['world.' + k] = mb(n); });
      const sims = weeks.map((x) => x.simMs);
      res.seasons.push({
        year,
        weeks: weeks.length,
        simWeekMs: { avg: Math.round(sims.reduce((a, b) => a + b, 0) / sims.length), max: Math.max(...sims) },
        hsRaces: weeks.reduce((a, x) => a + x.hsRaces, 0),
        autosavesWritten: autosaves,
        autosaveAvgMs: autosaves ? Math.round(autosaveMs / autosaves) : 0,
        jsonMB: mb(JSON.stringify(j).length),
        sections,
        save: await timedSave(),
        heapMB: await heapNow(),
        weekDetail: weeks
      });
    }
    // The save loads back.
    t0 = performance.now();
    const back = await SM.load(g.dynastyId);
    res.loadMs = Math.round(performance.now() - t0);
    res.loadOk = !!(back && back.year === g.year && back.week === g.week);
    await SM.deleteDynasty(g.dynastyId);
    return res;
  }, { seasons: SEASONS, seed: SEED });

  if (JSON_ONLY) {
    console.log(JSON.stringify(out));
  } else {
    console.log(`New world: ${out.createMs} ms`);
    out.seasons.forEach((s) => {
      console.log(`\nSeason ${s.year}: ${s.weeks} weeks`);
      console.log(`  sim week:   avg ${s.simWeekMs.avg} ms, max ${s.simWeekMs.max} ms (${s.hsRaces} full high school races)`);
      console.log(`  autosaves:  ${s.autosavesWritten} of ${s.weeks} weeks wrote (avg ${s.autosaveAvgMs} ms each)`);
      console.log(`  one save:   ${s.save.totalMs} ms total, longest freeze ${s.save.freezeMs} ms, stored ${s.save.storedMB} MB${s.save.gzip ? ' (gzip)' : ' (plain)'}`);
      console.log(`  save JSON:  ${s.jsonMB} MB  ${Object.entries(s.sections).map(([k, v]) => `${k} ${v}`).join(', ')}`);
      console.log(`  memory:     ${s.heapMB} MB`);
    });
    console.log(`\nLoad: ${out.loadMs} ms, ${out.loadOk ? 'OK' : 'FAILED'}`);
  }
  await browser.close();
  process.exit(out.loadOk ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
