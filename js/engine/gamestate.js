/*
 * GameState: the single source of truth for an in-progress dynasty.
 * Owns the generated world, the player's identity within it, and the
 * calendar. advanceWeek() is the game loop's heartbeat -- later phases
 * (training, racing, recruiting) hook into it; for now it progresses
 * fatigue/morale drift and a full academic-year rollover (aging,
 * graduation, simple incoming-freshman replacement, coaching changes)
 * so the world keeps evolving even before those systems exist.
 */
(function () {
  const Utils = window.XCD.core.Utils;
  const M = window.XCD.models;
  const D = window.XCD.data;

  /*
   * The standard year — Update 2 (Part 5):
   *   Wk 1-3   Summer Training
   *   Wk 4-12  Regular Season (every program races its own 3-7 meet schedule)
   *   Wk 13    Conference · Wk 14 Regionals · Wk 15 Nationals (no byes)
   *   Wk 16-21 Offseason (awards, portal, signing day, development)
   * All numbers live in XCD.data.CALENDAR — nothing downstream hardcodes them.
   */
  const WEEKS_PER_YEAR = D.CALENDAR.WEEKS_PER_YEAR;
  const AWARDS_WEEK = D.CALENDAR.AWARDS_WEEK; // the week after nationals
  const SEASON_PHASES = [
    { upTo: D.CALENDAR.SUMMER_WEEKS, label: 'Summer Training' },
    { upTo: D.CALENDAR.CONFERENCE_WEEK - 1, label: 'Regular Season' },
    { upTo: D.CALENDAR.CONFERENCE_WEEK, label: 'Conference Championships' },
    { upTo: D.CALENDAR.REGIONAL_WEEK, label: 'Regional Championships' },
    { upTo: D.CALENDAR.NATIONAL_WEEK, label: 'National Championships' },
    { upTo: D.CALENDAR.WEEKS_PER_YEAR, label: 'Offseason' }
  ];

  function phaseForWeek(week) {
    for (const p of SEASON_PHASES) if (week <= p.upTo) return p.label;
    return 'Offseason';
  }


  /*
   * Save compaction (century-soak save size). Two passes keep a long
   * dynasty's save lean without touching the in-memory model:
   *
   *  1) People (world.athletes / world.recruits): ~100 fields each, and the
   *     key names alone were over half the bytes. Fields still equal to the
   *     model's constructor default are omitted (the constructor restores
   *     them on load), and a few continuously-drifting floats are rounded.
   *     Each saved athlete stays an ordinary { field: value } object.
   *
   *  2) History: the permanent ledgers (alumni, coach registry, awards, hall
   *     of fame, ...) are thousands of same-shaped records. They are packed
   *     as tuples against a shared key-schema table, and every string seen
   *     more than once (labels, names, ids) is stored once in a string
   *     table. Unpacking restores the exact same data, key order included,
   *     before anything else reads the save. Unpacked (older) saves load
   *     unchanged.
   */
  const SaveCodec = (function () {
    const MARK = '\u00a7'; // a tuple's first element: MARK + schema id (base 36)
    const STR = '\u00b6';  // an interned string: STR + string-table id (base 36)
    const PACKED = MARK + 'packed';
    const MIN_INTERN = 4;   // shorter strings cost no more inline than as a reference

    // Never omitted even when default: the Athlete constructor treats a
    // missing relationship as a pre-Update-5 save and re-seeds it from morale.
    const KEEP = { id: true, coachRelationship: true, teamRelationship: true };
    // Drifting floats nothing reads at full precision → decimals kept on save.
    const ROUND = {
      confidence: 2, consistency: 2, mentalToughness: 2, hillAdaptation: 2, raceIQProgress: 3,
      coachRelationship: 2, teamRelationship: 2,
      devProgress: 4, devExecAvg: 4, _devCeiling: 3,
      trainingAge: 2, yearQ: 3, adaptPending: 3, yrSetback: 2
    };
    const roundTo = (x, d) => { const f = Math.pow(10, d); return Math.round(x * f) / f; };
    const HAS = Object.prototype.hasOwnProperty;

    // Structural equality for the small default objects ({ races: 0, ... }).
    function same(a, b) {
      if (a === b) return true;
      if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
      if (Array.isArray(a) !== Array.isArray(b)) return false;
      const ka = Object.keys(a);
      const kb = Object.keys(b);
      if (ka.length !== kb.length) return false;
      for (let i = 0; i < ka.length; i++) {
        if (ka[i] !== kb[i] || !same(a[ka[i]], b[kb[i]])) return false;
      }
      return true;
    }

    function compactPerson(p, defaults) {
      const out = {};
      const keys = Object.keys(p);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        let v = p[k];
        if (v === undefined || typeof v === 'function') continue;
        if (typeof v === 'number' && ROUND[k] !== undefined && !Number.isInteger(v) && isFinite(v)) {
          v = roundTo(v, ROUND[k]);
        }
        if (!KEEP[k] && HAS.call(defaults, k) && same(v, defaults[k])) continue;
        out[k] = v;
      }
      return out;
    }

    function compactPeople(coll, defaults) {
      const out = {};
      if (!coll) return out;
      Object.keys(coll).forEach((id) => { out[id] = compactPerson(coll[id], defaults); });
      return out;
    }

    // Recruits also carry per-school interest maps whose relationship /
    // interest values drift as long floats.
    function compactRecruit(rec, defaults) {
      const r = compactPerson(rec, defaults || M.Recruit.defaults());
      if (!r.interests || typeof r.interests !== 'object') return r;
      const ints = {};
      Object.keys(r.interests).forEach((sid) => {
        const st = r.interests[sid];
        if (!st || typeof st !== 'object') { ints[sid] = st; return; }
        const c = Object.assign({}, st);
        if (typeof c.relationship === 'number') c.relationship = roundTo(c.relationship, 2);
        if (typeof c.interest === 'number') c.interest = roundTo(c.interest, 2);
        ints[sid] = c;
      });
      r.interests = ints;
      return r;
    }

    function compactRecruits(coll) {
      const out = {};
      if (!coll) return out;
      const defaults = M.Recruit.defaults();
      Object.keys(coll).forEach((id) => { out[id] = compactRecruit(coll[id], defaults); });
      return out;
    }

    // Pack any JSON-able tree with JSON.stringify's semantics (undefined and
    // function values dropped from objects, null inside arrays; toJSON honored).
    function pack(root) {
      const schemas = [];
      const index = new Map();
      const counts = new Map();
      const enc = (v) => {
        if (typeof v === 'string') {
          if (v.length >= MIN_INTERN) counts.set(v, (counts.get(v) || 0) + 1);
          return v;
        }
        if (v === null || typeof v !== 'object') return v;
        if (typeof v.toJSON === 'function') {
          v = v.toJSON();
          if (v === null || typeof v !== 'object') return enc(v);
        }
        if (Array.isArray(v)) {
          const out = new Array(v.length);
          for (let i = 0; i < v.length; i++) {
            const x = v[i];
            out[i] = (x === undefined || typeof x === 'function' || typeof x === 'symbol') ? null : enc(x);
          }
          // A real array that happens to start with a MARK string is escaped.
          if (typeof out[0] === 'string' && out[0].charAt(0) === MARK) out.unshift(MARK);
          return out;
        }
        const keys = [];
        const vals = [null];
        const ks = Object.keys(v);
        for (let i = 0; i < ks.length; i++) {
          const x = v[ks[i]];
          if (x === undefined || typeof x === 'function' || typeof x === 'symbol') continue;
          keys.push(ks[i]);
          vals.push(enc(x));
        }
        if (!keys.length) return {};
        const sig = keys.join('\u0001');
        let id = index.get(sig);
        if (id === undefined) { id = schemas.length; schemas.push(keys); index.set(sig, id); }
        vals[0] = MARK + id.toString(36);
        return vals;
      };
      let d = enc(root);

      // String table: repeated strings, most frequent first (shortest refs).
      const table = [];
      counts.forEach((c, x) => { if (c > 1) table.push(x); });
      table.sort((a, b) => counts.get(b) - counts.get(a));
      const ref = new Map();
      table.forEach((x, i) => ref.set(x, STR + i.toString(36)));
      const str = (x) => {
        const r = ref.get(x);
        if (r !== undefined) return r;
        return x.charAt(0) === STR ? STR + x : x; // escape a literal leading STR
      };
      // Only arrays (tuples / real arrays), primitives and {} remain now.
      const intern = (a) => {
        const h = a[0];
        const start = (typeof h === 'string' && h.charAt(0) === MARK) ? 1 : 0; // tuple head / escape
        for (let i = start; i < a.length; i++) {
          const x = a[i];
          if (typeof x === 'string') a[i] = str(x);
          else if (Array.isArray(x)) intern(x);
        }
      };
      if (typeof d === 'string') d = str(d);
      else if (Array.isArray(d)) intern(d);
      return { [PACKED]: 1, s: schemas, t: table, d };
    }

    function isPacked(x) {
      return !!(x && typeof x === 'object' && x[PACKED] === 1 && Array.isArray(x.s));
    }

    function unpack(p) {
      const S = p.s;
      const T = p.t || [];
      const set = (o, k, v) => {
        if (k === '__proto__') Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
        else o[k] = v;
      };
      const dec = (v) => {
        if (typeof v === 'string') {
          if (v.charAt(0) !== STR) return v;
          return v.charAt(1) === STR ? v.slice(1) : T[parseInt(v.slice(1), 36)];
        }
        if (v === null || typeof v !== 'object') return v;
        if (Array.isArray(v)) {
          const h = v[0];
          if (typeof h === 'string' && h.charAt(0) === MARK) {
            if (h.length === 1) { // an escaped real array
              const a = new Array(v.length - 1);
              for (let i = 1; i < v.length; i++) a[i - 1] = dec(v[i]);
              return a;
            }
            const keys = S[parseInt(h.slice(1), 36)];
            const o = {};
            for (let i = 0; i < keys.length; i++) set(o, keys[i], dec(v[i + 1]));
            return o;
          }
          const a = new Array(v.length);
          for (let i = 0; i < v.length; i++) a[i] = dec(v[i]);
          return a;
        }
        const o = {};
        Object.keys(v).forEach((k) => set(o, k, dec(v[k])));
        return o;
      };
      return dec(p.d);
    }

    return { pack, unpack, isPacked, compactPerson, compactPeople, compactRecruit, compactRecruits };
  })();

  class GameState {
    constructor() {
      this.dynastyName = '';
      // Unique identity for this dynasty (Update 6, Phase 5): every dynasty
      // owns its own save + autosave slots, so starting a new one never
      // overwrites an existing one. Assigned in newGame; derived for legacy
      // saves that predate multi-save on load.
      this.dynastyId = null;
      this.seed = 0;
      this.world = null; // { schools, coaches, athletes, recruits, schoolOrder }
      this.playerSchoolId = null;
      this.playerCoachId = null;
      // Coaching role (Update 5, Part 4): 'Head' controls everything;
      // 'Assistant' controls only recruiting while an AI head coach runs
      // training, scheduling, and race strategy. Assistants who recruit well
      // earn head-coach offers — a full playable career path.
      this.playerRole = 'Head';
      // Athlete Career mode: the player is a runner, not a coach. No school
      // or coach is player-controlled (playerSchoolId / playerCoachId stay
      // null, so the CPU runs every program, including yours); the runner is
      // `playerAthleteId` (a recruit until they enroll) and the career state
      // lives in `athleteCareer`.
      this.playerAthleteId = null;
      this.athleteCareer = null;
      this.year = 2026;
      this.week = 1;
      this.newsLog = [];
      this.createdAt = null;

      // Recruiting session state (player economy + boards)
      this.recruiting = {
        pointsLeft: 0,
        budgetLeft: 0,
        actionsThisWeek: {},   // recruitId -> actions used this week
        board: { M: [], W: [] }, // player's target lists
        staffAdded: { M: [], W: [] }, // board entries Auto Recruiting added (not the player's picks)
        boardSkip: { M: [], W: [] },  // staff picks the player removed — never re-added
        aiBoards: {},          // schoolId -> { M: [ids], W: [ids] }
        classYear: null,
        auto: false            // Auto Recruiting: the CPU runs your board
      };

      // Long-term records (grows through later phases)
      this.history = {
        recruitingClasses: {} // year -> ranked class list
      };

      // Weekly training plans: 7 workout keys (Mon-Sun) per squad,
      // plus per-athlete load overrides, plus the mileage layer (Part 6):
      // program mileage per squad and per-athlete mileage overrides.
      this.training = {
        M: D.DEFAULT_WEEK_PLAN.slice(),
        W: D.DEFAULT_WEEK_PLAN.slice(),
        overrides: {}, // athleteId -> 'reduced' | 'rest'
        mileage: { M: D.MILEAGE.DEFAULT.M, W: D.MILEAGE.DEFAULT.W },
        mileageOverrides: {}, // athleteId -> weekly miles (30-120)
        // Race-day Top 7 per squad (Update 24): the Highest Overall preset
        // or a custom lineup the coach picked on the Roster screen.
        lineup: { M: { mode: 'season', ids: [], v: 2 }, W: { mode: 'season', ids: [], v: 2 } },
        downWeek: { M: null, W: null }, lastDownWeek: {}
      };

      this.season = null;    // current season schedule + results (Races engine)
      this.rankings = null;  // latest polls (Rankings engine)
      this.lastPlayerMeetId = null; // for the race center replay
      this.portal = null;    // active transfer portal window

      // The weekly coaching rhythm: plan training -> recruit -> advance.
      this.weeklyFlow = { trainingConfirmed: false, recruitingDone: false };

      // Week 1 Administrative Phase (spec Part 2, Section 15): the season-
      // setup checklist a head coach completes before Week 2 unlocks —
      // review progression, finalize the roster (DI 14, DII/DIII 24 per squad),
      // finalize the schedule (permanently locked afterward), settle the
      // staff, and confirm the season setup. Reset every rollover.
      this.week1 = GameState.freshWeek1();

      // The player's coaching career ledger
      this.career = {
        seasons: 0, conferenceTitles: 0, nationalTitles: 0,
        nationalsAppearances: 0, podiums: 0, bestFinish: null, awards: [],
        stops: [] // coaching stops: { school, startYear }
      };

      // Team culture: player-selected captains per squad
      this.culture = { captains: { M: [], W: [] } };
      this.jobOffers = null; // outside interest after strong seasons
      // A pending coordinator vacancy after an assistant leaves (Update 16).
      this.assistantDeparture = null;
      // Athletes weighing whether to follow the player to a new head job.
      this.coachFollowers = null;

      // First-season tutorial (Update 15): set at dynasty creation for the
      // FIRST coach only ({ pending, tipsYear, seen }); cleared forever when
      // a successor coach is created inside the same dynasty. Null for
      // pre-Update-15 saves — they never see it.
      this.tutorial = null;
      this.athleteTutorial = null; // Athlete Career walkthrough (Phase 7)

      // Groundwork (Code Review Oct 2026): difficulty sliders / flags (all
      // neutral by default — see engine/settings.js), the machine-readable
      // event log, and the player's Inbox (engine/events.js).
      this.settings = window.XCD.engine.Settings ? window.XCD.engine.Settings.defaults() : {};
      this.eventLog = [];
      this.inbox = [];
      // Achievements (engine/achievements.js): unlocks and their trackers.
      this.achievements = { unlocked: {}, track: {}, fresh: [] };
    }

    /*
     * `world` is optional: pass a pre-generated world (e.g. the one shown in
     * the school picker) so entity ids match what the player selected.
     * Ids are unique per generation, so regenerating from the same seed
     * would produce identical data but different ids.
     */
    static newGame({ schoolId, dynastyName, coachFirstName, coachLastName, archetype, portrait, gender, appearance, trainingPhilosophy, racePhilosophy, startRole, age, hometown, almaMater, seed, world, customLeague, leagueId, athleteSpec }) {
      if (athleteSpec) return GameState.newAthleteGame({ dynastyName, seed, world, customLeague, leagueId, spec: athleteSpec });
      const gs = new GameState();
      gs.dynastyName = dynastyName || `${coachLastName} Dynasty`;
      gs.dynastyId = GameState.newDynastyId();
      gs.seed = seed >>> 0;
      // Custom League (Update 13): apply the imported spec's global name
      // overrides before the world is used, so labels read correctly from the
      // first frame. The world itself was already customized in the preview.
      gs.customLeague = customLeague || null;
      D.applyCustomLeague(gs.customLeague);
      gs.world = world || window.XCD.engine.WorldGenerator.generate(gs.seed);
      gs.world.hsStateYearFix = 1; // state titles carry the year the meet was raced
      // League Editor: the saved league this dynasty follows (null = the
      // device default), laid over the world before anything reads a name.
      gs.leagueId = leagueId || null;
      window.XCD.engine.LeagueEdits.applyGame(gs);
      gs.playerSchoolId = schoolId;
      gs.playerRole = startRole === 'Assistant' ? 'Assistant' : 'Head';
      gs.year = 2026;
      gs.week = 1;
      gs.createdAt = Date.now();

      // All-time national records start BLANK (user request): no marks are
      // auto-generated at the start of a dynasty. Each distance's record book
      // opens empty and is written for the first time by the runners
      // themselves — the first athlete to race a distance sets its inaugural
      // record, and every mark on the page is one a real runner actually ran.
      gs.history.records = gs.history.records || {};
      // Course Records: register the real named courses (championship venues +
      // famous invitational courses) so they're browsable, but seed NO records
      // — course records also start blank and are set by the runners the first
      // time each course is actually raced (user request). Home courses join
      // the book the first time they host a race.
      try { window.XCD.engine.Courses.registerRealCourses(gs); } catch (e) { /* non-fatal */ }

      const school = gs.world.schools[schoolId];
      const arch = (D.COACH_ARCHETYPES || []).find((a) => a.key === archetype) || { key: 'Developer', rating: 'training' };
      const isAssistant = gs.playerRole === 'Assistant';
      // A head coach REPLACES the AI coach at the chosen school; an assistant
      // JOINS an existing staff (the AI head coach stays and runs training,
      // scheduling, and race strategy).
      if (!isAssistant) {
        delete gs.world.coaches[school.coachId];
      }
      const playerCoach = new M.Coach({
        firstName: coachFirstName || 'Alex',
        lastName: coachLastName || 'Carter',
        age: Utils.clamp(Math.round(age || (isAssistant ? 30 : 34)), 26, 60),
        hometown: hometown || '',
        almaMater: almaMater || '',
        archetype: arch.key,
        portrait: portrait || '🧢',
        gender: gender === 'W' ? 'W' : 'M',
        appearance: (appearance && appearance.skin !== undefined) ? { ...appearance, gender: gender === 'W' ? 'W' : 'M' } : null,
        recruiting: 50, training: 50, peaking: 50, culture: 50,
        // Coaching philosophies (Update 4). Both can be changed later on the
        // My Program screen.
        trainingPhilosophy: (D.trainingPhilosophy(trainingPhilosophy) || {}).key || 'balanced',
        racePhilosophy: (D.racePhilosophy(racePhilosophy) || {}).key || 'even',
        schoolId,
        role: isAssistant ? 'Assistant' : 'Head',
        isPlayer: true,
        yearsAtSchool: 0
      });
      playerCoach[arch.rating] = 64;
      // An assistant leans on their recruiting; that is their whole job.
      if (isAssistant) playerCoach.recruiting = Math.max(playerCoach.recruiting, 58);
      playerCoach.reputation = isAssistant ? 12 : 20; // an assistant is a true unknown
      gs.world.coaches[playerCoach.id] = playerCoach;
      gs.playerCoachId = playerCoach.id;
      if (isAssistant) {
        // The player takes the existing assistant chair; the AI assistant who
        // held it is retired out of the world rather than left orphaned.
        if (school.assistantId && gs.world.coaches[school.assistantId]) {
          delete gs.world.coaches[school.assistantId];
        }
        school.assistantId = playerCoach.id;
      } else {
        school.coachId = playerCoach.id;
      }
      window.XCD.engine.Legacy.openStint(gs, playerCoach, school, gs.year);
      // Every OTHER program's current head coach joins its permanent coaching
      // ledger too, so CPU coaches hold and break program records, appear on
      // program pages, and open a real profile from anywhere (Profiles fix).
      window.XCD.engine.Legacy.seedInitialCoaches(gs);
      // Coaching tree (Update 6): link whoever now leads this staff with
      // whoever assists them — the first boss becomes the mentor.
      window.XCD.engine.Legacy.linkStaff(gs, school, gs.year);

      gs.career.stops.push({ school: school.name, startYear: gs.year, role: gs.playerRole });
      if (isAssistant) {
        const head = gs.getCoach(school.coachId);
        gs.logNews(`${coachFirstName} ${coachLastName} joins ${school.name} as recruiting coordinator under head coach ${head ? head.fullName : 'the staff'}.`);
      } else {
        gs.logNews(`${coachFirstName} ${coachLastName} takes over as head coach at ${school.name}.`);
      }

      // Spin up the first recruiting cycle.
      const rng = new window.XCD.core.SeededRNG((gs.seed ^ 0xA11CE) >>> 0);
      gs.world.recruits = {};
      gs.recruiting.budgetLeft = school.budget.recruiting;
      window.XCD.engine.Recruiting.generateClass(gs, rng);
      window.XCD.engine.Recruiting.startNewWeek(gs);

      // Team morale seeded from coach culture across the world.
      window.XCD.engine.Morale.init(gs);

      // Build the season schedule and preseason polls.
      window.XCD.engine.Races.newSeason(gs, rng);
      window.XCD.engine.Rankings.compute(gs);
      gs.capturePreseasonRanks();
      // An assistant never plans training — that step is pre-confirmed.
      if (!gs.controlsTraining()) gs.weeklyFlow.trainingConfirmed = true;
      // The starting plan follows the calendar until the coach edits it.
      if (!gs.isAthlete()) window.XCD.engine.Training.startAutoPlans(gs);

      // The first coach of a dynasty gets the origin story + optional
      // tutorial on their first screen (Update 15). Successor coaches
      // created later in this dynasty never will.
      gs.tutorial = { pending: true, tipsYear: null, seen: {} };
      return gs;
    }

    /*
     * Athlete Career mode (Phase 1): a dynasty that starts with the player's
     * own runner as a high-school senior in the current national class. Every
     * program is CPU-run; the senior fall plays out while the world's college
     * season runs and staffs recruit the runner like anyone else.
     */
    static newAthleteGame({ dynastyName, seed, world, customLeague, leagueId, spec }) {
      const gs = new GameState();
      gs.dynastyName = dynastyName || `The ${spec.last || 'Runner'} Story`;
      gs.dynastyId = GameState.newDynastyId();
      gs.seed = seed >>> 0;
      gs.customLeague = customLeague || null;
      D.applyCustomLeague(gs.customLeague);
      gs.world = world || window.XCD.engine.WorldGenerator.generate(gs.seed);
      gs.world.hsStateYearFix = 1; // state titles carry the year the meet was raced
      // League Editor: the saved league this dynasty follows (null = the
      // device default), laid over the world before anything reads a name.
      gs.leagueId = leagueId || null;
      window.XCD.engine.LeagueEdits.applyGame(gs);
      gs.playerSchoolId = null;
      gs.playerCoachId = null;
      gs.playerRole = 'Athlete';
      gs.year = 2026;
      gs.week = 1;
      gs.createdAt = Date.now();
      gs.history.records = gs.history.records || {};
      try { window.XCD.engine.Courses.registerRealCourses(gs); } catch (e) { /* non-fatal */ }
      window.XCD.engine.Legacy.seedInitialCoaches(gs);
      const rng = new window.XCD.core.SeededRNG((gs.seed ^ 0xA11CE) >>> 0);
      gs.world.recruits = {};
      window.XCD.engine.Recruiting.generateClass(gs, rng);
      return GameState.installAthlete(gs, spec, rng);
    }

    /*
     * Put a new runner in the player's seat at the start of a season (week
     * 1): a brand-new Athlete Career, or a retired coach's next life in the
     * same world (Careers.retireIntoAthlete, at the rollover). The year's
     * recruiting class must already exist; the runner joins it.
     */
    static installAthlete(gs, spec, rng) {
      const AthleteCareer = window.XCD.engine.AthleteCareer;
      gs.world.hsStateYearFix = 1;
      gs.playerSchoolId = null;
      gs.playerCoachId = null;
      gs.playerRole = 'Athlete';
      const rec = AthleteCareer.buildPlayerRecruit(gs, spec, new window.XCD.core.SeededRNG((gs.seed ^ 0xA7A7 ^ (gs.year - 2026)) >>> 0));
      gs.playerAthleteId = rec.id;
      gs.athleteCareer = {
        version: 1,
        spec: JSON.parse(JSON.stringify(spec)),
        phase: 'recruiting', // recruiting → college → graduated
        startYear: gs.year,
        schoolId: null,
        stops: [],
        sandbox: !!spec.sandbox
      };
      window.XCD.engine.Recruiting.startNewWeek(gs);
      window.XCD.engine.Morale.init(gs);
      window.XCD.engine.Races.newSeason(gs, rng);
      window.XCD.engine.Rankings.compute(gs);
      gs.capturePreseasonRanks();
      // The senior fall: a full high-school season before college.
      try { window.XCD.engine.HighSchool.build(gs); } catch (e) { gs.athleteCareer.hs = { skipped: true }; }
      gs.weeklyFlow = { trainingConfirmed: true, recruitingDone: true };
      gs.week1 = Object.assign(GameState.freshWeek1(), { progressionReviewed: true, rosterConfirmed: true, scheduleFinalized: true, staffConfirmed: true, setupConfirmed: true });
      gs.tutorial = null;
      const home = `${rec.hometownCity}, ${rec.hometownState}`;
      gs.logNews(`${rec.fullName} (${'★'.repeat(rec.starRating)}, ${home}) begins a senior fall that will decide where ${rec.gender === 'W' ? 'she' : 'he'} runs in college.`);
      if (rec.generational) {
        gs.logNews(`⭐ GENERATIONAL TALENT: ${rec.fullName} (${rec.hometownState}) headlines the ${rec.gradYear} class. Every major program is expected to pursue.`);
      }
      return gs;
    }

    logNews(text) {
      this.newsLog.unshift({ year: this.year, week: this.week, text, id: Utils.generateId('news') });
      if (this.newsLog.length > 400) this.newsLog.length = 400;
    }

    getSchool(id) {
      const s = this.world.schools[id];
      if (s || !this.athleteCareer || typeof id !== 'string' || !id.startsWith('hs')) return s;
      // Athlete Career: the high schools of the senior season.
      const HS = window.XCD.engine.HighSchool;
      return HS ? HS.schoolInfo(this, id) : undefined;
    }
    getCoach(id) { return this.world.coaches[id]; }
    getAthlete(id) { return this.world.athletes[id]; }
    getPlayerSchool() { return this.getSchool(this.playerSchoolId); }
    getPlayerCoach() { return this.getCoach(this.playerCoachId); }

    // Role helpers (Update 5). An assistant delegates training, scheduling,
    // and race strategy to the program's head coach; a head coach controls
    // all of it. Recruiting is always the player's to run.
    isAssistant() { return this.playerRole === 'Assistant'; }
    // Athlete Career mode: the player is a runner and controls no program.
    isAthlete() { return this.playerRole === 'Athlete'; }
    controlsTraining() { return this.playerRole === 'Head'; }
    controlsScheduling() { return this.playerRole === 'Head'; }
    // The player's own runner (a recruit until they enroll), athlete mode only.
    getPlayerAthlete() {
      if (!this.playerAthleteId) return null;
      return this.world.athletes[this.playerAthleteId] || (this.world.recruits || {})[this.playerAthleteId] || null;
    }
    // The school the player is tied to: their program as a coach, or the
    // school their runner attends (null while still a recruit).
    focusSchool() { return this.getSchool(this.focusSchoolId()); }
    focusSchoolId() {
      if (!this.isAthlete()) return this.playerSchoolId;
      const a = this.getPlayerAthlete();
      return (a && !a.isRecruit && a.schoolId) || null;
    }
    // The head coach the player answers to as an assistant (null when a head).
    getHeadCoach() {
      if (!this.isAssistant()) return this.getPlayerCoach();
      const school = this.getPlayerSchool();
      return school ? this.getCoach(school.coachId) : null;
    }

    getRoster(schoolId, gender) {
      const school = this.getSchool(schoolId);
      const ids = gender === 'W' ? school.rosterW : school.rosterM;
      return ids.map((id) => this.getAthlete(id)).filter(Boolean);
    }

    get seasonPhase() { return phaseForWeek(this.week); }

    /* ---- Week 1 Administrative Phase (spec Part 2, Section 15) ---- */
    static freshWeek1() {
      return {
        progressionReviewed: false, rosterConfirmed: false,
        scheduleFinalized: false, staffConfirmed: false, setupConfirmed: false
      };
    }

    // Division I programs carry at most 14 athletes per squad; Division II
    // and III at most 24 (D.rosterLimitFor).
    static get DI_ROSTER_LIMIT() { return 14; }

    // Squad sizes vs the limit for the player's program.
    rosterLimitStatus() {
      const school = this.getPlayerSchool();
      const limit = school ? D.rosterLimitFor(school) : GameState.DI_ROSTER_LIMIT;
      const M = school ? school.rosterM.length : 0;
      const W = school ? school.rosterW.length : 0;
      return { limit, M, W, over: M > limit || W > limit };
    }

    // Does the Week 1 checklist require the offseason report review?
    week1NeedsReport() {
      return !!(this.offseasonReport && this.offseasonReport.year === this.year &&
        (this.offseasonReport.entries || []).length);
    }

    // The schedule is editable only during Week 1, until it's finalized;
    // advancing to Week 2 locks it permanently either way.
    scheduleLocked() {
      return this.week > 1 || !!(this.week1 && this.week1.scheduleFinalized);
    }

    // Week 2 stays locked until the administrative checklist is complete.
    // Assistants don't run the program, so they are never gated.
    week1Complete() {
      if (this.week !== 1) return true;
      if (this.isAssistant() || this.isAthlete()) return true;
      const t = this.week1 || {};
      return (!this.week1NeedsReport() || t.progressionReviewed) &&
        t.rosterConfirmed && t.scheduleFinalized && t.staffConfirmed && t.setupConfirmed;
    }

    capturePreseasonRanks() {
      if (!this.season || !this.rankings) return;
      const snap = { M: {}, W: {} };
      ['M', 'W'].forEach((g) => this.rankings[g].forEach((r) => { snap[g][r.schoolId] = r.rank; }));
      this.season.preseasonRanks = snap;
      // Preseason individual projections (Update 4, Part 9): who the favorites
      // are before a single race is run.
      try {
        this.season.preseasonIndividuals = window.XCD.engine.Rankings.computePreseasonIndividuals(this);
      } catch (e) { this.season.preseasonIndividuals = { M: [], W: [] }; }
      // Season outlook (Predictions): the projected podiums, individual title
      // contenders, dark horses, and programs on the rise — plus the
      // sports-talk preview shown on the News → Teams to Watch tab, and the
      // yardstick a coach's podium expectations are judged against.
      try {
        if (window.XCD.engine.Predictions) window.XCD.engine.Predictions.generate(this);
      } catch (e) { /* the outlook is best-effort and must never block a season */ }
      // Program expectations for the new season (user request): roster
      // talent and this preseason poll lead, then last season's
      // finish, with prestige a minor factor.
      window.XCD.engine.Coaching.setSeasonExpectations(this);
      // Custom race schedule options (Update 4, Part 7): what the player can
      // enter each regular-season week, gated by prestige.
      try {
        if (window.XCD.engine.Scheduling) window.XCD.engine.Scheduling.buildOptions(this);
      } catch (e) { /* scheduling is best-effort UI sugar */ }
    }

    // --- Game loop -------------------------------------------------
    // One week of the game loop. advanceWeek() runs it straight through;
    // advanceWeekAsync() runs the very same steps in time slices, handing the
    // browser a moment between them so the screen can draw and stay
    // responsive (a week is seconds of work on a phone). Same steps, same
    // order, same random draws: the two always produce the identical world.
    advanceWeek() {
      if (this._weekIt) { this.finishAdvanceNow(); return; } // an async week is under way: finish that one
      const it = this.weekSteps();
      while (!it.next().done) { /* run every step */ }
    }

    // `onSlice(fraction)` (optional) is called at each pause for progress UI.
    async advanceWeekAsync(opts) {
      const o = opts || {};
      if (this._weekIt) return this._weekDone; // already advancing
      const it = this.weekSteps();
      this._weekIt = it;
      const run = (async () => {
        try {
          const SLICE_MS = o.sliceMs || 30;
          let t0 = performance.now();
          while (this._weekIt === it) {
            const r = it.next();
            if (r.done) break;
            if (performance.now() - t0 >= SLICE_MS) {
              if (o.onSlice) { try { o.onSlice(); } catch (e) { /* progress UI is best-effort */ } }
              await GameState.nextTick();
              t0 = performance.now();
            }
          }
        } finally {
          if (this._weekIt === it) this._weekIt = null;
        }
      })();
      this._weekDone = run;
      return run;
    }

    // True while advanceWeekAsync is between slices: the world is part-way
    // through a week, so nothing should save or read it as settled.
    isAdvancing() { return !!this._weekIt; }

    // Finish an in-progress async week right now, synchronously (the app is
    // being hidden or closed and must save a settled world).
    finishAdvanceNow() {
      const it = this._weekIt;
      if (!it) return;
      this._weekIt = null; // the async loop sees this and stops
      while (!it.next().done) { /* run the rest */ }
    }

    // A macrotask hop that lets the browser paint (MessageChannel avoids the
    // 4 ms clamp nested setTimeouts get; hidden pages fall back to a timer).
    static nextTick() {
      return new Promise((res) => {
        if (typeof MessageChannel !== 'undefined') {
          const ch = new MessageChannel();
          ch.port1.onmessage = () => { ch.port1.close(); res(); };
          ch.port2.postMessage(0);
        } else setTimeout(res, 0);
      });
    }

    *weekSteps() {
      // Counts weeks played this session: a save streaming in pieces checks
      // it and is dropped (then written again) if the week moved under it.
      this._rev = (this._rev || 0) + 1;
      // Deterministic per-week RNG so simulated worlds are reproducible.
      const rng = new window.XCD.core.SeededRNG((this.seed + this.year * 53 + this.week * 7919) >>> 0);

      // Assistant-coach vacancy safety net: a head coach's program must always
      // have a valid assistant slot. If the seat is somehow vacant once live
      // play has resumed (past the Week-1 / offseason hiring windows), drop in
      // an interim coordinator so nothing that reads the assistant — and no
      // season advance — can ever be blocked by an empty seat.
      const Coaching = window.XCD.engine.Coaching;
      if (Coaching && Coaching.assistantSeatVacant && !this.isAssistant() && !this.isAthlete() &&
          this.week !== 1 && this.seasonPhase !== 'Offseason' &&
          Coaching.assistantSeatVacant(this)) {
        Coaching.installInterimAssistant(this);
      }

      // Recruiting: AI schools work their boards, recruits decide.
      yield* window.XCD.engine.Recruiting.processWeekSteps(this, rng);
      yield;
      // Athlete Career: the runner's own recruitment (offers, visits, NXN,
      // signing) rides on top of the shared recruiting economy.
      if (this.isAthlete()) window.XCD.engine.AthleteRecruiting.processWeek(this, rng);

      // Race day: every meet in the country runs this week's races.
      const meetBefore = this.season && this.season.playerMeetByWeek[this.week];
      yield* window.XCD.engine.Races.processWeekSteps(this, rng);
      yield;
      // Athlete Career: the senior high-school season races the same week.
      if (this.isAthlete() && window.XCD.engine.HighSchool) yield* window.XCD.engine.HighSchool.processWeekSteps(this);
      this.lastPlayerMeetId = meetBefore ||
        (this.season && this.week === this.season.nationalWeek ? this.season.nationalsMeetId : null) ||
        this.lastPlayerMeetId;
      const Events = window.XCD.engine.Events;
      const ranMeet = this.season && this.season.meets[this.lastPlayerMeetId];
      if (Events && ranMeet && ranMeet.week === this.week && ranMeet.results && ranMeet.results.M) {
        const places = {};
        ['M', 'W'].forEach((g) => {
          const res = ranMeet.results[g];
          const mine = res && res.teamScores && res.teamScores.find((t) => t.schoolId === this.playerSchoolId);
          places[g] = mine ? mine.place : null;
        });
        if (places.M || places.W) Events.emit(this, 'race:completed', { meetId: ranMeet.id, name: ranMeet.name, type: ranMeet.type, places });
      }

      // Nike Cross Nationals runs the same week as NCAA Nationals (Update 5,
      // Part 9): the high-school class crowns its champions, once per year.
      if (this.season && this.week === this.season.nationalWeek && !(this.season.nxn && this.season.nxn.year === this.year)) {
        window.XCD.engine.Awards.runNXN(this, rng);
      }

      // Training & development: every athlete in the world trains,
      // develops, fatigues, and risks injury.
      yield* window.XCD.engine.Training.processWeekSteps(this, rng);
      yield;
      // Athlete Career: the runner's week (time budget, grades, social life).
      if (this.isAthlete() && window.XCD.engine.AthleteWeek) window.XCD.engine.AthleteWeek.processWeek(this, rng);
      // Athlete Career: life off the course (dilemmas, NIL money, fame).
      if (this.isAthlete() && window.XCD.engine.AthleteLife) window.XCD.engine.AthleteLife.processWeek(this, rng);
      // Athlete Career: your coach (relationship, coaching changes, the portal).
      if (this.isAthlete() && window.XCD.engine.AthleteCoach) window.XCD.engine.AthleteCoach.processWeek(this, rng);
      // Athlete Career: your teammates (bonds, training partner, captaincy).
      if (this.isAthlete() && window.XCD.engine.AthleteTeam) window.XCD.engine.AthleteTeam.processWeek(this);
      // Athlete Career: dynasty points for what you accomplished this week.
      if (this.isAthlete() && window.XCD.engine.AthletePoints) window.XCD.engine.AthletePoints.processWeek(this);
      // Athlete Career: coaching offers in the final season (Phase 7).
      if (this.isAthlete() && window.XCD.engine.AthleteGrad) window.XCD.engine.AthleteGrad.processWeek(this);

      this.week += 1;
      if (this.week > WEEKS_PER_YEAR) {
        this.week = 1;
        this.year += 1;
        yield* this.rolloverSteps();
        // A coach who chose to retire into an Athlete Career: the runner's
        // senior fall starts now, in the same world.
        if (this.pendingAthlete && !this.isAthlete()) window.XCD.engine.Careers.retireIntoAthlete(this);
        // Athlete Career: a graduate becomes an assistant coach (Phase 7).
        if (this.isAthlete() && window.XCD.engine.AthleteGrad) window.XCD.engine.AthleteGrad.afterRollover(this);
        // Athlete Career: a coaching change at the carousel opens a decision.
        if (this.isAthlete() && window.XCD.engine.AthleteCoach) window.XCD.engine.AthleteCoach.afterRollover(this);
        // Athlete Career: summer pay and the yearly aid review (Phase 5).
        if (this.isAthlete() && window.XCD.engine.AthleteMoney) window.XCD.engine.AthleteMoney.afterRollover(this);
        if (Events) Events.emit(this, 'season:started', { year: this.year });
      }

      yield;
      // Post-week: build the nationals field once regionals wrap.
      window.XCD.engine.Races.postWeekHousekeeping(this);
      // Athlete Career: accomplishment pop-ups from last week's college races
      // (after housekeeping, so Nationals qualifiers are known).
      if (this.isAthlete() && window.XCD.engine.AthleteMilestones && this.week > 1) {
        try { window.XCD.engine.AthleteMilestones.collegeWeek(this, this.week - 1); } catch (e) { /* never block a week */ }
      }

      // Conference honors preview (user request): the week after the
      // conference championships run, surface that season's conference awards
      // and All-Conference teams on the News → Awards tab — the national
      // honors and All-Americans follow after the NCAA meet.
      if (this.season && this.season.conferenceWeek && this.week === this.season.conferenceWeek + 1 &&
          this.season.confHonorsYear !== this.year) {
        this.season.confHonorsYear = this.year;
        try { window.XCD.engine.Awards.processPostConference(this); }
        catch (e) { /* the preview is best-effort and must never block a week */ }
      }

      // Awards ceremony the week after nationals; ADs start calling.
      if (this.week === AWARDS_WEEK) {
        window.XCD.engine.Awards.processPostNationals(this, rng);
        if (this.isAthlete()) { /* a runner fields no coaching offers */ }
        else if (this.isAssistant()) window.XCD.engine.Careers.generateAssistantOffers(this, rng);
        else window.XCD.engine.Careers.generateOffers(this, rng);
        // The Available Jobs popup is a one-time decision point right after
        // nationals. With nothing on the table now, there is no popup this
        // offseason — later openings land in the Inbox instead.
        const open = this.jobOffers && (this.jobOffers.offers || []).some((o) => !o.rejected);
        if (!open) this.jobPopupYear = this.year;
      }
      window.XCD.engine.Careers.expireOffers(this);
      // The offseason job market keeps evolving week to week (spec Part 2):
      // fresh openings surface, others get filled behind the scenes.
      if (this.week > AWARDS_WEEK) {
        window.XCD.engine.Careers.offseasonChurn(this, rng); // late dominoes fall all offseason
        window.XCD.engine.Careers.evolveJobMarket(this, rng);
      }

      yield;
      // The transfer portal window.
      yield* window.XCD.engine.Portal.processWeekSteps(this, rng);

      // Beat writers file their stories.
      window.XCD.engine.News.processWeek(this, rng);

      // Fresh weekly recruiting points/limits for the player.
      window.XCD.engine.Recruiting.startNewWeek(this);

      // Untouched training plans move with the calendar's phases.
      window.XCD.engine.Training.refreshAutoPlans(this);

      // A new week begins: plan training first, then recruit, then advance.
      // An assistant coach doesn't control training, so that step is already
      // handled by the head coach — auto-confirm it.
      this.weeklyFlow = { trainingConfirmed: !this.controlsTraining(), recruitingDone: false };
      // Auto Recruiting: the CPU already worked the board this week.
      if (this.recruiting.auto || this.isAthlete()) this.weeklyFlow.recruitingDone = true;

      if (Events && this.isAthlete() && this.week === D.RECRUITING.SIGNING_WEEK &&
          window.XCD.engine.AthleteRecruiting.active(this)) {
        Events.emit(this, 'athlete:signingDay', { offers: window.XCD.engine.AthleteRecruiting.liveOffers(this).length });
      } else if (Events && this.week === D.RECRUITING.SIGNING_WEEK) {
        const offered = Object.values(this.world.recruits || {}).filter((r) => !r.signed &&
          r.interests && r.interests[this.playerSchoolId] && r.interests[this.playerSchoolId].offered).length;
        Events.emit(this, 'recruit:signingDay', { offered });
      }
      if (Events) Events.emit(this, 'week:advanced', { year: this.year, week: this.week });
      // Achievements unlock from the week's results (never blocks a week).
      if (window.XCD.engine.Achievements) {
        try { window.XCD.engine.Achievements.check(this); } catch (e) { /* best-effort */ }
      }
    }

    // The year change as a generator that pauses between its steps, so the
    // UI can run it in slices (advanceWeekAsync). rolloverYear runs the same
    // steps straight through — identical results either way.
    rolloverYear() {
      const it = this.rolloverSteps();
      while (!it.next().done) { /* run every step */ }
    }

    *rolloverSteps() {
      const D_ORDER = D.CLASS_YEARS; // Freshman..Graduate
      const rng = new window.XCD.core.SeededRNG((this.seed + this.year) >>> 0);

      // 0) Transfers move to their new programs before anything else.
      // Player firing (user request): if the player was let go last season and
      // hasn't already landed their own job, a rebuilding program hires them
      // now — before the new season is built, so it is constructed cleanly for
      // the new program.
      try {
        if (window.XCD.engine.Careers.firePlayer) window.XCD.engine.Careers.firePlayer(this, rng);
      } catch (e) { /* a firing must never break the rollover */ }

      const transferCount = window.XCD.engine.Portal.applyTransfers(this, rng);
      if (transferCount) this.logNews(`Transfer portal closes: ${transferCount} athletes changed schools this cycle.`);
      // An unanswered follow-the-coach pitch expires with the window.
      this.coachFollowers = null;

      yield;
      // 1) Age everyone one season (Update 20 — redshirts removed): every
      //    athlete gets five straight years of eligibility, and each season on
      //    campus burns one of them — no redshirts, no banked years, no
      //    non-competition preservation. When the fifth year is up (or the
      //    class reaches Graduate), the career ends and the athlete graduates
      //    (Hall of Fame careers get enshrined).
      Object.values(this.world.schools).forEach((school) => {
        const elig = D.eligibilityFor ? D.eligibilityFor(school) : { seasons: 5, clockYears: 5 };
        ['rosterM', 'rosterW'].forEach((rosterKey) => {
          const survivors = [];
          school[rosterKey].forEach((athId) => {
            const athlete = this.world.athletes[athId];
            if (!athlete) return;
            athlete.age += 1;
            athlete.yearsOnCampus = (athlete.yearsOnCampus || 1) + 1;
            athlete.seasonRaces = 0;

            const graduate = () => {
              window.XCD.engine.Awards.considerHallOfFame(this, athlete);
              window.XCD.engine.Legacy.recordAlumni(this, athlete);
              athlete.schoolId = null;
              athlete.health = 'Graduated';
              delete this.world.athletes[athId];
            };

            if (athlete.eligibilityRemaining <= 1 ||
                athlete.yearsOnCampus > elig.clockYears ||
                athlete.classYear === 'Graduate') {
              graduate();
              return;
            }
            const idx = D_ORDER.indexOf(athlete.classYear);
            // Five seasons run Freshman → Graduate (class index 0 → 4).
            athlete.classYear = D_ORDER[Math.min(idx + 1, 4)];
            // Leaders are made over a career: every returner grows a little,
            // and a captain grows into the role fastest.
            const wasCaptain = school.id === this.playerSchoolId && this.culture &&
              (this.culture.captains[rosterKey === 'rosterM' ? 'M' : 'W'] || []).includes(athId);
            athlete.leadership = Utils.clamp((athlete.leadership ?? 50) + rng.int(1, 4) + (wasCaptain ? 3 : 0), 0, 99);
            athlete.eligibilityRemaining = Math.max(0, athlete.eligibilityRemaining - 1);
            survivors.push(athId);
          });
          school[rosterKey] = survivors;
        });
      });

      yield;
      // 2) Signed recruits enroll as freshmen (JUCOs as sophomores).
      const enrolled = window.XCD.engine.Recruiting.enrollSignees(this);
      const playerClass = enrolled[this.playerSchoolId] || [];
      // Athlete Career: the player's runner arrives on campus.
      if (this.isAthlete()) window.XCD.engine.AthleteCareer.onRollover(this);
      if (this.isAthlete() && window.XCD.engine.HighSchool) window.XCD.engine.HighSchool.onRollover(this);
      if (playerClass.length) {
        this.logNews(`${playerClass.length} signees arrive on campus: ${playerClass.map((r) => r.fullName).join(', ')}.`);
      }

      yield;
      // 2b) Offseason development (Part 12): every athlete in the world
      //     progresses or regresses between seasons.
      window.XCD.engine.Training.offseasonDevelopment(this, rng);

      yield;
      // 2c) Roster limits (spec Part 2, Section 15): CPU programs over their
      //     division's limit (DI 14, DII/DIII 24 per squad) make intelligent
      //     cuts; cut athletes move on through the portal to programs with
      //     room. The player's own cuts are a Week 1 checklist task, never
      //     automated.
      const trimmed = window.XCD.engine.Portal.trimRosters(this, rng);
      if (trimmed) this.logNews(`Roster deadline: programs trim to their limits (14 per squad in Division I, 24 in Divisions II and III) — ${trimmed} athletes move on.`);

      // 2d) A new season brings a fresh Week 1 administrative checklist.
      this.week1 = GameState.freshWeek1();

      yield;
      // 3) Every program must field 14 men and 14 women. If recruiting
      //    left a roster short, walk-ons fill the gap — weak, low-ceiling
      //    runners, except the ~1-in-500 hidden legend.
      let playerWalkOns = 0;
      Object.values(this.world.schools).forEach((school) => {
        ['rosterM', 'rosterW'].forEach((rosterKey) => {
          const gender = rosterKey === 'rosterM' ? 'M' : 'W';
          while (school[rosterKey].length < 14) {
            const walkOn = window.XCD.engine.WorldGenerator.buildWalkOn(rng, school, gender);
            this.world.athletes[walkOn.id] = walkOn;
            school[rosterKey].push(walkOn.id);
            if (school.id === this.playerSchoolId) playerWalkOns++;
          }
        });
      });
      if (playerWalkOns) {
        this.logNews(`${playerWalkOns} walk-on${playerWalkOns > 1 ? 's' : ''} join your program to fill the roster to 14 per squad.`);
      }

      yield;
      // 4) Coaches age, progress or decline, and reputations move with
      //    results (Parts 1-2) — before the carousel judges anyone.
      window.XCD.engine.Coaching.yearlyProgression(this, rng);

      yield;
      // 4a) The coaching carousel (Part 11): retirements (75+), poaching
      //     chains, and the rehiring pool — schools only hire when a coach
      //     retires, is fired, or leaves.
      window.XCD.engine.Careers.runCarousel(this, rng);

      yield;
      // 4a2) The assistant-coach carousel (Update 6, Phase 3): assistants
      //      retire, move up, get promoted or let go, and every program
      //      keeps a full staff — a living assistant ecosystem.
      window.XCD.engine.Careers.runAssistantCarousel(this, rng);

      yield;
      // 4b) Program prestige rises and falls on the year's evidence (Part 3).
      window.XCD.engine.Prestige.yearlyUpdate(this, rng);

      // 4b2) Team morale settles on the season vs its projection (Update 3).
      window.XCD.engine.Morale.yearlyUpdate(this, rng);

      // 4c) Captains who graduated fall off the leadership group.
      ['M', 'W'].forEach((g) => {
        this.culture.captains[g] = this.culture.captains[g].filter((id) => this.world.athletes[id]);
      });

      yield;
      // 5) Budgets refresh, boosters reward success, AI programs build.
      window.XCD.engine.Finances.yearlyRefresh(this, rng);

      yield;
      // 5b) A brand-new national recruiting class appears.
      window.XCD.engine.Recruiting.resetForNewYear(this, rng);

      yield;
      // 6) Season development counters reset; stale training overrides clear.
      //    Every new season starts with a clean bill of health: the summer
      //    heals any injury still on the books, and the Recovering phase
      //    with it. (The career injury ledger is permanent and stays.)
      let playerHealed = 0;
      const playerSchool = this.getPlayerSchool && this.getPlayerSchool();
      const playerIds = playerSchool ? new Set([...playerSchool.rosterM, ...playerSchool.rosterW]) : new Set();
      Object.values(this.world.athletes).forEach((a) => {
        a.seasonDev = 0;
        a.seasonInjuryWeeks = 0;
        a.seasonBase = 0;
        if (a.injury || a.health === 'Recovering' || a.recentInjuryWeeks) {
          if (a.injury && playerIds.has(a.id)) playerHealed += 1;
          a.injury = null;
          a.recentInjuryWeeks = 0;
          a.health = 'Healthy';
        }
      });
      if (playerHealed) {
        this.logNews(`A summer of rest: ${playerHealed} injured runner${playerHealed === 1 ? ' is' : 's are'} fully healed for the new season.`);
      }
      // 6a) Transfer desire resets with the season (Update 24): moods and
      //     frayed bonds settle back toward a new-season baseline.
      window.XCD.engine.Portal.seasonFreshStart(this);
      Object.keys(this.training.overrides).forEach((id) => {
        if (!this.world.athletes[id]) delete this.training.overrides[id];
      });
      Object.keys(this.training.mileageOverrides || {}).forEach((id) => {
        if (!this.world.athletes[id]) delete this.training.mileageOverrides[id];
      });
      // Graduates and departed transfers drop out of a custom Top 7; the
      // open spots fill from the season board until the coach picks again.
      const mine = this.getPlayerSchool();
      Object.entries(this.training.lineup || {}).forEach(([g, lu]) => {
        const roster = mine ? (g === 'M' ? mine.rosterM : mine.rosterW) : [];
        if (lu && Array.isArray(lu.ids)) lu.ids = lu.ids.filter((id) => roster.includes(id));
      });

      yield;
      // 7) Archive last season's player results, then build the new season.
      if (this.season) {
        const summary = [];
        Object.values(this.season.meets).forEach((meet) => {
          ['M', 'W'].forEach((gender) => {
            const res = meet.results[gender];
            if (!res) return;
            const mine = res.teamScores.find((t) => t.schoolId === this.playerSchoolId);
            if (mine) summary.push({ week: meet.week, meet: meet.name, gender, place: mine.place, teams: res.teamScores.length, points: mine.points });
          });
        });
        this.history.seasonSummaries = this.history.seasonSummaries || {};
        this.history.seasonSummaries[this.season.year] = summary;
      }
      const seasonRng = new window.XCD.core.SeededRNG((this.seed + this.year * 977) >>> 0);
      window.XCD.engine.Races.newSeason(this, seasonRng);
      window.XCD.engine.Rankings.compute(this);
      this.capturePreseasonRanks();
      this.lastPlayerMeetId = null;

      this.logNews(`A new academic year begins: ${this.year}.`);
    }

    // --- Serialization ----------------------------------------------
    toJSON() {
      const o = this.saveShell();
      // People are saved lean (defaults omitted, drifting floats rounded);
      // the model constructors restore every omitted field on load.
      o.world = Object.assign({}, this.world, {
        athletes: SaveCodec.compactPeople(this.world.athletes, M.Athlete.defaults()),
        recruits: SaveCodec.compactRecruits(this.world.recruits)
      });
      // The permanent ledgers, tuple-packed (unpacked first thing on load).
      if (this.history) o.history = SaveCodec.pack(this.history);
      return o;
    }

    /*
     * Everything a save holds, in save order, without copying anything:
     * `world` and `history` are the live objects. toJSON() compacts the
     * people and packs the history from this; SaveManager streams it piece
     * by piece instead (see SAVE_PEOPLE for the collections it compacts).
     * A new saved field goes here.
     */
    saveShell() {
      return {
        version: window.XCD.VERSION,
        saveVersion: GameState.SAVE_VERSION,
        dynastyName: this.dynastyName,
        dynastyId: this.dynastyId,
        seed: this.seed,
        world: this.world,
        playerSchoolId: this.playerSchoolId,
        playerCoachId: this.playerCoachId,
        playerRole: this.playerRole,
        playerAthleteId: this.playerAthleteId || null,
        athleteCareer: this.athleteCareer || null,
        year: this.year,
        week: this.week,
        newsLog: this.newsLog,
        createdAt: this.createdAt,
        recruiting: this.recruiting,
        history: this.history,
        training: this.training,
        season: this.season,
        rankings: this.rankings,
        lastPlayerMeetId: this.lastPlayerMeetId,
        portal: this.portal,
        career: this.career,
        fundraisedYear: this.fundraisedYear || null,
        culture: this.culture,
        jobOffers: this.jobOffers,
        // Update 11: accepting a job closes the carousel for the season.
        jobSearchClosedYear: this.jobSearchClosedYear || null,
        // The season whose Available Jobs popup was already shown (once per
        // offseason, right after nationals).
        jobPopupYear: this.jobPopupYear || null,
        weeklyFlow: this.weeklyFlow,
        offseasonReport: this.offseasonReport || null,
        staffHiredYear: this.staffHiredYear || null,
        // Coaches who turned the player's assistant job down this offseason.
        staffDeclined: this.staffDeclined || null,
        marketStirredYear: this.marketStirredYear || null,
        // The player's coordinator left this offseason (Update 16): a pending
        // vacancy the player resolves from the hiring pool.
        assistantDeparture: this.assistantDeparture || null,
        // Athletes weighing whether to follow the player to a new head job.
        coachFollowers: this.coachFollowers || null,
        // A coach retiring into a new Athlete Career at the rollover.
        pendingAthlete: this.pendingAthlete || null,
        week1: this.week1,
        // First-season tutorial state (Update 15).
        tutorial: this.tutorial || null,
        athleteTutorial: this.athleteTutorial || null,
        // Custom League (Update 13): the imported spec that renamed divisions,
        // added conferences, and set meet/award names. Re-applied on load.
        customLeague: this.customLeague || null,
        // League Editor: the saved league (device-wide names and colors) this
        // dynasty follows; null = the device default, 'standard' = none.
        leagueId: this.leagueId || null,
        // Groundwork (Code Review Oct 2026): settings, event log, inbox.
        settings: this.settings || null,
        eventLog: this.eventLog || [],
        inbox: this.inbox || [],
        achievements: this.achievements || null
      };
    }

    static fromJSON(obj) {
      // Packed history ledgers (save compaction) unpack before anything reads
      // them; saves written before compaction carry plain history already.
      if (obj && SaveCodec.isPacked(obj.history)) obj.history = SaveCodec.unpack(obj.history);
      // Versioned migrations (Part 13): old saves are upgraded in place,
      // never rejected. Each migration moves a save one version forward.
      obj = GameState.migrateSave(obj);
      const gs = new GameState();
      Object.assign(gs, obj);
      // Revive plain objects back into class instances so methods/getters work.
      const schools = {};
      Object.values(obj.world.schools).forEach((s) => { schools[s.id] = new M.School(s); });
      // Blue-blood floors and division ceilings apply to saves from before
      // they existed (idempotent).
      Object.values(schools).forEach((s) => { s.prestige = D.clampPrestige(s, s.prestige); });
      const coaches = {};
      Object.values(obj.world.coaches).forEach((c) => { coaches[c.id] = new M.Coach(c); });
      const athletes = {};
      // A save loaded in pieces may hand over people already built (see
      // GameState.LOAD_PEOPLE), so a whole plain copy never sits beside them.
      Object.values(obj.world.athletes).forEach((a) => { athletes[a.id] = a instanceof M.Athlete ? a : new M.Athlete(a); });
      const recruits = {};
      Object.values(obj.world.recruits || {}).forEach((r) => { recruits[r.id] = r instanceof M.Recruit ? r : new M.Recruit(r); });
      gs.world = { schools, coaches, athletes, recruits, schoolOrder: obj.world.schoolOrder, seed: obj.world.seed, meetCalendar: obj.world.meetCalendar, hsStateYearFix: obj.world.hsStateYearFix };
      // Race logs: runners outside the player's team keep their last 4 races
      // (older saves kept 8 for everyone); trimmed once here, then at each race.
      const Races = window.XCD.engine.Races;
      if (Races && Races.raceLogCap) {
        Object.values(athletes).forEach((a) => {
          if (a.raceLog && a.raceLog.length > Races.RACE_LOG.OTHERS) {
            const cap = Races.raceLogCap(gs, a);
            if (a.raceLog.length > cap) a.raceLog.length = cap;
          }
        });
      }

      // New real programs (e.g. the American Rivers Conference in Division
      // III) join older dynasties: any real school missing from the world is
      // built with a full roster and staff. They race from the next season
      // built (the current schedule is left alone). Idempotent. Custom
      // leagues are skipped: they rename and re-conference real programs on
      // purpose, so a "missing" name there is a choice, not a gap.
      const WG = window.XCD.engine.WorldGenerator;
      if (WG && WG.generateMissingSchools && !obj.customLeague) {
        const added = WG.generateMissingSchools(Object.values(schools).map((s) => (s.leagueBase ? s.leagueBase.name : s.name)), (obj.seed || 1) >>> 0);
        if (added.order.length) {
          Object.assign(schools, added.schools);
          Object.assign(coaches, added.coaches);
          Object.assign(athletes, added.athletes);
          gs.world.schoolOrder = (gs.world.schoolOrder || []).concat(added.order);
          gs.__addedSchools = added.order.map((id) => added.schools[id]);
        }
      }

      // Real hometowns (Realism Update): rewrite any procedurally-generated
      // fictional hometown left in an older save with a real town in the SAME
      // state, so no fictional place survives anywhere. State/region are
      // preserved; it is deterministic and idempotent (real towns and
      // international athletes are left untouched).
      const townSets = {};
      Object.entries(D.REAL_TOWNS || {}).forEach(([st, list]) => { townSets[st] = new Set(list); });
      const realTownFor = (state, key) => {
        const towns = (D.REAL_TOWNS && D.REAL_TOWNS[state]) || [];
        if (!towns.length) return null;
        let h = 0; const s = String(key || '');
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
        return towns[h % towns.length];
      };
      const fixHometown = (e) => {
        if (!e || !e.hometownState || e.hometownState === 'INT') return;
        const set = townSets[e.hometownState];
        if (set && e.hometownCity && !set.has(e.hometownCity)) {
          const t = realTownFor(e.hometownState, e.id || e.hometownCity);
          if (t) e.hometownCity = t;
        }
      };
      Object.values(athletes).forEach(fixHometown);
      Object.values(recruits).forEach(fixHometown);

      // Generational talents are all 99-potential Phenoms (generational
      // rework): older saves' generational recruits and athletes are lifted
      // to that ceiling and curve. Idempotent; any ceiling an enrolled
      // athlete has already lost to injury stays lost.
      const toGenerational = (e) => {
        if (!e || !e.generational) return;
        const ceiling = 99 - (e.potentialLostToInjury || 0);
        if (e.potential < ceiling) {
          e.potential = ceiling;
          if ((e.peakOverall || 0) < ceiling) e.peakOverall = ceiling;
        }
        e.devProfile = 'legend';
      };
      Object.values(athletes).forEach(toGenerational);
      Object.values(recruits).forEach(toGenerational);
      // Phenom is a 99-potential curve only: an older save's Phenom with a
      // lower ceiling (counting any ceiling lost to injury as still theirs)
      // develops on the Steady curve instead. Your own runner keeps theirs.
      const notPhenom = (e) => {
        if (!e || e.devProfile !== 'legend' || e.generational || e.id === gs.playerAthleteId) return;
        if ((e.potential || 0) + (e.potentialLostToInjury || 0) < (D.PHENOM_POTENTIAL || 99)) e.devProfile = 'normal';
      };
      Object.values(athletes).forEach(notPhenom);
      Object.values(recruits).forEach(notPhenom);

      // Altitude as a real location trait (Realism Update): re-stamp each
      // school's altitude to its true, deterministic designation so older saves
      // gain proper high-altitude programs (Northern Arizona, Air Force, the
      // Colorado schools) instead of the old per-save coin flip.
      if (D.altitudeForSchool) {
        Object.values(schools).forEach((s) => {
          if (s.weather) s.weather.altitude = D.altitudeForSchool(s.name, s.state) || s.weather.altitude;
        });
      }

      // Defaults for saves from before the recruiting engine existed.
      gs.recruiting = obj.recruiting || {
        pointsLeft: 0, budgetLeft: 0, actionsThisWeek: {},
        board: { M: [], W: [] }, aiBoards: {}, classYear: null
      };
      if (gs.recruiting.auto === undefined) gs.recruiting.auto = false;
      gs.history = obj.history || { recruitingClasses: {} };
      // Profiles & Records backfill: older saves never seeded CPU head coaches
      // onto their program ledgers, so those programs showed an empty coaching
      // history and a blank profile from the champions page. Seed any missing
      // current head coach now — idempotent, so it only fills the gaps.
      try { window.XCD.engine.Legacy.seedInitialCoaches(gs); } catch (e) { /* non-fatal */ }
      // Course Records: register the named courses on load so they're
      // browsable. No records are seeded — course records are set by the
      // runners themselves. Idempotent; never overwrites a record already set.
      try { window.XCD.engine.Courses.registerRealCourses(gs); } catch (e) { /* non-fatal */ }
      // Day-planner training; saves from the old primary/secondary system
      // fall back to the default balanced week.
      const savedTraining = obj.training || {};
      gs.training = {
        M: Array.isArray(savedTraining.M) ? savedTraining.M : D.DEFAULT_WEEK_PLAN.slice(),
        W: Array.isArray(savedTraining.W) ? savedTraining.W : D.DEFAULT_WEEK_PLAN.slice(),
        overrides: savedTraining.overrides || {},
        mileage: savedTraining.mileage || { M: D.MILEAGE.DEFAULT.M, W: D.MILEAGE.DEFAULT.W },
        mileageOverrides: savedTraining.mileageOverrides || {},
        lineup: savedTraining.lineup || { M: { mode: 'season', ids: [], v: 2 }, W: { mode: 'season', ids: [], v: 2 } },
        // The Down Week (user request): this week's flag + the cooldown clock.
        downWeek: savedTraining.downWeek || { M: null, W: null },
        lastDownWeek: savedTraining.lastDownWeek || {},
        // Plans that follow the calendar until edited; older saves: none.
        planAuto: savedTraining.planAuto || {}
      };
      gs.season = obj.season || null;
      gs.rankings = obj.rankings || null;
      gs.lastPlayerMeetId = obj.lastPlayerMeetId || null;
      gs.portal = obj.portal || null;
      gs.career = obj.career || {
        seasons: 0, conferenceTitles: 0, nationalTitles: 0,
        nationalsAppearances: 0, podiums: 0, bestFinish: null, awards: []
      };
      gs.career.stops = gs.career.stops || (gs.getPlayerSchool() ? [{ school: gs.getPlayerSchool().name, startYear: 2026 }] : []);
      gs.culture = obj.culture || { captains: { M: [], W: [] } };
      gs.jobOffers = obj.jobOffers || null;
      gs.jobSearchClosedYear = obj.jobSearchClosedYear || null;
      // Older saves tracked "popup seen" on the market object itself.
      gs.jobPopupYear = obj.jobPopupYear ||
        (obj.jobOffers && obj.jobOffers.popupSeen ? obj.jobOffers.year : null);
      gs.weeklyFlow = obj.weeklyFlow || { trainingConfirmed: false, recruitingDone: false };
      gs.offseasonReport = obj.offseasonReport || null;
      gs.staffHiredYear = obj.staffHiredYear || null;
      gs.staffDeclined = obj.staffDeclined || null;
      gs.marketStirredYear = obj.marketStirredYear || null;
      gs.assistantDeparture = obj.assistantDeparture || null;
      gs.coachFollowers = obj.coachFollowers || null;
      // Tutorial state (Update 15): null for older saves — never shown to them.
      gs.tutorial = obj.tutorial || null;
      gs.athleteTutorial = obj.athleteTutorial || null;
      gs.pendingAthlete = obj.pendingAthlete || null;
      // Saves from before the Week 1 administrative phase are grandfathered:
      // the in-progress season's checklist counts as complete (its schedule
      // still locks normally once Week 1 passes).
      gs.week1 = obj.week1 || {
        progressionReviewed: true, rosterConfirmed: true,
        scheduleFinalized: obj.week > 1, staffConfirmed: true, setupConfirmed: true
      };
      // Custom League (Update 13): re-apply the imported spec's global name
      // overrides (division labels, conferences, meet/award names) so a loaded
      // custom dynasty reads exactly as it did when created; a standard save
      // resets the tables back to their defaults.
      gs.customLeague = obj.customLeague || null;
      D.applyCustomLeague(gs.customLeague);

      // Groundwork (Code Review Oct 2026): older saves load with neutral
      // default settings and an empty event log / inbox.
      gs.settings = obj.settings || null;
      window.XCD.engine.Settings.ensure(gs);
      gs.eventLog = Array.isArray(obj.eventLog) ? obj.eventLog : [];
      gs.inbox = Array.isArray(obj.inbox) ? obj.inbox : [];
      gs.achievements = obj.achievements && typeof obj.achievements === 'object' ? obj.achievements : null;

      // Every dynasty owns a stable id (Phase 5). Pre-multi-save dynasties get
      // one derived deterministically from their seed + creation time, so a
      // legacy save keeps the same autosave slot across loads.
      gs.dynastyId = obj.dynastyId || GameState.deriveLegacyDynastyId(obj);
      // Role defaults to Head for every pre-Update-5 dynasty.
      gs.playerRole = obj.playerRole === 'Assistant' || obj.playerRole === 'Athlete' ? obj.playerRole : 'Head';
      gs.playerAthleteId = obj.playerAthleteId || null;
      gs.athleteCareer = obj.athleteCareer || null;
      if (gs.athleteCareer && window.XCD.engine.HighSchool) {
        try { window.XCD.engine.HighSchool.migrate(gs); } catch (e) { gs.athleteCareer.hs = { skipped: true }; }
      }
      GameState.fixHsStateYears(gs);
      // The runner who graduated before alumni kept their face gets it back
      // (the graduation snapshot saved it).
      const gradRunner = gs.athleteCareer && gs.athleteCareer.graduation && gs.athleteCareer.graduation.runner;
      const gradLook = gradRunner && (gradRunner.appearance || (gs.athleteCareer.spec && gs.athleteCareer.spec.appearance));
      if (gradLook && gradLook.skin !== undefined && gs.history) {
        (gs.history.alumni || []).concat(gs.history.hallOfFame || []).forEach((rec) => {
          if (rec && rec.athleteId === gradRunner.athleteId && !rec.appearance) rec.appearance = Object.assign({}, gradLook, { gender: rec.gender || gradRunner.gender });
        });
      }
      if (!gs.controlsTraining()) gs.weeklyFlow.trainingConfirmed = true;
      if (gs.week > WEEKS_PER_YEAR) gs.week = WEEKS_PER_YEAR;
      // A season built under a different calendar is rebuilt so every week
      // reference is valid (results already banked in history are kept).
      // A Week 1 save from before Real Schedules is rebuilt too: nothing has
      // raced yet, so the new calendar and budgets apply this season.
      const preCalendarWeek1 = gs.season && gs.week === 1 && !gs.season.calendarVersion;
      if (!gs.season || gs.season.year !== gs.year || preCalendarWeek1 ||
          gs.season.nationalWeek !== window.XCD.engine.Races.NATIONAL_WEEK) {
        const seasonRng = new window.XCD.core.SeededRNG((gs.seed + gs.year * 977) >>> 0);
        window.XCD.engine.Races.newSeason(gs, seasonRng);
        if (preCalendarWeek1 && gs.rankings) gs.capturePreseasonRanks();
      }
      if (!gs.rankings) window.XCD.engine.Rankings.compute(gs);
      if (!Object.keys(recruits).length) {
        const rng = new window.XCD.core.SeededRNG((gs.seed ^ 0xA11CE) >>> 0);
        gs.recruiting.budgetLeft = gs.getPlayerSchool() ? gs.getPlayerSchool().budget.recruiting : 0;
        window.XCD.engine.Recruiting.generateClass(gs, rng);
        window.XCD.engine.Recruiting.startNewWeek(gs);
      }
      // Team morale: seed any school missing it (older saves / new field).
      window.XCD.engine.Morale.init(gs);

      // HS 5K PBs (Section 16): recruit classes saved before the feature get
      // deterministic PBs so the board is never blank mid-cycle.
      const pbRng = new window.XCD.core.SeededRNG((gs.seed ^ 0x5B5B) >>> 0);
      Object.values(gs.world.recruits).forEach((r) => {
        if (r.hsPB === undefined) r.hsPB = window.XCD.engine.Recruiting.generateHsPB(pbRng, r);
      });

      if (gs.__addedSchools) {
        const confs = [...new Set(gs.__addedSchools.map((sc) => sc.conference))];
        gs.logNews(`🏛 New programs join the NCAA: ${gs.__addedSchools.map((sc) => sc.name).join(', ')} (${confs.join(', ')}). They take the line from the next season.`);
        delete gs.__addedSchools;
      }
      // Tell the player when their dynasty was upgraded into the multi-division world.
      if (obj.__migratedDivisions) {
        gs.logNews('🏛 Your dynasty has joined the new three-division NCAA: Division II and Division III programs now compete alongside you, with their own conferences, regionals, and championships. Your program, roster, and history carried over intact.');
      }
      // Real school colors: schools still in the colors the game once gave
      // them by default move to their real ones (a link's teams are left as
      // the link set them). Then the League Editor's saved league is applied.
      const LE = window.XCD.engine.LeagueEdits;
      gs.leagueId = obj.leagueId || null;
      const claims = LE.linkClaims(gs.customLeague);
      Object.values(gs.world.schools).forEach((s) => {
        const own = s.leagueBase || s;
        if (!claims.teams.has(own.name)) D.migrateSchoolColors(own);
      });
      LE.applyGame(gs);
      GameState.repairPlayerSeat(gs);
      // Achievements: catch an older save up to what its history already
      // shows, quietly (no news, no Inbox flood).
      if (window.XCD.engine.Achievements) {
        try { window.XCD.engine.Achievements.check(gs, { quiet: true }); } catch (e) { /* best-effort */ }
      }
      return gs;
    }

    /*
     * A coaching dynasty must point at a school and a coach that exist.
     * If the player's school or coach went missing (a seat that a carousel,
     * a promotion or a runner-to-coach hand-off left half-updated), rebuild the
     * link from whichever side survived: the player's coach's school, or the
     * school whose head or assistant seat holds the player's coach. Runs on
     * every load; it changes nothing on a healthy save.
     */
    static repairPlayerSeat(gs) {
      if (!gs || gs.playerRole === 'Athlete' || !gs.world) return false;
      const schools = gs.world.schools || {};
      const coaches = gs.world.coaches || {};
      let coach = coaches[gs.playerCoachId];
      if (!coach) {
        coach = Object.values(coaches).find((c) => c && c.isPlayer) || null;
        if (coach) gs.playerCoachId = coach.id;
      }
      if (schools[gs.playerSchoolId]) {
        if (coach && coach.schoolId !== gs.playerSchoolId && !schools[coach.schoolId]) coach.schoolId = gs.playerSchoolId;
        return false;
      }
      const seat = coach && Object.values(schools).find((s) => s.coachId === coach.id || s.assistantId === coach.id);
      const school = (coach && schools[coach.schoolId]) || seat || null;
      if (!school) return false;
      gs.playerSchoolId = school.id;
      if (coach) {
        coach.schoolId = school.id;
        if (school.coachId === coach.id) gs.playerRole = 'Head';
        else if (school.assistantId === coach.id) gs.playerRole = 'Assistant';
      }
      return true;
    }

    /*
     * Versioned save migrations. `saveVersion` history:
     *   (absent) — pre-Update-2 saves (14-week calendar, static prestige,
     *              4-rating coaches, no mileage/divisions)
     *   3        — Update 2 (21-week calendar, divisions, mileage,
     *              reputation, program history)
     * Model constructors handle per-entity field defaults; this handles
     * cross-cutting shape changes.
     */
    /*
     * HS state titles used to be stamped with the runner's graduation year
     * (the spring after the senior fall), a year ahead of NXN, which carries
     * the year it was raced. Saves from then move every state title back a
     * year, once.
     */
    static fixHsStateYears(gs) {
      if (!gs.world || gs.world.hsStateYearFix) return;
      const TYPES = ['hsStateChamp', 'hsStateChampion'];
      const fix = (p) => {
        (p.accolades || []).forEach((x) => { if (TYPES.includes(x.type) && typeof x.year === 'number') x.year -= 1; });
        if (p.honorYears && Array.isArray(p.honorYears.hsStateChamp)) p.honorYears.hsStateChamp = p.honorYears.hsStateChamp.map((y) => y - 1);
      };
      Object.values(gs.world.athletes || {}).forEach(fix);
      Object.values(gs.world.recruits || {}).forEach(fix);
      gs.world.hsStateYearFix = 1;
    }

    static migrateSave(obj) {
      const from = obj.saveVersion || 2;
      if (from >= GameState.SAVE_VERSION) return obj;

      // v2 -> v3: the calendar changed shape (14 -> 21 weeks), so week
      // numbers from old saves point at different phases. Rather than
      // guess, resume the dynasty at the top of the same academic year —
      // rosters, history, recruiting classes, and careers all survive.
      if (from < 3) {
        obj.week = 1;
        obj.season = null;    // rebuilt for the new calendar in fromJSON
        obj.portal = null;    // old portal windows reference dead weeks
        obj.jobOffers = null; // ditto for offer expiry weeks
        if (obj.recruiting) obj.recruiting.actionsThisWeek = {};
        obj.weeklyFlow = { trainingConfirmed: false, recruitingDone: false };
      }

      // v3 -> v4 (Update 3): the world becomes multi-division. Existing
      // DI-only dynasties gain the full DII and DIII ecosystems so all three
      // coexist. The player's program, roster, history, and career are
      // untouched — the lower divisions are simply added alongside.
      if (from < 4) {
        const hasLower = obj.world && Object.values(obj.world.schools || {})
          .some((s) => (s.division || 'DI') !== 'DI');
        if (obj.world && !hasLower && window.XCD.engine.WorldGenerator.generateLowerDivisions) {
          const lower = window.XCD.engine.WorldGenerator.generateLowerDivisions((obj.seed || 1) >>> 0);
          Object.assign(obj.world.schools, lower.schools);
          Object.assign(obj.world.coaches, lower.coaches);
          Object.assign(obj.world.athletes, lower.athletes);
          obj.world.schoolOrder = (obj.world.schoolOrder || []).concat(lower.order);
          obj.season = null;   // rebuild division-aware postseason + Pre-Nationals
          obj.rankings = null; // recompute per-division polls
          obj.__migratedDivisions = true;
        }
        if (obj.recruiting && obj.recruiting.auto === undefined) obj.recruiting.auto = false;
      }

      // v4 -> v5 (Update 4): coaching philosophies, rich accolades, and
      // program heritage. Per-entity fields (coach philosophies, athlete
      // accolade backfill) are handled by the model constructors on revive;
      // here we only backfill program heritage for historically great
      // programs so their resilience carries into existing dynasties.
      if (from < 5) {
        const seeds = D.PRESTIGE_SEEDS || {};
        Object.values((obj.world && obj.world.schools) || {}).forEach((s) => {
          if (s.heritage === undefined || s.heritage === null) {
            s.heritage = seeds[s.name] || 0;
          }
          if (s.poorSeasons === undefined) s.poorSeasons = 0;
        });
      }

      obj.saveVersion = GameState.SAVE_VERSION;
      return obj;
    }
  }

  GameState.SAVE_VERSION = 5;
  GameState.SaveCodec = SaveCodec;
  // The world collections a save compacts person by person (SaveManager
  // streams them in batches; toJSON compacts them whole).
  // Loading in pieces: each batch of these is built into people on arrival,
  // when the save is the current version (older saves migrate as plain data
  // first, in fromJSON).
  GameState.LOAD_PEOPLE = {
    athletes: (a) => new M.Athlete(a),
    recruits: (r) => new M.Recruit(r)
  };
  // Each entry makes a compactor (the defaults are built once per save).
  GameState.SAVE_PEOPLE = {
    athletes: () => { const d = M.Athlete.defaults(); return (p) => SaveCodec.compactPerson(p, d); },
    recruits: () => { const d = M.Recruit.defaults(); return (p) => SaveCodec.compactRecruit(p, d); }
  };

  // A collision-resistant id for a brand-new dynasty (Phase 5).
  GameState.newDynastyId = function () {
    return 'dyn_' + Date.now().toString(36) + '_' +
      Math.floor(Math.random() * 0x7FFFFFFF).toString(36);
  };

  // A stable id for a dynasty saved before multi-save existed, derived from
  // fields it already carried so repeated loads land on the same slot.
  GameState.deriveLegacyDynastyId = function (obj) {
    const seed = (obj && obj.seed ? obj.seed >>> 0 : 0).toString(36);
    const created = (obj && obj.createdAt ? obj.createdAt : 0).toString(36);
    return 'dyn_legacy_' + seed + '_' + created;
  };

  window.XCD.engine.GameState = GameState;
})();
