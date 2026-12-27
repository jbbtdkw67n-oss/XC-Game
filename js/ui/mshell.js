/*
 * iPhone shell (mobile UI implementation of the approved mockups).
 *
 * At or under the phone breakpoint (UI.isMobile, 760px) the shell is drawn
 * from here instead of the desktop sidebar + topbar:
 *
 *   - A 60px app bar: hamburger, back, the screen's title, a week box that
 *     opens the Sim sheet, and the inbox bell with its unread count.
 *   - A left drawer (#sidebar, so every [data-nav] hook still works) listing
 *     every screen: This Week / Team / Program as rows, the League screens
 *     as a row of icon tiles, Settings and Save / Load in the footer.
 *   - No bottom tab bar. One floating gold Advance button, centered at the
 *     bottom, whose label always says what it will do next: "Advance · to
 *     Week 7", "Race · Washington Invite", or the step still owed first.
 *
 * The buttons keep the desktop ids (#btn-advance-week, #btn-sim-menu,
 * #btn-inbox), so framework.js wires them with the same game logic.
 * Icons are clean line icons; emoji stay in game content (news, items,
 * avatars) and on the title screen.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;

  /* ------------------------------ line icons ------------------------------ */
  const P = {
    home: '<path d="M3 10l9-7 9 7v10a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2z"/>',
    inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    tv: '<rect x="2" y="7" width="20" height="15" rx="2"/><path d="M17 2l-5 5-5-5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
    user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    pulse: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    repeat: '<path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
    bldg: '<path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"/>',
    bag: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    bars: '<path d="M12 20V10M18 20V4M6 20v-4"/>',
    news: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
    dollar: '<path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    cap: '<path d="M22 10L12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/>',
    star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
    whistle: '<circle cx="8" cy="15" r="5"/><path d="M12 11l9-5v5h-6"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    chev: '<path d="M9 18l6-6-6-6"/>',
    chevDown: '<path d="M6 9l6 6 6-6"/>',
    back: '<path d="M15 18l-6-6 6-6"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    x: '<path d="M18 6L6 18M6 6l12 12"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    play: '<path d="M6 4l14 8-14 8z"/>',
    ffwd: '<path d="M13 19l9-7-9-7v14zM2 19l9-7-9-7v14z"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    check: '<path d="M20 6L9 17l-5-5"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><path d="M12 9v4M12 17h.01"/>',
    racer: '<circle cx="14" cy="4" r="2"/><path d="M8 21l3-6 3 2v5M6 12l3-4 4 1 2 4 3 1"/>'
  };
  UI.lineIcon = function (name, size) {
    const s = size || 20;
    return `<svg class="li" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.chev}</svg>`;
  };
  const NAV_ICON = {
    dashboard: 'home', inbox: 'inbox', schedule: 'cal', athsched: 'cal', racecenter: 'tv',
    roster: 'users', athroster: 'users', training: 'pulse', recruiting: 'target', athrecruit: 'target',
    portal: 'repeat', school: 'bldg', shop: 'bag', rankings: 'bars', news: 'news', history: 'clock',
    courses: 'flag', world: 'globe', settings: 'gear', saves: 'save', athlete: 'user', athclass: 'list',
    athlife: 'dollar', athcoach: 'whistle', athpoints: 'star', athgrad: 'cap'
  };
  UI.navLineIcon = (id, size) => UI.lineIcon(NAV_ICON[id] || 'chev', size);
  // The week box is narrow: short names for the season phases.
  const PHASE_SHORT = {
    'Summer Training': 'Summer', 'Regular Season': 'Reg. season', 'Conference Championships': 'Conference',
    'Regional Championships': 'Regionals', 'National Championships': 'Nationals', Offseason: 'Offseason'
  };
  // Short labels for the League tile row.
  const TILE_LABEL = { courses: 'Records' };

  /* --------------------------- back navigation ---------------------------- */
  // A short trail of screens visited, so the app bar's back arrow returns to
  // the screen you came from (and its tab/filter state, which each screen
  // keeps while you're away only for the same screen; arriving resets it).
  const trail = [];
  const baseNavigate = UI.navigate;
  UI.navigate = function (screenId, tab) {
    const from = UI.state.currentScreen;
    if (!UI._navBack && from && from !== screenId && UI.state.game) {
      trail.push(from);
      if (trail.length > 30) trail.shift();
    }
    UI._navBack = false;
    return baseNavigate.call(UI, screenId, tab);
  };
  UI.mobileBack = function () {
    let to = trail.pop();
    while (to && to === UI.state.currentScreen) to = trail.pop();
    if (!to) return false;
    UI._navBack = true;
    UI.navigate(to);
    return true;
  };
  UI.mobileCanGoBack = () => trail.some((s) => s !== UI.state.currentScreen);
  UI.mobileResetTrail = () => { trail.length = 0; };

  /* ------------------------------ FAB state ------------------------------- */
  // What the floating button does right now, in the same order the Advance
  // handler checks things (framework.js), so its label never lies.
  function fabState(game, athleteMode, racing) {
    const AC = window.XCD.engine.AthleteCareer;
    if (athleteMode && AC && AC.blockingDecision) {
      const hold = AC.blockingDecision(game);
      if (hold) return { tone: 'locked', icon: 'alert', label: 'Decision first', sub: hold.title };
    }
    if (athleteMode && UI.athleteDecisionUnseen && UI.athleteDecisionUnseen(game)) {
      return { tone: 'step', icon: 'alert', label: 'Decision waiting', sub: 'Tap to decide' };
    }
    const f = game.weeklyFlow || { trainingConfirmed: false, recruitingDone: false };
    if (!f.trainingConfirmed) return { tone: 'step', icon: 'pulse', label: 'Training first', sub: 'Step 1 · confirm the plan' };
    if (!f.recruitingDone) return { tone: 'step', icon: 'target', label: 'Recruiting next', sub: 'Step 2 · finish the board' };
    if (game.week1Complete && !game.week1Complete()) return { tone: 'locked', icon: 'lock', label: 'Finish setup first', sub: 'Week 1 checklist' };
    if (racing) return { tone: 'race', icon: 'flag', label: 'Race', sub: meetName(game, athleteMode) || 'Race & advance' };
    return { tone: 'go', icon: 'ffwd', label: 'Advance', sub: `to Week ${game.week + 1}` };
  }
  function meetName(game, athleteMode) {
    try {
      if (athleteMode) {
        const AR = window.XCD.engine.AthleteRaces;
        const m = AR && AR.meetThisWeek(game);
        return m ? m.name : '';
      }
      const s = game.season;
      if (!s) return '';
      const id = s.playerMeetByWeek[game.week];
      if (id && s.meets[id]) return s.meets[id].name;
      if (game.week === s.nationalWeek) return 'National Championships';
    } catch (e) { /* label only */ }
    return '';
  }

  /* -------------------------------- markup -------------------------------- */
  UI.mobileShellHtml = function (game, o) {
    const { navItems, athleteMode, racing, navSections, navBadge } = o;
    const cur = UI.state.currentScreen;
    const school = game.getPlayerSchool();
    const runner = athleteMode ? game.getPlayerAthlete() : null;
    const home = athleteMode ? game.focusSchool() : school;
    const unread = window.XCD.engine.Inbox ? window.XCD.engine.Inbox.unread(game).length : 0;
    const label = (navItems.find((n) => n.id === cur) || {}).label || '';
    const esc = Utils.escapeHtml;

    const mark = athleteMode && runner && UI.avatar
      ? `<span class="md-mark md-avatar">${UI.avatar(runner, { size: 38 })}</span>`
      : home && UI.kitSwatch ? `<span class="md-mark">${UI.kitSwatch(home, 30)}</span>` : '';
    const headTitle = athleteMode ? (runner ? runner.fullName : 'Your runner') : (school ? school.name : 'Between jobs');
    const headSub = athleteMode
      ? (home ? home.name : runner && runner.isRecruit ? `Class of ${runner.gradYear} recruit` : 'Alumni')
      : (school ? school.conference : 'Free agent');

    const sections = navSections(navItems.filter((n) => n.group !== 'game'));
    const rows = sections.filter((g) => g.id !== 'league').map((g) => `
      <div class="nav-section" role="group" aria-label="${g.label}">
        <div class="nav-section-label">${g.label}</div>
        ${g.items.map((n) => `
          <button class="nav-item ${cur === n.id ? 'active' : ''}" data-nav="${n.id}">
            <span class="icon">${UI.navLineIcon(n.id)}</span><span class="ni-label">${esc(n.label)}</span>${navBadge(game, n.id)}
          </button>`).join('')}
      </div>`).join('');
    const league = sections.find((g) => g.id === 'league');
    const tiles = league ? `
      <div class="nav-section" role="group" aria-label="League">
        <div class="nav-section-label">League</div>
        <div class="md-tiles">
          ${league.items.map((n) => `
            <button class="nav-item md-tile ${cur === n.id ? 'active' : ''}" data-nav="${n.id}">
              <span class="icon">${UI.navLineIcon(n.id, 21)}</span><span class="ni-label">${esc(TILE_LABEL[n.id] || n.label)}</span>
            </button>`).join('')}
        </div>
      </div>` : '';
    const gameItems = navItems.filter((n) => n.group === 'game');
    const foot = `<div class="md-foot">
        ${gameItems.map((n) => `<button class="nav-item md-footbtn ${cur === n.id ? 'active' : ''}" data-nav="${n.id}"><span class="icon">${UI.navLineIcon(n.id, 18)}</span><span class="ni-label">${esc(n.label)}</span></button>`).join('')}
      </div>
      <div class="sidebar-footer">XC Dynasty v${window.XCD.VERSION}</div>`;

    const fab = fabState(game, athleteMode, racing);
    const backOk = UI.mobileCanGoBack();
    return `
      <div id="app" class="m-shell">
        <nav id="sidebar" class="m-drawer" aria-label="Menu">
          <div class="md-head">
            ${mark}
            <div class="md-head-text">
              <div class="md-brand">XC <span>Dynasty</span></div>
              <div class="md-name">${esc(headTitle)}</div>
              <div class="md-sub">${esc(headSub)} · ${esc(Utils.formatDate(game.week, game.year))}</div>
            </div>
            <button class="m-iconbtn md-close" data-drawer-close aria-label="Close menu">${UI.lineIcon('x', 22)}</button>
          </div>
          <div class="md-body">${rows}${tiles}</div>
          ${foot}
        </nav>
        <div class="m-scrim" data-drawer-close></div>
        <div id="main">
          <header id="topbar" class="m-topbar">
            <button class="m-iconbtn" id="btn-menu" aria-label="Open menu" aria-haspopup="true">${UI.lineIcon('menu', 22)}</button>
            ${backOk ? `<button class="m-iconbtn m-back" id="btn-back" aria-label="Back">${UI.lineIcon('back', 22)}</button>` : ''}
            <div class="m-apptitle" id="m-title">${esc(label)}</div>
            <button class="m-weekbox" id="btn-sim-menu" aria-haspopup="true" aria-label="Week ${game.week}, ${esc(game.seasonPhase || '')}. Sim to a date" title="Sim to a date — stops when something needs you">
              <span class="mw-text"><span class="mw-week">Week ${game.week}</span><span class="mw-phase">${esc(PHASE_SHORT[game.seasonPhase] || game.seasonPhase || '')}</span></span>
              ${UI.lineIcon('chevDown', 14)}
            </button>
            <button class="m-iconbtn inbox-btn ${cur === 'inbox' ? 'active' : ''}" id="btn-inbox" aria-label="Inbox${unread ? `, ${unread} unread` : ''}" title="Inbox${unread ? ` — ${unread} unread` : ''}">${UI.lineIcon('bell', 21)}${unread ? `<span class="count-badge">${unread > 99 ? '99+' : unread}</span>` : ''}</button>
          </header>
          <div id="screen-container"></div>
          <div class="m-fab-wrap" id="m-fab-wrap">
            <button class="m-fab tone-${fab.tone}" id="btn-advance-week" aria-label="${esc(fab.label)} — ${esc(fab.sub)}">
              <span class="m-fab-icon">${UI.lineIcon(fab.icon, 26)}</span>
            </button>
            <div class="m-fab-label" aria-hidden="true"><strong>${esc(fab.label)}</strong><span>${esc(fab.sub)}</span></div>
          </div>
        </div>
      </div>`;
  };

  /* -------------------------------- wiring -------------------------------- */
  function setDrawer(open) {
    const app = document.getElementById('app');
    if (!app) return;
    app.classList.toggle('drawer-open', open);
    const d = document.getElementById('sidebar');
    if (d) d.setAttribute('aria-hidden', open ? 'false' : 'true');
  }
  UI.openDrawer = () => setDrawer(true);
  UI.closeDrawer = () => setDrawer(false);

  // Called by renderShell after the mobile markup is in the page.
  UI.wireMobileShell = function (game, opts) {
    const app = document.getElementById('app');
    const o = opts || {};
    if (o.drawerWasOpen) {
      // Navigating from the drawer: the new screen is drawn under it, then
      // the drawer slides away over it.
      app.classList.add('drawer-open', 'drawer-instant');
      requestAnimationFrame(() => {
        app.classList.remove('drawer-instant');
        requestAnimationFrame(() => setDrawer(false));
      });
    } else {
      setDrawer(false);
    }
    document.getElementById('btn-menu').addEventListener('click', () => setDrawer(true));
    app.querySelectorAll('[data-drawer-close]').forEach((b) => b.addEventListener('click', () => setDrawer(false)));
    const back = document.getElementById('btn-back');
    if (back) back.addEventListener('click', () => UI.mobileBack());
    // Drawer rows close the drawer while the next screen draws.
    app.querySelectorAll('#sidebar [data-nav]').forEach((b) => {
      b.addEventListener('click', () => { UI._drawerNav = true; }, true);
    });

    // Swipe the drawer closed (left), or open it from the left edge.
    const drawer = document.getElementById('sidebar');
    let sx = null, sy = null, fromEdge = false;
    const start = (e) => {
      const t = e.touches[0];
      sx = t.clientX; sy = t.clientY;
      fromEdge = sx < 18 && !app.classList.contains('drawer-open');
    };
    const end = (e) => {
      if (sx == null) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = Math.abs(t.clientY - sy);
      if (app.classList.contains('drawer-open') && dx < -60 && dy < 50) setDrawer(false);
      else if (fromEdge && dx > 60 && dy < 50) setDrawer(true);
      sx = null;
    };
    drawer.addEventListener('touchstart', start, { passive: true });
    drawer.addEventListener('touchend', end, { passive: true });
    const main = document.getElementById('main');
    main.addEventListener('touchstart', start, { passive: true });
    main.addEventListener('touchend', end, { passive: true });

    // The floating button steps aside while the keyboard is up.
    const fabWrap = document.getElementById('m-fab-wrap');
    const typing = (el) => el && el.matches && el.matches('input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), textarea, select');
    main.addEventListener('focusin', (e) => { if (typing(e.target)) fabWrap.classList.add('away'); });
    main.addEventListener('focusout', () => setTimeout(() => {
      if (!typing(document.activeElement)) fabWrap.classList.remove('away');
    }, 60));
  };

  // After a screen draws: the app bar takes the screen's own title (so
  // screens outside the menu are named too), and the in-page title hides.
  UI.syncMobileTitle = function (wrapper) {
    const t = document.getElementById('m-title');
    const h = wrapper && wrapper.querySelector('.screen-title h1, .screen-header h1');
    if (t && h && h.textContent.trim()) t.textContent = h.textContent.trim();
    if (t) t.classList.toggle('long', t.textContent.length > 13);
  };

  /* --------------------------- fit tile numbers --------------------------- */
  // Stat tiles are narrow on a phone (four to a row). A value too wide for
  // its tile ("Uncommitted", "$104.3k") steps its font down until it fits,
  // instead of breaking mid-word or spilling out. Runs after any redraw
  // (screens redraw themselves on a tab or filter change) and in pop-ups.
  function fitValues(root) {
    root.querySelectorAll('.stat-tile .value, .poll-tile .pt-rank, .m-hub-tile span').forEach((el) => {
      if (el.dataset.fit || !el.clientWidth) return;
      el.dataset.fit = '1';
      let fs = parseFloat(getComputedStyle(el).fontSize) || 16;
      let n = 0;
      while (el.scrollWidth > el.clientWidth + 1 && fs > 11 && n++ < 14) {
        fs -= 1;
        el.style.fontSize = `${fs}px`;
      }
    });
  }
  UI.fitMobileValues = fitValues;
  let fitQueued = false;
  const fitSoon = () => {
    if (fitQueued || !UI.isMobile()) return;
    fitQueued = true;
    requestAnimationFrame(() => { fitQueued = false; fitValues(document.body); });
  };
  if (window.MutationObserver) {
    const startObs = () => new MutationObserver(fitSoon).observe(document.body, { childList: true, subtree: true });
    if (document.body) startObs(); else document.addEventListener('DOMContentLoaded', startObs);
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const app = document.getElementById('app');
      if (app && app.classList.contains('drawer-open') && !document.getElementById('active-modal')) setDrawer(false);
    }
  });

  /* ---------------------- pop-ups: close X + exit motion ---------------------- */
  // Every pop-up on a phone gets a clear close X (unless it has its own), and
  // closes with a short fade so it never just blinks out.
  const baseShow = UI.showModal;
  UI.showModal = function (html, onMount) {
    const r = baseShow.call(UI, html, onMount);
    if (UI.isMobile()) {
      const bd = document.getElementById('active-modal');
      const modal = bd && bd.querySelector('.modal');
      if (modal && !modal.querySelector('.modal-close, [data-modal-close], [data-close]')) {
        const x = document.createElement('button');
        x.className = 'm-modal-x';
        x.type = 'button';
        x.setAttribute('aria-label', 'Close');
        x.innerHTML = UI.lineIcon('x', 18);
        x.addEventListener('click', () => UI.closeModal());
        modal.insertBefore(x, modal.firstChild);
      }
    }
    return r;
  };
  UI.modalExitGhost = function (backdrop) {
    if (!UI.isMobile() || !backdrop || !backdrop.isConnected) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ghost = backdrop.cloneNode(true);
    ghost.removeAttribute('id');
    ghost.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    ghost.classList.add('modal-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    const m = backdrop.querySelector('.modal'), gm = ghost.querySelector('.modal');
    if (m && gm) gm.scrollTop = m.scrollTop;
    document.body.appendChild(ghost);
    if (m && gm) gm.scrollTop = m.scrollTop;
    setTimeout(() => ghost.remove(), 200);
  };
})();
