// Athlete Career soak test (Phase 7): whole careers, start to finish.
// Plays several runners from senior fall through five college seasons and
// a first season as an assistant coach, each with a different seed, talent
// level and path (stay put, transfer once, take a non-alma-mater job).
// Checks every week and at the end:
//   - no errors; the week never stalls on a decision the test can't answer
//   - the player's runner exists exactly while the career says it should
//   - the runner always races for the school the career says, and every
//     transfer is recorded as a stop
//   - points never go negative, and the balance matches earned - spent
//   - every school keeps a head coach; the player coach holds exactly one
//     staff seat after graduation
//   - offers always include every school the runner ran for, the rest sit
//     near the best alma mater's prestige
//   - the save round-trips at every rollover
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

const CAREERS = [
  { seed: 801, stars: 5, potential: 94, path: 'stay', pick: 'alma' },
  { seed: 802, stars: 2, potential: 72, path: 'transfer', pick: 'alma' },
  { seed: 803, stars: 3, potential: 82, path: 'stay', pick: 'other', spend: true }
];

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage();
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(900000);
  await pinRandom(page, 88);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  for (const cfg of CAREERS) {
    const r = await page.evaluate((cfg) => {
      const X = window.XCD, L = X.engine.AthleteLife, C = X.engine.AthleteCoach, P = X.engine.AthletePortal, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer, PT = X.engine.AthletePoints, G = X.engine.AthleteGrad, CAL = X.data.CALENDAR;
      const spec = AC.defaultSpec(); spec.stars = cfg.stars; spec.sandbox = true; spec.potential = cfg.potential;
      let g = X.engine.GameState.newGame({ athleteSpec: spec, seed: cfg.seed });
      const bad = [];
      const flag = (m) => { if (bad.length < 12) bad.push(`${g.year}w${g.week}: ${m}`); };
      let transferred = false, entered = false, guard = 0, offersChecked = false;
      const settle = () => {
        const p = L.pendingView(g); if (p) L.resolve(g, p.choices.findIndex((c) => c.affordable));
        if (g.athleteCareer.phase === 'recruiting' && g.week === CAL.WEEKS_PER_YEAR - 2) {
          const o = AR.liveOffers(g); if (o.length) AR.commit(g, o[0]);
        }
        const ch = C.state(g) && C.state(g).change; if (ch && !ch.decided) C.decideChange(g, 'stay');
        const pv = P.view(g);
        // The transfer path: enter the portal once, after the second season.
        if (cfg.path === 'transfer' && !entered && g.athleteCareer.phase === 'college' && P.canEnter(g).ok &&
            g.year >= g.athleteCareer.startYear + 2) {
          entered = P.enter(g).ok;
        }
        if (pv && pv.open) {
          if (cfg.path === 'transfer' && pv.voluntary && pv.offers.length && !transferred) { P.commit(g, pv.offers[0].schoolId); transferred = true; }
          else if (!pv.voluntary || pv.weeksLeft <= 0) P.withdraw(g);
        }
        if (cfg.spend && g.week === 5) {
          const rv = PT.ratingsView(g).filter((x) => x.ok);
          if (rv[0]) PT.buy(g, rv[0].key);
        }
        const gs = G.state(g);
        if (gs && !gs.chosen && g.week >= CAL.WEEKS_PER_YEAR - 1) {
          if (!offersChecked) {
            offersChecked = true;
            const almaIds = [...new Set(g.athleteCareer.stops.map((s) => s.schoolId))];
            const best = Math.max(...almaIds.map((id) => g.getSchool(id).prestige));
            almaIds.forEach((id) => { if (!gs.offers.some((o) => o.schoolId === id && o.almaMater)) flag('missing alma offer ' + id); });
            gs.offers.filter((o) => !o.almaMater).forEach((o) => { if (o.prestige > best + 7 || o.prestige < best - 21) flag('offer out of band ' + o.prestige + ' vs ' + best); });
          }
          const pick = cfg.pick === 'alma' ? gs.offers.find((o) => o.almaMater) : gs.offers.find((o) => !o.almaMater) || gs.offers[0];
          G.choose(g, pick.schoolId, { archetype: 'Players Coach' });
        }
      };
      const check = () => {
        const ac = g.athleteCareer;
        const a = g.world.athletes[g.playerAthleteId];
        const rec = g.recruits && g.recruits.find && g.recruits.find((x) => x.id === g.playerAthleteId);
        if (ac.phase === 'college' && !a) flag('college runner missing');
        if (ac.phase === 'coach' && a) flag('runner still in the world after graduation');
        if (ac.phase === 'college' && a && a.schoolId !== ac.schoolId) flag('runner at ' + a.schoolId + ' but career says ' + ac.schoolId);
        if (ac.phase === 'college' && a && !ac.stops.some((s) => s.schoolId === a.schoolId)) flag('school not a stop');
        const pt = ac.points;
        if (pt && (pt.balance < 0 || (!pt.converted && pt.balance !== pt.earned - pt.spent))) flag('points ledger off ' + JSON.stringify([pt.balance, pt.earned, pt.spent]));
        if (rec && a) flag('runner is both recruit and athlete');
      };
      const roundTrip = () => {
        g = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
      };
      let lastYear = g.year;
      let coachWeeks = 0;
      while (guard++ < 21 * 8) {
        settle();
        const hold = AC.blockingDecision(g);
        if (hold && g.isAthlete()) { flag('stuck on ' + hold.title); break; }
        try { g.advanceWeek(); } catch (e) { flag('error ' + e.message); break; }
        check();
        if (g.year !== lastYear) { lastYear = g.year; try { roundTrip(); } catch (e) { flag('round-trip ' + e.message); break; } }
        if (!g.isAthlete()) { coachWeeks++; if (coachWeeks > CAL.WEEKS_PER_YEAR + 2) break; }
      }
      const coach = g.getPlayerCoach();
      const seats = coach ? Object.values(g.world.schools).filter((s) => s.coachId === coach.id || s.assistantId === coach.id).length : 0;
      const headless = Object.values(g.world.schools).filter((s) => !s.coachId || !g.world.coaches[s.coachId]).length;
      const ac = g.athleteCareer;
      return {
        bad, phase: ac.phase, role: g.playerRole, seats, headless, coachWeeks,
        stops: ac.stops.map((s) => s.school), transfers: (ac.transfers || []).filter((t) => t.outcome === 'transferred').length,
        converted: ac.points && ac.points.converted, spent: ac.points && ac.points.spent,
        coachPts: coach && coach.upgradePoints, alma: coach && coach.almaMater,
        offerPick: ac.graduation && ac.graduation.chosen && ac.graduation.chosen.almaMater,
        seasons: g.career.seasons, years: g.year - ac.startYear
      };
    }, cfg);
    const tag = `[seed ${cfg.seed}]`;
    ok(!r.bad.length, `${tag} invariants hold: ${r.bad.join(' | ')}`);
    ok(r.phase === 'coach' && r.role === 'Assistant', `${tag} the career ends as an assistant coach: ${JSON.stringify([r.phase, r.role])}`);
    ok(r.seats === 1 && r.headless === 0, `${tag} one staff seat for you; every school has a head coach: ${JSON.stringify([r.seats, r.headless])}`);
    ok(r.coachWeeks >= 20 && r.seasons >= 1, `${tag} a full coach season plays: ${JSON.stringify([r.coachWeeks, r.seasons])}`);
    ok(typeof r.converted === 'number' && r.coachPts >= r.converted, `${tag} saved points carried over: ${JSON.stringify([r.converted, r.coachPts])}`);
    ok(r.alma && r.stops.includes(r.alma), `${tag} your alma mater is your last school: ${r.alma} in ${r.stops}`);
    ok(r.offerPick === (cfg.pick === 'alma'), `${tag} the job taken matches the pick`);
    if (cfg.path === 'transfer') ok(r.transfers === 1 && r.stops.length === 2, `${tag} the transfer path moves once: ${JSON.stringify([r.transfers, r.stops])}`);
    else ok(r.stops.length === 1, `${tag} a stay-put career has one school: ${r.stops}`);
    if (cfg.spend) ok(r.spent > 0, `${tag} spent points stay spent`);
    console.log(`${tag} ${r.stops.join(' → ')} · ${r.converted} pts carried · ${r.years} yrs`);
  }

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL\n - ' + fails.join('\n - '));
    process.exit(1);
  }
  console.log('PASS athlete soak');
}
run().catch((e) => { console.error(e); process.exit(1); });
