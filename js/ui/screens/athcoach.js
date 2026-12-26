/*
 * XC Dynasty - Athlete Career, Phase 5: the Coach screen.
 *
 *   - Your coach, your relationship and what drives it, and what it does
 *     for you (season board, development, scholarship, talk odds)
 *   - Ten talks you can start (one a week)
 *   - Your season goal and scholarship
 *   - A coaching change: stay or enter the transfer portal
 *   - The portal: offers from every division, commit or withdraw
 *   - A log of talks and meetings
 * Also: the coach-change pop-up (chained onto UI.athletePopups) and the
 * coach strip on My Runner.
 */
(function () {
  'use strict';
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const esc = (s) => Utils.escapeHtml(String(s == null ? '' : s));
  const Coach = () => window.XCD.engine.AthleteCoach;
  const Portal = () => window.XCD.engine.AthletePortal;
  const AC = () => window.XCD.data.ATHLETE_CAREER;
  const money = (n) => (n ? `$${Math.round(n).toLocaleString()}` : '—');
  // Aid reads the same here as on the recruiting board.
  const aidLabel = (o) => window.XCD.engine.AthleteRecruiting.offerLabel(o);
  const sign = (n) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)}`;

  function save(game) {
    if (UI.markChanged) UI.markChanged(); // the screen redraws when the pop-up closes
    try { window.XCD.engine.SaveManager.autoSave(game); } catch (e) { /* best-effort */ }
  }

  function resultModal(icon, title, text, lines, after) {
    UI.showModal(`
      <div class="ac-popup-hero">${icon}</div>
      <h2 style="text-align:center;">${esc(title)}</h2>
      <p class="ac-dtext ac-dresult">${esc(text)}</p>
      ${lines && lines.length ? `<div class="chip-row" style="justify-content:center;">${lines.map((l) => `<span class="soft-chip">${esc(l)}</span>`).join('')}</div>` : ''}
      <button class="btn primary" data-cresult-close style="width:100%; margin-top:12px;">Continue</button>`, (modal) => {
      modal.querySelector('[data-cresult-close]').addEventListener('click', () => { UI.closeModal(); if (after) after(); else UI.renderShell(); });
    });
  }

  /* ---------------- coach change ---------------- */
  function decide(game, choice) {
    const r = Coach().decideChange(game, choice);
    if (!r.ok) { UI.toast(r.message, 'error'); return; }
    save(game);
    resultModal(choice === 'portal' ? '🔁' : '🤝', choice === 'portal' ? 'Into the portal' : 'You are staying', r.text, [], () => {
      if (choice === 'portal') UI.navigate('athcoach'); else UI.renderShell();
    });
  }

  function changeCard(game) {
    const ch = Coach().state(game).change;
    if (!ch || ch.decided) return '';
    return `<div class="card ac-decision ac-change">
      <div class="card-title"><h2>🧢 Your coach is gone</h2></div>
      <div>${esc(ch.oldName)} is out.${ch.newName ? ` ${esc(ch.newName)} takes over.` : ' The school is searching for a replacement.'}
      You can stay and start over with the new staff, or enter the transfer portal and see who wants you. Programs from every division can make offers.</div>
      <div class="chip-row" style="margin-top:10px;">
        <button class="btn primary" data-change="stay">🤝 Stay</button>
        <button class="btn" data-change="portal">🔁 Enter the transfer portal</button>
      </div>
      <div class="ac-note" style="margin-top:6px;">${ch.window === 'summer' ? 'The window runs through the summer weeks; a commit moves you right away.' : 'The window runs until Week 20; a commit moves you at the start of next season.'}</div>
    </div>`;
  }

  UI.athleteCoachChange = function (game) {
    const C = Coach();
    const ch = C && C.state(game).change;
    if (!ch || ch.decided) return false;
    C.markChangeShown(game);
    UI.showModal(`
      <div class="ac-popup-hero">🧢</div>
      <h2 style="text-align:center;">Your coach is gone</h2>
      <p class="ac-dtext">${esc(ch.oldName)} is out.${ch.newName ? ` ${esc(ch.newName)} takes over.` : ' The search for a replacement is on.'} Stay and start over with the new staff, or enter the transfer portal?</p>
      <div class="ac-dchoices">
        <button class="ac-dchoice" data-pchange="stay"><b>🤝 Stay</b><span class="ac-note">Loyalty earns credit with the new staff.</span></button>
        <button class="ac-dchoice" data-pchange="portal"><b>🔁 Enter the transfer portal</b><span class="ac-note">Offers from every division over the next week or two. You can still withdraw.</span></button>
      </div>`, (modal) => {
      modal.querySelectorAll('[data-pchange]').forEach((b) => b.addEventListener('click', () => decide(game, b.dataset.pchange)));
    });
    return true;
  };

  // A notice from the coach (the Week 17 review, a raise): shown once.
  UI.athleteCoachNotice = function (game) {
    const n = Coach() && Coach().pendingNotice(game);
    if (!n) return false;
    if (n.kind === 'lastditch') return lastDitchModal(game, n);
    Coach().markNotice(game, n.id);
    save(game);
    resultModal(n.icon || '🧢', n.title, n.text, n.lines, () => {
      UI.closeModal();
      setTimeout(() => { if (!document.getElementById('active-modal') && UI.athletePopups) UI.athletePopups(game); }, 150);
    });
    return true;
  };

  // The coach tries to keep you: stay (out of the portal) or keep shopping.
  // Closed without an answer, it comes back next week while you are in the
  // portal.
  function lastDitchModal(game, n) {
    UI.showModal(`
      <div class="ac-popup-hero">${n.icon}</div>
      <h2 style="text-align:center;">${esc(n.title)}</h2>
      <p class="ac-dtext">${esc(n.text)}</p>
      <div class="chip-row" style="justify-content:center;">${n.lines.map((l) => `<span class="soft-chip">${esc(l)}</span>`).join('')}</div>
      <div class="ac-dchoices">
        <button class="ac-dchoice" data-ld="stay"><b>🤝 Take the offer and stay</b><span class="ac-note">You leave the portal and keep everything above.</span></button>
        <button class="ac-dchoice" data-ld="go"><b>🔁 Keep shopping</b><span class="ac-note">Stay in the portal and see what the offers bring.</span></button>
      </div>`, (modal) => {
      modal.querySelectorAll('[data-ld]').forEach((b) => b.addEventListener('click', () => {
        const r = Coach().answerLastDitch(game, n.id, b.dataset.ld === 'stay');
        save(game);
        if (!r.ok) { UI.closeModal(); UI.toast(r.message, 'error'); UI.renderShell(); return; }
        resultModal(b.dataset.ld === 'stay' ? '🤝' : '🔁', b.dataset.ld === 'stay' ? 'You are staying' : 'Still in the portal', r.text, r.lines);
      }));
    });
    return true;
  }

  const basePopups = UI.athletePopups;
  UI.athletePopups = function (game) {
    if (game && game.athleteCareer && game.athleteCareer.coach && UI.state.currentScreen !== 'racecenter') {
      const ch = game.athleteCareer.coach.change;
      if (ch && !ch.decided && !ch.shown) return UI.athleteCoachChange(game);
      if (Coach() && Coach().pendingNotice(game)) return UI.athleteCoachNotice(game);
    }
    return basePopups ? basePopups(game) : false;
  };

  /* ---------------- the portal ---------------- */
  // Enter the portal on your own (Phase 6).
  function entryCard(game) {
    const st = Portal().canEnter(game);
    const ac = game.athleteCareer;
    const past = (ac.transfers || []).map((t) => `<div class="ac-note">${t.y}: ${esc(t.from)}${t.to ? ` → ${esc(t.to)}` : ''} · ${esc(t.reason)} · ${esc(t.outcome)}</div>`).join('');
    // The option disappears while the portal is closed (only your history stays).
    if (!st.ok && st.closed) return past ? `<div class="card ac-portal-entry"><div class="card-title"><h2>🔁 Portal History</h2></div>${past}</div>` : '';
    return `<div class="card ac-portal-entry"><div class="card-title"><h2>🔁 Transfer Portal</h2><span class="soft-chip">${st.ok ? 'Open' : 'Closed'}</span></div>
      <div class="ac-pe-text">Programs from every division can make you an offer: DI, DII or DIII. ${st.ok ? (st.window === 'summer' ? 'Commit in the summer window and you move right away.' : 'Commit after nationals and you move at the start of next season.') : ''}</div>
      ${st.ok ? `<div class="ac-pe-foot"><button class="btn" data-penter>Enter the transfer portal</button><span class="ac-note">You see what entering costs before you commit to it.</span></div>` : `<div class="ac-note ac-pe-reason">${esc(st.reason)}</div>`}
      ${past ? `<div class="ac-sub-title">Your portal history</div>${past}` : ''}</div>`;
  }

  function enterPortal(game) {
    const st = Portal().canEnter(game);
    if (!st.ok) { UI.toast(st.reason, 'error'); return; }
    UI.showModal(`
      <div class="ac-popup-hero">🔁</div>
      <h2 style="text-align:center;">Enter the transfer portal?</h2>
      <p class="ac-dtext">Offers come in over the next week or two from programs that have room for you. You can still withdraw, but entering has a cost:</p>
      <ul class="ac-list">${st.consequences.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>
      <button class="btn primary" id="pe-yes" style="width:100%; margin-top:10px;">Enter the portal</button>
      <button class="btn" data-modal-close style="width:100%; margin-top:8px;">Stay put</button>`, (modal) => {
      modal.querySelector('#pe-yes').addEventListener('click', () => {
        const r = Portal().enter(game);
        if (!r.ok) { UI.toast(r.message, 'error'); return; }
        save(game);
        resultModal('🔁', 'You are in the portal', `${r.offers} program${r.offers === 1 ? '' : 's'} reached out right away.`, r.lines, () => {
          UI.closeModal();
          // A last-ditch offer from the coach follows, if they made one.
          if (!(r.lastDitch && UI.athleteCoachNotice(game))) UI.renderShell();
        });
      });
    });
  }

  // The bill after aid at a portal school (Phase 5).
  function billFact(o, fact) {
    const Money = window.XCD.engine.AthleteMoney;
    const sch = Money && UI.state.game.getSchool(o.schoolId);
    if (!sch) return '';
    const b = Money.billFor(sch, Money.aidOf(o.scholarship));
    return fact('Bill', b.owed ? money(b.owed) : 'Covered', b.owed ? 'a semester after aid' : 'full scholarship');
  }

  function portalCard(game) {
    const v = Portal().view(game);
    if (!v) return '';
    const AC_ = AC();
    if (v.committed) {
      return `<div class="card ac-portal"><div class="card-title"><h2>🔁 Transfer portal</h2><span class="soft-chip">Committed</span></div>
        <div>You are committed to <b>${esc(v.committed.school)}</b> (${esc(v.committed.division)}). You move at the start of next season.</div></div>`;
    }
    const div = UI.state.portalDiv || 'all';
    const shown = v.offers.filter((o) => div === 'all' || o.division === div);
    const divs = ['all'].concat(['DI', 'DII', 'DIII'].filter((d) => v.offers.some((o) => o.division === d)));
    const fact = (label, value, sub) => `<div class="ac-po-fact"><span class="ac-po-label">${label}</span><b>${value}</b>${sub ? `<span class="ac-note">${sub}</span>` : ''}</div>`;
    const cards = shown.map((o) => `
      <div class="ac-po-card">
        <div class="ac-po-head">
          <div><div class="ac-po-name">${esc(o.school)}</div>
            <div class="ac-note">${esc(o.division)}${o.conference ? ` · ${esc(o.conference)}` : ''} · prestige ${o.prestige}</div></div>
          ${o.fit != null ? `<div class="ac-po-fit" title="How well this program fits what you said you wanted"><b>${o.fit}</b><span>fit</span></div>` : ''}
        </div>
        <div class="ac-po-facts">
          ${fact('Spot', `#${o.spot}`, esc(AC_.depthRole(o.spot).label))}
          ${fact('Aid', esc(aidLabel(o)))}
          ${billFact(o, fact)}
          ${fact('NIL', o.nil ? `${money(o.nil)}` : 'None', o.nil ? 'a year' : '')}
          ${fact('Coach', esc(o.coachName))}
        </div>
        <button class="btn primary ac-po-commit" data-pcommit="${o.schoolId}">Commit to ${esc(o.school)}</button>
      </div>`).join('');
    return `<div class="card ac-portal"><div class="card-title"><h2>🔁 Transfer portal</h2><span class="soft-chip">${v.weeksLeft ? `${v.weeksLeft} wk left` : 'Last week'}</span></div>
      <div class="ac-note ac-po-intro">Reason: ${esc(v.reason)}. Offers can keep coming in. ${v.window === 'summer' ? 'Commit and you move right away.' : 'Commit and you move at the start of next season.'} If you don't commit, you stay.</div>
      <div class="chip-row ac-portal-divs">${divs.map((d) => `<button class="btn small ${d === div ? 'primary' : ''}" data-pdiv="${d}">${d === 'all' ? `All (${v.offers.length})` : d}</button>`).join('')}</div>
      <div class="ac-po-grid">${cards || '<div class="ac-note">No offers yet.</div>'}</div>
      <div class="ac-po-foot"><button class="btn ac-po-withdraw" data-pwithdraw>Withdraw and stay</button><span class="ac-note">You keep your spot and everything you have here.</span></div></div>`;
  }

  /* ---------------- the relationship ---------------- */
  function relCard(sum) {
    const drivers = sum.drivers.filter((d) => d.value).map((d) => `<div class="ac-driver"><span>${esc(d.label)}</span><b class="${d.value > 0 ? 'pos' : 'neg'}">${sign(Math.round(d.value))}</b></div>`).join('');
    const effects = [
      `Season board: <b>${sign(sum.bias)}</b> points for the Top 7${sum.caseIn ? ' (your case landed)' : ''}`,
      `Development: <b>${sign(sum.dev)}%</b> from a plan built around you`,
      sum.blessed ? 'Your own plan has the coach\'s blessing this month' : null,
      sum.skipNext ? 'You rest through the next invitational' : null
    ].filter(Boolean).map((t) => `<li>${t}</li>`).join('');
    return `<div class="card"><div class="card-title"><h2>🤝 Your Relationship</h2><span class="soft-chip" style="color:${sum.label.color}">${esc(sum.label.label)}</span></div>
      <div class="ac-rating"><div class="ac-rating-head"><span>Coach relationship</span><b>${sum.rel}</b></div>${UI.meter(sum.rel)}</div>
      <div class="ac-rating" style="margin-top:8px;"><div class="ac-rating-head"><span>Their read on your buy-in</span><b>${sum.buyIn}</b></div>${UI.meter(sum.buyIn)}</div>
      ${sum.doghouse ? '<div class="ac-warn" style="margin-top:8px;">🐶 You are in the doghouse. The coach is burying you on the season board until things improve.</div>' : ''}
      <div class="ac-sub-title">What moves it each week</div>
      ${drivers || '<div class="ac-note">Nothing unusual. It drifts with how training and racing go.</div>'}
      <div class="ac-note" style="margin-top:4px;">It also follows your racing, your health, your morale and the coach's own style.</div>
      <div class="ac-sub-title">What it does for you</div>
      <ul class="ac-list">${effects}<li>Better odds on every talk below, and on scholarship money at the end of the year</li></ul></div>`;
  }

  function talksCard(game, sum) {
    const items = AC().COACH_TALKS.map((t) => {
      const st = Coach().talkStatus(game, t.key);
      return `<button class="ac-choice ac-talk${st.ok ? '' : ' disabled'}" data-talk="${t.key}" ${st.ok ? '' : 'disabled'}>
        <b>${t.icon} ${esc(t.label)}${st.ok ? `<span class="ac-odds">${Math.round(st.odds * 100)}%</span>` : ''}</b>
        <span>${esc(t.desc)}</span>
        ${st.ok ? '' : `<span class="ac-why">${esc(st.reason)}</span>`}
      </button>`;
    }).join('');
    return `<div class="card"><div class="card-title"><h2>💬 Talk to ${esc(sum.coach ? sum.coach.short : 'your coach')}</h2><span class="soft-chip">${sum.talkedThisWeek ? 'Talked this week' : '1 talk a week'}</span></div>
      <div class="ac-note" style="margin-bottom:8px;">The percentage is your chance it goes your way. A strong relationship and a coach who is good with people raise it.</div>
      <div class="ac-choices">${items}</div></div>`;
  }

  // The coach's promises: open ones, and how past ones turned out.
  function promiseList(sum) {
    const P = AC().COACH_PROMISES;
    const mark = { open: '⏳', kept: '✅', broken: '💔', void: '—' };
    const rows = (sum.promises || []).map((p) => `<div class="ac-note">${mark[p.status] || ''} ${p.y}: "${esc(p.text)}" <span>${p.status === 'open' ? `(due: ${esc((P[p.key] || {}).due || 'later')})` : esc(p.note || '')}</span></div>`).join('');
    const pers = sum.coach && sum.coach.personality;
    return `<div class="ac-sub-title">Promises</div>${rows || '<div class="ac-note">Your coach may promise you something at the preseason meeting.</div>'}${pers ? `<div class="ac-note">${pers.icon} ${esc(pers.label)}: ${esc(pers.desc)}</div>` : ''}`;
  }

  function goalCard(sum) {
    const g = sum.goal;
    const past = sum.goalLog.map((x) => `<div class="ac-note">${x.year}: ${esc(x.label)} ${x.met ? '✅' : '❌'} <span>(${esc(x.progress)})</span></div>`).join('');
    return `<div class="card"><div class="card-title"><h2>🎯 Goal, Promises and Aid</h2></div>
      ${g ? `<div><b>${esc(g.label)}</b> ${g.met ? '✅' : ''}</div><div class="ac-note">${esc(g.progress)}</div>` : '<div class="ac-note">Your coach sets a season goal with you in the first weeks of the season.</div>'}
      ${past ? `<div class="ac-sub-title">Past goals</div>${past}` : ''}
      ${promiseList(sum)}
      <div class="ac-sub-title">Your aid</div>
      <div>${esc(sum.scholarship ? aidLabel(sum) : 'None')}${sum.nil ? ` · ${money(sum.nil)} NIL a year` : ''}</div>
      <div class="ac-note">Hit your goal with a strong relationship and the end-of-season meeting can raise it. In the doghouse at season's end, you can lose it.</div></div>`;
  }

  function logCard(game, sum) {
    const life = window.XCD.engine.AthleteLife.state(game);
    const meets = life.history.filter((h) => h.kind === 'coach').map((h) => ({ y: h.y, w: h.w, icon: h.icon, title: h.title, text: `${h.auto ? '🤷 ' : '→ '}${h.choice}. ${h.text}`, lines: h.lines }));
    const talks = sum.log.map((h) => ({ y: h.y, w: h.w, icon: h.icon, title: h.title, text: `${h.win ? '✅' : '❌'} ${h.text}`, lines: h.lines }));
    const all = meets.concat(talks).sort((a, b) => (b.y - a.y) || (b.w - a.w)).slice(0, 16);
    return `<div class="card"><div class="card-title"><h2>🗒️ Talks and Meetings</h2></div>
      ${all.length ? all.map((d) => `<div class="ac-hist"><div><b>${d.icon || '•'} ${esc(d.title)}</b> <span class="ac-note">${d.y} · Wk ${d.w}</span></div><div class="ac-note">${esc(d.text)}</div>${d.lines && d.lines.length ? `<div class="ac-note">${d.lines.map(esc).join(' · ')}</div>` : ''}</div>`).join('') : '<div class="ac-note">Your coach calls meetings through the season: goals, a midseason review, the championship call, the end-of-season meeting, and more.</div>'}</div>`;
  }

  function tile(label, value, sub) {
    return `<div class="stat-tile"><div class="label">${label}</div><div class="value ac-tile-val">${value}</div><div class="sub">${sub}</div></div>`;
  }

  function render(container) {
    const game = UI.state.game;
    const C = Coach();
    if (!C || !C.active(game)) {
      container.innerHTML = `${UI.screenTitle('Coach')}<div class="card"><div class="ac-note">${game.getPlayerAthlete() ? 'Your college coach shows up here once you are on campus.' : 'Your running career is over.'}</div></div>`;
      return;
    }
    const sum = C.summary(game);
    container.innerHTML = `
      <div class="screen-header">${UI.screenTitle('Coach', Utils.formatDate(game.week, game.year))}</div>
      <div class="ac-coach-top">${changeCard(game)}${portalCard(game)}${!Portal().view(game) && Portal().canEnter(game).ok ? entryCard(game) : ''}${UI.athleteDecisionCard ? UI.athleteDecisionCard(game) : ''}</div>
      <div class="grid cols-4" style="margin-bottom:14px;">
        ${tile('Head Coach', sum.coach ? esc(sum.coach.name) : 'Vacant', sum.coach ? `<span title="${esc(sum.coach.personality.desc)}">${sum.coach.personality.icon} ${esc(sum.coach.personality.label)}</span> · ${esc(sum.coach.philosophy || '')}` : 'the search is on')}
        ${tile('Relationship', `${sum.rel}`, `<span style="color:${sum.label.color}">${esc(sum.label.label)}</span>`)}
        ${tile('Buy-in', `${sum.buyIn}`, 'how they read your training')}
        ${tile('Season Goal', sum.goal ? esc(sum.goal.label) : '—', sum.goal ? esc(sum.goal.progress) : 'set at the preseason meeting')}
      </div>
      <div class="grid cols-2">
        <div>${relCard(sum)}${goalCard(sum)}</div>
        <div>${talksCard(game, sum)}${Portal().view(game) || Portal().canEnter(game).ok ? '' : entryCard(game)}${logCard(game, sum)}</div>
      </div>`;
    const on = (sel, fn) => container.querySelectorAll(sel).forEach((el) => el.addEventListener('click', () => fn(el)));
    on('[data-change]', (b) => decide(game, b.dataset.change));
    on('[data-penter]', () => enterPortal(game));
    on('[data-pdiv]', (b) => { UI.state.portalDiv = b.dataset.pdiv; render(container); });
    on('[data-talk]', (b) => {
      const def = AC().COACH_TALKS.find((t) => t.key === b.dataset.talk);
      const r = C.talk(game, b.dataset.talk);
      if (!r.ok) { UI.toast(r.message, 'error'); return; }
      save(game);
      resultModal(def.icon, `${def.label}: ${r.win ? 'it went your way' : 'no luck'}`, r.text, r.lines);
    });
    on('[data-pcommit]', (b) => {
      const offer = Portal().view(game).offers.find((o) => o.schoolId === b.dataset.pcommit);
      if (!offer) return;
      UI.showModal(`
        <div class="ac-popup-hero">✍️</div>
        <h2 style="text-align:center;">Commit to ${esc(offer.school)}?</h2>
        <p class="ac-dtext" style="text-align:center;">${esc(offer.division)} · #${offer.spot} on their roster · ${esc(aidLabel(offer))}${offer.nil ? ` · ${money(offer.nil)} NIL` : ''}. This is final.</p>
        <button class="btn primary" id="pc-yes" style="width:100%;">Commit</button>
        <button class="btn" data-modal-close style="width:100%; margin-top:8px;">Not yet</button>`, (modal) => {
        modal.querySelector('#pc-yes').addEventListener('click', () => {
          const r = Portal().commit(game, offer.schoolId);
          if (!r.ok) { UI.toast(r.message, 'error'); return; }
          save(game);
          resultModal('✍️', `Committed to ${offer.school}`, r.now ? `You transfer to ${offer.school} right away.` : `You transfer to ${offer.school} at the start of next season.`, [aidLabel(offer)].concat(offer.nil ? [`${money(offer.nil)} NIL`] : []));
        });
      });
    });
    on('[data-pwithdraw]', () => {
      const r = Portal().withdraw(game);
      if (!r.ok) { UI.toast(r.message, 'error'); return; }
      save(game);
      UI.toast('You pulled your name from the portal.', 'success');
      UI.renderShell();
    });
    on('[data-decide]', () => UI.athleteDecision(game));
  }

  // The coach strip on My Runner.
  UI.athleteCoachStrip = function (game) {
    const C = Coach();
    if (!C || !C.active(game)) return '';
    const sum = C.summary(game);
    return `<div class="card ac-life-strip ac-coach-strip">
      <div><span class="ac-note">Coach</span><b>${esc(sum.coach ? sum.coach.short : 'Vacant')}</b></div>
      <div><span class="ac-note">Relationship</span><b style="color:${sum.label.color}">${sum.rel} · ${esc(sum.label.label)}</b></div>
      <div><span class="ac-note">Season board</span><b>${sign(sum.bias)}</b></div>
      <div><span class="ac-note">Goal</span><b>${sum.goal ? esc(sum.goal.label) : '—'}</b></div>
      <button class="btn small" data-go="athcoach">Coach →</button>
    </div>`;
  };

  UI.screens.athcoach = { render };
})();
