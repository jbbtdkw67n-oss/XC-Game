/*
 * SaveManager: one save per dynasty (Update 6, Phase 5 — revised).
 *
 * Each dynasty owns exactly ONE save record, keyed by its unique id
 * (`dyn_<dynastyId>`). Autosaves and manual saves both write to that same
 * record, so whichever happened last is the dynasty's save — there is never a
 * separate "autosave" and "main save" for the same dynasty. Starting a new
 * dynasty can never overwrite another one (different id → different key), and
 * deleting a dynasty removes its single record cleanly.
 *
 * Storage is IndexedDB (large worlds exceed localStorage quotas). Writes are
 * transactional (atomic), and each dynasty additionally keeps a rolling
 * recovery point (`dyn_<id>__bak`) written in the background once per in-game
 * year, which Load falls back to if the primary record is ever unreadable.
 *
 * Save index (Code Review Oct 2026): every save also writes a tiny metadata
 * record (`meta:<slotId>`, the save browser's columns only) in the same
 * transaction. The save browser lists from those, so opening Load no longer
 * deserializes every full world (~65 MB+ each). It is also the index a future
 * split-record save format (world / history / season stored separately)
 * hangs off. Dynasties saved by older builds have no meta record yet; the
 * first listing falls back to the full scan once and backfills them.
 *
 * Legacy records from earlier builds (a shared `auto` slot, per-dynasty
 * `auto_<id>` autosaves, and `slot_<timestamp>` manual saves) are transparently
 * consolidated the first time the save list is opened: the most recent record
 * for each dynasty is migrated to the canonical key and the duplicates removed.
 */
(function () {
  const DB_NAME = 'xcd-saves';
  const DB_VERSION = 1;
  const STORE = 'dynasties';
  const BAK_SUFFIX = '__bak';
  const META_PREFIX = 'meta:';
  const isMetaKey = (k) => typeof k === 'string' && k.startsWith(META_PREFIX);
  // In-memory marker so the rolling backup is written at most once per in-game
  // year per dynasty, without an extra IndexedDB read on the hot save path.
  const backupYears = {};

  // Autosave pacing and compression (phone performance pass).
  const SAVE = { EVERY_WEEKS: 3, EVERY_MS: 120000, CHUNK: 256 * 1024 };
  const ENC_GZIP = 'gzip-json';
  const CAN_GZIP = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
  const lastWrite = {};          // dynastyId → { year, week, at } of the last write
  const pending = new Map();     // dynastyId → game with changes not yet written
  const dynOf = (g) => g.dynastyId || 'legacy';
  const isHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

  // gzip a string in CHUNK pieces, yielding between them so the screen keeps
  // drawing. A piece never ends between the two halves of an emoji (a UTF-16
  // surrogate pair). Once the page is hidden (timers are throttled there), the
  // rest goes in one piece.
  async function gzipText(text, fast) {
    const cs = new CompressionStream('gzip');
    const out = new Response(cs.readable).arrayBuffer();
    const w = cs.writable.getWriter();
    const enc = new TextEncoder();
    let i = 0;
    while (i < text.length) {
      let end = (fast || isHidden()) ? text.length : Math.min(text.length, i + SAVE.CHUNK);
      if (end < text.length) {
        const c = text.charCodeAt(end - 1);
        if (c >= 0xD800 && c <= 0xDBFF) end++;
      }
      await w.write(enc.encode(text.slice(i, end)));
      i = end;
      if (i < text.length && !fast && !isHidden()) await new Promise((r) => setTimeout(r, 0));
    }
    await w.close();
    return out;
  }

  async function gunzipText(buf) {
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).text();
  }

  // A stored record's game data, plain or gzipped. A gzipped record's
  // top-level name wins (renaming a dynasty updates only the record).
  const hasData = (r) => !!(r && (r.data || r.dataGz));
  async function recordData(r) {
    if (r.data) return r.data;
    if (!r.dataGz) return null;
    const obj = JSON.parse(await gunzipText(r.dataGz));
    if (r.dynastyName) obj.dynastyName = r.dynastyName;
    return obj;
  }

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'slotId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function withStore(mode, fn) {
    const db = await openDB();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const store = tx.objectStore(STORE);
        const result = fn(store);
        tx.oncomplete = () => resolve(result && result.__value !== undefined ? result.__value : result);
        tx.onerror = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }

  function getRecord(db, slotId) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(slotId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  function getAllRecords(db) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  // Keys only — cheap, no record is deserialized.
  function getAllKeys(db) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  // Just the small `meta:` index records.
  function getMetaRecords(db) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll(IDBKeyRange.bound(META_PREFIX, META_PREFIX + '\uffff'));
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  const canonicalKey = (dynId) => 'dyn_' + dynId;

  // The dynasty a stored record belongs to, tolerant of every historical key
  // shape (canonical `dyn_<id>`, `auto_<id>`, `slot_<ts>`, or the ancient
  // shared `auto`). Prefers the explicit field, then the embedded state.
  function recordDynId(r) {
    if (r.dynastyId) return r.dynastyId;
    if (r.data && r.data.dynastyId) return r.data.dynastyId;
    return r.slotId; // last resort: treat the raw slot as its own dynasty
  }

  // A clean dynasty name even for very old records that predate the
  // dynastyName field (they only carried a label like "Autosave — X").
  function cleanName(r) {
    return r.dynastyName || (r.data && r.data.dynastyName) ||
      (r.label || '').replace(/^Autosave\s+—\s+/, '') || 'Dynasty';
  }

  // Team wins for the save browser: meets the head coach's teams have won.
  // An assistant (recruiting coordinator) shows the head coach they serve
  // under, falling back to the program's meet-win ledger.
  function teamWinsOf(gameState) {
    try {
      const coach = (gameState.getHeadCoach && gameState.getHeadCoach()) || gameState.getPlayerCoach();
      const cr = coach && coach.careerRecord;
      if (cr && cr.teamWins) return cr.teamWins;
      const school = gameState.getPlayerSchool && gameState.getPlayerSchool();
      const Legacy = window.XCD.engine.Legacy;
      if (school && Legacy && Legacy.program) return Legacy.program(gameState, school.id).meetWins || 0;
    } catch (e) { /* fall through */ }
    return 0;
  }

  function buildRecord(gameState, type, opts) {
    const dynId = gameState.dynastyId || 'legacy';
    const rec = {
      slotId: canonicalKey(dynId),
      dynastyId: dynId,
      label: gameState.dynastyName,
      dynastyName: gameState.dynastyName,
      savedAt: Date.now(),
      lastSaveType: type, // 'auto' | 'manual' — whichever wrote last
      year: gameState.year,
      week: gameState.week,
      schoolName: gameState.getPlayerSchool()?.name ||
        (gameState.isAthlete && gameState.isAthlete() ? (gameState.focusSchool()?.name || 'Recruit') : ''),
      coachName: gameState.getPlayerCoach()?.fullName ||
        (gameState.isAthlete && gameState.isAthlete() ? (gameState.getPlayerAthlete()?.fullName || '') : ''),
      teamWins: teamWinsOf(gameState)
    };
    if (!(opts && opts.noData)) rec.data = gameState.toJSON();
    return rec;
  }

  const META_FIELDS = ['slotId', 'dynastyId', 'label', 'dynastyName', 'savedAt',
    'lastSaveType', 'year', 'week', 'schoolName', 'coachName', 'teamWins'];

  // The index record stored beside a full save: the browser's columns only.
  function buildMeta(record) {
    const meta = {};
    META_FIELDS.forEach((k) => { meta[k] = record[k]; });
    meta.dynastyName = cleanName(record);
    meta.forSlot = record.slotId;
    meta.slotId = META_PREFIX + record.slotId;
    return meta;
  }

  function metaOnly(record) {
    const out = {};
    META_FIELDS.forEach((k) => { out[k] = record[k]; });
    if (record.forSlot) out.slotId = record.forSlot; // a meta: index record
    out.dynastyName = cleanName(record);
    out.isAuto = record.lastSaveType ? record.lastSaveType === 'auto' : /^auto/.test(record.slotId || '');
    return out;
  }

  // Every stored key that belongs to a dynasty (primary + backup + all legacy
  // shapes) — used to fully delete or rename a dynasty regardless of history.
  function belongsToDynasty(r, dynId) {
    if (recordDynId(r) === dynId) return true;
    const bases = [canonicalKey(dynId), 'auto_' + dynId, dynId];
    return bases.some((b) => r.slotId === b || r.slotId === b + BAK_SUFFIX);
  }

  // Every stored key for one dynasty. When the store holds only canonical
  // `dyn_` saves (plus their backups and index records), the keys are known
  // without reading any record; legacy key shapes fall back to a full scan.
  async function keysForDynasty(db, dynId) {
    const keys = await getAllKeys(db);
    const legacy = keys.some((k) => !isMetaKey(k) && !String(k).startsWith('dyn_'));
    if (!legacy) {
      const canon = canonicalKey(dynId);
      const want = new Set([canon, canon + BAK_SUFFIX, META_PREFIX + canon, dynId, dynId + BAK_SUFFIX]);
      return keys.filter((k) => want.has(k));
    }
    const all = await getAllRecords(db);
    return all.filter((r) => belongsToDynasty(r, dynId) ||
      (isMetaKey(r.slotId) && belongsToDynasty({ slotId: r.forSlot, dynastyId: r.dynastyId }, dynId)))
      .map((r) => r.slotId);
  }

  /*
   * Write one record: the world is turned into JSON at once (a consistent
   * snapshot), then gzipped in small pieces so the screen keeps drawing.
   * Browsers without CompressionStream store the plain object as before.
   */
  async function writeRecord(gameState, type, opts) {
    const dynId = dynOf(gameState);
    const o = opts || {};
    const at = { year: gameState.year, week: gameState.week, at: Date.now() };
    let record;
    if (CAN_GZIP) {
      record = buildRecord(gameState, type, { noData: true });
      const json = JSON.stringify(gameState.toJSON());
      record.enc = ENC_GZIP;
      record.dataGz = await gzipText(json, !!o.fast);
    } else {
      record = buildRecord(gameState, type);
    }
    await withStore('readwrite', (store) => {
      store.put(record);
      store.put(buildMeta(record));
      // Retire the old separate autosave slot (and its backup) so a dynasty
      // never shows both an autosave and a main save again.
      store.delete('auto_' + dynId);
      store.delete('auto_' + dynId + BAK_SUFFIX);
      store.delete(META_PREFIX + 'auto_' + dynId);
    });
    lastWrite[dynId] = at;
    // A rolling backup once per in-game year (fire-and-forget).
    if (type === 'auto' && backupYears[dynId] !== gameState.year) {
      backupYears[dynId] = gameState.year;
      const copy = Object.assign({}, record, { slotId: canonicalKey(dynId) + BAK_SUFFIX });
      withStore('readwrite', (store) => store.put(copy)).catch(() => { /* best-effort */ });
    }
    return record;
  }

  // Rebuild a game from a stored record. Loading counts as saved: the next
  // autosave is paced from here.
  async function loadGame(rec) {
    const data = await recordData(rec);
    if (!data) return null;
    const game = window.XCD.engine.GameState.fromJSON(data);
    lastWrite[dynOf(game)] = { year: game.year, week: game.week, at: Date.now() };
    return game;
  }

  // Writes run one at a time, in the order asked for, so an older snapshot
  // can never land on top of a newer one.
  let queue = Promise.resolve();
  function enqueue(job) {
    const run = queue.then(job, job);
    queue = run.catch(() => { /* the caller sees the error */ });
    return run;
  }

  // Is an autosave due now, or can it wait for the next one?
  function autosaveDue(gameState) {
    const lw = lastWrite[dynOf(gameState)];
    if (!lw) return true;                                    // never saved this session
    if (gameState.year !== lw.year) return true;             // a new season (rollover)
    if (gameState.week < lw.week) return true;
    if (gameState.week - lw.week >= SAVE.EVERY_WEEKS) return true;
    return Date.now() - lw.at >= SAVE.EVERY_MS;
  }

  const SaveManager = {
    /*
     * Write the dynasty's single save record now (used by manualSave and by
     * autosaves that are due). Also clears any legacy per-dynasty autosave
     * slot so exactly one record remains going forward.
     */
    async save(gameState, type, opts) {
      pending.delete(dynOf(gameState)); // this write covers anything waiting
      return enqueue(() => writeRecord(gameState, type || 'manual', opts));
    },

    async manualSave(gameState) {
      return this.save(gameState, 'manual');
    },

    /*
     * Autosave (phone performance): turning the whole world into a save takes
     * long enough to hitch the screen, so a sim week no longer writes every
     * time. The game is marked unsaved, and the write happens when one is due:
     * every few sim weeks, a minute or two of play, a new season, the first
     * save of a session, or `force`. Leaving the app (hidden / pagehide) and
     * quitting to the menu write whatever is waiting.
     */
    async autoSave(gameState, opts) {
      const o = opts || {};
      pending.set(dynOf(gameState), gameState);
      if (!o.force && !autosaveDue(gameState)) return null;
      return this.save(gameState, 'auto', o);
    },

    // Write every autosave still waiting. `fast` gzips in one go (used when
    // the app is going to the background and nothing is on screen).
    async flush(opts) {
      const games = Array.from(pending.values());
      const out = [];
      for (const g of games) out.push(await this.save(g, 'auto', opts));
      await queue; // and any write already under way
      return out;
    },

    hasUnsaved() { return pending.size > 0; },
    SETTINGS: SAVE,

    /*
     * Load a dynasty by id. Tries the canonical record, then legacy key shapes,
     * then their backups, then a full scan — so any save, however old, loads.
     */
    async load(dynId) {
      // Anything still waiting to be written goes first, so the store is current.
      await this.flush().catch(() => { /* best-effort */ });
      const db = await openDB();
      try {
        const bases = [canonicalKey(dynId), 'auto_' + dynId, dynId];
        for (const base of bases) {
          let rec = await getRecord(db, base).catch(() => null);
          let game = rec && hasData(rec) ? await loadGame(rec).catch(() => null) : null;
          if (!game) {
            rec = await getRecord(db, base + BAK_SUFFIX).catch(() => null);
            game = rec && hasData(rec) ? await loadGame(rec).catch(() => null) : null;
          }
          if (game) return game;
        }
        // Last resort: newest non-backup record that belongs to this dynasty.
        const all = await getAllRecords(db);
        const match = all
          .filter((r) => !r.slotId.endsWith(BAK_SUFFIX) && hasData(r) && belongsToDynasty(r, dynId))
          .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
        if (match) return loadGame(match);
        return null;
      } finally {
        db.close();
      }
    },

    /*
     * One row per dynasty for the save browser. Consolidates legacy duplicates
     * in place: for each dynasty, keep the most recent record under the
     * canonical key and delete every other record (and stray backups).
     */
    async listSlots() {
      const db = await openDB();
      try {
        // Fast path: every save already has its index record — list from the
        // index alone, without reading a single world.
        const keys = await getAllKeys(db);
        const primaries = keys.filter((k) => !isMetaKey(k) && !String(k).endsWith(BAK_SUFFIX));
        const metas = await getMetaRecords(db);
        const metaFor = {};
        metas.forEach((m) => { metaFor[m.forSlot] = m; });
        if (primaries.every((k) => String(k).startsWith('dyn_') && metaFor[k])) {
          return primaries.map((k) => metaOnly(metaFor[k]))
            .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
        }

        // Slow path (saves from older builds): full scan, consolidate, and
        // backfill the index so the next listing is fast.
        const all = await getAllRecords(db);
        const groups = {};
        all.forEach((r) => {
          if (isMetaKey(r.slotId)) return;          // index records
          if (r.slotId.endsWith(BAK_SUFFIX)) return; // backups are silent
          const dynId = recordDynId(r);
          (groups[dynId] = groups[dynId] || []).push(r);
        });

        const rows = [];
        const puts = [];
        const dels = [];
        Object.keys(groups).forEach((dynId) => {
          const list = groups[dynId].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
          const newest = list[0];
          const canonical = canonicalKey(dynId);
          // Migrate the newest to the canonical key if needed.
          if (newest.slotId !== canonical) {
            const migrated = Object.assign({}, newest, {
              slotId: canonical,
              dynastyId: dynId,
              dynastyName: cleanName(newest),
              lastSaveType: newest.lastSaveType || (/^auto/.test(newest.slotId) ? 'auto' : 'manual')
            });
            if (migrated.data) {
              migrated.data.dynastyName = migrated.dynastyName;
              // Stamp the id into the embedded state so a later load + autosave
              // reuses this same canonical slot (never spawns a duplicate).
              migrated.data.dynastyId = dynId;
            }
            puts.push(migrated);
            puts.push(buildMeta(migrated));
            rows.push(metaOnly(migrated));
          } else {
            if (!metaFor[canonical]) puts.push(buildMeta(newest));
            rows.push(metaOnly(newest));
          }
          // Delete every non-canonical record for this dynasty, plus backups.
          list.forEach((r) => {
            if (r.slotId !== canonical) {
              dels.push(r.slotId); dels.push(r.slotId + BAK_SUFFIX); dels.push(META_PREFIX + r.slotId);
            }
          });
        });

        if (puts.length || dels.length) {
          await withStore('readwrite', (store) => {
            puts.forEach((p) => store.put(p));
            dels.forEach((k) => store.delete(k));
          }).catch(() => { /* consolidation is best-effort */ });
        }

        return rows.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
      } finally {
        db.close();
      }
    },

    /*
     * Delete an entire dynasty: every record that belongs to it, whatever key
     * shape it was stored under, including backups.
     */
    async deleteDynasty(dynId) {
      const db = await openDB();
      let keys;
      try {
        keys = await keysForDynasty(db, dynId);
      } finally {
        db.close();
      }
      await withStore('readwrite', (store) => { keys.forEach((k) => store.delete(k)); });
      return keys.length;
    },

    /*
     * Rename a dynasty without touching its world. Updates every record that
     * belongs to it (and the embedded state) so the new name sticks.
     */
    async renameDynasty(dynId, newName) {
      const db = await openDB();
      let matches;
      try {
        const keys = await keysForDynasty(db, dynId);
        matches = (await Promise.all(keys.map((k) => getRecord(db, k).catch(() => null)))).filter(Boolean);
      } finally {
        db.close();
      }
      if (!matches.length) return false;
      const name = (newName || '').trim();
      if (!name) return false;
      await withStore('readwrite', (store) => {
        matches.forEach((r) => {
          r.dynastyName = name;
          r.label = name;
          if (r.data) r.data.dynastyName = name;
          store.put(r);
        });
      });
      return true;
    },

    exportToFile(gameState) {
      const json = JSON.stringify(gameState.toJSON());
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = (gameState.dynastyName || 'dynasty').replace(/[^a-z0-9-_]+/gi, '_');
      a.download = `xcd_${safeName}_Y${gameState.year}W${gameState.week}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    },

    importFromFile(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const obj = JSON.parse(reader.result);
            if (!obj.world || (!obj.playerSchoolId && !obj.playerAthleteId)) {
              throw new Error('Not a valid Cross Country Dynasty save file.');
            }
            const game = window.XCD.engine.GameState.fromJSON(obj);
            // An imported dynasty is its own dynasty: give it a fresh id so it
            // can never share a save slot with the file's origin.
            game.dynastyId = window.XCD.engine.GameState.newDynastyId();
            resolve(game);
          } catch (err) {
            reject(err);
          }
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });
    }
  };

  // Leaving the app (switching away, locking the phone, closing the tab):
  // write whatever is waiting, in one go, while there is still time.
  if (typeof document !== 'undefined' && document.addEventListener) {
    const leave = () => { if (pending.size) SaveManager.flush({ fast: true }).catch(() => { /* best-effort */ }); };
    document.addEventListener('visibilitychange', () => { if (isHidden()) leave(); });
    window.addEventListener('pagehide', leave);
  }

  window.XCD.engine.SaveManager = SaveManager;
})();
