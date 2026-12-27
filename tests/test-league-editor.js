// League Editor, saved leagues, the New Dynasty league box and real colors.
// Verifies:
//   - Every school in the world has real colors (no hash-palette leftovers),
//     Washburn included, and older saves move to them on load (colors a
//     player chose are kept)
//   - Custom League is gone from the home screen
//   - Engine: team/mascot/color/conference renames apply, revert cleanly,
//     keep conference tiers and DII/DIII regions, rename the champion
//     ledgers, survive save/load without duplicating schools
//   - Saved leagues: per-dynasty choice, Standard, default, delete fallback,
//     export/import round trip; a dynasty's league link wins over them
//   - League/division/award names swap into on-screen text
//   - iPhone UI: Settings card → editor → General field, conference rename,
//     team sheet with shades grid, spectrum sliders and hex; New league,
//     Use in this dynasty, paste import; no page errors, no <select> lost
//   - New Dynasty: Standard and a league link (served locally) from the
//     League box; the athlete Review step has the box too
//   - Everything persists across a page reload
const { chromium, devices } = require('playwright');
const path = require('path');
const { newDynasty, walkCoachWizard, skipTutorial, settlePopups, wireErrors, launchOpts } = require('./helpers');

const INDEX = 'file://' + path.resolve(__dirname, '../index.html');

// Opens the League Editor the way a player would — from the side menu (the
// phone drawer) or the Settings card — and reports where the game landed.
async function openEditor(page, via) {
  if (via === 'menu') {
    if (await page.$('#btn-menu')) { await page.click('#btn-menu'); await page.waitForTimeout(250); }
    await page.click('#sidebar [data-nav="leagueEditor"]');
  } else {
    await page.evaluate(() => window.XCD.ui.navigate('settings'));
    await page.waitForSelector('#set-league-editor');
    await page.click('#set-league-editor');
  }
  await page.waitForTimeout(250);
  return page.evaluate(() => ({
    screen: window.XCD.ui.state.currentScreen,
    open: !!document.querySelector('#screen-container .le-screen'),
    title: (document.getElementById('m-title') || {}).textContent || ''
  }));
}

async function run() {
  const browser = await chromium.launch(launchOpts());
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  const errors = [];
  const ctx = await browser.newContext({ ...devices['iPhone 15'], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  wireErrors(page, errors);
  page.setDefaultTimeout(60000);
  await page.addInitScript(() => {
    window.__selDestroyed = [];
    window.addEventListener('change', (e) => {
      const t = e.target;
      if (t && t.tagName === 'SELECT' && !t.isConnected) window.__selDestroyed.push(t.id || t.className);
    });
  });

  // ---- 1) Real colors everywhere + home screen ----
  await page.goto(INDEX);
  ok(!(await page.$('#btn-custom')), 'home screen should no longer have a Custom League button');
  const colors = await page.evaluate(() => {
    const D = window.XCD.data;
    const w = window.XCD.engine.WorldGenerator.generate(11);
    const names = Object.values(w.schools).map((s) => s.name);
    const missing = names.filter((n) => !D.SCHOOL_META[n] && !D.SCHOOL_COLORS[n]);
    const bad = names.filter((n) => !D.schoolMeta(n).colors.every((c) => /^#[0-9a-f]{6}$/i.test(c)));
    const stale = Object.keys(D.SCHOOL_COLORS).filter((n) => !names.includes(n));
    return { total: names.length, missing, bad, stale, washburn: D.schoolMeta('Washburn').colors, lehigh: D.schoolMeta('Lehigh').colors };
  });
  ok(colors.total > 700, 'world should have 700+ schools, got ' + colors.total);
  ok(!colors.missing.length, 'schools without real colors: ' + colors.missing.join(', '));
  ok(!colors.bad.length, 'schools with malformed colors: ' + colors.bad.join(', '));
  ok(!colors.stale.length, 'color entries for schools not in the game: ' + colors.stale.join(', '));
  ok(colors.washburn.join() === '#003da5,#ffffff', 'Washburn should be blue and white: ' + colors.washburn);
  ok(colors.lehigh.join() === '#653819,#ffffff', 'Lehigh should be brown and white: ' + colors.lehigh);

  // ---- 2) A coach dynasty on the phone ----
  await newDynasty(page, { seed: 5 });
  await settlePopups(page);

  // Engine checks run inside the page against the live dynasty.
  const eng = await page.evaluate(() => {
    const out = {};
    const D = window.XCD.data;
    const LE = window.XCD.engine.LeagueEdits;
    const GS = window.XCD.engine.GameState;
    const g = window.XCD.ui.state.game;
    const find = (n) => Object.values(g.world.schools).find((s) => (s.leagueBase ? s.leagueBase.name : s.name) === n);
    const ore = find('Oregon');
    const big10 = Object.values(g.world.schools).filter((s) => s.conference === 'Big Ten').length;
    const dii = Object.values(g.world.schools).find((s) => s.division === 'DII');
    out.diiRegion = D.ncaaRegionFor(dii);
    out.diiConf = dii.conference;
    const tier = D.CONFERENCES['Big Ten'].tier;
    // Champion ledgers that name Oregon and the Big Ten.
    g.history.conferenceChampions = { 2025: { 'Big Ten-M': 'Oregon', 'SEC-W': 'Arkansas' } };
    g.history.confIndivChampions = { 2025: { 'Big Ten-M': { name: 'Runner Oregon', school: 'Oregon' } } };
    g.history.nationalChampions = { 2025: { 'DI-M': { team: 'Oregon', conference: 'Big Ten' } } };

    const id = LE.defaultId();
    LE.update(id, {
      leagueName: 'National Collegiate League',
      divisions: { DI: 'Premier Division' },
      conferences: { 'Big Ten': 'Heartland League', [out.diiConf]: 'Test Conference' },
      awards: { runnerOfYear: 'Golden Spikes' },
      teams: { Oregon: { name: 'Cascadia', mascot: 'Fighting Firs', colors: ['#0b5d3b', '#f4c20d'] } }
    });
    LE.applyGame(g);
    out.oreName = ore.name; out.oreMascot = ore.mascot; out.oreColors = ore.colors.join(); out.oreKit = ore.kit.primary;
    out.oreConf = ore.conference;
    out.heartland = Object.values(g.world.schools).filter((s) => s.conference === 'Heartland League').length;
    out.big10Before = big10;
    out.tierKept = D.CONFERENCES['Heartland League'] && D.CONFERENCES['Heartland League'].tier === tier;
    out.diiRegionAfter = D.ncaaRegionFor(dii);
    out.label = D.DIVISIONS.DI.label;
    out.ledgerConf = JSON.stringify(g.history.conferenceChampions[2025]);
    out.ledgerIndiv = JSON.stringify(g.history.confIndivChampions[2025]);
    out.ledgerNat = JSON.stringify(g.history.nationalChampions[2025]);
    out.textSwap = window.XCD.ui.leagueText('NCAA Division I Championships · Runner of the Year');
    // Applying twice changes nothing more.
    LE.applyGame(g);
    out.twice = ore.name === 'Cascadia' && JSON.stringify(g.history.conferenceChampions[2025]) === out.ledgerConf;

    // Save/load round trip: names kept, no duplicate "Oregon" added back.
    const count = Object.keys(g.world.schools).length;
    const g2 = GS.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    out.reloadCount = Object.keys(g2.world.schools).length === count;
    out.reloadName = Object.values(g2.world.schools).some((s) => s.name === 'Cascadia') &&
      !Object.values(g2.world.schools).some((s) => s.name === 'Oregon');

    // Standard: this dynasty shows real names while the league keeps them.
    g.leagueId = LE.STANDARD;
    LE.applyGame(g);
    out.stdName = ore.name; out.stdBase = !!ore.leagueBase; out.stdConf = ore.conference; out.stdLabel = D.DIVISIONS.DI.label;
    out.ledgerBack = JSON.stringify(g.history.conferenceChampions[2025]);
    out.stdColors = ore.colors.join() === D.schoolMeta('Oregon').colors.join();

    // A second saved league for just this dynasty; deleting it falls back.
    const second = LE.create('Fantasy', { teams: { Oregon: { name: 'Duckburg' } } });
    g.leagueId = second.id;
    LE.applyGame(g);
    out.second = ore.name;
    LE.remove(second.id);
    LE.applyGame(g);
    out.afterDelete = ore.name;
    g.leagueId = null;
    LE.applyGame(g);

    // Export → import round trip.
    const spec = LE.exportSpec(LE.get(id));
    const back = LE.importText(JSON.stringify(spec));
    out.roundTrip = back.ok && JSON.stringify(back.edits) === JSON.stringify(LE.get(id).edits);
    out.badImport = LE.importText('not json').ok === false;

    // Old saves: a school still in its old hash-palette colors moves to the
    // real ones; a school a player recolored keeps its colors.
    // (Simulated on a copy of the save, so the live dynasty is untouched.)
    const saved = JSON.parse(JSON.stringify(g.toJSON()));
    const raw = saved.world.schools;
    const pick = (n) => (Array.isArray(raw) ? raw : Object.values(raw)).find((s) => s.name === n);
    pick('Washburn').colors = D.legacyFallbackColors('Washburn').slice();
    pick('Furman').colors = ['#123456', '#abcdef'];
    const g3 = GS.fromJSON(saved);
    const w3 = Object.values(g3.world.schools).find((s) => s.name === 'Washburn');
    const f3 = Object.values(g3.world.schools).find((s) => s.name === 'Furman');
    out.washMigrated = w3.colors.join() === '#003da5,#ffffff' && w3.kit.primary === '#003da5';
    out.furKept = f3.colors.join() === '#123456,#abcdef';
    return out;
  });
  ok(eng.oreName === 'Cascadia' && eng.oreMascot === 'Fighting Firs', `team rename/mascot: ${eng.oreName} / ${eng.oreMascot}`);
  ok(eng.oreColors === '#0b5d3b,#f4c20d' && eng.oreKit === '#0b5d3b', 'team colors + kit: ' + eng.oreColors);
  ok(eng.oreConf === 'Heartland League' && eng.heartland === eng.big10Before && eng.big10Before > 10, `conference rename moved every team: ${eng.heartland}/${eng.big10Before}`);
  ok(eng.tierKept, 'a renamed conference keeps its tier');
  ok(eng.diiRegionAfter === eng.diiRegion, `DII region unchanged after its conference is renamed: ${eng.diiRegion} → ${eng.diiRegionAfter}`);
  ok(eng.label === 'Premier Division', 'division label: ' + eng.label);
  ok(eng.ledgerConf === JSON.stringify({ 'Heartland League-M': 'Cascadia', 'SEC-W': 'Arkansas' }), 'conference champions ledger renamed: ' + eng.ledgerConf);
  ok(/"name":"Runner Oregon"/.test(eng.ledgerIndiv) && /"school":"Cascadia"/.test(eng.ledgerIndiv) && /Heartland League-M/.test(eng.ledgerIndiv),
    'individual ledger: school renamed, athlete name untouched: ' + eng.ledgerIndiv);
  ok(/"team":"Cascadia"/.test(eng.ledgerNat) && /"conference":"Heartland League"/.test(eng.ledgerNat), 'national ledger renamed: ' + eng.ledgerNat);
  ok(eng.textSwap === 'National Collegiate League Premier Division Championships · Golden Spikes', 'text swap: ' + eng.textSwap);
  ok(eng.twice, 'applying twice is idempotent');
  ok(eng.reloadCount && eng.reloadName, 'save/load keeps renamed teams without re-adding the real name');
  ok(eng.stdName === 'Oregon' && !eng.stdBase && eng.stdConf === 'Big Ten' && eng.stdLabel === 'Division I' && eng.stdColors,
    `Standard restores the real school: ${eng.stdName} ${eng.stdConf} ${eng.stdLabel}`);
  ok(eng.ledgerBack === JSON.stringify({ 'Big Ten-M': 'Oregon', 'SEC-W': 'Arkansas' }), 'ledger renamed back: ' + eng.ledgerBack);
  ok(eng.second === 'Duckburg', 'a dynasty can follow a second saved league: ' + eng.second);
  ok(eng.afterDelete === 'Cascadia', 'deleting its league falls back to the default: ' + eng.afterDelete);
  ok(eng.roundTrip, 'export → import round trip keeps every edit');
  ok(eng.badImport, 'a bad import is refused');
  ok(eng.washMigrated, 'old save: Washburn moves from the hash palette to blue and white');
  ok(eng.furKept, 'old save: colors a player chose are kept');

  // ---- 3) On-screen text swaps ----
  // New text on screen is swapped as it appears; inputs never are.
  await page.evaluate(() => window.XCD.ui.navigate('schedule'));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    const d = document.createElement('div');
    d.id = 't-swap';
    d.innerHTML = '<p>Headed to the NCAA Championships · Division I · 2× All-Americans</p><input id="t-in" value="NCAA">';
    document.getElementById('screen-container').appendChild(d);
  });
  await page.waitForTimeout(50);
  const swapped = await page.textContent('#t-swap p');
  ok(swapped === 'Headed to the National Collegiate League Championships · Premier Division · 2× All-Americans', 'new text is swapped: ' + swapped);
  ok((await page.inputValue('#t-in')) === 'NCAA', 'input values are never swapped');
  const sched = await page.evaluate(() => document.getElementById('screen-container').innerText);
  ok(!/\bNCAA\b/.test(sched), 'schedule screen should not show "NCAA" after the rename');

  // ---- 4) iPhone UI: Settings → League Editor ----
  const coachMenu = await openEditor(page, 'menu');
  ok(coachMenu.screen === 'leagueEditor' && coachMenu.open && coachMenu.title === 'League Editor', 'coach (phone): side menu opens the League Editor: ' + JSON.stringify(coachMenu));
  ok(await page.$eval('#sidebar [data-nav="leagueEditor"]', (b) => b.classList.contains('md-wide')), 'phone drawer gives League Editor its own row');
  await page.evaluate(() => window.XCD.ui.navigate('settings'));
  await page.waitForSelector('#set-league');
  ok(await page.evaluate(() => {
    const first = document.querySelector('#screen-container .ms-card');
    return first && first.id === 'set-league';
  }), 'League is the first card in Settings on the phone');
  await page.evaluate(() => window.XCD.ui.navigate('settings'));
  await page.waitForSelector('#set-league-editor');
  const card = await page.textContent('#set-league');
  ok(/My League/.test(card) && /Cascadia|1 team/.test(card), 'Settings League card shows the league: ' + card.replace(/\s+/g, ' '));
  await page.click('#set-league-editor');
  await page.waitForSelector('.le-screen');
  ok((await page.textContent('#m-title')).trim() === 'League Editor', 'app bar reads League Editor');
  // General: the field shows the saved name and the default as "was".
  const lf = '.le-field[data-field="league:"]';
  ok((await page.inputValue(`${lf} .le-input`)) === 'National Collegiate League', 'league name field shows the saved value');
  ok(await page.isVisible(`${lf} .le-was`), 'changed field shows "was NCAA"');
  await page.fill('.le-field[data-field="award:coachOfYear"] .le-input', 'Bench Boss');
  await page.press('.le-field[data-field="award:coachOfYear"] .le-input', 'Enter');
  await page.waitForTimeout(100);
  ok(await page.evaluate(() => window.XCD.engine.LeagueEdits.get(window.XCD.engine.LeagueEdits.defaultId()).edits.awards.coachOfYear === 'Bench Boss'), 'award saved from the field');
  await page.click('.le-field[data-field="award:coachOfYear"] .le-reset');
  await page.waitForTimeout(100);
  ok(await page.evaluate(() => !window.XCD.engine.LeagueEdits.get(window.XCD.engine.LeagueEdits.defaultId()).edits.awards.coachOfYear), 'undo clears the award');
  // The editor's own fields are never text-swapped.
  ok((await page.getAttribute('.le-field[data-field="div:DI"] .le-input', 'placeholder')) === 'Division I', 'editor shows defaults, not swapped text');
  const divLabel = await page.textContent('.le-field[data-field="div:DI"] label');
  ok(/Division I/.test(divLabel), 'editor labels are not swapped: ' + divLabel);

  // Conferences tab: rename the SEC.
  await page.click('[data-tab="conferences"]');
  await page.fill('#le-csearch', 'SEC');
  await page.waitForTimeout(80);
  const secField = '.le-field[data-field="conf:SEC"] .le-input';
  await page.fill(secField, 'Southern League');
  await page.press(secField, 'Enter');
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => Object.values(window.XCD.ui.state.game.world.schools).some((s) => s.conference === 'Southern League') &&
    !Object.values(window.XCD.ui.state.game.world.schools).some((s) => s.conference === 'SEC')), 'conference rename from the editor applies to the dynasty');

  // Teams tab: Washburn's sheet → shades grid, spectrum, hex.
  await page.click('[data-tab="teams"]');
  await page.fill('#le-tsearch', 'Washburn');
  await page.waitForTimeout(80);
  await page.click('[data-team="Washburn"]');
  await page.waitForSelector('#le-sheet .le-kit');
  await page.fill('.le-field[data-field="team:name"] .le-input', 'Topeka Tech');
  await page.fill('.le-field[data-field="team:mascot"] .le-input', 'Owls');
  await page.click('[data-pick="0"]');
  await page.waitForSelector('.pk-grid');
  ok((await page.$$('.pk-cell')).length === 96, 'shades grid has 96 colors');
  ok(!/Real colou?rs/i.test(await page.textContent('#le-sheet')), 'picker has no "Real colors" row');
  await page.click('.pk-cell >> nth=44');
  const fromGrid = await page.inputValue('#pk-hex');
  await page.click('[data-pt="spectrum"]');
  await page.waitForSelector('#pk-h');
  await page.evaluate(() => { const r = document.getElementById('pk-h'); r.value = '120'; r.dispatchEvent(new Event('input', { bubbles: true })); });
  const fromSlider = await page.inputValue('#pk-hex');
  ok(fromSlider !== fromGrid, `spectrum slider changes the color: ${fromGrid} → ${fromSlider}`);
  await page.fill('#pk-hex', '#5a2d82');
  await page.click('#pk-use');
  await page.click('[data-pick="1"]');
  await page.fill('#pk-hex', 'f2c75c');
  await page.click('#pk-use');
  ok(/#5A2D82/.test(await page.textContent('[data-pick="0"]')), 'primary color button shows the new hex');
  await page.click('#le-team-done');
  await page.waitForTimeout(150);
  const wb = await page.evaluate(() => {
    const s = Object.values(window.XCD.ui.state.game.world.schools).find((x) => x.leagueBase && x.leagueBase.name === 'Washburn');
    return s ? `${s.name}|${s.mascot}|${s.colors.join()}|${s.kit.secondary}` : 'missing';
  });
  ok(wb === 'Topeka Tech|Owls|#5a2d82,#f2c75c|#f2c75c', 'team sheet saves name, mascot and both colors: ' + wb);
  ok(/Edited \(2\)/.test(await page.textContent('[data-tf="edited"]')), 'Edited count updates');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('xcd.leagues.v1')).leagues[0].edits.teams.Washburn.name === 'Topeka Tech'), 'edits are in device storage');
  // Recent colors offered next time.
  await page.fill('#le-tsearch', 'Oregon');
  await page.waitForTimeout(80);
  await page.click('[data-team="Oregon"]');
  await page.click('[data-pick="0"]');
  ok((await page.$$('.pk-dot')).length >= 2, 'recent colors are offered');
  await page.click('#pk-cancel');
  await page.click('#le-team-done');

  // Saved leagues: New (blank) → Use in this dynasty → paste import.
  await page.click('#le-new');
  await page.fill('#le-name-in', 'Real Colours Plus');
  await page.click('[data-start="blank"]');
  await page.waitForTimeout(100);
  ok(/Real Colours Plus/.test(await page.textContent('.le-chipbtn.active')), 'new saved league is selected');
  await page.click('#le-use');
  await page.waitForTimeout(100);
  ok(await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    return window.XCD.engine.LeagueEdits.get(g.leagueId).name === 'Real Colours Plus' &&
      Object.values(g.world.schools).some((s) => s.name === 'Oregon') && Object.values(g.world.schools).some((s) => s.conference === 'SEC');
  }), 'Use in this dynasty switches the dynasty to the blank league (real names back)');
  await page.click('[data-tab="general"]');
  await page.click('#le-paste');
  await page.fill('#le-text-in', JSON.stringify({ name: 'Shared', teams: [{ match: 'Duke', name: 'Durham', colors: ['#000000', '#ffffff'] }] }));
  await page.click('#le-text-use');
  await page.waitForTimeout(100);
  ok(await page.evaluate(() => window.XCD.engine.LeagueEdits.list().some((l) => l.name === 'Shared' && l.edits.teams.Duke.name === 'Durham')), 'paste import creates a saved league');
  // Back to the default league for the rest of the test.
  await page.evaluate(() => { const g = window.XCD.ui.state.game; g.leagueId = null; window.XCD.engine.LeagueEdits.applyGame(g); });

  // ---- 5) Persistence across a reload ----
  await page.evaluate(() => window.XCD.engine.SaveManager.autoSave(window.XCD.ui.state.game));
  await page.waitForTimeout(300);
  await page.goto(INDEX);
  const persisted = await page.evaluate(async () => {
    const LE = window.XCD.engine.LeagueEdits;
    const slots = await window.XCD.engine.SaveManager.listSlots();
    const g = await window.XCD.engine.SaveManager.load(slots[0].dynastyId);
    return {
      leagues: LE.list().map((l) => l.name).join(','),
      cascadia: Object.values(g.world.schools).some((s) => s.name === 'Cascadia'),
      topeka: Object.values(g.world.schools).some((s) => s.name === 'Topeka Tech')
    };
  });
  ok(/My League/.test(persisted.leagues) && /Real Colours Plus/.test(persisted.leagues) && /Shared/.test(persisted.leagues), 'saved leagues survive a reload: ' + persisted.leagues);
  ok(persisted.cascadia && persisted.topeka, 'a reloaded dynasty wears the saved league');

  // ---- 6) New Dynasty: Standard, then a league link ----
  await page.goto(INDEX);
  await page.click('#btn-new');
  await walkCoachWizard(page, {});
  await page.waitForSelector('.le-league');
  const opts = await page.$$eval('.le-opt', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
  ok(opts.length === 5, 'League box lists 3 saved leagues + Standard + League link: ' + opts.length);
  ok(await page.$('.school-pick .name >> text=Cascadia'), 'the default league renames schools in the picker');
  await page.click('[data-opt="standard"]');
  await page.waitForTimeout(400);
  await page.fill('#school-search', 'Oregon');
  await page.waitForTimeout(80);
  ok((await page.$$eval('.school-pick .name', (els) => els.map((e) => e.textContent))).includes('Oregon'), 'Standard shows real names in the picker');
  // A league link served locally.
  await page.route('https://league.test/coastal.json', (route) => route.fulfill({
    status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' },
    body: JSON.stringify({ name: 'Coastal League', leagueName: 'Coastal Collegiate', conferenceNames: { 'Big Ten': 'Lakes League' },
      teams: [{ match: 'Oregon', name: 'Rainland', colors: ['#112233', '#445566'] }, { name: 'Harbor State', state: 'CA', conference: 'Lakes League', division: 'DI' }] })
  }));
  await page.click('[data-opt="link"]');
  await page.fill('#le-link-url', 'https://league.test/coastal.json');
  await page.click('#le-link-load');
  await page.waitForSelector('.le-linkmsg.ok');
  ok(/Coastal League loaded/.test(await page.textContent('.le-linkmsg')), 'link loads and reports what it holds');
  await page.fill('#school-search', 'Harbor');
  await page.waitForTimeout(150);
  ok(await page.$('.school-pick .name >> text=Harbor State'), 'a team the link adds appears in the picker');
  await page.fill('#school-search', '');
  await page.click('.school-pick');
  await page.click('#btn-start');
  await page.waitForSelector('#sidebar');
  await skipTutorial(page).catch(() => {});
  await settlePopups(page);
  const linked = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const S = Object.values(g.world.schools);
    const r = S.find((s) => s.name === 'Rainland');
    return {
      spec: g.customLeague && g.customLeague.name,
      rainland: r ? r.colors.join() : null,
      noOregon: !S.some((s) => s.name === 'Oregon' || s.name === 'Cascadia'),
      lakes: S.filter((s) => s.conference === 'Lakes League').length,
      washburn: (S.find((s) => s.leagueBase && s.leagueBase.name === 'Washburn') || {}).name,
      leagueText: window.XCD.ui.leagueText('NCAA')
    };
  });
  ok(linked.spec === 'Coastal League', 'the dynasty keeps its league link');
  ok(linked.rainland === '#112233,#445566' && linked.noOregon, 'the link wins over the saved league for Oregon: ' + JSON.stringify(linked));
  ok(linked.lakes > 10, 'the link renamed the Big Ten: ' + linked.lakes);
  ok(linked.washburn === 'Topeka Tech', 'teams the link leaves alone still follow the saved league');
  ok(linked.leagueText === 'Coastal Collegiate', 'the link\'s league name wins: ' + linked.leagueText);

  // ---- 7) Athlete career: the League box on the Review step ----
  await page.goto(INDEX);
  await page.click('#btn-new-athlete');
  await page.click('[data-template="latebloomer"]');
  await page.waitForSelector('#ac-first');
  await page.fill('#ac-first', 'Maya');
  await page.fill('#ac-last', 'Okafor');
  await page.fill('#ac-town-search', 'boul');
  await page.waitForSelector('#ac-town-results [data-town]');
  await page.click('#ac-town-results [data-town="Boulder"][data-st="CO"]');
  for (let i = 0; i < 8 && !(await page.$('#acw-league .le-league')); i++) {
    const next = await page.$('#btn-next');
    if (!next) break;
    if (await next.isDisabled()) break;
    await next.click();
    await page.waitForTimeout(120);
  }
  ok(await page.$('#acw-league .le-league'), 'athlete Review step has the League box');
  await page.click('#acw-league [data-opt="standard"]');
  await page.click('#btn-next');
  await page.waitForSelector('#sidebar', { timeout: 30000 });
  const ath = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    return { id: g.leagueId, oregon: Object.values(g.world.schools).some((s) => s.name === 'Oregon'), athlete: g.isAthlete && g.isAthlete() };
  });
  ok(ath.athlete && ath.id === 'standard' && ath.oregon, 'athlete career starts with the league picked on Review: ' + JSON.stringify(ath));
  // The Athlete Career walkthrough offer: skip it, as athlete tests do.
  const atut = await page.waitForSelector('#atut-skip', { timeout: 8000 }).catch(() => null);
  if (atut) { await atut.click(); await page.waitForTimeout(80); }
  await settlePopups(page);
  const athCard = await openEditor(page, 'settings');
  ok(athCard.screen === 'leagueEditor' && athCard.open, 'athlete (phone): the Settings card opens the League Editor, not home: ' + JSON.stringify(athCard));
  await page.evaluate(() => window.XCD.ui.navigate('athlete'));
  const athMenu = await openEditor(page, 'menu');
  ok(athMenu.screen === 'leagueEditor' && athMenu.open, 'athlete (phone): the side menu opens the League Editor: ' + JSON.stringify(athMenu));
  // Edits work there too, and Advance/redraw keeps you on the editor.
  await page.click('[data-tab="teams"]');
  await page.fill('#le-tsearch', 'Duke');
  await page.waitForTimeout(80);
  await page.click('[data-team="Duke"]');
  await page.fill('.le-field[data-field="team:mascot"] .le-input', 'Blue Owls');
  await page.click('#le-team-done');
  await page.waitForTimeout(150);
  await page.evaluate(() => window.XCD.ui.renderShell());
  await page.waitForTimeout(150);
  ok(await page.evaluate(() => window.XCD.ui.state.currentScreen === 'leagueEditor' && !!document.querySelector('.le-screen')), 'athlete: a redraw keeps the League Editor open');

  // ---- 8) Desktop layout: the editor and its sheet render without errors ----
  const desk = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const dp = await desk.newPage();
  wireErrors(dp, errors);
  await newDynasty(dp, { seed: 9 });
  await settlePopups(dp);
  const deskMenu = await openEditor(dp, 'menu');
  ok(deskMenu.screen === 'leagueEditor' && deskMenu.open, 'coach (desktop): sidebar opens the League Editor: ' + JSON.stringify(deskMenu));
  await dp.evaluate(() => window.XCD.ui.navigate('settings'));
  await dp.click('#set-league-editor');
  await dp.click('[data-tab="teams"]');
  await dp.click('.le-row[data-team]');
  await dp.click('[data-pick="1"]');
  await dp.waitForSelector('.pk-grid');
  const box = await dp.$eval('.le-sheet', (e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), mid: Math.round(r.left + r.width / 2) }; });
  ok(box.w === 440 && Math.abs(box.mid - 640) < 3, 'desktop sheet is a centered 440px dialog: ' + JSON.stringify(box));
  await dp.click('#pk-cancel');
  await dp.click('#le-team-done');
  await desk.close();

  const lost = await page.evaluate(() => window.__selDestroyed);
  ok(!lost.length, 'a <select> was destroyed by its own change event: ' + lost.join(', '));
  ok(!errors.length, 'page errors:\n' + errors.join('\n'));

  await browser.close();
  console.log(fails.length ? 'FAIL\n' + fails.join('\n') : 'PASS');
  process.exit(fails.length ? 1 : 0);
}
run().catch((e) => { console.error(e); console.log('FAIL'); process.exit(1); });
