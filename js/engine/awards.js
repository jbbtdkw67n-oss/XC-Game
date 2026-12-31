/*
 * AwardsEngine — Phase 5: end-of-season honors, coach firings, and the
 * Hall of Fame.
 */
(function () {
  const Utils = window.XCD.core.Utils;

  /*
   * Per-season, per-school staff-honor tally (Update 16): counts the
   * All-Americans and individual national champions a program produced this
   * season, stamped while the roster is still intact. Consumed at the year
   * rollover by the assistant-reputation pass (coaching.js), which credits a
   * recruiting coordinator for developing national-caliber athletes.
   */
  function creditStaffHonor(gameState, schoolId, kind) {
    if (!schoolId) return;
    const H = gameState.history.seasonStaffHonors = gameState.history.seasonStaffHonors || {};
    // Transient: only the just-ended season is read at the rollover, so keep
    // the ledger to the last two years — it never bloats a century-long save.
    Object.keys(H).forEach((y) => { if (+y < gameState.year - 1) delete H[y]; });
    const year = (H[gameState.year] = H[gameState.year] || {});
    const s = (year[schoolId] = year[schoolId] || { allAmericans: 0, indivNatChamps: 0 });
    if (kind === 'allAmerican') s.allAmericans += 1;
    else if (kind === 'indivNatChamp') s.indivNatChamps += 1;
  }

  /*
   * Every athlete in a division with a season-best pace, grouped by conference
   * and ranked fastest-first — the complete field for All-Conference selection
   * and conference honors. Unlike the national individual poll (capped per
   * division for the rankings screen), this covers EVERY conference in full, so
   * every conference names a complete All-Conference team (user request).
   */
  function conferenceBoard(gameState, division, gender) {
    const byConf = {};
    Object.values(gameState.world.schools).forEach((school) => {
      if ((school.division || 'DI') !== division) return;
      (gender === 'M' ? school.rosterM : school.rosterW).forEach((id) => {
        const a = gameState.getAthlete(id);
        if (!a) return;
        const bests = (a.careerStats && a.careerStats.personalBests) || {};
        let bestPace = null;
        Object.entries(bests).forEach(([key, time]) => {
          const km = parseFloat(key);
          if (!km) return;
          const pace = time / km;
          if (bestPace === null || pace < bestPace) bestPace = pace;
        });
        if (bestPace === null) return; // hasn't raced yet this season
        (byConf[school.conference] = byConf[school.conference] || []).push({
          athleteId: a.id, name: a.fullName, school: school.name, schoolId: school.id,
          classYear: a.classYear, conference: school.conference, pace: bestPace
        });
      });
    });
    Object.values(byConf).forEach((list) => list.sort((x, y) => x.pace - y.pace));
    return byConf;
  }

  function addHonor(gameState, athleteId, honor) {
    const a = gameState.world.athletes[athleteId];
    if (!a) return;
    a.honors = a.honors || { allAmerican: 0, natChamp: 0, confChamp: 0, awards: [] };
    if (honor === 'allAmerican') a.honors.allAmerican += 1;
    else if (honor === 'natChamp') a.honors.natChamp += 1;
    else if (honor === 'confChamp') a.honors.confChamp += 1;
    else a.honors.awards.push(`${honor} (${gameState.year})`);
    // Permanent year-stamped badges (Part 10).
    if (honor === 'allAmerican' || honor === 'natChamp' || honor === 'confChamp') {
      window.XCD.engine.Legacy.athleteHonor(gameState, a, honor);
    }
  }

  /*
   * Runs at awards week, right after nationals. Every division's championship
   * hands out its own honors (Update 3) — runner/freshman/coach of the year,
   * All-Americans, academic All-Americans — so all three divisions build
   * decades of history independently. The player's division is mirrored to
   * the top-level M/W keys for the awards screen.
   */
  function processPostNationals(gameState, rng) {
    const season = gameState.season;
    if (!season) return;
    const natWeek = window.XCD.engine.Races.NATIONAL_WEEK;
    const natMeetIds = (season.byWeek[natWeek] || [])
      .filter((id) => { const m = season.meets[id]; return m && m.type === 'national' && m.results.M; });
    if (!natMeetIds.length) return;

    const playerDivision = (gameState.getPlayerSchool() && gameState.getPlayerSchool().division) || 'DI';
    const byDivision = {};
    natMeetIds.forEach((id) => {
      const natMeet = season.meets[id];
      const division = natMeet.division || 'DI';
      byDivision[division] = computeDivisionAwards(gameState, season, natMeet, division);
    });

    // Top-level M/W = the player's division (backward-compatible UI);
    // `divisions` holds every division's full award slate.
    const playerAwards = byDivision[playerDivision] || byDivision.DI || { M: {}, W: {} };
    gameState.history.awards = gameState.history.awards || {};
    gameState.history.awards[gameState.year] = Object.assign({}, playerAwards, { divisions: byDivision, stage: 'national' });

    // Original season-in-review write-up per division (News → Awards tab).
    try {
      if (window.XCD.engine.Predictions) window.XCD.engine.Predictions.awardsRecap(gameState, byDivision);
    } catch (e) { /* the recap is flavor and must never block awards */ }

    updatePlayerCareer(gameState);
    awardCoachUpgradePoints(gameState, rng);
    // Grade the season against its preseason podium predictions BEFORE the
    // hot-seat pass, so a program that was picked for the podium and fell
    // short carries that pressure into the firing evaluation.
    try {
      if (window.XCD.engine.Predictions) window.XCD.engine.Predictions.evaluate(gameState);
    } catch (e) { /* expectation grading must never block awards */ }
    coachFirings(gameState, rng);

    // Season ledgers (Update 12): seasons played, final top-25 finishes, and
    // NCAA-appearance streaks stamp every program and coach — then the GOAT
    // lists recalculate over the complete historical record, and the coach
    // registry sheds careers without historical weight (Phase 7).
    window.XCD.engine.Legacy.recordSeasonLedgers(gameState);
    window.XCD.engine.GOAT.recalculate(gameState);
    window.XCD.engine.Legacy.pruneCoachRegistry(gameState);
  }

  function computeDivisionAwards(gameState, season, natMeet, division) {
    const yearAwards = { M: {}, W: {}, division };
    const divRankings = (gender) => (gameState.rankings[gender] || []).filter(
      (r) => ((gameState.getSchool(r.schoolId) || {}).division || 'DI') === division);

    ['M', 'W'].forEach((gender) => {
      const res = natMeet.results[gender];
      if (!res) return;
      const label = gender === 'M' ? "men's" : "women's";
      const divLabel = window.XCD.data.divisionFor(division).label;

      const Legacy = window.XCD.engine.Legacy;

      // Runner of the Year: the national champion.
      const champ = res.finishers[0];
      if (champ) {
        yearAwards[gender].runnerOfYear = { name: champ.name, school: gameState.getSchool(champ.schoolId)?.name || '?', athleteId: champ.athleteId };
        addHonor(gameState, champ.athleteId, 'natChamp');
        addHonor(gameState, champ.athleteId, 'Runner of the Year');
        creditStaffHonor(gameState, champ.schoolId, 'indivNatChamp'); // Update 16
        if (division === ((gameState.getPlayerSchool() || gameState.focusSchool() || {}).division || 'DI')) {
          gameState.logNews(`🏅 ${champ.name} (${yearAwards[gender].runnerOfYear.school}) is the ${label} ${divLabel} ${window.XCD.data.awardLabel('runnerOfYear', 'Runner of the Year')}.`);
        }
      }

      // Freshman of the Year: top frosh at nationals, else the division's frosh poll leader.
      const frosh = res.finishers.find((f) => f.classYear === 'Freshman') ||
        ((gameState.rankings.freshmen[gender] || []).find((r) => ((gameState.getSchool(r.schoolId) || {}).division || 'DI') === division) || null);
      if (frosh) {
        const name = frosh.name;
        const schoolName = frosh.schoolId ? (gameState.getSchool(frosh.schoolId)?.name || '?') : frosh.school;
        yearAwards[gender].freshmanOfYear = { name, school: schoolName, athleteId: frosh.athleteId };
        if (frosh.athleteId) {
          addHonor(gameState, frosh.athleteId, 'Freshman of the Year');
          Legacy.recordAccolade(gameState.world.athletes[frosh.athleteId], { year: gameState.year, division, type: 'freshmanOfYear', label: 'Freshman of the Year' });
        }
      }

      // All-Americans: the division's count (DI: top 40 at nationals).
      const aaCount = window.XCD.data.divisionFor(division).championship.allAmericans;
      const allAmericans = res.finishers.slice(0, aaCount);
      yearAwards[gender].allAmericans = allAmericans.map((f) => ({
        place: f.place, name: f.name, school: gameState.getSchool(f.schoolId)?.name || '?', athleteId: f.athleteId
      }));
      allAmericans.forEach((f) => {
        addHonor(gameState, f.athleteId, 'allAmerican');
        Legacy.recordAccolade(gameState.world.athletes[f.athleteId], { year: gameState.year, division, type: 'allAmerican', label: 'First Team All-American' });
        window.XCD.engine.Legacy.program(gameState, f.schoolId).allAmericans += 1;
        const c = gameState.getCoach(gameState.getSchool(f.schoolId)?.coachId);
        if (c) c.careerRecord.allAmericans = (c.careerRecord.allAmericans || 0) + 1;
        creditStaffHonor(gameState, f.schoolId, 'allAmerican'); // Update 16: the whole staff shares
      });
      const mine = allAmericans.filter((f) => f.schoolId === gameState.playerSchoolId);
      if (mine.length) {
        gameState.logNews(`${mine.length} of your ${label} runners earn All-America honors: ${mine.map((f) => f.name).join(', ')}.`);
      }

      // Coach of the Year (Update 13, Phase 5): the award goes to a coach with
      // EITHER a dominant team OR one who drastically overperformed. A national
      // powerhouse that was elite all year earns it even without a big climb;
      // so does a coach who dragged a middling program up the poll. The winner
      // maximizes climb-from-preseason PLUS a dominance bonus for a genuinely
      // elite final standing.
      const pre = season.preseasonRanks && season.preseasonRanks[gender];
      if (pre) {
        const dominanceBonus = (rank) => rank === 1 ? 30 : rank <= 3 ? 18 : rank <= 8 ? 9 : rank <= 15 ? 4 : 0;
        let best = null;
        divRankings(gender).slice(0, 40).forEach((r) => {
          const preRank = pre[r.schoolId] || 200;
          const climb = preRank - r.rank;
          const coyScore = Math.max(0, climb) + dominanceBonus(r.rank);
          if (!best || coyScore > best.coyScore) best = { schoolId: r.schoolId, climb, finalRank: r.rank, coyScore };
        });
        if (best) {
          const school = gameState.getSchool(best.schoolId);
          const coach = gameState.getCoach(school.coachId);
          yearAwards[gender].coachOfYear = { name: coach ? coach.fullName : '?', school: school.name, coachId: coach ? coach.id : null };
          if (coach) {
            coach.careerRecord.natCOY = (coach.careerRecord.natCOY || 0) + 1;
            Legacy.recordCoachAccolade(coach, { year: gameState.year, division, type: 'natCOY', label: `${divLabel} Coach of the Year (${label})` });
            const prog = Legacy.program(gameState, best.schoolId);
            prog.natCoyAwards = (prog.natCoyAwards || 0) + 1;
          }
          if (coach && coach.isPlayer) {
            const coyLabel = window.XCD.data.awardLabel('coachOfYear', 'Coach of the Year');
            gameState.logNews(`🏅 YOU are the ${label} ${divLabel} ${coyLabel} (preseason #${(pre[best.schoolId] || '—')} → final #${best.finalRank})!`);
            gameState.career.awards.push(`${label} ${divLabel} ${coyLabel} (${gameState.year})`);
          }
        }
      }

      // --- Conference awards (Update 4, Part 6): every conference in this
      // division hands out a Runner of the Year, Freshman of the Year, and
      // Coach of the Year, all stamped into permanent history. ---
      yearAwards.conferences = yearAwards.conferences || {};
      const confIndiv = {};   // conf -> best individual row
      const confFrosh = {};   // conf -> best freshman row
      (gameState.rankings.individuals[gender] || [])
        .filter((r) => ((gameState.getSchool(r.schoolId) || {}).division || 'DI') === division)
        .forEach((r) => {
          const s = gameState.getSchool(r.schoolId);
          if (!s) return;
          if (!confIndiv[s.conference] || r.rank < confIndiv[s.conference].rank) confIndiv[s.conference] = r;
          if (r.classYear === 'Freshman' && (!confFrosh[s.conference] || r.rank < confFrosh[s.conference].rank)) confFrosh[s.conference] = r;
        });

      // Conference Coach of the Year (Update 13, Phase 5): same dual test as
      // the national award — the best combination of climb-from-preseason and
      // a dominant final standing wins each conference.
      const confCoach = {};
      if (pre) {
        const dominanceBonus = (rank) => rank === 1 ? 30 : rank <= 3 ? 18 : rank <= 8 ? 9 : rank <= 15 ? 4 : rank <= 30 ? 2 : 0;
        divRankings(gender).forEach((r) => {
          const s = gameState.getSchool(r.schoolId);
          if (!s) return;
          const climb = (pre[r.schoolId] || 200) - r.rank;
          const coyScore = Math.max(0, climb) + dominanceBonus(r.rank);
          const cur = confCoach[s.conference];
          if (!cur || coyScore > cur.coyScore) confCoach[s.conference] = { schoolId: r.schoolId, climb, coyScore };
        });
      }

      const allConfs = new Set([...Object.keys(confIndiv), ...Object.keys(confCoach)]);
      allConfs.forEach((conf) => {
        const bucket = (yearAwards.conferences[conf] = yearAwards.conferences[conf] || {});
        const g = (bucket[gender] = bucket[gender] || {});
        const roy = confIndiv[conf];
        if (roy) {
          g.runnerOfYear = { name: roy.name, school: roy.school, athleteId: roy.athleteId };
          Legacy.recordAccolade(gameState.world.athletes[roy.athleteId], { year: gameState.year, division, conference: conf, type: 'confRunnerOfYear', label: 'Runner of the Year' });
        }
        const foy = confFrosh[conf];
        if (foy) {
          g.freshmanOfYear = { name: foy.name, school: foy.school, athleteId: foy.athleteId };
          Legacy.recordAccolade(gameState.world.athletes[foy.athleteId], { year: gameState.year, division, conference: conf, type: 'confFreshmanOfYear', label: 'Freshman of the Year' });
        }
        const cc = confCoach[conf];
        if (cc) {
          const c = gameState.getCoach(gameState.getSchool(cc.schoolId)?.coachId);
          if (c) {
            c.careerRecord.confCOY = (c.careerRecord.confCOY || 0) + 1;
            Legacy.recordCoachAccolade(c, { year: gameState.year, division, conference: conf, type: 'confCOY', label: 'Coach of the Year' });
            const ccProg = Legacy.program(gameState, cc.schoolId);
            ccProg.confCoyAwards = (ccProg.confCoyAwards || 0) + 1;
            g.coachOfYear = { name: c.fullName, school: gameState.getSchool(cc.schoolId).name, coachId: c.id };
            if (c.isPlayer) gameState.career.awards.push(`${conf} Coach of the Year (${gameState.year})`);
          }
        }
        // NOTE: the full All-Conference TEAMS live in the 4-year confHonors
        // store (processPostConference) rather than the permanent awards
        // ledger — every year's team is large (every conference, full squad),
        // so keeping them forever would bloat the save. The News → Awards tab
        // reads All-Conference from confHonors; the permanent awards ledger
        // keeps only the marquee per-conference honors (RoY/FoY/CoY).
      });

      // Academic All-Americans: best students among the division's top
      // runners — the individual rankings (the team polls carry no athletes).
      const scholars = ((gameState.rankings.individuals || {})[gender] || [])
        .filter((r) => (r.division || 'DI') === division)
        .map((r) => ({ r, a: gameState.world.athletes[r.athleteId] }))
        .filter((x) => x.a && x.a.academics >= 80)
        .slice(0, 10);
      yearAwards[gender].academicAllAmericans = scholars.map((x) => ({ name: x.r.name, school: x.r.school, athleteId: x.r.athleteId }));
      scholars.forEach((x) => Legacy.recordAccolade(x.a, { year: gameState.year, division, type: 'academicAllAmerican', label: 'Academic All-American' }));
    });
    return yearAwards;
  }

  /*
   * Coach progression: career success earns upgrade points, spendable on
   * the four coach ratings (Recruiting / Training / Peaking / Culture).
   * AI coaches earn a smaller trickle and auto-spend on their archetype.
   */
  function awardCoachUpgradePoints(gameState, rng) {
    const season = gameState.season;
    const coach = gameState.getPlayerCoach();
    const natMeet = season.meets[season.nationalsMeetId];
    let pts = 0;
    const why = [];

    ['M', 'W'].forEach((gender) => {
      const label = gender === 'M' ? "men's" : "women's";

      // Conference title
      (season.byWeek[season.conferenceWeek] || []).forEach((meetId) => {
        const res = season.meets[meetId] && season.meets[meetId].results[gender];
        if (res && res.teamScores[0] && res.teamScores[0].schoolId === gameState.playerSchoolId) {
          pts += 1; why.push(`${label} conference title (+1)`);
        }
      });
      // Regional title
      (season.byWeek[season.regionalWeek] || []).forEach((meetId) => {
        const res = season.meets[meetId] && season.meets[meetId].results[gender];
        if (res && res.teamScores[0] && res.teamScores[0].schoolId === gameState.playerSchoolId) {
          pts += 1; why.push(`${label} regional title (+1)`);
        }
      });

      const res = natMeet && natMeet.results[gender];
      if (res) {
        // National title — a Division I crown is worth more (user request):
        // the toughest field in the sport, so it pays out an extra dynasty
        // point toward the coach's own ratings.
        if (res.teamScores[0] && res.teamScores[0].schoolId === gameState.playerSchoolId) {
          const titlePts = ((gameState.getPlayerSchool() || {}).division || 'DI') === 'DI' ? 4 : 3;
          pts += titlePts; why.push(`${label} NATIONAL TITLE (+${titlePts})`);
        }
        // Individual national champion
        if (res.finishers[0] && res.finishers[0].schoolId === gameState.playerSchoolId) {
          pts += 2; why.push(`${label} individual national champion (+2)`);
        }
        // All-Americans (top 40): 1 point per two
        const aas = res.finishers.slice(0, 40).filter((f) => f.schoolId === gameState.playerSchoolId).length;
        if (aas) { const p = Math.ceil(aas / 2); pts += p; why.push(`${aas} ${label} All-American${aas > 1 ? 's' : ''} (+${p})`); }
      }

      // Beat preseason expectations by 15+ poll spots
      const pre = season.preseasonRanks && season.preseasonRanks[gender];
      const finalRow = gameState.rankings[gender].find((r) => r.schoolId === gameState.playerSchoolId);
      if (pre && finalRow) {
        const preRank = pre[gameState.playerSchoolId] || 200;
        if (preRank - finalRow.rank >= 15) { pts += 1; why.push(`${label} squad beat preseason expectations (+1)`); }
      }
    });

    if (pts > 0 && coach) {
      const got = window.XCD.engine.Coaching.awardPoints(coach, pts);
      gameState.logNews(`📋 COACHING RÉSUMÉ: you earn ${got} dynasty point${got === 1 ? '' : 's'} — ${why.join(', ')} (×${window.XCD.engine.Coaching.PROGRESSION_RATE} progression). Spend them on ratings or facilities in My Program.`);
    }

    // CPU coaches run the same progression (Update 13): they bank upgrade
    // points from the same résumé lines the player earns — conference,
    // regional, and national titles, individual national champions,
    // All-Americans, beating preseason expectations, and top recruiting
    // classes (banked at signing day) — then spend every banked point.
    awardCpuCoachUpgradePoints(gameState, rng);
  }

  /*
   * Tally the season's résumé lines for every CPU-run program, bank them as
   * upgrade points on the coach, and auto-spend the balance (Update 13).
   * Point values mirror the player's ledger exactly; every division's own
   * championships count, using that division's All-America window.
   */
  function awardCpuCoachUpgradePoints(gameState, rng) {
    const season = gameState.season;
    const D = window.XCD.data;
    const pts = {}; // schoolId -> points earned this season
    const credit = (schoolId, p) => {
      if (!schoolId || schoolId === gameState.playerSchoolId) return;
      pts[schoolId] = (pts[schoolId] || 0) + p;
    };

    ['M', 'W'].forEach((gender) => {
      // Conference and regional titles: +1 each.
      [season.conferenceWeek, season.regionalWeek].forEach((week) => {
        (season.byWeek[week] || []).forEach((meetId) => {
          const res = season.meets[meetId] && season.meets[meetId].results[gender];
          if (res && res.teamScores[0]) credit(res.teamScores[0].schoolId, 1);
        });
      });
      // Every division's nationals: team title +3, individual champ +2,
      // 1 point per two All-Americans (division's own honor window).
      const natWeek = window.XCD.engine.Races.NATIONAL_WEEK;
      (season.byWeek[natWeek] || []).forEach((meetId) => {
        const meet = season.meets[meetId];
        if (!meet || meet.type !== 'national') return;
        const res = meet.results[gender];
        if (!res) return;
        // DI national title pays an extra ratings point (user request).
        if (res.teamScores[0]) credit(res.teamScores[0].schoolId, (meet.division || 'DI') === 'DI' ? 4 : 3);
        if (res.finishers[0]) credit(res.finishers[0].schoolId, 2);
        const window_ = ((D.divisionFor(meet.division || 'DI') || {}).championship || {}).allAmericans || 40;
        const aaBySchool = {};
        res.finishers.slice(0, window_).forEach((f) => {
          aaBySchool[f.schoolId] = (aaBySchool[f.schoolId] || 0) + 1;
        });
        Object.entries(aaBySchool).forEach(([sid, n]) => credit(sid, Math.ceil(n / 2)));
      });
      // Beating preseason expectations by 15+ poll spots: +1.
      const pre = season.preseasonRanks && season.preseasonRanks[gender];
      if (pre) {
        (gameState.rankings[gender] || []).forEach((row) => {
          const preRank = pre[row.schoolId] || 200;
          if (preRank - row.rank >= 15) credit(row.schoolId, 1);
        });
      }
    });

    Object.entries(pts).forEach(([sid, p]) => {
      const school = gameState.getSchool(sid);
      const c = school && gameState.getCoach(school.coachId);
      if (c && !c.isPlayer) window.XCD.engine.Coaching.awardPoints(c, p);
      // The staff shares in the season's success: CPU assistants bank a
      // half-share of the program's résumé points toward their own craft.
      const asst = school && school.assistantId && gameState.getCoach(school.assistantId);
      if (asst && !asst.isPlayer && asst.id !== (c && c.id)) {
        window.XCD.engine.Coaching.awardPoints(asst, Math.max(1, Math.round(p / 2)));
      }
    });

    // Spend: every CPU coach AND every CPU assistant puts their whole
    // balance to work now — no AI staff member ever sits on banked points —
    // at the same +1-per-point rate the player pays. Elite staffs therefore
    // get noticeably stronger season over season.
    Object.values(gameState.world.schools).forEach((school) => {
      const c = gameState.getCoach(school.coachId);
      if (c && !c.isPlayer) cpuSpendUpgradePoints(c, rng);
      const asst = school.assistantId && gameState.getCoach(school.assistantId);
      if (asst && !asst.isPlayer && asst.id !== (c && c.id)) cpuSpendUpgradePoints(asst, rng);
    });
  }

  /*
   * CPU point spending (assistant-aware). Head coaches lean into their
   * archetype's signature rating most of the time and shore up their
   * weakest rating otherwise. Assistants spend on their SPECIALTY — a
   * recruiting-focused assistant keeps sharpening Recruiting, a
   * training-focused one Training — while still patching genuine
   * weaknesses, so long-tenured elite assistants grow into their role.
   */
  function cpuSpendUpgradePoints(coach, rng) {
    const D = window.XCD.data;
    const arch = (D.COACH_ARCHETYPES || []).find((a) => a.key === coach.archetype);
    const keys = ['recruiting', 'training', 'peaking', 'culture'];
    const isAssistant = coach.role === 'Assistant';
    // An assistant's focus is whichever craft already defines them.
    const focus = isAssistant
      ? ((coach.recruiting || 0) >= (coach.training || 0) ? 'recruiting' : 'training')
      : (arch && arch.rating);
    while ((coach.upgradePoints || 0) > 0) {
      const open = keys.filter((k) => (coach[k] || 0) < 99);
      if (!open.length) break;
      const target = focus && open.includes(focus) && rng.bool(0.6)
        ? focus
        : open.sort((x, y) => (coach[x] || 0) - (coach[y] || 0))[0];
      coach[target] = Utils.clamp((coach[target] || 0) + 1, 20, 99);
      coach.upgradePoints -= 1;
    }
  }

  /* Player career ledger */
  function updatePlayerCareer(gameState) {
    const c = gameState.career;
    const season = gameState.season;
    c.seasons += 1;
    ['M', 'W'].forEach((gender) => {
      const natMeet = season.meets[season.nationalsMeetId];
      const res = natMeet && natMeet.results[gender];
      if (res) {
        const mine = res.teamScores.find((t) => t.schoolId === gameState.playerSchoolId);
        if (mine) {
          c.nationalsAppearances += 1;
          if (mine.place === 1) c.nationalTitles += 1;
          if (mine.place <= 4) c.podiums += 1;
          if (!c.bestFinish || mine.place < c.bestFinish) c.bestFinish = mine.place;
        }
      }
      (season.byWeek[season.conferenceWeek] || []).forEach((meetId) => {
        const meet = season.meets[meetId];
        const cres = meet && meet.results[gender];
        if (cres && cres.teamScores[0] && cres.teamScores[0].schoolId === gameState.playerSchoolId) {
          c.conferenceTitles += 1;
        }
      });
    });
  }

  /*
   * AI coach hot seats: underperform your prestige for too long and you're
   * out. Fired coaches hit the free-agent pool (they may resurface at
   * another program); the chair stays open until the offseason carousel
   * fills it — schools only hire on genuine vacancies (Part 11).
   */
  // The bottom 35% of a division is "struggling" for hot-seat purposes
  // (shared with the season expectations in Coaching).
  const STRUGGLE_LINE = 0.65;
  // The most a single season can cool a seat (realism pass).
  const MAX_SEASON_COOLING = 30;
  // CPU coaches' firing thresholds live in Settings (CPU_HOT_SEAT_LIMIT,
  // CPU_PODIUM_LIMIT) beside the player's difficulty-scaled ones. Read at run
  // time: settings.js loads after this file.
  function cpuLimits() {
    const S = window.XCD.engine.Settings;
    return { seat: (S && S.CPU_HOT_SEAT_LIMIT) || 2, podium: (S && S.CPU_PODIUM_LIMIT) || 3 };
  }

  function coachFirings(gameState, rng) {
    const rankIndex = { M: {}, W: {} };
    ['M', 'W'].forEach((g) => gameState.rankings[g].forEach((r) => { rankIndex[g][r.schoolId] = r.rank; }));
    const Coaching = window.XCD.engine.Coaching;
    const divSize = (d) => Coaching.divisionSize(gameState, d);
    let fired = 0;
    const { seat: CPU_HOT_SEAT_LIMIT, podium: CPU_PODIUM_LIMIT } = cpuLimits();

    Object.values(gameState.world.schools).forEach((school) => {
      const coach = gameState.getCoach(school.coachId);
      if (!coach) return;

      // Expectation (user request): set fresh every preseason from last
      // season's finish, the preseason poll, roster talent, and prestige
      // (Coaching.expectedFinish), measured against the school's own
      // division field and scaled by the division's pressure. The floor
      // still holds: no athletic director accepts life in the bottom 35%.
      const total = divSize(school.division);
      const pressure = window.XCD.data.divisionFor(school).expectations || 1;
      const expectedPct = Coaching.expectedFinish(gameState, school).pct;
      // Program Expectations (spec Part 2): schools recognize success in
      // EITHER program. The better squad carries most of the evaluation, so
      // a nationally competitive men's OR women's team keeps the seat cool;
      // real pressure only builds when both consistently underperform.
      const mPct = (rankIndex.M[school.id] || total) / total;
      const wPct = (rankIndex.W[school.id] || total) / total;
      const actualPct = Math.min(mPct, wPct) * 0.7 + Math.max(mPct, wPct) * 0.3;
      const underperformance = (actualPct - expectedPct) * pressure; // positive = worse than expected

      // Difficulty: Hot Seat patience softens (or sharpens) how fast the
      // player's seat heats up, and how many hot seasons the AD tolerates.
      const Settings = window.XCD.engine.Settings;
      const patience = coach.isPlayer && Settings ? Settings.mult(gameState, 'hotSeatPatience') : 1;
      const limit = coach.isPlayer && Settings ? Settings.hotSeatLimit(gameState) : CPU_HOT_SEAT_LIMIT;
      const podiumLimit = coach.isPlayer && Settings ? Settings.podiumLimit(gameState) : CPU_PODIUM_LIMIT;
      // Big programs live with a more volatile seat: prestige and a power-
      // conference profile amplify every swing — a bad year heats the chair
      // faster, a good one cools it faster (~1.0x at a 60-prestige program,
      // up to ~1.7x at a blue blood).
      const big = Utils.clamp((school.prestige - 60) / 40, 0, 1);
      // Struggling programs (user request) live with a volatile seat too: the
      // deeper into the bottom 35% a program finishes, the faster the chair
      // heats. CPU athletic directors are also more impulsive than the
      // player's, with a little year-to-year unpredictability.
      const struggle = Utils.clamp((actualPct - STRUGGLE_LINE) / (1 - STRUGGLE_LINE), 0, 1);
      let volatility = 1 + big * 0.55 + ((school.division || 'DI') === 'DI' && window.XCD.data.effectiveTier(school) === 1 ? 0.15 : 0) +
        struggle * 0.6;
      // Same rules for everyone (realism pass): the player's seat heats at the
      // CPU's 1.2x pace too, minus the CPU's random swing so the player's
      // warnings stay predictable. (The player draws no rng here, so every
      // CPU program's roll is unchanged.)
      if (!coach.isPlayer) volatility *= 1.2 * (0.85 + rng.next() * 0.3);
      else volatility *= 1.2;

      // Trajectory: a program climbing the standings buys its coach time; the
      // seat remembers last season's finish (per school, so a new job starts
      // clean).
      const track = coach.seatTrack && coach.seatTrack.schoolId === school.id ? coach.seatTrack : null;
      const improvement = track ? track.pct - actualPct : 0; // + = climbed
      coach.seatTrack = { schoolId: school.id, pct: Math.round(actualPct * 1000) / 1000 };
      // New hires get two seasons of grace before pressure bites in full.
      const honeymoon = (coach.yearsAtSchool || 0) <= 1;

      let heat = underperformance * 55 * volatility;
      if (heat > 0 && honeymoon) heat *= 0.5;
      // Stagnation (user request): a long tenure spent in the cellar without
      // progress wears out its welcome — every extra year in the bottom 35%
      // adds pressure, so a bottom program never keeps a coach for decades.
      if (struggle > 0 && !honeymoon && improvement < 0.05 && (coach.yearsAtSchool || 0) >= 5) {
        heat += Math.min(20, ((coach.yearsAtSchool || 0) - 4) * 3) * (0.4 + struggle * 0.6);
      }
      // Every swing of the season nets out in ONE step, so a great year's
      // cooling can offset pressure from elsewhere (the podium pick below)
      // instead of being clamped away first.
      let delta = Math.round(heat > 0 ? heat / patience : heat);
      // A real climb up the standings cools the chair.
      if (improvement >= 0.08) delta -= Math.round(improvement * 70);
      // Successful seasons reduce Hot Seat pressure GRADUALLY (spec Part 2);
      // a single decent year eases the seat but does not erase years of
      // failure outright.
      if (underperformance < -0.08) delta -= 18;
      // A top-15% squad in either gender actively cools the chair. A truly
      // elite squad (top 5%) always earns the full credit — a national
      // contender in EITHER program keeps the seat cool — but a merely good
      // one no longer covers for a collapse: with the other squad buried in
      // the bottom 35%, the credit shrinks.
      const bestPct = Math.min(mPct, wPct);
      if (bestPct <= 0.15) {
        const otherBuried = Math.max(mPct, wPct) > STRUGGLE_LINE;
        delta -= (bestPct <= 0.05 || !otherBuried) ? 25 : 10;
      }
      // Cooling cap (realism pass): one good season eases the seat but can't
      // wipe out years of pressure in one step. (A genuine Top-25
      // breakthrough, below, is the one exception.)
      if (delta < -MAX_SEASON_COOLING) delta = -MAX_SEASON_COOLING;

      // Failed podium expectations (Predictions): a program the pundits picked
      // for the podium that fell short heats the seat sharply — and the more
      // years it happens in a row, the hotter it gets. Consumed here.
      // Protection (user request): at a program still building its name
      // (below 75 prestige) the pundits' pick is not the AD's expectation —
      // a season that met or beat what the program's standing asks for
      // waives the podium heat and doesn't count toward the miss streak.
      // An established power (75+) still answers for a missed pick.
      const beatExpectations = underperformance <= 0;
      // A season that beats expectations never leaves the seat hotter.
      if (beatExpectations) delta = Math.min(0, delta);
      const podiumPressure = coach._podiumPressure || 0;
      coach._podiumPressure = 0;
      if (podiumPressure && beatExpectations && school.prestige < 75) {
        coach.podiumMissStreak = 0;
      } else if (podiumPressure) {
        delta += Math.round(podiumPressure * volatility / patience);
      }
      coach.hotSeat = Utils.clamp(coach.hotSeat + delta, 0, 100);

      // Breakthrough protection (user request): putting a squad into the
      // division's final Top 25 when the program's standing expected far
      // less is the job done — the seat goes cool, whatever came before.
      const bestRank = Math.min(rankIndex.M[school.id] || total, rankIndex.W[school.id] || total);
      if (beatExpectations && bestRank <= 25 && bestRank < expectedPct * total) {
        coach.hotSeat = Math.min(coach.hotSeat, 20);
      }

      // Hot Seat counter (Update 13; reworked in the realism pass): once a
      // coach is genuinely on the Hot Seat, a clock starts — `limit` Hot Seat
      // seasons and the coach is fired. A Warm Seat season PAUSES the clock
      // (still short of expectations — the AD hasn't forgotten), and only a
      // Stable season resets it, so one decent year in the middle of a slide
      // does not by itself save the job.
      const seatKey = window.XCD.data.seatStatus(coach.hotSeat).key;
      const onHotSeat = seatKey === 'hot';
      coach.hotSeatYears = onHotSeat ? (coach.hotSeatYears || 0) + 1
        : seatKey === 'warm' ? (coach.hotSeatYears || 0) : 0;
      // The season's job security goes in the coach's permanent ledger
      // (Version 15.16): Coach Profile → History shows it beside each season.
      coach.seatLog = coach.seatLog || {};
      coach.seatLog[gameState.year] = Math.round(coach.hotSeat);

      // Repeated failure to meet the podium expectations the program was
      // handed is itself a firing offense (user request): three straight
      // seasons picked for the podium and falling short ends a tenure, for the
      // player and the CPU alike, independent of the general hot-seat clock.
      const podiumFired = (coach.podiumMissStreak || 0) >= podiumLimit;

      // The player CAN now be let go (user request). Their dynasty doesn't end
      // — a rebuilding program gives them a fresh start next offseason — but a
      // sustained failure to meet expectations costs them the job, with clear,
      // escalating warnings so they always know exactly where they stand.
      if (coach.isPlayer) {
        // Résumé track record (realism pass): the last three graded seasons —
        // actual finish vs. the target, as division fractions — which hiring
        // schools read (Careers.candidacy). Head coaching seasons only.
        coach.resumeLog = (coach.resumeLog || []).filter((e) => e.y !== gameState.year)
          .concat({ y: gameState.year, s: school.id,
            a: Math.round(actualPct * 1000) / 1000, t: Math.round(expectedPct * 1000) / 1000 })
          .slice(-3);
        if (coach.hotSeatYears >= limit || podiumFired) {
          gameState.career.pendingFiring = { fromId: school.id, year: gameState.year };
          coach.hotSeatYears = 0;
          coach.podiumMissStreak = 0;
          gameState.logNews(`🔥 FIRED: ${school.name} has let you go after too many seasons short of expectations. Your career continues — a program will give you a fresh start next offseason. (Land your own job from the carousel before the season turns to choose where you go.)`);
          if (window.XCD.engine.Events) window.XCD.engine.Events.emit(gameState, 'career:fired', { schoolId: school.id });
        } else if (onHotSeat) {
          const yrsLeft = Math.max(0, limit - coach.hotSeatYears);
          if (window.XCD.engine.Events) window.XCD.engine.Events.emit(gameState, 'career:hotSeat', { year: coach.hotSeatYears, of: limit });
          gameState.logNews(`🔥 HOT SEAT (Year ${coach.hotSeatYears} of ${limit}): ${school.name} expected more. ${yrsLeft} more season${yrsLeft === 1 ? '' : 's'} on the Hot Seat and the job is gone.`);
        } else if (coach.hotSeat >= 34 && coach.hotSeatYears > 0) {
          gameState.logNews(`🟠 Warm seat, clock paused: ${school.name} is still short of expectations. You stand at Year ${coach.hotSeatYears} of ${limit} — one more season on the Hot Seat and the job is gone.`);
        } else if (coach.hotSeat >= 34) {
          gameState.logNews(`🟠 Warm seat: results are trailing expectations at ${school.name}. Boosters are restless.`);
        }
        return;
      }

      // AI coaches: the same clock as the player (CPU_HOT_SEAT_LIMIT Hot Seat
      // seasons) — or CPU_PODIUM_LIMIT straight missed podium picks — is an
      // automatic dismissal.
      // (The 40-firing cap only paces the news feed — a coach who has hit the
      // mark is always let go.)
      if (coach.hotSeatYears >= limit || podiumFired) {
        fired++;
        gameState.history.firings = (gameState.history.firings || 0) + 1;
        const why = (podiumFired && coach.hotSeatYears < limit)
          ? 'after another season short of the podium it was picked to reach'
          : struggle > 0 ? 'after another season near the bottom of the standings'
            : 'after too many seasons on the Hot Seat';
        window.XCD.engine.Legacy.closeStint(gameState, coach, school, gameState.year, 'fired');
        coach.schoolId = null;   // into the free-agent pool
        coach.hotSeat = 0;
        coach.hotSeatYears = 0;
        coach.podiumMissStreak = 0;
        coach.poolYears = 0;
        coach.reputation = Utils.clamp((coach.reputation || 25) - 6, 1, 99); // firings sting
        school.coachId = null;   // the chair sits open until the carousel
        school.coachChangedYear = gameState.year;
        if (fired <= 40) gameState.logNews(`FIRED: ${school.name} lets ${coach.fullName} go ${why}. The search for a successor begins.`);
      }
    });
    // The final poll becomes part of next season's expectations.
    Coaching.recordSeasonFinishes(gameState);
  }

  /*
   * Post-conference honors preview (user request): as soon as the conference
   * championships are run — well before nationals — the News → Awards tab can
   * show that season's conference honors. This computes a DISPLAY-ONLY snapshot
   * (All-Conference teams plus each conference's Runner/Freshman of the Year)
   * from the post-conference individual standings. It records NO permanent
   * accolades or career-record changes — those remain the sole responsibility
   * of the authoritative post-nationals pass, so nothing is ever double-counted.
   * The full award slate (national honors + All-Americans, with permanent
   * history) replaces this preview once nationals are complete.
   */
  function processPostConference(gameState) {
    if (!gameState.season || !gameState.rankings) return;
    const D = window.XCD.data;
    const byDivision = {};
    const divisions = new Set(Object.values(gameState.world.schools).map((s) => s.division || 'DI'));
    divisions.forEach((division) => {
      const allConfCount = ((D.divisionFor(division) || {}).championship || {}).allConference || 7;
      const confs = {};
      ['M', 'W'].forEach((gender) => {
        const byConf = conferenceBoard(gameState, division, gender);
        Object.entries(byConf).forEach(([conf, list]) => {
          const bucket = (confs[conf] = confs[conf] || {});
          const roy = list[0];
          const foy = list.find((r) => r.classYear === 'Freshman');
          bucket[gender] = {
            runnerOfYear: roy ? { name: roy.name, school: roy.school, athleteId: roy.athleteId } : null,
            freshmanOfYear: foy ? { name: foy.name, school: foy.school, athleteId: foy.athleteId } : null,
            allConference: list.slice(0, allConfCount).map((r) => ({ name: r.name, school: r.school, athleteId: r.athleteId, classYear: r.classYear }))
          };
        });
      });
      byDivision[division] = { conferences: confs };
    });
    gameState.history.confHonors = gameState.history.confHonors || {};
    gameState.history.confHonors[gameState.year] = { year: gameState.year, divisions: byDivision };
    const yrs = Object.keys(gameState.history.confHonors).map(Number).sort((a, b) => a - b);
    while (yrs.length > 4) delete gameState.history.confHonors[yrs.shift()];
  }

  /* Hall of Fame: evaluated as athletes graduate. */
  function considerHallOfFame(gameState, athlete) {
    const h = athlete.honors || { allAmerican: 0, natChamp: 0, confChamp: 0, awards: [] };
    const score = athlete.careerStats.wins * 3 + athlete.careerStats.top5 +
      h.allAmerican * 8 + h.natChamp * 20 + h.confChamp * 4 +
      (athlete.generational ? 10 : 0); // legends get remembered
    // High bar: roughly multi-time All-Americans / champions only (~2-4 per class).
    if (score < 70) return false;
    const school = gameState.getSchool(athlete.schoolId);
    const GOAT = window.XCD.engine.GOAT;
    gameState.history.hallOfFame = gameState.history.hallOfFame || [];
    gameState.history.hallOfFame.push({
      athleteId: athlete.id,
      name: athlete.fullName,
      gender: athlete.gender,
      portrait: athlete.generational ? '⭐' : '🏛',
      appearance: athlete.appearance && athlete.appearance.skin !== undefined ? Object.assign({}, athlete.appearance, { gender: athlete.gender }) : undefined,
      school: school ? school.name : '?',
      schoolId: athlete.schoolId,
      inducted: gameState.year,
      // Years competed: first overall-history season through graduation.
      yearsCompeted: (athlete.overallHistory && athlete.overallHistory.length)
        ? `${athlete.overallHistory[0].year}–${gameState.year}`
        : `${gameState.year}`,
      badges: window.XCD.engine.Legacy.badgesFor(athlete),
      accolades: (athlete.accolades || []).slice(),
      stats: {
        races: athlete.careerStats.races,
        wins: athlete.careerStats.wins,
        top5: athlete.careerStats.top5,
        allAmerican: h.allAmerican,
        natChamp: h.natChamp,
        prs: athlete.careerStats.personalBests
      },
      score: Math.round(score),
      // The GOAT-formula legacy score, for cross-era comparisons.
      legacyScore: GOAT ? GOAT.athleteScore({
        accolades: athlete.accolades || [],
        stats: athlete.careerStats,
        seasons: (athlete.overallHistory || []).length || 4
      }) : Math.round(score)
    });
    if (athlete.schoolId === gameState.playerSchoolId) {
      gameState.logNews(`🏛 ${athlete.fullName} graduates as a legend and enters the Hall of Fame.`);
    }
    return true;
  }

  /*
   * Nike Cross Nationals (NXN) — Update 5, Part 9. The high-school national
   * championship, contested the same week as NCAA Nationals over the current
   * recruiting class. Top prep athletes earn NXN Champion and NXN
   * All-American honors that live on their profile forever — carried into
   * college when they enroll, so recruiting has richer stories.
   */
  function runNXN(gameState, rng) {
    const recruits = Object.values(gameState.world.recruits || {});
    if (!recruits.length || !gameState.season) return;
    const Legacy = window.XCD.engine.Legacy;
    const year = gameState.year;
    const AA_PER_GENDER = 15; // champion + All-Americans
    const result = { M: [], W: [], year };

    ['M', 'W'].forEach((gender) => {
      // Domestic high-schoolers contest NXN.
      const field = recruits.filter((r) => r.gender === gender && r.source === 'HS');
      if (field.length < 10) return;
      // A race score: ability plus genuine race-day variance so upsets happen
      // and it isn't simply the highest-rated recruit every time.
      let scored = field.map((r) => ({
        r,
        score: (r.currentOverall * 0.6 + r.potential * 0.4) + rng.gaussian(0, 6) +
               ((r.mentalToughness || 60) - 60) * 0.05
      })).sort((a, b) => b.score - a.score);
      // Athlete Career: when the senior season was raced, NXN is the real
      // race (js/engine/highschool.js) and its finish order stands.
      const HS = window.XCD.engine.HighSchool;
      const real = HS && gameState.isAthlete && gameState.isAthlete() ? HS.nxnOrder(gameState, gender) : null;
      if (real && real.length >= 10) scored = real.map((x) => ({ r: x.r, score: 0, place: x.place }));
      else {
        // The player's runner races only if they qualified.
        const AR = window.XCD.engine.AthleteRecruiting;
        if (AR && gameState.isAthlete && gameState.isAthlete()) scored = AR.onNXN(gameState, gender, scored, rng);
      }

      const top = scored.slice(0, 30);
      top.forEach((entry, i) => {
        result[gender].push({ recruitId: entry.r.id, name: entry.r.fullName, place: entry.place || i + 1, state: entry.r.hometownState });
        // The finish lives on the athlete forever (Section 16): part of the
        // permanent high-school history that follows them through college.
        entry.r.nxn = entry.r.nxn || {};
        entry.r.nxn.finish = entry.place || i + 1;
        entry.r.nxn.year = year;
      });

      top.map((entry, i) => Object.assign(entry, { place: entry.place || i + 1 })).filter((entry) => entry.place <= AA_PER_GENDER).forEach((entry) => {
        const rec = entry.r;
        const isChamp = entry.place === 1;
        const key = isChamp ? 'nxnChampion' : 'nxnAllAmerican';
        Legacy.athleteHonor(gameState, rec, key);
        Legacy.recordAccolade(rec, {
          year, division: null, conference: null,
          type: key, label: isChamp ? 'NXN Champion' : 'NXN All-American'
        });
        rec.nxn = rec.nxn || {};
        if (isChamp) rec.nxn.champion = year;
        else rec.nxn.allAmerican = year;
      });

      const champ = top[0].r;
      gameState.logNews(`👟 NIKE CROSS NATIONALS: ${champ.fullName} (${champ.hometownState === 'INT' ? champ.country : champ.hometownState}) wins the ${gender === 'M' ? "boys'" : "girls'"} NXN title — an instant recruiting prize.`);
      // Call out any NXN standouts the player is already recruiting.
      top.slice(0, AA_PER_GENDER).forEach((entry) => {
        const st = entry.r.interests && entry.r.interests[gameState.playerSchoolId];
        if (st && (st.offered || st.interest > 40) && entry.r.id !== champ.id) {
          gameState.logNews(`👟 NXN All-American ${entry.r.fullName} — on your recruiting board — turns heads at Nike Cross Nationals.`);
        }
      });
    });

    gameState.season.nxn = result;
  }

  window.XCD.engine.Awards = { processPostNationals, processPostConference, considerHallOfFame, addHonor, runNXN, coachFirings, cpuSpendUpgradePoints };
})();
