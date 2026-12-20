// Prestige Tiers update, long run (soak: `npm test -- --soak`).
// Simulates 20 seasons in a pinned world and verifies:
//   - Every season: blue bloods stay at 85+, DII stays at or under 85, DIII
//     at or under 75
//   - Summit squeeze (once the world settles, season 8 on): the 90+ club
//     stays small and the 85+ band doesn't flood. Before the squeeze, two
//     dozen DI programs sat at 85+ by season 8 and the top 8 were all 99.
//   - Champion variety in all six title races: several different champions,
//     and no single program monopolizing the title or reigning endlessly
// Thresholds come from a survey of six worlds over 20 seasons (new rules):
// DI 90+ 12-14 and 85+ 19-24 once settled; per title race 6-16 different
// champions, at most 13 titles by one program, longest streak 7. The old
// rules ranged 6-17 different champions, at most 12 titles, streak 8.
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

const SEASONS = 20;

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage();
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(3600000);
  await newDynasty(page, { seed: 31 });

  const res = await page.evaluate((SEASONS) => {
    const g = window.XCD.ui.state.game;
    const D = window.XCD.data;
    const W = D.CALENDAR.WEEKS_PER_YEAR;
    const keys = ['M', 'W', 'DII-M', 'DII-W', 'DIII-M', 'DIII-W'];
    const seasons = [];
    for (let y = 0; y < SEASONS; y++) {
      for (let w = 0; w < W; w++) g.advanceWeek();
      const schools = Object.values(g.world.schools);
      const d1 = schools.filter((s) => (s.division || 'DI') === 'DI').map((s) => s.prestige);
      const nc = g.history.nationalChampions[g.year - 1] || {};
      seasons.push({
        year: g.year - 1,
        outOfBounds: schools.filter((s) => {
          const [lo, hi] = D.prestigeBounds(s);
          return s.prestige < lo || s.prestige > hi;
        }).map((s) => `${s.name} ${s.prestige}`),
        blueBloodMin: Math.min(...D.BLUE_BLOOD_PROGRAMS.map((n) => (schools.find((s) => s.name === n) || { prestige: 0 }).prestige)),
        maxD2: Math.max(...schools.filter((s) => s.division === 'DII').map((s) => s.prestige)),
        maxD3: Math.max(...schools.filter((s) => s.division === 'DIII').map((s) => s.prestige)),
        n90: d1.filter((p) => p >= 90).length,
        n85: d1.filter((p) => p >= 85).length,
        champs: keys.map((k) => (nc[k] ? nc[k].team : null))
      });
    }
    return seasons;
  }, SEASONS);

  res.forEach((s, i) => {
    ok(!s.outOfBounds.length, `${s.year}: programs out of bounds: ${s.outOfBounds.slice(0, 5).join(', ')}`);
    ok(s.blueBloodMin >= 85, `${s.year}: a blue blood fell below 85 (${s.blueBloodMin})`);
    ok(s.maxD2 <= 85 && s.maxD3 <= 75, `${s.year}: division caps broken (DII ${s.maxD2}, DIII ${s.maxD3})`);
    if (i >= 7) {
      ok(s.n90 <= 16, `${s.year}: the 90+ club grew to ${s.n90} DI programs (squeeze target ~12)`);
      ok(s.n85 <= 25, `${s.year}: ${s.n85} DI programs at 85+ (squeeze target ~20)`);
    }
  });

  const labels = ['DI men', 'DI women', 'DII men', 'DII women', 'DIII men', 'DIII women'];
  const variety = labels.map((label, k) => {
    const seq = res.map((s) => s.champs[k]).filter(Boolean);
    const count = {};
    seq.forEach((t) => { count[t] = (count[t] || 0) + 1; });
    let streak = 0, run = 0;
    seq.forEach((t, j) => { run = j && seq[j - 1] === t ? run + 1 : 1; streak = Math.max(streak, run); });
    const top = Object.entries(count).sort((a, b) => b[1] - a[1])[0] || ['-', 0];
    return { label, crowned: seq.length, distinct: Object.keys(count).length, top: `${top[0]} ${top[1]}`, topN: top[1], streak };
  });
  variety.forEach((v) => {
    ok(v.crowned === SEASONS, `${v.label}: a champion every season (${v.crowned}/${SEASONS})`);
    ok(v.distinct >= 5, `${v.label}: only ${v.distinct} different champions in ${SEASONS} seasons`);
    ok(v.topN <= 14, `${v.label}: one program won ${v.topN} of ${SEASONS} titles (${v.top})`);
    ok(v.streak <= 8, `${v.label}: a ${v.streak}-year title streak`);
  });

  console.log('prestige by season (DI 90+ / DI 85+ / top DII / top DIII):',
    res.map((s) => `${s.n90}/${s.n85}/${s.maxD2}/${s.maxD3}`).join(' '));
  variety.forEach((v) => console.log(`${v.label}: ${v.distinct} different champions, most titles ${v.top}, longest streak ${v.streak}`));

  ok(errors.length === 0, 'page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL');
    fails.forEach((f) => console.log(' - ' + f));
    process.exit(1);
  }
  console.log('PASS');
}

run().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
