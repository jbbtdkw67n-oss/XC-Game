/*
 * Athlete Career: your teammates.
 *
 *   Named bonds   every college teammate has a bond with you (0-100). It
 *                 follows your overall team bond (AthleteWeek's life.bond),
 *                 bent by how well the two of you click, and moves when a
 *                 dilemma names that teammate.
 *   Partner       one teammate you do your hard days with. A stronger
 *                 partner pulls your development up and adds a little
 *                 fatigue; your bond with them grows every week.
 *   Captain       win the captain vote and you are the team's captain for
 *                 the year: your leadership becomes the captain edge the
 *                 whole team carries on race day (Races, Training's squad
 *                 culture), and captain decisions come your way.
 *   Chemistry     your team bond feeds your program's team chemistry, which
 *                 every teammate carries into race day.
 *
 * State lives in gs.athleteCareer.team.
 */
(function () {
  'use strict';
  const Utils = window.XCD.core.Utils;
  const CAL = () => window.XCD.data.CALENDAR;
  const W = () => CAL().WEEKS_PER_YEAR;
  const AW = () => window.XCD.engine.AthleteWeek;
  const Life = () => window.XCD.engine.AthleteLife;

  const PARTNER_COOLDOWN = 4; // weeks between partner changes

  function runner(gs) { return gs && gs.playerAthleteId ? gs.world.athletes[gs.playerAthleteId] : null; }
  function now(gs) { return gs.year * W() + gs.week; }
  function inCollege(gs) { return !!(gs.athleteCareer && gs.athleteCareer.phase === 'college'); }
  function active(gs) { const a = runner(gs); return !!(gs && gs.isAthlete && gs.isAthlete() && inCollege(gs) && a && a.schoolId); }

  function state(gs) {
    const ac = gs && gs.athleteCareer;
    if (!ac) return null;
    if (!ac.team) ac.team = { schoolId: null, bonds: {}, fit: {}, partner: null, partnerSince: -99, captainYear: null };
    return ac.team;
  }

  function mates(gs) {
    const a = runner(gs);
    if (!a || !a.schoolId) return [];
    return gs.getRoster(a.schoolId, a.gender).filter((x) => x && x.id !== a.id);
  }

  // How well two runners click: fixed for the pair.
  function fitFor(a, b) {
    let h = 0;
    `${a.id}|${b.id}`.split('').forEach((ch) => { h = (h * 31 + ch.charCodeAt(0)) >>> 0; });
    let f = (h % 31) - 15; // -15..+15
    if (a.hometownState && a.hometownState === b.hometownState) f += 4;
    if (a.classYear === b.classYear) f += 3;
    return f;
  }

  // New school or new faces: everyone gets a starting bond.
  function ensure(gs) {
    const st = state(gs);
    const a = runner(gs);
    if (!st || !a || !a.schoolId) return st;
    if (st.schoolId !== a.schoolId) {
      st.schoolId = a.schoolId; st.bonds = {}; st.fit = {}; st.partner = null; st.partnerSince = -99;
      if (st.captainYear === gs.year) st.captainYear = null;
    }
    const base = (AW() && AW().state(gs) && AW().state(gs).bond) || 40;
    const ids = new Set();
    mates(gs).forEach((m) => {
      ids.add(m.id);
      if (st.fit[m.id] == null) st.fit[m.id] = fitFor(a, m);
      if (st.bonds[m.id] == null) st.bonds[m.id] = Utils.clamp(Math.round(base + st.fit[m.id] * 0.6), 5, 95);
    });
    // Graduated or gone: forget them.
    Object.keys(st.bonds).forEach((id) => { if (!ids.has(id)) { delete st.bonds[id]; delete st.fit[id]; } });
    if (st.partner && !ids.has(st.partner)) st.partner = null;
    return st;
  }

  function bondLabel(b) {
    if (b >= 80) return { label: 'Best friend', icon: '💛' };
    if (b >= 65) return { label: 'Close', icon: '🤝' };
    if (b >= 48) return { label: 'Friendly', icon: '🙂' };
    if (b >= 32) return { label: 'Teammate', icon: '😐' };
    return { label: 'Tension', icon: '⚡' };
  }

  // Move one named teammate's bond (a dilemma about them).
  function adjust(gs, id, delta) {
    if (!active(gs) || !id || !delta) return;
    const st = ensure(gs);
    if (st.bonds[id] == null) return;
    st.bonds[id] = Utils.clamp(Math.round((st.bonds[id] + delta) * 10) / 10, 0, 100);
  }

  /* ---------------- partner ---------------- */
  function partner(gs) {
    const st = state(gs);
    return st && st.partner ? gs.world.athletes[st.partner] || null : null;
  }
  // What a partner does for you: pulled along by a stronger one.
  function partnerEffect(gs, m) {
    const a = runner(gs);
    if (!a || !m) return null;
    const d = (m.currentOverall || 0) - (a.currentOverall || 0);
    const dev = Utils.clamp(0.02 + d * 0.004, 0, 0.06);
    const fatigue = d >= 5 ? 1.5 : d >= 0 ? 0.5 : 0;
    return { dev: Math.round(dev * 1000) / 10, fatigue, gap: d };
  }
  function canSetPartner(gs, id) {
    if (!active(gs)) return { ok: false, reason: 'Once you are on a college team.' };
    const st = ensure(gs);
    if (id && st.bonds[id] == null) return { ok: false, reason: 'Not on your team.' };
    if (id && st.partner === id) return { ok: false, reason: 'Already your partner.' };
    const left = PARTNER_COOLDOWN - (now(gs) - st.partnerSince);
    if (st.partner && left > 0) return { ok: false, reason: `You can switch partners in ${left} wk.` };
    return { ok: true };
  }
  function setPartner(gs, id) {
    const ok = canSetPartner(gs, id);
    if (!ok.ok) return ok;
    const st = state(gs);
    const old = st.partner;
    st.partner = id || null;
    st.partnerSince = now(gs);
    if (old && old !== id) adjust(gs, old, -3); // a little sting
    return { ok: true };
  }
  // Development multiplier for this week (AthleteWeek's plan hook).
  function devMod(gs) {
    if (!active(gs)) return 1;
    const m = partner(gs);
    if (!m || m.injury) return 1;
    const fx = partnerEffect(gs, m);
    return fx ? 1 + fx.dev / 100 : 1;
  }

  /* ---------------- captain ---------------- */
  function isCaptain(gs) {
    const st = state(gs);
    return !!(st && active(gs) && st.captainYear === gs.year && st.schoolId === runner(gs).schoolId);
  }
  function makeCaptain(gs) {
    const st = ensure(gs);
    if (st) st.captainYear = gs.year;
  }

  /* ---------------- chemistry ---------------- */
  // Your bond's pull on the program's team chemistry (Training's squad
  // culture adds it): up to about ±6 points.
  function chemistryNudge(gs, school, gender) {
    const a = runner(gs);
    if (!active(gs) || !school || school.id !== a.schoolId || gender !== a.gender) return 0;
    const L = AW() && AW().state(gs);
    const bond = L && L.bond != null ? L.bond : 50;
    return Utils.clamp((bond - 50) * 0.15, -6, 6) + (isCaptain(gs) ? 2 : 0);
  }
  function chemistry(gs) {
    const a = runner(gs);
    const s = a && a.schoolId ? gs.getSchool(a.schoolId) : null;
    const c = s && s.chemistry ? s.chemistry[a.gender] : null;
    return c == null ? null : Math.round(c);
  }
  // The race-day edge chemistry gives every runner (mirrors Races).
  function chemistryRaceEffect(c) { return c == null ? 0 : Math.round(-(55 - c) * 0.02 * 100) / 100; } // % faster

  /* ---------------- the week ---------------- */
  function processWeek(gs) {
    if (!active(gs)) return;
    const st = ensure(gs);
    const L = AW() && AW().state(gs);
    const base = L && L.bond != null ? L.bond : 45;
    Object.keys(st.bonds).forEach((id) => {
      const target = Utils.clamp(base + (st.fit[id] || 0) * 0.6, 0, 100);
      st.bonds[id] = Utils.clamp(Math.round((st.bonds[id] + (target - st.bonds[id]) * 0.08) * 10) / 10, 0, 100);
    });
    const m = partner(gs);
    if (m && !m.injury) {
      st.bonds[m.id] = Utils.clamp((st.bonds[m.id] || 40) + 1.2, 0, 100);
      const fx = partnerEffect(gs, m);
      const a = runner(gs);
      if (fx && fx.fatigue) a.fatigue = Utils.clamp((a.fatigue || 0) + fx.fatigue, 0, 100);
    }
  }

  /* ---------------- read model ---------------- */
  function view(gs) {
    if (!active(gs)) return null;
    const st = ensure(gs);
    const list = mates(gs).map((m) => ({ id: m.id, name: m.fullName, classYear: m.classYear, ovr: m.currentOverall, injured: !!m.injury, bond: Math.round(st.bonds[m.id] || 0), label: bondLabel(st.bonds[m.id] || 0) }))
      .sort((x, y) => y.bond - x.bond);
    const p = partner(gs);
    const c = chemistry(gs);
    return {
      mates: list, partner: p ? { id: p.id, name: p.fullName, ovr: p.currentOverall, injured: !!p.injury, effect: partnerEffect(gs, p) } : null,
      partnerCheck: canSetPartner(gs, null), captain: isCaptain(gs), chemistry: c, chemistryEffect: chemistryRaceEffect(c),
      nudge: Math.round(chemistryNudge(gs, gs.getSchool(runner(gs).schoolId), runner(gs).gender) * 10) / 10,
      effectFor: (id) => partnerEffect(gs, gs.world.athletes[id])
    };
  }

  window.XCD.engine.AthleteTeam = {
    state, ensure, active, adjust, bondLabel, partner, partnerEffect, canSetPartner, setPartner, devMod,
    isCaptain, makeCaptain, chemistryNudge, chemistry, processWeek, view
  };
})();
