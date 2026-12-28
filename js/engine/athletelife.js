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

  // The romance storylines: a female runner is asked out by a guy
  // (romanceW, he/him), a male runner by a girl (romance, she/her).
  const PARTNER_NAMES_M = ['Jake', 'Ethan', 'Marcus', 'Tyler', 'Ryan', 'Noah', 'Caleb', 'Luke', 'Owen', 'Mason', 'Jalen', 'Andre', 'Diego', 'Nate', 'Cole', 'Isaac', 'Ben', 'Carter', 'Miles', 'Evan'];
  const PARTNER_NAMES_W = ['Emma', 'Olivia', 'Sophia', 'Mia', 'Ava', 'Chloe', 'Grace', 'Lily', 'Hannah', 'Maya', 'Zoe', 'Natalie', 'Leah', 'Sofia', 'Jasmine', 'Claire', 'Elena', 'Brooke', 'Kayla', 'Nora'];
  // The partner's gender: set when the storyline starts, else the opposite of
  // the runner's (older saves).
  function partnerGender(gs, vars) {
    if (vars && (vars.partnerG === 'M' || vars.partnerG === 'W')) return vars.partnerG;
    const me = runner(gs);
    return me && me.gender === 'W' ? 'M' : 'W';
  }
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
        wallet: { balance: 400, earnedYear: 0, spentYear: 0, year: gs.year, tx: [], recurring: {}, last: null },
        fame: (STAR_FAME[(a && a.starRating) || 3] || 8) + (a && a.generational ? 12 : 0),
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
    const so = ac.social;
    if (so.followers == null) {
      // Followers are a stock that grows with buzz (fame) and fades slowly.
      so.followers = AC().FAME.followers(so.fame);
      so.peakFollowers = so.followers;
      so.momentum = 0;      // -1 (slump) .. +1 (hot streak)
      so.lastRaceT = null;  // when you last raced
      so.feed = [];         // the social feed: what moved your following
      so.recent = [];       // recent race percentiles (form)
      so.weekGain = 0;
    }
    return so;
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
  const RECURRING = ['NIL contract', 'Brand deals', 'Campus job'];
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
  // A laptop counts as extra study time (percentage points of the week).
  function studyMod(gs) { return activeMods(gs, 'study').reduce((t, v) => t + v, 0); }
  function activePerk(gs, key) {
    const s = gs.athleteCareer && gs.athleteCareer.social;
    return s ? s.perks.find((p) => p.key === key && p.until >= now(gs)) || null : null;
  }
  function hasPerk(gs, key) { return !!activePerk(gs, key); }
  // Weeks since a perk was bought (null when it isn't active).
  function perkWeeks(gs, key) {
    const p = activePerk(gs, key);
    return p && p.bought ? now(gs) - (p.bought.y * W() + p.bought.w) : null;
  }
  // Exam help from the shop: a tutor (+0.2 on exams in their window) and the
  // exam prep course (+0.6, used up at the exam when `consume`).
  function examBonus(gs, consume) {
    const s = gs.athleteCareer && gs.athleteCareer.social;
    if (!s) return 0;
    const t = now(gs);
    let b = 0;
    s.perks.slice().forEach((p) => {
      const item = AC().NIL_SHOP.find((x) => x.key === p.key);
      if (!item || !item.exam || p.until < t) return;
      b += item.exam;
      if (consume && item.consume === 'exam') s.perks.splice(s.perks.indexOf(p), 1);
    });
    return Math.round(b * 100) / 100;
  }
  function devMod(gs) { return activeMods(gs, 'dev').reduce((t, v) => t * v, 1); }
  function injMod(gs) { return activeMods(gs, 'inj').reduce((t, v) => t * v, 1); }
  function raceMult(gs, a) { return isPlayer(gs, a) ? activeMods(gs, 'race').reduce((t, v) => t * v, 1) : 1; }
  function summerMod(gs) {
    const s = gs.athleteCareer && gs.athleteCareer.social;
    let m = activeMods(gs, 'summer').reduce((t, v) => t * v, 1);
    if (s && s.flags.altitudeSummer != null && s.flags.altitudeSummer >= gs.year - 1) m *= 1.1;
    // The summer plan: a summer job or camps trade development for pay.
    const Money = window.XCD.engine.AthleteMoney;
    if (Money) m *= Money.summerMult(gs);
    return m;
  }
  function isSuspended(gs, a) {
    if (a && !isPlayer(gs, a)) return false;
    const s = gs.athleteCareer && gs.athleteCareer.social;
    return !!(s && s.suspension && s.suspension.until >= now(gs));
  }
  // Sitting out for something you didn't do (the false rumor): you still
  // can't race, but nothing else counts it against you.
  function isCleanSuspension(gs) {
    const s = gs.athleteCareer && gs.athleteCareer.social;
    return !!(s && s.suspension && s.suspension.clean && s.suspension.until >= now(gs));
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
    // Partner pronouns: {ps} {po} {pp}, capitalized {Ps} {Po} {Pp}.
    const he = partnerGender(gs, vars) === 'M';
    const pro = { ps: he ? 'he' : 'she', po: he ? 'him' : 'her', pp: he ? 'his' : 'her' };
    Object.entries(pro).forEach(([k, v]) => { map[k] = v; map[k[0].toUpperCase() + k.slice(1)] = v[0].toUpperCase() + v.slice(1); });
    return String(text).replace(/\{(\w+)\}/g, (m, k) => (map[k] != null ? map[k] : vars && vars[k] != null && typeof vars[k] !== 'object' ? vars[k] : m));
  }

  /* ---------------- definitions ---------------- */
  // Recruiting drama (js/data/athletedrama.js) is scheduled by AthleteDrama,
  // never drawn from the random pool, but plays out like any other decision.
  function dilemmaDef(key) { return AC().DILEMMAS.find((d) => d.key === key) || (AC().DRAMA_DILEMMAS || []).find((d) => d.key === key) || (AC().SPOTLIGHT_DILEMMAS || []).find((d) => d.key === key) || (AC().LIFE_EVENTS || []).find((d) => d.key === key) || null; }
  function examDef(key) { return (AC().EXAM_DILEMMAS || []).find((d) => d.key === key) || null; }
  function storyDef(key) { return AC().STORYLINES.find((s) => s.key === key) || (AC().DRAMA_STORYLINES || []).find((s) => s.key === key) || null; }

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
    if (p.kind === 'exam') return examDef(p.key);
    return dilemmaDef(p.key);
  }

  function whenOk(gs, when, s) {
    const w = when || {};
    const lvl = inCollege(gs) ? 'college' : 'hs';
    if (w.level && w.level !== 'any' && w.level !== lvl) return false;
    if (w.gender) { const me = runner(gs); if (!me || me.gender !== w.gender) return false; }
    // Training for next season means nothing in your last one.
    // Training for next season means nothing in your last one; a senior
    // night or a last race only comes in it.
    if (w.notFinal || w.final) {
      const G = window.XCD.engine.AthleteGrad;
      const last = !!(G && G.finalSeason && G.finalSeason(gs, runner(gs)));
      if (w.notFinal && last) return false;
      if (w.final && !last) return false;
    }
    if (w.weeks && (gs.week < w.weeks[0] || gs.week > w.weeks[1])) return false;
    if (w.minFame && s.fame < w.minFame) return false;
    if (w.nil && !nilEligible(gs)) return false; // NIL deals find only the elite
    if (w.flag && !s.flags[w.flag]) return false;
    if (w.captain) { const T = window.XCD.engine.AthleteTeam; if (!(T && T.isCaptain(gs))) return false; }
    if (w.noFlag && s.flags[w.noFlag]) return false;
    if (w.raced) {
      if (!inCollege(gs)) {
        // High school: the senior-season log.
        const HS = window.XCD.engine.HighSchool;
        const e = HS && HS.lastResult ? HS.lastResult(gs) : null;
        if (!(e && e.w === gs.week && !e.dnf)) return false;
      } else {
        const a = runner(gs);
        const r = a && a.raceLog && a.raceLog[0];
        if (!(r && r.y === gs.year && r.w === gs.week && !r.dnf)) return false;
      }
    }
    return true;
  }

  function teammates(gs) {
    const a = gs.world.athletes[gs.playerAthleteId] || (gs.world.recruits && gs.world.recruits[gs.playerAthleteId]);
    if (!a) return [];
    if (!a.schoolId || !inCollege(gs)) {
      // High school: your senior-season teammates.
      const HS = window.XCD.engine.HighSchool;
      const sid = HS && HS.playerSchoolId ? HS.playerSchoolId(gs) : null;
      return sid ? HS.roster(gs, sid, a.gender).filter((x) => x && x.id !== a.id && x.fullName) : [];
    }
    return gs.getRoster(a.schoolId, a.gender).filter((x) => x.id !== a.id);
  }

  // A program's apparel brand: fixed for the school.
  function teamSponsor(school) {
    const list = AC().BRANDS;
    if (!school) return list[0];
    let h = 0;
    String(school.id).split('').forEach((ch) => { h = (h * 31 + ch.charCodeAt(0)) >>> 0; });
    return list[h % list.length];
  }

  function makeVars(gs, def, rng, storyVars) {
    const vars = Object.assign({}, storyVars || {});
    const mates = teammates(gs);
    if (!vars.teammate && mates.length) { const m = rng.choice(mates); vars.teammate = m.fullName; vars.teammateId = m.id; }
    if (!vars.rival && mates.length) {
      // The rival sits next to you on the season board.
      const spot = AW() && AW().teamSpot ? AW().teamSpot(gs) : null;
      const near = spot ? spot.board.filter((r) => !r.me && Math.abs(r.rank - spot.rank) <= 2) : [];
      vars.rival = near.length ? rng.choice(near).name : rng.choice(mates).fullName;
    }
    if (!vars.otherSchool) {
      // A bigger program than yours (a rival recruiting you away).
      const me = runner(gs);
      const mine = me && me.schoolId ? gs.getSchool(me.schoolId) : null;
      const key = me && me.gender === 'W' ? 'rosterW' : 'rosterM';
      const bigger = mine ? Object.values(gs.world.schools).filter((x) => x.id !== mine.id && (x[key] || []).length && (x.prestige || 0) > (mine.prestige || 0) + 4) : [];
      if (bigger.length) {
        bigger.sort((x, y) => (y.prestige || 0) - (x.prestige || 0));
        vars.otherSchool = rng.choice(bigger.slice(0, 25)).name;
      } else vars.otherSchool = 'a bigger program';
    }
    if (!vars.partner) {
      const me = runner(gs);
      vars.partnerG = me && me.gender === 'W' ? 'M' : 'W';
      vars.partner = rng.choice(vars.partnerG === 'M' ? PARTNER_NAMES_M : PARTNER_NAMES_W);
    }
    // The team's apparel brand, and a rival one.
    if (!vars.sponsor) {
      const me = runner(gs);
      const mine = me && me.schoolId ? gs.getSchool(me.schoolId) : null;
      vars.sponsor = teamSponsor(mine);
      vars.brand = rng.choice(AC().BRANDS.filter((b) => b !== vars.sponsor));
    }
    // The head coach when it arrives: a storyline keeps them, so its ending
    // can name a coach who is already gone ({coachName}) and act only on
    // that coach (AthleteCoach 'fire:').
    if (!vars.coachId) {
      const me = runner(gs);
      const mine = me && me.schoolId ? gs.getSchool(me.schoolId) : null;
      const c = mine && mine.coachId ? gs.getCoach(mine.coachId) : null;
      if (c) { vars.coachId = c.id; vars.coachName = `Coach ${c.lastName || c.fullName || ''}`.trim(); }
    }
    // NIL amounts for each choice, fixed when the dilemma arrives; {deal}
    // in the text is the first of them.
    vars.deals = (def.choices || []).map((c) => (c.fx && c.fx.nil ? dealAmount(gs, c.fx.nil) : null));
    if (vars.deal == null) { const d = vars.deals.find((x) => x != null); if (d != null) vars.deal = d; }
    return vars;
  }

  function present(gs, kind, key, stage, rng, storyVars) {
    const s = state(gs);
    const def = kind === 'story' ? Object.assign({}, storyDef(key).stages[stage]) : kind === 'coach' ? meetingOf(key, stage) : kind === 'exam' ? examDef(key) : dilemmaDef(key);
    s.seq += 1;
    s.pending = { id: s.seq, kind, key, stage: stage || null, y: gs.year, w: gs.week, vars: makeVars(gs, def, rng, storyVars), shown: false };
    if (kind === 'dilemma' || kind === 'exam') s.seen[key] = gs.year;
    Events().emit(gs, 'athlete:dilemma', { title: def.title, story: kind === 'story' ? storyDef(key).title : kind === 'coach' ? 'Coach' : null });
    return s.pending;
  }

  /* ---------------- applying effects ---------------- */
  function applyFx(gs, fx, vars, choiceIdx, lines, label, rng) {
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
    if (fx.gpa) {
      // Small grade effects count double, so a choice's hit on your grades
      // shows in a semester average.
      const v = Math.abs(fx.gpa[0]) <= 0.3 ? fx.gpa[0] * AC().ACADEMICS.DILEMMA_GPA_MULT : fx.gpa[0];
      s.mods.push({ kind: 'gpa', value: v, until: t + fx.gpa[1] - 1, src: 'dilemma' });
      lines.push(`Grades ${v > 0 ? 'up' : 'down'} for ${fx.gpa[1]} wk`);
    }
    if (fx.dev) { s.mods.push({ kind: 'dev', value: fx.dev[0], until: t + fx.dev[1] - 1, src: 'dilemma' }); lines.push(`Development ${fx.dev[0] >= 1 ? '+' : '−'}${Math.round(Math.abs(fx.dev[0] - 1) * 100)}% for ${fx.dev[1]} wk`); }
    if (fx.inj) { s.mods.push({ kind: 'inj', value: fx.inj[0], until: t + fx.inj[1] - 1, src: 'dilemma' }); lines.push(`Injury risk ${fx.inj[0] >= 1 ? 'up' : 'down'} for ${fx.inj[1]} wk`); }
    // Race times: a multiplier on your race-day time (below 1 is faster).
    if (fx.race) { s.mods.push({ kind: 'race', value: fx.race[0], until: t + fx.race[1] - 1, src: 'dilemma' }); lines.push(`Race times ${fx.race[0] <= 1 ? '−' : '+'}${Math.round(Math.abs(1 - fx.race[0]) * 1000) / 10}% for ${fx.race[1]} wk`); }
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
      // A third element 'clean' (the false rumor): ineligible, but through no
      // fault of yours, so the coach doesn't hold it against you and it
      // costs your development nothing. A real suspension on top of it isn't.
      const prev = s.suspension && s.suspension.until >= t ? s.suspension : null;
      const clean = fx.suspend[2] === 'clean' && (!prev || !!prev.clean);
      s.suspension = { until: Math.max(until, prev ? prev.until : 0), reason: prev && prev.until > until ? prev.reason : fx.suspend[1] };
      if (clean) s.suspension.clean = true;
      gs.logNews(clean ? `⛔ ${a.fullName} is ineligible pending ${fx.suspend[1]}.` : `⛔ ${a.fullName} is suspended from competition for ${fx.suspend[0]} week${fx.suspend[0] === 1 ? '' : 's'}: ${fx.suspend[1]}.`);
      Events().emit(gs, 'athlete:suspended', { weeks: fx.suspend[0], reason: fx.suspend[1] });
      lines.push(`Suspended ${fx.suspend[0]} wk`);
    }
    // Cleared: ineligibility pending a review ends now. A real suspension
    // served alongside it (not clean) is not wiped by the review.
    if (fx.clearSuspend && s.suspension && s.suspension.clean && s.suspension.until >= t) {
      s.suspension = null;
      gs.logNews(`✅ ${a.fullName} is cleared and eligible to compete again.`);
      lines.push('Eligible again');
    }
    if (fx.captain) {
      const T = window.XCD.engine.AthleteTeam;
      if (T && T.active(gs)) { T.makeCaptain(gs); lines.push('Team captain'); }
    }
    if (fx.flag) s.flags[fx.flag] = gs.year;
    if (fx.unflag) delete s.flags[fx.unflag];
    // Into the transfer portal, if it is open to you right now.
    let portalText = null;
    if (fx.portal) {
      const P = window.XCD.engine.AthletePortal;
      const r = P && P.enter ? P.enter(gs) : { ok: false, message: 'The portal is closed.' };
      if (r.ok) { lines.push('In the transfer portal'); (r.lines || []).forEach((l) => lines.push(l)); }
      else lines.push('Portal closed to you right now');
      portalText = r.ok ? 'You entered the transfer portal. Offers will come in over the next week or two.' : `You could not enter the portal: ${r.message || 'it is closed to you right now'}`;
    }
    // Recruiting drama: deadlines, a booster's envelope, the commitment show.
    const Drama = window.XCD.engine.AthleteDrama;
    const dramaText = fx.drama && Drama ? Drama.applyFx(gs, fx.drama, vars, lines, rng) : null;
    // Coach relationship, standing and coach actions (Phase 5).
    const C = window.XCD.engine.AthleteCoach;
    if (C && (fx.rel || fx.standing || fx.coach)) return C.coachFx(gs, fx, vars, lines) || dramaText || portalText;
    return dramaText || portalText;
  }

  /* ---------------- pros and cons ---------------- */
  // Every choice reads as short (+) and (−) labels drawn from what it really
  // does: no numbers. A choice with no downside names what it passes up (an
  // opportunity cost), and one with no upside names what it avoids, so no
  // answer is free.
  const DIMS = [
    { k: 'morale', pro: 'Feels good', con: 'Morale hit', w: 1 },
    { k: 'confidence', pro: 'Confidence', con: 'Shakes confidence', w: 1 },
    { k: 'fatigue', pro: 'Fresher legs', con: 'Tired legs', w: 1, invert: true },
    { k: 'fame', pro: 'Fame', con: 'Image hit', w: 1 },
    { k: 'bond', pro: 'Team bond', con: 'Teammates upset', w: 1 },
    { k: 'mate', pro: 'A friend closer', con: 'A teammate upset', w: 0.8 },
    { k: 'buyIn', pro: 'Coach trust', con: 'Coach doubts you', w: 1 },
    { k: 'rel', pro: 'Coach relationship', con: 'Strains things with coach', w: 1.2 },
    { k: 'standing', pro: 'Standing on the team', con: 'Standing on the team', w: 1 },
    { k: 'money', pro: 'Money', con: 'Costs money', w: 1 },
    { k: 'nil', pro: 'NIL money', con: null, w: 1.2 },
    { k: 'gpa', pro: 'Grades', con: 'Grades slip', w: 1, arr: true },
    { k: 'exam', pro: 'A better exam', con: 'Exam grade drops', w: 1.5, arr: true },
    { k: 'dev', pro: 'Development', con: 'Slower development', w: 1.2, arr: true, mult: true },
    { k: 'inj', pro: 'Lower injury risk', con: 'Injury risk', w: 1.2, arr: true, mult: true, invert: true },
    { k: 'race', pro: 'Faster races', con: 'Slower races', w: 1.5, arr: true, mult: true, invert: true },
    { k: 'injure', pro: null, con: 'Injury', w: 2 },
    { k: 'suspend', pro: null, con: 'Suspension', w: 2.5, arr: true },
    { k: 'clearSuspend', pro: 'Eligible again', con: null, w: 2.5 }
  ];
  const RATING_WORD = { mentalToughness: 'Toughness', leadership: 'Leadership', raceIQ: 'Race IQ', consistency: 'Consistency', academics: 'Academics', confidence: 'Confidence', workEthic: 'Work ethic' };

  // The signed effects of one fx block: [{ k, sign, w }].
  function fxDims(fx, cost) {
    const out = [];
    if (fx) {
      DIMS.forEach((d) => {
        let v = fx[d.k];
        if (v == null || v === 0) return;
        if (d.arr) v = Array.isArray(v) ? (d.mult ? v[0] - 1 : v[0]) : v;
        if (d.k === 'suspend' || d.k === 'injure') v = -1;
        if (d.k === 'clearSuspend') v = 1;
        if (!v) return;
        let sign = v > 0 ? 1 : -1;
        if (d.invert) sign = -sign;
        out.push({ k: d.k, sign, w: d.w });
      });
      if (fx.ratings) Object.entries(fx.ratings).forEach(([k, v]) => { if (v) out.push({ k: 'r:' + k, sign: v > 0 ? 1 : -1, w: 1 }); });
      if (fx.flag) out.push({ k: 'flag', sign: 0, w: 0 });
    }
    if (cost) out.push({ k: 'money', sign: -1, w: 1 });
    return out;
  }
  function dimLabel(k, sign) {
    if (k.startsWith('r:')) { const w = RATING_WORD[k.slice(2)] || k.slice(2); return sign > 0 ? `Builds ${w.toLowerCase()}` : `Costs ${w.toLowerCase()}`; }
    const d = DIMS.find((x) => x.k === k);
    return d ? (sign > 0 ? d.pro : d.con) : k;
  }
  // Words for "Passes on ___" (a pro elsewhere) and "Avoids ___" (a con elsewhere).
  const PASS_WORD = { morale: 'the fun', confidence: 'a confidence boost', fatigue: 'the rest', fame: 'the attention', bond: 'time with the team', mate: 'a closer friend', buyIn: "the coach's trust", rel: 'coach goodwill', standing: 'standing on the team', money: 'the money', nil: 'the money', gpa: 'better grades', dev: 'extra development', inj: 'staying healthy', race: 'faster races' };
  const AVOID_WORD = { morale: 'a morale hit', confidence: 'a confidence hit', fatigue: 'tired legs', fame: 'bad press', bond: 'team drama', mate: 'upsetting a teammate', buyIn: "the coach's doubts", rel: 'coach friction', standing: 'losing standing', money: 'spending money', gpa: 'grades slipping', dev: 'slower development', inj: 'injury risk', injure: 'injury', suspend: 'suspension risk', race: 'slower races' };
  function dimWord(k, mode) {
    if (k.startsWith('r:')) return (RATING_WORD[k.slice(2)] || k.slice(2)).toLowerCase();
    const map = mode === 'avoid' ? AVOID_WORD : PASS_WORD;
    if (map[k]) return map[k];
    const d = DIMS.find((x) => x.k === k);
    return d ? (d.pro || d.con || k).toLowerCase() : k;
  }

  // Season goals: the payoff and the catch.
  function goalPc(key) { const g = (AC().COACH_GOALS || []).find((x) => x.key === key); return g ? g.pc : null; }

  function choiceDims(c) {
    const sure = fxDims(c.fx, c.cost);
    const outs = (c.outcomes || []).map((o) => ({ p: o.p, dims: fxDims(o.fx) }));
    return { sure, outs };
  }

  function prosCons(gs, def, idx) {
    const all = def.choices.map(choiceDims);
    const mine = all[idx];
    const pros = [], cons = [];
    const seen = {};
    const add = (list, text) => { if (text && !seen[text] && list.length < 3) { seen[text] = 1; list.push(text); } };
    const goal = def.choices[idx].fx && typeof def.choices[idx].fx.coach === 'string' && def.choices[idx].fx.coach.startsWith('goal:') ? goalPc(def.choices[idx].fx.coach.slice(5)) : null;
    if (goal) { add(pros, goal[0]); add(cons, goal[1]); }
    // A choice whose effect is a coach's call names its own pros and cons.
    const own = def.choices[idx].pc;
    if (own) { (own[0] || []).forEach((t) => add(pros, t)); (own[1] || []).forEach((t) => add(cons, t)); }
    mine.sure.forEach((d) => { if (d.sign > 0) add(pros, dimLabel(d.k, 1)); else if (d.sign < 0) add(cons, dimLabel(d.k, -1)); });
    let risky = false;
    if (mine.outs.length > 1) {
      const val = mine.outs.map((o) => o.dims.reduce((t, d) => t + d.sign * d.w, 0));
      risky = val.some((v) => v > 0) && val.some((v) => v < 0);
      mine.outs.forEach((o, i) => o.dims.forEach((d) => {
        if (d.sign > 0) add(pros, (risky && val[i] <= 0 ? '' : risky ? 'Chance of ' : '') + dimLabel(d.k, 1).replace(/^./, (m) => (risky ? m.toLowerCase() : m)));
        else if (d.sign < 0) add(cons, (risky ? 'Risk: ' : '') + dimLabel(d.k, -1).replace(/^./, (m) => (risky ? m.toLowerCase() : m)));
      }));
    }
    if (def.choices[idx].next) add(pros.length > cons.length ? cons : pros, 'The story continues');
    if (mine.sure.some((d) => d.k === 'flag') || mine.outs.some((o) => o.dims.some((d) => d.k === 'flag'))) add(cons.length < pros.length ? cons : pros, 'Remembered later');
    // What the other answers offer that this one doesn't.
    const others = all.filter((_, i) => i !== idx);
    const myPos = new Set(mine.sure.filter((d) => d.sign > 0).map((d) => d.k).concat(...mine.outs.map((o) => o.dims.filter((d) => d.sign > 0).map((d) => d.k))));
    const myNeg = new Set(mine.sure.filter((d) => d.sign < 0).map((d) => d.k).concat(...mine.outs.map((o) => o.dims.filter((d) => d.sign < 0).map((d) => d.k))));
    if (!cons.length && def.choices.length > 1) {
      const miss = others.flatMap((o) => o.sure.concat(...o.outs.map((x) => x.dims))).filter((d) => d.sign > 0 && !myPos.has(d.k)).sort((a, b) => b.w - a.w)[0];
      add(cons, miss ? `Passes on ${dimWord(miss.k, 'pass')}` : 'Nothing gained');
    }
    if (!pros.length && def.choices.length > 1) {
      const dodge = others.flatMap((o) => o.sure.concat(...o.outs.map((x) => x.dims))).filter((d) => d.sign < 0 && !myNeg.has(d.k)).sort((a, b) => b.w - a.w)[0];
      add(pros, dodge ? `Avoids ${dimWord(dodge.k, 'avoid')}` : 'Plays it safe');
    }
    return { pros, cons, risky };
  }

  /* ---------------- who you are shapes how it goes ---------------- */
  // Risky answers are tilted by personality, the coach relationship, team
  // bonds and the reputation earlier choices built. No dice you can't read:
  // the pop-up names what is helping or hurting.
  function tiltFor(gs, dims) {
    const a = runner(gs);
    const s = state(gs);
    const L = AW() ? AW().state(gs) : null;
    const tend = new Set((a && a.tendencies) || []);
    const rep = s.rep || {};
    const ks = new Set(dims.map((d) => d.k));
    let m = ((a && a.mentalToughness) || 60) / 60 - 1; // -1..+0.6 → small
    m *= 0.15;
    const why = [];
    if (ks.has('rel') || ks.has('buyIn') || ks.has('standing')) {
      const rel = a && a.coachRelationship != null ? a.coachRelationship : 50;
      m += (rel - 50) / 220;
      if (rel >= 65) why.push('your bond with the coach'); else if (rel <= 35) why.push('a strained coach relationship');
      if (tend.has('coachable')) { m += 0.1; why.push('being coachable'); }
      if (tend.has('rebellious')) { m -= 0.1; why.push('your rebellious streak'); }
      m += Utils.clamp((rep.coach || 0) * 0.02, -0.1, 0.1);
    }
    if (ks.has('bond')) {
      const b = L && L.bond != null ? L.bond : 50;
      m += (b - 50) / 250;
      if (tend.has('social')) { m += 0.08; why.push('your social side'); }
      if (tend.has('introverted')) m -= 0.05;
      m += Utils.clamp((rep.team || 0) * 0.02, -0.08, 0.08);
    }
    if (ks.has('gpa') && (tend.has('academic') || tend.has('disciplined'))) { m += 0.08; why.push(tend.has('academic') ? 'your study habits' : 'your discipline'); }
    if (ks.has('suspend') || ks.has('injure')) {
      if (tend.has('disciplined')) { m += 0.1; why.push('your discipline'); }
      if (tend.has('rebellious')) { m -= 0.08; why.push('your rebellious streak'); }
      if (tend.has('risktaker')) m -= 0.05;
      m -= Utils.clamp((rep.risk || 0) * 0.015, 0, 0.1);
    }
    if (ks.has('fame') && tend.has('social')) m += 0.04;
    return { m: Utils.clamp(m, -0.35, 0.35), why };
  }

  function choiceTilt(gs, choice) {
    if (!choice.outcomes || choice.outcomes.length < 2) return null;
    const dims = choice.outcomes.flatMap((o) => fxDims(o.fx));
    const t = tiltFor(gs, dims);
    if (Math.abs(t.m) < 0.06) return null;
    return { good: t.m > 0, why: t.why.slice(0, 2) };
  }

  // Reputation: the running tally of the kind of choices you make.
  function noteReputation(gs, choice, outcome) {
    const s = state(gs);
    const rep = s.rep || (s.rep = { coach: 0, team: 0, image: 0, risk: 0, focus: 0 });
    const dims = fxDims(choice.fx, choice.cost).concat(outcome ? fxDims(outcome.fx) : []);
    dims.forEach((d) => {
      if (d.k === 'rel' || d.k === 'buyIn' || d.k === 'standing') rep.coach += d.sign;
      if (d.k === 'bond') rep.team += d.sign;
      if (d.k === 'fame' || d.k === 'nil') rep.image += d.sign;
      if (d.k === 'gpa' || d.k === 'dev') rep.focus += d.sign;
    });
    if (choice.outcomes && choice.outcomes.length > 1) rep.risk += 1;
    Object.keys(rep).forEach((k) => { rep[k] = Utils.clamp(rep[k], -10, 10); });
  }

  function reputationView(gs) {
    const rep = state(gs).rep || {};
    const lab = (v, hi, lo, mid) => (v >= 3 ? hi : v <= -3 ? lo : mid);
    return [
      { icon: '🧢', label: 'With the coach', value: lab(rep.coach || 0, 'Trusted', 'On thin ice', 'Neutral') },
      { icon: '👟', label: 'With teammates', value: lab(rep.team || 0, 'One of the guys', 'Outsider', 'Neutral') },
      { icon: '📱', label: 'Public image', value: lab(rep.image || 0, 'A brand', 'Low profile', 'Normal') },
      { icon: '🎲', label: 'Style', value: (rep.risk || 0) >= 4 ? 'Risk-taker' : (rep.focus || 0) >= 3 ? 'Focused' : 'Balanced' }
    ];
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
  // When a storyline's next stage comes due: N weeks from now, or
  // 'offseason' (the first week after nationals, when the portal opens).
  function nextAt(gs, when) {
    if (when === 'offseason') return gs.year * W() + Math.max(gs.week + 1, CAL().NATIONAL_WEEK + 1);
    return now(gs) + when;
  }

  function resolve(gs, idx, auto) {
    const s = state(gs);
    const p = s && s.pending;
    if (!p) return { ok: false, message: 'Nothing to decide.' };
    // A decision left open when the runner graduated: the career has moved on.
    if (!runner(gs)) { s.pending = null; return { ok: false, message: 'Your running career is over.' }; }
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
    const over = applyFx(gs, choice.fx, p.vars, idx, lines, label, rng);
    let text = (choice.fx && choice.fx.text) || over;
    let next = choice.next || null;
    let picked = null;
    if (choice.outcomes && choice.outcomes.length) {
      // Personality, relationships and reputation tilt the odds toward the
      // better (or worse) outcomes.
      const t = tiltFor(gs, choice.outcomes.flatMap((x) => fxDims(x.fx)));
      const val = (x) => fxDims(x.fx).reduce((tt, d) => tt + d.sign * d.w, 0);
      const o = rng.weightedChoice(choice.outcomes, (x) => x.p * Utils.clamp(1 + t.m * Math.sign(val(x)) * 1.6, 0.35, 2));
      picked = o;
      const over2 = applyFx(gs, o.fx, p.vars, idx, lines, label, rng);
      if (o.fx && o.fx.text) text = o.fx.text; else if (over2) text = over2;
      if (o.next) next = o.next;
    }
    if (p.kind === 'exam' && AW()) {
      const e = choice.fx && choice.fx.exam;
      const effect = e ? e[0] + rng.next() * (e[1] - e[0]) : 0;
      const row = AW().recordExam(gs, effect, rng, p.vars.exam);
      if (row) {
        const word = p.vars.exam === 'finals' ? 'Finals' : 'Midterms';
        lines.unshift(`${word}: ${AC().gpaLetter(row.grade)}${row.bonus ? ` (prep +${row.bonus})` : ''}`);
        Events().emit(gs, 'athlete:exam', { kind: p.vars.exam, letter: AC().gpaLetter(row.grade), text: fill(gs, text || '', p.vars) });
      }
    }
    text = fill(gs, text || 'Done.', p.vars);
    noteReputation(gs, choice, picked);
    // A decision about a named teammate moves your bond with them.
    const T = window.XCD.engine.AthleteTeam;
    const names = (s2) => typeof s2 === 'string' && s2.includes('{teammate}');
    if (T && p.vars && p.vars.teammateId && (names(def.text) || names(choice.label) || names(choice.fx && choice.fx.text) || (picked && names(picked.fx && picked.fx.text)))) {
      // An explicit change (mate) for that teammate wins; otherwise the team
      // bond change lands twice as hard on them.
      const sum = (k) => ((choice.fx && choice.fx[k]) || 0) + ((picked && picked.fx && picked.fx[k]) || 0);
      const hasMate = (choice.fx && choice.fx.mate != null) || (picked && picked.fx && picked.fx.mate != null);
      const d = hasMate ? sum('mate') : sum('bond') * 2;
      if (d) { T.adjust(gs, p.vars.teammateId, d); lines.push(`${p.vars.teammate}: bond ${d > 0 ? '+' : ''}${d}`); }
    }
    if (p.kind === 'story') {
      const st = s.stories[p.key] || (s.stories[p.key] = { started: { y: p.y, w: p.w } });
      st.vars = p.vars;
      st.log = st.log || [];
      st.log.push({ stage: p.stage, choice: idx, text });
      if (next) { st.stage = next[0]; st.at = nextAt(gs, next[1]); st.done = false; }
      else { st.stage = null; st.at = null; st.done = true; }
    }
    s.history.unshift({ y: p.y, w: p.w, kind: p.kind, key: p.key, stage: p.stage, title: fill(gs, def.title, p.vars), choice: fill(gs, choice.label, Object.assign({}, p.vars, { deal: p.vars.deals && p.vars.deals[idx] })), text, lines, auto: !!auto, icon: def.icon });
    if (s.history.length > 50) s.history.length = 50;
    s.pending = null;
    return { ok: true, text, lines, auto: !!auto };
  }

  // A transfer: storylines tied to the old school (school: true) end, and a
  // pending stage of one goes with them.
  function onTransfer(gs) {
    const s = state(gs);
    if (!s) return;
    Object.entries(s.stories).forEach(([k, st]) => {
      const def = storyDef(k);
      if (def && def.school && !st.done) { st.done = true; st.stage = null; }
    });
    const p = s.pending;
    if (p && p.kind === 'story' && (storyDef(p.key) || {}).school) s.pending = null;
    transferBreakup(gs);
  }

  // A transfer ends a romance: whoever you were seeing breaks it off the
  // moment you leave. Morale drops now; the pop-up comes next week.
  const ROMANCE = ['romance', 'romanceW', 'together', 'breakup'];
  function transferBreakup(gs) {
    const s = state(gs);
    const live = ROMANCE.map((k) => [k, s.stories[k]]).filter(([, st]) => st && !st.done);
    // Past the first "yes" (a study date or more), or a relationship already.
    const involved = live.some(([k, st]) => k !== 'breakup' && (st.log || []).some((l) => l.choice === 0 || l.stage !== 'start')) ||
      !!(s.flags.dating != null || s.flags.longTerm != null || s.flags.engaged != null);
    const from = live.map(([, st]) => st).concat(ROMANCE.map((k) => s.stories[k])).find((st) => st && st.vars && st.vars.partner);
    live.forEach(([, st]) => { st.done = true; st.stage = null; st.at = null; });
    if (s.pending && s.pending.kind === 'story' && ROMANCE.includes(s.pending.key)) s.pending = null;
    if (!involved || !from) return;
    ['dating', 'longTerm', 'engaged', 'livingTogether'].forEach((f) => { delete s.flags[f]; });
    const lines = [];
    applyFx(gs, { morale: -AC().TRANSFER_BREAKUP_MORALE, confidence: -3 }, null, 0, lines);
    s.queued = { key: 'transfer_breakup', vars: { partner: from.vars.partner, partnerG: from.vars.partnerG } };
    gs.logNews(`💔 ${runner(gs).fullName}'s relationship with ${from.vars.partner} ends with the transfer.`);
  }

  // On the move to college: an open high-school decision takes its default,
  // so it never pops up on campus.
  function settleLeftover(gs) {
    const s = state(gs);
    if (!s || !s.pending) return;
    const def = defOf(s.pending);
    const lv = s.pending.kind === 'story' ? (storyDef(s.pending.key) || {}).when : def && def.when;
    if (s.pending.kind === 'coach' || (lv && lv.level === 'college')) return;
    const r = resolve(gs, def ? (def.ignore || 0) : 0, true);
    if (r.ok) gs.logNews(`🤷 You let it ride: ${r.text}`);
  }

  // An exam question left unanswered when the exam week ends takes its
  // middle answer (AthleteWeek calls this before the week's grades).
  function settleExam(gs) {
    const s = state(gs);
    if (!s || !s.pending || s.pending.kind !== 'exam') return null;
    const def = defOf(s.pending);
    const r = resolve(gs, def ? (def.ignore || 0) : 1, true);
    if (r.ok) gs.logNews(`🤷 You let it ride: ${r.text}`);
    return r;
  }

  // Exam week: one choice between studying and a real reward. Money ones
  // come up more when you're short of cash, training ones before the
  // championship season.
  function pickExam(gs, rng, examKind, examWeek) {
    const s = state(gs);
    const pool = (AC().EXAM_DILEMMAS || []).filter((d) => whenOk(gs, d.when, s) && s.seen[d.key] !== gs.year);
    if (!pool.length) return null;
    const broke = s.wallet.balance < 500;
    const champ = examWeek >= CAL().CONFERENCE_WEEK - 3 && examWeek <= CAL().NATIONAL_WEEK;
    return rng.weightedChoice(pool, (d) => (d.weight || 1) * (d.reward === 'money' && broke ? 2 : 1) * (d.reward === 'training' && champ && inCollege(gs) ? 2 : 1));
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
    // Brand money only finds the elite (see nilEligible).
    const brand = nilEligible(gs) ? F.weeklyBrand(s.fame) : 0;
    if (brand) addMoney(gs, brand, 'Brand deals');
    // The campus job and school bills (Phase 5).
    const Money = window.XCD.engine.AthleteMoney;
    if (Money) Money.processWeek(gs);

    // 3) Perks and timed effects.
    s.perks.forEach((p) => {
      const item = AC().NIL_SHOP.find((x) => x.key === p.key);
      if (!item || !item.weekly || p.until < t) return;
      if (item.weekly.fatigue) a.fatigue = Utils.clamp((a.fatigue || 0) + item.weekly.fatigue, 0, 100);
      if (item.weekly.morale) a.morale = Utils.clamp((a.morale ?? 70) + item.weekly.morale, 0, 100);
    });
    s.mods = s.mods.filter((m) => m.until >= t);
    s.perks = s.perks.filter((p) => p.until >= t);
    // A coach who holds a grudge from your recruitment becomes yours.
    const Drama = window.XCD.engine.AthleteDrama;
    if (Drama) Drama.processWeek(gs);
    if (s.suspension && s.suspension.until < t) {
      s.suspension = null;
      gs.logNews(`✅ ${a.fullName}'s suspension is over.`);
    }

    // 4) Fame: results, NXN, your social life, and a slow fade.
    const HSe = window.XCD.engine.HighSchool;
    const hurt = !!a.injury || !!(HSe && HSe.active(gs) && HSe.injury(gs));
    s.fame *= hurt ? F.decay - 0.012 : F.decay;
    const r = a.raceLog && a.raceLog[0];
    if (r && r.y === gs.year && r.w === gs.week) {
      const meet = gs.season && Object.values(gs.season.meets).find((m) => m.name === r.m && m.week === r.w);
      const big = meet && meet.type === 'national' ? 2.4 : meet && meet.preNationals ? 1.5 : meet && (meet.type === 'regional' || meet.type === 'conference') ? 1.4 : 1;
      const field = meet && meet.results && meet.results[a.gender] ? meet.results[a.gender].finisherCount : 200;
      onRaceResult(gs, { level: 'college', place: r.dnf ? null : r.p, field, dnf: !!r.dnf, weight: big, meet: r.m, quiet: true });
    }
    const nxn = gs.athleteCareer.recruiting && gs.athleteCareer.recruiting.nxn;
    if (nxn && nxn.place && !s.nxnFame) {
      s.nxnFame = true;
      // A raced NXN (the senior season) already counted with the result.
      if (!nxn.real) bump(gs, nxn.place === 1 ? 16 : nxn.place <= 10 ? 10 : nxn.place <= 40 ? 5 : 2, nxn.place === 1 ? 'NXN champion: the whole running world is watching' : `${Utils.ordinal(nxn.place)} at Nike Cross Nationals`, '🇺🇸');
    }
    const L = AW() ? AW().state(gs) : null;
    if (L) s.fame += (L.budget.social - 25) * 0.03;
    s.fame = Utils.clamp(s.fame, 0, 100);
    growFollowers(gs, s, a, hurt);

    // 5) A moment that can't wait comes first of all: the interview after a
    //    national title. Then exam week: one exam choice, never stacked
    //    with another decision. Then a meeting the coach calls (Phase 5), a
    //    storyline stage that is due, or a new dilemma.
    const now1 = Drama ? Drama.urgent(gs) : null;
    if (now1) { present(gs, now1.kind, now1.key, null, rng, now1.vars); return; }
    // Something that already happened to you (a breakup when you transferred).
    if (s.queued) { const q = s.queued; s.queued = null; present(gs, 'dilemma', q.key, null, rng, q.vars); return; }
    const examKind = AC().ACADEMICS.EXAM_WEEKS[gs.week + 1];
    if (examKind && AW() && AW().active(gs)) {
      const ex = pickExam(gs, rng, examKind, gs.week + 1);
      if (ex) { present(gs, 'exam', ex.key, null, rng, { exam: examKind, examWeek: gs.week + 1 }); return; }
    }
    const Coach = window.XCD.engine.AthleteCoach;
    const meet = Coach ? Coach.dueMeeting(gs, rng) : null;
    if (meet) {
      present(gs, 'coach', meet.key, meet.variant || null, rng, meet.vars || null);
      return;
    }
    // A stage a storyline no longer has (an older save) ends that storyline,
    // and a high-school storyline ends when you leave for college.
    const lvlNow = inCollege(gs) ? 'college' : 'hs';
    Object.entries(s.stories).forEach(([k, st]) => {
      const def = storyDef(k);
      if (!st.done && st.stage && !(def && def.stages[st.stage])) { st.done = true; st.stage = null; }
      const lv = def && def.when && def.when.level;
      if (!st.done && lv && lv !== 'any' && lv !== lvlNow) { st.done = true; st.stage = null; }
    });
    const due = Object.entries(s.stories).find(([, st]) => !st.done && st.stage && st.at != null && st.at <= t);
    if (due) {
      present(gs, 'story', due[0], due[1].stage, rng, due[1].vars);
      return;
    }
    // Recruiting drama: a deadline, an envelope, a camera crew...
    const dr = Drama ? Drama.due(gs, rng) : null;
    if (dr) {
      if (dr.kind === 'story') s.stories[dr.key] = { stage: 'start', at: t, done: false, started: { y: gs.year, w: gs.week } };
      present(gs, dr.kind, dr.key, dr.kind === 'story' ? 'start' : null, rng, dr.vars);
      return;
    }
    // The false rumor: a career roll decides if it can happen at all, and
    // only a runner people have heard of draws it.
    const rum = rumorDue(gs, s, rng);
    if (rum) {
      s.stories[rum] = { stage: 'start', at: t, done: false, started: { y: gs.year, w: gs.week } };
      present(gs, 'story', rum, 'start', rng, null);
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
        if (st.scheduled) return;      // started by its own roll (rumorDue)
        if (whenOk(gs, st.when, s)) pool.push({ kind: 'story', key: st.key, w: (st.weight || 1) * 0.9 });
      });
    }
    if (!pool.length) return;
    const pick = rng.weightedChoice(pool, (x) => x.w);
    if (pick.kind === 'story') {
      s.stories[pick.key] = { stage: 'start', at: t, done: false, started: { y: gs.year, w: gs.week } };
      const def = storyDef(pick.key);
      const from = (def.varsFrom || []).map((k) => s.stories[k]).find((x) => x && x.vars);
      const carried = from ? { partner: from.vars.partner, partnerG: from.vars.partnerG } : null;
      if (carried) s.stories[pick.key].vars = carried;
      present(gs, 'story', pick.key, 'start', rng, carried);
    } else {
      present(gs, 'dilemma', pick.key, null, rng, null);
    }
  }

  // A storyline with `scheduled` skips the random pool: a roll made once per
  // career (s.rolls) decides whether it can come at all, then it starts the
  // first eligible week it hits its weekly odds.
  function rumorDue(gs, s, rng) {
    const R = AC().FALSE_RUMOR;
    if (!R) return null;
    const def = storyDef('false_rumor');
    if (!def || s.stories.false_rumor) return null;
    s.rolls = s.rolls || {};
    if (s.rolls.rumor == null) {
      const r = new window.XCD.core.SeededRNG(((gs.seed || 1) * 2654435761 + 977) >>> 0);
      s.rolls.rumor = Math.round(r.next() * 1000) / 1000;
    }
    if (s.rolls.rumor >= R.CAREER_P) return null;
    if (!whenOk(gs, def.when, s)) return null;
    return rng.bool(R.WEEK_P) ? 'false_rumor' : null;
  }

  /* ---------------- fame and the following ---------------- */
  // How fast a runner's following grows: generational talents and 5-star
  // recruits draw eyes faster; everyone grows by winning.
  function fameProfile(gs) {
    const a = runner(gs);
    const stars = (a && a.starRating) || 3;
    const gen = !!(a && a.generational);
    const mult = (gen ? 1.7 : 1) * ({ 5: 1.3, 4: 1.12, 3: 1, 2: 0.92, 1: 0.85 }[stars] || 1);
    return { mult, generational: gen, stars };
  }

  function feedPush(s, gs, icon, text, delta) {
    s.feed = s.feed || [];
    s.feed.unshift({ y: gs.year, w: gs.week, icon, text, delta: Math.round(delta || 0) });
    if (s.feed.length > 40) s.feed.length = 40;
  }

  // A jolt of attention: fame now, followers over the next weeks. Big
  // moments also land new followers at once.
  function bump(gs, fame, text, icon) {
    const s = state(gs);
    if (!s) return;
    const prof = fameProfile(gs);
    const before = s.followers;
    // Diminishing returns: the more famous you are, the bigger the moment
    // it takes to move the needle; high school fame tops out lower.
    const hs = !inCollege(gs);
    const room = Math.max(0, 1 - s.fame / (hs ? 92 : 112));
    s.fame = Utils.clamp(s.fame + fame * (0.85 + prof.mult * 0.15) * Math.pow(room, 1.2) * (hs ? 0.8 : 1), 0, 100);
    if (fame >= 3) {
      const target = AC().FAME.followers(s.fame);
      const jump = Math.max(0, target - s.followers) * Utils.clamp(fame / 30, 0.08, 0.6) * prof.mult;
      s.followers += jump;
      s.weekGain = (s.weekGain || 0) + jump;
    }
    if (s.followers > (s.peakFollowers || 0)) s.peakFollowers = s.followers;
    if (text) feedPush(s, gs, icon || (fame >= 8 ? '🔥' : '📈'), text, s.followers - before);
  }

  // Any race, high school or college: fame from the finish, momentum from
  // how it compared with your recent form.
  function onRaceResult(gs, info) {
    if (!active(gs)) return;
    const s = state(gs);
    s.lastRaceT = now(gs);
    const w = info.weight || 1;
    if (info.dnf || !info.place) {
      s.momentum = Utils.clamp((s.momentum || 0) - 0.35, -1, 1);
      s.fame = Utils.clamp(s.fame - 1.2 * Math.min(2, w), 0, 100);
      feedPush(s, gs, '😶', `DNF at ${info.meet}. The comments go quiet.`, 0);
      return;
    }
    const pct = info.field > 1 ? 1 - (info.place - 1) / (info.field - 1) : 1;
    const recent = s.recent || (s.recent = []);
    const form = recent.length ? recent.reduce((x, y) => x + y, 0) / recent.length : pct;
    recent.unshift(pct);
    if (recent.length > 4) recent.length = 4;
    const diff = pct - form;
    s.momentum = Utils.clamp((s.momentum || 0) * 0.6 + diff * 2.2 + (info.place === 1 ? 0.25 : 0), -1, 1);
    let f = 0;
    if (info.place === 1) f = 4 * w;
    else if (info.place <= 3) f = 2.2 * w;
    else if (info.place <= 5) f = 1.6 * w;
    else if (info.place <= 15) f = 0.8 * w;
    else if (info.place <= 25) f = 0.4 * w;
    if (info.cr) f += 2.5 * w;
    if (diff < -0.25) f -= Math.min(2, w); // a bad day
    const text = info.place === 1 ? `Won ${info.meet}${info.cr ? ' in a course record' : ''}`
      : info.place <= 5 && w >= 1.2 ? `${Utils.ordinal(info.place)} at ${info.meet}`
        : diff < -0.25 ? `A rough day at ${info.meet} (${Utils.ordinal(info.place)})` : null;
    if (f > 0) bump(gs, f, text, info.place === 1 ? '🏁' : '📈');
    else {
      s.fame = Utils.clamp(s.fame + f, 0, 100);
      if (text) feedPush(s, gs, '📉', text, 0);
    }
  }

  // Accomplishments are the biggest drivers of attention.
  const MILESTONE_FAME = { 1: 1, 2: 2.5, 3: 6, 4: 12 };
  function onMilestone(gs, m) {
    if (!active(gs) || !m) return;
    if (/^nxn/.test(m.key || '')) return; // NXN counted with the result
    bump(gs, MILESTONE_FAME[m.tier || 1] || 1.5, m.title, m.icon || '🏅');
  }

  // Weekly: followers move toward what your buzz supports. Hot streaks,
  // a big name and a social life grow it faster; injuries, slumps and
  // weeks without racing slow it, and a fading name loses followers.
  function growFollowers(gs, s, a, hurt) {
    const F = AC().FAME;
    const prof = fameProfile(gs);
    const target = F.followers(s.fame);
    const wk = gs.week;
    const inSeason = wk >= 3 && wk <= 15;
    const idle = inSeason && (s.lastRaceT == null || now(gs) - s.lastRaceT >= 3);
    let rate = 0.16 * prof.mult * (1 + (s.momentum || 0) * 0.45);
    if (hurt) rate *= 0.35;
    if (idle) rate *= 0.55;
    const before = s.followers;
    if (target > s.followers) s.followers += (target - s.followers) * Utils.clamp(rate, 0.02, 0.5);
    else s.followers -= (s.followers - target) * (hurt || idle ? 0.05 : 0.025);
    s.momentum = (s.momentum || 0) * 0.85;
    if (s.followers > (s.peakFollowers || 0)) s.peakFollowers = s.followers;
    s.lastWeekGain = (s.weekGain || 0) + (s.followers - before);
    s.weekGain = 0;
    if (hurt && !s.hurtNoted) { s.hurtNoted = true; feedPush(s, gs, '🩹', 'Injured: fewer posts and slower growth until you are back racing.', 0); }
    if (!hurt) s.hurtNoted = false;
  }

  function followerCount(gs) {
    const s = state(gs);
    return s ? Math.round(s.followers) : 0;
  }

  // NIL money is for the elite: 5-star and generational recruits, or
  // anyone whose results have made them famous.
  function nilEligible(gs) {
    const a = runner(gs);
    const s = state(gs);
    if (!a || !s) return false;
    if (a.generational || (a.starRating || 0) >= 5) return true;
    return s.fame >= ((a.starRating || 0) >= 4 ? 30 : 42);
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
    if (duration === 'semester') return y * W() + (gs.week <= AC().ACADEMICS.FALL_POST_WEEK ? AC().ACADEMICS.FALL_POST_WEEK : W());
    if (duration === 'untilUsed') return Number.MAX_SAFE_INTEGER; // the exam prep course, used up at the next exam
    return now(gs) + (duration || 0) - 1; // this week counts as the first
  }

  function shopStatus(gs, key) {
    const s = state(gs);
    const item = AC().NIL_SHOP.find((x) => x.key === key);
    if (!item) return { ok: false, reason: 'Not for sale.' };
    const owned = s.perks.find((p) => p.key === key && p.until >= now(gs));
    if (owned) return { ok: false, owned: true, reason: item.duration === 'forever' ? 'Owned' : 'Active' };
    if (item.offseason && gs.week <= CAL().NATIONAL_WEEK) return { ok: false, reason: 'Offseason only (after nationals).' };
    const Money = window.XCD.engine.AthleteMoney;
    const plan = Money && Money.summerPlan(gs);
    if (key === 'altitude' && plan && plan.key === 'job') return { ok: false, reason: 'Your summer job takes the summer.' };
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
      brandWeekly: nilEligible(gs) ? F.weeklyBrand(s.fame) : 0,
      fame: Math.round(s.fame),
      followers: Math.round(s.followers),
      peakFollowers: Math.round(s.peakFollowers || s.followers),
      weekGain: Math.round(s.lastWeekGain || 0),
      momentum: s.momentum || 0,
      feed: (s.feed || []).slice(0, 12),
      growth: fameProfile(gs),
      nilEligible: nilEligible(gs),
      dealMult: F.dealMult(s.fame),
      tx: s.wallet.tx.slice(0, 30),
      perks: s.perks.filter((p) => p.until >= t).map((p) => {
        const item = AC().NIL_SHOP.find((x) => x.key === p.key);
        return { key: p.key, item, weeksLeft: p.until === Number.MAX_SAFE_INTEGER ? null : p.until - t };
      }),
      suspension: s.suspension && s.suspension.until >= t ? { weeks: s.suspension.until - t + 1, reason: s.suspension.reason, clean: !!s.suspension.clean } : null
    };
  }

  // Exam week: the projected semester GPA for each answer, what it puts at
  // risk, and (when grades are shaky) what an academic item would do.
  function examOutlook(gs, def) {
    const W = AW();
    if (!W) return null;
    const G = AC().ACADEMICS;
    const mid = (c) => { const e = c.fx && c.fx.exam; return e ? (e[0] + e[1]) / 2 : 0; };
    const sum = W.academicsSummary(gs);
    const hs = sum.level === 'hs';
    const R = window.XCD.engine.AthleteRecruiting;
    const d3aid = hs && R && R.active && R.active(gs) && R.liveOffers(gs).some((sid) => { const st = R.state(gs).schools[sid]; return st && st.offer && st.offer.scholarship && st.offer.scholarship.type === 'roster'; });
    const proj = def.choices.map((c) => W.projectTerm(gs, mid(c)));
    const best = Math.max(...proj);
    const per = proj.map((g) => {
      const warn = g < G.ELIGIBLE_GPA ? (hs ? 'Could drop you under 2.0' : sum.probation ? 'Could make you ineligible (under 2.0 on probation)' : 'Could put you on academic probation (under 2.0)')
        : hs && g < G.QUALIFIER_GPA ? 'Under the 2.3 a freshman needs to race'
        : sum.probation && g < G.PROBATION_CLEAR ? `Won't clear probation (${G.PROBATION_CLEAR.toFixed(1)} needed)`
        : d3aid && best - g >= 0.3 ? 'Could cut your DIII academic aid'
        : '';
      return { projected: g, warn };
    });
    let hint = '';
    if (Math.min(...proj) < G.PROBATION_CLEAR) {
      const shop = AC().NIL_SHOP;
      const tutor = shop.find((x) => x.key === 'tutor'), prep = shop.find((x) => x.key === 'examprep');
      if (tutor && !hasPerk(gs, 'tutor')) hint = `A tutor (${money(tutor.price)}) would put the middle answer at about ${W.projectTerm(gs, mid(def.choices[1] || def.choices[0]), tutor.exam || 0, (tutor.mods && tutor.mods.gpa) || 0).toFixed(2)}.`;
      else if (prep && !hasPerk(gs, 'examprep')) hint = `An exam prep course (${money(prep.price)}) adds about +${prep.exam} to your next exam.`;
    }
    return { per, hint };
  }

  // The pending dilemma ready for display.
  function pendingView(gs) {
    const s = state(gs);
    const p = s && s.pending;
    if (!p) return null;
    if (!runner(gs)) { s.pending = null; return null; }
    const def = defOf(p);
    if (!def) return null;
    const outlook = p.kind === 'exam' ? examOutlook(gs, def) : null;
    return {
      id: p.id, kind: p.kind, key: p.key, stage: p.stage,
      exam: p.kind === 'exam' ? { kind: p.vars.exam, week: p.vars.examWeek, hint: outlook ? outlook.hint : '' } : null,
      icon: def.icon, story: p.kind === 'story' ? storyDef(p.key).title : p.kind === 'coach' ? 'Coach meeting' : null,
      title: fill(gs, def.title, p.vars),
      text: fill(gs, def.text, p.vars).replace(/^\s*[a-z]/, (c) => c.toUpperCase()),
      ignore: def.ignore || 0,
      choices: def.choices.map((c, i) => {
        const vars = Object.assign({}, p.vars, { deal: p.vars.deals && p.vars.deals[i] });
        const pc = prosCons(gs, def, i);
        return { idx: i, label: fill(gs, c.label, vars), hint: fill(gs, c.hint || '', vars), cost: c.cost || 0, affordable: affordable(gs, c), pros: pc.pros, cons: pc.cons, risky: pc.risky, tilt: choiceTilt(gs, c), desc: p.kind === 'coach' && c.hint && !/\{|\$/.test(c.hint) ? fill(gs, c.hint, vars) : '', deal: (p.vars.deals && p.vars.deals[i]) || 0,
          projected: outlook ? outlook.per[i].projected : null, warn: outlook ? outlook.per[i].warn : '' };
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
    buy, shopStatus, summary, addMoney, dealAmount, prosCons, reputationView, onRaceResult, onMilestone, followers: followerCount, fameProfile, nilEligible,
    gradeMod, devMod, injMod, raceMult, summerMod, isSuspended, isCleanSuspension,
    studyMod, hasPerk, perkWeeks, examBonus, settleExam,
    teamSponsor, settleLeftover, onTransfer,
    _present: present, _applyFx: applyFx, _fill: fill, _bump: bump
  };
})();
