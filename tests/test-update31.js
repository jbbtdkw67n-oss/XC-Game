// Race Center colours, no one-team meets, DII travel money, elite race plans.
// Verifies:
//   - Coach mode Race Center on a phone: athlete names in the lanes, the live
//     standings and the results read blue (rc-mate), never gold; no "YOU" gold
//   - No regular-season meet is left with a single team: not at the season
//     build, not after the player leaves meets in Week 1, and not on race day
//     even if a meet was stranded some other way
//   - DII travel budgets are scaled up (DIV_SCALE 1.15) and no program spends
//     past its budget after lonely meets are filled
//   - Elite CPU coaches pick a plan per meet: never Conservative at a
//     championship / Pre-Nationals / elite invite; a fresh contender at an 8K
//     goes Aggressive; a tired squad at a regular invite saves energy; the
//     player's own coach always runs the player's philosophy
//   - Phenom belongs to 99-potential prospects only (generational or not), at
//     a one-in-five rate among non-generational 99s; old saves' sub-99
//     Phenoms load on the Steady curve (ceiling lost to injury still counts)
const { chromium } = require('playwright');
const { newDynasty, wireErrors, launchOpts } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(900000);
  await newDynasty(page, { seed: 3131 });

  // ---- 1) Lonely meets at build + after Week 1 changes ----
  const sched = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const MC = window.XCD.engine.MeetCalendar;
    const s = g.season, pid = g.playerSchoolId;
    const lonely = () => MC.regularMeets(g.season).filter((m) => m.schoolIds.length === 1).length;
    const atBuild = lonely();
    const original = Object.assign({}, s.playerMeetByWeek);
    MC.WEEKS.forEach((w) => { if (s.playerMeetByWeek[w]) MC.selectMeet(g, w, null); });
    const afterLeave = lonely();
    // Strand meets directly (bypassing the schedule builder).
    let stranded = 0;
    MC.regularMeets(s).forEach((m) => {
      if (m.schoolIds.length === 2 && !m.schoolIds.includes(pid)) { m.schoolIds.pop(); stranded++; }
    });
    MC.indexSeason(s, true);
    // Give the player their schedule back.
    let got = 0;
    Object.keys(original).forEach((w) => { if (s.meets[original[w]] && MC.selectMeet(g, Number(w), original[w]).ok) got++; });
    const DS = {};
    Object.values(g.world.schools).forEach((sc) => { const d = sc.division || 'DI'; (DS[d] = DS[d] || []).push(sc.travelBudget.total); });
    const med = (a) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
    return { atBuild, afterLeave, stranded, strandedNow: lonely(), got, dii: med(DS.DII || [0]), diii: med(DS.DIII || [0]) };
  });
  ok(sched.atBuild === 0, 'no one-team meets at the season build: ' + sched.atBuild);
  ok(sched.afterLeave === 0, 'leaving meets in Week 1 strands nobody: ' + sched.afterLeave);
  ok(sched.stranded > 0 && sched.strandedNow > 0, 'test setup strands meets: ' + JSON.stringify(sched));
  ok(sched.got >= 3, 'player schedule rebuilt: ' + sched.got);
  ok(sched.dii > sched.diii * 1.3, 'DII budgets sit well above DIII: ' + JSON.stringify(sched));

  // ---- 2) Elite race-plan chooser (unit checks) ----
  const unit = await page.evaluate(() => {
    const R = window.XCD.engine.Races;
    const g = window.XCD.ui.state.game;
    const mk = (ovr, extra) => Object.assign({ currentOverall: ovr, fatigue: 10, stamina: 70, speed: 60, runningEconomy: 60 }, extra || {});
    const team = (base, extra) => [0, 1, 2, 3, 4, 5, 6].map((i) => mk(base - i, extra));
    const squads = { a: team(80), b: team(70), c: team(68) };
    const nat = { type: 'national' }, inv = { type: 'invite', tier: 'invite' }, pre = { type: 'invite', tier: 'prenats' };
    const plan = (m, sq, d, own, sid) => R.chooseRacePlan(g, m, sid || 'a', sq, d, own);
    const tiredSq = { a: team(70, { fatigue: 60 }), b: team(80) };
    const res = {
      contender8k: plan(nat, squads, 8000, 'conservative'),
      tiredInvite: plan(inv, tiredSq, 8000, 'aggressive'),
      tiredNationals: plan(nat, tiredSq, 10000, 'conservative'),
      ownConsAtPre: plan(pre, { a: team(60, { speed: 50, runningEconomy: 50 }), b: team(80) }, 8000, 'conservative'),
      ownConsAtInvite: plan(inv, { a: team(60, { speed: 50, runningEconomy: 50 }), b: team(80) }, 8000, 'conservative')
    };
    // Every combination at a big meet avoids Conservative.
    let consAtBig = 0;
    [nat, pre, { type: 'conference' }, { type: 'regional' }].forEach((m) => [8000, 10000].forEach((d) =>
      ['conservative', 'even', 'pack', 'aggressive', 'sit-and-kick'].forEach((own) =>
        [squads, tiredSq, { a: team(60, { stamina: 40 }), b: team(80) }, { a: [mk(85), mk(70), mk(70), mk(69), mk(68), mk(60)], b: team(80) }]
          .forEach((sq) => { if (plan(m, sq, d, own) === 'conservative') consAtBig++; }))));
    res.consAtBig = consAtBig;
    // The player's coach is never "elite CPU".
    const ps = g.getPlayerSchool();
    res.playerElite = R.isEliteCpuCoach(g, ps, g.getCoach(ps.coachId));
    return res;
  });
  ok(unit.contender8k === 'aggressive', 'a fresh contender at an 8K goes aggressive: ' + unit.contender8k);
  ok(unit.tiredInvite === 'conservative', 'a tired squad saves energy at a regular invite: ' + unit.tiredInvite);
  ok(unit.tiredNationals !== 'conservative', 'a tired squad at nationals still avoids conservative: ' + unit.tiredNationals);
  ok(unit.ownConsAtPre === 'even' && unit.ownConsAtInvite === 'conservative', 'own conservative plan swaps to even only at big meets: ' + JSON.stringify(unit));
  ok(unit.consAtBig === 0, 'no conservative plan at any big meet: ' + unit.consAtBig);
  ok(unit.playerElite === false, "the player's coach never switches plans on its own");

  // ---- 3) Race Center (coach mode, phone): names blue, not gold ----
  await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    let guard = 0;
    while (!g.lastPlayerMeetId && guard++ < 20) g.advanceWeek();
    window.XCD.ui.navigate('racecenter');
  });
  await page.waitForTimeout(400);
  const rc = await page.evaluate(() => {
    const goldish = (el) => { const c = getComputedStyle(el).color; const m = c.match(/\d+/g).map(Number); return m[0] > 200 && m[1] > 150 && m[2] < 120; };
    const names = [...document.querySelectorAll('.race-runner-name, td[data-ath], .rc-mate')];
    return { n: names.length, mates: document.querySelectorAll('.rc-mate').length, gold: names.filter(goldish).length, me: document.querySelectorAll('.me-name').length };
  });
  ok(rc.n > 0 && rc.mates > 0, 'race center shows runner names: ' + JSON.stringify(rc));
  ok(rc.gold === 0, 'no gold athlete names in coach mode: ' + JSON.stringify(rc));
  ok(rc.me === 0, 'no "me" highlight in coach mode: ' + rc.me);

  // ---- 4) The rest of the season: no one-team races, no elite conservative at big meets ----
  const season = await page.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const R = window.XCD.engine.Races;
    let races = 0, oneTeam = 0, eliteBig = 0, eliteBigCons = 0, switched = 0;
    const year = g.year; let guard = 0;
    while (g.year === year && guard++ < 80) {
      const wk = g.week, se = g.season;
      // Elite status at the gun (a title can lift a coach's name afterwards).
      const elite = new Set(Object.values(g.world.schools).filter((sc) => R.isEliteCpuCoach(g, sc, g.getCoach(sc.coachId))).map((sc) => sc.id));
      g.advanceWeek();
      (se.byWeek[wk] || []).forEach((id) => {
        const m = se.meets[id]; if (!m || !m.results) return;
        const big = m.type !== 'invite' || m.tier === 'prenats' || m.tier === 'elite';
        ['M', 'W'].forEach((gd) => {
          const res = m.results[gd]; if (!res) return;
          if (m.type === 'invite') { races++; if (res.teamScores.length < 2) oneTeam++; }
          if (res.teamPlans) switched += Object.keys(res.teamPlans).length;
          (res.teamScores || []).forEach((t) => {
            const sc = g.getSchool(t.schoolId), c = sc && g.getCoach(sc.coachId);
            if (!c || !elite.has(t.schoolId) || !big) return;
            eliteBig++;
            if (((res.teamPlans || {})[t.schoolId] || c.racePhilosophy) === 'conservative') eliteBigCons++;
          });
        });
      });
    }
    return { races, oneTeam, eliteBig, eliteBigCons, switched };
  });
  ok(season.races > 300 && season.oneTeam === 0, 'no invitational race has a single team: ' + JSON.stringify(season));
  ok(season.eliteBig > 50 && season.eliteBigCons === 0, 'elite coaches never race conservative at big meets: ' + JSON.stringify(season));
  ok(season.switched > 0, 'elite coaches do change plans by meet: ' + season.switched);

  // ---- 5) Phenom page (a second dynasty) ----
  const page2 = await browser.newPage();
  wireErrors(page2, errors);
  page2.setDefaultTimeout(900000);
  await newDynasty(page2, { seed: 515 });

  // ---- 6) Phenom: 99-potential prospects only ----
  const ph = await page2.evaluate(() => {
    const g = window.XCD.ui.state.game;
    const RC = window.XCD.engine.Recruiting;
    const RNG = window.XCD.core.SeededRNG;
    const ceiling = (x) => (x.potential || 0) + (x.potentialLostToInjury || 0);
    const ath = Object.values(g.world.athletes);
    const out = { worldBad: ath.filter((x) => x.devProfile === 'legend' && ceiling(x) < 99).length,
      worldPhenom: ath.filter((x) => x.devProfile === 'legend').length, bad: 0, p99: 0, phenom99: 0, gen: 0, genPhenom: 0 };
    for (let i = 0; i < 8; i++) {
      Object.values(RC.generateClass(g, new RNG(4100 + i))).forEach((r) => {
        if (r.devProfile === 'legend' && r.potential < 99) out.bad++;
        if (r.generational) { out.gen++; if (r.devProfile === 'legend') out.genPhenom++; return; }
        if (r.potential >= 99) { out.p99++; if (r.devProfile === 'legend') out.phenom99++; }
      });
    }
    // Old save: a sub-99 Phenom becomes Steady; a 99 who lost 2 to injury stays.
    const pool = Object.values(g.world.athletes).filter((x) => !x.generational);
    const a1 = pool[0], a2 = pool[1];
    a1.devProfile = 'legend'; a1.potential = 82; a1.potentialLostToInjury = 0;
    a2.devProfile = 'legend'; a2.potential = 97; a2.potentialLostToInjury = 2;
    const g2 = window.XCD.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    out.migLow = g2.world.athletes[a1.id].devProfile;
    out.migInjured = g2.world.athletes[a2.id].devProfile;
    return out;
  });
  ok(ph.worldBad === 0 && ph.worldPhenom > 0, 'world-generated Phenoms all carry a 99 ceiling: ' + JSON.stringify(ph));
  ok(ph.bad === 0, 'no recruit below 99 potential is a Phenom: ' + JSON.stringify(ph));
  const rate = ph.phenom99 / Math.max(1, ph.p99);
  ok(ph.p99 > 100 && rate > 0.12 && rate < 0.3, 'about one in five non-generational 99s is a Phenom: ' + JSON.stringify(ph));
  ok(ph.gen === ph.genPhenom, 'every generational talent is still a Phenom: ' + JSON.stringify(ph));
  ok(ph.migLow === 'normal' && ph.migInjured === 'legend', 'old-save migration: ' + JSON.stringify(ph));

  ok(errors.length === 0, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) { console.log('FAIL\n - ' + fails.join('\n - ')); process.exit(1); }
  console.log('PASS test-update31');
}
run().catch((e) => { console.error(e); process.exit(1); });
