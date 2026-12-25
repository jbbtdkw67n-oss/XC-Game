/*
 * XC Dynasty - Athlete Career, Phase 4: the Life & NIL screen, and the
 * decision pop-up.
 *
 *   - UI.athleteDecision(game): opens the pending dilemma as a modal. A
 *     choice shows its result (and what it changed) before closing.
 *   - A new dilemma opens as a pop-up after the week advances (chained onto
 *     UI.athletePopups); if a race broadcast was showing, it opens the next
 *     time you visit My Runner or Life & NIL.
 *   - The Life & NIL screen: money (balance, income, the ledger), fame and
 *     followers, the NIL shop, active perks, storylines, and past decisions.
 */
(function () {
  'use strict';
  const UI = window.XCD.ui;
  const esc = (s) => window.XCD.core.Utils.escapeHtml(String(s == null ? '' : s));
  const Life = () => window.XCD.engine.AthleteLife;
  const AC = () => window.XCD.data.ATHLETE_CAREER;
  const money = (n) => `$${Math.round(Math.abs(n || 0)).toLocaleString()}`;
  const signed = (n) => `${n < 0 ? '−' : '+'}${money(n)}`;
  const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

  function save(game) {
    try { window.XCD.engine.SaveManager.autoSave(game); } catch (e) { /* best-effort */ }
  }

  function refresh() {
    const cur = UI.state.currentScreen;
    if (cur === 'athlete' || cur === 'athlife') UI.renderShell();
  }

  /* ---------------- the decision pop-up ---------------- */
  function choiceBtn(c) {
    const cost = c.cost ? `<span class="ac-cost">${money(c.cost)}</span>` : c.deal ? `<span class="ac-cost ac-gain">+${money(c.deal)}</span>` : '';
    const pc = (c.pros || []).map((t) => `<span class="pc pro">+ ${esc(t)}</span>`).join('') + (c.cons || []).map((t) => `<span class="pc con">− ${esc(t)}</span>`).join('');
    const tilt = c.tilt ? `<span class="pc-tilt ${c.tilt.good ? 'good' : 'bad'}">${c.tilt.good ? '🍀' : '⚠️'} ${c.tilt.why.length ? `${esc(c.tilt.why.join(' and '))} ${c.tilt.good ? 'helps' : 'works against you'} here` : c.tilt.good ? 'Odds lean your way' : 'Odds lean against you'}</span>` : '';
    return `<button class="ac-dchoice${c.affordable ? '' : ' disabled'}" data-dchoice="${c.idx}" ${c.affordable ? '' : 'disabled'}>
      <b>${esc(c.label)}${c.risky ? ' <span class="pc-risk">🎲 risky</span>' : ''}</b>${cost}
      ${c.desc ? `<span class="ac-note pc-desc">${esc(c.desc)}</span>` : ''}${pc ? `<span class="pc-row">${pc}</span>` : ''}${tilt}
      ${c.affordable ? '' : '<span class="ac-note">Not enough money</span>'}
    </button>`;
  }

  UI.athleteDecision = function (game) {
    const v = Life().pendingView(game);
    if (!v) return false;
    Life().markShown(game);
    const ignored = v.choices[v.ignore];
    UI.showModal(`
      <div class="ac-popup-hero">${v.icon || '🤔'}</div>
      ${v.story ? `<div class="ac-story-tag">📖 ${esc(v.story)}</div>` : ''}
      <h2 style="text-align:center;">${esc(v.title)}</h2>
      <p class="ac-dtext">${esc(v.text)}</p>
      <div class="ac-dchoices">${v.choices.map(choiceBtn).join('')}</div>
      <div class="ac-note" style="text-align:center; margin-top:8px;">Undecided when the week advances: <b>${esc(ignored ? ignored.label : 'let it ride')}</b>.</div>
      <button class="btn" data-modal-close style="width:100%; margin-top:8px;">Decide later</button>`, (modal) => {
      modal.querySelectorAll('[data-dchoice]').forEach((b) => b.addEventListener('click', () => {
        const r = Life().resolve(game, Number(b.dataset.dchoice));
        if (!r.ok) { UI.toast(r.message, 'error'); return; }
        save(game);
        modal.innerHTML = `
          <div class="ac-popup-hero">${v.icon || '🤔'}</div>
          <h2 style="text-align:center;">${esc(v.title)}</h2>
          <p class="ac-dtext ac-dresult">${esc(r.text)}</p>
          ${r.lines.length ? `<div class="chip-row" style="justify-content:center;">${r.lines.map((l) => `<span class="soft-chip">${esc(l)}</span>`).join('')}</div>` : ''}
          <button class="btn primary" data-dresult-close style="width:100%; margin-top:12px;">Continue</button>`;
        modal.querySelector('[data-dresult-close]').addEventListener('click', () => { UI.closeModal(); refresh(); });
      }));
    });
    return true;
  };

  // Chain onto the recruitment pop-ups (js/ui/screens/athrecruit.js).
  const basePopups = UI.athletePopups;
  UI.athletePopups = function (game) {
    if (basePopups && basePopups(game)) return true;
    if (!game || !game.isAthlete || !game.isAthlete() || !Life().active(game)) return false;
    if (UI.state.currentScreen === 'racecenter') return false;
    const s = game.athleteCareer.social;
    if (s && s.pending && !s.pending.shown) return UI.athleteDecision(game);
    return false;
  };

  UI.athleteDecisionUnseen = function (game) {
    const s = game && game.athleteCareer && game.athleteCareer.social;
    return !!(s && s.pending && !s.pending.shown && Life().active(game));
  };

  // A decision that arrived during a race broadcast opens on the next visit.
  UI.athleteDecisionCatchUp = function (game) {
    const s = game && game.athleteCareer && game.athleteCareer.social;
    if (!s || !s.pending || s.pending.shown || document.getElementById('active-modal')) return;
    setTimeout(() => { if (!document.getElementById('active-modal')) UI.athleteDecision(game); }, 0);
  };

  // The decision card shown on My Runner and Life & NIL.
  UI.athleteDecisionCard = function (game) {
    const v = Life().pendingView(game);
    if (!v) return '';
    return `<div class="card ac-decision">
      <div class="card-title"><h2>${v.icon || '🤔'} ${esc(v.title)}</h2><button class="btn small primary" data-decide>Decide</button></div>
      ${v.story ? `<div class="ac-story-tag">📖 ${esc(v.story)}</div>` : ''}
      <div class="ac-note">${esc(v.text)}</div>
    </div>`;
  };

  // The money and fame strip on My Runner.
  UI.athleteLifeStrip = function (game) {
    if (!Life().active(game)) return '';
    const m = Life().summary(game);
    return `<div class="card ac-life-strip">
      <div><span class="ac-note">Bank</span><b>${money(m.balance)}</b></div>
      <div><span class="ac-note">Fame</span><b>⭐ ${m.fame}</b></div>
      <div><span class="ac-note">Followers</span><b>${compact(m.followers)}${m.weekGain ? ` <span class="ac-trend ${m.weekGain > 0 ? 'up' : 'down'}">${m.weekGain > 0 ? '▲' : '▼'}${compact(Math.abs(m.weekGain))}</span>` : ''}</b></div>
      <div><span class="ac-note">NIL a week</span><b>${money(m.weeklyContract + m.brandWeekly)}</b></div>
      <button class="btn small" data-go="athlife">Life &amp; NIL →</button>
    </div>`;
  };

  /* ---------------- the screen ---------------- */
  function tile(label, value, sub) {
    return `<div class="stat-tile"><div class="label">${label}</div><div class="value ac-tile-val">${value}</div><div class="sub">${sub}</div></div>`;
  }

  function shopCard(game) {
    const items = AC().NIL_SHOP.map((it) => {
      const st = Life().shopStatus(game, it.key);
      const dur = it.duration === 'forever' ? 'Yours to keep' : it.duration === 'season' ? 'Through nationals' : it.duration === 'year' ? 'Until next season' : it.duration ? `${it.duration} weeks` : 'One time';
      return `<div class="ac-shop-item${st.owned ? ' owned' : ''}">
        <div class="ac-shop-head"><span class="ac-shop-icon">${it.icon}</span><b>${esc(it.label)}</b><span class="ac-cost">${money(it.price)}</span></div>
        <div class="ac-note">${esc(it.desc)}</div>
        <div class="ac-shop-foot"><span class="ac-note">${dur}</span>
          ${st.ok ? `<button class="btn small primary" data-buy="${it.key}">Buy</button>` : `<span class="soft-chip">${esc(st.reason)}</span>`}</div>
      </div>`;
    }).join('');
    return `<div class="card"><div class="card-title"><h2>🛍️ Spend It</h2></div>
      <div class="ac-note" style="margin-bottom:8px;">NIL money is yours. Spend it on things that help you run, study or feel better, or save it.</div>
      <div class="ac-shop">${items}</div></div>`;
  }

  // The social feed: what moved your following, and why it grows.
  function socialCard(game, m) {
    const g = m.growth || {};
    const mo = m.momentum || 0;
    const moTxt = mo > 0.35 ? '🔥 Hot streak: growing fast' : mo > 0.1 ? '📈 Trending up' : mo < -0.35 ? '🥶 In a slump: growth stalls' : mo < -0.1 ? '📉 Cooling off' : '➖ Steady';
    const why = [
      g.generational ? '⭐ Generational talent: the world watches you grow (+70%)' : null,
      g.stars >= 5 ? '★★★★★ Five-star buzz (+30%)' : g.stars === 4 ? '★★★★ Four-star buzz (+12%)' : 'Results build your name: wins, records, titles',
      m.nilEligible ? '💼 Brands can sign you (NIL)' : `💼 NIL deals open up at ${g.stars >= 4 ? 30 : 42} fame${g.stars >= 5 ? '' : ' (or a 5-star rating)'}`
    ].filter(Boolean);
    const feed = (m.feed || []).map((f) => `<div class="ac-feed-row"><span class="ac-feed-ico">${f.icon}</span><span class="ac-feed-txt">${esc(f.text)}<span class="ac-note"> · ${f.y} Wk ${f.w}</span></span>${f.delta > 0 ? `<span class="ac-trend up">+${compact(f.delta)}</span>` : ''}</div>`).join('');
    return `<div class="card"><div class="card-title"><h2>📱 Social</h2><span class="soft-chip">${esc(moTxt)}</span></div>
      <div class="ac-note">${why.map(esc).join(' · ')}. Injuries, bad races and weeks without racing slow your growth; a quiet name slowly loses followers.</div>
      <div class="ac-note" style="margin-top:4px;">Peak: ${compact(m.peakFollowers || m.followers)} followers</div>
      <div class="ac-feed">${feed || '<div class="ac-note">Race well and people will start to notice.</div>'}</div></div>`;
  }

  function moneyCard(game, m) {
    const rec = Object.entries(m.recurring || {}).map(([k, v]) => `<tr><td>${esc(k)} <span class="ac-note">this season</span></td><td class="num">${signed(v)}</td></tr>`).join('');
    const rows = m.tx.map((t) => `<tr><td><span class="ac-note">${t.y} · Wk ${t.w}</span> ${esc(t.label)}</td><td class="num ${t.amount < 0 ? 'neg' : 'pos'}">${signed(t.amount)}</td></tr>`).join('');
    const last = m.lastYear && m.lastYear.year && (m.lastYear.earned || m.lastYear.spent) ? `<div class="ac-note" style="margin-top:6px;">Last season (${m.lastYear.year}): earned ${money(m.lastYear.earned)}, spent ${money(m.lastYear.spent)}.</div>` : '';
    return `<div class="card"><div class="card-title"><h2>💵 Money</h2><span class="soft-chip">${money(m.balance)}</span></div>
      <div class="ac-note">${m.contractNil ? `Your contract pays ${money(m.contractNil)} a year in NIL, about ${money(m.contractNil / 21)} a week while you're on campus.` : 'No NIL in your contract. Deals and brand money still come your way as your fame grows.'}
      ${m.brandWeekly ? ` Brand deals add ${money(m.brandWeekly)} a week.` : m.nilEligible ? ' Brand deals start paying weekly at 35 fame.' : ' Brands sign only the elite: five-stars, generational talents, and runners whose results have made them famous.'}</div>
      <table class="data ac-ledger" style="margin-top:8px;"><tbody>${rec}${rows || '<tr><td class="ac-note">Nothing yet.</td><td></td></tr>'}</tbody></table>
      ${last}</div>`;
  }

  function perksCard(m) {
    if (!m.perks.length) return '';
    return `<div class="card"><div class="card-title"><h2>✨ Active</h2></div>
      ${m.perks.map((p) => `<div class="ac-perk"><span>${p.item ? p.item.icon : '✨'} ${esc(p.item ? p.item.label : p.key)}</span><span class="ac-note">${p.weeksLeft == null ? 'owned' : `${p.weeksLeft} wk left`}</span></div>`).join('')}</div>`;
  }

  function storiesCard(game) {
    const st = Life().storiesView(game);
    if (!st.length) return '';
    return `<div class="card"><div class="card-title"><h2>📖 Storylines</h2></div>
      ${st.map((s) => `<div class="ac-story">
        <div class="ac-story-head"><b>${s.icon} ${esc(s.title)}</b><span class="soft-chip">${s.done ? 'Finished' : s.weeksToNext ? `Next in ${s.weeksToNext} wk` : 'Now'}</span></div>
        ${s.log.map((l) => `<div class="ac-note">• ${esc(l.text)}</div>`).join('')}
      </div>`).join('')}</div>`;
  }

  function historyCard(game) {
    const h = Life().state(game).history.slice(0, 20);
    const rep = Life().reputationView ? Life().reputationView(game) : [];
    return `<div class="card"><div class="card-title"><h2>🗒️ Your Decisions</h2></div>
      ${rep.length ? `<div class="ac-rep">${rep.map((r) => `<div><span class="ac-note">${r.icon} ${esc(r.label)}</span><b>${esc(r.value)}</b></div>`).join('')}</div>
      <div class="ac-note" style="margin-bottom:6px;">Your choices add up: coaches, teammates and fans remember, and it tilts how risky calls turn out later.</div>` : ''}
      ${h.length ? h.map((d) => `<div class="ac-hist">
        <div><b>${d.icon || '•'} ${esc(d.title)}</b> <span class="ac-note">${d.y} · Wk ${d.w}</span></div>
        <div class="ac-note">${d.auto ? '🤷 Let it ride: ' : '→ '}${esc(d.choice)}. ${esc(d.text)}</div>
        ${d.lines && d.lines.length ? `<div class="ac-note">${d.lines.map(esc).join(' · ')}</div>` : ''}
      </div>`).join('') : '<div class="ac-note">Decisions come up every couple of weeks: parties, deals, classes, teammates, and sometimes something bigger.</div>'}</div>`;
  }

  function render(container) {
    const game = UI.state.game;
    if (!Life().active(game)) {
      container.innerHTML = `${UI.screenTitle('Life & NIL')}<div class="card"><div class="ac-note">Your running career is over.</div></div>`;
      return;
    }
    const m = Life().summary(game);
    container.innerHTML = `
      <div class="screen-header">${UI.screenTitle('Life & NIL', window.XCD.core.Utils.formatDate(game.week, game.year))}</div>
      ${m.suspension ? `<div class="card ac-hold"><div class="card-title"><h2>⛔ Suspended</h2></div><div>You can't race for ${m.suspension.weeks} more week${m.suspension.weeks === 1 ? '' : 's'}: ${esc(m.suspension.reason)}.</div></div>` : ''}
      ${UI.athleteDecisionCard(game)}
      <div class="grid cols-4" style="margin-bottom:14px;">
        ${tile('Bank', money(m.balance), `earned ${money(m.earnedYear)} · spent ${money(m.spentYear)} this season`)}
        ${tile('Fame', `⭐ ${m.fame}`, `deals pay ${m.dealMult.toFixed(1)}× base`)}
        ${tile('Followers', compact(m.followers), m.weekGain ? `${m.weekGain > 0 ? '+' : '−'}${compact(Math.abs(m.weekGain))} this week` : 'grows with results')}
        ${tile('NIL a week', money(m.weeklyContract + m.brandWeekly), m.contractNil ? `${money(m.contractNil)} a year contract` : 'no contract NIL')}
      </div>
      <div class="grid cols-2">
        <div>${shopCard(game)}${perksCard(m)}</div>
        <div>${socialCard(game, m)}${moneyCard(game, m)}${storiesCard(game)}${historyCard(game)}</div>
      </div>`;
    container.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => {
      const r = Life().buy(game, b.dataset.buy);
      UI.toast(r.ok ? `${r.message}${r.lines && r.lines.length ? ` ${r.lines.join(', ')}` : ''}` : r.message, r.ok ? 'success' : 'error');
      if (r.ok) save(game);
      UI.renderShell();
    }));
    container.querySelectorAll('[data-decide]').forEach((b) => b.addEventListener('click', () => UI.athleteDecision(game)));
    UI.athleteDecisionCatchUp(game);
  }

  UI.screens.athlife = { render };
})();
