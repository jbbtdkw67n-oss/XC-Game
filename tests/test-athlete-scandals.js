// Athlete Career: scandals, the false rumor, a longer romance, new NIL buys.
// Verifies:
//   - The recovery-shots scandal: each fallout routes to its own verdict;
//     a "fired" verdict dismisses the coach the story began with (a free
//     agent, the chair filled at once, the stay-or-portal decision opens),
//     names that coach in its text, and leads to an aftermath for the
//     player; it never fires a coach who is already gone
//   - EPO: an immense race boost (about 4.5%) that lasts weeks before any
//     test; a positive A sample still lets you race; the ban lands only when
//     the B sample is confirmed
//   - The false rumor: never in the random pool; a once-per-career roll
//     plus fame decide it; you're ineligible until it's sorted out, but
//     the coach doesn't count it against you (no conduct penalty, no
//     meeting); a lawyer clears it at once, and the review clears it later
//   - The sketchy storylines (focus pill, illegal shoes, faking an injury)
//     catch you more often than not
//   - Romance: the shared middle stages read with the partner's pronouns;
//     transferring while together ends it (morale drop, a pop-up next week)
//   - The new NIL items can be bought and do what they say
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(60000);
  await pinRandom(page, 83);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  const out = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, L = X.engine.AthleteLife, C = X.engine.AthleteCoach, AC = X.engine.AthleteCareer;
    const D = X.data.ATHLETE_CAREER, CAL = X.data.CALENDAR;
    const RNG = X.core.SeededRNG;
    const clone = (g) => X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    const story = (k) => D.STORYLINES.find((s) => s.key === k);
    const o = {};

    // A college runner.
    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 5, potential: 90 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 47 });
    const answer = (gg) => { const v = L.pendingView(gg); if (v) L.resolve(gg, v.choices.findIndex((c) => c.affordable)); };
    while (g.week < 15) { answer(g); g.advanceWeek(); }
    AR.commit(g, AR.liveOffers(g)[0]);
    while (g.athleteCareer.phase !== 'college') { answer(g); g.advanceWeek(); }
    while (g.week < 3) { answer(g); g.advanceWeek(); }
    L.state(g).pending = null;
    L.state(g).wallet.balance = 50000;
    const sid = g.getPlayerAthlete().schoolId;

    // Force a choice's outcome: [index of the outcome to land].
    const force = (key, stage, ci, oi) => {
      const c = story(key).stages[stage].choices[ci];
      const saved = c.outcomes.map((x) => x.p);
      c.outcomes.forEach((x, i) => { x.p = i === oi ? 1 : 0; });
      return () => c.outcomes.forEach((x, i) => { x.p = saved[i]; });
    };
    const play = (gg, key, stage, ci) => {
      L._present(gg, 'story', key, stage, new RNG(7), (L.state(gg).stories[key] || {}).vars || null);
      return L.resolve(gg, ci);
    };

    /* ---------- 1) The recovery shots ---------- */
    const cs = story('coach_shots');
    o.shots = { school: !!cs.school, weight: cs.weight, notFinal: !!cs.when.notFinal };
    const routes = {};
    [['start', 0], ['start', 1], ['start', 2], ['pressure', 1], ['fallout', 0], ['fallout', 2], ['fallout_whistle', 2], ['fallout_shot', 1]].forEach(([st, ci]) => {
      const c = cs.stages[st].choices[ci];
      routes[st + ci] = (c.next || c.outcomes[0].next)[0];
    });
    o.routes = routes;
    // A fired verdict, played in the offseason.
    const off = clone(g);
    while (off.week <= CAL.NATIONAL_WEEK) { answer(off); off.advanceWeek(); }
    L.state(off).pending = null;
    const oldId = off.getSchool(sid).coachId, oldCoach = off.getCoach(oldId);
    play(off, 'coach_shots', 'start', 1); // refuse: the story begins with this coach
    const restore = force('coach_shots', 'verdict_strong', 0, 0);
    const r = play(off, 'coach_shots', 'verdict_strong', 0);
    restore();
    const sch = off.getSchool(sid);
    o.fired = {
      newCoach: !!sch.coachId && sch.coachId !== oldId,
      oldFree: !(oldCoach.schoolId),
      text: r.text, named: r.text.includes(oldCoach.lastName || oldCoach.fullName),
      next: L.state(off).stories.coach_shots.stage,
      change: !!C.state(off).change && C.state(off).change.oldName === oldCoach.fullName && !C.state(off).change.decided,
      window: C.state(off).change && C.state(off).change.window,
      news: (off.newsLog || []).slice(0, 20).some((n) => /FIRED/.test(n.text))
    };
    const nv = L._present(off, 'story', 'coach_shots', 'new_era', new RNG(3), L.state(off).stories.coach_shots.vars);
    o.fired.aftermath = L.pendingView(off).text;
    o.fired.newName = off.getCoach(sch.coachId).lastName;
    // A coach already gone is never fired by an old story.
    const gone = clone(off);
    const before = gone.getSchool(sid).coachId;
    const restore2 = force('coach_shots', 'verdict_strong', 0, 0);
    L.state(gone).pending = null;
    L.state(gone).stories.coach_shots.vars.coachId = oldId; // the story's coach is the one fired
    play(gone, 'coach_shots', 'verdict_strong', 0);
    restore2();
    o.noDouble = gone.getSchool(sid).coachId === before;
    // Cleared after you testified: frozen out, with the portal as a choice.
    const fr = cs.stages.verdict_strong.choices[0].outcomes[1];
    o.cleared = { next: fr.next[0], portal: cs.stages.frozen.choices.some((c) => c.fx && c.fx.portal) };

    /* ---------- 2) EPO ---------- */
    const e = clone(g);
    const me = e.getPlayerAthlete();
    const take = story('epo').stages.start.choices[0];
    o.epoTake = { race: take.fx.race, minWeeks: Math.min(...take.outcomes.map((x) => x.next[1])) };
    play(e, 'epo', 'start', 0);
    o.epoMult = L.raceMult(e, me);
    const undo = force('epo', 'test', 0, 0);
    play(e, 'epo', 'test', 0);
    undo();
    o.epoA = { stage: L.state(e).stories.epo.stage, suspended: L.isSuspended(e, me), mult: L.raceMult(e, me) };
    play(e, 'epo', 'bsample', 0);
    o.epoB = { suspended: L.isSuspended(e, me), weeks: L.summary(e).suspension && L.summary(e).suspension.weeks };

    /* ---------- 3) The false rumor ---------- */
    const fr0 = story('false_rumor');
    o.rumor = { scheduled: !!fr0.scheduled, minFame: fr0.when.minFame, p: D.FALSE_RUMOR.CAREER_P };
    const runWeeks = (gg, n) => { for (let i = 0; i < n; i++) { const p = L.state(gg).pending; if (p && p.key === 'false_rumor') return true; answer(gg); gg.advanceWeek(); } return !!(L.state(gg).pending && L.state(gg).pending.key === 'false_rumor'); };
    const noRoll = clone(g); L.state(noRoll).fame = 60; L.state(noRoll).rolls = { rumor: 0.5 };
    o.rumorNoRoll = runWeeks(noRoll, 10);
    const quiet = clone(g); L.state(quiet).fame = 5; L.state(quiet).rolls = { rumor: 0.01 };
    o.rumorUnknown = runWeeks(quiet, 6);
    const rg = clone(g); L.state(rg).fame = 60; L.state(rg).rolls = { rumor: 0.01 };
    // Two seasons of eligible weeks: at 18% a week, one season alone misses
    // ~8% of the time, so the outcome would hang on the shared RNG stream.
    o.rumorStarts = runWeeks(rg, 40);
    if (o.rumorStarts) {
      const lawyer = clone(rg);
      L.resolve(lawyer, 0);
      o.lawyer = { suspended: L.isSuspended(lawyer, lawyer.getPlayerAthlete()), next: L.state(lawyer).stories.false_rumor.stage };
      L.resolve(rg, 3); // stay quiet and wait
      const a = rg.getPlayerAthlete();
      o.wait = {
        suspended: L.isSuspended(rg, a), clean: L.isCleanSuspension(rg),
        weeks: L.summary(rg).suspension.weeks, next: L.state(rg).stories.false_rumor.stage,
        conduct: C.drivers(rg).some((d) => d.key === 'conduct')
      };
      // The week goes on: no conduct meeting for this one.
      L.state(rg).pending = null;
      const C0 = clone(rg);
      C0.advanceWeek();
      const p = L.state(C0).pending;
      o.wait.meeting = p ? p.key : null;
      // The review clears it.
      const rv = clone(rg);
      L.state(rv).pending = null;
      play(rv, 'false_rumor', 'review', 1);
      o.review = { suspended: L.isSuspended(rv, rv.getPlayerAthlete()) };
      // A real suspension (not clean) does cost you with the coach.
      const dirty = clone(g);
      L._applyFx(dirty, { suspend: [3, 'a test'] }, null, 0, []);
      o.dirtyConduct = C.drivers(dirty).some((d) => d.key === 'conduct');
    }

    /* ---------- 4) Sketchy storylines catch you more often than not ---------- */
    // P(consequence) for each risky first choice, following the most likely
    // path a player takes (the default where a choice comes next).
    const hasCost = (fx) => !!(fx && (fx.suspend || (fx.rel || 0) < 0 || (fx.fame || 0) < 0 || (fx.money || 0) < 0));
    const pCaught = (key, stage, ci, depth) => {
      if (depth > 6) return 0;
      const st = story(key).stages[stage];
      const c = st.choices[ci];
      if (hasCost(c.fx) && stage !== 'start') return 1;
      const branches = c.outcomes ? c.outcomes.map((x) => ({ p: x.p, fx: x.fx, next: x.next || c.next })) : [{ p: 1, fx: {}, next: c.next }];
      return branches.reduce((t, b) => {
        if (hasCost(b.fx)) return t + b.p;
        if (!b.next) return t;
        // The worst a player could pick next, and the best: average them.
        const nst = story(key).stages[b.next[0]];
        const vals = nst.choices.map((_, j) => pCaught(key, b.next[0], j, depth + 1));
        return t + b.p * (Math.min(...vals) + Math.max(...vals)) / 2;
      }, 0);
    };
    o.sketchy = {
      pill: pCaught('focus_pill', 'start', 0, 0), pillOne: pCaught('focus_pill', 'start', 1, 0),
      shoes: pCaught('super_shoes', 'start', 0, 0), shoesTrain: pCaught('super_shoes', 'start', 1, 0),
      fake: pCaught('fake_injury', 'start', 0, 0)
    };

    /* ---------- 5) Romance ---------- */
    const rw = story('romanceW'), rm = story('romance');
    o.romance = {
      stages: Object.keys(rm.stages), shared: rw.stages.jealous === rm.stages.jealous,
      conflictNext: rm.stages.conflict.choices.map((c) => c.next[0]),
      casualNext: rm.stages.official.choices[1].next[0],
      together: !!story('together') && story('together').varsFrom.includes('romanceW'),
      breakupEngaged: story('breakup').when.noFlag === 'engaged'
    };
    const rv2 = clone(g);
    const vars = { partner: 'Riley', partnerG: rv2.getPlayerAthlete().gender === 'W' ? 'M' : 'W' };
    L.state(rv2).stories.romance = { stage: 'jealous', at: 0, done: false, vars, log: [{ stage: 'start', choice: 0, text: '' }] };
    L._present(rv2, 'story', 'romance', 'jealous', new RNG(2), vars);
    o.romance.text = L.pendingView(rv2).text;
    o.romance.he = vars.partnerG === 'M';
    // Transfer while together: it ends.
    L.state(rv2).pending = null;
    L.state(rv2).flags.dating = rv2.year;
    const a2 = rv2.getPlayerAthlete();
    a2.morale = 80;
    L.onTransfer(rv2);
    o.transfer = { morale: a2.morale, dating: L.state(rv2).flags.dating != null, done: L.state(rv2).stories.romance.done, queued: L.state(rv2).queued && L.state(rv2).queued.key };
    rv2.advanceWeek();
    o.transfer.pending = L.state(rv2).pending && L.state(rv2).pending.key;
    o.transfer.popText = L.pendingView(rv2) && L.pendingView(rv2).text;
    // Not together: nothing happens.
    const single = clone(g);
    const m0 = single.getPlayerAthlete().morale;
    L.onTransfer(single);
    o.single = { morale: single.getPlayerAthlete().morale === m0, queued: !!L.state(single).queued };

    /* ---------- 6) The NIL shop ---------- */
    const sh = clone(g);
    L.state(sh).wallet.balance = 50000;
    const a3 = sh.getPlayerAthlete();
    const iq0 = a3.raceIQ;
    const keys = ['coldplunge', 'tent', 'gpswatch', 'dog', 'supps', 'designer'];
    o.shop = { all: keys.every((k) => D.NIL_SHOP.some((x) => x.key === k)), bought: keys.map((k) => L.buy(sh, k).ok) };
    o.shop.iq = a3.raceIQ - iq0;
    o.shop.watchAgain = L.shopStatus(sh, 'gpswatch').ok;
    o.shop.suppsAgain = L.shopStatus(sh, 'supps').ok;
    o.shop.designerAgain = L.shopStatus(sh, 'designer').ok;
    o.shop.inj = L.injMod(sh);
    o.shop.dev = L.devMod(sh);
    for (let i = 0; i < 8; i++) { L.state(sh).pending = null; sh.advanceWeek(); }
    o.shop.suppsLater = L.shopStatus(sh, 'supps').ok;
    o.shop.gone = ['spikes', 'tutor', 'watch'].every((k) => D.NIL_SHOP.some((x) => x.key === k));
    return o;
  });

  // 1) Coach shots
  ok(out.shots.school && out.shots.weight <= 0.5 && out.shots.notFinal, 'the recovery-shots scandal is rare, school-tied and never in a final season: ' + JSON.stringify(out.shots));
  ok(out.routes.start0 === 'fallout_shot' && out.routes.start1 === 'fallout' && out.routes.start2 === 'pressure' && out.routes.pressure1 === 'fallout_whistle', 'each first choice leads its own way: ' + JSON.stringify(out.routes));
  ok(out.routes.fallout0 === 'verdict_strong' && out.routes.fallout2 === 'verdict_mid' && out.routes.fallout_whistle2 === 'verdict_weak' && out.routes.fallout_shot1 === 'verdict_strong', 'what you tell investigators sets the verdict: ' + JSON.stringify(out.routes));
  ok(out.fired.newCoach && out.fired.oldFree, 'a fired coach leaves the school and the chair is filled: ' + JSON.stringify(out.fired));
  ok(out.fired.named, 'the verdict names the coach who was fired, not the new one: ' + out.fired.text);
  ok(out.fired.change && out.fired.window === 'offseason', 'the stay-or-portal decision opens, in the offseason window: ' + JSON.stringify(out.fired));
  ok(out.fired.next === 'new_era' && out.fired.aftermath.includes(out.fired.newName), 'the aftermath stage comes next and names the new coach: ' + out.fired.aftermath);
  ok(out.fired.news, 'the firing is in the news');
  ok(out.noDouble, 'an old story never fires a coach who is already gone');
  ok(out.cleared.next === 'frozen' && out.cleared.portal, 'a cleared coach freezes you out, and the portal is an answer');

  // 2) EPO
  ok(out.epoTake.race[0] <= 0.96 && out.epoTake.race[1] >= 8 && out.epoTake.minWeeks >= 5, 'EPO: an immense boost for weeks, no test for at least five: ' + JSON.stringify(out.epoTake));
  ok(out.epoMult <= 0.96, 'EPO makes your races about 4.5% faster: ' + out.epoMult);
  ok(out.epoA.stage === 'bsample' && !out.epoA.suspended && out.epoA.mult <= 0.96, 'a positive A sample: still racing, still boosted, the B sample next: ' + JSON.stringify(out.epoA));
  ok(out.epoB.suspended && out.epoB.weeks >= 40, 'the confirmed B sample brings the two-season ban: ' + JSON.stringify(out.epoB));

  // 3) False rumor
  ok(out.rumor.scheduled && out.rumor.minFame >= 15 && out.rumor.p > 0 && out.rumor.p <= 0.3, 'the rumor has its own career roll and needs some fame: ' + JSON.stringify(out.rumor));
  ok(!out.rumorNoRoll, 'a career that missed the roll never gets the rumor');
  ok(!out.rumorUnknown, 'an unknown runner never gets the rumor');
  ok(out.rumorStarts, 'a known runner who drew the roll gets it');
  ok(out.lawyer && !out.lawyer.suspended && /source_/.test(out.lawyer.next), 'a lawyer sorts it out at once: ' + JSON.stringify(out.lawyer));
  ok(out.wait && out.wait.suspended && out.wait.clean && out.wait.next === 'review' && out.wait.weeks >= 5, 'waiting it out: ineligible until the review: ' + JSON.stringify(out.wait));
  ok(out.wait && !out.wait.conduct && out.wait.meeting !== 'conduct', 'sitting out the rumor costs nothing with the coach: ' + JSON.stringify(out.wait));
  ok(out.dirtyConduct, 'a real suspension still costs you with the coach');
  ok(out.review && !out.review.suspended, 'the review clears you');

  // 4) Sketchy
  Object.entries(out.sketchy).forEach(([k, v]) => ok(v > 0.5, `${k}: caught more often than not (${v.toFixed(2)})`));

  // 5) Romance
  ['start', 'date', 'official', 'conflict', 'casual', 'meet', 'jealous', 'rocky', 'holidays', 'future'].forEach((k) => ok(out.romance.stages.includes(k), 'romance stage ' + k));
  ok(out.romance.shared && out.romance.conflictNext.every((n) => n === 'meet') && out.romance.casualNext === 'casual', 'the middle stages are shared and reached: ' + JSON.stringify(out.romance.conflictNext));
  ok(out.romance.together && out.romance.breakupEngaged, 'a year-two storyline follows, and an engagement ends the breakup storyline');
  ok(out.romance.he ? /\bHe\b/.test(out.romance.text) : /\bShe\b/.test(out.romance.text), 'shared stages read with the partner\'s pronouns: ' + out.romance.text);
  ok(out.transfer.morale <= 68 && !out.transfer.dating && out.transfer.done && out.transfer.queued === 'transfer_breakup', 'transferring ends the relationship, with a morale drop: ' + JSON.stringify(out.transfer));
  ok(out.transfer.pending === 'transfer_breakup' && /Riley/.test(out.transfer.popText), 'the breakup pop-up comes the next week: ' + JSON.stringify(out.transfer));
  ok(out.single.morale && !out.single.queued, 'a single runner who transfers loses nothing');

  // 6) Shop
  ok(out.shop.all && out.shop.bought.every(Boolean), 'all six new items can be bought: ' + JSON.stringify(out.shop.bought));
  ok(out.shop.iq === 1 && !out.shop.watchAgain, 'the GPS watch raises Race IQ once and stays owned');
  ok(!out.shop.suppsAgain && out.shop.suppsLater, 'the supplement pack runs eight weeks, then can be bought again');
  ok(out.shop.designerAgain, 'designer clothes are a one-time buy you can repeat, like the watch');
  ok(out.shop.inj < 0.85 && out.shop.dev > 1.04, 'the plunge, supplements and tent change injury risk and development: ' + out.shop.inj + ' ' + out.shop.dev);
  ok(out.shop.gone, 'the old items are still there');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-athlete-scandals');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-athlete-scandals: the coach scandal, EPO, the false rumor, sketchy choices, romance and the new NIL buys');
}

run().catch((e) => { console.error(e); process.exit(1); });
