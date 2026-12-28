/*
 * Achievements — long-haul goals for both ways to play.
 *
 * Twenty-two for coaches, fifteen for athletes. Each one reads the permanent
 * record the game already keeps (national champions, award slates, the
 * season's meets, coach stints, the runner's accolades and milestones), so
 * nothing new is simulated: Achievements.check(gs) runs once at the end of
 * every advanced week (and once on load, which catches up older saves as far
 * as their history allows) and unlocks whatever has become true.
 *
 * Achievements belong to the dynasty. An Athlete Career that turns into a
 * coaching career keeps its athlete achievements and starts earning coach
 * ones; a Legacy successor inherits the dynasty's unlocks.
 *
 *   Achievements.LIST                     every definition (mode 'coach' | 'athlete')
 *   Achievements.check(gs)                unlock what's newly true; returns new ids
 *   Achievements.unlocked(gs)             { id: { y, w, note } }
 *   Achievements.progress(gs, def)        { have, need } for counted goals, else null
 *   Achievements.summary(gs)              { coach: {done,total}, athlete: {done,total} }
 *   Achievements.takeFresh(gs)            unlocks not yet announced by the UI (and clears them)
 *
 * Saved state: gs.achievements = { unlocked: {}, track: {}, fresh: [] }.
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};

  const D = () => window.XCD.data;
  const DIVS = ['DI', 'DII', 'DIII'];
  const AWARDS_WEEK = () => D().CALENDAR.AWARDS_WEEK;

  /* ---------------- saved state ---------------- */
  function state(gs) {
    if (!gs) return null;
    let s = gs.achievements;
    if (!s || typeof s !== 'object') s = gs.achievements = {};
    if (!s.unlocked || typeof s.unlocked !== 'object') s.unlocked = {};
    if (!s.track || typeof s.track !== 'object') s.track = {};
    if (!Array.isArray(s.fresh)) s.fresh = [];
    const t = s.track;
    if (!t.titles || typeof t.titles !== 'object') t.titles = {};   // 'year|key' -> { y, div, g }
    if (!t.acc || typeof t.acc !== 'object') t.acc = {};            // runner accolades: 'year|type|div' -> 1
    return s;
  }

  /* ---------------- shared readers ---------------- */
  const isAthleteNow = (gs) => !!(gs.isAthlete && gs.isAthlete());
  const coachMode = (gs) => !isAthleteNow(gs) && !!gs.playerCoachId;
  const playerCoach = (gs) => (gs.playerCoachId && gs.getCoach) ? gs.getCoach(gs.playerCoachId) : null;
  const divOf = (gs, schoolId) => ((gs.getSchool(schoolId) || {}).division || 'DI');
  const aaCount = (div) => (((D().divisionFor(div) || {}).championship || {}).allAmericans) || 40;

  // Was the player on staff at this school in this year?
  function mineAt(gs, schoolId, year) {
    if (!schoolId) return false;
    if (coachMode(gs) && year === gs.year && schoolId === gs.playerSchoolId) return true;
    const c = playerCoach(gs);
    return !!(c && (c.stints || []).some((st) => st.schoolId === schoolId &&
      st.startYear <= year && (st.endYear == null || st.endYear >= year)));
  }

  // The national meets of the current season that have run.
  function nationalMeets(gs) {
    const s = gs.season;
    if (!s || !s.byWeek || !s.meets) return [];
    const wk = s.nationalWeek || (window.XCD.engine.Races && window.XCD.engine.Races.NATIONAL_WEEK);
    return (s.byWeek[wk] || []).map((id) => s.meets[id])
      .filter((m) => m && m.type === 'national' && m.results);
  }

  // The player's squads at this season's nationals: [{ meet, g, res, team }].
  function myNationals(gs) {
    if (!coachMode(gs) || !gs.playerSchoolId) return [];
    const out = [];
    nationalMeets(gs).forEach((m) => {
      ['M', 'W'].forEach((g) => {
        const res = m.results[g];
        const team = res && (res.teamScores || []).find((t) => t.schoolId === gs.playerSchoolId);
        if (team) out.push({ meet: m, g, res, team });
      });
    });
    return out;
  }

  // Season is complete once the awards ceremony has run (same season).
  const seasonDone = (gs) => !!gs.season && gs.week >= AWARDS_WEEK();

  /* ---------------- trackers (refreshed before every check) ---------------- */
  function refreshCoachTrack(gs, s) {
    const t = s.track;
    const H = gs.history || {};
    const champs = H.nationalChampions || {};
    Object.keys(champs).forEach((y) => {
      const yr = Number(y);
      const row = champs[y] || {};
      Object.keys(row).forEach((key) => {
        const e = row[key];
        if (!e) return;
        const mine = (gs.playerCoachId && e.coachId === gs.playerCoachId) ||
          (coachMode(gs) && yr === gs.year && e.teamId === gs.playerSchoolId);
        if (!mine) return;
        const g = key.slice(-1);
        t.titles[`${yr}|${key}`] = { y: yr, div: e.division || (key.includes('-') ? key.split('-')[0] : 'DI'), g };
      });
    });
    // Firings: the pending firing flag, or the event in the recent log.
    if (gs.career && gs.career.pendingFiring && gs.career.pendingFiring.year != null) {
      t.firedYear = t.firedYear == null ? gs.career.pendingFiring.year : Math.min(t.firedYear, gs.career.pendingFiring.year);
    }
    (gs.eventLog || []).forEach((e) => {
      if (e && e.type === 'career:fired') t.firedYear = t.firedYear == null ? e.year : Math.min(t.firedYear, e.year);
    });
  }

  const titles = (gs) => Object.values(state(gs).track.titles);

  // Nationals trips: the longest run of straight seasons each of the
  // player's squads made the NCAA team field, read from the final-poll
  // ledger (history.finalRanks, stamped every awards week). Only the
  // player's own schools are looked up, and only when a new season has
  // been stamped. Changing jobs keeps a streak alive; a missed season ends it.
  function natStreaks(gs, t) {
    const fr = (gs.history || {}).finalRanks || {};
    const years = Object.keys(fr).map(Number).sort((a, b) => a - b);
    const stamp = years.length ? `${years.length}:${years[years.length - 1]}` : '0';
    if (t.natStamp === stamp && t.natBest) return t.natBest;
    const c = playerCoach(gs);
    const best = { M: 0, W: 0 };
    const run = { M: 0, W: 0 };
    let prev = null;
    years.forEach((y) => {
      const row = fr[y] || {};
      const ids = new Set();
      if (c) (c.stints || []).forEach((st) => { if (st.startYear <= y && (st.endYear == null || st.endYear >= y)) ids.add(st.schoolId); });
      Object.keys(row).forEach((sid) => { if (gs.playerCoachId && (row[sid] || [])[2] === gs.playerCoachId) ids.add(sid); });
      ['M', 'W'].forEach((g, gi) => {
        const made = [...ids].some((sid) => ((row[sid] || [])[3 + gi] || 0) > 0);
        run[g] = made ? (prev === y - 1 ? run[g] : 0) + 1 : 0;
        if (run[g] > best[g]) best[g] = run[g];
      });
      prev = y;
    });
    t.natStamp = stamp;
    t.natBest = { M: Math.max(best.M, (t.natBest || {}).M || 0), W: Math.max(best.W, (t.natBest || {}).W || 0) };
    return t.natBest;
  }

  function runner(gs) {
    const id = gs.playerAthleteId;
    if (!id) return null;
    return (gs.world.athletes || {})[id] || (gs.world.recruits || {})[id] || null;
  }

  function refreshAthleteTrack(gs, s) {
    const ac = gs.athleteCareer;
    if (!ac) return;
    const t = s.track;
    const a = runner(gs);
    const addAcc = (x) => { if (x && x.type) t.acc[`${x.year}|${x.type}|${x.division || ''}`] = 1; };
    if (a) {
      (a.accolades || []).forEach(addAcc);
      if (a.isWalkOn) t.walkOn = true;
      if (a.nxn && a.nxn.champion) t.acc[`${a.nxn.champion}|nxnChampion|`] = 1;
    }
    const snap = ac.graduation && ac.graduation.runner;
    if (snap) (snap.accolades || []).forEach(addAcc);
    if (ac.contract && ac.contract.scholarship && ac.contract.scholarship.type === 'walkon') t.walkOn = true;
    const so = ac.social;
    if (so) t.peakFollowers = Math.max(t.peakFollowers || 0, so.peakFollowers || 0, so.followers || 0);
    // College GPA while it can be read (a graduate's comes from the snapshot).
    const AW = window.XCD.engine.AthleteWeek;
    if (isAthleteNow(gs) && AW && AW.inCollege && AW.inCollege(gs)) {
      try { const g = AW.academicsSummary(gs).cumulative; if (g != null) t.gpa = g; } catch (e) { /* unreadable */ }
    } else if (snap && snap.gpa != null && t.gpa == null) t.gpa = snap.gpa;
  }

  // The runner's accolades as rows: [{ y, type, div }].
  function acc(gs) {
    return Object.keys(state(gs).track.acc).map((k) => {
      const [y, type, div] = k.split('|');
      return { y: Number(y), type, div: div || null };
    });
  }
  const accOf = (gs, type) => acc(gs).filter((x) => x.type === type);
  const milestoneKey = (gs, prefix) => !!(gs.athleteCareer && (gs.athleteCareer.milestones || [])
    .some((m) => m && typeof m.key === 'string' && m.key.startsWith(prefix)));

  function consecutive(years, n) {
    const ys = [...new Set(years)].sort((a, b) => a - b);
    let run = 1;
    for (let i = 1; i < ys.length; i++) {
      run = ys[i] === ys[i - 1] + 1 ? run + 1 : 1;
      if (run >= n) return true;
    }
    return n <= 1 ? ys.length > 0 : false;
  }

  /* ---------------- coach definitions (22) ---------------- */
  const COACH = [
    {
      id: 'c_title_d3', icon: '🥉', name: 'Small School, Big Banner',
      desc: 'Win a Division III team national title.',
      test: (gs) => titles(gs).some((x) => x.div === 'DIII')
    },
    {
      id: 'c_title_d2', icon: '🥈', name: 'Division II Crown',
      desc: 'Win a Division II team national title.',
      test: (gs) => titles(gs).some((x) => x.div === 'DII')
    },
    {
      id: 'c_title_d1', icon: '🥇', name: 'Top of the Mountain',
      desc: 'Win a Division I team national title.',
      test: (gs) => titles(gs).some((x) => x.div === 'DI')
    },
    {
      id: 'c_triple_crown', icon: '👑', name: 'Triple Crown',
      desc: 'Win team national titles in all three divisions in one career.',
      need: 3,
      count: (gs) => new Set(titles(gs).map((x) => x.div)).size
    },
    {
      id: 'c_sweep', icon: '👫', name: 'Clean Sweep',
      desc: "Win the men's and women's team national titles in the same season.",
      test: (gs) => {
        const by = {};
        titles(gs).forEach((x) => { (by[x.y] = by[x.y] || new Set()).add(x.g); });
        return Object.values(by).some((set) => set.has('M') && set.has('W'));
      }
    },
    {
      id: 'c_seven_aa', icon: '7️⃣', name: 'Magnificent Seven',
      desc: "Put all seven of one team's nationals runners on the All-America list in the same season.",
      seasonal: true,
      test: (gs) => myNationals(gs).some(({ meet, res }) =>
        res.finishers.slice(0, aaCount(meet.division || 'DI')).filter((f) => f.schoolId === gs.playerSchoolId).length >= 7)
    },
    {
      id: 'c_generational', icon: '⭐', name: 'Once in a Generation',
      desc: 'Sign a generational talent.',
      test: (gs) => coachMode(gs) && ((gs.history || {}).generational || [])
        .some((e) => e && mineAt(gs, e.schoolId, e.classYear))
    },
    {
      id: 'c_threepeat', icon: '🔁', name: 'Three-Peat',
      desc: "Win three straight national titles with the same team (men's or women's).",
      test: (gs) => ['M', 'W'].some((g) => consecutive(titles(gs).filter((x) => x.g === g).map((x) => x.y), 3))
    },
    {
      id: 'c_pack', icon: '🐺', name: 'Pack Attack',
      desc: 'Win a national title scoring 50 points or fewer.',
      seasonal: true,
      test: (gs) => myNationals(gs).some(({ team }) => team.place === 1 && team.points <= 50)
    },
    {
      id: 'c_double_gold', icon: '🏅', name: 'Double Gold',
      desc: 'Win the team national title and coach the individual champion in the same race.',
      seasonal: true,
      test: (gs) => myNationals(gs).some(({ res, team }) => team.place === 1 &&
        res.finishers[0] && res.finishers[0].schoolId === gs.playerSchoolId)
    },
    {
      id: 'c_one_two', icon: '✌️', name: 'One-Two Punch',
      desc: 'Your runners finish first and second at nationals.',
      seasonal: true,
      test: (gs) => myNationals(gs).some(({ res }) =>
        res.finishers[0] && res.finishers[1] &&
        res.finishers[0].schoolId === gs.playerSchoolId && res.finishers[1].schoolId === gs.playerSchoolId)
    },
    {
      id: 'c_podium_sweep', icon: '🎖', name: 'Podium Sweep',
      desc: "Your runners finish first, second and third at nationals (men's or women's).",
      seasonal: true,
      test: (gs) => myNationals(gs).some(({ res }) => res.finishers.length >= 3 &&
        res.finishers.slice(0, 3).every((f) => f.schoolId === gs.playerSchoolId))
    },
    {
      id: 'c_nats_streak', icon: '🗓', name: 'Fifteen Straight',
      desc: "Take your men's or women's team to nationals 15 seasons in a row.",
      need: 15,
      count: (gs) => { const b = natStreaks(gs, state(gs).track); return Math.max(b.M, b.W); }
    },
    {
      id: 'c_cinderella', icon: '👠', name: 'Cinderella',
      desc: "Win a national title with a team that was outside its division's preseason top 25.",
      seasonal: true,
      test: (gs) => {
        const pre = (gs.season && gs.season.preseasonRanks) || null;
        if (!pre) return false;
        return myNationals(gs).some(({ g, team }) => {
          if (team.place !== 1) return false;
          const r = pre[g] && pre[g][gs.playerSchoolId];
          return !r || r > 25;
        });
      }
    },
    {
      id: 'c_perfect', icon: '💯', name: 'Perfect Season',
      desc: 'One team wins every meet it runs in a season, nationals included.',
      seasonal: true,
      test: (gs) => {
        if (!seasonDone(gs) || !coachMode(gs)) return false;
        const s = gs.season;
        return ['M', 'W'].some((g) => {
          let raced = 0; let wonNats = false;
          const all = Object.values(s.meets || {}).every((m) => {
            const res = m && m.results && m.results[g];
            const team = res && (res.teamScores || []).find((t) => t.schoolId === gs.playerSchoolId);
            if (!team) return true;
            raced += 1;
            if (m.type === 'national' && team.place === 1) wonNats = true;
            return team.place === 1;
          });
          return all && wonNats && raced >= 5;
        });
      }
    },
    {
      id: 'c_climb', icon: '🧗', name: 'The Long Climb',
      desc: 'Start your coaching career at a Division III school and win a Division I national title.',
      test: (gs) => {
        const c = playerCoach(gs);
        const first = c && (c.stints || [])[0];
        return !!(first && first.division === 'DIII' && titles(gs).some((x) => x.div === 'DI'));
      }
    },
    {
      id: 'c_redemption', icon: '🔥', name: 'Redemption Arc',
      desc: 'Get fired, then win a national title at your next stop.',
      test: (gs) => {
        const f = state(gs).track.firedYear;
        return f != null && titles(gs).some((x) => x.y > f);
      }
    },
    {
      id: 'c_coy', icon: '🧠', name: 'Coach of the Decade',
      desc: 'Win national Coach of the Year three times.',
      need: 3,
      count: (gs) => { const c = playerCoach(gs); return c ? (c.careerRecord.natCOY || 0) : 0; }
    },
    {
      id: 'c_aa100', icon: '🇺🇸', name: 'All-America Factory',
      desc: 'Coach 100 All-Americans in your career.',
      need: 100,
      count: (gs) => { const c = playerCoach(gs); return c ? (c.careerRecord.allAmericans || 0) : 0; }
    },
    {
      id: 'c_class1', icon: '✍️', name: 'Signing Day Kings',
      desc: "Sign your division's #1 recruiting class.",
      test: (gs) => {
        if (!gs.playerCoachId) return false;
        const rc = (gs.history || {}).recruitingClasses || {};
        return Object.keys(rc).some((y) => (rc[y] || []).some((e) =>
          e && e.divisionRank === 1 && mineAt(gs, e.schoolId, Number(y))));
      }
    },
    {
      id: 'c_one_star_aa', icon: '💎', name: 'Diamond in the Rough',
      desc: 'Coach a one-star recruit to All-America honors.',
      seasonal: true,
      // Star ratings stay on a runner after they enroll; runners who were
      // never recruited (the starting rosters) carry none and don't count.
      test: (gs) => myNationals(gs).some(({ meet, res }) =>
        res.finishers.slice(0, aaCount(meet.division || 'DI')).some((f) => {
          if (f.schoolId !== gs.playerSchoolId) return false;
          const a = gs.world.athletes[f.athleteId];
          return !!(a && a.starRating === 1);
        }))
    },
    {
      id: 'c_dynasty', icon: '🏛', name: 'Dynasty',
      desc: 'Win 10 team national titles.',
      need: 10,
      count: (gs) => titles(gs).length
    }
  ];

  /* ---------------- athlete definitions (15) ---------------- */
  const ATHLETE = [
    {
      id: 'a_aa_three', icon: '🌎', name: 'Everywhere Man',
      desc: 'Earn All-America honors in Division I, Division II and Division III in one career.',
      need: 3,
      count: (gs) => new Set(accOf(gs, 'allAmerican').map((x) => x.div).filter((d) => DIVS.includes(d))).size
    },
    {
      id: 'a_state', icon: '🏆', name: 'State Champion',
      desc: 'Win your state title as a high school senior.',
      test: (gs) => milestoneKey(gs, 'hs:state:')
    },
    {
      id: 'a_nxn', icon: '👟', name: 'Best in the Nation (Prep)',
      desc: 'Win Nike Cross Nationals.',
      test: (gs) => accOf(gs, 'nxnChampion').length > 0
    },
    {
      id: 'a_ncaa', icon: '🥇', name: 'NCAA Champion',
      desc: 'Win the individual NCAA cross country title.',
      test: (gs) => accOf(gs, 'natChampIndiv').length > 0
    },
    {
      id: 'a_four_aa', icon: '4️⃣', name: 'Four-Time All-American',
      desc: 'Earn All-America honors four times.',
      need: 4,
      count: (gs) => new Set(accOf(gs, 'allAmerican').map((x) => x.y)).size
    },
    {
      id: 'a_repeat', icon: '🔁', name: 'Back-to-Back',
      desc: 'Win the individual NCAA title in two straight seasons.',
      test: (gs) => consecutive(accOf(gs, 'natChampIndiv').map((x) => x.y), 2)
    },
    {
      id: 'a_wire', icon: '🧵', name: 'Wire to Wire',
      desc: 'Win Nike Cross Nationals and, later, the individual NCAA title.',
      test: (gs) => (accOf(gs, 'nxnChampion').length > 0) && accOf(gs, 'natChampIndiv').length > 0
    },
    {
      id: 'a_team', icon: '🤝', name: 'Banner Raiser',
      desc: 'Score for a team that wins the NCAA team title.',
      test: (gs) => accOf(gs, 'natChampTeam').length > 0
    },
    {
      id: 'a_double', icon: '🏅', name: 'Double Gold',
      desc: 'Win the individual NCAA title in the same race your team wins the team title.',
      test: (gs) => {
        const team = new Set(accOf(gs, 'natChampTeam').map((x) => x.y));
        return accOf(gs, 'natChampIndiv').some((x) => team.has(x.y));
      }
    },
    {
      id: 'a_walkon', icon: '🚶', name: 'Nobody Recruited Me',
      desc: 'Join a team as a walk-on and become an All-American.',
      test: (gs) => !!state(gs).track.walkOn && accOf(gs, 'allAmerican').length > 0
    },
    {
      id: 'a_scholar', icon: '🎓', name: 'Scholar-Athlete',
      desc: 'Be named an Academic All-American with a college GPA of 3.70 or better.',
      test: (gs) => accOf(gs, 'academicAllAmerican').length > 0 && (state(gs).track.gpa || 0) >= 3.7
    },
    {
      id: 'a_record', icon: '⚡', name: 'Fastest Ever',
      desc: 'Set a national record in a college race.',
      test: (gs) => milestoneKey(gs, 'nr:')
    },
    {
      id: 'a_famous', icon: '📱', name: 'Household Name',
      desc: 'Reach 500,000 followers.',
      need: 500000,
      count: (gs) => state(gs).track.peakFollowers || 0
    },
    {
      id: 'a_underdog', icon: '🐕', name: 'Two Stars, One Crown',
      desc: 'Start as a two-star (or lower) recruit and win the individual NCAA title.',
      test: (gs) => {
        const spec = gs.athleteCareer && gs.athleteCareer.spec;
        return !!(spec && !spec.generational && (spec.stars || 3) <= 2 && accOf(gs, 'natChampIndiv').length > 0);
      }
    },
    {
      id: 'a_full_circle', icon: '🔄', name: 'Full Circle',
      desc: 'Graduate, become a coach, and win a team national title.',
      test: (gs) => {
        const grad = gs.athleteCareer && gs.athleteCareer.graduation;
        if (!grad || !grad.done) return false;
        return titles(gs).some((x) => x.y >= (grad.y || 0));
      }
    }
  ];

  COACH.forEach((d) => { d.mode = 'coach'; });
  ATHLETE.forEach((d) => { d.mode = 'athlete'; });
  const LIST = COACH.concat(ATHLETE);
  const BY_ID = {};
  LIST.forEach((d) => { BY_ID[d.id] = d; });

  /* ---------------- evaluation ---------------- */
  function progress(gs, def) {
    if (!def || !def.need) return null;
    let have = 0;
    try { have = def.count(gs) || 0; } catch (e) { have = 0; }
    return { have: Math.min(have, def.need), need: def.need };
  }

  function isMet(gs, def) {
    try {
      if (def.need) return (def.count(gs) || 0) >= def.need;
      return !!def.test(gs);
    } catch (e) { return false; }
  }

  // opts.quiet: unlock without news, Inbox items or the UI toast (a save
  // catching up on load).
  function check(gs, opts) {
    const quiet = !!(opts && opts.quiet);
    const s = state(gs);
    if (!s || !gs.world) return [];
    try { refreshCoachTrack(gs, s); } catch (e) { /* best-effort */ }
    try { refreshAthleteTrack(gs, s); } catch (e) { /* best-effort */ }
    const fresh = [];
    const hasCoaching = !!gs.playerCoachId;
    const hasRunner = !!gs.athleteCareer;
    LIST.forEach((def) => {
      if (s.unlocked[def.id]) return;
      if (def.mode === 'coach' && !hasCoaching) return;
      if (def.mode === 'athlete' && !hasRunner) return;
      // Season-only checks read the current season's nationals: skip the
      // weeks before they run.
      if (def.seasonal && !(gs.season && gs.week >= (gs.season.nationalWeek || 15))) return;
      if (!isMet(gs, def)) return;
      s.unlocked[def.id] = quiet ? { y: gs.year, w: gs.week, caughtUp: true } : { y: gs.year, w: gs.week };
      fresh.push(def.id);
    });
    if (fresh.length && !quiet) announce(gs, fresh);
    return fresh;
  }

  // Announcing never touches the simulation. Every news line, Inbox item and
  // event normally takes a fresh id from Utils.generateId, which advances a
  // counter and draws Math.random; later runners' ids come from the same
  // stream and seed their personal noise (rapport, natural levels), so one
  // extra id would quietly change everything after it. Unlock notices use
  // fixed ids instead.
  function withFixedIds(tag, fn) {
    const U = window.XCD.core.Utils;
    const orig = U.generateId;
    U.generateId = (prefix = 'id') => `${prefix}_ach_${tag}`;
    try { fn(); } finally { U.generateId = orig; }
  }

  function announce(gs, ids) {
    const s = state(gs);
    ids.forEach((id) => withFixedIds(`${id}_${gs.year}`, () => {
      const def = BY_ID[id];
      s.fresh.push(id);
      if (s.fresh.length > 40) s.fresh.splice(0, s.fresh.length - 40);
      if (gs.logNews) gs.logNews(`${def.icon} ACHIEVEMENT UNLOCKED: ${def.name}. ${def.desc}`);
      const Inbox = window.XCD.engine.Inbox;
      if (Inbox && Inbox.push) {
        Inbox.push(gs, { eventType: 'achievement:unlocked', priority: 2, title: `${def.icon} Achievement: ${def.name}`, body: def.desc, screen: 'achievements' });
      }
      const Events = window.XCD.engine.Events;
      if (Events && Events.emit) Events.emit(gs, 'achievement:unlocked', { id, name: def.name, mode: def.mode });
    }));
  }

  function unlocked(gs) { return state(gs).unlocked; }

  function summary(gs) {
    const u = unlocked(gs);
    const part = (list) => ({ done: list.filter((d) => u[d.id]).length, total: list.length });
    return { coach: part(COACH), athlete: part(ATHLETE) };
  }

  function takeFresh(gs) {
    const s = state(gs);
    const out = s.fresh.slice();
    s.fresh = [];
    return out.map((id) => BY_ID[id]).filter(Boolean);
  }

  window.XCD.engine.Achievements = {
    LIST, COACH, ATHLETE, BY_ID,
    state, check, unlocked, progress, summary, takeFresh,
    _mineAt: mineAt
  };
})();
