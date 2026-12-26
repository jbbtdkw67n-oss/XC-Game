/*
 * XC Dynasty - Athlete Career, Phase 6: the Dynasty Points screen.
 *
 *   - Your balance, what you've earned and spent, and what your saved points
 *     will be worth as a coach
 *   - Every physical and mental rating you can buy: its value, the price of
 *     the next point, and the ceiling your potential sets
 *   - What earns points, and a ledger of points earned and spent
 * Also: the points strip on My Runner.
 */
(function () {
  'use strict';
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const esc = (s) => Utils.escapeHtml(String(s == null ? '' : s));
  const P = () => window.XCD.engine.AthletePoints;

  function save(game) {
    if (UI.markChanged) UI.markChanged(); // the screen redraws when the pop-up closes
    try { window.XCD.engine.SaveManager.autoSave(game); } catch (e) { /* best-effort */ }
  }

  function tile(label, value, sub) {
    return `<div class="stat-tile"><div class="label">${label}</div><div class="value ac-tile-val">${value}</div><div class="sub">${sub}</div></div>`;
  }

  function ratingRows(rows) {
    return rows.map((r) => `
      <div class="ac-pt-row${r.ok ? '' : ' locked'}">
        <div class="ac-pt-name"><b>${r.icon} ${esc(r.label)}</b><span class="ac-note">${esc(r.desc)}</span></div>
        <div class="ac-pt-val"><b>${r.value}</b><span class="ac-note">max ${r.cap}</span></div>
        <div class="ac-pt-buy">
          <button class="btn small ${r.ok ? 'primary' : ''}" data-ptbuy="${r.key}" ${r.ok ? '' : 'disabled'}>+1 · ${r.cost} pt${r.cost === 1 ? '' : 's'}</button>
          ${r.ok ? '' : `<span class="ac-why">${esc(r.reason)}</span>`}
        </div>
      </div>`).join('');
  }

  function render(container) {
    const game = UI.state.game;
    const E = P();
    const sum = E && E.summary(game);
    if (!sum) {
      container.innerHTML = `${UI.screenTitle('Dynasty Points')}<div class="card"><div class="ac-note">Your points show up here once your career begins.</div></div>`;
      return;
    }
    const rows = E.ratingsView(game);
    const guide = E.guide(game);
    const done = !E.active(game);
    container.innerHTML = `
      <div class="screen-header">${UI.screenTitle('Dynasty Points', Utils.formatDate(game.week, game.year))}</div>
      <div class="grid cols-4" style="margin-bottom:14px;">
        ${tile('Balance', `⭐ ${sum.balance}`, 'to spend or save')}
        ${tile('Earned', `${sum.earned}`, `${sum.thisSeason} this season`)}
        ${tile('Spent', `${sum.spent}`, 'on your ratings')}
        ${tile('As a Coach', `🏆 ${sum.coachValue}`, 'coach points if you save them')}
      </div>
      <div class="card ac-pt-intro">
        <div>Spend points to raise a rating by one, or save them. <b>Every point you haven't spent becomes one coach dynasty point</b> when you start coaching.</div>
        <div class="ac-note">Each point costs more the higher the rating goes, and your potential (${sum.potential}) sets the ceiling: a rating can only go a few points past it, and points can't lift your overall (${sum.overall}) above it.</div>
      </div>
      ${done ? '<div class="card"><div class="ac-note">Your running career is over. Your saved points wait for your coaching career.</div></div>' : ''}
      <div class="grid cols-2">
        <div>
          <div class="card"><div class="card-title"><h2>🏃 Physical</h2></div>${ratingRows(rows.filter((r) => r.group === 'physical'))}</div>
          <div class="card"><div class="card-title"><h2>🧠 Mental</h2></div>${ratingRows(rows.filter((r) => r.group === 'mental'))}</div>
        </div>
        <div>
          <div class="card"><div class="card-title"><h2>🏅 How You Earn Points</h2></div>
            <div class="ac-pt-guide">${guide.map((g) => `<div><span>${g.icon} ${esc(g.label)}</span><b>+${g.pts}</b></div>`).join('')}</div>
            <div class="ac-note" style="margin-top:6px;">Each honor pays once. Championship races pay through their honors.</div>
          </div>
          <div class="card"><div class="card-title"><h2>🧾 Ledger</h2></div>
            ${sum.log.length ? `<table class="data ac-ledger"><tbody>${sum.log.map((r) => `<tr><td>${r.y} · Wk ${r.w}</td><td>${r.icon || ''} ${esc(r.label)}</td><td class="num ${r.pts > 0 ? 'pos' : 'neg'}">${r.pts > 0 ? '+' : '−'}${Math.abs(r.pts)}</td></tr>`).join('')}</tbody></table>` : '<div class="ac-note">Nothing yet. Win races, earn honors, make the Dean\'s List.</div>'}
          </div>
        </div>
      </div>`;
    container.querySelectorAll('[data-ptbuy]').forEach((b) => b.addEventListener('click', () => {
      const r = E.buy(game, b.dataset.ptbuy);
      if (!r.ok) { UI.toast(r.message, 'error'); return; }
      save(game);
      UI.toast(`+1 · now ${r.value}`, 'success');
      UI.renderShell();
    }));
  }

  // The points strip on My Runner.
  UI.athletePointsStrip = function (game) {
    const E = P();
    const sum = E && E.active(game) ? E.summary(game) : null;
    if (!sum) return '';
    return `<div class="card ac-life-strip ac-points-strip">
      <div><span class="ac-note">Dynasty points</span><b>⭐ ${sum.balance}</b></div>
      <div><span class="ac-note">Earned</span><b>${sum.earned}</b></div>
      <div><span class="ac-note">This season</span><b>+${sum.thisSeason}</b></div>
      <div><span class="ac-note">As a coach</span><b>🏆 ${sum.coachValue}</b></div>
      <button class="btn small" data-go="athpoints">Points →</button>
    </div>`;
  };

  UI.screens.athpoints = { render };
})();
