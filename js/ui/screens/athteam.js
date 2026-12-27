/*
 * Athlete Career: the coach-mode screens a runner shares, in their own form.
 *
 *   athsched     Schedule: the senior high-school season (qualifying path,
 *                meet info, race or rest) or the college team's schedule
 *   athroster    Roster: your high-school seven or your college squad
 *   UI.showHsSchoolCard / UI.showHsRunnerCard   high-school profiles
 *   UI.athleteSideCard   the runner's card in the sidebar
 *   accomplishment pop-ups (chained onto UI.athletePopups, shown after the
 *   race replay reaches its final)
 *   "you" highlighting: the runner's name is marked on every screen
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const esc = Utils.escapeHtml;
  const HS = () => window.XCD.engine.HighSchool;
  const AR = () => window.XCD.engine.AthleteRaces;
  const Races = () => window.XCD.engine.Races;
  const HSD = () => window.XCD.data.HIGH_SCHOOL;
  const ft = (t) => Races().formatTime(t);
  const stars = (n) => (n ? '★'.repeat(n) : '');

  function hsActiveOrHas(game) { return HS() && HS().has(game); }

  /* ================= Schedule ================= */
  let schedView = null; // 'hs' | 'college'

  function renderSchedule(container) {
    const game = UI.state.game;
    const hsNow = HS() && HS().active(game);
    const view = schedView || (hsNow ? 'hs' : (game.focusSchoolId() ? 'college' : 'hs'));
    const canHs = hsActiveOrHas(game);
    const canCollege = !!game.focusSchoolId();
    const tabs = canHs && canCollege ? `<div class="pill-tabs">
        <button data-sv="hs" class="${view === 'hs' ? 'active' : ''}">High School</button>
        <button data-sv="college" class="${view === 'college' ? 'active' : ''}">College</button></div>` : '';
    const body = view === 'hs' && canHs ? hsScheduleHtml(game) : canCollege ? collegeScheduleHtml(game) : `<div class="card ac-note">No schedule yet.</div>`;
    container.innerHTML = `
      <div class="screen-header">
        ${UI.screenTitle('Schedule', view === 'hs' && canHs ? `Senior season · ${esc(hsSchoolName(game))}` : `${esc((game.focusSchool() || {}).name || '')} · ${game.year} season`)}
        <div class="actions">${tabs}</div>
      </div>${body}`;
    container.querySelectorAll('[data-sv]').forEach((b) => b.addEventListener('click', () => { schedView = b.dataset.sv; renderSchedule(container); }));
    wireMeetButtons(container, game, () => renderSchedule(container));
  }

  function hsSchoolName(game) {
    const s = game.getSchool(HS().playerSchoolId(game));
    return s ? s.name : 'High school';
  }

  // The qualifying path: Regional → State → NXR → NXN.
  function pathHtml(game) {
    const h = game.athleteCareer.hs;
    const st = h.status || {};
    const step = (label, val, done) => {
      const cls = val === 'out' ? 'bad' : val ? 'good' : done ? 'muted' : '';
      const txt = val === 'team' ? 'with the team' : val === 'indiv' ? 'individual' : val === 'out' ? 'did not qualify' : done ? '—' : 'ahead';
      return `<div class="hs-path-step ${cls}"><div class="k">${label}</div><div class="v">${txt}</div></div>`;
    };
    return `<div class="hs-path">
      ${step('State', st.state)}<span class="hs-path-arrow">→</span>
      ${step('Nike Cross Regionals', st.nxr)}<span class="hs-path-arrow">→</span>
      ${step('Nike Cross Nationals', st.nxn)}
    </div>
    <div class="foot-note">Regionals send the top teams and individuals to State. At Nike Cross Regionals the top two teams and the top five individuals not on those teams earn a spot at NXN, plus four at-large teams.</div>`;
  }

  function hsScheduleHtml(game) {
    const h = game.athleteCareer.hs;
    const meets = HS().meets(game);
    const inj = HS().injury(game);
    const rows = HSD().SCHEDULE.map((row) => {
      const m = meets.find((x) => x.week === row.week);
      const now = row.week === game.week && h.year === game.year;
      if (!m) {
        return `<tr class="${now ? 'sched-now' : ''}"><td class="num">${row.week}</td><td class="col-grow" colspan="4" style="color:var(--text-dim);">${esc(row.label || 'No meet')}</td></tr>`;
      }
      const res = m.results[m.gender];
      const me = res && res.finishers.find((f) => f.athleteId === game.playerAthleteId);
      const team = res && res.teamScores.find((t) => t.schoolId === h.schoolId);
      const status = HS().meetStatus(game, m);
      let result = '';
      if (res) {
        result = me ? `<strong>${Utils.ordinal(me.place)}</strong> of ${res.finisherCount} · ${ft(me.time)}${me.pb ? ' <span class="pb-chip">PB</span>' : ''}${me.cr ? ' <span class="cr-badge ncr">CR</span>' : ''}`
          : `<span style="color:var(--text-faint);">${m.playerIn ? 'DNF' : status === 'done' ? 'Did not race' : status}</span>`;
        if (team) result += ` <span class="soft-chip" title="Team place">Team ${Utils.ordinal(team.place)}</span>`;
      } else {
        const tone = status === 'Entered' ? 'good' : status === 'Resting' || status === 'Injured' ? 'warn' : '';
        result = `<span class="soft-chip ${tone ? 't-' + tone : ''}">${esc(status)}</span>`;
      }
      const canRest = !m.ran && !m.championship && m.fieldSet && m.week >= game.week && h.year === game.year && !inj;
      const acts = [
        `<button class="btn small" data-minfo="${esc(m.id)}">Info</button>`,
        res && (res.splits || m.playerIn) ? `<button class="btn small primary" data-mwatch="${esc(m.id)}">📺 Watch</button>` : '',
        canRest ? `<button class="btn small" data-mrest="${m.week}" title="${h.rest[m.week] ? 'Race this meet' : 'Skip this meet to rest (fatigue recovers)'}">${h.rest[m.week] ? '🏃 Race' : '😴 Rest'}</button>` : ''
      ].join(' ');
      return `<tr class="${now ? 'sched-now' : ''}">
        <td class="num">${m.week}</td>
        <td class="col-grow"><strong>${esc(m.name)}</strong><div class="m-sub">${esc(HSD().KIND_LABEL[m.hsKind] || '')}${m.championship ? ' · 🏆 championship' : ''}</div></td>
        <td style="font-size:12px;">${esc(m.courseMeta.course)}<div class="m-sub">${esc(m.courseMeta.city)}${m.courseMeta.city ? ', ' : ''}${esc(m.courseMeta.state)}</div></td>
        <td>${result}</td>
        <td style="white-space:nowrap;">${acts}</td>
      </tr>`;
    }).join('');
    const sum = HS().summary(game);
    const tile = (label, value, sub) => `<div class="stat-tile"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
    const a = game.getPlayerAthlete();
    return `
      <div class="grid cols-4" style="margin-bottom:14px;">
        ${tile('Races', sum ? sum.races : 0, sum && sum.wins ? `${sum.wins} win${sum.wins === 1 ? '' : 's'}` : 'no wins yet')}
        ${tile('5K Best', a && typeof a.hsPB === 'number' ? ft(a.hsPB) : '—', 'personal best')}
        ${tile('State Meet', sum && sum.state ? Utils.ordinal(sum.state) : '—', 'senior-year finish')}
        ${tile('Health', inj ? '🩹' : '✅', inj ? `${esc(inj.what || 'injured')} · ${inj.weeks} wk` : 'healthy')}
      </div>
      ${UI.sectionLabel('The road to Nike Cross Nationals')}
      <div class="card" style="margin-bottom:14px;">${pathHtml(game)}</div>
      ${UI.sectionLabel('Senior season')}
      <div class="card"><div class="table-wrap"><table class="data sched-table">
        <thead><tr><th class="num">Wk</th><th class="col-grow">Meet</th><th>Course</th><th>Result</th><th></th></tr></thead>
        <tbody>${rows}</tbody></table></div>
        <div class="foot-note">Every race runs on the same engine as college and plays in the Race Center. Rest a regular-season meet to recover; championships can't be skipped.</div>
      </div>`;
  }

  function collegeScheduleHtml(game) {
    const a = game.getPlayerAthlete();
    const sid = game.focusSchoolId();
    const meets = AR().collegeMeets(game);
    const Sched = window.XCD.engine.Scheduling;
    const rows = meets.map((m) => {
      const res = m.results && m.results[a.gender];
      const me = res && res.finishers.find((f) => f.athleteId === a.id);
      const team = res && res.teamScores.find((t) => t.schoolId === sid);
      const now = m.week === game.week;
      const host = Sched && Sched.meetHostHtml ? Sched.meetHostHtml(game, m) : '';
      let result;
      if (res) {
        result = me ? `<strong>${Utils.ordinal(me.place)}</strong> of ${res.finisherCount} · ${ft(me.time)}`
          : '<span style="color:var(--text-faint);">Did not race</span>';
        if (team) result += ` <span class="soft-chip">Team ${Utils.ordinal(team.place)}</span>`;
      } else result = `<span class="soft-chip">${Races().isTopSevenMeet && Races().isTopSevenMeet(m) ? 'Top 7 race' : 'Upcoming'}</span>`;
      return `<tr class="${now ? 'sched-now' : ''}">
        <td class="num">${m.week}</td>
        <td class="col-grow"><strong>${esc(m.name)}</strong><div class="m-sub" style="line-height:1.4;">${host}</div></td>
        <td style="font-size:12px;">${UI.meetSpeedTag(m)}</td>
        <td>${result}</td>
        <td style="white-space:nowrap;">${res && res.splits ? `<button class="btn small primary" data-mwatch="${esc(m.id)}">📺 Watch</button>` : ''}</td>
      </tr>`;
    }).join('');
    // The same tiles as the high-school season.
    const log = (a.raceLog || []).filter((r) => r.y === game.year);
    const wins = log.filter((r) => r.p === 1).length;
    const best = log.filter((r) => !r.dnf && r.t).sort((x, y) => x.t - y.t)[0];
    const conf = log.find((r) => r.w === window.XCD.data.CALENDAR.CONFERENCE_WEEK);
    const tile = (label, value, sub) => `<div class="stat-tile"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
    const tiles = `<div class="grid cols-4" style="margin-bottom:14px;">
        ${tile('Races', log.length, wins ? `${wins} win${wins === 1 ? '' : 's'}` : 'no wins yet')}
        ${tile('Season Best', best ? ft(best.t) : '—', best ? `${esc(best.d || '')} · ${esc(best.m)}` : 'no races yet')}
        ${tile('Conference', conf && !conf.dnf ? Utils.ordinal(conf.p) : '—', 'championship finish')}
        ${tile('Health', a.injury ? '🩹' : '✅', a.injury ? `${esc(a.injury.type)} · ${a.injury.weeksRemaining} wk` : 'healthy')}
      </div>`;
    return `${tiles}${UI.sectionLabel(`${game.year} season`)}<div class="card"><div class="table-wrap"><table class="data sched-table">
      <thead><tr><th class="num">Wk</th><th class="col-grow">Meet</th><th>Course</th><th>Result</th><th></th></tr></thead>
      <tbody>${rows || '<tr><td colspan="5" style="color:var(--text-dim);">No meets scheduled.</td></tr>'}</tbody></table></div>
      <div class="foot-note">Your coach sets the schedule. Everyone healthy races the regular-season invitationals; the championships race the Top 7.</div></div>`;
  }

  function wireMeetButtons(root, game, rerender) {
    root.querySelectorAll('[data-mwatch]').forEach((b) => b.addEventListener('click', () => {
      UI.state.raceMeetId = b.dataset.mwatch;
      UI.navigate('racecenter');
    }));
    root.querySelectorAll('[data-minfo]').forEach((b) => b.addEventListener('click', () => UI.showHsMeetCard(game, b.dataset.minfo)));
    root.querySelectorAll('[data-mrest]').forEach((b) => b.addEventListener('click', () => {
      const w = Number(b.dataset.mrest);
      const h = game.athleteCareer.hs;
      HS().setRest(game, w, !h.rest[w]);
      rerender();
    }));
  }

  // Meet info: host, course, field, conditions and the course record.
  UI.showHsMeetCard = function (game, id) {
    const m = HS().meet(game, id);
    if (!m) return;
    const h = game.athleteCareer.hs;
    const teams = m.field.teams.map((sid) => game.getSchool(sid)).filter(Boolean);
    const strength = (s) => HS().teamStrength(game, s.id, m.week);
    const top = teams.slice().sort((x, y) => strength(y) - strength(x)).slice(0, 10);
    const key = String(m.courseMeta.course || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const rec = h.records && h.records[key];
    const known = UI.weatherKnown(game, m);
    const host = m.hostId ? game.getSchool(m.hostId) : null;
    UI.showModal(`
      <h2 style="margin-bottom:2px;">${esc(m.name)}</h2>
      <div class="ac-note">Week ${m.week} · ${esc(HSD().KIND_LABEL[m.hsKind] || '')} · 5K</div>
      <div class="card" style="margin:10px 0;">
        ${host ? `<div><span style="color:var(--text-faint);">Hosted by</span> <strong>${esc(host.name)}</strong></div>` : ''}
        <div>📍 ${esc(m.courseMeta.course)} · ${esc(m.courseMeta.city)}${m.courseMeta.city ? ', ' : ''}${esc(m.courseMeta.state)}</div>
        <div style="margin-top:4px; font-size:12.5px; color:var(--text-dim);">Hills ${m.conditions.hilliness}/100 · ${m.conditions.altitudeFt ? `${m.conditions.altitudeFt.toLocaleString()} ft` : 'sea level'} · ${UI.meetSpeedTag(m)}</div>
        <div style="margin-top:4px; font-size:12.5px; color:var(--text-dim);">${known ? `Race day: ${UI.weatherText(m.conditions)}` : 'Forecast closer to race day.'}</div>
        ${rec ? `<div style="margin-top:4px; font-size:12.5px;">🏁 Course record: <strong>${ft(rec.time)}</strong> · ${esc(rec.name)} (${rec.year})</div>` : ''}
      </div>
      ${m.fieldSet ? `<h3>Field — ${teams.length} team${teams.length === 1 ? '' : 's'}${m.field.indiv.length ? ` + ${m.field.indiv.length} individuals` : ''}</h3>
      <div class="table-wrap"><table class="data"><thead><tr><th class="col-grow">Team</th><th>From</th></tr></thead><tbody>
        ${top.map((s) => `<tr class="${s.id === h.schoolId ? 'me-row' : ''}"><td class="col-grow clickable" data-hs-school="${esc(s.id)}">${UI.kitSwatch(s, 14)} ${esc(s.name)}</td><td>${esc(s.city)}, ${esc(s.state)}</td></tr>`).join('')}
      </tbody></table></div>${teams.length > top.length ? `<div class="ac-note">…and ${teams.length - top.length} more.</div>` : ''}`
        : `<div class="ac-note">The field is set by the previous round.</div>`}
      <button class="btn" data-modal-close style="width:100%; margin-top:12px;">Close</button>`, (modal) => {
      modal.querySelectorAll('[data-hs-school]').forEach((el) => el.addEventListener('click', () => {
        const s = game.getSchool(el.dataset.hsSchool);
        if (s) UI.showHsSchoolCard(s, game);
      }));
    });
  };

  /* ================= High-school profiles ================= */
  UI.showHsSchoolCard = function (school, game) {
    const h = game.athleteCareer && game.athleteCareer.hs;
    const seven = HS() ? HS().roster(game, school.id) : [];
    const results = HS() ? HS().meets(game).filter((m) => m.ran && m.results[m.gender]).map((m) => {
      const t = m.results[m.gender].teamScores.find((x) => x.schoolId === school.id);
      return t ? { m, t } : null;
    }).filter(Boolean) : [];
    const champ = h && h.stateChamps && h.stateChamps[h.gender] && h.stateChamps[h.gender][school.state];
    UI.showModal(`
      <div style="display:flex; gap:12px; align-items:center; margin-bottom:8px;">
        ${UI.kitSwatch(school, 44)}
        <div><h2 style="margin:0;">${esc(school.name)}</h2>
          <div class="ac-note">${esc(school.city)}, ${esc((window.XCD.data.STATE_NAMES || {})[school.state] || school.state)} · high school${h && school.id === h.schoolId ? ' · <strong>your team</strong>' : ''}</div></div>
      </div>
      ${champ && champ.team === school.name ? `<div class="soft-chip t-good" style="margin-bottom:8px;">🏆 ${h.year} state team champions</div>` : ''}
      <h3>Varsity</h3>
      <div class="table-wrap"><table class="data"><thead><tr><th class="col-grow">Runner</th><th>Class</th><th class="num">OVR</th><th class="num">5K PB</th></tr></thead><tbody>
        ${seven.map((a) => `<tr class="${a.id === game.playerAthleteId ? 'me-row' : ''}"><td class="col-grow clickable" data-hs-ath="${esc(a.id)}">${UI.avatar(a, { size: 20 })} ${esc(a.fullName)}${a.starRating ? ` <span style="color:var(--gold, #d4af37); font-size:11px;">${stars(a.starRating)}</span>` : ''}</td>
          <td>${a.filler ? esc(a.classYear) : 'Senior'}</td><td class="num">${UI.ratingBadge(a.currentOverall)}</td><td class="num">${typeof a.hsPB === 'number' ? ft(a.hsPB) : '—'}</td></tr>`).join('')}
      </tbody></table></div>
      ${results.length ? `<h3 style="margin-top:12px;">This season</h3>${results.map(({ m, t }) => `<div class="attr-row"><span>${esc(m.name)}</span><span>${Utils.ordinal(t.place)} · ${t.points} pts</span></div>`).join('')}` : ''}
      <button class="btn" data-modal-close style="width:100%; margin-top:12px;">Close</button>`, (modal) => {
      modal.querySelectorAll('[data-hs-ath]').forEach((el) => el.addEventListener('click', () => UI.openAthlete(game, el.dataset.hsAth)));
    });
  };

  UI.showHsRunnerCard = function (game, id) {
    const a = HS() && HS().fillerById(game, id);
    if (!a) return false;
    const school = game.getSchool(a.schoolId);
    UI.showModal(`
      <div style="display:flex; gap:12px; align-items:center; margin-bottom:8px;">
        ${UI.avatar(a, { size: 56 })}
        <div><h2 style="margin:0;">${esc(a.fullName)}</h2>
          <div class="ac-note">${esc(a.classYear)} · ${school ? esc(school.name) : ''} · not in the recruiting class yet</div></div>
      </div>
      <div class="attr-row"><span class="attr-name">Overall</span><span>${UI.ratingBadge(a.currentOverall)}</span></div>
      <div class="attr-row"><span class="attr-name">VO₂ Max</span><span>${UI.ratingBadge(a.vo2Max)}</span></div>
      <div class="attr-row"><span class="attr-name">Stamina</span><span>${UI.ratingBadge(a.stamina)}</span></div>
      <div class="attr-row"><span class="attr-name">Speed</span><span>${UI.ratingBadge(a.speed)}</span></div>
      ${school ? `<button class="btn" id="hsr-school" style="width:100%; margin-top:12px;">${esc(school.name)} ▸</button>` : ''}
      <button class="btn" data-modal-close style="width:100%; margin-top:8px;">Close</button>`, (modal) => {
      const b = modal.querySelector('#hsr-school');
      if (b) b.addEventListener('click', () => UI.showHsSchoolCard(school, game));
    });
    return true;
  };

  // Profiles of underclass high-schoolers open the mini card.
  const baseOpen = UI.openAthlete;
  UI.openAthlete = function (game, athleteId, fallbackName) {
    if (typeof athleteId === 'string' && athleteId.startsWith('hsf-') && UI.showHsRunnerCard(game, athleteId)) return true;
    return baseOpen ? baseOpen(game, athleteId, fallbackName) : false;
  };

  /* ================= Roster ================= */
  let rosterView = null;
  // Your teammates: chemistry, the captaincy, a training partner and the
  // people you are closest to (and not).
  function teamCard(game) {
    const T = window.XCD.engine.AthleteTeam;
    const v = T && T.view(game);
    if (!v) return '';
    const sign = (n) => (n > 0 ? `+${n}` : `${n}`);
    const close = v.mates.slice(0, 5);
    const tense = v.mates.filter((m) => m.bond < 32).slice(-2);
    const row = (m) => `<div class="ac-driver"><span>${m.label.icon} ${esc(m.name)} <span class="ac-note">${esc(m.classYear)}</span></span><b>${esc(m.label.label)} · ${m.bond}</b></div>`;
    const lock = v.partner && !v.partnerCheck.ok;
    const opts = ['<option value="">No partner (train on your own)</option>'].concat(v.mates.filter((m) => !m.injured || (v.partner && v.partner.id === m.id)).slice().sort((x, y) => y.ovr - x.ovr).map((m) => {
      const fx = v.effectFor(m.id);
      return `<option value="${m.id}" ${v.partner && v.partner.id === m.id ? 'selected' : ''}>${esc(m.name)} (${m.ovr} OVR) · development +${fx.dev}%${fx.fatigue ? `, fatigue +${fx.fatigue}/wk` : ''}</option>`;
    })).join('');
    const chem = v.chemistry;
    return `<div class="card ac-team-card" style="margin-bottom:16px;">
      <div class="card-title"><h2>🤝 Your Team</h2>${v.captain ? '<span class="soft-chip">©️ Team captain</span>' : ''}</div>
      <div class="grid cols-2">
        <div>
          <div class="ac-rating"><div class="ac-rating-head"><span>Team chemistry</span><b>${chem == null ? '—' : chem}</b></div>${chem == null ? '' : UI.meter(chem)}</div>
          <div class="ac-note">On race day, every teammate runs ${v.chemistryEffect >= 0 ? `${v.chemistryEffect}% faster` : `${-v.chemistryEffect}% slower`} from chemistry. Your team bond adds ${sign(v.nudge)} to it${v.captain ? ', captaincy included' : ''}.</div>
          <div class="ac-sub-title">Training partner</div>
          <select id="ath-partner" class="ac-select" ${lock ? 'disabled' : ''} style="width:100%;">${opts}</select>
          <div class="ac-note">${v.partner ? `${v.partner.injured ? '🩼 Your partner is hurt: no boost until they are back. ' : ''}A stronger partner pulls your development up and adds a little fatigue; your bond with them grows every week.` : 'Pick a teammate to do your hard days with. The stronger they are, the more they pull you along.'}${lock ? ` ${esc(v.partnerCheck.reason)}` : ''}</div>
          ${v.captain ? '<div class="ac-note" style="margin-top:6px;">As captain, your leadership is the captain edge the whole team carries on race day, and captain decisions come to you.</div>' : '<div class="ac-note" style="margin-top:6px;">Captains are voted in at the start of the season.</div>'}
        </div>
        <div>
          <div class="ac-sub-title" style="margin-top:0;">Closest teammates</div>
          ${close.map(row).join('') || '<div class="ac-note">No teammates yet.</div>'}
          ${tense.length ? `<div class="ac-sub-title">Friction</div>${tense.map(row).join('')}` : ''}
          <div class="ac-note">Bonds follow your team bond (social time, team choices) and the decisions you make about each teammate.</div>
        </div>
      </div></div>`;
  }

  function renderRoster(container) {
    const game = UI.state.game;
    const a = game.getPlayerAthlete();
    const hsNow = HS() && HS().active(game);
    const canHs = hsActiveOrHas(game);
    const sid = game.focusSchoolId();
    const view = rosterView || (sid ? 'college' : 'hs');
    const tabs = canHs && sid ? `<div class="pill-tabs">
        <button data-rv="hs" class="${view === 'hs' ? 'active' : ''}">High School</button>
        <button data-rv="college" class="${view === 'college' ? 'active' : ''}">College</button></div>` : '';
    let title = 'Roster', sub = '', body = '';
    if (view === 'hs' && canHs) {
      const hsid = HS().playerSchoolId(game);
      const school = game.getSchool(hsid);
      sub = `${esc(school ? school.name : 'Your high school')} · senior season`;
      const rows = HS().roster(game, hsid);
      const tile = (label, value, s2) => `<div class="stat-tile"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${s2}</div></div>`;
      const ranked = rows.slice().sort((x, y) => y.currentOverall - x.currentOverall);
      const myIdx = ranked.findIndex((r) => r.id === game.playerAthleteId);
      const inj = HS().injury(game);
      const recs = rows.filter((r) => !r.filler).length;
      const last = HS().lastResult ? HS().lastResult(game) : null;
      body = `<div class="grid cols-4" style="margin-bottom:16px;">
          ${tile('Squad', rows.length, `${recs} in the recruiting class`)}
          ${tile('Your Spot', myIdx >= 0 ? `#${myIdx + 1}` : '—', 'by overall on the varsity')}
          ${tile('Available', rows.length - (inj ? 1 : 0), inj ? 'you are injured' : 'everyone healthy')}
          ${tile('Last Team Finish', last && last.teamPlace ? Utils.ordinal(last.teamPlace) : '—', last ? esc(last.name) : 'no races yet')}
        </div>
        ${UI.sectionLabel('Varsity')}
        <div class="card"><div id="ath-roster-table"></div>
        <div class="foot-note">Your high-school team. Seniors in the recruiting class carry star ratings; underclassmen fill out the varsity seven.${hsNow ? '' : ' (Final senior-season roster.)'}</div></div>`;
      container.innerHTML = `<div class="screen-header">${UI.screenTitle(title, sub)}<div class="actions">${tabs}</div></div>${body}`;
      UI.renderSortableTable(container.querySelector('#ath-roster-table'), {
        rows, defaultSort: 'currentOverall', defaultDir: 'desc', cardsOnDesktop: false,
        rowClass: (r) => (r.id === game.playerAthleteId ? 'me-row' : ''),
        onRowClick: (r) => UI.openAthlete(game, r.id),
        mobileCard: (r) => `<div class="m-head">${UI.avatar(r, { size: 42 })}<div class="m-title">${esc(r.fullName)}${r.id === game.playerAthleteId ? ' <span class="me-chip">YOU</span>' : ''}<div class="m-sub">${r.filler ? esc(r.classYear) : 'Senior'}${r.starRating ? ` · ${stars(r.starRating)}` : ''}${typeof r.hsPB === 'number' ? ` · PB ${ft(r.hsPB)}` : ''}</div></div><div class="m-badge">${UI.ovrRing(r.currentOverall)}</div></div>`,
        columns: [
          { key: 'lastName', label: 'Name', grow: true, render: (r) => `<span class="name-cell">${UI.avatar(r, { size: 24 })} <strong>${esc(r.fullName)}</strong>${r.id === game.playerAthleteId ? ' <span class="me-chip">YOU</span>' : ''}</span>` },
          { key: 'classYear', label: 'Class', render: (r) => (r.filler ? esc(r.classYear) : 'Senior') },
          { key: 'starRating', label: 'Stars', numeric: true, sortValue: (r) => r.starRating || 0, render: (r) => (r.starRating ? `<span style="color:var(--gold, #d4af37);">${stars(r.starRating)}</span>` : '—') },
          { key: 'currentOverall', label: 'OVR', numeric: true, render: (r) => UI.ratingBadge(r.currentOverall) },
          { key: 'vo2Max', label: 'VO₂', numeric: true, render: (r) => UI.ratingBadge(r.vo2Max) },
          { key: 'stamina', label: 'STA', numeric: true, render: (r) => UI.ratingBadge(r.stamina) },
          { key: 'speed', label: 'SPD', numeric: true, render: (r) => UI.ratingBadge(r.speed) },
          { key: 'hsPB', label: '5K PB', numeric: true, sortValue: (r) => -(r.hsPB || 9999), render: (r) => (typeof r.hsPB === 'number' ? ft(r.hsPB) : '—') }
        ]
      });
    } else if (sid) {
      const school = game.getSchool(sid);
      const g = a.gender;
      const squad = game.getRoster(sid, g);
      const board = Races().seasonBoard(game, school, g);
      const byId = {};
      board.forEach((r, i) => { byId[r.athlete.id] = Object.assign({ rank: i + 1 }, r); });
      const seven = Races().topSeven(game, school, g).map((x) => x.id);
      const tile = (label, value, s2) => `<div class="stat-tile"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${s2}</div></div>`;
      const mine = byId[a.id];
      const hurt = squad.filter((x) => x.injury).length;
      sub = `${esc(school.name)} · ${g === 'M' ? "Men's" : "Women's"} squad · ${game.year} season`;
      container.innerHTML = `<div class="screen-header">${UI.screenTitle(title, sub)}<div class="actions">${tabs}<input class="search-input" id="ath-roster-search" placeholder="Search runners..."></div></div>
        <div class="grid cols-4" style="margin-bottom:16px;">
          ${tile('Squad', squad.length, `${squad.filter((x) => x.eligibilityRemaining < 2).length} in their final season`)}
          ${tile('Your Spot', mine ? `#${mine.rank}` : '—', seven.includes(a.id) ? 'in the Top 7' : 'outside the Top 7')}
          ${tile('Available', squad.length - hurt, hurt ? `${hurt} injured` : 'everyone healthy')}
          ${tile('Top 7', seven.length, 'championship lineup')}
        </div>
        ${teamCard(game)}
        ${UI.sectionLabel(`${g === 'M' ? "Men's" : "Women's"} Squad`)}
        <div class="card"><div id="ath-roster-table"></div>
          <div class="foot-note">Click a runner for the full profile. Form is the place on the season performance board (* means no races yet). 7 marks the current Top 7.</div></div>`;
      UI.renderSortableTable(container.querySelector('#ath-roster-table'), {
        rows: squad, defaultSort: 'currentOverall', defaultDir: 'desc', cardsOnDesktop: false,
        searchKeys: ['firstName', 'lastName', 'classYear', 'hometownState'],
        rowClass: (r) => (r.id === a.id ? 'me-row' : ''),
        onRowClick: (r) => UI.showPlayerCard(r, game),
        mobileCard: (r) => `<div class="m-head">${UI.avatar(r, { size: 42 })}<div class="m-title">${esc(r.fullName)}${r.id === a.id ? ' <span class="me-chip">YOU</span>' : ''}<div class="m-sub">${r.classYear} · ${esc(r.hometownCity)}, ${r.hometownState}${seven.includes(r.id) ? ' · Top 7' : ''}${r.injury ? ` · <span style="color:var(--danger);">🩼 ${esc(r.injury.type)}</span>` : ''}</div></div><div class="m-badge">${UI.ovrRing(r.currentOverall)}</div></div>`,
        columns: [
          { key: 'lastName', label: 'Name', grow: true, render: (r) => `<span class="name-cell">${UI.avatar(r, { size: 24 })} <strong>${esc(r.fullName)}</strong>${r.id === a.id ? ' <span class="me-chip">YOU</span>' : ''}${r.isWalkOn ? ' <span style="color:var(--text-faint); font-size:10px;" title="Walk-on">WO</span>' : ''}</span>` },
          { key: 'classYear', label: 'Class', sortValue: (r) => window.XCD.data.CLASS_YEARS.indexOf(r.classYear) },
          { key: 'hometownState', label: 'From', render: (r) => `${esc(r.hometownCity)}, ${r.hometownState}` },
          { key: 'currentOverall', label: 'OVR', numeric: true, render: (r) => UI.ratingBadge(r.currentOverall) },
          { key: 'seasonForm', label: 'Form', numeric: true, sortValue: (r) => (byId[r.id] ? byId[r.id].score : -1), render: (r) => { const br = byId[r.id]; return br ? `#${br.rank}${br.races ? '' : '<span style="color:var(--text-faint);">*</span>'}` : '—'; } },
          { key: 'top7', label: '7', sortValue: (r) => (seven.includes(r.id) ? 1 : 0), render: (r) => (seven.includes(r.id) ? '✓' : '') },
          { key: 'vo2Max', label: 'VO₂', numeric: true, render: (r) => UI.ratingBadge(r.vo2Max) },
          { key: 'stamina', label: 'STA', numeric: true, render: (r) => UI.ratingBadge(r.stamina) },
          { key: 'speed', label: 'SPD', numeric: true, render: (r) => UI.ratingBadge(r.speed) },
          { key: 'health', label: 'Status', render: (r) => (r.injury ? `<span style="color:var(--danger);">${esc(r.injury.type)}</span>` : r.health === 'Recovering' ? '<span style="color:var(--warning);">Recovering</span>' : '<span style="color:var(--success);">Healthy</span>') }
        ]
      });
      const ps = container.querySelector('#ath-partner');
      if (ps) ps.addEventListener('change', () => {
        const r = window.XCD.engine.AthleteTeam.setPartner(game, ps.value || null);
        if (!r.ok) { UI.toast(r.message || r.reason, 'error'); renderRoster(container); return; }
        try { window.XCD.engine.SaveManager.autoSave(game); } catch (e) { /* best-effort */ }
        UI.toast(ps.value ? 'New training partner.' : 'You train on your own now.', 'success');
        renderRoster(container);
      });
      const search = container.querySelector('#ath-roster-search');
      if (search) search.addEventListener('input', () => {
        const q = search.value.toLowerCase();
        container.querySelectorAll('#ath-roster-table tbody tr').forEach((tr) => { tr.style.display = tr.textContent.toLowerCase().includes(q) ? '' : 'none'; });
      });
    } else {
      container.innerHTML = `<div class="screen-header">${UI.screenTitle(title, '')}</div><div class="card ac-note">No team yet.</div>`;
    }
    container.querySelectorAll('[data-rv]').forEach((b) => b.addEventListener('click', () => { rosterView = b.dataset.rv; renderRoster(container); }));
  }

  /* ================= Recruit rankings ================= */
  // The national class the runner belongs to, ranked like the coach's
  // recruiting search: where you stand nationally, in your state and region.
  const rk = { state: 'All', stars: 0, source: 'All' };
  function renderClassRanks(container) {
    const game = UI.state.game;
    const me = game.getPlayerAthlete();
    const meRec = game.world.recruits && game.world.recruits[game.playerAthleteId];
    const pool = Object.values(game.world.recruits || {}).filter((r) => r && r.gender === me.gender);
    const states = Array.from(new Set(pool.map((r) => r.hometownState))).filter((x) => x && x !== 'INT').sort();
    const rows = pool.filter((r) =>
      (rk.state === 'All' || (rk.state === 'INT' ? r.hometownState === 'INT' : r.hometownState === rk.state)) &&
      (!rk.stars || (r.starRating || 0) >= rk.stars) &&
      (rk.source === 'All' || r.source === rk.source));
    const tile = (label, value, sub) => `<div class="stat-tile"><div class="label">${label}</div><div class="value">${value}</div><div class="sub">${sub}</div></div>`;
    const statusOf = (r) => {
      if (r.signed) return `<span style="color:var(--success);">Signed: ${esc(((s0) => (s0 ? s0.shortName || s0.name : '?'))(game.getSchool(r.committedTo)))}</span>`;
      if (r.committedTo) return `<span style="color:var(--warning);">Verbal: ${esc(((s0) => (s0 ? s0.shortName || s0.name : '?'))(game.getSchool(r.committedTo)))}</span>`;
      return '<span style="color:var(--text-faint);">Open</span>';
    };
    const sameState = meRec ? pool.filter((r) => r.hometownState === meRec.hometownState).length : 0;
    const sameRegion = meRec ? pool.filter((r) => r.region === meRec.region).length : 0;
    const stateOpts = ['All', ...(meRec && meRec.hometownState !== 'INT' ? [meRec.hometownState] : []), ...states, 'INT']
      .filter((v, i, arr) => arr.indexOf(v) === i)
      .map((v) => `<option value="${v}" ${rk.state === v ? 'selected' : ''}>${v === 'All' ? 'All states' : v === 'INT' ? 'International' : v}${meRec && v === meRec.hometownState ? ' (yours)' : ''}</option>`).join('');
    container.innerHTML = `
      <div class="screen-header">
        ${UI.screenTitle('Recruit Rankings', `Class of ${meRec ? meRec.gradYear || game.year + 1 : game.year + 1} · ${me.gender === 'M' ? 'Boys' : 'Girls'}`)}
        <div class="actions">
          <select class="search-input" id="rk-state" style="min-width:120px;">${stateOpts}</select>
          <select class="search-input" id="rk-stars" style="min-width:110px;">${[0, 2, 3, 4, 5].map((n) => `<option value="${n}" ${rk.stars === n ? 'selected' : ''}>${n ? `${n}★ +` : 'All Stars'}</option>`).join('')}</select>
          <select class="search-input" id="rk-source" style="min-width:110px;">${['All', 'HS', 'JUCO', 'International'].map((v) => `<option ${rk.source === v ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <input class="search-input" id="rk-search" placeholder="Search recruits...">
          ${meRec ? '<button class="btn" id="rk-me">⭐ Find me</button>' : ''}
        </div>
      </div>
      ${meRec ? `<div class="grid cols-4" style="margin-bottom:14px;">
        ${tile('National', `#${meRec.nationalRank}`, `of ${pool.length} ${me.gender === 'M' ? 'boys' : 'girls'}`)}
        ${tile(meRec.hometownState === 'INT' ? 'Country' : 'State', meRec.hometownState === 'INT' ? esc(meRec.country || 'INT') : `#${meRec.stateRank}`, meRec.hometownState === 'INT' ? 'international recruit' : `of ${sameState} in ${esc(meRec.hometownState)}`)}
        ${tile('Region', `#${meRec.regionalRank}`, `of ${sameRegion} in the ${esc(meRec.region || '')}`)}
        ${tile('Rating', `<span style="color:var(--gold);">${stars(meRec.starRating)}</span>`, typeof meRec.hsPB === 'number' ? `5K PB ${ft(meRec.hsPB)}` : 'no 5K yet')}
      </div>` : ''}
      <div class="card"><div id="rk-table"></div>
        <div class="foot-note">The national recruiting rankings for your class, the same board college coaches work from. Tap any recruit for the profile. Your row is highlighted.</div></div>`;
    const table = UI.renderSortableTable(container.querySelector('#rk-table'), {
      rows, defaultSort: 'nationalRank', defaultDir: 'asc', cardsOnDesktop: false, maxRows: 200,
      emptyMessage: 'No recruits match these filters.',
      searchKeys: ['firstName', 'lastName', 'hometownState', 'hometownCity', 'region', 'source'],
      rowClass: (r) => (r.id === game.playerAthleteId ? 'me-row' : ''),
      onRowClick: (r) => UI.openAthlete(game, r.id),
      mobileCard: (r) => `<div class="m-head">${UI.avatar(r, { size: 42 })}<div class="m-title">${r.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : ''}${esc(r.fullName)}${r.id === game.playerAthleteId ? ' <span class="me-chip">YOU</span>' : ''}
          <div class="m-sub">${stars(r.starRating)} · Natl #${r.nationalRank} · ${r.hometownState === 'INT' ? esc(r.country || 'INT') : `${esc(r.hometownCity)}, ${r.hometownState}`}</div>
          <div class="m-sub">${typeof r.hsPB === 'number' ? `PB ${ft(r.hsPB)} · ` : ''}${statusOf(r)}</div></div>
          <div class="m-badge">${UI.ovrRing(r.currentOverall)}</div></div>`,
      columns: [
        { key: 'nationalRank', label: 'Natl', numeric: true, align: 'left', render: (r) => `#${r.nationalRank}` },
        { key: 'starRating', label: 'Stars', numeric: true, align: 'left', render: (r) => `<span style="color:var(--gold);">${stars(r.starRating)}</span>` },
        { key: 'lastName', label: 'Name', grow: true, render: (r) => `${UI.avatar(r, { size: 24 })} ${r.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : ''}${r.nxn && r.nxn.champion ? '<span data-keep-emoji title="NXN Champion">👟</span> ' : r.nxn && r.nxn.allAmerican ? '<span data-keep-emoji title="NXN All-American">🎽</span> ' : ''}<strong>${esc(r.fullName)}</strong>${r.id === game.playerAthleteId ? ' <span class="me-chip">YOU</span>' : ''}${r.source !== 'HS' ? ` <span style="font-size:10px; color:var(--warning);">${r.source}</span>` : ''}` },
        { key: 'hometownState', label: 'From', render: (r) => (r.hometownState === 'INT' ? esc(r.country || 'INT') : `${esc(r.hometownCity)}, ${r.hometownState}`) },
        { key: 'stateRank', label: 'State', numeric: true, render: (r) => (r.hometownState === 'INT' ? '—' : `#${r.stateRank}`) },
        { key: 'hsPB', label: '5K PB', numeric: true, sortValue: (r) => r.hsPB ?? 9999, render: (r) => (typeof r.hsPB === 'number' ? ft(r.hsPB) : '—') },
        { key: 'currentOverall', label: 'OVR', numeric: true, render: (r) => UI.ratingBadge(r.currentOverall) },
        { key: 'status', label: 'Status', sortValue: (r) => (r.signed ? 2 : r.committedTo ? 1 : 0), render: statusOf }
      ]
    });
    const rerender = () => renderClassRanks(container);
    container.querySelector('#rk-state').addEventListener('change', (e) => { rk.state = e.target.value; rerender(); });
    container.querySelector('#rk-stars').addEventListener('change', (e) => { rk.stars = Number(e.target.value); rerender(); });
    container.querySelector('#rk-source').addEventListener('change', (e) => { rk.source = e.target.value; rerender(); });
    container.querySelector('#rk-search').addEventListener('input', (e) => table.setQuery(e.target.value));
    const meBtn = container.querySelector('#rk-me');
    if (meBtn) meBtn.addEventListener('click', () => {
      // The table is capped at 200 rows: narrow to your state if you're deeper.
      let el = container.querySelector('tr.me-row, .me-row');
      if (!el && meRec) { table.setQuery(meRec.lastName); el = container.querySelector('tr.me-row, .me-row'); }
      if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('me-flash'); setTimeout(() => el.classList.remove('me-flash'), 1600); }
    });
  }

  /* ================= Accomplishment pop-ups ================= */
  const MS = () => window.XCD.engine.AthleteMilestones;
  function showMilestone(game) {
    const list = MS() ? MS().pending(game) : [];
    const m = list[0];
    if (!m) return false;
    MS().markSeen(game, m.id);
    const tierCls = m.tier >= 4 ? 'ms-legend' : m.tier >= 3 ? 'ms-major' : m.tier >= 2 ? 'ms-big' : '';
    const more = list.length - 1;
    UI.showModal(`
      <div class="ms-popup ${tierCls}">
        <div class="ac-popup-hero ms-hero">${m.icon}</div>
        <div class="ms-kicker">${m.tier >= 3 ? 'Career moment' : 'Accomplishment'} · ${m.y}</div>
        <h2 style="text-align:center; margin-top:4px;">${esc(m.title)}</h2>
        <p class="ac-dtext" style="text-align:center;">${esc(m.body)}</p>
        <button class="btn primary" id="ms-next" data-modal-close style="width:100%; margin-top:10px;">${more ? `Next (${more} more)` : 'Continue'}</button>
      </div>`);
    return true;
  }
  UI.athleteMilestonePopup = showMilestone;

  // Order: results that change your path (NXN, signing), decisions, coach
  // and graduation news, then accomplishments one at a time.
  const basePopups = UI.athletePopups;
  function queueHeld() {
    const scr = UI.state.currentScreen;
    return (scr === 'racecenter' && !UI.state.raceFinalShown) || scr === 'athgrad';
  }
  UI.athletePopups = function (game) {
    if (!(game && game.isAthlete && game.isAthlete())) return basePopups ? basePopups(game) : false;
    // Never over a race broadcast still running (they open at the final, or
    // on the next screen if you leave before it), nor over the Graduation
    // screen while you pick a job: they open on the next screen you visit.
    if (queueHeld()) { UI.state.popupsDeferred = true; return false; }
    UI.state.popupsDeferred = false;
    if (document.getElementById('active-modal') || document.getElementById('tutorial-overlay')) return false;
    const opened = (basePopups && basePopups(game)) || showMilestone(game);
    // Mark it as one of the queue's pop-ups: closing it opens the next.
    const m = opened && document.getElementById('active-modal');
    if (m) m.dataset.athPopup = '1';
    return !!opened;
  };

  // Accomplishments come one after another: closing one opens the next.
  let chainTimer = null;
  function chainPopups() {
    const game = UI.state.game;
    if (!game || !game.isAthlete || !game.isAthlete() || chainTimer) return;
    chainTimer = setTimeout(() => {
      chainTimer = null;
      if (!document.getElementById('active-modal')) UI.athletePopups(game);
    }, 80);
  }
  // Closing one of the queue's pop-ups (an injury, an accomplishment, a
  // decision, a coach's note) opens the next one waiting from the same week,
  // so nothing sits until the following week's advance: hurt the week you
  // won, the injury shows and then the win. Other dialogs (a confirmation,
  // a race card) don't pull the queue open when they close.
  const baseClose = UI.closeModal;
  UI.closeModal = function () {
    const m = document.getElementById('active-modal');
    const wasQueued = !!(m && (m.dataset.athPopup || m.querySelector('.ms-popup')));
    const r = baseClose.apply(this, arguments);
    if (wasQueued) chainPopups();
    return r;
  };

  /* ================= Sidebar card ================= */
  UI.athleteSideCard = function (game) {
    const a = game.getPlayerAthlete && game.getPlayerAthlete();
    if (!a) return '';
    const hs = HS() && HS().active(game);
    const school = hs ? game.getSchool(HS().playerSchoolId(game)) : game.focusSchool();
    const last = AR() ? AR().lastResult(game) : null;
    const Life = window.XCD.engine.AthleteLife;
    const fol = Life && Life.followers ? Life.followers(game) : null;
    return `<button class="side-athlete-card" data-side-me title="Open your profile">
      <div class="sac-top">${UI.avatar(a, { size: 40 })}
        <div class="sac-id"><div class="sac-name">${esc(a.fullName)}</div>
          <div class="sac-sub">${school ? `${UI.kitSwatch(school, 12)} ${esc(school.shortName || school.name)}` : 'Unattached'}</div></div>
        <div class="sac-ovr">${UI.ratingBadge(a.currentOverall)}</div></div>
      <div class="sac-meta">${a.isRecruit ? `${stars(a.starRating)} · Class of ${a.gradYear}` : `${esc(a.classYear)}`}${fol != null ? ` · <span class="c-fol">${fol >= 1000 ? `${(fol / 1000).toFixed(fol >= 10000 ? 0 : 1)}K` : fol}</span> followers` : ''}</div>
      ${last ? `<div class="sac-last">Last: ${last.dnf ? 'DNF' : `<strong>${Utils.ordinal(last.place)}</strong>${last.field ? `/${last.field}` : ''} · ${esc(last.timeText)}`} <span>${esc(last.name)}</span></div>` : ''}
    </button>`;
  };

  /* ================= "You" highlighting ================= */
  // The runner's name is marked wherever it appears: profile links, result
  // rows, tables, the news, the Race Center.
  let hlQueued = false;

  // Whose text is this? Matching on the name alone would mark any recruit
  // or athlete who shares your name, so text that belongs to a different
  // runner (by id) is never "you". Ownership is the nearest element that
  // names a person, or failing that, the row or card the text sits in.
  const OWNER_SEL = '[data-ath], [data-rec], [data-pid], [data-row-id]';
  function personIdOf(game, el) {
    const id = el.dataset.ath || el.dataset.rec || el.dataset.pid || el.dataset.rowId;
    if (!id) return null;
    // A table row can hold a school or a coach too; only people count.
    if (el.dataset.rowId && !el.dataset.ath && !el.dataset.rec && !el.dataset.pid) {
      const w = game.world || {};
      if (!(w.athletes && w.athletes[id]) && !(w.recruits && w.recruits[id])) return null;
    }
    return id;
  }
  function ownedByOther(game, el, myId) {
    const near = el.closest(OWNER_SEL);
    const nearId = near && personIdOf(game, near);
    if (nearId) return nearId !== myId;
    const row = el.closest('tr, .m-card, .lrow');
    if (!row) return false;
    const ids = [row, ...row.querySelectorAll(OWNER_SEL)].map((x) => (x.matches(OWNER_SEL) ? personIdOf(game, x) : null)).filter(Boolean);
    return ids.length > 0 && !ids.includes(myId);
  }

  function highlightPass() {
    hlQueued = false;
    const game = UI.state.game;
    if (!game || !game.isAthlete || !game.isAthlete()) return;
    const a = game.getPlayerAthlete && game.getPlayerAthlete();
    if (!a) return;
    const root = document.getElementById('root');
    if (!root) return;
    const scopes = [root, document.getElementById('active-modal')].filter(Boolean);
    const id = a.id;
    scopes.forEach((scope) => {
      scope.querySelectorAll(`[data-ath="${CSS.escape(id)}"]:not(.me-hl)`).forEach((el) => {
        el.classList.add('me-hl');
        const tr = el.closest('tr');
        if (tr) tr.classList.add('me-row');
      });
      const name = a.fullName;
      if (!name || name.length < 4) return;
      const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          if (!n.nodeValue || n.nodeValue.indexOf(name) < 0) return NodeFilter.FILTER_REJECT;
          const p = n.parentElement;
          if (!p || p.closest('.me-name, .me-hl, script, style, textarea, select, option, input, button.side-athlete-card, #sidebar .school-tag')) return NodeFilter.FILTER_REJECT;
          // Same name, different runner: leave it alone.
          if (ownedByOther(game, p, id)) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      });
      const hits = [];
      while (walker.nextNode()) hits.push(walker.currentNode);
      hits.forEach((n) => {
        const parts = n.nodeValue.split(name);
        const frag = document.createDocumentFragment();
        parts.forEach((p, i) => {
          if (p) frag.appendChild(document.createTextNode(p));
          if (i < parts.length - 1) {
            const s = document.createElement('span');
            s.className = 'me-name';
            s.textContent = name;
            frag.appendChild(s);
          }
        });
        n.parentNode.replaceChild(frag, n);
      });
    });
  }
  function queueHighlight() {
    if (hlQueued) return;
    hlQueued = true;
    requestAnimationFrame(highlightPass);
  }
  UI.highlightMe = highlightPass;
  if (typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(() => queueHighlight());
    const start = () => obs.observe(document.body, { childList: true, subtree: true });
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }

  // The sidebar card rides on every shell render.
  const baseShell = UI.renderShell;
  UI.renderShell = function () {
    baseShell.apply(this, arguments);
    const game = UI.state.game;
    if (!game || !game.isAthlete || !game.isAthlete()) return;
    // Anything that waited out a race broadcast or the Graduation screen
    // opens on the next screen.
    if (UI.state.popupsDeferred && UI.state.currentScreen !== 'racecenter' && UI.state.currentScreen !== 'athgrad') chainPopups();
    const tag = document.querySelector('#sidebar .school-tag');
    if (tag && UI.athleteSideCard) {
      tag.insertAdjacentHTML('afterend', UI.athleteSideCard(game));
      const card = document.querySelector('#sidebar [data-side-me]');
      if (card) card.addEventListener('click', () => UI.openAthlete(game, game.playerAthleteId));
    }
  };

  UI.screens.athsched = { render: renderSchedule, reset() { schedView = null; } };
  UI.screens.athclass = { render: renderClassRanks, reset() { rk.state = 'All'; rk.stars = 0; rk.source = 'All'; } };
  UI.screens.athroster = { render: renderRoster, reset() { rosterView = null; } };
})();
