/*
 * Athlete Career accomplishments: every big moment gets its own pop-up.
 *
 * High school (league, regional, state and NXR titles, qualifying for State
 * and NXN, NXN All-American and NXN champion, course records) and college
 * (conference champion, All-Conference, All-American, NCAA champion, NCAA
 * team title, course and national records, signing, major awards) all land
 * here. The UI shows unseen ones one at a time, after the race replay.
 *
 *   AthleteMilestones.add(gs, { key, icon, title, body, tier })
 *   AthleteMilestones.pending(gs)       unseen, oldest first
 *   AthleteMilestones.markSeen(gs, id)
 *   AthleteMilestones.all(gs)           the career's accomplishments
 *   AthleteMilestones.collegeWeek(gs, w) reads a week's college results
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};
  const Utils = window.XCD.core.Utils;

  function list(gs) {
    const ac = gs && gs.athleteCareer;
    if (!ac) return null;
    if (!ac.milestones) ac.milestones = [];
    return ac.milestones;
  }

  function add(gs, m) {
    const L = list(gs);
    if (!L || !m || !m.title) return null;
    if (m.key && L.some((x) => x.key === m.key)) return null;
    const row = {
      id: `ms_${L.length + 1}_${gs.year}_${gs.week}`,
      key: m.key || null, icon: m.icon || '🏅', title: m.title, body: m.body || '',
      tier: m.tier || 1, y: gs.year, w: gs.week, seen: false
    };
    L.push(row);
    if (L.length > 120) L.splice(0, L.length - 120);
    // Big ones carry fame (AthleteLife reads the tier).
    const Life = window.XCD.engine.AthleteLife;
    if (Life && Life.onMilestone) Life.onMilestone(gs, row);
    return row;
  }

  function pending(gs) { return (list(gs) || []).filter((m) => !m.seen); }
  function markSeen(gs, id) {
    const m = (list(gs) || []).find((x) => x.id === id);
    if (m) m.seen = true;
    return !!m;
  }
  function markAllSeen(gs) { (list(gs) || []).forEach((m) => { m.seen = true; }); }
  function all(gs) { return (list(gs) || []).slice().reverse(); }

  // College race results of the week: the runner's raceLog entry, the meet
  // type, and team results.
  function collegeWeek(gs, week) {
    if (!gs.isAthlete || !gs.isAthlete() || !gs.season) return;
    const a = gs.world.athletes[gs.playerAthleteId];
    if (!a || !a.schoolId) return;
    const meets = (gs.season.byWeek[week || gs.week] || []).map((id) => gs.season.meets[id])
      .filter((m) => m && m.results && m.results[a.gender]);
    const ft = window.XCD.engine.Races.formatTime;
    meets.forEach((m) => {
      const res = m.results[a.gender];
      const me = res.finishers.find((f) => f.athleteId === a.id);
      const team = (res.teamScores || []).find((t) => t.schoolId === a.schoolId);
      const school = gs.getSchool(a.schoolId);
      const sname = school ? school.name : 'Your team';
      const D = window.XCD.data;
      const champ = (D.divisionFor(m.division || 'DI') || {}).championship || { allAmericans: 40, allConference: 14 };
      const tag = `${gs.year}:${m.id}`;
      if (me) {
        if (me.nr) add(gs, { key: `nr:${tag}`, icon: '🇺🇸', tier: 4, title: 'NATIONAL RECORD', body: `${ft(me.time)} at ${m.name}: the fastest ${Utils.escapeHtml(window.XCD.engine.Races.distKey(res.distanceM))} ever run.` });
        if (me.cr === 'NCR') add(gs, { key: `cr:${tag}`, icon: '🏁', tier: 2, title: 'Course Record!', body: `You ran ${ft(me.time)} at ${m.name}, a new course record.` });
        if (m.type === 'national') {
          if (me.place === 1) add(gs, { key: `ncaa:${tag}`, icon: '🏆', tier: 4, title: 'NATIONAL CHAMPION', body: `You won the ${m.name} in ${ft(me.time)}. The best collegiate cross country runner in the country.` });
          else if (me.place <= champ.allAmericans) add(gs, { key: `aa:${tag}`, icon: '🇺🇸', tier: 3, title: 'All-American', body: `${Utils.ordinal(me.place)} at the ${m.name} (${ft(me.time)}) earns All-America honors.` });
        } else if (m.type === 'conference') {
          if (me.place === 1) add(gs, { key: `conf:${tag}`, icon: '🏆', tier: 2, title: 'Conference Champion', body: `You won the ${m.name} in ${ft(me.time)}.` });
          else if (me.place <= champ.allConference) add(gs, { key: `ac:${tag}`, icon: '🏅', tier: 1, title: 'All-Conference', body: `${Utils.ordinal(me.place)} at the ${m.name} earns All-Conference honors.` });
        } else if (m.type === 'regional') {
          if (me.place === 1) add(gs, { key: `reg:${tag}`, icon: '🥇', tier: 2, title: 'Regional Champion', body: `You won the ${m.name} in ${ft(me.time)}.` });
          if (me.nationalsIndividual && !me.nationalsTeamQualifier) add(gs, { key: `nq:${tag}`, icon: '🎟', tier: 1, title: 'Qualified for Nationals', body: `Your run at ${m.name} earned an individual spot at the NCAA Championships.` });
        } else if (me.place === 1 && (m.elite || m.type === 'invite')) {
          add(gs, { key: `win:${tag}`, icon: '🥇', tier: m.elite ? 2 : 1, title: `${m.name} Champion`, body: `You won ${m.name} in ${ft(me.time)}.` });
        }
      }
      if (team && team.place === 1) {
        if (m.type === 'national') add(gs, { key: `ncaateam:${tag}`, icon: '🏆', tier: 4, title: 'NCAA TEAM CHAMPIONS', body: `${sname} wins the national team title (${team.points} points)${me ? ` and you were part of it, ${Utils.ordinal(me.place)} overall` : ''}.` });
        else if (m.type === 'conference') add(gs, { key: `confteam:${tag}`, icon: '🏆', tier: 2, title: 'Conference Team Champions', body: `${sname} wins the ${m.name} (${team.points} points).` });
      }
      if (m.type === 'regional' && team && team.nationalsBid) {
        add(gs, { key: `teamnq:${tag}`, icon: '🎟', tier: 1, title: 'Your team is going to Nationals', body: `${sname} earned ${team.nationalsBid === 'auto' ? 'an automatic' : 'an at-large'} bid at ${m.name}.` });
      }
    });
  }

  window.XCD.engine.AthleteMilestones = { add, pending, markSeen, markAllSeen, all, collegeWeek };
})();
