/*
 * My Runner (Athlete Career mode): the runner's hub.
 *
 *   This Week: the weekly decisions (Phase 3). The time budget (Academics /
 *     Running / Social presets, each with its breakdown), what to do with the coach's
 *     training plan, your own race plan, grades and eligibility, your spot
 *     on the team's season-performance board, and this season's results.
 *   Profile: who you are, your ratings and ceiling, tendencies, recruiting
 *     priorities, and where your recruitment or career stands.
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

  function recruitmentCard(game) {
    const AR = window.XCD.engine.AthleteRecruiting;
    const st = AR.state(game);
    if (!st) return '';
    const offers = AR.offers(game).filter((o) => !o.s.pulled);
    const committed = st.committedTo && game.getSchool(st.committedTo);
    const signed = st.signed && game.getSchool(st.signed.schoolId);
    const top = st.top5.slice(0, 3).map((sid) => game.getSchool(sid)).filter(Boolean);
    // Best offer by aid (programs() is sorted by offer tier, then fit).
    const best = offers[0];
    const byDiv = ['DI', 'DII', 'DIII'].map((d) => [d, offers.filter((o) => (o.school.division || 'DI') === d).length]).filter(([, n]) => n);
    const weeks = window.XCD.data.RECRUITING.SIGNING_WEEK - game.week;
    return `
      <div class="card">
        <div class="card-title"><h2>🎯 Your Recruitment</h2><button class="btn small primary" data-go="athrecruit">Open Recruitment</button></div>
        <div class="attr-row"><span class="attr-name">Status</span><span>${signed ? `✍️ Signed with <b>${esc(signed.name)}</b>` : committed ? `🤝 Committed to <b>${esc(committed.name)}</b>` : '🔓 Uncommitted'}</span></div>
        <div class="attr-row" id="ac-my-offers"><span class="attr-name">Offers</span><span>${offers.length}${byDiv.length ? ` (${byDiv.map(([d, n]) => `${d} ${n}`).join(' · ')})` : ''}${best ? ` · best: ${esc(best.tier.label)}, ${esc(best.school.name)}` : ''}</span></div>
        <div class="attr-row"><span class="attr-name">Top 3</span><span>${top.length ? top.map((s) => esc(s.name)).join(', ') : 'not set'}</span></div>
        <div class="attr-row"><span class="attr-name">Official visits</span><span>${st.visitsUsed} of ${window.XCD.data.ATHLETE_CAREER.RECRUITING.MAX_VISITS}</span></div>
        ${signed ? '' : `<div class="attr-row"><span class="attr-name">Signing Day</span><span>${weeks > 0 ? `in ${weeks} week${weeks === 1 ? '' : 's'}` : 'this week'}</span></div>`}
        ${st.nxn && st.nxn.place ? `<div class="attr-row"><span class="attr-name">NXN</span><span>${Utils.ordinal(st.nxn.place)} of ${st.nxn.field} · ${esc(st.nxn.time)}</span></div>` : ''}
      </div>`;
  }

  function profileHtml(game) {
    const D = window.XCD.data;
    const AC = D.ATHLETE_CAREER;
    const a = game.getPlayerAthlete();
    const ac = game.athleteCareer || {};

    const spec = ac.spec || {};
    const school = game.focusSchool();
    const dev = AC.devType(spec.generational ? 'phenom' : spec.devType);
    const major = AC.majorInfo(a.major);
    const tendencies = (a.tendencies || []).map(tendencyDef).filter(Boolean);
    const prefs = AC.RECRUITING_PREFS.map((p) => ({ p, v: (spec.prefs || {})[p.key] ?? p.def }))
      .sort((x, y) => y.v - x.v);
    const locDir = (AC.LOCATION_DIRECTIONS.find((l) => l.key === spec.locationDir) || {}).label;
    const Races = window.XCD.engine.Races;
    const status = a.isRecruit
      ? `High-school senior · Class of ${a.gradYear}`
      : `${esc(a.classYear)} at ${school ? esc(school.name) : '—'} · ${a.eligibilityRemaining} season${a.eligibilityRemaining === 1 ? '' : 's'} of eligibility left`;

    return `
      <div class="card ac-hero">
        <div class="ac-hero-face">${UI.avatar(a, { size: 96, outfit: 'jersey' })}</div>
        <div class="ac-hero-body">
          <div class="ac-hero-name">${esc(a.fullName)} ${a.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span>' : ''}</div>
          <div class="ac-hero-sub">${'★'.repeat(a.starRating || 0)}${a.isRecruit ? ` · #${a.nationalRank} nationally · #${a.stateRank} in ${esc(a.hometownState)}` : ''}</div>
          <div class="ac-hero-sub">${status}</div>
          <div class="ac-hero-sub">${esc(a.hometownCity)}, ${esc(a.hometownState)} · ${esc(major.key)} (${AC.DIFFICULTY_LABELS[major.difficulty]} workload)</div>
          <div class="chip-row" style="margin-top:6px;">
            ${a.hsPB !== undefined ? `<span class="soft-chip">HS 5K PB ${Races.formatTime(a.hsPB)}</span>` : ''}
            ${a.hsStateChampion ? `<span class="soft-chip">🥇 ${esc(a.hometownState)} State Champion${a.hsStateTitle ? ` ${a.hsStateTitle}` : ''}</span>` : ''}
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

      ${a.isRecruit ? recruitmentCard(game) : ''}

      ${UI._accoladesCard ? UI._accoladesCard(a.accolades || []) : ''}
      <div class="card ac-profile-link">
        <div class="card-title"><h2>🪪 Player Card</h2><button class="btn small primary" data-my-card>Open ▸</button></div>
        <div class="ac-note">Your profile exactly as coaches and the rest of the world see it: the same card every runner has, with ratings, results, honors and history.</div>
      </div>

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

  /* ================= This Week (Phase 3) ================= */
  let tab = 'week';
  const AW = () => window.XCD.engine.AthleteWeek;
  const pct = (v) => `${v}%`;
  const gpaTxt = (g) => (g == null ? '—' : g.toFixed(2));

  function save(game) {
    if (UI.markChanged) UI.markChanged(); // the screen redraws when the pop-up closes
    try { window.XCD.engine.SaveManager.autoSave(game); } catch (e) { /* best-effort */ }
  }

  // Re-render without losing the scroll position.
  function rerender(container) {
    const scrollers = [];
    let el = container;
    while (el) { if (el.scrollTop) scrollers.push([el, el.scrollTop]); el = el.parentElement; }
    const wy = window.scrollY;
    render(container);
    scrollers.forEach(([e, t]) => { e.scrollTop = t; });
    if (wy) window.scrollTo(0, wy);
  }

  // The runner's school's meets this season, in week order.
  function schoolMeets(game, a) {
    if (!game.season || !a.schoolId) return [];
    return Object.values(game.season.meets)
      .filter((m) => m.schoolIds && m.schoolIds.includes(a.schoolId))
      .sort((x, y) => x.week - y.week);
  }

  function nextMeetTile(game, a, spot) {
    const Races = window.XCD.engine.Races;
    const meet = schoolMeets(game, a).find((m) => m.week >= game.week);
    if (!meet) return tile('Next Race', '—', game.week > window.XCD.data.CALENDAR.NATIONAL_WEEK ? 'season over' : 'no meet scheduled');
    const champ = Races.isTopSevenMeet(meet);
    const inel = AW().isIneligible(game, a);
    let sub = `Week ${meet.week} · ${champ ? 'Top 7 only' : 'whole squad races'}`;
    if (a.injury) sub = `Week ${meet.week} · you're injured`;
    else if (inel) sub = `Week ${meet.week} · you're ineligible`;
    else if (champ && spot) sub = `Week ${meet.week} · ${spot.inTop7 ? "you're in the Top 7" : `you're #${spot.rank}, outside the Top 7`}`;
    return tile('Next Race', esc(meet.name), sub);
  }

  // The next high-school meet (senior season).
  function hsNextTile(game) {
    const HS = window.XCD.engine.HighSchool;
    const m = HS.upcoming(game);
    if (!m) return tile('Next Race', '—', 'senior season complete');
    const st = HS.meetStatus(game, m);
    return tile('Next Race', esc(m.name), `Week ${m.week} · ${esc(st)}`);
  }

  // The most recent finish, HS or college.
  function lastRaceTile(game) {
    const R = window.XCD.engine.AthleteRaces;
    const r = R && R.lastResult(game);
    if (!r) return tile('Last Race', '—', 'no races yet');
    const val = r.dnf ? 'DNF' : `${Utils.ordinal(r.place)}${r.field ? `<span class="tile-of"> / ${r.field}</span>` : ''}`;
    return `<div class="stat-tile runner-last-tile clickable" data-last-race="${esc(r.meetId || '')}" title="Watch it in the Race Center">
      <div class="label">Last Race</div><div class="value ac-tile-val">${val}</div>
      <div class="sub">${esc(r.timeText)}${r.pb ? ' · PB' : ''} · ${esc(r.name)}${r.teamPlace ? ` · team ${Utils.ordinal(r.teamPlace)}` : ''}</div></div>`;
  }

  // The senior high-school season at a glance.
  function hsSeasonCard(game) {
    const HS = window.XCD.engine.HighSchool;
    if (!HS || !HS.active(game)) return '';
    const h = game.athleteCareer.hs;
    const st = h.status || {};
    const school = game.getSchool(h.schoolId);
    const inj = HS.injury(game);
    const lab = (v) => (v === 'team' ? '✅ with the team' : v === 'indiv' ? '✅ individual' : v === 'out' ? '— did not qualify' : 'ahead');
    const log = (h.log || []).filter((e) => !e.sat).slice(0, 4);
    return `<div class="card">
      <div class="card-title"><h2>🏫 Senior Season</h2><button class="btn small" data-go="athsched">Schedule ▸</button></div>
      <div class="ac-note">${school ? `${UI.kitSwatch(school, 12)} <strong>${esc(school.name)}</strong> · ` : ''}every race runs on the college race engine and plays in the Race Center.</div>
      ${inj ? `<div class="ac-note" style="color:var(--danger);">🩹 Out with ${esc(inj.what || 'an injury')}: ${inj.weeks} more week${inj.weeks === 1 ? '' : 's'}.</div>` : ''}
      <div class="attr-row"><span class="attr-name">State Championship</span><span>${lab(st.state)}</span></div>
      <div class="attr-row"><span class="attr-name">Nike Cross Regionals</span><span>${lab(st.nxr)}</span></div>
      <div class="attr-row"><span class="attr-name">Nike Cross Nationals</span><span>${lab(st.nxn)}</span></div>
      ${log.length ? `<div class="ac-sub-title">Recent races</div>${log.map((e) => `<div class="attr-row"><span class="attr-name">Wk ${e.w} · ${esc(e.name)}</span><span>${e.dnf ? 'DNF' : `${Utils.ordinal(e.place)} of ${e.field} · ${window.XCD.engine.Races.formatTime(e.time)}${e.pb ? ' · PB' : ''}`}</span></div>`).join('')}` : ''}
    </div>`;
  }

  function tile(label, value, sub) {
    return `<div class="stat-tile"><div class="label">${label}</div><div class="value ac-tile-val">${value}</div><div class="sub">${sub}</div></div>`;
  }

  function budgetCard(game) {
    const AC = window.XCD.data.ATHLETE_CAREER;
    const L = AW().state(game);
    const fx = AW().budgetEffects(game);
    const b = L.budget;
    const college = AW().inCollege(game);
    // Presets only: each card shows its hours and what it does every week.
    const area = (k) => AC.TIME_AREAS.find((t) => t.key === k) || { icon: '', label: k };
    const sgn = (n) => (n > 0 ? `+${n}` : `${n}`);
    const floor = AW().studyFloor(game);
    const presets = AC.TIME_PRESETS.map((p) => {
      const pf = AW().budgetEffects(game, p);
      const on = L.preset === p.key;
      const locked = floor && p.academics < floor;
      return `<button class="ac-choice ac-preset${on ? ' selected' : ''}${locked ? ' disabled' : ''}" data-preset="${p.key}" aria-pressed="${on}" ${locked ? `disabled title="Your study plan needs ${floor}% on academics"` : ''}>
        <b>${p.icon} ${esc(p.label)}${on ? ' <span class="soft-chip">Current</span>' : ''}${locked ? ' <span class="soft-chip">🔒 study plan</span>' : ''}</b>
        <span>${esc(p.desc)}</span>
        <span class="ac-preset-hours" data-keep-emoji>${['academics', 'running', 'social'].map((k) => `<i title="${esc(area(k).label)}">${area(k).icon} ${pf.hours[k]} h</i>`).join('')}${pf.hours.work ? `<i title="Campus job">💼 ${pf.hours.work} h</i>` : ''}</span>
        <span class="ac-preset-fx"><i>Dev ${pf.dev}%</i><i>Fatigue ${sgn(pf.fatigue)}/wk</i><i>Injury ${pf.injury}%</i><i>GPA ${gpaTxt(pf.gpa)}</i><i>Morale ${sgn(pf.morale)}/wk</i>${pf.burnoutRisk ? '<i>⚠️ Burnout risk</i>' : ''}</span>
      </button>`;
    }).join('');
    const preset = AC.TIME_PRESETS.find((p) => p.key === L.preset);
    const s = AW().academicsSummary(game);
    const hint = academicItemHint(game, s);
    return `
      <div class="card ac-week-card">
        <div class="card-title"><h2>⏳ Your Week</h2><span class="soft-chip">${preset ? `${preset.icon} ${esc(preset.label)}` : 'Custom (older save)'}</span></div>
        <div class="ac-note" style="margin-bottom:8px;">About ${AC.WEEK_HOURS} free hours a week outside class and sleep. Pick how you spend them; your choice stays until you change it, all year round.${preset ? '' : ' Your custom split from an older save stays until you pick one.'}</div>
        <div class="ac-choices ac-preset-list">${presets}</div>
        <div class="ac-sub-title">This week</div>
        <div class="ac-fx" style="margin-top:0; border-top:0; padding-top:0;">
          <span title="How much of a normal week's development you get">📈 Development <b>${fx.dev}%</b></span>
          <span title="Extra fatigue per week from your running and late nights">🥵 Fatigue <b>${fx.fatigue > 0 ? '+' : ''}${fx.fatigue}/wk</b></span>
          <span title="Training injury risk compared with normal">🩹 Injury risk <b>${fx.injury}%</b></span>
          <span title="The GPA this split earns in your major">📚 Projected GPA <b>${gpaTxt(fx.gpa)}</b></span>
          <span title="Morale change per week from your social life">🙂 Morale <b>${fx.morale > 0 ? '+' : ''}${fx.morale}/wk</b></span>
        </div>
        ${fx.job ? `<div class="ac-note ac-job-note" id="ac-work-share">💼 Work 20%: your campus job takes a fifth of every share above (less study, running and social time).</div>` : ''}
        ${floor ? `<div class="ac-warn" id="ac-study-plan">📚 Academic probation: your study plan keeps at least ${floor}% of your week on academics until you post a ${AC.ACADEMICS.PROBATION_CLEAR.toFixed(1)} semester.</div>` : ''}
        ${hint ? `<div class="ac-note ac-item-hint">💡 ${esc(hint)}</div>` : ''}
        ${fx.burnoutRisk ? '<div class="ac-warn">⚠️ No time off at all: a few weeks of this and burnout sets in (morale and fatigue suffer).</div>' : ''}
        ${L.burnout >= 3 ? '<div class="ac-warn">🥵 You are burning out. Give yourself some social time.</div>' : ''}
        ${college ? '' : '<div class="ac-note">In high school your running time builds a little fitness before campus, and your grades follow you: a freshman needs a 2.3 high-school GPA to race right away.</div>'}
      </div>`;
  }

  // One line pointing to the academic items when grades are shaky.
  function academicItemHint(game, s) {
    const AC = window.XCD.data.ATHLETE_CAREER;
    const Life = window.XCD.engine.AthleteLife;
    if (!Life || !Life.active(game)) return '';
    const proj = AW().projectTerm(game, 0);
    const shaky = proj != null && proj < AC.ACADEMICS.PROBATION_CLEAR;
    if (!s.probation && !shaky) return '';
    const shop = AC.NIL_SHOP;
    const tutor = shop.find((x) => x.key === 'tutor');
    const money = (n) => `$${Math.round(n).toLocaleString()}`;
    if (shaky && tutor && !Life.hasPerk(game, 'tutor')) return `A tutor (${money(tutor.price)}) would put you at about ${AW().projectTerm(game, 0, tutor.exam || 0, tutor.mods.gpa).toFixed(2)} this semester. Academic items are in Life & NIL.`;
    const coach = shop.find((x) => x.key === 'acadcoach');
    if (s.probation && coach && !Life.hasPerk(game, 'acadcoach')) return `An academic coach (${money(coach.price)}) lowers your study plan to ${AC.ACADEMICS.PROBATION_FLOOR_COACHED}% and builds your Academics.`;
    return '';
  }

  function trainingCard(game, a) {
    const AC = window.XCD.data.ATHLETE_CAREER;
    const L = AW().state(game);
    if (!AW().inCollege(game)) {
      return `<div class="card"><div class="card-title"><h2>📋 The Coach's Plan</h2></div><div class="ac-note">Once you're on campus, your college coach's training plan arrives each week, and you decide what to do with it.</div></div>`;
    }
    const school = game.getSchool(a.schoolId);
    const coach = school && game.getCoach(school.coachId);
    const philo = coach ? window.XCD.data.trainingPhilosophy(coach.trainingPhilosophy) : null;
    const lp = L.lastPlan;
    const W = window.XCD.data.WORKOUTS || {};
    const days = lp && lp.days ? lp.days.map((d) => `<span class="ac-day" title="${esc((W[d] && W[d].label) || d)}">${esc((W[d] && (W[d].short || W[d].label)) || d)}</span>`).join('') : '';
    const choices = AC.TRAINING_CHOICES.map((c) => `
      <button class="ac-choice ${L.training.choice === c.key ? 'active' : ''}" data-train="${c.key}">
        <b>${c.icon} ${esc(c.label)}</b><span>${esc(c.desc)}</span>
      </button>`).join('');
    const focus = L.training.choice === 'own' ? `
      <div class="ac-sub-title">Your focus</div>
      <div class="chip-row">${AC.TRAINING_FOCUS.map((f) => `<button class="btn small ${L.training.focus === f.key ? 'primary' : ''}" data-focus="${f.key}">${f.icon} ${esc(f.label)}</button>`).join('')}</div>` : '';
    const buy = Math.round(L.buyIn);
    return `
      <div class="card">
        <div class="card-title"><h2>📋 The Coach's Plan</h2>${coach ? `<span class="soft-chip">${esc(coach.firstName ? `${coach.firstName} ${coach.lastName}` : coach.name || 'Coach')}${philo ? ` · <span data-keep-emoji>${philo.icon || ''}</span> ${esc(philo.label || '')}` : ''}</span>` : ''}</div>
        ${lp ? `<div class="ac-note">Last week's team plan${lp.label ? ` (${esc(lp.label)})` : ''}: ${lp.teamMiles} miles for you on the plan${lp.miles !== lp.teamMiles ? `, you ran ${lp.miles}` : ''}.</div><div class="ac-days">${days}</div>` : '<div class="ac-note">The first week of the plan arrives when the week advances.</div>'}
        <div class="ac-sub-title">This week, you…</div>
        <div class="ac-choices">${choices}</div>
        ${focus}
        <div class="ac-rating" style="margin-top:10px;" title="How much the coach trusts that you follow the program. Following the plan and the race plan raises it; easing off and freelancing lower it.">
          <div class="ac-rating-head"><span>🤝 Coach's read on your buy-in</span><b>${buy}</b></div>
          ${UI.meter(buy)}
        </div>
      </div>`;
  }

  function raceCard(game, a) {
    const AC = window.XCD.data.ATHLETE_CAREER;
    const L = AW().state(game);
    const HS = window.XCD.engine.HighSchool;
    const hsNow = HS && HS.active(game);
    if (!AW().inCollege(game) && !hsNow) return '';
    const school = game.getSchool(hsNow ? HS.playerSchoolId(game) : a.schoolId);
    const coach = school && !hsNow && game.getCoach(school.coachId);
    const coachPlan = coach ? window.XCD.data.racePhilosophy(coach.racePhilosophy)
      : hsNow ? window.XCD.data.racePhilosophy(HS.teamTactic(game, HS.playerSchoolId(game))) : null;
    const tendLabel = (k) => { const t = AC.RUNNING_TENDENCIES.find((x) => x.key === k); return t ? t.label : k; };
    const opts = AC.RACE_STRATEGIES.map((st) => {
      const fit = st.fits && st.fits.filter((k) => (a.tendencies || []).includes(k));
      return `<button class="ac-choice ${L.raceStrategy === st.key ? 'active' : ''}" data-strategy="${st.key}">
        <b>${st.icon} ${esc(st.label)}${fit && fit.length ? ` <span class="ac-fit">suits your ${esc(fit.map(tendLabel).join(' / '))}</span>` : ''}</b>
        <span>${esc(st.key === 'team' && coachPlan ? `${coachPlan.label}: ${coachPlan.desc || st.desc}` : st.desc)}</span>
      </button>`;
    }).join('');
    return `
      <div class="card">
        <div class="card-title"><h2>🏁 Your Race Plan</h2></div>
        <div class="ac-note">How you run your own race. Running the coach's plan keeps them happy; a plan that suits your running tendencies gives a small edge.</div>
        <div class="ac-choices">${opts}</div>
      </div>`;
  }

  function academicsCard(game, a) {
    const AC = window.XCD.data.ATHLETE_CAREER;
    const s = AW().academicsSummary(game);
    const major = AC.majorInfo(a.major);
    const hist = s.history.slice().reverse().slice(0, 8).map((h) => `
      <div class="attr-row"><span class="attr-name">${h.level === 'hs' ? 'HS' : 'College'} ${h.term === 'fall' ? 'Fall' : 'Spring'} ${h.term === 'fall' ? h.y : h.y + 1}</span><span><b class="${h.gpa < AC.ACADEMICS.ELIGIBLE_GPA ? 'ac-bad' : ''}">${h.gpa.toFixed(2)}</b> ${AC.gpaLetter(h.gpa)}</span></div>`).join('');
    const termName = s.term === 'fall' ? (s.level === 'hs' ? 'Senior fall' : 'Fall semester') : (s.level === 'hs' ? 'Senior spring' : 'Spring semester');
    const postNote = s.term === 'fall' ? `Fall grades post after Week ${s.postWeek}, before conference week.` : 'Spring grades post when the year rolls over.';
    return `
      <div class="card">
        <div class="card-title"><h2>📚 Academics</h2><span class="soft-chip">${s.level === 'hs' ? 'High school' : `${esc(major.key)} · ${esc(AC.DIFFICULTY_LABELS[major.difficulty])}`}</span></div>
        ${s.ineligible ? `<div class="ac-warn">⛔ Academically ineligible: ${esc(s.ineligible.reason)}. You can't race until ${esc(s.untilLabel)}.</div>` : ''}
        ${s.probation ? `<div class="ac-warn" id="ac-probation">📚 On academic probation since a ${s.probation.gpa.toFixed(2)} ${esc(s.probation.since.term)} semester. A ${AC.ACADEMICS.PROBATION_CLEAR.toFixed(1)} clears it; another semester under 2.0 makes you ineligible.</div>` : ''}
        <div class="grid cols-3 ac-gpa-tiles">
          ${tile(termName, gpaTxt(s.current), s.current == null ? 'no grades yet' : AC.gpaLetter(s.current))}
          ${tile('This split earns', gpaTxt(s.projected), 'per week, before luck')}
          ${tile(s.level === 'hs' ? 'HS GPA' : 'Cumulative', gpaTxt(s.cumulative), s.level === 'hs' ? '2.3 to race as a freshman' : '2.0 each semester to stay eligible')}
        </div>
        ${s.exams.length || s.nextExam ? `<div class="ac-exams" id="ac-exams">📝 ${s.exams.map((e) => `${e.kind === 'finals' ? 'Finals' : 'Midterms'} <b>${AC.gpaLetter(e.grade)}</b>`).join(' · ')}${s.exams.length && s.nextExam ? ' · ' : ''}${s.nextExam ? `${s.nextExam.kind === 'finals' ? 'Finals' : 'Midterms'} ${s.nextExam.weeksAway === 0 ? 'this week' : `in Week ${s.nextExam.week}`}` : ''} <span class="ac-note">(exams are 25% of the semester)</span></div>` : ''}
        <div class="ac-note">${postNote} Midterm reports come after Weeks ${AC.ACADEMICS.MIDTERM_WEEK} and ${AC.ACADEMICS.SPRING_MIDTERM_WEEK}. ${s.level === 'college' ? 'A semester under 2.0 puts you on academic probation (you still race, with a study plan). A second one while on probation and you sit: a bad fall costs the postseason, a bad spring costs next fall until midterms.' : ''}</div>
        ${hist ? `<div class="ac-sub-title">Transcript</div>${hist}` : ''}
        ${s.hsGpa != null && s.level === 'college' ? `<div class="attr-row"><span class="attr-name">High-school GPA</span><span>${s.hsGpa.toFixed(2)}</span></div>` : ''}
      </div>`;
  }

  function boardCard(game, spot) {
    if (!spot) return '';
    const rows = spot.board.map((r) => `
      <div class="ac-board-row ${r.me ? 'me' : ''} ${r.top7 ? 'top7' : ''}">
        <span class="ac-board-rank">${r.rank}</span>
        <span class="ac-board-name">${esc(r.name)}${r.me ? ' (you)' : ''}${r.injured ? ' 🩹' : ''}</span>
        <span class="ac-board-ovr">${Math.round(r.ovr)}</span>
        <span class="ac-board-form" title="Season form: results vs. teammates, blended with overall early on">${Math.round(r.score)}${r.races ? '' : '*'}</span>
      </div>`).join('');
    return `
      <div class="card">
        <div class="card-title"><h2>📊 Season Board</h2><span class="soft-chip">You: #${spot.rank} of ${spot.size}</span></div>
        <div class="ac-note">The championship Top 7 comes from season performance: how you finish against your own teammates, recent races counting more. Before the first race, overall decides it. Everyone races the regular-season invitationals.</div>
        <div class="ac-board-row head"><span class="ac-board-rank">#</span><span class="ac-board-name">Runner</span><span class="ac-board-ovr">OVR</span><span class="ac-board-form">Form</span></div>
        ${rows}
        <div class="ac-note">Highlighted runners would race the championships today. * no races yet.</div>
      </div>`;
  }

  function resultsCard(game, a) {
    const Races = window.XCD.engine.Races;
    const log = (a.raceLog || []).filter((r) => r.y === game.year);
    if (!AW().inCollege(game)) return '';
    return `
      <div class="card">
        <div class="card-title"><h2>🏃 This Season</h2></div>
        ${log.length ? log.map((r) => `
          <div class="attr-row"><span class="attr-name">Wk ${r.w} · ${esc(r.m)}</span><span>${r.dnf ? 'DNF' : `${Utils.ordinal(r.p)}${r.tp ? ` · ${Utils.ordinal(r.tp)} on the team` : ''} · ${Races.formatTime(r.t)}`}</span></div>`).join('')
          : '<div class="ac-note">No races yet this season.</div>'}
      </div>`;
  }

  // iPhone (approved mockup): who you are, front and center — avatar, name,
  // school, class, recruiting stars and rank, and the overall beside POT.
  function mobileIdCard(game, a) {
    if (!UI.isMobile()) return '';
    const school = game.focusSchool && game.focusSchool();
    let where = school ? school.name : '';
    if (!where) {
      const HSx = window.XCD.engine.HighSchool;
      const sum = HSx && HSx.summary ? HSx.summary(game) : null;
      where = sum && sum.school ? `${sum.school} HS` : 'High school';
    }
    const cls = a.isRecruit && a.gradYear ? `Class of ${a.gradYear}` : (a.classYear || '');
    const st = a.starRating || 0;
    const stars = st ? `<span class="m-ath-stars">${'★'.repeat(st)}<span>${'★'.repeat(5 - st)}</span></span>` : '';
    const rank = a.nationalRank ? `#${a.nationalRank} nationally` : '';
    return `<section class="card m-ath-id mobile-only">
      <span class="m-ath-av">${UI.avatar(a, { size: 50 })}</span>
      <div class="m-ath-text">
        <div class="m-ath-name">${esc(a.fullName)}</div>
        <div class="m-ath-sub">${esc([where, cls].filter(Boolean).join(' · '))}</div>
        ${stars || rank ? `<div class="m-ath-sub">${stars} ${esc(rank)}</div>` : ''}
      </div>
      <div class="m-ath-ovr"><div class="v">${Math.round(a.currentOverall)}</div><div class="k">POT ${Math.round(a.potential)}</div></div>
    </section>`;
  }

  function weekHtml(game, a) {
    const L = AW().state(game);
    const spot = AW().teamSpot(game);
    const s = AW().academicsSummary(game);
    const inel = s.ineligible;
    const HSx = window.XCD.engine.HighSchool;
    const hsNow = HSx && HSx.active(game);
    const tiles = `
      <div class="grid cols-3 runner-tiles" style="margin-bottom:14px;">
        ${AW().inCollege(game) ? nextMeetTile(game, a, spot) : hsNow ? hsNextTile(game) : tile('Status', a.isRecruit ? 'Senior' : '—', 'high school')}
        ${lastRaceTile(game)}
        ${spot ? tile('Team Spot', `#${spot.rank}`, spot.inTop7 ? 'in the championship Top 7' : a.injury ? `of ${spot.size} · injured, so out of the Top 7` : inel ? `of ${spot.size} · ineligible to race` : `of ${spot.size} · outside the Top 7`) : tile('Overall', Math.round(a.currentOverall), `potential ${a.potential}`)}
        ${tile('GPA', gpaTxt(s.current ?? s.cumulative), inel ? '⛔ ineligible' : s.level === 'hs' ? 'high school' : 'eligible')}
        ${tile('Morale · Fatigue', `${Math.round(a.morale)} · ${Math.round(a.fatigue || 0)}`, L.burnout >= 3 ? '🥵 burning out' : 'how you feel')}
      </div>`;
    const life = window.XCD.engine.AthleteLife;
    const decision = UI.athleteDecisionCard ? UI.athleteDecisionCard(game) : '';
    const strip = (UI.athleteGradCard ? UI.athleteGradCard(game) : '') + (UI.athleteLifeStrip ? UI.athleteLifeStrip(game) : '') + (UI.athleteCoachStrip ? UI.athleteCoachStrip(game) : '') + (UI.athletePointsStrip ? UI.athletePointsStrip(game) : '');
    const susV = life && life.isSuspended(game, a) ? life.summary(game).suspension : null;
    const sus = susV ? `<div class="card ac-hold"><div class="card-title"><h2>⛔ ${susV.clean ? 'Ineligible pending review' : 'Suspended'}</h2></div><div>${esc(susV.reason.replace(/^./, (ch) => ch.toUpperCase()))}: you can't race for ${susV.weeks} more week${susV.weeks === 1 ? '' : 's'}.${susV.clean ? ' You did nothing wrong: your coach and your development don\'t count it against you.' : ''}</div></div>` : '';
    return `
      ${mobileIdCard(game, a)}
      ${sus}${decision}
      ${tiles}
      ${strip}
      <div class="grid cols-2">
        <div>${budgetCard(game)}${academicsCard(game, a)}</div>
        <div>${hsSeasonCard(game)}${a.isRecruit ? recruitmentCard(game) : ''}${trainingCard(game, a)}${raceCard(game, a)}${boardCard(game, spot)}${resultsCard(game, a)}</div>
      </div>`;
  }

  function render(container) {
    const game = UI.state.game;
    const a = game.getPlayerAthlete();
    const ac = game.athleteCareer || {};
    if (!a) {
      container.innerHTML = `${UI.screenTitle('My Runner')}
        <div class="card"><h2>Your running career is over</h2>
        <div style="color:var(--text-dim);">${ac.phase === 'graduated' ? 'Your eligibility is used up and you have graduated. Choose your first coaching job to carry the dynasty on.' : 'Your runner went unsigned and left the sport.'}</div>
        ${ac.phase === 'graduated' && ac.graduation ? '<button class="btn primary" data-go="athgrad" style="margin-top:10px;">🎓 Coaching offers</button>' : ''}</div>`;
      container.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => UI.navigate(b.dataset.go)));
      return;
    }
    const hold = window.XCD.engine.AthleteCareer.blockingDecision(game);
    container.innerHTML = `
      <div class="screen-header">
        ${UI.screenTitle('My Runner', Utils.formatDate(game.week, game.year))}
        <div class="actions"><div class="pill-tabs">
          <button id="ac-tab-week" class="${tab === 'week' ? 'active' : ''}">This Week</button>
          <button id="ac-tab-profile" class="${tab === 'profile' ? 'active' : ''}">Profile</button>
        </div></div>
      </div>
      ${hold ? `<div class="card ac-hold"><div class="card-title"><h2>✋ ${esc(hold.title)}</h2>${hold.screen ? `<button class="btn small primary" data-go="${hold.screen}">Go</button>` : ''}</div><div>${esc(hold.body)}</div></div>` : ''}
      ${tab === 'week' ? weekHtml(game, a) : profileHtml(game)}`;
    const on = (sel, ev, fn) => container.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, (e) => fn(el, e)));
    on('[data-go]', 'click', (b) => UI.navigate(b.dataset.go));
    on('#ac-tab-week', 'click', () => { tab = 'week'; rerender(container); });
    on('#ac-tab-profile', 'click', () => { tab = 'profile'; rerender(container); });
    on('[data-preset]', 'click', (b) => { AW().applyPreset(game, b.dataset.preset); save(game); rerender(container); });
    on('[data-train]', 'click', (b) => { AW().setTraining(game, b.dataset.train); save(game); rerender(container); });
    on('[data-focus]', 'click', (b) => { AW().setTraining(game, 'own', b.dataset.focus); save(game); rerender(container); });
    on('[data-strategy]', 'click', (b) => { AW().setRaceStrategy(game, b.dataset.strategy); save(game); rerender(container); });
    on('[data-decide]', 'click', () => UI.athleteDecision(game));
    on('[data-my-card]', 'click', () => UI.openAthlete(game, game.playerAthleteId));
    on('[data-last-race]', 'click', (el) => { if (el.dataset.lastRace) UI.state.raceMeetId = el.dataset.lastRace; UI.navigate('racecenter'); });
    if (tab === 'week' && UI.athleteDecisionCatchUp) UI.athleteDecisionCatchUp(game);
  }

  UI.screens.athlete = { render, reset: () => { tab = 'week'; } };
})();
