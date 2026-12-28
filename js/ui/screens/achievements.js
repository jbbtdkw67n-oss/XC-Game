/*
 * Achievements screen — the dynasty's trophy case, split by way of play:
 * Coach Mode (22) and Athlete Mode (15). Opens on the tab for the mode you
 * are playing now. Every tile shows what it takes, and either the season it
 * was earned or how close you are.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const A = () => window.XCD.engine.Achievements;

  let tab = null; // 'coach' | 'athlete' (null = the mode you're playing)

  const fmtNum = (n) => (n >= 10000 ? Math.round(n).toLocaleString() : String(Math.round(n)));

  function tileHtml(game, def, got) {
    const prog = A().progress(game, def);
    let status;
    if (got) {
      status = `<div class="ach-status done">✓ Unlocked${got.caughtUp ? '' : ` · ${got.y}, week ${got.w}`}</div>`;
    } else if (prog) {
      const pct = prog.need ? (prog.have / prog.need) * 100 : 0;
      status = `<div class="ach-status">${UI.meter(pct)}<span class="ach-count">${fmtNum(prog.have)} / ${fmtNum(prog.need)}</span></div>`;
    } else {
      status = '<div class="ach-status locked">🔒 Locked</div>';
    }
    return `<div class="ach-tile${got ? ' unlocked' : ''}" data-ach="${def.id}">
      <div class="ach-icon" aria-hidden="true" data-keep-emoji>${def.icon}</div>
      <div class="ach-text">
        <div class="ach-name">${Utils.escapeHtml(def.name)}</div>
        <div class="ach-desc">${Utils.escapeHtml(def.desc)}</div>
        ${status}
      </div>
    </div>`;
  }

  function render(container) {
    const game = UI.state.game;
    if (!A()) { container.innerHTML = UI.screenTitle('Achievements'); return; }
    // A quick catch-up so the page is never behind the week's results.
    try { A().check(game); } catch (e) { /* best-effort */ }
    const athleteNow = !!(game.isAthlete && game.isAthlete());
    if (!tab) tab = athleteNow ? 'athlete' : 'coach';
    const sum = A().summary(game);
    const u = A().unlocked(game);
    const list = tab === 'coach' ? A().COACH : A().ATHLETE;
    const part = sum[tab];
    const total = sum.coach.done + sum.athlete.done;
    const all = sum.coach.total + sum.athlete.total;

    // Unlocked first, then the closest to done, then the rest in list order.
    const order = list.map((d, i) => {
      const p = A().progress(game, d);
      return { d, i, got: u[d.id], near: p ? p.have / p.need : 0 };
    }).sort((x, y) => (!!y.got - !!x.got) || (y.near - x.near) || (x.i - y.i));

    const note = tab === 'coach'
      ? (game.playerCoachId ? '' : '<div class="ach-note">Coach achievements count once your runner graduates and takes a coaching job.</div>')
      : (game.athleteCareer ? '' : '<div class="ach-note">Athlete achievements are earned in an Athlete Career. Start one from the main menu.</div>');

    container.innerHTML = `
      <div class="screen-header">${UI.screenTitle('Achievements', `${total} of ${all} unlocked in this dynasty`)}</div>
      <div class="pill-tabs ach-tabs" role="tablist">
        <button data-ach-tab="coach" class="${tab === 'coach' ? 'active' : ''}" aria-pressed="${tab === 'coach'}">🧢 Coach Mode <span class="pill-count">${sum.coach.done}/${sum.coach.total}</span></button>
        <button data-ach-tab="athlete" class="${tab === 'athlete' ? 'active' : ''}" aria-pressed="${tab === 'athlete'}">🏃 Athlete Mode <span class="pill-count">${sum.athlete.done}/${sum.athlete.total}</span></button>
      </div>
      <div class="card ach-card">
        <div class="ach-head">
          ${UI.meterStat(tab === 'coach' ? 'Coach Mode' : 'Athlete Mode', `${part.done} / ${part.total}`, UI.meter(part.total ? (part.done / part.total) * 100 : 0))}
        </div>
        ${note}
        <div class="ach-grid">${order.map((o) => tileHtml(game, o.d, o.got)).join('')}</div>
      </div>`;

    container.querySelectorAll('[data-ach-tab]').forEach((b) => {
      b.addEventListener('click', () => { tab = b.dataset.achTab; render(container); });
    });
  }

  function reset() { tab = null; }

  // Toast anything unlocked since the last screen draw (called by the shell).
  UI.announceAchievements = function (game) {
    if (!game || !A()) return;
    let fresh = [];
    try { fresh = A().takeFresh(game); } catch (e) { fresh = []; }
    fresh.slice(0, 3).forEach((def, i) => {
      setTimeout(() => UI.toast(`${def.icon} Achievement unlocked: ${def.name}`, 'success', 4200), i * 600);
    });
    if (fresh.length > 3) setTimeout(() => UI.toast(`+${fresh.length - 3} more achievements unlocked`, 'success', 4200), 1800);
  };

  UI.screens.achievements = { render, reset };
})();
