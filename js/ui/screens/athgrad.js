/*
 * XC Dynasty - Athlete Career, Phase 7: the Graduation screen.
 *
 *   - Your running career at a glance
 *   - Coaching offers: assistant jobs, your alma mater always among them
 *   - Your coaching identity: archetype and philosophies
 *   - Accept one; you start at the rollover
 * Also: the "offers are in" pop-up (chained onto UI.athletePopups) and the
 * graduation card on My Runner.
 */
(function () {
  'use strict';
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const D = window.XCD.data;
  const esc = (s) => Utils.escapeHtml(String(s == null ? '' : s));
  const G = () => window.XCD.engine.AthleteGrad;
  let draft = null; // { archetype, trainingPhilosophy, racePhilosophy }

  function save(game) {
    if (UI.markChanged) UI.markChanged(); // the screen redraws when the pop-up closes
    try { window.XCD.engine.SaveManager.autoSave(game); } catch (e) { /* best-effort */ }
  }

  function recap(r, pts) {
    if (!r) return '';
    const h = r.honors || {};
    const cs = r.careerStats || {};
    const bits = [
      h.natChamp ? `${h.natChamp}× national champion` : null,
      h.allAmerican ? `${h.allAmerican}× All-American` : null,
      h.confChamp ? `${h.confChamp}× conference champion` : null,
      h.allConference ? `${h.allConference}× All-Conference` : null
    ].filter(Boolean);
    const years = r.stops && r.stops.length ? `${r.stops[0].startYear}–${r.stops[0].startYear + 4}` : '';
    return `<div class="card ac-grad-recap">
      <div class="card-title"><h2>🏃 ${esc(r.name)}: The Running Career</h2><span class="soft-chip">${esc(years)}</span></div>
      <div class="grid cols-4">
        <div class="stat-tile"><div class="label">Schools</div><div class="value ac-tile-val">${esc((r.stops || []).map((s) => s.school).join(' → ') || '—')}</div><div class="sub">${r.transfers ? `${r.transfers} transfer${r.transfers === 1 ? '' : 's'}` : 'one program'}</div></div>
        <div class="stat-tile"><div class="label">Peak Overall</div><div class="value">${r.peak || r.overall || '—'}</div><div class="sub">potential ${r.potential || '—'}</div></div>
        <div class="stat-tile"><div class="label">Races</div><div class="value">${cs.races || 0}</div><div class="sub">${cs.wins || 0} wins · ${cs.top5 || 0} top-5</div></div>
        <div class="stat-tile"><div class="label">Dynasty Points</div><div class="value">🏆 ${pts}</div><div class="sub">become coach points</div></div>
      </div>
      <div class="ac-note" style="margin-top:8px;">${bits.length ? esc(bits.join(' · ')) : 'No major honors, but you finished what you started.'}${r.gpa != null ? ` · ${Number(r.gpa).toFixed(2)} GPA` : ''}</div>
    </div>`;
  }

  function offerCard(o, chosen) {
    const hr = o.headRatings;
    return `<div class="card ac-grad-offer${chosen ? ' chosen' : ''}">
      <div class="card-title"><h2>${o.almaMater ? '🎓 ' : ''}${esc(o.school)}</h2><span class="soft-chip">${esc(o.tier)}</span></div>
      <div class="ac-note">${esc(o.division)}${o.conference ? ` · ${esc(o.conference)}` : ''} · prestige ${o.prestige}${o.almaMater ? ' · <b>your alma mater</b>' : ''}</div>
      <div style="margin-top:6px;">Assistant coach (recruiting coordinator) under <b>${esc(o.headCoach)}</b></div>
      ${hr ? `<div class="ac-note">Head coach: recruiting ${hr.recruiting} · training ${hr.training} · peaking ${hr.peaking} · culture ${hr.culture}${o.philosophy ? ` · ${esc(o.philosophy)}` : ''}</div>` : ''}
      <div class="ac-note">Recruiting budget: $${(o.budget || 0).toLocaleString()}</div>
      ${chosen ? '<div class="soft-chip ac-grad-chosen">✅ Accepted</div>' : `<button class="btn primary" data-gaccept="${o.schoolId}" style="margin-top:8px;">Accept</button>`}
    </div>`;
  }

  function setupCard(setup) {
    const arch = (D.COACH_ARCHETYPES || []).map((a) => `
      <label class="ac-grad-arch${setup.archetype === a.key ? ' active' : ''}">
        <input type="radio" name="g-arch" value="${esc(a.key)}" ${setup.archetype === a.key ? 'checked' : ''}>
        <b>${a.icon} ${esc(a.key)}</b><span class="ac-note">${esc(a.desc)}</span>
      </label>`).join('');
    const opt = (list, cur) => list.map((p) => `<option value="${esc(p.key)}" ${p.key === cur ? 'selected' : ''}>${p.icon || ''} ${p.label}</option>`).join('');
    return `<div class="card"><div class="card-title"><h2>🧢 Your Coaching Identity</h2></div>
      <div class="ac-note" style="margin-bottom:8px;">You start with the standard ratings for a new assistant coach. Your archetype gives one rating a head start, and every saved dynasty point becomes a coach point to spend.</div>
      <div class="ac-grad-archs">${arch}</div>
      <div class="grid cols-2" style="margin-top:10px;">
        <label class="ac-note">Training philosophy<select id="g-tp" class="search-input">${opt(D.TRAINING_PHILOSOPHIES, setup.trainingPhilosophy)}</select></label>
        <label class="ac-note">Race philosophy<select id="g-rp" class="search-input">${opt(D.RACE_PHILOSOPHIES, setup.racePhilosophy)}</select></label>
      </div></div>`;
  }

  function render(container) {
    const game = UI.state.game;
    const v = G() && G().view(game);
    if (!v) {
      container.innerHTML = `${UI.screenTitle('Graduation')}<div class="card"><div class="ac-note">After nationals in your final season, programs will offer you a spot on their coaching staff. Your alma mater is always one of them.</div></div>`;
      return;
    }
    if (!draft) draft = Object.assign({}, v.setup);
    const chosenId = v.chosen && v.chosen.schoolId;
    container.innerHTML = `
      <div class="screen-header">${UI.screenTitle('Graduation', Utils.formatDate(game.week, game.year))}</div>
      ${recap(v.runner, v.points)}
      <div class="card ac-grad-intro">
        ${v.chosen
          ? `<div>You accepted <b>${esc(v.chosen.school)}</b>. When the year rolls over, ${esc(v.runner ? v.runner.first : 'you')} graduates and starts as their assistant coach. You can still change your mind until then.</div>`
          : `<div><b>Your running career ends with this season.</b> Choose where to start your coaching career. Better programs come from a better alma mater: offers are built on your school's prestige (${v.basePrestige}), not your race times.</div>`}
        <div class="ac-note">${v.weeksLeft ? `${v.weeksLeft} week${v.weeksLeft === 1 ? '' : 's'} until the year rolls over.` : 'Last week of the year: choose before you advance.'}</div>
      </div>
      <div class="grid cols-2">
        <div>${v.offers.map((o) => offerCard(o, o.schoolId === chosenId)).join('')}</div>
        <div>${setupCard(draft)}</div>
      </div>`;
    container.querySelectorAll('input[name="g-arch"]').forEach((r) => r.addEventListener('change', () => { draft.archetype = r.value; render(container); }));
    const tp = container.querySelector('#g-tp');
    const rp = container.querySelector('#g-rp');
    if (tp) tp.addEventListener('change', () => { draft.trainingPhilosophy = tp.value; });
    if (rp) rp.addEventListener('change', () => { draft.racePhilosophy = rp.value; });
    container.querySelectorAll('[data-gaccept]').forEach((b) => b.addEventListener('click', () => {
      const o = v.offers.find((x) => x.schoolId === b.dataset.gaccept);
      if (!o) return;
      UI.showModal(`
        <div class="ac-popup-hero">🧢</div>
        <h2 style="text-align:center;">Join ${esc(o.school)}?</h2>
        <p class="ac-dtext" style="text-align:center;">Assistant coach under ${esc(o.headCoach)} · ${esc(draft.archetype)} archetype. You start when the year rolls over.</p>
        <button class="btn primary" id="g-yes" style="width:100%;">Accept the job</button>
        <button class="btn" data-modal-close style="width:100%; margin-top:8px;">Not yet</button>`, (modal) => {
        modal.querySelector('#g-yes').addEventListener('click', () => {
          const r = G().choose(game, o.schoolId, draft);
          if (!r.ok) { UI.toast(r.message, 'error'); return; }
          save(game);
          UI.closeModal();
          if (r.now) { UI.state.currentScreen = 'dashboard'; UI.renderShell(); return; }
          UI.toast(`You're joining ${o.school}'s staff after graduation.`, 'success');
          UI.renderShell();
        });
      });
    }));
  }

  // The pop-up when offers arrive.
  UI.athleteGradOffers = function (game) {
    const g = game.athleteCareer && game.athleteCareer.graduation;
    if (!g || g.shown || g.done) return false;
    g.shown = true;
    UI.showModal(`
      <div class="ac-popup-hero">🎓</div>
      <h2 style="text-align:center;">Coaching offers are in</h2>
      <p class="ac-dtext">Your final season is in the books. ${g.offers.length} programs want you on staff as an assistant coach after you graduate${g.offers.some((o) => o.almaMater) ? `, including your alma mater, ${esc(g.offers.filter((o) => o.almaMater).map((o) => o.school).join(' and '))}` : ''}.</p>
      <button class="btn primary" id="g-go" style="width:100%;">See the offers</button>
      <button class="btn" data-modal-close style="width:100%; margin-top:8px;">Later</button>`, (modal) => {
      modal.querySelector('#g-go').addEventListener('click', () => { UI.closeModal(); UI.navigate('athgrad'); });
    });
    return true;
  };

  const basePopups = UI.athletePopups;
  UI.athletePopups = function (game) {
    const g = game && game.athleteCareer && game.athleteCareer.graduation;
    if (g && !g.shown && !g.done && UI.state.currentScreen !== 'racecenter') return UI.athleteGradOffers(game);
    return basePopups ? basePopups(game) : false;
  };

  // The card on My Runner.
  UI.athleteGradCard = function (game) {
    const v = G() && G().view(game);
    if (!v || v.done) return '';
    return `<div class="card ac-decision ac-grad-card">
      <div class="card-title"><h2>🎓 ${v.chosen ? `Joining ${esc(v.chosen.school)}` : 'Coaching offers'}</h2><button class="btn small primary" data-go="athgrad">${v.chosen ? 'Review' : 'Choose'}</button></div>
      <div>${v.chosen ? 'You start as an assistant coach when the year rolls over.' : `${v.offers.length} programs want you on staff after you graduate. Choose before the year ends.`}</div>
    </div>`;
  };

  UI.screens.athgrad = { render };
})();
