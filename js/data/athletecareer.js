/*
 * Athlete Career mode: the creation catalog (Phase 1).
 *
 * Everything a player picks when they create their own runner: star rating,
 * potential, development type, the generational designation, running and
 * personality tendencies, recruiting preferences and a major. Each option
 * carries a plain explanation for the creator screens and a creation-point
 * cost; negative traits refund points. The creation budget keeps a
 * five-star generational phenom possible, but only with real flaws attached.
 * Sandbox mode ignores the budget.
 *
 * Engine effects live in js/engine/athletecareer.js (creation) and at the
 * hook points in training.js and races.js (running tendencies).
 */
(function () {
  const D = window.XCD.data;

  const AC = {};

  /* ---------------- The creation budget ---------------- */
  AC.BUDGET = 65;

  /* ---------------- Star ratings ----------------
   * `ovr` is the typical starting overall for that star band, measured from
   * generated classes (a real class sorts by composite and hands out 5 stars
   * to the top 1%, 4 to the next 5%, 3 to the next 20%, 2 to the next 40%).
   * `pot` is the typical ceiling scouts see at that level.
   */
  AC.STARS = [
    { stars: 1, cost: 0, ovr: 26, pot: 42, label: 'Unranked prospect', desc: 'A raw high-school runner few programs have heard of. Walk-on and small-school territory, with a long climb ahead.' },
    { stars: 2, cost: 4, ovr: 39, pot: 57, label: 'Solid prospect', desc: 'A good high-school runner. DII and DIII programs call; most DI staffs see a depth piece.' },
    { stars: 3, cost: 10, ovr: 51, pot: 68, label: 'Strong prospect', desc: 'A state-meet contender. Mid-level DI programs and the best DII/DIII teams recruit you hard.' },
    { stars: 4, cost: 18, ovr: 62, pot: 79, label: 'National recruit', desc: 'One of the top 6% in the country. Power programs want you, and some make you an early priority.' },
    { stars: 5, cost: 28, ovr: 74, pot: 84, label: 'Elite recruit', desc: 'Top 1% nationally. Blue bloods fight over you, and you can score for a contender as a freshman.' }
  ];
  AC.starInfo = (stars) => AC.STARS.find((s) => s.stars === stars) || AC.STARS[2];

  /* ---------------- Potential ----------------
   * The player sets their own ceiling. Whether they reach it is up to their
   * choices: training, health, coaching, grades and how they live. Each
   * point above 50 costs half a creation point.
   */
  AC.POTENTIAL_MIN = 30;
  AC.POTENTIAL_MAX = 99;
  AC.potentialCost = (pot) => Math.max(0, pot - 50) * 0.5;
  AC.POTENTIAL_TIERS = [
    { min: 95, label: 'Legend ceiling', desc: 'Room to become one of the greatest runners the sport has seen.' },
    { min: 88, label: 'Elite ceiling', desc: 'National title contender if everything goes right.' },
    { min: 80, label: 'All-American ceiling', desc: 'Room to become one of the best 40 runners in your division.' },
    { min: 70, label: 'Varsity star ceiling', desc: 'A top runner on a good team and a conference contender.' },
    { min: 55, label: 'Varsity ceiling', desc: 'A dependable scorer for most programs.' },
    { min: 0, label: 'Limited ceiling', desc: 'Not much room to grow. Your value comes from who you are, not how fast you become.' }
  ];
  AC.potentialTier = (pot) => AC.POTENTIAL_TIERS.find((t) => pot >= t.min) || AC.POTENTIAL_TIERS[AC.POTENTIAL_TIERS.length - 1];
  AC.POTENTIAL_NOTE = 'Potential is how good you COULD become, not a promise. Training, injuries, coaching, grades and life choices decide how much of it you reach.';

  /* ---------------- Development types ----------------
   * Each maps to one of the engine's training responses (training.js
   * RESPONSE): how strongly the runner's body responds to volume and to
   * intensity. The career that results still depends on the training.
   */
  AC.DEV_TYPES = [
    {
      key: 'normal', profile: 'normal', cost: 0, icon: '📈', label: 'Steady Climber',
      desc: 'Responds evenly to mileage and hard sessions. Steady improvement every season.',
      detail: 'A balanced training response. Your VO₂max comes quickly in your first years; threshold, economy and stamina keep climbing all five, as long as you stay healthy and consistent.'
    },
    {
      key: 'early', profile: 'early', cost: 3, icon: '🚀', label: 'Early Riser',
      desc: 'Responds fast to hard sessions: quick early gains that level off sooner.',
      detail: 'A strong response to intensity. You cash in your VO₂max fast, so you can contribute early, but those quick gains level off sooner and you rely on less volume-driven growth later.'
    },
    {
      key: 'late', profile: 'late', cost: 2, icon: '🌱', label: 'Late Bloomer',
      desc: 'Builds with mileage and patience, then makes big jumps as an upperclassman.',
      detail: 'A strong response to volume, and a body still maturing in your first two seasons. The more base you build, the more it pays off as a junior and senior. Patience pays, but you may be buried on the depth chart early.'
    },
    {
      key: 'phenom', profile: 'legend', cost: 14, icon: '⚡', label: 'Phenom',
      desc: 'Responds exceptionally to every kind of training, every single year.',
      detail: 'Your body responds about 40% more strongly than normal to both volume and intensity in all five seasons. It is the rarest development type in the sport: about 1 in 700 runners has it.'
    }
  ];
  AC.devType = (key) => AC.DEV_TYPES.find((d) => d.key === key) || AC.DEV_TYPES[0];
  AC.DEV_NOTE = 'Your development type sets how your body RESPONDS to training. How much you actually grow each week still depends on training, rest, coaching, health and your grades.';

  /* ---------------- Generational talent ---------------- */
  AC.GENERATIONAL = {
    cost: 12,
    stars: 5,
    potential: 99,
    devType: 'phenom',
    label: 'Generational Talent',
    desc: 'A once-in-a-decade prospect with the potential to become one of the best runners in the history of your dynasty.',
    bullets: [
      'Forces 5 stars, a 99 potential and the Phenom development type.',
      'You start among the best runners in the country, able to contend for an NCAA title as a freshman.',
      'Every elite program pursues you, and the national media follow your recruitment.',
      'Expectations are enormous: anything short of greatness is a story, and pressure follows you all career.',
      'It is not a guarantee. Injuries, bad training habits, poor grades and broken relationships can still keep you from your ceiling.'
    ]
  };

  /* ---------------- Running tendencies ----------------
   * `build` shifts the starting physical ratings at creation; `effects` is
   * the plain-language list shown in the creator. The engine reads the
   * athlete's `tendencies` array at the hook points named in each comment.
   */
  AC.RUNNING_TENDENCIES = [
    {
      key: 'kicker', icon: '🏹', label: 'Kicker', cost: 4,
      desc: 'A strong finishing kick. You win the last 800 meters.',
      effects: ['Kick in the final 800-1000m is 30% stronger', 'Starts with extra Speed and Running Economy', 'Coaches who teach Speed Development value you more'],
      build: { speed: 6, runningEconomy: 3, stamina: -3 }
    },
    {
      key: 'aerobic', icon: '🫁', label: 'Aerobic Monster', cost: 4,
      desc: 'An exceptional aerobic engine. You can hold a hard pace forever.',
      effects: ['VO2 Max and Stamina develop 20% faster', 'Starts with extra VO2 Max and Stamina', 'High-mileage programs value you more'],
      build: { vo2Max: 6, stamina: 4, speed: -4 }
    },
    {
      key: 'speed', icon: '⚡', label: 'Speed-Based Runner', cost: 4,
      desc: 'Natural foot speed. Short races and fast courses suit you.',
      effects: ['Speed develops 20% faster', 'Starts with extra Speed', 'Speed programs value you more; you prefer 5K-8K racing'],
      build: { speed: 7, lactateThreshold: -3, stamina: -2 }
    },
    {
      key: 'hills', icon: '⛰️', label: 'Hill Specialist', cost: 3,
      desc: 'You get stronger when the course turns ugly.',
      effects: ['Hill strength starts high and builds 50% faster', 'Loses far less time on hilly courses', 'Strength Endurance programs value you more'],
      build: { hillAdaptation: 22, stamina: 2 }
    },
    {
      key: 'mileage', icon: '🛣️', label: 'High-Mileage Runner', cost: 4,
      desc: 'Your body absorbs big training loads that break other runners.',
      effects: ['Safe weekly mileage is 12% higher', 'Injury risk from heavy weeks is 20% lower', 'High-mileage programs value you more'],
      build: { stamina: 3, injuryResistance: 6 },
      conflicts: ['fragile']
    },
    {
      key: 'fragile', icon: '🩹', label: 'Injury-Prone', cost: -8,
      desc: 'Your body breaks down more easily than most. Refunds creation points.',
      effects: ['Injury risk is 35% higher', 'Starts with low Injury Resistance', 'Recovering from heavy weeks matters even more'],
      build: { injuryResistance: -18 },
      conflicts: ['mileage']
    },
    {
      key: 'consistent', icon: '📏', label: 'Consistent Performer', cost: 5,
      desc: 'You run close to your ability every single time.',
      effects: ['Race-day swings are 30% smaller', 'Starts with high Consistency', 'Rarely has a disaster day, rarely has a miracle'],
      mental: { consistency: 14 },
      conflicts: ['inconsistent']
    },
    {
      key: 'bigmeet', icon: '🏆', label: 'Big-Meet Performer', cost: 6,
      desc: 'The bigger the stage, the better you run.',
      effects: ['About 0.8% faster at conference, regionals and nationals', 'Starts with extra Mental Toughness', 'Pressure moments in your career go your way more often'],
      mental: { mentalToughness: 6 }
    },
    {
      key: 'inconsistent', icon: '🎲', label: 'Inconsistent', cost: -6,
      desc: 'Higher highs and lower lows. Refunds creation points.',
      effects: ['Race-day swings are 45% larger, both ways', 'Starts with low Consistency', 'You can upset anyone, or have a nightmare on any day'],
      mental: { consistency: -16 },
      conflicts: ['consistent']
    }
  ];

  /* ---------------- Personality tendencies ----------------
   * These shape how situations play out: which dilemmas and coach
   * conversations come up, which answers you can give, and how they land.
   * At creation each also nudges the mental ratings and sets the engine's
   * personality label (used today by the portal, recruiting and followers).
   */
  AC.PERSONALITY_TENDENCIES = [
    {
      key: 'hardworking', icon: '💪', label: 'Hardworking', cost: 4,
      desc: 'You outwork everyone, in practice and in class.',
      effects: ['Starts with high Work Ethic', 'Extra training hours pay off more', 'Unlocks "put in the work" answers in dilemmas'],
      mental: { workEthic: 14 }, personality: 'Grinder', conflicts: ['laidback']
    },
    {
      key: 'laidback', icon: '😎', label: 'Laid-Back', cost: -3,
      desc: 'Nothing rattles you, but nothing lights a fire either. Refunds creation points.',
      effects: ['Starts with lower Work Ethic but steadier morale', 'Stress builds more slowly', 'Coaches may question your drive'],
      mental: { workEthic: -10, confidence: 4 }, personality: 'Laid Back', conflicts: ['hardworking']
    },
    {
      key: 'competitive', icon: '🔥', label: 'Competitive', cost: 2,
      desc: 'You hate losing more than you love winning.',
      effects: ['Starts with extra Mental Toughness and Confidence', 'Rivalries and team conflicts come up more often', 'Losses sting harder'],
      mental: { mentalToughness: 5, confidence: 4 }, personality: 'Fiery Competitor'
    },
    {
      key: 'social', icon: '🎉', label: 'Social', cost: 0,
      desc: 'You love being around people, and people love being around you.',
      effects: ['Social time builds relationships faster', 'More invitations and social dilemmas', 'Easier to make friends after a transfer'],
      mental: { leadership: 3 }, personality: 'Free Spirit', conflicts: ['introverted']
    },
    {
      key: 'introverted', icon: '🎧', label: 'Introverted', cost: 0,
      desc: 'You recharge alone and keep a small circle.',
      effects: ['Solo study and recovery time is more efficient', 'Big social events drain you', 'Team chemistry takes longer to build'],
      mental: { consistency: 3 }, personality: 'Cerebral', conflicts: ['social']
    },
    {
      key: 'disciplined', icon: '🧭', label: 'Disciplined', cost: 4,
      desc: 'Routines, sleep, nutrition: you do the small things right.',
      effects: ['Starts with extra Consistency and Work Ethic', 'Recovery time is more effective', 'Temptations are easier to turn down'],
      mental: { consistency: 6, workEthic: 5 }, personality: 'Perfectionist', conflicts: ['rebellious']
    },
    {
      key: 'rebellious', icon: '🤘', label: 'Rebellious', cost: -4,
      desc: 'Rules feel like suggestions. Refunds creation points.',
      effects: ['Unlocks defiant answers in dilemmas and coach meetings', 'Coach relationships are harder to build', 'Sometimes the rule-breaking works'],
      mental: { confidence: 5, consistency: -5 }, personality: 'Individualist', conflicts: ['disciplined', 'coachable']
    },
    {
      key: 'coachable', icon: '🤝', label: 'Coachable', cost: 3,
      desc: 'You listen, adjust and trust the process.',
      effects: ['Coach relationship grows faster', 'Coach confrontations are softer', 'Following the plan builds more development'],
      mental: { raceIQ: 4 }, personality: 'Team-First', conflicts: ['rebellious', 'independent']
    },
    {
      key: 'independent', icon: '🧠', label: 'Independent', cost: 0,
      desc: 'You trust your own judgment, even over your coach\'s.',
      effects: ['Doing your own training hurts the coach relationship less', 'Unlocks "I know my body" answers', 'You get less guidance when you struggle'],
      mental: { confidence: 4 }, personality: 'Individualist', conflicts: ['coachable']
    },
    {
      key: 'academic', icon: '📚', label: 'Academically Motivated', cost: 3,
      desc: 'Grades matter to you as much as times do.',
      effects: ['Starts with high Academics', 'Study hours raise your GPA more', 'Schools with strong academics appeal to you more'],
      mental: { academics: 14 }, personality: 'Cerebral'
    },
    {
      key: 'risktaker', icon: '🎯', label: 'Risk-Taking', cost: -2,
      desc: 'You go for it, on the course and off it. Refunds creation points.',
      effects: ['Bold choices pay off bigger, and backfire bigger', 'Aggressive race tactics suit you', 'Unlocks risky options in dilemmas'],
      mental: { confidence: 6, consistency: -4 }, personality: 'Fiery Competitor'
    },
    {
      key: 'leader', icon: '📣', label: 'Leadership-Oriented', cost: 2,
      desc: 'Teammates look to you, even as a freshman.',
      effects: ['Starts with high Leadership', 'Captaincy and mentoring chances come sooner', 'Team conflicts land on your desk'],
      mental: { leadership: 16 }, personality: 'Team-First'
    }
  ];

  /* ---------------- Recruiting preferences ----------------
   * Each has an importance from 0 (doesn't care) to 100 (deal-breaker).
   * They feed the recruit's `importance` sliders and hidden motivations,
   * which the recruiting engine already uses to judge schools; Phase 2's
   * offer screen reads them directly to rank your interest.
   */
  AC.RECRUITING_PREFS = [
    { key: 'prestige', icon: '👑', label: 'Program Prestige', desc: 'You want a big name on your jersey.', importance: 'prestige', motivation: 'spotlight', def: 50 },
    { key: 'nil', icon: '💰', label: 'NIL Opportunities', desc: 'You want the school with the biggest NIL fund and the best deal.', importance: 'nil', motivation: 'nil-money', def: 30 },
    { key: 'playingTime', icon: '🏃', label: 'Playing Time', desc: 'You want to score for the varsity right away.', importance: 'playingTime', motivation: 'impact', def: 50 },
    { key: 'development', icon: '📈', label: 'Development', desc: 'You want coaches who turn runners into stars.', importance: 'development', motivation: 'project', def: 55 },
    { key: 'stability', icon: '🧱', label: 'Coaching Stability', desc: 'You want a staff that will still be there in five years.', motivation: 'stability', def: 40 },
    { key: 'location', icon: '📍', label: 'Distance From Home', desc: 'How much location matters, and which way (see below).', importance: 'location', def: 50 },
    { key: 'culture', icon: '🤗', label: 'Team Culture', desc: 'You want a close team and a healthy locker room.', def: 45 },
    { key: 'facilities', icon: '🏟️', label: 'Facilities', desc: 'You want the best tracks, weight rooms and recovery tools.', importance: 'facilities', motivation: 'facilities-hound', def: 50 },
    { key: 'championships', icon: '🏅', label: 'Championship Chances', desc: 'You want to compete for national titles.', motivation: 'title-chaser', def: 50 },
    { key: 'academics', icon: '🎓', label: 'Academics', desc: 'You want a school with strong academics.', importance: 'academics', motivation: 'scholar', def: 45 }
  ];
  // Location direction for the Distance From Home preference.
  AC.LOCATION_DIRECTIONS = [
    { key: 'near', label: 'Stay close to home', desc: 'Schools near your hometown appeal more.' },
    { key: 'far', label: 'Somewhere new', desc: 'You want to leave home. Faraway schools appeal more.' },
    { key: 'any', label: 'No preference', desc: 'Distance does not matter to you.' }
  ];
  // Which divisions recruit you (the creator's picks; at least one). Old
  // saves without a list hear from all three.
  AC.DIVISIONS = ['DI', 'DII', 'DIII'];
  AC.DIVISION_PITCH = {
    DI: { icon: '🏛️', label: 'Division I', line: 'Full scholarships and NIL money. National recruiting, deepest teams, hardest to crack the top 7.' },
    DII: { icon: '🏫', label: 'Division II', line: 'Partial scholarships. Regional recruiting, strong programs, a quicker path to the varsity.' },
    DIII: { icon: '📚', label: 'Division III', line: 'No athletic scholarships, but academic aid. Academics first, and you race right away.' }
  };
  // Importance at or above this marks the preference as a hidden motivation.
  AC.MOTIVATION_THRESHOLD = 70;

  /* ---------------- College priorities (the creator's picks) ----------------
   * The creator asks two plain questions instead of ten 0-100 sliders:
   * where you want to go (near / far / doesn't matter), and your top three
   * priorities, in order. They map onto the same preference values: the
   * picks land at 95 / 85 / 75 (all of them become motivations), the rest
   * keep their defaults, and a chosen direction sets Distance From Home.
   */
  AC.PRIORITY_PICKS = 3;
  AC.PRIORITY_VALUES = [95, 85, 75];
  AC.LOCATION_VALUE = 80; // Distance From Home when you chose near or far
  // What each priority means for the schools you lean toward (plain words).
  AC.PRIORITY_FIT = {
    prestige: 'big-name programs', nil: 'schools with big NIL money', playingTime: 'teams where you race varsity right away',
    development: 'coaches who develop runners', stability: 'staffs that stay put', culture: 'close, healthy teams',
    facilities: 'the best facilities', championships: 'national title contenders', academics: 'strong academic schools'
  };

  /* ---------------- Quick-start templates ----------------
   * One tap fills Talent, Style and College; everything stays editable.
   * Every template fits the creation budget (tests check it).
   */
  AC.TEMPLATES = [
    {
      key: 'bluechip', icon: '🌟', label: 'Blue-Chip Star', desc: 'A top-1% recruit built to win the biggest races. Power programs fight over you.',
      set: { stars: 5, potential: 88, devType: 'normal', running: ['bigmeet', 'kicker'], personality: ['competitive'], priorities: ['championships', 'prestige', 'nil'], locationDir: 'any' }
    },
    {
      key: 'national', icon: '🎯', label: 'National Recruit', desc: 'A 4-star who contributes early and keeps climbing under good coaching.',
      set: { stars: 4, potential: 84, devType: 'early', running: ['aerobic', 'consistent'], personality: ['hardworking', 'coachable'], priorities: ['development', 'championships', 'playingTime'], locationDir: 'any' }
    },
    {
      key: 'underdog', icon: '🐺', label: 'Underdog', desc: 'Overlooked by the big schools, with a big ceiling and a chip on your shoulder.',
      set: { stars: 2, potential: 84, devType: 'normal', running: ['mileage'], personality: ['hardworking', 'competitive'], priorities: ['playingTime', 'development', 'culture'], locationDir: 'any' }
    },
    {
      key: 'latebloomer', icon: '🌱', label: 'Late Bloomer', desc: 'A solid 3-star who grows slowly at first, then takes off as an upperclassman.',
      set: { stars: 3, potential: 90, devType: 'late', running: ['hills'], personality: ['hardworking', 'disciplined'], priorities: ['development', 'stability', 'playingTime'], locationDir: 'any' }
    },
    {
      key: 'scholar', icon: '🎓', label: 'Scholar-Athlete', desc: 'Steady on the course and in the classroom. Grades open doors other runners can\'t.',
      set: { stars: 3, potential: 78, devType: 'normal', running: ['consistent'], personality: ['academic', 'disciplined'], priorities: ['academics', 'culture', 'stability'], locationDir: 'near' }
    },
    {
      key: 'homegrown', icon: '🏡', label: 'Hometown Hero', desc: 'The pride of your town. You want to stay close and lead a team you know.',
      set: { stars: 3, potential: 80, devType: 'normal', running: ['aerobic'], personality: ['leader', 'social'], priorities: ['playingTime', 'culture', 'stability'], locationDir: 'near' }
    }
  ];

  /* ---------------- Majors ----------------
   * Difficulty 1 (lightest load) to 5 (heaviest). Harder majors need more
   * study hours each week to hold the same GPA (Phase 3), and some schools
   * value strong students more.
   */
  AC.MAJORS = [
    { key: 'Undecided', difficulty: 2 },
    { key: 'Communications', difficulty: 2 },
    { key: 'Sports Management', difficulty: 2 },
    { key: 'Education', difficulty: 2 },
    { key: 'Marketing', difficulty: 2 },
    { key: 'Kinesiology', difficulty: 3 },
    { key: 'Exercise Science', difficulty: 3 },
    { key: 'Business', difficulty: 3 },
    { key: 'Psychology', difficulty: 3 },
    { key: 'Political Science', difficulty: 3 },
    { key: 'Public Health', difficulty: 3 },
    { key: 'Economics', difficulty: 4 },
    { key: 'Biology', difficulty: 4 },
    { key: 'Nursing', difficulty: 4 },
    { key: 'Computer Science', difficulty: 5 },
    { key: 'Engineering', difficulty: 5 }
  ];
  AC.majorInfo = (key) => AC.MAJORS.find((m) => m.key === key) || AC.MAJORS[0];
  AC.DIFFICULTY_LABELS = ['', 'Light', 'Manageable', 'Moderate', 'Demanding', 'Brutal'];

  /* ---------------- Ratings ----------------
   * The star rating and tendencies set these. The creator no longer offers
   * hand shifts (spec.shifts stays empty), but the engine still honours
   * shifts on older specs: zero-sum, each within ±SHIFT_MAX of its base.
   * Physical ratings are recalibrated to the star band when the game starts.
   */
  AC.PHYSICAL_RATINGS = [
    { key: 'vo2Max', label: 'VO2 Max', desc: 'Your aerobic engine: how much oxygen you can use.' },
    { key: 'lactateThreshold', label: 'Lactate Threshold', desc: 'How fast you can run before you start to tie up.' },
    { key: 'runningEconomy', label: 'Running Economy', desc: 'How efficiently you move at pace.' },
    { key: 'stamina', label: 'Stamina', desc: 'How long you can hold it before you fade.' },
    { key: 'speed', label: 'Speed', desc: 'Raw foot speed and your finishing kick.' },
    { key: 'injuryResistance', label: 'Durability', desc: 'How well your body holds up to training (Injury Resistance).' },
    { key: 'hillAdaptation', label: 'Hill Strength', desc: 'How well you handle climbs and hard courses.' }
  ];
  AC.MENTAL_RATINGS = [
    { key: 'confidence', label: 'Confidence', desc: 'Belief in your running. Races freer when high.' },
    { key: 'consistency', label: 'Consistency', desc: 'How close to your ability you run every day.' },
    { key: 'mentalToughness', label: 'Mental Toughness', desc: 'Grit and composure when it hurts or the stakes rise.' },
    { key: 'raceIQ', label: 'Race IQ', desc: 'Tactical sense: positioning, pacing and when to move.' },
    { key: 'workEthic', label: 'Work Ethic', desc: 'Drive in practice. Fuels your development.' },
    { key: 'leadership', label: 'Leadership', desc: 'How much teammates follow you.' },
    { key: 'academics', label: 'Academics', desc: 'Your ability in the classroom.' }
  ];
  AC.SHIFT_MAX = 12;
  // Typical high-school mental ratings by star (from generated classes).
  AC.mentalBase = (stars) => {
    const s = AC.starInfo(stars);
    return {
      confidence: 57, consistency: 56, mentalToughness: Math.round(s.ovr * 0.65 + 12),
      raceIQ: Math.round((s.ovr - 8) * 0.45 + 14), workEthic: 62, leadership: 57, academics: 62
    };
  };

  AC.byKey = (list, key) => list.find((x) => x.key === key) || null;

  /* ================================================================ *
   * Phase 2: senior-fall recruiting
   * ================================================================ */
  AC.RECRUITING = {
    MAX_VISITS: 5,              // official visits in the fall
    TOP5_SIZE: 5,
    NXN_DECISION_WEEK: 12,      // NXN regionals settle who's invited
    NXN_FIELD: 200,
    FALLBACK_WEEK: 14,          // a runner short on offers hears from walk-on programs
                                // (a DI-only runner with none is asked first)
    // Schools that contact a runner across the fall, by star rating.
    CONTACT_TARGET: { 5: 34, 4: 25, 3: 17, 2: 11, 1: 7 },
    // The program level a runner at each star rating "belongs" at. A school
    // far below it knows it's a long shot and rarely reaches out.
    STAR_PRESTIGE: { 5: 84, 4: 72, 3: 58, 2: 46, 1: 36 },
    // Recruiting Phase 2: each division measures a runner against its own
    // level, so a 3★ is a real target for a strong DII or DIII program.
    STAR_PRESTIGE_BY_DIV: {
      DI: { 5: 84, 4: 72, 3: 58, 2: 46, 1: 36 },
      DII: { 5: 66, 4: 60, 3: 52, 2: 44, 1: 36 },
      DIII: { 5: 58, 4: 52, 3: 45, 2: 37, 1: 30 }
    },
    // Contacts across the fall from each division, by star rating. A
    // division you leave out hands 60% of its share to the ones you kept
    // (each capped at 3× its own share and the programs actually in range).
    CONTACT_TARGET_BY_DIV: {
      5: { DI: 32, DII: 1, DIII: 1 },
      4: { DI: 21, DII: 5, DIII: 3 },
      3: { DI: 12, DII: 7, DIII: 5 },
      2: { DI: 4, DII: 9, DIII: 9 },
      1: { DI: 1, DII: 6, DIII: 8 }
    },
    // Division I aid ceiling for low-star recruits (percent).
    DI_LOW_STAR_CAP: { 1: 20, 2: 40 },
    // Each week, a DII/DIII program that wants you (and you'd crack its top
    // 7) may decide to offer after all.
    LOWER_REOFFER_WANT: 55,
    LOWER_REOFFER_P: 0.12,
    LEFT_OUT_SHARE: 0.6,
    QUOTA_CAP_MULT: 3,
    LOWER_DIV_START_WEEK: 2,    // DII/DIII start calling in week 2 and keep a steady pace
    // Ask for more: once per school per fall, two asks a week.
    ASK_PER_WEEK: 2,
    ASK_BASE: 0.12,             // + need, money, relationship and staff craft (see askOdds)
    ASK_LEVERAGE_MAX: 0.25,     // a better offer from a comparable school (prestige within 8)
    ASK_LEVERAGE_PRESTIGE: 8,
    ASK_VISIT_BONUS: 0.1,       // a visit graded B+ or better
    ASK_TOP5_BONUS: 0.1,
    ASK_PULL_WANT: 40,          // annoyed below this interest: a chance they pull the offer
    ASK_PULL_P: 0.25,
    // Rival matching: a Top 5 school outbid by a new offer may match it the
    // next week (20-35%, by how much they need you and their money).
    MATCH_P: [0.2, 0.35],
    // DIII academic aid: offer bands by score (standing × 0.5 + school
    // academics × 0.3 + want × 0.2), in steps of 10%, at most 60%.
    DIII_AID_BANDS: [[83, 60], [76, 50], [69, 40], [62, 30], [55, 20], [45, 10]],
    DIII_AID_MAX: 60,
    // DIII admissions pre-read: weeks 5-7, strong academic schools, a 3.0+.
    PRE_READ_WEEKS: [5, 7],
    PRE_READ_ACADEMICS: 75,
    PRE_READ_GPA: 3.0,
    // Share of a program's NIL pool offered, by star rating [min, max].
    NIL_SHARE: { 5: [0.16, 0.34], 4: [0.06, 0.14], 3: [0.012, 0.04], 2: [0, 0.008], 1: [0, 0] }
  };

  // The role a projected depth-chart spot implies.
  AC.depthRole = (spot) => spot <= 3 ? { key: 'front', label: 'Front-runner', desc: 'A top-3 runner from day one: you lead the team.' }
    : spot <= 5 ? { key: 'scorer', label: 'Scoring five', desc: 'You score for the team in your first season.' }
    : spot <= 7 ? { key: 'varsity', label: 'Varsity seven', desc: 'You race the championship lineup as a freshman.' }
    : spot <= 10 ? { key: 'contender', label: 'Varsity contender', desc: 'You race every regular meet and fight for a top-7 spot.' }
    : { key: 'depth', label: 'Development', desc: 'You race the regular season and build toward the varsity.' };

  // Official-visit activities: pick three per visit. `pref` is the recruiting
  // preference the activity speaks to (it weights the visit grade); `reveals`
  // is what you learn about the program that you couldn't see from home.
  AC.VISIT_ACTIVITIES = [
    { key: 'coach', icon: '🧑‍🏫', label: 'Sit down with the head coach', pref: 'development', reveals: 'development',
      desc: 'Hear the plan for you, straight from the coach. Learn how well they really develop runners.' },
    { key: 'teamrun', icon: '🏃', label: 'Run with the team', pref: 'culture', reveals: 'culture',
      desc: 'A morning run with your future teammates. See the culture and where you\'d fit.' },
    { key: 'nightout', icon: '🌙', label: 'Night out with the team', pref: 'culture', reveals: 'culture',
      desc: 'Dinner and a night with the team. Social runners love it; quiet ones may not.' },
    { key: 'facilities', icon: '🏟️', label: 'Tour the facilities', pref: 'facilities', reveals: 'facilities',
      desc: 'Weight room, training center, recovery and the home course.' },
    { key: 'classes', icon: '📚', label: 'Sit in on a class in your major', pref: 'academics', reveals: 'academics',
      desc: 'Meet a professor and see what your major is like here.' },
    { key: 'nil', icon: '💵', label: 'Meet the NIL collective', pref: 'nil', reveals: 'nil',
      desc: 'Talk money. A program that really wants you may raise its NIL number.' },
    { key: 'campus', icon: '🗺️', label: 'Explore campus and town', pref: 'location', reveals: 'location',
      desc: 'Walk the town, feel the weather, and picture living here.' },
    { key: 'meet', icon: '🎥', label: 'Film session and race plan', pref: 'championships', reveals: 'championships',
      desc: 'Watch race film with the staff and hear how they plan to win titles.' }
  ];
  AC.VISIT_PICKS = 3;
  // Personality tendencies that change how an activity lands (score points).
  AC.VISIT_PERSONALITY = {
    social: { nightout: 15, teamrun: 5 },
    introverted: { nightout: -15, campus: 6, classes: 5 },
    academic: { classes: 15 },
    competitive: { meet: 10, teamrun: 6 },
    coachable: { coach: 10 },
    independent: { coach: -6 },
    rebellious: { coach: -8, nightout: 8 },
    disciplined: { nightout: -6, facilities: 6 },
    laidback: { nightout: 8, meet: -5 },
    hardworking: { facilities: 8, teamrun: 5 },
    leader: { teamrun: 6 },
    risktaker: { nightout: 6 }
  };
  AC.gradeFor = (score) => score >= 90 ? 'A+' : score >= 83 ? 'A' : score >= 77 ? 'A−' : score >= 72 ? 'B+'
    : score >= 66 ? 'B' : score >= 61 ? 'B−' : score >= 56 ? 'C+' : score >= 50 ? 'C' : score >= 44 ? 'C−'
    : score >= 36 ? 'D' : 'F';

  /* ---------------- Phase 3: the weekly life ---------------- */
  // A runner's free week (outside class time and sleep) split three ways.
  // Shares are percentages that always sum to 100; HOURS turns them into
  // hours for display.
  AC.WEEK_HOURS = 60;
  AC.TIME_AREAS = [
    { key: 'academics', icon: '📚', label: 'Academics', desc: 'Studying, office hours, papers. Drives your GPA and keeps you eligible.' },
    { key: 'running', icon: '🏃', label: 'Running', desc: 'Extra miles, drills, strength, sleep and recovery. Speeds your development, but too much wears you down.' },
    { key: 'social', icon: '🎉', label: 'Social', desc: 'Friends, teammates, a life. Keeps morale up and builds bonds with the team.' }
  ];
  AC.TIME_PRESETS = [
    { key: 'balanced', icon: '⚖️', label: 'Balanced', academics: 35, running: 40, social: 25, desc: 'A little of everything. Safe grades, steady progress, a happy runner.' },
    { key: 'student', icon: '🎓', label: 'Student First', academics: 55, running: 30, social: 15, desc: 'The books come first. Great grades, slower development.' },
    { key: 'runner', icon: '🔥', label: 'All-In Runner', academics: 20, running: 65, social: 15, desc: 'Every spare hour goes to running. Fast development, more fatigue and injury risk, shaky grades.' },
    { key: 'social', icon: '🥳', label: 'Social Life', academics: 25, running: 35, social: 40, desc: 'Your friends come first. High morale and team bonds, slower development.' },
    { key: 'grind', icon: '⛏️', label: 'Grind Mode', academics: 40, running: 55, social: 5, desc: 'Study and train, nothing else. Strong results while it lasts; burnout follows.' }
  ];
  AC.TIME_STEP = 5;
  AC.TIME_MIN = 5;

  // Each week you choose how to treat the coach's training plan.
  AC.TRAINING_CHOICES = [
    { key: 'follow', icon: '📋', label: 'Follow the plan', desc: 'Do exactly what the coach wrote. Normal development, and the coach notices you buy in.', devMult: 1, fatigue: 0, injuryMult: 1, miles: 1, compliance: 1 },
    { key: 'push', icon: '💥', label: 'Push harder', desc: 'Add miles and run the workouts hot. Faster development, more fatigue and injury risk.', devMult: 1.2, fatigue: 2.5, injuryMult: 1.25, miles: 1.03, compliance: -0.5 },
    { key: 'ease', icon: '🛌', label: 'Ease off', desc: 'Cut the volume and take the workouts easy. Recover from fatigue, develop slower.', devMult: 0.72, fatigue: -7, injuryMult: 0.7, miles: 0.8, compliance: -1 },
    { key: 'own', icon: '🧭', label: 'Do my own thing', desc: 'Skip the plan and train one area of your choice. Targeted gains, but the coach sees it.', devMult: 1.03, fatigue: 0, injuryMult: 1.05, miles: 1, compliance: -2 }
  ];
  AC.TRAINING_FOCUS = [
    { key: 'aerobic', icon: '🫁', label: 'Aerobic engine', weights: { vo2Max: 3, stamina: 2.5, lactateThreshold: 2 } },
    { key: 'speed', icon: '⚡', label: 'Speed and turnover', weights: { speed: 3, runningEconomy: 2.5 } },
    { key: 'hills', icon: '⛰️', label: 'Hills and strength', weights: { hillAdaptation: 3, stamina: 1.5, injuryResistance: 1 } },
    { key: 'durability', icon: '🏋️', label: 'Weight room and prehab', weights: { injuryResistance: 3, runningEconomy: 1.5 }, injuryMult: 0.8 },
    { key: 'recovery', icon: '🧘', label: 'Recovery week', weights: {}, devMult: 0.55, fatigue: -9, injuryMult: 0.6 }
  ];

  // Your own race plan. 'team' runs the coach's race philosophy; the others
  // are the race philosophies (js/data/constants.js D.RACE_PHILOSOPHIES).
  // fits: running tendencies that suit the plan (a small race-day edge).
  AC.RACE_STRATEGIES = [
    { key: 'team', icon: '📋', label: "Coach's race plan", desc: "Run the way the coach drew it up. They like that." },
    { key: 'aggressive', icon: '🔥', label: 'Go out hard', desc: 'Get to the front early and make it hurt. Risky if you fade.', fits: ['aerobic', 'mileage'] },
    { key: 'sit-and-kick', icon: '🏹', label: 'Sit and kick', desc: 'Hide in the pack, save it, and unload over the last 800.', fits: ['kicker', 'speed'] },
    { key: 'even', icon: '📏', label: 'Even pace', desc: 'Lock into your pace and pick people off late.', fits: ['consistent', 'aerobic'] },
    { key: 'conservative', icon: '🐢', label: 'Start conservative', desc: 'Go out slow, run a negative split, grind past the faders.', fits: ['mileage', 'hills'] },
    { key: 'pack', icon: '🐺', label: 'Run with the pack', desc: 'Stay with your teammates through the middle miles.', fits: ['consistent'] }
  ];

  // Academics: NCAA-style eligibility.
  AC.ACADEMICS = {
    ELIGIBLE_GPA: 2.0,        // each semester, or you sit
    QUALIFIER_GPA: 2.3,       // high-school GPA a freshman needs to race right away
    MIDTERM_WEEK: 6,          // fall progress report (end of week)
    SPRING_MIDTERM_WEEK: 17,  // spring progress report
    FALL_POST_WEEK: 12,       // fall grades post before conference week
    CREDITS: 15,
    // The weekly grade (Phase 4B): study time is about half of it. Each week
    // is graded like a transcript (A 4.0, A− 3.7, ...), so a strong student
    // who studies can run a 4.0.
    GRADE_BASE: 0.3,
    GRADE_ABILITY: 1.7,       // × (Academics − 30) / 70
    GRADE_EFFORT: 3.1,        // × (1 − e^(−study% / 30))
    EFFORT_SCALE: 30,
    GRADE_DIFFICULTY: 0.17,   // per step of major difficulty over 2
    GRADE_CAP: 4.3,           // the expected grade's ceiling (before noise)
    WEEK_NOISE: 0.2,
    TERM_SPREAD: 0.15,        // an easy or a hard semester of classes
    // Exams: midterms and finals each term, 25% of the semester grade. A
    // choice pop-up in each exam week.
    EXAM_WEEKS: { 6: 'midterms', 11: 'finals', 17: 'midterms', 20: 'finals' },
    EXAM_WEIGHT: 0.25,
    // Random dilemmas' small grade effects count double (±0.1-0.3 → ±0.2-0.6).
    DILEMMA_GPA_MULT: 2,
    // Probation: the first semester under 2.0. A study plan holds your
    // academics share at 35% (25% with an academic coach) until a 2.3.
    PROBATION_FLOOR: 35,
    PROBATION_FLOOR_COACHED: 25,
    PROBATION_CLEAR: 2.3
  };
  /*
   * Money in college (Phase 5): what a semester costs, the part-time job and
   * the summer plan. Sized to the small athlete economy (a $400 start, shop
   * items from a few hundred dollars).
   */
  AC.MONEY = {
    BILL_MIN: 1500, BILL_MAX: 4000,
    FALL_BILL_WEEK: 1, SPRING_BILL_WEEK: 16,
    JOB_SHARE: 20,            // % of the week a job takes, from all three shares
    JOB_PAY: [200, 280],      // a week, set by the town
    JOB_FATIGUE: 1,
    SUMMER_PLANS: [
      { key: 'train', icon: '🏃', label: 'Train full-time', pay: [0, 0], dev: 1, desc: 'All summer on the roads. Normal summer development, no pay.' },
      { key: 'job', icon: '🧰', label: 'Summer job', pay: [2000, 2800], dev: 0.85, desc: 'Full-time work and runs before or after. About $2,000-2,800, but 15% less summer development.' },
      { key: 'camps', icon: '👟', label: 'Coach youth camps', pay: [1200, 1800], dev: 0.94, leadership: 1, fame: 3, desc: 'Counsel at running camps. About $1,200-1,800, 6% less summer development, +1 Leadership and a little fame.' }
    ],
    // The yearly aid review after the spring.
    REVIEW_RAISE: [10, 30],
    REVIEW_CUT: [10, 20],
    WALKON_AWARD: [20, 50],
    DIII_AID_STEP: 10, DIII_AID_MAX: 60
  };
  // A small stable hash for a school id (bills and job pay need no saving).
  const hashId = (id) => { let h = 2166136261; String(id).split('').forEach((c) => { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }); return ((h >>> 0) % 1000) / 1000; };
  // A semester's bill before aid, $1,500-4,000: higher academics and prestige
  // cost more.
  window.XCD.data.semesterBill = function (school) {
    if (!school) return 0;
    const M = AC.MONEY;
    const acad = Math.min(1, Math.max(0, ((school.academics || 60) - 40) / 55));
    const prest = Math.min(1, Math.max(0, (school.prestige || 50) / 100));
    const t = Math.min(1, Math.max(0, 0.5 * acad + 0.3 * prest + 0.2 * hashId(school.id)));
    return Math.round((M.BILL_MIN + (M.BILL_MAX - M.BILL_MIN) * t) / 10) * 10;
  };
  window.XCD.data.jobPay = function (school) {
    const [lo, hi] = AC.MONEY.JOB_PAY;
    return Math.round((lo + (hi - lo) * hashId('job' + (school ? school.id : 'x'))) / 5) * 5;
  };

  // A week's work as transcript grade points.
  AC.gradePoints = (g) => (g >= 3.85 ? 4 : g >= 3.5 ? 3.7 : g >= 3.15 ? 3.3 : g >= 2.85 ? 3 : g >= 2.5 ? 2.7 : g >= 2.15 ? 2.3
    : g >= 1.85 ? 2 : g >= 1.5 ? 1.7 : g >= 1.15 ? 1.3 : g >= 0.85 ? 1 : 0);
  AC.gpaLetter = (g) => g >= 3.85 ? 'A' : g >= 3.5 ? 'A−' : g >= 3.15 ? 'B+' : g >= 2.85 ? 'B' : g >= 2.5 ? 'B−'
    : g >= 2.15 ? 'C+' : g >= 1.85 ? 'C' : g >= 1.5 ? 'C−' : g >= 1.0 ? 'D' : 'F';

  D.ATHLETE_CAREER = AC;
})();
