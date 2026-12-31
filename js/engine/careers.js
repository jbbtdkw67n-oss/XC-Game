/*
 * CareersEngine — Update 2 (Part 11): the coaching carousel, rebuilt.
 *
 * Schools only hire when their coach retires (randomly, at 75+), is
 * fired, or leaves for another job. Every offseason, vacancies are filled
 * from a real market: sitting coaches at smaller programs get poached
 * (creating chained vacancies), fired coaches wait in a free-agent pool
 * for a call, and unknown assistants get their first break. Coach
 * reputation — not just school prestige — decides who gets which job.
 *
 * The player fields offers from schools with actual openings: lateral
 * moves, step-downs after rough stretches, big steps up after
 * overachieving, and the occasional dream job.
 */
(function () {
  const Utils = window.XCD.core.Utils;

  const CAL = window.XCD.data.CALENDAR;
  const OFFER_EXPIRY_WEEK = CAL.WEEKS_PER_YEAR - 1;

  /* ---------------- Player job offers ---------------- */

  /*
   * Called right after awards + firings (awards week). Offers come only
   * from programs with genuine vacancies; your reputation is the résumé.
   * Update 6, Section 10: elite programs also occasionally court a proven
   * head coach for a top assistant job — career paths bend both ways.
   */
  // Once a position is accepted, the carousel is closed to the player until
  // the next hiring cycle (Update 11) — no lingering or late offers.
  function searchClosed(gameState) {
    return gameState.jobSearchClosedYear === gameState.year;
  }

  function generateOffers(gameState, rng) {
    if (searchClosed(gameState)) return;
    ensureMarketInventory(gameState, rng);
    generateHeadCoachOffers(gameState, rng);
    maybeEliteAssistantOffer(gameState, rng);
    firedAssistantOffers(gameState, rng);
  }

  /*
   * A fired head coach always hears from a staff or two (realism pass): the
   * well-worn path back is a season or two running recruiting at a bigger
   * program. Up to two assistant posts, from programs above the one that let
   * them go (any solid Division I staff when there's nowhere higher to go).
   * Accepting uses the regular head-to-assistant move, which also cancels the
   * forced placement. Stature still rules: nobody offers a 75+ reputation
   * coach an assistant's job.
   */
  function firedAssistantOffers(gameState, rng) {
    if (gameState.isAssistant()) return;
    const home = gameState.getPlayerSchool();
    const coach = gameState.getPlayerCoach();
    const pf = gameState.career && gameState.career.pendingFiring;
    if (!home || !coach || !pf || pf.fromId !== home.id) return;
    const rep = coach.reputation || 20;
    if (rep >= (window.XCD.engine.Coaching.STAFF_HEAD_REP_MAX || 75)) return;
    if (!gameState.jobOffers) {
      gameState.jobOffers = { year: gameState.year, expiresWeek: OFFER_EXPIRY_WEEK, offers: [], openedWeek: gameState.week };
    }
    const offers = gameState.jobOffers.offers;
    const taken = new Set(offers.map((o) => o.schoolId));
    const have = offers.filter((o) => o.assistantRole).length;
    if (have >= 2) return;
    let pool = assistantSeatPool(gameState, rng, (home.prestige || 0) + 5, null, taken);
    if (!pool.length) pool = assistantSeatPool(gameState, rng, Math.min(home.prestige || 0, 60), null, taken);
    const picks = rng.shuffle(pool).slice(0, 2 - have);
    picks.forEach((s) => offers.push(assistantOfferRow(gameState, s, rep, 'Assistant post — a fresh start')));
    if (picks.length) {
      gameState.logNews(`📞 Not forgotten: ${picks.map((s) => s.name).join(' and ')} ${picks.length === 1 ? 'offers' : 'offer'} you a place on staff — a road back through a bigger program. (Assistant offers are in Job Offers.)`);
    }
  }

  /*
   * A living coaching carousel needs a real, active job market every offseason.
   * Retirements and firings alone leave the awards-week board thin — especially
   * early in a dynasty, when nobody has been on the hot seat long enough to be
   * let go — so few or no chairs are open when the player would want to look.
   *
   * This tops the market up to a realistic FLOOR of open head-coaching chairs
   * (the real NCAA sees a genuinely active carousel every year): a handful of
   * additional programs part ways with their coach or see a veteran step down.
   * The choices are earned, not random — weighted toward hot/warm seats, weaker
   * programs, and older coaches — and never touch the player's own program.
   * Displaced coaches enter the free-agent pool (or retire into the record
   * books), and every open chair is filled by the offseason carousel, so the
   * world stays fully staffed. It only ever tops UP to the floor, so a busy
   * natural year adds nothing and the churn never compounds.
   */
  function ensureMarketInventory(gameState, rng) {
    const Legacy = window.XCD.engine.Legacy;
    // The market is stirred once per offseason (the player's job board and
    // an assistant's promotion board both call in).
    if (gameState.marketStirredYear === gameState.year) return;
    gameState.marketStirredYear = gameState.year;
    const schools = Object.values(gameState.world.schools);
    const occupied = (s) => s.coachId && gameState.world.coaches[s.coachId];

    // Shock exits first: no chair is ever completely safe.
    const shocks = shockExits(gameState, rng);

    let vacant = schools.filter((s) => s.id !== gameState.playerSchoolId && !occupied(s)).length;
    // A realistic active market scales to the size of the world: about one
    // program in twenty changes coaches through a parting or a step-down,
    // on top of the firings, retirements and shock exits.
    const floor = Utils.clamp(Math.round(schools.length * MARKET_FLOOR_SHARE), 12, 60);
    if (vacant >= floor) {
      if (shocks) gameState.logNews(`📋 The coaching carousel heats up: ${shocks} surprise exit${shocks === 1 ? '' : 's'} shake the market this offseason.`);
      return;
    }

    const pool = schools.filter((s) => s.id !== gameState.playerSchoolId && occupied(s) &&
      !gameState.world.coaches[s.coachId].isPlayer);
    const weightOf = (s) => {
      const c = gameState.world.coaches[s.coachId];
      const years = c.yearsAtSchool || 0;
      let w = 0.5;
      w += (c.hotSeat || 0) / 18;                       // pressure — the obvious moves
      w += Math.max(0, (c.age || 45) - 60) * 0.18;      // veterans eyeing the exit
      w += Math.max(0, 55 - (s.prestige || 50)) / 26;   // weaker programs churn more
      w += Math.max(0, 3 - years) * 0.05;               // early tenures wobble
      // Long tenures run their course: past seven or eight seasons a coach
      // and a program are steadily more likely to go their separate ways, so
      // no chair is held for decades by default.
      w += Math.max(0, years - 7) * 0.22 + Math.max(0, years - 12) * 0.4;
      return Math.max(0.05, w);
    };

    let need = floor - vacant;
    let opened = 0;
    while (need > 0 && pool.length) {
      const s = rng.weightedChoice(pool, weightOf);
      pool.splice(pool.indexOf(s), 1);
      const c = gameState.world.coaches[s.coachId];
      const retiring = (c.age || 45) >= 62 && rng.bool(0.45);
      Legacy.closeStint(gameState, c, s, gameState.year, retiring ? 'retired' : 'parted');
      if (retiring) {
        Legacy.recordRetiredCoach(gameState, c, 'retired');
        delete gameState.world.coaches[c.id];
        if (newsworthy(gameState, s)) gameState.logNews(`RETIREMENT: ${c.fullName} steps down at ${s.name} after ${c.careerRecord.seasons || 'several'} seasons.`);
      } else {
        // Mutual parting / a move elsewhere — the coach hits the open market.
        // A long, settled tenure ends on the coach's terms; a short or
        // pressured one is a parting.
        const settled = (c.yearsAtSchool || 0) >= 9 && (c.hotSeat || 0) < 34;
        if (newsworthy(gameState, s)) gameState.logNews(settled
          ? `COACHING CHANGE: ${c.fullName} steps down at ${s.name} after ${c.yearsAtSchool} seasons to look for a new challenge; the program opens a head-coaching search.`
          : `COACHING CHANGE: ${s.name} and ${c.fullName} part ways${(c.yearsAtSchool || 0) >= 4 ? ` after ${c.yearsAtSchool} seasons` : ''}; the program opens a head-coaching search.`);
        toFreeAgency(c);
      }
      s.coachId = null;
      s.coachChangedYear = gameState.year;
      need--;
      opened++;
    }
    const total = opened + shocks;
    if (total) gameState.logNews(`📋 The coaching carousel heats up: ${total} more program${total === 1 ? '' : 's'} open head-coaching searches this offseason.`);
  }

  // Share of programs whose chair opens through a parting or step-down each
  // offseason (before firings, retirements, shock exits and poach chains).
  const MARKET_FLOOR_SHARE = 0.05;
  // Chance, per CPU head coach per offseason, of an exit nobody saw coming.
  const SHOCK_EXIT_CHANCE = 0.011;

  // Is a routine coaching move worth a line in the national feed? With a
  // livelier carousel, moves at small programs outside the player's own
  // conference stay out of the news (they are still on every profile).
  function newsworthy(gameState, school) {
    const mine = gameState.getPlayerSchool();
    return (school.prestige || 0) >= 50 || school.id === gameState.playerSchoolId ||
      (!!mine && school.conference === mine.conference && (school.division || 'DI') === (mine.division || 'DI'));
  }

  function toFreeAgency(c) {
    c.schoolId = null;
    c.hotSeat = 0;
    c.hotSeatYears = 0; c.podiumMissStreak = 0;
    c.poolYears = 0;
  }

  /*
   * One exit nobody saw coming: a resignation, a dismissal after an internal
   * review, or a coach leaving the college ranks for a professional group.
   * Any program can be hit — a blue blood as easily as a rebuilding one — so
   * the top of the job board is never predictable. The chair is left open for
   * the carousel (and the player's job board) to fill. Returns the news line.
   */
  function shockExit(gameState, school, rng) {
    const Legacy = window.XCD.engine.Legacy;
    const c = school.coachId && gameState.world.coaches[school.coachId];
    if (!c || c.isPlayer || school.id === gameState.playerSchoolId) return null;
    const rep = c.reputation || 20;
    const kind = rng.weightedChoice(['resigned', 'dismissed', 'pro'],
      (k) => k === 'pro' ? (rep >= 55 ? 1.2 : 0.15) : k === 'dismissed' ? 0.8 : 1);
    let line;
    if (kind === 'pro') {
      Legacy.closeStint(gameState, c, school, gameState.year, 'pro');
      Legacy.recordRetiredCoach(gameState, c, 'pro');
      delete gameState.world.coaches[c.id];
      line = `SHOCK EXIT: ${c.fullName} leaves ${school.name} to coach a professional training group. One of the sport's ${rep >= 70 ? 'biggest' : 'better'} jobs is suddenly open.`;
    } else if (kind === 'dismissed') {
      Legacy.closeStint(gameState, c, school, gameState.year, 'dismissed');
      toFreeAgency(c);
      c.reputation = Utils.clamp(rep - 8, 1, 99);
      line = `SHOCK EXIT: ${school.name} dismisses ${c.fullName} after an internal review of the program.`;
    } else if ((c.age || 45) >= 58) {
      Legacy.closeStint(gameState, c, school, gameState.year, 'retired');
      Legacy.recordRetiredCoach(gameState, c, 'retired');
      delete gameState.world.coaches[c.id];
      line = `SHOCK EXIT: ${c.fullName} retires without warning after ${c.yearsAtSchool || 0} season${c.yearsAtSchool === 1 ? '' : 's'} at ${school.name}.`;
    } else {
      Legacy.closeStint(gameState, c, school, gameState.year, 'resigned');
      toFreeAgency(c);
      line = `SHOCK EXIT: ${c.fullName} resigns at ${school.name}, citing a need for a fresh start.`;
    }
    school.coachId = null;
    school.coachChangedYear = gameState.year;
    if (newsworthy(gameState, school)) gameState.logNews(line);
    return line;
  }

  function shockExits(gameState, rng) {
    let n = 0;
    Object.values(gameState.world.schools).forEach((s) => {
      if (rng.bool(SHOCK_EXIT_CHANCE) && shockExit(gameState, s, rng)) n++;
    });
    return n;
  }

  /*
   * The carousel keeps turning after the market opens: in any offseason week
   * a late domino can fall — one more surprise exit somewhere in the country.
   * It runs for the whole world whatever the player is doing; if the player
   * is still looking, the new chair joins their job board the same week.
   */
  const LATE_DOMINO_CHANCE = 0.3;
  function offseasonChurn(gameState, rng) {
    if (gameState.seasonPhase !== 'Offseason' || gameState.week >= OFFER_EXPIRY_WEEK) return;
    if (!rng.bool(LATE_DOMINO_CHANCE)) return;
    const pool = Object.values(gameState.world.schools).filter((s) => s.id !== gameState.playerSchoolId &&
      s.coachId && gameState.world.coaches[s.coachId] && !gameState.world.coaches[s.coachId].isPlayer &&
      s.coachChangedYear !== gameState.year);
    if (pool.length) shockExit(gameState, rng.choice(pool), rng);
  }

  function generateHeadCoachOffers(gameState, rng) {
    const school = gameState.getPlayerSchool();

    // Vacant chairs (fired this week, or already open).
    const vacancies = Object.values(gameState.world.schools).filter((s) =>
      s.id !== gameState.playerSchoolId && (!s.coachId || !gameState.world.coaches[s.coachId]));
    if (!vacancies.length) { gameState.jobOffers = null; return; }

    // How each school judges you (realism pass): the same candidate scoring
    // the CPU carousel uses, measured against the real field that school
    // would otherwise hire from (see candidacyContext / candidacyInterest).
    const ctx = candidacyContext(gameState);

    // The open job market (spec Part 2): EVERY vacant chair is listed —
    // Division I, II, and III — and the player may apply to any of them.
    // Each listing carries the school's Interest in the player: the literal
    // percent chance they hire you when you apply. Long-shot chairs stay
    // visible; they simply tend to go another direction.
    const offers = vacancies
      .map((s) => buildOfferRow(gameState, school, ctx, s))
      .sort((a, b) => b.prestige - a.prestige);

    gameState.jobOffers = { year: gameState.year, expiresWeek: OFFER_EXPIRY_WEEK, offers, openedWeek: gameState.week };
    const hot = offers.filter((o) => (o.interest || 0) >= 60).length;
    gameState.logNews(`📞 The coaching market opens: ${offers.length} head-coaching ${offers.length === 1 ? 'chair is' : 'chairs are'} open across the country${hot ? ` — ${hot} with genuine interest in you` : ''}.`);
    if (window.XCD.engine.Events) window.XCD.engine.Events.emit(gameState, 'jobs:marketOpened', { count: offers.length, hot });
  }

  function bestRankOf(gameState, sid) {
    const r = gameState.rankings;
    if (!r) return null;
    const m = r.M.find((x) => x.schoolId === sid);
    const w = r.W.find((x) => x.schoolId === sid);
    const b = Math.min(m ? m.rank : 999, w ? w.rank : 999);
    return b < 999 ? b : null;
  }

  /* ---------------- Candidacy (realism pass) ---------------- *
   * How a school with an open chair judges the player. It is the same
   * candidateScore the CPU carousel ranks every other coach with, adjusted
   * for what an athletic director reads in a résumé beyond the raw numbers
   * (track record, job-hopping, a hot seat), then measured against the real
   * field that chair would otherwise hire from: the coaches fillVacancy would
   * poach, the assistants ready for a first head job, and the free agents
   * waiting for a call. Beat the field and interest is high; trail it and
   * the school tends to go another direction. Deterministic: no rng.
   */
  const DIV_INDEX = { DI: 0, DII: 1, DIII: 2 };
  const INTEREST_MAX = 95;
  const INTEREST_SLOPE = 1.5;   // interest points per point of score gap
  const INTEREST_EVEN = 58;     // interest when the player exactly matches the field
  const FIELD_POACH = 6, FIELD_ASSISTANTS = 5, FIELD_FREE_AGENTS = 3;

  // A school-blind snapshot of everything the per-chair judgment reads, built
  // once per board (the carousel pools are sorted by reputation so each chair
  // can take its shortlist off the top).
  // opts.fired: judge the player as just let go (firePlayer clears the
  // pending flag before it places them).
  function candidacyContext(gameState, opts) {
    const coach = gameState.getPlayerCoach();
    const home = gameState.getPlayerSchool();
    const rankIndex = {};
    if (gameState.rankings) {
      ['M', 'W'].forEach((g) => (gameState.rankings[g] || []).forEach((r) => {
        rankIndex[r.schoolId] = Math.min(rankIndex[r.schoolId] || 999, r.rank);
      }));
    }
    const byRep = (a, b) => (b.c.reputation || 0) - (a.c.reputation || 0);
    const heads = [], assistants = [];
    Object.values(gameState.world.schools).forEach((s) => {
      const h = s.coachId && gameState.world.coaches[s.coachId];
      if (h && !h.isPlayer && s.coachChangedYear !== gameState.year) heads.push({ c: h, s });
      const a = s.assistantId && gameState.world.coaches[s.assistantId];
      if (a && !a.isPlayer && (a.age || 0) >= 30) assistants.push({ c: a, s });
    });
    heads.sort(byRep); assistants.sort(byRep);
    const frees = freeAgents(gameState).map((c) => ({ c, s: null })).sort(byRep);
    const ctx = {
      gameState, coach, home, rankIndex, heads, assistants, frees,
      resume: resumeAdjustment(gameState, coach, home, opts)
    };
    draftFields(ctx);
    return ctx;
  }

  // The parts of the player's résumé that don't depend on the hiring school.
  function resumeAdjustment(gameState, coach, home, opts) {
    const out = { track: 0, hopper: 0, seatKey: 'stable', fired: false };
    // Track record: the last three graded seasons as a head coach, newest
    // weighted most (50/30/20) — beating the target lifts the résumé, missing
    // it sinks it — plus the trend from the oldest to the newest.
    const log = (coach.resumeLog || []).slice(-3).reverse(); // newest first
    if (log.length) {
      const W = [0.5, 0.3, 0.2];
      let sum = 0, wsum = 0;
      log.forEach((e, i) => { sum += (e.t - e.a) * W[i]; wsum += W[i]; });
      out.track = Utils.clamp((sum / wsum) * 50, -12, 12);
      if (log.length >= 2) out.track += Utils.clamp((log[log.length - 1].a - log[0].a) * 15, -4, 4);
    }
    // Job-hopping: athletic directors are wary of a coach who has barely
    // unpacked. (yearsAtSchool counts completed offseasons: 0 = one season in.)
    const yrs = coach.yearsAtSchool || 0;
    out.hopper = yrs === 0 ? -8 : yrs === 1 ? -4 : 0;
    out.seatKey = window.XCD.data.seatStatus(coach.hotSeat || 0).key;
    const pf = gameState.career && gameState.career.pendingFiring;
    out.fired = !!(pf && home && pf.fromId === home.id) || !!(opts && opts.fired);
    if (out.fired) out.hopper = 0; // a firing, not a choice to leave
    return out;
  }

  // The score an unknown first-time head coach brings: every chair can always
  // promote someone (fillVacancy's last resort), so the field is never empty.
  function unknownCandidateScore(school) {
    return 15 + 55 * 0.18 + 55 * 0.14 - Math.abs(15 - school.prestige * 0.7) * 0.22;
  }

  // The strength of the field a chair would hire from if the player weren't
  // in the running: the blend of its two best realistic candidates (the top
  // name may well turn the job down). Each coach can only take one job, so
  // the open chairs DRAFT the market — biggest program first, each taking its
  // likely hire out of the pool (draftFields) — and a smaller chair faces the
  // thinner field that is left. `consume` marks this chair's likely hire taken.
  function fieldFor(ctx, school, consume) {
    const gs = ctx.gameState;
    const Legacy = window.XCD.engine.Legacy;
    const cands = [];
    const take = (pool, n, ok) => {
      let got = 0;
      for (let i = 0; i < pool.length && got < n; i++) {
        const { c, s } = pool[i];
        if (ctx.taken.has(c.id) || (s && s.id === school.id)) continue;
        if (!ok(c, s) || Legacy.hasLeftSchool(school, c.id)) continue;
        cands.push({ id: c.id, score: candidateScore(gs, c, school, ctx.rankIndex) });
        got++;
      }
    };
    if (school.prestige >= 40) {
      take(ctx.heads, FIELD_POACH, (c, s) => s.prestige <= school.prestige - 5 &&
        ((c.reputation || 0) >= school.prestige * 0.65 - 5 || (ctx.rankIndex[s.id] || 999) <= 35));
    }
    take(ctx.assistants, FIELD_ASSISTANTS, (c) => (c.reputation || 0) >= school.prestige * 0.5 - 4);
    take(ctx.frees, FIELD_FREE_AGENTS, (c) => (c.reputation || 0) >= school.prestige * 0.45 - 10);
    cands.sort((a, b) => b.score - a.score);
    const unknown = unknownCandidateScore(school);
    if (!cands.length) return unknown;
    if (consume) ctx.taken.add(cands[0].id);
    const top = cands[0].score, second = cands.length > 1 ? cands[1].score : unknown;
    return Math.max(unknown, top * 0.5 + second * 0.5);
  }

  // Draft every open chair's field once per board, biggest program first.
  function draftFields(ctx) {
    const gs = ctx.gameState;
    ctx.taken = new Set();
    ctx.fields = {};
    Object.values(gs.world.schools)
      .filter((s) => s.id !== gs.playerSchoolId && (!s.coachId || !gs.world.coaches[s.coachId]))
      .sort((a, b) => (b.prestige - a.prestige) || (a.id < b.id ? -1 : 1))
      .forEach((s) => { ctx.fields[s.id] = fieldFor(ctx, s, true); });
  }

  function fieldScore(ctx, school) {
    if (ctx.fields && ctx.fields[school.id] != null) return ctx.fields[school.id];
    return fieldFor(ctx, school, false); // a chair outside the draft (late opening)
  }

  // The player's own score for one chair: candidateScore plus the résumé
  // reads, a hot seat's stigma at bigger programs, and division realism.
  function playerCandidateScore(ctx, school) {
    const { coach, home, resume } = ctx;
    let score = candidateScore(ctx.gameState, coach, school, ctx.rankIndex);
    score += resume.track + resume.hopper;
    const homePrestige = (home && home.prestige) || 0;
    const above = Math.max(0, (school.prestige || 0) - homePrestige);
    if (resume.fired) {
      // Just let go (realism pass): programs at or above your old level mostly
      // pass, but a rebuilding program sees a proven coach suddenly available.
      score -= Math.min(18, Math.max(0, (school.prestige || 0) - homePrestige + 5) * 0.35);
      if ((school.prestige || 0) <= homePrestige - 10) score += 4;
    } else if (resume.seatKey === 'hot') {
      // A hot (or warm) seat makes bigger programs wary; smaller ones still call.
      score -= Math.min(12, above * 0.3);
    } else if (resume.seatKey === 'warm') {
      score -= Math.min(6, above * 0.15);
    }
    return score;
  }

  // The school's interest in the player: the literal percent chance an
  // application lands the job.
  function candidacyInterest(ctx, school) {
    const raw = INTEREST_EVEN + (playerCandidateScore(ctx, school) - fieldScore(ctx, school)) * INTEREST_SLOPE;
    // Division realism: jumping up a division takes a real résumé, and a
    // DIII coach landing a Division I chair is a genuine long shot (a
    // national title opens more of that door). Moving down is easy.
    const from = DIV_INDEX[(ctx.home && ctx.home.division) || 'DI'] || 0;
    const to = DIV_INDEX[school.division || 'DI'] || 0;
    const up = from - to;
    const titles = ((ctx.coach.careerRecord || {}).nationalTitles || 0) > 0;
    let cap = INTEREST_MAX;
    if (up >= 2) cap = titles ? 25 : 10;
    else if (up === 1) cap = titles ? 75 : 55;
    // A chair far above the résumé can be a 1% long shot; anything else
    // keeps a small flier's chance.
    const floor = (up >= 2 || (school.prestige || 0) >= ((ctx.home && ctx.home.prestige) || 0) + 30) ? 1 : 4;
    return Utils.clamp(Math.round(raw), floor, Math.max(floor, cap));
  }

  function buildOfferRow(gameState, school, ctx, s) {
    const interest = candidacyInterest(ctx, s);
    const hs = s.historicalSuccess || {};
    const crossDiv = (s.division || 'DI') !== (school.division || 'DI');
    return {
      schoolId: s.id,
      schoolName: s.name,
      prestige: s.prestige,
      conference: s.conference,
      division: s.division || 'DI',
      // Rich offer detail (Update 3 Job Offer phase).
      budget: s.budget.total,
      facilities: s.facilitiesOverall,
      academics: s.academics,
      bestRank: bestRankOf(gameState, s.id),
      expectations: Math.round((window.XCD.data.divisionFor(s).expectations || 1) * 100),
      natTitles: (hs.nationalTitlesM || 0) + (hs.nationalTitlesW || 0),
      confTitles: (hs.conferenceTitlesM || 0) + (hs.conferenceTitlesW || 0),
      repFit: Utils.clamp(interest - 5, 0, 100),
      // The school's interest in the player — the percent chance an
      // application lands the job. Never 0 and never 100 (a school can
      // always go another direction); see candidacyInterest.
      interest,
      kind: crossDiv && (s.division === 'DII' || s.division === 'DIII') && (school.division === 'DI')
          ? `Move to ${s.division}`
        : crossDiv && school.division !== 'DI' && s.division === 'DI' ? 'Jump to DI'
        : s.prestige >= 85 && window.XCD.data.effectiveTier(s) === 1 ? 'Dream job'
        : s.prestige >= school.prestige + 10 ? 'Step up'
        : s.prestige >= school.prestige - 8 ? 'Lateral move'
        : 'Step down'
    };
  }

  /*
   * The offseason job market keeps moving (spec Part 2): week to week new
   * openings surface — any division, looser fit — and the occasional listing
   * gets filled behind the scenes. Head-coach path only; assistant players
   * have their own promotion market.
   */
  function evolveJobMarket(gameState, rng) {
    if (searchClosed(gameState)) return; // committed for the season — no new listings
    if (gameState.isAssistant()) { refreshInternalPromotion(gameState); return; }
    if (gameState.seasonPhase !== 'Offseason' || gameState.week >= OFFER_EXPIRY_WEEK) return;
    const school = gameState.getPlayerSchool();
    const coach = gameState.getPlayerCoach();
    if (!school || !coach) return;
    let ctx = null; // built once, only if a new listing needs it

    let market = gameState.jobOffers;
    if (market && market.promotion) return; // assistant promotion offers evolve elsewhere

    // A listing occasionally gets filled behind the scenes — the chair
    // genuinely fills (not just a cosmetic removal), so the world stays
    // consistent with the board.
    if (market && market.offers.filter((o) => !o.rejected).length > 2 && rng.bool(0.15)) {
      // Only head-coach listings fill behind the scenes — a direct assistant
      // offer stays on the table until the market closes.
      const open = market.offers.filter((o) => !o.rejected && !o.assistantRole && (o.interest || 50) < 75);
      if (open.length) {
        const gone = rng.choice(open);
        const s = gameState.getSchool(gone.schoolId);
        if (s && !s.coachId) fillVacancy(gameState, s, rng, 0);
        market.offers = market.offers.filter((o) => o !== gone);
        gameState.logNews(`Job market: ${gone.schoolName} fills its head-coaching vacancy — that door closes.`);
      }
    }

    // Any chair that opened since the market posted (poach chains, late
    // firings) joins the board — every opening is always visible.
    const offeredIds = new Set(((market && market.offers) || []).map((o) => o.schoolId));
    const fresh = Object.values(gameState.world.schools).filter((s) =>
      s.id !== gameState.playerSchoolId && !offeredIds.has(s.id) &&
      (!s.coachId || !gameState.world.coaches[s.coachId]));
    fresh.forEach((s) => {
      if (!market) {
        market = gameState.jobOffers = { year: gameState.year, expiresWeek: OFFER_EXPIRY_WEEK, offers: [], openedWeek: gameState.week };
      }
      ctx = ctx || candidacyContext(gameState);
      market.offers.push(buildOfferRow(gameState, school, ctx, s));
      gameState.logNews(`📞 New opening: ${s.name} (${s.division || 'DI'}, ${s.conference}) begins a head-coaching search.`);
      if (window.XCD.engine.Events) window.XCD.engine.Events.emit(gameState, 'jobs:newOpening', { schoolId: s.id, name: s.name, division: s.division || 'DI' });
    });
    if (market && fresh.length) market.offers.sort((a, b) => b.prestige - a.prestige);

    // The market moves (realism pass): every open listing re-reads the field
    // this week. A coach who took another job is out of the running (your
    // odds rise); a late firing adds a name (they fall). Big programs also
    // cool on a candidate who keeps them waiting. Direct offers and closed
    // (rejected) listings don't move.
    if (market) refreshInterest(gameState, market);
  }

  // Programs this prestige and up lose interest the longer you wait.
  const IMPATIENT_PRESTIGE = 70;
  const WAIT_COOLING_MAX = 8;
  const MARKET_NEWS_PER_WEEK = 2;

  function refreshInterest(gameState, market) {
    const live = market.offers.filter((o) => !o.rejected && !o.assistantRole && !o.promotion);
    if (!live.length) return;
    const ctx = candidacyContext(gameState); // fresh: chairs may have filled this week
    const waited = Math.max(0, gameState.week - (market.openedWeek != null ? market.openedWeek : CAL.AWARDS_WEEK));
    let news = 0;
    live.forEach((o) => {
      const school = gameState.getSchool(o.schoolId);
      if (!school) return;
      let interest = candidacyInterest(ctx, school);
      if ((school.prestige || 0) >= IMPATIENT_PRESTIGE) interest = Math.max(1, interest - Math.min(WAIT_COOLING_MAX, waited));
      const before = o.interest != null ? o.interest : interest;
      o.interest = interest;
      o.repFit = Utils.clamp(interest - 5, 0, 100);
      if (news < MARKET_NEWS_PER_WEEK && Math.abs(interest - before) >= 10) {
        news++;
        gameState.logNews(interest > before
          ? `📈 ${o.schoolName}'s search widens — your candidacy gains ground (${before}% → ${interest}% interest).`
          : `📉 ${o.schoolName}'s search turns elsewhere — your odds there slip (${before}% → ${interest}% interest).`);
      }
    });
  }

  /*
   * Assistant-seat offers are STEP-UP moves only (Update X.1): a program
   * courts you for its staff only when the move is clearly upward — never
   * a lateral shuffle, never a step down. And because the assistant ladder
   * runs through Division I, DII seats are almost never dangled (a DII
   * flagship makes the rare call) and DIII seats never are.
   */
  function assistantSeatPool(gameState, rng, minPrestige, maxPrestige, taken) {
    return Object.values(gameState.world.schools).filter((s) => {
      if (s.id === gameState.playerSchoolId || (taken && taken.has(s.id))) return false;
      if (s.prestige < minPrestige) return false;                 // steps up only
      if (maxPrestige !== null && s.prestige > maxPrestige) return false; // within résumé reach
      const div = s.division || 'DI';
      if (div === 'DIII') return false;                            // never a DIII seat
      if (div === 'DII' && !rng.bool(0.08)) return false;          // almost never DII
      const head = s.coachId && gameState.world.coaches[s.coachId];
      if (!head || head.isPlayer) return false;                    // a real staff to join
      const sitting = s.assistantId && gameState.world.coaches[s.assistantId];
      return !sitting || !sitting.isPlayer;
    });
  }

  function assistantOfferRow(gameState, s, rep, kind) {
    const hs = s.historicalSuccess || {};
    return {
      schoolId: s.id, schoolName: s.name, prestige: s.prestige, conference: s.conference,
      division: s.division || 'DI', budget: s.budget.total, facilities: s.facilitiesOverall,
      academics: s.academics, bestRank: null,
      expectations: Math.round((window.XCD.data.divisionFor(s).expectations || 1) * 100),
      natTitles: (hs.nationalTitlesM || 0) + (hs.nationalTitlesW || 0),
      confTitles: (hs.conferenceTitlesM || 0) + (hs.conferenceTitlesW || 0),
      repFit: Utils.clamp(Math.round(70 + rep - s.prestige * 0.4), 0, 100),
      assistantRole: true,
      kind
    };
  }

  /*
   * Elite assistant offers for sitting head coaches (Update 6, Section 10;
   * reworked in Update X.1). Sometimes the smartest career move is joining
   * a bigger program's staff: recruit inside their machine, build a bigger
   * name, and take a bigger chair later. The call comes most often to a
   * head coach grinding at a weak program or sweating a warm seat — the
   * classic springboard. Accepting switches to the assistant career path.
   */
  function maybeEliteAssistantOffer(gameState, rng) {
    const school = gameState.getPlayerSchool();
    const coach = gameState.getPlayerCoach();
    if (!coach || gameState.isAssistant()) return;
    const rep = coach.reputation || 20;
    if (rep < 22) return;               // big staffs don't court total unknowns
    // Stature (Version 15.16): nobody offers a 75+ reputation head coach an
    // assistant's job.
    if (rep >= (window.XCD.engine.Coaching.STAFF_HEAD_REP_MAX || 75)) return;
    // The weaker the current program (and the hotter the seat), the more
    // attractive the springboard — and the more often the phone rings.
    let chance = 0.22;
    if (school.prestige < 55) chance += 0.18;
    if ((coach.hotSeat || 0) >= 34) chance += 0.12;
    if (!rng.bool(Math.min(0.5, chance))) return;
    const existing = (gameState.jobOffers && gameState.jobOffers.offers) || [];
    const taken = new Set(existing.map((o) => o.schoolId));
    // A genuine step up: a clearly better program than the one they run.
    const pool = assistantSeatPool(gameState, rng, Math.max(70, school.prestige + 12), null, taken);
    if (!pool.length) return;
    const s = pool[rng.int(0, pool.length - 1)];
    if (!gameState.jobOffers) {
      gameState.jobOffers = { year: gameState.year, expiresWeek: OFFER_EXPIRY_WEEK, offers: [] };
    }
    gameState.jobOffers.offers.push(assistantOfferRow(gameState, s, rep, 'Elite assistant post'));
    gameState.logNews(`📞 ${s.name} wants you to run their recruiting as a top assistant — a springboard inside one of the sport's biggest machines.`);
  }

  /*
   * Assistant-coach offers (Update 5, Part 4; expanded in Update X.1). A
   * recruiting coordinator who builds classes earns two kinds of calls:
   *  - head-coach offers, first at smaller programs, then bigger ones as
   *    the reputation grows — the payoff of the assistant path; and
   *  - BIGGER assistant seats: strictly step-up moves to clearly better
   *    programs (almost always Division I — a DII seat is a rare flagship
   *    call, a DIII seat never comes), so a low-level assistant can climb
   *    the staff ladder without waiting for a head chair.
   */
  function generateAssistantOffers(gameState, rng) {
    if (searchClosed(gameState)) return;
    // A fuller head-coaching market also means more genuine promotion chances
    // for an assistant chasing their first head job.
    ensureMarketInventory(gameState, rng);
    const coach = gameState.getPlayerCoach();
    const home = gameState.getPlayerSchool();
    const rep = coach.reputation || 12;
    const offers = [];

    // A) Head-coach promotions from genuine vacancies (fired/retired/open).
    const vacancies = Object.values(gameState.world.schools).filter((s) =>
      s.id !== gameState.playerSchoolId && (!s.coachId || !gameState.world.coaches[s.coachId]));

    // A recruiting reputation is the résumé; best recent class sweetens it.
    const bestClass = coach.careerRecord && coach.careerRecord.bestClassRank;
    const classBoost = bestClass ? Utils.clamp((30 - bestClass) * 0.6, 0, 18) : 0;
    // Staff pedigree (realism pass): an assistant on a winning staff — under
    // a decorated head coach, at a program that just finished high, with a
    // coaching tree that keeps producing head coaches — gets more calls.
    const pedigree = staffPedigree(gameState, home);
    const resume = rep + classBoost + (coach.recruiting - 55) * 0.25 + pedigree;

    // Programs hire an unproven head coach only when the résumé clears their
    // (modest) bar — smaller schools take the chance on a hot recruiter first.
    const candidates = vacancies.filter((s) => {
      const need = s.prestige * 0.55; // lower bar than a sitting head coach faces
      if (resume < need - 4) return false;
      // Powers won't hand their program to a first-time head coach yet.
      if (s.prestige > 72 && resume < s.prestige) return false;
      return true;
    });
    let interested = candidates.filter(() => rng.bool(Utils.clamp(0.22 + resume / 160, 0.2, 0.7)));
    if (!interested.length && (bestClass && bestClass <= 15) && candidates.length) {
      interested = [rng.choice(candidates)];
    }
    rng.shuffle(interested).slice(0, 3).forEach((s) => {
      const hs = s.historicalSuccess || {};
      offers.push({
        schoolId: s.id, schoolName: s.name, prestige: s.prestige, conference: s.conference,
        division: s.division || 'DI', budget: s.budget.total, facilities: s.facilitiesOverall,
        academics: s.academics, bestRank: null,
        expectations: Math.round((window.XCD.data.divisionFor(s).expectations || 1) * 100),
        natTitles: (hs.nationalTitlesM || 0) + (hs.nationalTitlesW || 0),
        confTitles: (hs.conferenceTitlesM || 0) + (hs.conferenceTitlesW || 0),
        repFit: Utils.clamp(Math.round(resume - s.prestige * 0.55 + 55), 0, 100),
        promotion: true,
        kind: s.division === (home.division || 'DI') ? 'Head coach job' : `Head coach — ${s.division}`
      });
    });

    // B) Bigger assistant seats (Update X.1): strictly upward, within reach
    //    of the résumé, and essentially a Division I ladder. The stronger
    //    the reputation, the more often — and the higher — the calls come.
    if (rng.bool(Utils.clamp(0.25 + (rep + pedigree) / 130, 0.25, 0.65))) {
      const taken = new Set(offers.map((o) => o.schoolId));
      const pool = assistantSeatPool(gameState, rng,
        home.prestige + 10,           // steps up only — never lateral, never down
        (rep + pedigree) * 1.2 + 34,  // a résumé (and the staff it came from) opens doors only so far up
        taken);
      const count = pool.length && rng.bool(0.3) ? 2 : pool.length ? 1 : 0;
      rng.shuffle(pool).slice(0, count).forEach((s) => {
        offers.push(assistantOfferRow(gameState, s, rep, 'Bigger assistant job'));
      });
    }

    // C) Promotion from within (user request): an assistant who now out-rates
    //    their own head coach is offered the head job at their program.
    const internal = internalPromotionOffer(gameState);
    if (internal) offers.push(internal);

    if (!offers.length) { gameState.jobOffers = null; return; }
    offers.sort((a, b) => (b.internal ? 1 : 0) - (a.internal ? 1 : 0) || b.prestige - a.prestige);
    const promos = offers.filter((o) => o.promotion).length;
    gameState.jobOffers = {
      year: gameState.year, expiresWeek: OFFER_EXPIRY_WEEK, offers,
      promotion: promos > 0
    };
    if (internal) announceInternalPromotion(gameState, internal);
    const outside = promos - (internal ? 1 : 0);
    if (outside) {
      gameState.logNews(`📞 Head-coaching interest: ${outside === 1 ? offers.find((o) => o.promotion && !o.internal).schoolName + ' wants' : outside + ' programs want'} to make you a head coach.`);
    }
    const seats = offers.filter((o) => o.assistantRole);
    if (seats.length) {
      gameState.logNews(`📞 ${seats.map((o) => o.schoolName).join(' and ')} ${seats.length === 1 ? 'wants' : 'want'} you on staff — a bigger assistant job, a step up the ladder.`);
    }
  }

  /*
   * The staff pedigree an assistant carries (0-12): the head coach's titles
   * (national 3 each, conference 1 each, up to 8), how high the program just
   * finished in its division (up to 4), and the head coach's coaching tree
   * (up to 3). Deterministic.
   */
  const PEDIGREE_MAX = 12;
  function staffPedigree(gameState, school) {
    const head = school && school.coachId && gameState.world.coaches[school.coachId];
    if (!head || head.isPlayer) return 0;
    const cr = head.careerRecord || {};
    let p = Math.min(8, (cr.nationalTitles || 0) * 3 + (cr.conferenceTitles || 0));
    const best = bestRankOf(gameState, school.id);
    if (best !== null) {
      const pct = best / window.XCD.engine.Coaching.divisionSize(gameState, school.division);
      p += pct <= 0.05 ? 4 : pct <= 0.15 ? 2.5 : pct <= 0.3 ? 1 : 0;
    }
    p += Math.min(3, (head.coachingTree || []).length * 0.75);
    return Math.min(PEDIGREE_MAX, Math.round(p * 10) / 10);
  }

  /*
   * Promotion from within (user request). When the player, as an assistant,
   * surpasses their head coach's overall rating, the athletic director offers
   * them the head job at their own program. It arrives with the job offers
   * after Nationals — or later in the offseason, the moment spent dynasty
   * points push the assistant past the boss — and, like any offer, it can be
   * taken or turned down. Returns the offer row, or null.
   */
  function internalPromotionOffer(gameState) {
    if (!gameState.isAssistant()) return null;
    const school = gameState.getPlayerSchool();
    const coach = gameState.getPlayerCoach();
    const head = school && school.coachId && gameState.world.coaches[school.coachId];
    if (!coach || !head || head.isPlayer || head.id === coach.id) return null;
    if (coach.overallRating <= head.overallRating) return null;
    const hs = school.historicalSuccess || {};
    return {
      schoolId: school.id, schoolName: school.name, prestige: school.prestige, conference: school.conference,
      division: school.division || 'DI', budget: school.budget.total, facilities: school.facilitiesOverall,
      academics: school.academics, bestRank: null,
      expectations: Math.round((window.XCD.data.divisionFor(school).expectations || 1) * 100),
      natTitles: (hs.nationalTitlesM || 0) + (hs.nationalTitlesW || 0),
      confTitles: (hs.conferenceTitlesM || 0) + (hs.conferenceTitlesW || 0),
      repFit: 100,
      promotion: true,
      internal: true,
      replacesId: head.id,
      kind: 'Head coach — promotion from within'
    };
  }

  function announceInternalPromotion(gameState, offer) {
    const coach = gameState.getPlayerCoach();
    const head = gameState.getCoach(offer.replacesId);
    gameState.logNews(`📞 PROMOTION OFFER: Your ${coach.overallRating} overall now tops head coach ${head ? head.fullName : 'your boss'}'s ${head ? head.overallRating : '?'} — ${offer.schoolName} offers you its head-coaching job. Take it from the job offers before the offseason ends.`);
    const Events = window.XCD.engine.Events;
    if (Events) Events.emit(gameState, 'jobs:promotionOffer', { schoolId: offer.schoolId, name: offer.schoolName });
  }

  // Later in the offseason (spent points can tip the balance), add the
  // promotion-from-within offer to the board if it is newly earned.
  function refreshInternalPromotion(gameState) {
    if (gameState.seasonPhase !== 'Offseason' || gameState.week >= OFFER_EXPIRY_WEEK) return;
    const market = gameState.jobOffers;
    if (market && market.offers.some((o) => o.internal)) return;
    const offer = internalPromotionOffer(gameState);
    if (!offer) return;
    if (market) {
      market.offers.unshift(offer);
      market.promotion = true;
    } else {
      gameState.jobOffers = { year: gameState.year, expiresWeek: OFFER_EXPIRY_WEEK, offers: [offer], promotion: true };
    }
    announceInternalPromotion(gameState, offer);
  }

  /*
   * Accepting ANY position ends the offseason job search (Update 11): every
   * remaining offer disappears, no school may extend a new one until the
   * next hiring cycle, and the accepted chair is final for the season. The
   * schools that were passed over keep searching — their vacancies fill
   * through the normal carousel — and next offseason opens fresh.
   */
  function closeJobSearch(gameState) {
    gameState.jobOffers = null;
    gameState.jobSearchClosedYear = gameState.year;
  }

  function acceptOffer(gameState, schoolId) {
    const offers = gameState.jobOffers;
    if (!offers || !offers.offers.some((o) => o.schoolId === schoolId)) {
      return { ok: false, message: 'That offer is no longer on the table.' };
    }
    const offer = offers.offers.find((o) => o.schoolId === schoolId);

    // Head coach → elite assistant (Update 6, Section 10): step off the hot
    // seat and into a blue-blood staff. Your old chair opens for real.
    if (offer && offer.assistantRole && !gameState.isAssistant()) {
      const Legacy = window.XCD.engine.Legacy;
      const oldSchool = gameState.getPlayerSchool();
      const newSchool = gameState.getSchool(schoolId);
      const coach = gameState.getPlayerCoach();
      const rng = new window.XCD.core.SeededRNG((gameState.seed + gameState.year * 41 + schoolId.length) >>> 0);

      Legacy.closeStint(gameState, coach, oldSchool, gameState.year, 'left');
      oldSchool.coachId = null;
      oldSchool.coachChangedYear = gameState.year;
      fillVacancy(gameState, oldSchool, rng, 0);

      const asst = newSchool.assistantId && gameState.world.coaches[newSchool.assistantId];
      if (asst && !asst.isPlayer) {
        Legacy.closeStint(gameState, asst, newSchool, gameState.year, 'released');
        Legacy.recordRetiredCoach(gameState, asst, 'released'); // no coach ever vanishes (Phase 3)
        delete gameState.world.coaches[asst.id];
      }
      coach.role = 'Assistant';
      gameState.playerRole = 'Assistant';
      coach.schoolId = newSchool.id;
      coach.yearsAtSchool = 0;
      coach.hotSeat = 0;
      coach.hotSeatYears = 0; coach.podiumMissStreak = 0;
      newSchool.assistantId = coach.id;
      gameState.playerSchoolId = newSchool.id;
      window.XCD.engine.Portal.resetPlayerPortal(gameState, oldSchool.id, newSchool.id);
      Legacy.openStint(gameState, coach, newSchool, gameState.year + 1);
      Legacy.linkStaff(gameState, newSchool, gameState.year);

      gameState.training.overrides = {};
      gameState.training.mileageOverrides = {};
      gameState.culture.captains = { M: [], W: [] };
      gameState.recruiting.budgetLeft = Math.round(newSchool.budget.recruiting * 0.5);
      gameState.recruiting.board = { M: [], W: [] };
      gameState.lastPlayerMeetId = null;
      closeJobSearch(gameState);
      gameState.weeklyFlow.trainingConfirmed = true; // the head coach plans now

      gameState.career.stops = gameState.career.stops || [];
      gameState.career.stops.push({ school: newSchool.name, startYear: gameState.year + 1, role: 'Assistant' });

      gameState.logNews(`🔁 CAREER MOVE: You step down from the ${oldSchool.name} head job to run recruiting at ${newSchool.name} — betting a blue-blood springboard beats a hot seat.`);
      return { ok: true, message: `Welcome to the ${newSchool.name} staff!` };
    }

    // Assistant → bigger assistant seat (Update X.1): the program courted
    // the player to run its recruiting — a strict step up the same career
    // track. The old seat is backfilled so no program runs without a staff.
    if (offer && offer.assistantRole && gameState.isAssistant()) {
      const Legacy = window.XCD.engine.Legacy;
      const WG = window.XCD.engine.WorldGenerator;
      const oldSchool = gameState.getPlayerSchool();
      const newSchool = gameState.getSchool(schoolId);
      const coach = gameState.getPlayerCoach();
      const rng = new window.XCD.core.SeededRNG((gameState.seed + gameState.year * 43 + schoolId.length) >>> 0);

      Legacy.closeStint(gameState, coach, oldSchool, gameState.year, 'left');
      if (oldSchool.assistantId === coach.id) oldSchool.assistantId = null;
      const fill = WG.buildAssistant(rng, oldSchool);
      fill.age = rng.int(25, 40);
      fill.reputation = Utils.clamp(fill.reputation || 12, 3, 28);
      gameState.world.coaches[fill.id] = fill;
      oldSchool.assistantId = fill.id;
      Legacy.linkStaff(gameState, oldSchool, gameState.year);

      const displaced = newSchool.assistantId && gameState.world.coaches[newSchool.assistantId];
      if (displaced && !displaced.isPlayer) {
        Legacy.closeStint(gameState, displaced, newSchool, gameState.year, 'released');
        Legacy.recordRetiredCoach(gameState, displaced, 'released'); // no coach ever vanishes (Phase 3)
        delete gameState.world.coaches[displaced.id];
      }
      coach.schoolId = newSchool.id;
      coach.yearsAtSchool = 0;
      newSchool.assistantId = coach.id;
      gameState.playerSchoolId = newSchool.id;
      window.XCD.engine.Portal.resetPlayerPortal(gameState, oldSchool.id, newSchool.id);
      Legacy.openStint(gameState, coach, newSchool, gameState.year + 1);
      Legacy.linkStaff(gameState, newSchool, gameState.year);

      gameState.training.overrides = {};
      gameState.training.mileageOverrides = {};
      gameState.culture.captains = { M: [], W: [] };
      gameState.recruiting.budgetLeft = Math.round(newSchool.budget.recruiting * 0.5);
      gameState.recruiting.board = { M: [], W: [] };
      gameState.lastPlayerMeetId = null;
      closeJobSearch(gameState);
      gameState.weeklyFlow.trainingConfirmed = true; // still an assistant — the head coach plans

      gameState.career.stops = gameState.career.stops || [];
      gameState.career.stops.push({ school: newSchool.name, startYear: gameState.year + 1, role: 'Assistant' });

      gameState.logNews(`📶 CAREER MOVE: You leave ${oldSchool.name} for a bigger assistant post at ${newSchool.name} — a step up the recruiting ladder.`);
      return { ok: true, message: `Welcome to the ${newSchool.name} staff!` };
    }

    // Promotion from within: the assistant takes over their own program and
    // the head coach they out-rated steps aside (retiring if 62+, otherwise
    // into the free-agent pool). Recruiting, roster, and board carry over.
    if (gameState.isAssistant() && offer && offer.internal) {
      const Legacy = window.XCD.engine.Legacy;
      const school = gameState.getPlayerSchool();
      const coach = gameState.getPlayerCoach();
      Legacy.closeStint(gameState, coach, school, gameState.year, 'promoted', true);
      if (school.assistantId === coach.id) school.assistantId = null;
      Legacy.creditPromotion(gameState, coach, school, gameState.year);

      const head = school.coachId && gameState.world.coaches[school.coachId];
      let headLine = '';
      if (head && !head.isPlayer) {
        const retiring = (head.age || 45) >= 62;
        Legacy.closeStint(gameState, head, school, gameState.year, retiring ? 'retired' : 'fired');
        if (retiring) {
          Legacy.recordRetiredCoach(gameState, head, 'retired');
          delete gameState.world.coaches[head.id];
          headLine = ` ${head.fullName} retires.`;
        } else {
          head.schoolId = null;
          head.hotSeat = 0;
          head.hotSeatYears = 0; head.podiumMissStreak = 0;
          head.poolYears = 0;
          headLine = ` ${head.fullName} steps aside and enters the coaching market.`;
        }
      }
      coach.role = 'Head';
      gameState.playerRole = 'Head';
      window.XCD.engine.Coaching.convertAssistantPrestige(coach);
      school.coachId = coach.id;
      coach.yearsAtSchool = 0;
      coach.hotSeat = 0;
      coach.hotSeatYears = 0; coach.podiumMissStreak = 0;
      coach.seatTrack = null;
      Legacy.openStint(gameState, coach, school, gameState.year + 1);
      school.coachChangedYear = gameState.year;

      gameState.training.overrides = {};
      gameState.training.mileageOverrides = {};
      closeJobSearch(gameState);
      gameState.weeklyFlow.trainingConfirmed = false; // a head coach plans training

      gameState.career.stops = gameState.career.stops || [];
      gameState.career.stops.push({ school: school.name, startYear: gameState.year + 1, role: 'Head' });

      gameState.logNews(`🎉 PROMOTION: ${school.name} names you head coach — promoted from within after out-rating your boss.${headLine} Hire an assistant from the staff market (My Program → Staff).`);
      return { ok: true, message: `You're the head coach at ${school.name}!` };
    }

    // Assistant → head coach promotion: a distinct transition. The assistant
    // leaves no head-coaching vacancy behind, and takes over the new program
    // (its incumbent, if any, hits the market).
    if (gameState.isAssistant()) {
      const Legacy = window.XCD.engine.Legacy;
      const oldSchool = gameState.getPlayerSchool();
      const newSchool = gameState.getSchool(schoolId);
      const coach = gameState.getPlayerCoach();
      const rng = new window.XCD.core.SeededRNG((gameState.seed + gameState.year * 37 + schoolId.length) >>> 0);

      Legacy.closeStint(gameState, coach, oldSchool, gameState.year, 'promoted');
      if (oldSchool.assistantId === coach.id) oldSchool.assistantId = null;
      // Your old boss's coaching tree grows a branch (Update 6).
      Legacy.creditPromotion(gameState, coach, newSchool, gameState.year);

      const incumbent = newSchool.coachId && gameState.world.coaches[newSchool.coachId];
      if (incumbent && !incumbent.isPlayer) {
        Legacy.closeStint(gameState, incumbent, newSchool, gameState.year, 'fired');
        incumbent.schoolId = null;
        incumbent.hotSeat = 0;
        incumbent.hotSeatYears = 0; incumbent.podiumMissStreak = 0;
        incumbent.poolYears = 0;
      }
      coach.role = 'Head';
      gameState.playerRole = 'Head';
      // Assistant prestige does not transfer 1:1 into a head-coaching
      // reputation (Phase 13): the converted value reflects the résumé but
      // is always a step down — first-time head coaches prove themselves.
      window.XCD.engine.Coaching.convertAssistantPrestige(coach);
      newSchool.coachId = coach.id;
      coach.schoolId = newSchool.id;
      coach.yearsAtSchool = 0;
      coach.hotSeat = 0;
      coach.hotSeatYears = 0; coach.podiumMissStreak = 0;
      gameState.playerSchoolId = newSchool.id;
      window.XCD.engine.Portal.resetPlayerPortal(gameState, oldSchool.id, newSchool.id);
      Legacy.openStint(gameState, coach, newSchool, gameState.year + 1);
      newSchool.coachChangedYear = gameState.year;

      gameState.training.overrides = {};
      gameState.training.mileageOverrides = {};
      gameState.culture.captains = { M: [], W: [] };
      gameState.recruiting.budgetLeft = Math.round(newSchool.budget.recruiting * 0.5);
      gameState.lastPlayerMeetId = null;
      closeJobSearch(gameState);
      gameState.weeklyFlow.trainingConfirmed = false; // now a head coach — you plan again

      gameState.career.stops = gameState.career.stops || [];
      gameState.career.stops.push({ school: newSchool.name, startYear: gameState.year + 1, role: 'Head' });

      gameState.logNews(`🎉 PROMOTION: You leave your assistant post at ${oldSchool.name} to become head coach at ${newSchool.name} (${newSchool.conference})!`);
      return { ok: true, message: `You're the head coach at ${newSchool.name}!` };
    }
    const Legacy = window.XCD.engine.Legacy;
    const oldSchool = gameState.getPlayerSchool();
    const newSchool = gameState.getSchool(schoolId);
    const coach = gameState.getPlayerCoach();
    const rng = new window.XCD.core.SeededRNG((gameState.seed + gameState.year * 31 + schoolId.length) >>> 0);

    // Job-hopping (realism pass): walking out after a single season costs a
    // little standing — unless the program had already let you go.
    const pf = gameState.career && gameState.career.pendingFiring;
    const quickExit = (coach.yearsAtSchool || 0) === 0 && !(pf && pf.fromId === oldSchool.id);
    if (quickExit) coach.reputation = Utils.clamp((coach.reputation || 25) - 3, 1, 99);

    // Your departure opens a real vacancy behind you.
    Legacy.closeStint(gameState, coach, oldSchool, gameState.year, 'left');
    oldSchool.coachId = null;
    oldSchool.coachChangedYear = gameState.year;
    fillVacancy(gameState, oldSchool, rng, 0);

    // If the new chair somehow still has a sitting coach, they hit the market.
    const incumbent = newSchool.coachId && gameState.world.coaches[newSchool.coachId];
    if (incumbent) {
      Legacy.closeStint(gameState, incumbent, newSchool, gameState.year, 'fired');
      incumbent.schoolId = null;
      incumbent.hotSeat = 0;
    }
    newSchool.coachId = coach.id;
    coach.schoolId = newSchool.id;
    coach.yearsAtSchool = 0;
    // Hot Seat Reset (spec Part 2): pressure never follows a coach to a new
    // job. Reputation transfers; the seat starts Stable, and expectations
    // are recalculated against the new school only.
    coach.hotSeat = 0;
    coach.hotSeatYears = 0; coach.podiumMissStreak = 0;
    gameState.playerSchoolId = newSchool.id;
    window.XCD.engine.Portal.resetPlayerPortal(gameState, oldSchool.id, newSchool.id);
    Legacy.openStint(gameState, coach, newSchool, gameState.year + 1);
    newSchool.coachChangedYear = gameState.year;

    // Session state tied to the old program resets.
    gameState.training.overrides = {};
    gameState.training.mileageOverrides = {};
    gameState.culture.captains = { M: [], W: [] };
    gameState.recruiting.budgetLeft = Math.round(newSchool.budget.recruiting * 0.5); // mid-cycle move
    gameState.lastPlayerMeetId = null;
    closeJobSearch(gameState);

    gameState.career.stops = gameState.career.stops || [];
    gameState.career.stops.push({ school: newSchool.name, startYear: gameState.year + 1 });

    gameState.logNews(`🚨 COACHING MOVE: You leave ${oldSchool.name} for ${newSchool.name} (${newSchool.conference}). The rebuild begins.`);
    if (quickExit) gameState.logNews(`📉 One-and-done: leaving ${oldSchool.name} after a single season raises eyebrows around the sport — your reputation takes a small hit.`);
    // A few runners who trust you may follow you there.
    const followers = window.XCD.engine.Followers.openForMove(gameState, coach, oldSchool, newSchool);
    return { ok: true, message: `Welcome to ${newSchool.name}!`, followers: !!followers };
  }

  /*
   * Apply for a listed opening (spec: the player may pursue ANY chair).
   * The school's interest is the literal chance they hire you — fail the
   * roll and they go another direction: the chair fills with someone else
   * and the listing closes. The outcome is seeded per chair/year, so
   * re-clicking can't reroll a rejection. Direct offers (elite assistant
   * posts, assistant promotions) skip the roll — those schools courted YOU.
   */
  // The deterministic per-chair search draw: each opening quietly settled on
  // how strong a candidate it would take this cycle, so re-clicking Apply can
  // never reroll a rejection. Hired iff the draw clears the interest chance.
  function applicationRoll(gameState, schoolId) {
    let h = 0;
    for (let i = 0; i < schoolId.length; i++) h = ((h * 31) + schoolId.charCodeAt(i)) >>> 0;
    const rng = new window.XCD.core.SeededRNG((gameState.seed ^ (gameState.year * 131) ^ h) >>> 0);
    return rng.next();
  }

  function applyForJob(gameState, schoolId) {
    if (searchClosed(gameState)) {
      return { ok: false, message: 'You already accepted a position this offseason — the carousel reopens next cycle.' };
    }
    const market = gameState.jobOffers;
    const offer = market && market.offers.find((o) => o.schoolId === schoolId);
    if (!offer) return { ok: false, message: 'That opening is no longer listed.' };
    if (offer.assistantRole || market.promotion) return acceptOffer(gameState, schoolId);
    if (offer.rejected) return { ok: false, message: `${offer.schoolName} already went another direction.` };
    if (gameState.seasonPhase !== 'Offseason') {
      return { ok: false, message: 'The coaching market runs in the offseason.' };
    }
    if (applicationRoll(gameState, schoolId) < (offer.interest ?? 50) / 100) {
      return acceptOffer(gameState, schoolId);
    }
    // Passed over: the school hires someone else and the listing closes.
    offer.rejected = true;
    const school = gameState.getSchool(schoolId);
    const rng = new window.XCD.core.SeededRNG((gameState.seed + gameState.year * 977 + schoolId.length) >>> 0);
    fillVacancy(gameState, school, rng, 0);
    const hired = school.coachId && gameState.world.coaches[school.coachId];
    gameState.logNews(`Passed over: ${school.name} goes another direction${hired ? ` and hires ${hired.fullName}` : ''} — with ${offer.interest}% interest, your candidacy fell short.`);
    return {
      ok: false, rejected: true,
      message: `${school.name} went another direction${hired ? ` — they hired ${hired.fullName}` : ''}.`
    };
  }

  function declineOffers(gameState) {
    if (!gameState.jobOffers) return;
    gameState.logNews(`You turn down outside interest and recommit to ${gameState.getPlayerSchool().name}.`);
    // Turning everything down closes the market for this cycle — otherwise
    // the next new opening would rebuild the board (and re-trigger the
    // Available Jobs popup) a week later.
    closeJobSearch(gameState);
  }

  function expireOffers(gameState) {
    if (gameState.jobOffers &&
        (gameState.week > gameState.jobOffers.expiresWeek || gameState.year !== gameState.jobOffers.year)) {
      gameState.jobOffers = null;
    }
  }

  /* ---------------- The market ---------------- */
  function freeAgents(gameState) {
    return Object.values(gameState.world.coaches)
      .filter((c) => !c.isPlayer && !c.schoolId && c.role === 'Head');
  }

  /* ---------------- Candidate evaluation (Update 16) ---------------- *
   * Schools rank coaching candidates on merit, and candidates decide by their
   * own hidden ambition. The player's assistants run through this exact same
   * machinery — no special protection: if a program judges your coordinator
   * the best candidate, and their ambition says go, they leave.
   */
  function ambitionOf(coach) {
    return window.XCD.data.coachAmbition(coach && coach.ambition) ||
      { weightHC: 1, weightLateral: 1, prestigePull: 1, stay: 1 };
  }

  // How attractive `coach` is to a hiring `school`. Values what athletic
  // directors actually weigh: recruiting and development ability, career
  // success, recent team results, experience, and stature-to-job fit. Pass a
  // prebuilt schoolId→bestRank index to skip rescanning the polls per call.
  function candidateScore(gameState, coach, school, rankIndex) {
    const cr = coach.careerRecord || {};
    const rep = coach.reputation || 15;
    const total = window.XCD.engine.Coaching.divisionSize(gameState, school.division);
    let score = rep;
    score += (coach.recruiting || 55) * 0.18;   // recruiting ability
    score += (coach.training || 55) * 0.14;     // development ability
    score += Math.min(24, (cr.nationalTitles || 0) * 8 + (cr.conferenceTitles || 0) * 2); // career success
    score += Math.min(12, (cr.allAmericans || 0) * 0.5);   // producing national-caliber athletes
    const recent = rankIndex                                 // recent team success
      ? (rankIndex[coach.schoolId] && rankIndex[coach.schoolId] < 999 ? rankIndex[coach.schoolId] : null)
      : bestRankOf(gameState, coach.schoolId);
    if (recent !== null) {
      if (recent <= total * 0.05) score += 12;
      else if (recent <= total * 0.15) score += 7;
      else if (recent <= total * 0.4) score += 3;
    }
    score += Math.min(10, (cr.seasons || 0) * 0.5);         // experience
    score -= Math.abs(rep - school.prestige * 0.7) * 0.22;  // prestige fit
    return score;
  }

  // Does a candidate accept a HEAD-coaching promotion? A head job is a rung up
  // for almost anyone, but ambition still bends it: a Loyal coach in a good
  // spot may pass, a Prestige/Money chaser won't run a bottom-tier program
  // once established, and a Builder relishes a reclamation project.
  function acceptsHeadJob(coach, fromSchool, toSchool, rng) {
    const am = ambitionOf(coach);
    let p = 0.8 * am.weightHC / Math.max(0.5, am.stay);
    const step = (toSchool.prestige || 40) - (fromSchool ? (fromSchool.prestige || 40) * 0.6 : 22);
    p += Utils.clamp(step / 120, -0.25, 0.25) * am.prestigePull;
    if (am.prestigePull >= 1.3 && toSchool.prestige < 45 && (coach.reputation || 20) > 44) p *= 0.4;
    if (coach.ambition === 'builder' && toSchool.prestige < 58) p += 0.15;
    return rng.bool(Utils.clamp(p, 0.12, 0.97));
  }

  // Does a candidate accept a bigger ASSISTANT seat? More discretionary than a
  // head job — the pull comes from ambition and how much better the program is.
  function acceptsLateral(coach, fromSchool, toSchool, rng) {
    const am = ambitionOf(coach);
    let p = 0.55 * am.weightLateral / Math.max(0.5, am.stay);
    const step = (toSchool.prestige || 40) - (fromSchool ? (fromSchool.prestige || 40) : 40);
    p += Utils.clamp(step / 90, 0, 0.3) * am.prestigePull;
    if (coach.ambition === 'recruiter' && toSchool.prestige >= 72) p += 0.15; // elite recruiting draw
    return rng.bool(Utils.clamp(p, 0.1, 0.9));
  }

  // Does a sitting HEAD coach take a bigger head job? Usually — it is the
  // ladder — but the smaller the step and the stronger the pull to stay, the
  // more often the answer is no.
  const POACH_DEPTH = 3;
  function acceptsPoach(coach, fromSchool, toSchool, rng) {
    const am = ambitionOf(coach);
    const step = (toSchool.prestige || 40) - (fromSchool.prestige || 40);
    let p = 0.55 + Utils.clamp(step / 60, 0, 0.35) * am.prestigePull;
    p /= Math.max(0.7, am.stay);
    return rng.bool(Utils.clamp(p, 0.15, 0.97));
  }

  // The player just lost their coordinator (Update 16): a major offseason
  // event. Post the headline, flag it for the dashboard, and leave the seat
  // OPEN — the player replaces them from the hiring pool.
  function notePlayerAssistantDeparture(gameState, coach, destSchool, kind) {
    gameState.assistantDeparture = {
      year: gameState.year, coachName: coach.fullName,
      school: destSchool.name, kind
    };
    const verb = kind === 'head'
      ? `accepts the head coaching job at ${destSchool.name}`
      : `leaves for a bigger assistant post at ${destSchool.name}`;
    gameState.logNews(`📣 STAFF DEPARTURE: your assistant coach ${coach.fullName} ${verb}. Replace them from the staff market (My Program → Staff).`);
    if (window.XCD.engine.Events) window.XCD.engine.Events.emit(gameState, 'staff:assistantLeft', { name: coach.fullName, school: destSchool.name, kind });
  }

  /*
   * Fill one vacancy from the market. Chains are real: hiring a sitting
   * coach opens their old chair (depth-limited so the carousel settles).
   */
  function fillVacancy(gameState, school, rng, depth) {
    const Legacy = window.XCD.engine.Legacy;
    const rankIndex = {};
    if (gameState.rankings) {
      gameState.rankings.M.forEach((r) => { rankIndex[r.schoolId] = Math.min(rankIndex[r.schoolId] || 999, r.rank); });
      gameState.rankings.W.forEach((r) => { rankIndex[r.schoolId] = Math.min(rankIndex[r.schoolId] || 999, r.rank); });
    }

    // 1) Poach a sitting coach whose reputation outgrew their program —
    //    the natural ladder: DIII champion → DII → low-major → power
    //    conference → blue blood (division-agnostic by design).
    //    Chains run three deep, a near-lateral move is on the table (a coach
    //    will trade a job for a slightly better one), and the search looks
    //    past the single biggest name, so who lands where is hard to call.
    if (depth < POACH_DEPTH && school.prestige >= 40 && rng.bool(0.68)) {
      const targets = Object.values(gameState.world.schools)
        .filter((s) => {
          if (s.id === school.id || s.id === gameState.playerSchoolId) return false;
          if (s.prestige > school.prestige - 5) return false;
          const c = s.coachId && gameState.world.coaches[s.coachId];
          if (!c || c.isPlayer) return false;
          if (s.coachChangedYear === gameState.year) return false; // just hired — not moving again
          if (Legacy.hasLeftSchool(school, c.id)) return false; // never re-hire a coach who left (Update 19)
          return (c.reputation || 0) >= school.prestige * 0.65 - 5 || (rankIndex[s.id] || 999) <= 35;
        })
        .sort((a, b) => (gameState.world.coaches[b.coachId].reputation || 0) - (gameState.world.coaches[a.coachId].reputation || 0));
      // Court the shortlist in a shuffled order; ambition decides who says yes
      // (a Loyal coach in a good spot turns down a modest step up).
      const shortlist = rng.shuffle(targets.slice(0, 6));
      const from = shortlist.find((s) => acceptsPoach(gameState.world.coaches[s.coachId], s, school, rng));
      if (from) {
        const c = gameState.world.coaches[from.coachId];
        Legacy.closeStint(gameState, c, from, gameState.year, 'left');
        from.coachId = null;
        from.coachChangedYear = gameState.year;
        school.coachId = c.id;
        c.schoolId = school.id;
        c.yearsAtSchool = 0;
        c.hotSeat = 0;
        c.hotSeatYears = 0; c.podiumMissStreak = 0;
        Legacy.openStint(gameState, c, school, gameState.year);
        school.coachChangedYear = gameState.year;
        gameState.logNews(`POACHED: ${school.name} hires ${c.fullName} away from ${from.name} (${(c.reputationLevel || {}).label || 'rising name'}).`);
        // Their closest runners may follow them (only while the fall window is open).
        window.XCD.engine.Followers.cpuFollow(gameState, c, from, school);
        fillVacancy(gameState, from, rng, depth + 1);
        return c;
      }
    }

    // 1.5) Promote a strong assistant into the head chair — the natural
    //      career step. The program's own assistant gets first crack (internal
    //      promotion); otherwise a standout assistant elsewhere earns their
    //      first head job. Their old assistant seat is refilled by the
    //      assistant carousel afterward.
    if (depth < 2 && rng.bool(0.55)) {
      const readyBar = school.prestige * 0.5 - 8;
      const own = school.assistantId && gameState.world.coaches[school.assistantId];
      // The candidate board: the program's own coordinator (a continuity edge)
      // plus every ready assistant in the country — the player's included, on
      // exactly equal footing (Update 16). Schools rank on merit.
      const board = [];
      if (own && !own.isPlayer && (own.reputation || 0) >= readyBar && own.age >= 30) {
        board.push({ c: own, s: school, internal: true, score: candidateScore(gameState, own, school, rankIndex) + 6 });
      }
      Object.values(gameState.world.schools).forEach((s) => {
        if (s.id === school.id) return;
        const c = s.assistantId && gameState.world.coaches[s.assistantId];
        if (!c || c.isPlayer) return;
        if ((c.reputation || 0) < readyBar + 4 || c.age < 30) return;
        if (seasonsServed(gameState, c) < ASSISTANT_PROMOTION_MIN_SEASONS) return; // a season on staff first
        if (Legacy.hasLeftSchool(school, c.id)) return; // a program that lost them won't promote them back (Update 19)
        board.push({ c, s, internal: false, score: candidateScore(gameState, c, s, rankIndex) });
      });
      board.sort((a, b) => b.score - a.score);
      // Interview the shortlist; the first whose ambition says yes is hired.
      let pick = null;
      for (const cand of board.slice(0, 5)) {
        if (acceptsHeadJob(cand.c, cand.s, school, rng)) { pick = cand; break; }
      }
      if (pick) {
        const promo = pick.c, fromSchool = pick.s, internal = pick.internal;
        const wasPlayerAsst = fromSchool.id === gameState.playerSchoolId && fromSchool.assistantId === promo.id;
        if (fromSchool.assistantId === promo.id) fromSchool.assistantId = null;
        // An internal promotion keeps the coach at the same program, so it is
        // NOT a departure — don't stamp them onto their own former-staff ledger
        // (Update 20). Only a promotion OUT of another program is a departure.
        Legacy.closeStint(gameState, promo, fromSchool, gameState.year, 'promoted', internal);
        // The boss they leave behind earns a branch on the coaching tree.
        Legacy.creditPromotion(gameState, promo, school, gameState.year);
        promo.role = 'Head'; // set before openStint so the program ledger records it
        // Promotion converts (and reduces) assistant prestige (Phase 13).
        window.XCD.engine.Coaching.convertAssistantPrestige(promo);
        promo.schoolId = school.id;
        promo.yearsAtSchool = 0;
        promo.hotSeat = 0;
        promo.hotSeatYears = 0; promo.podiumMissStreak = 0;
        school.coachId = promo.id;
        Legacy.openStint(gameState, promo, school, gameState.year);
        school.coachChangedYear = gameState.year;
        gameState.logNews(`${school.name} promotes ${promo.fullName} to head coach${internal ? ' from within the staff' : ' — a first big break out of ' + fromSchool.name}.`);
        if (wasPlayerAsst) notePlayerAssistantDeparture(gameState, promo, school, 'head');
        return promo;
      }
    }

    // 2) The free-agent pool: fired coaches wait for the phone to ring — but
    //    never from the program that just let them go (Update 19). A "second
    //    act" is always somewhere new.
    const pool = freeAgents(gameState)
      .filter((c) => (c.reputation || 0) >= school.prestige * 0.45 - 10 && !Legacy.hasLeftSchool(school, c.id))
      .sort((a, b) => (b.reputation || 0) - (a.reputation || 0));
    if (pool.length && rng.bool(0.7)) {
      const c = pool[rng.int(0, Math.min(1, pool.length - 1))];
      school.coachId = c.id;
      c.schoolId = school.id;
      c.yearsAtSchool = 0;
      c.hotSeat = 0;
      Legacy.openStint(gameState, c, school, gameState.year);
      school.coachChangedYear = gameState.year;
      gameState.logNews(`SECOND ACT: ${school.name} gives ${c.fullName} another shot at a head job.`);
      return c;
    }

    // 3) Promote an unknown assistant — everyone's career starts somewhere.
    // Fresh coaches enter the profession young (25-40), per Update 3.
    const replacement = window.XCD.engine.WorldGenerator.buildReplacementCoach(rng, school);
    replacement.age = rng.int(25, 40);
    replacement.reputation = Utils.clamp(replacement.reputation || 15, 3, 30); // an unknown, by definition
    replacement.stints = [];
    gameState.world.coaches[replacement.id] = replacement;
    school.coachId = replacement.id;
    replacement.schoolId = school.id;
    Legacy.openStint(gameState, replacement, school, gameState.year);
    school.coachChangedYear = gameState.year;
    if (newsworthy(gameState, school)) gameState.logNews(`${school.name} promotes ${replacement.fullName} to head coach — a first big break.`);
    return replacement;
  }

  /*
   * The offseason carousel, run at the year rollover (after coach aging).
   *  - Retirements: certain at the coach's retirement age (75+), and
   *    increasingly likely every year from 60 on.
   *  - Vacancies (from firings + retirements + moves) get filled.
   *  - Free agents nobody calls eventually retire quietly.
   */
  function runCarousel(gameState, rng) {
    const Legacy = window.XCD.engine.Legacy;

    // Retirements
    Object.values(gameState.world.schools).forEach((school) => {
      const coach = school.coachId && gameState.world.coaches[school.coachId];
      if (!coach || coach.isPlayer) return;
      // Some coaches retire earlier than their clock (Update 3): a small,
      // age-scaled chance from the late 60s on — burnout, health, a good
      // stopping point. Most still coach until 75+.
      // The window opens at 60 and widens every year, so a chair is rarely
      // held into a coach's seventies.
      const earlyRetire = coach.age >= 60 && rng.bool(Math.min(0.24, (coach.age - 59) * 0.022));
      if (coach.age >= coach.retireAge || earlyRetire) {
        Legacy.closeStint(gameState, coach, school, gameState.year, 'retired');
        Legacy.recordRetiredCoach(gameState, coach, 'retired');
        delete gameState.world.coaches[coach.id];
        school.coachId = null;
        school.coachChangedYear = gameState.year;
        gameState.logNews(`RETIREMENT: ${coach.fullName} steps away at ${coach.age} after ${coach.careerRecord.seasons || 'many'} seasons (${coach.careerRecord.nationalTitles} national titles).`);
      }
    });

    // Fill every open chair, biggest jobs first (so the ladder cascades).
    Object.values(gameState.world.schools)
      .filter((s) => !s.coachId || !gameState.world.coaches[s.coachId])
      .sort((a, b) => b.prestige - a.prestige)
      .forEach((school) => { fillVacancy(gameState, school, rng, 0); });

    // The pool thins: no calls for years, or simply time to go.
    freeAgents(gameState).forEach((c) => {
      c.poolYears = (c.poolYears || 0) + 1;
      if (c.age >= c.retireAge || c.poolYears >= 3) {
        Legacy.recordRetiredCoach(gameState, c, c.age >= c.retireAge ? 'retired' : 'faded');
        delete gameState.world.coaches[c.id];
      }
    });
  }

  /* ---------------- Assistant carousel (Update 6, Phase 3) ----------- *
   * Assistant coaches are living careers, not static names. Every offseason
   * (after the head-coach carousel, which may have promoted some of them):
   *   - aging assistants retire,
   *   - a few weak/stagnant assistants are let go,
   *   - standout assistants step up to bigger assistant jobs, and
   *   - every program that ends up without an assistant hires a fresh one,
   * so the assistant ranks stay full and the ecosystem keeps churning.
   */
  /* ---------------- Assistant retention (realism pass) ---------------- *
   * Assistants settle in before they move on: a bigger assistant job needs
   * two seasons served (unless the program is a much bigger one), a first
   * head job one. Seasons served counts the season just finished during the
   * offseason, when yearsAtSchool has not ticked over yet.
   */
  const ASSISTANT_LATERAL_MIN_SEASONS = 2;
  const ASSISTANT_LATERAL_BIG_JUMP = 20;
  const ASSISTANT_PROMOTION_MIN_SEASONS = 1;
  function seasonsServed(gameState, c) {
    const yrs = c.yearsAtSchool || 0;
    return gameState.seasonPhase === 'Offseason' ? yrs + 1 : yrs;
  }
  // A stable 0-1 draw per coach and year: decisions that must not all land
  // in the same season (and must not shift the carousel's rng sequence).
  function coachYearDraw(gameState, c, salt) {
    const key = c.id + ':' + gameState.year + ':' + salt;
    let h = 0;
    for (let i = 0; i < key.length; i++) h = ((h * 31) + key.charCodeAt(i)) >>> 0;
    return new window.XCD.core.SeededRNG((gameState.seed ^ h) >>> 0).next();
  }
  // Recruiting accountability: a coordinator is judged on the average of their
  // last three classes. Released only on a clear miss (classes averaging 50%+
  // worse than the program's target rank), and even then the call comes in a
  // given offseason only about a third of the time — so staffs don't all turn
  // over at once.
  const RECRUITING_GAP_FIRE = 0.5;
  const RECRUITING_FIRE_CHANCE = 0.35;
  // The class ledger keeps each division's top 60: a class outside it is
  // known only to rank 61st or worse, so that is what it is judged as.
  const UNRANKED_CLASS_RANK = 61;

  function runAssistantCarousel(gameState, rng) {
    const Legacy = window.XCD.engine.Legacy;
    const WG = window.XCD.engine.WorldGenerator;
    // A single poll snapshot for candidate scoring (recent team success).
    const rankIndex = {};
    if (gameState.rankings) {
      gameState.rankings.M.forEach((r) => { rankIndex[r.schoolId] = Math.min(rankIndex[r.schoolId] || 999, r.rank); });
      gameState.rankings.W.forEach((r) => { rankIndex[r.schoolId] = Math.min(rankIndex[r.schoolId] || 999, r.rank); });
    }

    // Whether the player runs their own staff (a head coach). When they do,
    // their coordinator is fair game for the carousel — no protection — and a
    // departure leaves the seat OPEN for the player to fill from the pool.
    const playerHeadSchoolId = !gameState.isAssistant() ? gameState.playerSchoolId : null;

    // The recruiting classes that just signed (same cycle the reputation pass
    // grades), keyed by within-division rank — the assistant is the program's
    // recruiting coordinator, so a class that lands well outside expectations
    // is a mark against them (user request: assistants can be fired for
    // repeatedly failing to land a good class).
    const classRank = {};
    ((gameState.history.recruitingClasses || {})[gameState.year - 1] || [])
      .forEach((c) => { classRank[c.schoolId] = c.divisionRank; });
    // The division-rank a program of a given prestige is expected to recruit
    // to. Genuinely small programs aren't judged on recruiting rankings.
    const expectedClassRank = (prestige) => prestige >= 80 ? 8 : prestige >= 65 ? 18
      : prestige >= 50 ? 35 : prestige >= 38 ? 55 : null;

    // 1) Retirements + firings.
    Object.values(gameState.world.schools).forEach((school) => {
      const asst = school.assistantId && gameState.world.coaches[school.assistantId];
      if (!asst || asst.isPlayer) return;
      const playerAsst = school.id === playerHeadSchoolId;

      const earlyRetire = asst.age >= 63 && rng.bool(Math.min(0.12, (asst.age - 62) * 0.02));
      if (asst.age >= (asst.retireAge || 75) || earlyRetire) {
        Legacy.closeStint(gameState, asst, school, gameState.year, 'retired');
        Legacy.recordRetiredCoach(gameState, asst, 'retired');
        delete gameState.world.coaches[asst.id];
        school.assistantId = null;
        if (playerAsst) {
          gameState.assistantDeparture = { year: gameState.year, coachName: asst.fullName, school: null, kind: 'retired' };
          gameState.logNews(`📣 STAFF DEPARTURE: your assistant coach ${asst.fullName} retires after ${asst.careerRecord.seasons || 'many'} seasons. Hire a replacement from the staff market (My Program → Staff).`);
          if (window.XCD.engine.Events) window.XCD.engine.Events.emit(gameState, 'staff:assistantLeft', { name: asst.fullName, school: null, kind: 'retired' });
        }
        return;
      }

      // Recruiting accountability (user request): track consecutive seasons the
      // coordinator's class fell short of the program's recruiting expectation.
      const exp = expectedClassRank(school.prestige || 0);
      if (exp != null) {
        const dr = classRank[school.id] || 999; // no ranked class at all = poor
        asst.poorRecruitingYears = dr > exp ? (asst.poorRecruitingYears || 0) + 1 : 0;
        // How far off the target this class landed (0 = on target or better).
        const gap = Utils.clamp((Math.min(dr, UNRANKED_CLASS_RANK) - exp) / exp, 0, 2);
        asst.classGaps = (asst.classGaps || []).concat(Math.round(gap * 100) / 100).slice(-3);
      } else {
        asst.poorRecruitingYears = 0;
        asst.classGaps = [];
      }
      // A clear three-class miss can end a CPU coordinator's tenure.
      const gaps = asst.classGaps || [];
      const avgGap = gaps.length >= 3 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;
      if (!playerAsst && avgGap >= RECRUITING_GAP_FIRE &&
          coachYearDraw(gameState, asst, 'recruit') < RECRUITING_FIRE_CHANCE) {
        Legacy.closeStint(gameState, asst, school, gameState.year, 'released');
        Legacy.recordRetiredCoach(gameState, asst, 'released');
        delete gameState.world.coaches[asst.id];
        school.assistantId = null;
        if ((school.prestige || 0) >= 60) {
          gameState.logNews(`Staff shake-up: ${school.name} parts with recruiting coordinator ${asst.fullName} after three underwhelming classes.`);
        }
        return;
      }
      // The player controls their own staff, but the program makes its concern
      // known when the coordinator's recruiting keeps lagging.
      if (playerAsst && (asst.poorRecruitingYears || 0) >= 2) {
        gameState.logNews(`⚠️ Your assistant ${asst.fullName}'s recruiting classes have lagged expectations ${asst.poorRecruitingYears} years running — a change at coordinator is worth considering (My Program → Staff).`);
      }

      // Programs churn staff: a weak, stagnating assistant is occasionally let
      // go. The player makes their own firing calls, so never auto-fire theirs.
      if (!playerAsst && (asst.reputation || 0) < 18 && asst.age >= 34 && rng.bool(0.12)) {
        Legacy.closeStint(gameState, asst, school, gameState.year, 'released');
        Legacy.recordRetiredCoach(gameState, asst, 'released'); // history keeps every career (Phase 3)
        delete gameState.world.coaches[asst.id]; // assistants don't pool as free agents
        school.assistantId = null;
      }
    });

    // 2) Upward lateral moves: a standout assistant fills an open assistant
    //    seat at a bigger program, leaving their old seat to be regenerated —
    //    so an assistant who leaves a program genuinely TAKES a job at another
    //    program (Update 20), and (per the former-staff ledger) never boomerangs
    //    back to the program they left in the same offseason. The mobility
    //    reaches down past the blue bloods into the mid-major tier so these
    //    moves happen across the whole ladder, not only at the very top. The
    //    player's coordinator is a candidate like any other (Update 16) — if a
    //    bigger program judges them the best fit and their ambition says go,
    //    they leave, and the player must replace them.
    Object.values(gameState.world.schools)
      .filter((s) => (!s.assistantId || !gameState.world.coaches[s.assistantId]) && s.prestige >= 45)
      .sort((a, b) => b.prestige - a.prestige)
      .forEach((school) => {
        if (school.assistantId && gameState.world.coaches[school.assistantId]) return;
        if (school.id === gameState.playerSchoolId) return; // the player fills their OWN opening manually
        if (!rng.bool(0.5)) return;
        const cands = Object.values(gameState.world.schools)
          .filter((s) => s.prestige < school.prestige - 8 &&
            s.assistantId && gameState.world.coaches[s.assistantId])
          .map((s) => ({ s, c: gameState.world.coaches[s.assistantId] }))
          .filter(({ c, s }) => !c.isPlayer && (c.reputation || 0) >= school.prestige * 0.4 &&
            !Legacy.hasLeftSchool(school, c.id) && // no returns to a program they left (Update 19)
            // settled in first: two seasons, unless it's a much bigger program
            (seasonsServed(gameState, c) >= ASSISTANT_LATERAL_MIN_SEASONS ||
              school.prestige >= s.prestige + ASSISTANT_LATERAL_BIG_JUMP))
          .map((x) => ({ ...x, score: candidateScore(gameState, x.c, school, rankIndex) }))
          .sort((a, b) => b.score - a.score);
        if (!cands.length) return;
        // Court the shortlist; the first whose ambition says yes takes it.
        let choice = null;
        for (const cand of cands.slice(0, 4)) {
          if (acceptsLateral(cand.c, cand.s, school, rng)) { choice = cand; break; }
        }
        if (!choice) return;
        const from = choice.s, c = choice.c;
        const wasPlayerAsst = from.id === playerHeadSchoolId;
        from.assistantId = null;
        Legacy.closeStint(gameState, c, from, gameState.year, 'left'); // stamps from.formerCoachIds — no return
        c.schoolId = school.id;
        c.yearsAtSchool = 0;
        c.classGaps = []; c.poorRecruitingYears = 0; // judged on their classes here
        school.assistantId = c.id;
        Legacy.openStint(gameState, c, school, gameState.year);
        gameState.logNews(`${c.fullName} lands a bigger assistant job at ${school.name}, leaving ${from.name}.`);
        if (wasPlayerAsst) notePlayerAssistantDeparture(gameState, c, school, 'lateral');
      });

    // 2b) Elite staffs raid smaller programs' HEAD coaches: a blue blood with
    //     an open coordinator seat sometimes talks a proven small-program
    //     head coach into joining its staff — the same move the player can
    //     make from the staff market. The chair they leave opens for real and
    //     is filled through the head-coach carousel (chains and all).
    Object.values(gameState.world.schools)
      .filter((s) => (!s.assistantId || !gameState.world.coaches[s.assistantId]) &&
        s.prestige >= 78 && s.id !== gameState.playerSchoolId)
      .sort((a, b) => b.prestige - a.prestige)
      .forEach((school) => {
        if (!rng.bool(0.3)) return;
        const gap = window.XCD.engine.Coaching.STAFF_HEAD_GAP || 22;
        const cands = Object.values(gameState.world.schools)
          .filter((s) => s.id !== gameState.playerSchoolId && s.prestige <= school.prestige - gap - 6)
          .map((s) => ({ s, c: s.coachId && gameState.world.coaches[s.coachId] }))
          .filter(({ c, s }) => c && !c.isPlayer && (c.age || 45) < 58 &&
            s.coachChangedYear !== gameState.year &&
            (c.reputation || 0) >= school.prestige * 0.3 && (c.reputation || 0) <= school.prestige * 0.75 &&
            (c.reputation || 0) < (window.XCD.engine.Coaching.STAFF_HEAD_REP_MAX || 75) && // stature: never a 75+ head coach
            !['loyal', 'careerBuilder', 'builder'].includes(c.ambition) &&
            !Legacy.hasLeftSchool(school, c.id))
          .sort((a, b) => b.c.overallRating - a.c.overallRating);
        if (!cands.length) return;
        const { s: from, c } = cands[rng.int(0, Math.min(4, cands.length - 1))];
        Legacy.closeStint(gameState, c, from, gameState.year, 'left');
        from.coachId = null;
        from.coachChangedYear = gameState.year;
        c.role = 'Assistant';
        c.reputation = Math.min(c.reputation || 0, 92);
        c.schoolId = school.id;
        c.yearsAtSchool = 0;
        c.hotSeat = 0;
        c.hotSeatYears = 0; c.podiumMissStreak = 0;
        c.origin = `Former head coach at ${from.name}`;
        school.assistantId = c.id;
        Legacy.openStint(gameState, c, school, gameState.year);
        gameState.logNews(`STAFF COUP: ${c.fullName} gives up the head job at ${from.name} to join the ${school.name} staff.`);
        fillVacancy(gameState, from, rng, 1);
      });

    // 3) Regenerate: every program must have an assistant coach — except the
    //    player's own program when they're a head coach. A vacancy there is a
    //    strategic decision for the player to resolve from the hiring pool, so
    //    it stays open rather than auto-filling with a generic name (Update 16).
    Object.values(gameState.world.schools).forEach((school) => {
      if (school.assistantId && gameState.world.coaches[school.assistantId]) return;
      if (school.id === playerHeadSchoolId) return; // the player hires their own replacement
      const asst = WG.buildAssistant(rng, school);
      asst.age = rng.int(25, 40); // new assistants enter the profession young
      asst.reputation = Utils.clamp(asst.reputation || 12, 3, 28);
      asst.yearsAtSchool = 0;
      asst.careerRecord.seasons = 0;
      asst.stints = [{ schoolId: school.id, school: school.name, division: school.division || 'DI', startYear: gameState.year, endYear: null }];
      gameState.world.coaches[asst.id] = asst;
      school.assistantId = asst.id;
    });

    // 4) Coaching-tree bookkeeping (Update 6): whoever the head coach is now,
    //    the assistant works for them — mentors and workedFor timelines stay
    //    current no matter how the carousel shuffled the chairs above.
    Object.values(gameState.world.schools).forEach((school) => {
      Legacy.linkStaff(gameState, school, gameState.year);
    });

    // Trim dead ids out of the per-program former-staff ledgers (Update 19).
    Legacy.pruneFormerStaff(gameState);
  }

  /* ---------------- Legacy Dynasty Mode (Update 6, Section 1) -------- *
   * Retirement never ends the dynasty. The player's coach retires into the
   * permanent record books (coach registry + the dynasty's own lineage
   * ledger), the world keeps living, and a brand-new coach — created through
   * the same wizard — picks up the whistle at any program. Centuries of
   * seasons, one continuous world.
   */
  function canRetire(gameState) {
    return gameState.seasonPhase === 'Offseason';
  }

  /*
   * The player's coach retires: the career is sealed into the permanent
   * registry and into the dynasty's own lineage ledger (viewable forever on
   * My Career), and the chair is emptied. Shared by both retirements: a
   * successor coach (retireAndSucceed) or a new runner (retireIntoAthlete).
   */
  function sealPlayerCoach(gameState, old, oldSchool, year = gameState.year) {
    const Legacy = window.XCD.engine.Legacy;
    Legacy.closeStint(gameState, old, oldSchool, year, 'retired');
    Legacy.recordRetiredCoach(gameState, old, 'retired');
    const registryEntry = gameState.history.coachRegistry[gameState.history.coachRegistry.length - 1];
    gameState.history.playerCareers = gameState.history.playerCareers || [];
    gameState.history.playerCareers.push({
      ...JSON.parse(JSON.stringify(registryEntry)),
      hometown: old.hometown || '',
      almaMater: old.almaMater || '',
      retiredYear: year,
      // Athlete Career: a coach who started as your runner keeps that record.
      formerRunner: old.formerRunner ? JSON.parse(JSON.stringify(old.formerRunner)) : null,
      dynastyCareer: JSON.parse(JSON.stringify(gameState.career))
    });
    // The tutorial belongs to the dynasty's first coach alone (Update 15):
    // a successor never sees the origin story or the first-season tips.
    gameState.tutorial = null;
    if (old.role === 'Assistant') {
      if (oldSchool.assistantId === old.id) oldSchool.assistantId = null;
    } else if (oldSchool.coachId === old.id) {
      oldSchool.coachId = null;
      oldSchool.coachChangedYear = year;
    }
    delete gameState.world.coaches[old.id];
    const cr = old.careerRecord || {};
    gameState.logNews(`🏁 END OF AN ERA: ${old.fullName} retires after ${cr.seasons || 0} season${cr.seasons === 1 ? '' : 's'} — ${cr.nationalTitles || 0} national title${cr.nationalTitles === 1 ? '' : 's'}, ${cr.conferenceTitles || 0} conference title${cr.conferenceTitles === 1 ? '' : 's'}. The career enters the record books; the world keeps turning.`);
  }

  /*
   * One atomic operation: seal the old career, install the successor.
   * Nothing else about the world resets — that is the whole point.
   */
  function retireAndSucceed(gameState, spec, newSchoolId) {
    const Legacy = window.XCD.engine.Legacy;
    const WG = window.XCD.engine.WorldGenerator;
    const M = window.XCD.models;
    const D = window.XCD.data;
    const old = gameState.getPlayerCoach();
    const oldSchool = gameState.getPlayerSchool();
    const newSchool = gameState.getSchool(newSchoolId);
    if (!old || !oldSchool || !newSchool) return { ok: false, message: 'Succession failed: missing coach or school.' };
    if (!canRetire(gameState)) return { ok: false, message: 'Coaches announce retirement in the offseason.' };
    const year = gameState.year;
    const rng = new window.XCD.core.SeededRNG((gameState.seed ^ (year * 2654435761)) >>> 0);

    // 1) The retirement.
    sealPlayerCoach(gameState, old, oldSchool);

    // 2) The successor takes their first job.
    const isAssistant = spec.startRole === 'Assistant';
    if (!isAssistant) {
      const incumbent = newSchool.coachId && gameState.world.coaches[newSchool.coachId];
      if (incumbent) {
        Legacy.closeStint(gameState, incumbent, newSchool, year, 'fired');
        incumbent.schoolId = null;
        incumbent.hotSeat = 0;
        incumbent.hotSeatYears = 0; incumbent.podiumMissStreak = 0;
        incumbent.poolYears = 0; // hits the open market, not oblivion
        gameState.logNews(`${newSchool.name} moves on from ${incumbent.fullName} to hand the program to a new voice.`);
      }
      newSchool.coachId = null;
    } else {
      const asst = newSchool.assistantId && gameState.world.coaches[newSchool.assistantId];
      if (asst && !asst.isPlayer) {
        Legacy.closeStint(gameState, asst, newSchool, year, 'released');
        Legacy.recordRetiredCoach(gameState, asst, 'released'); // history keeps every career (Phase 3)
        delete gameState.world.coaches[asst.id];
      }
      newSchool.assistantId = null;
    }

    const arch = (D.COACH_ARCHETYPES || []).find((a) => a.key === spec.archetype) || { key: 'Developer', rating: 'training' };
    const successor = new M.Coach({
      firstName: spec.first || 'Alex',
      lastName: spec.last || 'Carter',
      age: Utils.clamp(Math.round(spec.age || (isAssistant ? 30 : 34)), 26, 60),
      hometown: spec.hometown || '',
      almaMater: spec.almaMater || '',
      archetype: arch.key,
      portrait: spec.portrait || '🧢',
      gender: spec.gender === 'W' ? 'W' : 'M',
      appearance: (spec.appearance && spec.appearance.skin !== undefined)
        ? { ...spec.appearance, gender: spec.gender === 'W' ? 'W' : 'M' } : null,
      recruiting: 50, training: 50, peaking: 50, culture: 50,
      trainingPhilosophy: (D.trainingPhilosophy(spec.trainingPhilosophy) || {}).key || 'balanced',
      racePhilosophy: (D.racePhilosophy(spec.racePhilosophy) || {}).key || 'even',
      schoolId: newSchool.id,
      role: isAssistant ? 'Assistant' : 'Head',
      isPlayer: true,
      yearsAtSchool: 0
    });
    successor[arch.rating] = 64;
    if (isAssistant) successor.recruiting = Math.max(successor.recruiting, 58);
    successor.reputation = isAssistant ? 12 : 20; // a fresh name, whatever the predecessor built
    gameState.world.coaches[successor.id] = successor;
    gameState.playerCoachId = successor.id;
    gameState.playerRole = isAssistant ? 'Assistant' : 'Head';
    gameState.playerSchoolId = newSchool.id;
    if (isAssistant) newSchool.assistantId = successor.id;
    else { newSchool.coachId = successor.id; newSchool.coachChangedYear = year; }
    Legacy.openStint(gameState, successor, newSchool, year + 1);

    // 3) The world never stalls: whatever the old program lost is refilled
    //    from the real market (which may cascade, as always).
    if (!oldSchool.coachId || !gameState.world.coaches[oldSchool.coachId]) {
      fillVacancy(gameState, oldSchool, rng, 0);
    }
    if (!oldSchool.assistantId || !gameState.world.coaches[oldSchool.assistantId]) {
      const asst = WG.buildAssistant(rng, oldSchool);
      asst.age = rng.int(25, 40);
      asst.reputation = Utils.clamp(asst.reputation || 12, 3, 28);
      asst.yearsAtSchool = 0;
      asst.careerRecord.seasons = 0;
      asst.stints = [{ schoolId: oldSchool.id, school: oldSchool.name, division: oldSchool.division || 'DI', startYear: year, endYear: null }];
      gameState.world.coaches[asst.id] = asst;
      oldSchool.assistantId = asst.id;
    }
    // A head-coach successor also needs a staff under them.
    if (!isAssistant && (!newSchool.assistantId || !gameState.world.coaches[newSchool.assistantId])) {
      const asst = WG.buildAssistant(rng, newSchool);
      gameState.world.coaches[asst.id] = asst;
      newSchool.assistantId = asst.id;
    }

    // The head-coaching carousel above can promote an assistant out of another
    // program to fill a vacancy; make sure no school is left without a
    // coordinator once the dust settles, so a succession never leaves the world
    // short-staffed (the assistant carousel would otherwise backfill later).
    Object.values(gameState.world.schools).forEach((s) => {
      if (s.assistantId && gameState.world.coaches[s.assistantId]) return;
      const a = WG.buildAssistant(rng, s);
      a.age = rng.int(25, 42);
      a.reputation = Utils.clamp(a.reputation || 12, 3, 30);
      a.yearsAtSchool = 0;
      if (a.careerRecord) a.careerRecord.seasons = 0;
      a.stints = [{ schoolId: s.id, school: s.name, division: s.division || 'DI', startYear: year, endYear: null }];
      gameState.world.coaches[a.id] = a;
      s.assistantId = a.id;
    });

    // The predecessor's transfer points and portal pursuits retire with
    // them — the successor starts the window with their own budget.
    window.XCD.engine.Portal.resetPlayerPortal(gameState, oldSchool.id, newSchool.id);

    // 4) A fresh personal ledger — the dynasty's history is untouched.
    gameState.career = {
      seasons: 0, conferenceTitles: 0, nationalTitles: 0,
      nationalsAppearances: 0, podiums: 0, bestFinish: null, awards: [],
      stops: [{ school: newSchool.name, startYear: year + 1, role: gameState.playerRole }]
    };
    gameState.training.M = D.DEFAULT_WEEK_PLAN.slice();
    gameState.training.W = D.DEFAULT_WEEK_PLAN.slice();
    // A new program starts on plans that follow the calendar (until edited).
    window.XCD.engine.Training.startAutoPlans(gameState);
    gameState.training.overrides = {};
    gameState.training.mileage = { M: D.MILEAGE.DEFAULT.M, W: D.MILEAGE.DEFAULT.W };
    gameState.training.mileageOverrides = {};
    gameState.training.lineup = { M: { mode: 'season', ids: [], v: 2 }, W: { mode: 'season', ids: [], v: 2 } };
    gameState.culture.captains = { M: [], W: [] };
    gameState.recruiting.board = { M: [], W: [] };
    gameState.recruiting.auto = false;
    gameState.recruiting.budgetLeft = Math.round(newSchool.budget.recruiting * 0.5);
    gameState.lastPlayerMeetId = null;
    gameState.jobOffers = null;
    gameState.weeklyFlow.trainingConfirmed = !gameState.controlsTraining();

    // Coaching-tree bookkeeping for both staffs touched by the succession.
    Legacy.linkStaff(gameState, oldSchool, year);
    Legacy.linkStaff(gameState, newSchool, year);

    gameState.logNews(`🌅 A NEW ERA: ${successor.fullName} ${isAssistant ? `joins ${newSchool.name} as recruiting coordinator` : `takes over as head coach at ${newSchool.name}`}. The dynasty continues.`);
    return { ok: true, retired: old.fullName, successor: successor.fullName };
  }

  /* ---------------- Retire into an Athlete Career ---------------- *
   * The other way to retire: instead of a successor coach, the player starts
   * over as a high-school senior in the same world. The choice is made in
   * the offseason; the coach finishes the year, and at the rollover the
   * career is sealed and the runner's senior fall begins (week 1 is when
   * every high-school season starts). Until then it can be called off.
   */
  function requestAthleteRetirement(gameState, spec) {
    if (gameState.isAthlete()) return { ok: false, message: 'Only a coach can retire.' };
    if (!gameState.getPlayerCoach()) return { ok: false, message: 'No coach to retire.' };
    if (!canRetire(gameState)) return { ok: false, message: 'Coaches announce retirement in the offseason.' };
    gameState.pendingAthlete = { spec: JSON.parse(JSON.stringify(spec)), y: gameState.year, w: gameState.week };
    const coach = gameState.getPlayerCoach();
    gameState.logNews(`🏁 ${coach.fullName} announces a retirement at the end of the ${gameState.year} season.`);
    return { ok: true };
  }

  function cancelAthleteRetirement(gameState) {
    if (!gameState.pendingAthlete) return { ok: false };
    gameState.pendingAthlete = null;
    const coach = gameState.getPlayerCoach();
    if (coach) gameState.logNews(`${coach.fullName} changes course and will coach another season.`);
    return { ok: true };
  }

  // At the rollover (GameState.advanceWeek, right after rolloverYear).
  function retireIntoAthlete(gameState) {
    const pend = gameState.pendingAthlete;
    if (!pend || gameState.isAthlete()) return { ok: false };
    const Legacy = window.XCD.engine.Legacy;
    const WG = window.XCD.engine.WorldGenerator;
    const D = window.XCD.data;
    const year = gameState.year;
    const rng = new window.XCD.core.SeededRNG((gameState.seed ^ (year * 2654435761) ^ 0xA7E1) >>> 0);
    const old = gameState.getPlayerCoach();
    const oldSchool = gameState.getPlayerSchool();
    const retired = old ? old.fullName : null;

    if (old && oldSchool) {
      // The season just ended was the coach's last.
      sealPlayerCoach(gameState, old, oldSchool, pend.y || year - 1);
      // The program the coach left is staffed for the new season.
      if (!oldSchool.coachId || !gameState.world.coaches[oldSchool.coachId]) fillVacancy(gameState, oldSchool, rng, 0);
      Object.values(gameState.world.schools).forEach((s) => {
        if (s.assistantId && gameState.world.coaches[s.assistantId]) return;
        const a = WG.buildAssistant(rng, s);
        a.age = rng.int(25, 42);
        a.reputation = Utils.clamp(a.reputation || 12, 3, 30);
        a.yearsAtSchool = 0;
        if (a.careerRecord) a.careerRecord.seasons = 0;
        a.stints = [{ schoolId: s.id, school: s.name, division: s.division || 'DI', startYear: year, endYear: null }];
        gameState.world.coaches[a.id] = a;
        s.assistantId = a.id;
      });
      window.XCD.engine.Portal.resetPlayerPortal(gameState, oldSchool.id, null);
      Legacy.linkStaff(gameState, oldSchool, year);
    } else if (old) {
      delete gameState.world.coaches[old.id];
    }

    // Nothing of the coach's desk carries into the new life.
    gameState.training.M = D.DEFAULT_WEEK_PLAN.slice();
    gameState.training.W = D.DEFAULT_WEEK_PLAN.slice();
    gameState.training.overrides = {};
    gameState.training.mileage = { M: D.MILEAGE.DEFAULT.M, W: D.MILEAGE.DEFAULT.W };
    gameState.training.mileageOverrides = {};
    gameState.training.lineup = { M: { mode: 'season', ids: [], v: 2 }, W: { mode: 'season', ids: [], v: 2 } };
    gameState.culture.captains = { M: [], W: [] };
    gameState.recruiting.board = { M: [], W: [] };
    gameState.recruiting.auto = false;
    gameState.jobOffers = null;
    gameState.coachFollowers = null;
    gameState.assistantDeparture = null;
    gameState.offseasonReport = null;
    gameState.lastPlayerMeetId = null;
    gameState.career = {
      seasons: 0, conferenceTitles: 0, nationalTitles: 0,
      nationalsAppearances: 0, podiums: 0, bestFinish: null, awards: [], stops: []
    };
    // Achievements: coaching unlocks stay earned; the new runner's own record
    // starts from zero (no adding a past runner's All-Americans to theirs).
    const ach = gameState.achievements;
    if (ach && ach.track) { ach.track.acc = {}; delete ach.track.gpa; delete ach.track.peakFollowers; }
    // A coach who was once your runner keeps that runner on the coach record
    // (history.playerCareers); the new runner gets a clean career.
    gameState.pendingAthlete = null;
    window.XCD.engine.GameState.installAthlete(gameState, pend.spec, rng);
    gameState.athleteTutorial = gameState.athleteTutorial || { pending: true };
    const rec = gameState.world.recruits[gameState.playerAthleteId];
    gameState.logNews(`🔄 A NEW LIFE: ${retired ? `the retired ${retired} is` : 'you are'} back at the start line, as ${rec ? rec.fullName : 'a high-school senior'}.`);
    if (window.XCD.engine.Events) window.XCD.engine.Events.emit(gameState, 'career:retiredToAthlete', { retired, runner: rec ? rec.fullName : null });
    return { ok: true, retired };
  }

  /* ---------------- Coach rankings ---------------- */
  function coachRankings(gameState) {
    const ranks = { M: {}, W: {} };
    if (gameState.rankings) {
      ['M', 'W'].forEach((g) => gameState.rankings[g].forEach((r) => { ranks[g][r.schoolId] = r.rank; }));
    }
    const total = gameState.rankings ? gameState.rankings.M.length : 354;
    const rows = [];
    Object.values(gameState.world.schools).forEach((school) => {
      const coach = gameState.getCoach(school.coachId);
      if (!coach) return;
      const bestRank = Math.min(ranks.M[school.id] || total, ranks.W[school.id] || total);
      const cr = coach.careerRecord || { conferenceTitles: 0, nationalTitles: 0 };
      const score = Math.round(
        cr.nationalTitles * 30 + cr.conferenceTitles * 5 +
        (total - bestRank) / 8 + (coach.reputation || 25) * 0.5 +
        coach.overallRating * 0.15 + coach.yearsAtSchool * 0.3
      );
      rows.push({
        coachId: coach.id, name: coach.fullName, isPlayer: coach.isPlayer,
        school: school.name, schoolId: school.id, personality: coach.archetype,
        reputation: Math.round(coach.reputation || 0),
        repLabel: (coach.reputationLevel || {}).label || '',
        natTitles: cr.nationalTitles, confTitles: cr.conferenceTitles,
        bestRank, score
      });
    });
    rows.sort((a, b) => b.score - a.score);
    rows.forEach((r, i) => { r.rank = i + 1; });
    return rows;
  }

  /* ---------------- Player firing (user request) -------------------- *
   * A player who repeatedly fails to meet expectations can now be let go
   * (flagged in awards.coachFirings via gameState.career.pendingFiring). The
   * dynasty never ends — after being fired, only a rebuilding program takes a
   * chance on them, so they get a genuine fresh start at a lesser job. If the
   * player has already landed their own new position from the carousel before
   * the season turns, the firing is a no-op (they moved on their own terms).
   *
   * Runs at the very top of the year rollover, before the new season is built,
   * so the whole new season is constructed cleanly for the new program.
   */
  function firePlayer(gameState, rng) {
    const info = gameState.career && gameState.career.pendingFiring;
    if (!info) return false;
    gameState.career.pendingFiring = null;
    // The player already took a job of their own — no forced placement.
    if (gameState.playerSchoolId !== info.fromId || gameState.isAssistant()) return false;
    const Legacy = window.XCD.engine.Legacy;
    const coach = gameState.getPlayerCoach();
    const oldSchool = gameState.getSchool(info.fromId);
    if (!coach || !oldSchool) return false;

    // The landing spot (realism pass): the still-open head chair most
    // interested in a just-fired coach — in their own division first, then
    // any division — so nobody already in a job is pushed out for them.
    const division = oldSchool.division || 'DI';
    const open = Object.values(gameState.world.schools).filter((s) => s.id !== info.fromId &&
      (!s.coachId || !gameState.world.coaches[s.coachId]));
    let newSchool = null;
    if (open.length) {
      const ctx = candidacyContext(gameState, { fired: true });
      const rank = (list) => list
        .map((s) => ({ s, i: candidacyInterest(ctx, s) }))
        .sort((a, b) => (b.i - a.i) || ((b.s.prestige || 0) - (a.s.prestige || 0)) || (a.s.id < b.s.id ? -1 : 1));
      const same = open.filter((s) => (s.division || 'DI') === division);
      const best = rank(same.length ? same : open)[0];
      newSchool = best ? best.s : null;
    }
    if (!newSchool) {
      // No chair open anywhere: a rebuilding program near the bottom of the
      // player's division makes room (its coach enters the market).
      let pool = Object.values(gameState.world.schools)
        .filter((s) => s.id !== info.fromId && (s.division || 'DI') === division);
      if (!pool.length) pool = Object.values(gameState.world.schools).filter((s) => s.id !== info.fromId);
      if (!pool.length) return false; // one-school world: nowhere to go, keep them
      pool.sort((a, b) => (a.prestige || 0) - (b.prestige || 0));
      const bottom = pool.slice(0, Math.max(1, Math.min(15, pool.length)));
      newSchool = bottom[rng.int(0, bottom.length - 1)];
    }

    // Leave the old chair (fired) — it opens for real and gets backfilled.
    Legacy.closeStint(gameState, coach, oldSchool, gameState.year, 'fired');
    oldSchool.coachId = null;
    oldSchool.coachChangedYear = gameState.year;
    fillVacancy(gameState, oldSchool, rng, 0);

    // Displace the incumbent at the new program into the free-agent pool.
    const incumbent = newSchool.coachId && gameState.world.coaches[newSchool.coachId];
    if (incumbent && !incumbent.isPlayer) {
      Legacy.closeStint(gameState, incumbent, newSchool, gameState.year, 'fired');
      incumbent.schoolId = null;
      incumbent.hotSeat = 0;
      incumbent.hotSeatYears = 0; incumbent.podiumMissStreak = 0;
      incumbent.poolYears = 0;
    }

    coach.role = 'Head';
    gameState.playerRole = 'Head';
    newSchool.coachId = coach.id;
    coach.schoolId = newSchool.id;
    coach.yearsAtSchool = 0;
    coach.hotSeat = 0;
    coach.hotSeatYears = 0; coach.podiumMissStreak = 0;
    coach.reputation = Utils.clamp((coach.reputation || 25) - 5, 1, 99); // a firing stings
    gameState.playerSchoolId = newSchool.id;
    window.XCD.engine.Portal.resetPlayerPortal(gameState, oldSchool.id, newSchool.id);
    Legacy.openStint(gameState, coach, newSchool, gameState.year);
    newSchool.coachChangedYear = gameState.year;

    // Session state tied to the old program resets, exactly as a coaching move.
    gameState.training.overrides = {};
    gameState.training.mileageOverrides = {};
    gameState.culture.captains = { M: [], W: [] };
    gameState.recruiting.budgetLeft = (newSchool.budget && newSchool.budget.recruiting) || 0;
    gameState.recruiting.board = { M: [], W: [] };
    gameState.lastPlayerMeetId = null;
    gameState.jobOffers = null;
    gameState.weeklyFlow = { trainingConfirmed: false, recruitingDone: false };

    gameState.career.stops = gameState.career.stops || [];
    gameState.career.stops.push({ school: newSchool.name, startYear: gameState.year, role: 'Head', fired: true });
    gameState.career.timesFired = (gameState.career.timesFired || 0) + 1;

    gameState.logNews(`🔻 FRESH START: After being let go by ${oldSchool.name}, you take the reins of a rebuilding ${newSchool.name} (${newSchool.conference}). Prove them wrong.`);
    return true;
  }

  window.XCD.engine.Careers = {
    generateOffers, generateAssistantOffers, acceptOffer, applyForJob, applicationRoll,
    declineOffers, expireOffers, evolveJobMarket, offseasonChurn, runCarousel, runAssistantCarousel,
    fillVacancy, coachRankings, canRetire, retireAndSucceed, firePlayer,
    candidacyContext, candidacyInterest, fieldScore, playerCandidateScore, candidateScore, staffPedigree, seasonsServed,
    requestAthleteRetirement, cancelAthleteRetirement, retireIntoAthlete
  };
})();
