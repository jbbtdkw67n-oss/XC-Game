/*
 * Boot: render the main menu (or restore nothing — loading is explicit
 * from the menu so the player always chooses their dynasty).
 */
(function () {
  /*
   * Scrolling tab rows (.pill-tabs) keep their chosen tab in view. On a
   * phone a long row scrolls sideways; picking a tab near the end re-renders
   * the screen, and the new row would start scrolled back to the beginning
   * with the active tab out of sight. Each newly drawn row scrolls just far
   * enough to show its active tab (rows already on screen are left alone,
   * so a row the player is swiping is never pulled back).
   */
  function revealActiveTabs() {
    document.querySelectorAll('.pill-tabs:not([data-tabs-shown])').forEach((row) => {
      row.setAttribute('data-tabs-shown', '1');
      if (row.scrollWidth <= row.clientWidth + 1) return;
      const active = row.querySelector('button.active, [aria-selected="true"]');
      if (!active) return;
      const left = active.getBoundingClientRect().left - row.getBoundingClientRect().left + row.scrollLeft;
      const right = left + active.offsetWidth;
      if (left < row.scrollLeft || right > row.scrollLeft + row.clientWidth) {
        row.scrollLeft = Math.max(0, left - (row.clientWidth - active.offsetWidth) / 2);
      }
    });
  }
  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; revealActiveTabs(); });
  };

  document.addEventListener('DOMContentLoaded', () => {
    window.XCD.ui.renderShell();
    if (window.MutationObserver) new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    schedule();
  });
})();
