// Phone performance pass: autosave pacing and gzipped saves.
// Verifies:
//   - a sim week no longer writes every time: autosaves are paced (every few
//     weeks, a new season, the first save of a session), and `force` writes
//   - saves are stored gzipped (in pieces: see test-save-pieces), far smaller
//     than the plain object, and load back exactly (emoji and other
//     non-ASCII text survive the piecewise gzip)
//   - while a gzipped write runs, the page keeps responding
//   - writes land in order: a later save is never overwritten by an earlier one
//   - leaving the page (visibilitychange → hidden) writes what is waiting
//   - quitting to the menu writes what is waiting
//   - an old plain (un-gzipped) save still loads, and renaming a gzipped save
//     sticks on load
const path = require('path');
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

  await newDynasty(page, { seed: 128 });
  const r = await page.evaluate(async () => {
    const X = window.XCD, SM = X.engine.SaveManager, GS = X.engine.GameState;
    const g = window.XCD.ui.state.game;
    const out = {};
    const raw = (key) => new Promise((res, rej) => {
      const req = indexedDB.open('xcd-saves');
      req.onsuccess = () => {
        const q = req.result.transaction('dynasties').objectStore('dynasties').get(key);
        q.onsuccess = () => { req.result.close(); res(q.result); };
        q.onerror = () => rej(q.error);
      };
    });
    const put = (rec) => new Promise((res, rej) => {
      const req = indexedDB.open('xcd-saves');
      req.onsuccess = () => {
        const tx = req.result.transaction('dynasties', 'readwrite');
        tx.objectStore('dynasties').put(rec);
        tx.oncomplete = () => { req.result.close(); res(); };
        tx.onerror = () => rej(tx.error);
      };
    });
    const key = 'dyn_' + g.dynastyId;
    g.week1 = { progressionReviewed: true, rosterConfirmed: true, scheduleFinalized: true, staffConfirmed: true, setupConfirmed: true };

    // 1) Pacing: a fresh write, then sim weeks that don't write until one is due.
    await SM.save(g, 'auto');
    const writes = [];
    for (let i = 0; i < 6; i++) {
      g.advanceWeek();
      writes.push(!!(await SM.autoSave(g)));
    }
    out.writes = writes;
    out.unsavedAfter = SM.hasUnsaved();
    out.forced = !!(await SM.autoSave(g, { force: true }));
    out.unsavedAfterForce = SM.hasUnsaved();

    // 2) Stored gzipped, smaller, and exact on load (with emoji in the name/news).
    g.dynastyName = 'Pacing Test 🏆 Ñandú';
    g.logNews('🏃‍♀️ Emoji round trip: 🥇🎖️👟 — “quotes” ✓');
    await SM.save(g, 'manual');
    const rec = await raw(key);
    // Saved in pieces (gzipped lines, history sections in records of their own).
    out.gzip = !!(rec && rec.dataGz && !rec.data && rec.enc === 'gzip-parts');
    out.storedMB = rec && rec.dataGz ? rec.dataGz.byteLength / 1048576 : null;
    out.plainMB = JSON.stringify(g.toJSON()).length / 1048576;
    const back = await SM.load(g.dynastyId);
    out.exact = !!back && JSON.stringify(back.toJSON()) === JSON.stringify(GS.fromJSON(structuredClone(g.toJSON())).toJSON());
    out.nameBack = back && back.dynastyName;

    // 3) The page keeps responding during a gzipped write.
    let last = performance.now(), maxGap = 0, ticks = 0;
    const iv = setInterval(() => { const n = performance.now(); maxGap = Math.max(maxGap, n - last); last = n; ticks++; }, 10);
    const tStart = performance.now();
    const p = SM.save(g, 'auto');
    // Gaps that start after the synchronous snapshot are the gzip phase.
    await new Promise((res) => setTimeout(res, 0));
    const snapEnd = performance.now();
    last = snapEnd; maxGap = 0; ticks = 0;
    await p;
    clearInterval(iv);
    out.gzipPhase = { ms: Math.round(performance.now() - snapEnd), maxGap: Math.round(maxGap), ticks, snapshotMs: Math.round(snapEnd - tStart) };

    // 4) Writes land in order: the later week wins.
    const w0 = g.week;
    const a = SM.save(g, 'auto');
    g.advanceWeek();
    const b = SM.save(g, 'auto');
    await Promise.all([a, b]);
    const afterOrder = await raw(key);
    out.order = { stored: afterOrder.week, expected: g.week, moved: g.week !== w0 };

    // 5) Leaving the page writes what is waiting.
    g.advanceWeek();
    await SM.autoSave(g); // probably not due: waits
    const weekBeforeLeave = g.week;
    const waited = SM.hasUnsaved();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    for (let i = 0; i < 200 && SM.hasUnsaved(); i++) await new Promise((res) => setTimeout(res, 20));
    // The write is queued; wait for it to finish.
    await SM.flush();
    await new Promise((res) => setTimeout(res, 50));
    delete document.visibilityState;
    const afterLeave = await raw(key);
    out.leave = { waited, stored: afterLeave.week, expected: weekBeforeLeave, unsaved: SM.hasUnsaved() };

    // 6) An old plain save still loads; a rename of a gzipped save sticks.
    const plain = Object.assign({}, afterLeave, { slotId: 'dyn_plain_old', dynastyId: 'plain_old', dynastyName: 'Old Plain Save' });
    delete plain.dataGz; delete plain.enc;
    plain.data = g.toJSON(); plain.data.dynastyId = 'plain_old'; plain.data.dynastyName = 'Old Plain Save';
    await put(plain);
    const oldOne = await SM.load('plain_old');
    out.plainLoads = !!(oldOne && oldOne.world && oldOne.dynastyName === 'Old Plain Save');
    await SM.deleteDynasty('plain_old');
    await SM.renameDynasty(g.dynastyId, 'Renamed Gzip Save');
    const renamed = await SM.load(g.dynastyId);
    out.renamed = renamed && renamed.dynastyName;
    const rows = await SM.listSlots();
    out.listed = (rows.find((x) => x.dynastyId === g.dynastyId) || {}).dynastyName;
    return out;
  });
  console.log('save pacing:', JSON.stringify(r));

  ok(r.writes.filter(Boolean).length >= 1 && r.writes.filter(Boolean).length <= 3, `sim weeks write only when due (wrote ${r.writes.filter(Boolean).length} of 6)`);
  ok(r.writes[0] === false, 'the week right after a save does not write again');
  ok(r.forced && !r.unsavedAfterForce, 'force writes now and clears what was waiting');
  ok(r.gzip, 'the save is stored gzipped');
  ok(r.storedMB !== null && r.storedMB < r.plainMB / 3, `the gzipped save is far smaller (${r.storedMB && r.storedMB.toFixed(1)} MB vs ${r.plainMB.toFixed(1)} MB)`);
  ok(r.exact, 'a gzipped save loads back exactly');
  ok(r.nameBack === 'Pacing Test 🏆 Ñandú', 'emoji and accents survive the piecewise gzip: ' + r.nameBack);
  ok(r.gzipPhase.maxGap < 120, `the page keeps responding while the save is gzipped (longest gap ${r.gzipPhase.maxGap} ms)`);
  ok(r.order.moved && r.order.stored === r.order.expected, `a later save is never overwritten by an earlier one (stored week ${r.order.stored}, expected ${r.order.expected})`);
  ok(r.leave.waited && r.leave.stored === r.leave.expected && !r.leave.unsaved, 'leaving the page writes what was waiting: ' + JSON.stringify(r.leave));
  ok(r.plainLoads, 'an old plain save still loads');
  ok(r.renamed === 'Renamed Gzip Save' && r.listed === 'Renamed Gzip Save', 'renaming a gzipped save sticks on load and in the list');

  // 7) Quit to menu writes what is waiting (through the real UI).
  const q = await page.evaluate(async () => {
    const SM = window.XCD.engine.SaveManager;
    const g = window.XCD.ui.state.game;
    await SM.save(g, 'auto');
    g.advanceWeek();
    await SM.autoSave(g);
    return { week: g.week, id: g.dynastyId, unsaved: SM.hasUnsaved() };
  });
  await page.evaluate(() => window.XCD.ui.navigate('saves'));
  await page.waitForSelector('#btn-quit');
  await page.click('#btn-quit');
  await page.waitForFunction(() => !window.XCD.ui.state.game);
  const afterQuit = await page.evaluate(async (id) => {
    const g = await window.XCD.engine.SaveManager.load(id);
    return { week: g && g.week, unsaved: window.XCD.engine.SaveManager.hasUnsaved() };
  }, q.id);
  console.log('quit:', JSON.stringify({ before: q, afterQuit }));
  ok(afterQuit.week === q.week && !afterQuit.unsaved, 'quitting to the menu writes what was waiting');

  ok(!errors.length, 'no page errors: ' + errors[0]);
  console.log(fails.length ? 'FAIL\n - ' + fails.join('\n - ') : 'PASS test-save-pacing');
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
