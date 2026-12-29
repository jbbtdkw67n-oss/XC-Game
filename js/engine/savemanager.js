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
  // History sections live in records of their own (`hist:<slot>:<section>`),
  // rewritten only when that section changed (see writeRecord).
  const HIST_PREFIX = 'hist:';
  const isHistKey = (k) => typeof k === 'string' && k.startsWith(HIST_PREFIX);
  // Index and history records are never a dynasty's main save.
  const isAuxKey = (k) => isMetaKey(k) || isHistKey(k);
  const histRecordKey = (slot, section) => HIST_PREFIX + slot + ':' + section;
  // In-memory marker so the rolling backup is written at most once per in-game
  // year per dynasty, without an extra IndexedDB read on the hot save path.
  const backupYears = {};

  // Autosave pacing and compression (phone performance pass).
  // SLICE_MS: how long the save works before letting the screen draw.
  // BATCH: people (or schools, coaches, meets…) per piece of a streamed save.
  const SAVE = { EVERY_WEEKS: 3, EVERY_MS: 120000, CHUNK: 256 * 1024, SLICE_MS: 12, BATCH: 500 };
  const ENC_GZIP = 'gzip-json';   // one gzipped JSON document (older builds)
  const ENC_PARTS = 'gzip-parts'; // gzipped lines, one piece of the save each
  const CAN_GZIP = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
  const lastWrite = {};          // dynastyId → { year, week, at } of the last write
  // A write streaming in pieces, per dynasty: { stale }. A newer save of
  // the same dynasty, or a week advanced under it, makes it stale; a stale
  // write is dropped before anything is stored, and a fresh one follows.
  const inflight = new Map();
  const forceNext = new Set();   // a dropped write: the next autosave writes
  const ABORT = { stale: true };
  // Writes dropped in a row, per dynasty. After two, the next write runs in
  // one go (no pauses, like older builds), so a save always lands even while
  // the player keeps tapping or advancing.
  const drops = new Map();
  const ATOMIC_AFTER = 2;
  const retryTimers = new Map(); // dynastyId → timer of a waiting retry
  // The last tap, key or edit. A user action may change the game without
  // advancing the week, so it makes a streaming write stale too (see touch).
  let lastTouch = 0;
  const pending = new Map();     // dynastyId → game with changes not yet written
  // Games whose dynasty was deleted: no save path may write them again (an
  // autosave on the way to the menu, a retry of a dropped write, ...).
  const deletedGames = new WeakSet();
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

  /*
   * Saving in pieces (phone performance pass, part 2). The save is never
   * built as one big copy or one big string: each piece (a top-level field,
   * a batch of 500 athletes compacted on the spot, a batch of schools…) is
   * turned into one line of JSON, gzipped and dropped before the next, with
   * a pause every few milliseconds so the screen keeps drawing. A line is
   * [op, path, value]: 's' sets the value at path, 'm' merges its entries
   * into the object there. Loading reads the lines back one at a time.
   * Every piece must come from the same moment: if the week advances or the
   * game is saved again while one runs, that write is dropped (see
   * inflight) and the newer state is written instead.
   */
  const PARTS_HEADER = JSON.stringify({ fmt: 'xcd-parts', v: 1 });
  // Containers whose children are saved one by one; a child with more than
  // BATCH entries is saved in batches.
  const SPLIT = { world: true, season: true };
  const skipValue = (v) => v === undefined || typeof v === 'function' || typeof v === 'symbol';
  const plainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && typeof v.toJSON !== 'function';

  function* bodyLines(gameState) {
    const shell = gameState.saveShell();
    const people = window.XCD.engine.GameState.SAVE_PEOPLE || {};
    const line = (op, path, v) => JSON.stringify([op, path, v]) + '\n';
    yield PARTS_HEADER + '\n';
    for (const k of Object.keys(shell)) {
      const v = shell[k];
      if (skipValue(v)) continue;
      // History is saved section by section in records of its own; a
      // placeholder keeps its place in the save's field order.
      if (k === 'history') { yield line('s', [k], null); continue; }
      if (!SPLIT[k] || !plainObject(v)) { yield line('s', [k], v); continue; }
      yield line('s', [k], {});
      for (const c of Object.keys(v)) {
        const cv = v[c];
        if (skipValue(cv)) continue;
        const compact = k === 'world' && people[c] ? people[c]() : null;
        if (!compact && (!plainObject(cv) || Object.keys(cv).length <= SAVE.BATCH)) { yield line('s', [k, c], cv); continue; }
        if (!cv || typeof cv !== 'object') { yield line('s', [k, c], cv); continue; }
        yield line('s', [k, c], {});
        const ids = Object.keys(cv);
        for (let i = 0; i < ids.length; i += SAVE.BATCH) {
          const batch = {};
          const end = Math.min(ids.length, i + SAVE.BATCH);
          for (let j = i; j < end; j++) {
            const x = cv[ids[j]];
            if (skipValue(x)) continue;
            batch[ids[j]] = compact ? compact(x) : x;
          }
          yield line('m', [k, c], batch);
        }
      }
    }
  }

  // A pause for the screen every SLICE_MS of work (none when `fast`, or
  // once the page is hidden, where timers are slowed).
  // A message to ourselves comes back right after the screen's turn,
  // without the ~4 ms browsers add to chained zero-delay timers.
  const yieldNow = (function () {
    if (typeof MessageChannel === 'undefined') return () => new Promise((r) => setTimeout(r, 0));
    const ch = new MessageChannel();
    const waiting = [];
    ch.port1.onmessage = () => { const r = waiting.shift(); if (r) r(); };
    return () => new Promise((r) => { waiting.push(r); ch.port2.postMessage(0); });
  })();
  function slicer(fast) {
    let last = performance.now();
    return async () => {
      if (fast || isHidden() || performance.now() - last < SAVE.SLICE_MS) return;
      await yieldNow();
      last = performance.now();
    };
  }

  // gzip what a generator of strings produces, piece by piece. `live()`
  // false (the game moved on) stops it: the write is dropped.
  async function gzipLines(gen, fast, live) {
    const cs = new CompressionStream('gzip');
    const out = new Response(cs.readable).arrayBuffer();
    const w = cs.writable.getWriter();
    const enc = new TextEncoder();
    const tick = slicer(fast);
    for (const piece of gen) {
      await w.write(enc.encode(piece));
      await tick();
      if (live && !live()) {
        w.abort().catch(() => {});
        out.catch(() => {});
        throw ABORT;
      }
    }
    await w.close();
    return out;
  }

  function setKey(o, k, v) {
    if (k === '__proto__') Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
    else o[k] = v;
  }
  function applyLine(root, rec) {
    const op = rec[0], path = rec[1], v = rec[2];
    let o = root;
    for (let i = 0; i < path.length - 1; i++) {
      if (!o[path[i]] || typeof o[path[i]] !== 'object') setKey(o, path[i], {});
      o = o[path[i]];
    }
    const k = path[path.length - 1];
    if (op === 'm') {
      if (!o[k] || typeof o[k] !== 'object') setKey(o, k, {});
      const t = o[k];
      // People arrive built (current-version saves), batch by batch.
      const GS = window.XCD.engine.GameState;
      const build = path.length === 2 && path[0] === 'world' && root.saveVersion === GS.SAVE_VERSION &&
        GS.LOAD_PEOPLE && GS.LOAD_PEOPLE[k];
      for (const id of Object.keys(v)) setKey(t, id, build ? build(v[id]) : v[id]);
    } else {
      setKey(o, k, v);
    }
  }

  // Read a pieces save back: unzip as a stream, parse one line at a time.
  async function readParts(buf, fast) {
    const reader = new Blob([buf]).stream()
      .pipeThrough(new DecompressionStream('gzip'))
      .pipeThrough(new TextDecoderStream())
      .getReader();
    const root = {};
    const tick = slicer(fast);
    let rest = '';
    let first = true;
    const take = (text) => {
      if (first) {
        const h = JSON.parse(text);
        if (!h || h.fmt !== 'xcd-parts') throw new Error('Not a pieces save');
        first = false;
        return;
      }
      applyLine(root, JSON.parse(text));
    };
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      rest += value;
      let nl = rest.indexOf('\n');
      if (nl < 0) continue;
      let start = 0;
      while (nl >= 0) {
        if (nl > start) take(rest.slice(start, nl));
        start = nl + 1;
        nl = rest.indexOf('\n', start);
      }
      rest = rest.slice(start);
      await tick();
    }
    if (rest) take(rest);
    if (first) throw new Error('Empty save');
    return root;
  }

  /*
   * A fingerprint of one history section: a hash over every value in it.
   * Walking the section costs far less than packing, gzipping and writing
   * it, so each save rewrites only the sections whose fingerprint changed.
   */
  const F64 = new Float64Array(1);
  const U32 = new Uint32Array(F64.buffer);
  function fingerprint(v) {
    const P = 16777619;
    let h = 0x811c9dc5 | 0;
    let n = 0;
    const stack = [v];
    while (stack.length) {
      const x = stack.pop();
      n++;
      if (x === null || x === undefined) { h = Math.imul(h ^ 7, P); continue; }
      const t = typeof x;
      if (t === 'function' || t === 'symbol') { h = Math.imul(h ^ 7, P); continue; } // null in arrays, like JSON
      if (t === 'string') {
        h = Math.imul(h ^ (x.length + 11), P);
        for (let i = 0; i < x.length; i++) h = Math.imul(h ^ x.charCodeAt(i), P);
        continue;
      }
      // Every bit of the number: a change in the last decimal counts.
      if (t === 'number') { F64[0] = x; h = Math.imul(h ^ U32[0], P); h = Math.imul(h ^ U32[1], P); continue; }
      if (t === 'boolean') { h = Math.imul(h ^ (x ? 3 : 5), P); continue; }
      if (t !== 'object') continue;
      if (Array.isArray(x)) {
        h = Math.imul(h ^ (x.length + 101), P);
        for (let i = x.length - 1; i >= 0; i--) stack.push(x[i]);
        continue;
      }
      // Like JSON: fields holding undefined or a function don't count.
      const ks = Object.keys(x);
      let m = 0;
      for (let i = ks.length - 1; i >= 0; i--) {
        const k = ks[i];
        const y = x[k];
        if (y === undefined || typeof y === 'function' || typeof y === 'symbol') continue;
        m++;
        h = Math.imul(h ^ (k.length + 13), P);
        for (let j = 0; j < k.length; j++) h = Math.imul(h ^ k.charCodeAt(j), P);
        stack.push(y);
      }
      h = Math.imul(h ^ (m + 211), P);
    }
    return (h >>> 0).toString(36) + '.' + n;
  }

  // What each dynasty's stored history sections hold right now:
  // dynastyId → Map(section → { fp, stamp, gz }). Filled by saves and loads;
  // a section whose fingerprint matches is not written again.
  const histCache = {};
  let stampSeq = 0;
  const newStamp = () => Date.now().toString(36) + '.' + (++stampSeq).toString(36);

  // A stored record's game data, plain or gzipped. A gzipped record's
  // top-level name wins (renaming a dynasty updates only the record).
  const hasData = (r) => !!(r && (r.data || r.dataGz));
  // `out.hist` (pieces saves) receives the sections read: section → { stamp, gz }.
  // `lenient` loads a save even if a history section is missing or from
  // another write (the last resort when the backup won't load either).
  async function recordData(r, db, opts) {
    const o = opts || {};
    if (r.data) return r.data;
    if (!r.dataGz) return null;
    let obj;
    if (r.enc === ENC_PARTS) {
      obj = await readParts(r.dataGz);
      if (r.hist) {
        const history = {};
        for (const section of Object.keys(r.hist)) {
          const hr = await getRecord(db, histRecordKey(r.slotId, section)).catch(() => null);
          if (!hr || hr.stamp !== r.hist[section] || !hr.gz) {
            if (o.lenient) continue;
            throw new Error('History section out of step: ' + section);
          }
          const SC = window.XCD.engine.GameState.SaveCodec;
          history[section] = SC.unpack(JSON.parse(await gunzipText(hr.gz)));
          if (o.out) o.out[section] = { stamp: hr.stamp, fp: hr.fp, gz: hr.gz };
        }
        obj.history = history;
      }
    } else {
      obj = JSON.parse(await gunzipText(r.dataGz));
    }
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
        // A transaction can also end in an abort with no error event (a full
        // disk at commit, an exception in a callback). Without this the write
        // would never settle, and every save queued after it would wait forever.
        tx.onabort = () => reject(tx.error || new DOMException('The save was not stored', 'AbortError'));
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
    // Which history sections the stored save goes with (pieces saves): a
    // write checks it, so a save from another tab can't leave this one's
    // sections out of step.
    if (record.hist) meta.hist = record.hist;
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
    const canon = canonicalKey(dynId);
    const histOf = (k) => isHistKey(k) && (k.startsWith(HIST_PREFIX + canon + ':') || k.startsWith(HIST_PREFIX + canon + BAK_SUFFIX + ':'));
    const legacy = keys.some((k) => !isAuxKey(k) && !String(k).startsWith('dyn_'));
    if (!legacy) {
      const want = new Set([canon, canon + BAK_SUFFIX, META_PREFIX + canon, dynId, dynId + BAK_SUFFIX]);
      return keys.filter((k) => want.has(k) || histOf(k));
    }
    const all = await getAllRecords(db);
    return all.filter((r) => histOf(r.slotId) || (!isHistKey(r.slotId) && (belongsToDynasty(r, dynId) ||
      (isMetaKey(r.slotId) && belongsToDynasty({ slotId: r.forSlot, dynastyId: r.dynastyId }, dynId)))))
      .map((r) => r.slotId);
  }

  /*
   * Write one save. With CompressionStream (Safari 16.4+, every current
   * browser): the main record is streamed in pieces (bodyLines), and the
   * history goes into one record per section, written only when the section
   * changed since it was last stored. The main record lists the stamp of
   * every section it goes with; all of it lands in one transaction, so the
   * two can never get out of step. Without CompressionStream the plain
   * object is stored as before.
   */
  async function writeRecord(gameState, type, opts) {
    const dynId = dynOf(gameState);
    const o = opts || {};
    // Never save a world caught part-way through a week (advanceWeekAsync):
    // wait for the week to finish, or — when the app is being hidden or
    // closed and there's no time to wait — finish it now.
    if (gameState.isAdvancing && gameState.isAdvancing()) {
      if (o.fast) gameState.finishAdvanceNow();
      else await gameState._weekDone;
    }
    const at = { year: gameState.year, week: gameState.week, at: Date.now() };
    if (!CAN_GZIP) {
      const record = buildRecord(gameState, type);
      await withStore('readwrite', (store) => {
        store.put(record);
        store.put(buildMeta(record));
        store.delete('auto_' + dynId);
        store.delete('auto_' + dynId + BAK_SUFFIX);
        store.delete(META_PREFIX + 'auto_' + dynId);
      });
      lastWrite[dynId] = at;
      return record;
    }
    // After two dropped writes in a row this one runs in one go: nothing
    // else runs until it has read the whole game, so it can't be dropped.
    const atomic = (drops.get(dynId) || 0) >= ATOMIC_AFTER;
    const token = { stale: false, rev: gameState._rev, atomic, touched: false, cancelled: false, game: gameState };
    inflight.set(dynId, token);
    const live = () => !token.stale && gameState._rev === token.rev &&
      !(gameState.isAdvancing && gameState.isAdvancing()); // a week started mid-write
    try {
      const rec = await writePieces(gameState, type, atomic ? Object.assign({}, o, { fast: true }) : o, dynId, at, live);
      drops.delete(dynId);
      // A tap during a one-go write: write again shortly, to be sure.
      if (token.touched) waitAndRetry(dynId, gameState);
      return rec;
    } catch (e) {
      if (e !== ABORT) {
        // Not stored: the game stays unsaved, so leaving the app tries again.
        if (!token.cancelled) pending.set(dynId, gameState);
        throw e;
      }
      if (token.cancelled) return null; // the dynasty was deleted
      // Dropped: the game moved on mid-write. What's waiting gets written by
      // the next save (due at once), or once the game has been quiet a moment.
      drops.set(dynId, (drops.get(dynId) || 0) + 1);
      waitAndRetry(dynId, gameState);
      return null;
    } finally {
      if (inflight.get(dynId) === token) inflight.delete(dynId);
    }
  }

  // Mark the game unsaved and write it once nothing has changed for a
  // moment: no week advanced and no tap in RETRY_MS. During a long Sim To
  // this waits for the end instead of starting saves the next week drops.
  const RETRY_MS = 1500;
  function waitAndRetry(dynId, gameState) {
    pending.set(dynId, gameState);
    forceNext.add(dynId);
    if (retryTimers.has(dynId)) return;
    let rev = gameState._rev;
    let seen = lastTouch;
    const arm = () => retryTimers.set(dynId, setTimeout(fire, RETRY_MS));
    function fire() {
      retryTimers.delete(dynId);
      const g = pending.get(dynId);
      if (!g || inflight.has(dynId)) return; // saved, deleted, or a write under way
      if (g._rev !== rev || lastTouch !== seen) { rev = g._rev; seen = lastTouch; arm(); return; }
      SaveManager.autoSave(g).catch(() => { /* the next save retries */ });
    }
    arm();
  }

  // A tap, key or edit: a write streaming now may not match the game any
  // more, so it is dropped (a one-go write is only marked to write again).
  function touch() {
    lastTouch = performance.now();
    inflight.forEach((t) => { if (t.atomic) t.touched = true; else t.stale = true; });
  }

  // Forget everything waiting for a dynasty that is being deleted.
  function forget(dynId) {
    const cur = inflight.get(dynId);
    if (cur) { cur.stale = true; cur.cancelled = true; }
    pending.delete(dynId);
    forceNext.delete(dynId);
    drops.delete(dynId);
    clearTimeout(retryTimers.get(dynId));
    retryTimers.delete(dynId);
  }

  async function writePieces(gameState, type, o, dynId, at, live) {
    const record = buildRecord(gameState, type, { noData: true });
    const slot = record.slotId;
    const SC = window.XCD.engine.GameState.SaveCodec;
    const tick = slicer(!!o.fast);

    // History: fingerprint every section now (the same moment as the rest
    // of the save), then pack and gzip only the ones that changed.
    const cache = histCache[dynId] || new Map();
    const next = new Map();
    const dirty = [];
    const history = gameState.history;
    if (history) {
      // One section at a time: fingerprint it, and if it changed, pack it
      // at once (the same moment), then gzip it. Anything that changes the
      // game in a pause makes this write stale (see live).
      for (const k of Object.keys(history)) {
        if (skipValue(history[k])) continue;
        const fp = fingerprint(history[k]);
        const had = cache.get(k);
        if (had && had.fp === fp) { next.set(k, had); await tick(); continue; }
        let text = JSON.stringify(SC.pack(history[k]));
        next.set(k, { fp, stamp: newStamp(), gz: null });
        if (!live()) throw ABORT;
        const gz = await gzipText(text, !!o.fast);
        text = null;
        next.get(k).gz = gz;
        dirty.push(k);
        await tick();
        if (!live()) throw ABORT;
      }
      record.hist = {};
      next.forEach((e, k) => { record.hist[k] = e.stamp; });
    }
    record.enc = ENC_PARTS;
    record.dataGz = await gzipLines(bodyLines(gameState), !!o.fast, live);
    if (!live()) throw ABORT;

    const histRec = (slotId, k, e) => ({ slotId: histRecordKey(slotId, k), forSlot: slotId, dynastyId: dynId, section: k, stamp: e.stamp, fp: e.fp, gz: e.gz });
    const dirtySet = new Set(dirty);
    let failure = null;
    await withStore('readwrite', (store) => {
      // What the store holds now (its index record lists the stamps). A
      // section this game didn't change but the store has from another
      // write (another tab) is written again from this game's copy.
      const q = store.get(META_PREFIX + slot);
      q.onsuccess = () => { try { putAll(); } catch (e) { failure = e; try { store.transaction.abort(); } catch (_) { /* already over */ } } };
      const putAll = () => {
        const stored = (q.result && q.result.hist) || null;
        store.put(record);
        store.put(buildMeta(record));
        next.forEach((e, k) => {
          if (dirtySet.has(k) || !stored || stored[k] !== e.stamp) store.put(histRec(slot, k, e));
        });
        // Sections the history no longer has.
        cache.forEach((e, k) => { if (!next.has(k)) store.delete(histRecordKey(slot, k)); });
        // Retire the old separate autosave slot (and its backup) so a dynasty
        // never shows both an autosave and a main save again.
        store.delete('auto_' + dynId);
        store.delete('auto_' + dynId + BAK_SUFFIX);
        store.delete(META_PREFIX + 'auto_' + dynId);
      };
    }).catch((e) => { throw failure || e; });
    histCache[dynId] = next;
    lastWrite[dynId] = at;
    forceNext.delete(dynId);
    // Nothing changed while this write ran (it would be stale), so it covers
    // whatever an earlier dropped write left waiting.
    if (pending.get(dynId) === gameState) pending.delete(dynId);
    // A rolling backup once per in-game year (fire-and-forget), with its own
    // copy of every history section.
    if (type === 'auto' && backupYears[dynId] !== gameState.year) {
      backupYears[dynId] = gameState.year;
      const bak = slot + BAK_SUFFIX;
      const copy = Object.assign({}, record, { slotId: bak });
      // In the queue, so a delete or rename that follows comes after it.
      enqueue(() => withStore('readwrite', (store) => {
        store.put(copy);
        next.forEach((e, k) => store.put(histRec(bak, k, e)));
      })).catch(() => { /* best-effort */ });
    }
    return record;
  }

  // Rebuild a game from a stored record. Loading counts as saved: the next
  // autosave is paced from here. A dynasty's own main record also tells the
  // history cache what is stored, so the next save rewrites only what changes.
  async function loadGame(rec, db, opts) {
    const read = {};
    const data = await recordData(rec, db, Object.assign({ out: read }, opts));
    if (!data) return null;
    const game = window.XCD.engine.GameState.fromJSON(data);
    const dynId = dynOf(game);
    lastWrite[dynId] = { year: game.year, week: game.week, at: Date.now() };
    const cache = new Map();
    if (rec.enc === ENC_PARTS && rec.slotId === canonicalKey(dynId) && game.history) {
      // The fingerprint stored with each section (no walk over the history
      // on load). If loading changed a section, the next save sees a
      // different fingerprint and rewrites it.
      Object.keys(read).forEach((k) => {
        if (game.history[k] !== undefined) cache.set(k, { fp: read[k].fp || fingerprint(game.history[k]), stamp: read[k].stamp, gz: read[k].gz });
      });
    }
    histCache[dynId] = cache;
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
    if (forceNext.has(dynOf(gameState))) return true;    // a dropped write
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
      if (deletedGames.has(gameState)) return null; // its dynasty was deleted
      const dynId = dynOf(gameState);
      pending.delete(dynId); // this write covers anything waiting
      const cur = inflight.get(dynId);
      if (cur) cur.stale = true; // a write under way is now out of date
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
      if (deletedGames.has(gameState)) return null; // its dynasty was deleted
      pending.set(dynOf(gameState), gameState);
      // Something changed: a write under way no longer matches the game.
      const cur = inflight.get(dynOf(gameState));
      if (cur) { cur.stale = true; forceNext.add(dynOf(gameState)); }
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

    // Something may have changed outside a week (the listeners below call
    // this on every tap, key and edit; game code may call it too).
    touch,

    // Resolves once no save is queued or being written.
    idle() { return queue; },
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
          const rec = await getRecord(db, base).catch(() => null);
          let game = rec && hasData(rec) ? await loadGame(rec, db).catch(() => null) : null;
          if (!game) {
            const bak = await getRecord(db, base + BAK_SUFFIX).catch(() => null);
            game = bak && hasData(bak) ? await loadGame(bak, db).catch(() => null) : null;
          }
          // Last resort: the main save with whatever history it can find.
          if (!game && rec && rec.enc === ENC_PARTS) game = await loadGame(rec, db, { lenient: true }).catch(() => null);
          if (game) return game;
        }
        // Last resort: newest non-backup record that belongs to this dynasty.
        const all = await getAllRecords(db);
        const match = all
          .filter((r) => !isAuxKey(r.slotId) && !r.slotId.endsWith(BAK_SUFFIX) && hasData(r) && belongsToDynasty(r, dynId))
          .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
        if (match) return loadGame(match, db, { lenient: true });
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
        const primaries = keys.filter((k) => !isAuxKey(k) && !String(k).endsWith(BAK_SUFFIX));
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
          if (isAuxKey(r.slotId)) return;           // index + history records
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
    // `game` (optional): the in-memory game of that dynasty, if one is open —
    // it is never saved again. Any game waiting to autosave, or being
    // written, is retired the same way.
    async deleteDynasty(dynId, game) {
      if (game) deletedGames.add(game);
      if (pending.has(dynId)) deletedGames.add(pending.get(dynId));
      const cur = inflight.get(dynId);
      if (cur && cur.game) deletedGames.add(cur.game);
      // A write under way or waiting for this dynasty is dropped for good,
      // and the delete runs after it, so nothing brings the dynasty back.
      forget(dynId);
      return enqueue(async () => {
        const db = await openDB();
        let keys;
        try {
          keys = await keysForDynasty(db, dynId);
        } finally {
          db.close();
        }
        await withStore('readwrite', (store) => { keys.forEach((k) => store.delete(k)); });
        delete histCache[dynId];
        delete lastWrite[dynId];
        delete backupYears[dynId];
        return keys.length;
      });
    },

    /*
     * Rename a dynasty without touching its world. Updates every record that
     * belongs to it (and the embedded state) so the new name sticks.
     */
    async renameDynasty(dynId, newName) {
      // After any write under way (it would put the old name back).
      return enqueue(() => this._rename(dynId, newName));
    },

    async _rename(dynId, newName) {
      const db = await openDB();
      let matches;
      try {
        const keys = (await keysForDynasty(db, dynId)).filter((k) => !isHistKey(k));
        matches = (await Promise.all(keys.map((k) => getRecord(db, k).catch(() => null)))).filter(Boolean);
      } finally {
        db.close();
      }
      if (!matches.length) return false;
      const name = (newName || '').trim();
      if (!name) return false;
      // An open copy of the dynasty takes the new name too, or its next
      // autosave would write the old one back.
      const open = pending.get(dynId) || (inflight.get(dynId) || {}).game;
      if (open) open.dynastyName = name;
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
    // Before any handler runs (capture), so a write never mixes the game
    // from before a tap with the game after it.
    ['click', 'input', 'change', 'keydown', 'submit'].forEach((t) =>
      document.addEventListener(t, touch, { capture: true, passive: true }));
  }

  window.XCD.engine.SaveManager = SaveManager;
})();
