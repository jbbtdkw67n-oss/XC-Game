/*
 * Settings screen (Code Review Oct 2026 §4) — rendered straight from
 * Settings.SCHEMA: difficulty sliders with one-tap presets, and display
 * preferences (theme + text size).
 *
 * Difficulty sliders are multipliers read by the engine (1.0 = the game as
 * designed): recruitingCompetition (recruiting.js), injuryRate and
 * cpuDevelopment (training.js), hotSeatPatience (awards.js), and
 * prestigeVolatility (prestige.js). Display settings apply instantly via
 * UI.applyDisplaySettings and are mirrored to localStorage so the main menu
 * opens in the last theme used.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const S = () => window.XCD.engine.Settings;
  const PREF_KEY = 'xcd.displayPrefs';

  // What each difficulty slider does, in plain words, at its low and high end.
  const HINTS = {
    recruitingCompetition: { low: 'Rival staffs work fewer recruits', high: 'Rival staffs out-work you on the trail' },
    injuryRate: { low: 'Rare injuries (0 = none at all)', high: 'Bodies break down far more often' },
    hotSeatPatience: { low: 'Fired after 2 hot seasons', high: 'Up to 6 hot seasons of rope' },
    cpuDevelopment: { low: 'Rival athletes develop slower', high: 'Rival athletes develop faster' },
    prestigeVolatility: { low: 'Program prestige barely moves', high: 'Prestige swings hard on results' },
    transferPressure: { low: 'Your unhappy runners mostly stay', high: 'Benched, injured, or unhappy runners on your roster bolt for the portal' }
  };
  const GROUP_TITLES = {
    difficulty: { icon: '🎚', title: 'Difficulty', sub: '1.00× is the game as designed. Changes apply from the next week simmed.' },
    display: { icon: '🎨', title: 'Display', sub: 'How the game looks on this device.' }
  };

  /* ---------------- Display: theme + text size ---------------- */
  const systemQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
  function resolveTheme(theme) {
    if (theme === 'system') return systemQuery && systemQuery.matches ? 'light' : 'dark';
    return theme === 'light' ? 'light' : 'dark';
  }
  function readPrefs() {
    try { return JSON.parse(localStorage.getItem(PREF_KEY) || 'null'); } catch (e) { return null; }
  }
  function writePrefs(p) {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(p)); } catch (e) { /* private mode: per-session only */ }
  }

  // Apply a dynasty's display settings (or the last-used ones on the menu).
  UI.applyDisplaySettings = function (game) {
    let theme = 'dark';
    let scale = 1;
    if (game && S()) {
      theme = S().get(game, 'theme');
      scale = S().get(game, 'textScale');
      writePrefs({ theme, textScale: scale });
    } else {
      const p = readPrefs();
      if (p) { theme = p.theme || 'dark'; scale = Number(p.textScale) || 1; }
    }
    const root = document.documentElement;
    const resolved = resolveTheme(theme);
    root.dataset.theme = resolved;
    root.style.setProperty('--ui-zoom', String(scale));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'light' ? '#f4f6fa' : '#0e1116');
  };
  if (systemQuery) {
    const flip = () => { if (S()) UI.applyDisplaySettings(UI.state.game); };
    if (systemQuery.addEventListener) systemQuery.addEventListener('change', flip);
    else if (systemQuery.addListener) systemQuery.addListener(flip);
  }
  // Before any dynasty loads, use the last-used look.
  UI.applyDisplaySettings(null);

  /* ---------------- Rendering ---------------- */
  function fmt(spec, v) {
    if (spec.key === 'textScale') return `${Math.round(v * 100)}%`;
    if (spec.key === 'hotSeatPatience') return `${v.toFixed(2)}× · ${Math.min(6, Math.max(2, Math.round(3 * v)))} seasons`;
    return `${v.toFixed(2)}×`;
  }
  function tone(spec, v) {
    if (spec.group !== 'difficulty' || v === spec.def) return '';
    // Is this setting making the game harder or easier for the player?
    const harder = spec.key === 'hotSeatPatience' ? v < spec.def : v > spec.def;
    return harder ? 'harder' : 'easier';
  }

  function sliderHtml(game, spec) {
    const v = S().get(game, spec.key);
    const pct = ((v - spec.min) / (spec.max - spec.min)) * 100;
    const defPct = ((spec.def - spec.min) / (spec.max - spec.min)) * 100;
    const h = HINTS[spec.key];
    return `<div class="set-row">
      <div class="set-row-head">
        <label for="set-${spec.key}">${Utils.escapeHtml(spec.label)}</label>
        <span class="set-value ${tone(spec, v)}" data-set-value="${spec.key}">${fmt(spec, v)}</span>
      </div>
      <div class="set-slider-wrap">
        <input type="range" class="set-slider" id="set-${spec.key}" data-set-key="${spec.key}"
          min="${spec.min}" max="${spec.max}" step="${spec.step}" value="${v}" style="--fill:${pct}%">
        <span class="set-default-tick" style="left:${defPct}%" title="Default"></span>
      </div>
      ${h ? `<div class="set-hints"><span>${h.low}</span><span>${h.high}</span></div>` : ''}
    </div>`;
  }

  /* ---------------- Phone (the approved Settings mockup) ----------------
   * League (the League Editor, on top so it's easy to find), then
   * Difficulty (four presets), Fine-tune (each difficulty slider as a
   * percentage) and Display (theme and text size). */
  const PHONE_LABELS = {
    recruitingCompetition: 'CPU recruiting', injuryRate: 'Injury frequency', hotSeatPatience: 'Hot seat patience',
    cpuDevelopment: 'CPU athlete development', prestigeVolatility: 'Prestige volatility', transferPressure: 'Roster transfer pressure'
  };
  const TEXT_SIZES = [['Small', 0.9], ['Default', 1], ['Large', 1.15]];
  function renderPhone(container, game) {
    const schema = S().SCHEMA;
    const preset = S().currentPreset(game);
    const theme = S().get(game, 'theme');
    const scale = S().get(game, 'textScale');
    const pct = (v) => `${Math.round(v * 100)}%`;
    const fill = (spec, v) => ((v - spec.min) / (spec.max - spec.min)) * 100;
    container.innerHTML = `
      <div class="screen-header">${UI.screenTitle('Settings')}</div>
      ${leagueCardHtml(game)}
      <section class="card ms-card">
        <h2>Difficulty</h2>
        <div class="ms-presets">${Object.entries(S().PRESETS).map(([k, p]) => `<button class="ms-preset${preset === k ? ' active' : ''}" data-preset="${k}" aria-pressed="${preset === k}" title="${Utils.escapeHtml(p.desc)}">${p.label}</button>`).join('')}</div>
        <div class="ms-hint">${preset ? Utils.escapeHtml(S().PRESETS[preset].desc) : 'Custom: you have fine-tuned the sliders below.'}</div>
      </section>
      <section class="card ms-card">
        <h2>Fine-tune</h2>
        ${schema.filter((sp) => sp.group === 'difficulty').map((sp) => {
          const v = S().get(game, sp.key);
          return `<div class="ms-slider">
            <div class="ms-slider-head"><label for="set-${sp.key}">${PHONE_LABELS[sp.key] || Utils.escapeHtml(sp.label)}</label><span data-set-value="${sp.key}">${pct(v)}</span></div>
            <input type="range" class="ms-range" id="set-${sp.key}" data-set-key="${sp.key}" min="${sp.min}" max="${sp.max}" step="${sp.step}" value="${v}" style="--fill:${fill(sp, v)}%">
          </div>`;
        }).join('')}
      </section>
      <section class="card ms-card">
        <h2>Display</h2>
        <div class="ms-label">Theme</div>
        <div class="ms-seg" role="group">${[['dark', 'Dark'], ['light', 'Light'], ['system', 'System']].map(([k, l]) => `<button data-theme-choice="${k}" class="${theme === k ? 'active' : ''}" aria-pressed="${theme === k}">${l}</button>`).join('')}</div>
        <div class="ms-label">Text size</div>
        <div class="ms-seg" role="group">${TEXT_SIZES.map(([l, v]) => `<button data-text-size="${v}" class="${Math.abs(scale - v) < 0.001 ? 'active' : ''}" aria-pressed="${Math.abs(scale - v) < 0.001}">${l}</button>`).join('')}</div>
      </section>`;
    wireLeagueCard(container);

    container.querySelectorAll('[data-set-key]').forEach((input) => {
      const key = input.dataset.setKey;
      const spec = schema.find((x) => x.key === key);
      input.addEventListener('input', () => {
        const v = Number(input.value);
        input.style.setProperty('--fill', `${fill(spec, v)}%`);
        const out = container.querySelector(`[data-set-value="${key}"]`);
        if (out) out.textContent = pct(v);
      });
      input.addEventListener('change', () => {
        S().set(game, key, Number(input.value));
        save(game);
        renderPhone(container, game);
      });
    });
    container.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
      S().applyPreset(game, b.dataset.preset);
      UI.toast(`Difficulty set to ${S().PRESETS[b.dataset.preset].label}.`, 'success', 1800);
      save(game);
      renderPhone(container, game);
    }));
    container.querySelectorAll('[data-theme-choice]').forEach((b) => b.addEventListener('click', () => {
      S().set(game, 'theme', b.dataset.themeChoice);
      UI.applyDisplaySettings(game);
      save(game);
      UI.renderShell();
    }));
    container.querySelectorAll('[data-text-size]').forEach((b) => b.addEventListener('click', () => {
      S().set(game, 'textScale', Number(b.dataset.textSize));
      UI.applyDisplaySettings(game);
      save(game);
      renderPhone(container, game);
    }));
  }

  function render(container) {
    const game = UI.state.game;
    S().ensure(game);
    if (UI.isMobile()) { renderPhone(container, game); return; }
    const schema = S().SCHEMA;
    const preset = S().currentPreset(game);
    const theme = S().get(game, 'theme');

    const difficulty = schema.filter((s) => s.group === 'difficulty');
    container.innerHTML = `
      <div class="screen-header">
        ${UI.screenTitle('Settings', 'Difficulty and display for this dynasty')}
        <div class="actions">
          <span class="phase-pill">${S().isDefault(game) ? 'All defaults' : preset ? `Difficulty: ${S().PRESETS[preset].label}` : 'Custom difficulty'}</span>
          <button class="btn" id="set-reset" ${S().isDefault(game) ? 'disabled' : ''}>↺ Reset all</button>
        </div>
      </div>
      <div class="set-grid">
        <div class="card set-card">
          ${groupHead('difficulty')}
          <div class="preset-row">
            ${Object.entries(S().PRESETS).map(([k, p]) => `<button class="preset ${preset === k ? 'active' : ''}" data-preset="${k}" title="${Utils.escapeHtml(p.desc)}">
              <span class="preset-icon">${p.icon}</span><span class="preset-label">${p.label}</span><span class="preset-desc">${Utils.escapeHtml(p.desc)}</span></button>`).join('')}
          </div>
          ${difficulty.map((s) => sliderHtml(game, s)).join('')}
        </div>
        <div class="set-side">
          ${leagueCardHtml(game)}
          <div class="card set-card">
            ${groupHead('display')}
            <div class="set-row">
              <div class="set-row-head"><label>Theme</label></div>
              <div class="theme-choices">
                ${[['dark', '🌙', 'Dark'], ['light', '☀️', 'Light'], ['system', '🖥', 'System']].map(([k, i, l]) => `
                  <button class="theme-choice ${theme === k ? 'active' : ''}" data-theme-choice="${k}">
                    <span class="theme-swatch ${k}"></span><span>${i} ${l}</span></button>`).join('')}
              </div>
            </div>
            ${sliderHtml(game, schema.find((s) => s.key === 'textScale'))}
            <div class="set-preview">Preview — <strong>Week ${game.week}</strong> · the quick brown fox runs 4:32 per mile.</div>
          </div>
        </div>
      </div>`;
    wireLeagueCard(container);

    // Live slider feedback; commit on release.
    container.querySelectorAll('[data-set-key]').forEach((input) => {
      const key = input.dataset.setKey;
      const spec = schema.find((s) => s.key === key);
      input.addEventListener('input', () => {
        const v = Number(input.value);
        input.style.setProperty('--fill', `${((v - spec.min) / (spec.max - spec.min)) * 100}%`);
        const out = container.querySelector(`[data-set-value="${key}"]`);
        if (out) { out.textContent = fmt(spec, v); out.className = `set-value ${tone(spec, v)}`; }
        if (key === 'textScale') { S().set(game, key, v); UI.applyDisplaySettings(game); }
      });
      input.addEventListener('change', () => {
        S().set(game, key, Number(input.value));
        UI.applyDisplaySettings(game);
        save(game);
        render(container);
      });
    });
    container.querySelectorAll('[data-preset]').forEach((b) => {
      b.addEventListener('click', () => {
        S().applyPreset(game, b.dataset.preset);
        UI.toast(`Difficulty set to ${S().PRESETS[b.dataset.preset].label}.`, 'success', 1800);
        save(game);
        render(container);
      });
    });
    container.querySelectorAll('[data-theme-choice]').forEach((b) => {
      b.addEventListener('click', () => {
        S().set(game, 'theme', b.dataset.themeChoice);
        UI.applyDisplaySettings(game);
        save(game);
        render(container);
      });
    });
    container.querySelector('#set-reset').addEventListener('click', () => {
      S().reset(game);
      UI.applyDisplaySettings(game);
      UI.toast('Every setting is back to its default.', 'success', 1800);
      save(game);
      render(container);
    });
  }

  function groupHead(group) {
    const g = GROUP_TITLES[group];
    return `<div class="set-group-head"><span class="set-group-icon">${g.icon}</span><div><h2>${g.title}</h2><div class="set-group-sub">${g.sub}</div></div></div>`;
  }

  /* ---------------- League (League Editor entry) ---------------- */
  // The League Editor's saved leagues apply across dynasties; this card opens
  // the editor and says what this dynasty uses (and its link, if it has one).
  function leagueCardHtml(game) {
    const LE = window.XCD.engine.LeagueEdits;
    const id = LE.leagueIdFor(game);
    const league = id === LE.STANDARD ? null : LE.get(id);
    const spec = game.customLeague;
    const linkLine = spec
      ? `${Utils.escapeHtml(spec.name || 'League link')} · loaded when this dynasty started`
      : 'None · chosen when a New Dynasty starts';
    return `<section class="card ms-card le-card set-card" id="set-league">
      <h2>League</h2>
      <button type="button" class="le-nav" id="set-league-editor">
        <span class="le-ic">🏛</span>
        <span class="le-txt"><span class="le-name">League Editor</span>
        <span class="le-sub">${league ? `${Utils.escapeHtml(league.name)} · ${Utils.escapeHtml(LE.summary(league.edits))}` : 'This dynasty uses the standard names'}</span></span>
        <span class="le-chev">›</span>
      </button>
      <div class="ms-hint">Names, colors and awards you set there are saved on this device and apply to every dynasty that uses that league, this one included.</div>
      <div class="le-nav static">
        <span class="le-ic">🔗</span>
        <span class="le-txt"><span class="le-name">This dynasty's league link</span><span class="le-sub">${linkLine}</span></span>
      </div>
    </section>`;
  }
  function wireLeagueCard(container) {
    const b = container.querySelector('#set-league-editor');
    if (b) b.addEventListener('click', () => UI.navigate('leagueEditor'));
  }

  async function save(game) {
    try { await window.XCD.engine.SaveManager.autoSave(game); } catch (e) { /* the next advance saves */ }
  }

  UI.screens.settings = { render };
})();
