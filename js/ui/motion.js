/*
 * Phone motion and haptics.
 *
 * Everything here runs only at phone width (UI.isMobile()); desktop is left
 * exactly as it was. Reduce Motion turns the movement off (haptics stay, as
 * on iOS itself). Haptics fire only inside the iPhone app, through the
 * Capacitor Haptics plugin; a browser gets the motion with no vibration.
 *
 *   - Press feedback: anything tappable presses in and springs back.
 *   - Sliding tabs: the active pill glides to the tab you picked.
 *   - Numbers: stat tiles count up when a screen opens, and pop when a value
 *     changes in place (buying something, a new week).
 *   - Bars and rings fill from empty when a screen or pop-up opens (CSS).
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  const UI = (window.XCD.ui = window.XCD.ui || {});

  const phone = () => !!(UI.isMobile && UI.isMobile());
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const calm = () => !!(mq && mq.matches);

  /* ------------------------------- haptics ------------------------------- */
  let plugin = null;
  function haptics() {
    if (plugin !== null) return plugin;
    const C = window.Capacitor;
    plugin = false;
    try {
      if (C && C.isNativePlatform && C.isNativePlatform()) {
        plugin = (C.Plugins && C.Plugins.Haptics) || (C.registerPlugin ? C.registerPlugin('Haptics') : false);
      }
    } catch (_) { plugin = false; }
    return plugin;
  }
  const safe = (fn) => { const h = haptics(); if (!h) return; try { const r = fn(h); if (r && r.catch) r.catch(() => {}); } catch (_) { /* optional */ } };
  let lastBuzz = 0;
  const gap = (ms) => { const now = Date.now(); if (now - lastBuzz < ms) return false; lastBuzz = now; return true; };
  const H = {
    tap() { if (gap(40)) safe((h) => h.impact({ style: 'LIGHT' })); },
    thud() { if (gap(40)) safe((h) => h.impact({ style: 'MEDIUM' })); },
    select() { if (gap(30)) safe((h) => h.selectionChanged ? h.selectionChanged() : h.impact({ style: 'LIGHT' })); },
    success() { safe((h) => h.notification({ type: 'SUCCESS' })); },
    warning() { safe((h) => h.notification({ type: 'WARNING' })); },
    error() { safe((h) => h.notification({ type: 'ERROR' })); }
  };
  UI.haptic = H;

  /* ---------------------------- press feedback --------------------------- */
  // The pressable thing is the nearest element the page marks with a pointer
  // cursor (every button, row, card and chip that does something), so new
  // screens get the feel without a list to keep up to date.
  const SKIP = 'input, select, textarea, .m-noPress, [disabled], .disabled';
  function pressable(target) {
    let el = target && target.nodeType === 1 ? target : target && target.parentElement;
    for (let i = 0; el && el !== document.body && i < 8; i += 1, el = el.parentElement) {
      if (el.matches(SKIP)) return null;
      if (el.matches('button, a[href], [role="button"], label') || getComputedStyle(el).cursor === 'pointer') return el;
    }
    return null;
  }
  let pressed = null, startX = 0, startY = 0;
  const release = () => {
    if (!pressed) return;
    const el = pressed; pressed = null;
    el.classList.remove('m-pressed');
    el.classList.add('m-release');
    setTimeout(() => el.classList.remove('m-release'), 380);
  };
  document.addEventListener('touchstart', (e) => {
    if (!phone() || e.touches.length > 1) return;
    const el = pressable(e.target);
    if (!el || el.classList.contains('m-fab')) return;
    release();
    // Something already moved by a transform (a centred badge, the race
    // button) keeps its own press style.
    el.classList.remove('m-release');
    if (getComputedStyle(el).transform !== 'none') return;
    pressed = el; startX = e.touches[0].clientX; startY = e.touches[0].clientY;
    const r = el.getBoundingClientRect();
    el.classList.toggle('m-press-wide', r.width > 240 || r.height > 120 || el.tagName === 'TR');
    el.classList.remove('m-release');
    el.classList.add('m-pressed');
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!pressed) return;
    const t = e.touches[0];
    if (t && (Math.abs(t.clientX - startX) > 8 || Math.abs(t.clientY - startY) > 8)) {
      pressed.classList.remove('m-pressed'); pressed = null;
    }
  }, { passive: true });
  document.addEventListener('touchend', release, { passive: true });
  document.addEventListener('touchcancel', release, { passive: true });

  /* -------------------------- haptics on actions ------------------------- */
  const TABS = '.pill-tabs button, .pc-tabs button, .ms-seg button, .m-seg button';
  document.addEventListener('click', (e) => {
    if (!phone()) return;
    const t = e.target.nodeType === 1 ? e.target : e.target.parentElement;
    if (!t || !t.closest) return;
    const tab = t.closest(TABS);
    if (tab) { if (!tab.classList.contains('active')) { H.select(); slideFrom(tab); } return; }
    if (t.closest('.m-fab, [data-sim], .sim-option, #race-advance, .btn.primary')) { H.thud(); return; }
    if (t.closest('input[type="checkbox"], input[type="radio"], label')) { H.select(); return; }
    if (t.closest('button, .btn, a[href], [role="button"]') || pressable(t)) H.tap();
  }, true);
  // Sliders tick as they move, every tenth of the way.
  const lastStep = new WeakMap();
  document.addEventListener('input', (e) => {
    const el = e.target;
    if (!phone() || !el || el.type !== 'range') return;
    const min = +el.min || 0, max = +el.max || 100, step = Math.floor(((+el.value - min) / ((max - min) || 1)) * 10);
    if (lastStep.get(el) !== step) { lastStep.set(el, step); H.select(); }
  }, true);
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (phone() && el && el.tagName === 'SELECT') H.select();
  }, true);

  // Toasts and pop-ups: a buzz that matches what happened.
  const wrap = (name, fn) => {
    const base = UI[name];
    if (typeof base !== 'function' || base.mWrapped) return;
    UI[name] = function (...args) { const r = base.apply(this, args); try { if (phone()) fn(...args); } catch (_) { /* optional */ } return r; };
    UI[name].mWrapped = true;
  };
  const hook = () => {
    wrap('toast', (msg, type) => { if (type === 'success') H.success(); else if (type === 'error') H.error(); else if (type === 'warning') H.warning(); });
    wrap('showModal', () => H.tap());
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hook); else hook();
  window.addEventListener('load', hook);

  /* ----------------------------- sliding tabs ---------------------------- */
  // A tab tap usually redraws the screen, so the old tab bar is gone by the
  // time the new one shows. Remember where the pill was, then glide a pill
  // from there to the new active tab in the bar that sits in the same place.
  let slide = null;
  function slideFrom(tab) {
    if (calm()) return;
    const group = tab.parentElement;
    const on = group && group.querySelector(':scope > button.active');
    if (!on) return;
    const g = group.getBoundingClientRect(), a = on.getBoundingClientRect();
    slide = { gx: g.left, gy: g.top, x: a.left - g.left + group.scrollLeft, w: a.width, h: a.height, y: a.top - g.top, at: Date.now() };
    requestAnimationFrame(() => requestAnimationFrame(runSlide));
  }
  function runSlide() {
    const s = slide; slide = null;
    if (!s || Date.now() - s.at > 900) return;
    let best = null;
    document.querySelectorAll('.pill-tabs, .pc-tabs, .ms-seg, .m-seg').forEach((g) => {
      const r = g.getBoundingClientRect();
      if (Math.abs(r.left - s.gx) < 8 && Math.abs(r.top - s.gy) < 8) best = g;
    });
    if (!best) return;
    const on = best.querySelector(':scope > button.active');
    if (!on) return;
    const g = best.getBoundingClientRect(), a = on.getBoundingClientRect();
    const toX = a.left - g.left + best.scrollLeft;
    if (Math.abs(toX - s.x) < 2) return;
    const pill = document.createElement('span');
    pill.className = 'm-tab-pill';
    pill.style.cssText = `left:0;top:${s.y}px;width:${s.w}px;height:${s.h}px;transform:translateX(${s.x}px);`;
    best.classList.add('m-tab-sliding');
    best.appendChild(pill);
    pill.getBoundingClientRect();
    pill.style.transform = `translateX(${toX}px)`;
    pill.style.width = `${a.width}px`;
    pill.style.top = `${a.top - g.top}px`;
    pill.style.height = `${a.height}px`;
    const done = () => { best.classList.remove('m-tab-sliding'); pill.remove(); };
    pill.addEventListener('transitionend', (e) => { if (e.propertyName === 'transform') done(); });
    setTimeout(done, 500);
  }

  /* ------------------------------- numbers ------------------------------- */
  // Stat tile values count up when a screen opens, and pop (and count from
  // the old value) when they change in place. Only plain numbers and money
  // count; times, ranks and text are left as they are.
  const NUM = /^(\$?)(\d{1,3}(?:,\d{3})+|\d+)$/;
  const seen = new Map();
  const fmt = (n, cur, comma) => cur + (comma ? Math.round(n).toLocaleString('en-US') : String(Math.round(n)));
  function countUp(el, node, from, to, cur, comma) {
    const t0 = performance.now(), dur = Math.min(700, 360 + Math.abs(to - from) * 2);
    el.dataset.mCounting = '1';
    const step = (now) => {
      if (!el.isConnected) return;
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      node.data = fmt(from + (to - from) * e, cur, comma);
      if (p < 1) requestAnimationFrame(step); else { node.data = fmt(to, cur, comma); delete el.dataset.mCounting; }
    };
    requestAnimationFrame(step);
  }
  // Each visit to a screen keeps its own record of the values it showed. A
  // new visit counts up from zero; a redraw of the same screen (a purchase, a
  // tab, a new week) keeps the record, so only values that changed move.
  let curScreen = null, curSeen = new Map();
  const modalSeen = new WeakMap();
  function numbers(root) {
    if (calm()) return;
    const screen = root.querySelector('#screen-container > .screen');
    if (screen && screen !== curScreen) {
      if (!screen.classList.contains('screen-redraw')) curSeen = new Map();
      curScreen = screen;
    }
    root.querySelectorAll('#screen-container .stat-tile .value, .modal .stat-tile .value').forEach((el, i) => {
      if (el.dataset.mNum || el.dataset.mCounting) return;
      el.dataset.mNum = '1';
      // The number may sit in a colour span; it must be the tile's only text.
      const texts = [];
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) if (n.data.trim()) texts.push(n);
      if (texts.length !== 1) return;
      const node = texts[0];
      const m = node.data.trim().match(NUM);
      if (!m) return;
      const to = parseInt(m[2].replace(/,/g, ''), 10);
      const modal = el.closest('.modal');
      let seen = curSeen;
      if (modal) { seen = modalSeen.get(modal); if (!seen) { seen = new Map(); modalSeen.set(modal, seen); } }
      const tile = el.closest('.stat-tile');
      const label = ((tile && tile.querySelector('.label')) || {}).textContent || `#${i}`;
      const prev = seen.get(label);
      seen.set(label, to);
      node.data = node.data.trim();
      if (prev != null && prev !== to) {
        el.classList.remove('m-bump'); el.getBoundingClientRect(); el.classList.add('m-bump');
        countUp(el, node, prev, to, m[1], m[2].includes(','));
      } else if (prev == null && to > 0) {
        countUp(el, node, 0, to, m[1], m[2].includes(','));
      }
    });
  }

  let queued = false;
  const tick = () => {
    if (queued || !phone()) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; try { numbers(document); } catch (_) { /* never block a render */ } });
  };
  if (window.MutationObserver) {
    const start = () => new MutationObserver(tick).observe(document.body, { childList: true, subtree: true });
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }
})();
