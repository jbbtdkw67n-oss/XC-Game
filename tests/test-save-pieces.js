// Phone performance pass, part 2: saves in pieces, history in its own
// records, shorter race logs for other teams, and a Sim To that never
// freezes the screen.
// Verifies:
//   - a save is stored as gzipped lines ('gzip-parts') plus one record per
//     history section, and loads back exactly
//   - the next save rewrites only the history sections that changed
//   - a history section out of step with the main save falls back to the
//     backup; with no good backup the save still loads (lenient)
//   - an older one-document gzip save ('gzip-json') still loads
//   - delete removes every history record, rename leaves them alone, and the
//     save list shows only dynasties
//   - other teams' runners keep their last 4 races, the player's team keeps
//     8, and an old save's longer logs are trimmed on load
//   - the Sim menu pauses after every week: a progress card with Stop, and
//     Stop ends the sim at the end of a week
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

(async () => {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage();
  page.setDefaultTimeout(600000);
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };

  // Seed 5: any world works here (a 12-seed sweep gave the same history
  // sections, kept ledgers and race-log counts); pinned so a failure replays.
  await newDynasty(page, { seed: 5 });
  const r = await page.evaluate(async () => {
    const X = window.XCD, SM = X.engine.SaveManager, GS = X.engine.GameState;
    const g = window.XCD.ui.state.game;
    const out = {};
    const db = () => new Promise((res, rej) => { const q = indexedDB.open('xcd-saves'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    const all = async () => { const d = await db(); return new Promise((res) => { const q = d.transaction('dynasties').objectStore('dynasties').getAll(); q.onsuccess = () => { d.close(); res(q.result); }; }); };
    const put = async (rec) => { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction('dynasties', 'readwrite'); tx.objectStore('dynasties').put(rec); tx.oncomplete = () => { d.close(); res(); }; tx.onerror = () => rej(tx.error); }); };
    const key = 'dyn_' + g.dynastyId;
    const histOf = (rows, slot) => rows.filter((x) => typeof x.slotId === 'string' && x.slotId.startsWith('hist:' + slot + ':'));
    const exact = (a, b) => JSON.stringify(a.toJSON()) === JSON.stringify(b.toJSON());
    g.week1 = { progressionReviewed: true, rosterConfirmed: true, scheduleFinalized: true, staffConfirmed: true, setupConfirmed: true };
    // A season and a bit, so history, records and race logs all have content.
    const W = X.data.CALENDAR.WEEKS_PER_YEAR;
    for (let i = 0; i < W + 8; i++) g.advanceWeek();

    // 1) Pieces + history records, exact round trip.
    await SM.save(g, 'auto');
    let rows = await all();
    const main = rows.find((x) => x.slotId === key);
    const hist = histOf(rows, key);
    out.format = { enc: main.enc, hasGz: !!main.dataGz, noData: !main.data, sections: hist.length, histKeys: Object.keys(main.hist || {}).length };
    out.stampsMatch = hist.length > 0 && hist.every((h) => main.hist[h.section] === h.stamp);
    out.historyNotInMain = !!main.hist && Object.keys(g.history).every((k) => main.hist[k] !== undefined);
    const back = await SM.load(g.dynastyId);
    out.exact = !!back && exact(back, GS.fromJSON(structuredClone(g.toJSON())));

    // 2) The next save rewrites only changed sections (one quiet week).
    const before = Object.fromEntries(hist.map((h) => [h.section, h.stamp]));
    g.advanceWeek();
    await SM.save(g, 'auto');
    rows = await all();
    const after = Object.fromEntries(histOf(rows, key).map((h) => [h.section, h.stamp]));
    const keys = Object.keys(after);
    out.rewritten = keys.filter((k) => after[k] !== before[k]);
    out.kept = keys.filter((k) => after[k] === before[k]);
    const back2 = await SM.load(g.dynastyId);
    out.exactAfter = !!back2 && exact(back2, GS.fromJSON(structuredClone(g.toJSON())));

    // 2b) The week advances while a save streams: that write is dropped
    // (nothing half-old, half-new is stored) and the new week is written.
    const weekA = g.week;
    const slow = SM.save(g, 'auto');
    await new Promise((res) => setTimeout(res, 20)); // the save is under way
    g.advanceWeek();
    const dropped = await slow;
    const stored = (await all()).find((x) => x.slotId === key);
    out.drop = { dropped: dropped === null, storedWeek: stored.week, weekA, unsaved: SM.hasUnsaved() };
    out.dropRewrite = !!(await SM.autoSave(g)); // due at once after a dropped write
    const afterDrop = (await all()).find((x) => x.slotId === key);
    out.drop.rewrittenWeek = afterDrop.week;
    out.drop.now = g.week;
    const back3 = await SM.load(g.dynastyId);
    out.exactAfterDrop = !!back3 && exact(back3, GS.fromJSON(structuredClone(g.toJSON())));

    // 3) Out of step → backup; no good backup → lenient.
    rows = await all();
    out.hasBackup = !!rows.find((x) => x.slotId === key + '__bak');
    const victim = histOf(rows, key).find((h) => h.section === 'alumni') || histOf(rows, key)[0];
    await put(Object.assign({}, victim, { stamp: 'tampered' }));
    const fromBak = await SM.load(g.dynastyId);
    out.backupLoads = !!(fromBak && fromBak.world && fromBak.history);
    const bakHist = histOf(rows, key + '__bak').find((h) => h.section === victim.section);
    if (bakHist) await put(Object.assign({}, bakHist, { stamp: 'tampered' }));
    const lenient = await SM.load(g.dynastyId);
    out.lenientLoads = !!(lenient && lenient.world && lenient.year === g.year);
    out.lenientMissing = lenient ? lenient.history[victim.section] === undefined || Array.isArray(lenient.history[victim.section]) || typeof lenient.history[victim.section] === 'object' : null;
    await SM.save(g, 'manual', { fast: true }); // repairs the stored sections
    const repaired = await SM.load(g.dynastyId);
    out.repaired = !!repaired && exact(repaired, GS.fromJSON(structuredClone(g.toJSON())));

    // 4) An older one-document gzip save still loads.
    const json = JSON.stringify(Object.assign(g.toJSON(), { dynastyId: 'old_gz', dynastyName: 'Old Gzip Save' }));
    const gz = await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    await put({ slotId: 'dyn_old_gz', dynastyId: 'old_gz', dynastyName: 'Old Gzip Save', label: 'Old Gzip Save', savedAt: Date.now(), lastSaveType: 'manual', year: g.year, week: g.week, enc: 'gzip-json', dataGz: gz });
    const old = await SM.load('old_gz');
    out.oldGzipLoads = !!(old && old.world && old.dynastyName === 'Old Gzip Save' && old.year === g.year);

    // 5) Rename, list, delete.
    await SM.renameDynasty(g.dynastyId, 'Pieces 🏁 Ñ');
    const renamed = await SM.load(g.dynastyId);
    out.renamed = renamed && renamed.dynastyName;
    const list = await SM.listSlots();
    out.listed = list.map((x) => x.slotId || x.dynastyId).filter((k) => /^hist:/.test(k)).length;
    out.rows = list.length;
    await SM.deleteDynasty(g.dynastyId);
    await SM.deleteDynasty('old_gz');
    rows = await all();
    out.leftover = rows.filter((x) => String(x.slotId).includes(g.dynastyId)).map((x) => x.slotId);

    // 6) Race logs.
    const R = X.engine.Races;
    const ath = Object.values(g.world.athletes);
    const mine = ath.filter((a) => a.schoolId === g.playerSchoolId);
    const others = ath.filter((a) => a.schoolId && a.schoolId !== g.playerSchoolId);
    // A runner who left the player's team keeps a longer log until their
    // next race (or the next load) trims it; everyone else is at 4.
    const stillLong = others.filter((a) => (a.raceLog || []).length > 4);
    const loadedBack = GS.fromJSON(structuredClone(g.toJSON()));
    out.raceLog = {
      othersMax: Math.max(...Object.values(loadedBack.world.athletes).filter((a) => a.schoolId && a.schoolId !== g.playerSchoolId).map((a) => (a.raceLog || []).length)),
      stillLong: stillLong.length,
      stillLongLeft: stillLong.every((a) => (a.raceLog || []).length <= 8),
      mineMax: Math.max(...mine.map((a) => (a.raceLog || []).length)),
      cap: [R.raceLogCap(g, others[0]), R.raceLogCap(g, mine[0])]
    };
    // An old save: everyone kept 8.
    const old8 = g.toJSON();
    const pad = (l) => { const x = (l || []).slice(); while (x.length < 8) x.push({ y: g.year - 1, w: 5, m: 'Old Meet', p: 9, t: 1000, d: '8K' }); return x; };
    Object.values(old8.world.athletes).forEach((a) => { a.raceLog = pad(a.raceLog); });
    const trimmed = GS.fromJSON(old8);
    const tAth = Object.values(trimmed.world.athletes);
    out.trimOnLoad = {
      others: Math.max(...tAth.filter((a) => a.schoolId && a.schoolId !== g.playerSchoolId).map((a) => a.raceLog.length)),
      mine: Math.min(...tAth.filter((a) => a.schoolId === g.playerSchoolId).map((a) => a.raceLog.length))
    };
    return out;
  });
  console.log('save pieces:', JSON.stringify(r));

  ok(r.format.enc === 'gzip-parts' && r.format.hasGz && r.format.noData, 'saves are stored as gzipped pieces: ' + JSON.stringify(r.format));
  ok(r.format.sections > 5 && r.format.sections === r.format.histKeys, 'one record per history section, all listed in the main save: ' + JSON.stringify(r.format));
  ok(r.stampsMatch && r.historyNotInMain, 'the main save lists the stamp of every history section it goes with');
  ok(r.exact, 'a pieces save loads back exactly');
  ok(r.kept.length > 0, 'unchanged history sections are not written again: kept ' + r.kept.join(','));
  ok(r.kept.includes('alumni') || r.kept.includes('coachRegistry'), 'the big season-end ledgers stay put during the season: ' + r.kept.join(','));
  ok(r.exactAfter, 'a save that reused stored sections loads back exactly');
  ok(r.drop.dropped && r.drop.storedWeek < r.drop.weekA + 1, 'a save the week moved under is dropped, not stored: ' + JSON.stringify(r.drop));
  ok(r.dropRewrite && r.drop.rewrittenWeek === r.drop.now, 'the next autosave writes the new week at once: ' + JSON.stringify(r.drop));
  ok(r.exactAfterDrop, 'the rewritten save loads back exactly');
  ok(r.hasBackup && r.backupLoads, 'a history section out of step falls back to the backup');
  ok(r.lenientLoads, 'with no good backup, the save still loads');
  ok(r.repaired, 'the next save repairs the stored history');
  ok(r.oldGzipLoads, 'an older one-document gzip save still loads');
  ok(r.renamed === 'Pieces 🏁 Ñ', 'rename sticks: ' + r.renamed);
  ok(r.listed === 0, 'history records never show up as saves');
  ok(r.leftover.length === 0, 'delete removes every record, history included: ' + r.leftover.join(','));
  ok(r.raceLog.othersMax <= 4 && r.raceLog.cap[0] === 4, 'other teams\' runners keep their last 4 races (after a load): ' + JSON.stringify(r.raceLog));
  ok(r.raceLog.stillLong < 40 && r.raceLog.stillLongLeft, 'only a few runners who left the player\'s team still carry a longer log: ' + JSON.stringify(r.raceLog));
  ok(r.raceLog.mineMax > 4 && r.raceLog.mineMax <= 8 && r.raceLog.cap[1] === 8, 'the player\'s team keeps 8: ' + JSON.stringify(r.raceLog));
  ok(r.trimOnLoad.others === 4 && r.trimOnLoad.mine === 8, 'an old save\'s 8-race logs are trimmed on load for other teams only: ' + JSON.stringify(r.trimOnLoad));

  // 7) Sim To pauses between weeks: progress card, Stop ends it cleanly.
  const sim = await page.evaluate(async () => {
    const UI = window.XCD.ui, g = UI.state.game;
    const start = { week: g.week, year: g.year };
    const p = UI.simTo(g, 'nextSeason', { stopOn: [] });
    let card = false;
    for (let i = 0; i < 400 && !card; i++) { await new Promise((r) => setTimeout(r, 5)); card = !!document.getElementById('sim-progress'); }
    const bar = !!document.querySelector('#sim-progress .sim-progress-bar');
    const blocked = (() => { const el = document.elementFromPoint(5, 5); return !!(el && el.closest('#sim-progress')); })();
    const again = await UI.simTo(g, 'nextSeason', { stopOn: [] }); // a second sim can't start
    document.getElementById('sim-progress-stop').click();
    const res = await p;
    return { card, bar, blocked, again, reason: res && res.reason, weeks: res && res.weeks, start, end: { week: g.week, year: g.year }, gone: !document.getElementById('sim-progress'),
      title: (document.querySelector('.sim-reason-title') || {}).textContent || '' };
  });
  console.log('sim:', JSON.stringify(sim));
  ok(sim.card && sim.bar, 'a long sim shows a progress card');
  ok(sim.blocked, 'the progress card covers the screen while the sim runs');
  ok(sim.again === null, 'a second sim cannot start while one runs');
  ok(sim.reason === 'stopped' && sim.weeks >= 1 && sim.end.year === sim.start.year, 'Stop ends the sim at the end of a week: ' + JSON.stringify(sim));
  ok(sim.gone && /stopped/i.test(sim.title), 'the card goes away and the report says the sim was stopped: ' + sim.title);

  ok(errors.length === 0, 'page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.error('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS test-save-pieces');
})().catch((e) => { console.error('FAIL (crash)', e); process.exit(1); });
