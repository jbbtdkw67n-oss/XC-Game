/*
 * League Editor engine — saved leagues of names, colors and awards.
 *
 * A saved league is a set of cosmetic edits kept on this device (not in any
 * one save), so the same names and colors can serve many dynasties:
 *
 *   {
 *     leagueName: 'National Collegiate League',            // replaces "NCAA"
 *     divisions:  { DI: 'Premier Division', ... },
 *     conferences:{ 'Big Ten': 'Heartland League', ... },  // by original name
 *     awards:     { runnerOfYear: 'Golden Spikes', ... },
 *     teams:      { 'Oregon': { name, mascot, colors: [primary, secondary] } }
 *   }
 *
 * Every dynasty follows one saved league (gameState.leagueId; none set = the
 * device's default league, so by default one league styles every dynasty).
 * 'standard' means no edits at all. A dynasty started from a league LINK also
 * keeps that link's spec (gameState.customLeague); wherever the two disagree
 * the link wins: its teams, conferences, division names, award names and
 * league name are left exactly as the link set them.
 *
 * Applying is idempotent and reversible. The first time a school is changed,
 * its own identity is remembered in school.leagueBase; every apply restores
 * from that base and lays the current edits on top, and a school with no
 * edits left drops the base again. Renaming a team or conference also renames
 * it in the championship ledgers (conference/regional/national champions), so
 * title counts and prestige that look titles up by name stay correct; news
 * stories and record notes keep the name used at the time.
 */
(function () {
  const D = window.XCD.data;
  const LE = {};
  const STORE_KEY = 'xcd.leagues.v1';

  LE.AWARDS = [
    { key: 'runnerOfYear', label: 'Runner of the Year' },
    { key: 'freshmanOfYear', label: 'Freshman of the Year' },
    { key: 'coachOfYear', label: 'Coach of the Year' },
    { key: 'allAmerican', label: 'All-American' },
    { key: 'allConference', label: 'All-Conference' }
  ];
  LE.DEFAULT_LEAGUE_NAME = 'NCAA';
  LE.DEFAULT_DIVISIONS = { DI: 'Division I', DII: 'Division II', DIII: 'Division III' };
  LE.STANDARD = 'standard';

  const str = (v, max = 60) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const HEX = /^#[0-9a-f]{6}$/i;
  const hex = (v) => {
    let s = typeof v === 'string' ? v.trim() : '';
    if (/^#?[0-9a-f]{3}$/i.test(s)) s = '#' + s.replace('#', '').split('').map((c) => c + c).join('');
    if (/^[0-9a-f]{6}$/i.test(s)) s = '#' + s;
    return HEX.test(s) ? s.toLowerCase() : null;
  };

  LE.emptyEdits = function () {
    return { leagueName: '', divisions: {}, conferences: {}, awards: {}, teams: {} };
  };

  /*
   * Clean any edits object (our own, an import, or a link-style spec with a
   * teams ARRAY) into the canonical shape. Unknown keys and empty values drop.
   */
  LE.normalize = function (raw) {
    const out = LE.emptyEdits();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    out.leagueName = str(raw.leagueName);
    const divs = raw.divisions || raw.divisionNames || {};
    Object.keys(LE.DEFAULT_DIVISIONS).forEach((k) => { const v = str(divs[k]); if (v) out.divisions[k] = v; });
    const confs = raw.conferences && !Array.isArray(raw.conferences) ? raw.conferences : (raw.conferenceNames || {});
    Object.keys(confs || {}).forEach((k) => { const v = str(confs[k]); if (k && v && v !== k) out.conferences[k] = v; });
    const awards = raw.awards || raw.awardNames || {};
    LE.AWARDS.forEach((a) => { const v = str(awards[a.key]); if (v) out.awards[a.key] = v; });
    const putTeam = (key, t) => {
      if (!key || !t || typeof t !== 'object') return;
      const e = {};
      const name = str(t.name);
      if (name && name !== key) e.name = name;
      const mascot = str(t.mascot);
      if (mascot) e.mascot = mascot;
      if (Array.isArray(t.colors) && t.colors.length >= 2) {
        const a = hex(t.colors[0]); const b = hex(t.colors[1]);
        if (a && b) e.colors = [a, b];
      }
      if (Object.keys(e).length) out.teams[key] = e;
    };
    if (Array.isArray(raw.teams)) raw.teams.forEach((t) => t && putTeam(str(t.match || t.name), t));
    else if (raw.teams && typeof raw.teams === 'object') Object.keys(raw.teams).forEach((k) => putTeam(k, raw.teams[k]));
    return out;
  };

  LE.isEmpty = function (e) {
    return !e || (!e.leagueName && !Object.keys(e.divisions || {}).length && !Object.keys(e.conferences || {}).length &&
      !Object.keys(e.awards || {}).length && !Object.keys(e.teams || {}).length);
  };

  LE.summary = function (e) {
    e = e || LE.emptyEdits();
    const parts = [];
    const nT = Object.keys(e.teams || {}).length;
    const nC = Object.keys(e.conferences || {}).length;
    const nA = Object.keys(e.awards || {}).length + Object.keys(e.divisions || {}).length;
    if (e.leagueName) parts.push(e.leagueName);
    if (nT) parts.push(`${nT} team${nT === 1 ? '' : 's'}`);
    if (nC) parts.push(`${nC} conference${nC === 1 ? '' : 's'}`);
    if (nA) parts.push(`${nA} name${nA === 1 ? '' : 's'}`);
    return parts.length ? parts.join(' · ') : 'No changes yet';
  };

  /* ---------------- Saved leagues (device storage) ---------------- */

  let memoryStore = null; // used when localStorage is unavailable (private mode)
  function freshStore() {
    return { v: 1, defaultId: 'my-league', leagues: [{ id: 'my-league', name: 'My League', edits: LE.emptyEdits() }] };
  }
  LE.load = function () {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { s = memoryStore; }
    if (!s || !Array.isArray(s.leagues) || !s.leagues.length) s = memoryStore || freshStore();
    s.leagues = s.leagues.filter((l) => l && l.id).map((l) => ({ id: String(l.id), name: str(l.name, 40) || 'League', edits: LE.normalize(l.edits) }));
    if (!s.leagues.length) s = freshStore();
    if (!s.leagues.some((l) => l.id === s.defaultId)) s.defaultId = s.leagues[0].id;
    return s;
  };
  LE.save = function (store) {
    memoryStore = store;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); return true; } catch (e) { return false; }
  };
  LE.list = function () { return LE.load().leagues; };
  LE.get = function (id) { return LE.load().leagues.find((l) => l.id === id) || null; };
  LE.defaultId = function () { return LE.load().defaultId; };

  LE.update = function (id, edits) {
    const s = LE.load();
    const l = s.leagues.find((x) => x.id === id);
    if (!l) return null;
    l.edits = LE.normalize(edits);
    LE.save(s);
    return l;
  };
  LE.create = function (name, edits) {
    const s = LE.load();
    let base = 'league-' + Date.now().toString(36);
    while (s.leagues.some((l) => l.id === base)) base += 'x';
    const l = { id: base, name: str(name, 40) || 'New League', edits: LE.normalize(edits) };
    s.leagues.push(l);
    LE.save(s);
    return l;
  };
  LE.rename = function (id, name) {
    const s = LE.load();
    const l = s.leagues.find((x) => x.id === id);
    if (!l || !str(name, 40)) return false;
    l.name = str(name, 40);
    LE.save(s);
    return true;
  };
  LE.remove = function (id) {
    const s = LE.load();
    if (s.leagues.length <= 1) return false;
    s.leagues = s.leagues.filter((l) => l.id !== id);
    if (s.defaultId === id) s.defaultId = s.leagues[0].id;
    LE.save(s);
    return true;
  };
  LE.setDefault = function (id) {
    const s = LE.load();
    if (!s.leagues.some((l) => l.id === id)) return false;
    s.defaultId = id;
    LE.save(s);
    return true;
  };

  // The saved league a dynasty follows ('standard' = none).
  LE.leagueIdFor = function (gs) {
    const id = gs && gs.leagueId;
    if (id === LE.STANDARD) return LE.STANDARD;
    if (id && LE.get(id)) return id;
    return LE.defaultId();
  };
  LE.editsFor = function (gs) {
    const id = LE.leagueIdFor(gs);
    if (id === LE.STANDARD) return LE.emptyEdits();
    const l = LE.get(id);
    return l ? l.edits : LE.emptyEdits();
  };

  /* ---------------- Export / import ---------------- */

  // A shareable file: also valid as a league LINK for a New Dynasty (teams
  // as an array with `match`, which the link loader understands).
  LE.exportSpec = function (league) {
    const e = LE.normalize(league && league.edits);
    const spec = { xcLeague: 1, name: league ? league.name : 'League' };
    if (e.leagueName) spec.leagueName = e.leagueName;
    if (Object.keys(e.divisions).length) spec.divisionNames = e.divisions;
    if (Object.keys(e.conferences).length) spec.conferenceNames = e.conferences;
    if (Object.keys(e.awards).length) spec.awardNames = e.awards;
    const teams = Object.keys(e.teams).map((k) => Object.assign({ match: k }, e.teams[k]));
    if (teams.length) spec.teams = teams;
    return spec;
  };
  LE.importText = function (text) {
    let raw;
    try { raw = JSON.parse(text); } catch (err) { return { ok: false, error: 'That is not a league file (it is not valid JSON).' }; }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'That is not a league file.' };
    const edits = LE.normalize(raw);
    if (LE.isEmpty(edits)) return { ok: false, error: 'That file has no names or colors to import.' };
    return { ok: true, edits, name: str(raw.name, 40) || 'Imported League' };
  };

  /* ---------------- Effective edits for a dynasty ---------------- */

  // What a dynasty's league link (customLeague spec) owns, so the saved
  // league leaves it alone ("the link wins").
  function linkClaims(spec) {
    const c = { teams: new Set(), conferences: new Set(), divisions: new Set(), awards: new Set(), leagueName: false };
    if (!spec || typeof spec !== 'object') return c;
    (Array.isArray(spec.teams) ? spec.teams : []).forEach((t) => {
      if (!t) return;
      if (t.name) c.teams.add(String(t.name));
      if (t.match) c.teams.add(String(t.match));
      if (t.conference) c.conferences.add(String(t.conference));
    });
    (Array.isArray(spec.conferences) ? spec.conferences : []).forEach((x) => x && x.name && c.conferences.add(String(x.name)));
    Object.keys(spec.conferenceNames || {}).forEach((k) => { c.conferences.add(k); c.conferences.add(String(spec.conferenceNames[k])); });
    Object.keys(spec.divisionNames || {}).forEach((k) => spec.divisionNames[k] && c.divisions.add(k));
    Object.keys(spec.awardNames || {}).forEach((k) => spec.awardNames[k] && c.awards.add(k));
    c.leagueName = !!str(spec.leagueName);
    return c;
  }
  LE.linkClaims = linkClaims;

  // The labels (league, division and award names) a dynasty shows: the saved
  // league's, with the link's on top.
  LE.labelsFor = function (gs) {
    const e = LE.editsFor(gs);
    const spec = gs && gs.customLeague;
    const out = { leagueName: e.leagueName || '', divisions: Object.assign({}, e.divisions), awards: Object.assign({}, e.awards) };
    if (spec) {
      if (str(spec.leagueName)) out.leagueName = str(spec.leagueName);
      Object.keys(spec.divisionNames || {}).forEach((k) => { if (spec.divisionNames[k]) out.divisions[k] = String(spec.divisionNames[k]); });
      LE.AWARDS.forEach((a) => { const v = spec.awardNames && spec.awardNames[a.key]; if (v) out.awards[a.key] = String(v); });
    }
    return out;
  };

  /* ---------------- Applying to a world ---------------- */

  const sameColors = (a, b) => Array.isArray(a) && Array.isArray(b) &&
    String(a[0]).toLowerCase() === String(b[0]).toLowerCase() && String(a[1]).toLowerCase() === String(b[1]).toLowerCase();

  function baseOf(school) {
    return school.leagueBase || {
      name: school.name, mascot: school.mascot, conference: school.conference,
      colors: Array.isArray(school.colors) ? school.colors.slice(0, 2) : null,
      kit: school.kit ? Object.assign({}, school.kit) : null
    };
  }

  /*
   * Lay `edits` over every school in `world`, skipping what `claims` (the
   * link) owns. Returns { names, conferences } maps of old -> new for the
   * renames that happened, so the caller can update the ledgers.
   */
  LE.applyToWorld = function (world, edits, claims) {
    const e = LE.normalize(edits);
    const cl = claims || linkClaims(null);
    const renames = { names: {}, conferences: {} };
    if (!world || !world.schools) return renames;
    Object.values(world.schools).forEach((school) => {
      const base = baseOf(school);
      const team = cl.teams.has(base.name) ? null : e.teams[base.name];
      const confNew = cl.conferences.has(base.conference) ? null : e.conferences[base.conference];
      const want = {
        name: (team && team.name) || base.name,
        mascot: (team && team.mascot) || base.mascot,
        colors: (team && team.colors) || base.colors,
        conference: confNew || base.conference
      };
      const changed = want.name !== base.name || want.mascot !== base.mascot || want.conference !== base.conference ||
        !sameColors(want.colors, base.colors);
      if (!changed && !school.leagueBase) return;
      if (school.name !== want.name) renames.names[school.name] = want.name;
      if (school.conference !== want.conference) renames.conferences[school.conference] = want.conference;
      if (changed) school.leagueBase = base;
      else delete school.leagueBase;
      school.name = want.name;
      school.mascot = want.mascot;
      school.conference = want.conference;
      if (want.colors) {
        school.colors = want.colors.slice(0, 2);
        const kit = base.kit || D.kitFor(base.name, { colors: base.colors });
        school.kit = sameColors(want.colors, base.colors) && base.kit
          ? Object.assign({}, base.kit)
          : Object.assign({}, kit, { primary: want.colors[0], secondary: want.colors[1] });
      }
      // A renamed conference keeps its tier (strength) under the new name.
      if (want.conference !== base.conference && D.CONFERENCES && !D.CONFERENCES[want.conference]) {
        D.CONFERENCES[want.conference] = Object.assign({}, D.CONFERENCES[base.conference] || { tier: school.conferenceTier || 3 });
      }
    });
    return renames;
  };

  /*
   * Rename teams/conferences inside the championship ledgers. Only school
   * fields (school/team/conference) and conference-prefixed keys change —
   * athlete and coach names are never touched.
   */
  const LEDGERS = ['conferenceChampions', 'confChampMeta', 'confIndivChampions', 'regionalChampions',
    'regChampMeta', 'regIndivChampions', 'nationalChampions'];
  const CONF_KEYED = new Set(['conferenceChampions', 'confChampMeta', 'confIndivChampions']);
  LE.renameInHistory = function (history, renames) {
    if (!history || !renames) return;
    const N = renames.names || {};
    const C = renames.conferences || {};
    if (!Object.keys(N).length && !Object.keys(C).length) return;
    const fixVal = (v) => {
      if (typeof v === 'string') return Object.prototype.hasOwnProperty.call(N, v) ? N[v] : v;
      if (v && typeof v === 'object') {
        ['school', 'team', 'schoolName'].forEach((f) => { if (typeof v[f] === 'string' && Object.prototype.hasOwnProperty.call(N, v[f])) v[f] = N[v[f]]; });
        if (typeof v.conference === 'string' && Object.prototype.hasOwnProperty.call(C, v.conference)) v.conference = C[v.conference];
      }
      return v;
    };
    LEDGERS.forEach((ledger) => {
      const byYear = history[ledger];
      if (!byYear || typeof byYear !== 'object') return;
      Object.keys(byYear).forEach((year) => {
        const entries = byYear[year];
        if (!entries || typeof entries !== 'object') return;
        const next = {};
        Object.keys(entries).forEach((key) => {
          let k = key;
          if (CONF_KEYED.has(ledger)) {
            const m = key.match(/^(.*)-([MW])$/);
            if (m && Object.prototype.hasOwnProperty.call(C, m[1])) k = `${C[m[1]]}-${m[2]}`;
          }
          next[k] = fixVal(entries[key]);
        });
        byYear[year] = next;
      });
    });
  };

  /*
   * Bring a dynasty in line with its league: division labels, the text
   * labels (league/award names) the UI swaps in, and every school. Safe to
   * call any number of times (load, new game, after each editor change).
   */
  LE.applyGame = function (gs) {
    if (!gs) return;
    const labels = LE.labelsFor(gs);
    LE.applyLabels(labels);
    if (!gs.world) return;
    const renames = LE.applyToWorld(gs.world, LE.editsFor(gs), linkClaims(gs.customLeague));
    LE.renameInHistory(gs.history, renames);
    if (window.XCD.ui && window.XCD.ui.refreshLeagueText) window.XCD.ui.refreshLeagueText();
  };

  // Division labels live on D.DIVISIONS (read everywhere); the rest are text
  // swaps the UI applies (D.LEAGUE_LABELS).
  LE.applyLabels = function (labels) {
    const L = labels || { leagueName: '', divisions: {}, awards: {} };
    Object.keys(LE.DEFAULT_DIVISIONS).forEach((k) => {
      if (D.DIVISIONS[k]) D.DIVISIONS[k].label = L.divisions[k] || LE.DEFAULT_DIVISIONS[k];
    });
    D.LEAGUE_LABELS = L;
  };

  // The labels for a world that is not a dynasty yet (New Dynasty preview).
  LE.applyPreview = function (world, leagueId, spec) {
    const gs = { world, leagueId, customLeague: spec || null, history: null };
    LE.applyGame(gs);
  };

  window.XCD.engine.LeagueEdits = LE;
})();
