/*
 * Athlete Career creator (Phase 1).
 *
 * A guided, multi-step flow that builds the player's own runner:
 *
 *   1 Identity     name, dynasty name, gender, hometown, major
 *   2 Look         avatar builder (wears a team jersey)
 *   3 Talent       star rating, potential, development type, generational
 *   4 Running      running tendencies
 *   5 Personality  personality tendencies
 *   6 Ratings      fine-tune physical and mental ratings (zero-sum)
 *   7 Recruiting   what you look for in a school
 *   8 Summary      the full runner, the budget, and Start
 *
 * Every pick from Talent on is priced against the creation budget, shown
 * in a live bar with the Sandbox toggle (no budget). Engine rules live in
 * XCD.engine.AthleteCareer; this file only renders and collects.
 *
 * UI.athleteWizard(root, opts, onComplete, onCancel)
 *   opts.initial  prefilled spec (back-navigation)
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;

  const STEPS = ['Identity', 'Look', 'Talent', 'Running', 'Personality', 'Ratings', 'Recruiting', 'Summary'];

  UI.athleteWizard = function (root, opts, onComplete, onCancel) {
    const D = window.XCD.data;
    const AC = D.ATHLETE_CAREER;
    const ENG = window.XCD.engine.AthleteCareer;
    const esc = Utils.escapeHtml;

    const spec = Object.assign(ENG.defaultSpec(), JSON.parse(JSON.stringify((opts && opts.initial) || {})));
    spec.shifts = spec.shifts || { physical: {}, mental: {} };
    spec.shifts.physical = spec.shifts.physical || {};
    spec.shifts.mental = spec.shifts.mental || {};
    let step = (opts && opts.step) || 0;

    const stateKeys = (D.US_TOWN_STATES || Object.keys(D.REAL_TOWNS || {})).slice().sort((a, b) =>
      ((D.STATE_NAMES || {})[a] || a).localeCompare((D.STATE_NAMES || {})[b] || b));
    const townsFor = (st) => ((D.REAL_TOWNS || {})[st] || []).slice().sort();
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

    /* ---------------- shared chrome ---------------- */
    function stepDots() {
      return `<div class="wizard-steps">
        ${STEPS.map((s, i) => `
          <span class="wizard-step ${i === step ? 'active' : i < step ? 'done' : ''}">${i < step ? '✓' : i + 1}<em>${s}</em></span>`).join('')}
      </div>`;
    }

    function budgetBarHtml() {
      const c = ENG.cost(spec);
      const over = !spec.sandbox && c.left < 0;
      const pct = Utils.clamp(c.spent / c.budget * 100, 0, 100);
      return `
        <div class="ac-budget ${over ? 'over' : ''} ${spec.sandbox ? 'sandbox' : ''}" id="ac-budget">
          <div class="ac-budget-row">
            <span class="ac-budget-label">Creation points</span>
            <span class="ac-budget-val">${spec.sandbox ? `<b>Sandbox</b> · ${c.spent} used, no limit` : `<b>${c.spent}</b> / ${c.budget} · <b class="${over ? 'neg' : 'pos'}">${c.left}</b> left`}</span>
            <label class="ac-sandbox" title="Sandbox ignores the creation budget: build anyone you like.">
              <input type="checkbox" id="ac-sandbox" ${spec.sandbox ? 'checked' : ''}> Sandbox
            </label>
          </div>
          ${spec.sandbox ? '' : `<div class="ac-budget-meter"><span style="width:${pct}%"></span></div>`}
        </div>`;
    }

    function refreshBudget() {
      const el = root.querySelector('#ac-budget');
      if (!el) return;
      el.outerHTML = budgetBarHtml();
      wireSandbox();
    }

    function wireSandbox() {
      const box = root.querySelector('#ac-sandbox');
      if (box) box.addEventListener('change', () => { spec.sandbox = box.checked; refreshBudget(); });
    }

    // Re-drawing the same step (a click inside it) keeps the scroll position
    // and skips the panel's entrance animation; a new step starts at the top.
    let paintedStep = -1;
    function frame(title, tagline, bodyHtml, { nextLabel = 'Next →', budget = false } = {}) {
      const same = paintedStep === step;
      const old = root.querySelector('#menu-root');
      const keep = same && old ? old.scrollTop : 0;
      paintedStep = step;
      if (keep) {
        queueMicrotask(() => {
          const el = root.querySelector('#menu-root');
          if (el) el.scrollTop = keep;
        });
      }
      return `
        <div id="menu-root">
          <div class="menu-panel" style="width:min(760px,96vw);${same ? ' animation:none;' : ''}">
            <h1 style="font-size:22px;">${title}</h1>
            <p class="tagline">${tagline}</p>
            ${stepDots()}
            ${budget ? budgetBarHtml() : ''}
            ${bodyHtml}
            <div style="display:flex; gap:10px; margin-top:16px;">
              <button class="btn" id="btn-back">← Back</button>
              <button class="btn primary" id="btn-next" style="flex:1;">${nextLabel}</button>
            </div>
          </div>
        </div>`;
    }

    function wireNav(collect) {
      root.querySelector('#btn-back').addEventListener('click', () => {
        if (collect) collect();
        if (step === 0) { if (onCancel) onCancel(spec); return; }
        step -= 1;
        render();
      });
      root.querySelector('#btn-next').addEventListener('click', () => {
        if (collect) collect();
        if (step === STEPS.length - 1) {
          if (ENG.validate(spec).length) return;
          onComplete(spec);
          return;
        }
        step += 1;
        render();
      });
      wireSandbox();
    }

    const costTag = (pts) => {
      if (!pts) return '<span class="ac-cost free">Free</span>';
      return pts > 0 ? `<span class="ac-cost">${pts} pts</span>` : `<span class="ac-cost refund">Refunds ${-pts}</span>`;
    };

    /* ---------------- 1: Identity ---------------- */
    function renderIdentity() {
      root.innerHTML = frame(
        'Create Your <span>Runner</span>',
        'Athlete Career: start as a high-school senior, choose your college, and build a career that leads into coaching.',
        `
        <div class="grid cols-2">
          <div class="field"><label class="name-label">First Name <button type="button" class="btn" id="rand-name" title="Random name">🎲 Random Name</button></label><input id="ac-first" value="${esc(spec.first)}" maxlength="20"></div>
          <div class="field"><label class="name-label">Last Name</label><input id="ac-last" value="${esc(spec.last)}" maxlength="20"></div>
        </div>
        <div class="field"><label>Dynasty Name</label><input id="ac-dyn" value="${esc(spec.dynName)}" placeholder="e.g. The ${esc(spec.last || 'Reyes')} Story" maxlength="40"></div>
        <div class="field">
          <label>Gender <span style="color:var(--text-faint); font-weight:400;">— you race on the ${spec.gender === 'W' ? "women's" : "men's"} team</span></label>
          <div class="pill-tabs" id="ac-gender">
            <button type="button" data-g="M" class="${spec.gender !== 'W' ? 'active' : ''}">Men's</button>
            <button type="button" data-g="W" class="${spec.gender === 'W' ? 'active' : ''}">Women's</button>
          </div>
        </div>
        <div class="field ac-town-field">
          <label>Hometown <span style="color:var(--text-faint); font-weight:400;">— ${(D.townCount ? D.townCount() : 0).toLocaleString()} US cities and towns</span> <button type="button" class="btn" id="rand-town" style="padding:1px 8px; font-size:11px;" title="Random hometown">🎲</button></label>
          <div class="ac-town-picked" id="ac-town-picked">${spec.hometownCity ? `📍 <b>${esc(spec.hometownCity)}</b>, ${esc((D.STATE_NAMES || {})[spec.hometownState] || spec.hometownState)}` : 'No hometown picked yet'}</div>
          <input id="ac-town-search" type="search" inputmode="search" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="search"
            placeholder="Type your town: e.g. “spr”, “Springfield, IL”, “Boise”" aria-label="Search for your hometown" aria-controls="ac-town-results">
          <div class="ac-town-results" id="ac-town-results" role="listbox" aria-label="Matching towns"></div>
        </div>
        <div class="ac-note">Where you're from shapes your recruitment: nearby programs recruit you hardest, and your recruiting preferences decide whether home is a pull or a push.</div>
        <div class="field" style="margin-top:10px;">
          <label>Intended Major</label>
          <select id="ac-major">${AC.MAJORS.map((m) => `<option value="${m.key}" ${m.key === spec.major ? 'selected' : ''}>${esc(m.key)} — ${AC.DIFFICULTY_LABELS[m.difficulty]} workload</option>`).join('')}</select>
          <div class="ac-note">Harder majors need more study hours each week to keep your GPA up, and you need a 2.0 every semester to stay eligible to race.</div>
        </div>`,
        { nextLabel: 'Next: Your Look →' }
      );

      const collect = () => {
        spec.first = root.querySelector('#ac-first').value.trim();
        spec.last = root.querySelector('#ac-last').value.trim();
        spec.dynName = root.querySelector('#ac-dyn').value.trim();
        spec.major = root.querySelector('#ac-major').value;
      };
      root.querySelectorAll('#ac-gender [data-g]').forEach((b) => b.addEventListener('click', () => {
        collect();
        spec.gender = b.dataset.g;
        spec.appearance.gender = spec.gender;
        if (spec.gender === 'W') spec.appearance.beard = 0;
        renderIdentity();
      }));
      root.querySelector('#rand-name').addEventListener('click', () => {
        root.querySelector('#ac-first').value = pick(spec.gender === 'W' ? D.FIRST_NAMES_W : D.FIRST_NAMES_M);
        root.querySelector('#ac-last').value = pick(D.LAST_NAMES);
      });
      // Hometown search: type a few letters, tap a match.
      const searchEl = root.querySelector('#ac-town-search');
      const resultsEl = root.querySelector('#ac-town-results');
      const stateName = (st) => (D.STATE_NAMES || {})[st] || st;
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
      wireNav(collect);
    }

    /* ---------------- 2: Look ---------------- */
    function renderLook() {
      const AV = UI.AVATAR;
      const app = spec.appearance;
      app.gender = spec.gender;
      if (spec.gender === 'W') app.beard = 0;
      if (app.glasses === undefined) app.glasses = false;
      if (app.expression === undefined) app.expression = 0;
      const male = spec.gender !== 'W';
      const SKIN_NAMES = ['Fair', 'Light', 'Light Tan', 'Tan', 'Medium', 'Medium Brown', 'Brown', 'Deep'];
      const styleNames = AV.HAIR_STYLE_NAMES[spec.gender === 'W' ? 'W' : 'M'];
      const face = (a, size) => UI.avatarSvg(a, { size, outfit: 'jersey' });
      const swatches = (key, colors, names) => `
        <div class="av-swatches" role="radiogroup">
          ${colors.map((c, i) => `<button type="button" class="av-swatch ${app[key] === i ? 'selected' : ''}" data-app="${key}" data-v="${i}" style="background:${c};" title="${names ? names[i] : ''}" aria-label="${names ? names[i] : key + ' ' + (i + 1)}"></button>`).join('')}
        </div>`;
      const thumbs = (key, names) => `
        <div class="av-thumbs" role="radiogroup">
          ${names.map((n, i) => `<button type="button" class="av-thumb ${app[key] === i ? 'selected' : ''}" data-app="${key}" data-v="${i}" aria-label="${n}">
            <span data-thumb="${key}:${i}">${face(Object.assign({}, app, { [key]: i }), 46)}</span><em>${n}</em></button>`).join('')}
        </div>`;
      const group = (label, body) => `<div class="av-group"><div class="av-group-head"><span>${label}</span></div>${body}</div>`;

      root.innerHTML = frame(
        'Your <span>Look</span>',
        'This face follows your whole career: every result, every profile, and later the coaching office.',
        `
        <div class="avatar-builder">
          <div class="av-stage">
            <div id="ac-avatar-preview">${face(app, 148)}</div>
            <div class="av-name">${esc(spec.first)} ${esc(spec.last)}</div>
            <div class="av-role">High-school senior · ${esc(spec.hometownCity)}, ${esc(spec.hometownState)}</div>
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
      const sync = () => {
        root.querySelector('#ac-avatar-preview').innerHTML = face(app, 148);
        root.querySelectorAll('[data-thumb]').forEach((el) => {
          const [key, v] = el.dataset.thumb.split(':');
          el.innerHTML = face(Object.assign({}, app, { [key]: Number(v) }), 46);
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
      wireNav(null);
    }

    /* ---------------- 3: Talent ---------------- */
    function renderTalent() {
      const eff = ENG.effective(spec);
      const preview = ENG.previewRatings(spec);
      const potMin = Math.max(AC.POTENTIAL_MIN, preview.overall + 2);
      if (!spec.generational && spec.potential < potMin) spec.potential = potMin;
      const tier = AC.potentialTier(eff.potential);
      const G = AC.GENERATIONAL;
      root.innerHTML = frame(
        'Your <span>Talent</span>',
        'How good you are today, how good you could become, and how you get there.',
        `
        ${UI.sectionLabel('Star Rating')}
        <div class="ac-star-grid">
          ${AC.STARS.map((s) => `
            <div class="archetype-card ac-star ${eff.stars === s.stars ? 'selected' : ''} ${spec.generational ? 'locked' : ''}" data-stars="${s.stars}">
              <div class="arch-name">${'★'.repeat(s.stars)}<span class="ac-dim">${'★'.repeat(5 - s.stars)}</span> ${costTag(s.cost)}</div>
              <div class="arch-desc"><b>${s.label}.</b> ${s.desc} Typical starting overall: ${s.ovr}.</div>
            </div>`).join('')}
        </div>

        ${UI.sectionLabel('Potential')}
        <div class="field">
          <label>Ceiling: <b id="ac-pot-val">${eff.potential}</b> · <span id="ac-pot-tier">${tier.label}</span> · <span id="ac-pot-cost">${costTag(Math.round(AC.potentialCost(eff.potential) * 10) / 10)}</span></label>
          <div class="ac-pot-row">
            <button type="button" class="btn ac-pot-step" id="ac-pot-dn" aria-label="Lower potential" ${spec.generational ? 'disabled' : ''}>−</button>
            <input type="range" id="ac-pot" min="${potMin}" max="${AC.POTENTIAL_MAX}" value="${eff.potential}" aria-label="Potential" ${spec.generational ? 'disabled' : ''}>
            <button type="button" class="btn ac-pot-step" id="ac-pot-up" aria-label="Raise potential" ${spec.generational ? 'disabled' : ''}>+</button>
          </div>
          <div class="ac-note" id="ac-pot-desc">${tier.desc}</div>
          <div class="ac-note">${AC.POTENTIAL_NOTE} Each point above 50 costs half a creation point.</div>
        </div>

        ${UI.sectionLabel('Development Type')}
        <div class="archetype-grid">
          ${AC.DEV_TYPES.map((d) => `
            <div class="archetype-card ${eff.devType === d.key ? 'selected' : ''} ${spec.generational ? 'locked' : ''}" data-dev="${d.key}">
              <div class="arch-name">${d.icon} ${d.label} ${costTag(d.cost)}</div>
              <div class="arch-desc">${d.desc}</div>
              <div class="arch-desc ac-detail">${d.detail}</div>
            </div>`).join('')}
        </div>
        <div class="ac-note">${AC.DEV_NOTE}</div>

        ${UI.sectionLabel('Generational Talent')}
        <div class="archetype-card ac-gen ${spec.generational ? 'selected' : ''}" id="ac-gen">
          <div class="arch-name">⭐ ${G.label} ${costTag(G.cost)} <span class="ac-toggle">${spec.generational ? 'ON' : 'OFF'}</span></div>
          <div class="arch-desc">${G.desc}</div>
          <ul class="ac-bullets">${G.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>
        </div>`,
        { nextLabel: 'Next: Running Tendencies →', budget: true }
      );

      root.querySelectorAll('[data-stars]').forEach((el) => el.addEventListener('click', () => {
        if (spec.generational) return;
        spec.stars = Number(el.dataset.stars);
        renderTalent();
      }));
      const pot = root.querySelector('#ac-pot');
      const setPotential = (v) => {
        if (spec.generational) return;
        spec.potential = Utils.clamp(Math.round(v), potMin, AC.POTENTIAL_MAX);
        pot.value = spec.potential;
        const t = AC.potentialTier(spec.potential);
        root.querySelector('#ac-pot-val').textContent = spec.potential;
        root.querySelector('#ac-pot-tier').textContent = t.label;
        root.querySelector('#ac-pot-desc').textContent = t.desc;
        root.querySelector('#ac-pot-cost').innerHTML = costTag(Math.round(AC.potentialCost(spec.potential) * 10) / 10);
        refreshBudget();
      };
      pot.addEventListener('input', () => setPotential(Number(pot.value)));
      // Tap − / + to pick an exact ceiling (a finger on a 45-step slider
      // rarely lands where it means to).
      root.querySelector('#ac-pot-dn').addEventListener('click', () => setPotential(spec.potential - 1));
      root.querySelector('#ac-pot-up').addEventListener('click', () => setPotential(spec.potential + 1));
      root.querySelectorAll('[data-dev]').forEach((el) => el.addEventListener('click', () => {
        if (spec.generational) return;
        spec.devType = el.dataset.dev;
        renderTalent();
      }));
      root.querySelector('#ac-gen').addEventListener('click', () => {
        spec.generational = !spec.generational;
        renderTalent();
      });
      wireNav(null);
    }

    /* ---------------- 4/5: Tendencies ---------------- */
    function renderTendencies(kind) {
      const list = kind === 'running' ? AC.RUNNING_TENDENCIES : AC.PERSONALITY_TENDENCIES;
      const chosen = spec[kind];
      const allChosen = new Set([...(spec.running || []), ...(spec.personality || [])]);
      const blockedBy = (t) => (t.conflicts || []).find((c) => allChosen.has(c));
      const label = (k) => {
        const all = AC.RUNNING_TENDENCIES.concat(AC.PERSONALITY_TENDENCIES);
        return (all.find((x) => x.key === k) || {}).label || k;
      };
      const running = kind === 'running';
      root.innerHTML = frame(
        running ? 'Running <span>Tendencies</span>' : 'Personality <span>Tendencies</span>',
        running
          ? 'What kind of runner are you? Pick as many as you like. Strengths cost points, flaws refund them.'
          : 'Who are you off the course? These decide which situations you face in college, which answers you can give, and how they land.',
        `
        <div class="archetype-grid">
          ${list.map((t) => {
            const on = chosen.includes(t.key);
            const block = !on && blockedBy(t);
            return `
            <div class="archetype-card ac-tend ${on ? 'selected' : ''} ${block ? 'blocked' : ''}" data-tend="${t.key}">
              <div class="arch-name">${t.icon} ${t.label} ${costTag(t.cost)}</div>
              <div class="arch-desc">${t.desc}</div>
              <ul class="ac-bullets">${t.effects.map((e) => `<li>${e}</li>`).join('')}</ul>
              ${block ? `<div class="ac-blocked">Can't combine with ${esc(label(block))}</div>` : ''}
            </div>`;
          }).join('')}
        </div>`,
        { nextLabel: running ? 'Next: Personality →' : 'Next: Ratings →', budget: true }
      );
      root.querySelectorAll('[data-tend]').forEach((el) => el.addEventListener('click', () => {
        const key = el.dataset.tend;
        const t = list.find((x) => x.key === key);
        const i = chosen.indexOf(key);
        if (i >= 0) chosen.splice(i, 1);
        else if (!blockedBy(t)) chosen.push(key);
        // Tendencies reshape the base ratings; drop shifts that now overrun.
        renderTendencies(kind);
      }));
      wireNav(null);
    }

    /* ---------------- 6: Ratings ---------------- */
    function renderRatings() {
      const prev = ENG.previewRatings(spec);
      const cap = AC.SHIFT_MAX;
      const bal = (g) => Object.values(spec.shifts[g]).reduce((t, v) => t + (v || 0), 0);
      const row = (group, def, base, value) => {
        const d = spec.shifts[group][def.key] || 0;
        return `
          <div class="ac-rate-row">
            <div class="ac-rate-name"><b>${def.label}</b><span>${def.desc}</span></div>
            <div class="ac-rate-ctl">
              <button type="button" class="btn small" data-shift="${group}:${def.key}:-1" ${d <= -cap ? 'disabled' : ''} aria-label="Lower ${def.label}">−</button>
              <span class="ac-rate-val">${value}<em class="${d > 0 ? 'pos' : d < 0 ? 'neg' : ''}">${d ? (d > 0 ? '+' : '') + d : ''}</em></span>
              <button type="button" class="btn small" data-shift="${group}:${def.key}:1" ${d >= cap ? 'disabled' : ''} aria-label="Raise ${def.label}">+</button>
            </div>
          </div>`;
      };
      const balTag = (g) => {
        const b = bal(g);
        return b === 0 ? '<span class="ac-cost free">Balanced</span>'
          : `<span class="ac-cost ${b > 0 ? '' : 'refund'}">${b > 0 ? `Take ${b} from another rating` : `${-b} point${b === -1 ? '' : 's'} to place`}</span>`;
      };
      root.innerHTML = frame(
        'Fine-Tune Your <span>Ratings</span>',
        `Your star rating and tendencies set these. Shift points between ratings to shape the runner you want (up to ±${cap} each). Every point you add must come from another rating in the same group.`,
        `
        <div class="ac-ovr-line">Starting overall preview: <b>${prev.overall}</b>. When the game starts, your physical ratings are fitted to your ${ENG.effective(spec).stars}-star band in the real recruiting class, keeping the shape you build here.</div>
        ${UI.sectionLabel('Physical')} <div class="ac-bal">${balTag('physical')}</div>
        <div class="ac-rate-list">${AC.PHYSICAL_RATINGS.map((def) => row('physical', def, prev.base.physical[def.key], prev.physical[def.key])).join('')}</div>
        ${UI.sectionLabel('Mental')} <div class="ac-bal">${balTag('mental')}</div>
        <div class="ac-rate-list">${AC.MENTAL_RATINGS.map((def) => row('mental', def, prev.base.mental[def.key], prev.mental[def.key])).join('')}</div>
        <button type="button" class="btn" id="ac-reset-shifts" style="margin-top:8px;">Reset adjustments</button>`,
        { nextLabel: 'Next: Recruiting Preferences →', budget: true }
      );
      root.querySelectorAll('[data-shift]').forEach((b) => b.addEventListener('click', () => {
        const [g, k, d] = b.dataset.shift.split(':');
        const next = Utils.clamp((spec.shifts[g][k] || 0) + Number(d), -cap, cap);
        if (next === 0) delete spec.shifts[g][k]; else spec.shifts[g][k] = next;
        renderRatings();
      }));
      root.querySelector('#ac-reset-shifts').addEventListener('click', () => {
        spec.shifts = { physical: {}, mental: {} };
        renderRatings();
      });
      wireNav(null);
    }

    /* ---------------- 7: Recruiting preferences ---------------- */
    function renderRecruiting() {
      root.innerHTML = frame(
        'Recruiting <span>Preferences</span>',
        'What you look for in a school, from 0 (don\'t care) to 100 (deal-breaker). Your top priorities decide which programs you lean toward, and schools that fit them recruit you harder.',
        `
        <div class="ac-pref-list">
          ${AC.RECRUITING_PREFS.map((p) => `
            <div class="ac-pref">
              <div class="ac-pref-head"><span>${p.icon} <b>${p.label}</b></span><span class="ac-pref-val" id="ac-pv-${p.key}">${spec.prefs[p.key] ?? p.def}</span></div>
              <input type="range" min="0" max="100" step="5" data-pref="${p.key}" value="${spec.prefs[p.key] ?? p.def}" aria-label="${p.label} importance">
              <div class="ac-note">${p.desc}</div>
              ${p.key === 'location' ? `
                <div class="pill-tabs" id="ac-locdir" style="margin-top:6px;">
                  ${AC.LOCATION_DIRECTIONS.map((l) => `<button type="button" data-loc="${l.key}" class="${spec.locationDir === l.key ? 'active' : ''}" title="${l.desc}">${l.label}</button>`).join('')}
                </div>` : ''}
            </div>`).join('')}
        </div>
        <div class="ac-note" style="margin-top:8px;">Anything at ${AC.MOTIVATION_THRESHOLD}+ becomes one of your defining motivations, the same hidden drivers every recruit in the game has.</div>`,
        { nextLabel: 'Next: Summary →', budget: true }
      );
      root.querySelectorAll('[data-pref]').forEach((el) => el.addEventListener('input', () => {
        spec.prefs[el.dataset.pref] = Number(el.value);
        root.querySelector(`#ac-pv-${el.dataset.pref}`).textContent = el.value;
      }));
      root.querySelectorAll('[data-loc]').forEach((b) => b.addEventListener('click', () => {
        spec.locationDir = b.dataset.loc;
        root.querySelectorAll('[data-loc]').forEach((n) => n.classList.toggle('active', n.dataset.loc === spec.locationDir));
      }));
      wireNav(null);
    }

    /* ---------------- 8: Summary ---------------- */
    function renderSummary() {
      const eff = ENG.effective(spec);
      const prev = ENG.previewRatings(spec);
      const c = ENG.cost(spec);
      const errors = ENG.validate(spec);
      const dev = AC.devType(eff.devType);
      const allT = AC.RUNNING_TENDENCIES.concat(AC.PERSONALITY_TENDENCIES);
      const chips = [...spec.running, ...spec.personality].map((k) => allT.find((t) => t.key === k)).filter(Boolean);
      const topPrefs = AC.RECRUITING_PREFS.slice()
        .sort((a, b) => (spec.prefs[b.key] ?? b.def) - (spec.prefs[a.key] ?? a.def)).slice(0, 4);
      const major = AC.majorInfo(spec.major);
      root.innerHTML = frame(
        'Career <span>Summary</span>',
        'One last look before your senior fall begins.',
        `
        <div class="wizard-preview">
          <div>${UI.avatarSvg(Object.assign({}, spec.appearance, { gender: spec.gender }), { size: 72, outfit: 'jersey' })}</div>
          <div>
            <div style="font-weight:700; font-size:17px;">${esc(spec.first)} ${esc(spec.last)} ${spec.generational ? '⭐' : ''}</div>
            <div style="color:var(--text-dim); font-size:13px;">${'★'.repeat(eff.stars)} ${esc(AC.starInfo(eff.stars).label)} · ${spec.gender === 'W' ? "Women's" : "Men's"} team</div>
            <div style="color:var(--text-dim); font-size:13px;">${esc(spec.hometownCity)}, ${esc(spec.hometownState)} · ${esc(major.key)} (${AC.DIFFICULTY_LABELS[major.difficulty]})</div>
          </div>
        </div>
        <div class="grid cols-2">
          <div class="wizard-summary-box">
            <div class="wizard-summary-title">Talent</div>
            <div>Overall preview <b>${prev.overall}</b></div>
            <div>Potential <b>${eff.potential}</b> · ${esc(AC.potentialTier(eff.potential).label)}</div>
            <div>${dev.icon} ${esc(dev.label)}</div>
            ${spec.generational ? '<div>⭐ Generational Talent</div>' : ''}
          </div>
          <div class="wizard-summary-box">
            <div class="wizard-summary-title">Creation Points</div>
            ${c.lines.map((l) => `<div style="display:flex; justify-content:space-between;"><span>${esc(l.label)}</span><b>${l.pts > 0 ? l.pts : l.pts < 0 ? '−' + (-l.pts) : '0'}</b></div>`).join('')}
            <div style="display:flex; justify-content:space-between; border-top:1px solid var(--border); margin-top:4px; padding-top:4px;"><span>${spec.sandbox ? 'Sandbox (no limit)' : 'Left of ' + c.budget}</span><b class="${!spec.sandbox && c.left < 0 ? 'neg' : 'pos'}">${spec.sandbox ? c.spent + ' used' : c.left}</b></div>
          </div>
        </div>
        <div class="wizard-summary-box" style="margin-top:8px;">
          <div class="wizard-summary-title">Tendencies</div>
          <div class="chip-row">${chips.length ? chips.map((t) => `<span class="soft-chip">${t.icon} ${esc(t.label)}</span>`).join('') : '<span style="color:var(--text-dim);">None. A blank slate.</span>'}</div>
        </div>
        <div class="grid cols-2" style="margin-top:8px;">
          <div class="wizard-summary-box">
            <div class="wizard-summary-title">Physical</div>
            ${AC.PHYSICAL_RATINGS.map((r) => `<div style="display:flex; justify-content:space-between;"><span>${r.label}</span><b>${prev.physical[r.key]}</b></div>`).join('')}
          </div>
          <div class="wizard-summary-box">
            <div class="wizard-summary-title">Mental</div>
            ${AC.MENTAL_RATINGS.map((r) => `<div style="display:flex; justify-content:space-between;"><span>${r.label}</span><b>${prev.mental[r.key]}</b></div>`).join('')}
          </div>
        </div>
        <div class="wizard-summary-box" style="margin-top:8px;">
          <div class="wizard-summary-title">Top Recruiting Priorities</div>
          ${topPrefs.map((p) => `<div style="display:flex; justify-content:space-between;"><span>${p.icon} ${esc(p.label)}${p.key === 'location' ? ` (${esc((AC.LOCATION_DIRECTIONS.find((l) => l.key === spec.locationDir) || {}).label || '')})` : ''}</span><b>${spec.prefs[p.key] ?? p.def}</b></div>`).join('')}
        </div>
        <div class="wizard-summary-box" style="margin-top:8px;">
          <div class="wizard-summary-title">What Happens Next</div>
          <div style="color:var(--text-dim);">Your senior fall begins in Week 1 of the ${2026} season. College programs scout you, call, visit and make offers through the fall; you'll take official visits, build your top ten, run at Nike Cross Nationals if you're good enough, and choose your school by Signing Day. Then five seasons of college running, and a coaching career after that.</div>
        </div>
        ${errors.length ? `<div class="ac-errors">${errors.map((e) => `<div>⚠️ ${esc(e)}</div>`).join('')}</div>` : ''}`,
        { nextLabel: '🏁 Start Your Senior Fall', budget: true }
      );
      if (errors.length) root.querySelector('#btn-next').disabled = true;
      wireNav(null);
      const box = root.querySelector('#ac-sandbox');
      if (box) box.addEventListener('change', () => renderSummary());
    }

    const renderers = [renderIdentity, renderLook, renderTalent,
      () => renderTendencies('running'), () => renderTendencies('personality'),
      renderRatings, renderRecruiting, renderSummary];
    function render() {
      renderers[step]();
      const scroller = root.querySelector('#menu-root');
      if (scroller) scroller.scrollTop = 0;
      window.scrollTo(0, 0);
    }
    render();
  };
})();
