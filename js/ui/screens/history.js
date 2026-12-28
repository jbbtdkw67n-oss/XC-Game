/*
 * History screen: the game remembers everything — champions, awards,
 * records, the GOAT lists, legacy leaderboards, the Hall of Fame, and
 * your career. Update 12 (Living History): every major table is
 * searchable, filterable, and sortable, and every name opens a profile.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;

  let activeTab = 'career';
  let champDiv = 'DI';  // Champions page division filter (Update 4, Part 5)
  let champYear = '';   // Champions page year filter (Update 12, Phase 8)
  let awardDiv = 'DI';  // Awards page division filter (Update 4, Part 6)
  let awardYear = '';   // Awards page year filter
  const YEARS_PAGE = 8; // Champions/Awards show this many seasons at a time
  let champShown = YEARS_PAGE;
  let awardShown = YEARS_PAGE;
  const CAREER_PAGE = 5; // My Career shows this many seasons at a time
  let careerShown = CAREER_PAGE;
  let goatSub = 'athletes';   // GOAT Lists sub-page
  const goatFilters = { query: '', division: '', gender: '', status: '' }; // Update 12: GOAT list filters
  let boardSub = 'programs';  // Leaderboards sub-page
  const boardFilters = { query: '', division: '', conference: '' };
  const DIV_LABELS = { DI: 'D1', DII: 'D2', DIII: 'D3' };

  // Map every conference to the division it belongs to (from the world).
  function confDivisions(game) {
    const map = {};
    Object.values(game.world.schools).forEach((s) => { map[s.conference] = s.division || 'DI'; });
    return map;
  }

  // National-champions key for a division/gender (DI keeps legacy M/W keys).
  function natKey(division, gender) {
    return division === 'DI' ? gender : `${division}-${gender}`;
  }

  function render(container) {
    const game = UI.state.game;
    // Athlete Career: no coaching career yet, so My Career is a coach-only tab.
    const athlete = !!(game.isAthlete && game.isAthlete());
    if (athlete && activeTab === 'career') activeTab = 'goat';

    container.innerHTML = `
      <div class="screen-header">
        ${UI.screenTitle('History', 'Your career and the record of the sport')}
        <div class="actions">
          <div class="pill-tabs">
            ${athlete ? '' : `<button data-tab="career" class="${activeTab === 'career' ? 'active' : ''}">My Career</button>`}
            <button data-tab="goat" data-keep-emoji class="${activeTab === 'goat' ? 'active' : ''}">🐐 GOAT Lists</button>
            <button data-tab="boards" class="${activeTab === 'boards' ? 'active' : ''}">Leaderboards</button>
            <button data-tab="champions" class="${activeTab === 'champions' ? 'active' : ''}">Champions</button>
            <button data-tab="awards" class="${activeTab === 'awards' ? 'active' : ''}">Awards</button>
            <button data-tab="records" class="${activeTab === 'records' ? 'active' : ''}">Records</button>
            <button data-tab="legends" class="${activeTab === 'legends' ? 'active' : ''}">Legends</button>
            <button data-tab="hof" class="${activeTab === 'hof' ? 'active' : ''}">Hall of Fame</button>
          </div>
        </div>
      </div>
      <div id="hist-body"${activeTab === 'goat' ? ' data-keep-emoji' : ''}></div>`;

    const body = container.querySelector('#hist-body');
    ({ career, goat, boards, champions, awards, records, legends, hof })[activeTab](game, body);

    container.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => { activeTab = btn.dataset.tab; render(container); });
    });
  }

  // Athlete Career (Phase 7): the coach started this dynasty as a runner.
  function runningCareer(game) {
    const g = game.athleteCareer && game.athleteCareer.graduation;
    if (!g || !g.done || !g.runner) return '';
    const r = g.runner;
    const h = r.honors || {};
    const cs = r.careerStats || {};
    const honors = [h.natChamp ? `${h.natChamp}× NCAA champion` : '', h.allAmerican ? `${h.allAmerican}× All-American` : '',
      h.confChamp ? `${h.confChamp}× conference champion` : '', h.allConference ? `${h.allConference}× All-Conference` : ''].filter(Boolean);
    const first = r.stops && r.stops[0] ? r.stops[0].startYear : null;
    return `${UI.sectionLabel('Running Career')}
      <div class="card">
        ${UI.listGroup([UI.listRow({
          badge: UI.avatar({ gender: r.gender, appearance: r.appearance, firstName: r.first, lastName: r.last, id: r.athleteId }, { size: 40 }),
          tone: h.natChamp ? 'gold' : h.allAmerican ? 'good' : 'accent',
          title: `<span class="person-name">${Utils.escapeHtml(r.name)}</span>`,
          tag: Utils.escapeHtml((r.stops || []).map((x) => x.school).join(' → ')),
          sub: `${first ? `${first}–${g.startYear - 1} · ` : ''}peak ${r.peak || r.overall || '—'} OVR · ${cs.races || 0} races, ${cs.wins || 0} wins${honors.length ? ` · ${honors.join(', ')}` : ''}`,
          meta: g.points ? `<div class="big" style="font-size:13px;">🏆 ${g.points}</div><div class="sub">points carried</div>` : '',
          attrs: { runner: r.athleteId }
        })], { scroll: false })}
      </div>`;
  }

  function career(game, el) {
    const c = game.career;
    const coach = game.getPlayerCoach();
    const school = UI.homeSchool(game);
    const summaries = game.history.seasonSummaries || {};
    // A runner-turned-coach's résumé starts with the coaching (Phase 7).
    const grad = game.athleteCareer && game.athleteCareer.graduation;
    const years = Object.keys(summaries).filter((y) => !(grad && grad.done) || Number(y) >= grad.startYear).sort((a, b) => b - a);

    el.innerHTML = `
      <div class="grid cols-4" style="margin-bottom:16px;">
        <div class="stat-tile"><div class="label">Seasons</div><div class="value">${c.seasons}</div><div class="sub">at ${Utils.escapeHtml(school.name)}</div></div>
        <div class="stat-tile"><div class="label">Conference Titles</div><div class="value">${c.conferenceTitles}</div><div class="sub">${(c.stops || []).length} coaching stop${(c.stops || []).length === 1 ? '' : 's'}</div></div>
        <div class="stat-tile"><div class="label">National Titles</div><div class="value">${c.nationalTitles}</div><div class="sub">${c.podiums} podiums</div></div>
        <div class="stat-tile"><div class="label">Nationals Trips</div><div class="value">${c.nationalsAppearances}</div><div class="sub">best finish: ${c.bestFinish ? Utils.ordinal(c.bestFinish) : '—'}</div></div>
      </div>
      ${runningCareer(game)}
      ${(game.history.playerCareers || []).length ? `
        ${UI.sectionLabel('Dynasty Lineage')}
        <div class="card">
          <div class="note-card" style="font-size:12.5px; margin-bottom:8px;">
            ${game.history.playerCareers.length + 1} coaches have led this dynasty. Retired careers are sealed in the record books forever.
          </div>
          ${UI.listGroup([
            ...game.history.playerCareers.map((p, i) => UI.listRow({
              badge: UI.avatar(p, { size: 40, outfit: 'polo' }), tone: (p.careerRecord || {}).nationalTitles > 0 ? 'gold' : 'muted',
              title: `<span class="person-name">${Utils.escapeHtml(p.name)}</span>`,
              tag: `retired ${p.retiredYear}`,
              sub: `${(p.careerRecord || {}).seasons || 0} szn • ${(p.careerRecord || {}).nationalTitles || 0} natl • ${(p.careerRecord || {}).conferenceTitles || 0} conf`,
              attrs: { lineage: i }
            })),
            UI.listRow({
              badge: UI.avatar(coach, { size: 40, outfit: 'polo' }), tone: 'accent', mine: true,
              title: `<span class="person-name">${Utils.escapeHtml(coach.fullName)}</span>`, tag: '(current)',
              sub: `${c.seasons} szn • ${c.nationalTitles} natl • ${c.conferenceTitles} conf`
            })
          ], { scroll: false })}
        </div>` : ''}
      ${(c.stops || []).length ? `
        ${UI.sectionLabel('Coaching Stops')}
        <div class="card">
          ${UI.listGroup(c.stops.map((s, i) => {
            const end = i < c.stops.length - 1 ? c.stops[i + 1].startYear - 1 : null;
            const span = end ? Math.max(1, end - s.startYear + 1) : Math.max(1, game.year - s.startYear + 1);
            return UI.listRow({
              badge: '🏫', tone: end ? 'muted' : 'accent', mine: !end,
              title: Utils.escapeHtml(s.school),
              tag: `${s.role === 'Assistant' ? 'Assistant coach' : 'Head coach'}${s.fired ? ' · after being let go' : ''}`,
              sub: `${span} season${span === 1 ? '' : 's'}`,
              meta: `<div class="big" style="font-size:14px;">${s.startYear}–${end || 'present'}</div>`,
              clickable: false
            });
          }).reverse(), { scroll: false })}
        </div>` : ''}
      ${c.awards.length ? `
        ${UI.sectionLabel('Personal Honors')}
        <div class="card">
          ${UI.listGroup(c.awards.map((a) => UI.listRow({
            badge: '🏅', tone: 'gold', title: Utils.escapeHtml(a), clickable: false
          })), { scroll: false })}
        </div>` : ''}
      ${UI.sectionLabel('Season-by-Season')}
      ${years.length ? years.slice(0, careerShown).map((year) => {
        // One row per meet: the men's and women's finish side by side, in
        // the order the season was run.
        const meets = [];
        (summaries[year] || []).forEach((r) => {
          let m = meets.find((x) => x.week === r.week && x.meet === r.meet);
          if (!m) { m = { week: r.week, meet: r.meet, teams: r.teams }; meets.push(m); }
          m[r.gender] = r.place;
          m.teams = Math.max(m.teams || 0, r.teams || 0);
        });
        meets.sort((x, y) => x.week - y.week);
        const champ = (game.history.nationalChampions || {})[year];
        const best = (m) => Math.min(m.M || 999, m.W || 999);
        const wins = meets.reduce((n, m) => n + (m.M === 1 ? 1 : 0) + (m.W === 1 ? 1 : 0), 0);
        const place = (g, p) => p ? `<span class="career-place${p === 1 ? ' win' : p <= 3 ? ' pod' : ''}">${g} ${Utils.ordinal(p)}</span>` : '';
        return `
          <div class="card career-season">
            <div class="kit-head">
              <div>
                <h3 style="margin:0;">${year} Season</h3>
                <div class="kit-sub">${meets.length} meet${meets.length === 1 ? '' : 's'}${wins ? ` · ${wins} team win${wins === 1 ? '' : 's'}` : ''}${champ ? ` · national champions: ${Utils.escapeHtml(champ.M?.team || '?')} (M), ${Utils.escapeHtml(champ.W?.team || '?')} (W)` : ''}</div>
              </div>
            </div>
            ${meets.length ? UI.listGroup(meets.map((m) => UI.listRow({
              badge: `<span style="font-size:11.5px; font-weight:800;">W${m.week}</span>`,
              tone: best(m) === 1 ? 'gold' : best(m) <= 3 ? 'good' : 'muted',
              title: Utils.escapeHtml(m.meet),
              sub: `${m.teams} team${m.teams === 1 ? '' : 's'}`,
              meta: `${place('M', m.M)}${place('W', m.W)}`,
              clickable: false
            })), { scroll: false }) : '<div class="note-card" style="margin-top:8px;">No completed meets.</div>'}
          </div>`;
      }).join('') + (years.length > careerShown
        ? `<div style="text-align:center; margin-top:12px;"><button class="btn" id="career-more">Show more (${years.length - careerShown} earlier season${years.length - careerShown === 1 ? '' : 's'})</button></div>` : '')
      : '<div class="card note-card">Complete a season and your résumé builds here.</div>'}`;

    const more = el.querySelector('#career-more');
    if (more) more.addEventListener('click', () => { careerShown += CAREER_PAGE; career(game, el); });

    // Your own running career opens the runner's alumni profile.
    el.querySelectorAll('[data-runner]').forEach((row) => {
      row.addEventListener('click', () => {
        const rec = (game.history.alumni || []).find((x) => x.athleteId === row.dataset.runner);
        if (rec) UI.showLegendCard(rec, game);
      });
    });

    // A retired predecessor's full historical profile, forever.
    el.querySelectorAll('[data-lineage]').forEach((row) => {
      row.addEventListener('click', () => {
        const rec = (game.history.playerCareers || [])[Number(row.dataset.lineage)];
        if (rec) UI.showCoachCard(rec, game, { retired: true });
      });
    });
  }

  /* ================================================================ *
   * GOAT Lists (Update 12, Phase 1): the all-time greats, recalculated
   * every offseason. Top 40 per list. The Coaches page also carries the
   * live national coach rankings and the permanent registry (moved here
   * from the old Coaches tab).
   * ================================================================ */
  function goat(game, el) {
    const GOAT = window.XCD.engine.GOAT;
    const f = goatFilters;

    // Which filters make sense for the current sub-list.
    const hasGender = goatSub === 'athletes' || goatSub === 'teams';
    const hasStatus = goatSub === 'athletes' || goatSub === 'coaches';

    el.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div class="pill-tabs">
          <button data-goat="athletes" class="${goatSub === 'athletes' ? 'active' : ''}">🏃 Greatest Athletes</button>
          <button data-goat="coaches" class="${goatSub === 'coaches' ? 'active' : ''}">🧢 Greatest Coaches</button>
          <button data-goat="programs" class="${goatSub === 'programs' ? 'active' : ''}">🏫 Greatest Programs</button>
          <button data-goat="teams" class="${goatSub === 'teams' ? 'active' : ''}">🏆 Greatest Teams</button>
        </div>
        <span style="color:var(--text-faint); font-size:12px;">Weighted legacy scores • through ${game.year}</span>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:14px;">
        <input type="text" id="goat-search" class="search-input" placeholder="Search names, schools…" value="${Utils.escapeHtml(f.query)}" style="max-width:210px;">
        <select id="goat-div" class="search-input" style="padding:6px 10px;">
          <option value="">All Divisions</option>
          ${['DI', 'DII', 'DIII'].map((d) => `<option value="${d}" ${f.division === d ? 'selected' : ''}>${DIV_LABELS[d]}</option>`).join('')}
        </select>
        ${hasGender ? `
        <select id="goat-gender" class="search-input" style="padding:6px 10px;">
          <option value="">Men &amp; Women</option>
          <option value="M" ${f.gender === 'M' ? 'selected' : ''}>Men</option>
          <option value="W" ${f.gender === 'W' ? 'selected' : ''}>Women</option>
        </select>` : ''}
        ${hasStatus ? `
        <select id="goat-status" class="search-input" style="padding:6px 10px;">
          <option value="">Active &amp; Retired</option>
          <option value="active" ${f.status === 'active' ? 'selected' : ''}>Active</option>
          <option value="retired" ${f.status === 'retired' ? 'selected' : ''}>Retired</option>
        </select>` : ''}
        ${(f.query || f.division || f.gender || f.status) ? '<button class="btn small" id="goat-clear">✕ Clear Filters</button>' : ''}
      </div>
      <div id="goat-body"></div>`;

    const body = el.querySelector('#goat-body');

    // Filters recompute the ranking live over the FULL historical universe
    // (not just the stored top 40), so "Greatest DIII Women" is a real list.
    const drawBody = () => {
      const q = f.query.trim().toLowerCase();
      const matches = (r, keys) => !q || keys.some((k) => String(r[k] || '').toLowerCase().includes(q));
      const divOk = (r) => !f.division || (r.division || 'DI') === f.division;
      let rows;
      if (goatSub === 'athletes') {
        rows = GOAT.athletes(game).filter((r) => divOk(r) &&
          (!f.gender || r.gender === f.gender) &&
          (!f.status || (f.status === 'active') === (r.kind === 'active')) &&
          matches(r, ['name', 'school']));
        goatAthletes(game, body, rows.slice(0, GOAT.LIST_SIZE));
      } else if (goatSub === 'coaches') {
        rows = GOAT.coaches(game).filter((r) => divOk(r) &&
          (!f.status || (f.status === 'active') === (r.kind === 'active')) &&
          matches(r, ['name', 'school']));
        goatCoaches(game, body, rows.slice(0, GOAT.LIST_SIZE));
      } else if (goatSub === 'programs') {
        rows = GOAT.programs(game).filter((r) => divOk(r) && matches(r, ['name', 'conference']));
        goatPrograms(game, body, rows.slice(0, GOAT.LIST_SIZE));
      } else {
        rows = GOAT.teams(game).filter((r) => divOk(r) &&
          (!f.gender || r.gender === f.gender) &&
          matches(r, ['school', 'coachName']));
        goatTeams(game, body, rows.slice(0, GOAT.LIST_SIZE));
      }
    };
    drawBody();

    el.querySelector('#goat-search').addEventListener('input', (e) => { f.query = e.target.value; drawBody(); });
    el.querySelector('#goat-div').addEventListener('change', (e) => { f.division = e.target.value; drawBody(); });
    const gSel = el.querySelector('#goat-gender');
    if (gSel) gSel.addEventListener('change', (e) => { f.gender = e.target.value; drawBody(); });
    const sSel = el.querySelector('#goat-status');
    if (sSel) sSel.addEventListener('change', (e) => { f.status = e.target.value; drawBody(); });
    const clearBtn = el.querySelector('#goat-clear');
    if (clearBtn) clearBtn.addEventListener('click', () => {
      f.query = ''; f.division = ''; f.gender = ''; f.status = '';
      goat(game, el);
    });

    el.querySelectorAll('[data-goat]').forEach((btn) => {
      btn.addEventListener('click', () => { goatSub = btn.dataset.goat; goat(game, el); });
    });
  }

  // Rank circle tone: gold podium (top 3), accent top 10, muted otherwise.
  function rankTone(i) { return i < 3 ? 'gold' : i < 10 ? 'accent' : 'muted'; }
  // Compact "key honors" subtitle line for a résumé.
  function honorBits(pairs) {
    return pairs.filter(([, n]) => n > 0).map(([lbl, n]) => `${n} ${lbl}`).join(' · ') || '—';
  }

  function goatAthletes(game, el, rows) {
    el.innerHTML = `
      <div class="card">
        <h2>🐐 Greatest Athletes of All Time</h2>
        <div style="color:var(--text-dim); font-size:12.5px; margin-bottom:8px;">
          National championships dwarf everything else; All-America honors, conference and regional titles,
          meet wins, and longevity fill out the résumé. Active careers keep climbing.
        </div>
        ${rows.length ? UI.listGroup(rows.map((r, i) => UI.listRow({
          badge: i + 1, tone: rankTone(i),
          mine: r.schoolId === UI.homeId(game),
          title: UI.personName(game, 'ath', r.athleteId, r.name, { link: false, prefix: r.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : '', extra: { gender: r.gender, schoolId: r.schoolId } }),
          tag: r.years === 'active' ? '● active' : Utils.escapeHtml(r.years || ''),
          sub: `${r.gender} • ${Utils.escapeHtml(r.school)} • ${honorBits([['NC', r.natTitles], ['AoY', r.aoyAwards], ['AA', r.allAmerican], ['Conf', r.confChamps], ['wins', r.wins]])}`,
          meta: `<span class="big">${r.score}</span><div class="small">legacy</div>`,
          attrs: { gath: i }
        })), { scroll: false })
        : '<div style="color:var(--text-dim);">No careers match the current filters — the first legends appear after a season or two.</div>'}
      </div>`;
    el.querySelectorAll('[data-gath]').forEach((tr) => {
      tr.addEventListener('click', () => {
        const r = rows[Number(tr.dataset.gath)];
        UI.openAthlete(game, r.athleteId, r.name);
      });
    });
  }

  function goatCoaches(game, el, rows) {
    const active = window.XCD.engine.Careers.coachRankings(game).slice(0, 40);
    const registry = (game.history.coachRegistry || []).slice().reverse();

    el.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <h2>🐐 Greatest Coaches of All Time</h2>
        <div style="color:var(--text-dim); font-size:12.5px; margin-bottom:8px;">
          National titles are by far the strongest factor — then runner-up finishes, Coach of the Year
          awards, regional and conference titles, top-25 seasons, and career longevity.
        </div>
        ${rows.length ? UI.listGroup(rows.map((r, i) => UI.listRow({
          badge: i + 1, tone: rankTone(i), mine: r.isPlayer,
          title: `${UI.personName(game, 'coach', r.coachId, r.name, { link: false, person: r.record || undefined })}${r.isPlayer ? ' (You)' : ''}`,
          tag: r.years === 'active' ? '● active' : Utils.escapeHtml(r.years || ''),
          sub: `${Utils.escapeHtml(r.school)} • ${honorBits([['NC', r.natTitles], ['RU', r.natRunnerUp], ['CoY', r.coy], ['Conf', r.confTitles], ['Reg', r.regTitles]])} · ${r.seasons} szn`,
          meta: `<span class="big">${r.score}</span><div class="small">legacy</div>`,
          attrs: { gcoach: i }
        })), { scroll: false })
        : '<div style="color:var(--text-dim);">No coaching careers match the current filters.</div>'}
      </div>

      <div class="card" style="margin-bottom:16px;">
        <h2>National Coach Rankings — Active</h2>
        ${UI.listGroup(active.map((r) => UI.listRow({
          badge: r.rank, tone: rankTone(r.rank - 1), mine: r.isPlayer,
          title: `${UI.personName(game, 'coach', r.coachId, r.name, { link: false })}${r.isPlayer ? ' (You)' : ''}`,
          sub: `${Utils.escapeHtml(r.school)} • ${r.natTitles} NC · ${r.confTitles} Conf${r.bestRank < 900 ? ` · best #${r.bestRank}` : ''}`,
          meta: `<span class="big">${r.reputation}</span><div class="small">${Utils.escapeHtml(r.repLabel)}</div>`,
          attrs: { coach: r.coachId }
        })), { scroll: false })}
      </div>

      <div class="card">
        <h2>Coach Registry — ${registry.length} archived</h2>
        <div style="color:var(--text-dim); font-size:12px; margin-bottom:8px;">
          The permanent record of every coaching career. No coach ever disappears from history —
          every profile, record, and timeline is preserved for as long as the dynasty runs.
        </div>
        <input type="text" id="coach-search" class="search-input" placeholder="Search retired coaches…" style="margin-bottom:10px; max-width:280px;">
        <div id="registry-list">
          ${registry.length ? '' : '<div style="color:var(--text-dim); font-size:13px;">Careers end here — no coach has retired yet.</div>'}
        </div>
      </div>`;

    el.querySelectorAll('[data-gcoach]').forEach((tr) => {
      tr.addEventListener('click', () => {
        const r = rows[Number(tr.dataset.gcoach)];
        if (r.record) UI.showCoachCard(r.record, game, { retired: true });
        else UI.openCoach(game, r.coachId, r.name);
      });
    });
    el.querySelectorAll('[data-coach]').forEach((tr) => {
      tr.addEventListener('click', () => {
        const c = game.getCoach(tr.dataset.coach);
        if (c) UI.showCoachCard(c, game);
      });
    });

    const list = el.querySelector('#registry-list');
    const draw = (q) => {
      const filtered = registry.filter((c) => !q || c.name.toLowerCase().includes(q));
      list.innerHTML = filtered.length ? UI.listGroup(filtered.slice(0, 40).map((c, i) => UI.listRow({
        badge: UI.avatar(c, { size: 40, outfit: 'polo' }), tone: (c.careerRecord.nationalTitles > 0 ? 'gold' : 'muted'), mine: c.isPlayer,
        title: `<span class="person-name">${Utils.escapeHtml(c.name)}</span>${c.isPlayer ? ' (You)' : ''}`,
        sub: `${Utils.escapeHtml(c.reputationLabel || '')} • ${c.reason === 'retired' ? `retired ${c.year}, age ${c.age}` : c.reason === 'pro' ? `left for the pros ${c.year}` : `left the profession ${c.year}`}<br>${(c.stints || []).map((s) => `${Utils.escapeHtml(s.school)} '${String(s.startYear).slice(2)}–'${String(s.endYear).slice(2)}`).join(' → ')}`,
        meta: `<span class="small">${c.careerRecord.seasons || 0} seasons<br>${c.careerRecord.nationalTitles} natl · ${c.careerRecord.conferenceTitles} conf · ${c.careerRecord.allAmericans || 0} AAs</span>`,
        attrs: { reg: i }
      })), { scroll: false }) : '<div style="color:var(--text-dim); font-size:13px;">No matches.</div>';
      list.querySelectorAll('[data-reg]').forEach((row) => {
        row.addEventListener('click', () => UI.showCoachCard(filtered[Number(row.dataset.reg)], game, { retired: true }));
      });
    };
    draw('');
    el.querySelector('#coach-search').addEventListener('input', (e) => draw(e.target.value.toLowerCase()));
  }

  function goatPrograms(game, el, rows) {
    el.innerHTML = `
      <div class="card">
        <h2>🐐 Greatest Programs of All Time</h2>
        <div style="color:var(--text-dim); font-size:12.5px; margin-bottom:8px;">
          Historical prestige: national championships and runner-up finishes lead, then top-25 seasons,
          conference and regional titles, NCAA appearances, and longevity.
          Programs rise and fall throughout history.
        </div>
        ${rows.length ? UI.listGroup(rows.map((r, i) => UI.listRow({
          badge: i + 1, tone: rankTone(i), mine: r.schoolId === UI.homeId(game),
          title: Utils.escapeHtml(r.name),
          tag: `${DIV_LABELS[r.division] || r.division}`,
          sub: `${Utils.escapeHtml(r.conference)} • ${honorBits([['NC', r.natTitles], ['RU', r.natRunnerUp], ['Conf', r.confTitles], ['Top25', r.top25], ['apps', r.natApps]])}`,
          meta: `<span class="big">${r.score}</span><div class="small">legacy</div>`,
          attrs: { gprog: i }
        })), { scroll: false })
        : '<div style="color:var(--text-dim);">No programs match the current filters.</div>'}
      </div>`;
    el.querySelectorAll('[data-gprog]').forEach((tr) => {
      tr.addEventListener('click', () => {
        const s = game.getSchool(rows[Number(tr.dataset.gprog)].schoolId);
        if (s) UI.showSchoolCard(s, game);
      });
    });
  }

  function goatTeams(game, el, rows) {
    el.innerHTML = `
      <div class="card">
        <h2>🐐 Greatest Teams of All Time</h2>
        <div style="color:var(--text-dim); font-size:12.5px; margin-bottom:8px;">
          Only national champions qualify — then dominance decides: team rating, race performance,
          margin of victory, team score, and the strength of the field they beat. Legendary teams,
          not just legendary programs.
        </div>
        ${rows.length ? UI.listGroup(rows.map((r, i) => UI.listRow({
          badge: i + 1, tone: rankTone(i), mine: r.schoolId === UI.homeId(game),
          title: `${r.year} ${Utils.escapeHtml(r.school)}`,
          tag: `${r.gender} • ${DIV_LABELS[r.division] || r.division}`,
          sub: `<span class="clickable" data-team-coach="${i}">${r.coachName ? UI.personName(game, 'coach', r.coachId, r.coachName, { link: false, size: 18 }) : '—'}</span> • OVR ${r.teamOverall} · Perf ${r.teamPerformance}${r.margin != null ? ` · margin ${r.margin}` : ''}`,
          meta: `<span class="big">${r.score}</span><div class="small">legacy</div>`,
          attrs: { gteam: i }
        })), { scroll: false })
        : '<div style="color:var(--text-dim);">No championship teams match the current filters — the first title team starts the list.</div>'}
      </div>`;
    // A historical team opens the roster that ACTUALLY won that season —
    // preserved as it was, never the current roster (Phase 10).
    el.querySelectorAll('[data-gteam]').forEach((tr) => {
      tr.addEventListener('click', () => {
        UI.showChampionTeamCard(game, rows[Number(tr.dataset.gteam)]);
      });
    });
    el.querySelectorAll('[data-team-coach]').forEach((sp) => {
      sp.addEventListener('click', (e) => {
        e.stopPropagation();
        const r = rows[Number(sp.dataset.teamCoach)];
        UI.openCoach(game, r.coachId, r.coachName);
      });
    });
  }

  /* ================================================================ *
   * Legacy Leaderboards (Update 12, Phase 2): every historical measure,
   * sortable by every column, with search + division + conference filters.
   * ================================================================ */
  function boards(game, el) {
    const GOAT = window.XCD.engine.GOAT;
    const confDiv = confDivisions(game);
    const conferences = Object.keys(confDiv).sort();

    el.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;">
        <div class="pill-tabs">
          <button data-board="programs" class="${boardSub === 'programs' ? 'active' : ''}">Programs</button>
          <button data-board="coaches" class="${boardSub === 'coaches' ? 'active' : ''}">Coaches</button>
          <button data-board="athletes" class="${boardSub === 'athletes' ? 'active' : ''}">Athletes</button>
        </div>
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
          <input type="text" id="board-search" class="search-input" placeholder="Search…" value="${Utils.escapeHtml(boardFilters.query)}" style="max-width:190px;">
          <select id="board-div" class="search-input" style="padding:6px 10px;">
            <option value="">All Divisions</option>
            ${['DI', 'DII', 'DIII'].map((d) => `<option value="${d}" ${boardFilters.division === d ? 'selected' : ''}>${DIV_LABELS[d]}</option>`).join('')}
          </select>
          <select id="board-conf" class="search-input" style="padding:6px 10px; max-width:190px;">
            <option value="">All Conferences</option>
            ${conferences.map((c) => `<option value="${Utils.escapeHtml(c)}" ${boardFilters.conference === c ? 'selected' : ''}>${Utils.escapeHtml(c)}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="card">
        <h2 style="margin-bottom:8px;">${{ programs: '🏫 Program', coaches: '🧢 Coach', athletes: '🏃 Athlete' }[boardSub]} Leaderboard — All Time</h2>
        <div style="color:var(--text-faint); font-size:11.5px; margin-bottom:8px;">Click any column to sort • click any row to open the profile</div>
        <div id="board-table"></div>
      </div>`;

    const tableEl = el.querySelector('#board-table');

    // Build the full row set once; the filter bar narrows it in place.
    let allRows, config;
    if (boardSub === 'programs') {
      allRows = GOAT.programs(game);
      config = {
        columns: [
          { key: 'name', label: 'Program' },
          { key: 'conference', label: 'Conference' },
          { key: 'division', label: 'Div' },
          { key: 'natTitles', label: 'NC', numeric: true },
          { key: 'natRunnerUp', label: 'RU', numeric: true },
          { key: 'confTitles', label: 'Conf', numeric: true },
          { key: 'regTitles', label: 'Reg', numeric: true },
          { key: 'top25', label: 'Top25', numeric: true },
          { key: 'natApps', label: 'Apps', numeric: true },
          { key: 'streak', label: 'Streak', numeric: true },
          { key: 'seasons', label: 'Szn', numeric: true },
          { key: 'score', label: 'Legacy', numeric: true, render: (r) => `<strong>${r.score}</strong>` }
        ],
        rows: allRows, defaultSort: 'score', defaultDir: 'desc',
        searchKeys: ['name', 'conference'],
        onRowClick: (r) => { const s = game.getSchool(r.schoolId); if (s) UI.showSchoolCard(s, game); }
      };
    } else if (boardSub === 'coaches') {
      allRows = GOAT.coaches(game).map((r) => ({
        ...r,
        division: r.record
          ? ((r.record.stints || []).length ? (r.record.stints[r.record.stints.length - 1].division || 'DI') : 'DI')
          : ((game.getSchool(r.schoolId) || {}).division || 'DI'),
        conference: (game.getSchool(r.schoolId) || {}).conference || ''
      }));
      config = {
        columns: [
          { key: 'name', label: 'Coach', render: (r) => `${UI.personName(game, 'coach', r.coachId, r.name, { link: false, person: r.record || undefined })}${r.isPlayer ? ' (You)' : ''} <span style="color:var(--text-faint); font-size:11px;">${r.years === 'active' ? '●' : Utils.escapeHtml(r.years)}</span>` },
          { key: 'school', label: 'School' },
          { key: 'natTitles', label: 'NC', numeric: true },
          { key: 'natRunnerUp', label: 'RU', numeric: true },
          { key: 'coy', label: 'CoY', numeric: true },
          { key: 'confTitles', label: 'Conf', numeric: true },
          { key: 'regTitles', label: 'Reg', numeric: true },
          { key: 'top25', label: 'Top25', numeric: true },
          { key: 'natApps', label: 'Apps', numeric: true },
          { key: 'seasons', label: 'Szn', numeric: true },
          { key: 'score', label: 'Legacy', numeric: true, render: (r) => `<strong>${r.score}</strong>` }
        ],
        rows: allRows, defaultSort: 'score', defaultDir: 'desc',
        searchKeys: ['name', 'school'],
        onRowClick: (r) => {
          if (r.record) UI.showCoachCard(r.record, game, { retired: true });
          else UI.openCoach(game, r.coachId, r.name);
        }
      };
    } else {
      allRows = GOAT.athletes(game);
      config = {
        columns: [
          { key: 'name', label: 'Athlete', render: (r) => `${UI.personName(game, 'ath', r.athleteId, r.name, { link: false, prefix: r.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : '', extra: { gender: r.gender, schoolId: r.schoolId } })} <span style="color:var(--text-faint); font-size:11px;">${r.years === 'active' ? '●' : Utils.escapeHtml(r.years || '')}</span>` },
          { key: 'gender', label: '' },
          { key: 'school', label: 'School' },
          { key: 'natTitles', label: 'NC', numeric: true },
          { key: 'natRunnerUp', label: 'RU', numeric: true },
          { key: 'aoyAwards', label: 'AoY', numeric: true },
          { key: 'allAmerican', label: 'AA', numeric: true },
          { key: 'confChamps', label: 'Conf', numeric: true },
          { key: 'regChamps', label: 'Reg', numeric: true },
          { key: 'allConference', label: 'AllC', numeric: true },
          { key: 'wins', label: 'Wins', numeric: true },
          { key: 'seasons', label: 'Szn', numeric: true },
          { key: 'score', label: 'Legacy', numeric: true, render: (r) => `<strong>${r.score}</strong>` }
        ],
        rows: allRows, defaultSort: 'score', defaultDir: 'desc',
        searchKeys: ['name', 'school'],
        onRowClick: (r) => UI.openAthlete(game, r.athleteId, r.name)
      };
    }

    const applyFilters = () => allRows.filter((r) => {
      if (boardFilters.division && (r.division || 'DI') !== boardFilters.division) return false;
      if (boardFilters.conference && (r.conference || '') !== boardFilters.conference) return false;
      return true;
    });
    config.rows = applyFilters();
    const table = UI.renderSortableTable(tableEl, config);
    if (boardFilters.query) table.setQuery(boardFilters.query);

    el.querySelector('#board-search').addEventListener('input', (e) => {
      boardFilters.query = e.target.value;
      table.setQuery(boardFilters.query);
    });
    el.querySelector('#board-div').addEventListener('change', (e) => {
      boardFilters.division = e.target.value;
      table.setRows(applyFilters());
    });
    el.querySelector('#board-conf').addEventListener('change', (e) => {
      boardFilters.conference = e.target.value;
      table.setRows(applyFilters());
    });
    el.querySelectorAll('[data-board]').forEach((btn) => {
      btn.addEventListener('click', () => { boardSub = btn.dataset.board; boards(game, el); });
    });
  }

  /*
   * Champions (Update 4, Part 5): national team + individual champions for
   * D1/D2/D3, plus conference champions grouped by division → conference.
   * A division filter keeps the page readable; conference lists collapse.
   * Update 12: a year filter jumps straight to any season in history.
   * Every athlete and coach carries their avatar; years page in a few at a
   * time and the collapsed conference/regional lists render when opened.
   */
  function champions(game, el) {
    const natl = game.history.nationalChampions || {};
    const conf = game.history.conferenceChampions || {};
    const confIndiv = game.history.confIndivChampions || {};
    const confMeta = game.history.confChampMeta || {};
    const regional = game.history.regionalChampions || {};
    const regMeta = game.history.regChampMeta || {};
    const regIndiv = game.history.regIndivChampions || {};
    const confDiv = confDivisions(game);
    // Every school name → division, so old regional ledgers (which carry only
    // the champion's name) still land in the right division's archive.
    const schoolDiv = {};
    Object.values(game.world.schools).forEach((s) => { schoolDiv[s.name] = s.division || 'DI'; });
    const Legacy = window.XCD.engine.Legacy;
    // The coach responsible for a championship entry: the stamped name when
    // recorded, otherwise resolved from the program's head-coaching ledger.
    const coachFor = (schoolName, year, stamped, schoolId) => {
      if (stamped) return stamped;
      const sid = schoolId || (Object.values(game.world.schools).find((s) => s.name === schoolName) || {}).id;
      return sid ? Legacy.coachForSchoolYear(game, sid, year) : '';
    };
    const athTag = (id, name, gender, schoolId) => UI.personName(game, 'ath', id, name, { extra: { gender, schoolId } });
    // A coach's name as a quiet, clickable line under a champion tile.
    const coachLine = (name, coachId) => name
      ? `Coach <span class="clickable" data-coach="${coachId || ''}" data-coach-name="${Utils.escapeHtml(name)}">${Utils.escapeHtml(name)}</span>` : '';
    let years = [...new Set([...Object.keys(natl), ...Object.keys(conf), ...Object.keys(regional)])].sort((a, b) => b - a);
    if (champYear) years = years.filter((y) => String(y).includes(champYear));
    const ft = window.XCD.engine.Races.formatTime;
    const lazy = [];
    const lazyDetails = (summary, renderFn) => {
      lazy.push(renderFn);
      return `
          <details class="honor-details" data-lazy="${lazy.length - 1}">
            <summary>${summary}</summary>
            <div class="lazy-body" style="margin-top:10px;"></div>
          </details>`;
    };

    const filterBar = `
      <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:14px;">
        <div class="pill-tabs">
          ${['DI', 'DII', 'DIII'].map((d) => `<button data-champ-div="${d}" class="${champDiv === d ? 'active' : ''}">${DIV_LABELS[d]}</button>`).join('')}
        </div>
        <input type="text" id="champ-year" class="search-input" placeholder="Filter year… e.g. 2031" value="${Utils.escapeHtml(champYear)}" style="max-width:170px;">
      </div>`;

    const cards = years.map((year) => {
        const n = natl[year] || {};
        // National team + individual champions for the selected division.
        const natCol = (g) => {
          const rec = n[natKey(champDiv, g)];
          if (!rec) return '';
          const teamCoach = coachFor(rec.team, year, rec.coach, rec.teamId);
          const timeTxt = rec.individualTime ? ' · ' + ft(rec.individualTime) : '';
          return `
            <div class="honor-col">
              <div class="mini-label">${g === 'M' ? 'Men' : 'Women'}</div>
              <div class="honor-row">
                ${UI.honorTeam(game, ':trophy-national: Team Champion', rec.team, rec.teamId, coachLine(teamCoach, rec.coachId))}
                ${UI.honorAthlete(game, '🥇 Individual Champion', { athleteId: rec.individualId, name: rec.individual, school: rec.individualSchool, schoolId: rec.individualSchoolId }, g,
                  `${Utils.escapeHtml(rec.individualSchool || '')}${timeTxt}`)}
              </div>
            </div>`;
        };
        const natBlock = (natCol('M') || natCol('W')) ? `<div class="honor-cols">${natCol('M')}${natCol('W')}</div>` : '';

        // Regional champions in this division (Archive fix): every region's
        // team champion — with the coach responsible — plus the individual
        // regional champions, right alongside conference and national titles.
        const r = regional[year] || {};
        const rm = regMeta[year] || {};
        const ri = regIndiv[year] || {};
        const regionNames = [...new Set(Object.keys(r).map((k) => k.slice(0, k.lastIndexOf('-'))))]
          .filter((rg) => ['M', 'W'].some((g) => {
            const m = rm[`${champDiv}:${rg}-${g}`];
            if (m) return true;
            return (schoolDiv[r[`${rg}-${g}`]] || 'DI') === champDiv;
          }))
          .sort();
        const regBlock = regionNames.length ? lazyDetails(`Regional Champions (${regionNames.length} regions)`, () => {
          const teamCell = (rg, g) => {
            const m = rm[`${champDiv}:${rg}-${g}`];
            const champName = m ? m.school : r[`${rg}-${g}`];
            if (!champName || (!m && (schoolDiv[champName] || 'DI') !== champDiv)) return '<span style="color:var(--text-faint);">—</span>';
            const coach = coachFor(champName, year, m && m.coach, m && m.schoolId);
            return `:trophy-regional: <strong>${Utils.escapeHtml(champName)}</strong>${coach ? `<div class="cell-sub">${coachLine(coach, m && m.coachId)}</div>` : ''}`;
          };
          const indivCell = (rg, g) => {
            const rec = ri[`${rg}-${g}`];
            if (!rec || (schoolDiv[rec.school] || 'DI') !== champDiv) return '<span style="color:var(--text-faint);">—</span>';
            return `${athTag(rec.athleteId, rec.name, g)}<div class="cell-sub">${Utils.escapeHtml(rec.school)}</div>`;
          };
          return `<div class="table-wrap"><table class="data">
            <thead><tr><th>Region</th><th>Men</th><th>Women</th><th class="hide-mobile">Men's Individual</th><th class="hide-mobile">Women's Individual</th></tr></thead>
            <tbody>${regionNames.map((rg) => `<tr>
              <td><strong>${Utils.escapeHtml(rg)}</strong></td><td>${teamCell(rg, 'M')}</td><td>${teamCell(rg, 'W')}</td>
              <td class="hide-mobile">${indivCell(rg, 'M')}</td><td class="hide-mobile">${indivCell(rg, 'W')}</td></tr>`).join('')}</tbody>
          </table></div>`;
        }) : '';

        // Conference champions in this division, grouped by conference.
        const c = conf[year] || {};
        const ci = confIndiv[year] || {};
        const cm = confMeta[year] || {};
        const confNames = [...new Set(Object.keys(c).map((k) => k.slice(0, k.lastIndexOf('-'))))]
          .filter((name) => (confDiv[name] || 'DI') === champDiv)
          .sort();
        const confBlock = confNames.length ? lazyDetails(`Conference Champions (${confNames.length})`, () => {
          const teamCell = (name, g) => {
            const champName = c[`${name}-${g}`];
            if (!champName) return '<span style="color:var(--text-faint);">—</span>';
            const m = cm[`${name}-${g}`];
            const coach = coachFor(champName, year, m && m.coach, m && m.schoolId);
            return `:trophy-conference: <strong>${Utils.escapeHtml(champName)}</strong>${coach ? `<div class="cell-sub">${coachLine(coach, m && m.coachId)}</div>` : ''}`;
          };
          const indivCell = (name, g) => {
            const rec = ci[`${name}-${g}`];
            return rec ? athTag(rec.athleteId, rec.name, g) : '<span style="color:var(--text-faint);">—</span>';
          };
          return `<div class="table-wrap"><table class="data">
            <thead><tr><th>Conference</th><th>Men</th><th>Women</th><th class="hide-mobile">Men's Individual</th><th class="hide-mobile">Women's Individual</th></tr></thead>
            <tbody>${confNames.map((name) => `<tr>
              <td><strong>${Utils.escapeHtml(name)}</strong></td><td>${teamCell(name, 'M')}</td><td>${teamCell(name, 'W')}</td>
              <td class="hide-mobile">${indivCell(name, 'M')}</td><td class="hide-mobile">${indivCell(name, 'W')}</td></tr>`).join('')}</tbody>
          </table></div>`;
        }) : '';

        if (!natBlock && !confBlock && !regBlock) return '';
        return `<div class="card" style="margin-bottom:16px;">
          <div class="card-title"><h2>${year} Champions</h2><span class="phase-pill">${window.XCD.data.divisionFor(champDiv).label}</span></div>
          ${natBlock}${regBlock}${confBlock}</div>`;
      });
    const populated = cards.filter(Boolean);
    const body = !years.length ? '<div class="card" style="color:var(--text-dim);">No championships match the current filters.</div>'
      : (populated.slice(0, champShown).join('') || '<div class="card" style="color:var(--text-dim);">No championships in this division yet.</div>') +
        (populated.length > champShown ? `<button class="btn" id="champ-more" style="width:100%; margin-bottom:16px;">Show more years (${populated.length - champShown} older)</button>` : '');

    el.innerHTML = filterBar + body;

    el.querySelectorAll('[data-champ-div]').forEach((btn) => {
      btn.addEventListener('click', () => { champDiv = btn.dataset.champDiv; champShown = YEARS_PAGE; champions(game, el); });
    });
    const yearInput = el.querySelector('#champ-year');
    yearInput.addEventListener('change', () => { champYear = yearInput.value.trim(); champShown = YEARS_PAGE; champions(game, el); });
    const more = el.querySelector('#champ-more');
    if (more) more.addEventListener('click', () => { champShown += YEARS_PAGE; champions(game, el); });
    wireLazyDetails(game, el, lazy);
    wireProfileClicks(game, el);
  }

  // Collapsed sections render their (avatar-heavy) contents the first time
  // they are opened, then wire their profile links.
  function wireLazyDetails(game, el, lazy) {
    el.querySelectorAll('details[data-lazy]').forEach((d) => {
      d.addEventListener('toggle', () => {
        if (!d.open || d.dataset.filled) return;
        d.dataset.filled = '1';
        const target = d.querySelector('.lazy-body');
        target.innerHTML = lazy[Number(d.dataset.lazy)]();
        wireProfileClicks(game, target);
      });
    });
  }

  // Shared click wiring for champions/awards profile navigation. Every name
  // resolves — live athletes open the player card, graduated legends open
  // the legend card, coaches fall through to the registry (Phase 3).
  function wireProfileClicks(game, el) {
    el.querySelectorAll('[data-school]').forEach((n) => {
      if (!n.dataset.school) return;
      n.addEventListener('click', (e) => { e.stopPropagation(); const s = game.getSchool(n.dataset.school); if (s && UI.showSchoolCard) UI.showSchoolCard(s, game); });
    });
    el.querySelectorAll('[data-ath]').forEach((n) => {
      n.addEventListener('click', (e) => {
        e.stopPropagation();
        UI.openAthlete(game, n.dataset.ath, n.dataset.athName || n.textContent.trim());
      });
    });
    el.querySelectorAll('[data-coach]').forEach((n) => {
      n.addEventListener('click', (e) => {
        e.stopPropagation();
        UI.openCoach(game, n.dataset.coach, n.dataset.coachName || n.textContent.trim());
      });
    });
  }

  /*
   * Awards (Update 4, Part 6): national awards for D1/D2/D3 and conference
   * awards for every conference. Division + year filters keep it browsable.
   * Every honoree — athlete or coach — is shown with their avatar.
   */
  function awards(game, el) {
    const A = game.history.awards || {};
    let years = Object.keys(A).sort((a, b) => b - a);
    if (awardYear) years = years.filter((y) => String(y).includes(awardYear));
    const lazy = [];
    const lazyDetails = (summary, renderFn) => {
      lazy.push(renderFn);
      return `
          <details class="honor-details" data-lazy="${lazy.length - 1}">
            <summary>${summary}</summary>
            <div class="lazy-body" style="margin-top:10px;"></div>
          </details>`;
    };

    const filterBar = `
      <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap; margin-bottom:14px;">
        <div class="pill-tabs">
          ${['DI', 'DII', 'DIII'].map((d) => `<button data-award-div="${d}" class="${awardDiv === d ? 'active' : ''}">${DIV_LABELS[d]}</button>`).join('')}
        </div>
        <input type="text" id="award-year" class="search-input" placeholder="Filter year…" value="${Utils.escapeHtml(awardYear)}" style="max-width:170px;">
      </div>`;

    const nameCell = (x, gender) => x ? `${UI.personName(game, 'ath', x.athleteId, x.name, { size: 18, extra: { gender } })}<div class="cell-sub">${Utils.escapeHtml(x.school || '')}</div>` : '<span style="color:var(--text-faint);">—</span>';
    const coachCell = (x) => x ? `${UI.personName(game, 'coach', x.coachId, x.name, { size: 18 })}<div class="cell-sub">${Utils.escapeHtml(x.school || '')}</div>` : '<span style="color:var(--text-faint);">—</span>';
    // A short, numbered All-America list in the same player cards as News.
    const teamList = (list, gender, max, label) => {
      if (!list || !list.length) return '';
      const cards = list.slice(0, max).map((x, i) => UI.playerCardHtml
        ? UI.playerCardHtml(game, x, { rank: i + 1, gender })
        : UI.personName(game, 'ath', x.athleteId, x.name, { extra: { gender } })).join('');
      return `<div class="mini-label">${label} (${list.length})</div>
        <div class="pcard-grid">${cards}</div>
        ${list.length > max ? `<div class="honor-more">+ ${list.length - max} more — the full team is on News → Awards.</div>` : ''}`;
    };

    const cards = years.map((year) => {
        // Prefer the per-division slate; fall back to legacy top-level M/W.
        const slate = ((A[year].divisions || {})[awardDiv]) || (awardDiv === 'DI' ? A[year] : null);
        if (!slate) return '';
        const natCol = (gender) => {
          const g = slate[gender];
          if (!g) return '';
          return `
            <div class="honor-col">
              <div class="mini-label">${gender === 'M' ? 'Men' : 'Women'}</div>
              <div class="honor-row stack">
                ${UI.honorAthlete(game, 'Runner of the Year', g.runnerOfYear, gender)}
                ${UI.honorAthlete(game, 'Freshman of the Year', g.freshmanOfYear, gender)}
                ${UI.honorCoach(game, 'Coach of the Year', g.coachOfYear)}
              </div>
              ${teamList(g.allAmericans, gender, 6, 'All-Americans')}
              ${teamList(g.academicAllAmericans, gender, 4, 'Academic All-Americans')}
            </div>`;
        };
        const natBlock = (slate.M || slate.W) ? `<div class="honor-cols">${natCol('M')}${natCol('W')}</div>` : '';

        // Conference awards for every conference in this division: one row
        // per conference, the same columns every time.
        const confs = slate.conferences || {};
        const confNames = Object.keys(confs).sort();
        const confBlock = confNames.length ? lazyDetails(`Conference Awards (${confNames.length})`, () => `
          <div class="table-wrap"><table class="data">
            <thead><tr><th>Conference</th><th>Men's Runner of the Year</th><th>Women's Runner of the Year</th><th class="hide-mobile">Men's Coach</th><th class="hide-mobile">Women's Coach</th></tr></thead>
            <tbody>${confNames.map((conf) => {
              const cb = confs[conf] || {};
              const M = cb.M || {}; const W = cb.W || {};
              return `<tr><td><strong>${Utils.escapeHtml(conf)}</strong></td>
                <td>${nameCell(M.runnerOfYear, 'M')}</td><td>${nameCell(W.runnerOfYear, 'W')}</td>
                <td class="hide-mobile">${coachCell(M.coachOfYear)}</td><td class="hide-mobile">${coachCell(W.coachOfYear)}</td></tr>`;
            }).join('')}</tbody>
          </table></div>`) : '';

        if (!slate.M && !slate.W && !confNames.length) return '';
        return `<div class="card" style="margin-bottom:16px;">
          <div class="card-title"><h2>${year} Awards</h2><span class="phase-pill">${window.XCD.data.divisionFor(awardDiv).label}</span></div>
          ${natBlock}${confBlock}</div>`;
      });
    const populated = cards.filter(Boolean);
    const body = !years.length ? '<div class="card" style="color:var(--text-dim);">Awards are handed out after each NCAA Championships.</div>'
      : (populated.slice(0, awardShown).join('') || '<div class="card" style="color:var(--text-dim);">No awards recorded for this division yet.</div>') +
        (populated.length > awardShown ? `<button class="btn" id="award-more" style="width:100%; margin-bottom:16px;">Show more years (${populated.length - awardShown} older)</button>` : '');

    el.innerHTML = filterBar + body;

    el.querySelectorAll('[data-award-div]').forEach((btn) => {
      btn.addEventListener('click', () => { awardDiv = btn.dataset.awardDiv; awardShown = YEARS_PAGE; awards(game, el); });
    });
    const yearInput = el.querySelector('#award-year');
    yearInput.addEventListener('change', () => { awardYear = yearInput.value.trim(); awardShown = YEARS_PAGE; awards(game, el); });
    const more = el.querySelector('#award-more');
    if (more) more.addEventListener('click', () => { awardShown += YEARS_PAGE; awards(game, el); });
    wireLazyDetails(game, el, lazy);
    wireProfileClicks(game, el);
  }

  function records(game, el) {
    const R = game.history.records || {};
    // Records are blank until a runner sets one (user request): only genuine,
    // runner-set marks appear — never an auto-seeded opening mark. Men never
    // race the 5K, so a men's 5K record can never be set or updated and is
    // excluded entirely from the record book.
    const keys = Object.keys(R)
      .filter((k) => R[k] && !R[k].seeded && R[k].athleteId && k !== 'M-5K')
      .sort();
    el.innerHTML = `
      <div class="card">
        <h2>All-Time National Records</h2>
        ${keys.length ? UI.listGroup(keys.map((k) => {
          const r = R[k];
          const person = UI.resolvePerson(game, 'ath', r.athleteId, r.name, { gender: k[0], schoolId: r.schoolId });
          return UI.listRow({
            badge: UI.avatar(person, { size: 40, outfit: 'jersey' }), tone: 'gold',
            title: k.replace('M-', "Men's ").replace('W-', "Women's "),
            sub: `${UI.personName(game, 'ath', r.athleteId, r.name, { person, size: 18 })} — <span class="${r.schoolId ? 'clickable' : ''}" ${r.schoolId ? `data-school="${r.schoolId}" style="cursor:pointer;"` : ''}>${Utils.escapeHtml(r.school)}</span>`,
            meta: `<span class="big">${window.XCD.engine.Races.formatTime(r.time)}</span><div class="small">set ${r.year}</div>`
          });
        }), { scroll: false }) : '<div style="color:var(--text-dim);">No national records yet — they will be set by the runners once racing begins.</div>'}
      </div>`;
    wireProfileClicks(game, el);
  }

  /*
   * Legends (Parts 10 & 12.5): generational talents and decorated alumni,
   * badges intact, forever. Every name opens the full legend profile.
   */
  function legends(game, el) {
    const gens = (game.history.generational || []).slice().reverse();
    const alumni = (game.history.alumni || []).slice().reverse();

    el.innerHTML = `
      ${gens.length ? `
      <div class="card" style="margin-bottom:16px;">
        <h2>⭐ Generational Talents</h2>
        <div style="color:var(--text-dim); font-size:12.5px; margin-bottom:8px;">
          Once-in-a-decade prospects whose recruitments stopped the sport.
        </div>
        ${UI.listGroup(gens.map((g, gi) => {
          const active = game.world.athletes[g.athleteId];
          const alum = alumni.find((a) => a.generational && a.name === g.name);
          const badges = active
            ? window.XCD.engine.Legacy.badgesFor(active)
            : (alum ? alum.badges : []);
          return UI.listRow({
            badge: UI.avatar(active || alum || { name: g.name, gender: g.gender }, { size: 40, outfit: 'jersey' }), tone: 'gold',
            title: `<span class="person-name">⭐ ${Utils.escapeHtml(g.name)}</span>`,
            tag: active ? '● active' : '',
            sub: `${g.gender} • ${Utils.escapeHtml(g.school)} • Class of ${g.classYear}`,
            meta: `<span class="small">${badges.filter((b) => b.key !== 'generational').map((b) => `${b.icon}×${b.years.length}`).join(' ') || 'story still being written'}</span>`,
            attrs: { gen: gi }
          });
        }), { scroll: false })}
      </div>` : ''}

      <div class="card">
        <h2>Decorated Alumni — ${alumni.length}</h2>
        <input type="text" id="alum-search" class="search-input" placeholder="Search alumni…" style="margin-bottom:10px; max-width:280px;">
        <div id="alum-list"></div>
      </div>`;

    el.querySelectorAll('[data-gen]').forEach((row) => {
      row.addEventListener('click', () => {
        const g = gens[Number(row.dataset.gen)];
        UI.openAthlete(game, g.athleteId, g.name);
      });
    });

    const list = el.querySelector('#alum-list');
    const draw = (q) => {
      const filtered = alumni.filter((a) => !q || a.name.toLowerCase().includes(q) || (a.school || '').toLowerCase().includes(q));
      list.innerHTML = filtered.length ? UI.listGroup(filtered.slice(0, 50).map((a, i) => UI.listRow({
        badge: UI.avatar(a, { size: 40, outfit: 'jersey' }), tone: a.generational ? 'gold' : 'muted',
        title: `<span class="person-name">${a.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : ''}${Utils.escapeHtml(a.name)}</span>`,
        sub: `${a.gender} • ${Utils.escapeHtml(a.school)} '${String(a.gradYear).slice(2)}`,
        meta: `<span class="small">${a.badges.filter((b) => b.key !== 'generational').map((b) => `<span title="${b.label}: ${b.years.join(', ')}">${b.icon} ${b.years.join(' ')}</span>`).join(' ') || 'career winner'}</span>`,
        attrs: { alum: i }
      })), { scroll: false }) : '<div style="color:var(--text-dim); font-size:13px;">Decorated careers will be remembered here.</div>';
      list.querySelectorAll('[data-alum]').forEach((row) => {
        row.addEventListener('click', () => UI.showLegendCard(filtered[Number(row.dataset.alum)], game));
      });
    };
    draw('');
    el.querySelector('#alum-search').addEventListener('input', (e) => draw(e.target.value.toLowerCase()));
  }

  function hof(game, el) {
    const list = (game.history.hallOfFame || []).slice().sort((a, b) => b.score - a.score);
    el.innerHTML = `
      <div class="card">
        <h2>Hall of Fame — ${list.length} inductees</h2>
        <input type="text" id="hof-search" class="search-input" placeholder="Search legends or schools…" style="margin-bottom:10px; max-width:280px;">
        <div id="hof-table"></div>
      </div>`;

    const tableEl = el.querySelector('#hof-table');
    if (!list.length) {
      tableEl.innerHTML = '<div style="color:var(--text-dim);">Legendary careers end up here. Nobody has earned a plaque yet.</div>';
      return;
    }
    const table = UI.renderSortableTable(tableEl, {
      columns: [
        { key: 'name', label: 'Legend', render: (r) => UI.personName(game, 'ath', r.athleteId, r.name, { link: false, person: r, size: 24, prefix: r.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : '' }) },
        { key: 'gender', label: '' },
        { key: 'school', label: 'School' },
        { key: 'wins', label: 'Wins', numeric: true, sortValue: (r) => r.stats.wins, render: (r) => r.stats.wins },
        { key: 'top5', label: 'Top-5s', numeric: true, sortValue: (r) => r.stats.top5, render: (r) => r.stats.top5 },
        { key: 'allAmerican', label: 'All-Am', numeric: true, sortValue: (r) => r.stats.allAmerican, render: (r) => r.stats.allAmerican },
        { key: 'natChamp', label: 'Natl Titles', numeric: true, sortValue: (r) => r.stats.natChamp, render: (r) => r.stats.natChamp },
        { key: 'legacyScore', label: 'Legacy', numeric: true, sortValue: (r) => r.legacyScore ?? r.score, render: (r) => `<strong>${r.legacyScore ?? r.score}</strong>` },
        { key: 'inducted', label: 'Inducted', numeric: true }
      ],
      rows: list, defaultSort: 'legacyScore', defaultDir: 'desc',
      searchKeys: ['name', 'school'],
      onRowClick: (r) => UI.openAthlete(game, r.athleteId, r.name)
    });
    el.querySelector('#hof-search').addEventListener('input', (e) => table.setQuery(e.target.value));
  }

  // Back to the screen's load-in defaults (tabs, sub-tabs, toggles, filters).
  // Called by the shell whenever the player navigates INTO this screen, so
  // leaving a tab and coming back always lands on its default view.
  function reset() {
    activeTab = 'career';
    careerShown = CAREER_PAGE;
    champDiv = 'DI';
    champYear = '';
    awardDiv = 'DI';
    awardYear = '';
    champShown = YEARS_PAGE;
    awardShown = YEARS_PAGE;
    goatSub = 'athletes';
    boardSub = 'programs';
    Object.assign(goatFilters, { query: '', division: '', gender: '', status: '' });
    Object.assign(boardFilters, { query: '', division: '', conference: '' });
  }

  UI.screens.history = { render, reset };
})();
