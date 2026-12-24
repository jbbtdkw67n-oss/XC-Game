/*
 * My Runner (Athlete Career mode, Phase 1).
 *
 * The runner's home screen: who you are, your ratings and ceiling, your
 * tendencies and recruiting priorities, and where your recruitment (or
 * college career) stands. Later phases add the weekly time budget, the
 * coach relationship, dilemmas and the portal here.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const esc = Utils.escapeHtml;

  function tendencyDef(key) {
    const AC = window.XCD.data.ATHLETE_CAREER;
    return AC.RUNNING_TENDENCIES.concat(AC.PERSONALITY_TENDENCIES).find((t) => t.key === key) || null;
  }

  function ratingRows(a, defs) {
    return defs.map((d) => {
      const v = Math.round(a[d.key] ?? 0);
      return `<div class="ac-rating" title="${esc(d.desc)}">
        <div class="ac-rating-head"><span>${esc(d.label)}</span><b>${v}</b></div>
        ${UI.meter(v)}
      </div>`;
    }).join('');
  }

  function recruitmentCard(game, rec) {
    const ids = Object.keys(rec.interests || {}).filter((sid) => game.getSchool(sid));
    const rows = ids.map((sid) => ({ sid, st: rec.interests[sid], school: game.getSchool(sid) }))
      .sort((x, y) => (y.st.offered ? 1 : 0) - (x.st.offered ? 1 : 0) ||
        ((y.st.interest || 0) + (y.st.relationship || 0)) - ((x.st.interest || 0) + (x.st.relationship || 0)))
      .slice(0, 12);
    const offers = ids.filter((sid) => rec.interests[sid].offered).length;
    const RE = window.XCD.engine.Recruiting;
    return `
      <div class="card">
        <div class="card-title"><h2>🎯 Your Recruitment</h2><span class="soft-chip">${ids.length} school${ids.length === 1 ? '' : 's'} interested · ${offers} offer${offers === 1 ? '' : 's'}</span></div>
        ${rows.length ? `
        <div class="table-wrap"><table class="data">
          <thead><tr><th>School</th><th>Div</th><th>Prestige</th><th>Their interest</th><th>Relationship</th><th>Distance</th><th>Offer</th></tr></thead>
          <tbody>
            ${rows.map(({ sid, st, school }) => `<tr>
              <td>${esc(school.name)}</td>
              <td>${esc(school.division || 'DI')}</td>
              <td>${UI.ratingBadge(school.prestige)}</td>
              <td>${Math.round(st.interest || 0)}</td>
              <td>${Math.round(st.relationship || 0)}</td>
              <td>${rec.hometownState === 'INT' ? '—' : Math.round(RE.distanceMiles(rec.hometownState, school.state)) + ' mi'}</td>
              <td>${st.offered ? '<b style="color:var(--success);">✓ Offered</b>' : '—'}</td>
            </tr>`).join('')}
          </tbody>
        </table></div>`
        : '<div style="color:var(--text-dim);">No college programs have reached out yet. Staffs build their boards in the first weeks of the fall; strong races and a high star rating get you noticed sooner.</div>'}
        <div class="ac-note" style="margin-top:8px;">Coming next in Athlete Career: official visits, your own top ten, NIL offers, Nike Cross Nationals and committing to your school.</div>
      </div>`;
  }

  function render(container) {
    const game = UI.state.game;
    const D = window.XCD.data;
    const AC = D.ATHLETE_CAREER;
    const ENG = window.XCD.engine.AthleteCareer;
    const a = game.getPlayerAthlete();
    const ac = game.athleteCareer || {};
    if (!a) {
      container.innerHTML = `${UI.screenTitle('My Runner')}
        <div class="card"><h2>Your running career is over</h2>
        <div style="color:var(--text-dim);">${ac.phase === 'graduated' ? 'Your eligibility is used up and you have graduated. The move into coaching is built in a later phase of Athlete Career.' : 'Your runner went unsigned and left the sport.'}</div></div>`;
      return;
    }
    const spec = ac.spec || {};
    const school = game.focusSchool();
    const dev = AC.devType(spec.generational ? 'phenom' : spec.devType);
    const major = AC.majorInfo(a.major);
    const hold = ENG.blockingDecision(game);
    const tendencies = (a.tendencies || []).map(tendencyDef).filter(Boolean);
    const prefs = AC.RECRUITING_PREFS.map((p) => ({ p, v: (spec.prefs || {})[p.key] ?? p.def }))
      .sort((x, y) => y.v - x.v);
    const locDir = (AC.LOCATION_DIRECTIONS.find((l) => l.key === spec.locationDir) || {}).label;
    const Races = window.XCD.engine.Races;
    const status = a.isRecruit
      ? `High-school senior · Class of ${a.gradYear}`
      : `${esc(a.classYear)} at ${school ? esc(school.name) : '—'} · ${a.eligibilityRemaining} season${a.eligibilityRemaining === 1 ? '' : 's'} of eligibility left`;

    container.innerHTML = `
      ${UI.screenTitle('My Runner', Utils.formatDate(game.week, game.year))}
      ${hold ? `<div class="card ac-hold"><h2>✋ ${esc(hold.title)}</h2><div>${esc(hold.body)}</div></div>` : ''}
      <div class="card ac-hero">
        <div class="ac-hero-face">${UI.avatar(a, { size: 96, outfit: 'jersey' })}</div>
        <div class="ac-hero-body">
          <div class="ac-hero-name">${esc(a.fullName)} ${a.generational ? '<span title="Generational Talent">⭐</span>' : ''}</div>
          <div class="ac-hero-sub">${'★'.repeat(a.starRating || 0)}${a.isRecruit ? ` · #${a.nationalRank} nationally · #${a.stateRank} in ${esc(a.hometownState)}` : ''}</div>
          <div class="ac-hero-sub">${status}</div>
          <div class="ac-hero-sub">${esc(a.hometownCity)}, ${esc(a.hometownState)} · ${esc(major.key)} (${AC.DIFFICULTY_LABELS[major.difficulty]} workload)</div>
          <div class="chip-row" style="margin-top:6px;">
            ${a.hsPB !== undefined ? `<span class="soft-chip">HS 5K PB ${Races.formatTime(a.hsPB)}</span>` : ''}
            ${a.hsStateChampion ? `<span class="soft-chip">🥇 ${esc(a.hometownState)} State Champion</span>` : ''}
            ${a.nxn && a.nxn.finish ? `<span class="soft-chip">👟 NXN #${a.nxn.finish}</span>` : ''}
            ${ac.sandbox ? '<span class="soft-chip">Sandbox</span>' : ''}
          </div>
        </div>
      </div>

      <div class="grid cols-2" style="margin-top:16px;">
        <div class="card">
          <div class="card-title"><h2>📈 Talent</h2></div>
          <div class="attr-row"><span class="attr-name">Overall</span><b>${a.currentOverall}</b></div>
          <div class="attr-row"><span class="attr-name">Potential</span><b>${a.potential} · ${esc(AC.potentialTier(a.potential).label)}</b></div>
          <div class="attr-row"><span class="attr-name">Development</span><b>${dev.icon} ${esc(dev.label)}</b></div>
          <div class="ac-note" style="margin-top:6px;">${esc(dev.desc)} ${esc(AC.POTENTIAL_NOTE)}</div>
        </div>
        <div class="card">
          <div class="card-title"><h2>🧬 Tendencies</h2></div>
          ${tendencies.length ? tendencies.map((t) => `
            <div class="ac-tend-line"><b>${t.icon} ${esc(t.label)}</b><span>${esc(t.desc)}</span></div>`).join('')
            : '<div style="color:var(--text-dim);">No tendencies: a blank slate.</div>'}
        </div>
      </div>

      <div class="grid cols-2" style="margin-top:16px;">
        <div class="card">
          <div class="card-title"><h2>🫀 Physical</h2></div>
          ${ratingRows(a, AC.PHYSICAL_RATINGS)}
        </div>
        <div class="card">
          <div class="card-title"><h2>🧠 Mental</h2></div>
          ${ratingRows(a, AC.MENTAL_RATINGS)}
        </div>
      </div>

      ${a.isRecruit ? recruitmentCard(game, a) : ''}

      <div class="card">
        <div class="card-title"><h2>🎓 What You Want in a School</h2></div>
        ${prefs.map(({ p, v }) => `
          <div class="ac-rating" title="${esc(p.desc)}">
            <div class="ac-rating-head"><span>${p.icon} ${esc(p.label)}${p.key === 'location' && locDir ? ` · ${esc(locDir)}` : ''}</span><b>${v}</b></div>
            ${UI.meter(v)}
          </div>`).join('')}
      </div>

      ${(ac.stops || []).length ? `
      <div class="card">
        <div class="card-title"><h2>🗺️ Career</h2></div>
        ${ac.stops.map((s) => `<div class="attr-row"><span class="attr-name">${s.startYear}</span><span>${esc(s.school)} (${esc(s.division)})</span></div>`).join('')}
        <div class="attr-row"><span class="attr-name">Races</span><span>${(a.careerStats && a.careerStats.races) || 0} · ${(a.careerStats && a.careerStats.wins) || 0} wins</span></div>
      </div>` : ''}`;
  }

  UI.screens.athlete = { render };
})();
