/*
 * Recruiting hub: board / national search / commitments / class rankings.
 * Ratings are hidden behind fog-of-war until the player scouts a recruit.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const D = window.XCD.data;
  const RE = () => window.XCD.engine.Recruiting;

  let activeTab = 'board';
  let activeGender = 'M';
  let starFilter = 0;
  let sourceFilter = 'All';
  let classRankDiv = null; // division filter for class rankings (null = player's)

  const STAR_OPTIONS = [0, 2, 3, 4, 5];
  const SOURCE_OPTIONS = ['All', 'HS', 'JUCO', 'International'];

  // Filter state is module-level (survives navigation); validate it every
  // render so a stale or corrupted value can never break the pipeline.
  function sanitizeFilters() {
    starFilter = STAR_OPTIONS.includes(Number(starFilter)) ? Number(starFilter) : 0;
    if (!SOURCE_OPTIONS.includes(sourceFilter)) sourceFilter = 'All';
    if (activeGender !== 'M' && activeGender !== 'W') activeGender = 'M';
  }

  /* ---------------- Fog of war helpers ---------------- */
  function fogRange(value, scout, spread = 30) {
    if (scout >= 95) return `${value}`;
    const u = Math.max(2, Math.round(((100 - scout) / 100) * spread / 2));
    return `${Math.max(1, value - u)}–${Math.min(99, value + u)}`;
  }

  function fogBadge(value, scout, spread = 30) {
    let cls = 'r-avg';
    if (scout >= 60) {
      cls = value >= 85 ? 'r-elite' : value >= 75 ? 'r-great' : value >= 62 ? 'r-good' : value >= 50 ? 'r-avg' : 'r-poor';
    }
    return `<span class="rating ${cls}">${fogRange(value, scout, spread)}</span>`;
  }

  // A recruit's potential is hidden entirely until the player spends a
  // recruiting action on them — a bare range (say 77–99) would otherwise
  // telegraph a hidden star at first glance. Once probed, the usual fog range
  // shows and narrows toward the true ceiling as scouting deepens. Old saves
  // (no `probed` flag) fall back to "any scouting done" so nothing regresses.
  function potDisplay(rec, scout) {
    const know = rec.playerKnowledge || {};
    const probed = know.probed || (know.scout || 0) > 0;
    if (!probed) return '<span title="Use a recruiting action to start scouting their potential">?</span>';
    return fogRange(RE().perceivedPotential(rec), scout, 44);
  }

  function stars(n) {
    return `<span style="color:var(--gold); letter-spacing:1px;">${'★'.repeat(n)}${'☆'.repeat(5 - n)}</span>`;
  }

  /* ---------------- Commit probability for the player ---------------- */
  // Runs on the exact rank-based odds the commit/signing engine uses, so
  // the displayed percentage is the real one.
  function commitProbability(game, rec) {
    const school = game.getPlayerSchool();
    const mine = rec.getSchoolState(school.id);
    if (!mine || !mine.offered) return null;
    return Math.round(RE().commitChance(game, school, rec) * 100);
  }

  // The recruit's top-9 interest ranking (recruiting rankings overhaul):
  // every serious suitor, ranked — final ranking drives signing odds.
  function competingSchools(game, rec, limit = 9) {
    return Object.keys(rec.interests)
      .map((sid) => {
        const s = game.getSchool(sid);
        return s ? { school: s, appeal: Math.round(RE().appeal(game, s, rec)), st: rec.interests[sid] } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.appeal - a.appeal)
      .slice(0, limit);
  }

  /* ---------------- Recruit card modal ---------------- */
  function showRecruitCard(game, rec) {
    const school = game.getPlayerSchool();
    const st = rec.getSchoolState(school.id) || { relationship: 0, interest: 0, offered: false, visited: false, overnight: false };
    const know = rec.playerKnowledge;
    const scout = know.scout;
    const prob = commitProbability(game, rec);
    const rivals = competingSchools(game, rec);
    const dist = rec.hometownState === 'INT' ? null : RE().distanceMiles(rec.hometownState, school.state);
    const onBoard = game.recruiting.board[rec.gender].includes(rec.id);
    const signingOver = game.week > D.RECRUITING.SIGNING_WEEK;

    const motivationHtml = rec.motivations.map((key) => {
      const label = D.motivationLabel(key, rec);
      return know.revealed.includes(key)
        ? `<div class="attr-row"><span>🔓 ${label}</span></div>`
        : `<div class="attr-row"><span style="color:var(--text-faint);">🔒 Unknown motivation</span></div>`;
    }).join('');

    const physical = [
      ['vo2Max', 'VO₂ Max'], ['runningEconomy', 'Economy'], ['stamina', 'Stamina'],
      ['lactateThreshold', 'Lactate Thr.'], ['speed', 'Speed'], ['injuryResistance', 'Injury Res.'],
      ['mentalToughness', 'Toughness'], ['raceIQ', 'Race IQ'], ['consistency', 'Consistency']
    ];

    const statusLine = rec.signed
      ? `<span style="color:var(--success);">SIGNED — ${Utils.escapeHtml(game.getSchool(rec.committedTo)?.name || '?')}</span>`
      : rec.committedTo
        ? `<span style="color:var(--warning);">Verbal — ${Utils.escapeHtml(game.getSchool(rec.committedTo)?.name || '?')}</span>`
        : '<span style="color:var(--text-dim);">Uncommitted</span>';

    // DIII offers roster spots, not scholarships (Update X, Part 3) — the
    // recruiting mechanics are identical, the button just reflects NCAA rules.
    const terms = D.offerTerms(school);
    const actionButtons = Object.entries(D.RECRUIT_ACTIONS).map(([key, a]) => {
      const R = game.recruiting;
      const used = R.actionsThisWeek[rec.id] || 0;
      let disabledReason = '';
      if (rec.signed || signingOver) disabledReason = 'Signing period over';
      else if (R.pointsLeft < a.points) disabledReason = 'Not enough points';
      else if (R.budgetLeft < a.cost) disabledReason = 'Budget exhausted';
      else if (used >= D.MAX_ACTIONS_PER_RECRUIT_WEEK) disabledReason = 'Contact limit reached this week';
      else if (key === 'offer' && st.offered) disabledReason = 'Already offered';
      else if (a.requires === 'interest30' && st.interest < 30) disabledReason = 'Needs 30 interest';
      else if (a.requires === 'visited' && !st.visited) disabledReason = 'Needs campus visit first';
      else if (a.requires === 'sway') {
        if (!rec.committedTo || rec.committedTo === school.id) disabledReason = 'Only for recruits committed elsewhere';
        else if (RE().commitChance(game, school, rec) < 0.10) disabledReason = 'Needs a 10%+ commit chance to attempt a flip';
      }
      const label = key === 'offer' ? terms.action : a.label;
      // Every action carries a plain-language tooltip (Update 15); a disabled
      // button explains why it's unavailable instead.
      const tip = disabledReason || a.tip || '';
      return `
        <button class="btn small" data-action="${key}" ${disabledReason ? 'disabled' : ''} ${tip ? `title="${Utils.escapeHtml(tip)}"` : ''}>
          ${label} <span style="color:var(--text-faint); font-weight:400;">(${a.points}pt${a.cost ? ` · $${a.cost}` : ''})</span>
        </button>`;
    }).join('');

    // Scout's notebook: only lines that are true of this recruit's real upside.
    const notes = RE().scoutNotesFor(rec);

    if (UI.isMobile()) {
      phoneRecruitCard(game, rec, { school, st, scout, prob, rivals, dist, onBoard, signingOver, terms, notes, physical, statusLine });
      return;
    }

    UI.showModal(`
      <button class="btn small modal-close" data-modal-close>✕ Close</button>
      <div class="player-card-header">
        <div style="flex:0 0 auto; margin-right:14px;">${UI.avatar(rec, { size: 64, outfit: 'jersey' })}</div>
        <div class="who">
          <h2>${rec.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : ''}${stars(rec.starRating)} ${Utils.escapeHtml(rec.fullName)}${rec.nxn && rec.nxn.champion ? ' <span data-keep-emoji title="NXN Champion">👟</span>' : rec.nxn && rec.nxn.allAmerican ? ' <span data-keep-emoji title="NXN All-American">🎽</span>' : ''}${rec.hsStateChampion ? ' <span data-keep-emoji title="HS State Champion">🥇</span>' : ''}</h2>
          ${rec.generational ? '<div class="sub" style="color:var(--gold, #d4af37); font-weight:700;">GENERATIONAL RECRUIT — the story of this class</div>' : ''}
          ${rec.nxn && (rec.nxn.champion || rec.nxn.allAmerican) ? `<div class="sub" style="color:var(--accent); font-weight:600;">${rec.nxn.champion ? '👟 NXN Champion' : '🎽 NXN All-American'} (${rec.nxn.champion || rec.nxn.allAmerican})${rec.nxn.finish ? ` — NXN finish: ${rec.nxn.finish === 1 ? '🥇 1st' : '#' + rec.nxn.finish}` : ''} — a decorated prep runner</div>` : rec.nxn && rec.nxn.finish ? `<div class="sub" style="color:var(--text-dim);">NXN finish: #${rec.nxn.finish} (${rec.nxn.year})</div>` : ''}
          ${rec.hsStateChampion ? `<div class="sub" style="color:var(--accent);">🥇 ${rec.hometownState} HS State Champion (${rec.hsStateTitle || rec.gradYear - 1})</div>` : ''}
          <div class="sub">
            ${rec.hsPB !== undefined ? `<strong style="color:var(--text); font-size:14px;" title="Official high-school 5K personal best">5K PB ${window.XCD.engine.Races.formatTime(rec.hsPB)}</strong> • ` : ''}Class of ${rec.gradYear} •
            ${rec.gender === 'M' ? "Men's" : "Women's"} • ${rec.source}${rec.country !== 'USA' ? ` (${rec.country})` : ''} •
            ${Utils.escapeHtml(rec.hometownCity)}, ${rec.hometownState === 'INT' ? rec.country : rec.hometownState}
            ${dist !== null ? ` • ${dist} mi away` : ''}
          </div>
          <div class="sub">
            Natl #${rec.nationalRank} • ${rec.hometownState !== 'INT' ? `${rec.hometownState} #${rec.stateRank} • ` : ''}${Utils.escapeHtml(rec.region)} #${rec.regionalRank}
            • ${statusLine}
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:26px; font-weight:800;">${fogRange(rec.currentOverall, scout)}</div>
          <div style="font-size:12px; color:var(--text-dim);">OVERALL • POT ${potDisplay(rec, scout)}</div>
          <div style="font-size:12px; color:var(--text-faint); margin-top:2px;">Scouted ${scout}%</div>
        </div>
      </div>

      ${scout >= 35 && notes.length ? `
      <div class="card" style="padding:8px 12px; margin-bottom:14px; border-left:3px solid var(--accent);">
        <span style="font-size:12px; color:var(--text-dim);">Scout's notebook:</span>
        <em style="font-size:13px;">&ldquo;${notes.map((n) => Utils.escapeHtml(n)).join(' ')}&rdquo;</em>
      </div>` : ''}

      <div class="grid cols-3" style="margin-bottom:14px;">
        <div>
          <h3>Relationship — ${Math.round(st.relationship)}</h3>
          ${UI.meter(st.relationship)}
        </div>
        <div>
          <h3>Interest — ${Math.round(st.interest)}</h3>
          ${UI.meter(st.interest, 'green')}
        </div>
        <div>
          <h3>Commit Chance — ${prob === null ? 'no offer' : prob + '%'}</h3>
          ${UI.meter(prob || 0, 'yellow')}
        </div>
      </div>

      <div class="card" style="padding:12px; margin-bottom:14px;">
        <h3>Recruiting Actions ${st.offered ? `• <span style="color:var(--success);">${terms.offered}</span>` : ''}</h3>
        <div style="display:flex; flex-wrap:wrap; gap:6px;" id="action-row">${actionButtons}</div>
        <div style="margin-top:8px; font-size:12px; color:var(--text-dim);">
          ${game.recruiting.pointsLeft} points left this week • $${game.recruiting.budgetLeft.toLocaleString()} budget left this year
        </div>
      </div>

      <div class="grid cols-2" style="margin-bottom:14px;">
        <div class="card" style="padding:12px;">
          <h3>Scouting Report</h3>
          <div class="attr-grid">
            ${physical.map(([k, label]) => `
              <div class="attr-row"><span class="attr-name">${label}</span>${fogBadge(rec[k], scout)}</div>`).join('')}
          </div>
        </div>
        <div class="card" style="padding:12px;">
          <h3>What Drives ${Utils.escapeHtml(rec.firstName)}</h3>
          ${motivationHtml}
          <h3 style="margin-top:10px;">Priorities</h3>
          ${['prestige', 'location', 'development', 'playingTime', 'academics', 'facilities', 'nil'].map((k) => `
            <div class="attr-row" style="margin-bottom:2px;">
              <span class="attr-name" style="min-width:90px; text-transform:capitalize;">${k === 'playingTime' ? 'Playing Time' : k === 'nil' ? 'NIL' : k}</span>
              <div style="flex:1; margin:0 8px;">${UI.meter(rec.importance[k])}</div>
            </div>`).join('')}
          <div class="attr-row" style="margin-top:6px;"><span class="attr-name">Parents' Influence</span><span>${rec.parentsInfluence >= 70 ? 'Heavy' : rec.parentsInfluence >= 40 ? 'Moderate' : 'Light'}</span></div>
          <div class="attr-row"><span class="attr-name">Academics</span>${UI.ratingBadge(rec.academics)}</div>
        </div>
      </div>

      <div class="card" style="padding:12px; margin-bottom:14px;">
        <h3>Interest Ranking — Top ${Math.min(9, Math.max(rivals.length, 1))}</h3>
        <div style="color:var(--text-faint); font-size:11.5px; margin-bottom:6px;">
          When recruiting closes, signing odds follow the final ranking: 1st ≈ 40%, 2nd ≈ 25%, 3rd ≈ 15%, then 10 / 5 / 3 / 1 / 0.5 / 0.5%.
        </div>
        ${rivals.length ? rivals.map((r, i) => `
          <div class="attr-row" style="margin-bottom:4px;">
            <span style="min-width:200px;"><strong style="color:${i === 0 ? 'var(--gold, #d4af37)' : 'var(--text-dim)'};">${i + 1}.</strong> ${Utils.escapeHtml(r.school.name)}${r.school.id === school.id ? ' <span style="color:var(--accent);">(You)</span>' : ''}${r.st.offered ? ' <span style="color:var(--success); font-size:11px;">OFFERED</span>' : ''}${rec.committedTo === r.school.id ? ' <span style="color:var(--warning); font-size:11px;">COMMITTED</span>' : ''}</span>
            <div style="flex:1; margin:0 8px;">${UI.meter(r.appeal, r.school.id === school.id ? '' : 'yellow')}</div>
            <span style="font-size:12px; font-weight:700;">${r.appeal}</span>
          </div>`).join('') : '<div style="color:var(--text-dim); font-size:13px;">No programs have made contact yet.</div>'}
      </div>

      <div style="display:flex; gap:8px;">
        <button class="btn ${onBoard ? 'danger' : 'primary'}" id="btn-board-toggle">
          ${onBoard ? 'Remove from Board' : '+ Add to Board'}
        </button>
      </div>
    `, (modal) => {
      modal.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const result = RE().doAction(game, rec.id, btn.dataset.action);
          UI.toast(result.message, result.ok ? 'success' : 'error');
          // Acting on a recruit tracks them — as YOUR pick, which Auto
          // Recruiting then works before anyone else.
          if (result.ok && (!game.recruiting.board[rec.gender].includes(rec.id) || RE().isStaffPick(game, rec))) {
            RE().boardAdd(game, rec);
          }
          if (result.ok) showRecruitCard(game, rec); // refresh meters/buttons
        });
      });
      modal.querySelector('#btn-board-toggle').addEventListener('click', () => {
        if (game.recruiting.board[rec.gender].includes(rec.id)) {
          RE().boardRemove(game, rec);
          UI.toast(`${rec.lastName} removed from your board.`);
        } else {
          RE().boardAdd(game, rec);
          UI.toast(game.recruiting.auto
            ? `${rec.lastName} added to your board — Auto Recruiting works your picks first.`
            : `${rec.lastName} added to your board.`, 'success');
        }
        showRecruitCard(game, rec);
      });
    });
  }

  UI.showRecruitCard = showRecruitCard;

  /* ---------------- Recruit card: phone (the approved Recruit mockup) ----------------
   * A pop-up like the player card: who they are, four numbers, then the
   * recruiting actions as a two-column grid of tap targets. Acting refreshes
   * the card in place (same scroll, no re-open), so working a recruit feels
   * like one card, not a page reloading. */
  function phoneRecruitCard(game, rec, c) {
    const esc = Utils.escapeHtml;
    const R = game.recruiting;
    const myRank = c.rivals.findIndex((r) => r.school.id === c.school.id);
    const ord = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
    const money = (n) => (n >= 1000 ? `$${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : `$${n}`);
    const he = rec.gender === 'M' ? 'he' : 'she';
    const honors = [
      rec.generational ? 'Generational' : '',
      rec.nxn && rec.nxn.champion ? 'NXN champion' : rec.nxn && rec.nxn.allAmerican ? 'NXN All-American' : '',
      rec.hsStateChampion ? `${rec.hometownState} state champ` : ''
    ].filter(Boolean);

    const actions = Object.entries(D.RECRUIT_ACTIONS).map(([key, a]) => {
      const used = R.actionsThisWeek[rec.id] || 0;
      let why = '';
      if (rec.signed || c.signingOver) why = 'Signing over';
      else if (R.pointsLeft < a.points) why = 'Not enough points';
      else if (R.budgetLeft < a.cost) why = 'Over budget';
      else if (used >= D.MAX_ACTIONS_PER_RECRUIT_WEEK) why = 'Contact limit this week';
      else if (key === 'offer' && c.st.offered) why = 'Offered';
      else if (a.requires === 'interest30' && c.st.interest < 30) why = 'Needs 30 interest';
      else if (a.requires === 'visited' && !c.st.visited) why = 'Needs a campus visit';
      else if (a.requires === 'sway') {
        if (!rec.committedTo || rec.committedTo === c.school.id) why = 'Only if committed elsewhere';
        else if (RE().commitChance(game, c.school, rec) < 0.10) why = 'Needs 10%+ commit chance';
      }
      const label = key === 'offer' ? c.terms.action : a.label;
      return `<button class="rc-act${key === 'offer' ? ' rc-offer' : ''}" data-action="${key}" ${why ? 'disabled' : ''} title="${esc(why || a.tip || '')}">
        <b>${esc(label)}</b><span class="rc-cost">${a.points} pt${a.points === 1 ? '' : 's'}${a.cost ? ` · ${money(a.cost)}` : ''}</span>
        ${why ? `<span class="rc-why">${esc(why)}</span>` : ''}</button>`;
    }).join('');

    const meterRow = (label, v, tone) => `<div class="rc-meter"><span>${label}</span><div class="rc-bar">${UI.meter(v, tone)}</div><b>${Math.round(v)}</b></div>`;
    const html = `
      <button class="btn small modal-close" data-modal-close>✕ Close</button>
      <div class="rc-head">
        ${UI.avatar(rec, { size: 56, outfit: 'jersey' })}
        <div class="rc-who">
          <h2>${esc(rec.fullName)}</h2>
          <div class="rc-line"><span class="rc-stars">${stars(rec.starRating)}</span> #${rec.nationalRank} nationally</div>
          <div class="rc-line dim">${esc(rec.hometownCity)}, ${rec.hometownState === 'INT' ? esc(rec.country) : rec.hometownState}${c.dist !== null ? ` · ${c.dist.toLocaleString()} mi` : ''}${rec.hsPB !== undefined ? ` · 5K ${window.XCD.engine.Races.formatTime(rec.hsPB)}` : ''}</div>
          <div class="rc-line dim">Class of ${rec.gradYear} · ${rec.source} · Pot ${potDisplay(rec, c.scout)} · ${c.statusLine}</div>
        </div>
      </div>
      ${honors.length ? `<div class="rc-honors">${honors.map((h) => `<span class="soft-chip">${esc(h)}</span>`).join('')}</div>` : ''}
      <div class="rc-tiles">
        <div><b class="gold">${fogRange(rec.currentOverall, c.scout)}</b><span>OVR range</span></div>
        <div><b class="green">${Math.round(c.st.interest)}</b><span>Interest</span></div>
        <div><b>${c.prob === null ? '—' : c.prob + '%'}</b><span>${c.prob === null ? 'No offer yet' : 'Commit'}</span></div>
        <div><b>${myRank >= 0 ? ord(myRank + 1) : '—'}</b><span>Your rank</span></div>
      </div>
      ${c.scout >= 35 && c.notes.length ? `<div class="rc-note">“${c.notes.map(esc).join(' ')}”</div>` : ''}

      <div class="rc-sec"><span>Spend points</span><span>${R.pointsLeft} pts · ${money(R.budgetLeft)} left${c.st.offered ? ` · <span class="green">${esc(c.terms.offered)}</span>` : ''}</span></div>
      <div class="rc-actions" id="action-row">${actions}</div>
      <div class="rc-hint">Up to ${D.MAX_ACTIONS_PER_RECRUIT_WEEK} actions a week per recruit · scouted ${c.scout}%</div>

      <div class="rc-sec"><span>Where ${he} stands</span></div>
      ${meterRow('Relationship', c.st.relationship)}
      ${meterRow('Interest', c.st.interest, 'green')}
      ${c.prob !== null ? meterRow('Commit chance', c.prob, 'yellow') : ''}
      <div class="rc-sec"><span>Interest ranking · top ${Math.min(9, Math.max(c.rivals.length, 1))}</span></div>
      <div class="rc-hint" style="margin:-2px 0 8px;">When recruiting closes, signing odds follow the final ranking: 1st ≈ 40%, 2nd ≈ 25%, 3rd ≈ 15%, then 10 / 5 / 3 / 1 / 0.5 / 0.5%.</div>
      <div class="rc-rank">
        ${c.rivals.length ? c.rivals.map((r, i) => {
          const me = r.school.id === c.school.id;
          const tag = rec.committedTo === r.school.id ? '<span class="rc-tag warn">Committed</span>' : r.st.offered ? '<span class="rc-tag ok">Offered</span>' : '';
          return `<div class="rc-rank-row${me ? ' me' : ''}">
            <div class="rc-rank-top"><span class="n">${i + 1}</span><span class="s">${esc(r.school.name)}${me ? ' (You)' : ''}</span>${tag}<b>${r.appeal}</b></div>
            <div class="rc-rank-bar">${UI.meter(r.appeal, me ? '' : 'yellow')}</div>
          </div>`;
        }).join('')
          : '<div class="rc-hint">No programs have made contact yet.</div>'}
      </div>

      <div class="rc-sec"><span>What ${he} wants</span></div>
      <div class="rc-wants">${rec.motivations.map((k) => (rec.playerKnowledge.revealed.includes(k)
        ? `<span class="soft-chip">${esc(D.motivationLabel(k, rec))}</span>` : '<span class="soft-chip dim">Unknown</span>')).join('')}</div>
      ${['prestige', 'location', 'development', 'playingTime', 'academics', 'facilities', 'nil'].map((k) => `<div class="rc-meter"><span>${k === 'playingTime' ? 'Playing time' : k === 'nil' ? 'NIL' : k[0].toUpperCase() + k.slice(1)}</span><div class="rc-bar">${UI.meter(rec.importance[k])}</div></div>`).join('')}
      <div class="kv-row"><span>Parents' influence</span><b>${rec.parentsInfluence >= 70 ? 'Heavy' : rec.parentsInfluence >= 40 ? 'Moderate' : 'Light'}</b></div>

      <div class="rc-sec"><span>Scouting report</span></div>
      <div class="rc-attrs">${c.physical.map(([k, label]) => `<div><span>${label}</span>${fogBadge(rec[k], c.scout)}</div>`).join('')}</div>

      <button class="btn ${c.onBoard ? '' : 'primary'} rc-board" id="btn-board-toggle">${c.onBoard ? 'Remove from board' : 'Add to board'}</button>`;

    const wire = (modal) => {
      modal.classList.add('rc-modal');
      modal.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const result = RE().doAction(game, rec.id, btn.dataset.action);
          UI.toast(result.message, result.ok ? 'success' : 'error');
          if (result.ok && (!game.recruiting.board[rec.gender].includes(rec.id) || RE().isStaffPick(game, rec))) RE().boardAdd(game, rec);
          if (result.ok) { UI.markChanged(); showRecruitCard(game, rec); }
        });
      });
      modal.querySelector('#btn-board-toggle').addEventListener('click', () => {
        if (game.recruiting.board[rec.gender].includes(rec.id)) {
          RE().boardRemove(game, rec);
          UI.toast(`${rec.lastName} removed from your board.`);
        } else {
          RE().boardAdd(game, rec);
          UI.toast(`${rec.lastName} added to your board.`, 'success');
        }
        UI.markChanged();
        showRecruitCard(game, rec);
      });
    };
    // Already showing this recruit: redraw in place.
    const open = document.getElementById('active-modal');
    const modal = open && open.dataset.recruit === rec.id ? open.querySelector('.modal') : null;
    if (modal) {
      const top = modal.scrollTop;
      modal.innerHTML = html;
      const x = modal.querySelector('[data-modal-close]');
      if (x) x.addEventListener('click', UI.closeModal);
      wire(modal);
      modal.scrollTop = top;
      return;
    }
    UI.showModal(html, (m) => { m.parentNode.dataset.recruit = rec.id; wire(m); });
  }


  // Last week's Auto Recruiting work, in one line.
  function autoReportHtml(game) {
    const rep = game.recruiting.autoReport;
    if (!rep) return '';
    const parts = [`${rep.actions} action${rep.actions === 1 ? '' : 's'} on ${rep.worked.length} recruit${rep.worked.length === 1 ? '' : 's'}`];
    if (rep.priority) parts.push(`${rep.priorityWorked} of ${rep.priority} board pick${rep.priority === 1 ? '' : 's'} worked`);
    if (rep.spent) parts.push(`$${(rep.spent / 1000).toFixed(1)}k spent`);
    if (rep.offers.length) parts.push(`offers: ${rep.offers.map(Utils.escapeHtml).join(', ')}`);
    if (rep.flips.length) parts.push(`flipped: ${rep.flips.map(Utils.escapeHtml).join(', ')}`);
    return `<div style="margin-top:6px; color:var(--text-dim);">Week ${rep.week} staff report: ${parts.join(' • ')}.</div>`;
  }

  /* ---------------- Tab renderers ---------------- */
  function rowsForBoard(game) {
    return game.recruiting.board[activeGender]
      .map((id) => game.world.recruits[id])
      .filter(Boolean);
  }

  // All filters stack (AND): gender, star minimum, and source. Empty
  // result sets are legal and render as a friendly empty-state row.
  function rowsForSearch(game) {
    return Object.values(game.world.recruits || {}).filter((r) =>
      r && r.gender === activeGender &&
      (starFilter === 0 || (r.starRating || 0) >= starFilter) &&
      (sourceFilter === 'All' || r.source === sourceFilter));
  }

  function recruitTable(game, container, rows, opts = {}) {
    const school = game.getPlayerSchool();
    // On the board, Auto Recruiting's fill-in targets are tagged so the
    // player can tell them from their own picks (which the staff works first).
    const staffTag = (r) => opts.boardTags && RE().isStaffPick(game, r)
      ? ' <span style="font-size:10px; color:var(--text-faint);" title="Added by your Auto Recruiting staff. Your own picks are worked first.">🤖 staff</span>'
      : '';
    // Phone view (Update 14): each recruit is a tappable card — stars, rank,
    // scouted overall, interest, distance, and commitment status. Tapping
    // opens the full recruit profile with every recruiting action.
    const mobileCard = (r) => {
      const st = r.getSchoolState(school.id);
      const interest = st ? Math.round(st.interest) : 0;
      const dist = r.hometownState === 'INT' ? null : RE().distanceMiles(r.hometownState, school.state);
      let status;
      if (r.signed) status = `<span style="color:var(--success);">Signed: ${Utils.escapeHtml(game.getSchool(r.committedTo)?.name || '?')}</span>`;
      else if (r.committedTo) status = `<span style="color:var(--warning);">Verbal: ${Utils.escapeHtml(game.getSchool(r.committedTo)?.name || '?')}</span>`;
      else status = st && st.offered ? '<span style="color:var(--accent-hover);">Offered</span>' : '<span style="color:var(--text-faint);">Open</span>';
      return `
        <div class="m-head">
          ${UI.avatar(r, { size: 42 })}
          <div class="m-title">${r.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : ''}${r.nxn && r.nxn.champion ? '👟 ' : r.nxn && r.nxn.allAmerican ? '🎽 ' : ''}${Utils.escapeHtml(r.fullName)}${r.source !== 'HS' ? ` <span style="font-size:10px; color:var(--warning);">${r.source}</span>` : ''}
            <div class="m-sub">${stars(r.starRating)} • Natl #${r.nationalRank}${staffTag(r)}</div>
          </div>
          <div class="m-badge">${fogBadge(r.currentOverall, r.playerKnowledge.scout)}
            <div class="m-sub">Scouted ${r.playerKnowledge.scout}%</div>
          </div>
        </div>
        <div class="m-stats">
          <div class="m-stat"><div class="k">Interest</div>${UI.meter(interest, 'green')}</div>
          <div class="m-stat"><div class="k">Distance</div><div class="v">${dist === null ? Utils.escapeHtml(r.country) : dist + ' mi'}</div></div>
          <div class="m-stat"><div class="k">5K PB</div><div class="v">${r.hsPB !== undefined ? window.XCD.engine.Races.formatTime(r.hsPB) : '—'}</div></div>
        </div>
        <div class="m-sub" style="margin-top:8px;">${status} • ${r.hometownState === 'INT' ? Utils.escapeHtml(r.country) : `${Utils.escapeHtml(r.hometownCity)}, ${r.hometownState}`} • tap for actions</div>`;
    };
    return UI.renderSortableTable(container, {
      rows,
      emptyMessage: opts.emptyMessage,
      mobileCard,
      // Keep the classic wide, column-sortable table on desktop (cards on
      // phones only) — the recruiting board reads best as a full table.
      cardsOnDesktop: false,
      // The national pool is 3,000/gender. Rendering hundreds of heavy
      // rows (meters, stars, badges) on every view is what pushed
      // memory-limited Safari over the edge, so the visible window is
      // capped — sorting/searching still spans the full class.
      maxRows: opts.maxRows,
      defaultSort: opts.defaultSort || 'nationalRank',
      defaultDir: opts.defaultDir || 'asc',
      searchKeys: ['firstName', 'lastName', 'hometownState', 'region', 'source'],
      onRowClick: (r) => showRecruitCard(game, r),
      columns: [
        { key: 'starRating', label: 'Stars', numeric: true, align: 'left', render: (r) => stars(r.starRating) },
        { key: 'nationalRank', label: 'Natl', numeric: true, align: 'left', render: (r) => `#${r.nationalRank}` },
        { key: 'lastName', label: 'Name', render: (r) => `${UI.avatar(r, { size: 24 })} ${r.generational ? '<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span> ' : ''}${r.nxn && r.nxn.champion ? '<span data-keep-emoji title="NXN Champion">👟</span> ' : r.nxn && r.nxn.allAmerican ? '<span data-keep-emoji title="NXN All-American">🎽</span> ' : ''}<strong>${Utils.escapeHtml(r.fullName)}</strong>${r.source !== 'HS' ? ` <span style="font-size:10px; color:var(--warning);">${r.source}</span>` : ''}${staffTag(r)}` },
        { key: 'hometownState', label: 'From', render: (r) => r.hometownState === 'INT' ? Utils.escapeHtml(r.country) : `${Utils.escapeHtml(r.hometownCity)}, ${r.hometownState}` },
        {
          key: 'dist', label: 'Dist', numeric: true,
          sortValue: (r) => r.hometownState === 'INT' ? 9999 : RE().distanceMiles(r.hometownState, school.state),
          render: (r) => r.hometownState === 'INT' ? '—' : `${RE().distanceMiles(r.hometownState, school.state)} mi`
        },
        {
          key: 'hsPB', label: '5K PB', numeric: true,
          sortValue: (r) => r.hsPB ?? 9999,
          render: (r) => r.hsPB !== undefined
            ? `<span title="Official high-school 5K personal best">${window.XCD.engine.Races.formatTime(r.hsPB)}</span>`
            : '<span style="color:var(--text-faint);">—</span>'
        },
        {
          key: 'currentOverall', label: 'OVR', numeric: true,
          render: (r) => fogBadge(r.currentOverall, r.playerKnowledge.scout)
        },
        {
          key: 'interest', label: 'Interest', numeric: true,
          sortValue: (r) => r.getSchoolState(school.id)?.interest || 0,
          render: (r) => {
            const st = r.getSchoolState(school.id);
            return `<div style="min-width:60px;">${UI.meter(st ? st.interest : 0, 'green')}</div>`;
          }
        },
        {
          key: 'status', label: 'Status',
          sortValue: (r) => r.signed ? 2 : r.committedTo ? 1 : 0,
          render: (r) => {
            if (r.signed) return `<span style="color:var(--success);">Signed: ${Utils.escapeHtml(game.getSchool(r.committedTo)?.name || '?')}</span>`;
            if (r.committedTo) return `<span style="color:var(--warning);">Verbal: ${Utils.escapeHtml(game.getSchool(r.committedTo)?.name || '?')}</span>`;
            const st = r.getSchoolState(school.id);
            return st && st.offered ? '<span style="color:var(--accent-hover);">Offered</span>' : '<span style="color:var(--text-faint);">Open</span>';
          }
        }
      ]
    });
  }

  function renderCommitments(game, el) {
    const school = game.getPlayerSchool();
    const myCommits = Object.values(game.world.recruits)
      .filter((r) => r.committedTo === school.id)
      .sort((a, b) => a.nationalRank - b.nationalRank);
    const national = Object.values(game.world.recruits)
      .filter((r) => r.committedTo && r.commitWeek !== null)
      .sort((a, b) => (b.commitWeek - a.commitWeek) || (a.nationalRank - b.nationalRank))
      .slice(0, 40);

    el.innerHTML = `
      <div class="grid cols-2">
        <div class="card">
          <h2>Your Class (${myCommits.length})</h2>
          ${myCommits.length ? myCommits.map((r) => `
            <div class="attr-row clickable" data-rec="${r.id}" style="cursor:pointer; padding:6px 0;">
              <span>${stars(r.starRating)} ${UI.personName(game, 'ath', r.id, r.fullName, { person: r, link: false })} <span style="color:var(--text-dim);">(${r.gender})</span></span>
              <span>${r.signed ? '<span style="color:var(--success);">Signed</span>' : '<span style="color:var(--warning);">Verbal</span>'}</span>
            </div>`).join('') : `<div style="color:var(--text-dim);">No commitments yet. Offer ${D.offerTerms(school).plural} and build relationships.</div>`}
        </div>
        <div class="card">
          <h2>Recent National Commitments</h2>
          <div style="max-height:420px; overflow-y:auto;">
            ${national.map((r) => `
              <div class="attr-row clickable" data-rec="${r.id}" style="cursor:pointer; padding:5px 0;">
                <span>${stars(r.starRating)} ${UI.personName(game, 'ath', r.id, r.fullName, { person: r, link: false })}</span>
                <span style="color:var(--text-dim); font-size:12px;">→ ${Utils.escapeHtml(game.getSchool(r.committedTo)?.name || '?')} (Wk ${r.commitWeek ?? '—'})</span>
              </div>`).join('') || '<div style="color:var(--text-dim);">Nobody has committed yet this cycle.</div>'}
          </div>
        </div>
      </div>`;

    el.querySelectorAll('[data-rec]').forEach((n) => {
      n.addEventListener('click', () => showRecruitCard(game, game.world.recruits[n.dataset.rec]));
    });
  }

  function renderClassRankings(game, el) {
    const years = Object.keys(game.history.recruitingClasses).sort((a, b) => b - a);
    if (!years.length) {
      el.innerHTML = `<div class="card" style="color:var(--text-dim);">
        Class rankings publish on Signing Day (Week ${D.RECRUITING.SIGNING_WEEK}).</div>`;
      return;
    }
    // Division-separated recruiting rankings (Update 5, Part 11): each
    // division has its own recruiting race. Default to the player's division.
    if (!classRankDiv) classRankDiv = (game.getPlayerSchool().division) || 'DI';
    const DIV_TABS = [['DI', 'Division I'], ['DII', 'Division II'], ['DIII', 'Division III']]
      .filter(([k]) => D.divisionFor(k).active);

    const tabs = `<div class="pill-tabs" id="crank-div" style="margin-bottom:12px;">
      ${DIV_TABS.map(([k, label]) => `<button data-crdiv="${k}" class="${classRankDiv === k ? 'active' : ''}">${label}</button>`).join('')}
    </div>`;

    el.innerHTML = tabs + years.map((year) => {
      // Old saves stored a flat national list without division tags; treat a
      // missing division as DI so historical classes still render.
      const rows = game.history.recruitingClasses[year]
        .filter((e) => (e.division || 'DI') === classRankDiv)
        .slice(0, 25);
      if (!rows.length) return '';
      return `
      <div class="card">
        <h2>Class of ${Number(year) + 1} — ${D.divisionFor(classRankDiv).label} Rankings</h2>
        <div class="table-wrap"><table class="data">
          <thead><tr><th class="col-rank">Rank</th><th class="col-grow">School</th><th class="num">Signees</th><th class="num">Avg ★</th><th class="num">Natl</th><th class="num">Score</th></tr></thead>
          <tbody>
            ${rows.map((e, i) => `
              <tr ${e.schoolId === game.playerSchoolId ? 'style="background:var(--accent-soft);"' : ''}>
                <td>#${e.divisionRank || (i + 1)}</td><td>${Utils.escapeHtml(e.schoolName)}</td>
                <td class="num">${e.count}</td><td class="num">${e.avgStars}</td>
                <td class="num" style="color:var(--text-faint);">#${e.rank}</td><td class="num">${e.score}</td>
              </tr>`).join('')}
          </tbody>
        </table></div>
      </div>`;
    }).join('') || '<div class="card" style="color:var(--text-dim);">No classes recorded for this division yet.</div>';

    el.querySelectorAll('[data-crdiv]').forEach((btn) => {
      btn.addEventListener('click', () => { classRankDiv = btn.dataset.crdiv; renderClassRankings(game, el); });
    });
  }

  /* ---------------- Main render ---------------- */
  function render(container) {
    sanitizeFilters();
    const game = UI.state.game;
    const R = game.recruiting;
    const signingIn = D.RECRUITING.SIGNING_WEEK - game.week;

    container.innerHTML = `
      <div class="screen-header">
        ${UI.screenTitle('Recruiting', `Class of ${R.classYear || game.year + 1}`)}
        <div class="actions">
          <div class="pill-tabs">
            <button data-tab="board" class="${activeTab === 'board' ? 'active' : ''}">My Board</button>
            <button data-tab="search" class="${activeTab === 'search' ? 'active' : ''}">Search</button>
            <button data-tab="commits" class="${activeTab === 'commits' ? 'active' : ''}">Commitments</button>
            <button data-tab="rankings" class="${activeTab === 'rankings' ? 'active' : ''}">Class Rankings</button>
          </div>
          <button class="btn ${R.auto ? 'primary' : ''}" id="btn-auto-recruiting"
            title="Hand recruiting to the CPU — it uses the exact same AI as every computer school. Toggle any time.">
            🤖 Auto ${R.auto ? 'ON' : 'OFF'}
          </button>
          <button class="btn ${game.weeklyFlow?.recruitingDone ? '' : 'primary'}" id="btn-finish-recruiting">
            ${game.weeklyFlow?.recruitingDone ? '✓ Recruiting Done' : '✓ Done Recruiting'}
          </button>
        </div>
      </div>

      ${R.auto ? `
      <div class="card" style="margin-bottom:16px; border-left:3px solid var(--accent); padding:10px 14px; font-size:13px;">
        🤖 <strong>Auto Recruiting is ON.</strong> Your staff works <strong>your board picks first</strong>, every week:
        a ${D.offerTerms(game.getPlayerSchool()).noun} offer on first contact, a scouting trip, the pitch that fits each recruit's
        personality, and flip attempts if a rival lands the verbal. Leftover points go to fill-in targets
        (tagged 🤖 staff) chosen for roster holes, talent, and winnable battles. Same points, budget, and rules as everyone else.
        Add anyone to your board to make them a priority; remove a staff pick and it stays off.
        ${autoReportHtml(game)}
      </div>` : ''}

      <div class="grid cols-4" style="margin-bottom:16px;">
        <div class="stat-tile"><div class="label">Points This Week</div><div class="value">${R.pointsLeft}</div><div class="sub">resets weekly</div></div>
        <div class="stat-tile"><div class="label">Budget Left</div><div class="value">$${(R.budgetLeft / 1000).toFixed(1)}k</div><div class="sub">of $${(game.getPlayerSchool().budget.recruiting / 1000).toFixed(0)}k yearly</div></div>
        <div class="stat-tile"><div class="label">Signing Day</div><div class="value">${signingIn >= 0 ? `${signingIn} wk` : 'Passed'}</div><div class="sub">Week ${D.RECRUITING.SIGNING_WEEK}</div></div>
        <div class="stat-tile"><div class="label">Class of</div><div class="value">${R.classYear || '—'}</div><div class="sub">${Object.keys(game.world.recruits || {}).length.toLocaleString()} recruits nationally</div></div>
      </div>

      <div id="tab-body"></div>`;

    container.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => { activeTab = btn.dataset.tab; render(container); });
    });

    container.querySelector('#btn-auto-recruiting').addEventListener('click', () => {
      R.auto = !R.auto;
      if (R.auto) {
        // The CPU takes over immediately: this week counts as handled.
        game.weeklyFlow = game.weeklyFlow || { trainingConfirmed: false, recruitingDone: false };
        game.weeklyFlow.recruitingDone = true;
        UI.toast('Auto Recruiting ON — your staff runs the board with the standard CPU recruiting AI.', 'success');
      } else {
        UI.toast('Auto Recruiting OFF — you are back on the trail.', 'info');
      }
      UI.renderShell(); // refresh the flow steps + this screen together
    });

    container.querySelector('#btn-finish-recruiting').addEventListener('click', () => {
      // The two weekly steps are order-independent: Done Recruiting always
      // registers, whether or not the training plan is confirmed yet — no
      // step ever has to be pressed twice.
      game.weeklyFlow = game.weeklyFlow || { trainingConfirmed: false, recruitingDone: false };
      game.weeklyFlow.recruitingDone = true;
      const unspent = R.pointsLeft > 0 ? ` (${R.pointsLeft} point${R.pointsLeft > 1 ? 's' : ''} unspent)` : '';
      if (!game.weeklyFlow.trainingConfirmed) {
        UI.toast(`Recruiting wrapped${unspent}. Confirm the training plan and you're ready to advance.`, 'success');
        UI.navigate('training');
        return;
      }
      UI.toast(`Recruiting wrapped${unspent}. Ready to advance the week.`, 'success');
      UI.renderShell();
    });

    const body = container.querySelector('#tab-body');

    if (activeTab === 'commits') { renderCommitments(game, body); return; }
    if (activeTab === 'rankings') { renderClassRankings(game, body); return; }

    const isSearch = activeTab === 'search';
    // On phones the shell folds these filters into one Filter button beside
    // the search box (mshell.js); on desktop they stay inline.
    const filterControls = isSearch ? `
      <select class="search-input" id="star-filter" style="min-width:120px;">
        ${[0, 2, 3, 4, 5].map((s) => `<option value="${s}" ${starFilter === s ? 'selected' : ''}>${s === 0 ? 'All Stars' : s + '★ +'}</option>`).join('')}
      </select>
      <select class="search-input" id="source-filter" style="min-width:110px;">
        ${['All', 'HS', 'JUCO', 'International'].map((s) => `<option ${sourceFilter === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select>` : '';
    body.innerHTML = `
      <div class="screen-header" style="margin-bottom:12px;">
        <div class="actions">
          <div class="pill-tabs">
            <button id="g-m" class="${activeGender === 'M' ? 'active' : ''}">Men</button>
            <button id="g-w" class="${activeGender === 'W' ? 'active' : ''}">Women</button>
          </div>
          ${filterControls}
          <input class="search-input" id="rec-search" placeholder="Search recruits...">
        </div>
      </div>

      <div class="card"><div id="rec-table"></div>
        ${isSearch ? `<div style="color:var(--text-faint); font-size:12px; margin-top:8px;">Click any recruit to scout and recruit them. Sorted lists show the full class.</div>` : ''}
      </div>`;

    const rows = isSearch ? rowsForSearch(game) : rowsForBoard(game);
    const table = recruitTable(game, body.querySelector('#rec-table'), rows, {
      maxRows: isSearch ? 200 : undefined,
      boardTags: !isSearch,
      emptyMessage: isSearch
        ? 'No recruits match these filters. Loosen the star or source filter to widen the pool.'
        : 'Your board is empty. Find targets in the Search tab and add them.'
    });
    body.querySelector('#rec-search').addEventListener('input', (e) => table.setQuery(e.target.value));

    // Filter changes swap the table's rows in place — instant, no screen
    // reload, and the current sort/search survive. Recruiting data is
    // read-only here, so no filter combination can ever lose anything.
    const applyFilters = () => {
      sanitizeFilters();
      table.setRows(isSearch ? rowsForSearch(game) : rowsForBoard(game));
    };

    body.querySelector('#g-m').addEventListener('click', () => { activeGender = 'M'; render(container); });
    body.querySelector('#g-w').addEventListener('click', () => { activeGender = 'W'; render(container); });
    if (isSearch) {
      body.querySelector('#star-filter').addEventListener('change', (e) => {
        starFilter = Number(e.target.value);
        applyFilters();
      });
      body.querySelector('#source-filter').addEventListener('change', (e) => {
        sourceFilter = e.target.value;
        applyFilters();
      });
    }
  }

  // Back to the screen's load-in defaults (tabs, sub-tabs, toggles, filters).
  // Called by the shell whenever the player navigates INTO this screen, so
  // leaving a tab and coming back always lands on its default view.
  function reset() {
    activeTab = 'board';
    activeGender = 'M';
    starFilter = 0;
    sourceFilter = 'All';
    classRankDiv = null;
  }

  UI.screens.recruiting = { render, reset };
})();
