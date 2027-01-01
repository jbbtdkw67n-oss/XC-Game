/*
 * UI framework: screen registry/routing, toasts, modals, and a reusable
 * sortable/searchable table renderer. Screens register themselves in
 * XCD.ui.screens and implement render(container).
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;

  UI.state = {
    currentScreen: 'dashboard',
    game: null // active GameState
  };

  /* ---------------- Mobile detection ----------------
   * One breakpoint, shared with css/main.css: at or under 760px the game
   * wears its phone shell (bottom tab bar, card lists, bottom sheets).
   */
  const mobileQuery = window.matchMedia ? window.matchMedia('(max-width: 760px)') : null;
  UI.isMobile = function () { return !!(mobileQuery && mobileQuery.matches); };
  if (mobileQuery) {
    // Crossing the breakpoint re-renders the shell so tables/cards and the
    // navigation swap to the right form factor (e.g. iPad rotation).
    const onFlip = () => { if (UI.state.game) UI.renderShell(); };
    if (mobileQuery.addEventListener) mobileQuery.addEventListener('change', onFlip);
    else if (mobileQuery.addListener) mobileQuery.addListener(onFlip);
  }

  /* ---------------- Toasts ---------------- */
  UI.toast = function (message, type = 'info', duration = 3200) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      document.body.appendChild(container);
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.3s';
      setTimeout(() => el.remove(), 320);
    }, duration);
  };

  /* ---------------- Touch tooltips ----------------
   * Explanations across the game live in `title` attributes, which a
   * touchscreen never shows. On touch: LONG-PRESS anything with a title to
   * read it (the press doesn't also fire the tap), and a plain TAP on a
   * non-interactive label with a title (e.g. a Squad Form row name) shows it
   * too. The next touch anywhere, a scroll, or a few seconds dismisses it.
   * Mouse users keep the native tooltip; no touch events, no change.
   */
  UI.initTouchTips = function () {
    if (UI._touchTips) return;
    UI._touchTips = true;
    const LONG_PRESS_MS = 450;
    const MOVE_TOLERANCE = 10;
    const INTERACTIVE = 'button, a, input, select, textarea, summary, label, [role="button"], .clickable, .btn, ' +
      '[data-ath], [data-coach], [data-school], [data-course-key], tr.clickable, .m-card.clickable';
    let tipEl = null;
    let targetEl = null;
    let timer = null;
    let hideTimer = null;
    let start = null;
    let suppressClick = false;

    const titleOf = (el) => el && (el.getAttribute('data-tip') || el.getAttribute('title') || '').trim();
    // The nearest element carrying an explanation, stopping at the modal/screen.
    const tipTarget = (node) => {
      const el = node && node.closest ? node.closest('[title], [data-tip]') : null;
      return el && titleOf(el) ? el : null;
    };
    const isInteractive = (el) => !!(el.closest(INTERACTIVE) ||
      (window.getComputedStyle && getComputedStyle(el).cursor === 'pointer'));

    function hide() {
      clearTimeout(hideTimer);
      if (tipEl) { tipEl.remove(); tipEl = null; }
      if (targetEl) { targetEl.classList.remove('touch-tip-target'); targetEl = null; }
    }
    function show(el) {
      hide();
      const text = titleOf(el);
      if (!text) return;
      tipEl = document.createElement('div');
      tipEl.className = 'touch-tip';
      tipEl.setAttribute('role', 'tooltip');
      tipEl.textContent = text;
      document.body.appendChild(tipEl);
      targetEl = el;
      el.classList.add('touch-tip-target');
      const r = el.getBoundingClientRect();
      const t = tipEl.getBoundingClientRect();
      const vw = window.innerWidth, vh = window.innerHeight;
      let left = Math.min(Math.max(12, r.left + r.width / 2 - t.width / 2), vw - t.width - 12);
      // Above the finger when there's room, else below the element.
      let top = r.top - t.height - 10;
      if (top < 12) top = Math.min(r.bottom + 10, vh - t.height - 12);
      tipEl.style.left = `${Math.max(12, left)}px`;
      tipEl.style.top = `${Math.max(12, top)}px`;
      hideTimer = setTimeout(hide, Math.min(9000, 2500 + text.length * 45));
    }

    document.addEventListener('touchstart', (e) => {
      const hadTip = !!tipEl;
      hide();
      clearTimeout(timer);
      suppressClick = false;
      const touch = e.touches[0];
      if (!touch || e.touches.length > 1) return;
      const el = tipTarget(e.target);
      // Form controls keep their own touch behavior (dragging, typing, pickers).
      if (!el || e.target.closest('input, textarea, select')) return;
      start = { x: touch.clientX, y: touch.clientY, el, hadTip };
      timer = setTimeout(() => {
        timer = null;
        suppressClick = true; // the long-press read the tip; don't also tap
        show(el);
        if (navigator.vibrate) { try { navigator.vibrate(8); } catch (_) { /* optional */ } }
      }, LONG_PRESS_MS);
    }, { passive: true });

    document.addEventListener('touchmove', (e) => {
      if (!start || !timer) return;
      const touch = e.touches[0];
      if (touch && (Math.abs(touch.clientX - start.x) > MOVE_TOLERANCE || Math.abs(touch.clientY - start.y) > MOVE_TOLERANCE)) {
        clearTimeout(timer); timer = null; start = null;
      }
    }, { passive: true });

    document.addEventListener('touchend', (e) => {
      const pressed = start;
      start = null;
      if (timer) {
        clearTimeout(timer); timer = null;
        // A plain tap on an explanation that isn't itself a control shows it.
        if (pressed && !pressed.hadTip && !isInteractive(pressed.el)) show(pressed.el);
      } else if (suppressClick && e.cancelable) {
        e.preventDefault(); // swallow the synthetic click after a long-press
      }
    }, { passive: false });

    document.addEventListener('touchcancel', () => { clearTimeout(timer); timer = null; start = null; }, { passive: true });
    // Belt and braces: some browsers still deliver the click after a long-press.
    document.addEventListener('click', (e) => {
      if (suppressClick) { suppressClick = false; e.preventDefault(); e.stopPropagation(); }
    }, true);
    // iOS/Android long-press would otherwise open the system callout menu.
    document.addEventListener('contextmenu', (e) => {
      if (tipEl || timer || suppressClick) e.preventDefault();
    });
    window.addEventListener('scroll', hide, { passive: true, capture: true });
  };
  UI.initTouchTips();

  /* ---------------- Modals ---------------- */
  UI.showModal = function (contentHtml, onMount) {
    removeModal(); // a pop-up replacing another: the screen redraws when the last one closes
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.id = 'active-modal';
    backdrop.innerHTML = `<div class="modal">${contentHtml}</div>`;
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) UI.closeModal();
    });
    document.body.appendChild(backdrop);
    const closeBtn = backdrop.querySelector('[data-modal-close]');
    if (closeBtn) closeBtn.addEventListener('click', UI.closeModal);
    if (onMount) onMount(backdrop.querySelector('.modal'));
  };

  function removeModal() {
    const existing = document.getElementById('active-modal');
    if (existing) {
      // Phones: a short exit fade (a detached copy, so nothing waits on it).
      if (UI.modalExitGhost) UI.modalExitGhost(existing);
      existing.remove();
    }
  }
  // A pop-up that changed the game (a decision made, a talk had, an offer
  // taken) redraws the screen behind it when it closes, however it closes:
  // Continue, the backdrop or Escape. Nothing stale is left on screen.
  UI.markChanged = function () { UI._changedUnderModal = true; };
  UI.closeModal = function () {
    removeModal();
    if (!UI._changedUnderModal) return;
    UI._changedUnderModal = false;
    setTimeout(() => {
      if (document.getElementById('active-modal') || !UI.state || !UI.state.game) return;
      if (UI.state.currentScreen === 'racecenter') return;
      UI.renderShell();
    }, 0);
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') UI.closeModal();
  });

  /* ---------------- Clean screen kit ---------------- */
  // A screen title: the menu label (so every screen reads the same as the
  // sidebar), plus an optional muted context line (the season, a count, the
  // meet's name). `label` is trusted HTML-free text; `sub` may hold markup.
  // The school a screen treats as "yours": the program you run, or (Athlete
  // Career) the school your runner attends. Null for a high-school recruit.
  UI.homeSchool = function (game) {
    if (!game) return null;
    return game.getPlayerSchool() || (game.focusSchool ? game.focusSchool() : null) || null;
  };
  UI.homeId = function (game) {
    const s = UI.homeSchool(game);
    return s ? s.id : null;
  };

  UI.screenTitle = function (label, sub) {
    return `<div class="screen-title"><h1>${Utils.escapeHtml(label)}</h1>${sub ? `<div class="screen-sub">${sub}</div>` : ''}</div>`;
  };
  // A small uppercase section label (same look as the sidebar's sections).
  UI.sectionLabel = function (text) {
    return `<div class="section-label">${Utils.escapeHtml(text)}</div>`;
  };
  // A labeled meter: small uppercase label and value over the bar (the same
  // label style as stat tiles and section labels).
  UI.meterStat = function (label, value, meterHtml) {
    return `<div class="meter-stat"><div class="meter-stat-head"><span class="label">${Utils.escapeHtml(label)}</span><span class="v">${value}</span></div>${meterHtml}</div>`;
  };
  /* Honor tiles — one look for every award and championship (News → Awards,
   * History → Awards, History → Champions): a small uppercase label, then the
   * honoree's avatar (or team colors), name and a muted line beneath. The
   * whole tile opens the profile. */
  function honorTile(label, hook, mark, name, sub) {
    return `<div class="honor-tile">
      <div class="honor-label">${label}</div>
      <div class="honor-body"${hook}>${mark}<div class="honor-text"><div class="honor-name">${name}</div>${sub ? `<div class="honor-sub">${sub}</div>` : ''}</div></div>
    </div>`;
  }
  // x = { athleteId, name, school, schoolId }
  UI.honorAthlete = function (game, label, x, gender, sub) {
    if (!x || !x.name) return '';
    const person = UI.resolvePerson ? UI.resolvePerson(game, 'ath', x.athleteId, x.name, { gender, schoolId: x.schoolId }) : { name: x.name, gender };
    // Athlete Career: your runner shows under the school they run for now.
    const live = game.isAthlete && game.isAthlete() && x.athleteId && x.athleteId === game.playerAthleteId && game.world.athletes[x.athleteId];
    const nowSchool = live && live.schoolId ? game.getSchool(live.schoolId) : null;
    return honorTile(label, ` data-ath="${x.athleteId || ''}" data-ath-name="${Utils.escapeHtml(x.name)}"`,
      UI.avatar(person, { size: 34, outfit: 'jersey' }), Utils.escapeHtml(x.name),
      sub != null ? sub : Utils.escapeHtml(nowSchool ? nowSchool.name : (x.school || '')));
  };
  // x = { coachId, name, school }
  UI.honorCoach = function (game, label, x, sub) {
    if (!x || !x.name) return '';
    const person = UI.resolvePerson ? UI.resolvePerson(game, 'coach', x.coachId, x.name, {}) : { name: x.name };
    return honorTile(label, ` data-coach="${x.coachId || ''}" data-coach-name="${Utils.escapeHtml(x.name)}"`,
      UI.avatar(person, { size: 34, outfit: 'polo' }), Utils.escapeHtml(x.name),
      sub != null ? sub : Utils.escapeHtml(x.school || ''));
  };
  UI.honorTeam = function (game, label, schoolName, schoolId, sub) {
    if (!schoolName) return '';
    const school = (schoolId && game.getSchool(schoolId)) || { name: schoolName };
    return honorTile(label, schoolId ? ` data-school="${schoolId}"` : '',
      UI.kitSwatch ? `<span class="honor-swatch">${UI.kitSwatch(school, 30)}</span>` : '', Utils.escapeHtml(schoolName), sub || '');
  };

  // Poll movement since last week, as a compact tag for a rank cell.
  UI.rankMove = function (rank, prevRank) {
    if (!prevRank || prevRank === rank) return '<span class="rank-move flat">–</span>';
    const d = prevRank - rank;
    return d > 0 ? `<span class="rank-move up">▲${d}</span>` : `<span class="rank-move down">▼${-d}</span>`;
  };

  /* ---------------- Course speed & race-day weather ---------------- */
  // A course's speed tag (fixed terrain: hills + elevation) — Fast / Average
  // / Slow — and a one-line race-day forecast (changes every meet and year).
  UI.courseSpeedTag = function (hilliness, altitude) {
    const sp = window.XCD.data.courseSpeed(hilliness, altitude);
    return `<span class="speed-tag ${sp.key}" title="Course speed: ${sp.label} (terrain and elevation — the same every year)">${sp.icon ? sp.icon + ' ' : ''}${sp.label} course</span>`;
  };
  UI.meetSpeedTag = function (meet) {
    const c = (meet && meet.conditions) || {};
    return UI.courseSpeedTag(c.hilliness, typeof c.altitudeFt === 'number' ? c.altitudeFt : c.altitude);
  };
  // Race-day weather is only forecast close to the race: it shows for this
  // week's and next week's meets (and after the race), never while a
  // schedule is being planned weeks out.
  UI.weatherKnown = function (game, meet) {
    if (!meet) return false;
    if (meet.results && (meet.results.M || meet.results.W)) return true;
    return !!game && meet.week <= game.week + 1;
  };
  UI.weatherText = function (c) {
    if (!c) return '';
    const bits = [`${c.tempF}°F`];
    if (c.windMph != null) bits.push(`Wind ${c.windMph} mph`);
    const precip = c.snow ? 'Snow' : 'Rain';
    if (c.ground === 'Muddy') bits.push(`${precip} · muddy`);
    else if (c.ground === 'Soft' || c.rain) bits.push(`${precip} · soft`);
    return bits.join(' • ');
  };

  /* ---------------- Rating badge helper ---------------- */
  UI.ratingBadge = function (value) {
    // Attributes are stored as fractional values internally (for simulation
    // precision) but always shown as whole numbers.
    const v = Math.round(value || 0);
    let cls = 'r-poor';
    if (v >= 85) cls = 'r-elite';
    else if (v >= 75) cls = 'r-great';
    else if (v >= 62) cls = 'r-good';
    else if (v >= 50) cls = 'r-avg';
    return `<span class="rating ${cls}">${v}</span>`;
  };
  UI.ratingClass = function (value) {
    const v = Math.round(value || 0);
    return v >= 85 ? 'r-elite' : v >= 75 ? 'r-great' : v >= 62 ? 'r-good' : v >= 50 ? 'r-avg' : 'r-poor';
  };

  /*
   * Phone list badges (the big lists only; player and recruit cards keep the
   * pill). Overall: a thin gold ring that fills to the rating, the number in
   * its grade colour. Prestige: a plain bold number in its grade colour with
   * a small label. Desktop keeps the pill.
   */
  UI.ovrRing = function (value, label = 'OVR') {
    if (!UI.isMobile()) return UI.ratingBadge(value);
    const v = Math.round(value || 0);
    const r = 17, c = 2 * Math.PI * r, f = Math.max(0, Math.min(100, v)) / 100;
    return `<span class="ovr-ring ${UI.ratingClass(v)}" title="${label} ${v}">
      <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="${r}" class="t"/><circle cx="20" cy="20" r="${r}" class="a" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}"/></svg>
      <b>${v}</b></span>${label ? `<span class="ovr-ring-l">${label}</span>` : ''}`;
  };
  UI.prestigeNum = function (value, label = 'Prestige') {
    if (!UI.isMobile()) return UI.ratingBadge(value);
    const v = Math.round(value || 0);
    return `<span class="pres-num ${UI.ratingClass(v)}"><b>${v}</b>${label ? `<span>${label}</span>` : ''}</span>`;
  };

  /*
   * Poll rank chip: a program's place in its division's current poll — gold
   * for the top 10, accent for the top 25, plain beyond, NR when unranked.
   */
  UI.rankChip = function (rank, { title } = {}) {
    const tip = title ? ` title="${String(title).replace(/"/g, '&quot;')}"` : '';
    if (!rank) return `<span class="rank-chip nr"${tip}>NR</span>`;
    const tier = rank <= 10 ? ' top10' : rank <= 25 ? ' top25' : '';
    return `<span class="rank-chip${tier}"${tip}>#${rank}</span>`;
  };

  /*
   * Season-by-season result lines (program + coach profiles). `ps` is a
   * Legacy.programSeason record; `div` the program's division that season.
   * One line per squad:
   *   Men: Conference Champion · National Third Place · D1 #3
   *   Women: Season Complete · D1 #21
   * Also returns the row's badge + tone from the best result of the year.
   */
  const PLACE_WORDS = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];
  UI.seasonResult = function (ps, div) {
    const Utils = window.XCD.core.Utils;
    const short = { DI: 'D1', DII: 'D2', DIII: 'D3' }[div] || div || 'D1';
    const line = (g) => {
      const sq = ps[g];
      const parts = [];
      if (sq.conf) parts.push('<strong>Conference Champion</strong>');
      if (sq.reg) parts.push('<strong>Regional Champion</strong>');
      if (sq.nat || sq.natPlace === 1) parts.push('<strong>National Champion</strong>');
      else if (sq.natPlace) parts.push(`National ${PLACE_WORDS[sq.natPlace] || Utils.ordinal(sq.natPlace)} Place`);
      if (!parts.length) parts.push('Season Complete');
      parts.push(sq.rank
        ? `<span class="season-poll${sq.rank <= 10 ? ' top10' : sq.rank <= 25 ? ' top25' : ''}">${short} #${sq.rank}</span>`
        : '<span style="color:var(--text-faint);">Final poll not recorded</span>');
      return `<div class="season-line"><span class="season-sq">${g === 'M' ? 'Men' : 'Women'}:</span><span>${parts.join(' · ')}</span></div>`;
    };
    const any = (k) => ps.M[k] || ps.W[k];
    const natChamp = any('nat') || ps.M.natPlace === 1 || ps.W.natPlace === 1;
    const badge = natChamp ? ':trophy-national:' : any('reg') ? ':trophy-regional:' : any('conf') ? ':trophy-conference:' : (ps.M.natPlace || ps.W.natPlace) ? '🇺🇸' : '✓';
    const tone = natChamp ? 'gold' : any('reg') ? 'accent' : any('conf') ? 'good' : 'muted';
    return { lines: line('M') + line('W'), badge, tone };
  };

  /*
   * Meet-results poll tag: "#4 D1" beside a team's name, only for a team that
   * went into the meet ranked in its division's top 25. Uses the rank stamped
   * on the result when the meet ran; results scored before stamping existed
   * fall back to the current poll. `res` is one gender's meet result.
   */
  UI.meetPollTag = function (game, res, schoolId, gender) {
    let rank = null;
    let div = null;
    if (res && res.pollStamped) {
      const t = (res.teamScores || []).find((x) => x.schoolId === schoolId);
      if (t && t.pollRank) { rank = t.pollRank; div = t.pollDiv; }
    } else {
      const row = UI.pollRow(game, schoolId, gender);
      if (row && row.rank <= 25) { rank = row.rank; div = row.division; }
    }
    if (!rank || rank > 25) return '';
    const key = div || 'DI';
    const short = { DI: 'D1', DII: 'D2', DIII: 'D3' }[key] || key;
    const label = (window.XCD.data.divisionFor(key) || {}).label || key;
    const tier = rank <= 10 ? ' top10' : '';
    return `<span class="poll-tag${tier}" title="Ranked #${rank} in ${label} going into this meet">#${rank} ${short}</span> `;
  };

  // A program's poll row for one squad ({ rank, prevRank, divisionSize }),
  // or null when unranked / before the first poll.
  UI.pollRow = function (game, schoolId, gender) {
    const list = game && game.rankings && game.rankings[gender];
    return (list && list.find((r) => r.schoolId === schoolId)) || null;
  };

  UI.meter = function (value, colorClass = '') {
    return `<div class="meter ${colorClass}"><span style="width:${Utils.clamp(value, 0, 100)}%"></span></div>`;
  };

  /*
   * Strengths / weaknesses list for a coaching philosophy (training or race).
   * `compact` renders a denser variant for cards and pickers.
   */
  UI.philosophyTradeoffs = function (philo, { compact = false } = {}) {
    if (!philo || (!(philo.pros || []).length && !(philo.cons || []).length)) return '';
    const list = (items, cls, mark) => (items || []).map((t) =>
      `<li class="${cls}"><span class="to-mark">${mark}</span><span>${t}</span></li>`).join('');
    return `
      <div class="tradeoffs${compact ? ' compact' : ''}">
        <div class="to-col"><div class="to-head pro">Strengths</div><ul>${list(philo.pros, 'pro', '+')}</ul></div>
        <div class="to-col"><div class="to-head con">Weaknesses</div><ul>${list(philo.cons, 'con', '−')}</ul></div>
      </div>`;
  };

  /* ---------------- Modern list row (UI overhaul) ----------------
   * One clean, scrollable list idiom used everywhere athletes, coaches and
   * programs are listed, and inside every profile: a leading colored status
   * circle, a bold title with a dimmed subtitle, and a trailing value.
   *
   * opts: {
   *   badge:  emoji / short text / avatar HTML for the leading circle,
   *   tone:   'gold' | 'accent' | 'good' | 'warn' | 'bad' | 'muted',
   *   title:  main line (may contain safe HTML), tag: faint suffix on the title,
   *   sub:    subtitle line (may contain safe HTML),
   *   meta:   trailing value (may contain safe HTML),
   *   mine:   highlight as the player's own,
   *   attrs:  { key: value } → data-key="value" for click delegation,
   *   clickable: adds the clickable affordance (default: true when attrs given)
   * }
   */
  UI.listRow = function (opts) {
    const o = opts || {};
    const tone = o.tone ? ` t-${o.tone}` : '';
    const attrs = o.attrs
      ? Object.entries(o.attrs).map(([k, v]) => `data-${k}="${String(v == null ? '' : v).replace(/"/g, '&quot;')}"`).join(' ')
      : '';
    const clickable = o.clickable != null ? o.clickable : !!o.attrs;
    const badge = o.badge != null && o.badge !== '' ? `<div class="lrow-badge${tone}">${o.badge}</div>` : '';
    const tag = o.tag ? ` <span class="tag">${o.tag}</span>` : '';
    const sub = o.sub ? `<div class="lrow-sub">${o.sub}</div>` : '';
    const meta = o.meta != null && o.meta !== '' ? `<div class="lrow-meta">${o.meta}</div>` : '';
    return `<div class="lrow${clickable ? ' clickable' : ''}${o.mine ? ' mine' : ''}" ${attrs}>
      ${badge}
      <div class="lrow-body"><div class="lrow-title">${o.title || ''}${tag}</div>${sub}</div>
      ${meta}
    </div>`;
  };

  // Wrap a set of list-row HTML strings in a scrollable list container.
  // scroll:true (default) caps the height so long histories scroll cleanly.
  UI.listGroup = function (rowsHtml, { scroll = true } = {}) {
    const rows = Array.isArray(rowsHtml) ? rowsHtml.join('') : (rowsHtml || '');
    return `<div class="lrow-list${scroll ? ' lrow-scroll' : ''}">${rows}</div>`;
  };

  // Wire a profile's tab bar: buttons carry data-pctab, panes carry
  // data-pcpane with matching values. Every pane stays in the DOM (only
  // hidden) so text search and deep links keep working.
  UI.wireProfileTabs = function (root) {
    const tabs = root.querySelectorAll('[data-pctab]');
    const panes = root.querySelectorAll('[data-pcpane]');
    if (!tabs.length) return;
    tabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.pctab;
        tabs.forEach((b) => b.classList.toggle('active', b === btn));
        panes.forEach((p) => { p.hidden = p.dataset.pcpane !== key; });
      });
    });
  };

  /*
   * Championship honor window for a meet (Update 12): at nationals the top
   * N finishers earn All-America honors; at a conference championship the
   * top N earn All-Conference — N comes from the division's rules. Result
   * tables mark those finishers with the honor emoji. Null for every other meet.
   */
  UI.meetHonorInfo = function (meet) {
    if (!meet) return null;
    // High school: NXN All-Americans (top 15) and All-State (top 10 at State).
    if (meet.hs) {
      if (meet.hsKind === 'nxn') return { count: 15, label: 'NXN All-American', icon: '🇺🇸' };
      if (meet.hsKind === 'state') return { count: 10, label: 'All-State', icon: '🎖️' };
      return null;
    }
    const D = window.XCD.data;
    const champ = (D.divisionFor(meet.division || 'DI') || {}).championship;
    if (!champ) return null;
    if (meet.type === 'national') return { count: champ.allAmericans, label: 'All-American', icon: '🇺🇸' };
    if (meet.type === 'conference') return { count: champ.allConference, label: 'All-Conference', icon: '🏅' };
    return null;
  };

  /*
   * Course-record mark for a race result (Course Records): always shown as a
   * single CR badge — a run that set or equaled the standing course record.
   * A newly-set record ('NCR' internally, so the "New Course Record" banner can
   * still headline it) simply reads CR in a brighter accent; a tie reads CR in
   * the muted accent. The mark rides on the finisher object (set by the race
   * engine) so it shows anywhere results are displayed.
   */
  UI.crTag = function (f) {
    if (!f || !f.cr) return '';
    const isNew = f.cr === 'NCR';
    return ` <span class="cr-badge${isNew ? ' ncr' : ''}" title="${isNew ? 'New Course Record' : 'Course Record'}">CR</span>`;
  };

  /*
   * National-record mark for a race result: NR is stamped on the finisher who
   * broke the all-time national record for the raced distance (set by the race
   * engine). Shown wherever course-record badges are, alongside any CR badge.
   */
  UI.nrTag = function (f) {
    if (!f || !f.nr) return '';
    return ` <span class="cr-badge nr" title="National Record">NR</span>`;
  };

  // A compact, clickable line of the current course records for a meet's
  // course (the record for each raced distance), for meet/course profiles.
  UI.meetCourseRecordLine = function (game, meet) {
    const Courses = window.XCD.engine.Courses;
    if (!Courses || !meet || !meet.distances) return '';
    const info = Courses.entryForMeet(game, meet);
    if (!info || !info.desc) return '';
    const key = info.desc.key;
    const ft = window.XCD.engine.Races.formatTime;
    const parts = [];
    ['M', 'W'].forEach((g) => {
      if (!meet.distances[g]) return;
      const rec = Courses.recordFor(game, key, g, meet.distances[g]);
      if (rec) {
        const who = rec.seeded ? '' : ` ${UI.personName(game, 'ath', rec.athleteId, rec.name, { link: false, size: 18, extra: { gender: g } })}`;
        parts.push(`${g === 'M' ? "M" : "W"} ${rec.distanceKey}: <strong>${ft(rec.time)}</strong>${rec.year ? ` <span class="cr-year">set ${rec.year}</span>` : ''}${who}`);
      }
    });
    if (!parts.length) return '';
    return `<div class="course-record-line" data-course-key="${key}" title="Open the course record book" style="cursor:pointer; color:var(--text-dim); font-size:12.5px; margin-bottom:10px;">
      🏁 <strong style="color:var(--text);">Course Records</strong> — ${parts.join(' · ')} <span style="color:var(--accent-hover); font-size:11px;">▸ record book</span></div>`;
  };

  // Wire any rendered course-record lines to open the course profile.
  UI.wireCourseRecordLines = function (root, game) {
    root.querySelectorAll('[data-course-key]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (UI.showCourseCard) UI.showCourseCard(game, el.dataset.courseKey);
      });
    });
  };

  /* ---------------- Sortable table ----------------
   * config: {
   *   columns: [{ key, label, numeric?, render?(row) -> html, sortValue?(row) }],
   *   rows: [...], defaultSort: key, defaultDir: 'asc'|'desc',
   *   onRowClick?(row), searchKeys?: [key,...], rowClass?(row) -> class,
   *   onSort?(key, dir) — told when the player changes the sort,
   *   pinBottom?(row) -> bool — rows kept at the bottom whatever the sort
   *   pageSize?: n — draw the first n rows, with a "Show more" button for the
   *     next n (big lists open fast; sorting and search still cover every row)
   * }
   */
  UI.renderSortableTable = function (container, config) {
    const state = {
      sortKey: config.defaultSort || config.columns[0].key,
      sortDir: config.defaultDir || 'desc',
      query: '',
      shown: config.pageSize || 0
    };
    // The footer under a cut list: "Show more" while there's a next page
    // within the cap, then the cap notice.
    function footHtml(drawn, total, capTotal) {
      if (drawn < capTotal) {
        const next = Math.min(config.pageSize, capTotal - drawn);
        return `<div class="table-more"><button class="btn small" data-show-more>Show ${next} more</button><span>Showing ${drawn.toLocaleString()} of ${total.toLocaleString()}</span></div>`;
      }
      return drawn < total ? `<div style="color:var(--text-faint); font-size:12px; padding:8px 2px 0;">Showing ${drawn} of ${total.toLocaleString()} — narrow with search or sorting.</div>` : '';
    }
    function wireMore(root) {
      const more = root.querySelector('[data-show-more]');
      if (more) more.addEventListener('click', (e) => { e.stopPropagation(); state.shown += config.pageSize; draw(); });
    }

    // Optional per-row class (e.g. 'mine' to highlight the player's own).
    const rowCls = (row) => (config.rowClass ? config.rowClass(row) || '' : '');
    // Each row carries its record's id, so the Athlete Career "You"
    // highlighter can tell your row from a same-named runner's.
    const rowIdAttr = (row) => (row && row.id != null && row.id !== ''
      ? ` data-row-id="${Utils.escapeHtml(String(row.id))}"` : '');

    function getSortValue(row, col) {
      if (col.sortValue) return col.sortValue(row);
      return row[col.key];
    }

    function draw() {
      const col = config.columns.find((c) => c.key === state.sortKey) || config.columns[0];
      let rows = (config.rows || []).slice();

      if (state.query && config.searchKeys) {
        const q = state.query.toLowerCase();
        rows = rows.filter((r) =>
          config.searchKeys.some((k) => String(r[k] ?? '').toLowerCase().includes(q)));
      }

      rows.sort((a, b) => {
        // Rows a screen pins to the bottom stay there whatever the sort.
        if (config.pinBottom) {
          const pa = config.pinBottom(a) ? 1 : 0, pb = config.pinBottom(b) ? 1 : 0;
          if (pa !== pb) return pa - pb;
        }
        const va = getSortValue(a, col);
        const vb = getSortValue(b, col);
        let cmp;
        if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
        else cmp = String(va ?? '').localeCompare(String(vb ?? ''));
        return state.sortDir === 'asc' ? cmp : -cmp;
      });

      // Card lists are now the format on EVERY screen size (UI overhaul):
      // whenever a screen supplies a card renderer we render clean cards, on
      // desktop flowing into a responsive grid. Screens without a card
      // renderer still fall back to the sortable table.
      const cardRenderer = config.mobileCard || config.card;
      const mobile = UI.isMobile();
      // Card lists are the default on every screen size, but a screen can opt
      // back into the classic desktop TABLE (cards on phones only) by setting
      // cardsOnDesktop:false — used where the wide, column-sortable table is a
      // better fit for the data (e.g. the recruiting board).
      const useCards = !!cardRenderer && (mobile || config.cardsOnDesktop !== false);

      // Very large datasets (e.g. the national recruit pool) are capped per
      // view; sorting/searching still operates over the full set. Phones cap
      // lower — hundreds of card nodes is what makes mobile Safari stutter.
      const totalRows = rows.length;
      const cap = (useCards && mobile) ? Math.min(config.maxRows || 400, 120) : (config.maxRows || 400);
      const capTotal = Math.min(totalRows, cap);
      const drawn = state.shown ? Math.min(capTotal, state.shown) : capTotal;
      if (drawn < totalRows) rows = rows.slice(0, drawn);

      /* Card rendering: a sort bar + one tappable card per row instead of a
       * wide table. The same rows, sorting, search, and row-click behavior.
       * On desktop the cards flow into a responsive grid (.as-grid). */
      if (useCards) {
        const sortable = config.columns.filter((c) => c.label);
        const gridCls = (config.cardGrid !== false && !mobile) ? ' as-grid' : '';
        // The sort bar is built ONCE and then kept alive: only the cards
        // below it are redrawn. WebKit (Safari / the iPhone app) crashes the
        // page if a <select> is destroyed while its native picker is still
        // dismissing — which is exactly what rebuilding the whole container
        // from the select's own change handler used to do.
        let bar = container.querySelector(':scope > .sort-bar');
        let cardsBody = container.querySelector(':scope > [data-cards-body]');
        // A bar left by an earlier table instance on this container is wired
        // to that instance's state, so it's rebuilt rather than reused.
        if (!bar || !cardsBody || bar._sortOwner !== state) {
          container.innerHTML = `
            <div class="sort-bar">
              <select class="search-input" data-sort-select aria-label="Sort by">
                ${sortable.map((c) => `<option value="${c.key}">Sort: ${c.label}</option>`).join('')}
              </select>
              <button class="btn sort-dir" data-sort-dir title="Toggle sort direction"></button>
            </div>
            <div data-cards-body></div>`;
          bar = container.querySelector(':scope > .sort-bar');
          cardsBody = container.querySelector(':scope > [data-cards-body]');
          bar._sortOwner = state;
          const sel = bar.querySelector('[data-sort-select]');
          sel.addEventListener('change', () => {
            state.sortKey = sel.value;
            const newCol = config.columns.find((c) => c.key === state.sortKey);
            state.sortDir = newCol && newCol.numeric ? 'desc' : 'asc';
            if (config.onSort) config.onSort(state.sortKey, state.sortDir);
            // Redraw after the event unwinds, with the picker fully closed.
            setTimeout(() => { if (container.isConnected) draw(); }, 0);
          });
          bar.querySelector('[data-sort-dir]').addEventListener('click', () => {
            state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
            if (config.onSort) config.onSort(state.sortKey, state.sortDir);
            draw();
          });
        }
        const sortSel = bar.querySelector('[data-sort-select]');
        if (sortable.some((c) => c.key === state.sortKey) && sortSel.value !== state.sortKey) sortSel.value = state.sortKey;
        bar.querySelector('[data-sort-dir]').textContent = state.sortDir === 'asc' ? '↑' : '↓';
        cardsBody.innerHTML = `
          <div class="m-cards${gridCls}">
            ${rows.length
              ? rows.map((row, i) => `<div class="m-card ${config.onRowClick ? 'clickable' : ''} ${rowCls(row)}" data-row="${i}"${rowIdAttr(row)}>${cardRenderer(row, i)}</div>`).join('')
              : `<div class="m-empty">${config.emptyMessage || 'No results match the current filters.'}</div>`}
          </div>
          ${footHtml(drawn, totalRows, capTotal)}`;
        wireMore(cardsBody);

        if (config.onRowClick) {
          cardsBody.querySelectorAll('.m-card[data-row]').forEach((el) => {
            el.addEventListener('click', (e) => {
              if (e.target.closest('button, select, input, a')) return; // in-card actions win
              config.onRowClick(rows[Number(el.dataset.row)]);
            });
          });
        }
        return;
      }

      // Clean columns: numbers right-aligned (unless a column asks for
      // `align: 'left' | 'center'`), and the main name column — `grow: true`,
      // else the first text column — takes the slack so the rest stay tight.
      const growCol = config.columns.find((c) => c.grow) || config.columns.find((c) => !c.numeric);
      const colCls = (c) => [
        c.numeric && !c.align ? 'num' : '',
        c.align === 'center' ? 'col-center' : '',
        c === growCol ? 'col-grow' : ''
      ].filter(Boolean).join(' ');
      const thead = config.columns.map((c) => {
        const sorted = c.key === state.sortKey ? ` sorted-${state.sortDir}` : '';
        return `<th class="${colCls(c)}${sorted}" data-col="${c.key}">${c.label}</th>`;
      }).join('');

      const tbody = rows.length ? rows.map((row, i) => {
        const tds = config.columns.map((c) => {
          const content = c.render ? c.render(row, i) : Utils.escapeHtml(row[c.key]);
          return `<td class="${colCls(c)}">${content}</td>`;
        }).join('');
        return `<tr class="${config.onRowClick ? 'clickable' : ''} ${rowCls(row)}" data-row="${i}"${rowIdAttr(row)}>${tds}</tr>`;
      }).join('') : `<tr><td colspan="${config.columns.length}" style="color:var(--text-dim); padding:14px; text-align:center;">${config.emptyMessage || 'No results match the current filters.'}</td></tr>`;

      container.innerHTML = `
        <div class="table-wrap">
          <table class="data">
            <thead><tr>${thead}</tr></thead>
            <tbody>${tbody}</tbody>
          </table>
        </div>
        ${footHtml(drawn, totalRows, capTotal)}`;
      wireMore(container);

      container.querySelectorAll('th').forEach((th) => {
        th.addEventListener('click', () => {
          const key = th.dataset.col;
          if (state.sortKey === key) {
            state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
          } else {
            state.sortKey = key;
            const newCol = config.columns.find((c) => c.key === key);
            state.sortDir = newCol && newCol.numeric ? 'desc' : 'asc';
          }
          if (config.onSort) config.onSort(state.sortKey, state.sortDir);
          draw();
        });
      });

      if (config.onRowClick) {
        container.querySelectorAll('tbody tr').forEach((tr) => {
          tr.addEventListener('click', () => config.onRowClick(rows[Number(tr.dataset.row)]));
        });
      }
    }

    draw();
    return {
      setQuery(q) { state.query = q; state.shown = config.pageSize || 0; draw(); },
      // Swap the underlying dataset in place (filters, live updates) —
      // sort order and search query survive; no screen re-render needed.
      setRows(rows) { config.rows = rows || []; state.shown = config.pageSize || 0; draw(); },
      refresh: draw
    };
  };

  /* ---------------- Screen routing ----------------
   * Screens are grouped so the menu reads as a few short sections instead of
   * one long list: the week (what to do now), the team, the program's
   * standing in the wider world, and the game itself. `mobile` marks the
   * screens pinned to the phone's bottom tab bar (the weekly rhythm: home →
   * team → training → recruiting); everything else lives one tap away in the
   * "More" sheet, under the same section headings. `short` is the tab-bar
   * label.
   */
  const NAV_GROUPS = [
    { id: 'week', label: 'This Week' },
    { id: 'team', label: 'Team' },
    { id: 'program', label: 'Program' },
    { id: 'league', label: 'League' },
    { id: 'game', label: 'Game' }
  ];
  const NAV_ITEMS = [
    { id: 'dashboard', label: 'Dashboard', icon: '🏠', group: 'week', mobile: true, short: 'Home' },
    { id: 'inbox', label: 'Inbox', icon: '📥', group: 'week' },
    { id: 'schedule', label: 'Schedule', icon: '📅', group: 'week' },
    { id: 'racecenter', label: 'Race Center', icon: '📺', group: 'week' },
    { id: 'roster', label: 'Roster', icon: '👟', group: 'team', mobile: true, short: 'Team' },
    { id: 'training', label: 'Training', icon: '📋', group: 'team', mobile: true, short: 'Train' },
    { id: 'recruiting', label: 'Recruiting', icon: '🎯', group: 'team', mobile: true, short: 'Recruit' },
    { id: 'portal', label: 'Portal', icon: '🔄', group: 'team' },
    { id: 'school', label: 'My Program', icon: '🏫', group: 'program' },
    { id: 'shop', label: 'Shop', icon: '🛒', group: 'program' },
    { id: 'achievements', label: 'Achievements', icon: '🏆', group: 'program' },
    { id: 'rankings', label: 'Rankings', icon: '🏅', group: 'league' },
    { id: 'news', label: 'News', icon: '📰', group: 'league' },
    { id: 'history', label: 'History', icon: '🏛', group: 'league' },
    { id: 'courses', label: 'Course Records', icon: '🏁', group: 'league' },
    { id: 'world', label: 'World', icon: '🌎', group: 'league' },
    { id: 'settings', label: 'Settings', icon: '⚙️', group: 'game' },
    { id: 'saves', label: 'Save / Load', icon: '💾', group: 'game' }
  ];
  // Athlete Career mode: a runner's menu, laid out like the coach's (same
  // sections, same order, same shared screens). Program screens a runner
  // can't run (training, the recruiting board, the shop) are replaced by the
  // runner's own: My Runner, Recruitment, Life & NIL, Coach.
  const ATHLETE_NAV_ITEMS = [
    { id: 'athlete', label: 'My Runner', icon: '🏃', group: 'week', mobile: true, short: 'Me' },
    { id: 'inbox', label: 'Inbox', icon: '📥', group: 'week' },
    { id: 'athsched', label: 'Schedule', icon: '📅', group: 'week' },
    { id: 'racecenter', label: 'Race Center', icon: '📺', group: 'week', mobile: true, short: 'Race' },
    { id: 'athroster', label: 'Roster', icon: '👟', group: 'team', mobile: true, short: 'Team' },
    { id: 'athrecruit', label: 'Recruitment', icon: '🎯', group: 'team', mobile: true, short: 'Offers' },
    { id: 'athclass', label: 'Recruit Rankings', icon: '📋', group: 'team', short: 'Ranks' },
    { id: 'athlife', label: 'Life & NIL', icon: '💸', group: 'team', mobile: true, short: 'Life' },
    { id: 'athcoach', label: 'Coach', icon: '🧢', group: 'team' },
    { id: 'athpoints', label: 'Dynasty Points', icon: '⭐', group: 'program' },
    { id: 'athgrad', label: 'Graduation', icon: '🎓', group: 'program' },
    { id: 'achievements', label: 'Achievements', icon: '🏆', group: 'program' },
    { id: 'rankings', label: 'Rankings', icon: '🏅', group: 'league', short: 'Polls' },
    { id: 'news', label: 'News', icon: '📰', group: 'league' },
    { id: 'history', label: 'History', icon: '🏛', group: 'league' },
    { id: 'courses', label: 'Course Records', icon: '🏁', group: 'league' },
    { id: 'world', label: 'World', icon: '🌎', group: 'league' },
    { id: 'settings', label: 'Settings', icon: '⚙️', group: 'game' },
    { id: 'saves', label: 'Save / Load', icon: '💾', group: 'game' }
  ];
  UI.NAV_GROUPS = NAV_GROUPS;
  UI.NAV_ITEMS = NAV_ITEMS;
  UI.ATHLETE_NAV_ITEMS = ATHLETE_NAV_ITEMS;
  // Screens a runner may open that aren't in the menu: the League Editor
  // lives at the top of Settings.
  UI.ATHLETE_EXTRA_SCREENS = ['leagueEditor'];
  UI.navItemsFor = (game) => {
    if (!(game && game.isAthlete && game.isAthlete())) return NAV_ITEMS;
    // Recruitment is a senior-fall screen: gone once the runner enrolls.
    const ac = game.athleteCareer || {};
    const phase = ac.phase;
    // Graduation appears once coaching offers exist (Phase 7).
    return ATHLETE_NAV_ITEMS.filter((n) =>
      (n.id !== 'athrecruit' || phase === 'recruiting' || phase === 'signed') &&
      (n.id !== 'athclass' || phase === 'recruiting' || phase === 'signed') &&
      (n.id !== 'athgrad' || !!ac.graduation));
  };

  // Items split into their sections, in menu order (empty sections dropped).
  function navSections(items) {
    return NAV_GROUPS
      .map((g) => ({ ...g, items: items.filter((n) => n.group === g.id) }))
      .filter((g) => g.items.length);
  }

  // `tab` (optional) deep-links into one of the screen's tabs — applied
  // after the screen resets to its defaults on arrival.
  UI.navigate = function (screenId, tab) {
    UI.state.currentScreen = screenId;
    UI.state.pendingTab = tab || null;
    UI.renderShell();
  };

  // The screen the shell last drew. Arriving on a DIFFERENT screen (by any
  // route: the nav, a link, a sim cutting to the Race Center, loading a
  // save) resets it to its load-in defaults, so tabs, sub-tabs and filters
  // never linger from an earlier visit. Re-drawing the same screen (a tab
  // click, a resize, advancing the week) keeps where the player is.
  let renderedScreen = null;

  // Unread count chip for the Inbox nav entry.
  function navBadge(game, id) {
    if (id !== 'inbox' || !window.XCD.engine.Inbox) return '';
    const n = window.XCD.engine.Inbox.unread(game).length;
    return n ? `<span class="nav-badge">${n > 99 ? '99+' : n}</span>` : '';
  }

  // True when the player's team races this week (a meet, or a nationals bid).
  function racingNowFor(game) {
    // Athlete Career: the runner's own meets (high school or college).
    const AR = window.XCD.engine.AthleteRaces;
    if (AR && game.isAthlete && game.isAthlete()) return AR.racesThisWeek(game);
    const s = game.season;
    return !!(s && (s.playerMeetByWeek[game.week] ||
      (game.week === s.nationalWeek && (s.nationalsFieldIds.M?.includes(game.playerSchoolId) || s.nationalsFieldIds.W?.includes(game.playerSchoolId)))));
  }

  // The Week 1 checklist gates advancing and simming (Section 15).
  function week1Ready(game) {
    if (game.week1Complete && !game.week1Complete()) {
      UI.toast('Week 1 is the season-setup phase — complete the checklist on the Dashboard to unlock Week 2.', 'error');
      UI.navigate('dashboard');
      return false;
    }
    return true;
  }

  /*
   * Run one week without freezing the screen: the week runs in time slices
   * (GameState.advanceWeekAsync) behind a "Simulating…" card that blocks
   * input, so nothing can be clicked while the world is part-way through a
   * week. The card only appears if the week takes a noticeable moment.
   */
  UI.advanceOneWeek = async function (game) {
    if (!game.advanceWeekAsync) { game.advanceWeek(); return; }
    const was = UI.state.simming;
    UI.state.simming = true;
    const label = game.week >= window.XCD.data.CALENDAR.WEEKS_PER_YEAR
      ? 'Starting the new season…' : `Simulating ${Utils.formatDate(game.week, game.year)}…`;
    // The cover goes up at once, clear, so no click lands while the world
    // is part-way through the week; the card itself only shows if the week
    // takes a noticeable moment (no flash on a fast week).
    const card = document.createElement('div');
    card.id = 'sim-progress';
    card.className = 'sim-busy sim-quiet';
    card.setAttribute('role', 'status');
    card.setAttribute('aria-live', 'polite');
    card.innerHTML = `<div class="sim-progress-card">
        <div class="sim-progress-title">${Utils.escapeHtml(label)}</div>
        <div class="sim-progress-bar indeterminate"><span></span></div>
      </div>`;
    document.body.appendChild(card);
    const show = setTimeout(() => card.classList.remove('sim-quiet'), 120);
    try {
      await game.advanceWeekAsync();
    } finally {
      clearTimeout(show);
      card.remove();
      UI.state.simming = was;
    }
  };

  async function autoSave(game) {
    try {
      await window.XCD.engine.SaveManager.autoSave(game);
    } catch (err) {
      UI.toast('Autosave failed: ' + err.message, 'error');
    }
  }

  /*
   * Offseason job market (Available Jobs popup): shown ONCE, on the advance
   * from the awards week into Week 17 — the week after nationals is left free
   * to look over the results. Never over a race broadcast.
   */
  function offerJobsAfter(game, cutToRace) {
    // Athlete Career: NXN results and Signing Day open as pop-ups.
    if (UI.athletePopups && UI.athletePopups(game)) return true;
    if (!UI.jobOffersPending || !UI.jobOffersPending(game)) return false;
    if (cutToRace && UI.state.currentScreen === 'racecenter') return false;
    return UI.maybeShowJobOffers(game);
  }
  UI.offerJobsAfter = offerJobsAfter;

  // Athlete Career: did this meet run for the runner's gender?
  UI.athleteMeetRan = function (game, meet) {
    const a = game.getPlayerAthlete && game.getPlayerAthlete();
    return !!(meet && meet.results && a && meet.results[a.gender]);
  };

  // The card a click landed in, named by its title (and which card with that
  // title it is), so a redraw can put the same card back in the same spot.
  const ANCHOR_SEL = '.card, .fac-tile';
  function anchorKey(card, container) {
    const title = (card.querySelector('h2, h3, .card-title') || card).textContent.trim().slice(0, 80);
    const same = [...container.querySelectorAll(ANCHOR_SEL)].filter((c) => (c.querySelector('h2, h3, .card-title') || c).textContent.trim().slice(0, 80) === title);
    return { title, i: same.indexOf(card) };
  }
  function findAnchor(container, key) {
    const same = [...container.querySelectorAll(ANCHOR_SEL)].filter((c) => (c.querySelector('h2, h3, .card-title') || c).textContent.trim().slice(0, 80) === key.title);
    return same[key.i] || null;
  }
  document.addEventListener('click', (e) => {
    const container = document.getElementById('screen-container');
    const card = container && e.target && e.target.closest && container.contains(e.target) ? e.target.closest(ANCHOR_SEL) : null;
    UI._clickAnchor = card ? { key: anchorKey(card, container), top: card.getBoundingClientRect().top, at: performance.now() } : null;
  }, true);

  // Matches a search box across a redraw: its id, else its placeholder and
  // position among the screen's search boxes.
  function searchKey(el, i) {
    return el.id ? `#${el.id}` : `${el.placeholder || ''}|${i}`;
  }

  UI.renderShell = function () {
    // Drawn fresh now, so a pop-up still open has nothing stale behind it.
    if (!document.getElementById('active-modal')) UI._changedUnderModal = false;
    const game = UI.state.game;
    const root = document.getElementById('root');
    const staleSheet = document.getElementById('more-sheet');
    if (staleSheet) staleSheet.remove(); // sheets never outlive a navigation
    UI.closeModal(); // modals belong to the screen that opened them
    if (UI.closeSimMenu) UI.closeSimMenu();
    if (UI.applyDisplaySettings) UI.applyDisplaySettings(game);
    if (!game) {
      renderedScreen = null;
      UI.screens.menu.render(root);
      return;
    }

    const athleteMode = !!(game.isAthlete && game.isAthlete());
    const navItems = UI.navItemsFor(game);
    // An athlete only reaches runner screens; anything else lands on My Runner.
    if (athleteMode && !navItems.some((n) => n.id === UI.state.currentScreen) &&
        !(UI.ATHLETE_EXTRA_SCREENS || []).includes(UI.state.currentScreen)) {
      UI.state.currentScreen = 'athlete';
    }
    // A runner who became a coach (Phase 7) leaves the runner screens behind.
    if (!athleteMode && UI.ATHLETE_NAV_ITEMS.some((n) => n.id === UI.state.currentScreen && n.id.startsWith('ath'))) {
      UI.state.currentScreen = 'dashboard';
    }
    const school = game.getPlayerSchool();
    const runner = athleteMode ? game.getPlayerAthlete() : null;
    const runnerSchool = athleteMode ? game.focusSchool() : null;
    const tagLine = athleteMode
      ? `${Utils.escapeHtml(runner ? runner.fullName : 'Your runner')} • ${runnerSchool ? Utils.escapeHtml(runnerSchool.name) : (runner && runner.isRecruit ? `Class of ${runner.gradYear} recruit` : 'Alumni')}`
      : school ? `${Utils.escapeHtml(school.name)} • ${Utils.escapeHtml(school.conference)}` : 'Between jobs';
    const mobile = UI.isMobile();
    const primaryNav = navItems.filter((n) => n.mobile);
    const moreNav = navItems.filter((n) => !n.mobile);
    const inMore = moreNav.some((n) => n.id === UI.state.currentScreen);
    // Redrawing the screen you're on (an upgrade, a choice, a tab, advancing
    // the week) keeps your place on the page; the whole shell is rebuilt, so
    // the scroll has to be carried across. A different screen, or a jump to a
    // named tab, starts at the top.
    const nextScreen = UI.screens[UI.state.currentScreen] ? UI.state.currentScreen : (athleteMode ? 'athlete' : 'dashboard');
    const oldScroller = document.getElementById('screen-container');
    const keepScroll = nextScreen === renderedScreen && !UI.state.pendingTab
      ? { el: oldScroller ? oldScroller.scrollTop : 0, win: window.scrollY || 0 } : null;
    // The sidebar is rebuilt too: carry its scroll across every redraw, so
    // picking an item low in the menu never snaps the menu back to the top.
    // Search boxes too: a pop-up that changed something (a recruit added
    // from their card, a talk had) redraws the screen behind it, and the
    // list should come back exactly as you left it, query included.
    const keptSearches = keepScroll && oldScroller
      ? [...oldScroller.querySelectorAll('input.search-input, input[type="search"]')]
        .map((el, i) => ({ key: searchKey(el, i), value: el.value }))
        .filter((x) => x.value)
      : [];
    const oldSidebar = document.getElementById('sidebar');
    const sidebarScroll = oldSidebar ? oldSidebar.scrollTop : 0;
    // iPhone: the app bar + drawer + floating Advance shell (mshell.js).
    const drawerWasOpen = !!(mobile && UI._drawerNav);
    UI._drawerNav = false;
    if (mobile && UI.mobileShellHtml) {
      root.innerHTML = UI.mobileShellHtml(game, { navItems, athleteMode, racing: racingNowFor(game), navSections, navBadge });
    } else root.innerHTML = `
      <div id="app">
        <nav id="sidebar">
          <div class="brand">XC <span>Dynasty</span></div>
          <div class="school-tag">${tagLine}</div>
          ${navSections(navItems).map((g) => `
            <div class="nav-section" role="group" aria-label="${g.label}">
              <div class="nav-section-label">${g.label}</div>
              ${g.items.map((n) => `
              <button class="nav-item ${UI.state.currentScreen === n.id ? 'active' : ''}" data-nav="${n.id}">
                <span class="icon">${n.icon}</span>${n.label}${navBadge(game, n.id)}
              </button>`).join('')}
            </div>`).join('')}
          <div class="sidebar-footer">v${window.XCD.VERSION}</div>
        </nav>
        <nav id="bottombar" aria-label="Main navigation">
          <div class="bnav-row">
            ${primaryNav.map((n) => `
              <button class="bnav-item ${UI.state.currentScreen === n.id ? 'active' : ''}" data-nav="${n.id}">
                <span class="icon">${n.icon}</span>${n.short || n.label}
              </button>`).join('')}
            <button class="bnav-item ${inMore ? 'active' : ''}" data-more-toggle>
              <span class="icon">☰</span>More
            </button>
          </div>
        </nav>
        <div id="main">
          <div id="topbar">
            <div class="date-chip">
              <strong>${Utils.formatDate(game.week, game.year)}</strong>
              <span class="phase-pill">${game.seasonPhase}</span>
            </div>
            ${athleteMode ? `<div class="flow-steps athlete-flow"><span class="flow-step current">${(game.athleteCareer || {}).phase === 'signed' ? '✍️ Signed · enrolls next season' : runner && runner.isRecruit ? '🎓 Senior fall · recruitment' : '🏃 College runner'}</span></div>` : (() => {
              const f = game.weeklyFlow || { trainingConfirmed: false, recruitingDone: false };
              const step = !f.trainingConfirmed ? 1 : !f.recruitingDone ? 2 : 3;
              const cls = (n, done) => `flow-step ${done ? 'done' : step === n ? 'current' : ''}`;
              const asst = game.isAssistant && game.isAssistant();
              const trainingLabel = mobile ? 'Training' : (asst ? 'Training (Head Coach)' : 'Training Plan');
              return `<div class="flow-steps" title="The weekly coaching rhythm: ${asst ? 'the head coach runs training — you recruit, then advance.' : 'plan training, then recruit, then advance.'}">
                <button class="${cls(1, f.trainingConfirmed)}" data-flow-nav="training" style="cursor:pointer;">${f.trainingConfirmed ? '✓' : '1'} ${trainingLabel}</button>
                <span style="color:var(--text-faint);">→</span>
                <button class="${cls(2, f.recruitingDone)}" data-flow-nav="recruiting" style="cursor:pointer;">${f.recruitingDone ? '✓' : '2'} Recruiting</button>
                <span style="color:var(--text-faint);">→</span>
                <button class="${cls(3, false)}" data-flow-advance style="cursor:pointer;" title="Advance the week once training and recruiting are wrapped">3 Advance</button>
              </div>`;
            })()}
            <div class="topbar-actions">
              ${(() => {
                const unread = window.XCD.engine.Inbox ? window.XCD.engine.Inbox.unread(game).length : 0;
                return `<button class="btn inbox-btn ${UI.state.currentScreen === 'inbox' ? 'active' : ''}" id="btn-inbox" title="Inbox${unread ? ` — ${unread} unread` : ''}" aria-label="Inbox${unread ? `, ${unread} unread` : ''}">📥${unread ? `<span class="count-badge">${unread > 99 ? '99+' : unread}</span>` : ''}</button>`;
              })()}
              <div class="sim-group">
                ${racingNowFor(game) ? '' : `<button class="btn" id="btn-sim-race" title="Simulate weeks until your next race day" aria-label="Sim to race">⏩${mobile ? '' : ' Sim to Race'}</button>`}
                <button class="btn sim-caret" id="btn-sim-menu" title="Sim to a date — stops when something needs you" aria-haspopup="true" aria-label="Sim to a date">${racingNowFor(game) ? (mobile ? '⏩▾' : '⏩ Sim to… ▾') : '▾'}</button>
              </div>
              <button class="btn primary" id="btn-advance-week">${(() => {
                if (!game.season) return mobile ? 'Advance ▸' : 'Advance Week ▸';
                return racingNowFor(game) ? (mobile ? '🏁 Race ▸' : '🏁 Race & Advance ▸') : (mobile ? 'Advance ▸' : 'Advance Week ▸');
              })()}</button>
            </div>
          </div>
          <div id="screen-container"></div>
        </div>
      </div>`;

    if (sidebarScroll) {
      const sb = document.getElementById('sidebar');
      if (sb) sb.scrollTop = sidebarScroll;
    }

    root.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => UI.navigate(btn.dataset.nav));
    });
    if (mobile && UI.wireMobileShell) UI.wireMobileShell(game, { drawerWasOpen });

    // "More" bottom sheet (mobile): every secondary screen, one tap away.
    const moreToggle = root.querySelector('[data-more-toggle]');
    if (moreToggle) {
      moreToggle.addEventListener('click', () => {
        const existing = document.getElementById('more-sheet');
        if (existing) { existing.remove(); return; }
        const sheet = document.createElement('div');
        sheet.id = 'more-sheet';
        sheet.innerHTML = `
          <div class="sheet-panel">
            <div class="sheet-grip"></div>
            ${navSections(moreNav).map((g) => `
              <div class="sheet-title">${g.label}</div>
              <div class="sheet-grid">
                ${g.items.map((n) => `
                  <button class="sheet-item ${UI.state.currentScreen === n.id ? 'active' : ''}" data-sheet-nav="${n.id}">
                    <span class="icon">${n.icon}</span>${n.label}${navBadge(game, n.id)}
                  </button>`).join('')}
              </div>`).join('')}
          </div>`;
        sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.remove(); });
        sheet.querySelectorAll('[data-sheet-nav]').forEach((b) => {
          b.addEventListener('click', () => { sheet.remove(); UI.navigate(b.dataset.sheetNav); });
        });
        document.body.appendChild(sheet);
      });
    }

    root.querySelectorAll('[data-flow-nav]').forEach((btn) => {
      btn.addEventListener('click', () => UI.navigate(btn.dataset.flowNav));
    });
    // Step 3 in the flow strip is the same action as the Advance button.
    root.querySelectorAll('[data-flow-advance]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const adv = document.getElementById('btn-advance-week');
        if (adv) adv.click();
      });
    });

    document.getElementById('btn-advance-week').addEventListener('click', async () => {
      if (UI.state.simming) return; // never during a Sim To run
      // The weekly rhythm is mandatory: training plan, then recruiting,
      // then the week advances.
      const flow = game.weeklyFlow || (game.weeklyFlow = { trainingConfirmed: false, recruitingDone: false });
      // Athlete Career: a decision only the runner can make holds the week.
      const AthleteCareer = window.XCD.engine.AthleteCareer;
      const hold = athleteMode && AthleteCareer.blockingDecision(game);
      if (hold) {
        UI.toast(`${hold.title}: ${hold.body}`, 'error', 5200);
        UI.navigate(hold.screen || 'athlete');
        return;
      }
      // A new off-course decision you haven't seen yet (it may have arrived
      // during a race broadcast) opens first. Once seen, "Decide later"
      // lets the week settle it.
      if (athleteMode && UI.athleteDecisionUnseen && UI.athleteDecisionUnseen(game)) {
        UI.athleteDecision(game);
        return;
      }
      if (!flow.trainingConfirmed) {
        UI.toast('Step 1: set and confirm this week\'s training plan first.', 'error');
        UI.navigate('training');
        return;
      }
      if (!flow.recruitingDone) {
        UI.toast('Step 2: wrap up recruiting before advancing.', 'error');
        UI.navigate('recruiting');
        return;
      }
      // Week 1 Administrative Phase (spec Part 2, Section 15): Week 2 stays
      // locked until the season-setup checklist is complete.
      if (!week1Ready(game)) return;
      const weekBefore = game.week;
      const AR = window.XCD.engine.AthleteRaces;
      const myMeet = athleteMode && AR ? AR.meetThisWeek(game) : null;
      await UI.advanceOneWeek(game);
      // If our team just raced, cut straight to the broadcast.
      const meet = athleteMode ? myMeet : game.lastPlayerMeetId && game.season && game.season.meets[game.lastPlayerMeetId];
      const cutToRace = !!(meet && meet.week === weekBefore && (athleteMode ? UI.athleteMeetRan(game, meet) : meet.results.M));
      if (cutToRace && athleteMode) UI.state.raceMeetId = meet.id;
      if (cutToRace) {
        UI.state.currentScreen = 'racecenter';
      }
      // A new season always starts on the Dashboard.
      const rolledOver = game.week < weekBefore;
      if (rolledOver) {
        UI.state.currentScreen = athleteMode ? 'athlete' : 'dashboard';
        UI.toast(`Welcome to the ${game.year} season!`, 'success', 2600);
      }
      UI.renderShell();
      UI.toast(`Advanced to ${Utils.formatDate(game.week, game.year)}`, 'success', 1800);
      offerJobsAfter(game, cutToRace);
      // Save only after the new week is on screen: the write can take a
      // while (rollover saves are big), and rendering after it would yank the
      // player back here if they had already navigated to another screen.
      await autoSave(game);
    });

    // ⏩ Sim to Race: advance to the next race week and run the race, then
    // cut to the broadcast. Only real decisions (the job market opening, a
    // firing) interrupt it — the full Sim menu has the richer stop list.
    const simBtn = document.getElementById('btn-sim-race');
    if (simBtn) {
      simBtn.addEventListener('click', () => UI.simTo(game, 'nextRace', {
        runRace: true, stopOn: ['jobs:marketOpened', 'career:fired']
      }));
    }
    const simMenuBtn = document.getElementById('btn-sim-menu');
    if (simMenuBtn) simMenuBtn.addEventListener('click', (e) => { e.stopPropagation(); UI.toggleSimMenu(game, simMenuBtn); });
    const inboxBtn = document.getElementById('btn-inbox');
    if (inboxBtn) inboxBtn.addEventListener('click', () => UI.navigate('inbox'));

    const container = document.getElementById('screen-container');
    const screenId = UI.screens[UI.state.currentScreen] ? UI.state.currentScreen : (athleteMode ? 'athlete' : 'dashboard');
    const screen = UI.screens[screenId];
    if (screenId !== renderedScreen && screen.reset) screen.reset();
    renderedScreen = screenId;
    if (UI.state.pendingTab) {
      if (screen.openTab) screen.openTab(UI.state.pendingTab);
      UI.state.pendingTab = null;
    }
    container.innerHTML = '';
    const wrapper = document.createElement('div');
    // A redraw of the screen you're on (a purchase, an upgrade, a choice)
    // skips the entrance slide: replaying it reads as the page jerking.
    wrapper.className = keepScroll ? 'screen screen-redraw' : 'screen';
    container.appendChild(wrapper);
    // A screen that fails to draw never locks you out of the dynasty: it shows
    // what broke (so it can be reported and fixed) and every other screen,
    // Save / Load included, still works.
    try {
      screen.render(wrapper);
      // Achievements unlocked by the last advance get their toast now.
      if (UI.announceAchievements) UI.announceAchievements(game);
    } catch (err) {
      console.error(err);
      const where = String((err && err.stack) || '').split('\n').slice(0, 4).map((l) => l.trim()).join('\n');
      wrapper.innerHTML = `${UI.screenTitle ? UI.screenTitle('Something went wrong') : '<h1>Something went wrong</h1>'}
        <div class="card ac-hold screen-error"><div class="card-title"><h2>⚠️ This screen couldn't be drawn</h2></div>
          <div>Your dynasty is safe. Use the menu to open any other screen. Please send a screenshot of this card so it can be fixed.</div>
          <pre class="screen-error-detail">${Utils.escapeHtml((err && err.message) || String(err))}\n${Utils.escapeHtml(where)}</pre></div>`;
    }
    // Keep the card you clicked exactly where it was on screen, even if
    // content above it changed size (a bought item, a new perk card).
    // The card is held again on the later passes below: emoji and late
    // content can still shift the layout by a pixel or two after this
    // (seen with the NIL shop's tiles).
    let heldCard = null, heldTop = 0;
    const holdCard = () => {
      if (!heldCard || !heldCard.isConnected) return;
      const delta = heldCard.getBoundingClientRect().top - heldTop;
      if (Math.abs(delta) >= 1) { container.scrollTop += delta; keepScroll.el = container.scrollTop; }
    };
    if (keepScroll && keepScroll.el) {
      const anchor = UI._clickAnchor;
      UI._clickAnchor = null;
      if (anchor && performance.now() - anchor.at < 1500) {
        const card = findAnchor(container, anchor.key);
        if (card) {
          container.scrollTop = keepScroll.el;
          heldCard = card; heldTop = anchor.top;
          holdCard();
        }
      }
    }
    if (keepScroll && (keepScroll.el || keepScroll.win)) {
      const restore = () => {
        // A clicked card is the reference: hold it in place rather than
        // re-applying a saved number the browser's own scroll anchoring may
        // already have (correctly) moved past.
        if (heldCard && heldCard.isConnected) { holdCard(); keepScroll.el = container.scrollTop; }
        else if (keepScroll.el && container.scrollTop !== keepScroll.el) container.scrollTop = keepScroll.el;
        if (keepScroll.win && window.scrollY !== keepScroll.win) window.scrollTo(0, keepScroll.win);
      };
      restore();
      // Again once late content (charts, avatars, images) has laid out,
      // unless the player has already scrolled somewhere else.
      let moved = false;
      const mark = () => { moved = true; };
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((ev) => container.addEventListener(ev, mark, { once: true, passive: true }));
      const again = () => { if (!moved && container.isConnected) restore(); };
      requestAnimationFrame(() => { again(); requestAnimationFrame(again); });
      setTimeout(again, 150);
    }

    if (keptSearches.length) {
      const now = [...container.querySelectorAll('input.search-input, input[type="search"]')];
      keptSearches.forEach((k) => {
        const el = now.find((n, i) => searchKey(n, i) === k.key);
        if (el && !el.value) {
          el.value = k.value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    }
    if (mobile && UI.syncMobileTitle) UI.syncMobileTitle(wrapper);

    // First-season tutorial (Update 15): the intro story for a brand-new
    // dynasty, then one-time tip banners per screen for season one only.
    if (UI.tutorial) UI.tutorial.onShellRender(game, wrapper);
    // Athlete Career walkthrough and the runner-turned-coach intro (Phase 7).
    if (UI.athleteTutorial) UI.athleteTutorial.onShellRender(game, wrapper);
  };
})();
