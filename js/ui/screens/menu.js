/*
 * Main menu: new dynasty (with school picker and league choice), load dynasty.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;

  // The league the next New Dynasty uses (League box above the school list,
  // or on the athlete Review step): a saved league from the League Editor,
  // Standard, or a league link loaded for that one dynasty. Held at module
  // scope so it survives moving between the setup steps.
  const LE = () => window.XCD.engine.LeagueEdits;
  let leagueChoice = { mode: 'saved', leagueId: null, url: '', spec: null, status: '' };

  // A world for the New Dynasty preview, styled by the chosen league: a link's
  // teams and renames first (it was built for a fresh world), then the saved
  // league's names and colors over everything the link left alone.
  function previewWorld(seed) {
    const pick = UI.leagueChoiceFor(leagueChoice);
    window.XCD.data.applyCustomLeague(pick.spec);
    const world = window.XCD.engine.WorldGenerator.generate(seed);
    if (pick.spec) window.XCD.engine.WorldGenerator.applyCustomLeague(world, pick.spec, seed);
    LE().applyPreview(world, pick.leagueId, pick.spec);
    return world;
  }

  function renderMainMenu(root) {
    root.innerHTML = `
      <div id="menu-root" class="menu-home">
        <div class="menu-hero">
          <div class="hero-crest">🏃</div>
          <div class="hero-badge">Collegiate Cross Country</div>
          <h1 class="hero-wordmark"><span class="wm-top">XC</span><span class="wm-main">Dynasty</span></h1>
          <div class="hero-rule"></div>
          <p class="hero-tagline">Recruit. Train. Race. Build the greatest program in collegiate history.</p>
          <div class="menu-buttons">
            <button class="btn primary" id="btn-new">New Dynasty</button>
            <button class="btn primary" id="btn-new-athlete" title="Start as a high-school runner and build a career into coaching">🏃 New Athlete Career</button>
            <button class="btn" id="btn-load">Load Dynasty</button>
          </div>
          <div class="hero-footer">XC Dynasty · v${window.XCD.VERSION}</div>
        </div>
      </div>`;

    root.querySelector('#btn-new').addEventListener('click', () => renderNewGame(root));
    root.querySelector('#btn-new-athlete').addEventListener('click', () => renderNewAthlete(root));
    root.querySelector('#btn-load').addEventListener('click', () => renderLoadMenu(root));
    if (UI.isMobile()) addContinueCard(root);
  }

  // iPhone title screen: a Continue card for the dynasty saved most recently
  // (the same load as Load Dynasty, one tap from the title).
  async function addContinueCard(root) {
    let slots = [];
    try { slots = await window.XCD.engine.SaveManager.listSlots(); } catch (err) { return; }
    const hero = root.querySelector('.menu-home .menu-hero');
    if (!hero || !slots.length) return;
    const s = slots.slice().sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt))[0];
    const card = document.createElement('button');
    card.className = 'menu-continue';
    card.id = 'btn-continue';
    card.innerHTML = `<span class="mc-text"><span class="mc-k">Continue</span>
      <span class="mc-name">${Utils.escapeHtml(s.dynastyName)}${s.schoolName ? ` · ${Utils.escapeHtml(s.schoolName)}` : ''}</span>
      <span class="mc-sub">Week ${s.week}, ${s.year}${s.isAuto ? ' · autosaved' : ''}</span></span>
      ${UI.lineIcon ? UI.lineIcon('chev', 20) : '›'}`;
    const foot = hero.querySelector('.hero-footer');
    hero.insertBefore(card, foot);
    card.addEventListener('click', () => loadDynasty(s.dynastyId));
  }

  async function loadDynasty(id) {
    try {
      const game = await window.XCD.engine.SaveManager.load(id);
      if (!game) { UI.toast('That dynasty could not be loaded.', 'error'); return; }
      UI.state.game = game;
      UI.state.currentScreen = 'dashboard';
      UI.renderShell();
      UI.toast('Dynasty loaded.', 'success');
    } catch (err) {
      UI.toast('Load failed: ' + err.message, 'error');
    }
  }

  /*
   * New dynasty flow — no dynasty begins until a coach has been created:
   *   Step 1: Coach Creation (name, portrait, archetype)
   *   Step 2: Choose your school
   */
  function renderNewGame(root) {
    // Generate a preview world so the school list shows real prestige values.
    const seed = (Math.random() * 0xFFFFFFFF) >>> 0;
    // The preview world wears the chosen league, so the school picker and the
    // started game match (the league can still change on the school step).
    renderCoachCreation(root, seed, previewWorld(seed));
  }

  /*
   * Athlete Career (Phase 1): create a runner, then the dynasty starts with
   * their senior fall. The world is generated first (as for a coach) so the
   * custom league, if any, applies.
   */
  function renderNewAthlete(root, prev = {}) {
    const seed = (Math.random() * 0xFFFFFFFF) >>> 0;
    // The league is picked on the wizard's Review step; the world is built
    // for it when the career starts.
    const mountLeague = (el) => UI.leagueChooser(el, leagueChoice, () => {});
    UI.athleteWizard(root, { initial: prev, mountLeague }, async (spec) => {
      const pick = UI.leagueChoiceFor(leagueChoice);
      const world = previewWorld(seed);
      const game = window.XCD.engine.GameState.newGame({
        athleteSpec: spec,
        dynastyName: spec.dynName || `The ${spec.last} Story`,
        seed,
        world,
        customLeague: pick.spec,
        leagueId: pick.leagueId
      });
      // The Athlete Career walkthrough is offered on the first screen.
      game.athleteTutorial = { pending: true };
      UI.state.game = game;
      UI.state.currentScreen = 'athlete';
      try { await window.XCD.engine.SaveManager.autoSave(game); } catch (err) { /* best-effort */ }
      UI.renderShell();
      UI.toast(`Your senior fall begins, ${spec.first}. The recruiters are watching.`, 'success', 3200);
    }, () => renderMainMenu(root));
  }

  // Coach creation is the guided multi-step wizard (Update 6, Section 2).
  function renderCoachCreation(root, seed, world, prev = {}) {
    UI.coachWizard(root, { mode: 'new', world, initial: prev },
      (spec) => renderSchoolSelect(root, seed, world, spec),
      () => renderMainMenu(root));
  }

  function renderSchoolSelect(root, seed, world, coach) {
    const D = window.XCD.data;
    let schools = Object.values(world.schools)
      .sort((a, b) => a.name.localeCompare(b.name));

    let selectedId = null;
    let divFilter = 'DI'; // most players start in the division they know

    const DIV_TABS = ['DI', 'DII', 'DIII']
      .filter((k) => D.divisionFor(k).active)
      .map((k) => [k, D.divisionFor(k).label]);

    root.innerHTML = `
      <div id="menu-root">
        <div class="menu-panel" style="width:min(640px,94vw);">
          <h1 style="font-size:22px;">Choose Your <span>School</span></h1>
          <p class="tagline">Step 2 of 2 — ${coach.startRole === 'Assistant' ? 'Assistant' : 'Head'} Coach ${Utils.escapeHtml(coach.first)} ${Utils.escapeHtml(coach.last)} (${Utils.escapeHtml(coach.archetype)}). ${coach.startRole === 'Assistant' ? 'Pick the program whose staff you will join as recruiting coordinator.' : 'Coach in any of the three divisions — smaller programs mean a harder, longer climb.'}</p>
          <div id="league-box"></div>
          <div class="pill-tabs" id="div-tabs" style="margin-bottom:10px;">
            ${DIV_TABS.map(([k, label]) => `<button data-div="${k}" class="${divFilter === k ? 'active' : ''}">${label}</button>`).join('')}
          </div>
          <div class="field">
            <label>Search Schools</label>
            <input id="school-search" placeholder="Search by name, conference, or state...">
          </div>
          <div class="school-pick-list" id="school-list"></div>
          <div style="display:flex; gap:10px; margin-top:18px;">
            <button class="btn" id="btn-back">← Coach</button>
            <button class="btn primary" id="btn-start" style="flex:1;" disabled>Start Dynasty</button>
          </div>
        </div>
      </div>`;

    const listEl = root.querySelector('#school-list');
    const startBtn = root.querySelector('#btn-start');

    function drawList(query = '') {
      const q = query.toLowerCase();
      const filtered = schools.filter((s) =>
        (s.division || 'DI') === divFilter &&
        (!q || s.name.toLowerCase().includes(q) || s.conference.toLowerCase().includes(q) || s.state.toLowerCase().includes(q)));
      listEl.innerHTML = filtered.slice(0, 400).map((s) => `
        <div class="school-pick ${s.id === selectedId ? 'selected' : ''}" data-id="${s.id}">
          <div>
            <div class="name">${Utils.escapeHtml(s.name)}</div>
            <div class="meta">${Utils.escapeHtml(s.conference)} • ${s.state}</div>
          </div>
          <div style="text-align:right;">
            ${UI.ratingBadge(s.prestige)}
            <div class="meta">Prestige</div>
          </div>
        </div>`).join('') || '<div style="padding:14px;color:var(--text-dim);">No schools match.</div>';

      listEl.querySelectorAll('.school-pick').forEach((el) => {
        el.addEventListener('click', () => {
          selectedId = el.dataset.id;
          startBtn.disabled = false;
          listEl.querySelectorAll('.school-pick').forEach((n) => n.classList.toggle('selected', n.dataset.id === selectedId));
        });
      });
    }
    drawList();

    // League box: picking a saved league, Standard, or loading a link rebuilds
    // the preview world (same seed) so the list shows that league's schools.
    UI.leagueChooser(root.querySelector('#league-box'), leagueChoice, () => {
      world = previewWorld(seed);
      schools = Object.values(world.schools).sort((a, b) => a.name.localeCompare(b.name));
      selectedId = null;
      startBtn.disabled = true;
      root.querySelectorAll('[data-div]').forEach((n) => { n.textContent = D.divisionFor(n.dataset.div).label; });
      drawList(root.querySelector('#school-search').value);
    });

    root.querySelectorAll('[data-div]').forEach((btn) => {
      btn.addEventListener('click', () => {
        divFilter = btn.dataset.div;
        root.querySelectorAll('[data-div]').forEach((n) => n.classList.toggle('active', n.dataset.div === divFilter));
        drawList(root.querySelector('#school-search').value);
      });
    });
    root.querySelector('#school-search').addEventListener('input', (e) => drawList(e.target.value));
    root.querySelector('#btn-back').addEventListener('click', () => renderCoachCreation(root, seed, world, coach));

    startBtn.addEventListener('click', async () => {
      const dynName = coach.dynName || `The ${coach.last} Era`;
      const pick = UI.leagueChoiceFor(leagueChoice);
      const game = window.XCD.engine.GameState.newGame({
        schoolId: selectedId,
        dynastyName: dynName,
        coachFirstName: coach.first,
        coachLastName: coach.last,
        archetype: coach.archetype,
        portrait: coach.portrait,
        gender: coach.gender,
        appearance: coach.appearance,
        trainingPhilosophy: coach.trainingPhilosophy,
        racePhilosophy: coach.racePhilosophy,
        startRole: coach.startRole,
        age: coach.age,
        hometown: coach.hometown,
        almaMater: coach.almaMater,
        seed,
        world, // reuse the previewed world so selected ids stay valid
        customLeague: pick.spec, // a league link stays with this dynasty
        leagueId: pick.leagueId
      });
      UI.state.game = game;
      UI.state.currentScreen = 'dashboard';
      try {
        await window.XCD.engine.SaveManager.autoSave(game);
      } catch (err) { /* autosave best-effort at creation */ }
      UI.renderShell();
      UI.toast(`Welcome to ${game.getPlayerSchool().name}, Coach ${coach.last}!`, 'success');
    });
  }

  async function renderLoadMenu(root) {
    let slots = [];
    try {
      slots = await window.XCD.engine.SaveManager.listSlots();
    } catch (err) {
      UI.toast('Could not read saves: ' + err.message, 'error');
    }

    root.innerHTML = `
      <div id="menu-root">
        <div class="menu-panel" style="width:min(620px,94vw);">
          <h1 style="font-size:22px;">Load <span>Dynasty</span></h1>
          <p class="tagline">${slots.length ? 'Each dynasty is saved independently. Select one to continue.' : 'No saved dynasties found yet.'}</p>
          <div class="menu-buttons" id="slot-list">
            ${slots.map((s) => `
              <div style="display:flex; gap:8px; align-items:stretch;">
                <button class="btn" data-load="${s.dynastyId}" style="flex:1; text-align:left; display:block; padding:10px 14px;">
                  <div style="display:flex; justify-content:space-between; gap:8px;">
                    <span style="font-weight:600;">${Utils.escapeHtml(s.dynastyName)}</span>
                    ${s.teamWins != null ? `<span style="color:var(--text-dim); font-size:12px;">${s.teamWins} team win${s.teamWins === 1 ? '' : 's'}</span>` : ''}
                  </div>
                  <div style="color:var(--text-dim); font-size:12px; margin-top:2px;">
                    ${Utils.escapeHtml(s.schoolName)} · ${Utils.escapeHtml(s.coachName)} · Wk ${s.week}, ${s.year}
                  </div>
                  <div style="color:var(--text-faint); font-size:11px; margin-top:1px;">
                    Last saved ${new Date(s.savedAt).toLocaleString()}${s.isAuto ? ' (auto)' : ''}
                  </div>
                </button>
                <div style="display:flex; flex-direction:column; gap:4px;">
                  <button class="btn" data-rename="${s.dynastyId}" title="Rename dynasty" style="padding:4px 8px;">✎</button>
                  <button class="btn danger" data-del="${s.dynastyId}" title="Delete dynasty" style="padding:4px 8px;">✕</button>
                </div>
              </div>`).join('')}
          </div>
          <div style="margin-top:18px;">
            <button class="btn" id="btn-back">← Back</button>
          </div>
        </div>
      </div>`;

    root.querySelector('#btn-back').addEventListener('click', () => renderMainMenu(root));

    root.querySelectorAll('[data-load]').forEach((btn) => {
      btn.addEventListener('click', () => loadDynasty(btn.dataset.load));
    });

    root.querySelectorAll('[data-rename]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const dynId = btn.dataset.rename;
        const current = slots.find((s) => s.dynastyId === dynId);
        const name = window.prompt('Rename dynasty:', (current && current.dynastyName) || '');
        if (name === null) return;
        try {
          await window.XCD.engine.SaveManager.renameDynasty(dynId, name);
          UI.toast('Dynasty renamed.', 'success');
        } catch (err) {
          UI.toast('Rename failed: ' + err.message, 'error');
        }
        renderLoadMenu(root);
      });
    });

    root.querySelectorAll('[data-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const dynId = btn.dataset.del;
        const current = slots.find((s) => s.dynastyId === dynId);
        const label = (current && current.dynastyName) || 'this dynasty';
        if (!window.confirm(`Delete “${label}”? This cannot be undone.`)) return;
        try {
          await window.XCD.engine.SaveManager.deleteDynasty(dynId);
          UI.toast('Dynasty deleted.');
        } catch (err) {
          UI.toast('Delete failed: ' + err.message, 'error');
        }
        renderLoadMenu(root);
      });
    });
  }

  UI.screens.menu = { render: renderMainMenu };
})();
