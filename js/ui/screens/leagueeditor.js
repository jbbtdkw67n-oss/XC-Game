/*
 * League Editor screen (Settings → League Editor) and the New Dynasty league
 * chooser.
 *
 * Saved leagues live on this device (LeagueEdits engine), so one set of
 * names and colors can style many dynasties. The editor has three tabs:
 *   General      league name, division names, award names, share & backup
 *   Conferences  rename any conference (by division)
 *   Teams        search, then a sheet for a team's name, mascot and two
 *                colors, picked from a shades grid or spectrum sliders
 * Every change saves at once and is laid over the open dynasty right away
 * when it follows the league being edited. The screen is marked
 * data-league-raw so the text swaps (leaguetext.js) never rename the fields
 * that show the defaults.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const D = window.XCD.data;
  const LE = () => window.XCD.engine.LeagueEdits;
  const esc = (s) => Utils.escapeHtml(String(s == null ? '' : s));
  const RECENT_KEY = 'xcd.leagueRecentColors';

  // Screen state kept while the player moves between tabs.
  const view = { leagueId: null, tab: 'general', confDiv: 'DI', confSearch: '', teamFilter: 'all', teamSearch: '', limit: 60 };

  /* ------------------------------ colors ------------------------------ */
  function hexToHsl(hex) {
    const n = parseInt(String(hex).replace('#', ''), 16);
    const r = ((n >> 16) & 255) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
    const max = Math.max(r, g, b); const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0; let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }
  function hslToHex(h, s, l) {
    s /= 100; l /= 100;
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0');
    return `#${f(0)}${f(8)}${f(4)}`;
  }
  const cleanHex = (v) => {
    let s = String(v || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(s)) s = s.split('').map((c) => c + c).join('');
    return /^[0-9a-f]{6}$/i.test(s) ? '#' + s.toLowerCase() : null;
  };
  // 12 color families x 7 shades (light to dark), then 12 greys.
  const FAMILIES = [[0, 80], [12, 85], [28, 90], [45, 95], [95, 55], [150, 60], [175, 65], [200, 75], [218, 80], [235, 60], [270, 50], [330, 60]];
  const SHADES = [85, 72, 60, 48, 38, 28, 18];
  const GRID = SHADES.map((l) => FAMILIES.map(([h, s]) => hslToHex(h, s, l)))
    .concat([[100, 92, 84, 74, 64, 54, 44, 34, 26, 18, 10, 0].map((l) => hslToHex(0, 0, l))]);

  function recentColors() {
    try { return (JSON.parse(localStorage.getItem(RECENT_KEY) || '[]') || []).filter(cleanHex).slice(0, 8); } catch (e) { return []; }
  }
  function pushRecent(hex) {
    const list = [hex].concat(recentColors().filter((c) => c !== hex)).slice(0, 8);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(list)); } catch (e) { /* per-session only */ }
  }

  /* ------------------------------ data ------------------------------ */
  const game = () => UI.state.game;

  // Every school, keyed by its own identity (before any edits).
  function schoolRows() {
    const g = game();
    if (!g || !g.world) return [];
    return Object.values(g.world.schools).map((s) => {
      const base = s.leagueBase || s;
      return { key: base.name, base, school: s, division: s.division || 'DI' };
    }).sort((a, b) => a.key.localeCompare(b.key));
  }
  function conferenceRows(div) {
    const map = {};
    schoolRows().forEach((r) => {
      if (r.division !== div) return;
      const c = r.base.conference;
      (map[c] = map[c] || { name: c, count: 0 }).count++;
    });
    return Object.values(map).sort((a, b) => a.name.localeCompare(b.name));
  }

  function editingLeague() {
    const lists = LE().list();
    if (!view.leagueId || !lists.some((l) => l.id === view.leagueId)) {
      const used = LE().leagueIdFor(game());
      view.leagueId = used === LE().STANDARD ? LE().defaultId() : used;
    }
    return LE().get(view.leagueId);
  }
  const usesEditing = () => LE().leagueIdFor(game()) === view.leagueId;

  let saveTimer = null;
  function scheduleGameSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      const g = game();
      if (g) window.XCD.engine.SaveManager.autoSave(g).catch(() => {});
    }, 1200);
  }
  // Change the league being edited; lay it over the open dynasty if it uses it.
  function commit(mutate) {
    const l = editingLeague();
    const e = LE().normalize(l.edits);
    mutate(e);
    LE().update(l.id, e);
    if (usesEditing()) { LE().applyGame(game()); scheduleGameSave(); }
    flashSaved();
  }
  function flashSaved() {
    const el = document.getElementById('le-saved');
    if (!el) return;
    el.classList.remove('flash');
    void el.offsetWidth;
    el.classList.add('flash');
  }

  /* ------------------------------ fields ------------------------------ */
  // A text field that shows the default as placeholder; changed fields get a
  // gold border, a "was …" note and an undo button.
  function fieldHtml(id, label, value, def, note) {
    const changed = !!value;
    return `<div class="le-field" data-field="${esc(id)}">
      <label><span>${esc(label)}${note ? ` <span class="le-note">${esc(note)}</span>` : ''}</span><span class="le-was"${changed ? '' : ' hidden'}>was ${esc(def)}</span></label>
      <div class="le-inrow"><input class="le-input${changed ? ' changed' : ''}" value="${esc(value)}" placeholder="${esc(def)}" maxlength="40" autocomplete="off" autocapitalize="words" aria-label="${esc(label)}">
      <button type="button" class="le-reset" aria-label="Undo ${esc(label)}"${changed ? '' : ' hidden'}>↺</button></div>
    </div>`;
  }
  function setFieldState(el, changed) {
    el.querySelector('.le-input').classList.toggle('changed', changed);
    el.querySelector('.le-was').hidden = !changed;
    el.querySelector('.le-reset').hidden = !changed;
  }
  function wireFields(root, apply) {
    root.querySelectorAll('.le-field[data-field]').forEach((el) => {
      const input = el.querySelector('.le-input');
      const id = el.dataset.field;
      const run = (val) => {
        const v = val.trim();
        const def = input.placeholder;
        const keep = v && v !== def ? v : '';
        if (!keep) input.value = '';
        commit((e) => apply(e, id, keep));
        setFieldState(el, !!keep);
      };
      input.addEventListener('change', () => run(input.value));
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') input.blur(); });
      el.querySelector('.le-reset').addEventListener('click', () => { input.value = ''; run(''); });
    });
  }
  function applyField(e, id, v) {
    const [kind, key] = id.split(':');
    if (kind === 'league') e.leagueName = v;
    else if (kind === 'div') { if (v) e.divisions[key] = v; else delete e.divisions[key]; }
    else if (kind === 'award') { if (v) e.awards[key] = v; else delete e.awards[key]; }
    else if (kind === 'conf') { const name = id.slice(5); if (v) e.conferences[name] = v; else delete e.conferences[name]; }
  }

  /* ------------------------------ render ------------------------------ */
  function render(container) {
    const g = game();
    const l = editingLeague();
    const leagues = LE().list();
    const usedId = LE().leagueIdFor(g);
    const defId = LE().defaultId();
    const usedName = usedId === LE().STANDARD ? 'Standard (no changes)' : ((LE().get(usedId) || {}).name || 'My League');
    const link = g && g.customLeague;
    container.innerHTML = `
      <div class="screen-header">${UI.screenTitle('League Editor', 'Names, colors and awards, saved on this device')}</div>
      <div class="le-screen" data-league-raw>
      <section class="card ms-card le-card">
        <h2>Saved leagues</h2>
        <div class="le-chips" role="group" aria-label="Saved leagues">
          ${leagues.map((x) => `<button type="button" class="le-chipbtn${x.id === l.id ? ' active' : ''}" data-league="${esc(x.id)}" aria-pressed="${x.id === l.id}">${esc(x.name)}${x.id === defId ? ' <span class="le-star" title="Default for new dynasties">★</span>' : ''}</button>`).join('')}
          <button type="button" class="le-chipbtn add" id="le-new">＋ New</button>
        </div>
        <div class="le-sub" style="margin-top:8px;">${esc(LE().summary(l.edits))}</div>
        <div class="le-status">
          ${g ? `<div>This dynasty uses <b>${esc(usedName)}</b>${g.leagueId ? '' : ' (the default)'}${link ? ', with its league link on top' : ''}.</div>` : ''}
        </div>
        <div class="le-actions">
          ${g && usedId !== l.id ? `<button type="button" class="btn small" id="le-use">Use in this dynasty</button>` : ''}
          ${l.id !== defId ? `<button type="button" class="btn small" id="le-default">★ Make default</button>` : ''}
          <button type="button" class="btn small" id="le-rename">Rename</button>
          <button type="button" class="btn small" id="le-dup">Duplicate</button>
          ${leagues.length > 1 ? `<button type="button" class="btn small le-danger" id="le-delete">Delete</button>` : ''}
          ${g && usedId !== LE().STANDARD ? `<button type="button" class="btn small" id="le-standard" title="This dynasty shows the real names and colors">No league here</button>` : ''}
        </div>
      </section>
      <div class="le-seg" role="tablist">${[['general', 'General'], ['conferences', 'Conferences'], ['teams', 'Teams']].map(([k, t]) =>
        `<button type="button" role="tab" data-tab="${k}" class="${view.tab === k ? 'active' : ''}" aria-selected="${view.tab === k}">${t}</button>`).join('')}</div>
      <div class="le-saved" id="le-saved">✓ Saved on this device${usesEditing() ? ' · shown in this dynasty' : ''}</div>
      <div id="le-body"></div>
      </div>`;

    const title = document.getElementById('m-title');
    if (title) title.textContent = 'League Editor';

    const body = container.querySelector('#le-body');
    if (view.tab === 'general') renderGeneral(body, l, container);
    else if (view.tab === 'conferences') renderConferences(body, l);
    else renderTeams(body, l, container);

    container.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { view.tab = b.dataset.tab; view.limit = 60; render(container); }));
    container.querySelectorAll('[data-league]').forEach((b) => b.addEventListener('click', () => { view.leagueId = b.dataset.league; render(container); }));
    container.querySelector('#le-new').addEventListener('click', () => nameSheet('New league', '', (name, copy) => {
      const made = LE().create(name, copy ? LE().get(view.leagueId).edits : null);
      view.leagueId = made.id;
      render(container);
      UI.toast(`${made.name} created.`, 'success', 1600);
    }, true));
    container.querySelector('#le-rename').addEventListener('click', () => nameSheet('Rename league', l.name, (name) => {
      LE().rename(l.id, name);
      render(container);
    }));
    container.querySelector('#le-dup').addEventListener('click', () => {
      const made = LE().create(`${l.name} copy`, l.edits);
      view.leagueId = made.id;
      render(container);
      UI.toast(`Copied to ${made.name}.`, 'success', 1600);
    });
    const del = container.querySelector('#le-delete');
    if (del) del.addEventListener('click', () => {
      if (!window.confirm(`Delete “${l.name}”? Dynasties that use it go back to the default league.`)) return;
      LE().remove(l.id);
      view.leagueId = null;
      if (g) { LE().applyGame(g); scheduleGameSave(); }
      render(container);
    });
    const def = container.querySelector('#le-default');
    if (def) def.addEventListener('click', () => {
      LE().setDefault(l.id);
      if (g && !g.leagueId) { LE().applyGame(g); scheduleGameSave(); }
      render(container);
      UI.toast(`${l.name} is now the default for new dynasties.`, 'success', 2000);
    });
    const use = container.querySelector('#le-use');
    if (use) use.addEventListener('click', () => {
      g.leagueId = l.id;
      LE().applyGame(g);
      scheduleGameSave();
      render(container);
      UI.toast(`This dynasty now uses ${l.name}.`, 'success', 1800);
    });
    const std = container.querySelector('#le-standard');
    if (std) std.addEventListener('click', () => {
      g.leagueId = LE().STANDARD;
      LE().applyGame(g);
      scheduleGameSave();
      render(container);
      UI.toast('This dynasty now shows the standard names and colors.', 'success', 2000);
    });
  }

  function renderGeneral(body, l, container) {
    const e = l.edits;
    body.innerHTML = `
      <section class="card ms-card le-card"><h2>League</h2>
        ${fieldHtml('league:', 'League name', e.leagueName, LE().DEFAULT_LEAGUE_NAME)}
      </section>
      <section class="card ms-card le-card"><h2>Divisions</h2>
        ${Object.keys(LE().DEFAULT_DIVISIONS).map((k) => fieldHtml(`div:${k}`, LE().DEFAULT_DIVISIONS[k], e.divisions[k], LE().DEFAULT_DIVISIONS[k])).join('')}
      </section>
      <section class="card ms-card le-card"><h2>Awards</h2>
        ${LE().AWARDS.map((a) => fieldHtml(`award:${a.key}`, a.label, e.awards[a.key], a.label)).join('')}
      </section>
      <section class="card ms-card le-card"><h2>Share &amp; backup</h2>
        <div class="ms-hint" style="margin-top:0;">Export saves this league as a file you can keep or share. Put online, the same file works as a league link in New Dynasty setup.</div>
        <button type="button" class="le-btn" id="le-export">⬆︎ Export league</button>
        <button type="button" class="le-btn" id="le-copy">Copy as text</button>
        <button type="button" class="le-btn" id="le-import">⬇︎ Import league file</button>
        <button type="button" class="le-btn" id="le-paste">Paste league text</button>
        <button type="button" class="le-btn le-danger" id="le-reset-all">Reset this league</button>
        <input type="file" id="le-file" accept=".json,application/json,text/plain" hidden>
      </section>`;
    wireFields(body, applyField);

    const spec = () => JSON.stringify(LE().exportSpec(LE().get(l.id)), null, 2);
    const fileName = () => `${(l.name || 'league').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.json`;
    body.querySelector('#le-export').addEventListener('click', async () => {
      const text = spec();
      try {
        const file = typeof File !== 'undefined' ? new File([text], fileName(), { type: 'application/json' }) : null;
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: l.name });
          return;
        }
      } catch (err) { if (err && err.name === 'AbortError') return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = fileName();
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      UI.toast('League file saved.', 'success', 1600);
    });
    body.querySelector('#le-copy').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(spec()); UI.toast('League copied. Paste it anywhere to keep or share it.', 'success', 2200); }
      catch (err) { textSheet('League text', spec(), null); }
    });
    const fileInput = body.querySelector('#le-file');
    body.querySelector('#le-import').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => importText(String(reader.result || ''), container);
      reader.onerror = () => UI.toast('Could not read that file.', 'error');
      reader.readAsText(file);
    });
    body.querySelector('#le-paste').addEventListener('click', () => textSheet('Paste a league', '', (text) => importText(text, container)));
    body.querySelector('#le-reset-all').addEventListener('click', () => {
      if (!window.confirm(`Reset “${l.name}”? Every name and color in it goes back to the standard.`)) return;
      commit((e) => { Object.assign(e, LE().emptyEdits()); });
      render(container);
    });
  }

  function importText(text, container) {
    const r = LE().importText(text);
    if (!r.ok) { UI.toast(r.error, 'error', 2600); return false; }
    const made = LE().create(r.name, r.edits);
    view.leagueId = made.id;
    render(container);
    UI.toast(`Imported as ${made.name}: ${LE().summary(made.edits)}.`, 'success', 2600);
    return true;
  }

  function renderConferences(body, l) {
    const claims = LE().linkClaims(game() && game().customLeague);
    body.innerHTML = `
      <div class="le-seg">${['DI', 'DII', 'DIII'].map((k) => `<button type="button" data-cdiv="${k}" class="${view.confDiv === k ? 'active' : ''}">${esc(LE().DEFAULT_DIVISIONS[k])}</button>`).join('')}</div>
      <div class="le-searchwrap"><input class="le-search" id="le-csearch" type="search" placeholder="Search conferences" value="${esc(view.confSearch)}" autocomplete="off"></div>
      <section class="card ms-card le-card" id="le-clist"></section>`;
    const list = body.querySelector('#le-clist');
    const draw = () => {
      const q = view.confSearch.toLowerCase();
      const rows = conferenceRows(view.confDiv).filter((c) => !q || c.name.toLowerCase().includes(q) || (l.edits.conferences[c.name] || '').toLowerCase().includes(q));
      list.innerHTML = rows.map((c) => fieldHtml(`conf:${c.name}`, `${c.name} · ${c.count} team${c.count === 1 ? '' : 's'}`, l.edits.conferences[c.name], c.name,
        claims.conferences.has(c.name) ? 'set by this dynasty’s link' : '')).join('') || '<div class="le-empty">No conferences match.</div>';
      wireFields(list, applyField);
    };
    draw();
    body.querySelectorAll('[data-cdiv]').forEach((b) => b.addEventListener('click', () => {
      view.confDiv = b.dataset.cdiv;
      body.querySelectorAll('[data-cdiv]').forEach((x) => x.classList.toggle('active', x === b));
      draw();
    }));
    body.querySelector('#le-csearch').addEventListener('input', (ev) => { view.confSearch = ev.target.value; draw(); });
  }

  function teamChange(e, key) {
    const t = e.teams[key];
    if (!t) return '';
    if (t.name) return `was ${key}`;
    if (t.colors && t.mascot) return 'mascot · colors';
    return t.colors ? 'colors' : 'mascot';
  }

  function renderTeams(body, l, container) {
    const nEdited = Object.keys(l.edits.teams).length;
    body.innerHTML = `
      <div class="le-searchwrap"><input class="le-search" id="le-tsearch" type="search" placeholder="Search ${schoolRows().length} teams" value="${esc(view.teamSearch)}" autocomplete="off"></div>
      <div class="le-seg">${[['all', 'All'], ['edited', `Edited (${nEdited})`], ['DI', 'DI'], ['DII', 'DII'], ['DIII', 'DIII']].map(([k, t]) =>
        `<button type="button" data-tf="${k}" class="${view.teamFilter === k ? 'active' : ''}">${t}</button>`).join('')}</div>
      <section class="card ms-card le-card" id="le-tlist"></section>
      <div class="ms-hint">Tap a team to change its name, mascot or colors. A renamed team keeps its records and titles.</div>`;
    const list = body.querySelector('#le-tlist');
    const claims = LE().linkClaims(game() && game().customLeague);
    const draw = () => {
      const e = LE().get(l.id).edits;
      const q = view.teamSearch.trim().toLowerCase();
      let rows = schoolRows().filter((r) => {
        if (view.teamFilter === 'edited' && !e.teams[r.key]) return false;
        if (['DI', 'DII', 'DIII'].includes(view.teamFilter) && r.division !== view.teamFilter) return false;
        const t = e.teams[r.key] || {};
        return !q || r.key.toLowerCase().includes(q) || (t.name || '').toLowerCase().includes(q) || (r.base.conference || '').toLowerCase().includes(q);
      });
      const total = rows.length;
      rows = rows.slice(0, view.limit);
      list.innerHTML = rows.map((r) => {
        const t = e.teams[r.key] || {};
        const c = t.colors || r.base.colors || ['#888888', '#cccccc'];
        const conf = e.conferences[r.base.conference] || r.base.conference;
        const chip = teamChange(e, r.key);
        return `<button type="button" class="le-row" data-team="${esc(r.key)}">
          <span class="le-sw" style="background:linear-gradient(135deg,${c[0]} 50%,${c[1]} 50%)"></span>
          <span class="le-txt"><span class="le-name">${esc(t.name || r.key)}</span><span class="le-sub">${esc(t.mascot || r.base.mascot || '')} · ${esc(conf)}${claims.teams.has(r.key) ? ' · link team' : ''}</span></span>
          ${chip ? `<span class="le-chip">${esc(chip)}</span>` : ''}<span class="le-chev">›</span></button>`;
      }).join('') + (total > rows.length ? `<button type="button" class="le-btn" id="le-more">Show more (${total - rows.length} left)</button>` : '') ||
        `<div class="le-empty">${view.teamFilter === 'edited' && !q ? 'No edited teams yet. Tap All and pick one.' : 'No teams match.'}</div>`;
      list.querySelectorAll('[data-team]').forEach((b) => b.addEventListener('click', () => teamSheet(b.dataset.team, () => render(container))));
      const more = list.querySelector('#le-more');
      if (more) more.addEventListener('click', () => { view.limit += 120; draw(); });
    };
    draw();
    body.querySelectorAll('[data-tf]').forEach((b) => b.addEventListener('click', () => {
      view.teamFilter = b.dataset.tf;
      view.limit = 60;
      body.querySelectorAll('[data-tf]').forEach((x) => x.classList.toggle('active', x === b));
      draw();
    }));
    body.querySelector('#le-tsearch').addEventListener('input', (ev) => { view.teamSearch = ev.target.value; view.limit = 60; draw(); });
  }

  /* ------------------------------ sheets ------------------------------ */
  function openSheet(html, mount, onClose) {
    closeSheet();
    const wrap = document.createElement('div');
    wrap.className = 'le-sheet-wrap';
    wrap.id = 'le-sheet';
    wrap.setAttribute('data-league-raw', '');
    wrap.innerHTML = `<div class="le-scrim"></div><div class="le-sheet" role="dialog" aria-modal="true"><div class="le-grab"></div><div class="le-sheet-body"></div></div>`;
    document.body.appendChild(wrap);
    wrap._onClose = onClose || null;
    wrap.querySelector('.le-scrim').addEventListener('click', () => closeSheet(true));
    setSheet(html, mount);
    return wrap;
  }
  function setSheet(html, mount) {
    const wrap = document.getElementById('le-sheet');
    if (!wrap) return;
    const b = wrap.querySelector('.le-sheet-body');
    b.innerHTML = html;
    b.scrollTop = 0;
    if (mount) mount(b);
  }
  function closeSheet(viaScrim) {
    const wrap = document.getElementById('le-sheet');
    if (!wrap) return;
    const fn = wrap._onClose;
    wrap.remove();
    if (fn) fn(!!viaScrim);
  }
  UI.closeLeagueSheet = closeSheet;

  function nameSheet(title, value, onSave, withCopy) {
    openSheet(`
      <div class="le-sheet-title">${esc(title)}</div>
      <div class="le-field"><label><span>Name</span></label><div class="le-inrow"><input class="le-input" id="le-name-in" value="${esc(value)}" maxlength="40" placeholder="My Fantasy League"></div></div>
      ${withCopy ? `<div class="le-row2"><button type="button" class="le-btn" data-start="blank">Start blank</button><button type="button" class="le-btn gold" data-start="copy">Copy current</button></div>`
        : '<button type="button" class="le-btn gold" data-start="save">Save</button>'}`, (b) => {
      const input = b.querySelector('#le-name-in');
      setTimeout(() => input.focus(), 50);
      b.querySelectorAll('[data-start]').forEach((btn) => btn.addEventListener('click', () => {
        const name = input.value.trim();
        if (!name) { input.focus(); return; }
        closeSheet();
        onSave(name, btn.dataset.start === 'copy');
      }));
    });
  }

  function textSheet(title, text, onUse) {
    openSheet(`
      <div class="le-sheet-title">${esc(title)}</div>
      <textarea class="le-text" id="le-text-in" spellcheck="false" placeholder="Paste the league text here">${esc(text)}</textarea>
      ${onUse ? '<button type="button" class="le-btn gold" id="le-text-use">Import</button>' : '<button type="button" class="le-btn" id="le-text-done">Done</button>'}`, (b) => {
      const ta = b.querySelector('#le-text-in');
      if (onUse) b.querySelector('#le-text-use').addEventListener('click', () => { if (onUse(ta.value)) closeSheet(); });
      else { ta.select(); b.querySelector('#le-text-done').addEventListener('click', () => closeSheet()); }
    });
  }

  // A team's name, mascot and colors. Changes save when the sheet closes
  // (Done or a tap outside); Reset drops every edit for the team.
  function teamSheet(key, onDone) {
    const row = schoolRows().find((r) => r.key === key);
    if (!row) return;
    const l = editingLeague();
    const t = l.edits.teams[key] || {};
    const base = row.base;
    const draft = { name: t.name || '', mascot: t.mascot || '', colors: (t.colors || base.colors || ['#888888', '#cccccc']).slice() };
    const linkTeam = LE().linkClaims(game() && game().customLeague).teams.has(key);
    let saved = false;
    const save = () => {
      if (saved) return;
      saved = true;
      const lc = (c) => String(c).toLowerCase();
      const sameColors = base.colors && lc(draft.colors[0]) === lc(base.colors[0]) && lc(draft.colors[1]) === lc(base.colors[1]);
      commit((e) => {
        const next = {};
        if (draft.name.trim() && draft.name.trim() !== key) next.name = draft.name.trim();
        if (draft.mascot.trim() && draft.mascot.trim() !== base.mascot) next.mascot = draft.mascot.trim();
        if (!sameColors) next.colors = draft.colors.slice();
        if (Object.keys(next).length) e.teams[key] = next; else delete e.teams[key];
      });
      if (onDone) onDone();
    };
    const html = () => `
      <div class="le-kit" style="background:linear-gradient(110deg,${draft.colors[0]} 0 62%,${draft.colors[1]} 62% 70%,${draft.colors[0]} 70%)">
        <div><b>${esc(draft.name.trim() || key)}</b><br><span>${esc(draft.mascot.trim() || base.mascot || '')}${draft.name.trim() && draft.name.trim() !== key ? ` · was ${esc(key)}` : ''}</span></div></div>
      ${linkTeam ? '<div class="ms-hint" style="margin:0 0 6px;">This dynasty’s league link sets this team, so changes here show in your other dynasties.</div>' : ''}
      ${fieldHtml('team:name', 'Team name', draft.name, key)}
      ${fieldHtml('team:mascot', 'Mascot', draft.mascot, base.mascot || '')}
      <div class="le-field"><label><span>Colors · tap to pick</span></label>
        <div class="le-colors">${['Primary', 'Secondary'].map((lab, i) => `<button type="button" class="le-color" data-pick="${i}"><i style="background:${draft.colors[i]}"></i><span>${lab}<b>${draft.colors[i].toUpperCase()}</b></span></button>`).join('')}</div>
      </div>
      <div class="le-row2"><button type="button" class="le-btn" id="le-team-reset">Reset to ${esc(key)}</button><button type="button" class="le-btn gold" id="le-team-done">Done</button></div>`;
    const mount = (b) => {
      b.querySelectorAll('.le-field[data-field]').forEach((el) => {
        const input = el.querySelector('.le-input');
        const which = el.dataset.field === 'team:name' ? 'name' : 'mascot';
        const sync = () => {
          draft[which] = input.value;
          setFieldState(el, !!input.value.trim() && input.value.trim() !== input.placeholder);
          const kit = b.querySelector('.le-kit');
          if (kit) kit.querySelector('b').textContent = draft.name.trim() || key;
        };
        input.addEventListener('input', sync);
        el.querySelector('.le-reset').addEventListener('click', () => { input.value = ''; sync(); });
      });
      b.querySelectorAll('[data-pick]').forEach((btn) => btn.addEventListener('click', () => {
        const i = Number(btn.dataset.pick);
        colorPicker({ title: `${i === 0 ? 'Primary' : 'Secondary'} color`, team: draft.name.trim() || key, value: draft.colors[i] }, (hex) => {
          if (hex) draft.colors[i] = hex;
          setSheet(html(), mount);
        });
      }));
      b.querySelector('#le-team-reset').addEventListener('click', () => {
        draft.name = ''; draft.mascot = ''; draft.colors = (base.colors || draft.colors).map((c) => String(c).toLowerCase());
        setSheet(html(), mount);
      });
      b.querySelector('#le-team-done').addEventListener('click', () => closeSheet());
    };
    openSheet(html(), mount, () => save());
  }

  /*
   * The color picker, inside the open sheet: Now/New swatches, a Shades grid
   * or Spectrum sliders (color, strength, light/dark), a hex box and recent
   * colors. `done(hex|null)` returns to the caller's view.
   */
  function colorPicker(opts, done) {
    const now = opts.value;
    let cur = now;
    let tab = view.pickTab || 'shades';
    let hsl = hexToHsl(cur);
    const bar = (key, label, min, max, val, bg, unit) => `
      <div class="pk-bar-head"><label for="pk-${key}">${label}</label><b id="pk-${key}-v">${val}${unit}</b></div>
      <input type="range" class="pk-range" id="pk-${key}" data-k="${key}" min="${min}" max="${max}" value="${val}" style="--track:${bg}">`;
    const bars = () => `
      ${bar('h', 'Color', 0, 360, hsl.h, 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)', '°')}
      ${bar('s', 'Strength', 0, 100, hsl.s, `linear-gradient(90deg,${hslToHex(hsl.h, 0, hsl.l)},${hslToHex(hsl.h, 100, hsl.l)})`, '%')}
      ${bar('l', 'Light / dark', 0, 100, hsl.l, `linear-gradient(90deg,#000,${hslToHex(hsl.h, hsl.s, 50)},#fff)`, '%')}`;
    const grid = () => `<div class="pk-grid" role="listbox" aria-label="Shades">${GRID.map((row) => row.map((c) =>
      `<button type="button" class="pk-cell${c === cur ? ' on' : ''}" data-hex="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')).join('')}</div>`;
    const html = () => `
      <div class="le-sheet-head"><div class="le-sheet-title">${esc(opts.title)}</div><div class="le-sub">${esc(opts.team)}</div></div>
      <div class="pk-compare"><div style="background:${now}"><span>Now</span></div><div id="pk-new" style="background:${cur}"><span>New</span></div></div>
      <div class="le-seg" style="margin:12px 0;"><button type="button" data-pt="shades" class="${tab === 'shades' ? 'active' : ''}">Shades</button><button type="button" data-pt="spectrum" class="${tab === 'spectrum' ? 'active' : ''}">Spectrum</button></div>
      <div id="pk-body">${tab === 'shades' ? grid() : bars()}</div>
      <div class="le-inrow" style="margin-top:12px;"><label class="pk-hexlab" for="pk-hex">Hex</label><input class="le-input pk-hex" id="pk-hex" value="${cur.toUpperCase()}" maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false"></div>
      ${recentColors().length ? `<div class="pk-recent"><span>Recent</span>${recentColors().map((c) => `<button type="button" class="pk-dot" data-hex="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div>` : ''}
      <div class="le-row2"><button type="button" class="le-btn" id="pk-cancel">Back</button><button type="button" class="le-btn gold" id="pk-use">Use this color</button></div>`;
    const setCur = (hex, b, fromBars) => {
      cur = hex;
      if (!fromBars) hsl = hexToHsl(hex);
      b.querySelector('#pk-new').style.background = hex;
      const hexIn = b.querySelector('#pk-hex');
      if (document.activeElement !== hexIn) hexIn.value = hex.toUpperCase();
      b.querySelectorAll('.pk-cell').forEach((c) => c.classList.toggle('on', c.dataset.hex === hex));
      if (tab === 'spectrum') {
        ['h', 's', 'l'].forEach((k) => {
          const r = b.querySelector(`#pk-${k}`);
          if (!fromBars) r.value = hsl[k];
          b.querySelector(`#pk-${k}-v`).textContent = `${hsl[k]}${k === 'h' ? '°' : '%'}`;
        });
        b.querySelector('#pk-s').style.setProperty('--track', `linear-gradient(90deg,${hslToHex(hsl.h, 0, hsl.l)},${hslToHex(hsl.h, 100, hsl.l)})`);
        b.querySelector('#pk-l').style.setProperty('--track', `linear-gradient(90deg,#000,${hslToHex(hsl.h, hsl.s, 50)},#fff)`);
      }
    };
    const mount = (b) => {
      b.querySelectorAll('[data-pt]').forEach((btn) => btn.addEventListener('click', () => {
        tab = view.pickTab = btn.dataset.pt;
        setSheet(html(), mount);
      }));
      b.querySelectorAll('[data-hex]').forEach((c) => c.addEventListener('click', () => setCur(c.dataset.hex, b)));
      b.querySelectorAll('.pk-range').forEach((r) => r.addEventListener('input', () => {
        hsl[r.dataset.k] = Number(r.value);
        setCur(hslToHex(hsl.h, hsl.s, hsl.l), b, true);
      }));
      const hexIn = b.querySelector('#pk-hex');
      hexIn.addEventListener('input', () => { const h = cleanHex(hexIn.value); if (h) setCur(h, b); });
      hexIn.addEventListener('change', () => { hexIn.value = cur.toUpperCase(); });
      b.querySelector('#pk-cancel').addEventListener('click', () => done(null));
      b.querySelector('#pk-use').addEventListener('click', () => { pushRecent(cur); done(cur); });
    };
    setSheet(html(), mount);
  }

  /* ------------------------ New Dynasty chooser ------------------------ */

  // Parse + check a league link's JSON. Every field is optional.
  UI.validateLeagueSpec = function (raw) {
    let spec;
    try { spec = JSON.parse(raw); } catch (e) { return { ok: false, error: 'That link is not a league file (invalid JSON).' }; }
    if (!spec || typeof spec !== 'object' || Array.isArray(spec)) return { ok: false, error: 'That link is not a league file.' };
    if (spec.teams !== undefined && !Array.isArray(spec.teams)) return { ok: false, error: 'The league file\'s "teams" must be a list.' };
    for (const t of spec.teams || []) {
      if (!t || typeof t !== 'object') return { ok: false, error: 'Each team in the league file must be an object.' };
      if (!t.name && !t.match) return { ok: false, error: 'Each team needs a "name" (or a "match" to change a real one).' };
      if (t.colors !== undefined && (!Array.isArray(t.colors) || t.colors.length < 2)) return { ok: false, error: `Team "${t.name || t.match}" needs two colors.` };
      if (t.division && !D.DIVISIONS[t.division]) return { ok: false, error: `Team "${t.name || t.match}" has an unknown division "${t.division}" (use DI, DII or DIII).` };
    }
    return { ok: true, spec };
  };
  UI.leagueSpecSummary = function (spec) {
    const bits = [];
    const nT = (spec.teams || []).length;
    const nC = (spec.conferences || []).length + Object.keys(spec.conferenceNames || {}).length;
    if (nT) bits.push(`${nT} team${nT === 1 ? '' : 's'}`);
    if (nC) bits.push(`${nC} conference${nC === 1 ? '' : 's'}`);
    if (spec.awardNames && Object.keys(spec.awardNames).length) bits.push('award names');
    if (spec.divisionNames && Object.keys(spec.divisionNames).length) bits.push('division names');
    if (spec.leagueName) bits.push(`league name “${spec.leagueName}”`);
    return bits.join(', ') || 'no changes';
  };

  /*
   * The League box in New Dynasty setup. `choice` is kept by the caller:
   *   { mode: 'saved'|'standard'|'link', leagueId, url, spec, status }
   * `onChange(choice)` runs whenever the league the new dynasty would use
   * changes (a saved league picked, or a link loaded).
   */
  UI.leagueChooser = function (el, choice, onChange) {
    if (!el) return;
    const leagues = LE().list();
    if (choice.mode === 'saved' && !leagues.some((l) => l.id === choice.leagueId)) choice.leagueId = LE().defaultId();
    const opt = (key, title, sub, active) => `<button type="button" class="le-opt${active ? ' active' : ''}" data-opt="${esc(key)}" aria-pressed="${active}">
      <span class="le-radio"></span><span class="le-txt"><span class="le-name">${title}</span><span class="le-sub">${sub}</span></span></button>`;
    el.innerHTML = `<div class="le-league" data-league-raw>
      <div class="le-league-title">League</div>
      ${leagues.map((l) => opt(`saved:${l.id}`, esc(l.name) + (l.id === LE().defaultId() ? ' <span class="le-star">★</span>' : ''), esc(LE().summary(l.edits)),
        choice.mode === 'saved' && choice.leagueId === l.id)).join('')}
      ${opt('standard', 'Standard', 'Real names and colors, no changes', choice.mode === 'standard')}
      ${opt('link', 'League link', 'Only this dynasty uses it', choice.mode === 'link')}
      ${choice.mode === 'link' ? `<div class="le-inrow" style="margin-top:10px;">
          <input class="le-input" id="le-link-url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://…/my-league.json" value="${esc(choice.url || '')}">
          <button type="button" class="le-reset le-load" id="le-link-load">Load</button></div>
        <div class="le-linkmsg ${choice.spec ? 'ok' : choice.status ? 'bad' : ''}" id="le-link-msg">${esc(choice.status || 'Paste a link to a league file (raw .json), then tap Load.')}</div>` : ''}
    </div>`;
    // Redraw, and tell the caller only when the league in effect changed.
    const update = (before) => {
      UI.leagueChooser(el, choice, onChange);
      if (JSON.stringify(UI.leagueChoiceFor(choice)) !== before) onChange(choice);
    };
    el.querySelectorAll('[data-opt]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.opt;
      const before = JSON.stringify(UI.leagueChoiceFor(choice));
      if (k.startsWith('saved:')) { choice.mode = 'saved'; choice.leagueId = k.slice(6); }
      else choice.mode = k;
      update(before);
    }));
    const load = el.querySelector('#le-link-load');
    if (load) load.addEventListener('click', async () => {
      const input = el.querySelector('#le-link-url');
      const url = (input.value || '').trim();
      const msg = el.querySelector('#le-link-msg');
      const fail = (text) => { msg.textContent = text; msg.className = 'le-linkmsg bad'; };
      choice.url = url;
      if (!/^https?:\/\//i.test(url)) { fail('The link must start with http:// or https://.'); return; }
      const before = JSON.stringify(UI.leagueChoiceFor(choice));
      load.disabled = true;
      load.textContent = '…';
      try {
        const resp = await fetch(url, { mode: 'cors' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const parsed = UI.validateLeagueSpec(await resp.text());
        if (!parsed.ok) { choice.spec = null; choice.status = parsed.error; }
        else {
          choice.spec = parsed.spec;
          choice.status = `✓ ${parsed.spec.name ? parsed.spec.name + ' loaded' : 'League loaded'}: ${UI.leagueSpecSummary(parsed.spec)}. The school list now uses it.`;
        }
      } catch (err) {
        choice.spec = null;
        choice.status = `Could not load that link (${err.message}). It must be a public link to raw JSON, like a GitHub "raw" link.`;
      }
      update(before);
    });
  };

  /*
   * What a chooser state means for the new dynasty: the saved league it
   * follows (null = whatever the device default is) and the link spec, if
   * one was loaded. A link that was never loaded falls back to the default.
   */
  UI.leagueChoiceFor = function (choice) {
    const c = choice || {};
    if (c.mode === 'link') return { leagueId: null, spec: c.spec || null };
    if (c.mode === 'standard') return { leagueId: LE().STANDARD, spec: null };
    const id = c.leagueId && c.leagueId !== LE().defaultId() ? c.leagueId : null;
    return { leagueId: id, spec: null };
  };

  // Leaving the screen closes an open sheet (saving what it holds).
  const navigate = UI.navigate;
  UI.navigate = function () { closeSheet(); return navigate.apply(this, arguments); };

  UI.screens.leagueEditor = { render };
})();
