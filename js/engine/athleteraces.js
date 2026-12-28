/*
 * Athlete Career: the runner's races, high school and college alike, for
 * the Race Center, the schedule, the sim and My Runner.
 *
 *   AthleteRaces.findMeet(gs, id)        a college or high-school meet
 *   AthleteRaces.mySchoolId(gs, meet)    the runner's team in that meet
 *   AthleteRaces.myMeets(gs)             the runner's meets this season
 *   AthleteRaces.racedMeets(gs)          the ones with results (newest first)
 *   AthleteRaces.meetThisWeek(gs)        the runner's meet this week, if any
 *   AthleteRaces.racesThisWeek(gs)       true when the runner (or team) races
 *   AthleteRaces.nextRaceWeek(gs)        the next week with a meet
 *   AthleteRaces.lastResult(gs)          the most recent finish
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};
  const HS = () => window.XCD.engine.HighSchool;

  function runner(gs) { return gs.getPlayerAthlete ? gs.getPlayerAthlete() : null; }

  function findMeet(gs, id) {
    if (!id) return null;
    return (gs.season && gs.season.meets[id]) || (HS() && HS().meet(gs, id)) || null;
  }

  function mySchoolId(gs, meet) {
    if (meet && meet.hs) return HS() ? HS().playerSchoolId(gs) : null;
    return gs.focusSchoolId ? gs.focusSchoolId() : gs.playerSchoolId;
  }

  // The college meets on the runner's team's schedule (nationals included
  // once the team, or the runner, is in the field).
  function collegeMeets(gs) {
    const s = gs.season;
    const sid = gs.focusSchoolId ? gs.focusSchoolId() : null;
    if (!s || !sid) return [];
    const a = runner(gs);
    return Object.values(s.meets).filter((m) => {
      if (!m) return false;
      if ((m.schoolIds || []).includes(sid)) return true;
      const ind = m.individualEntries && a && m.individualEntries[a.gender];
      if (ind && ind.includes(a.id)) return true;
      if (m.type === 'national' && a) {
        // Each division races its own nationals: read that division's field
        // and individual qualifiers (set at selection, before race day; the
        // meet's own entry lists only fill in when the race runs).
        const champ = (s.championships || {})[m.division || 'DI'];
        const mine = (gs.getSchool(sid) || {}).division || 'DI';
        if (champ) {
          if ((m.division || 'DI') !== mine) return false;
          const f = (champ.fieldIds || {})[a.gender];
          const ind = (champ.individualQualifiers || {})[a.gender];
          return !!((f && f.includes(sid)) || (ind && ind.includes(a.id)));
        }
        const f = (s.nationalsFieldIds || {})[a.gender];
        const ind2 = (s.individualQualifiers || {})[a.gender];
        return !!((f && f.includes(sid)) || (ind2 && ind2.includes(a.id)));
      }
      return false;
    }).sort((x, y) => x.week - y.week);
  }

  function myMeets(gs) {
    if (HS() && HS().active(gs)) return HS().meets(gs);
    return collegeMeets(gs);
  }

  // Every meet with results the runner can watch: this season's college
  // meets, plus the high-school season (kept for history).
  function racedMeets(gs) {
    const a = runner(gs);
    const g = a ? a.gender : 'M';
    const out = [];
    collegeMeets(gs).forEach((m) => { if (m.results && m.results[g]) out.push(m); });
    if (HS() && HS().has(gs)) HS().meets(gs).forEach((m) => { if (m.ran && m.results[m.gender]) out.push(m); });
    return out.sort((x, y) => (y.year || gs.year) - (x.year || gs.year) || y.week - x.week);
  }

  function meetThisWeek(gs, week) {
    const w = week || gs.week;
    if (HS() && HS().active(gs)) {
      const m = HS().meetForWeek(gs, w);
      return m && (m.fieldSet ? HS().playerEntered(gs, m) || m.field.teams.includes(HS().playerSchoolId(gs)) : false) ? m : null;
    }
    return collegeMeets(gs).find((m) => m.week === w) || null;
  }

  function racesThisWeek(gs) { return !!meetThisWeek(gs); }

  function nextRaceWeek(gs) {
    const C = window.XCD.data.CALENDAR;
    for (let w = gs.week + 1; w <= C.WEEKS_PER_YEAR; w++) {
      if (HS() && HS().active(gs)) {
        const m = HS().meetForWeek(gs, w);
        if (m && (!m.fieldSet || m.field.teams.includes(HS().playerSchoolId(gs)) || m.field.indiv.includes(gs.playerAthleteId))) return w;
        continue;
      }
      if (collegeMeets(gs).some((m) => m.week === w)) return w;
      const s = gs.season;
      if (s && w === s.nationalWeek && gs.focusSchoolId && gs.focusSchoolId()) {
        const f = s.nationalsFieldIds || {};
        if (!f.M && !f.W) return w;
      }
    }
    return null;
  }

  // The most recent finish (or DNF) of the runner, HS or college.
  function lastResult(gs) {
    const a = runner(gs);
    if (!a) return null;
    const ft = window.XCD.engine.Races.formatTime;
    const cands = [];
    const log = (a.raceLog || [])[0];
    if (log) {
      const m = collegeMeets(gs).find((x) => x.name === log.m && x.week === log.w);
      cands.push({
        y: log.y, w: log.w, name: log.m, place: log.dnf ? null : log.p, dnf: !!log.dnf, time: log.t, timeText: log.t ? ft(log.t) : 'DNF',
        dist: log.d, hs: false, meetId: m ? m.id : null, field: m && m.results[a.gender] ? m.results[a.gender].finisherCount : null,
        teamPlace: (() => { const r = m && m.results[a.gender]; const t = r && r.teamScores.find((x) => x.schoolId === a.schoolId); return t ? t.place : null; })()
      });
    }
    const hsl = HS() && HS().lastResult(gs);
    if (hsl) {
      cands.push({
        y: hsl.y, w: hsl.w, name: hsl.name, place: hsl.place, dnf: hsl.dnf, time: hsl.time, timeText: hsl.time ? ft(hsl.time) : 'DNF',
        dist: '5K', hs: true, meetId: hsl.meetId, field: hsl.field, teamPlace: hsl.teamPlace, pb: hsl.pb, kind: hsl.kind
      });
    }
    cands.sort((x, y) => (y.y - x.y) || (y.w - x.w));
    return cands[0] || null;
  }

  window.XCD.engine.AthleteRaces = { findMeet, mySchoolId, myMeets, collegeMeets, racedMeets, meetThisWeek, racesThisWeek, nextRaceWeek, lastResult };
})();
