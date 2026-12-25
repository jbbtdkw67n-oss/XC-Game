/*
 * XC Dynasty - Athlete Career, Phase 4: life off the course.
 *
 *   - Money: a wallet of real, spendable dollars. NIL from your signing
 *     contract is paid weekly in college, brand money flows once you have a
 *     following, and deals and dilemmas add or cost money. The NIL shop
 *     turns it into real effects (spikes, a tutor, physio, altitude camp...).
 *   - Fame: 0-100. Results, the social share of your week, viral moments
 *     and choices move it; it scales deal offers and brand income.
 *   - Dilemmas: about one every two to three weeks a choice arrives (40
 *     one-offs and 10 multi-week storylines, js/data/athletedilemmas.js).
 *     It waits for an answer during the week; if the week advances
 *     unanswered, the dilemma's "let it ride" choice is taken.
 *   - Effects reach the rest of the game through hooks: grades and
 *     development (AthleteWeek), race time (Races), eligibility
 *     (suspensions), summer development.
 *
 * State lives on gs.athleteCareer.social.
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.engine = window.XCD.engine || {};
  const Utils = window.XCD.core.Utils;
  const AC = () => window.XCD.data.ATHLETE_CAREER;
  const CAL = () => window.XCD.data.CALENDAR;
  const Events = () => window.XCD.engine.Events;
  const AW = () => window.XCD.engine.AthleteWeek;

  const PARTNER_NAMES = ['Jordan', 'Riley', 'Avery', 'Quinn', 'Rowan', 'Skyler', 'Emerson', 'Parker', 'Hayden', 'Reese', 'Sage', 'Dakota', 'Morgan', 'Cameron', 'Elliot', 'Finley', 'Casey', 'Blake', 'Drew', 'Sam'];
  const STAR_FAME = { 5: 22, 4: 14, 3: 8, 2: 4, 1: 2 };
  const RATING_KEYS = ['vo2Max', 'lactateThreshold', 'runningEconomy', 'stamina', 'speed', 'injuryResistance', 'hillAdaptation', 'confidence', 'consistency', 'mentalToughness', 'raceIQ', 'workEthic', 'leadership', 'academics'];
  const PHYSICAL = ['vo2Max', 'lactateThreshold', 'runningEconomy', 'stamina', 'speed', 'injuryResistance', 'hillAdaptation'];

  /* ---------------- state ---------------- */
  function runner(gs) {
    const id = gs.playerAthleteId;
    return (gs.world.athletes || {})[id] || (gs.world.recruits || {})[id] || null;
  }

  function state(gs) {
    const ac = gs && gs.athleteCareer;
    if (!ac) return null;
    if (!ac.social) {
      const a = runner(gs);
      ac.social = {
        wallet: { balance: 200, earnedYear: 0, spentYear: 0, year: gs.year, tx: [], recurring: {}, last: null },
        fame: STAR_FAME[(a && a.starRating) || 3] || 8,
        pending: null,
        history: [],
        seen: {},
        stories: {},
        flags: {},
        mods: [],
        perks: [],
        suspension: null,
        nxnFame: false,
        seq: 0
      };
    }
    return ac.social;
  }

  function active(gs) {
    return !!(gs && gs.isAthlete && gs.isAthlete() && gs.athleteCareer && runner(gs));
  }

  function inCollege(gs) {
    const a = gs.world.athletes[gs.playerAthleteId];
    return !!(a && a.schoolId);
  }

  const W = () => CAL().WEEKS_PER_YEAR;
  function now(gs) { return gs.year * W() + gs.week; }

  /* ---------------- money ---------------- */
  // Recurring income (contract NIL, brand money) rolls up into yearly
  // totals; everything else is a line in the ledger.
  const RECURRING = ['NIL contract', 'Brand deals'];
  function addMoney(gs, amount, label) {
    const s = state(gs);
    const w = s.wallet;
    if (w.year !== gs.year) {
      w.last = { year: w.year, earned: w.earnedYear, spent: w.spentYear, recurring: w.recurring || {} };
      w.year = gs.year; w.earnedYear = 0; w.spentYear = 0; w.recurring = {};
    }
    w.recurring = w.recurring || {};
    const amt = Math.round(amount);
    if (!amt) return 0;
    const applied = amt < 0 ? -Math.min(w.balance, -amt) : amt;
    w.balance += applied;
    if (applied > 0) w.earnedYear += applied; else w.spentYear -= applied;
    if (RECURRING.includes(label)) {
      w.recurring[label] = (w.recurring[label] || 0) + applied;
      return applied;
    }
    w.tx.unshift({ y: gs.year, w: gs.week, amount: applied, label });
    if (w.tx.length > 40) w.tx.length = 40;
    return applied;
  }

  function dealAmount(gs, base) {
    const s = state(gs);
    return Math.max(50, Math.round((base * AC().FAME.dealMult(s.fame)) / 50) * 50);
  }

  const money = (n) => `$${Math.round(Math.abs(n)).toLocaleString()}`;

  /* ---------------- modifiers (hooks) ---------------- */
  function activeMods(gs, kind) {
    const s = gs.athleteCareer && gs.athleteCareer.social;
    if (!s) return [];
    const t = now(gs);
    const out = s.mods.filter((m) => m.kind === kind && m.until >= t).map((m) => m.value);
    s.perks.forEach((p) => {
      const item = AC().NIL_SHOP.find((x) => x.key === p.key);
      if (item && item.mods && item.mods[kind] != null && p.until >= t) out.push(item.mods[kind]);
    });
    return out;
  }
  const isPlayer = (gs, a) => !!(a && gs && gs.playerAthleteId && a.id === gs.playerAthleteId);

  function gradeMod(gs) { return activeMods(gs, 'gpa').reduce((t, v) => t + v, 0); }
  function devMod(gs) { return activeMods(gs, 'dev').reduce((t, v) => t * v, 1); }
  function injMod(gs) { return activeMods(gs, 'inj').reduce((t, v) => t * v, 1); }
  function raceMult(gs, a) { return isPlayer(gs, a) ? activeMods(gs, 'race').reduce((t, v) => t * v, 1) : 1; }
  function summerMod(gs) {
    const s = gs.athleteCareer && gs.athleteCareer.social;
    let m = activeMods(gs, 'summer').reduce((t, v) => t * v, 1);
    if (s && s.flags.altitudeSummer != null && s.flags.altitudeSummer >= gs.year - 1) m *= 1.1;
    return m;
  }
  function isSuspended(gs, a) {
    if (a && !isPlayer(gs, a)) return false;
    const s = gs.athleteCareer && gs.athleteCareer.social;
    return !!(s && s.suspension && s.suspension.until >= now(gs));
  }

  /* ---------------- text ---------------- */
  function fill(gs, text, vars) {
    if (!text) return '';
    const a = runner(gs);
    const school = a && a.schoolId ? gs.getSchool(a.schoolId) : null;
    const coach = school ? gs.getCoach(school.coachId) : null;
    const coachName = coach ? `Coach ${coach.lastName || coach.name || ''}`.trim() : 'your coach';
    const map = {
      teammate: (vars && vars.teammate) || 'a teammate',
      rival: (vars && vars.rival) || 'a teammate',
      partner: (vars && vars.partner) || 'them',
      school: school ? school.name : 'your school',
      coach: coachName,
      town: (a && a.hometownCity) || 'your town',
      major: ((a && a.major) || 'Undecided').toLowerCase() === 'undecided' ? 'intro' : (a.major || ''),
      deal: vars && vars.deal != null ? money(vars.deal) : 'a deal'
    };
    return String(text).replace(/\{(\w+)\}/g, (m, k) => (map[k] != null ? map[k] : vars && vars[k] != null && typeof vars[k] !== 'object' ? vars[k] : m));
  }

  /* ---------------- definitions ---------------- */
  function dilemmaDef(key) { return AC().DILEMMAS.find((d) => d.key === key) || null; }
  function storyDef(key) { return AC().STORYLINES.find((s) => s.key === key) || null; }

  // The stage or dilemma object behind a pending item.
  // Coach meetings (Phase 5) pick their choices from a variant.
  function meetingOf(key, variant) {
    const C = window.XCD.engine.AthleteCoach;
    const m = C ? C.meetingDef(key) : null;
    if (!m) return null;
    return m.variants ? Object.assign({}, m, { choices: m.variants[variant] || Object.values(m.variants)[0] }) : m;
  }

  function defOf(p) {
    if (!p) return null;
    if (p.kind === 'coach') return meetingOf(p.key, p.stage);
    if (p.kind === 'story') {
      const st = storyDef(p.key);
      return st ? Object.assign({ icon: st.icon, storyTitle: st.title }, st.stages[p.stage]) : null;
    }
    return dilemmaDef(p.key);
  }

  function whenOk(gs, when, s) {
    const w = when || {};
    const lvl = inCollege(gs) ? 'college' : 'hs';
    if (w.level && w.level !== 'any' && w.level !== lvl) return false;
    if (w.weeks && (gs.week < w.weeks[0] || gs.week > w.weeks[1])) return false;
    if (w.minFame && s.fame < w.minFame) return false;
    if (w.flag && !s.flags[w.flag]) return false;
    if (w.noFlag && s.flags[w.noFlag]) return false;
    if (w.raced) {
      const a = runner(gs);
      const r = a && a.raceLog && a.raceLog[0];
      if (!(r && r.y === gs.year && r.w === gs.week && !r.dnf)) return false;
    }
    return true;
  }

  function teammates(gs) {
    const a = gs.world.athletes[gs.playerAthleteId];
    if (!a || !a.schoolId) return [];
    return gs.getRoster(a.schoolId, a.gender).filter((x) => x.id !== a.id);
  }

  function makeVars(gs, def, rng, storyVars) {
    const vars = Object.assign({}, storyVars || {});
    const mates = teammates(gs);
    if (!vars.teammate && mates.length) vars.teammate = rng.choice(mates).fullName;
    if (!vars.rival && mates.length) {
      // The rival sits next to you on the season board.
      const spot = AW() && AW().teamSpot ? AW().teamSpot(gs) : null;
      const near = spot ? spot.board.filter((r) => !r.me && Math.abs(r.rank - spot.rank) <= 2) : [];
      vars.rival = near.length ? rng.choice(near).name : rng.choice(mates).fullName;
    }
    if (!vars.partner) vars.partner = rng.choice(PARTNER_NAMES);
    // NIL amounts for each choice, fixed when the dilemma arrives.
    vars.deals = (def.choices || []).map((c) => (c.fx && c.fx.nil ? dealAmount(gs, c.fx.nil) : null));
    return vars;
  }

  function present(gs, kind, key, stage, rng, storyVars) {
    const s = state(gs);
    const def = kind === 'story' ? Object.assign({}, storyDef(key).stages[stage]) : kind === 'coach' ? meetingOf(key, stage) : dilemmaDef(key);
    s.seq += 1;
    s.pending = { id: s.seq, kind, key, stage: stage || null, y: gs.year, w: gs.week, vars: makeVars(gs, def, rng, storyVars), shown: false };
    if (kind === 'dilemma') s.seen[key] = gs.year;
    Events().emit(gs, 'athlete:dilemma', { title: def.title, story: kind === 'story' ? storyDef(key).title : kind === 'coach' ? 'Coach' : null });
    return s.pending;
  }

  /* ---------------- applying effects ---------------- */
  function applyFx(gs, fx, vars, choiceIdx, lines, label) {
    if (!fx) return;
    const s = state(gs);
    const a = runner(gs);
    const L = AW() ? AW().state(gs) : null;
    const t = now(gs);
    const num = (v) => (v > 0 ? `+${Math.round(v * 10) / 10}` : `${Math.round(v * 10) / 10}`);
    if (fx.morale) { a.morale = Utils.clamp((a.morale ?? 70) + fx.morale, 0, 100); lines.push(`Morale ${num(fx.morale)}`); }
    if (fx.confidence) { a.confidence = Utils.clamp((a.confidence ?? 60) + fx.confidence, 10, 99); lines.push(`Confidence ${num(fx.confidence)}`); }
    if (fx.fatigue) { a.fatigue = Utils.clamp((a.fatigue || 0) + fx.fatigue, 0, 100); lines.push(`Fatigue ${num(fx.fatigue)}`); }
    if (fx.fame) { s.fame = Utils.clamp(s.fame + fx.fame, 0, 100); lines.push(`Fame ${num(fx.fame)}`); }
    if (fx.bond && L) { L.bond = Utils.clamp(L.bond + fx.bond, 0, 100); lines.push(`Team bonds ${num(fx.bond)}`); }
    if (fx.buyIn && L) { L.buyIn = Utils.clamp(L.buyIn + fx.buyIn, 0, 100); lines.push(`Coach buy-in ${num(fx.buyIn)}`); }
    if (fx.money) {
      const got = addMoney(gs, fx.money, label || (fx.money > 0 ? 'Income' : 'Spending'));
      if (got) lines.push(`${got > 0 ? '+' : '−'}${money(got)}`);
    }
    if (fx.nil) {
      const amt = (vars && vars.deals && vars.deals[choiceIdx]) || dealAmount(gs, fx.nil);
      addMoney(gs, amt, label ? `NIL deal: ${label}` : 'NIL deal');
      lines.push(`+${money(amt)} NIL`);
    }
    if (fx.gpa) { s.mods.push({ kind: 'gpa', value: fx.gpa[0], until: t + fx.gpa[1] - 1, src: 'dilemma' }); lines.push(`Grades ${fx.gpa[0] > 0 ? 'up' : 'down'} for ${fx.gpa[1]} wk`); }
    if (fx.dev) { s.mods.push({ kind: 'dev', value: fx.dev[0], until: t + fx.dev[1] - 1, src: 'dilemma' }); lines.push(`Development ${fx.dev[0] >= 1 ? '+' : '−'}${Math.round(Math.abs(fx.dev[0] - 1) * 100)}% for ${fx.dev[1]} wk`); }
    if (fx.inj) { s.mods.push({ kind: 'inj', value: fx.inj[0], until: t + fx.inj[1] - 1, src: 'dilemma' }); lines.push(`Injury risk ${fx.inj[0] >= 1 ? 'up' : 'down'} for ${fx.inj[1]} wk`); }
    if (fx.ratings) {
      let phys = false;
      Object.entries(fx.ratings).forEach(([k, d]) => {
        if (!RATING_KEYS.includes(k)) return;
        a[k] = Utils.clamp((a[k] ?? 50) + d, 1, 99);
        if (PHYSICAL.includes(k)) phys = true;
        const def = AC().PHYSICAL_RATINGS.concat(AC().MENTAL_RATINGS).find((r) => r.key === k);
        lines.push(`${def ? def.label : k} ${num(d)}`);
      });
      if (phys && a.recalculateOverall) a.recalculateOverall();
    }
    if (fx.injure && inCollege(gs) && !a.injury) {
      a.injury = { type: fx.injure >= 6 ? 'Stress fracture' : fx.injure >= 3 ? 'Stress reaction' : 'Minor strain', weeksRemaining: fx.injure, totalWeeks: fx.injure };
      a.health = 'Injured';
      lines.push(`Out ${fx.injure} wk`);
    }
    if (fx.suspend) {
      const until = t + fx.suspend[0] - 1; // this week counts as the first
      s.suspension = { until: Math.max(until, s.suspension ? s.suspension.until : 0), reason: fx.suspend[1] };
      gs.logNews(`⛔ ${a.fullName} is suspended from competition for ${fx.suspend[0]} week${fx.suspend[0] === 1 ? '' : 's'}: ${fx.suspend[1]}.`);
      Events().emit(gs, 'athlete:suspended', { weeks: fx.suspend[0], reason: fx.suspend[1] });
      lines.push(`Suspended ${fx.suspend[0]} wk`);
    }
    if (fx.flag) s.flags[fx.flag] = gs.year;
    if (fx.unflag) delete s.flags[fx.unflag];
    // Coach relationship, standing and coach actions (Phase 5).
    const C = window.XCD.engine.AthleteCoach;
    if (C && (fx.rel || fx.standing || fx.coach)) return C.coachFx(gs, fx, vars, lines);
    return null;
  }

  // Can the runner afford this choice?
  function affordable(gs, choice) {
    return !choice.cost || state(gs).wallet.balance >= choice.cost;
  }

  /*
   * Answer the pending dilemma with choice `idx`. Returns { ok, text,
   * lines } (or { ok: false, message }). `auto` marks a choice taken when
   * the week advanced unanswered.
   */
  function resolve(gs, idx, auto) {
    const s = state(gs);
    const p = s && s.pending;
    if (!p) return { ok: false, message: 'Nothing to decide.' };
    const def = defOf(p);
    let choice = def && def.choices[idx];
    if (!choice) return { ok: false, message: 'Pick one of the choices.' };
    if (!affordable(gs, choice)) {
      if (!auto) return { ok: false, message: `You need ${money(choice.cost)} for that.` };
      // An unaffordable default falls back to the first free choice.
      const free = def.choices.findIndex((c) => affordable(gs, c));
      idx = free >= 0 ? free : 0;
      choice = def.choices[idx];
    }
    const rng = new window.XCD.core.SeededRNG((gs.seed + p.id * 7919 + gs.year * 31) >>> 0);
    const lines = [];
    const label = fill(gs, def.title, p.vars);
    const over = applyFx(gs, choice.fx, p.vars, idx, lines, label);
    let text = (choice.fx && choice.fx.text) || over;
    let next = choice.next || null;
    if (choice.outcomes && choice.outcomes.length) {
      const o = rng.weightedChoice(choice.outcomes, (x) => x.p);
      const over2 = applyFx(gs, o.fx, p.vars, idx, lines, label);
      if (o.fx && o.fx.text) text = o.fx.text; else if (over2) text = over2;
      if (o.next) next = o.next;
    }
    text = fill(gs, text || 'Done.', p.vars);
    if (p.kind === 'story') {
      const st = s.stories[p.key] || (s.stories[p.key] = { started: { y: p.y, w: p.w } });
      st.vars = p.vars;
      st.log = st.log || [];
      st.log.push({ stage: p.stage, choice: idx, text });
      if (next) { st.stage = next[0]; st.at = now(gs) + next[1]; st.done = false; }
      else { st.stage = null; st.at = null; st.done = true; }
    }
    s.history.unshift({ y: p.y, w: p.w, kind: p.kind, key: p.key, stage: p.stage, title: fill(gs, def.title, p.vars), choice: fill(gs, choice.label, Object.assign({}, p.vars, { deal: p.vars.deals && p.vars.deals[idx] })), text, lines, auto: !!auto, icon: def.icon });
    if (s.history.length > 50) s.history.length = 50;
    s.pending = null;
    return { ok: true, text, lines, auto: !!auto };
  }

  /* ---------------- the week ---------------- */
  function processWeek(gs, rng) {
    if (!active(gs)) return;
    const s = state(gs);
    const a = runner(gs);
    const t = now(gs);
    const F = AC().FAME;

    // 1) An unanswered dilemma from last week: let it ride.
    if (s.pending) {
      const def = defOf(s.pending);
      const r = resolve(gs, def ? (def.ignore || 0) : 0, true);
      if (r.ok) gs.logNews(`🤷 You let it ride: ${r.text}`);
    }

    // 2) Money in: contract NIL (college) and brand income.
    const c = gs.athleteCareer.contract;
    if (inCollege(gs) && c && c.nil) addMoney(gs, c.nil / W(), 'NIL contract');
    const brand = F.weeklyBrand(s.fame);
    if (brand) addMoney(gs, brand, 'Brand deals');

    // 3) Perks and timed effects.
    s.perks.forEach((p) => {
      const item = AC().NIL_SHOP.find((x) => x.key === p.key);
      if (!item || !item.weekly || p.until < t) return;
      if (item.weekly.fatigue) a.fatigue = Utils.clamp((a.fatigue || 0) + item.weekly.fatigue, 0, 100);
      if (item.weekly.morale) a.morale = Utils.clamp((a.morale ?? 70) + item.weekly.morale, 0, 100);
    });
    s.mods = s.mods.filter((m) => m.until >= t);
    s.perks = s.perks.filter((p) => p.until >= t);
    if (s.suspension && s.suspension.until < t) {
      s.suspension = null;
      gs.logNews(`✅ ${a.fullName}'s suspension is over.`);
    }

    // 4) Fame: results, NXN, your social life, and a slow fade.
    s.fame *= F.decay;
    const r = a.raceLog && a.raceLog[0];
    if (r && r.y === gs.year && r.w === gs.week && !r.dnf) {
      const meet = gs.season && Object.values(gs.season.meets).find((m) => m.name === r.m && m.week === r.w);
      const big = meet && meet.type === 'national' ? 2 : meet && (meet.type === 'regional' || meet.type === 'conference' || meet.preNationals) ? 1.4 : 1;
      if (r.p === 1) s.fame += 4 * big;
      else if (r.p <= 5) s.fame += 1.6 * big;
      else if (r.p <= 25) s.fame += 0.5 * big;
      if (meet && meet.type === 'national' && r.p <= 40) s.fame += 5;
    }
    const nxn = gs.athleteCareer.recruiting && gs.athleteCareer.recruiting.nxn;
    if (nxn && nxn.place && !s.nxnFame) {
      s.nxnFame = true;
      s.fame += nxn.place <= 10 ? 10 : nxn.place <= 40 ? 5 : 2;
    }
    const L = AW() ? AW().state(gs) : null;
    if (L) s.fame += (L.budget.social - 25) * 0.03;
    s.fame = Utils.clamp(s.fame, 0, 100);

    // 5) A meeting the coach calls (Phase 5), a storyline stage that is
    //    due, or a new dilemma.
    const Coach = window.XCD.engine.AthleteCoach;
    const meet = Coach ? Coach.dueMeeting(gs, rng) : null;
    if (meet) {
      present(gs, 'coach', meet.key, meet.variant || null, rng, meet.vars || null);
      return;
    }
    const due = Object.entries(s.stories).find(([, st]) => !st.done && st.stage && st.at != null && st.at <= t);
    if (due) {
      present(gs, 'story', due[0], due[1].stage, rng, due[1].vars);
      return;
    }
    if (!rng.bool(AC().DILEMMA_RATE)) return;
    const live = Object.values(s.stories).filter((st) => !st.done).length;
    const pool = [];
    AC().DILEMMAS.forEach((d) => {
      const last = s.seen[d.key];
      if (last != null && gs.year - last < AC().DILEMMA_REPEAT_YEARS) return;
      if (whenOk(gs, d.when, s)) pool.push({ kind: 'dilemma', key: d.key, w: d.weight || 1 });
    });
    if (live < 2) {
      AC().STORYLINES.forEach((st) => {
        if (s.stories[st.key]) return; // each storyline once per career
        if (whenOk(gs, st.when, s)) pool.push({ kind: 'story', key: st.key, w: (st.weight || 1) * 0.9 });
      });
    }
    if (!pool.length) return;
    const pick = rng.weightedChoice(pool, (x) => x.w);
    if (pick.kind === 'story') {
      s.stories[pick.key] = { stage: 'start', at: t, done: false, started: { y: gs.year, w: gs.week } };
      present(gs, 'story', pick.key, 'start', rng, null);
    } else {
      present(gs, 'dilemma', pick.key, null, rng, null);
    }
  }

  /* ---------------- the NIL shop ---------------- */
  function untilFor(gs, duration) {
    const y = gs.year;
    if (duration === 'forever') return Number.MAX_SAFE_INTEGER;
    if (duration === 'season') {
      const nat = CAL().NATIONAL_WEEK;
      return (gs.week > nat ? y + 1 : y) * W() + nat;
    }
    if (duration === 'year') return (y + 1) * W() + 1; // through next season's Week 1 (summer)
    return now(gs) + (duration || 0) - 1; // this week counts as the first
  }

  function shopStatus(gs, key) {
    const s = state(gs);
    const item = AC().NIL_SHOP.find((x) => x.key === key);
    if (!item) return { ok: false, reason: 'Not for sale.' };
    const owned = s.perks.find((p) => p.key === key && p.until >= now(gs));
    if (owned) return { ok: false, owned: true, reason: item.duration === 'forever' ? 'Owned' : 'Active' };
    if (item.offseason && gs.week <= CAL().NATIONAL_WEEK) return { ok: false, reason: 'Offseason only (after nationals).' };
    if (s.wallet.balance < item.price) return { ok: false, reason: `Need ${money(item.price)}.` };
    return { ok: true };
  }

  function buy(gs, key) {
    const st = shopStatus(gs, key);
    if (!st.ok) return { ok: false, message: st.reason };
    const s = state(gs);
    const a = runner(gs);
    const item = AC().NIL_SHOP.find((x) => x.key === key);
    addMoney(gs, -item.price, item.label);
    const lines = [];
    if (item.once) {
      const fx = { ratings: {} };
      Object.entries(item.once).forEach(([k, v]) => {
        if (k === 'morale' || k === 'fame' || k === 'confidence') fx[k] = v;
        else fx.ratings[k] = v;
      });
      if (!Object.keys(fx.ratings).length) delete fx.ratings;
      applyFx(gs, fx, null, 0, lines);
    }
    if (item.duration) s.perks.push({ key, until: untilFor(gs, item.duration), bought: { y: gs.year, w: gs.week } });
    return { ok: true, message: `${item.icon} ${item.label}: done.`, lines, runner: a.fullName };
  }

  /* ---------------- read models ---------------- */
  function summary(gs) {
    const s = state(gs);
    const F = AC().FAME;
    const c = gs.athleteCareer.contract;
    const t = now(gs);
    return {
      balance: s.wallet.balance,
      recurring: s.wallet.year === gs.year ? Object.assign({}, s.wallet.recurring || {}) : {},
      lastYear: s.wallet.year === gs.year ? (s.wallet.last || null) : { year: s.wallet.year, earned: s.wallet.earnedYear, spent: s.wallet.spentYear, recurring: s.wallet.recurring || {} },
      earnedYear: s.wallet.year === gs.year ? s.wallet.earnedYear : 0,
      spentYear: s.wallet.year === gs.year ? s.wallet.spentYear : 0,
      contractNil: c && c.nil ? c.nil : 0,
      weeklyContract: inCollege(gs) && c && c.nil ? Math.round(c.nil / W()) : 0,
      brandWeekly: F.weeklyBrand(s.fame),
      fame: Math.round(s.fame),
      followers: F.followers(s.fame),
      dealMult: F.dealMult(s.fame),
      tx: s.wallet.tx.slice(0, 30),
      perks: s.perks.filter((p) => p.until >= t).map((p) => {
        const item = AC().NIL_SHOP.find((x) => x.key === p.key);
        return { key: p.key, item, weeksLeft: p.until === Number.MAX_SAFE_INTEGER ? null : p.until - t };
      }),
      suspension: s.suspension && s.suspension.until >= t ? { weeks: s.suspension.until - t + 1, reason: s.suspension.reason } : null
    };
  }

  // The pending dilemma ready for display.
  function pendingView(gs) {
    const s = state(gs);
    const p = s && s.pending;
    if (!p) return null;
    const def = defOf(p);
    if (!def) return null;
    return {
      id: p.id, kind: p.kind, key: p.key, stage: p.stage,
      icon: def.icon, story: p.kind === 'story' ? storyDef(p.key).title : p.kind === 'coach' ? 'Coach meeting' : null,
      title: fill(gs, def.title, p.vars),
      text: fill(gs, def.text, p.vars),
      ignore: def.ignore || 0,
      choices: def.choices.map((c, i) => {
        const vars = Object.assign({}, p.vars, { deal: p.vars.deals && p.vars.deals[i] });
        return { idx: i, label: fill(gs, c.label, vars), hint: fill(gs, c.hint || '', vars), cost: c.cost || 0, affordable: affordable(gs, c) };
      })
    };
  }

  function storiesView(gs) {
    const s = state(gs);
    return Object.entries(s.stories).map(([key, st]) => {
      const def = storyDef(key);
      return { key, icon: def ? def.icon : '📖', title: def ? def.title : key, done: !!st.done, stage: st.stage, weeksToNext: st.at != null ? Math.max(0, st.at - now(gs)) : null, log: st.log || [] };
    });
  }

  function markShown(gs) {
    const s = state(gs);
    if (s && s.pending) s.pending.shown = true;
  }

  window.XCD.engine.AthleteLife = {
    state, active, processWeek, resolve, affordable, pendingView, storiesView, markShown,
    buy, shopStatus, summary, addMoney, dealAmount,
    gradeMod, devMod, injMod, raceMult, summerMod, isSuspended,
    _present: present, _applyFx: applyFx, _fill: fill
  };
})();
