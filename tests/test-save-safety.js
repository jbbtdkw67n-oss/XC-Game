// Save safety: the cases that can lose or mix up a dynasty.
// Verifies:
//   - a tap (an action that changes the game without advancing the week)
//     during a streaming save drops it, and a save of one moment follows
//   - after two dropped saves in a row the next runs in one go and lands,
//     even with a tap during it (and a fresh save follows that tap)
//   - a tiny number change or a renamed key in the history is saved
//   - deleting a dynasty while its save is being written, or while a
//     dropped save waits to retry, leaves nothing behind
//   - renaming while a save is being written keeps the new name
//   - two tabs of one dynasty: the last save always loads (no fallback to
//     the backup because the other tab rewrote a history section)
//   - a long Sim To starts no saves until it ends
//   - a corrupt main save or history section falls back to the backup
//   - names with emoji, line breaks and U+2028 load back exactly
//   - a failed write leaves the game marked unsaved
const { chromium } = require('playwright');
const { newDynasty, pinRandom, wireErrors, launchOpts } = require('./helpers');

(async () => {
  const browser = await chromium.launch(launchOpts());
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.setDefaultTimeout(600000);
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };

  // Seed 6 (and 7 for the second tab): these checks don't depend on the
  // world (a 12-seed sweep passed throughout); pinned so a failure replays.
  await newDynasty(page, { seed: 6 });
  const r = await page.evaluate(async () => {
    const X = window.XCD, SM = X.engine.SaveManager, GS = X.engine.GameState;
    const g = X.ui.state.game;
    const out = {};
    const db = () => new Promise((res, rej) => { const q = indexedDB.open('xcd-saves'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    const all = async () => { const d = await db(); return new Promise((res) => { const q = d.transaction('dynasties').objectStore('dynasties').getAll(); q.onsuccess = () => { d.close(); res(q.result); }; }); };
    const put = async (rec) => { const d = await db(); return new Promise((res, rej) => { const tx = d.transaction('dynasties', 'readwrite'); tx.objectStore('dynasties').put(rec); tx.oncomplete = () => { d.close(); res(); }; tx.onerror = () => rej(tx.error); }); };
    const sleep = (ms) => new Promise((res) => setTimeout(res, ms));
    const key = 'dyn_' + g.dynastyId;
    const mine = (rows, id) => rows.filter((x) => String(x.slotId).includes(id));
    const exact = (a, b) => JSON.stringify(a.toJSON()) === JSON.stringify(b.toJSON());
    g.week1 = { progressionReviewed: true, rosterConfirmed: true, scheduleFinalized: true, staffConfirmed: true, setupConfirmed: true };
    for (let i = 0; i < 26; i++) g.advanceWeek();
    await SM.save(g, 'auto');
    await SM.idle();

    // A button whose handler changes the game (like any menu action).
    const btn = document.createElement('button');
    btn.id = 'safety-action';
    let n = 0;
    btn.addEventListener('click', () => { n++; g.dynastyName = 'Action ' + n; g.newsLog.unshift({ marker: 'action-' + n }); });
    document.body.appendChild(btn);
    const consistent = (back) => {
      const m = back.newsLog[0] && back.newsLog[0].marker;
      const k = m && m.startsWith('action-') ? m.slice(7) : null;
      return { name: back.dynastyName, marker: m || null, same: k ? back.dynastyName === 'Action ' + k : !/^Action/.test(back.dynastyName) };
    };

    // 1) A tap mid-save.
    {
      const s = SM.save(g, 'auto');
      await sleep(120);
      btn.click();
      out.tap = { dropped: (await s) === null };
      await sleep(2300); await SM.idle();
      const back = await SM.load(g.dynastyId);
      Object.assign(out.tap, consistent(back), { latest: back.dynastyName === g.dynastyName, unsaved: SM.hasUnsaved() });
    }

    // 2) Dropped twice in a row: the next save runs in one go and lands.
    {
      const results = [];
      for (let i = 0; i < 3; i++) {
        const s = SM.save(g, 'auto');
        setTimeout(() => btn.click(), 120);
        results.push((await s) !== null);
        await sleep(150);
      }
      await sleep(2300); await SM.idle();
      const back = await SM.load(g.dynastyId);
      out.escalate = Object.assign({ landed: results }, consistent(back), { latest: back.dynastyName === g.dynastyName });
    }

    // 3) History change detection: a tiny number change, a renamed key.
    {
      const sec = Object.keys(g.history).find((k) => g.history[k] && typeof g.history[k] === 'object' && !Array.isArray(g.history[k]));
      g.history[sec].__tiny = 1.00001;
      await SM.save(g, 'auto');
      g.history[sec].__tiny = 1.00002;
      await SM.save(g, 'auto');
      g.history[sec].__k1 = 5;
      await SM.save(g, 'auto');
      delete g.history[sec].__k1; g.history[sec].__k2 = 5; // same length, same first letter, same value
      await SM.save(g, 'auto');
      const back = await SM.load(g.dynastyId);
      out.fp = { tiny: back.history[sec].__tiny, k2: back.history[sec].__k2, k1: back.history[sec].__k1 };
      delete g.history[sec].__tiny; delete g.history[sec].__k2;
    }

    // 4) Rename while a save is being written.
    {
      await SM.save(g, 'auto');
      const s = SM.save(g, 'auto');
      await sleep(60);
      await SM.renameDynasty(g.dynastyId, 'Renamed Dynasty');
      await s; await SM.idle();
      const slot = (await SM.listSlots()).find((x) => x.dynastyId === g.dynastyId);
      const back = await SM.load(g.dynastyId);
      out.rename = { listed: slot && slot.dynastyName, loaded: back.dynastyName };
      g.dynastyName = back.dynastyName;
    }

    // 5) Text with emoji, line breaks and U+2028 (and a key named __proto__).
    {
      const odd = 'Ünïcode 🏃‍♀️🏆 State\nLine two\u2028sep "quoted" \\ back';
      const ath = Object.values(g.world.athletes).find((a) => a.schoolId === g.playerSchoolId);
      const before = [g.dynastyName, ath.lastName];
      g.dynastyName = odd;
      ath.lastName = odd;                                 // inside a batch of people
      g.newsLog.unshift({ marker: '🦄'.repeat(4000) });   // splits across read chunks
      g.world.__proto__extra = { ['__proto__']: { polluted: 1 } };
      await SM.save(g, 'auto');
      const back = await SM.load(g.dynastyId);
      out.unicode = { name: back.dynastyName === odd, athlete: back.world.athletes[ath.id].lastName === odd,
        long: back.newsLog[0].marker === g.newsLog[0].marker,
        exact: exact(back, GS.fromJSON(structuredClone(g.toJSON()))), protoSafe: ({}).polluted === undefined };
      g.dynastyName = before[0];
      ath.lastName = before[1];
      g.newsLog.shift();
      delete g.world.__proto__extra;
    }

    // 6) A long Sim To starts no saves until it ends.
    {
      await SM.save(g, 'auto');
      let starts = 0;
      const orig = SM.autoSave;
      SM.autoSave = function (...a) { starts++; return orig.apply(this, a); };
      const s = SM.save(g, 'auto');
      await sleep(30);
      const t0 = performance.now();
      while (performance.now() - t0 < 6000) await X.engine.Sim.advanceUntilAsync(g, g.week >= 20 ? 3 : g.week + 1, {});
      out.sim = { dropped: (await s) === null, retriesDuringSim: starts, unsaved: SM.hasUnsaved() };
      SM.autoSave = orig;
      // The retry checks every 1.5 s for a quiet moment, then saves.
      for (let i = 0; i < 40 && SM.hasUnsaved(); i++) { await sleep(250); await SM.idle(); }
      out.sim.savedAfter = !SM.hasUnsaved();
      const back = await SM.load(g.dynastyId);
      out.sim.loadedWeek = back.week === g.week && back.year === g.year;
    }

    // 7) Corrupt pieces fall back to the yearly backup.
    {
      await SM.save(g, 'auto'); await SM.idle();
      const rows = await all();
      const main = rows.find((x) => x.slotId === key);
      const bak = rows.find((x) => x.slotId === key + '__bak');
      out.corrupt = { hasBackup: !!bak };
      // a) the main save cut short
      await put(Object.assign({}, main, { dataGz: main.dataGz.slice(0, Math.floor(main.dataGz.byteLength / 2)) }));
      let back = await SM.load(g.dynastyId);
      out.corrupt.truncatedLoads = !!back && back.year === g.year;
      await put(main);
      // b) a history section that isn't gzip
      const h = rows.find((x) => x.slotId === 'hist:' + key + ':' + Object.keys(main.hist)[0]);
      await put(Object.assign({}, h, { gz: new Uint8Array([1, 2, 3, 4]).buffer }));
      back = await SM.load(g.dynastyId);
      out.corrupt.badSectionLoads = !!back && back.year === g.year;
      await put(h);
    }

    // 8) A failed write leaves the game unsaved (leaving the app tries again).
    {
      const origPut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function () { throw new DOMException('full', 'QuotaExceededError'); };
      let err = null;
      try { await SM.autoSave(g, { force: true }); } catch (e) { err = e.name; }
      IDBObjectStore.prototype.put = origPut;
      out.fail = { err, unsaved: SM.hasUnsaved() };
      await SM.flush(); await SM.idle();
      out.fail.afterFlush = !SM.hasUnsaved();
    }

    // 9) Delete while a save is being written, and while a retry waits.
    {
      await SM.save(g, 'auto');
      const s = SM.save(g, 'auto');
      await sleep(60);
      await SM.deleteDynasty(g.dynastyId);
      await s; await sleep(2300); await SM.idle();
      out.del = { duringWrite: mine(await all(), g.dynastyId).length };
      await SM.save(g, 'auto');
      const s2 = SM.save(g, 'auto');
      await sleep(60);
      btn.click();                       // dropped: a retry waits
      await s2;
      await SM.deleteDynasty(g.dynastyId);
      await sleep(2300); await SM.idle();
      out.del.retryWaiting = mine(await all(), g.dynastyId).length;
      out.del.listed = (await SM.listSlots()).some((x) => x.dynastyId === g.dynastyId);
      await SM.save(g, 'auto');          // play on: saving again works
      await SM.idle();
    }
    btn.remove();
    return { out, dynId: g.dynastyId };
  });

  // 10) Two tabs of one dynasty, each saving after the other.
  const p2 = await ctx.newPage();
  wireErrors(p2, errors);
  await pinRandom(p2, 7);
  await p2.goto(page.url());
  await p2.waitForFunction(() => window.XCD && window.XCD.engine && window.XCD.engine.SaveManager);
  await p2.evaluate(async (id) => {
    const SM = window.XCD.engine.SaveManager;
    const g = await SM.load(id);
    const sec = Object.keys(g.history).find((k) => g.history[k] && typeof g.history[k] === 'object' && !Array.isArray(g.history[k]));
    g.history[sec].__tabB = 1;      // tab B rewrites a section tab A keeps
    await SM.save(g, 'auto');
    await SM.idle();
  }, r.dynId);
  const tabs = await page.evaluate(async () => {
    const SM = window.XCD.engine.SaveManager, g = window.XCD.ui.state.game;
    g.dynastyName = 'Tab A wrote last';
    await SM.save(g, 'auto');
    const back = await SM.load(g.dynastyId);
    return { loaded: back.dynastyName, week: back.week === g.week };
  });

  const o = r.out;
  console.log('Save safety:', JSON.stringify(o), JSON.stringify(tabs));
  ok(o.tap.dropped && o.tap.same && o.tap.latest && !o.tap.unsaved, 'a tap mid-save drops it and a save of one moment follows: ' + JSON.stringify(o.tap));
  ok(o.escalate.landed[2] === true && o.escalate.same && o.escalate.latest, 'after two drops the next save lands, and a tap during it is saved too: ' + JSON.stringify(o.escalate));
  ok(o.fp.tiny === 1.00002 && o.fp.k2 === 5 && o.fp.k1 === undefined, 'a tiny number change and a renamed key in the history are saved: ' + JSON.stringify(o.fp));
  ok(o.rename.listed === 'Renamed Dynasty' && o.rename.loaded === 'Renamed Dynasty', 'a rename during a save sticks: ' + JSON.stringify(o.rename));
  ok(o.unicode.name && o.unicode.athlete && o.unicode.long && o.unicode.exact && o.unicode.protoSafe, 'emoji, line breaks and U+2028 load back exactly: ' + JSON.stringify(o.unicode));
  ok(o.sim.retriesDuringSim === 0 && o.sim.savedAfter && o.sim.loadedWeek, 'a long sim starts no saves until it is quiet, then saves: ' + JSON.stringify(o.sim));
  ok(o.corrupt.hasBackup && o.corrupt.truncatedLoads && o.corrupt.badSectionLoads, 'a corrupt save or history section falls back to the backup: ' + JSON.stringify(o.corrupt));
  ok(o.fail.err === 'QuotaExceededError' && o.fail.unsaved && o.fail.afterFlush, 'a failed write leaves the game unsaved, and the next flush saves it: ' + JSON.stringify(o.fail));
  ok(o.del.duringWrite === 0 && o.del.retryWaiting === 0 && !o.del.listed, 'a delete during a save, or with a retry waiting, leaves nothing: ' + JSON.stringify(o.del));
  ok(tabs.loaded === 'Tab A wrote last' && tabs.week, 'two tabs: the last save loads (not the backup): ' + JSON.stringify(tabs));
  ok(errors.length === 0, 'no page errors: ' + errors.slice(0, 3).join(' | '));

  await browser.close();
  if (fails.length) {
    console.log('FAIL');
    fails.forEach((f) => console.log(' - ' + f));
    process.exit(1);
  }
  console.log('PASS save safety');
})();
