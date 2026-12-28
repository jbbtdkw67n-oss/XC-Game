/*
 * Sim engine — "advance until something needs me" (groundwork, Code Review
 * Oct 2026 §4: Sim to a date/event with stop conditions).
 *
 * Sim.advanceUntil(game, target, opts) advances week by week until the game
 * reaches the START of the target week (so the player can still set the
 * lineup / make the decision that week is about), a stop-worthy event fires,
 * or a guard trips. It never crosses into a new season's Week 1 unless that
 * is the target, because Week 1 is the season-setup phase the player must
 * complete (spec Part 2, Section 15).
 *
 * Targets (Sim.TARGETS): nextRace, conference, regionals, nationals,
 * offseason (the awards week), signingDay, nextSeason — or a week number.
 *
 * opts:
 *   stopOn   — event types that end the sim after the week they fire in.
 *              Pass [] to ignore events. When omitted, Sim.defaultStopWhen
 *              decides (injuries are ~1 a week, so only long layoffs stop).
 *   maxWeeks — hard guard (default one full year).
 *   beforeWeek(game) — called before every advance (the UI uses it to keep
 *              the weekly flow satisfied, exactly as Sim to Race does today).
 *
 * Returns { weeks, reason, events } where reason is 'target' | 'event' |
 * 'seasonSetup' | 'maxWeeks' (or 'stopped' when the player pressed Stop
 * during Sim.advanceUntilAsync), and events are the stop-worthy events seen.
 *
 * The ⏩ Sim menu (js/ui/simmenu.js) runs Sim.advanceUntilAsync, which pauses
 * after every week so the screen shows progress instead of freezing.
 */
(function () {
  const D = window.XCD.data;
  const C = D.CALENDAR;

  const Sim = {};

  // What interrupts a sim when the caller passes no stopOn list: a layoff of
  // 4+ weeks on the player's roster, the job market opening, or a firing.
  Sim.defaultStopWhen = function (evt) {
    if (evt.type === 'athlete:injured') return (evt.payload.weeks || 0) >= 4;
    return evt.type === 'jobs:marketOpened' || evt.type === 'career:fired' ||
      evt.type === 'staff:assistantLeft';
  };

  // Each target resolves to a predicate on the game, checked at the start of
  // each week (before advancing).
  Sim.TARGETS = {
    nextRace: { label: 'Next race', reached: (g) => Sim.playerRacesThisWeek(g) },
    conference: { label: 'Conference Championships', week: C.CONFERENCE_WEEK },
    regionals: { label: 'Regional Championships', week: C.REGIONAL_WEEK },
    nationals: { label: 'National Championships', week: C.NATIONAL_WEEK },
    offseason: { label: 'Awards & offseason', week: C.AWARDS_WEEK },
    signingDay: { label: 'Signing Day', week: (D.RECRUITING && D.RECRUITING.SIGNING_WEEK) || 19 },
    nextSeason: { label: 'Next season', newSeason: true }
  };

  // True when the player's team has a meet in the current week — the same
  // test the ⏩ Sim to Race button uses (framework.js).
  Sim.playerRacesThisWeek = function (game) {
    // Athlete Career: the runner's own meets (high school or college).
    const AR = window.XCD.engine.AthleteRaces;
    if (AR && game.isAthlete && game.isAthlete()) return AR.racesThisWeek(game);
    const s = game.season;
    if (!s) return false;
    const wk = game.week;
    if (s.playerMeetByWeek && s.playerMeetByWeek[wk]) return true;
    return wk === s.nationalWeek && !!(
      (s.nationalsFieldIds.M && s.nationalsFieldIds.M.includes(game.playerSchoolId)) ||
      (s.nationalsFieldIds.W && s.nationalsFieldIds.W.includes(game.playerSchoolId)));
  };

  // The next week (after this one) in which the player's team races, or null.
  Sim.nextRaceWeek = function (game) {
    const AR = window.XCD.engine.AthleteRaces;
    if (AR && game.isAthlete && game.isAthlete()) return AR.nextRaceWeek(game);
    const s = game.season;
    if (!s) return null;
    for (let w = game.week + 1; w <= C.WEEKS_PER_YEAR; w++) {
      if (s.playerMeetByWeek && s.playerMeetByWeek[w]) return w;
      if (w === s.nationalWeek) {
        const f = s.nationalsFieldIds || {};
        // Before regionals the field isn't set: the race is still possible.
        if (!f.M && !f.W) return w;
        if ((f.M && f.M.includes(game.playerSchoolId)) || (f.W && f.W.includes(game.playerSchoolId))) return w;
      }
    }
    return null;
  };

  /*
   * What the sim menu shows for a target: whether it can be reached from here
   * this season, the week it lands on, and how many weeks away it is.
   *   → { available, weeks, week, weekLabel, why }
   */
  Sim.describeTarget = function (game, target) {
    const t = resolve(target);
    if (t.newSeason) {
      return { available: true, weeks: C.WEEKS_PER_YEAR - game.week + 1, week: 1, weekLabel: `Week 1, ${game.year + 1}` };
    }
    let week = t.week;
    if (target === 'nextRace') {
      week = Sim.nextRaceWeek(game);
      if (!week) return { available: false, weeks: null, week: null, weekLabel: '', why: 'No races left this season' };
    }
    if (week === game.week) return { available: false, weeks: 0, week, weekLabel: `Week ${week}`, why: 'You are here' };
    if (week < game.week) return { available: false, weeks: null, week, weekLabel: `Week ${week}`, why: 'Done for this season' };
    return { available: true, weeks: week - game.week, week, weekLabel: `Week ${week}` };
  };

  function resolve(target) {
    if (typeof target === 'number') return { week: target };
    const t = Sim.TARGETS[target];
    if (!t) throw new Error('Unknown sim target: ' + target);
    return t;
  }

  // The sim, one week per step: a generator that yields after every week it
  // advances and returns the result. advanceUntil runs it straight through;
  // advanceUntilAsync pauses between weeks so the screen keeps drawing (and
  // can show progress and a Stop button). Both advance exactly the same weeks.
  function* steps(game, target, opts) {
    const o = opts || {};
    const t = resolve(target);
    const stopOn = o.stopOn ? new Set(o.stopOn) : null;
    const stops = (e) => (stopOn ? stopOn.has(e.type) : Sim.defaultStopWhen(e));
    const maxWeeks = o.maxWeeks || C.WEEKS_PER_YEAR;
    const startYear = game.year;
    const seen = [];
    const reachedNow = () => {
      if (t.newSeason) return game.year > startYear;
      if (t.reached) return t.reached(game);
      return game.week === t.week;
    };

    let weeks = 0;
    // Already there? Advance at least once so repeated presses make progress
    // (except for nextSeason, which is "until the year changes").
    let first = true;
    while (weeks < maxWeeks) {
      if (!first && reachedNow()) return { weeks, reason: 'target', events: seen };
      // The player pressed Stop (async runs only): end before the next week.
      if (!first && o.shouldStop && o.shouldStop()) return { weeks, reason: 'stopped', events: seen };
      first = false;
      // Athlete Career: a decision only the runner can make holds the sim.
      const AC = window.XCD.engine.AthleteCareer;
      const hold = AC && AC.blockingDecision && AC.blockingDecision(game);
      if (hold) return { weeks, reason: 'athleteDecision', hold, events: seen };
      if (o.beforeWeek) o.beforeWeek(game);
      const mark = window.XCD.engine.Events.mark(game);
      const yearBefore = game.year;
      yield ADVANCE; // the driver runs the week (all at once, or in slices)
      weeks += 1;
      const fired = window.XCD.engine.Events.since(game, mark).filter(stops);
      if (fired.length) {
        seen.push(...fired);
        if (!reachedNow()) return { weeks, reason: 'event', events: seen };
      }
      if (game.year > yearBefore && !t.newSeason) {
        // Week 1 is the season-setup phase — never sim past it.
        return { weeks, reason: reachedNow() ? 'target' : 'seasonSetup', events: seen };
      }
      if (t.newSeason && game.year > startYear) return { weeks, reason: 'target', events: seen };
      yield weeks;
    }
    return { weeks, reason: reachedNow() ? 'target' : 'maxWeeks', events: seen };
  }

  // What `steps` yields when the driver should run one week.
  const ADVANCE = { advance: true };

  Sim.advanceUntil = function (game, target, opts) {
    const it = steps(game, target, opts);
    let r = it.next();
    while (!r.done) {
      if (r.value === ADVANCE) game.advanceWeek();
      r = it.next();
    }
    return r.value;
  };

  /*
   * The same sim with a pause after every week, so a long run (a whole
   * season) never freezes the screen. Extra opts:
   *   onWeek(weeksDone) — called after each week (progress display)
   *   shouldStop()      — true ends the sim before the next week; the result
   *                       then has reason 'stopped'
   * Pauses are skipped while the page is hidden (timers are slowed there).
   */
  Sim.advanceUntilAsync = async function (game, target, opts) {
    const o = opts || {};
    const it = steps(game, target, o);
    let r = it.next();
    while (!r.done) {
      if (r.value === ADVANCE) {
        // Each week runs in time slices too, so even one long week (the
        // year rollover) never freezes the screen.
        if (game.advanceWeekAsync) await game.advanceWeekAsync(); else game.advanceWeek();
        r = it.next();
        continue;
      }
      if (o.onWeek) o.onWeek(r.value);
      const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
      if (!hidden) await new Promise((res) => setTimeout(res, 0));
      r = it.next();
    }
    return r.value;
  };

  window.XCD.engine.Sim = Sim;
})();
