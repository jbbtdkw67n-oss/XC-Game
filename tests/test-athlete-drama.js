// Athlete Career: recruiting drama (js/data/athletedrama.js, js/engine/athletedrama.js).
// Verifies:
//   - Content: every drama decision has 2+ choices, result text, odds that
//     add up and a valid "let it ride" choice; the documentary's stages link
//   - The ultimatum (every recruit): about a third of careers, decided once
//     per career; only weeks 6-12, uncommitted, two Top 5 programs with
//     offers; at most once. Commit ends it; calling the bluff or asking for
//     time rolls each program on its own (bluffing likelier the more it wants
//     you, ~always for a generational talent); a program that wasn't
//     bluffing pulls for good and its coach holds a grudge
//   - Grudges: the transfer portal skips that coach's program, and a grudge
//     coach who ends up coaching you costs the relationship once
//   - Generational only: the envelope (take, report), the podcast, the
//     documentary storyline through the weekly tick, "overrated" after a
//     loss, the commitment show (TV fame, the hat fake-out burns a finalist);
//     none of it for other recruits
//   - The envelope in college: an NCAA probe if you signed there, a leak if
//     you didn't; telling the truth suspends you and repays the cash
//   - State survives a save round-trip; the pop-up and the board's grudge note
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(600000);
  await pinRandom(page, 57);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) Content ----
  const content = await page.evaluate(() => {
    const AC = window.XCD.data.ATHLETE_CAREER;
    const bad = [];
    const chk = (where, c) => {
      const text = (c.fx && (c.fx.text || c.fx.drama)) || (c.outcomes && c.outcomes.length && c.outcomes.every((o) => o.fx && (o.fx.text || o.fx.drama)));
      if (!text) bad.push(where + ': no result');
      if (c.outcomes) { const p = c.outcomes.reduce((t, o) => t + o.p, 0); if (Math.abs(p - 1) > 1e-6) bad.push(where + ': odds ' + p); }
    };
    AC.DRAMA_DILEMMAS.forEach((d) => {
      if (!(d.choices.length >= 2)) bad.push(d.key + ': one choice');
      if ((d.ignore || 0) >= d.choices.length) bad.push(d.key + ': bad ignore');
      d.choices.forEach((c) => chk(d.key, c));
    });
    AC.DRAMA_STORYLINES.forEach((st) => Object.entries(st.stages).forEach(([k, sg]) => sg.choices.forEach((c) => {
      chk(st.key + ':' + k, c);
      if (c.next && !st.stages[c.next[0]]) bad.push(st.key + ': bad next');
    })));
    return {
      keys: AC.DRAMA_DILEMMAS.map((d) => d.key).sort().join(),
      inRandomPool: AC.DILEMMAS.some((d) => d.key.startsWith('gen_') || d.key.startsWith('rec_')) || AC.STORYLINES.some((s) => s.key === 'gen_doc'),
      docStages: Object.keys(AC.DRAMA_STORYLINES[0].stages).join(),
      bad
    };
  });
  ok(content.keys === 'gen_bag,gen_bag_leak,gen_bag_probe,gen_overrated,gen_podcast,gen_show,rec_ultimatum', 'the drama decisions: ' + content.keys);
  ok(!content.inRandomPool, 'drama decisions never come from the random dilemma pool');
  ok(content.docStages === 'start,midway,premiere', 'the documentary runs in three stages: ' + content.docStages);
  ok(!content.bad.length, 'content is consistent: ' + content.bad.join(' | '));

  // ---- 2) The ultimatum ----
  const ult = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, L = X.engine.AthleteLife, Dr = X.engine.AthleteDrama, AC = X.engine.AthleteCareer;
    const D = X.data.ATHLETE_CAREER.DRAMA;
    const RNG = X.core.SeededRNG;
    const clone = (g) => X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    const out = {};
    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 4, potential: 85 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 31 });
    Dr.state(g).ultRoll = false;
    while (g.week < 6) { const v = L.pendingView(g); if (v) L.resolve(g, v.choices.findIndex((c) => c.affordable)); g.advanceWeek(); }
    L.state(g).pending = null;
    const rs = AR.state(g);
    // Two programs with offers on the Top 5.
    let offers = AR.liveOffers(g);
    if (offers.length < 3) {
      Object.keys(rs.schools).filter((sid) => !rs.schools[sid].offer).slice(0, 3 - offers.length).forEach((sid) => AR._makeOffer(g, sid, new RNG(5), 'test'));
      offers = AR.liveOffers(g);
    }
    AR.setTop5(g, offers.slice(0, 3));
    out.top5 = AR.state(g).top5.length;
    out.gen = Dr.bluffOdds(g, 85) < 0.9;

    // The career roll: about a third of careers.
    let yes = 0;
    const seed0 = g.seed;
    for (let i = 1; i <= 600; i++) { g.seed = i * 7919; Dr.state(g).ultRoll = null; if (Dr._ultRolled(g, Dr.state(g))) yes++; }
    g.seed = seed0;
    out.careerRate = yes / 600;
    // Decided once: the same career keeps its answer.
    Dr.state(g).ultRoll = null;
    const first = Dr._ultRolled(g, Dr.state(g));
    out.sticky = [1, 2, 3].every(() => Dr._ultRolled(g, Dr.state(g)) === first);

    const keep = D.ULT_WEEK_P;
    D.ULT_WEEK_P = 1;
    const fresh = (gg) => { const d = Dr.state(gg); d.ultRoll = true; d.ult = null; d.last = null; return d; };
    // A roll of "no" means never.
    Dr.state(g).ultRoll = false; Dr.state(g).ult = null; Dr.state(g).last = null;
    out.rolledNo = Dr.due(g, new RNG(1));
    fresh(g);
    // Not before week 6 or after week 12, not once committed.
    const wk = g.week;
    g.week = 5; out.early = Dr.due(g, new RNG(2)); fresh(g);
    g.week = 13; out.late = Dr.due(g, new RNG(3)); fresh(g);
    g.week = wk;
    const gc = clone(g); fresh(gc); AR.commit(gc, AR.state(gc).top5[0]); out.committed = Dr.due(gc, new RNG(4));
    // It comes, with two of your Top 5 programs.
    const due = Dr.due(g, new RNG(5));
    out.dueKey = due && due.key;
    out.pairOk = !!(due && due.vars.sidA !== due.vars.sidB && [due.vars.sidA, due.vars.sidB].every((sid) => AR.state(g).top5.includes(sid) && AR.state(g).schools[sid].offer));
    out.once = Dr.due(g, new RNG(6));
    // The pop-up.
    L._present(g, 'dilemma', 'rec_ultimatum', null, new RNG(7), due.vars);
    const v = L.pendingView(g);
    out.view = { n: v.choices.length, ignore: v.choices[v.ignore].label, names: v.text.includes(due.vars.schoolA) && v.text.includes(due.vars.schoolB) && v.choices[0].label.includes(due.vars.schoolA) };
    window.__ult = clone(g);
    window.__ultVars = due.vars;

    const B = Object.assign({}, D.ULT_BLUFF);
    const T = Object.assign({}, D.ULT_TIME);
    const scenario = (idx, setup) => {
      const gg = clone(g);
      setup();
      const r = L.resolve(gg, idx);
      Object.assign(D.ULT_BLUFF, B); Object.assign(D.ULT_TIME, T);
      const s2 = AR.state(gg);
      return { gg, r, pulled: [due.vars.sidA, due.vars.sidB].filter((sid) => s2.schools[sid].pulled).length, grudges: Object.keys(Dr.state(gg).grudges).length, committed: s2.committedTo, result: Dr.state(gg).ult.result };
    };
    // Nobody bluffing: both pull, both coaches remember.
    const hard = scenario(3, () => { D.ULT_BLUFF.base = 0; D.ULT_BLUFF.max = 0; });
    out.hard = { pulled: hard.pulled, grudges: hard.grudges, result: hard.result, reason: AR.state(hard.gg).schools[due.vars.sidA].pulled.reason,
      cantRecommit: !AR.canCommit(hard.gg, due.vars.sidA).ok,
      grudgeFor: !!Dr.grudgeFor(hard.gg, due.vars.sidA), news: hard.gg.newsLog.slice(0, 6).some((n) => /want kids who want to be here/.test(n.text || n)) };
    window.__burned = hard.gg;
    // Both bluffing: the offers stand.
    const soft = scenario(3, () => { D.ULT_BLUFF.base = 1; D.ULT_BLUFF.max = 1; });
    out.soft = { pulled: soft.pulled, grudges: soft.grudges, result: soft.result };
    // Commit to one: done.
    const pickA = scenario(0, () => {});
    out.pickA = { committed: pickA.committed === due.vars.sidA, result: pickA.result };
    // Ask for time: a coach who grants it keeps the offer.
    const time = scenario(2, () => { D.ULT_TIME.base = 1; });
    out.time = { pulled: time.pulled, result: time.result };
    // Asking for time and not getting it is a no.
    const noTime = scenario(2, () => { D.ULT_TIME.base = -5; D.ULT_TIME.rel = 0; D.ULT_TIME.visit = 0; D.ULT_BLUFF.base = 0; D.ULT_BLUFF.max = 0; });
    out.noTime = { pulled: noTime.pulled };
    // Left unanswered when the week advances: you called their bluff.
    const ride = clone(g);
    const s = L.state(ride);
    s.pending.y = ride.year;
    ride.advanceWeek();
    out.ride = Dr.state(ride).ult.result;
    D.ULT_WEEK_P = keep;

    // Bluffing is likelier the more a program wants you.
    out.odds = [Dr.bluffOdds(g, 40), Dr.bluffOdds(g, 65), Dr.bluffOdds(g, 90)];
    // Generational talent: nobody really pulls.
    const gspec = Object.assign(AC.defaultSpec(), { sandbox: true, generational: true });
    const gg = X.engine.GameState.newGame({ athleteSpec: gspec, seed: 32 });
    out.genOdds = Dr.bluffOdds(gg, 40);
    // Save round trip.
    const rt = clone(hard.gg);
    out.saved = Object.keys(Dr.state(rt).grudges).length === 2 && Dr.state(rt).ult.result === hard.result;
    return out;
  });
  ok(ult.top5 >= 2, 'two Top 5 programs with offers: ' + ult.top5);
  ok(ult.careerRate > 0.27 && ult.careerRate < 0.39 && ult.sticky, 'the ultimatum is possible in about a third of careers, decided once: ' + ult.careerRate.toFixed(2));
  ok(!ult.rolledNo, 'a career rolled "no" never gets it');
  ok(!ult.early && !ult.late && !ult.committed, 'only weeks 6-12, and never once committed');
  ok(ult.dueKey === 'rec_ultimatum' && ult.pairOk, 'it comes from two Top 5 programs with offers: ' + ult.dueKey);
  ok(!ult.once || ult.once.key !== 'rec_ultimatum', 'at most once a career');
  ok(ult.view.n === 4 && ult.view.ignore === 'Call their bluff' && ult.view.names, 'the pop-up names both programs; unanswered calls the bluff: ' + JSON.stringify(ult.view));
  ok(ult.hard.pulled === 2 && ult.hard.grudges === 2 && ult.hard.result === 'pulled/pulled' && /deadline/.test(ult.hard.reason) && ult.hard.cantRecommit && ult.hard.grudgeFor && ult.hard.news, 'not bluffing: offers pulled for good, coaches hold grudges, the coach speaks up: ' + JSON.stringify(ult.hard));
  ok(ult.soft.pulled === 0 && ult.soft.grudges === 0 && ult.soft.result === 'bluff/bluff', 'bluffing: the offers stand: ' + JSON.stringify(ult.soft));
  ok(ult.pickA.committed && ult.pickA.result === 'a', 'committing to one ends it: ' + JSON.stringify(ult.pickA));
  ok(ult.time.pulled === 0 && ult.time.result === 'time/time', 'more time, granted: ' + JSON.stringify(ult.time));
  ok(ult.noTime.pulled === 2, 'more time, refused, by programs that meant it: ' + JSON.stringify(ult.noTime));
  ok(/pulled|bluff/.test(ult.ride || ''), 'left unanswered, the deadline passes: ' + ult.ride);
  ok(ult.odds[0] < ult.odds[1] && ult.odds[1] < ult.odds[2], 'the more a program wants you, the likelier a bluff: ' + ult.odds.map((x) => x.toFixed(2)));
  ok(ult.genOdds >= 0.95, 'a generational talent: almost always a bluff: ' + ult.genOdds);
  ok(ult.saved, 'grudges and the result survive a save');

  // ---- 3) Generational drama ----
  const gen = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, L = X.engine.AthleteLife, Dr = X.engine.AthleteDrama, AC = X.engine.AthleteCareer;
    const D = X.data.ATHLETE_CAREER.DRAMA;
    const RNG = X.core.SeededRNG;
    const clone = (g) => X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    const out = {};
    const keys = ['BAG_P', 'DOC_P', 'POD_P', 'SHOW_P', 'LOSS_P', 'ULT_CAREER_P', 'PROBE_P', 'LEAK_P'];
    const saved = {}; keys.forEach((k) => { saved[k] = D[k]; });
    const only = (k) => { keys.forEach((x) => { D[x] = 0; }); if (k) D[k] = 1; };
    const reset = (gg) => { gg.athleteCareer.drama = null; const d = Dr.state(gg); d.ultRoll = false; L.state(gg).pending = null; return d; };
    const answer = (gg) => { const v = L.pendingView(gg); if (v) L.resolve(gg, v.choices.findIndex((c) => c.affordable)); };

    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, generational: true });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 41 });
    only(null);
    while (g.week < 5) { answer(g); g.advanceWeek(); }
    reset(g);
    // Other recruits never see it.
    const spec4 = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 5 });
    const g4 = X.engine.GameState.newGame({ athleteSpec: spec4, seed: 42 });
    while (g4.week < 5) { answer(g4); g4.advanceWeek(); }
    reset(g4);
    out.nonGen = ['BAG_P', 'DOC_P', 'POD_P', 'SHOW_P'].map((k) => { only(k); Dr.state(g4).last = null; const r = Dr.due(g4, new RNG(3)); return r && r.key; }).filter(Boolean);

    // The envelope.
    only('BAG_P');
    const bag = Dr.due(g, new RNG(4));
    out.bagKey = bag && bag.key;
    const bagSid = bag.vars.bagSid;
    const want0 = AR.state(g).schools[bagSid].want;
    const take = clone(g);
    L._present(take, 'dilemma', 'gen_bag', null, new RNG(5), bag.vars);
    const bal0 = L.summary(take).balance;
    const tr = L.resolve(take, 0);
    out.take = { gain: L.summary(take).balance - bal0, took: Dr.state(take).bag.took, want: AR.state(take).schools[bagSid].want - want0, room: Math.min(12, 99 - want0), text: tr.text };
    const report = clone(g);
    L._present(report, 'dilemma', 'gen_bag', null, new RNG(5), bag.vars);
    const fame0 = L.state(report).fame;
    L.resolve(report, 2);
    out.report = { want: AR.state(report).schools[bagSid].want - want0, fame: L.state(report).fame - fame0, took: Dr.state(report).bag.took };
    window.__bagTake = take;
    window.__bagSid = bagSid;

    // The podcast: the humble answer warms every offer.
    only('POD_P'); Dr.state(g).last = null;
    const pod = Dr.due(g, new RNG(6));
    out.podKey = pod && pod.key;
    const pg = clone(g);
    L._present(pg, 'dilemma', 'gen_podcast', null, new RNG(7), pod.vars);
    const offs = AR.liveOffers(pg);
    const w0 = offs.map((sid) => AR.state(pg).schools[sid].want);
    L.resolve(pg, 1);
    out.podWarm = offs.length > 0 && offs.every((sid, i) => AR.state(pg).schools[sid].want >= Math.min(99, w0[i] + 2));

    // The documentary, through the weekly tick.
    const dg = clone(g); reset(dg); only('DOC_P');
    // A storyline already under way would take the week first (which one
    // depends on the world's random stream); clear the stage for this one.
    L.state(dg).stories = {};
    dg.week = 4;
    const rate = X.data.ATHLETE_CAREER.DILEMMA_RATE; X.data.ATHLETE_CAREER.DILEMMA_RATE = 0;
    dg.advanceWeek();
    const p = L.state(dg).pending;
    out.doc = { kind: p && p.kind, key: p && p.key, story: !!L.state(dg).stories.gen_doc };
    if (p && p.key === 'gen_doc') {
      L.resolve(dg, 0);
      const st = L.state(dg).stories.gen_doc;
      out.doc.next = st.stage;
      out.doc.inWeeks = st.at - (dg.year * X.data.CALENDAR.WEEKS_PER_YEAR + dg.week);
    }
    X.data.ATHLETE_CAREER.DILEMMA_RATE = rate;

    // "Overrated" after a loss (and not after a win).
    only('LOSS_P');
    const HS = X.engine.HighSchool;
    const lr = HS.lastResult;
    HS.lastResult = () => ({ w: g.week, place: 1, name: 'State Meet' });
    Dr.state(g).last = null;
    out.afterWin = Dr.due(g, new RNG(8));
    HS.lastResult = () => ({ w: g.week, place: 4, name: 'State Meet' });
    Dr.state(g).last = null;
    const ov = Dr.due(g, new RNG(8));
    HS.lastResult = lr;
    out.overrated = ov && ov.key;
    if (ov) { L._present(g, 'dilemma', 'gen_overrated', null, new RNG(9), ov.vars); const v = L.pendingView(g); out.overText = /State Meet/.test(v.text) && !/\{/.test(v.text); L.state(g).pending = null; }

    // The commitment show.
    only('SHOW_P'); Dr.state(g).last = null;
    const rs = AR.state(g);
    let live = AR.liveOffers(g);
    if (live.length < 3) {
      Object.keys(rs.schools).filter((sid) => !rs.schools[sid].offer).slice(0, 3).forEach((sid) => AR._makeOffer(g, sid, new RNG(5), 'test'));
      live = AR.liveOffers(g);
    }
    AR.setTop5(g, live.slice(0, 3));
    const show = Dr.due(g, new RNG(10));
    out.showKey = show && show.key;
    const fake = clone(g);
    L._present(fake, 'dilemma', 'gen_show', null, new RNG(11), null);
    L.resolve(fake, 1);
    const pickSid = AR.state(fake).top5[0];
    const decoySid = AR.state(fake).top5[1];
    const fr = AR.commit(fake, pickSid);
    out.fake = { mode: fr.show && fr.show.mode, decoyPulled: !!AR.state(fake).schools[decoySid].pulled, grudge: !!Dr.grudgeFor(fake, decoySid),
      news: fake.newsLog.slice(0, 8).some((n) => /LIVE/.test(n.text || n)) };
    const tv = clone(g);
    L._present(tv, 'dilemma', 'gen_show', null, new RNG(11), null);
    L.resolve(tv, 0);
    const tvFame = L.state(tv).fame;
    const tr2 = AR.commit(tv, AR.state(tv).top5[0]);
    out.tv = { mode: tr2.show && tr2.show.mode, fame: L.state(tv).fame - tvFame };
    // A second commitment (after a decommit) is no show.
    AR.decommit(tv);
    const again = AR.commit(tv, AR.state(tv).top5.find((sid) => AR.liveOffers(tv).includes(sid)) || AR.liveOffers(tv)[0]);
    out.tvOnce = !again.show;

    keys.forEach((k) => { D[k] = saved[k]; });
    return out;
  });
  ok(!gen.nonGen.length, 'other recruits get none of the generational drama: ' + gen.nonGen);
  ok(gen.bagKey === 'gen_bag', 'the envelope arrives: ' + gen.bagKey);
  ok(gen.take.gain === 25000 && gen.take.took && gen.take.want === gen.take.room, 'taking it: $25,000 and that program goes all in: ' + JSON.stringify(gen.take));
  ok(gen.report.want <= -20 && gen.report.fame >= 3 && !gen.report.took, 'reporting it: a clean name, a cooler program: ' + JSON.stringify(gen.report));
  ok(gen.podKey === 'gen_podcast' && gen.podWarm, 'the podcast; a humble hour warms every offer');
  ok(gen.doc.kind === 'story' && gen.doc.key === 'gen_doc' && gen.doc.story && gen.doc.next === 'midway' && gen.doc.inWeeks === 4, 'the documentary storyline starts through the weekly tick and continues: ' + JSON.stringify(gen.doc));
  ok(!gen.afterWin && gen.overrated === 'gen_overrated' && gen.overText, '"overrated" after a loss, never after a win');
  ok(gen.showKey === 'gen_show', 'the commitment show is offered: ' + gen.showKey);
  ok(gen.fake.mode === 'fake' && gen.fake.decoyPulled && gen.fake.grudge && gen.fake.news, 'the hat fake-out burns a finalist: ' + JSON.stringify(gen.fake));
  ok(gen.tv.mode === 'tv' && gen.tv.fame > 2 && gen.tvOnce, 'live on TV: fame, once: ' + JSON.stringify(gen.tv));

  // ---- 4) College: the envelope comes back; grudges ----
  const col = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, L = X.engine.AthleteLife, Dr = X.engine.AthleteDrama;
    const D = X.data.ATHLETE_CAREER.DRAMA;
    const clone = (g) => X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    const out = {};
    const keys = ['BAG_P', 'DOC_P', 'POD_P', 'SHOW_P', 'LOSS_P', 'PROBE_P', 'LEAK_P'];
    const saved = {}; keys.forEach((k) => { saved[k] = D[k]; });
    keys.forEach((k) => { D[k] = 0; });
    const answer = (gg) => { const v = L.pendingView(gg); if (v && !/^gen_bag_/.test(v.key)) L.resolve(gg, v.choices.findIndex((c) => c.affordable)); };
    const toCollege = (gg, sid) => {
      if (!AR.canCommit(gg, sid).ok) X.engine.AthleteRecruiting._makeOffer(gg, sid, new X.core.SeededRNG(3), 'test');
      AR.commit(gg, sid);
      while (gg.athleteCareer.phase !== 'college') { answer(gg); gg.advanceWeek(); }
    };
    const there = window.__bagTake;
    const bagSid = window.__bagSid;
    const elsewhere = clone(there);
    toCollege(there, bagSid);
    out.signedThere = there.getPlayerAthlete().schoolId === bagSid;
    D.PROBE_P = 1;
    let probe = null;
    for (let i = 0; i < 14 && !probe; i++) {
      const v = L.pendingView(there);
      if (v && v.key === 'gen_bag_probe') { probe = v; break; }
      answer(there); there.advanceWeek();
    }
    out.probe = !!probe;
    if (probe) {
      out.probeWeek = there.week;
      const bal0 = L.summary(there).balance;
      L.resolve(there, 0);
      out.truth = { suspended: L.isSuspended(there, there.getPlayerAthlete()), repaid: bal0 - L.summary(there).balance, settled: !!Dr.state(there).bag.settled };
      // Once a career.
      Dr.state(there).last = null;
      out.again = Dr.due(there, new X.core.SeededRNG(9));
    }
    // Signed elsewhere: the booster may talk.
    const other = AR.liveOffers(elsewhere).find((sid) => sid !== bagSid);
    toCollege(elsewhere, other);
    D.LEAK_P = 1;
    let leak = null;
    for (let i = 0; i < 14 && !leak; i++) {
      const v = L.pendingView(elsewhere);
      if (v && v.key === 'gen_bag_leak') { leak = v; break; }
      answer(elsewhere); elsewhere.advanceWeek();
    }
    out.leak = !!leak && /\$|cash/.test(leak.text);

    // A grudge coach who becomes your coach costs the relationship, once.
    const a = there.getPlayerAthlete();
    const school = there.getSchool(a.schoolId);
    L.state(there).pending = null;
    a.coachRelationship = 70;
    Dr.state(there).grudges[school.coachId] = { schoolId: school.id, school: school.name, coach: 'Coach X', why: 'you let their deadline pass', y: there.year, w: there.week, applied: false };
    Dr.processWeek(there);
    out.relHit = 70 - a.coachRelationship;
    Dr.processWeek(there);
    out.relOnce = 70 - a.coachRelationship === out.relHit;
    // The portal skips a program whose coach holds a grudge.
    const burned = window.__burned;
    const P = X.engine.AthletePortal;
    const target = Object.values(there.world.schools).find((s) => s.id !== a.schoolId && s.coachId && (a.gender === 'M' ? s.rosterM : s.rosterW).length);
    const rng = new X.core.SeededRNG(4);
    const before = P._candidates(there, a, true, rng).some((c) => c.school.id === target.id);
    Dr.state(there).grudges[target.coachId] = { schoolId: target.id, school: target.name, coach: '', why: 'test', y: there.year, w: 1, applied: false };
    const after = P._candidates(there, a, true, new X.core.SeededRNG(4)).some((c) => c.school.id === target.id);
    out.portal = { before, after };
    out.burnedNote = Object.keys(Dr.state(burned).grudges).length;
    keys.forEach((k) => { D[k] = saved[k]; });
    return out;
  });
  ok(col.signedThere, 'signed with the school that paid');
  ok(col.probe && col.probeWeek >= 3 && col.probeWeek <= 12, 'an NCAA probe in college, weeks 3-12: ' + col.probeWeek);
  ok(col.truth && col.truth.suspended && col.truth.repaid === 25000 && col.truth.settled && !col.again, 'telling the truth: suspended, the cash repaid, settled for good: ' + JSON.stringify(col.truth));
  ok(col.leak, 'signed elsewhere: the jilted booster talks');
  ok(col.relHit === 18 && col.relOnce, 'a grudge coach costs the relationship once: ' + col.relHit);
  ok(col.portal.after === false, 'the portal skips a program whose coach holds a grudge: ' + JSON.stringify(col.portal));

  // ---- 5) UI ----
  await page.evaluate(() => {
    const X = window.XCD;
    X.ui.state.game = window.__ult; X.ui.state.currentScreen = 'athlete'; X.ui.renderShell();
    const m = document.getElementById('active-modal'); if (m) m.remove();
    X.ui.athleteDecision(window.__ult);
  });
  await page.waitForSelector('#active-modal [data-dchoice]');
  const pop = await page.evaluate(() => ({
    n: document.querySelectorAll('#active-modal [data-dchoice]').length,
    text: document.querySelector('#active-modal').innerText
  }));
  ok(pop.n === 4 && pop.text.includes('Commit by Friday') && pop.text.includes('Call their bluff'), 'the ultimatum pop-up: ' + pop.n);
  await page.click('#active-modal [data-dchoice="0"]');
  await page.waitForSelector('#active-modal [data-dresult-close]');
  await page.click('#active-modal [data-dresult-close]');
  await page.evaluate(() => {
    const X = window.XCD;
    X.ui.state.game = window.__burned; X.ui.state.currentScreen = 'athrecruit'; X.ui.renderShell();
    const m = document.getElementById('active-modal'); if (m) m.remove();
  });
  await page.waitForSelector('#ac-programs');
  const board = await page.evaluate(() => document.querySelectorAll('#ac-programs .ac-grudge').length);
  ok(board >= 2, 'the board notes each coach who holds a grudge: ' + board);

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-athlete-drama');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-athlete-drama: the ultimatum, generational drama, the envelope in college and grudges');
}

run().catch((e) => { console.error(e); process.exit(1); });
