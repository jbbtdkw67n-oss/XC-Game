/*
 * Athlete Career creator.
 *
 * A short, tap-first flow that builds the player's own runner. No sliders:
 * every choice is a tap.
 *
 *   Quick Start  pick a template (or build your own); it fills Talent,
 *                Style and College, and everything stays editable
 *   1 You        name, gender, hometown, major, and your look
 *   2 Talent     star rating, potential (− / + or a ceiling tier),
 *                development type, generational
 *   3 Style      how you run and who you are (tendencies)
 *   4 College    where you want to go, and your top three priorities
 *   Review       the whole runner, an Edit link per section, and Start
 *
 * A build bar pinned at the top shows the runner as it takes shape: face,
 * stars, starting overall → ceiling, and creation points left (with the
 * No-limits switch). Engine rules live in XCD.engine.AthleteCareer; this
 * file only renders and collects.
 *
 * UI.athleteWizard(root, opts, onComplete, onCancel)
 *   opts.initial  prefilled spec (back-navigation)
 *   opts.step     screen to open on (0 = Quick Start)
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;

  // Screens in order. The numbered steps are the middle four.
  const SCREENS = ['start', 'you', 'talent', 'style', 'college', 'review'];
  const STEP_NAMES = { you: 'You', talent: 'Talent', style: 'Style', college: 'College' };
  const NUMBERED = ['you', 'talent', 'style', 'college'];

  UI.athleteWizard = function (root, opts, onComplete, onCancel) {
    const D = window.XCD.data;
    const AC = D.ATHLETE_CAREER;
    const ENG = window.XCD.engine.AthleteCareer;
    const esc = Utils.escapeHtml;

    const spec = Object.assign(ENG.defaultSpec(), JSON.parse(JSON.stringify((opts && opts.initial) || {})));
    // Ratings are no longer hand-tuned: the build comes from stars and tendencies.
    spec.shifts = { physical: {}, mental: {} };
    if (!Array.isArray(spec.priorities)) spec.priorities = ENG.prioritiesFromPrefs(spec.prefs);
    ENG.applyPriorities(spec);
    let screen = Utils.clamp((opts && opts.step) || 0, 0, SCREENS.length - 1);

    const stateName = (st) => (D.STATE_NAMES || {})[st] || st;
    const stateKeys = (D.US_TOWN_STATES || Object.keys(D.REAL_TOWNS || {})).slice().sort((a, b) =>
      stateName(a).localeCompare(stateName(b)));
    const townsFor = (st) => ((D.REAL_TOWNS || {})[st] || []).slice().sort();
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const allTend = () => AC.RUNNING_TENDENCIES.concat(AC.PERSONALITY_TENDENCIES);
    const tendLabel = (k) => (allTend().find((x) => x.key === k) || {}).label || k;
    const prefDef = (k) => AC.RECRUITING_PREFS.find((p) => p.key === k) || {};
    const face = (size) => UI.avatarSvg(Object.assign({}, spec.appearance, { gender: spec.gender }), { size, outfit: 'jersey' });
    const potMinFor = () => Math.max(AC.POTENTIAL_MIN, ENG.previewRatings(spec).overall + 2);

    const costTag = (pts) => {
      if (!pts) return '<span class="ac-cost free">Free</span>';
      return pts > 0 ? `<span class="ac-cost">${pts} pts</span>` : `<span class="ac-cost refund">+${-pts} pts back</span>`;
    };

    /* ---------------- shared chrome ---------------- */
    function progressHtml() {
      const name = SCREENS[screen];
      const n = NUMBERED.indexOf(name);
      if (n < 0) return '';
      return `
        <div class="acw-progress" aria-label="Step ${n + 1} of ${NUMBERED.length}">
          <div class="acw-progress-text">Step ${n + 1} of ${NUMBERED.length} · <b>${STEP_NAMES[name]}</b></div>
          <div class="acw-progress-bar">${NUMBERED.map((_, i) => `<span class="${i <= n ? 'on' : ''}"></span>`).join('')}</div>
        </div>`;
    }

    // The runner as it takes shape, pinned at the top of every screen after
    // Quick Start.
    function buildBarHtml() {
      const eff = ENG.effective(spec);
      const prev = ENG.previewRatings(spec);
      const c = ENG.cost(spec);
      const over = !spec.sandbox && c.left < 0;
      return `
        <div class="acw-buildbar ${over ? 'over' : ''}" id="ac-budget">
          <div class="acw-bb-face">${face(40)}</div>
          <div class="acw-bb-main">
            <div class="acw-bb-name">${esc(spec.first || 'Your')} ${esc(spec.last || 'Runner')}${spec.generational ? ' ⭐' : ''}</div>
            <div class="acw-bb-line"><span class="acw-stars">${'★'.repeat(eff.stars)}<span class="ac-dim">${'★'.repeat(5 - eff.stars)}</span></span> <span class="acw-bb-ovr">OVR <b>${prev.overall}</b> · Ceiling <b>${eff.potential}</b></span></div>
          </div>
          <div class="acw-bb-pts">
            ${spec.sandbox
              ? '<div class="acw-bb-ptsval"><b>No limits</b></div>'
              : `<div class="acw-bb-ptsval"><b class="${over ? 'neg' : 'pos'}">${c.left}</b> pts left</div>`}
            <label class="ac-sandbox" title="No limits ignores the creation points: build anyone you like.">
              <input type="checkbox" id="ac-sandbox" ${spec.sandbox ? 'checked' : ''}> No limits
            </label>
          </div>
        </div>`;
    }

    function wireSandbox() {
      const box = root.querySelector('#ac-sandbox');
      if (box) box.addEventListener('change', () => { spec.sandbox = box.checked; render(true); });
    }

    // Re-drawing the same screen (a tap inside it) keeps the scroll position
    // and skips the entrance animation; a new screen starts at the top.
    let painted = -1;
    function frame(title, tagline, bodyHtml, { nextLabel = 'Next →', bar = true, backLabel = '← Back' } = {}) {
      const same = painted === screen;
      const old = root.querySelector('#menu-root');
      const keep = same && old ? old.scrollTop : 0;
      painted = screen;
      if (keep) {
        queueMicrotask(() => {
          const el = root.querySelector('#menu-root');
          if (el) el.scrollTop = keep;
        });
      }
      return `
        <div id="menu-root">
          <div class="menu-panel acw-panel" style="width:min(760px,96vw);${same ? ' animation:none;' : ''}">
            ${bar ? buildBarHtml() : ''}
            ${progressHtml()}
            <h1 class="acw-title">${title}</h1>
            <p class="tagline">${tagline}</p>
            ${bodyHtml}
            <div class="acw-nav">
              <button class="btn" id="btn-back">${backLabel}</button>
              ${nextLabel ? `<button class="btn primary" id="btn-next">${nextLabel}</button>` : ''}
            </div>
          </div>
        </div>`;
    }

    function go(to) {
      screen = Utils.clamp(to, 0, SCREENS.length - 1);
      render();
    }

    function wireNav(collect) {
      root.querySelector('#btn-back').addEventListener('click', () => {
        if (collect) collect();
        if (screen === 0) { if (onCancel) onCancel(spec); return; }
        go(screen - 1);
      });
      const next = root.querySelector('#btn-next');
      if (next) next.addEventListener('click', () => {
        if (collect) collect();
        if (SCREENS[screen] === 'review') {
          if (ENG.validate(spec).length) return;
          onComplete(spec);
          return;
        }
        go(screen + 1);
      });
      wireSandbox();
    }

    /* ---------------- Quick Start ---------------- */
    function renderStart() {
      const card = (t) => {
        const probe = ENG.applyTemplate(JSON.parse(JSON.stringify(spec)), t.key);
        const c = ENG.cost(probe);
        const v = t.set;
        return `
            <button type="button" class="acw-template ${spec.template === t.key ? 'selected' : ''}" data-template="${t.key}">
              <span class="acw-t-icon" data-keep-emoji>${t.key === 'underdog' && window.XCD.icons && window.XCD.icons.has('underdog') ? window.XCD.icons.svg('underdog') : t.icon}</span>
              <span class="acw-t-body">
                <span class="acw-t-name">${esc(t.label)}</span>
                <span class="acw-t-desc">${esc(t.desc)}</span>
                <span class="acw-t-chips">
                  <span>${'★'.repeat(v.stars)}</span>
                  <span>Ceiling ${v.potential}</span>
                  <span>${esc(AC.devType(v.devType).label)}</span>
                  ${[...v.running, ...v.personality].map((k) => `<span>${esc(tendLabel(k))}</span>`).join('')}
                  <span class="acw-t-pts">${c.spent} of ${c.budget} pts</span>
                </span>
              </span>
            </button>`;
      };
      root.innerHTML = frame(
        'Create Your <span>Runner</span>',
        'Start as a high-school senior, pick your college, and build a career that leads into coaching. Choose a starting point: you can change anything after.',
        `
        <div class="acw-templates">
          ${(AC.TEMPLATES || []).map(card).join('')}
          <button type="button" class="acw-template acw-custom ${spec.template === 'custom' ? 'selected' : ''}" data-template="custom">
            <span class="acw-t-icon">🛠️</span>
            <span class="acw-t-body">
              <span class="acw-t-name">Build My Own</span>
              <span class="acw-t-desc">Start from a plain 3-star runner and choose everything yourself.</span>
            </span>
          </button>
        </div>`,
        { nextLabel: null, bar: false, backLabel: '← Back' }
      );
      root.querySelectorAll('[data-template]').forEach((b) => b.addEventListener('click', () => {
        const key = b.dataset.template;
        if (key === 'custom') {
          const d = ENG.defaultSpec();
          Object.assign(spec, { stars: d.stars, potential: d.potential, devType: d.devType, generational: false, running: [], personality: [], priorities: [], locationDir: 'any', template: 'custom' });
          ENG.applyPriorities(spec);
        } else {
          ENG.applyTemplate(spec, key);
        }
        go(1);
      }));
      wireNav(null);
    }

    /* ---------------- 1: You ---------------- */
    function renderYou() {
      const AV = UI.AVATAR;
      const app = spec.appearance;
      app.gender = spec.gender;
      if (spec.gender === 'W') app.beard = 0;
      if (app.glasses === undefined) app.glasses = false;
      if (app.expression === undefined) app.expression = 0;
      const male = spec.gender !== 'W';
      const SKIN_NAMES = ['Fair', 'Light', 'Light Tan', 'Tan', 'Medium', 'Medium Brown', 'Brown', 'Deep'];
      const styleNames = AV.HAIR_STYLE_NAMES[male ? 'M' : 'W'];
      const look = (a, size) => UI.avatarSvg(a, { size, outfit: 'jersey' });
      const swatches = (key, colors, names) => `
        <div class="av-swatches" role="radiogroup">
          ${colors.map((c, i) => `<button type="button" class="av-swatch ${app[key] === i ? 'selected' : ''}" data-app="${key}" data-v="${i}" style="background:${c};" title="${names ? names[i] : ''}" aria-label="${names ? names[i] : key + ' ' + (i + 1)}"></button>`).join('')}
        </div>`;
      const thumbs = (key, names) => `
        <div class="av-thumbs" role="radiogroup">
          ${names.map((n, i) => `<button type="button" class="av-thumb ${app[key] === i ? 'selected' : ''}" data-app="${key}" data-v="${i}" aria-label="${n}">
            <span data-thumb="${key}:${i}">${look(Object.assign({}, app, { [key]: i }), 46)}</span><em>${n}</em></button>`).join('')}
        </div>`;
      const group = (label, body) => `<div class="av-group"><div class="av-group-head"><span>${label}</span></div>${body}</div>`;

      root.innerHTML = frame(
        'About <span>You</span>',
        'Who you are and where you\'re from. Where you grew up shapes who recruits you.',
        `
        <div class="grid cols-2">
          <div class="field"><label class="name-label">First Name <button type="button" class="btn" id="rand-name" title="Random name">🎲 Random</button></label><input id="ac-first" value="${esc(spec.first)}" maxlength="20" autocomplete="off"></div>
          <div class="field"><label class="name-label">Last Name</label><input id="ac-last" value="${esc(spec.last)}" maxlength="20" autocomplete="off"></div>
        </div>
        <div class="field">
          <label>Team</label>
          <div class="pill-tabs" id="ac-gender">
            <button type="button" data-g="M" class="${spec.gender !== 'W' ? 'active' : ''}">Men's</button>
            <button type="button" data-g="W" class="${spec.gender === 'W' ? 'active' : ''}">Women's</button>
          </div>
        </div>
        <div class="field ac-town-field">
          <label>Hometown <button type="button" class="btn" id="rand-town" style="padding:1px 8px; font-size:11px;" title="Random hometown">🎲</button></label>
          <div class="ac-town-picked" id="ac-town-picked">${spec.hometownCity ? `📍 <b>${esc(spec.hometownCity)}</b>, ${esc(stateName(spec.hometownState))}` : 'No hometown picked yet'}</div>
          <input id="ac-town-search" type="search" inputmode="search" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search"
            placeholder="Type your town: “Boise”, “Springfield, IL”" aria-label="Search for your hometown" aria-controls="ac-town-results">
          <div class="ac-town-results" id="ac-town-results" role="listbox" aria-label="Matching towns"></div>
          <div class="ac-note">${(D.townCount ? D.townCount() : 0).toLocaleString()} US cities and towns. Nearby programs recruit you hardest.</div>
        </div>
        <div class="field">
          <label>Intended Major</label>
          <select id="ac-major">${AC.MAJORS.map((m) => `<option value="${m.key}" ${m.key === spec.major ? 'selected' : ''}>${esc(m.key)} (${AC.DIFFICULTY_LABELS[m.difficulty].toLowerCase()} workload)</option>`).join('')}</select>
          <div class="ac-note">Harder majors take more study time to keep your GPA up. You need a 2.0 every semester to race.</div>
        </div>

        ${UI.sectionLabel('Your Look')}
        <div class="avatar-builder">
          <div class="av-stage">
            <div id="ac-avatar-preview">${look(app, 132)}</div>
            <button type="button" class="btn" id="rand-avatar" style="margin-top:10px;">🎲 Randomize</button>
          </div>
          <div class="av-options">
            ${group('Skin', swatches('skin', AV.SKIN_TONES, SKIN_NAMES))}
            ${group('Hair Color', swatches('hair', AV.HAIR_COLORS, AV.HAIR_COLOR_NAMES))}
            ${group('Hair Style', thumbs('hairStyle', styleNames))}
            ${group('Expression', thumbs('expression', AV.EXPRESSION_NAMES))}
            ${male ? group('Facial Hair', thumbs('beard', AV.BEARD_NAMES)) : ''}
            ${group('Glasses', `<div class="pill-tabs">
              <button type="button" data-app="glasses" data-v="0" class="${app.glasses ? '' : 'active'}">None</button>
              <button type="button" data-app="glasses" data-v="1" class="${app.glasses ? 'active' : ''}">Glasses</button></div>`)}
          </div>
        </div>`,
        { nextLabel: 'Next: Talent →' }
      );

      const collect = () => {
        spec.first = root.querySelector('#ac-first').value.trim();
        spec.last = root.querySelector('#ac-last').value.trim();
        spec.major = root.querySelector('#ac-major').value;
      };
      ['#ac-first', '#ac-last'].forEach((sel) => root.querySelector(sel).addEventListener('input', () => {
        collect();
        const n = root.querySelector('.acw-bb-name');
        if (n) n.textContent = `${spec.first || 'Your'} ${spec.last || 'Runner'}${spec.generational ? ' ⭐' : ''}`;
      }));
      root.querySelectorAll('#ac-gender [data-g]').forEach((b) => b.addEventListener('click', () => {
        collect();
        spec.gender = b.dataset.g;
        spec.appearance.gender = spec.gender;
        if (spec.gender === 'W') spec.appearance.beard = 0;
        render(true);
      }));
      root.querySelector('#rand-name').addEventListener('click', () => {
        root.querySelector('#ac-first').value = pick(spec.gender === 'W' ? D.FIRST_NAMES_W : D.FIRST_NAMES_M);
        root.querySelector('#ac-last').value = pick(D.LAST_NAMES);
        root.querySelector('#ac-first').dispatchEvent(new Event('input'));
      });
      // Hometown search: type a few letters, tap a match.
      const searchEl = root.querySelector('#ac-town-search');
      const resultsEl = root.querySelector('#ac-town-results');
      const pickTown = (city, st) => {
        spec.hometownCity = city;
        spec.hometownState = st;
        root.querySelector('#ac-town-picked').innerHTML = `📍 <b>${esc(city)}</b>, ${esc(stateName(st))}`;
        searchEl.value = '';
        resultsEl.innerHTML = '';
      };
      const showMatches = () => {
        const q = searchEl.value;
        if (!q.trim()) { resultsEl.innerHTML = ''; return; }
        const hits = D.searchTowns ? D.searchTowns(q, 40) : [];
        resultsEl.innerHTML = hits.length
          ? hits.map((t) => `<button type="button" class="ac-town-hit" role="option" data-town="${esc(t.name)}" data-st="${t.state}"><b>${esc(t.name)}</b><span>${esc(stateName(t.state))} · ${t.state}</span></button>`).join('')
          : '<div class="ac-town-none">No towns match. Try fewer letters, or add the state: “Salem, OR”.</div>';
        resultsEl.querySelectorAll('[data-town]').forEach((b) => b.addEventListener('click', () => pickTown(b.dataset.town, b.dataset.st)));
      };
      searchEl.addEventListener('input', showMatches);
      searchEl.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const first = resultsEl.querySelector('[data-town]');
        if (first) first.click();
      });
      root.querySelector('#rand-town').addEventListener('click', () => {
        const st = pick(stateKeys);
        const list = D.townsFor ? D.townsFor(st).slice(0, 120) : townsFor(st).map((n) => ({ name: n }));
        pickTown(pick(list).name, st);
      });

      // Look: every tap redraws the preview, the thumbnails and the build bar face.
      const sync = () => {
        root.querySelector('#ac-avatar-preview').innerHTML = look(app, 132);
        const bf = root.querySelector('.acw-bb-face');
        if (bf) bf.innerHTML = face(40);
        root.querySelectorAll('[data-thumb]').forEach((el) => {
          const [key, v] = el.dataset.thumb.split(':');
          el.innerHTML = look(Object.assign({}, app, { [key]: Number(v) }), 46);
        });
        root.querySelectorAll('[data-app]').forEach((btn) => {
          const key = btn.dataset.app;
          const on = key === 'glasses' ? (!!app.glasses) === (btn.dataset.v === '1') : app[key] === Number(btn.dataset.v);
          btn.classList.toggle(key === 'glasses' ? 'active' : 'selected', on);
        });
      };
      root.querySelectorAll('[data-app]').forEach((btn) => btn.addEventListener('click', () => {
        const key = btn.dataset.app;
        app[key] = key === 'glasses' ? btn.dataset.v === '1' : Number(btn.dataset.v);
        sync();
      }));
      root.querySelector('#rand-avatar').addEventListener('click', () => {
        app.skin = Math.floor(Math.random() * AV.SKIN_TONES.length);
        app.hair = Math.floor(Math.random() * AV.HAIR_COLORS.length);
        app.hairStyle = Math.floor(Math.random() * AV.HAIR_STYLE_COUNT);
        app.beard = male ? Math.floor(Math.random() * AV.BEARD_STYLE_COUNT) : 0;
        app.glasses = Math.random() < 0.15;
        app.expression = Math.floor(Math.random() * AV.EXPRESSION_NAMES.length);
        sync();
      });
      wireNav(collect);
    }

    /* ---------------- 2: Talent ---------------- */
    function renderTalent() {
      const eff = ENG.effective(spec);
      const potMin = potMinFor();
      if (!spec.generational && spec.potential < potMin) spec.potential = potMin;
      const star = AC.starInfo(eff.stars);
      const tier = AC.potentialTier(eff.potential);
      const G = AC.GENERATIONAL;
      const prev = ENG.previewRatings(spec);
      const lock = spec.generational ? 'disabled' : '';
      // Ceiling tiers to tap (the bottom one is the lowest you can pick).
      const tiers = AC.POTENTIAL_TIERS.filter((t) => t.min > 0).slice().reverse();
      root.innerHTML = frame(
        'Your <span>Talent</span>',
        'How good you are now, and how good you could become.',
        `
        ${UI.sectionLabel('How good are you now?')}
        <div class="acw-stars-row" role="radiogroup" aria-label="Star rating">
          ${AC.STARS.map((s) => `<button type="button" class="acw-star-btn ${eff.stars === s.stars ? 'selected' : ''}" data-stars="${s.stars}" ${lock} aria-label="${s.stars} stars">${s.stars}★</button>`).join('')}
        </div>
        <div class="acw-explain">
          <div class="acw-explain-head"><b>${'★'.repeat(eff.stars)} ${esc(star.label)}</b> ${costTag(star.cost)}</div>
          <div>${esc(star.desc)}</div>
          <div class="ac-dim">Starts around ${star.ovr} overall.</div>
        </div>

        ${UI.sectionLabel('How good could you become?')}
        <div class="acw-pot">
          <button type="button" class="btn acw-pot-step" id="ac-pot-dn" aria-label="Lower potential" ${lock}>−</button>
          <div class="acw-pot-val"><b id="ac-pot-val">${eff.potential}</b><span>ceiling</span></div>
          <button type="button" class="btn acw-pot-step" id="ac-pot-up" aria-label="Raise potential" ${lock}>+</button>
        </div>
        <div class="acw-tiers" role="radiogroup" aria-label="Ceiling tier">
          ${tiers.map((t) => {
            const v = Math.max(t.min, potMin);
            const on = AC.potentialTier(eff.potential).min === t.min;
            return `<button type="button" class="acw-tier ${on ? 'selected' : ''}" data-tier="${t.min}" ${lock || (v > AC.POTENTIAL_MAX ? 'disabled' : '')}>${esc(t.label.replace(' ceiling', ''))}<em>${v}+</em></button>`;
          }).join('')}
        </div>
        <div class="acw-explain" id="ac-pot-explain">
          <div class="acw-explain-head"><b id="ac-pot-tier">${esc(tier.label)}</b> <span id="ac-pot-cost">${costTag(Math.round(AC.potentialCost(eff.potential) * 10) / 10)}</span></div>
          <div id="ac-pot-desc">${esc(tier.desc)}</div>
          <div class="ac-dim">You start around <b>${prev.overall}</b> overall and could reach <b id="ac-pot-reach">${eff.potential}</b>. ${esc(AC.POTENTIAL_NOTE.split('. ').slice(1).join('. '))}</div>
        </div>

        ${UI.sectionLabel('How do you develop?')}
        <div class="acw-dev-grid">
          ${AC.DEV_TYPES.map((d) => `
            <button type="button" class="acw-dev ${eff.devType === d.key ? 'selected' : ''}" data-dev="${d.key}" ${lock}>
              <span class="acw-dev-name">${d.icon} ${esc(d.label)} ${costTag(d.cost)}</span>
              <span class="acw-dev-desc">${esc(d.desc)}</span>
            </button>`).join('')}
        </div>

        <button type="button" class="acw-gen ${spec.generational ? 'selected' : ''}" id="ac-gen">
          <span class="acw-dev-name">⭐ ${esc(G.label)} ${costTag(G.cost)} <span class="ac-toggle">${spec.generational ? 'ON' : 'OFF'}</span></span>
          <span class="acw-dev-desc">${esc(G.desc)} Sets 5★, a 99 ceiling and Phenom. Needs more points than the budget, so turn on No limits.</span>
        </button>`,
        { nextLabel: 'Next: Style →' }
      );

      root.querySelectorAll('[data-stars]').forEach((el) => el.addEventListener('click', () => {
        if (spec.generational) return;
        spec.stars = Number(el.dataset.stars);
        render(true);
      }));
      const setPotential = (v) => {
        if (spec.generational) return;
        spec.potential = Utils.clamp(Math.round(v), potMinFor(), AC.POTENTIAL_MAX);
        render(true);
      };
      root.querySelector('#ac-pot-dn').addEventListener('click', () => setPotential(spec.potential - 1));
      root.querySelector('#ac-pot-up').addEventListener('click', () => setPotential(spec.potential + 1));
      root.querySelectorAll('[data-tier]').forEach((b) => b.addEventListener('click', () => setPotential(Number(b.dataset.tier))));
      root.querySelectorAll('[data-dev]').forEach((el) => el.addEventListener('click', () => {
        if (spec.generational) return;
        spec.devType = el.dataset.dev;
        render(true);
      }));
      root.querySelector('#ac-gen').addEventListener('click', () => {
        spec.generational = !spec.generational;
        render(true);
      });
      wireNav(null);
    }

    /* ---------------- 3: Style ---------------- */
    function renderStyle() {
      const allChosen = new Set([...(spec.running || []), ...(spec.personality || [])]);
      const blockedBy = (t) => (t.conflicts || []).find((c) => allChosen.has(c));
      const card = (t) => {
        const on = allChosen.has(t.key);
        const block = !on && blockedBy(t);
        return `
          <button type="button" class="acw-tend ${on ? 'selected' : ''} ${block ? 'blocked' : ''}" data-tend="${t.key}" aria-pressed="${on}">
            <span class="acw-tend-head"><span>${t.icon} <b>${esc(t.label)}</b></span>${costTag(t.cost)}</span>
            <span class="acw-tend-desc">${esc(t.desc)}</span>
            ${on ? `<span class="acw-tend-fx">${t.effects.map((e) => `• ${esc(e)}`).join('<br>')}</span>` : ''}
            ${block ? `<span class="ac-blocked">Can't combine with ${esc(tendLabel(block))}</span>` : ''}
          </button>`;
      };
      root.innerHTML = frame(
        'Your <span>Style</span>',
        'Tap anything that sounds like you. Strengths cost points; flaws give points back. Tap again to remove.',
        `
        ${UI.sectionLabel('How you run')}
        <div class="acw-tend-grid">${AC.RUNNING_TENDENCIES.map(card).join('')}</div>
        ${UI.sectionLabel('Who you are')}
        <div class="acw-tend-grid">${AC.PERSONALITY_TENDENCIES.map(card).join('')}</div>`,
        { nextLabel: 'Next: College →' }
      );
      root.querySelectorAll('[data-tend]').forEach((el) => el.addEventListener('click', () => {
        const key = el.dataset.tend;
        const running = AC.RUNNING_TENDENCIES.some((x) => x.key === key);
        const list = running ? spec.running : spec.personality;
        const t = (running ? AC.RUNNING_TENDENCIES : AC.PERSONALITY_TENDENCIES).find((x) => x.key === key);
        const i = list.indexOf(key);
        if (i >= 0) list.splice(i, 1);
        else if (!blockedBy(t)) list.push(key);
        render(true);
      }));
      wireNav(null);
    }

    /* ---------------- 4: College ---------------- */
    function renderCollege() {
      const picks = spec.priorities || [];
      const choices = AC.RECRUITING_PREFS.filter((p) => p.key !== 'location');
      const town = spec.hometownCity || 'home';
      const dirs = [
        { key: 'near', icon: '🏡', label: 'Stay close to home', desc: `Schools near ${town} appeal more.` },
        { key: 'far', icon: '✈️', label: 'Somewhere new', desc: 'You want to leave home. Faraway schools appeal more.' },
        { key: 'any', icon: '🤷', label: 'Doesn\'t matter', desc: 'Distance won\'t sway you either way.' }
      ];
      const fit = AC.PRIORITY_FIT || {};
      const divs = ENG.targetDivisions(spec);
      const stars = ENG.effective(spec).stars;
      const divHint = divs.length === 1 && divs[0] === 'DI' && stars <= 2
        ? `⚠️ As a ${stars}★, Division I offers will be rare and mostly preferred walk-on spots. Keep DII and DIII on for a full recruitment.`
        : divs.length === 1 && divs[0] === 'DI' && stars === 3
          ? 'Expect DI interest, but fewer offers than with every division open.'
          : !divs.includes('DI') && stars >= 4
            ? `Every ${divs.join('/')} coach in range will call. You'll be their top target.`
            : '';
      const divNames = divs.map((d) => AC.DIVISION_PITCH[d].label);
      const leanParts = picks.map((k) => fit[k]).filter(Boolean);
      if (spec.locationDir === 'near') leanParts.push(`schools near ${town}`);
      if (spec.locationDir === 'far') leanParts.push('schools far from home');
      const listOf = (xs) => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0]);
      const heard = divs.length === 3 ? 'Every division can recruit you.' : `Only ${listOf(divNames)} programs will recruit you.`;
      const lean = `${heard} ${leanParts.length
        ? `You'll lean toward ${listOf(leanParts)}. Schools that fit recruit you harder, and their pitches speak to what you picked.`
        : 'Pick what matters to you, and schools that fit will recruit you harder. Nothing picked means you\'ll weigh every school evenly.'}`;
      root.innerHTML = frame(
        'Your <span>College</span>',
        'Three quick questions decide who recruits you and which schools you lean toward when the offers come in.',
        `
        ${UI.sectionLabel('Which divisions do you want to hear from?')}
        <div class="acw-dir-grid" role="group" aria-label="Divisions">
          ${AC.DIVISIONS.map((d) => {
            const on = divs.includes(d);
            const P = AC.DIVISION_PITCH[d];
            return `
            <button type="button" class="acw-dir ${on ? 'selected' : ''}" data-div="${d}" aria-pressed="${on}">
              <span class="acw-dir-icon">${on ? '✅' : P.icon}</span><b>${esc(P.label)}</b><span>${esc(P.line)}</span>
            </button>`;
          }).join('')}
        </div>
        <div class="ac-note" id="ac-div-note" style="margin:4px 0 0;">Pick one or more. ${divs.length === 1 ? 'Keep at least one.' : 'You can add or drop a division on the Recruitment screen later.'}</div>
        ${divHint ? `<div class="acw-explain" id="ac-div-hint" style="margin-top:6px;"><div>${esc(divHint)}</div></div>` : ''}

        ${UI.sectionLabel('Where do you want to go to school?')}
        <div class="acw-dir-grid" role="radiogroup">
          ${dirs.map((d) => `
            <button type="button" class="acw-dir ${spec.locationDir === d.key ? 'selected' : ''}" data-loc="${d.key}" aria-pressed="${spec.locationDir === d.key}">
              <span class="acw-dir-icon">${d.icon}</span><b>${esc(d.label)}</b><span>${esc(d.desc)}</span>
            </button>`).join('')}
        </div>

        ${UI.sectionLabel('What matters most?')}
        <div class="ac-note" style="margin:-2px 0 8px;">Tap up to ${AC.PRIORITY_PICKS}, in order of importance. Tap a pick again to remove it.</div>
        <div class="acw-prio-grid">
          ${choices.map((p) => {
            const rank = picks.indexOf(p.key);
            const full = rank < 0 && picks.length >= AC.PRIORITY_PICKS;
            return `
              <button type="button" class="acw-prio ${rank >= 0 ? 'selected' : ''} ${full ? 'dim' : ''}" data-prio="${p.key}" aria-pressed="${rank >= 0}">
                ${rank >= 0 ? `<span class="acw-rank">${rank + 1}</span>` : ''}
                <span class="acw-prio-head">${p.icon} <b>${esc(p.label)}</b></span>
                <span class="acw-prio-desc">${esc(p.desc)}</span>
              </button>`;
          }).join('')}
        </div>
        <div class="acw-explain" id="ac-lean"><div>${esc(lean)}</div></div>`,
        { nextLabel: 'Next: Review →' }
      );
      root.querySelectorAll('[data-div]').forEach((b) => b.addEventListener('click', () => {
        const d = b.dataset.div;
        const cur = ENG.targetDivisions(spec);
        if (cur.includes(d)) {
          if (cur.length === 1) { UI.toast('Keep at least one division.', 'error'); return; }
          spec.targetDivisions = cur.filter((x) => x !== d);
        } else spec.targetDivisions = AC.DIVISIONS.filter((x) => x === d || cur.includes(x));
        render(true);
      }));
      root.querySelectorAll('[data-loc]').forEach((b) => b.addEventListener('click', () => {
        spec.locationDir = b.dataset.loc;
        ENG.applyPriorities(spec);
        render(true);
      }));
      root.querySelectorAll('[data-prio]').forEach((b) => b.addEventListener('click', () => {
        const key = b.dataset.prio;
        const i = spec.priorities.indexOf(key);
        if (i >= 0) spec.priorities.splice(i, 1);
        else if (spec.priorities.length < AC.PRIORITY_PICKS) spec.priorities.push(key);
        else return;
        ENG.applyPriorities(spec);
        render(true);
      }));
      wireNav(null);
    }

    /* ---------------- Review ---------------- */
    function renderReview() {
      const eff = ENG.effective(spec);
      const prev = ENG.previewRatings(spec);
      const c = ENG.cost(spec);
      const errors = ENG.validate(spec);
      const dev = AC.devType(eff.devType);
      const chips = [...spec.running, ...spec.personality].map((k) => allTend().find((t) => t.key === k)).filter(Boolean);
      const major = AC.majorInfo(spec.major);
      const dir = { near: '🏡 Stay close to home', far: '✈️ Somewhere new', any: '🤷 Distance doesn\'t matter' }[spec.locationDir] || '';
      const edit = (to) => `<button type="button" class="btn small acw-edit" data-edit="${SCREENS.indexOf(to)}">Edit</button>`;
      const box = (title, to, body) => `
        <div class="wizard-summary-box">
          <div class="acw-box-head"><span class="wizard-summary-title">${title}</span>${to ? edit(to) : ''}</div>
          ${body}
        </div>`;
      root.innerHTML = frame(
        'Ready to <span>Run</span>',
        'Check your runner. Tap Edit to change anything.',
        `
        ${box('You', 'you', `
          <div class="wizard-preview" style="margin:0; border:none; padding:0; background:none;">
            <div>${face(64)}</div>
            <div>
              <div style="font-weight:700; font-size:17px;">${esc(spec.first)} ${esc(spec.last)} ${spec.generational ? '⭐' : ''}</div>
              <div class="ac-dim">${spec.gender === 'W' ? "Women's" : "Men's"} team · ${esc(spec.hometownCity)}, ${esc(spec.hometownState)}</div>
              <div class="ac-dim">${esc(major.key)} (${AC.DIFFICULTY_LABELS[major.difficulty].toLowerCase()} workload)</div>
            </div>
          </div>`)}
        <div class="grid cols-2" style="margin-top:8px;">
          ${box('Talent', 'talent', `
            <div>${'★'.repeat(eff.stars)} ${esc(AC.starInfo(eff.stars).label)}</div>
            <div>Starts around <b>${prev.overall}</b> overall</div>
            <div>Ceiling <b>${eff.potential}</b> · ${esc(AC.potentialTier(eff.potential).label)}</div>
            <div>${dev.icon} ${esc(dev.label)}</div>
            ${spec.generational ? '<div>⭐ Generational Talent</div>' : ''}`)}
          ${box('College', 'college', `
            <div>🎯 Divisions: ${ENG.targetDivisions(spec).join(' · ')}</div>
            <div>${dir}</div>
            ${(spec.priorities || []).length
              ? spec.priorities.map((k, i) => `<div>${i + 1}. ${prefDef(k).icon || ''} ${esc(prefDef(k).label || k)}</div>`).join('')
              : '<div class="ac-dim">No top priorities: you weigh every school evenly.</div>'}`)}
        </div>
        <div style="margin-top:8px;">
          ${box('Style', 'style', `<div class="chip-row">${chips.length ? chips.map((t) => `<span class="soft-chip">${t.icon} ${esc(t.label)}</span>`).join('') : '<span class="ac-dim">None. A blank slate.</span>'}</div>`)}
        </div>
        <details class="acw-details" style="margin-top:8px;">
          <summary>Starting ratings and points</summary>
          <div class="grid cols-2" style="margin-top:8px;">
            <div class="wizard-summary-box">
              <div class="wizard-summary-title">Physical</div>
              ${AC.PHYSICAL_RATINGS.map((r) => `<div class="acw-kv"><span>${r.label}</span><b>${prev.physical[r.key]}</b></div>`).join('')}
            </div>
            <div class="wizard-summary-box">
              <div class="wizard-summary-title">Mental</div>
              ${AC.MENTAL_RATINGS.map((r) => `<div class="acw-kv"><span>${r.label}</span><b>${prev.mental[r.key]}</b></div>`).join('')}
            </div>
          </div>
          <div class="wizard-summary-box" style="margin-top:8px;">
            <div class="wizard-summary-title">Creation points</div>
            ${c.lines.map((l) => `<div class="acw-kv"><span>${esc(l.label)}</span><b>${l.pts > 0 ? l.pts : l.pts < 0 ? '−' + (-l.pts) : '0'}</b></div>`).join('')}
            <div class="acw-kv" style="border-top:1px solid var(--border); margin-top:4px; padding-top:4px;"><span>${spec.sandbox ? 'No limits' : 'Left of ' + c.budget}</span><b class="${!spec.sandbox && c.left < 0 ? 'neg' : 'pos'}">${spec.sandbox ? c.spent + ' used' : c.left}</b></div>
            <div class="ac-note">Your ratings come from your stars and your style. When the game starts they're fitted to your star level in the real recruiting class, keeping this shape.</div>
          </div>
        </details>
        <div id="acw-league" style="margin-top:10px;"></div>
        <div class="field" style="margin-top:10px;">
          <label>Story Name <span class="ac-dim" style="font-weight:400;">(optional, names your save)</span></label>
          <input id="ac-dyn" value="${esc(spec.dynName)}" placeholder="The ${esc(spec.last || 'Reyes')} Story" maxlength="40">
        </div>
        ${errors.length ? `<div class="ac-errors">${errors.map((e) => `<div>⚠️ ${esc(e)}</div>`).join('')}</div>` : ''}`,
        { nextLabel: '🏁 Start Your Senior Fall' }
      );
      const collect = () => { spec.dynName = root.querySelector('#ac-dyn').value.trim(); };
      // The League box (New Dynasty setup): which league this career uses.
      if (opts && opts.mountLeague) opts.mountLeague(root.querySelector('#acw-league'));
      if (errors.length) root.querySelector('#btn-next').disabled = true;
      root.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => { collect(); go(Number(b.dataset.edit)); }));
      wireNav(collect);
    }

    const renderers = { start: renderStart, you: renderYou, talent: renderTalent, style: renderStyle, college: renderCollege, review: renderReview };
    // `same` re-draws the current screen in place (keeps the scroll position).
    function render(same) {
      if (!same) painted = -1;
      renderers[SCREENS[screen]]();
      if (!same) {
        const scroller = root.querySelector('#menu-root');
        if (scroller) scroller.scrollTop = 0;
        window.scrollTo(0, 0);
      }
    }
    render();
  };
})();
