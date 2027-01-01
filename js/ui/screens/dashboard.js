/*
 * Dashboard v2: program pulse — polls with movement, program prestige,
 * next race, top runners, latest news.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;

  /*
   * Annual program expectations (Update 5, Part 5; reworked by user
   * request): the athletic department's target finish for each squad, set
   * fresh every preseason, led by roster talent and the preseason poll, then
   * last season's finish, with program prestige a minor factor
   * (Coaching.expectedFinish). The goals
   * follow the target, so a breakthrough raises next year's bar and a
   * rebuild lowers it. Returns { text, detail }.
   */
  function expectationsFor(game, school) {
    const D = window.XCD.data;
    const div = D.divisionFor(school);
    const C = window.XCD.engine.Coaching;
    const ex = C.expectedFinish(game, school);
    const best = Math.min(ex.rankM, ex.rankW);
    const total = ex.total;
    const goals = [];
    if (best <= 3) goals.push('contend for a national trophy', 'win the conference');
    else if (best <= 10) goals.push('a top-10 national finish', 'qualify for Nationals');
    else if (best <= 25) goals.push('a Top 25 finish', 'push for a Nationals berth');
    else if (best <= total * 0.4) goals.push('reach the Regional podium picture', 'a top-half conference finish');
    else goals.push('show clear, steady improvement', 'be competitive in-conference');
    const tierLabel = best <= 10 ? 'National contender' : best <= 25 ? 'Ranked program'
      : best <= total * 0.4 ? 'Middle-tier program' : 'Rebuilding program';
    const strongConf = (school.conferenceTier || 3) <= 1;
    const confNote = strongConf ? ' The conference is a gauntlet.' : '';
    const text = `${tierLabel} · ${div.label}. Target: around <strong>#${ex.rankM}</strong> (men) · <strong>#${ex.rankW}</strong> (women) of ${total}. Expected to ${goals.join(', ')}.${confNote}`;
    const p = ex.parts;
    const r = (g, k) => (p[g][k] ? '#' + p[g][k] : '—');
    const last = p.M.lastRank || p.W.lastRank
      ? `last season's finish (${r('M', 'lastRank')} / ${r('W', 'lastRank')})`
      : 'no finish on record yet, so talent and the poll carry its share';
    const detail = `Set this preseason mostly from roster talent (${r('M', 'talentRank')} / ${r('W', 'talentRank')}) and the preseason poll (${r('M', 'pollRank')} / ${r('W', 'pollRank')}), then ${last}, with program prestige (${school.prestige}) a small factor. Men / women. Beat the target and the seat cools; fall well short and it heats.`;

    // Once the season is graded (final poll after Nationals): the verdict.
    // Before that: how the bar moved from last season's target.
    let verdict = '';
    const fin = school.seasonFinish;
    if (fin && fin.year === game.year) {
      const actual = Math.min(fin.M, fin.W) * 0.7 + Math.max(fin.M, fin.W) * 0.3;
      const tone = actual < ex.pct - 0.02 ? ['var(--success)', 'Beat the target']
        : actual <= ex.pct + 0.02 ? ['var(--text)', 'Met the target'] : ['var(--danger)', 'Fell short of the target'];
      verdict = `📋 <strong>${game.year} verdict:</strong> finished <strong>#${fin.MRank}</strong> (men) · <strong>#${fin.WRank}</strong> (women) against a target of #${fin.targetM || ex.rankM} · #${fin.targetW || ex.rankW} — <span style="color:${tone[0]}; font-weight:600;">${tone[1]}</span>. Next season's target is set at the preseason from this finish, the new poll, and the new roster.`;
    } else if (school.lastTarget && school.lastTarget.year === game.year - 1) {
      const lt = school.lastTarget;
      const move = (from, to) => (to < from ? `<span style="color:var(--danger);">▲ raised</span> from #${from}`
        : to > from ? `<span style="color:var(--success);">▼ eased</span> from #${from}` : `unchanged from #${from}`);
      verdict = `↕ vs last season's target: men #${ex.rankM} (${move(lt.rankM, ex.rankM)}) · women #${ex.rankW} (${move(lt.rankW, ex.rankW)}).`;
    }
    return { text, detail, verdict };
  }

  /*
   * The full Offseason Progression Report modal (spec Part 2, Section 11):
   * every returning athlete's summer, overall and attribute by attribute,
   * so the player understands exactly how each athlete developed.
   */
  const ATTR_SHORT = {
    vo2Max: 'VO₂', runningEconomy: 'ECO', stamina: 'STA',
    lactateThreshold: 'THR', speed: 'SPD', consistency: 'CON', raceIQ: 'IQ'
  };
  function showOffseasonReport(game) {
    const rep = game.offseasonReport;
    if (!rep || !rep.entries.length) return;
    const deltaHtml = (e) => {
      const d = e.after - e.before;
      const color = d > 0 ? 'var(--success)' : d < 0 ? 'var(--danger)' : 'var(--text-faint)';
      return `<span style="color:${color}; font-weight:700;">${e.before} → ${e.after} (${d > 0 ? '+' : ''}${d})</span>`;
    };
    // Whole numbers only — reports saved before the rounding fix carry raw
    // fractional ratings, and a change that rounds away is no change.
    const attrHtml = (e) => e.attrs
      .map((r) => ({ key: r.key, from: Math.round(r.from), to: Math.round(r.to) }))
      .filter((r) => r.from !== r.to)
      .map((r) => {
        const up = r.to > r.from;
        return `<span title="${r.key}" style="white-space:nowrap; color:${up ? 'var(--success)' : 'var(--danger)'};">${ATTR_SHORT[r.key] || r.key} ${r.from}→${r.to}</span>`;
      }).join(' · ') || '<span style="color:var(--text-faint);">no change</span>';
    const section = (gender, label) => {
      const rows = rep.entries.filter((e) => e.gender === gender);
      if (!rows.length) return '';
      return `
        <h3 style="margin-top:14px;">${label}</h3>
        <div class="table-wrap"><table class="data">
          <thead><tr><th class="col-grow">Athlete</th><th>Class</th><th class="num">Work Ethic</th><th>Overall</th><th>Attribute Gains</th></tr></thead>
          <tbody>
            ${rows.map((e) => `
              <tr class="${e.id ? 'clickable' : ''}" ${e.id ? `data-ath="${e.id}"` : ''}>
                <td>${UI.personName(game, 'ath', e.id, e.name, { link: false, extra: { gender: e.gender } })}${e.incoming ? ' <span style="color:var(--text-faint); font-size:10px;" title="Incoming — first summer on campus">NEW</span>' : ''}</td>
                <td>${e.classYear}</td>
                <td class="num">${Math.round(e.workEthic)}</td>
                <td>${deltaHtml(e)}</td>
                <td style="font-size:12px;">${attrHtml(e)}</td>
              </tr>`).join('')}
          </tbody>
        </table></div>`;
    };
    UI.showModal(`
      <button class="btn small modal-close" data-modal-close>✕ Close</button>
      <h2>📈 Offseason Progression Report — ${rep.year}</h2>
      <p style="color:var(--text-dim); font-size:13px;">
        Track season, strength gains, aerobic development, and a summer of miles.
        Work Ethic drives who improves most; underclassmen grow faster than seniors,
        and injuries or burnout can stall a summer entirely.
      </p>
      ${section('M', "Men's Squad")}
      ${section('W', "Women's Squad")}
    `, (modal) => {
      // Every athlete in the progression report opens their profile (Phase 3).
      modal.querySelectorAll('[data-ath]').forEach((tr) => {
        tr.addEventListener('click', () => UI.openAthlete(UI.state.game, tr.dataset.ath));
      });
    });
  }

  // Where the player sits among same-conference programs in the poll.
  function confStanding(game, gender) {
    const list = game.rankings && game.rankings[gender];
    if (!list) return null;
    const school = game.getPlayerSchool();
    const conf = list
      .filter((r) => { const s = game.getSchool(r.schoolId); return s && s.conference === school.conference; })
      .sort((a, b) => a.rank - b.rank);
    const idx = conf.findIndex((r) => r.schoolId === game.playerSchoolId);
    return idx >= 0 ? { pos: idx + 1, of: conf.length } : null;
  }

  // Ordered list of the player's meets this season (regular + championships).
  function playerMeets(game) {
    const s = game.season;
    if (!s) return [];
    const weeks = Object.keys(s.playerMeetByWeek).map(Number).sort((a, b) => a - b);
    const meets = weeks.map((w) => s.meets[s.playerMeetByWeek[w]]).filter(Boolean);
    // Nationals: included when the player qualified.
    const natId = s.nationalsMeetId;
    if (natId && s.meets[natId] && !meets.some((m) => m.id === natId)) {
      const inField = (s.nationalsFieldIds && (
        (s.nationalsFieldIds.M || []).includes(game.playerSchoolId) ||
        (s.nationalsFieldIds.W || []).includes(game.playerSchoolId)));
      if (inField) meets.push(s.meets[natId]);
    }
    return meets.sort((a, b) => a.week - b.week);
  }

  // Race-day conditions advisory (Update 19). Weather is only forecast
  // close to the race (UI.weatherKnown), so weeks out only the course notes
  // show. Extreme heat is the big one — slow times, fades and real DNFs —
  // so a hot forecast warns the coach to bring fresh legs; cold air means
  // fast times; very hilly and thin-air races get a lighter heads-up.
  // Returns HTML for the Next Meet card, or '' on an unremarkable day.
  function meetAdvisory(game, meet) {
    const c = meet.conditions || {};
    const notes = [];
    if (UI.weatherKnown(game, meet)) {
      if (c.tempF >= 90) notes.push({ icon: '🥵', color: 'var(--danger)', text: `Dangerous heat (${c.tempF}°F) — slow times, fades and a real risk of DNFs. Rest tired legs; readiness matters more than ever.` });
      else if (c.tempF >= 82) notes.push({ icon: '🌡️', color: 'var(--warning)', text: `Hot day (${c.tempF}°F) — times will be slow, fatigued runners will fade, and a few in the field may not finish. Fresh legs pay off.` });
      else if (c.tempF <= 40) notes.push({ icon: '🥶', color: 'var(--success)', text: `Cold and crisp (${c.tempF}°F) — fast racing weather; expect quick times.` });
      if (c.ground === 'Muddy') notes.push({ icon: '🌧️', color: 'var(--warning)', text: 'Rain is turning the course to mud — expect slow times, worst on the hills. Tough, consistent runners hold up best.' });
      if ((c.windMph || 0) >= 15) notes.push({ icon: '💨', color: 'var(--text-dim)', text: `Windy (${c.windMph} mph) — times will be slow; running in a pack saves energy.` });
    }
    if (c.hilliness >= 78) notes.push({ icon: '⛰️', color: 'var(--text-dim)', text: `Punishing hills (${c.hilliness}/100) — strong hill runners move up here.` });
    if (c.altitude === 'High') notes.push({ icon: '🫁', color: 'var(--text-dim)', text: `High altitude — thin air taxes everyone but altitude-trained programs.` });
    if (!notes.length) return '';
    return `<div style="margin-top:6px; display:flex; flex-direction:column; gap:3px;">
      ${notes.map((n) => `<span style="color:${n.color}; font-size:12px;">${n.icon} ${n.text}</span>`).join('')}
    </div>`;
  }

  function playerPlace(game, meet) {
    if (!meet.results) return null;
    const places = ['M', 'W'].map((g) => {
      const res = meet.results[g];
      const mine = res && res.teamScores && res.teamScores.find((t) => t.schoolId === game.playerSchoolId);
      return mine ? mine.place : null;
    }).filter((p) => p != null);
    return places.length ? Math.min(...places) : null;
  }

  function rankTile(game, gender) {
    const list = game.rankings && game.rankings[gender];
    if (!list) return { rank: '—', move: '' };
    const row = list.find((r) => r.schoolId === game.playerSchoolId);
    if (!row) return { rank: '—', move: '' };
    let move = '';
    if (row.prevRank) {
      const d = row.prevRank - row.rank;
      if (d > 0) move = `<span style="color:var(--success); font-size:13px;">▲${d}</span>`;
      else if (d < 0) move = `<span style="color:var(--danger); font-size:13px;">▼${-d}</span>`;
    }
    return { rank: `#${row.rank}`, move };
  }

  /*
   * "Needs you now": the one to-do list, pinned to the top of the Dashboard.
   * It merges the weekly steps (training, recruiting), the Week 1 season-setup
   * checklist and every other live decision (UI.inboxDecisions), in the same
   * order the Advance button enforces them (framework.js), so the step marked
   * "Next" is always the one the gold button will take the player to.
   */
  function needsNowHtml(game) {
    const esc = Utils.escapeHtml;
    const f = game.weeklyFlow || {};
    const rows = [];
    const go = (target, label) => `<button class="btn small" data-nn-go="${target}">${esc(label)}</button>`;

    if (game.controlsTraining() && !f.trainingConfirmed) {
      rows.push({ gate: true, title: "Confirm this week's training plan", sub: 'Check the plan, adjust a day if you like, then confirm it.', action: go('training', 'Training') });
    }
    const SIGNING = window.XCD.data.RECRUITING.SIGNING_WEEK;
    if (!f.recruitingDone && game.week <= SIGNING) {
      const pts = (game.recruiting && game.recruiting.pointsLeft) || 0;
      rows.push({ gate: true, title: game.week === SIGNING ? 'Signing Day: make your final recruiting calls' : 'Work your recruiting board',
        sub: `${pts} recruiting point${pts === 1 ? '' : 's'} left this week.`, action: go('recruiting', 'Recruiting') });
    }

    // Week 1 season setup (spec Part 2, Section 15). Week 2 stays locked
    // until every task is done; the button ids are the checklist's own.
    let setup = '';
    const covered = new Set(['training', 'recruiting', 'week1']);
    const setupOpen = game.week === 1 && !(game.isAssistant && game.isAssistant()) && game.week1 && !game.week1.setupConfirmed;
    if (setupOpen) {
      const t = game.week1;
      const needReport = game.week1NeedsReport();
      const rl = game.rosterLimitStatus();
      const divLabel = window.XCD.data.divisionFor(game.getPlayerSchool()).label;
      const seatEmpty = !(game.getPlayerSchool().assistantId && game.getCoach(game.getPlayerSchool().assistantId));
      const staffDone = t.staffConfirmed || game.staffHiredYear === game.year;
      const tasks = [];
      // Nothing to review in a first season, so that task isn't listed.
      if (needReport) {
        tasks.push({ done: t.progressionReviewed, name: 'Progression', title: 'Review the offseason progression report', sub: 'How every returner developed over the summer.',
          action: '<button class="btn small" id="w1-report">View Report</button>' });
      }
      tasks.push({ done: t.rosterConfirmed, name: 'Roster', title: 'Finalize your roster',
        sub: rl.limit === Infinity ? `Men ${rl.M} · Women ${rl.W}. No roster limit in your division.`
          : rl.over ? `Men ${rl.M} · Women ${rl.W}: over the ${divLabel} limit of ${rl.limit}. Make cuts on the Roster screen.`
            : `Men ${rl.M}/${rl.limit} · Women ${rl.W}/${rl.limit}.`,
        action: rl.over ? '<button class="btn small" id="w1-roster-go">Go to Roster</button>' : '<button class="btn small" id="w1-roster">Confirm Roster</button>' });
      tasks.push({ done: t.scheduleFinalized, name: 'Schedule', title: 'Finalize your schedule', sub: 'Pick your meets within the travel budget, then lock them for the season.',
        action: '<button class="btn small" id="w1-schedule">Go to Schedule</button>' });
      tasks.push({ done: staffDone, name: 'Staff', title: seatEmpty ? 'Hire an assistant coach' : 'Settle your staff',
        sub: seatEmpty ? 'Your assistant left. Hire a replacement from the staff market.' : 'Keep your assistant, or make your one offseason hire.',
        action: seatEmpty ? '<button class="btn small" id="w1-staff-go">Open Staff Market</button>' : '<button class="btn small" id="w1-staff">Keep Current Staff</button>' });
      const open = tasks.filter((x) => !x.done);
      const done = tasks.filter((x) => x.done);
      const ready = !open.length;
      open.forEach((x) => rows.push({ gate: true, setup: true, title: x.title, sub: x.sub, action: x.action }));
      rows.push({ gate: true, setup: true, title: 'Confirm season setup', sub: ready ? 'Everything is set. This unlocks Week 2.' : 'Unlocks Week 2 once the tasks above are done.',
        action: `<button class="btn small" id="w1-confirm" ${ready ? '' : 'disabled title="Finish the tasks above first"'}>Confirm & Unlock Week 2</button>` });
      // The Inbox's roster/report/assistant reminders are these same tasks.
      covered.add('roster'); covered.add('report');
      if (!staffDone) covered.add('asst');
      setup = done.length ? `<div class="nn-done">✓ Done: ${done.map((x) => x.name).join(' · ')}</div>` : '';
    }

    // Every other live decision (job offers, an empty assistant chair, the
    // portal…), minus the ones already listed as tasks above.
    (UI.inboxDecisions ? UI.inboxDecisions(game) : []).filter((d) => !covered.has(d.key)).forEach((d) => {
      rows.push({ title: d.title, sub: d.body, action: go(d.go, d.cta) });
    });

    // The first gating step is what the gold button does next.
    const nextIdx = rows.findIndex((r) => r.gate);
    let n = 0;
    const rowHtml = (r, i) => {
      if (r.gate) n++;
      const isNext = i === nextIdx;
      const action = isNext ? r.action.replace('class="btn small"', 'class="btn small primary"') : r.action;
      return `<div class="nn-row${isNext ? ' next' : ''}">
        <span class="nn-mark">${r.gate ? n : '•'}</span>
        <div class="nn-body"><div class="nn-title">${esc(r.title)}${isNext ? ' <span class="nn-next">Next</span>' : ''}</div><div class="nn-sub">${esc(r.sub)}</div></div>
        <div class="nn-act">${action}</div>
      </div>`;
    };
    const firstSetup = rows.findIndex((r) => r.setup);
    const body = rows.map((r, i) => (i === firstSetup
      ? '<div class="nn-group"><b>Week 1 — Season Setup</b><span>Week 2 is locked until these are done.</span></div>' : '') + rowHtml(r, i)).join('');

    if (!rows.length) {
      return `<section class="card needs-now calm" id="needs-now">
        <div class="nn-head"><h2>Nothing needs you right now</h2></div>
        <div class="nn-sub">This week is handled. Advance to ${game.week >= window.XCD.data.CALENDAR.WEEKS_PER_YEAR ? 'the new season' : `Week ${game.week + 1}`}, or sim ahead.</div>
      </section>`;
    }
    return `<section class="card needs-now${setupOpen ? ' week1-card' : ''}" id="needs-now">
      <div class="nn-head"><h2>Needs you now</h2><span class="nn-count">${rows.length}</span></div>
      ${body}
      ${setup}
    </section>`;
  }

  function render(container) {
    const game = UI.state.game;
    const school = game.getPlayerSchool();
    const coach = game.getPlayerCoach();
    const season = game.season;
    const TE = window.XCD.engine.Training;

    const rosterM = game.getRoster(school.id, 'M').sort((a, b) => b.currentOverall - a.currentOverall);
    const rosterW = game.getRoster(school.id, 'W').sort((a, b) => b.currentOverall - a.currentOverall);

    const rm = rankTile(game, 'M');
    const rw = rankTile(game, 'W');

    // Next race
    const raceWeeks = [...season.raceWeeks, season.conferenceWeek, season.regionalWeek, season.nationalWeek];
    const nextWeek = raceWeeks.find((w) => w >= game.week &&
      (season.playerMeetByWeek[w] || (w === season.nationalWeek)));
    const nextMeet = nextWeek
      ? (season.playerMeetByWeek[nextWeek] ? season.meets[season.playerMeetByWeek[nextWeek]]
        : (nextWeek === season.nationalWeek ? season.meets[season.nationalsMeetId] : null))
      : null;

    const topRunnersHtml = (roster, label) => `
      <div class="card">
        <h2>${label} — Top 7</h2>
        ${roster.length ? UI.listGroup(roster.slice(0, 7).map((a, i) => UI.listRow({
          badge: UI.avatar(a, { size: 40 }),
          title: `${Utils.escapeHtml(a.fullName)}${a.injury ? ' <span style="color:var(--danger); font-size:10px;">INJ</span>' : a.health === 'Recovering' ? ' <span style="color:var(--warning); font-size:10px;" title="Returning from injury">REC</span>' : ''}`,
          sub: `${a.classYear}${(a.seasonDev || 0) > 0 ? ` • <span style="color:var(--success);">+${a.seasonDev} this season</span>` : ''} • Ready ${TE.readiness(a)}`,
          meta: UI.ratingBadge(a.currentOverall),
          attrs: { ath: a.id }
        })), { scroll: false }) : '<div style="color:var(--text-dim); font-size:13px;">No runners on this squad.</div>'}
      </div>`;

    // Season overview widget data (Update 5, Part 13).
    const meets = playerMeets(game);
    const completed = meets.filter((m) => playerPlace(game, m) != null);
    const upcoming = meets.filter((m) => playerPlace(game, m) == null && m.week >= game.week);
    const recent = completed.slice(-3).reverse();
    const meetWins = completed.filter((m) => playerPlace(game, m) === 1).length;
    const csM = confStanding(game, 'M');
    const csW = confStanding(game, 'W');
    // Next opponent: the strongest OTHER program in the next meet's field.
    let nextOpponent = null;
    const nextField = upcoming[0];
    if (nextField && nextField.schoolIds) {
      const rankOf = (sid) => {
        const m = game.rankings && game.rankings.M.find((r) => r.schoolId === sid);
        const w = game.rankings && game.rankings.W.find((r) => r.schoolId === sid);
        return Math.min(m ? m.rank : 999, w ? w.rank : 999);
      };
      const rivals = nextField.schoolIds
        .filter((sid) => sid !== game.playerSchoolId)
        .map((sid) => ({ sid, school: game.getSchool(sid), rank: rankOf(sid) }))
        .filter((x) => x.school)
        .sort((a, b) => a.rank - b.rank);
      nextOpponent = rivals[0] || null;
    }

    // Program expectations & the player's job security (Update 5, Part 5).
    const expectations = expectationsFor(game, school);
    const seat = window.XCD.data.seatStatus(coach.hotSeat || 0);
    const seatColor = seat.key === 'hot' ? 'var(--danger)' : seat.key === 'warm' ? 'var(--warning)' : 'var(--success)';
    const isAsst = game.isAssistant();
    // Rendered once: at the top of the phone Home, or under the desktop header.
    const needsNow = needsNowHtml(game);

    // iPhone Home (approved mockup): the program at a glance, this week's
    // race, and one-tap tiles to every screen you use weekly. Desktop keeps
    // its header; both read the same game data.
    const mobileHome = (() => {
      if (!UI.isMobile()) return '';
      const Inbox = window.XCD.engine.Inbox;
      const unread = Inbox ? Inbox.unread(game).length : 0;
      const f = game.weeklyFlow || {};
      const pts = game.recruiting && typeof game.recruiting.pointsLeft === 'number' ? game.recruiting.pointsLeft : null;
      let where = '';
      let teams = '';
      if (nextMeet) {
        try {
          const ci = window.XCD.engine.Scheduling.courseInfo(game, nextMeet);
          where = nextMeet.type === 'national' ? [ci.venue || ci.course, ci.location].filter(Boolean).join(' · ') : [ci.hostName, ci.location].filter(Boolean).join(' · ');
        } catch (e) { where = ''; }
        if (nextMeet.schoolIds) teams = `${nextMeet.schoolIds.length} teams`;
      }
      const now = nextMeet && nextMeet.week === game.week;
      const tile = (id, icon, label, badge) => `<button class="m-hub-tile" data-hub="${id}">${UI.lineIcon(icon, 21)}<span>${label}</span>${badge ? `<span class="m-hub-badge">${badge}</span>` : ''}</button>`;
      return `
      <div class="mobile-only m-home">
        ${needsNow}
        <section class="card m-id">
          <span class="m-id-mark">${UI.kitSwatch(school, 32)}</span>
          <div class="m-id-text">
            <div class="m-id-name">${Utils.escapeHtml(school.name)}</div>
            <div class="m-id-sub">${Utils.escapeHtml(school.conference)} · ${isAsst ? 'Asst.' : 'Coach'} ${Utils.escapeHtml(coach.fullName)} · Season ${game.career.seasons + 1}</div>
          </div>
          <div class="m-id-seat" title="${Utils.escapeHtml(isAsst ? 'Build top recruiting classes to earn head-coach offers.' : seat.desc)}">
            <div class="m-id-k">${isAsst ? 'REP' : 'JOB'}</div>
            <div class="m-id-v" style="color:${isAsst ? 'var(--text)' : seatColor};">${isAsst ? Math.round(coach.reputation || 0) : Utils.escapeHtml(seat.label)}</div>
          </div>
        </section>
        ${nextMeet ? `
        <section class="card m-raceweek${now ? ' now' : ''}">
          <div class="m-rw-top">
            <span class="m-rw-kicker">${now ? 'Race week' : 'Next race'} · Week ${nextMeet.week}</span>
            <span class="m-rw-tag">${UI.meetSpeedTag(nextMeet)}${UI.weatherKnown(game, nextMeet) ? ` · ${nextMeet.conditions.tempF}°F` : ''}</span>
          </div>
          <div class="m-rw-name">${Utils.escapeHtml(nextMeet.name)}</div>
          <div class="m-rw-sub">${[where, teams].filter(Boolean).map(Utils.escapeHtml).join(' · ')}</div>
          <div class="m-rw-actions">
            <button class="btn small" data-hub="roster">Top 7 lineup</button>
            <button class="btn small" data-hub="schedule">Schedule</button>
            ${now ? '<button class="btn small" data-hub="racecenter">Race Center</button>' : ''}
          </div>
        </section>` : ''}
        <div class="m-hub">
          ${tile('roster', 'users', 'Roster')}
          ${tile('training', 'pulse', 'Training', !isAsst && !f.trainingConfirmed ? '!' : '')}
          ${tile('recruiting', 'target', 'Recruiting', !f.recruitingDone && pts ? pts : '')}
          ${tile('schedule', 'cal', 'Schedule')}
          ${tile('rankings', 'bars', 'Rankings')}
          ${tile('inbox', 'inbox', 'Inbox', unread ? (unread > 99 ? '99+' : unread) : '')}
          ${tile('school', 'bldg', 'Program')}
          ${tile('news', 'news', 'News')}
        </div>
      </div>`;
    })();

    container.innerHTML = `
      ${mobileHome}
      <div class="screen-header${UI.isMobile() ? ' desktop-only' : ''}">
        ${UI.screenTitle('Dashboard', `${Utils.escapeHtml(school.name)} Cross Country · ${game.year} season`)}
        <div class="actions">
          <span class="phase-pill" style="padding:5px 14px;">
            ${isAsst ? '📋 Asst.' : 'Coach'} ${Utils.escapeHtml(coach.fullName)} — Season ${game.career.seasons + 1}
          </span>
          ${isAsst
            ? `<span class="phase-pill" style="padding:5px 14px;" title="Build top recruiting classes to earn head-coach offers.">📈 Reputation ${Math.round(coach.reputation || 0)}</span>`
            : `<span class="phase-pill" style="padding:5px 14px; color:${seatColor};" title="${seat.desc}">${seat.icon} ${seat.label}</span>`}
        </div>
      </div>
      ${UI.isMobile() ? '' : `${UI.sectionLabel('This Week')}${needsNow}`}

      ${UI.inboxDashboardCard ? UI.inboxDashboardCard(game) : ''}

      ${(() => {
        // Offseason Progression Report (spec Part 2, Section 11): shown ahead
        // of Week 1 — every returning athlete's summer, before → after.
        const rep = game.offseasonReport;
        if (!rep || rep.year !== game.year || game.week > 3 || !rep.entries.length) return '';
        const returners = rep.entries.filter((e) => !e.incoming);
        const gained = returners.filter((e) => e.after > e.before);
        const top = returners.slice(0, 3)
          .map((e) => `${Utils.escapeHtml(e.name)} ${e.before}→${e.after}`).join(' · ');
        return `
        <div class="card" style="margin-bottom:16px; border-left:3px solid var(--success);">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
            <div>
              <h2 style="margin:0 0 2px;">📈 Offseason Progression Report</h2>
              <div style="color:var(--text-dim); font-size:13px;">
                ${gained.length} of ${returners.length} returning athletes improved over the summer${top ? ` — ${top}` : ''}.
              </div>
            </div>
            <button class="btn small primary" id="btn-offseason-report">View Full Report</button>
          </div>
        </div>`;
      })()}

      ${UI.sectionLabel('Program')}
      <div class="card" style="margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div>
          <h3 style="margin:0 0 2px;">🎯 ${game.year} Program Expectations</h3>
          <div style="color:var(--text-dim); font-size:13px;">${expectations.text}</div>
          <div style="color:var(--text-faint); font-size:12px; margin-top:4px;" id="expectations-detail">${expectations.detail}</div>
          ${expectations.verdict ? `<div style="font-size:12.5px; margin-top:6px;" id="expectations-verdict">${expectations.verdict}</div>` : ''}
        </div>
        <div style="text-align:right; font-size:12px; color:var(--text-faint);">
          ${isAsst
            ? 'As recruiting coordinator, your classes build your reputation toward a head-coaching job.'
            : `Job security: <span style="color:${seatColor}; font-weight:600;">${seat.label}</span> — sustained misses put you on the hot seat.`}
        </div>
      </div>

      <div class="grid cols-3" style="margin-bottom:16px;">
        <div class="stat-tile">
          <div class="label">Men's Poll</div>
          <div class="value">${rm.rank} ${rm.move}</div>
          <div class="sub">squad ${rosterM.length ? Math.round(Utils.average(rosterM.slice(0, 7).map((a) => a.currentOverall))) : '—'} OVR</div>
        </div>
        <div class="stat-tile">
          <div class="label">Women's Poll</div>
          <div class="value">${rw.rank} ${rw.move}</div>
          <div class="sub">squad ${rosterW.length ? Math.round(Utils.average(rosterW.slice(0, 7).map((a) => a.currentOverall))) : '—'} OVR</div>
        </div>
        <div class="stat-tile">
          <div class="label">Prestige · Morale</div>
          <div class="value">${school.prestige} · ${school.teamMorale ?? '—'}</div>
          <div class="sub">${window.XCD.data.divisionFor(school).label} · ${(window.XCD.engine.Morale.label(school.teamMorale ?? 65)).text}</div>
        </div>
      </div>

      ${(() => {
        // Assistant departure (Update 16): the player's coordinator left for a
        // job of their own. A major offseason event — the seat is open until
        // the player hires a replacement from the pool on My Program.
        if (game.isAssistant && game.isAssistant()) return '';
        const school = game.getPlayerSchool();
        if (!school || (school.assistantId && game.getCoach(school.assistantId))) return '';
        const dep = game.assistantDeparture;
        const line = dep
          ? (dep.kind === 'head'
              ? `${Utils.escapeHtml(dep.coachName)} accepted the head coaching job at ${Utils.escapeHtml(dep.school || 'another program')}.`
              : dep.kind === 'lateral'
                ? `${Utils.escapeHtml(dep.coachName)} left for a bigger assistant post at ${Utils.escapeHtml(dep.school || 'another program')}.`
                : `${Utils.escapeHtml(dep.coachName)} has moved on from your staff.`)
          : 'Your assistant coach position is vacant.';
        return `
        <div class="card" style="margin-bottom:16px; border-left:3px solid var(--warning);">
          <h2 style="margin:0 0 4px;">📣 Assistant Coach Vacancy</h2>
          <div style="color:var(--text-dim); font-size:13px; line-height:1.5;">
            ${line} Losing a coordinator matters — recruiting pull, development, and chemistry all
            change until you hire a replacement from the staff market: applicants, free agents, and coaches on other staffs.
          </div>
          <button class="btn small primary" id="btn-go-hire-asst" style="margin-top:10px;">Open Staff Market →</button>
        </div>`;
      })()}
      ${UI.followersCard ? UI.followersCard(game) : ''}

      ${game.jobOffers && game.jobOffers.offers.length && game.seasonPhase === 'Offseason' ? (() => {
        // The open coaching market (spec + user request): every vacant chair
        // is listed and applyable. "Interest" is the school's interest in the
        // player — the literal percent chance an application lands the job.
        // Direct offers (promotions, elite assistant posts) skip the roll.
        const promo = game.jobOffers.promotion;
        const rows = game.jobOffers.offers.map((o) => {
          const direct = promo || o.assistantRole;
          const interest = o.interest ?? o.repFit ?? 50;
          const iColor = interest >= 60 ? 'var(--success)' : interest >= 30 ? 'var(--warning)' : 'var(--danger)';
          const action = o.rejected
            ? '<span style="color:var(--text-faint); font-size:11.5px;">Went another direction</span>'
            : direct
              ? `<button class="btn small primary" data-accept="${o.schoolId}">Accept</button>`
              : `<button class="btn small primary" data-apply="${o.schoolId}" data-interest="${interest}">Apply</button>`;
          return `
            <tr ${o.rejected ? 'style="opacity:0.55;"' : ''}>
              <td>${o.kind === 'Dream job' ? '🌟 ' : ''}<strong>${Utils.escapeHtml(o.schoolName)}</strong>
                <div><span class="rating ${o.kind === 'Dream job' || o.kind === 'Jump to DI' || o.kind === 'Elite assistant post' ? 'r-elite' : o.kind === 'Step up' || o.kind === 'Bigger assistant job' ? 'r-great' : o.kind === 'Lateral move' ? 'r-avg' : 'r-poor'}" style="font-size:10px;">${o.kind}</span></div></td>
              <td>${o.division}</td>
              <td class="hide-mobile" style="font-size:12px;">${Utils.escapeHtml(o.conference)}</td>
              <td class="num">${o.prestige}</td>
              <td class="num hide-mobile">$${o.budget ? (o.budget / 1000).toFixed(0) + 'k' : '—'}</td>
              <td class="num hide-mobile">${o.facilities ?? '—'}</td>
              <td class="num hide-mobile">${o.bestRank ? '#' + o.bestRank : '—'}</td>
              <td class="num hide-mobile">${o.natTitles || 0}:trophy-national:</td>
              <td class="num">${direct
                ? '<span style="color:var(--success); font-weight:700;" title="They came to you — the job is yours to take">Offer</span>'
                : `<span style="color:${iColor}; font-weight:700;" title="The school's interest in you — your chance of landing the job if you apply. They may go another direction.">${interest}%</span>`}</td>
              <td>${action}</td>
            </tr>`;
        }).join('');
        return `
        <div class="card" style="margin-bottom:16px; border-left:3px solid var(--accent);">
          <h2>${promo ? '🎉 Head-Coaching Offers — Your Promotion Awaits' : `🗂 Coaching Job Market — ${game.jobOffers.offers.filter((o) => !o.rejected).length} Open Chair${game.jobOffers.offers.filter((o) => !o.rejected).length === 1 ? '' : 's'}`}</h2>
          <div style="color:var(--text-dim); font-size:13px; margin-bottom:10px;">
            ${promo
              ? `Your recruiting has earned you head-coaching offers. Accept one to run your own program — you'll take full control of training, scheduling, and race strategy — stay an assistant, or wait (offers hold until Week ${game.jobOffers.expiresWeek}).`
              : `Every open chair in the country, all divisions. <strong>Interest</strong> is each school's interest in you — the chance they hire you if you apply. Fail the roll and they go another direction (final for the cycle). The market moves weekly and closes after Week ${game.jobOffers.expiresWeek}.`}
          </div>
          ${UI.isMobile() ? `<div class="m-jobs">${game.jobOffers.offers.map((o) => {
            const direct = promo || o.assistantRole;
            const interest = o.interest ?? o.repFit ?? 50;
            const iColor = interest >= 60 ? 'var(--success)' : interest >= 30 ? 'var(--warning)' : 'var(--danger)';
            const kindCls = o.kind === 'Dream job' || o.kind === 'Jump to DI' || o.kind === 'Elite assistant post' ? 'r-elite' : o.kind === 'Step up' || o.kind === 'Bigger assistant job' ? 'r-great' : o.kind === 'Lateral move' ? 'r-avg' : 'r-poor';
            const action = o.rejected
              ? '<span class="m-job-gone">Went another way</span>'
              : direct
                ? `<button class="btn small primary" data-accept="${o.schoolId}">Accept</button>`
                : `<button class="btn small primary" data-apply="${o.schoolId}" data-interest="${interest}">Apply</button>`;
            return `<div class="m-job${o.rejected ? ' gone' : ''}">
              <div class="m-job-main"><b>${Utils.escapeHtml(o.schoolName)}</b>
                <span><span class="rating ${kindCls}" style="font-size:10px;">${o.kind}</span> ${o.division} · ${Utils.escapeHtml(o.conference || '')} · Prestige ${o.prestige}</span></div>
              <div class="m-job-odds" style="color:${direct ? 'var(--success)' : iColor};">${direct ? 'Offer' : `${interest}%`}<small>${direct ? 'yours' : 'interest'}</small></div>
              ${action}
            </div>`;
          }).join('')}</div>` : ''}
          <div class="table-wrap desktop-only" style="max-height:340px; overflow-y:auto;"><table class="data">
            <thead><tr><th class="col-grow">School</th><th>Div</th><th class="hide-mobile">Conf</th><th class="num">Prestige</th><th class="num hide-mobile">Budget</th><th class="num hide-mobile">Facilities</th><th class="num hide-mobile">Recent</th><th class="num hide-mobile">Titles</th><th class="num">Interest</th><th></th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
          <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn small primary" id="btn-open-jobs" title="Compare every open chair with your program, with filters">Open the Job Board</button>
            <button class="btn small danger" id="btn-decline-offers">Stay Loyal (${promo ? 'Decline All' : 'Close the Market'})</button>
            <button class="btn small" id="btn-wait-offers">Wait — Decide Later</button>
          </div>
        </div>`;
      })() : ''}

      ${UI.sectionLabel('Season')}
      <div class="card" style="margin-bottom:16px;">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <h2 style="margin:0;">📅 Season Overview — ${game.year}</h2>
          <button class="btn small" id="btn-to-schedule">Full Schedule →</button>
        </div>
        <div class="grid cols-4" style="margin-bottom:12px;">
          <div class="stat-tile"><div class="label">Meets Raced</div><div class="value">${completed.length}</div><div class="sub">${meetWins} meet win${meetWins === 1 ? '' : 's'}</div></div>
          <div class="stat-tile"><div class="label">National Rank</div><div class="value">${rm.rank}<span style="font-size:13px; color:var(--text-faint);"> M</span> · ${rw.rank}<span style="font-size:13px; color:var(--text-faint);"> W</span></div><div class="sub">${window.XCD.data.divisionFor(school).label}</div></div>
          <div class="stat-tile"><div class="label">Conf. Standing</div><div class="value">${csM ? '#' + csM.pos : '—'}<span style="font-size:13px; color:var(--text-faint);"> M</span> · ${csW ? '#' + csW.pos : '—'}<span style="font-size:13px; color:var(--text-faint);"> W</span></div><div class="sub">${Utils.escapeHtml(school.conference)}</div></div>
          <div class="stat-tile"><div class="label">Next Opponent</div><div class="value" style="font-size:15px;">${nextOpponent ? (nextOpponent.rank < 999 ? '#' + nextOpponent.rank + ' ' : '') + `<span class="clickable" data-school="${nextOpponent.sid}" style="cursor:pointer; color:var(--accent-hover);">${Utils.escapeHtml(nextOpponent.school.name)}</span>` : '—'}</div><div class="sub">${nextField ? 'Wk ' + nextField.week + ' field' : 'season complete'}</div></div>
        </div>
        <div class="grid cols-2">
          <div>
            <h3>Upcoming Meets</h3>
            ${upcoming.length ? upcoming.slice(0, 4).map((m) => {
              const S = window.XCD.engine.Scheduling;
              const divShort = (window.XCD.data.DIVISION_SHORT || {})[S ? S.meetDivision(game, m) : (m.division || 'DI')] || 'D1';
              return `
              <div class="attr-row" style="cursor:pointer;" data-meet-nav="1">
                <span><span style="background:var(--accent-soft); border-radius:4px; padding:0 5px; font-size:10px; font-weight:700;">${divShort}</span> <strong>Wk ${m.week}</strong> ${Utils.escapeHtml(m.name)}${m.week === game.week ? ' <span style="color:var(--warning); font-size:11px;">THIS WEEK</span>' : ''}</span>
                <span style="color:var(--text-faint); font-size:12px;">M ${window.XCD.engine.Races.distKey(m.distances.M)}/W ${window.XCD.engine.Races.distKey(m.distances.W)} · ${window.XCD.data.altitudeClass(m.conditions)} alt</span>
              </div>`;
            }).join('') : '<div style="color:var(--text-dim); font-size:13px;">No meets remaining — the regular season is done.</div>'}
          </div>
          <div>
            <h3>Recent Results</h3>
            ${recent.length ? recent.map((m) => {
              const p = playerPlace(game, m);
              const color = p === 1 ? 'var(--gold)' : p <= 3 ? 'var(--success)' : 'var(--text-dim)';
              return `<div class="attr-row" data-meet="${m.id}" style="cursor:pointer;">
                <span><strong>Wk ${m.week}</strong> ${Utils.escapeHtml(m.name)}</span>
                <span style="color:${color}; font-weight:600;">${p === 1 ? '🥇 1st' : p ? p + (p === 2 ? 'nd' : p === 3 ? 'rd' : 'th') : '—'}</span>
              </div>`;
            }).join('') : '<div style="color:var(--text-dim); font-size:13px;">No results yet this season.</div>'}
          </div>
        </div>
      </div>

      ${nextMeet ? `
        <div class="card" style="margin-bottom:16px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <h2 style="margin-bottom:4px;">🏁 Next: ${Utils.escapeHtml(nextMeet.name)} — Week ${nextMeet.week}${nextMeet.week === game.week ? ' (THIS WEEK)' : ''}</h2>
            <span style="color:var(--text-dim); font-size:13px;">
              ${UI.weatherKnown(game, nextMeet) ? UI.weatherText(nextMeet.conditions) : 'Forecast closer to race week'} · hills ${nextMeet.conditions.hilliness}/100 · ${nextMeet.conditions.altitude} altitude · ${UI.meetSpeedTag(nextMeet)}
            </span>
            ${meetAdvisory(game, nextMeet)}
          </div>
          <button class="btn" id="btn-to-schedule-2">View Schedule →</button>
        </div>` : ''}

      ${UI.sectionLabel('Squad')}
      <div class="grid cols-2">
        ${topRunnersHtml(rosterM, "Men's Team")}
        ${topRunnersHtml(rosterW, "Women's Team")}
      </div>

      ${UI.sectionLabel('Latest News')}
      <div class="card">
        ${game.newsLog.slice(0, 8).map((n) => `
          <div class="news-item">
            <span class="when">Wk ${n.week}, ${n.year}</span>${Utils.escapeHtml(n.text)}
          </div>`).join('') || '<div style="color:var(--text-dim);">No news yet.</div>'}
      </div>`;

    container.querySelectorAll('[data-hub]').forEach((b) => b.addEventListener('click', () => UI.navigate(b.dataset.hub)));
    if (UI.wireInboxCard) UI.wireInboxCard(container, game);
    container.querySelectorAll('[data-ath]').forEach((tr) => {
      tr.addEventListener('click', () => UI.showPlayerCard(game.getAthlete(tr.dataset.ath), game));
    });
    // Program names on the dashboard (next opponent) open the school profile.
    container.querySelectorAll('[data-school]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const s = game.getSchool(el.dataset.school);
        if (s && UI.showSchoolCard) UI.showSchoolCard(s, game);
      });
    });
    const markReviewed = () => { if (game.week === 1 && game.week1) game.week1.progressionReviewed = true; };
    const reportBtn = container.querySelector('#btn-offseason-report');
    if (reportBtn) reportBtn.addEventListener('click', () => { markReviewed(); showOffseasonReport(game); render(container); });

    const hireAsstBtn = container.querySelector('#btn-go-hire-asst');
    if (hireAsstBtn) hireAsstBtn.addEventListener('click', () => UI.navigate('school', 'staff'));
    const followersBtn = container.querySelector('[data-open-followers]');
    if (followersBtn) followersBtn.addEventListener('click', () => UI.showFollowersPopup(game));

    // "Needs you now" links: the same targets the Inbox uses.
    container.querySelectorAll('[data-nn-go]').forEach((b) => {
      b.addEventListener('click', () => UI.inboxGo(game, b.dataset.nnGo));
    });

    // Week 1 checklist wiring (Section 15), inside "Needs you now".
    const w1 = (id, fn) => { const el = container.querySelector(id); if (el) el.addEventListener('click', fn); };
    w1('#w1-report', () => {
      markReviewed();
      if (game.week1NeedsReport()) showOffseasonReport(game);
      else UI.toast('First season — no offseason to review yet. Task complete.', 'success');
      render(container);
    });
    w1('#w1-roster', () => {
      const rl = game.rosterLimitStatus();
      if (rl.over) { UI.toast(`Your roster is over the ${window.XCD.data.divisionFor(game.getPlayerSchool()).label} limit — make cuts first.`, 'error'); return; }
      game.week1.rosterConfirmed = true;
      UI.toast('Roster finalized.', 'success');
      render(container);
    });
    w1('#w1-roster-go', () => UI.navigate('roster'));
    w1('#w1-schedule', () => UI.navigate('schedule'));
    w1('#w1-staff', () => {
      game.week1.staffConfirmed = true;
      UI.toast('Staff settled for the season.', 'success');
      render(container);
    });
    w1('#w1-staff-go', () => UI.navigate('school', 'staff'));
    w1('#w1-confirm', () => {
      game.week1.setupConfirmed = true;
      UI.toast('Season setup confirmed — Week 2 is unlocked. Good luck out there.', 'success');
      render(container);
    });

    container.querySelectorAll('#btn-to-schedule, #btn-to-schedule-2, [data-meet], [data-meet-nav]').forEach((el) => {
      el.addEventListener('click', () => UI.navigate('schedule'));
    });

    container.querySelectorAll('[data-accept]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = game.getSchool(btn.dataset.accept);
        UI.showModal(`
          <h2>Take the ${Utils.escapeHtml(target.name)} job?</h2>
          <p style="color:var(--text-dim); margin-bottom:16px;">
            You'll leave ${Utils.escapeHtml(game.getPlayerSchool().name)} immediately. Your career record
            travels with you; your roster, recruits, and captains stay behind.
          </p>
          <div style="display:flex; gap:10px;">
            <button class="btn primary" id="confirm-move">Accept — Let's Build</button>
            <button class="btn" data-modal-close>Cancel</button>
          </div>
        `, (modal) => {
          modal.querySelector('#confirm-move').addEventListener('click', () => {
            const result = window.XCD.engine.Careers.acceptOffer(game, btn.dataset.accept);
            UI.closeModal();
            UI.toast(result.message, result.ok ? 'success' : 'error');
            if (result.ok) { UI.renderShell(); if (result.followers) UI.showFollowersPopup(game); }
          });
        });
      });
    });
    // Open-market applications: the school's interest decides the roll.
    container.querySelectorAll('[data-apply]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = game.getSchool(btn.dataset.apply);
        const interest = Number(btn.dataset.interest) || 50;
        UI.showModal(`
          <h2>Apply for the ${Utils.escapeHtml(target.name)} job?</h2>
          <p style="color:var(--text-dim); margin-bottom:8px;">
            Their interest in you is <strong style="color:${interest >= 60 ? 'var(--success)' : interest >= 30 ? 'var(--warning)' : 'var(--danger)'};">${interest}%</strong> —
            that's your chance of landing the chair. If they pass, they'll hire someone else and the door
            closes for this cycle.
          </p>
          <p style="color:var(--text-dim); margin-bottom:16px;">
            Land it and you leave ${Utils.escapeHtml(game.getPlayerSchool().name)} immediately — your career
            record travels with you; your roster, recruits, and captains stay behind.
          </p>
          <div style="display:flex; gap:10px;">
            <button class="btn primary" id="confirm-apply">Apply (${interest}% chance)</button>
            <button class="btn" data-modal-close>Cancel</button>
          </div>
        `, (modal) => {
          modal.querySelector('#confirm-apply').addEventListener('click', () => {
            const result = window.XCD.engine.Careers.applyForJob(game, btn.dataset.apply);
            UI.closeModal();
            UI.toast(result.message, result.ok ? 'success' : 'error');
            if (result.ok) { UI.renderShell(); if (result.followers) UI.showFollowersPopup(game); }
            else render(container); // reflect a closed door without losing the dashboard
          });
        });
      });
    });
    const declineBtn = container.querySelector('#btn-decline-offers');
    if (declineBtn) declineBtn.addEventListener('click', () => {
      window.XCD.engine.Careers.declineOffers(game);
      UI.toast('You recommit to the program.', 'success');
      render(container);
    });
    const jobsBtn = container.querySelector('#btn-open-jobs');
    if (jobsBtn) jobsBtn.addEventListener('click', () => UI.showJobOffersPopup(game));
    const waitBtn = container.querySelector('#btn-wait-offers');
    if (waitBtn) waitBtn.addEventListener('click', () => {
      UI.toast(`Offers stay open until Week ${game.jobOffers.expiresWeek}. Take your time.`, 'info');
    });
  }

  UI.screens.dashboard = { render };
})();
