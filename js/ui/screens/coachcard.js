/*
 * Shared coach profile modal (Update 3): a detailed résumé for any coach —
 * active or retired — mirroring the athlete card. Age, career record,
 * schools coached with a timeline, reputation, Coach of the Year awards,
 * team and individual championships, athletes coached, winning percentage,
 * recruiting rankings, personality, coaching style, and career prestige.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const D = window.XCD.data;

  function tendencyLabels(coach) {
    return (coach.tendencies || [])
      .map((k) => (D.COACH_TENDENCIES.find((t) => t.key === k) || {}).label || k);
  }

  // Athlete Career (Phase 7): the honors a runner-turned-coach brought along.
  function runnerHonors(fr) {
    const h = fr.honors || {};
    const bits = [h.natChamp ? `${h.natChamp}× NCAA champ` : '', h.allAmerican ? `${h.allAmerican}× All-American` : '', h.confChamp ? `${h.confChamp}× conf champ` : '']
      .filter(Boolean);
    return bits.length ? ` • ${bits.join(', ')}` : '';
  }

  function philosophyLine(coach) {
    const tp = D.trainingPhilosophy(coach.trainingPhilosophy);
    const rp = D.racePhilosophy(coach.racePhilosophy);
    return `<span data-keep-emoji>${tp.icon}</span> ${tp.label} · <span data-keep-emoji>${rp.icon}</span> ${rp.label}`;
  }

  /*
   * `coach` is a live Coach instance (has schoolId, ratings) OR a retired
   * registry record (has careerRecord, stints, reputationLabel). Both share
   * enough shape to render a profile; missing live-only fields degrade gracefully.
   */
  UI.showCoachCard = function (coach, game, opts = {}) {
    const cr = coach.careerRecord || {};
    const retired = !!opts.retired || (!coach.schoolId && !coach.id);
    const school = (coach.schoolId && game) ? game.getSchool(coach.schoolId) : null;
    const repLabel = coach.reputationLabel ||
      ((D.reputationLevel(coach.reputation || 0, coach.role) || {}).label || '');
    const repIcon = (D.reputationLevel(coach.reputation || 0, coach.role) || {}).icon || '';
    const archIcon = (D.COACH_ARCHETYPES.find((a) => a.key === coach.archetype) || {}).icon || '🧢';

    // Career timeline from stints (schools coached, in order, with years).
    const stints = (coach.stints || []).slice().sort((a, b) => a.startYear - b.startYear);
    const yearsCoached = cr.seasons || stints.reduce((s, st) => s + Math.max(0, (st.endYear || (game ? game.year : st.startYear)) - st.startYear), 0);

    // Every school on the card opens its program profile. Stints carry the
    // school id; fall back to the name for records that predate it.
    const schoolFor = (id, name) => {
      if (!game) return null;
      return (id && game.getSchool(id)) || (name && Object.values(game.world.schools).find((s) => s.name === name)) || null;
    };
    const schoolAttrs = (id, name) => {
      const s = schoolFor(id, name);
      return s ? { school: s.id } : null;
    };
    const schoolHeader = (s) => {
      const rk = (g) => {
        const row = UI.pollRow(game, s.id, g);
        return `${g} ${UI.rankChip(row && row.rank, { title: `${g === 'M' ? "Men's" : "Women's"} poll${row ? ` — #${row.rank} of ${row.divisionSize}` : ': unranked'}` })}`;
      };
      return `<span class="school-link" data-school="${s.id}" title="Open the ${Utils.escapeHtml(s.name)} program profile">${UI.kitSwatch(s, 14)} ${Utils.escapeHtml(s.name)}</span> (${Utils.escapeHtml(s.conference)}) • ${rk('M')} ${rk('W')}`;
    };

    const ratingRow = (label, val) => `
      <div class="attr-row"><span class="attr-name">${label}</span>${UI.ratingBadge(Math.round(val || 0))}</div>`;

    const stat = (label, val, sub) => `
      <div class="stat-tile"><div class="label">${label}</div><div class="value">${val}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;


    UI.showModal(`
      <button class="btn small modal-close" data-modal-close>✕ Close</button>
      <div class="player-card-header">
        <div style="flex:0 0 auto; margin-right:14px;">${UI.avatar(coach, { size: 64, outfit: 'suit' })}</div>
        <div class="who">
          <h2>${archIcon} ${Utils.escapeHtml(coach.fullName || coach.name || `${coach.firstName || ''} ${coach.lastName || ''}`)}${coach.isPlayer ? ' <span style="color:var(--accent);">(You)</span>' : ''}</h2>
          <div class="sub">
            ${retired ? '<span style="color:var(--text-faint);">Retired</span> • ' : ''}Age ${coach.age || '—'} •
            ${school ? schoolHeader(school) : (retired ? 'Career complete' : 'Free agent')}
          </div>
          <div class="sub"><span data-keep-emoji>${repIcon}</span> ${Utils.escapeHtml(repLabel)} • ${Utils.escapeHtml(coach.archetype || 'Developer')}${coach.role === 'Assistant' ? ` • <span style="color:var(--accent);">${coach.isPlayer ? 'Recruiting Coordinator' : 'Assistant Coach'}</span>` : ''}</div>
          ${(coach.hometown || coach.almaMater) ? `<div class="sub">${coach.hometown ? `🏠 ${Utils.escapeHtml(coach.hometown)}` : ''}${coach.hometown && coach.almaMater ? ' • ' : ''}${coach.almaMater ? `🎓 ${Utils.escapeHtml(coach.almaMater)}` : ''}${coach.careerRecord && coach.careerRecord.seasons ? ` • ${coach.careerRecord.seasons} yr${coach.careerRecord.seasons === 1 ? '' : 's'} experience` : ''}</div>` : ''}
          ${coach.formerRunner ? `<div class="sub" title="This coach started the dynasty as your runner.">🏃 Former runner: ${Utils.escapeHtml((coach.formerRunner.schools || []).join(' → '))}${coach.formerRunner.years ? ` (${coach.formerRunner.years[0]}–${coach.formerRunner.years[1]})` : ''}${runnerHonors(coach.formerRunner)}</div>` : ''}
          <div class="sub">${philosophyLine(coach)}</div>
          ${(!retired && school && coach.role !== 'Assistant' && coach.reputation !== undefined) ? (() => {
            const st = D.seatStatus(coach.hotSeat || 0);
            const color = st.key === 'hot' ? 'var(--danger)' : st.key === 'warm' ? 'var(--warning)' : 'var(--success)';
            // Hot Seat counter: Hot Seat seasons add a year (a warm season
            // pauses the clock) — surface it so a firing is never a surprise.
            const yrs = coach.hotSeatYears || 0;
            const S = window.XCD.engine.Settings;
            const limit = coach.isPlayer && S ? S.hotSeatLimit(UI.state.game) : ((S && S.CPU_HOT_SEAT_LIMIT) || 2);
            const clock = (st.key !== 'stable' && yrs >= 1)
              ? ` <span style="color:var(--danger); font-weight:600;">— Year ${yrs} of ${limit}</span>` : '';
            return `<div class="sub" title="${st.desc} ${limit} seasons on the Hot Seat ends the tenure (a warm season pauses the count; a stable one resets it).">Job security: <span style="color:${color}; font-weight:600;">${st.icon} ${st.label}</span>${clock}</div>`;
          })() : ''}
        </div>
        <div style="text-align:right;">
          <div style="font-size:26px; font-weight:800;">${Math.round(coach.reputation || 0)}</div>
          <div style="font-size:12px; color:var(--text-dim);">CAREER PRESTIGE</div>
        </div>
      </div>

      <div class="grid cols-4" style="margin-bottom:16px;">
        ${stat('Team Wins', cr.teamWins || 0, `meets won · ${cr.seasons || 0} season${cr.seasons === 1 ? '' : 's'}`)}
        ${stat('National Titles', cr.nationalTitles || 0, `${cr.conferenceTitles || 0} conf · ${cr.regionalTitles || 0} reg`)}
        ${stat(UI.isMobile() ? 'COY nat/conf' : 'Coach of Year', UI.isMobile() ? `${cr.natCOY || 0} / ${cr.confCOY || 0}` : `${cr.natCOY || 0}🇺🇸 ${cr.confCOY || 0}🏅`, 'national · conference')}
        ${stat('Nationals Trips', cr.nationalsAppearances || 0, `best class #${cr.bestClassRank || '—'}`)}
      </div>

      <div class="pc-tabs" role="tablist">
        <button data-pctab="overview" class="active">Overview</button>
        <button data-pctab="accolades">Accolades</button>
        <button data-pctab="history">History</button>
        <button data-pctab="tree">Tree</button>
      </div>

      <div class="pc-tabpane" data-pcpane="overview">
      <div class="grid cols-2" style="margin-bottom:14px;">
        <div class="card" style="padding:12px;">
          <h3>Athletes Coached</h3>
          <div class="attr-row"><span class="attr-name">All-Americans</span><span><strong>${cr.allAmericans || 0}</strong></span></div>
          <div class="attr-row"><span class="attr-name">All-Conference</span><span><strong>${cr.allConference || 0}</strong></span></div>
          <div class="attr-row"><span class="attr-name">National Champions</span><span><strong>${cr.indivNatChamps || 0}</strong></span></div>
          <div class="attr-row"><span class="attr-name">Conference Champions</span><span><strong>${cr.indivConfChamps || 0}</strong></span></div>
          <div class="attr-row"><span class="attr-name">Best Recruiting Class</span><span><strong>${cr.bestClassRank ? '#' + cr.bestClassRank : '—'}</strong></span></div>
        </div>
        <div class="card" style="padding:12px;">
          <h3>Coaching Craft</h3>
          ${coach.recruiting !== undefined ? `
            ${ratingRow('Recruiting', coach.recruiting)}
            ${ratingRow('Training', coach.training)}
            ${ratingRow('Peaking', coach.peaking)}
            ${ratingRow('Team Culture', coach.culture)}
          ` : '<div style="color:var(--text-dim); font-size:13px;">Ratings not tracked for retired coaches.</div>'}
          <div class="attr-row" style="margin-top:6px;"><span class="attr-name">Style</span><span style="font-size:12px; color:var(--text-dim);">${tendencyLabels(coach).join(', ') || '—'}</span></div>
        </div>
      </div>
      </div>

      <div class="pc-tabpane" data-pcpane="accolades" hidden>
      ${(() => {
        // Organized Career Accolades (History & Legacy update, Phase 9):
        // every accomplishment CATEGORY is grouped together with its years
        // listed chronologically — "D1 National Championships: 2028 · 2030",
        // "National Coach of the Year: 2026 · 2027 · 2028" — instead of one
        // long chronological list. Team championships are reconstructed from
        // history by matching the coach's stints to each season's champions
        // (national titles by team id; regional/conference titles by the
        // program's name that season, realignment-safe); Coach-of-the-Year
        // awards come from the permanent coach accolade ledger.
        const H = game ? (game.history || {}) : {};
        const short = { DI: 'D1', DII: 'D2', DIII: 'D3' };
        // section: 0 National · 1 Regional · 2 Conference. Categories keep
        // insertion order within their section.
        const cats = new Map(); // key -> { section, icon, label, entries: [{year, ctx}] }
        const add = (section, key, icon, label, year, ctx) => {
          if (!cats.has(key)) cats.set(key, { section, icon, label, entries: [] });
          cats.get(key).entries.push({ year, ctx: ctx || '' });
        };
        if (game && stints.length) {
          const nowYear = game.year;
          stints.forEach((st) => {
            const end = st.endYear || nowYear;
            const div = st.division || 'DI';
            for (let y = st.startYear; y <= end; y++) {
              const nat = (H.nationalChampions || {})[y] || {};
              ['M', 'W'].forEach((g) => {
                const key = div === 'DI' ? g : `${div}-${g}`;
                if (nat[key] && nat[key].teamId === st.schoolId) {
                  add(0, `nat-${div}`, ':trophy-national:', `${short[div] || div} National Championships`, y, g);
                }
              });
              Object.entries((H.regionalChampions || {})[y] || {}).forEach(([rkey, name]) => {
                if (name !== st.school) return;
                add(1, 'reg', ':trophy-regional:', 'Regional Championships', y, `${rkey.slice(0, -2)}, ${rkey.endsWith('-M') ? 'M' : 'W'}`);
              });
              Object.entries((H.conferenceChampions || {})[y] || {}).forEach(([ckey, name]) => {
                if (name !== st.school) return;
                add(2, 'conf', ':trophy-conference:', 'Conference Championships', y, `${ckey.slice(0, -2)}, ${ckey.endsWith('-M') ? 'M' : 'W'}`);
              });
            }
          });
        }
        const Legacy = window.XCD.engine.Legacy;
        (Legacy ? Legacy.coachAccoladesFor(coach) : []).forEach((a) => {
          if (a.type === 'natCOY') {
            add(0, 'natCOY', '🏅', 'National Coach of the Year', a.year, short[a.division] || a.division || '');
          } else if (a.type === 'confCOY') {
            add(2, 'confCOY', '🏅', 'Conference Coach of the Year', a.year, a.conference || '');
          } else {
            add(a.conference ? 2 : 0, `x-${a.type}`, '🏅', a.label || a.type, a.year, a.conference || short[a.division] || '');
          }
        });
        const total = [...cats.values()].reduce((s, c) => s + c.entries.length, 0);
        if (!total) return '<div class="card" style="padding:14px; color:var(--text-dim);">No championships or major awards yet.</div>';
        // Clean, scrollable accolade rows — a leading medal circle toned by
        // level (national → gold, regional → accent, conference → good), the
        // honor's name and count, and every year it was won on the right.
        const toneFor = (section) => section === 0 ? 'gold' : section === 1 ? 'accent' : 'good';
        const yearTag = (e) => e.ctx
          ? `${e.year} <span style="color:var(--text-faint);">(${Utils.escapeHtml(e.ctx)})</span>`
          : `${e.year}`;
        const rows = [...cats.values()]
          .sort((a, b) => a.section - b.section)
          .map((c) => {
            c.entries.sort((x, y) => x.year - y.year);
            return UI.listRow({
              badge: c.icon, tone: toneFor(c.section),
              title: Utils.escapeHtml(c.label),
              tag: c.entries.length > 1 ? `×${c.entries.length}` : '',
              sub: c.entries.map(yearTag).join(' · ')
            });
          });
        return `
        <div class="card" style="padding:12px; margin-bottom:14px;">
          <h3>Career Accolades — ${total}</h3>
          ${UI.listGroup(rows)}
        </div>`;
      })()}
      </div>

      <div class="pc-tabpane" data-pcpane="history" hidden>
      ${(() => {
        // Season-by-season results: every finished season of the coach's
        // career, newest first — the school they were at, and one line per
        // squad with the team titles won, the NCAA finish, and the final poll
        // ranking (the same lines as the program profile). Assistant years are
        // marked as such and show the program's results too.
        const Legacy = window.XCD.engine.Legacy;
        if (!game || !stints.length || !Legacy || !Legacy.programSeason) return '';
        const short = { DI: 'D1', DII: 'D2', DIII: 'D3' };
        const myId = coach.id || coach.coachId || null;
        const seasons = [];
        stints.forEach((st) => {
          const div = st.division || 'DI';
          const end = st.endYear || game.year;
          const sid = st.schoolId || (schoolFor(null, st.school) || {}).id || null;
          for (let y = st.startYear; y <= end; y++) {
            if (!Legacy.seasonFinished(game, y)) continue; // finished seasons only
            const ps = Legacy.programSeason(game, sid, y, st.school);
            const assistant = st.role === 'Assistant';
            // A head coach hired after a season's awards didn't lead it: the
            // stamped coach for that school-year says who did.
            if (!assistant && ps.coachId && myId && ps.coachId !== myId) continue;
            seasons.push({ year: y, school: st.school, schoolId: sid, div: ps.division || div, assistant, ps, stint: st });
          }
        });
        // Job security (Version 15.16): each head-coaching season carries the
        // seat it ended on, from the coach's seat ledger. The last season of a
        // tenure that ended in a firing reads Fired (or Dismissed), whatever
        // the ledger says, so every firing shows, old saves included.
        const seatLog = coach.seatLog || {};
        const lastOfStint = new Map();
        seasons.forEach((s) => {
          if (!s.assistant && (lastOfStint.get(s.stint) || 0) < s.year) lastOfStint.set(s.stint, s.year);
        });
        const seatPill = (s) => {
          if (s.assistant) return '';
          const reason = s.stint && s.stint.reason;
          if ((reason === 'fired' || reason === 'dismissed') && lastOfStint.get(s.stint) === s.year) {
            const label = reason === 'dismissed' ? 'Dismissed' : 'Fired';
            const tip = reason === 'dismissed' ? 'Let go after an internal review of the program.' : 'Let go at the end of this season.';
            return ` <span class="seat-pill seat-fired" title="${tip}">🚪 ${label}</span>`;
          }
          const h = seatLog[s.year];
          if (h === undefined || h === null) return '';
          const st = D.seatStatus(h);
          return ` <span class="seat-pill seat-${st.key}" title="Job security after the ${s.year} season: ${Utils.escapeHtml(st.desc)}">${st.icon} ${st.label}</span>`;
        };
        if (!seasons.length) return '';
        seasons.sort((a, b) => b.year - a.year); // newest first
        return `
        <div class="card" style="padding:12px; margin-bottom:14px;">
          <h3>Season-by-Season — ${seasons.length} season${seasons.length === 1 ? '' : 's'}</h3>
          ${UI.listGroup(seasons.map((s) => {
            const r = UI.seasonResult(s.ps, s.div);
            return UI.listRow({
              badge: s.assistant ? '👔' : r.badge, tone: s.assistant ? 'muted' : r.tone,
              title: `${s.year} <span style="font-weight:400; color:var(--text-dim);">· ${Utils.escapeHtml(s.school)}</span>${s.div !== 'DI' ? ` <span class="tag">${short[s.div] || s.div}</span>` : ''}${seatPill(s)}`,
              sub: `${s.assistant ? '<div class="season-line" style="color:var(--text-faint);">Assistant Coach</div>' : ''}${r.lines}`,
              attrs: schoolAttrs(s.schoolId, s.school)
            });
          }))}
        </div>`;
      })()}
      <div class="card" style="padding:12px;">
        <h3>Career Timeline — ${stints.length} stop${stints.length === 1 ? '' : 's'}</h3>
        ${stints.length
          ? UI.listGroup(stints.slice().reverse().map((s) => {
              const end = s.endYear ? s.endYear : (retired ? s.endYear : 'present');
              const div = s.division && s.division !== 'DI' ? ` <span class="tag">${s.division}</span>` : '';
              return UI.listRow({
                badge: s.role === 'Assistant' ? '👔' : '🏫',
                tone: s.role === 'Assistant' ? 'muted' : 'accent',
                title: `${Utils.escapeHtml(s.school)}${div}`,
                sub: s.role === 'Assistant' ? 'Assistant Coach' : 'Head Coach',
                meta: `${s.startYear}–${end}`,
                attrs: schoolAttrs(s.schoolId, s.school)
              });
            }))
          : '<div style="color:var(--text-dim); font-size:13px;">No coaching stops recorded.</div>'}
      </div>
      </div>

      <div class="pc-tabpane" data-pcpane="tree" hidden>
      ${(() => {
        // Coaching tree (Update 6, Section 1): mentors above, protégés below.
        const mentor = coach.mentorName;
        const served = (coach.workedFor || []);
        const tree = (coach.coachingTree || []);
        if (!mentor && !served.length && !tree.length) {
          return '<div class="card" style="padding:14px; color:var(--text-dim);">No coaching-tree connections recorded — this career stands on its own.</div>';
        }
        const protegeRow = (t) => {
          // A protégé may still be coaching (live lookup) or long retired
          // (registry lookup) — show where their own career went.
          let status = '';
          if (game) {
            const live = t.coachId && game.world.coaches[t.coachId];
            if (live) {
              const s = live.schoolId && game.getSchool(live.schoolId);
              status = `${s ? 'now at ' + s.name : 'between jobs'} • ${(live.careerRecord || {}).nationalTitles || 0} natl titles`;
            } else {
              const reg = (game.history.coachRegistry || []).slice().reverse().find((r) => r.name === t.name);
              if (reg) status = `retired • ${(reg.careerRecord || {}).nationalTitles || 0} natl titles`;
            }
          }
          return UI.listRow({
            badge: UI.avatar(UI.resolvePerson(game, 'coach', t.coachId, t.name), { size: 40, outfit: 'polo' }), tone: 'muted',
            title: `<span class="person-name">${Utils.escapeHtml(t.name)}</span>`,
            sub: `→ ${Utils.escapeHtml(t.school)} (${t.year})`,
            meta: `<span class="small">${Utils.escapeHtml(status)}</span>`
          });
        };
        return `
        <div class="card" style="padding:12px;">
          <h3>🌳 Coaching Tree</h3>
          ${mentor ? `<div class="attr-row"><span>Mentored under</span><span>${UI.personName(game, 'coach', null, mentor, { link: false })}</span></div>` : ''}
          ${served.length > (mentor ? 1 : 0) ? `<div class="attr-row"><span>Worked for</span><span class="person-list" style="font-size:12px;">${served.map((w) => UI.personName(game, 'coach', w.coachId, w.name, { link: false, size: 18 })).join('')}</span></div>` : ''}
          ${tree.length ? `
            <div style="font-size:12px; color:var(--text-faint); margin:10px 0 4px;">Former assistants who became head coaches — ${tree.length}</div>
            ${UI.listGroup(tree.map(protegeRow))}` : ''}
        </div>`;
      })()}
      </div>
    `, (modal) => {
      UI.wireProfileTabs(modal);
      modal.querySelectorAll('[data-school]').forEach((el) => {
        el.addEventListener('click', () => {
          const s = game && game.getSchool(el.dataset.school);
          if (s) UI.showSchoolCard(s, game);
        });
      });
    });
  };
})();
