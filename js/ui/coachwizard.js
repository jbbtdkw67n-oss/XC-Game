/*
 * Coach Creation Wizard (Update 6, Section 2).
 *
 * A guided, multi-step creation flow — used both when starting a brand-new
 * dynasty from the main menu and when a retired coach's successor is created
 * inside a living dynasty (Legacy Dynasty Mode, Section 1).
 *
 *   Step 1  Identity      — name, age, hometown, alma mater, starting position
 *   Step 2  Appearance    — portrait with live preview + randomize
 *   Step 3  Archetype     — the coach's defining strength
 *   Step 4  Training philosophy (strengths & weaknesses shown)
 *   Step 5  Race philosophy
 *   Step 6  Career summary — everything on one confirmation screen
 *
 * UI.coachWizard(root, opts, onComplete, onCancel)
 *   opts.mode     'new' (main menu) | 'succession' (retirement flow)
 *   opts.world    generated world (for alma-mater suggestions)
 *   opts.initial  prefilled spec (back-navigation from school select)
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;

  const STEPS = ['Identity', 'Appearance', 'Archetype', 'Training', 'Racing', 'Summary'];

  UI.coachWizard = function (root, opts, onComplete, onCancel) {
    const D = window.XCD.data;
    const mode = opts.mode || 'new';
    const world = opts.world || null;

    // The working spec — everything the wizard collects.
    const spec = Object.assign({
      first: 'Alex', last: 'Carter', dynName: '',
      age: 34, hometown: '', almaMater: '',
      startRole: 'Head',
      gender: 'M',
      portrait: D.COACH_PORTRAITS[0],
      // The human avatar (Update 12): built slider-by-slider on the
      // Appearance step and worn on every profile for the whole career.
      // `polo` (Update 13) is the coaching polo color the coach wears.
      appearance: { gender: 'M', skin: 2, hair: 5, hairStyle: 2, beard: 0, expression: 0, polo: 1 },
      archetype: null,
      trainingPhilosophy: 'balanced',
      racePhilosophy: 'even'
    }, opts.initial || {});
    if (!spec.appearance || spec.appearance.skin === undefined) {
      spec.appearance = { gender: spec.gender || 'M', skin: 2, hair: 5, hairStyle: 2, beard: 0, expression: 0, polo: 1 };
    }
    if (spec.appearance.polo === undefined) spec.appearance.polo = 1;

    let step = 0;

    const schoolNames = world
      ? Object.values(world.schools).map((s) => s.name)
      : [];
    const stateKeys = Object.keys(D.STATE_NAMES || {});
    const randomHometown = () => {
      const st = stateKeys[Math.floor(Math.random() * stateKeys.length)] || 'OR';
      const towns = (D.REAL_TOWNS && D.REAL_TOWNS[st]) || ['Portland'];
      return `${towns[Math.floor(Math.random() * towns.length)]}, ${st}`;
    };
    const randomAlma = () => schoolNames.length
      ? schoolNames[Math.floor(Math.random() * schoolNames.length)]
      : '';

    function stepDots() {
      return `<div class="wizard-steps">
        ${STEPS.map((s, i) => `
          <span class="wizard-step ${i === step ? 'active' : i < step ? 'done' : ''}">${i < step ? '✓' : i + 1}<em>${s}</em></span>`).join('')}
      </div>`;
    }

    function frame(title, tagline, bodyHtml, { nextLabel = 'Next →', nextDisabled = false } = {}) {
      return `
        <div id="menu-root">
          <div class="menu-panel" style="width:min(680px,94vw);">
            <h1 style="font-size:22px;">${title}</h1>
            <p class="tagline">${tagline}</p>
            ${stepDots()}
            ${bodyHtml}
            <div style="display:flex; gap:10px; margin-top:16px;">
              <button class="btn" id="btn-back">← Back</button>
              <button class="btn primary" id="btn-next" style="flex:1;" ${nextDisabled ? 'disabled' : ''}>${nextLabel}</button>
            </div>
          </div>
        </div>`;
    }

    function wireNav(collect) {
      root.querySelector('#btn-back').addEventListener('click', () => {
        if (collect) collect();
        if (step === 0) { if (onCancel) onCancel(); return; }
        step -= 1;
        render();
      });
      root.querySelector('#btn-next').addEventListener('click', () => {
        if (collect) collect();
        if (step === STEPS.length - 1) { onComplete(spec); return; }
        step += 1;
        render();
      });
    }

    /* ---------------- Step 1: Identity ---------------- */
    function renderIdentity() {
      const succession = mode === 'succession';
      root.innerHTML = frame(
        succession ? 'A New <span>Era</span> Begins' : 'Create Your <span>Coach</span>',
        succession
          ? 'Your predecessor is in the record books. Who picks up the whistle next?'
          : 'Every dynasty starts with a coach. Who are you?',
        `
        <div class="grid cols-2">
          <div class="field"><label class="name-label">First Name <button type="button" class="btn" id="rand-name" title="Randomize first and last name">🎲 Random Name</button></label><input id="coach-first" value="${Utils.escapeHtml(spec.first)}" maxlength="20"></div>
          <div class="field"><label class="name-label">Last Name</label><input id="coach-last" value="${Utils.escapeHtml(spec.last)}" maxlength="20"></div>
        </div>
        ${succession ? '' : `<div class="field"><label>Dynasty Name</label><input id="dyn-name" value="${Utils.escapeHtml(spec.dynName)}" placeholder="e.g. The Carter Era" maxlength="40"></div>`}
        <div class="grid cols-2">
          <div class="field">
            <label>Age <span style="color:var(--text-faint); font-weight:400;">— 26-60. Younger coaches have longer careers; older ones start with a touch more respect.</span></label>
            <input id="coach-age" type="number" min="26" max="60" value="${Utils.clamp(Math.round(spec.age || 34), 26, 60)}">
          </div>
          <div class="field">
            <label>Hometown <button type="button" class="btn" id="rand-town" style="padding:1px 8px; font-size:11px;">🎲</button></label>
            <input id="coach-town" value="${Utils.escapeHtml(spec.hometown)}" placeholder="e.g. Riverdale, OR" maxlength="40">
          </div>
        </div>
        <div class="field">
          <label>Alma Mater <button type="button" class="btn" id="rand-alma" style="padding:1px 8px; font-size:11px;">🎲</button> <span style="color:var(--text-faint); font-weight:400;">— where you ran (or studied)</span></label>
          <input id="coach-alma" value="${Utils.escapeHtml(spec.almaMater)}" placeholder="e.g. Willamette State" maxlength="48">
        </div>
        <div class="field" style="margin-bottom:0;">
          <label>Starting Position</label>
          <div class="archetype-grid" id="role-grid">
            <div class="archetype-card ${spec.startRole === 'Head' ? 'selected' : ''}" data-role="Head">
              <div class="arch-name">🎖 Head Coach</div>
              <div class="arch-desc">Full control: training, scheduling, race strategy, and recruiting (manual or auto).</div>
            </div>
            <div class="archetype-card ${spec.startRole === 'Assistant' ? 'selected' : ''}" data-role="Assistant">
              <div class="arch-name">📋 Assistant Coach</div>
              <div class="arch-desc">Run recruiting only under an established head coach. Build a recruiting reputation to earn head-coach offers.</div>
            </div>
          </div>
        </div>`,
        { nextLabel: 'Next: Appearance →' }
      );

      root.querySelectorAll('[data-role]').forEach((el) => {
        el.addEventListener('click', () => {
          spec.startRole = el.dataset.role;
          root.querySelectorAll('[data-role]').forEach((n) => n.classList.toggle('selected', n.dataset.role === spec.startRole));
        });
      });
      // A random name from the game's own name pools. The pick sets the
      // coach's gender to match (still changeable on the Appearance step).
      root.querySelector('#rand-name').addEventListener('click', () => {
        const D = window.XCD.data;
        const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
        const g = Math.random() < 0.5 ? 'W' : 'M';
        const first = pick(g === 'W' ? D.FIRST_NAMES_W : D.FIRST_NAMES_M);
        const last = pick(D.LAST_NAMES);
        root.querySelector('#coach-first').value = first;
        root.querySelector('#coach-last').value = last;
        spec.gender = g;
        if (spec.appearance) spec.appearance.gender = g;
        const dyn = root.querySelector('#dyn-name');
        if (dyn) dyn.placeholder = `e.g. The ${last} Era`;
      });
      root.querySelector('#rand-town').addEventListener('click', () => {
        root.querySelector('#coach-town').value = randomHometown();
      });
      root.querySelector('#rand-alma').addEventListener('click', () => {
        const v = randomAlma();
        if (v) root.querySelector('#coach-alma').value = v;
      });

      wireNav(() => {
        spec.first = root.querySelector('#coach-first').value.trim() || 'Alex';
        spec.last = root.querySelector('#coach-last').value.trim() || 'Carter';
        const dyn = root.querySelector('#dyn-name');
        if (dyn) spec.dynName = dyn.value.trim();
        spec.age = Utils.clamp(parseInt(root.querySelector('#coach-age').value, 10) || 34, 26, 60);
        spec.hometown = root.querySelector('#coach-town').value.trim();
        spec.almaMater = root.querySelector('#coach-alma').value.trim();
      });
    }

    /* ---------------- Step 2: Appearance ---------------- *
     * A human avatar builder: choose your gender, then pick skin, hair
     * color, hair style, expression, facial hair, glasses and polo color from swatches
     * and face thumbnails, next to a live preview.
     * This face follows the whole career, onto every historical profile.
     */
    function renderAppearance() {
      const AV = UI.AVATAR;
      const app = spec.appearance;
      app.gender = spec.gender;
      if (spec.gender === 'W') app.beard = 0;
      if (app.glasses === undefined) app.glasses = false;
      if (app.expression === undefined) app.expression = 0;
      const male = spec.gender === 'M';

      // Color pickers: a row of swatches. Style pickers: the coach's own face
      // wearing each option, so what you tap is exactly what you get.
      const swatches = (key, colors, names) => `
        <div class="av-swatches" role="radiogroup">
          ${colors.map((c, i) => `<button type="button" class="av-swatch ${app[key] === i ? 'selected' : ''}" data-app="${key}" data-v="${i}"
            style="background:${c};" title="${names ? names[i] : ''}" aria-label="${names ? names[i] : key + ' ' + (i + 1)}"></button>`).join('')}
        </div>`;
      const thumbs = (key, names) => `
        <div class="av-thumbs" role="radiogroup">
          ${names.map((n, i) => `<button type="button" class="av-thumb ${app[key] === i ? 'selected' : ''}" data-app="${key}" data-v="${i}" aria-label="${n}">
            <span data-thumb="${key}:${i}">${UI.avatarSvg(Object.assign({}, app, { [key]: i }), { size: 46, outfit: 'polo' })}</span>
            <em>${n}</em>
          </button>`).join('')}
        </div>`;
      const group = (label, value, body) => `
        <div class="av-group">
          <div class="av-group-head"><span>${label}</span><span class="av-group-val" data-val="${value[0]}">${value[1]}</span></div>
          ${body}
        </div>`;
      const SKIN_NAMES = ['Fair', 'Light', 'Light Tan', 'Tan', 'Medium', 'Medium Brown', 'Brown', 'Deep'];
      const POLO_NAMES = ['Red', 'Blue', 'Green', 'Gold', 'Purple', 'Orange', 'Teal', 'Rose', 'White', 'Lime'];
      const styleNames = AV.HAIR_STYLE_NAMES[spec.gender];

      root.innerHTML = frame(
        'Your <span>Look</span>',
        'Build your coach — this face follows your whole career, onto every historical profile.',
        `
        <div class="avatar-builder">
          <div class="av-stage">
            <div id="coach-avatar-preview">${UI.avatarSvg(app, { size: 148, outfit: 'polo' })}</div>
            <div class="av-name">${Utils.escapeHtml(spec.first)} ${Utils.escapeHtml(spec.last)}</div>
            <div class="av-role">${spec.startRole === 'Assistant' ? 'Assistant Coach' : 'Head Coach'} • Age ${spec.age}${spec.hometown ? ' • ' + Utils.escapeHtml(spec.hometown) : ''}</div>
            <div class="pill-tabs" id="gender-tabs" style="margin-top:10px;">
              <button type="button" data-g="M" class="${male ? 'active' : ''}">Male</button>
              <button type="button" data-g="W" class="${!male ? 'active' : ''}">Female</button>
            </div>
            <button type="button" class="btn" id="rand-avatar" style="margin-top:10px;">🎲 Randomize</button>
          </div>
          <div class="av-options">
            ${group('Skin', ['skin', SKIN_NAMES[app.skin] || ''], swatches('skin', AV.SKIN_TONES, SKIN_NAMES))}
            ${group('Hair Color', ['hair', AV.HAIR_COLOR_NAMES[app.hair] || ''], swatches('hair', AV.HAIR_COLORS, AV.HAIR_COLOR_NAMES))}
            ${group('Hair Style', ['hairStyle', styleNames[app.hairStyle] || ''], thumbs('hairStyle', styleNames))}
            ${group('Expression', ['expression', AV.EXPRESSION_NAMES[app.expression] || ''], thumbs('expression', AV.EXPRESSION_NAMES))}
            ${male ? group('Facial Hair', ['beard', AV.BEARD_NAMES[app.beard] || ''], thumbs('beard', AV.BEARD_NAMES)) : ''}
            ${group('Glasses', ['glasses', app.glasses ? 'On' : 'Off'], `
              <div class="pill-tabs">
                <button type="button" data-app="glasses" data-v="0" class="${app.glasses ? '' : 'active'}">None</button>
                <button type="button" data-app="glasses" data-v="1" class="${app.glasses ? 'active' : ''}">Glasses</button>
              </div>`)}
            ${group('Polo', ['polo', POLO_NAMES[app.polo] || ''], swatches('polo', AV.POLO_COLORS, POLO_NAMES) +
              '<div class="av-note">Worn until you take a job — then you dress in your program\'s colors.</div>')}
          </div>
        </div>`,
        { nextLabel: 'Next: Archetype →' }
      );

      const NAMES = { skin: SKIN_NAMES, hair: AV.HAIR_COLOR_NAMES, hairStyle: styleNames, beard: AV.BEARD_NAMES, expression: AV.EXPRESSION_NAMES, polo: POLO_NAMES };
      // Redraw in place (no re-render, so nothing scrolls or loses focus):
      // the big preview, every style thumbnail (they wear the current skin
      // and hair color), the selected marks, and the value labels.
      const sync = () => {
        root.querySelector('#coach-avatar-preview').innerHTML = UI.avatarSvg(app, { size: 148, outfit: 'polo' });
        root.querySelectorAll('[data-thumb]').forEach((el) => {
          const [key, v] = el.dataset.thumb.split(':');
          el.innerHTML = UI.avatarSvg(Object.assign({}, app, { [key]: Number(v) }), { size: 46, outfit: 'polo' });
        });
        root.querySelectorAll('[data-app]').forEach((btn) => {
          const key = btn.dataset.app;
          const on = key === 'glasses' ? (!!app.glasses) === (btn.dataset.v === '1') : app[key] === Number(btn.dataset.v);
          btn.classList.toggle(key === 'glasses' ? 'active' : 'selected', on);
        });
        root.querySelectorAll('[data-val]').forEach((el) => {
          const key = el.dataset.val;
          el.textContent = key === 'glasses' ? (app.glasses ? 'On' : 'Off') : ((NAMES[key] || [])[app[key]] || '');
        });
      };
      root.querySelectorAll('[data-app]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.dataset.app;
          app[key] = key === 'glasses' ? btn.dataset.v === '1' : Number(btn.dataset.v);
          sync();
        });
      });
      root.querySelectorAll('#gender-tabs [data-g]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (spec.gender === btn.dataset.g) return;
          spec.gender = btn.dataset.g;
          renderAppearance(); // re-render: hair styles and facial hair follow the gender
        });
      });
      root.querySelector('#rand-avatar').addEventListener('click', () => {
        app.skin = Math.floor(Math.random() * AV.SKIN_TONES.length);
        app.hair = Math.floor(Math.random() * AV.HAIR_COLORS.length);
        app.hairStyle = Math.floor(Math.random() * AV.HAIR_STYLE_COUNT);
        app.beard = spec.gender === 'M' ? Math.floor(Math.random() * AV.BEARD_STYLE_COUNT) : 0;
        app.polo = Math.floor(Math.random() * AV.POLO_COLORS.length);
        app.glasses = Math.random() < 0.2;
        app.expression = Math.floor(Math.random() * AV.EXPRESSION_NAMES.length);
        sync();
      });

      wireNav(() => { app.gender = spec.gender; });
    }

    /* ---------------- Step 3: Archetype ---------------- */
    function renderArchetype() {
      root.innerHTML = frame(
        'Coaching <span>Archetype</span>',
        'Your defining strength. It sets your standout rating and shapes how the world sees you.',
        `
        <div class="field" style="margin-bottom:0;">
          <div class="archetype-grid">
            ${D.COACH_ARCHETYPES.map((a) => `
              <div class="archetype-card ${spec.archetype === a.key ? 'selected' : ''}" data-arch="${a.key}">
                <div class="arch-name">${a.icon} ${a.key}</div>
                <div class="arch-desc">${a.desc}</div>
              </div>`).join('')}
          </div>
        </div>`,
        { nextLabel: 'Next: Training Philosophy →', nextDisabled: !spec.archetype }
      );

      root.querySelectorAll('[data-arch]').forEach((el) => {
        el.addEventListener('click', () => {
          spec.archetype = el.dataset.arch;
          root.querySelectorAll('[data-arch]').forEach((n) => n.classList.toggle('selected', n.dataset.arch === spec.archetype));
          root.querySelector('#btn-next').disabled = false;
        });
      });

      wireNav(null);
    }

    /* ---------------- Step 4: Training philosophy ---------------- */
    function renderTraining() {
      root.innerHTML = frame(
        'Training <span>Philosophy</span>',
        'Its effectiveness scales with your Training rating, and you can switch it later from My Program. Every philosophy trades something away.',
        `
        <div class="field" style="margin-bottom:0;">
          <div class="archetype-grid" id="tp-grid">
            ${D.TRAINING_PHILOSOPHIES.map((tp) => `
              <div class="archetype-card ${spec.trainingPhilosophy === tp.key ? 'selected' : ''}" data-tp="${tp.key}">
                <div class="arch-name"><span data-keep-emoji>${tp.icon}</span> ${tp.label}</div>
                <div class="arch-desc">${tp.desc}</div>
                ${UI.philosophyTradeoffs(tp, { compact: true })}
              </div>`).join('')}
          </div>
        </div>`,
        { nextLabel: 'Next: Race Philosophy →' }
      );

      root.querySelectorAll('[data-tp]').forEach((el) => {
        el.addEventListener('click', () => {
          spec.trainingPhilosophy = el.dataset.tp;
          root.querySelectorAll('[data-tp]').forEach((n) => n.classList.toggle('selected', n.dataset.tp === spec.trainingPhilosophy));
        });
      });

      wireNav(null);
    }

    /* ---------------- Step 5: Race philosophy ---------------- */
    function renderRacing() {
      root.innerHTML = frame(
        'Race <span>Philosophy</span>',
        'How your teams run when the gun goes off. You can switch it later from My Program.',
        `
        <div class="field" style="margin-bottom:0;">
          <div class="archetype-grid" id="rp-grid">
            ${D.RACE_PHILOSOPHIES.map((rp) => `
              <div class="archetype-card ${spec.racePhilosophy === rp.key ? 'selected' : ''}" data-rp="${rp.key}">
                <div class="arch-name"><span data-keep-emoji>${rp.icon}</span> ${rp.label}</div>
                <div class="arch-desc">${rp.desc}</div>
                ${UI.philosophyTradeoffs(rp, { compact: true })}
              </div>`).join('')}
          </div>
        </div>`,
        { nextLabel: 'Next: Career Summary →' }
      );

      root.querySelectorAll('[data-rp]').forEach((el) => {
        el.addEventListener('click', () => {
          spec.racePhilosophy = el.dataset.rp;
          root.querySelectorAll('[data-rp]').forEach((n) => n.classList.toggle('selected', n.dataset.rp === spec.racePhilosophy));
        });
      });

      wireNav(null);
    }

    // One-line headline strength / weakness for the summary step.
    function summaryTradeoff(p) {
      const pro = (p.pros || [])[0], con = (p.cons || [])[0];
      return `${pro ? `<span class="pro">+ ${pro}</span>` : ''}${pro && con ? '<br>' : ''}${con ? `<span class="con">− ${con}</span>` : ''}`;
    }

    /* ---------------- Step 6: Summary ---------------- */
    function renderSummary() {
      const arch = D.COACH_ARCHETYPES.find((a) => a.key === spec.archetype) || {};
      const tp = D.trainingPhilosophy(spec.trainingPhilosophy) || {};
      const rp = D.racePhilosophy(spec.racePhilosophy) || {};
      const isAsst = spec.startRole === 'Assistant';
      // The four core ratings this coach will start with (mirrors GameState).
      const ratings = { recruiting: 50, training: 50, peaking: 50, culture: 50 };
      if (arch.rating) ratings[arch.rating] = 64;
      if (isAsst) ratings.recruiting = Math.max(ratings.recruiting, 58);
      const path = isAsst
        ? 'Build top recruiting classes to grow your reputation, field head-coach offers from real vacancies, and recruit your way into a program of your own.'
        : 'Win with what you inherit, develop your athletes, and climb: bigger jobs call when your reputation outgrows your program.';

      root.innerHTML = frame(
        'Career <span>Summary</span>',
        'One last look before it becomes official.',
        `
        <div class="wizard-preview">
          <div>${UI.avatarSvg(Object.assign({}, spec.appearance, { gender: spec.gender }), { size: 72, outfit: 'polo' })}</div>
          <div>
            <div style="font-weight:700; font-size:17px;">${Utils.escapeHtml(spec.first)} ${Utils.escapeHtml(spec.last)}</div>
            <div style="color:var(--text-dim); font-size:13px;">
              ${isAsst ? 'Assistant Coach (Recruiting Coordinator)' : 'Head Coach'} • Age ${spec.age}
            </div>
            <div style="color:var(--text-dim); font-size:13px;">
              ${spec.hometown ? 'From ' + Utils.escapeHtml(spec.hometown) : ''}${spec.hometown && spec.almaMater ? ' • ' : ''}${spec.almaMater ? Utils.escapeHtml(spec.almaMater) + ' alum' : ''}
            </div>
          </div>
        </div>
        <div class="grid cols-2" style="margin-top:8px;">
          <div class="wizard-summary-box">
            <div class="wizard-summary-title">Identity</div>
            <div>${arch.icon || ''} ${Utils.escapeHtml(spec.archetype || '—')} archetype</div>
            <div><span data-keep-emoji>${tp.icon || ''}</span> ${Utils.escapeHtml(tp.label || 'Balanced')} training</div>
            <div class="to-summary">${summaryTradeoff(tp)}</div>
            <div><span data-keep-emoji>${rp.icon || ''}</span> ${rp.label || 'Even Pace'} racing</div>
            <div class="to-summary">${summaryTradeoff(rp)}</div>
          </div>
          <div class="wizard-summary-box">
            <div class="wizard-summary-title">Starting Ratings</div>
            ${['recruiting', 'training', 'peaking', 'culture'].map((k) =>
              `<div style="display:flex; justify-content:space-between;"><span style="text-transform:capitalize;">${k}</span><b>${ratings[k]}</b></div>`).join('')}
          </div>
        </div>
        <div class="wizard-summary-box" style="margin-top:8px;">
          <div class="wizard-summary-title">Projected Path</div>
          <div style="color:var(--text-dim);">${path} Retirement never ends the dynasty — your career joins the record books and a successor carries the world forward.</div>
        </div>`,
        { nextLabel: mode === 'succession' ? 'Confirm: Choose Your Program →' : 'Confirm: Choose Your School →' }
      );

      wireNav(null);
    }

    const renderers = [renderIdentity, renderAppearance, renderArchetype, renderTraining, renderRacing, renderSummary];
    function render() {
      renderers[step]();
      // Each step starts at the top — #menu-root is the scroll surface
      // (the window itself never scrolls inside the app shell).
      const scroller = root.querySelector('#menu-root');
      if (scroller) scroller.scrollTop = 0;
      window.scrollTo(0, 0);
    }
    render();
  };

  /*
   * Legacy Dynasty Mode succession flow (Update 6, Section 1).
   *
   * Runs the wizard inside a living dynasty after the player chooses to
   * retire. Nothing changes until the very last confirmation — backing out
   * at any step returns to the game with the old coach still in charge.
   * On confirmation, Careers.retireAndSucceed seals the old career and
   * installs the successor atomically.
   */
  UI.successionFlow = function (game, initialSpec = {}) {
    const root = document.getElementById('root');
    const cancel = () => UI.renderShell();
    UI.coachWizard(root, { mode: 'succession', world: game.world, initial: initialSpec },
      (spec) => renderSuccessionSchoolPick(root, game, spec),
      cancel);
  };

  /*
   * Retire into an Athlete Career: the athlete creator, inside the living
   * dynasty. Backing out returns to the game unchanged; finishing marks the
   * coach's retirement for the end of the season (Careers.retireIntoAthlete
   * runs at the rollover).
   */
  UI.athleteRetirementFlow = function (game) {
    const root = document.getElementById('root');
    const cancel = () => UI.renderShell();
    UI.athleteWizard(root, { initial: { sandbox: false } }, (spec) => {
      const r = UI.confirmAthleteRetirement(game, spec);
      if (!r.ok) UI.toast(r.message || 'Retirement failed.', 'error');
    }, cancel);
  };

  UI.confirmAthleteRetirement = function (game, spec) {
    const r = window.XCD.engine.Careers.requestAthleteRetirement(game, spec);
    if (!r.ok) return r;
    UI.state.currentScreen = 'school';
    UI.renderShell();
    UI.toast(`${spec.first || 'Your runner'}'s senior fall begins with the ${game.year + 1} season. Until then, the coach finishes the year.`, 'success', 4200);
    const save = window.XCD.engine.SaveManager;
    if (save && save.autoSave) save.autoSave(game).catch(() => {});
    return r;
  };

  function renderSuccessionSchoolPick(root, game, spec) {
    const D = window.XCD.data;
    // A newly created coach may take ANY open program (Realism Update): the
    // artificial "entry-level only" restriction is gone, so an incoming coach
    // — including an elite one succeeding a legend — is eligible for every job
    // in the world, blue bloods included. Programs are listed strongest first.
    const schools = Object.values(game.world.schools)
      .sort((a, b) => (b.prestige || 0) - (a.prestige || 0) || a.name.localeCompare(b.name));
    const oldCoach = game.getPlayerCoach();
    let selectedId = game.playerSchoolId || null;
    let divFilter = (game.getPlayerSchool().division || 'DI');
    if (!schools.some((s) => (s.division || 'DI') === divFilter)) {
      divFilter = (schools[0] && (schools[0].division || 'DI')) || 'DI';
    }

    const DIV_TABS = ['DI', 'DII', 'DIII']
      .filter((k) => D.divisionFor(k).active)
      .map((k) => [k, D.divisionFor(k).label]);

    root.innerHTML = `
      <div id="menu-root">
        <div class="menu-panel" style="width:min(640px,94vw);">
          <h1 style="font-size:22px;">Choose Your <span>Program</span></h1>
          <p class="tagline">${spec.startRole === 'Assistant' ? 'Assistant' : 'Head'} Coach ${Utils.escapeHtml(spec.first)} ${Utils.escapeHtml(spec.last)} succeeds the retiring ${Utils.escapeHtml(oldCoach.fullName)}. Every program in the country is open — from a rebuilding small school to a national blue blood. Choose where the next era begins.</p>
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
            <button class="btn primary" id="btn-start" style="flex:1;">🏁 Retire & Begin the New Era</button>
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
            <div class="name">${Utils.escapeHtml(s.name)}${s.id === game.playerSchoolId ? ' <span style="color:var(--accent); font-size:11px;">(your program)</span>' : ''}</div>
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
    startBtn.disabled = !selectedId;

    root.querySelectorAll('[data-div]').forEach((btn) => {
      btn.addEventListener('click', () => {
        divFilter = btn.dataset.div;
        root.querySelectorAll('[data-div]').forEach((n) => n.classList.toggle('active', n.dataset.div === divFilter));
        drawList(root.querySelector('#school-search').value);
      });
    });
    root.querySelector('#school-search').addEventListener('input', (e) => drawList(e.target.value));
    root.querySelector('#btn-back').addEventListener('click', () => UI.successionFlow(game, spec));

    startBtn.addEventListener('click', async () => {
      if (!selectedId) return;
      const res = window.XCD.engine.Careers.retireAndSucceed(game, spec, selectedId);
      if (!res.ok) { UI.toast(res.message || 'Succession failed.', 'error'); UI.renderShell(); return; }
      UI.state.currentScreen = 'dashboard';
      try { await window.XCD.engine.SaveManager.autoSave(game); } catch (err) { /* best-effort */ }
      UI.renderShell();
      UI.toast(`${res.retired} retires into the record books. Welcome, Coach ${spec.last}!`, 'success', 4200);
    });
  }
})();
