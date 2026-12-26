// Athlete Career romance storylines use he or she for the runner's partner,
// never "they". Verifies, in the engine:
//   - A male runner's partner is a woman: a woman's name, she/her in every
//     stage and outcome of the romance storyline
//   - A female runner's partner is a man: he/him (romanceW)
//   - The shared breakup storyline carries the partner and fills {Ps} etc.
//     with the right pronoun for either runner
//   - An older save whose story vars lack the partner's gender still reads
//     right (falls back to the opposite of the runner's gender)
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage();
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  await pinRandom(page, 5);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  const res = await page.evaluate(() => {
    const X = window.XCD, AC = X.engine.AthleteCareer, L = X.engine.AthleteLife, D = X.data.ATHLETE_CAREER;
    const story = (k) => D.STORYLINES.find((s) => s.key === k);
    // Every piece of text a storyline can show: stage text, choice labels,
    // hints, and every effect/outcome line.
    const texts = (def) => {
      const out = [];
      Object.values(def.stages).forEach((st) => {
        out.push(st.title, st.text);
        (st.choices || []).forEach((c) => {
          out.push(c.label, c.hint, c.fx && c.fx.text);
          (c.outcomes || []).forEach((o) => out.push(o.fx && o.fx.text));
        });
      });
      return out.filter(Boolean);
    };
    const out = {};
    for (const gender of ['M', 'W']) {
      const spec = AC.defaultSpec();
      spec.gender = gender; spec.appearance.gender = gender; spec.sandbox = true;
      const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: gender === 'M' ? 11 : 12 });
      const rng = new X.core.SeededRNG(3);
      const key = gender === 'M' ? 'romance' : 'romanceW';
      const p = L._present(g, 'story', key, 'start', rng, null);
      const vars = p.vars;
      const filled = texts(story(key)).map((t) => L._fill(g, t, vars));
      // The breakup carries the partner from the romance.
      const carried = { partner: vars.partner, partnerG: vars.partnerG };
      const breakup = texts(story('breakup')).map((t) => L._fill(g, t, carried));
      // An older save: the partner's gender was never stored.
      const legacy = L._fill(g, '{Ps} called. Tell {po} about {pp} race.', { partner: vars.partner });
      out[gender] = { partner: vars.partner, partnerG: vars.partnerG, filled, breakup, legacy };
    }
    return out;
  });

  const theyRe = /\b(they|them|their|theirs|they're|themself|themselves)\b/i;
  // "their doghouse" is the coach's, not the partner's.
  const partnerThey = (line) => theyRe.test(line.replace(/in their doghouse/, ''));
  for (const [g, r] of Object.entries(res)) {
    const want = g === 'M' ? /\b(she|her)\b/i : /\b(he|him|his)\b/i;
    const wrong = g === 'M' ? /\b(he|him|his)\b/i : /\b(she|her|hers)\b/i;
    ok(r.partnerG === (g === 'M' ? 'W' : 'M'), `${g} runner: partner gender stored (${r.partnerG})`);
    const bad = r.filled.filter(partnerThey);
    ok(!bad.length, `${g} runner: romance never says they/them: ${bad.slice(0, 3).join(' | ')}`);
    ok(r.filled.some((t) => want.test(t)), `${g} runner: romance uses the right pronoun`);
    const wrongLines = r.filled.filter((t) => wrong.test(t));
    ok(!wrongLines.length, `${g} runner: romance has no wrong-gender pronoun: ${wrongLines.slice(0, 2).join(' | ')}`);
    const badB = r.breakup.filter(partnerThey);
    ok(!badB.length, `${g} runner: breakup never says they/them: ${badB.slice(0, 3).join(' | ')}`);
    ok(r.breakup.some((t) => want.test(t)), `${g} runner: breakup uses the right pronoun: ${r.breakup[1]}`);
    ok(!r.breakup.some((t) => /\{\w+\}/.test(t)), `${g} runner: no unfilled tokens in the breakup`);
    ok(r.legacy === (g === 'M' ? 'She called. Tell her about her race.' : 'He called. Tell him about his race.'), `${g} runner: older save falls back right: ${r.legacy}`);
  }
  const womensNames = ['Emma', 'Olivia', 'Sophia', 'Mia', 'Ava', 'Chloe', 'Grace', 'Lily', 'Hannah', 'Maya', 'Zoe', 'Natalie', 'Leah', 'Sofia', 'Jasmine', 'Claire', 'Elena', 'Brooke', 'Kayla', 'Nora'];
  ok(womensNames.includes(res.M.partner), 'a male runner\'s partner has a woman\'s name: ' + res.M.partner);

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-romance-pronouns');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-romance-pronouns: partners are he or she, never they');
}

run().catch((e) => { console.error(e); process.exit(1); });
