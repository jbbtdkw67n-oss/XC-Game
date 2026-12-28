/*
 * Recruitment (Athlete Career, Phase 2): your senior-fall recruitment.
 *
 *   - Status: Signing Day countdown, your commitment, visits left
 *   - Divisions: add or drop the divisions that recruit you; the DI-only
 *     prompt's three answers when no Division I offer has come
 *   - Your Top 5: order it, announce it, and see each school's offer
 *   - Offers: NIL, scholarship, depth-chart spot and role, philosophy,
 *     competitiveness and distance, with Details / Visit / Commit
 *   - Interested programs that haven't offered yet
 *   - Nike Cross Nationals
 *
 * Also defines the school pitch modal (UI.openSchoolPitch), the interactive
 * official visit (UI.openOfficialVisit) and the recruitment pop-ups shown
 * after a week advances (UI.athletePopups).
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const esc = Utils.escapeHtml;
  const AR = () => window.XCD.engine.AthleteRecruiting;
  const ACD = () => window.XCD.data.ATHLETE_CAREER;

  const money = (n) => (n ? `$${Number(n).toLocaleString()}` : '—');
  const divShort = (d) => ({ DI: 'D1', DII: 'D2', DIII: 'D3' }[d] || d);

  function rerender() { UI.renderShell(); }
  function save(game) {
    if (UI.markChanged) UI.markChanged(); // the screen redraws when the pop-up closes
    try { window.XCD.engine.SaveManager.autoSave(game); } catch (e) { /* best-effort */ }
  }

  function schoolCell(school) {
    return `<span class="school-cell">${UI.kitSwatch(school, 18)}<span title="${esc(school.name)}"><strong>${esc(school.name)}</strong></span></span>`;
  }

  // The team's national rank in its own division's poll, wherever it sits.
  function rankText(game, school, gender) {
    const row = UI.pollRow(game, school.id, gender);
    return row && row.rank ? `#${row.rank} in ${divShort(school.division || 'DI')}` : 'Unranked';
  }
  function teamLine(game, school, gender) {
    const row = UI.pollRow(game, school.id, gender);
    return `${UI.ratingBadge(school.prestige)} <span class="${row && row.rank ? 'soft-chip' : 'ac-note'}" title="National rank in its division">${rankText(game, school, gender)}</span>`;
  }
  // The head coach's name, which opens their profile.
  function coachLink(game, school) {
    const c = school.coachId ? game.getCoach(school.coachId) : null;
    return c ? `<button type="button" class="ac-coach-link" data-coach-card="${esc(c.id)}" title="View ${esc(c.fullName)}'s profile">${esc(c.fullName)}</button>` : '<span class="ac-note">Coach: vacant</span>';
  }
  function openCoachCard(game, id) {
    const c = id && game.getCoach(id);
    if (c) UI.showCoachCard(c, game);
  }

  function philoLabel(list, key) {
    const p = list.find((x) => x.key === key);
    return p ? `<span data-keep-emoji>${p.icon}</span> ${p.label}` : key;
  }

  function fitBadge(score) {
    const tone = score >= 75 ? 'var(--success)' : score >= 60 ? 'var(--accent)' : score >= 45 ? 'var(--warning)' : 'var(--danger)';
    return `<b style="color:${tone};">${score}</b>`;
  }

  /* ---------------- the screen ---------------- */
  function render(container) {
    const game = UI.state.game;
    const D = window.XCD.data;
    const st = AR().state(game);
    const rec = AR().runner(game) || game.getPlayerAthlete();
    if (!st || !rec) {
      container.innerHTML = `${UI.screenTitle('Recruitment')}<div class="card note-card">Your recruitment is over.</div>`;
      return;
    }
    const live = AR().active(game);
    const SW = D.RECRUITING.SIGNING_WEEK;
    const weeksLeft = SW - game.week;
    const committed = st.committedTo && game.getSchool(st.committedTo);
    const signed = st.signed && game.getSchool(st.signed.schoolId);
    const hold = window.XCD.engine.AthleteCareer.blockingDecision(game);
    const progs = AR().programs(game);
    const liveOffers = progs.filter((x) => x.s.offer && !x.s.pulled);
    const best = liveOffers[0];
    const byDiv = AR().targets(game).map((d) => `${divShort(d)} ${progs.filter((x) => (x.school.division || 'DI') === d).length}`).join(' · ');
    const R = ACD().RECRUITING;

    const status = signed
      ? `✍️ Signed with <b>${esc(signed.name)}</b>`
      : committed ? `🤝 Committed to <b>${esc(committed.name)}</b>` : '🔓 Uncommitted';

    container.innerHTML = `
      ${UI.screenTitle('Recruitment', `Week ${game.week}, ${game.year}`)}
      ${hold ? `<div class="card ac-hold" id="ac-hold-${esc(hold.key)}"><h2>✋ ${esc(hold.title)}</h2><div>${esc(hold.body)}</div>
        ${hold.choices ? `<div class="ac-hold-choices">${hold.choices.map((c) => `<button class="btn ${c.key === 'open' ? 'primary' : ''}" data-divprompt="${c.key}"><b>${esc(c.label)}</b><span class="ac-note">${esc(c.desc)}</span></button>`).join('')}</div>` : ''}</div>` : ''}
      <div class="grid cols-4" style="margin-bottom:16px;">
        <div class="stat-tile"><div class="label">Status</div><div class="value" style="font-size:15px;">${status}</div><div class="sub">${!committed && !signed && best ? `best: ${esc(best.tier.label)}, ${esc(best.school.name)}` : st.decommits ? `${st.decommits} decommitment${st.decommits === 1 ? '' : 's'}` : 'your choice, your timing'}</div></div>
        <div class="stat-tile"><div class="label">Signing Day</div><div class="value">${signed ? 'Done' : weeksLeft > 0 ? `${weeksLeft} wk${weeksLeft === 1 ? '' : 's'}` : 'This week'}</div><div class="sub">Week ${SW}</div></div>
        <div class="stat-tile" id="ac-tile-programs"><div class="label">Programs</div><div class="value">${liveOffers.length} <span style="font-size:13px; font-weight:500;">offer${liveOffers.length === 1 ? '' : 's'}</span></div><div class="sub">${progs.length} recruiting · ${byDiv}</div></div>
        <div class="stat-tile"><div class="label">Official Visits</div><div class="value">${st.visitsUsed} / ${R.MAX_VISITS}</div><div class="sub">${st.visitWeek === game.week ? 'one this week: done' : 'one per week'}</div></div>
      </div>
      ${nxnCard(game, st)}
      ${top5Card(game, st, rec, live)}
      ${programsCard(game, st, live)}
      ${historyCard(game, st)}`;

    wire(container, game, st);
    // The board wires its own clicks (it redraws when sorted), so it mounts
    // after wire() has bound everything else.
    mountBoard(container, game, st, rec, live);
  }

  // Which divisions recruit you: tap one to add or drop it. The chips sit
  // in the board's header row.
  function divisionsChips(game, st, live) {
    const on = AR().targets(game);
    const committed = st.committedTo && game.getSchool(st.committedTo);
    const chips = ACD().DIVISIONS.map((d) => {
      const P = ACD().DIVISION_PITCH[d];
      const isOn = on.includes(d);
      const locked = isOn && (on.length === 1 || (committed && (committed.division || 'DI') === d));
      const tip = !live ? '' : locked
        ? (on.length === 1 ? 'Keep at least one division.' : `You're committed to ${committed.name}. Decommit to drop ${d}.`)
        : isOn ? `Stop hearing from ${P.label} programs` : `Open your recruitment to ${P.label}`;
      return `<button class="soft-chip ac-div-chip ${isOn ? 'on' : 'off'}" data-divtoggle="${d}" aria-pressed="${isOn}" ${!live || locked ? 'disabled' : ''} title="${esc(tip)}">${isOn ? '✓' : '+'} ${divShort(d)}</button>`;
    }).join('');
    return `<div class="chip-row ac-div-bar" aria-label="Divisions recruiting you"><span class="ac-note">🎯 Divisions</span>${chips}</div>`;
  }
  function divisionsNote(on, live) {
    return `Only ${on.map((d) => ACD().DIVISION_PITCH[d].label).join(' and ')} programs recruit you.${live ? ' Add a division and its programs start calling next week.' : ''}`;
  }

  function toggleDivision(game, d) {
    const st = AR().state(game);
    const on = AR().targets(game);
    const P = ACD().DIVISION_PITCH[d];
    if (!on.includes(d)) {
      UI.showModal(`
        <h2>🎯 Open your recruitment to ${esc(P.label)}?</h2>
        <p>${esc(P.line)}</p>
        <p class="ac-note">${esc(P.label)} programs start calling next week, with a burst of calls to make up for the weeks they missed.</p>
        <div style="display:flex; gap:10px;"><button class="btn" data-modal-close>Cancel</button>
        <button class="btn primary" id="div-add" style="flex:1;">Open ${divShort(d)}</button></div>`, (m) => {
        m.querySelector('#div-add').addEventListener('click', () => {
          const r = AR().setTargetDivisions(game, on.concat([d]));
          UI.closeModal();
          if (!r.ok) { UI.toast(r.why, 'error'); return; }
          UI.toast(`${P.label} programs can recruit you now.`, 'success');
          save(game); rerender();
        });
      });
      return;
    }
    const lose = AR().removalCost(game, d).map((sid) => game.getSchool(sid)).filter(Boolean);
    const others = Object.keys(st.schools).filter((sid) => { const sc = game.getSchool(sid); return sc && (sc.division || 'DI') === d; }).length - lose.length;
    UI.showModal(`
      <h2>🎯 Stop hearing from ${esc(P.label)}?</h2>
      ${lose.length ? `<p>You'll decline ${lose.length} offer${lose.length === 1 ? '' : 's'}:</p><ul class="ac-decline-list">${lose.map((sc) => `<li>${esc(sc.name)}</li>`).join('')}</ul>` : '<p>You have no offers in this division.</p>'}
      <p class="ac-note">${others > 0 ? `${others} more program${others === 1 ? '' : 's'} recruiting you will stop. ` : ''}Programs you turn away don't come back, even if you open the division again.</p>
      <div style="display:flex; gap:10px;"><button class="btn" data-modal-close>Keep ${divShort(d)}</button>
      <button class="btn danger" id="div-rm" style="flex:1;">${lose.length ? `Decline and drop ${divShort(d)}` : `Drop ${divShort(d)}`}</button></div>`, (m) => {
      m.querySelector('#div-rm').addEventListener('click', () => {
        const r = AR().setTargetDivisions(game, on.filter((x) => x !== d));
        UI.closeModal();
        if (!r.ok) { UI.toast(r.why, 'error'); return; }
        UI.toast(`${P.label} programs won't recruit you.${r.declined.length ? ` ${r.declined.length} offer${r.declined.length === 1 ? '' : 's'} declined.` : ''}`, 'success');
        save(game); rerender();
      });
    });
  }

  function nxnCard(game, st) {
    const n = st.nxn;
    if (!n) {
      const rec = AR().runner(game);
      if (!rec) return '';
      return `<div class="card"><div class="card-title"><h2>👟 Nike Cross Nationals</h2></div>
        <div style="color:var(--text-dim);">The only way in is Nike Cross Regionals: finish high enough there and you race NXN, whatever your star rating.</div></div>`;
    }
    if (!n.invited) return `<div class="card"><div class="card-title"><h2>👟 Nike Cross Nationals</h2></div><div style="color:var(--text-dim);">You didn't qualify this year.</div></div>`;
    if (!n.place) return `<div class="card"><div class="card-title"><h2>👟 Nike Cross Nationals</h2><span class="soft-chip">Qualified</span></div><div style="color:var(--text-dim);">You race in Nationals week (Week ${window.XCD.data.CALENDAR.NATIONAL_WEEK}).</div></div>`;
    return `<div class="card"><div class="card-title"><h2>👟 Nike Cross Nationals</h2><span class="soft-chip">${n.place === 1 ? '🏆 Champion' : n.allAmerican ? 'All-American' : 'Finisher'}</span></div>
      <div>${Utils.ordinal(n.place)} of ${n.field} in ${esc(n.time)}${n.gap ? ` (${n.gap}s behind the winner)` : ''}. <button class="btn small" id="nxn-results">Results</button></div></div>`;
  }


  function top5Card(game, st, rec, live) {
    const rows = st.top5.map((sid, i) => {
      const school = game.getSchool(sid);
      const s = st.schools[sid];
      if (!school || !s) return '';
      const fit = AR().fitFor(game, school, rec, s).score;
      const intr = AR().interestLabel(s.want);
      const tier = AR().offerTier(game, sid);
      return `<tr>
        <td class="num">${i + 1}</td>
        <td class="col-grow clickable" data-pitch="${sid}">${schoolCell(school)}${st.committedTo === sid ? ' <span class="soft-chip">🤝 Committed</span>' : ''}</td>
        <td>${divShort(school.division || 'DI')}</td>
        <td>${offerPill(tier)}${tier.nil ? ` <span class="ac-note">${money(tier.nil)} NIL</span>` : ''}</td>
        <td class="num">${fitBadge(fit)}</td>
        <td>${intr.icon} ${intr.label}</td>
        <td>${s.visit ? `<b>${s.visit.grade}</b>` : '—'}</td>
        <td class="ac-row-ctl">${live ? `
          <button class="btn small" data-t5-up="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Move up">▲</button>
          <button class="btn small" data-t5-down="${i}" ${i === st.top5.length - 1 ? 'disabled' : ''} aria-label="Move down">▼</button>
          <button class="btn small ghost" data-t5-rm="${sid}" aria-label="Remove">✕</button>` : ''}</td>
      </tr>`;
    }).join('');
    const announced = st.announced ? `Announced Week ${st.announced.week}` : 'Not announced yet';
    return `
      <div class="card">
        <div class="card-title"><h2>5️⃣ Your Top 5</h2>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <span class="soft-chip">${announced}</span>
            ${live ? `<button class="btn small" id="t5-auto" title="Fill your list with your best fits">Auto-fill by fit</button>
            <button class="btn small primary" id="t5-announce" ${AR().canAnnounce(game) ? '' : 'disabled'} title="Go public: schools on your list push harder, the rest back off. Once every 3 weeks.">📣 Announce</button>` : ''}
          </div>
        </div>
        ${rows ? `<div class="table-wrap"><table class="data">
          <thead><tr><th class="num">#</th><th class="col-grow">School</th><th>Div</th><th>Offer</th><th class="num">Your fit</th><th>Their interest</th><th>Visit</th><th></th></tr></thead>
          <tbody>${rows}</tbody></table></div>`
        : '<div style="color:var(--text-dim);">Add schools from the programs recruiting you below. Schools on your list recruit you harder and offer sooner; from Week 8, schools left off it start to move on.</div>'}
      </div>`;
  }

  /* ---------------- the board: every program recruiting you ---------------- */
  const DIV_ORDER = { DI: 0, DII: 1, DIII: 2 };

  // The offer as a colored pill (tone from AthleteRecruiting.offerTier).
  function offerPill(t, big) {
    if (t.key === 'pulled') return `<span class="offer-pill t-bad${big ? ' big' : ''}"><s>${esc(t.prev)}</s></span>`;
    return `<span class="offer-pill t-${t.tone}${big ? ' big' : ''}">${esc(t.label)}</span>`;
  }
  // What the offer means for the school bill (Phase 5 adds the bill itself).
  function billLine(game, school, t) {
    const D = window.XCD.data;
    if (!D.semesterBill || !['full', 'pct', 'pwo', 'roster'].includes(t.key)) return '';
    const aid = t.key === 'full' ? 100 : t.key === 'pct' ? parseInt(t.label, 10) : t.key === 'roster' ? (parseInt(t.short.replace(/\D/g, ''), 10) || 0) : 0;
    if (aid >= 100) return '<div class="ac-note">School paid in full</div>';
    const pay = Math.round(D.semesterBill(school) * (1 - aid / 100));
    return `<div class="ac-note">You pay ${money(pay)} / semester</div>`;
  }
  // On the board a roster spot's academic aid sits on its own line, so the
  // pill stays short.
  function boardPill(t) {
    if (t.key !== 'roster' || t.label === 'Roster spot') return offerPill(t);
    return `${offerPill(Object.assign({}, t, { label: 'Roster spot' }))}<div class="ac-note">+ ${esc(t.label.split('· ')[1])}</div>`;
  }
  // A coach who holds a grudge from your recruitment (js/engine/athletedrama.js).
  function grudgeNote(game, sid) {
    const Drama = window.XCD.engine.AthleteDrama;
    const g = Drama ? Drama.grudgeFor(game, sid) : null;
    return g ? `<div class="ac-note ac-grudge">😠 ${esc(g.coach || 'The coach')} holds a grudge</div>` : '';
  }
  function offerCell(game, x) {
    const t = x.tier;
    if (t.key === 'pulled') return `${offerPill(t)}<div class="ac-note">Pulled Wk ${t.week}: ${esc(t.reason)}</div>${grudgeNote(game, x.school.id)}`;
    const ch = t.change ? `<div class="offer-change ${t.change.up ? 'up' : 'down'}">${t.change.up ? '↑' : '↓'} from ${esc(t.change.from.replace(' scholarship', ''))} (Wk ${t.change.week})</div>` : '';
    return `${boardPill(t)}${t.nil ? `<div class="ac-note"><b>${money(t.nil)}</b> NIL / yr</div>` : ''}${billLine(game, x.school, t)}${ch}`;
  }
  function schoolTags(st, x) {
    const n = st.top5.indexOf(x.sid);
    return `${st.committedTo === x.sid ? ' <span class="soft-chip">🤝 Committed</span>' : ''}${n >= 0 ? ` <span class="soft-chip" title="On your Top 5">#${n + 1}</span>` : ''}${rxTag(x.s)}`;
  }
  function boardActions(game, st, x, live) {
    if (!live || x.s.pulled) return '';
    const canV = AR().canVisit(game, x.sid);
    return `${st.top5.includes(x.sid) ? '' : `<button class="btn small" data-t5-add="${x.sid}" title="Add to your Top 5" ${st.top5.length >= ACD().RECRUITING.TOP5_SIZE ? 'disabled' : ''}>+<span class="ac-btn-word"> Top</span> 5</button>`}
      ${canV.ok ? `<button class="btn small" data-visit="${x.sid}" title="Take an official visit">🛫<span class="ac-btn-word"> Visit</span></button>` : ''}
      ${AR().canAsk(game, x.sid).ok ? `<button class="btn small" data-ask="${x.sid}" title="Ask them for more">💬<span class="ac-btn-word"> Ask</span></button>` : ''}
      ${x.s.offer && st.committedTo !== x.sid ? `<button class="btn small primary" data-commit="${x.sid}">Commit</button>` : ''}`;
  }
  // The Compare tick box (2-3 schools side by side).
  function cmpBox(x) {
    const on = (UI.state.athRecruitView.compare || []).includes(x.sid);
    return `<label class="ac-cmp" title="Compare"><input type="checkbox" data-cmp="${x.sid}" ${on ? 'checked' : ''} aria-label="Compare ${esc(x.school.name)}"></label>`;
  }

  function programsCard(game, st, live) {
    const view = UI.state.athRecruitView || (UI.state.athRecruitView = { filter: 'all', sort: 'offer', dir: 'desc' });
    const all = AR().programs(game);
    const on = AR().targets(game);
    const count = (f) => all.filter(f).length;
    const chips = [['all', `All (${all.length})`], ['offers', `Offers (${count((x) => x.s.offer && !x.s.pulled)})`]]
      .concat(on.map((d) => [d, `${divShort(d)} (${count((x) => (x.school.division || 'DI') === d)})`]));
    if (!chips.some(([k]) => k === view.filter)) view.filter = 'all';
    return `<div class="card ac-board">
      <div class="card-title"><h2>🎓 Programs Recruiting You</h2>${divisionsChips(game, st, live)}</div>
      <div class="ac-note">Every school recruiting you. Click a school for the full pitch.${on.length < 3 ? ` ${divisionsNote(on, live)}` : ''}</div>
      <div class="chip-row ac-board-filters" role="tablist">${chips.map(([k, l]) => `<button class="soft-chip ac-filter ${view.filter === k ? 'on' : ''}" data-board-filter="${k}" aria-pressed="${view.filter === k}">${esc(l)}</button>`).join('')}</div>
      <div class="ac-compare-bar"><button class="btn small" id="ac-compare" ${(view.compare || []).length >= 2 ? '' : 'disabled'}>⚖️ Compare${(view.compare || []).length ? ` (${view.compare.length})` : ''}</button><span class="ac-note">Tick 2 or 3 schools to see them side by side.</span></div>
      <div id="ac-programs"></div>
      ${divisionsHelp()}
    </div>`;
  }

  // How the divisions differ, in four short lines each.
  function divisionsHelp() {
    const R = ACD().RECRUITING;
    const rows = {
      DI: ['Scholarships: partial to full rides, split across the roster.', 'NIL: yes, for 5★ and famous runners.', 'Walk-ons: preferred walk-on spots, no aid.', 'Academic aid: not part of the offer.'],
      DII: ['Scholarships: partial, sometimes a full ride for a top-2 runner.', 'NIL: no.', 'Walk-ons: yes, a deep runner may walk on.', 'Academic aid: not part of the offer.'],
      DIII: ['Scholarships: none. Athletic aid isn\'t allowed.', 'NIL: no.', 'Walk-ons: every spot is a roster spot.', `Academic aid: up to ${R.DIII_AID_MAX}%, set by your grades and re-checked when senior-fall grades post.`]
    };
    return `<details class="ac-div-help" id="ac-div-help"><summary>How divisions differ</summary>
      <div class="grid cols-3">${ACD().DIVISIONS.map((d) => { const P = ACD().DIVISION_PITCH[d]; return `<div class="wizard-summary-box"><div class="wizard-summary-title">${P.icon} ${esc(P.label)}</div><div class="ac-note">${esc(P.line)}</div>${rows[d].map((l) => `<div>• ${esc(l)}</div>`).join('')}</div>`; }).join('')}</div>
    </details>`;
  }

  /* ---------------- Ask for more ---------------- */
  function confirmAsk(game, sid) {
    const can = AR().canAsk(game, sid);
    if (!can.ok) { UI.toast(can.why, 'error'); return; }
    const school = game.getSchool(sid);
    const odds = AR().askOdds(game, sid);
    const t = AR().offerTier(game, sid);
    const chance = odds.raise >= 0.6 ? 'Good odds' : odds.raise >= 0.4 ? 'A fair shot' : odds.raise >= 0.25 ? 'A long shot' : 'Unlikely';
    const lev = odds.leverage;
    UI.showModal(`
      <h2>💬 Ask ${esc(school.name)} for more?</h2>
      <div class="ac-offer-box"><div>Their offer: ${offerPill(t, true)}${t.nil ? ` · ${money(t.nil)} NIL a year` : ''}</div></div>
      ${lev ? `<p id="ask-leverage">You'll mention your <b>${esc(lev.tier.label)}</b> offer from <b>${esc(lev.school.name)}</b>.</p>` : '<p class="ac-note">You have no better offer from a school in their league to point to.</p>'}
      <p><b>${chance}.</b> <span class="ac-note">${[odds.factors.spot <= 3 ? 'They need you.' : '', odds.visit ? 'Your visit went well.' : '', odds.top5 ? 'They\'re on your Top 5.' : ''].filter(Boolean).join(' ')}</span></p>
      <p class="ac-note">You can ask each school once this fall. Some staffs don't like being shopped: their interest can cool, and a school that's lukewarm on you may pull the offer.</p>
      <div style="display:flex; gap:10px;"><button class="btn" data-modal-close>Cancel</button>
      <button class="btn primary" id="ask-go" style="flex:1;">💬 Ask for more</button></div>`, (m) => {
      m.querySelector('#ask-go').addEventListener('click', () => {
        const r = AR().askForMore(game, sid);
        UI.closeModal();
        if (!r.ok) { UI.toast(r.why, 'error'); return; }
        save(game); rerender();
        AR().state(game).lastReactions.seen = true;
        const head = { raise: ['📈', 'They found more'], hold: ['🤝', 'They held firm'], annoyed: ['😒', 'They didn\'t love it'], pull: ['🚫', 'They pulled the offer'] }[r.result] || ['💬', 'Their answer'];
        reactionsModal(game, { icon: head[0], text: head[1] }, [r.row]);
      });
    });
  }

  /* ---------------- Compare ---------------- */
  function openCompare(game, sids) {
    const D = window.XCD.data;
    const rec = AR().runner(game) || game.getPlayerAthlete();
    const st = AR().state(game);
    const cols = sids.map((sid) => {
      const p = AR().pitch(game, sid);
      const t = AR().offerTier(game, sid);
      return { sid, p, t, school: p.school, s: st.schools[sid], row: UI.pollRow(game, sid, rec.gender) };
    });
    // Each row: a label, a cell per school, and a score to find the best
    // (higher wins; null = no highlight).
    const rows = [
      ['Offer', (c) => boardPill(c.t), (c) => c.t.rank],
      ['NIL', (c) => (c.t.nil ? money(c.t.nil) + ' / yr' : '—'), (c) => c.t.nil || null],
      ['Depth chart', (c) => `#${c.p.spot} · ${esc(c.p.role.label)}`, (c) => -c.p.spot],
      // Philosophy labels are stored as HTML (the pitch prints them as is).
      ['Training', (c) => (c.p.tp ? `<span data-keep-emoji>${c.p.tp.icon}</span> ${c.p.tp.label}` : '—'), null],
      ['Racing', (c) => (c.p.rp ? `<span data-keep-emoji>${c.p.rp.icon}</span> ${c.p.rp.label}` : '—'), null],
      ['Team', (c) => `${UI.ratingBadge(c.school.prestige)}${c.row && c.row.rank ? ` <span class="ac-note">#${c.row.rank} in ${divShort(c.school.division || 'DI')}</span>` : ' <span class="ac-note">Unranked</span>'}`, (c) => c.school.prestige],
      ['From home', (c) => `${c.p.distance.toLocaleString()} mi`, null],
      ['Visit', (c) => (c.s && c.s.visit ? `<b>${esc(c.s.visit.grade)}</b>` : '—'), (c) => (c.s && c.s.visit ? c.s.visit.feel : null)],
      ['Your fit', (c) => fitBadge(c.p.fit.score), (c) => c.p.fit.score]
    ];
    if (D.semesterBill) rows.splice(2, 0, ['School bill', (c) => billLine(game, c.school, c.t).replace(/<[^>]+>/g, '') || '—', null]);
    const prefs = (game.athleteCareer.spec || {}).prefs || {};
    ACD().RECRUITING_PREFS.slice().sort((a, b) => (prefs[b.key] ?? b.def) - (prefs[a.key] ?? a.def)).forEach((pr) => {
      if (!cols.some((c) => c.p.fit.parts[pr.key])) return;
      rows.push([`${pr.icon} ${pr.label}`, (c) => { const part = c.p.fit.parts[pr.key]; return !part ? '—' : part.hidden ? '<span title="Visit to find out">?</span>' : String(part.v); },
        (c) => { const part = c.p.fit.parts[pr.key]; return part && !part.hidden ? part.v : null; }, true]);
    });
    const body = rows.map(([label, cell, score, sub]) => {
      const vals = score ? cols.map((c) => score(c)) : [];
      const known = vals.filter((v) => v != null);
      const best = known.length >= 2 && new Set(known).size > 1 ? Math.max(...known) : null;
      return `<tr class="${sub ? 'ac-cmp-sub' : ''}"><th>${esc(label)}</th>${cols.map((c, i) => `<td class="${best != null && vals[i] === best ? 'ac-best' : ''}">${cell(c)}</td>`).join('')}</tr>`;
    }).join('');
    UI.showModal(`
      <button class="btn small modal-close" data-modal-close>✕ Close</button>
      <h2>⚖️ Compare</h2>
      <div class="table-wrap"><table class="data ac-compare" id="ac-compare-table">
        <thead><tr><th></th>${cols.map((c) => `<th>${schoolCell(c.school)}<div class="ac-note">${divShort(c.school.division || 'DI')}</div></th>`).join('')}</tr></thead>
        <tbody>${body}</tbody></table></div>
      <p class="ac-note">Green marks the best in each row. Fit lines show "?" until you visit.</p>`, (m) => m.classList.add('ac-compare-modal'));
  }

  function boardRows(game, view) {
    const all = AR().programs(game).map((x) => Object.assign(x, { id: x.sid }));
    return all.filter((x) => view.filter === 'all' ? true : view.filter === 'offers' ? (x.s.offer && !x.s.pulled) : (x.school.division || 'DI') === view.filter);
  }

  function mountBoard(container, game, st, rec, live) {
    const host = container.querySelector('#ac-programs');
    if (!host) return;
    const D = window.XCD.data;
    const view = UI.state.athRecruitView;
    const on = AR().targets(game);
    const empty = `No programs yet. Programs reach out first, then offer. Strong races, a Top 5 and official visits speed it up.${on.length < 3 ? ` Only ${on.map(divShort).join(' and ')} ${on.length === 1 ? 'is' : 'are'} open. Open more divisions to hear from more programs.` : ''}`;
    const cols = [
      { key: 'school', label: 'School', grow: true, sortValue: (x) => x.school.name, render: (x) => `<span class="ac-school-line">${cmpBox(x)}${schoolCell(x.school)}</span>${schoolTags(st, x)}` },
      { key: 'div', label: 'Div', sortValue: (x) => DIV_ORDER[x.school.division || 'DI'], render: (x) => divShort(x.school.division || 'DI') },
      { key: 'offer', label: 'Offer', numeric: true, align: 'left', sortValue: (x) => x.tier.rank * 1000 + x.fit, render: (x) => `<div class="ac-offer-cell">${offerCell(game, x)}</div>` },
      { key: 'interest', label: 'Interest', numeric: true, align: 'left', sortValue: (x) => x.s.want, render: (x) => { const i = AR().interestLabel(x.s.want); return `${i.icon} ${i.label}`; } },
      { key: 'spot', label: 'Depth', numeric: true, align: 'left', sortValue: (x) => -AR().projectedSpot(game, x.school, rec), render: (x) => { const sp = AR().projectedSpot(game, x.school, rec); const r = ACD().depthRole(sp); return `<span title="${esc(r.desc)}"><b>#${sp}</b><div class="ac-note">${esc(r.label)}</div></span>`; } },
      { key: 'philo', label: 'Coach', sortValue: (x) => { const c = game.getCoach(x.school.coachId); return c ? c.fullName : ''; }, render: (x) => { const c = game.getCoach(x.school.coachId); return `<div class="ac-philo">${coachLink(game, x.school)}<div>${philoLabel(D.TRAINING_PHILOSOPHIES, (c && c.trainingPhilosophy) || 'balanced')}</div><div class="ac-note">${philoLabel(D.RACE_PHILOSOPHIES, (c && c.racePhilosophy) || 'even')}</div></div>`; } },
      { key: 'team', label: 'Team', numeric: true, align: 'left', sortValue: (x) => x.school.prestige, render: (x) => teamLine(game, x.school, rec.gender) },
      { key: 'dist', label: 'Miles', numeric: true, sortValue: (x) => -(x.s.offer ? x.s.offer.distance : AR().pitch(game, x.sid).distance), render: (x) => `${(x.s.offer ? x.s.offer.distance : AR().pitch(game, x.sid).distance).toLocaleString()} mi` },
      { key: 'fit', label: 'Fit', numeric: true, sortValue: (x) => x.fit, render: (x) => fitBadge(x.fit) },
      { key: 'act', label: '', sortValue: () => 0, render: (x) => `<span class="ac-row-ctl">${boardActions(game, st, x, live)}</span>` }
    ];
    const card = (x) => {
      const i = AR().interestLabel(x.s.want);
      const sp = AR().projectedSpot(game, x.school, rec);
      return `<div class="ac-bcard-head">${cmpBox(x)}${schoolCell(x.school)} <span class="ac-note">${divShort(x.school.division || 'DI')}</span>${schoolTags(st, x)}</div>
        <div class="ac-bcard-offer">${offerCell(game, x)}</div>
        <div class="ac-note">${i.icon} ${i.label} · #${sp} · fit ${fitBadge(x.fit)} · ${rankText(game, x.school, rec.gender)}</div>
        <div class="ac-note">${coachLink(game, x.school)}</div>
        <div class="ac-row-ctl">${boardActions(game, st, x, live)}</div>`;
    };
    const table = UI.renderSortableTable(host, {
      columns: cols, rows: boardRows(game, view), defaultSort: view.sort, defaultDir: view.dir,
      mobileCard: card, cardsOnDesktop: false, emptyMessage: empty,
      pinBottom: (x) => x.tier.key === 'pulled', rowClass: (x) => (x.tier.key === 'pulled' ? 'ac-pulled' : ''),
      onSort: (k, d) => { view.sort = k; view.dir = d; }
    });
    // One listener on the board's host survives every redraw (sorting).
    host.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (btn) {
        if (btn.dataset.coachCard) openCoachCard(game, btn.dataset.coachCard);
        else if (btn.dataset.t5Add) { AR().setTop5(game, AR().state(game).top5.concat([btn.dataset.t5Add])); save(game); rerender(); }
        else if (btn.dataset.visit) UI.openOfficialVisit(game, btn.dataset.visit);
        else if (btn.dataset.commit) confirmCommit(game, btn.dataset.commit);
        else if (btn.dataset.ask) confirmAsk(game, btn.dataset.ask);
        return;
      }
      const box = e.target.closest('[data-cmp]');
      if (box) {
        const list = (view.compare || []).filter((x) => x !== box.dataset.cmp);
        if (box.checked) {
          if (list.length >= 3) { box.checked = false; UI.toast('Compare up to 3 schools.', 'error'); return; }
          list.push(box.dataset.cmp);
        }
        view.compare = list;
        const b = container.querySelector('#ac-compare');
        b.disabled = list.length < 2;
        b.textContent = `⚖️ Compare${list.length ? ` (${list.length})` : ''}`;
        return;
      }
      if (e.target.closest('input, select, a, th, label')) return;
      const row = e.target.closest('[data-row-id]');
      if (row) UI.openSchoolPitch(game, row.dataset.rowId);
    });
    // Ticked schools that left the board (declined, dropped) fall off.
    view.compare = (view.compare || []).filter((sid) => AR().state(game).schools[sid]);
    const cmp = container.querySelector('#ac-compare');
    if (cmp) cmp.addEventListener('click', () => { if ((view.compare || []).length >= 2) openCompare(game, view.compare); });
    container.querySelectorAll('[data-board-filter]').forEach((b) => b.addEventListener('click', () => {
      view.filter = b.dataset.boardFilter;
      container.querySelectorAll('[data-board-filter]').forEach((x) => { const onNow = x === b; x.classList.toggle('on', onNow); x.setAttribute('aria-pressed', String(onNow)); });
      table.setRows(boardRows(game, view));
    }));
  }

  function historyCard(game, st) {
    const items = st.history.slice(-12).reverse();
    if (!items.length) return '';
    const label = (h) => {
      const school = h.sid && game.getSchool(h.sid);
      const name = school ? esc(school.name) : '';
      return {
        offer: `🎓 Offer from ${name}`, pulled: `🚫 ${name} pulled its offer`, visit: `🛫 Official visit to ${name} (${h.grade || ''})`,
        commit: `🤝 Committed to ${name}`, decommit: `💔 Decommitted from ${name}`, top5: '📣 Announced your top 5', top10: '📣 Announced your top list',
        declined: `🙅 Declined ${name}'s offer`,
        preRead: `📨 ${name}: admissions pre-read, you're likely in`,
        ask: `💬 Asked ${name} for more: ${{ raise: 'they raised it', hold: 'they held firm', annoyed: 'they were annoyed', pull: 'they pulled the offer' }[h.result] || 'answered'}`,
        match: `📈 ${name} matched your offer from ${(h.rival && game.getSchool(h.rival) || {}).name ? esc(game.getSchool(h.rival).name) : 'a rival'}`,
        divisions: `🎯 ${[...(h.added || []).map((d) => `Opened ${divShort(d)}`), ...(h.removed || []).map((d) => `Dropped ${divShort(d)}`)].join(', ')}`
      }[h.type] || h.type;
    };
    return `<div class="card"><div class="card-title"><h2>🗓️ Recruiting Timeline</h2></div>
      ${items.map((h) => `<div class="attr-row"><span class="attr-name">Week ${h.week}</span><span>${label(h)}</span></div>`).join('')}</div>`;
  }

  function wire(container, game, st) {
    const q = (sel) => container.querySelectorAll(sel);
    const move = (i, d) => {
      const list = st.top5.slice();
      const j = i + d;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      AR().setTop5(game, list);
      save(game); rerender();
    };
    q('[data-t5-up]').forEach((b) => b.addEventListener('click', () => move(Number(b.dataset.t5Up), -1)));
    q('[data-t5-down]').forEach((b) => b.addEventListener('click', () => move(Number(b.dataset.t5Down), 1)));
    q('[data-t5-rm]').forEach((b) => b.addEventListener('click', () => {
      AR().setTop5(game, st.top5.filter((x) => x !== b.dataset.t5Rm)); save(game); rerender();
    }));
    q('[data-t5-add]').forEach((b) => b.addEventListener('click', () => {
      AR().setTop5(game, st.top5.concat([b.dataset.t5Add])); save(game); rerender();
    }));
    const auto = container.querySelector('#t5-auto');
    if (auto) auto.addEventListener('click', () => {
      const rec = AR().runner(game);
      const ids = Object.keys(st.schools).filter((sid) => !st.schools[sid].pulled && game.getSchool(sid))
        .map((sid) => ({ sid, f: AR().fitFor(game, game.getSchool(sid), rec, st.schools[sid]).score + (st.schools[sid].offer ? 8 : 0) }))
        .sort((a, b) => b.f - a.f).map((x) => x.sid);
      const keep = st.committedTo ? [st.committedTo] : [];
      AR().setTop5(game, keep.concat(ids.filter((x) => !keep.includes(x))));
      save(game); rerender();
    });
    const ann = container.querySelector('#t5-announce');
    if (ann) ann.addEventListener('click', () => {
      if (AR().announceTop5(game)) {
        save(game); rerender();
        const lr = AR().state(game).lastReactions;
        if (lr && lr.list.length) { lr.seen = true; reactionsModal(game, { icon: '📣', text: 'Your Top 5 is public' }, lr.list); }
        else UI.toast('Your top 5 is public.', 'success');
      }
    });
    q('[data-pitch]').forEach((el) => el.addEventListener('click', () => UI.openSchoolPitch(game, el.dataset.pitch)));
    q('[data-visit]').forEach((b) => b.addEventListener('click', () => UI.openOfficialVisit(game, b.dataset.visit)));
    q('[data-commit]').forEach((b) => b.addEventListener('click', () => confirmCommit(game, b.dataset.commit)));
    const nx = container.querySelector('#nxn-results');
    if (nx) nx.addEventListener('click', () => showNxn(game, AR().state(game).nxn));
    q('[data-divtoggle]').forEach((b) => b.addEventListener('click', () => toggleDivision(game, b.dataset.divtoggle)));
    q('[data-divprompt]').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.divprompt;
      const r = AR().answerDivisionPrompt(game, a);
      if (!r.ok) return;
      UI.toast(a === 'open' ? 'DII and DIII programs start calling next week.'
        : a === 'walkon' ? `${r.offers} Division I walk-on offer${r.offers === 1 ? '' : 's'} on the board.`
          : 'You\'ll hold out for Division I. A walk-on spot will be there by Signing Day.', 'success', 4200);
      save(game); rerender();
    }));
  }

  /* ---------------- recruiting battles ---------------- */
  const RX_TONE = { annoyed: 'warn', raise: 'good', offer: 'good', push: 'good', fight: 'good', pursue: 'good', steady: '', hold: '', wait: 'warn', reduce: 'warn', pull: 'bad', withdraw: 'bad' };
  const RX_LABEL = { annoyed: 'Annoyed', raise: 'Raised offer', offer: 'New offer', push: 'Pushing hard', steady: 'Steady', fight: 'Fighting back', wait: 'Waiting', reduce: 'Cut offer', pull: 'Pulled out', withdraw: 'Withdrew', hold: 'Holding offer', pursue: 'Still recruiting' };
  function reactionsModal(game, title, list) {
    if (!list || !list.length) return;
    const icon = AR().RX_ICON || {};
    UI.showModal(`
      <div class="ac-popup-hero">${title.icon}</div>
      <h2 style="text-align:center;">${esc(title.text)}</h2>
      <p class="ac-note" style="text-align:center;">Each program weighed its prestige, how badly it needs you, the relationship you've built and what it can spend.</p>
      <div class="rx-list">${list.map((r) => `<div class="rx-row t-${RX_TONE[r.type] || ''}"><span class="rx-ico">${icon[r.type] || '•'}</span><span>${esc(r.text)}</span></div>`).join('')}</div>
      <button class="btn primary" data-modal-close style="width:100%; margin-top:12px;">Continue</button>`);
  }
  UI.athleteReactionsModal = reactionsModal;
  const RX_CTX = { commit: 'reacted to your commitment', top5: 'reacted to your Top 5', ask: 'answered when you asked for more', match: 'matched a rival\'s offer' };
  function rxTag(s) {
    const r = s && s.reaction;
    if (!r) return '';
    return ` <span class="rx-tag t-${RX_TONE[r.type] || ''}" title="Week ${r.week}: ${esc(RX_CTX[r.ctx] || 'reacted to your Top 5')}">${esc(RX_LABEL[r.type] || r.type)}</span>`;
  }

  /* ---------------- commit / decommit ---------------- */
  function confirmCommit(game, sid) {
    const st = AR().state(game);
    const school = game.getSchool(sid);
    const o = st.schools[sid] && st.schools[sid].offer;
    if (!school || !o) return;
    const flipping = st.committedTo && game.getSchool(st.committedTo);
    UI.showModal(`
      <h2>🤝 Commit to ${esc(school.name)}?</h2>
      <div class="ac-offer-box">
        <div>${offerPill(AR().offerTier(game, sid), true)}${o.nil ? ` · ${money(o.nil)} NIL a year` : ''}</div>
        <div>Projected #${o.spot} · ${esc(ACD().depthRole(o.spot).label)} · ${o.distance.toLocaleString()} miles from home</div>
      </div>
      <p class="ac-note" style="margin:10px 0;">${flipping
        ? `You'll decommit from ${esc(flipping.name)} first. Programs remember decommitments: a second one usually costs that offer, and NIL numbers drop.`
        : 'A verbal commitment holds until Signing Day. Other programs mostly back off; some will keep calling. You can still decommit, but programs remember.'}</p>
      <div style="display:flex; gap:10px;">
        <button class="btn" data-modal-close>Not yet</button>
        <button class="btn primary" id="do-commit" style="flex:1;">Commit to ${esc(school.name)}</button>
      </div>`, (m) => {
      m.querySelector('#do-commit').addEventListener('click', () => {
        const r = AR().commit(game, sid);
        UI.closeModal();
        if (r.ok) UI.toast(`You're committed to ${school.name}!`, 'success', 3000);
        else UI.toast(r.why, 'error');
        save(game); rerender();
        if (r.ok && r.reactions && r.reactions.length) {
          AR().state(game).lastReactions.seen = true;
          setTimeout(() => reactionsModal(game, { icon: '🤝', text: `You're committed to ${school.name}` }, r.reactions), 250);
        }
      });
    });
  }

  function confirmDecommit(game) {
    const st = AR().state(game);
    const school = game.getSchool(st.committedTo);
    if (!school) return;
    UI.showModal(`
      <h2>💔 Decommit from ${esc(school.name)}?</h2>
      <p style="margin:10px 0; line-height:1.5;">Your recruitment reopens and other programs come back hard. ${esc(school.name)} won't take it well.
      ${st.decommits >= 1 ? '<b>This is your second decommitment: they will almost certainly pull the offer, and NIL offers from everyone drop.</b>' : 'If they cool off enough, they may pull the offer.'}</p>
      <div style="display:flex; gap:10px;">
        <button class="btn" data-modal-close>Stay committed</button>
        <button class="btn" id="do-decommit" style="flex:1; border-color:var(--danger); color:var(--danger);">Decommit</button>
      </div>`, (m) => {
      m.querySelector('#do-decommit').addEventListener('click', () => {
        AR().decommit(game);
        UI.closeModal();
        UI.toast(`You decommitted from ${school.name}.`, 'warning');
        save(game); rerender();
      });
    });
  }

  /* ---------------- the school pitch ---------------- */
  // The pitch's Offer block: the pill, NIL, what DIII aid is, the offer's
  // history and what could move it.
  function offerBlock(game, sid, p) {
    const D = window.XCD.data;
    const { school, s } = p;
    const t = AR().offerTier(game, sid);
    const o = s && s.offer;
    const div = school.division || 'DI';
    const f = s ? AR().rxFactors(game, sid) : null;
    const hint = (() => {
      if (!f || !AR().active(game) || t.key === 'pulled' || t.key === 'full') return '';
      const why = [];
      if (f.spot <= 3) why.push(`They need you (#${f.spot} on their depth chart)`);
      else if (f.spot <= 7) why.push(`You'd be in their top 7 (#${f.spot})`);
      else why.push(`You'd start deep on their depth chart (#${f.spot})`);
      if (div !== 'DIII') why.push(f.money >= 0.5 ? 'have money to spend' : 'run a tight budget');
      const moves = [];
      if (!s.visit) moves.push('an official visit');
      if (!AR().state(game).top5.includes(sid)) moves.push('a Top 5 spot');
      if (div === 'DIII') moves.push('better grades');
      return `${why.join(' and ')}.${moves.length ? ` ${moves.join(' or ').replace(/^./, (c) => c.toUpperCase())} could ${o ? 'move this up' : 'bring an offer'}.` : ''}`;
    })();
    const history = (s && s.offerHistory) || [];
    const nilLine = o && !s.pulled ? (o.nil ? ` · <b>${money(o.nil)}</b> NIL a year` : D.divisionFor(school).nil ? ' · no NIL' : ' · no NIL at this level') : '';
    return `<div class="ac-offer-box ${t.key === 'pulled' ? 'ac-pulled' : ''}" id="pitch-offer">
      <div class="wizard-summary-title">Offer</div>
      <div>${offerPill(t, true)}${nilLine}${o && o.nilRaised ? ' <span class="soft-chip">raised on your visit</span>' : ''}</div>
      ${t.key === 'pulled' ? `<div class="ac-note">Pulled Week ${t.week}: ${esc(t.reason)}</div>${grudgeNote(game, sid)}` : ''}
      ${!o ? `<div>${s && s.planOffer ? 'The staff is close to offering.' : 'They\'re recruiting you but haven\'t offered.'}</div>` : `<div>${esc(p.role.desc)}</div>`}
      ${o && div === 'DIII' ? '<div class="ac-note">DIII schools can\'t give athletic scholarships; this is merit aid your coach pushed for. It follows your grades.</div>' : ''}
      ${history.length > 1 ? `<div class="ac-offer-history">${history.map((h) => `<div class="ac-note">Wk ${h.week}: ${esc(h.label)}${h.nil ? ` · ${money(h.nil)} NIL` : ''}</div>`).join('')}</div>` : o ? `<div class="ac-note">Offered Week ${o.week}</div>` : ''}
      ${hint ? `<div class="ac-note ac-offer-hint">💡 ${esc(hint)}</div>` : ''}
    </div>`;
  }

  UI.openSchoolPitch = function (game, sid) {
    const D = window.XCD.data;
    const p = AR().pitch(game, sid);
    if (!p) return;
    const st = AR().state(game);
    const rec = AR().runner(game) || game.getPlayerAthlete();
    const { school, coach, s } = p;
    const live = AR().active(game);
    const o = s && s.offer;
    const prefs = (game.athleteCareer.spec || {}).prefs || {};
    const prefRows = ACD().RECRUITING_PREFS.slice()
      .sort((a, b) => (prefs[b.key] ?? b.def) - (prefs[a.key] ?? a.def))
      .map((pr) => {
        const part = p.fit.parts[pr.key];
        if (!part) return '';
        return `<div class="ac-rating">
          <div class="ac-rating-head"><span>${pr.icon} ${esc(pr.label)} <span class="ac-note">· you care ${prefs[pr.key] ?? pr.def}</span></span>
          <b>${part.hidden ? '<span title="Visit to find out">?</span>' : part.v}</b></div>
          ${part.hidden ? '<div class="ac-note">Visit to find out (' + (pr.key === 'development' ? 'meet the coach' : 'run with the team or spend a night out') + ').</div>' : UI.meter(part.v)}
        </div>`;
      }).join('');
    // The depth chart with you slotted in.
    const depth = p.roster.slice();
    const youAt = Math.min(depth.length, p.spot - 1);
    const depthRows = depth.map((a) => `<div class="attr-row"><span class="attr-name">${esc(a.name)} <span class="ac-note">${esc(a.cls)}</span></span><span>${a.ovr}</span></div>`);
    depthRows.splice(youAt, 0, `<div class="attr-row ac-you"><span class="attr-name"><b>You (projected)</b></span><span><b>${p.projOverall}</b></span></div>`);
    const canV = AR().canVisit(game, sid);
    const cc = AR().canCommit(game, sid);
    const v = s && s.visit;

    UI.showModal(`
      <button class="btn small modal-close" data-modal-close>✕ Close</button>
      <div class="ac-pitch-head">
        ${UI.kitSwatch(school, 36)}
        <div>
          <h2 style="margin:0;">${esc(school.name)}</h2>
          <div class="ac-note">${esc(D.divisionFor(school).label)} · ${esc(school.conference)} · ${esc(school.city || '')}${school.city ? ', ' : ''}${esc(school.state)} · ${p.distance.toLocaleString()} miles from home</div>
        </div>
      </div>
      <div class="grid cols-4" style="margin:12px 0;">
        <div class="stat-tile"><div class="label">Prestige</div><div class="value">${school.prestige}</div><div class="sub">${p.rank ? `#${p.rank} of ${p.divisionSize} in ${divShort(school.division || 'DI')}` : 'Unranked'}</div></div>
        <div class="stat-tile"><div class="label">Your spot</div><div class="value">#${p.spot}</div><div class="sub">${esc(p.role.label)}</div></div>
        <div class="stat-tile"><div class="label">Your fit</div><div class="value">${fitBadge(p.fit.score)}</div><div class="sub">by your priorities</div></div>
        <div class="stat-tile"><div class="label">Their interest</div><div class="value" style="font-size:15px;">${p.interest ? `${p.interest.icon} ${p.interest.label}` : '—'}</div><div class="sub">${s && s.visit ? `visit grade ${s.visit.grade}` : 'no visit yet'}</div></div>
      </div>
      ${offerBlock(game, sid, p)}
      ${s && p.why.length ? `<div class="wizard-summary-box" style="margin-top:10px;"><div class="wizard-summary-title">Why they want you</div>${p.why.map((w) => `<div>• ${esc(w)}</div>`).join('')}</div>` : ''}
      <div class="grid cols-2" style="margin-top:10px;">
        <div class="wizard-summary-box">
          <div class="wizard-summary-title">The coach</div>
          <div>${coach ? `<b>${coachLink(game, school)}</b> · ${coach.yearsAtSchool || 0} yr${coach.yearsAtSchool === 1 ? '' : 's'} here` : '<b>Vacant</b>'}</div>
          ${p.tp ? `<div style="margin-top:4px;"><span data-keep-emoji>${p.tp.icon}</span> <b>${p.tp.label}</b> <span class="ac-note">${esc(p.tp.short || '')}</span></div>` : ''}
          ${p.rp ? `<div style="margin-top:4px;"><span data-keep-emoji>${p.rp.icon}</span> <b>${p.rp.label}</b> <span class="ac-note">${p.rp.desc || ''}</span></div>` : ''}
        </div>
        <div class="wizard-summary-box">
          <div class="wizard-summary-title">Next year's depth chart</div>
          ${depthRows.join('') || '<div class="ac-note">No returning runners.</div>'}
        </div>
      </div>
      <div class="wizard-summary-box" style="margin-top:10px;">
        <div class="wizard-summary-title">How they match what you want</div>
        ${prefRows}
      </div>
      ${v ? `<div class="wizard-summary-box" style="margin-top:10px;"><div class="wizard-summary-title">Your official visit (Week ${v.week}) · ${v.grade}</div>${v.acts.map((a) => `<div style="margin:4px 0;">${a.icon} <b>${esc(a.label)}</b><div class="ac-note">${esc(a.line)}</div></div>`).join('')}</div>` : ''}
      <div class="ac-pitch-actions">
        ${live && s && !s.pulled && !st.top5.includes(sid) ? `<button class="btn" id="p-t5" ${st.top5.length >= ACD().RECRUITING.TOP5_SIZE ? 'disabled' : ''}>+ Top 5</button>` : ''}
        ${live && st.top5.includes(sid) && st.committedTo !== sid ? '<button class="btn" id="p-t5rm">Remove from Top 5</button>' : ''}
        ${live && s ? (canV.ok ? '<button class="btn" id="p-visit">🛫 Official visit</button>' : `<span class="ac-note">${esc(canV.why)}</span>`) : ''}
        ${live && st.committedTo === sid ? '<button class="btn" id="p-decommit" style="border-color:var(--danger); color:var(--danger);">Decommit</button>' : ''}
        ${live && AR().canAsk(game, sid).ok ? '<button class="btn" id="p-ask">💬 Ask for more</button>' : ''}
        ${live && cc.ok ? `<button class="btn primary" id="p-commit">🤝 Commit${st.committedTo ? ' (flip)' : ''}</button>` : ''}
      </div>`, (m) => {
      const on = (id, fn) => { const el = m.querySelector(id); if (el) el.addEventListener('click', fn); };
      m.querySelectorAll('[data-coach-card]').forEach((b) => b.addEventListener('click', () => openCoachCard(game, b.dataset.coachCard)));
      on('#p-t5', () => { AR().setTop5(game, st.top5.concat([sid])); save(game); rerender(); });
      on('#p-t5rm', () => { AR().setTop5(game, st.top5.filter((x) => x !== sid)); save(game); rerender(); });
      on('#p-visit', () => UI.openOfficialVisit(game, sid));
      on('#p-commit', () => confirmCommit(game, sid));
      on('#p-ask', () => { UI.closeModal(); confirmAsk(game, sid); });
      on('#p-decommit', () => confirmDecommit(game));
    });
  };
  UI.confirmAthleteDecommit = confirmDecommit;

  /* ---------------- official visit ---------------- */
  UI.openOfficialVisit = function (game, sid) {
    const chk = AR().canVisit(game, sid);
    const school = game.getSchool(sid);
    if (!chk.ok || !school) { UI.toast(chk.why || 'You can\'t visit right now.', 'error'); return; }
    const picks = [];
    const need = ACD().VISIT_PICKS;
    const draw = (m) => {
      m.innerHTML = `
        <button class="btn small modal-close" data-close>✕ Close</button>
        <h2>🛫 Official visit: ${esc(school.name)}</h2>
        <p class="ac-note" style="margin-bottom:10px;">A 48-hour weekend on campus. Choose ${need} things to do. Each one tells you something you can't learn from home, and your weekend shapes how the staff feels about you.</p>
        <div class="archetype-grid">
          ${ACD().VISIT_ACTIVITIES.map((a) => `
            <div class="archetype-card ${picks.includes(a.key) ? 'selected' : ''} ${!picks.includes(a.key) && picks.length >= need ? 'blocked' : ''}" data-act="${a.key}">
              <div class="arch-name">${a.icon} ${esc(a.label)}</div>
              <div class="arch-desc">${esc(a.desc)}</div>
            </div>`).join('')}
        </div>
        <div style="display:flex; gap:10px; margin-top:14px;">
          <button class="btn" data-close>Cancel</button>
          <button class="btn primary" id="v-go" style="flex:1;" ${picks.length === need ? '' : 'disabled'}>Start the visit (${picks.length}/${need})</button>
        </div>`;
      m.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', UI.closeModal));
      m.querySelectorAll('[data-act]').forEach((c) => c.addEventListener('click', () => {
        const k = c.dataset.act;
        const i = picks.indexOf(k);
        if (i >= 0) picks.splice(i, 1);
        else if (picks.length < need) picks.push(k);
        draw(m);
      }));
      m.querySelector('#v-go').addEventListener('click', () => {
        const r = AR().visit(game, sid, picks.slice());
        if (!r.ok) { UI.toast(r.why, 'error'); return; }
        save(game);
        showResult(m, r);
      });
    };
    const showResult = (m, r) => {
      m.innerHTML = `
        <h2>🛫 ${esc(school.name)}: your weekend</h2>
        ${r.acts.map((a, i) => `
          <div class="ac-visit-act" style="animation-delay:${i * 0.25}s;">
            <div class="ac-rating-head"><span>${a.icon} <b>${esc(a.label)}</b></span><b>${a.score}</b></div>
            ${UI.meter(a.score)}
            <div style="margin-top:4px; line-height:1.45;">${esc(a.line)}</div>
          </div>`).join('')}
        <div class="ac-visit-grade" style="animation-delay:${r.acts.length * 0.25}s;">
          <div class="ac-grade">${r.grade}</div>
          <div><b>Your visit grade</b><div class="ac-note">How the weekend fit what you care about. Their interest: ${esc(AR().interestLabel(r.wantBefore).label)} → <b>${esc(AR().interestLabel(r.wantAfter).label)}</b></div></div>
        </div>
        ${r.effects.length ? `<div class="wizard-summary-box" style="margin-top:10px;">${r.effects.map((e) => `<div>• ${esc(e)}</div>`).join('')}</div>` : ''}
        <button class="btn primary" id="v-done" style="width:100%; margin-top:14px;">Head home</button>`;
      m.querySelector('#v-done').addEventListener('click', () => { UI.closeModal(); rerender(); });
    };
    UI.showModal('<div id="visit-root"></div>', (m) => draw(m));
  };

  /* ---------------- pop-ups after a week ---------------- */
  function showNxn(game, n, onClose) {
    if (!n || !n.place) return;
    const rec = game.getPlayerAthlete();
    UI.showModal(`
      <div class="ac-popup-hero">👟</div>
      <h2 style="text-align:center;">Nike Cross Nationals</h2>
      <div class="ac-popup-big">${n.place === 1 ? '🏆 National Champion!' : `${Utils.ordinal(n.place)} place`}</div>
      <div style="text-align:center; color:var(--text-dim); margin-bottom:12px;">${esc(rec ? rec.fullName : 'You')} · ${esc(n.time)} · ${n.field} runners${n.allAmerican && n.place > 1 ? ' · All-American' : ''}</div>
      <div class="table-wrap"><table class="data">
        <thead><tr><th class="num">Pl</th><th class="col-grow">Runner</th><th>State</th><th class="num">Time</th></tr></thead>
        <tbody>${n.top.map((r) => `<tr ${r.me ? 'style="background:var(--accent-soft);"' : ''}><td class="num">${r.place}</td><td class="col-grow">${esc(r.name)}</td><td>${esc(r.state)}</td><td class="num">${esc(r.time)}</td></tr>`).join('')}
        ${n.place > 10 ? `<tr style="background:var(--accent-soft);"><td class="num">${n.place}</td><td class="col-grow">${esc(rec ? rec.fullName : 'You')}</td><td>${esc(rec ? rec.hometownState : '')}</td><td class="num">${esc(n.time)}</td></tr>` : ''}</tbody>
      </table></div>
      <p class="ac-note" style="margin-top:10px;">${n.place <= 15 ? 'College coaches noticed. Expect your phone to ring.' : n.place <= 50 ? 'A solid national race. It helps your recruitment.' : 'A tough day against the best in the country.'}${n.starBump ? ' You are now a five-star recruit.' : ''}</p>
      <button class="btn primary" data-modal-close style="width:100%; margin-top:8px;">Continue</button>`, (m) => {
      if (onClose) m.querySelector('[data-modal-close]').addEventListener('click', onClose);
    });
  }

  function showSigned(game, sg) {
    const school = game.getSchool(sg.schoolId);
    const c = game.athleteCareer.contract;
    UI.showModal(`
      <div class="ac-popup-hero">${school ? UI.kitSwatch(school, 64) : '✍️'}</div>
      <h2 style="text-align:center;">Signing Day</h2>
      <div class="ac-popup-big">You signed with ${esc(school ? school.name : 'your school')}!</div>
      ${c ? `<div class="ac-offer-box" style="text-align:center;"><b>${esc(AR().offerLabel(c))}</b>${c.nil ? ` · ${money(c.nil)} NIL a year` : ''}<div class="ac-note">Projected #${c.spot} · ${esc(ACD().depthRole(c.spot).label)}</div></div>` : ''}
      <p class="ac-note" style="margin-top:10px; text-align:center;">You enroll as a freshman next season with five seasons of eligibility.</p>
      <button class="btn primary" data-modal-close style="width:100%; margin-top:8px;">Let's go</button>`);
  }

  // Your runner is hurt: what it is, how long, and the races it costs.
  function pendingInjury(game) {
    const H = window.XCD.engine.HighSchool;
    const hs = H && H.active && H.active(game) ? H.injury(game) : null;
    const note = hs && game.athleteCareer.hs.injuryNote;
    if (hs && note && !note.popped) return { what: hs.what || 'an injury', weeks: hs.weeks, total: note.weeks || hs.weeks, mark: () => { note.popped = true; }, hs: true };
    const a = game.world && game.world.athletes[game.playerAthleteId];
    const inj = a && a.injury;
    if (inj && inj.weeksRemaining > 0 && !inj.popped) return { what: inj.type || 'an injury', weeks: inj.weeksRemaining, total: inj.totalWeeks || inj.weeksRemaining, mark: () => { inj.popped = true; }, a };
    return null;
  }
  function missedMeets(game, p) {
    const out = [];
    const W = game.week;
    if (p.hs) {
      Object.values(game.athleteCareer.hs.meets || {}).forEach((m) => { if (!m.ran && m.week > W && m.week <= W + p.weeks) out.push(m.name); });
    } else if (game.season && p.a && p.a.schoolId) {
      for (let w = W + 1; w <= W + p.weeks; w++) {
        (game.season.byWeek[w] || []).forEach((id) => { const m = game.season.meets[id]; if (m && m.schoolIds && m.schoolIds.includes(p.a.schoolId)) out.push(m.name); });
      }
    }
    return out;
  }
  function showInjury(game, p) {
    const back = game.week + p.weeks + 1;
    const missed = missedMeets(game, p);
    const what = p.what.charAt(0).toUpperCase() + p.what.slice(1);
    const sev = p.total >= 6 ? 'A long layoff. Fitness will take a while to come back.' : p.total >= 3 ? 'A few weeks on the shelf. Rest it properly and you will be back.' : 'A short break. Nothing serious if you let it heal.';
    UI.showModal(`
      <div class="ac-popup-hero">🩹</div>
      <h2 style="text-align:center;">You're hurt</h2>
      <div class="ac-popup-big">${esc(what)}</div>
      <div style="text-align:center; color:var(--text-dim); margin-bottom:12px;">Out about <b>${p.weeks} week${p.weeks === 1 ? '' : 's'}</b> · back around Week ${back}</div>
      ${missed.length ? `<div class="ac-sub-title">Races you will miss</div><ul class="ac-list">${missed.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '<p class="ac-note" style="text-align:center;">No races on the calendar while you heal.</p>'}
      <p class="ac-note" style="margin-top:10px; text-align:center;">${sev}</p>
      <button class="btn primary" data-modal-close style="width:100%; margin-top:8px;">Got it</button>`);
  }

  // Shows the next pending pop-up (NXN, Signing Day, an injury). Returns
  // true if one opened.
  UI.athletePopups = function (game) {
    if (!game || !game.isAthlete || !game.isAthlete()) return false;
    const st = (game.athleteCareer && game.athleteCareer.recruiting) || {};
    if (st.nxn && st.nxn.place && !st.nxn.seen) {
      st.nxn.seen = true;
      showNxn(game, st.nxn);
      return true;
    }
    if (st.signed && !st.signed.seen) {
      st.signed.seen = true;
      showSigned(game, st.signed);
      return true;
    }
    const inj = pendingInjury(game);
    if (inj) {
      inj.mark();
      showInjury(game, inj);
      return true;
    }
    return false;
  };

  UI.screens.athrecruit = { render };
})();
