// Loading a dynasty never locks the player out.
// Verifies:
//   - A coaching save whose player school id no longer points at a school
//     (head coach or assistant) is repaired on load from the coach's seat,
//     and a missing player coach id is recovered from the coach flagged as
//     the player; a healthy save is left alone
//   - The shell draws with no player school at all ("Between jobs")
//   - A screen that throws while drawing shows an error card with what broke,
//     and the rest of the game (the menu, other screens) still works
const { chromium } = require('playwright');
const { wireErrors, launchOpts } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(300000);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  const eng = await page.evaluate(() => {
    const X = window.XCD, GS = X.engine.GameState;
    const out = {};
    const make = (role) => {
      const world = X.engine.WorldGenerator.generate(5);
      const sid = Object.values(world.schools).find((s) => s.division === 'DI').id;
      return GS.newGame({ world, schoolId: sid, coachFirstName: 'Lily', coachLastName: 'Test', archetype: 'Recruiter', startRole: role, seed: 5 });
    };
    const round = (g, mut) => { const o = JSON.parse(JSON.stringify(g.toJSON())); mut(o); return GS.fromJSON(o); };
    for (const role of ['Head', 'Assistant']) {
      const g = make(role);
      const sid = g.playerSchoolId, cid = g.playerCoachId;
      const healthy = round(g, () => {});
      const lost = round(g, (o) => { o.playerSchoolId = 'gone'; });
      const noCoach = round(g, (o) => { o.playerCoachId = 'gone'; });
      out[role] = {
        role: g.playerRole,
        healthy: healthy.playerSchoolId === sid && healthy.playerCoachId === cid && healthy.playerRole === role,
        repaired: lost.playerSchoolId === sid && !!lost.getPlayerSchool() && lost.playerRole === role,
        coachBack: noCoach.playerCoachId === cid && !!noCoach.getPlayerCoach()
      };
    }
    window.__g = make('Assistant');
    return out;
  });
  ['Head', 'Assistant'].forEach((r) => {
    const e = eng[r];
    ok(e.role === r, `${r}: the dynasty starts in that role: ${e.role}`);
    ok(e.healthy, `${r}: a healthy save loads unchanged`);
    ok(e.repaired, `${r}: a missing player school is repaired from the coach's seat`);
    ok(e.coachBack, `${r}: a missing player coach is recovered`);
  });

  // The shell with no player school, and a screen that throws.
  const ui = await page.evaluate(() => {
    const UI = window.XCD.ui;
    const g = window.__g;
    UI.state.game = g;
    const out = {};
    const keep = g.playerSchoolId;
    g.playerSchoolId = 'gone';
    try { UI.state.currentScreen = 'news'; UI.renderShell(); out.shell = !!document.getElementById('btn-advance-week'); } catch (e) { out.shell = 'threw: ' + e.message; }
    g.playerSchoolId = keep;
    const real = UI.screens.dashboard.render;
    UI.screens.dashboard.render = () => { const school = undefined; return school.name; };
    try { UI.state.currentScreen = 'dashboard'; UI.renderShell(); out.card = !!document.querySelector('.screen-error'); out.detail = (document.querySelector('.screen-error-detail') || {}).textContent || ''; } catch (e) { out.card = 'threw: ' + e.message; }
    UI.screens.dashboard.render = real;
    try { UI.navigate('roster'); out.other = !document.querySelector('.screen-error') && !!document.querySelector('#screen-container .screen'); } catch (e) { out.other = 'threw: ' + e.message; }
    return out;
  });
  ok(ui.shell === true, 'the shell draws with no player school: ' + ui.shell);
  ok(ui.card === true && /name/.test(ui.detail), 'a screen that throws shows an error card with what broke: ' + JSON.stringify(ui));
  ok(ui.other === true, 'other screens still work after one fails: ' + ui.other);

  // The thrown screen is caught (logged, not an uncaught page error).
  ok(errors.filter((e) => !/name/.test(e)).length === 0, 'no other page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-load-resilience');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-load-resilience');
}
run().catch((e) => { console.error(e); process.exit(1); });
