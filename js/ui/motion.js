/*
 * Phone motion and haptics.
 *
 * Everything here runs only at phone width (UI.isMobile()); desktop is left
 * exactly as it was. Reduce Motion turns the movement off (haptics stay, as
 * on iOS itself). Haptics fire only inside the iPhone app, through the
 * Capacitor Haptics plugin; a browser gets the motion with no vibration.
 *
 *   - Press feedback: anything tappable presses in and springs back.
 *   (The drawer slide and the screen fade-in live in mobile.css / main.css.)
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  const UI = (window.XCD.ui = window.XCD.ui || {});

  const phone = () => !!(UI.isMobile && UI.isMobile());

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
    if (tab) { if (!tab.classList.contains('active')) H.select(); return; }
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
})();
