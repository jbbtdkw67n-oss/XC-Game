// Career realism pass — Phase 1: the hot seat.
// Verifies:
//   - The firing clock: a Hot Seat season adds a year, a Warm Seat season
//     pauses it, a Stable season resets it; two Hot Seat seasons fire the
//     player on Normal, Rookie patience allows three, and the podium-miss
//     rule keeps its three-season count
//   - CPU coaches run on the same two-season clock
//   - One season's cooling is capped (no wiping years of pressure at once)
//   - A merely good squad no longer covers for a buried one, but a truly
//     elite squad still keeps the seat cool
//   - The player's seat heats deterministically (no random swing, no rng
//     drawn — CPU rolls are untouched)
//   - The program standard falls back to today's prestige for coaches with
//     no recorded stint (old saves)
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const errors = [];
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };

  const page = await browser.newPage();
  wireErrors(page, errors);
  page.setDefaultTimeout(120000);
  await newDynasty(page, { seed: 311 });

  const seat = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const A = window.XCD.engine.Awards;
    const C = window.XCD.engine.Coaching;
    const S = window.XCD.engine.Settings;
    const ps = g.getPlayerSchool();
    const pc = g.getPlayerCoach();
    const div = ps.division || 'DI';
    const total = C.divisionSize(g, div);
    const out = { total };

    const drop = (list, id) => list.filter((r) => r.schoolId !== id);
    const place = (id, gd, rank) => {
      const list = drop(g.rankings[gd], id);
      const at = list.findIndex((r) => (r.division || 'DI') === div && r.rank === rank);
      list.splice(Math.max(0, at), 0, { schoolId: id, rank, division: div });
      g.rankings[gd] = list;
    };
    const bury = (id, gd) => { g.rankings[gd] = drop(g.rankings[gd], id); };
    // Pin the expectation to the program's prestige (and neutralize the
    // prestige-at-hire anchor) so every case reads an exact target.
    const pin = (s, prestige) => {
      s.prestige = prestige;
      const p = 1 - prestige / 100;
      const part = { last: p, poll: p, talent: p };
      s.expectation = { year: g.year, M: { ...part }, W: { ...part } };
      const coach = g.world.coaches[s.coachId];
      (coach.stints || []).forEach((st) => { if (st.schoolId === s.id && st.endYear == null) st.prestigeStart = 0; });
    };
    const reset = (hot, yrs) => {
      pc.hotSeat = hot; pc.hotSeatYears = yrs; pc.yearsAtSchool = 4;
      pc.seatTrack = null; pc._podiumPressure = 0; pc.podiumMissStreak = 0;
      g.career.pendingFiring = null;
    };
    const season = (seed) => A.coachFirings(g, new window.XCD.core.SeededRNG(seed || 5));
    const firedNow = () => !!(g.career.pendingFiring && g.career.pendingFiring.fromId === ps.id);

    out.limit = S.hotSeatLimit(g);
    out.podiumLimit = S.podiumLimit(g);

    // --- Clock ---
    pin(ps, 50);
    const atTarget = Math.round(total * 0.48); // a hair better than the 0.5 target
    // Hot Seat season: the clock starts.
    reset(70, 0); bury(ps.id, 'M'); bury(ps.id, 'W'); season();
    out.hotYear = { yrs: pc.hotSeatYears, fired: firedNow() };
    // Warm season: the clock pauses.
    reset(50, 1); place(ps.id, 'M', atTarget); place(ps.id, 'W', atTarget); season();
    out.warmPause = { seat: pc.hotSeat, yrs: pc.hotSeatYears };
    // Stable season: the clock resets.
    reset(20, 1); place(ps.id, 'M', atTarget); place(ps.id, 'W', atTarget); season();
    out.stableReset = { seat: pc.hotSeat, yrs: pc.hotSeatYears };
    // Second Hot Seat season on Normal: fired.
    reset(70, 1); bury(ps.id, 'M'); bury(ps.id, 'W'); season();
    out.secondHot = { yrs: pc.hotSeatYears, fired: firedNow() };
    // Rookie-level patience: two Hot Seat seasons are survivable.
    const keepPatience = S.get(g, 'hotSeatPatience');
    S.set(g, 'hotSeatPatience', 1.6);
    out.rookieLimit = S.hotSeatLimit(g);
    reset(70, 1); bury(ps.id, 'M'); bury(ps.id, 'W'); season();
    out.rookieSecondHot = { yrs: pc.hotSeatYears, fired: firedNow() };
    S.set(g, 'hotSeatPatience', keepPatience);

    // --- Determinism: the player's heat ignores the rng ---
    reset(30, 0); bury(ps.id, 'M'); bury(ps.id, 'W'); season(1);
    const seatA = pc.hotSeat;
    reset(30, 0); bury(ps.id, 'M'); bury(ps.id, 'W'); season(987654);
    out.deterministic = { a: seatA, b: pc.hotSeat };

    // --- Cooling cap: a big climb outside the Top 25 cools at most 30 ---
    const strong = Math.max(26, Math.round(total * 0.1));
    reset(90, 0); pc.seatTrack = { schoolId: ps.id, pct: 0.9 };
    place(ps.id, 'M', strong); place(ps.id, 'W', strong); season();
    out.cooledFrom90 = pc.hotSeat;

    // --- One strong squad vs a buried one (high-expectation program) ---
    pin(ps, 85);
    // Merely good (top ~12%) + the other squad dead last: the seat heats.
    reset(40, 0); place(ps.id, 'M', Math.max(2, Math.round(total * 0.12))); bury(ps.id, 'W'); season();
    out.goodPlusBuried = pc.hotSeat;
    // Elite (#1) + the other squad dead last: still cools.
    reset(40, 0); place(ps.id, 'M', 1); bury(ps.id, 'W'); season();
    out.elitePlusBuried = pc.hotSeat;
    g.career.pendingFiring = null;

    // --- CPU coaches: two Hot Seat seasons and they're gone ---
    const cs = Object.values(g.world.schools).find((s) => s.id !== ps.id && s.coachId &&
      g.world.coaches[s.coachId] && !g.world.coaches[s.coachId].isPlayer && (s.division || 'DI') === div);
    const cc = g.world.coaches[cs.coachId];
    pin(cs, 90);
    cc.yearsAtSchool = 4; cc.hotSeat = 70; cc.hotSeatYears = 1; cc.seatTrack = null; cc._podiumPressure = 0; cc.podiumMissStreak = 0;
    bury(cs.id, 'M'); bury(cs.id, 'W'); season();
    out.cpuFired = cs.coachId !== cc.id;

    // --- Old saves: no stint record → today's prestige ---
    const fake = { id: 'sch_fake', prestige: 44, coachId: 'coach_fake' };
    g.world.coaches.coach_fake = { id: 'coach_fake', yearsAtSchool: 3 };
    out.noStints = C.programStandard(g, fake);
    g.world.coaches.coach_fake.stints = [{ schoolId: 'sch_fake', endYear: null }];
    out.noPrestigeStart = C.programStandard(g, fake);
    delete g.world.coaches.coach_fake;
    return out;
  });
  console.log('hot seat:', JSON.stringify(seat));
  ok(seat.limit === 2 && seat.podiumLimit === 3, 'Normal: two Hot Seat seasons, three missed podiums: ' + JSON.stringify(seat));
  ok(seat.hotYear.yrs === 1 && !seat.hotYear.fired, 'a first Hot Seat season starts the clock without a firing: ' + JSON.stringify(seat.hotYear));
  ok(seat.warmPause.seat >= 34 && seat.warmPause.seat < 62 && seat.warmPause.yrs === 1, 'a warm season pauses the clock: ' + JSON.stringify(seat.warmPause));
  ok(seat.stableReset.seat < 34 && seat.stableReset.yrs === 0, 'a stable season resets the clock: ' + JSON.stringify(seat.stableReset));
  ok(seat.secondHot.fired, 'a second Hot Seat season fires the player on Normal: ' + JSON.stringify(seat.secondHot));
  ok(seat.rookieLimit === 3 && seat.rookieSecondHot.yrs === 2 && !seat.rookieSecondHot.fired, 'Rookie patience survives two Hot Seat seasons: ' + JSON.stringify(seat));
  ok(seat.deterministic.a === seat.deterministic.b && seat.deterministic.a > 30, 'the player\'s seat heats the same whatever the rng: ' + JSON.stringify(seat.deterministic));
  ok(seat.cooledFrom90 >= 60 && seat.cooledFrom90 < 90, 'one season cools the seat by at most 30: ' + seat.cooledFrom90);
  ok(seat.goodPlusBuried > 40, 'a merely good squad does not cover for a buried one: ' + seat.goodPlusBuried);
  ok(seat.elitePlusBuried < 40, 'an elite squad still keeps the seat cool: ' + seat.elitePlusBuried);
  ok(seat.cpuFired, 'a CPU coach is fired after two Hot Seat seasons');
  ok(seat.noStints === 44 && seat.noPrestigeStart === 44, 'with no stint record the standard is today\'s prestige: ' + JSON.stringify(seat));
  await page.close();

  await browser.close();
  if (errors.length) fails.push('page errors:\n' + errors.join('\n---\n'));
  if (fails.length) {
    console.log('FAILURES:\n' + fails.map((f) => ' ✗ ' + f).join('\n'));
    console.log('FAIL test-career-realism');
    process.exit(1);
  }
  console.log('PASS test-career-realism');
}

run().catch((e) => { console.error('SCRIPT ERROR', e); process.exit(1); });
