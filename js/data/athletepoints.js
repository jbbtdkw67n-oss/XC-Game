/*
 * XC Dynasty - Athlete Career, Phase 6: athlete dynasty points.
 *
 * Your runner earns points for what they accomplish: honors and titles,
 * race wins and podiums, NXN, the Dean's List, a season goal met, and big
 * development milestones. Spend them on physical and mental ratings (each
 * point costs more the higher the rating, and your potential sets the
 * ceiling), or save them: every unspent point becomes one coach dynasty
 * point when you start coaching (Phase 7).
 */
(function () {
  'use strict';
  window.XCD = window.XCD || {};
  window.XCD.data = window.XCD.data || {};
  const AC = window.XCD.data.ATHLETE_CAREER = window.XCD.data.ATHLETE_CAREER || {};

  AC.POINTS = {
    // Honors from the career accolade ledger (one award each).
    ACCOLADES: {
      natChampIndiv: { pts: 10, icon: '🥇', label: 'Individual national champion' },
      natRunnerUp: { pts: 6, icon: '🥈', label: 'National runner-up' },
      allAmerican: { pts: 4, icon: '🇺🇸', label: 'All-American' },
      freshmanOfYear: { pts: 4, icon: '🌱', label: 'National Freshman of the Year' },
      natChampTeam: { pts: 4, icon: '🏆', label: 'Team national champion' },
      confRunnerOfYear: { pts: 3, icon: '🏅', label: 'Conference Runner of the Year' },
      confChamp: { pts: 3, icon: '🏅', label: 'Conference champion' },
      regChamp: { pts: 3, icon: '🗺️', label: 'Regional champion' },
      academicAllAmerican: { pts: 3, icon: '🎓', label: 'Academic All-American' },
      confFreshmanOfYear: { pts: 2, icon: '🌱', label: 'Conference Freshman of the Year' },
      allConference: { pts: 2, icon: '⭐', label: 'All-Conference' },
      courseRecord: { pts: 2, icon: '⏱️', label: 'Course record' },
      nxnChampion: { pts: 6, icon: '👑', label: 'NXN champion' },
      nxnAllAmerican: { pts: 3, icon: '🎽', label: 'NXN All-American' },
      hsStateChamp: { pts: 2, icon: '🏫', label: 'High school state champion' }
    },
    // Regular-season races (championships pay through honors above).
    RACE: { win: 2, podium: 1 },
    DEANS_LIST: { pts: 1, gpa: 3.5 },
    // Raced the conference championship as one of the Top 7.
    CHAMP_SQUAD: 1,
    // A breakthrough: this much overall gained in one season.
    BREAKTHROUGH: { pts: 1, gain: 5 },
    GOAL_MET: 2,
    // Overall milestones, each once per career.
    MILESTONES: [{ at: 60, pts: 1 }, { at: 70, pts: 1 }, { at: 80, pts: 2 }, { at: 90, pts: 3 }],
    // The price of +1, by the rating's current value.
    COST: [{ below: 60, cost: 1 }, { below: 70, cost: 2 }, { below: 80, cost: 3 }, { below: 85, cost: 4 }, { below: 90, cost: 6 }, { below: 101, cost: 8 }],
    // How far a single rating can go past your potential.
    PHYS_HEADROOM: 8,
    MENTAL_HEADROOM: 12,
    MAX: 99
  };

  // What points can buy. Durability, Strength and Composure are names for
  // Injury Resistance, Hill Adaptation and Mental Toughness.
  AC.POINT_RATINGS = [
    { key: 'vo2Max', group: 'physical', icon: '🫁', label: 'VO2 Max', desc: 'Your aerobic engine. The biggest piece of your overall.' },
    { key: 'lactateThreshold', group: 'physical', icon: '🔥', label: 'Lactate Threshold', desc: 'How fast you can run before the burn takes over.' },
    { key: 'runningEconomy', group: 'physical', icon: '⚙️', label: 'Running Economy', desc: 'How little energy each stride costs.' },
    { key: 'stamina', group: 'physical', icon: '🔋', label: 'Stamina', desc: 'Holding pace over the back half of a race.' },
    { key: 'speed', group: 'physical', icon: '⚡', label: 'Speed', desc: 'Raw speed and your finishing kick.' },
    { key: 'injuryResistance', group: 'physical', icon: '🛡️', label: 'Durability', desc: 'Injury Resistance: staying healthy through heavy training.' },
    { key: 'hillAdaptation', group: 'physical', icon: '⛰️', label: 'Strength', desc: 'Hill Adaptation: power on hilly courses.' },
    { key: 'mentalToughness', group: 'mental', icon: '🧊', label: 'Composure', desc: 'Mental Toughness: holding it together when it hurts.' },
    { key: 'raceIQ', group: 'mental', icon: '🧠', label: 'Race IQ', desc: 'Positioning, pacing and reading a race.' },
    { key: 'consistency', group: 'mental', icon: '📏', label: 'Consistency', desc: 'Fewer off days.' },
    { key: 'confidence', group: 'mental', icon: '😤', label: 'Confidence', desc: 'Believing you belong at the front.' },
    { key: 'workEthic', group: 'mental', icon: '🛠️', label: 'Work Ethic', desc: 'Getting more out of every week of training.' },
    { key: 'leadership', group: 'mental', icon: '📣', label: 'Leadership', desc: 'Lifting the team around you.' }
  ];
})();
