/*
 * PortalEngine — Phase 5: the transfer portal.
 *
 * (Update 20 removed redshirts entirely: every athlete gets five straight
 * years of eligibility, so there is no longer any redshirt mechanic here.)
 *
 * Portal: after nationals, unhappy athletes enter the portal with real
 * reasons (playing time, coach change, homesickness, prestige, facilities,
 * academics, NIL, morale). AI programs with roster needs make offers;
 * athletes choose by fit. Transfers move at the year rollover.
 */
(function () {
  const Utils = window.XCD.core.Utils;
  const D = window.XCD.data;

  const CAL = window.XCD.data.CALENDAR;
  const ENTRY_WEEK = CAL.NATIONAL_WEEK + 1;   // the week after nationals
  const DECISION_WEEK = CAL.WEEKS_PER_YEAR - 1; // portal closes before rollover
  // Summer window (Update 11): the portal reopens across Summer Training
  // (weeks 1-3) EXCLUSIVELY for DII/DIII programs, stocked with Division I
  // roster cuts — a realistic second recruiting window.
  const SUMMER_FINAL_WEEK = CAL.SUMMER_WEEKS;
  // The player can spread transfer points across a wider board (Update 15) —
  // the points budget, not this cap, is the real constraint.
  const PLAYER_OFFER_LIMIT = 8;

  // Transfer Portal Nerf (Update 13, Phase 4): desire-driven portal entries
  // are throttled to ~75% of their former rate — the portal was providing too
  // much talent. (The Zero Morale Rule and DI summer roster cuts are separate
  // and unaffected.)
  const PORTAL_ENTRY_SCALE = 0.75;

  // Season-scoped transfer reasons (Update 24): "never races" and "not
  // developing" judge THIS season, so they only count once it has had time
  // to happen — the first half of the regular season. Before that a fresh
  // season starts with a clean slate.
  const SEASON_JUDGED_WEEK = CAL.REGULAR_SEASON_START + 4;

  /* ================================================================ *
   * The Transfer Points system (Update 15) — a Campus-Dynasty-style,
   * skill-based portal.
   *
   * Every window the player gets a TRANSFER POINTS budget determined by
   * program prestige and the coach's recruiting craft (a high-caliber
   * program with an elite recruiter earns ~300; winning a national title
   * raises next window's budget, a genuinely poor season lowers it). Each
   * portal athlete carries a LOCK COST — the points that make the commit a
   * 100% certainty. Put your whole budget on one star or slide points
   * across several targets: your commit percentage is exactly
   * allocated / lockCost, and every rival school's live percentage shows
   * on the athlete's pursuit profile. Transfers also carry visible
   * PREFERENCES (racing time, contender, close to home, academics, NIL,
   * development, culture) — each preference your program matches lowers
   * that athlete's lock cost, so the right fits come cheaper. Top-level
   * transfers draw ~5-school bidding wars; a max-level program that
   * matches an athlete's preferences locks even a star for roughly a
   * third of its budget, while a mid-major must empty the tank to beat
   * the field for the same name.
   * ================================================================ */
  const TP = {
    BASE: 65,           // everyone can work the phones a little
    PRESTIGE: 1.75,     // the brand does the heavy lifting
    RECRUITING: 0.9,    // the coach's recruiting rating buys real points
    PORTAL_CRAFT: 0.3,  // transfer-recruiting specialists add a touch
    TITLE_BONUS: 50,    // champions recruit from the podium
    POOR_SEASON: -40,   // a bad year quiets the pitch
    MIN: 90, MAX: 400
  };

  function transferQuality(a) {
    return a.currentOverall * 0.7 + a.potential * 0.3;
  }

  /*
   * The window's transfer-points budget for the player's program.
   * Returns { budget, base, titleBonus, seasonAdj } so the UI can explain
   * exactly where the number came from.
   */
  function playerTransferBudget(gameState, summer) {
    const school = gameState.getPlayerSchool();
    const coach = gameState.getPlayerCoach();
    if (!school || !coach) return { budget: 0, base: 0, titleBonus: 0, seasonAdj: 0 };
    const base = TP.BASE + (school.prestige || 50) * TP.PRESTIGE +
      (coach.recruiting || 50) * TP.RECRUITING +
      ((coach.transferRecruiting || 55) - 55) * TP.PORTAL_CRAFT;

    // The season that just ended: the fall window opens after this year's
    // nationals; the summer window follows last calendar year's season.
    const seasonYear = summer ? gameState.year - 1 : gameState.year;
    const slate = (gameState.history.nationalChampions || {})[seasonYear] || {};
    const wonTitle = Object.values(slate).some((c) => c && c.teamId === school.id);
    let titleBonus = 0;
    let seasonAdj = 0;
    if (wonTitle) {
      titleBonus = TP.TITLE_BONUS;
    } else if (gameState.rankings) {
      // A poor season: the final poll far below where the prestige says the
      // program should sit (same expectation curve the prestige engine uses).
      const rk = gameState.rankings;
      const div = school.division || 'DI';
      const divSize = (rk.divisionSizes && rk.divisionSizes[div]) || rk.M.length || 300;
      let best = divSize;
      ['M', 'W'].forEach((g) => {
        const row = (rk[g] || []).find((r) => r.schoolId === school.id);
        if (row) best = Math.min(best, row.rank);
      });
      const expected = Math.round((1 - (school.prestige || 50) / 100) * divSize * 0.92) + 4;
      if (best > expected + Math.max(25, divSize * 0.1)) seasonAdj = TP.POOR_SEASON;
    }
    return {
      budget: Utils.clamp(Math.round(base + titleBonus + seasonAdj), TP.MIN, TP.MAX),
      base: Math.round(base),
      titleBonus,
      seasonAdj
    };
  }

  // The player's per-window points ledger, created when a window opens and
  // rebuilt lazily for saves that predate the system.
  function ensurePlayerPoints(gameState) {
    const portal = gameState.portal;
    if (!portal) return null;
    if (!portal.player) {
      const b = playerTransferBudget(gameState, !!portal.summer);
      portal.player = { budget: b.budget, base: b.base, titleBonus: b.titleBonus, seasonAdj: b.seasonAdj, allocations: {} };
    }
    return portal.player;
  }

  /*
   * A new coach or a new program starts the transfer window fresh (Update
   * 24). Transfer points belong to the coach and program that earned them,
   * so when the player retires into a successor, takes another job, or is
   * let go mid-window, every open pursuit made for the old program is
   * withdrawn, the new program's own leftover staff pursuits are dropped (the
   * new coach hasn't put a point on them), and the budget is rebuilt for the
   * new coach and school the next time it's read.
   */
  function resetPlayerPortal(gameState, oldSchoolId, newSchoolId) {
    const portal = gameState.portal;
    if (!portal) return;
    const pursued = new Set(Object.keys((portal.player && portal.player.allocations) || {}));
    (portal.entries || []).forEach((e) => {
      if (e.destination || !Array.isArray(e.offers)) return;
      e.offers = e.offers.filter((sid) =>
        !(sid === oldSchoolId && pursued.has(e.athleteId)) && sid !== newSchoolId);
      if (e.cpuPoints) delete e.cpuPoints[newSchoolId];
    });
    portal.player = null;
  }

  function transferPointsSpent(gameState) {
    const p = gameState.portal && gameState.portal.player;
    if (!p) return 0;
    return Object.values(p.allocations || {}).reduce((s, v) => s + (v || 0), 0);
  }

  function transferPointsLeft(gameState) {
    const p = ensurePlayerPoints(gameState);
    if (!p) return 0;
    return Math.max(0, p.budget - transferPointsSpent(gameState));
  }

  /*
   * What this transfer is looking for in a program (Update 15). Up to three
   * visible preferences derived from who they are and why they left; each
   * one a program matches lowers the lock cost (and raises a CPU suitor's
   * pull), so genuine fits close cheaper — for everyone.
   */
  /*
   * Did this program's squad (of the transfer's gender) finish in the top 10
   * of its division's final poll in the most recently completed season? The
   * final poll is stamped at awards week, so look at this year first and fall
   * back to last year while the current season is still unfinished.
   */
  function lastSeasonTop10(gameState, schoolId, gender) {
    const Legacy = window.XCD.engine.Legacy;
    if (!Legacy || !Legacy.finalRanksFor) return false;
    const fr = Legacy.finalRanksFor(gameState, schoolId, gameState.year) ||
      Legacy.finalRanksFor(gameState, schoolId, gameState.year - 1);
    const rank = fr && fr[gender === 'W' ? 'W' : 'M'];
    return !!rank && rank <= 10;
  }

  function transferPreferences(gameState, athlete, entry) {
    const RE = window.XCD.engine.Recruiting;
    const R = window.XCD.data.PORTAL_REASONS;
    const reason = entry ? entry.reason : '';
    const from = entry && gameState.getSchool(entry.fromSchoolId);
    const prefs = [];

    if (reason === R.racing || reason === R.rosterCut || reason === R.walkOnCut) {
      prefs.push({
        key: 'racing', icon: '🏁', label: 'Wants to race right away',
        match: (s) => {
          const top = gameState.getRoster(s.id, athlete.gender)
            .map((x) => x.currentOverall).sort((x, y) => y - x);
          return athlete.currentOverall >= (top[4] ?? 40);
        }
      });
    }
    if (reason === R.contender || reason === R.moveUp || athlete.currentOverall >= 72) {
      prefs.push({
        key: 'contender', icon: '🏆', label: 'Wants a national contender',
        // A top-10 finish in the season just completed makes a program a
        // contender regardless of prestige; otherwise prestige decides.
        match: (s) => s.prestige >= 72 || lastSeasonTop10(gameState, s.id, athlete.gender)
      });
    }
    if (reason === R.homesick || (athlete.hometownState !== 'INT' && from &&
        RE.distanceMiles(athlete.hometownState, from.state) > 900)) {
      prefs.push({
        key: 'home', icon: '🏠', label: 'Wants to be closer to home',
        match: (s) => athlete.hometownState !== 'INT' && RE.distanceMiles(athlete.hometownState, s.state) < 400
      });
    }
    if (reason === R.academics || athlete.academics > 78) {
      prefs.push({ key: 'academics', icon: '🎓', label: 'Values strong academics', match: (s) => s.academics >= 70 });
    }
    if (reason === R.stagnant || (athlete.potential - athlete.currentOverall) > 10) {
      prefs.push({
        key: 'development', icon: '📈', label: 'Wants a staff that develops runners',
        match: (s) => {
          const c = gameState.getCoach(s.coachId);
          return !!c && (c.training >= 62 || (s.facilities && s.facilities.trainingCenter >= 68));
        }
      });
    }
    if (reason === R.nil || athlete.personality === 'Individualist') {
      prefs.push({
        key: 'nil', icon: '💵', label: 'Wants real NIL money',
        match: (s) => {
          const d = window.XCD.data.divisionFor(s);
          return !!d.nil && s.budget.nil >= 25000;
        }
      });
    }
    if (reason === 'Facilities' || reason === R.trainingFit || reason === R.overtraining) {
      prefs.push({ key: 'facilities', icon: '🏟', label: 'Wants elite facilities & sports science', match: (s) => s.facilitiesOverall >= 68 });
    }
    if (reason === R.culture || reason === R.relationship || reason === R.teamChem || reason === R.miserable) {
      prefs.push({
        key: 'culture', icon: '🤝', label: 'Wants a healthy locker room',
        match: (s) => {
          const c = gameState.getCoach(s.coachId);
          return (s.teamMorale ?? 65) >= 68 || (!!c && c.culture >= 62);
        }
      });
    }
    // Everyone cares about something: round out thin lists.
    if (prefs.length < 2) {
      prefs.push({ key: 'winning', icon: '📊', label: 'Wants a program on the rise', match: (s) => (s.prestigeMomentum || 0) > 0.4 || s.prestige >= 62 });
    }
    return prefs.slice(0, 3);
  }

  function prefMatchCount(gameState, athlete, entry, school) {
    return transferPreferences(gameState, athlete, entry).filter((p) => {
      try { return !!p.match(school); } catch (e) { return false; }
    }).length;
  }

  // Each matched preference is worth 7% more effective recruiting pull.
  function prefMultiplier(gameState, athlete, entry, school) {
    return 1 + 0.07 * prefMatchCount(gameState, athlete, entry, school);
  }

  /*
   * The points that make this commit a certainty for `school`. Cost rises
   * steeply with talent, climbs further when the athlete is a reach above
   * the program's level, and falls when the program matches the athlete's
   * preferences. Calibration: a max-level program matching an elite
   * transfer's preferences locks them for ~1/3 of a ~300-point budget; a
   * mid-major must spend nearly everything for the same star.
   */
  function pointsToLock(gameState, athlete, school, entry) {
    school = school || gameState.getPlayerSchool();
    const quality = transferQuality(athlete);
    let cost = 20 + (quality * quality) / 82;
    const levelMark = 30 + (school.prestige || 50) * 0.55;
    const reach = quality - levelMark;
    if (reach > 6) cost *= Math.min(2.2, 1 + (reach - 6) * 0.045);
    cost /= prefMultiplier(gameState, athlete, entry, school);
    return Math.max(35, Math.round(cost));
  }

  /*
   * A CPU suitor's effective points in the race for this athlete — the same
   * currency the player spends, derived from the pursuing program's level,
   * its staff's recruiting craft, and how well it matches the athlete's
   * preferences. Assigned once when the offer lands so the market is stable
   * week to week.
   */
  function cpuTransferPoints(gameState, school, athlete, entry, rng) {
    const coach = gameState.getCoach(school.coachId);
    const base = (30 + (school.prestige || 50) * 0.55) * 0.85 +
      ((coach && coach.recruiting) || 55) * 0.30 +
      ((coach && coach.transferRecruiting) || 55) * 0.25;
    const noise = 0.85 + (rng ? rng.next() : Math.random()) * 0.3;
    return Math.max(20, Math.round(base * prefMultiplier(gameState, athlete, entry, school) * noise));
  }

  /*
   * The live win percentages for every school pursuing a portal athlete.
   * The player's chance is exactly allocatedPoints / lockCost (capped at
   * 100%); rival schools split the remaining probability by their own
   * effective points. Anything left over when the field is thin is the
   * chance the athlete withdraws and stays put.
   * Returns { probs: {schoolId: 0..1}, pPlayer, lock, alloc, stay }.
   */
  function winProbabilities(gameState, entry) {
    const a = gameState.getAthlete(entry.athleteId);
    const playerId = gameState.playerSchoolId;
    const out = { probs: {}, pPlayer: 0, lock: 0, alloc: 0, stay: 0 };
    if (!a) return out;

    const playerIn = entry.offers.includes(playerId);
    if (playerIn) {
      const p = ensurePlayerPoints(gameState);
      out.alloc = (p && p.allocations[a.id]) || 0;
      out.lock = pointsToLock(gameState, a, gameState.getPlayerSchool(), entry);
      out.pPlayer = Math.min(1, out.alloc / out.lock);
      out.probs[playerId] = out.pPlayer;
    }

    const cpuIds = entry.offers.filter((sid) => sid !== playerId && gameState.getSchool(sid));
    entry.cpuPoints = entry.cpuPoints || {};
    const weights = cpuIds.map((sid) => {
      if (entry.cpuPoints[sid] === undefined) {
        entry.cpuPoints[sid] = cpuTransferPoints(gameState, gameState.getSchool(sid), a, entry, null);
      }
      return entry.cpuPoints[sid];
    });
    const wsum = weights.reduce((s, w) => s + w, 0);
    const remaining = 1 - out.pPlayer;
    if (wsum > 0) {
      cpuIds.forEach((sid, i) => { out.probs[sid] = remaining * (weights[i] / wsum); });
    } else {
      // Nobody else is pursuing: whatever the player hasn't earned is the
      // chance the athlete simply withdraws and stays.
      out.stay = playerIn ? remaining : 1;
    }
    return out;
  }

  /*
   * Slide transfer points onto (or off) a portal athlete. `points <= 0`
   * withdraws the pursuit and refunds everything. Returns { ok, message }.
   */
  function setTransferPoints(gameState, athleteId, points) {
    const portal = gameState.portal;
    if (!portal || !portal.open) return { ok: false, message: 'The portal is closed.' };
    if (portal.summer && ((gameState.getPlayerSchool() || {}).division || 'DI') === 'DI') {
      return { ok: false, message: 'The summer window is exclusive to Division II and III programs.' };
    }
    const entry = portal.entries.find((e) => e.athleteId === athleteId);
    if (!entry) return { ok: false, message: 'Not in the portal.' };
    if (entry.destination) return { ok: false, message: 'Already committed elsewhere.' };
    if (entry.fromSchoolId === gameState.playerSchoolId) return { ok: false, message: "That's your own player." };
    if (portal.summer && points > 0) {
      const mine = gameState.getPlayerSchool();
      const athlete = gameState.getAthlete(athleteId);
      if (mine && athlete && !hasRoom(mine, athlete)) {
        return { ok: false, message: `Your ${athlete.gender === 'M' ? "men's" : "women's"} squad is at the ${rosterLimit(mine)}-athlete roster limit.` };
      }
    }

    const p = ensurePlayerPoints(gameState);
    const a = gameState.getAthlete(athleteId);
    const name = a ? a.fullName : 'transfer';
    const current = p.allocations[athleteId] || 0;

    if (!points || points <= 0) {
      if (!current && !entry.offers.includes(gameState.playerSchoolId)) {
        return { ok: false, message: 'You are not pursuing this athlete.' };
      }
      delete p.allocations[athleteId];
      entry.offers = entry.offers.filter((id) => id !== gameState.playerSchoolId);
      return { ok: true, message: `Pursuit withdrawn — ${current} points refunded.` };
    }

    const pursuing = Object.keys(p.allocations).filter((id) => {
      const e = portal.entries.find((x) => x.athleteId === id);
      return e && !e.destination && (p.allocations[id] || 0) > 0;
    }).length;
    if (!current && pursuing >= PLAYER_OFFER_LIMIT) {
      return { ok: false, message: `You can only pursue ${PLAYER_OFFER_LIMIT} portal athletes at once.` };
    }

    const lock = pointsToLock(gameState, a, gameState.getPlayerSchool(), entry);
    const available = p.budget - (transferPointsSpent(gameState) - current);
    const pts = Math.min(Math.round(points), lock, available);
    if (pts <= 0) return { ok: false, message: 'No transfer points left — withdraw from another pursuit first.' };
    p.allocations[athleteId] = pts;
    if (!entry.offers.includes(gameState.playerSchoolId)) entry.offers.push(gameState.playerSchoolId);
    const pct = Math.round(Math.min(1, pts / lock) * 100);
    const terms = window.XCD.data.offerTerms(gameState.getPlayerSchool());
    return {
      ok: true,
      message: pct >= 100
        ? `${name} is LOCKED IN — 100% committed to your program!`
        : `${pts} points on ${name} — ${pct}% commit chance. ${terms.made.replace(/!$/, '')}.`
    };
  }

  // Rank a portal entry's suitors by the athlete's real appeal (CPU-only
  // races — entries the player is pursuing resolve through winProbabilities).
  function rankedOffers(gameState, entry, a, fromSchool) {
    return entry.offers
      .map((sid) => ({ sid, appeal: portalAppeal(gameState, gameState.getSchool(sid), a, fromSchool) }))
      .sort((x, y) => y.appeal - x.appeal);
  }

  // The athlete's final pick among CPU finalists: appeal, steeply weighted.
  function chooseSuitor(gameState, ranked, rng, pow) {
    return rng.weightedChoice(ranked.slice(0, 3), (o) => Math.pow(Math.max(o.appeal, 1), pow));
  }

  /* ================================================================ *
   * Portal: entries
   * ================================================================ */
  /*
   * Smart entry model (Part 4): every departure has a concrete, legible
   * cause. Returns the accumulated unhappiness and the loudest reason.
   */
  /*
   * New to the program (Transfer Risk overhaul): an athlete in their first
   * season on campus — a signee, a walk-on, or a transfer — chose this
   * program months ago and is settling in, not looking for the exit. Their
   * transfer risk reads Very Low and they never enter that season's portal.
   * Signees and transfers carry the grace year; freshmen from before the
   * stamp (and walk-ons) are caught by the five-year clock.
   */
  function newToProgram(gameState, a) {
    return a.transferGraceYear === gameState.year || (a.yearsOnCampus || 1) <= 1;
  }

  // The player's roster attrition slider (1 when the settings module is absent).
  function playerTransferMult(gameState) {
    const S = window.XCD.engine.Settings;
    return S ? S.mult(gameState, 'transferPressure') : 1;
  }

  function unhappiness(gameState, a, school) {
    const RE = window.XCD.engine.Recruiting;
    const TE = window.XCD.engine.Training;
    const R = window.XCD.data.PORTAL_REASONS;
    let u = 0;
    const reasons = []; // { w, label } — what pushes toward the door
    const anchors = []; //  labels — what keeps this athlete home
    // Difficulty (Update 23): on the player's roster every push toward the
    // door — buried on the depth chart, a lost injury season, a frayed bond —
    // hits harder at higher difficulty, so stacking talent gets harder to
    // hold together. Only the reasons are amplified: anchors are untouched,
    // and an athlete with nothing pushing them out stays exactly as settled.
    const push = school.id === gameState.playerSchoolId ? playerTransferMult(gameState) : 1;
    const add = (w, label) => { w *= push; u += w; reasons.push({ w, label }); };

    const coach = gameState.getCoach(school.coachId);

    // Racing opportunities: good runners who never toe the line leave —
    // and elite ones who rarely race become MORE likely to go each year.
    // On the player's roster the depth chart is the coach's own Top 7: a
    // runner the coach races is never "buried", whatever their overall.
    const seasonJudged = gameState.week >= SEASON_JUDGED_WEEK;
    const Races = window.XCD.engine.Races;
    // Two kinds of "buried": a runner the coach benches ahead of weaker
    // teammates feels it straight away, but ordinary depth (8th-14th on
    // the depth chart) only frustrates once the season has shown they
    // won't get their shot — not on day one of the season.
    let buried = false, benched = false;
    if (!a.injury && a.currentOverall > 45) {
      if (school.id === gameState.playerSchoolId && Races && Races.playerLineup) {
        const lu = Races.playerLineup(gameState, a.gender);
        const ids = lu.ids;
        if (!ids.includes(a.id)) {
          buried = true;
          // Benched: the coach hand-picked lower-rated runners over them. A
          // runner who lost the spot on the season board earned the result.
          benched = lu.mode === 'custom' && ids.some((id) => { const t = gameState.getAthlete(id); return t && t.currentOverall < a.currentOverall; });
        }
      } else {
        const roster = gameState.getRoster(school.id, a.gender).sort((x, y) => y.currentOverall - x.currentOverall);
        buried = roster.findIndex((x) => x.id === a.id) + 1 > 7;
      }
    }
    // A runner who sat out hurt didn't lose their shot to the coach.
    const sidelined = !!a.injury || (a.seasonInjuryWeeks || 0) >= 3;
    if (seasonJudged && !sidelined && (a.seasonRaces || 0) === 0 && a.currentOverall > 50) {
      add(a.currentOverall > 70 ? 30 : 18, R.racing);
    } else if (benched) {
      add(20, R.racing);
    } else if (buried && seasonJudged) {
      add(14, R.racing);
    }

    // Coach left this year — loyalty walks out the door with them.
    if (school.coachChangedYear === gameState.year) add(18, R.coachLeft);

    // Team culture: chemistry + the coach's culture/relationship craft.
    const chem = (school.chemistry && school.chemistry[a.gender]) ?? 55;
    if (chem < 42) add(14, R.culture);
    if (coach) {
      u -= (coach.culture - 50) * 0.20 + ((coach.relationships || 55) - 50) * 0.12;
      if (coach.culture >= 68) anchors.push('Strong program culture');
    } else add(8, R.culture);

    // Team morale (Update 3): a fractured locker room drives athletes out;
    // a confident one keeps them home. High morale = lower transfer risk.
    const teamMorale = school.teamMorale ?? 65;
    if (teamMorale < 42) add(13, R.culture);
    else {
      u -= (teamMorale - 60) * 0.16;
      if (teamMorale >= 78) anchors.push('Confident, winning locker room');
    }

    // Low coach relationship: unhappy AND unheard.
    if (a.morale < 50 && coach && (coach.relationships || 55) < 45) add(10, R.relationship);

    // Relationship attributes (Update 5, Part 7): loyalty is two-sided and
    // athlete-specific. A frayed bond with the coach OR a disconnect from
    // teammates each pushes toward the door — but a strong bond in either
    // direction is a genuine anchor, so a runner may stay for a coach they
    // love despite weak team chemistry, or for close friends despite a cold
    // relationship with the staff. No two exits weigh the same.
    const coachRel = a.coachRelationship ?? 60;
    const teamRel = a.teamRelationship ?? 60;
    if (coachRel < 35) add(coachRel < 22 ? 20 : 12, R.relationship);
    if (teamRel < 35) add(teamRel < 22 ? 16 : 10, R.teamChem);
    // Strong bonds keep runners home even when other things go wrong.
    if (coachRel >= 72) { u -= (coachRel - 70) * 0.5; anchors.push('Excellent coach relationship'); }
    if (teamRel >= 72) { u -= (teamRel - 70) * 0.4; anchors.push('Strong team chemistry'); }

    // Homesickness
    const dist = a.hometownState === 'INT' ? 0 : RE.distanceMiles(a.hometownState, school.state);
    // It's sharpest early in a career and fades as campus becomes home.
    if (dist > 900) {
      const settled = (a.yearsOnCampus || 1) <= 2 ? 1 : (a.yearsOnCampus === 3 ? 0.6 : 0.35);
      add((a.personality === 'Anxious' ? 16 : 11) * settled, R.homesick);
    }

    // Academics
    if (a.academics > 80 && school.academics < 50) add(9, R.academics);

    // Championship aspirations: stars stuck outside the national picture —
    // while a genuine contender is one of the strongest anchors there is.
    if (a.currentOverall > school.prestige + 18) add(20, R.contender);
    else if (school.prestige >= 72) { u -= 5; anchors.push('Championship contender'); }

    // Development & progression (Section 14): an athlete with real headroom
    // who isn't improving starts looking for a staff that will develop them;
    // visible growth is a genuine anchor.
    // Headroom is measured to the ceiling open this year (Development Rework),
    // so a Late Bloomer resting at their curve's lock isn't "stagnating".
    const seasonGrowth = a.seasonDev || 0;
    const openRoom = (a._devOpen ?? a.potential) - a.currentOverall;
    if (seasonJudged && seasonGrowth <= 0 && openRoom > 8 &&
        !['Freshman'].includes(a.classYear)) {
      // An explained stall (Progression Realism) — a long injury, a first
      // year at the school or under a new coach, fitness still banked from a
      // setback — frustrates far less than standing still for no reason.
      const explained = (a.seasonInjuryWeeks || 0) >= 4 || a.injuryDeficit ||
        a.transferGraceYear === gameState.year || a.newCoachYear === gameState.year;
      add(explained ? 5 : 12, R.stagnant);
    } else if (seasonGrowth >= 3) { u -= 6; anchors.push('Consistent development'); }

    // A season lost to the training room breeds frustration — doubly so for
    // athletes whose careers already carry major injuries.
    if ((a.seasonInjuryWeeks || 0) >= 6) add(9, R.injuries);

    // Lower-division stars drawing higher-division interest (Update 5,
    // Section 1). Exceptionally decorated DII/DIII athletes — national
    // champions, multi-time All-Americans, dominant conference champions —
    // occasionally get the itch to test themselves a level up. Kept UNCOMMON
    // (a modest nudge, not a guarantee) so many elite lower-division athletes
    // stay loyal, and their coach/team bonds (below) can anchor them home.
    if ((school.division === 'DII' || school.division === 'DIII') && a.eligibilityRemaining >= 2) {
      const hy = a.honorYears || {};
      const champ = (hy.natChamp || []).length;
      const aa = (hy.allAmerican || []).length;
      const conf = (hy.confChamp || []).length;
      let decorated = 0;
      if (champ) decorated = 2;
      else if (aa >= 2) decorated = 1.5;
      else if (aa >= 1) decorated = 1;
      else if (conf && a.currentOverall > school.prestige + 10) decorated = 0.7;
      if (decorated) add(decorated * 6, R.moveUp);
    }

    // Training fit (Part 6 interplay): fragile bodies on crushing volume,
    // or speed merchants ground down by a mileage-heavy program.
    // Judged on the volume the runner has actually been carrying (the
    // player sets each runner's miles; the CPU follows its own plan), not
    // on the staff's preferred number.
    const teamMiles = a.chronicMileage ||
      (TE.aiMileage ? TE.aiMileage(gameState, coach, a.gender) : 70);
    const safe = TE.safeMileage ? TE.safeMileage(a) : 100;
    if (teamMiles > safe + 10) add(12, R.trainingFit);
    else if (a.speed > a.stamina + 18 && coach && coach.hasTendency && coach.hasTendency('mileage-heavy')) {
      add(9, R.style);
    }

    // Overtraining / undertraining: chronic states, not one bad week.
    // Fitness resets low every summer, so undertraining is only judged once
    // the season has had time to build it; overtraining needs weeks of load.
    if (a.fatigue > 75 && (a.highLoadWeeks || 0) >= 3) add(10, R.overtraining);
    else if (seasonJudged && a.fitness < 38 && a.fatigue < 30 && a.workEthic > 60) add(8, R.undertraining);

    // NIL money talks (only where the division allows it).
    const division = window.XCD.data.divisionFor(school);
    if (division.nil && school.budget.nil < 15000 && (a.personality === 'Individualist' || a.currentOverall >= 75)) {
      add(8, R.nil);
    }

    // Facilities & misery
    if (school.facilitiesOverall < 40) add(7, 'Facilities');
    if (a.morale < 40) add(24, 'Unhappy');
    else if (a.morale < 55) add(10, 'Unhappy');

    reasons.sort((x, y) => y.w - x.w);
    // Merge duplicate labels (culture can trigger twice) for clean display.
    const seen = new Set();
    const topReasons = reasons.filter((r) => !seen.has(r.label) && seen.add(r.label))
      .map((r) => r.label);
    return {
      u,
      reason: reasons.length ? reasons[0].label : R.fresh,
      reasons: topReasons,
      anchors: [...new Set(anchors)]
    };
  }

  /*
   * Transfer Risk Indicator (spec Part 2, Section 14): the athlete's
   * internal Transfer Desire mapped to a visible five-step level, with the
   * concrete reasons (or anchors keeping them home) ready to reveal on the
   * profile. The CPU's portal entries run on this exact same scale.
   */
  function transferRisk(gameState, athlete) {
    const school = athlete.schoolId && gameState.getSchool(athlete.schoolId);
    if (!school || athlete.isRecruit) return null;
    // A just-arrived athlete — transfer (Update 11), signee, or walk-on — is
    // committed to the program they chose: no transfer risk during their
    // first season on campus. Whatever drove a transfer out of their old
    // school does not follow them in.
    if (newToProgram(gameState, athlete)) {
      const transfer = athlete.transferGraceYear === gameState.year && (athlete.yearsOnCampus || 1) > 1 &&
        athlete.classYear !== 'Freshman';
      return {
        score: 0,
        level: window.XCD.data.transferRiskLevel(0),
        reasons: [],
        anchors: [transfer ? 'Just transferred in — settling into the new program'
          : 'First season on campus — committed to the program they chose'],
        graduating: athlete.eligibilityRemaining < 2
      };
    }
    const { u, reasons, anchors } = unhappiness(gameState, athlete, school);
    const R = window.XCD.data.PORTAL_REASONS;
    let score = u;
    let zeroMorale = false;
    // The Zero Morale Rule: a completely unhappy athlete is almost certain
    // to leave unless an exceptionally strong bond holds them.
    if (athlete.morale <= 2 &&
        (athlete.coachRelationship ?? 60) < 85 && (athlete.teamRelationship ?? 60) < 85) {
      score = Math.max(score, 70);
      zeroMorale = true;
    }
    const level = window.XCD.data.transferRiskLevel(score);
    const shown = zeroMorale ? [R.miserable, ...reasons] : reasons;
    return {
      score: Math.round(score),
      level,
      // High risk reveals what's driving it; low risk reveals what anchors them.
      reasons: shown.slice(0, 4),
      anchors: anchors.slice(0, 4),
      graduating: athlete.eligibilityRemaining < 2 // seniors don't enter the portal
    };
  }

  function openPortal(gameState, rng) {
    const entries = [];
    Object.values(gameState.world.schools).forEach((school) => {
      ['rosterM', 'rosterW'].forEach((key) => {
        school[key].forEach((id) => {
          const a = gameState.world.athletes[id];
          if (!a || a.eligibilityRemaining < 2) return;
          // Athlete Career: the player's runner enters the portal only by
          // the player's own choice.
          if (a.isPlayerAthlete) return;
          // A first-season athlete stays put — they just got here.
          if (newToProgram(gameState, a)) return;
          const { u, reason } = unhappiness(gameState, a, school);
          // Transfer Portal Nerf (Update 13, Phase 4): the portal was providing
          // too much talent. Entry probability is scaled to ~75% of its former
          // rate, so meaningfully fewer runners churn each cycle and rosters
          // are built more through recruiting and development than the portal.
          // At higher difficulty the player's most unhappy athletes can also
          // clear the usual ceiling (only reachable through amplified reasons).
          const cap = school.id === gameState.playerSchoolId
            ? Math.min(0.75, 0.5 * Math.max(1, playerTransferMult(gameState))) : 0.5;
          let p = Utils.clamp((u - 14) / 130, 0, cap) * PORTAL_ENTRY_SCALE;
          // The Zero Morale Rule (Section 14): athletes at rock bottom almost
          // always leave. The only rare exceptions are exceptionally strong
          // bonds (and seniors, who never enter — they finish out the career).
          if (a.morale <= 2 &&
              (a.coachRelationship ?? 60) < 85 && (a.teamRelationship ?? 60) < 85) {
            p = 0.92;
          }
          if (rng.bool(p)) {
            entries.push({
              athleteId: a.id,
              fromSchoolId: school.id,
              reason,
              offers: [],
              destination: null,
              decidedWeek: null
            });
          }
        });
      });
    });

    gameState.portal = { year: gameState.year, entries, open: true };
    const mineIn = entries.filter((e) => e.fromSchoolId === gameState.playerSchoolId);
    if (window.XCD.engine.Events) {
      window.XCD.engine.Events.emit(gameState, 'portal:opened', {
        count: entries.length,
        mine: mineIn.map((e) => (gameState.world.athletes[e.athleteId] || {}).fullName).filter(Boolean).slice(0, 6),
        mineCount: mineIn.length
      });
    }
    // The player's transfer-points budget for this window (Update 15).
    const pp = ensurePlayerPoints(gameState);
    if (pp && pp.titleBonus) {
      gameState.logNews(`:trophy-national: Recruiting from the podium: the national title boosts your transfer points budget to ${pp.budget}.`);
    } else if (pp && pp.seasonAdj) {
      gameState.logNews(`📉 A down season quiets the pitch: your transfer points budget falls to ${pp.budget} this window.`);
    }

    const stars = entries
      .map((e) => gameState.getAthlete(e.athleteId))
      .filter((a) => a && a.currentOverall >= 70).length;
    gameState.logNews(`The transfer portal opens: ${entries.length} runners enter (${stars} rated 70+ overall).`);
    entries.forEach((e) => {
      const a = gameState.getAthlete(e.athleteId);
      if (a && (e.fromSchoolId === gameState.playerSchoolId || a.currentOverall >= 74)) {
        gameState.logNews(`PORTAL: ${a.fullName} (${gameState.getSchool(e.fromSchoolId)?.name}) enters the portal — reason: ${e.reason.toLowerCase()}.`);
      }
    });
  }

  /* ================================================================ *
   * Portal: offers & decisions
   * ================================================================ */
  /*
   * Destination model (Part 4): transfers weigh the coach's national
   * reputation, prestige, the genuine likelihood of racing, recent
   * success, facilities, academics, distance from home, conference
   * level, NIL, and whether the training philosophy fits their body.
   * Division is no barrier — a buried DI runner will drop down for
   * racing opportunities, and a DIII star will chase DI competition.
   */
  function portalAppeal(gameState, school, a, fromSchool) {
    const RE = window.XCD.engine.Recruiting;
    const TE = window.XCD.engine.Training;
    const coach = gameState.getCoach(school.coachId);
    const roster = gameState.getRoster(school.id, a.gender).map((x) => x.currentOverall).sort((x, y) => y - x);
    const fifth = roster[4] ?? 40;
    const playingTime = a.currentOverall >= fifth ? 90 : a.currentOverall >= (roster[6] ?? 35) ? 65 : 30;
    const dist = a.hometownState === 'INT' ? 900 : RE.distanceMiles(a.hometownState, school.state);

    // Recent success: poll standing reads as "they're going somewhere."
    let recentSuccess = 50;
    if (gameState.rankings) {
      const row = gameState.rankings[a.gender].find((r) => r.schoolId === school.id);
      if (row) recentSuccess = Utils.clamp(100 - row.rank * 1.1, 20, 100);
    }

    // Coach reputation (Part 1) + recruiting craft pull hard (Update X):
    // the transfer should land with the best recruiter and/or the best
    // program pursuing them, so the coach's Recruiting rating and portal
    // craft carry real weight in the decision.
    const rep = coach ? (coach.reputation || 25) : 25;
    const craft = coach
      ? ((coach.recruiting || 55) * 0.55 + (coach.transferRecruiting || 55) * 0.45)
      : 45;

    // Training philosophy fit: durable grinders want volume programs;
    // fragile or speed-based runners want to be handled with care.
    let trainingFit = 60;
    if (coach && coach.hasTendency) {
      const safe = TE.safeMileage ? TE.safeMileage(a) : 100;
      if (coach.hasTendency('mileage-heavy')) trainingFit = safe >= 105 ? 85 : safe <= 85 ? 25 : 55;
      else if (coach.hasTendency('low-mileage')) trainingFit = a.speed > a.stamina ? 85 : 50;
    }

    const division = window.XCD.data.divisionFor(school);
    const nilScore = division.nil ? Utils.clamp(school.budget.nil / 1200, 5, 100) : 5;
    const academicsFit = a.academics > 75 ? school.academics : 50;

    // Championship opportunity (Update 3): a genuine shot at contending —
    // making nationals and finishing high — pulls transfers across divisions
    // in both directions (a buried DI runner drops to DII/DIII to race and
    // win; a DIII star climbs to chase DI titles).
    let champOpp = recentSuccess * 0.5;
    if (gameState.season && gameState.season.championships) {
      const champ = gameState.season.championships[school.division || 'DI'];
      const inField = champ && champ.fieldIds &&
        ((champ.fieldIds[a.gender] || []).includes(school.id));
      if (inField) champOpp += 30; // this program goes to nationals
    }
    if (playingTime >= 90 && school.prestige >= 55) champOpp += 15; // star who'd score right away

    // DIII athletes weigh academics/campus fit far more (division identity).
    const academicWeight = division.academicEmphasis >= 1.4 ? 0.10 : 0.05;

    return Utils.clamp(
      school.prestige * 0.20 +
      playingTime * 0.19 +
      rep * 0.11 +
      craft * 0.09 +
      champOpp * 0.10 +
      Utils.clamp(100 - dist / 18, 0, 100) * 0.08 +
      school.facilitiesOverall * 0.06 +
      trainingFit * 0.05 +
      academicsFit * academicWeight +
      nilScore * 0.03 +
      (window.XCD.data.effectiveTier(school) === 1 ? 5 : 0) +
      (school.prestige > (fromSchool ? fromSchool.prestige : 50) ? 4 : 0) +
      // Coaching stability (Update 11): a staff that just turned over is a
      // gamble no transfer needs to take.
      (school.coachChangedYear === gameState.year ? -4 : 0),
      0, 100);
  }

  /*
   * The transfer market, rebuilt (Update X, Part 1). Schools don't pursue
   * transfers randomly — every CPU staff evaluates each portal athlete
   * against its own situation: program prestige, current roster holes,
   * graduation losses, event needs, available roster space, recruiting
   * budget, competitive timeline (contender vs rebuild), and the staff's
   * recruiting philosophy. Interest scales with talent: All-American
   * caliber transfers draw a genuine national bidding war of ~10 programs,
   * mid-level transfers a handful of fits, and overlooked runners still
   * hear from the smaller programs where they'd matter.
   */
  function buildPortalMarket(gameState, summer) {
    const portal = gameState.portal;
    const rankIndex = {};
    if (gameState.rankings) {
      ['M', 'W'].forEach((g) => gameState.rankings[g].forEach((r) => {
        rankIndex[r.schoolId] = Math.min(rankIndex[r.schoolId] || 999, r.rank);
      }));
    }
    const profiles = [];
    Object.values(gameState.world.schools).forEach((school) => {
      if (school.id === gameState.playerSchoolId) return; // the player pursues manually
      // The summer window is EXCLUSIVE to Division II and III (Update 11):
      // the programs a Division I cut can actually continue a career at.
      if (summer && (school.division || 'DI') === 'DI') return;
      const coach = gameState.getCoach(school.coachId);
      const per = {};
      ['M', 'W'].forEach((gender) => {
        const roster = gameState.getRoster(school.id, gender);
        const overalls = roster.map((a) => a.currentOverall).sort((x, y) => y - x);
        const fifth = overalls[4] ?? 40;
        const leaving = roster.filter((a) =>
          a.eligibilityRemaining <= 1 || a.classYear === 'Graduate');
        const eventNeeds = {};
        leaving.forEach((a) => {
          eventNeeds[a.preferredDistance] = (eventNeeds[a.preferredDistance] || 0) + 1;
        });
        per[gender] = {
          returning: roster.length - leaving.length,
          leaving: leaving.length,
          // Departing scorers (Update 16): losing front-runners is a louder
          // need than losing depth — those programs attack the portal for
          // ready replacements rather than leaning on freshmen.
          leavingTop: leaving.filter((a) => a.currentOverall >= fifth).length,
          eventNeeds,
          fifth,
          // Quality shortage: a roster propped up by walk-ons is a roster
          // shortage in disguise — those programs hit the summer market first.
          walkOns: roster.filter((a) => a.isWalkOn).length,
          pending: 0 // transfers already committed here this cycle
        };
      });
      // AI aggression (Update 16): programs coming off a disappointing season,
      // and those that just changed staff, work the portal hardest.
      const divSize = (gameState.rankings && gameState.rankings.divisionSizes &&
        gameState.rankings.divisionSizes[school.division || 'DI']) ||
        (gameState.rankings ? gameState.rankings.M.length : 300);
      const bestRank = rankIndex[school.id] || 999;
      const expected = Math.round((1 - (school.prestige || 50) / 100) * divSize * 0.92) + 4;
      let aggression = 0;
      if (bestRank < 999 && bestRank > expected + Math.max(20, divSize * 0.1)) aggression += 10; // down year
      if (school.coachChangedYear === gameState.year) aggression += 8;                            // new staff
      profiles.push({
        school, coach,
        bestRank,
        aggression,
        hunter: coach && (coach.archetype === 'Recruiter' ||
          (coach.hasTendency && coach.hasTendency('transfer-expert')) ||
          (coach.transferRecruiting || 55) >= 75),
        // The coach's identity, read once per market instead of once per
        // transfer it scores (pursuitScore runs ~700 times per entry).
        devCoach: !!(coach && (coach.archetype === 'Developer' || coach.training >= 70 ||
          (coach.hasTendency && coach.hasTendency('development-specialist')))),
        mileageCoach: !!(coach && coach.hasTendency && coach.hasTendency('mileage-heavy')),
        kickCoach: !!(coach && (coach.racePhilosophy === 'aggressive' || coach.racePhilosophy === 'sit-and-kick' ||
          (coach.hasTendency && coach.hasTendency('aggressive')))),
        per
      });
    });
    const byId = {};
    profiles.forEach((p) => { byId[p.school.id] = p; });
    (portal.entries || []).forEach((e) => {
      if (!e.destination) return;
      const a = gameState.getAthlete(e.athleteId);
      const p = a && byId[e.destination];
      if (p) p.per[a.gender].pending += 1;
    });
    return profiles;
  }

  // How many programs should end up chasing this athlete across the window.
  // Update 16 — the portal is a true offseason battle: the CPU fully works
  // the market, so nearly every impact athlete is contested and the elite
  // names become national recruiting wars. Level-matching still holds
  // (pursuitScore below): the top programs chase the top names, smaller
  // programs work the middle and bottom of the market.
  //   Elite / All-American caliber : 10-15 suitors (a national storyline)
  //   Good, proven scorers         : 5-10
  //   Average contributors         : 2-6
  //   Lower-rated depth / walk-ons : 0-3
  function suitorTarget(quality, rng) {
    if (quality >= 72) return 10 + rng.int(0, 5); // elite: a 10-15 school war
    if (quality >= 66) return 7 + rng.int(0, 3);  // star: 7-10
    if (quality >= 60) return 5 + rng.int(0, 3);  // proven scorer: 5-8
    if (quality >= 54) return 3 + rng.int(0, 3);  // solid contributor: 3-6
    if (quality >= 48) return 2 + rng.int(0, 2);  // depth piece: 2-4
    return rng.int(0, 3);                          // marginal / walk-on: 0-3
  }

  function pursuitScore(prof, a, quality, rng, summer) {
    const school = prof.school;
    const need = prof.per[a.gender];
    // Roster space is a hard gate: programs at their mark (returners +
    // already-committed transfers) sit the market out for that gender.
    // DII/DIII aim for 18, well under their 24 limit. In the summer window
    // the seniors are still on the roster (the season hasn't started) and a
    // summer transfer joins the roster the moment they commit, so the whole
    // current squad counts and nothing is double-counted as pending.
    const div = school.division || 'DI';
    const mark = div === 'DI' ? DI_ROSTER_LIMIT : Math.min(LOWER_DIV_TARGET, rosterLimit(school));
    const spots = summer
      ? mark - (need.returning + need.leaving)
      : mark - need.returning - need.pending;
    if (spots <= 0) return -1;

    // Summer window (Update 11): lower divisions aggressively evaluate every
    // available cut, and a roster full of walk-ons is the loudest shortage —
    // a proven Division I body upgrades it immediately.
    let summerBoost = 0;
    if (summer) {
      summerBoost = 8 + Math.min(12, (need.walkOns || 0) * 3);
      if (a.currentOverall >= need.fifth) summerBoost += 8; // an instant scorer
    }

    // Talent-program fit: pursue athletes near or above your level. An
    // above-level target is exciting; one far below doesn't move the needle.
    const levelMark = 30 + school.prestige * 0.55;
    const gap = quality - levelMark;
    let score = 38 - Math.abs(gap) * (gap > 0 ? 0.5 : 1.4);

    // Roster needs: graduation losses and empty spots demand replacements —
    // and losing front-runners (leavingTop) is a louder need than losing depth.
    score += Math.min(18, need.leaving * 4.5) + Math.min(12, Math.max(0, spots - 1) * 2);
    score += Math.min(12, (need.leavingTop || 0) * 6); // graduated a scorer → attack the portal
    // Event needs: a graduating senior leaves a hole in this event group.
    if (need.eventNeeds[a.preferredDistance]) score += 8;

    // Competitive timeline. A national title contender aggressively pursues
    // All-American caliber transfers; a rebuilding program wants athletes
    // who score immediately; smaller programs chase the overlooked.
    const contender = school.prestige >= 75 || prof.bestRank <= 15;
    if (contender && quality >= 72) score += 14;
    if (school.prestige < 58 && a.currentOverall >= need.fifth) score += 10;

    // Program identity fit (Update 16): a pursuit should make sense for who
    // the program is. Each school leans toward the transfers that fit its
    // coaching identity, so the same athlete is a better fit some places than
    // others — and no single factor decides every race.
    const headroom = (a.potential || 60) - (a.currentOverall || 50);
    // Development programs chase high-ceiling projects.
    if (prof.devCoach && headroom >= 10) {
      score += Math.min(12, headroom * 0.5);
    }
    // Championship contenders want immediate contributors, not projects.
    if (contender && a.currentOverall >= need.fifth) score += 8;
    // Rebuilding programs value youth they can grow with.
    if (school.prestige < 55 && (a.eligibilityRemaining || 0) >= 3) score += 7;
    // Distance-focused (mileage-heavy) programs value aerobic engines.
    if (prof.mileageCoach) {
      const engine = ((a.stamina || 55) + (a.vo2Max || 55) + (a.lactateThreshold || 55)) / 3;
      if (engine >= 62) score += Math.min(9, (engine - 60) * 0.5);
    }
    // Aggressive / kick-based racing teams value speed and competitiveness.
    if (prof.kickCoach) {
      const kick = ((a.speed || 55) + (a.consistency || 55)) / 2;
      if (kick >= 60) score += Math.min(8, (kick - 58) * 0.5);
    }

    // Coaching philosophy & staff craft: portal hunters live in this market.
    if (prof.hunter) score += 12;
    if (prof.coach) score += ((prof.coach.transferRecruiting || 55) - 55) * 0.15;
    // Down-year and coaching-change programs press the portal harder (Update 16).
    score += prof.aggression || 0;

    // Recruiting budget: deep pockets can afford to chase more targets.
    score += Math.min(8, school.budget.recruiting / 15000);

    // The market has noise — no two searches shake out the same.
    score += rng.next() * 16;
    return score + summerBoost;
  }

  function aiPortalOffers(gameState, rng) {
    return drain(aiPortalOffersSteps(gameState, rng));
  }

  function* aiPortalOffersSteps(gameState, rng) {
    const portal = gameState.portal;
    if (!portal || !portal.open) return;

    const summer = !!portal.summer;
    const market = buildPortalMarket(gameState, summer);
    const week = gameState.week;
    const weeksLeft = Math.max(1, (summer ? SUMMER_FINAL_WEEK : DECISION_WEEK) - week + 1);
    const divRank = (d) => (d === 'DI' ? 3 : d === 'DII' ? 2 : 1);

    for (const entry of portal.entries) {
      yield;
      if (entry.destination) continue;
      const a = gameState.getAthlete(entry.athleteId);
      if (!a) continue;

      const quality = a.currentOverall * 0.7 + a.potential * 0.3;
      if (entry.suitorCap === undefined) {
        entry.suitorCap = suitorTarget(quality, rng);
        // Some low-appeal transfers draw no interest at all (Update 12):
        // role players and walk-ons can go unpursued for the whole window —
        // a chance for an alert program to add depth uncontested. Decided
        // once and stored, so the cold market is stable across the weeks.
        if (quality < 52 && rng.bool(0.4)) entry.suitorCap = 0;
      }
      const cap = entry.suitorCap;
      if (entry.offers.length >= cap) continue;
      // Offers roll in across the window rather than landing all at once, but
      // the bigger bidding wars (Update 16) need a higher weekly throughput to
      // actually materialize before the deadline — so the per-week cap scales
      // with how contested the athlete is, and elite names surge fastest.
      const perWeekCap = cap >= 10 ? 6 : cap >= 6 ? 5 : 4;
      const additions = Math.min(
        Utils.clamp(Math.ceil((cap - entry.offers.length) / weeksLeft) + (quality >= 74 ? 2 : quality >= 66 ? 1 : 0), 1, perWeekCap),
        cap - entry.offers.length);

      const fromSchool = gameState.getSchool(entry.fromSchoolId);
      const movingUp = fromSchool && entry.reason === window.XCD.data.PORTAL_REASONS.moveUp;
      const taken = new Set(entry.offers);
      taken.add(entry.fromSchoolId);

      const scored = [];
      for (const prof of market) {
        if (taken.has(prof.school.id)) continue;
        let s = pursuitScore(prof, a, quality, rng, summer);
        if (s <= 0) continue;
        // Lower-division stars climbing (Update 5): an athlete chasing
        // higher-division competition draws the higher division's interest.
        if (movingUp && divRank(prof.school.division || 'DI') > divRank(fromSchool.division || 'DI')) s += 10;
        scored.push({ prof, s });
      }
      if (!scored.length) continue;
      // Sorting is stable, so sorting only the schools that clear the bar
      // gives the same order as sorting the whole market and filtering
      // (~700 schools down to a handful): same picks, a fraction of the work.
      const bySc = (x, y) => y.s - x.s;

      // Genuine interest only: a school pursues when the fit clears a real
      // bar, so weak matches never generate junk offers.
      const bar = 34;
      const interested = scored.filter((c) => c.s >= bar);
      let pool;
      if (interested.length) {
        pool = interested.sort(bySc).slice(0, additions * 3);
      } else if (quality >= 58) {
        // A capable athlete always draws at least a courtesy look or two.
        pool = scored.sort(bySc).slice(0, 2);
      } else {
        // Some transfers simply aren't pursued (Update 12): role players and
        // walk-ons can linger in the portal unclaimed — depth an alert program
        // could add uncontested. Occasionally a low-key suitor still bites.
        pool = rng.bool(0.35) ? scored.sort(bySc).slice(0, 1) : [];
      }
      if (!pool.length) continue;
      for (let i = 0; i < additions && pool.length; i++) {
        const pick = rng.weightedChoice(pool, (c) => Math.max(1, c.s - bar + 8));
        pool.splice(pool.indexOf(pick), 1);
        entry.offers.push(pick.prof.school.id);
        // The suitor's effective transfer points — set once, so the race the
        // player sees on the pursuit profile is stable across the window.
        entry.cpuPoints = entry.cpuPoints || {};
        entry.cpuPoints[pick.prof.school.id] = cpuTransferPoints(gameState, pick.prof.school, a, entry, rng);
      }
    }
  }

  /*
   * Quick pursue/withdraw toggle (Update 15: now backed by transfer points).
   * Pursuing without an explicit slider value assigns a sensible default —
   * about half the athlete's lock cost — which the pursuit profile's slider
   * can then fine-tune. Calling again withdraws and refunds the points.
   */
  function playerOffer(gameState, athleteId) {
    const portal = gameState.portal;
    if (!portal || !portal.open) return { ok: false, message: 'The portal is closed.' };
    // The summer window is a DII/DIII-only market (Update 11).
    if (portal.summer && ((gameState.getPlayerSchool() || {}).division || 'DI') === 'DI') {
      return { ok: false, message: 'The summer window is exclusive to Division II and III programs.' };
    }
    const entry = portal.entries.find((e) => e.athleteId === athleteId);
    if (!entry) return { ok: false, message: 'Not in the portal.' };
    if (entry.destination) return { ok: false, message: 'Already committed elsewhere.' };
    if (entry.fromSchoolId === gameState.playerSchoolId) return { ok: false, message: "That's your own player." };
    if (entry.offers.includes(gameState.playerSchoolId)) {
      return setTransferPoints(gameState, athleteId, 0); // withdraw + refund
    }
    const a = gameState.getAthlete(athleteId);
    if (!a) return { ok: false, message: 'Unknown athlete.' };
    const remaining = transferPointsLeft(gameState);
    if (remaining < 15) return { ok: false, message: 'No transfer points left — withdraw from another pursuit to free some up.' };
    const lock = pointsToLock(gameState, a, gameState.getPlayerSchool(), entry);
    return setTransferPoints(gameState, athleteId, Math.min(remaining, Math.max(25, Math.round(lock * 0.55))));
  }

  /*
   * Resolve one player-pursued entry with the transfer-points model
   * (Update 15). A locked athlete (100%) commits to the player on the spot;
   * otherwise the athlete waits for the deadline, then a single weighted
   * draw over the published percentages decides it — exactly the odds the
   * pursuit profile displayed. Returns true if the entry resolved.
   */
  function resolvePointsEntry(gameState, entry, a, rng, final) {
    const { probs, pPlayer, stay } = winProbabilities(gameState, entry);
    if (pPlayer >= 0.999) {
      commitEntry(gameState, entry, a, gameState.playerSchoolId, true);
      return true;
    }
    if (!final) return false; // pursued athletes take the whole window
    let r = rng.next();
    for (const sid of Object.keys(probs)) {
      r -= probs[sid];
      if (r <= 0) { commitEntry(gameState, entry, a, sid, false); return true; }
    }
    // The leftover slice (thin market): the athlete withdraws and stays.
    // (Summer-window cuts can't stay — they fall through to the close-of-
    // window placement instead, so no message here.)
    if ((stay > 0 || r > 0) && !(gameState.portal && gameState.portal.summer)) {
      const school = gameState.getSchool(entry.fromSchoolId);
      if (a.currentOverall >= 60 || entry.fromSchoolId === gameState.playerSchoolId) {
        gameState.logNews(`${a.fullName} withdraws from the portal and stays at ${school ? school.name : 'their program'}.`);
      }
    }
    return true;
  }

  function commitEntry(gameState, entry, a, sid, locked) {
    const fromSchool = gameState.getSchool(entry.fromSchoolId);
    entry.destination = sid;
    entry.decidedWeek = gameState.week;
    const to = gameState.getSchool(sid);
    const crossDiv = fromSchool && (fromSchool.division || 'DI') !== (to.division || 'DI');
    const moveNote = crossDiv ? ` (${fromSchool.division || 'DI'} → ${to.division || 'DI'})` : '';
    if (sid === gameState.playerSchoolId) {
      gameState.logNews(`✅ TRANSFER COMMIT: ${a.fullName} (${a.currentOverall} OVR) is coming to ${to.name} from ${fromSchool?.name}${moveNote}${locked ? ' — your points locked it in' : ''}!`);
    } else if (a.currentOverall >= 72 || entry.fromSchoolId === gameState.playerSchoolId ||
               entry.offers.includes(gameState.playerSchoolId) || crossDiv) {
      const others = Math.max(0, entry.offers.length - 1);
      gameState.logNews(`Transfer: ${a.fullName} picks ${to.name}${moveNote}${others ? ` over ${others} other offer${others > 1 ? 's' : ''}` : ''}.`);
    }
  }

  /*
   * Transfer-ranking storylines (Update 16): the highest-rated portal athletes
   * are national news. A couple of times across the window, surface the top
   * uncommitted name and the fiercest bidding war so the offseason has a
   * portal narrative — "the #1 transfer remains unsigned", "eight schools are
   * pursuing the former NCAA champion." Logged sparingly to avoid spam.
   */
  function portalStorylines(gameState) {
    const portal = gameState.portal;
    if (!portal || !portal.open || portal.summer) return;
    const unsigned = portal.entries
      .filter((e) => !e.destination && e.offers.length)
      .map((e) => ({ e, a: gameState.getAthlete(e.athleteId) }))
      .filter((x) => x.a)
      .sort((x, y) => transferQuality(y.a) - transferQuality(x.a));
    if (!unsigned.length) return;

    const top = unsigned[0];
    if (transferQuality(top.a) >= 66) {
      const n = top.e.offers.length;
      const champ = top.a.honors && top.a.honors.natChamp ? 'former NCAA champion ' : '';
      gameState.logNews(`📰 PORTAL WATCH: ${champ}${top.a.fullName} (${top.a.currentOverall} OVR) is the top uncommitted transfer${n >= 3 ? ` — ${n} programs are chasing` : ' still on the board'}.`);
    }
    // The fiercest bidding war on the board (a different athlete, deep field).
    const contested = unsigned.find((x) => x.a.id !== top.a.id && x.e.offers.length >= 8);
    if (contested) {
      const champ = contested.a.honors && contested.a.honors.natChamp ? 'former NCAA champion ' : '';
      gameState.logNews(`📰 A full-blown recruiting war: ${contested.e.offers.length} schools are pursuing ${champ}${contested.a.fullName}.`);
    }
  }

  function resolveDecisions(gameState, rng, final = false) {
    const portal = gameState.portal;
    if (!portal || !portal.open) return;

    portal.entries.forEach((entry) => {
      if (entry.destination || !entry.offers.length) return;
      const a = gameState.getAthlete(entry.athleteId);
      if (!a) return;

      // The player's pursuits run on the transfer-points model (Update 15).
      if (entry.offers.includes(gameState.playerSchoolId)) {
        resolvePointsEntry(gameState, entry, a, rng, final);
        return;
      }

      // CPU-only races: rolling decisions; everyone left decides at the deadline.
      if (!final && !rng.bool(0.22)) return;
      const fromSchool = gameState.getSchool(entry.fromSchoolId);
      // Elite transfers let their market develop: a star doesn't commit on
      // the first call — the top suitors line up.
      if (!final && a.currentOverall >= 72 && entry.offers.length < 3) return;
      const ranked = rankedOffers(gameState, entry, a, fromSchool);
      if (ranked[0].appeal < 45 && !final) return;

      // Elite transfers weigh their bidding war carefully (Update X): the
      // best recruiter / best program pursuing them wins far more often.
      const pow = a.currentOverall >= 72 ? 4 : 3;
      const choice = chooseSuitor(gameState, ranked, rng, pow);
      commitEntry(gameState, entry, a, choice.sid, false);
    });

    if (final) {
      const undecided = portal.entries.filter((e) => !e.destination);
      undecided.forEach((e) => {
        const a = gameState.getAthlete(e.athleteId);
        if (a && e.fromSchoolId === gameState.playerSchoolId) {
          gameState.logNews(`${a.fullName} withdraws from the portal and will stay with your program.`);
        }
      });
      portal.open = false;
    }
  }

  /* ================================================================ *
   * The summer transfer window (Update 11)
   * ================================================================ */
  /*
   * Opened at the year rollover, stocked with every Division I roster cut
   * (scholarship athletes and walk-ons alike). Runs through Summer Training
   * weeks 1-3, exclusively for DII/DIII programs — the AI market reuses the
   * standard offer/pursuit machinery with the summer rules, a DII/DIII
   * player pursues through the normal portal screen, and every athlete
   * resolves by the end of week 3: signed somewhere with genuine room and
   * fit, or (rarely) walking away from the sport.
   */
  function openSummerWindow(gameState, cuts) {
    const R = window.XCD.data.PORTAL_REASONS;
    const entries = cuts.map(({ athlete, from }) => ({
      athleteId: athlete.id,
      fromSchoolId: from.id,
      reason: athlete.isWalkOn ? R.walkOnCut : R.rosterCut,
      offers: [],
      destination: null,
      decidedWeek: null
    }));
    gameState.portal = { year: gameState.year, entries, open: true, summer: true };
    // A DII/DIII player works the summer market on transfer points too.
    if (gameState.getPlayerSchool() && (gameState.getPlayerSchool().division || 'DI') !== 'DI') ensurePlayerPoints(gameState);
    const impact = cuts.filter(({ athlete }) => athlete.currentOverall >= 55).length;
    gameState.logNews(`☀️ SUMMER WINDOW: the transfer portal reopens for Division II and III — ${entries.length} roster cuts hit the market${impact ? ` (${impact} rated 55+ overall)` : ''}.`);
  }

  // Move a summer transfer onto their new roster immediately — it's the
  // preseason, so there is no rollover to wait for.
  function applySummerMove(gameState, entry, rng) {
    const a = gameState.getAthlete(entry.athleteId);
    const to = gameState.getSchool(entry.destination);
    if (!a || !to) return false;
    const key = a.gender === 'M' ? 'rosterM' : 'rosterW';
    // Never past the roster limit: the athlete stays on the market and the
    // close of the window places them somewhere with room.
    if (!hasRoom(to, a)) { entry.destination = null; entry.decidedWeek = null; return false; }
    to[key].push(a.id);
    a.schoolId = to.id;
    releaseSurplusWalkOns(gameState, to, key, a.id); // a real arrival takes a surplus walk-on's spot
    a.morale = 72;
    a.coachRelationship = 55;
    a.teamRelationship = 50;
    a.transferGraceYear = gameState.year; // committed to the new program (Update 11)
    const head = gameState.getCoach(to.coachId);
    if (head) { a.coachBondId = head.id; a.coachRapport = window.XCD.engine.Followers.rapport(a, head); }
    window.XCD.engine.Followers.recordTransfer(gameState, a, gameState.getSchool(entry.fromSchoolId), to, { summer: true });
    const engine = ((a.vo2Max || 55) + (a.stamina || 55)) / 2;
    a.fitness = Utils.clamp(Math.round(44 + (engine - 55) * 0.4 + rng.int(-12, 18)), 34, 84);
    a.fatigue = Utils.clamp(Math.min(a.fatigue, rng.int(6, 22)), 0, 100);
    a.sharpness = Utils.clamp(Math.round(rng.int(45, 68)), 0, 100);

    // Landing a proven Division I body is a real résumé line for a DII/DIII
    // staff — this is exactly how a small-school recruiter builds a name.
    if (a.currentOverall >= 62) {
      const head = gameState.getCoach(to.coachId);
      const asst = to.assistantId && gameState.world.coaches[to.assistantId];
      if (head) head.reputation = Utils.clamp((head.reputation || 25) + 0.6, 1, 99);
      if (asst && (!head || asst.id !== head.id)) {
        asst.reputation = Utils.clamp((asst.reputation || 12) + 1.2, 1, 99);
        if (asst.isPlayer) {
          gameState.logNews(`📈 Landing ${a.fullName} (${a.currentOverall} OVR) from the summer window boosts your recruiting reputation.`);
        }
      }
    }
    return true;
  }

  function resolveSummerDecisions(gameState, rng, final) {
    return drain(resolveSummerDecisionsSteps(gameState, rng, final));
  }

  function* resolveSummerDecisionsSteps(gameState, rng, final) {
    const portal = gameState.portal;
    if (!portal || !portal.summer || !portal.open) return;
    let moved = 0;

    for (const entry of portal.entries) {
      yield;
      if (entry.destination || !entry.offers.length) continue;
      const a = gameState.getAthlete(entry.athleteId);
      const fromSchool = gameState.getSchool(entry.fromSchoolId);
      if (!a) continue;

      // A DII/DIII player's summer pursuits run on transfer points too
      // (Update 15): locked cuts commit immediately, the rest resolve by
      // the published percentages when the window closes.
      if (entry.offers.includes(gameState.playerSchoolId)) {
        const before = entry.destination;
        resolvePointsEntry(gameState, entry, a, rng, final);
        if (entry.destination && entry.destination !== before) {
          if (applySummerMove(gameState, entry, rng)) moved++;
        }
        continue;
      }

      // Rolling commitments across the window; everyone decides at the end.
      if (!final && !rng.bool(0.3)) continue;
      // Only suitors that still have room under their roster limit — offers
      // went out before others committed, so a squad may have filled since.
      const ranked = rankedOffers(gameState, entry, a, fromSchool).filter((o) => hasRoom(gameState.getSchool(o.sid), a));
      if (!ranked.length) continue; // the close of the window places them
      if (!final && ranked[0].appeal < 45) continue;
      const choice = chooseSuitor(gameState, ranked, rng, 3);
      entry.destination = choice.sid;
      entry.decidedWeek = gameState.week;
      if (applySummerMove(gameState, entry, rng)) {
        moved++;
        const to = gameState.getSchool(choice.sid);
        if (choice.sid === gameState.playerSchoolId) {
          gameState.logNews(`✅ SUMMER TRANSFER: ${a.fullName} (${a.currentOverall} OVR, cut by ${fromSchool?.name}) is coming to ${to.name}!`);
        } else if (a.currentOverall >= 62 || entry.fromSchoolId === gameState.playerSchoolId) {
          gameState.logNews(`Summer window: ${a.fullName} (cut by ${fromSchool?.name}) lands at ${to.name} (${to.division}).`);
        }
      }
    }

    if (final) yield* closeSummerWindowSteps(gameState, rng);
    return moved;
  }

  function closeSummerWindow(gameState, rng) {
    return drain(closeSummerWindowSteps(gameState, rng));
  }

  function* closeSummerWindowSteps(gameState, rng) {
    const portal = gameState.portal;
    if (!portal || !portal.summer) return;
    let placed = 0;
    let walkedAway = 0;
    // Whoever the market never called still lands wherever there's genuine
    // room and fit (DI is full post-trim, so this is DII/DIII by
    // construction) — cut athletes continue their careers, they don't
    // vanish. A few walk away from the sport, as some always did.
    for (const entry of portal.entries) {
      yield;
      if (entry.destination) { placed++; continue; }
      const a = gameState.getAthlete(entry.athleteId);
      if (!a) continue;
      const to = placeCutAthlete(gameState, a, gameState.getSchool(entry.fromSchoolId), rng);
      if (to) { entry.destination = to.id; placed++; }
      else walkedAway++;
    }
    gameState.history.summerPortals = gameState.history.summerPortals || {};
    gameState.history.summerPortals[portal.year] = {
      entries: portal.entries.length, placed, walkedAway
    };
    gameState.portal = null;
    if (portal.entries.length) {
      gameState.logNews(`The summer transfer window closes: ${placed} cut athletes continue their careers at DII/DIII programs${walkedAway ? `, ${walkedAway} step away from the sport` : ''}.`);
    }
  }

  // Execute the moves at the year rollover (before graduation/aging).
  function applyTransfers(gameState, rng) {
    const portal = gameState.portal;
    if (!portal) return 0;
    rng = rng || new window.XCD.core.SeededRNG((gameState.seed + gameState.year * 61) >>> 0);
    let moved = 0;
    const outBySchool = {};
    const inBySchool = {};
    portal.entries.forEach((entry) => {
      if (!entry.destination) return;
      const a = gameState.world.athletes[entry.athleteId];
      const from = gameState.getSchool(entry.fromSchoolId);
      const to = gameState.getSchool(entry.destination);
      if (!a || !from || !to) return;
      const key = a.gender === 'M' ? 'rosterM' : 'rosterW';
      from[key] = from[key].filter((id) => id !== a.id);
      to[key].push(a.id);
      a.schoolId = to.id;
      const Followers = window.XCD.engine.Followers;
      if (entry.followedCoach) {
        // They followed their coach here: the bond travels with them.
        Followers.arrive(gameState, a, gameState.getCoach(to.coachId), entry.followBond);
        a.transferGraceYear = gameState.year;
      } else {
        a.morale = 72;
        // A transfer chose this program — they arrive committed, not still
        // looking to leave. Reset the bonds that pushed them out of their old
        // school to a fresh baseline, and grant a first-season grace so their
        // transfer risk reads low (Update 11).
        a.coachRelationship = 62;
        a.teamRelationship = 58;
        a.transferGraceYear = gameState.year;
        const head = gameState.getCoach(to.coachId);
        if (head) { a.coachBondId = head.id; a.coachRapport = Followers.rapport(a, head); }
      }
      // The year on the ledger is the season they first race for the new school.
      Followers.recordTransfer(gameState, a, from, to, entry.followedCoach
        ? { followedCoach: typeof entry.followedCoach === 'string' ? entry.followedCoach : null } : null);

      // The transfer-success ledger (Update X): who landed whom, and how
      // good they were — feeds staff reputation at the yearly progression.
      const haul = (inBySchool[to.id] = inBySchool[to.id] || { count: 0, elite: 0, best: 0 });
      haul.count += 1;
      haul.best = Math.max(haul.best, a.currentOverall);
      if (a.currentOverall >= 72) {
        haul.elite += 1;
        // Landing an elite portal athlete is an immediate résumé line for
        // the staff that closed the deal (Part 4: portal success matters).
        const head = gameState.getCoach(to.coachId);
        const asst = to.assistantId && gameState.world.coaches[to.assistantId];
        if (head) head.reputation = Utils.clamp((head.reputation || 25) + 0.8, 1, 99);
        if (asst && (!head || asst.id !== head.id)) {
          asst.reputation = Utils.clamp((asst.reputation || 12) + 1.5, 1, 99);
          if (asst.isPlayer) {
            gameState.logNews(`📈 Landing ${a.fullName} (${a.currentOverall} OVR) from the portal boosts your recruiting reputation.`);
          }
        }
      }
      // A transfer arrives fresh for a new program with a believable, varied
      // base of summer fitness — never an empty bar. Correlated lightly with
      // the athlete's aerobic engine so stronger runners show up fitter, plus
      // real individual variation. (The offseason summer reset that follows
      // applies its usual small trim on top of this.)
      const engine = ((a.vo2Max || 55) + (a.stamina || 55)) / 2;
      a.fitness = Utils.clamp(Math.round(44 + (engine - 55) * 0.4 + rng.int(-12, 18)), 34, 84);
      a.fatigue = Utils.clamp(Math.min(a.fatigue, rng.int(6, 22)), 0, 100); // arrive rested
      a.sharpness = Utils.clamp(Math.round(rng.int(45, 68)), 0, 100);       // race rust, not zeroed
      outBySchool[from.id] = (outBySchool[from.id] || 0) + 1;
      moved++;
    });
    gameState.history.portalSummaries = gameState.history.portalSummaries || {};
    gameState.history.portalSummaries[portal.year] = {
      entries: portal.entries.length,
      moved,
      outBySchool,
      inBySchool
    };
    gameState.portal = null;
    return moved;
  }

  /* ================================================================ *
   * Roster limits (spec Part 2, Section 15): DI 14 per squad, DII/DIII 24
   * ================================================================ */
  const DI_ROSTER_LIMIT = 14;
  // What a DII/DIII staff builds toward in the transfer market (well under
  // the 24 limit, so a squad never fills up on transfers alone).
  const LOWER_DIV_TARGET = 18;
  const rosterLimit = (school) => window.XCD.data.rosterLimitFor(school);
  const hasRoom = (school, a) => !!school &&
    school[a.gender === 'M' ? 'rosterM' : 'rosterW'].length < rosterLimit(school);

  // Who a smart staff keeps: mostly ceiling and current ability, with a
  // nod to work ethic and a penalty for repeat major injuries.
  function keepScore(a) {
    const majors = (a.careerInjuries || []).filter((i) => i.major).length;
    return (a.potential || 50) * 0.5 + (a.currentOverall || 40) * 0.4 +
      ((a.workEthic || 60) - 60) * 0.08 - majors * 1.5 - (a.isWalkOn ? 3 : 0);
  }

  /*
   * A cut athlete enters the portal and lands wherever there's genuine
   * room and fit — a DI program under the limit, or a DII/DIII roster.
   * A few walk away from the sport entirely (recorded as alumni).
   */
  function placeCutAthlete(gameState, a, fromSchool, rng) {
    const key = a.gender === 'M' ? 'rosterM' : 'rosterW';
    const candidates = Object.values(gameState.world.schools).filter((s) => {
      if (fromSchool && s.id === fromSchool.id) return false;
      if (s.id === gameState.playerSchoolId) return false; // never auto-added to the player
      const div = s.division || 'DI';
      if (s[key].length >= rosterLimit(s)) return false;
      if (div !== 'DI' && s[key].length >= 20) return false; // lower-division rosters stay believable
      return Math.abs((30 + s.prestige * 0.55) - a.currentOverall) <= 30;
    });
    if (!candidates.length || rng.bool(0.08)) {
      window.XCD.engine.Legacy.recordAlumni(gameState, a);
      a.schoolId = null;
      a.health = 'Graduated';
      delete gameState.world.athletes[a.id];
      return null;
    }
    const ranked = candidates
      .map((s) => ({ s, appeal: portalAppeal(gameState, s, a, fromSchool) }))
      .sort((x, y) => y.appeal - x.appeal)
      .slice(0, 3);
    const to = rng.weightedChoice(ranked, (o) => Math.pow(Math.max(o.appeal, 5), 2)).s;
    to[key].push(a.id);
    a.schoolId = to.id;
    releaseSurplusWalkOns(gameState, to, key, a.id); // a real arrival takes a surplus walk-on's spot
    a.morale = 68;
    a.coachRelationship = 55;
    a.teamRelationship = 50;
    const head = gameState.getCoach(to.coachId);
    if (head) { a.coachBondId = head.id; a.coachRapport = window.XCD.engine.Followers.rapport(a, head); }
    window.XCD.engine.Followers.recordTransfer(gameState, a, fromSchool, to, { cut: true });
    a.transferGraceYear = gameState.year; // a fresh start — no lingering flight risk
    return to;
  }

  // Player-facing Week 1 cut: only a head coach over the division's limit
  // (DI 14, DII/DIII 24 per squad), with
  // the athlete moving on through the portal immediately.
  function cutAthlete(gameState, athleteId) {
    const a = gameState.getAthlete(athleteId);
    if (!a) return { ok: false, message: 'Unknown athlete.' };
    const school = a.schoolId && gameState.getSchool(a.schoolId);
    if (!school || school.id !== gameState.playerSchoolId) return { ok: false, message: 'Not on your roster.' };
    if (gameState.isAssistant && gameState.isAssistant()) return { ok: false, message: 'Roster cuts are a head-coach call.' };
    if (gameState.week !== 1) return { ok: false, message: 'Roster moves happen during the Week 1 administrative phase.' };
    const key = a.gender === 'M' ? 'rosterM' : 'rosterW';
    const limit = rosterLimit(school);
    if (school[key].length <= limit) {
      return { ok: false, message: `That squad is at or under the ${limit}-athlete limit — no cuts required.` };
    }
    school[key] = school[key].filter((id) => id !== a.id);
    a.schoolId = null;
    const name = a.fullName;
    // Update 11: a Week 1 cut joins the summer transfer window with the CPU
    // cuts — DII/DIII programs evaluate them across weeks 1-3 rather than
    // the athlete teleporting to a new roster the same day.
    const R = window.XCD.data.PORTAL_REASONS;
    if (!gameState.portal || !gameState.portal.summer) {
      gameState.portal = { year: gameState.year, entries: [], open: true, summer: true };
    }
    gameState.portal.entries.push({
      athleteId: a.id,
      fromSchoolId: school.id,
      reason: a.isWalkOn ? R.walkOnCut : R.rosterCut,
      offers: [],
      destination: null,
      decidedWeek: null
    });
    // Cuts sting the locker room a little — the roster crunch is real.
    school.teamMorale = Utils.clamp((school.teamMorale ?? 65) - 1, 0, 100);
    gameState.logNews(`Roster cut: ${name} is released into the summer transfer window — DII/DIII programs will come calling.`);
    return { ok: true, message: `${name} released — they enter the summer transfer window.` };
  }

  /*
   * CPU cut day (runs at the rollover, before walk-ons): every program over
   * its division's limit (DI 14, DII/DIII 24 per squad) keeps its most
   * valuable athletes — walk-ons go first — and moves
   * the rest on. The player's own cuts are a Week 1 task, never automated
   * — unless an AI head coach runs the program (player is the assistant).
   *
   * Update 11: cuts no longer scatter instantly — they stock the summer
   * transfer window (weeks 1-3, DII/DIII only), where lower divisions
   * aggressively evaluate every available body before hunting walk-ons.
   */
  function trimRosters(gameState, rng) {
    const cuts = [];
    // Surplus walk-ons step away first: walk-ons exist to fill a squad to
    // 14, so above that a walk-on outside the squad's top 10 gives up the
    // spot — rather than being cut onto the summer market, where other
    // programs would only take them on as dead weight.
    Object.values(gameState.world.schools).forEach((school) => {
      ['rosterM', 'rosterW'].forEach((key) => releaseSurplusWalkOns(gameState, school, key));
    });
    Object.values(gameState.world.schools).forEach((school) => {
      const playerRuns = school.id === gameState.playerSchoolId &&
        !(gameState.isAssistant && gameState.isAssistant());
      if (playerRuns) return;
      const limit = rosterLimit(school);
      ['rosterM', 'rosterW'].forEach((key) => {
        while (school[key].length > limit) {
          const roster = school[key].map((id) => gameState.world.athletes[id]).filter(Boolean);
          if (roster.length <= limit) { school[key] = roster.map((x) => x.id); break; }
          // The player's own runner (Athlete Career) is never the one cut.
          const cut = roster.filter((x) => !x.isPlayerAthlete)
            .sort((x, y) => keepScore(x) - keepScore(y))[0];
          if (!cut) break;
          school[key] = school[key].filter((id) => id !== cut.id);
          cut.schoolId = null;
          cuts.push({ athlete: cut, from: school });
        }
      });
    });
    // Division I squads short of 14 claim the best-fitting scholarship
    // runners other DI programs just cut, before rollover fills the gap with
    // walk-ons — a released DI runner beats a fresh walk-on. Everyone else
    // goes on to the DII/DIII summer window as before.
    const left = backfillDIFromCuts(gameState, cuts);
    if (left.length) openSummerWindow(gameState, left);
    return cuts.length;
  }

  // DI squads under 14 take the best-fitting DI scholarship cuts (never a
  // walk-on cut, never into a program the player runs). Returns the cuts
  // still unplaced.
  //
  // Only DI depth is claimed: a cut good enough to run in a typical DII or
  // DIII top 7 goes to the summer window instead, where they'll actually
  // race. The bar is the typical 7th-best runner of the weaker of the two
  // divisions (the median across squads, per gender), so it tracks the
  // world as it strengthens.
  function dropDownBar(gameState) {
    const sevenths = { DII: { M: [], W: [] }, DIII: { M: [], W: [] } };
    Object.values(gameState.world.schools).forEach((s) => {
      const d = sevenths[s.division || 'DI'];
      if (!d) return;
      ['M', 'W'].forEach((g) => {
        const r = s[g === 'M' ? 'rosterM' : 'rosterW'].map((id) => gameState.world.athletes[id])
          .filter(Boolean).map((a) => a.currentOverall).sort((x, y) => y - x);
        if (r.length >= 7) d[g].push(r[6]);
      });
    });
    const median = (xs) => { const v = xs.slice().sort((x, y) => x - y); return v.length ? v[v.length >> 1] : Infinity; };
    const bar = (g) => Math.min(median(sevenths.DII[g]), median(sevenths.DIII[g]));
    return { M: bar('M'), W: bar('W') };
  }

  function backfillDIFromCuts(gameState, cuts) {
    const bar = dropDownBar(gameState);
    let pool = cuts.filter((c) => !c.athlete.isWalkOn && (c.from.division || 'DI') === 'DI' &&
      c.athlete.currentOverall < bar[c.athlete.gender]);
    if (!pool.length) return cuts;
    const placed = new Set();
    const assistant = gameState.isAssistant && gameState.isAssistant();
    Object.values(gameState.world.schools).forEach((school) => {
      if ((school.division || 'DI') !== 'DI') return;
      if (school.id === gameState.playerSchoolId && !assistant) return;
      ['rosterM', 'rosterW'].forEach((key) => {
        const gender = key === 'rosterM' ? 'M' : 'W';
        while (school[key].length < WALKON_FLOOR && pool.length) {
          // A program takes runners near its own level (the same band
          // recruiting works in), never its own cuts back.
          const level = 30 + (school.prestige || 50) * 0.55;
          const fit = pool.filter((c) => c.athlete.gender === gender && c.from.id !== school.id &&
            Math.abs(level - c.athlete.currentOverall) <= 30);
          if (!fit.length) break;
          const pick = fit.sort((x, y) => keepScore(y.athlete) - keepScore(x.athlete))[0];
          pool = pool.filter((c) => c !== pick);
          placed.add(pick);
          const a = pick.athlete;
          school[key].push(a.id);
          a.schoolId = school.id;
          a.morale = 68;
          a.coachRelationship = 55;
          a.teamRelationship = 50;
          const head = gameState.getCoach(school.coachId);
          if (head) { a.coachBondId = head.id; a.coachRapport = window.XCD.engine.Followers.rapport(a, head); }
          window.XCD.engine.Followers.recordTransfer(gameState, a, pick.from, school, { cut: true });
          a.transferGraceYear = gameState.year;
        }
      });
    });
    return cuts.filter((c) => !placed.has(c));
  }

  const WALKON_FLOOR = 14;     // walk-ons only ever fill a squad up to this
  const WALKON_KEEP_TOP = 10;  // a walk-on in the top 10 has earned the spot

  // Release walk-ons ranked outside the squad's top 10 while the squad is
  // above 14. They step away from the sport (recorded as alumni). CPU
  // programs only — the player's roster is the player's call — and never
  // the athlete just arriving (`keepId`).
  function releaseSurplusWalkOns(gameState, school, key, keepId) {
    if (!school) return 0;
    if (school.id === gameState.playerSchoolId && !(gameState.isAssistant && gameState.isAssistant())) return 0;
    let released = 0;
    while (school[key].length > WALKON_FLOOR) {
      const ranked = school[key].map((id) => gameState.world.athletes[id]).filter(Boolean)
        .sort((x, y) => keepScore(y) - keepScore(x));
      const out = ranked.slice(WALKON_KEEP_TOP).filter((x) => x.isWalkOn && !x.isPlayerAthlete && x.id !== keepId)
        .sort((x, y) => keepScore(x) - keepScore(y))[0];
      if (!out) break;
      school[key] = school[key].filter((id) => id !== out.id);
      window.XCD.engine.Legacy.recordAlumni(gameState, out);
      out.schoolId = null;
      out.health = 'Graduated';
      delete gameState.world.athletes[out.id];
      released++;
    }
    return released;
  }

  // Whether an athlete arriving now (a summer transfer) has a place on the
  // squad: room under the division's roster limit, or a surplus walk-on who
  // would step aside for them (releaseSurplusWalkOns).
  function hasRoomFor(gameState, school, key, arrivingId) {
    if (!school) return false;
    const size = school[key].filter((id) => id !== arrivingId).length;
    if (size < D.rosterLimitFor(school)) return true;
    const ranked = school[key].filter((id) => id !== arrivingId).map((id) => gameState.world.athletes[id]).filter(Boolean)
      .sort((x, y) => keepScore(y) - keepScore(x));
    return ranked.slice(WALKON_KEEP_TOP).some((x) => x.isWalkOn && !x.isPlayerAthlete);
  }


  /* ================================================================ *
   * Weekly driver (called after the week increments)
   * ================================================================ */
  // Run a step generator to the end; its return value comes back.
  function drain(it) {
    let r = it.next();
    while (!r.done) r = it.next();
    return r.value;
  }

  // The portal's week, pausing between athletes in the heavy summer-window
  // passes so the UI can run it in slices (GameState.advanceWeekAsync).
  // processWeek runs the same steps straight through — identical results.
  function processWeek(gameState, rng) {
    drain(processWeekSteps(gameState, rng));
  }

  function* processWeekSteps(gameState, rng) {
    const week = gameState.week;

    // The summer window (Update 11): DII/DIII pursue Division I roster cuts
    // across Summer Training, everything resolved before the racing starts.
    if (gameState.portal && gameState.portal.summer) {
      if (week <= SUMMER_FINAL_WEEK) {
        yield* aiPortalOffersSteps(gameState, rng);
        yield* resolveSummerDecisionsSteps(gameState, rng, week === SUMMER_FINAL_WEEK);
      } else {
        yield* closeSummerWindowSteps(gameState, rng); // safety net — never lose an athlete
      }
      return; // summer weeks never overlap the fall portal
    }

    if (week === ENTRY_WEEK) openPortal(gameState, rng);
    if (week > ENTRY_WEEK && week < DECISION_WEEK) {
      aiPortalOffers(gameState, rng);
      // Mid-window portal narrative: who's the prize, and who's fighting over
      // whom (logged twice across the window, not every single week).
      if (week === ENTRY_WEEK + 2 || week === DECISION_WEEK - 1) portalStorylines(gameState);
      resolveDecisions(gameState, rng, false);
    }
    if (week === DECISION_WEEK) {
      aiPortalOffers(gameState, rng);
      resolveDecisions(gameState, rng, true);
    }
  }

  /*
   * A fresh season, a fresh slate (Update 24). Transfer desire is built and
   * lost within a season: at the rollover every returner's mood and any
   * frayed bond with the coach or teammates heal most of the way back to a
   * new-season baseline, so last year's frustrations no longer stack on top
   * of this year's. Strong bonds are earned over a career and stay as they
   * are — they keep anchoring runners home.
   */
  const FRESH_MORALE = 70;
  const FRESH_BOND = 60;
  function seasonFreshStart(gameState) {
    Object.values(gameState.world.athletes).forEach((a) => {
      if (!a || a.isRecruit) return;
      a.morale = Utils.clamp(Math.round(FRESH_MORALE + (a.morale - FRESH_MORALE) * 0.3), 0, 100);
      ['coachRelationship', 'teamRelationship'].forEach((k) => {
        const v = a[k] ?? FRESH_BOND;
        if (v < FRESH_BOND) a[k] = FRESH_BOND + (v - FRESH_BOND) * 0.4;
      });
    });
  }

  window.XCD.engine.Portal = {
    processWeek,
    processWeekSteps,
    seasonFreshStart,
    resetPlayerPortal,
    playerOffer,
    portalAppeal,
    transferRisk,
    newToProgram,
    applyTransfers,
    openPortal,
    cutAthlete,
    trimRosters,
    releaseSurplusWalkOns,
    hasRoomFor,
    // Transfer Points system (Update 15)
    playerTransferBudget,
    ensurePlayerPoints,
    transferPointsLeft,
    transferPointsSpent,
    setTransferPoints,
    pointsToLock,
    transferPreferences,
    prefMatchCount,
    winProbabilities,
    transferQuality,
    suitorTarget,
    portalStorylines,
    ENTRY_WEEK,
    DECISION_WEEK,
    SUMMER_FINAL_WEEK,
    PLAYER_OFFER_LIMIT,
    DI_ROSTER_LIMIT
  };
})();
