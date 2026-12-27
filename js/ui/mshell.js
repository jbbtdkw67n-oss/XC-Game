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
    pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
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
    racer: '<circle cx="14" cy="4" r="2"/><path d="M8 21l3-6 3 2v5M6 12l3-4 4 1 2 4 3 1"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    medal: '<circle cx="12" cy="15" r="6"/><path d="M8.5 10.2L6 2h4l2 5 2-5h4l-2.5 8.2"/>',
    medic: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/>',
    heart: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    flame: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-9-1 2-2 3-4 3 0-2 0-4-1-6-3 3-5 7-5 12 0 4 3 7 7 7z"/>',
    up: '<path d="M23 6l-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>',
    down: '<path d="M23 18l-9.5-9.5-5 5L1 6"/><path d="M17 18h6v-6"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z"/>',
    cloud: '<path d="M18 10h-1.3A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/>',
    wind: '<path d="M9.6 4.6A2 2 0 1 1 11 8H2M12.6 19.4A2 2 0 1 0 14 16H2M17.7 7.7A2.5 2.5 0 1 1 19.5 12H2"/>',
    thermo: '<path d="M14 14.8V4a2 2 0 0 0-4 0v10.8a4 4 0 1 0 4 0z"/>',
    mountain: '<path d="M8 3l4 8 5-5 5 15H2z"/>',
    leaf: '<path d="M11 20A7 7 0 0 1 4 13c0-6 7-10 16-10 0 9-4 16-10 16zM4 21c3-5 6-8 10-10"/>',
    pin: '<path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>',
    scale: '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
    bolt: '<path d="M13 2L3 14h9l-1 8 10-12h-9z"/>',
    bus: '<rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M8 18v3M16 18v3"/>',
    plane: '<path d="M2 16l20-6-20-6 4 6z"/><path d="M6 10h16"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4M8 22h8"/>',
    megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h3l6 5V5L7 10H4a1 1 0 0 0-1 1zM17 8a5 5 0 0 1 0 8"/>',
    clip: '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 2h6v4H9zM9 12h6M9 16h4"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>',
    spark: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
    brief: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/>',
    map: '<path d="M1 6v16l7-4 8 4 7-4V2l-7 4-8-4z"/><path d="M8 2v16M16 6v16"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
    shoe: '<path d="M2 16h20v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM2 16l1-9 5 2 3 3 7 1a4 4 0 0 1 4 3"/>',
    battery: '<rect x="1" y="6" width="18" height="12" rx="2"/><path d="M23 13v-2M5 10v4"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 8h.01M16 16h.01M12 12h.01"/>',
    bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2z"/>',
    unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.5-2"/>',
    gift: '<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M12 8v13M3 12h18M12 8S10 3 7.5 3a2.5 2.5 0 0 0 0 5M12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    car: '<path d="M5 17h14M3 17v-5l2-5h14l2 5v5M7 17v2M17 17v2"/><circle cx="7.5" cy="13.5" r=".5"/><circle cx="16.5" cy="13.5" r=".5"/>',
    camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
    ban: '<circle cx="12" cy="12" r="10"/><path d="M4.9 4.9l14.2 14.2"/>',
    dot: '<circle cx="12" cy="12" r="4"/>'
  };
  UI.lineIcon = function (name, size) {
    const s = size || 20;
    return `<svg class="li" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.chev}</svg>`;
  };
  const NAV_ICON = {
    dashboard: 'home', inbox: 'inbox', schedule: 'cal', athsched: 'cal', racecenter: 'tv',
    roster: 'users', athroster: 'users', training: 'pulse', recruiting: 'target', athrecruit: 'target',
    portal: 'repeat', school: 'bldg', shop: 'bag', rankings: 'bars', news: 'news', history: 'clock',
    courses: 'flag', world: 'globe', settings: 'gear', leagueEditor: 'pen', saves: 'save', athlete: 'user', athclass: 'list',
    athlife: 'dollar', athcoach: 'whistle', athpoints: 'star', athgrad: 'cap'
  };
  UI.navLineIcon = (id, size) => UI.lineIcon(NAV_ICON[id] || 'chev', size);

  /* ---- Emoji on phones ----
   * The game's emoji (and its art icons) become these line icons when an
   * emoji is alone in an icon slot; inline emoji are dropped (icons.js does
   * the swapping, asking here which icon fits and whether the phone layout
   * is on). Avatars and the title screen's runner crest are left alone. */
  const ICON_LINE = {
    trophy: 'trophy', crown: 'trophy', goat: 'trophy',
    star: 'star', 'star-glow': 'star', party: 'star', ticket: 'star',
    medal: 'medal', 'medal-honor': 'medal',
    'finish-flag': 'flag', 'flag-red': 'flag', 'flag-no': 'flag',
    target: 'target', runner: 'racer', shoe: 'shoe', singlet: 'shoe', stopwatch: 'clock', hourglass: 'clock', clock: 'clock',
    institution: 'bldg', school: 'bldg', house: 'bldg', stadium: 'bldg', crane: 'bldg', door: 'bldg', chair: 'bldg',
    'grad-cap': 'cap', teacher: 'cap', books: 'book', 'book-open': 'book', scroll: 'book', writing: 'clip',
    cap: 'brief', tie: 'brief', briefcase: 'brief',
    'chart-up': 'up', 'arrow-up': 'up', 'chart-down': 'down', 'triangle-down': 'down', 'arrow-down': 'down',
    'chart-bars': 'bars', signal: 'bars', slider: 'gear', gear: 'gear', hammer: 'gear',
    clipboard: 'clip', 'card-index': 'clip', 'folder-open': 'clip', ruler: 'clip',
    newspaper: 'news', calendar: 'cal', 'calendar-spiral': 'cal',
    phone: 'phone', megaphone: 'megaphone', mic: 'mic', speech: 'chat', inbox: 'inbox', outbox: 'inbox',
    satellite: 'tv', tv: 'tv', desktop: 'tv', floppy: 'save',
    'fast-forward': 'ffwd', skip: 'ffwd', pause: 'play', refresh: 'repeat', repeat: 'repeat', check: 'check',
    question: 'info', exclaim: 'alert', warning: 'alert', siren: 'alert', hand: 'alert', skull: 'alert',
    lock: 'lock', unlock: 'unlock', magnifier: 'search', 'pin-round': 'pin', pushpin: 'pin',
    trash: 'trash', broom: 'trash', cart: 'bag', bolt: 'bolt', swords: 'bolt', fire: 'flame',
    bed: 'battery', sleep: 'battery', yawn: 'battery', battery: 'battery', 'battery-low': 'battery',
    bandage: 'medic', crutch: 'medic', stethoscope: 'medic', ambulance: 'medic', thermometer: 'thermo',
    lungs: 'pulse', lifter: 'pulse',
    grimace: 'heart', hot: 'thermo', cold: 'thermo', worried: 'heart', 'heart-broken': 'heart',
    wave: 'user', handshake: 'users', hug: 'users', people: 'users',
    luggage: 'bus', bus: 'bus', map: 'map', road: 'map', plane: 'plane', rocket: 'plane',
    globe: 'globe', 'earth-americas': 'globe', 'earth-africa': 'globe',
    sun: 'sun', sunrise: 'sun', moon: 'moon', rain: 'cloud', snowflake: 'cloud', wind: 'wind',
    mountain: 'mountain', rock: 'mountain', seedling: 'leaf', tree: 'leaf',
    'money-bag': 'dollar', 'money-wings': 'dollar', dollar: 'dollar', dice: 'dice',
    palette: 'spark', puzzle: 'spark', bulb: 'bulb', telescope: 'eye', scales: 'scale',
    // status dots carry their colour: keep the art
    'dot-orange': null, 'dot-green': null,
    // Honours and championships keep their emoji on phones (as in the
    // desktop game): the three championship trophies, the trophy, medals
    // for winning and placing, and the All-American flag.
    'trophy-national': null, 'trophy-conference': null, 'trophy-regional': null,
    'medal-gold': null, 'medal-silver': null, 'flag-us': null
  };
  // Emoji the art set doesn't cover, by the character itself.
  const CHAR_LINE = {
    '🛍': 'bag', '📱': 'phone', '📲': 'phone', '📵': 'phone', '🤔': 'info', '📝': 'clip', '🧾': 'clip', '🗒': 'clip',
    '🧠': 'bulb', '⛔': 'ban', '🚫': 'ban', '❌': 'x', '✖': 'x', '🛫': 'plane', '🧭': 'map', '🚗': 'car', '🚙': 'car',
    '📸': 'camera', '🎥': 'camera', '🎬': 'camera', '⌚': 'clock', '⏰': 'clock', '📨': 'mail', '💌': 'mail',
    '🏡': 'bldg', '🏢': 'bldg', '🏔': 'mountain', '🏕': 'mountain', '⛺': 'mountain', '🎁': 'gift', '💊': 'medic', '💉': 'medic',
    '🩸': 'medic', '🤕': 'medic', '💆': 'heart', '🧘': 'heart', '💕': 'heart', '💞': 'heart', '💛': 'heart', '🎤': 'mic',
    '🎧': 'mic', '🛠': 'gear', '🧰': 'gear', '🎒': 'bag', '✨': 'spark', '💪': 'pulse', '🔍': 'search',
    '🛡': 'lock', '🗞': 'news', '💻': 'tv', '📦': 'gift', '🔬': 'eye', '🧬': 'pulse', '🫀': 'heart', '🪪': 'user', '🍀': 'leaf',
    '🍂': 'leaf', '🌴': 'leaf'
  };
  window.XCD.icons && Object.assign(window.XCD.icons, {
    lineFor(key) {
      if (Object.prototype.hasOwnProperty.call(ICON_LINE, key)) {
        const n = ICON_LINE[key];
        return n === null ? 'KEEP' : `<svg class="li li-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
      }
      if (String(key).replace(/\uFE0F/g, '') === '🥉') return 'KEEP';
      const n = CHAR_LINE[String(key).replace(/\uFE0F/g, '')];
      if (!n) return '';
      return `<svg class="li li-auto" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
    },
    phoneMode(el) {
      if (!UI.isMobile || !UI.isMobile()) return false;
      // Pop-ups and the intro story cards keep their emoji on phones too.
      return !el.closest('.hero-crest, svg.avatar, [data-keep-emoji], #tutorial-overlay, .modal');
    }
  });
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
    // League Editor leads the footer on its own row (easy to find), then
    // Settings and Save / Load side by side.
    const gameItems = navItems.filter((n) => n.group === 'game')
      .sort((x, y) => (y.id === 'leagueEditor') - (x.id === 'leagueEditor'));
    const foot = `<div class="md-foot">
        ${gameItems.map((n) => `<button class="nav-item md-footbtn${n.id === 'leagueEditor' ? ' md-wide' : ''} ${cur === n.id ? 'active' : ''}" data-nav="${n.id}"><span class="icon">${UI.navLineIcon(n.id, 18)}</span><span class="ni-label">${esc(n.label)}</span></button>`).join('')}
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

  /* --------------------------- condensed filters --------------------------- */
  // A toolbar holding two or more filter drop-downs (World's division and
  // conference, Recruit Rankings' state, stars and source, the GOAT list's
  // three...) shows one "Filter" button beside its search box instead of a
  // stack of selects (the approved mockup). The button opens a bottom sheet
  // with every filter; its badge counts the ones set. The original selects
  // stay in the page, hidden, and still run the screen's own filter code:
  // the sheet's controls set them and fire their change event.
  const FSEL = 'select.search-input:not([data-sort-select]):not([data-load]):not([data-day])';
  function filterGroups(root) {
    const parents = new Set();
    root.querySelectorAll(FSEL).forEach((s) => { if (s.parentElement) parents.add(s.parentElement); });
    return [...parents].filter((p) => p.querySelectorAll(`:scope > ${FSEL}`).length >= 2 && !p.closest('.modal, #m-filter-sheet'));
  }
  const nameFor = (sel) => {
    const lab = sel.getAttribute('aria-label') || sel.title;
    if (lab) return lab;
    const first = sel.options[0] ? sel.options[0].textContent.trim() : '';
    const m = /^All\s+(.+)$/i.exec(first);
    if (m) return m[1][0].toUpperCase() + m[1].slice(1);
    const id = (sel.id || '').replace(/-?filter$/, '').replace(/^[a-z]+-/, '');
    return id ? id[0].toUpperCase() + id.slice(1) : 'Filter';
  };
  const activeCount = (sels) => sels.filter((s) => s.selectedIndex > 0).length;
  let sheetGroupKey = null;
  function groupKey(p) {
    const all = filterGroups(document.getElementById('screen-container') || document.body);
    return `${UI.state && UI.state.currentScreen}:${all.indexOf(p)}`;
  }
  function condenseFilters(root) {
    const sc = root.querySelector ? (root.id === 'screen-container' ? root : root.querySelector('#screen-container')) : null;
    if (!sc) return;
    filterGroups(sc).forEach((p) => {
      const sels = [...p.querySelectorAll(`:scope > ${FSEL}`)];
      p.classList.add('m-fgroup');
      sels.forEach((s) => s.classList.add('m-fsel-hidden'));
      let btn = p.querySelector(':scope > .m-filter-btn');
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn m-filter-btn';
        btn.addEventListener('click', () => openFilterSheet(p));
        const search = p.querySelector(':scope > input.search-input, :scope > input[type="search"]');
        (search || sels[sels.length - 1]).insertAdjacentElement('afterend', btn);
      }
      const n = activeCount(sels);
      const html = `${UI.lineIcon('list', 16)}<span>Filter</span>${n ? `<span class="m-fcount">${n}</span>` : ''}`;
      if (btn.innerHTML !== html) btn.innerHTML = html;
      btn.setAttribute('aria-label', `Filters${n ? `, ${n} set` : ''}`);
    });
    if (sheetGroupKey) syncFilterSheet();
  }
  function closeFilterSheet() {
    const sh = document.getElementById('m-filter-sheet');
    sheetGroupKey = null;
    if (sh) { sh.classList.add('closing'); setTimeout(() => sh.remove(), 180); }
  }
  UI.closeFilterSheet = closeFilterSheet;
  function currentGroup() {
    if (!sheetGroupKey) return null;
    const sc = document.getElementById('screen-container');
    if (!sc) return null;
    const [screen, idx] = sheetGroupKey.split(':');
    if (screen !== String(UI.state && UI.state.currentScreen)) return null;
    return filterGroups(sc)[Number(idx)] || null;
  }
  function openFilterSheet(p) {
    closeFilterSheet();
    sheetGroupKey = groupKey(p);
    const sels = [...p.querySelectorAll(`:scope > ${FSEL}`)];
    const sh = document.createElement('div');
    sh.id = 'm-filter-sheet';
    sh.innerHTML = `<div class="mf-scrim" data-mf-close></div>
      <div class="mf-panel" role="dialog" aria-label="Filters">
        <div class="sheet-grip"></div>
        <div class="mf-head"><b>Filters</b><button class="m-iconbtn" data-mf-close aria-label="Close">${UI.lineIcon('x', 20)}</button></div>
        <div class="mf-rows">${sels.map((s, i) => `<label class="mf-row"><span>${Utils.escapeHtml(nameFor(s))}</span>
          <select class="search-input" data-mf="${i}">${s.innerHTML}</select></label>`).join('')}</div>
        <div class="mf-foot"><button class="btn" data-mf-reset>Reset</button><button class="btn primary" data-mf-close>Done</button></div>
      </div>`;
    document.body.appendChild(sh);
    sh.querySelectorAll('[data-mf]').forEach((proxy) => {
      proxy.value = sels[Number(proxy.dataset.mf)].value;
      proxy.addEventListener('change', () => {
        const g = currentGroup();
        const orig = g && g.querySelectorAll(`:scope > ${FSEL}`)[Number(proxy.dataset.mf)];
        if (!orig) return;
        orig.value = proxy.value;
        orig.dispatchEvent(new Event('change', { bubbles: true }));
        orig.dispatchEvent(new Event('input', { bubbles: true }));
        setTimeout(() => { condenseFilters(document.body); }, 60);
      });
    });
    sh.querySelectorAll('[data-mf-close]').forEach((b) => b.addEventListener('click', closeFilterSheet));
    sh.querySelector('[data-mf-reset]').addEventListener('click', () => {
      // One filter at a time, each after the screen has redrawn from the last.
      const step = () => {
        const g = currentGroup();
        if (!g) return;
        const orig = [...g.querySelectorAll(`:scope > ${FSEL}`)].find((s) => s.selectedIndex > 0);
        if (!orig) { condenseFilters(document.body); return; }
        orig.selectedIndex = 0;
        orig.dispatchEvent(new Event('change', { bubbles: true }));
        setTimeout(step, 40);
      };
      step();
    });
  }
  // After the screen redraws from a filter change, the sheet's controls
  // follow the screen's (new) selects: same values, same choices.
  function syncFilterSheet() {
    const sh = document.getElementById('m-filter-sheet');
    const g = currentGroup();
    if (!sh || !g) { if (sh && !g) closeFilterSheet(); return; }
    const sels = [...g.querySelectorAll(`:scope > ${FSEL}`)];
    sh.querySelectorAll('[data-mf]').forEach((proxy) => {
      const orig = sels[Number(proxy.dataset.mf)];
      if (!orig || document.activeElement === proxy) return;
      if (proxy.innerHTML !== orig.innerHTML) proxy.innerHTML = orig.innerHTML;
      if (proxy.value !== orig.value) proxy.value = orig.value;
    });
  }
  UI.condenseFilters = condenseFilters;

  /* --------------------------- fit tile numbers --------------------------- */
  // Stat tiles are narrow on a phone (four to a row). A value too wide for
  // its tile ("Uncommitted", "$104.3k") steps its font down until it fits,
  // instead of breaking mid-word or spilling out. Runs after any redraw
  // (screens redraw themselves on a tab or filter change) and in pop-ups.
  // Phone sliders paint their filled part from --fill (the track is a
  // gradient), kept in step as the slider moves.
  function setFill(r) {
    const min = Number(r.min || 0), max = Number(r.max || 100), v = Number(r.value);
    const pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
    r.style.setProperty('--fill', `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`);
  }
  function activeTabsInView(root) {
    if (!UI.isMobile()) return;
    root.querySelectorAll('#screen-container .pill-tabs').forEach((t) => {
      const a = t.querySelector('button.active');
      if (!a || t.dataset.mActiveSeen === a.textContent) return;
      t.dataset.mActiveSeen = a.textContent;
      const box = t.scrollWidth > t.clientWidth ? t : (t.parentElement && t.parentElement.scrollWidth > t.parentElement.clientWidth ? t.parentElement : null);
      if (!box) return;
      const ar = a.getBoundingClientRect(), br = box.getBoundingClientRect();
      if (ar.left < br.left || ar.right > br.right) box.scrollLeft += (ar.left + ar.width / 2) - (br.left + br.width / 2);
    });
  }
  function fillRanges(root) {
    if (!UI.isMobile()) return;
    root.querySelectorAll('input[type="range"]').forEach(setFill);
  }
  document.addEventListener('input', (e) => { if (e.target && e.target.matches && e.target.matches('input[type="range"]')) setFill(e.target); }, true);
  document.addEventListener('change', (e) => { if (e.target && e.target.matches && e.target.matches('input[type="range"]')) setFill(e.target); }, true);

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
    requestAnimationFrame(() => { fitQueued = false; condenseFilters(document.body); fitValues(document.body); fillRanges(document.body); activeTabsInView(document.body); });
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
