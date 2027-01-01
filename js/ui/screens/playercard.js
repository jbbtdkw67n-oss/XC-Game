/*
 * Shared player card modal: full attribute breakdown for any athlete.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;

  const PHYSICAL_ATTRS = [
    ['vo2Max', 'VO₂ Max'], ['runningEconomy', 'Running Economy'], ['stamina', 'Stamina'],
    ['lactateThreshold', 'Lactate Threshold'], ['speed', 'Speed'], ['injuryResistance', 'Injury Resistance']
  ];

  // Mental & makeup (Update 21): a focused set. The first four move with what
  // happens on the course (see races/training engines); the rest are makeup
  // traits. Discipline and Coachability were retired into Work Ethic.
  const MENTAL_ATTRS = [
    ['confidence', 'Confidence'], ['mentalToughness', 'Mental Toughness'], ['consistency', 'Consistency'],
    ['raceIQ', 'Race IQ'], ['workEthic', 'Work Ethic'], ['leadership', 'Leadership'],
    ['academics', 'Academics'], ['coachRelationship', 'Coach Relationship'], ['teamRelationship', 'Team Relationship']
  ];

  const ACC_ICON = {
    natChampTeam: ':trophy-national:', natChampIndiv: '🥇', natRunnerUp: '🥈', runnerOfYear: '🏅',
    allAmerican: '🇺🇸', freshmanOfYear: '🌱', regChamp: ':trophy-regional:', confChamp: '🥇',
    confRunnerOfYear: '🏅', confFreshmanOfYear: '🌱',
    allConference: '🏅', academicAllAmerican: '📚', nxnChampion: '👟', nxnAllAmerican: '🎽',
    courseRecord: '🏁', hsStateChamp: '🥇', hsStateChampion: '🥇', hsAllState: '🎖️', hsStateTeamChamp: '🏆', nxrChampion: '👟'
  };

  // Accolades grouped logically (Update 13, Phase 5): National, Regional,
  // Conference, Academic, and High School honors in their own sections rather
  // than one long undifferentiated list. Chronological order is preserved
  // within each group.
  const ACC_GROUPS = [
    { label: 'National', types: ['natChampIndiv', 'natChampTeam', 'natRunnerUp', 'runnerOfYear', 'allAmerican', 'freshmanOfYear'] },
    { label: 'Regional', types: ['regChamp'] },
    { label: 'Conference', types: ['confChamp', 'confRunnerOfYear', 'confFreshmanOfYear', 'allConference'] },
    { label: 'Academic', types: ['academicAllAmerican'] },
    { label: 'Course Records', types: ['courseRecord'] },
    { label: 'High School', types: ['nxnChampion', 'nxnAllAmerican', 'nxrChampion', 'hsStateChamp', 'hsStateChampion', 'hsStateTeamChamp', 'hsAllState'] }
  ];

  /*
   * Organized Accolades (History & Legacy update, Phase 9): instead of a
   * chronological list, every accomplishment category is grouped together
   * with its years listed in order — "All-American: 2027 · 2028 · 2029".
   * Conference honors keep their conference next to the year; honors earned
   * outside Division I carry their division tag. Used by every profile:
   * live athletes, legends, alumni, and Hall of Famers.
   */
  const DIV_TAG = { DI: 'D1', DII: 'D2', DIII: 'D3' };

  // Phones keep the emoji of the major honours (titles, All-American,
  // All-Conference, state titles, NXN) and drop it for the year's awards
  // (Runner / Freshman of the Year), as asked.
  const NO_ICON_PHONE = new Set(['runnerOfYear', 'confRunnerOfYear', 'freshmanOfYear', 'confFreshmanOfYear']);
  function accIcon(type) {
    if (UI.isMobile() && NO_ICON_PHONE.has(type)) return '';
    return `<span data-keep-emoji>${ACC_ICON[type] || '🎖'}</span> `;
  }

  function accoladeTypeRows(rows) {
    // Sub-group the section's rows by honor type, years chronological.
    const order = [...new Set(rows.map((a) => a.type))];
    return order.map((type) => {
      const list = rows.filter((a) => a.type === type).sort((a, b) => a.year - b.year);
      const label = list[0].label || type;
      const yearTag = (a) => {
        const ctx = a.conference || (a.division && a.division !== 'DI' ? (DIV_TAG[a.division] || a.division) : '');
        return ctx
          ? `${a.year}&nbsp;<span style="color:var(--text-faint);">(${Utils.escapeHtml(ctx)})</span>`
          : `${a.year}`;
      };
      return `<div class="attr-row" style="padding:4px 0; align-items:flex-start; gap:12px;">
        <span style="flex:0 1 auto;">${accIcon(type)}<strong>${Utils.escapeHtml(label)}</strong>${list.length > 1 ? ` <span style="color:var(--text-faint); font-size:11.5px;">×${list.length}</span>` : ''}</span>
        <span style="text-align:right; color:var(--text-dim); font-size:12.5px; flex:1; min-width:0; overflow-wrap:anywhere;">${list.map(yearTag).join(' · ')}</span>
      </div>`;
    }).join('');
  }

  function accoladesCard(accolades, Legacy) {
    if (!accolades || !accolades.length) return '';
    const sections = ACC_GROUPS.map((grp) => {
      const rows = accolades.filter((a) => grp.types.includes(a.type));
      if (!rows.length) return '';
      return `<div style="margin-bottom:6px;">
        <div style="font-size:11.5px; text-transform:uppercase; letter-spacing:0.04em; color:var(--text-faint); margin:4px 0;">${grp.label} — ${rows.length}</div>
        ${accoladeTypeRows(rows)}</div>`;
    }).join('');
    // Any accolade type not in a known group still shows (forward-compatible).
    const other = accolades.filter((a) => !ACC_GROUPS.some((g) => g.types.includes(a.type)));
    const otherHtml = other.length ? `<div style="margin-bottom:6px;">
      <div style="font-size:11.5px; text-transform:uppercase; letter-spacing:0.04em; color:var(--text-faint); margin:4px 0;">Other — ${other.length}</div>
      ${accoladeTypeRows(other)}</div>` : '';
    return `
      <div class="card" style="padding:12px; margin-bottom:14px;">
        <h3>Career Accolades — ${accolades.length}</h3>
        <div style="max-height:280px; overflow-y:auto;">${sections}${otherHtml}</div>
      </div>`;
  }
  UI._accoladesCard = accoladesCard;

  /*
   * School crest: a colored disc with the program's initial (the same look as
   * the Available Jobs picker), for any school — current or long gone.
   */
  function schoolColors(school, name) {
    if (school && Array.isArray(school.colors) && school.colors.length >= 2) return school.colors;
    const meta = window.XCD.data.schoolMeta ? window.XCD.data.schoolMeta(name || (school && school.name) || '') : null;
    return (meta && meta.colors) || ['#7a869a', '#c8d0dc'];
  }
  UI.schoolCrest = function (school, size, name) {
    const nm = name || (school && school.name) || '?';
    const colors = schoolColors(school, nm);
    const initial = nm.trim().charAt(0) || '?';
    return `<span class="job-crest" style="width:${size}px; height:${size}px; background:${colors[0]}; font-size:${Math.round(size * 0.44)}px;">${Utils.escapeHtml(initial)}</span>`;
  };

  /*
   * "Transferred from" pill for a profile header: the school the athlete
   * most recently left, with its crest and the season they arrived. A
   * runner who followed their coach says so.
   */
  UI.transferFromPill = function (game, history) {
    const list = Array.isArray(history) ? history : [];
    if (!list.length) return '';
    const last = list[list.length - 1];
    const from = game && game.getSchool(last.fromSchoolId);
    const how = last.followedCoach
      ? `<span class="xfer-tag follow" title="Followed ${Utils.escapeHtml(last.followedCoach)} to ${Utils.escapeHtml(last.toName || '')}">🧳 Followed ${Utils.escapeHtml(last.followedCoach)}</span>`
      : last.cut ? '<span class="xfer-tag">Roster cut</span>' : '';
    const more = list.length > 1 ? `<span class="xfer-tag" title="${list.map((t) => `${t.year}: ${t.fromName} → ${t.toName}`).join(' • ')}">+${list.length - 1} earlier</span>` : '';
    return `<div class="xfer-pill" title="Transferred from ${Utils.escapeHtml(last.fromName)} (${last.fromDivision || 'DI'}) in ${last.year}">
      <span class="xfer-arrow">↪</span><span class="xfer-label">Transferred from</span>
      <span class="xfer-school">${UI.schoolCrest(from, 18, last.fromName)}
        <strong>${Utils.escapeHtml(last.fromName)}</strong>
        <span class="xfer-year">${last.fromDivision && last.fromDivision !== 'DI' ? Utils.escapeHtml(last.fromDivision) + ' · ' : ''}’${String(last.year).slice(2)}</span></span>
      ${how}${more}
    </div>`;
  };

  // The full ledger of moves, oldest first, as list rows.
  UI.transferHistoryCard = function (game, history) {
    const list = Array.isArray(history) ? history : [];
    if (!list.length) return '';
    return `
      <div class="card" style="padding:12px; margin-bottom:14px;">
        <h3>Transfer History</h3>
        ${UI.listGroup(list.map((t) => UI.listRow({
          badge: UI.schoolCrest(game && game.getSchool(t.fromSchoolId), 28, t.fromName),
          title: `${Utils.escapeHtml(t.fromName)} <span style="color:var(--text-faint);">→</span> ${Utils.escapeHtml(t.toName)}`,
          sub: t.followedCoach ? `🧳 Followed ${Utils.escapeHtml(t.followedCoach)}`
            : t.cut ? 'Roster cut — continued their career' : t.summer ? 'Summer transfer window' : 'Transfer portal',
          meta: `<span class="big">${t.year}</span><div class="small">${Utils.escapeHtml(t.fromDivision || 'DI')}</div>`
        })), { scroll: false })}
      </div>`;
  };

  UI.showPlayerCard = function (athlete, game) {
    const school = athlete.schoolId ? game.getSchool(athlete.schoolId) : null;
    const heightFt = Math.floor(athlete.heightIn / 12);
    const heightIn = athlete.heightIn % 12;

    const attrRows = (attrs) => attrs.map(([key, label]) => `
      <div class="attr-row">
        <span class="attr-name">${label}</span>
        ${UI.ratingBadge(athlete[key])}
      </div>`).join('');

    const statusColor = athlete.fatigue > 70 ? 'red' : athlete.fatigue > 40 ? 'yellow' : 'green';
    const moraleColor = athlete.morale < 40 ? 'red' : athlete.morale < 65 ? 'yellow' : 'green';

    // Permanent award badges (Part 10) — earned years, displayed for life.
    const Legacy = window.XCD.engine.Legacy;
    const badges = Legacy ? Legacy.badgesFor(athlete) : [];
    const badgesHtml = badges.length ? `
      <div class="pc-badges" style="display:flex; flex-wrap:wrap; gap:8px; margin:0 0 14px;">
        ${badges.map((b) => `
          <span data-keep-emoji style="background:var(--accent-soft); border:1px solid var(--border); border-radius:14px; padding:4px 10px; font-size:12.5px;"
            title="${b.label}${b.years.length ? ' — ' + b.years.join(', ') : ''}">
            ${b.icon} <span class="pc-badge-label">${b.label}</span>${b.years.length ? ` <span class="pc-badge-years" style="color:var(--text-dim);">${UI.isMobile() ? b.years.map((y) => '’' + String(y).slice(-2)).join(' ') : b.years.join(' · ')}</span>` : ''}
          </span>`).join('')}
      </div>` : '';

    // Full career accolade ledger (Update 4, Part 1): every honor with its
    // division, conference, and year — a complete historical record that
    // preserves honors earned across multiple divisions/conferences.
    const accolades = Legacy ? Legacy.accoladesFor(athlete) : [];
    const accoladesHtml = accoladesCard(accolades, Legacy);

    // Athlete Career Records (Course Records): the course records this athlete
    // currently holds — a live, clickable accolade separate from the permanent
    // ledger (course records can be broken; national/major titles still lead a
    // résumé). Opens the full list of every course record held.
    const Courses = window.XCD.engine.Courses;
    const crCount = Courses ? Courses.courseHoldCount(game, athlete.id) : 0;
    const courseRecordHtml = crCount ? `
      <div style="margin:0 0 14px;">
        <span class="clickable cr-holder-pill" id="pc-course-records" style="cursor:pointer; display:inline-block; background:var(--accent-soft); border:1px solid var(--accent); border-radius:14px; padding:4px 12px; font-size:12.5px;">
          <span data-keep-emoji>🏆</span> <strong>Course Record Holder</strong> — ${crCount} Course${crCount > 1 ? 's' : ''} <span style="color:var(--accent-hover);">▸</span>
        </span>
      </div>` : '';

    // Accolade summary chips shown at the very top (UI overhaul): the honors
    // and career headline stats a reader wants first, before anything else.
    const cs = athlete.careerStats || { races: 0, wins: 0, top5: 0 };
    const hy = athlete.honorYears || {};
    const summaryChips = [
      { n: (hy.natChamp || []).length, icon: '🥇', label: 'Natl Titles' },
      { n: (hy.allAmerican || []).length, icon: '🇺🇸', label: 'All-American' },
      { n: (hy.confChamp || []).length, icon: '🏅', label: 'Conf Titles' },
      { n: crCount, icon: '🏆', label: 'Course Recs' }
    ].filter((c) => c.n > 0);
    const summaryStripHtml = `
      <div class="grid cols-4 pc-sum" style="margin-bottom:14px;">
        <div class="stat-tile desktop-only"><div class="label">Overall</div><div class="value">${athlete.currentOverall}</div><div class="sub">POT ${Math.round(athlete.potential)}</div></div>
        <div class="stat-tile"><div class="label">Races</div><div class="value">${cs.races}</div><div class="sub">${cs.wins} wins</div></div>
        <div class="stat-tile mobile-only"><div class="label">Wins</div><div class="value">${cs.wins}</div></div>
        <div class="stat-tile"><div class="label">Top-5s</div><div class="value">${cs.top5}</div></div>
        <div class="stat-tile"><div class="label">Honors</div><div class="value">${summaryChips.reduce((s, c) => s + c.n, 0)}</div><div class="sub">${summaryChips.length ? summaryChips.map((c) => `${c.icon}${c.n}`).join(' ') : 'building a résumé'}</div></div>
      </div>`;

    // Transfer Risk Indicator (spec Part 2, Section 14): the athlete's
    // Transfer Desire as a five-step level; expanding it reveals exactly
    // what's pushing them out — or anchoring them home.
    const risk = window.XCD.engine.Portal && window.XCD.engine.Portal.transferRisk
      ? window.XCD.engine.Portal.transferRisk(game, athlete)
      : null;
    const riskHtml = risk ? `
      <div class="attr-row" style="align-items:flex-start;"><span class="attr-name">Transfer Risk</span>
        <details style="text-align:right;">
          <summary style="cursor:pointer; color:${risk.level.color}; font-weight:700; list-style:none;">
            ${risk.graduating ? '<span style="color:var(--text-faint); font-weight:400;">— (finishing career)</span>' : `${risk.level.label} ▾`}
          </summary>
          ${risk.graduating ? '' : `
          <div style="font-size:12px; color:var(--text-dim); margin-top:4px;">
            ${(risk.level.key === 'very-low' || risk.level.key === 'low') && risk.anchors.length
              ? risk.anchors.map((r) => `<div>✓ ${Utils.escapeHtml(r)}</div>`).join('')
              : risk.reasons.length
                ? risk.reasons.map((r) => `<div>• ${Utils.escapeHtml(r)}</div>`).join('')
                : '<div>No pressing concerns</div>'}
          </div>`}
        </details>
      </div>` : '';

    // Injury history (Injury System Expansion): the permanent career ledger,
    // with the long-term toll of repeated major injuries spelled out — now a
    // clean, scrollable list of rows.
    const ci = athlete.careerInjuries || [];
    const majors = ci.filter((i) => i.major).length;
    const injuryHistoryHtml = ci.length ? `
      <div class="card" style="padding:12px; margin-bottom:14px;">
        <h3>Injury History — ${ci.length}${majors ? ` (${majors} major)` : ''}</h3>
        ${(athlete.potentialLostToInjury || 0) > 0 ? `
          <div style="color:var(--danger); font-size:12.5px; margin:4px 0 8px;">
            ⚠ Repeated major injuries have lowered this athlete's long-term ceiling
            (−${athlete.potentialLostToInjury} potential) and slowed future development.
          </div>` : ''}
        ${UI.listGroup(ci.slice().reverse().map((inj) => UI.listRow({
          badge: '🩼', tone: inj.major ? 'bad' : 'warn',
          title: `${Utils.escapeHtml(inj.type)}${inj.major ? ' <span style="color:var(--danger); font-size:10.5px; font-weight:700;">MAJOR</span>' : ''}`,
          sub: `Week ${inj.week}, ${inj.year}`,
          meta: `<span class="big">${inj.weeks}</span><div class="small">weeks out</div>`
        })))}
      </div>` : '';

    // Career overall progression (Update 4, Part 10).
    const oh = athlete.overallHistory || [];
    const progressHtml = oh.length >= 2 ? `
      <div class="card" style="padding:12px; margin-bottom:14px;">
        <h3>Career Progression</h3>
        <div style="display:flex; align-items:flex-end; gap:3px; height:48px;">
          ${oh.slice(-8).map((h) => `<div title="${h.year}: ${h.overall} OVR" style="flex:1; background:var(--accent); opacity:0.75; border-radius:2px 2px 0 0; height:${Math.max(6, h.overall * 0.48)}px;"></div>`).join('')}
        </div>
        <div style="font-size:11.5px; color:var(--text-faint); margin-top:4px;">${oh[0].year} (${oh[0].overall}) → ${oh[oh.length - 1].year} (${oh[oh.length - 1].overall})</div>
      </div>` : '';

    // Recent races as clean status rows (win → gold, top-10 → accent, DNF →
    // bad, otherwise muted) instead of a dense table.
    const raceLogHtml = (athlete.raceLog && athlete.raceLog.length) ? `
      <div class="card" style="padding:12px; margin-bottom:14px;">
        <h3>Recent Races</h3>
        ${UI.listGroup(athlete.raceLog.slice().reverse().map((r) => {
          const tone = r.dnf ? 'bad' : r.p === 1 ? 'gold' : r.p <= 10 ? 'accent' : 'muted';
          const badge = r.dnf ? '—' : (r.p === 1 ? '🥇' : r.p);
          return UI.listRow({
            badge, tone,
            title: Utils.escapeHtml(r.m),
            sub: `Wk ${r.w}, ${r.y} • ${r.d}`,
            meta: `<span class="big">${r.dnf ? 'DNF' : Utils.ordinal(r.p)}</span><div class="small">${r.t != null ? window.XCD.engine.Races.formatTime(r.t) : '—'}</div>`
          });
        }))}
      </div>` : '';

    // Live status meters (fatigue / sharpness / morale / fitness).
    const statusMetersHtml = `
      <div class="grid cols-4 meter-stats" style="margin-bottom:16px;">
        ${UI.meterStat('Fatigue', Math.round(athlete.fatigue), UI.meter(athlete.fatigue, statusColor))}
        ${UI.meterStat(`Sharpening${athlete.peakBonus > 0 ? ' ⚡' : ''}`, Math.round(athlete.sharpness ?? 55), UI.meter(Math.round(athlete.sharpness ?? 55)))}
        ${UI.meterStat('Morale', Math.round(athlete.morale), UI.meter(athlete.morale, moraleColor))}
        ${UI.meterStat('Base', Math.round(athlete.fitness), UI.meter(athlete.fitness))}
      </div>`;

    const statusCareerHtml = `
      <div class="grid cols-2" style="margin-bottom:14px;">
        <div class="card" style="padding:12px;">
          <h3>Status &amp; Career</h3>
          <div class="attr-row"><span class="attr-name">Health</span><span>${
            athlete.injury
              ? `<span style="color:var(--danger);">Injured — ${Utils.escapeHtml(athlete.injury.type)} (${athlete.injury.weeksRemaining} wk)</span>`
              : athlete.health === 'Recovering'
                ? `<span style="color:var(--warning);">Recovering — rebuilding race form (~${Math.max(1, athlete.recentInjuryWeeks || 1)} wk)</span>`
                : Utils.escapeHtml(athlete.health)
          }</span></div>
          ${riskHtml}
          ${(() => {
            // NCAA eligibility panel (Update 20 — redshirts removed): five
            // straight years of eligibility, the academic year, and when the
            // eligibility clock expires.
            const elig = window.XCD.data.eligibilityFor
              ? window.XCD.data.eligibilityFor(school || 'DI') : { seasons: 5, clockYears: 5 };
            const onCampus = athlete.yearsOnCampus || 1;
            const expires = game.year + Math.max(0, elig.clockYears - onCampus);
            return `
          <div class="attr-row"><span class="attr-name">Seasons Remaining</span><span><strong>${athlete.eligibilityRemaining}</strong> of ${elig.seasons} <span style="color:var(--text-faint); font-size:11.5px;">(${elig.seasons}-year eligibility)</span></span></div>
          <div class="attr-row"><span class="attr-name">Academic Year</span><span>${athlete.classYear} <span style="color:var(--text-faint); font-size:11.5px;">• Year ${onCampus} on campus</span></span></div>
          <div class="attr-row"><span class="attr-name">Eligibility Expires</span><span>${expires <= game.year ? `<span style="color:var(--warning);">After this season</span>` : `End of ${expires}`}</span></div>`;
          })()}
          ${(() => {
            // Training response (Progression Realism): how this athlete's body
            // responds to training — learned by coaching them, so hidden on
            // other programs' runners and until your staff has watched them.
            const T = window.XCD.engine.Training;
            const gc = T && T.responseRead ? T.responseRead(game, athlete) : null;
            if (!gc) return '';
            const ta = T.trainingAgeOf ? Math.round(T.trainingAgeOf(athlete) * 10) / 10 : null;
            const curveRow = `<div class="attr-row" id="pc-response"><span class="attr-name">Training Response</span><span title="${Utils.escapeHtml(gc.desc)}">${gc.icon} ${gc.label}</span></div>`
              + (ta != null ? `<div class="attr-row" id="pc-training-age"><span class="attr-name">Training Age</span><span title="Years of serious training, counted from healthy miles. Ratings like VO₂max level off after a few years; threshold and economy keep improving for many more.">${ta} yrs</span></div>` : '');
            const o = T && T.growthOutlook ? T.growthOutlook(game, athlete) : null;
            if (!o) return curveRow;
            const ceilTip = 'How far this athlete will develop here. A better coach, better '
              + 'facilities and well-executed training raise it toward their potential.';
            return curveRow
              + `<div class="attr-row" id="pc-ceiling-here"><span class="attr-name">Ceiling Here</span><span title="${Utils.escapeHtml(ceilTip)}">${o.ceiling} <span style="color:var(--text-faint); font-size:11.5px;">of ${Math.round(athlete.potential)} POT</span></span></div>`;
          })()}
          ${(() => {
            const st = athlete.starRating || 0;
            if (!st && !athlete.nationalRank) return '';
            const starStr = st
              ? `<span style="color:var(--gold, #d4af37);" title="${st}-star recruit">${'★'.repeat(st)}<span style="color:var(--text-faint);">${'☆'.repeat(5 - st)}</span></span>`
              : '';
            const bits = [];
            if (athlete.nationalRank) bits.push(`#${athlete.nationalRank} nationally`);
            if (athlete.stateRank && athlete.hometownState && athlete.hometownState !== 'INT') {
              bits.push(`#${athlete.stateRank} in ${Utils.escapeHtml(athlete.hometownState)}`);
            }
            const cls = athlete.gradYear ? ` <span style="color:var(--text-faint); font-size:11.5px;">(Class of ${athlete.gradYear})</span>` : '';
            return `<div class="attr-row"><span class="attr-name">Recruiting Rank</span><span>${
              athlete.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : ''
            }${starStr}${bits.length ? ` <span style="color:var(--text-faint); font-size:11.5px;">${bits.join(' · ')}</span>` : ''}${cls}</span></div>`;
          })()}
          <div class="attr-row"><span class="attr-name">Races / Wins / Top-5s</span><span>${athlete.careerStats.races} / ${athlete.careerStats.wins} / ${athlete.careerStats.top5}</span></div>
          ${athlete.hsPB !== undefined ? `<div class="attr-row"><span class="attr-name">HS 5K PB</span><span title="Official high-school personal best — permanent history">${window.XCD.engine.Races.formatTime(athlete.hsPB)}</span></div>` : ''}
          ${athlete.nxn && athlete.nxn.finish ? `<div class="attr-row"><span class="attr-name">NXN Finish</span><span>${athlete.nxn.finish === 1 ? '🥇 Champion' : '#' + athlete.nxn.finish}${athlete.nxn.year ? ` (${athlete.nxn.year})` : ''}</span></div>` : ''}
          ${Object.entries(athlete.careerStats.personalBests || {}).map(([k, t]) =>
            `<div class="attr-row"><span class="attr-name">PR ${k}</span><span>${window.XCD.engine.Races ? window.XCD.engine.Races.formatTime(t) : t}</span></div>`).join('')}
        </div>
        <div class="card" style="padding:12px;">
          <h3>Preferences</h3>
          <div class="attr-row"><span class="attr-name">Distance</span><span>${athlete.preferredDistance}</span></div>
          <div class="attr-row"><span class="attr-name">Climate</span><span>${athlete.preferredClimate}</span></div>
          <div class="attr-row"><span class="attr-name">School Size</span><span>${athlete.preferredSchoolSize}</span></div>
        </div>
      </div>`;

    const ratingsHtml = `
      <div class="card" style="padding:12px; margin-bottom:14px;">
        <h3>Physical Ratings</h3>
        <div class="attr-grid">${attrRows(PHYSICAL_ATTRS)}</div>
      </div>
      <div class="card" style="padding:12px;">
        <h3>Mental &amp; Makeup</h3>
        <div class="attr-grid">${attrRows(MENTAL_ATTRS)}</div>
      </div>`;

    // History tab body (progression + races + injuries), with a graceful
    // empty state so the tab is never blank.
    const transferHistoryHtml = UI.transferHistoryCard(game, athlete.transferHistory);
    const historyBody = (progressHtml || raceLogHtml || injuryHistoryHtml || transferHistoryHtml)
      ? `${transferHistoryHtml}${progressHtml}${raceLogHtml}${injuryHistoryHtml}`
      : '<div class="card" style="padding:14px; color:var(--text-dim);">No races or injuries recorded yet — this athlete\'s story is just beginning.</div>';

    // Accolades tab body.
    const accoladesBody = `${courseRecordHtml}${accoladesHtml || '<div class="card" style="padding:14px; color:var(--text-dim);">No career accolades yet.</div>'}`;

    UI.showModal(`
      <button class="btn small modal-close" data-modal-close>✕ Close</button>
      <div class="player-card-header">
        <div style="flex:0 0 auto; margin-right:14px;">${UI.avatar(athlete, { size: 64, outfit: 'jersey' })}</div>
        <div class="who">
          <h2>${athlete.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : ''}${Utils.escapeHtml(athlete.fullName)}</h2>
          <div class="sub">
            ${athlete.classYear} • ${athlete.gender === 'M' ? "Men's" : "Women's"} •
            ${Utils.escapeHtml(athlete.hometownCity)}, ${athlete.hometownState === 'INT' ? Utils.escapeHtml(athlete.country || 'Intl') : athlete.hometownState} •
            ${heightFt}'${heightIn}" / ${athlete.weightLb} lb • Age ${athlete.age}
          </div>
          <div class="sub">
            ${school ? Utils.escapeHtml(school.name) + ' • ' : ''}Major: ${Utils.escapeHtml(athlete.major)} •
            ${Utils.escapeHtml(athlete.personality)}${athlete.isWalkOn ? ' • <span style="color:var(--text-faint);">Walk-On</span>' : ''}
          </div>
          ${UI.transferFromPill(game, athlete.transferHistory)}
        </div>
        <div class="desktop-only" style="text-align:right;">
          <div style="font-size:30px; font-weight:800;">${athlete.currentOverall}</div>
          <div style="font-size:12px; color:var(--text-dim);">OVERALL (POT ${athlete.potential})</div>
        </div>
        <div class="pc-ovr mobile-only"><div><b>${athlete.currentOverall}</b><span>Overall</span></div><div class="pot"><b>${Math.round(athlete.potential)}</b><span>Potential</span></div></div>
      </div>

      ${summaryStripHtml}
      ${badgesHtml}

      <div class="pc-tabs" role="tablist">
        <button data-pctab="overview" class="active">Overview</button>
        <button data-pctab="history">History</button>
        <button data-pctab="accolades">Accolades</button>
      </div>

      <div class="pc-tabpane" data-pcpane="overview">
        ${statusMetersHtml}
        ${statusCareerHtml}
        ${ratingsHtml}
      </div>
      <div class="pc-tabpane" data-pcpane="history" hidden>
        ${historyBody}
      </div>
      <div class="pc-tabpane" data-pcpane="accolades" hidden>
        ${accoladesBody}
      </div>
    `, (modal) => {
      const cr = modal.querySelector('#pc-course-records');
      if (cr && UI.showAthleteCourseRecords) {
        cr.addEventListener('click', () => UI.showAthleteCourseRecords(game, athlete.id, athlete.fullName));
      }
      UI.wireProfileTabs(modal);
    });
  };

  /*
   * Legend card (Update 12, Phase 3): the profile of a GRADUATED athlete,
   * rendered from an alumni / Hall of Fame ledger record — name, badges,
   * full accolade history, career stats, and legacy score. This is what
   * makes every historical name clickable forever, long after the live
   * Athlete object has left the world.
   */
  UI.showLegendCard = function (rec, game) {
    if (!rec) { UI.toast('That career is lost to history.', 'error'); return; }
    const Legacy = window.XCD.engine.Legacy;
    const GOAT = window.XCD.engine.GOAT;
    const badges = rec.badges || [];
    const accolades = (rec.accolades || []).slice()
      .sort((a, b) => (a.year - b.year)); // chronological within each grouped section
    const stats = rec.stats || {};
    const legacyScore = rec.legacyScore ?? (GOAT ? GOAT.athleteScore({
      accolades: rec.accolades || [], stats,
      seasons: (rec.overallHistory || []).length || 4
    }) : '—');
    const oh = rec.overallHistory || [];
    const winPct = stats.races ? Math.round((stats.wins / stats.races) * 1000) / 10 : 0;
    const school = rec.schoolId && game ? game.getSchool(rec.schoolId) : null;

    // A legend can still hold course records long after graduating — a mark
    // that stands for decades is exactly what the record book is for.
    const Courses = window.XCD.engine.Courses;
    const crCount = (Courses && rec.athleteId) ? Courses.courseHoldCount(game, rec.athleteId) : 0;
    const courseRecordHtml = crCount ? `
      <div style="margin:0 0 14px;">
        <span class="clickable" id="legend-course-records" style="cursor:pointer; display:inline-block; background:var(--accent-soft); border:1px solid var(--accent); border-radius:14px; padding:4px 12px; font-size:12.5px;">
          <span data-keep-emoji>🏆</span> <strong>Course Record Holder</strong> — ${crCount} Course${crCount > 1 ? 's' : ''} <span style="color:var(--accent-hover);">▸</span>
        </span>
      </div>` : '';

    UI.showModal(`
      <button class="btn small modal-close" data-modal-close>✕ Close</button>
      <div class="player-card-header">
        <div style="flex:0 0 auto; margin-right:14px;">${UI.avatar(rec, { size: 64, outfit: 'jersey' })}</div>
        <div class="who">
          <h2>${rec.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : '🏛 '}${Utils.escapeHtml(rec.name)}</h2>
          <div class="sub">
            ${rec.gender ? (rec.gender === 'M' ? "Men's • " : "Women's • ") : ''}
            <span class="${school ? 'clickable' : ''}" id="legend-school" ${school ? 'style="cursor:pointer; color:var(--accent-hover);"' : ''}>${Utils.escapeHtml(rec.school || '?')}</span>
            ${rec.gradYear ? ` • Class of ${rec.gradYear}` : ''}${rec.yearsCompeted ? ` • Competed ${rec.yearsCompeted}` : ''}
            ${rec.inducted ? ` • <span style="color:var(--gold, #d4a017);">Hall of Fame ’${String(rec.inducted).slice(2)}</span>` : ''}
          </div>
          ${UI.transferFromPill(game, rec.transferHistory)}
        </div>
        <div style="text-align:right;">
          <div style="font-size:30px; font-weight:800;">${legacyScore}</div>
          <div style="font-size:12px; color:var(--text-dim);">LEGACY SCORE</div>
        </div>
      </div>

      ${badges.length ? `
      <div class="pc-badges" style="display:flex; flex-wrap:wrap; gap:8px; margin:0 0 14px;">
        ${badges.map((b) => `
          <span data-keep-emoji style="background:var(--accent-soft); border:1px solid var(--border); border-radius:14px; padding:4px 10px; font-size:12.5px;"
            title="${b.label}${b.years && b.years.length ? ' — ' + b.years.join(', ') : ''}">
            ${b.icon} <span class="pc-badge-label">${b.label}</span>${b.years && b.years.length ? ` <span class="pc-badge-years" style="color:var(--text-dim);">${UI.isMobile() ? b.years.map((y) => '’' + String(y).slice(-2)).join(' ') : b.years.join(' · ')}</span>` : ''}
          </span>`).join('')}
      </div>` : ''}
      ${courseRecordHtml}

      <div class="grid cols-4" style="margin-bottom:16px;">
        <div class="stat-tile"><div class="label">Races</div><div class="value">${stats.races ?? '—'}</div></div>
        <div class="stat-tile"><div class="label">Wins</div><div class="value">${stats.wins ?? 0}</div><div class="sub">${winPct}% win rate</div></div>
        <div class="stat-tile"><div class="label">Top-5 Finishes</div><div class="value">${stats.top5 ?? 0}</div></div>
        <div class="stat-tile"><div class="label">Seasons</div><div class="value">${oh.length || '—'}</div></div>
      </div>

      <div class="pc-tabs" role="tablist">
        <button data-pctab="accolades" class="active">Accolades</button>
        <button data-pctab="career">Career</button>
      </div>

      <div class="pc-tabpane" data-pcpane="accolades">
        ${accolades.length
          ? accoladesCard(accolades, Legacy)
          : '<div class="card" style="padding:12px; margin-bottom:14px; color:var(--text-dim);">A career remembered for the wins, not the hardware.</div>'}
      </div>

      <div class="pc-tabpane" data-pcpane="career" hidden>
        ${UI.transferHistoryCard(game, rec.transferHistory)}
        ${stats.prs && Object.keys(stats.prs).length ? `
        <div class="card" style="padding:12px; margin-bottom:14px;">
          <h3>Personal Bests</h3>
          ${Object.entries(stats.prs).sort().map(([k, t]) =>
            `<div class="attr-row"><span class="attr-name">PR ${k}</span><span>${window.XCD.engine.Races.formatTime(t)}</span></div>`).join('')}
        </div>` : ''}
        ${oh.length >= 2 ? `
        <div class="card" style="padding:12px;">
          <h3>Career Progression</h3>
          <div style="display:flex; align-items:flex-end; gap:3px; height:48px;">
            ${oh.slice(-8).map((h) => `<div title="${h.year}: ${h.overall} OVR" style="flex:1; background:var(--accent); opacity:0.75; border-radius:2px 2px 0 0; height:${Math.max(6, h.overall * 0.48)}px;"></div>`).join('')}
          </div>
          <div style="font-size:11.5px; color:var(--text-faint); margin-top:4px;">${oh[0].year} (${oh[0].overall}) → ${oh[oh.length - 1].year} (${oh[oh.length - 1].overall})</div>
        </div>` : ''}
        ${(!stats.prs || !Object.keys(stats.prs).length) && oh.length < 2
          ? '<div class="card" style="padding:12px; color:var(--text-dim);">No detailed career record preserved for this legend.</div>' : ''}
      </div>
    `, (modal) => {
      const se = modal.querySelector('#legend-school');
      if (se && school) se.addEventListener('click', () => UI.showSchoolCard(school, game));
      const cr = modal.querySelector('#legend-course-records');
      if (cr && UI.showAthleteCourseRecords) cr.addEventListener('click', () => UI.showAthleteCourseRecords(game, rec.athleteId, rec.name));
      UI.wireProfileTabs(modal);
    });
  };

  /*
   * Universal athlete profile opener (Update 12, Phase 3): resolves a name
   * to the right card no matter where the career stands — a live roster
   * athlete, a recruit, a decorated alumnus, or a Hall of Famer. Every
   * athlete click in the game routes through here so there are no dead ends.
   */
  UI.openAthlete = function (game, athleteId, fallbackName) {
    if (athleteId) {
      const live = game.getAthlete(athleteId) || (game.world.recruits || {})[athleteId];
      if (live) { UI.showPlayerCard(live, game); return true; }
      const alum = (game.history.alumni || []).find((x) => x.athleteId === athleteId);
      if (alum) { UI.showLegendCard(alum, game); return true; }
      const hof = (game.history.hallOfFame || []).find((x) => x.athleteId === athleteId);
      if (hof) { UI.showLegendCard(hof, game); return true; }
      // We had a specific athlete id but nothing preserved a full profile for
      // it (a graduated holder who never made the alumni ledger). Names repeat
      // across a long dynasty, so we must NOT guess a same-named person here —
      // that would open the WRONG athlete. Show what the record itself carries.
      if (fallbackName) {
        UI.showLegendCard({ name: fallbackName, school: '?', stats: {}, accolades: [] }, game);
        return true;
      }
      return false;
    }
    // No id at all (old saves recorded some marks by name only): a name match is
    // the best we can do, and there is no id to contradict it.
    if (fallbackName) {
      const alum = (game.history.alumni || []).slice().reverse().find((x) => x.name === fallbackName);
      if (alum) { UI.showLegendCard(alum, game); return true; }
      const hof = (game.history.hallOfFame || []).slice().reverse().find((x) => x.name === fallbackName);
      if (hof) { UI.showLegendCard(hof, game); return true; }
      UI.showLegendCard({ name: fallbackName, school: '?', stats: {}, accolades: [] }, game);
      return true;
    }
    return false;
  };

  /*
   * Historical championship team card (History & Legacy update, Phase 10):
   * opening a legendary team shows the roster that ACTUALLY won that season
   * — names, class years, ratings at the time, finishing places and times,
   * and All-America honors — permanently preserved, never the current
   * roster. Every runner and the coach open their own profiles.
   */
  UI.showChampionTeamCard = function (game, t) {
    if (!t) return;
    const gTag = t.gender === 'M' ? "Men's" : "Women's";
    const DIV_LABELS = { DI: 'D1', DII: 'D2', DIII: 'D3' };
    const roster = t.roster || [];
    const rich = roster.some((r) => r.classYear || r.overall);
    const ft = window.XCD.engine.Races.formatTime;
    UI.showModal(`
      <button class="btn small modal-close" data-modal-close>✕ Close</button>
      <h2>:trophy-national: ${t.year} ${Utils.escapeHtml(t.school)} — ${gTag} National Champions</h2>
      <div style="color:var(--text-dim); font-size:12.5px; margin-bottom:10px;">
        ${DIV_LABELS[t.division] || t.division || 'D1'} • ${Utils.escapeHtml(t.conference || '')} •
        Coach: <span class="clickable" id="champ-team-coach" style="cursor:pointer;">${t.coachName ? UI.personName(game, 'coach', t.coachId, t.coachName, { link: false }) : '—'}</span>
      </div>
      <div class="grid cols-4" style="margin-bottom:12px;">
        <div class="stat-tile"><div class="label">National Finish</div><div class="value">1st</div>${t.teamScore != null ? `<div class="sub">${t.teamScore} points</div>` : ''}</div>
        <div class="stat-tile"><div class="label">Margin</div><div class="value">${t.margin != null ? t.margin : '—'}</div><div class="sub">over the runner-up</div></div>
        <div class="stat-tile"><div class="label">Team Rating</div><div class="value">${t.teamOverall || '—'}</div><div class="sub">scoring five, that season</div></div>
        <div class="stat-tile"><div class="label">Conference</div><div class="value">${t.wonConference === undefined ? '—' : (t.wonConference ? ':trophy-conference: 1st' : '—')}</div><div class="sub">${t.wonConference ? 'conference champions' : 'conference finish'}</div></div>
      </div>
      ${roster.length ? `
      <div class="card" style="padding:12px;">
        <h3>The Championship Roster — as they were in ${t.year}</h3>
        <div class="table-wrap"><table class="data">
          <thead><tr><th class="col-rank">Finish</th><th class="col-grow">Runner</th>${rich ? '<th>Class</th><th class="num">OVR</th><th class="num">Time</th>' : ''}<th>Honors</th></tr></thead>
          <tbody>${roster.map((r) => `
            <tr class="clickable" data-ath="${r.athleteId || ''}" data-ath-name="${Utils.escapeHtml(r.name)}" style="cursor:pointer;">
              <td>${Utils.ordinal(r.place)}</td>
              <td>${UI.personName(game, 'ath', r.athleteId, r.name, { link: false, extra: { gender: t.gender, schoolId: t.schoolId } })}</td>
              ${rich ? `
                <td>${Utils.escapeHtml(r.classYear || '—')}</td>
                <td class="num">${r.overall ?? '—'}</td>
                <td class="num">${r.time ? ft(r.time) : '—'}</td>` : ''}
              <td>${r.allAmerican ? '🇺🇸 All-American' : (r.place === 1 ? '🥇 National Champion' : '')}</td>
            </tr>`).join('')}</tbody>
        </table></div>
        <div style="color:var(--text-faint); font-size:11.5px; margin-top:6px;">
          Class years, ratings, and times are the season they won — preserved forever. Tap any runner for their full profile.
        </div>
      </div>` : '<div style="color:var(--text-dim); font-size:13px;">The roster ledger for this title predates roster preservation.</div>'}
    `, (modal) => {
      modal.querySelectorAll('[data-ath]').forEach((tr) => {
        tr.addEventListener('click', () => UI.openAthlete(game, tr.dataset.ath, tr.dataset.athName));
      });
      const cb = modal.querySelector('#champ-team-coach');
      if (cb && t.coachName && t.coachName !== '—') cb.addEventListener('click', () => UI.openCoach(game, t.coachId, t.coachName));
    });
  };

  // Universal coach opener: live coach (by id, then by name for active CPU
  // coaches), then the permanent registry. Every coaching career opens
  // forever — nothing ever "fades" (Phase 4) — and an ACTIVE coach always
  // resolves to their real, live profile rather than a blank fallback, no
  // matter where the click came from (champions, records, timelines).
  UI.openCoach = function (game, coachId, fallbackName) {
    if (coachId) {
      const live = game.getCoach(coachId);
      if (live) { UI.showCoachCard(live, game); return true; }
      const regById = (game.history.coachRegistry || []).slice().reverse().find((r) => r.coachId === coachId);
      if (regById) { UI.showCoachCard(regById, game, { retired: true }); return true; }
    }
    if (fallbackName) {
      // A currently-active coach (the player or any CPU coach) — their live
      // record is richer and more current than any archived copy, so it wins.
      const liveByName = Object.values(game.world.coaches || {})
        .find((c) => (c.fullName || `${c.firstName || ''} ${c.lastName || ''}`.trim()) === fallbackName);
      if (liveByName) { UI.showCoachCard(liveByName, game); return true; }
      const reg = (game.history.coachRegistry || []).slice().reverse().find((r) => r.name === fallbackName);
      if (reg) { UI.showCoachCard(reg, game, { retired: true }); return true; }
      const past = (game.history.playerCareers || []).slice().reverse().find((r) => r.name === fallbackName);
      if (past) { UI.showCoachCard(past, game, { retired: true }); return true; }
      // Pre-update saves pruned some careers; the profile still opens with
      // whatever the record books preserved.
      UI.showCoachCard({ fullName: fallbackName, name: fallbackName, careerRecord: {}, stints: [] }, game, { retired: true });
      return true;
    }
    return false;
  };
})();
