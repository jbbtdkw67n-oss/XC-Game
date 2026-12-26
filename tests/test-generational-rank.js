// A generational talent is always the top recruit in their class.
// Verifies, in the engine:
//   - Athlete Career: a runner created as a Generational Talent is #1
//     nationally, in their state and in their region, men and women, across
//     several worlds (before this fix they ranked about 15th-20th)
//   - A CPU generational recruit outranks every non-generational recruit
//   - When a class has both, the player's generational runner stays #1
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage();
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  await pinRandom(page, 9);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  const res = await page.evaluate(() => {
    const X = window.XCD, AC = X.engine.AthleteCareer, Rec = X.engine.Recruiting;
    const out = { player: [], cpu: null, both: null };
    for (const seed of [21, 22, 23, 24]) for (const gender of ['M', 'W']) {
      const spec = AC.defaultSpec();
      spec.gender = gender; spec.appearance.gender = gender; spec.generational = true; spec.sandbox = true;
      const g = X.engine.GameState.newGame({ athleteSpec: spec, seed });
      const me = g.world.recruits[g.playerAthleteId];
      out.player.push({ seed, gender, national: me.nationalRank, state: me.stateRank, region: me.regionalRank, stars: me.starRating });
    }
    // A CPU generational (no player in this class): make a mid-pack recruit
    // generational and re-rank.
    {
      const spec = AC.defaultSpec(); spec.sandbox = true; spec.gender = 'M'; spec.appearance.gender = 'M';
      const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 31 });
      const pool = Object.values(g.world.recruits).filter((r) => r.gender === 'W');
      pool.forEach((r) => { r.generational = false; });
      const pick = pool.slice().sort((a, b) => a.nationalRank - b.nationalRank)[Math.floor(pool.length / 3)];
      pick.generational = true;
      Rec.rerankPool(pool);
      out.cpu = { rank: pick.nationalRank, wasMidPack: true };
    }
    // Both in one class: the player's generational stays on top.
    {
      const spec = AC.defaultSpec(); spec.sandbox = true; spec.generational = true; spec.gender = 'M'; spec.appearance.gender = 'M';
      const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 32 });
      const me = g.world.recruits[g.playerAthleteId];
      const pool = Object.values(g.world.recruits).filter((r) => r.gender === 'M');
      const best = pool.filter((r) => r.id !== me.id).sort((a, b) => a.nationalRank - b.nationalRank)[0];
      best.generational = true;
      best.currentOverall = Math.max(best.currentOverall, me.currentOverall + 8);
      Rec.rerankPool(pool);
      out.both = { me: me.nationalRank, cpu: best.nationalRank };
    }
    return out;
  });

  res.player.forEach((p) => {
    ok(p.national === 1, `generational runner is #1 nationally (${p.gender}, seed ${p.seed}): #${p.national}`);
    ok(p.state === 1 && p.region === 1, `generational runner is #1 in state and region (${p.gender}, seed ${p.seed}): ${p.state}/${p.region}`);
    ok(p.stars === 5, `generational runner is a 5-star (${p.gender}, seed ${p.seed})`);
  });
  ok(res.cpu.rank === 1, 'a CPU generational recruit tops the class: #' + res.cpu.rank);
  ok(res.both.me === 1 && res.both.cpu === 2, 'with two generationals, the player\'s runner stays #1: ' + JSON.stringify(res.both));

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-generational-rank');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-generational-rank: a generational talent is always #1 in the class');
}

run().catch((e) => { console.error(e); process.exit(1); });
