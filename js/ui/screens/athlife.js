/*
 * XC Dynasty - Athlete Career, Phase 4: the Life & NIL screen, and the
 * decision pop-up.
 *
 *   - UI.athleteDecision(game): opens the pending dilemma as a modal. A
 *     choice shows its result (and what it changed) before closing.
 *   - A new dilemma opens as a pop-up after the week advances (chained onto
 *     UI.athletePopups); if a race broadcast was showing, it opens the next
 *     time you visit My Runner or Life & NIL.
 *   - The Life & NIL screen: money (balance, income, the ledger), fame and
 *     followers, the NIL shop, active perks, storylines, and past decisions.
 */
(function () {
  'use strict';
  const UI = window.XCD.ui;
  const esc = (s) => window.XCD.core.Utils.escapeHtml(String(s == null ? '' : s));
  const Life = () => window.XCD.engine.AthleteLife;
  const AC = () => window.XCD.data.ATHLETE_CAREER;
  const money = (n) => `$${Math.round(Math.abs(n || 0)).toLocaleString()}`;
  const signed = (n) => `${n < 0 ? '−' : '+'}${money(n)}`;
  const compact = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

  function save(game) {
    if (UI.markChanged) UI.markChanged(); // the screen redraws when the pop-up closes
    try { window.XCD.engine.SaveManager.autoSave(game); } catch (e) { /* best-effort */ }
  }

  // After a decision: redraw whatever screen it was made on (the Coach and
  // Team screens show decision cards too), never a running race broadcast.
  function refresh() {
    if (UI.state.currentScreen !== 'racecenter') UI.renderShell();
  }

  /* ---------------- the decision pop-up ---------------- */
  function choiceBtn(c) {
    const cost = c.cost ? `<span class="ac-cost">${money(c.cost)}</span>` : c.deal ? `<span class="ac-cost ac-gain">+${money(c.deal)}</span>` : '';
    const pc = (c.pros || []).map((t) => `<span class="pc pro">+ ${esc(t)}</span>`).join('') + (c.cons || []).map((t) => `<span class="pc con">− ${esc(t)}</span>`).join('');
    const tilt = c.tilt ? `<span class="pc-tilt ${c.tilt.good ? 'good' : 'bad'}">${c.tilt.good ? '🍀' : '⚠️'} ${c.tilt.why.length ? `${esc(c.tilt.why.join(' and '))} ${c.tilt.good ? 'helps' : 'works against you'} here` : c.tilt.good ? 'Odds lean your way' : 'Odds lean against you'}</span>` : '';
    return `<button class="ac-dchoice${c.affordable ? '' : ' disabled'}" data-dchoice="${c.idx}" ${c.affordable ? '' : 'disabled'}>
      <b>${esc(c.label)}${c.risky ? ' <span class="pc-risk">🎲 risky</span>' : ''}</b>${cost}
      ${c.desc ? `<span class="ac-note pc-desc">${esc(c.desc)}</span>` : ''}${pc ? `<span class="pc-row">${pc}</span>` : ''}${tilt}
      ${c.projected != null ? `<span class="ac-exam-proj">📚 Semester about <b>${c.projected.toFixed(2)}</b>${c.warn ? ` <span class="ac-exam-warn">⚠️ ${esc(c.warn)}</span>` : ''}</span>` : ''}
      ${c.affordable ? '' : '<span class="ac-note">Not enough money</span>'}
    </button>`;
  }

  UI.athleteDecision = function (game) {
    const v = Life().pendingView(game);
    if (!v) return false;
    Life().markShown(game);
    // Seeing the decision clears the "Decision waiting" button: however this
    // pop-up closes (a choice, Decide later, the X), the shell redraws so the
    // button goes back to Race or Advance.
    if (UI.markChanged) UI.markChanged();
    const ignored = v.choices[v.ignore];
    UI.showModal(`
      <div class="ac-popup-hero">${v.icon || '🤔'}</div>
      ${v.story ? `<div class="ac-story-tag">📖 ${esc(v.story)}</div>` : ''}
      <h2 style="text-align:center;">${esc(v.title)}</h2>
      <p class="ac-dtext">${esc(v.text)}</p>
      ${v.exam ? `<div class="ac-note ac-exam-note" style="text-align:center;">📝 ${v.exam.kind === 'finals' ? 'Finals' : 'Midterms'} count for a quarter of your semester grade.</div>` : ''}
      <div class="ac-dchoices">${v.choices.map(choiceBtn).join('')}</div>
      ${v.exam && v.exam.hint ? `<div class="ac-note ac-item-hint" style="text-align:center;">💡 ${esc(v.exam.hint)}</div>` : ''}
      <div class="ac-note" style="text-align:center; margin-top:8px;">Undecided when the week advances: <b>${esc(ignored ? ignored.label : 'let it ride')}</b>.</div>
      <button class="btn" data-modal-close style="width:100%; margin-top:8px;">Decide later</button>`, (modal) => {
      modal.setAttribute('data-keep-emoji', '');
      modal.querySelectorAll('[data-dchoice]').forEach((b) => b.addEventListener('click', () => {
        const r = Life().resolve(game, Number(b.dataset.dchoice));
        if (!r.ok) { UI.toast(r.message, 'error'); return; }
        save(game);
        modal.innerHTML = `
          <div class="ac-popup-hero">${v.icon || '🤔'}</div>
          <h2 style="text-align:center;">${esc(v.title)}</h2>
          <p class="ac-dtext ac-dresult">${esc(r.text)}</p>
          ${r.lines.length ? `<div class="chip-row" style="justify-content:center;">${r.lines.map((l) => `<span class="soft-chip">${esc(l)}</span>`).join('')}</div>` : ''}
          <button class="btn primary" data-dresult-close style="width:100%; margin-top:12px;">Continue</button>`;
        modal.querySelector('[data-dresult-close]').addEventListener('click', () => {
          UI.closeModal();
          // Redraw first, so nothing stale (the answered card) sits behind
          // the next pop-up: a last-ditch offer, a bill, an aid review.
          refresh();
          if (UI.state.currentScreen !== 'racecenter' && UI.athleteCoachNotice) UI.athleteCoachNotice(game);
        });
      }));
    });
    return true;
  };

  // Chain onto the recruitment pop-ups (js/ui/screens/athrecruit.js).
  const basePopups = UI.athletePopups;
  UI.athletePopups = function (game) {
    if (basePopups && basePopups(game)) return true;
    if (!game || !game.isAthlete || !game.isAthlete() || !Life().active(game)) return false;
    if (UI.state.currentScreen === 'racecenter') return false;
    const s = game.athleteCareer.social;
    // The champion's interview waits for the title's own celebration pop-up.
    const MS = window.XCD.engine.AthleteMilestones;
    if (s && s.pending && s.pending.key === 'champ_interview' && MS && MS.pending(game).length) return false;
    if (s && s.pending && !s.pending.shown) return UI.athleteDecision(game);
    return false;
  };

  UI.athleteDecisionUnseen = function (game) {
    const s = game && game.athleteCareer && game.athleteCareer.social;
    return !!(s && s.pending && !s.pending.shown && Life().active(game));
  };

  // A decision that arrived during a race broadcast opens on the next visit,
  // in its place in the pop-up queue (after an injury, a coach notice...).
  UI.athleteDecisionCatchUp = function (game) {
    const s = game && game.athleteCareer && game.athleteCareer.social;
    if (!s || !s.pending || s.pending.shown || document.getElementById('active-modal')) return;
    setTimeout(() => { if (!document.getElementById('active-modal')) UI.athletePopups(game); }, 0);
  };

  // The decision card shown on My Runner and Life & NIL.
  UI.athleteDecisionCard = function (game) {
    const v = Life().pendingView(game);
    if (!v) return '';
    return `<div class="card ac-decision" data-keep-emoji>
      <div class="card-title"><h2>${v.icon || '🤔'} ${esc(v.title)}</h2><button class="btn small primary" data-decide>Decide</button></div>
      ${v.story ? `<div class="ac-story-tag">📖 ${esc(v.story)}</div>` : ''}
      <div class="ac-note">${esc(v.text)}</div>
    </div>`;
  };

  // The money and fame strip on My Runner.
  UI.athleteLifeStrip = function (game) {
    if (!Life().active(game)) return '';
    const m = Life().summary(game);
    return `<div class="card ac-life-strip">
      <div><span class="ac-note">Bank</span><b class="c-money">${money(m.balance)}</b></div>
      <div><span class="ac-note">Fame</span><b class="c-fame">⭐ ${m.fame}</b></div>
      <div><span class="ac-note">Followers</span><b><span class="c-fol">${compact(m.followers)}</span>${m.weekGain ? ` <span class="ac-trend ${m.weekGain > 0 ? 'up' : 'down'}">${m.weekGain > 0 ? '▲' : '▼'}${compact(Math.abs(m.weekGain))}</span>` : ''}</b></div>
      <div><span class="ac-note">NIL a week</span><b class="c-nil">${money(m.weeklyContract + m.brandWeekly)}</b></div>
      <button class="btn small" data-go="athlife">Life &amp; NIL →</button>
    </div>`;
  };

  /* ---------------- the screen ---------------- */
  function tile(label, value, sub) {
    return `<div class="stat-tile"><div class="label">${label}</div><div class="value ac-tile-val">${value}</div><div class="sub">${sub}</div></div>`;
  }

  // Phone colour: each product sits in a category (race, school, recovery,
  // mind, life) with its own tint, a matching line icon, and a coloured tag.
  const SHOP_CAT = {
    spikes: 'race', gpswatch: 'race', tent: 'race', altitude: 'race',
    tutor: 'school', examprep: 'school', acadcoach: 'school', laptop: 'school',
    physio: 'recovery', nutrition: 'recovery', coldplunge: 'recovery', supps: 'recovery',
    psych: 'mind',
    apartment: 'life', car: 'life', family: 'life', watch: 'life', donate: 'life', dog: 'life', designer: 'life'
  };
  const CAT_LABEL = { race: 'Race day', school: 'School', recovery: 'Recovery', mind: 'Mindset', life: 'Lifestyle' };
  const phone = () => UI.isMobile() && UI.lineIcon;
  const head = (icon, text, cls) => (phone()
    ? `<span class="ac-h-ico ${cls}" data-keep-emoji>${icon}</span>${text}`
    : text);

  function shopCard(game) {
    const items = AC().NIL_SHOP.map((it) => {
      const st = Life().shopStatus(game, it.key);
      const dur = it.duration === 'forever' ? 'Yours to keep' : it.duration === 'season' ? 'Through nationals' : it.duration === 'year' ? 'Until next season' : it.duration === 'semester' ? 'This semester' : it.duration === 'untilUsed' ? 'Your next exam' : it.duration ? `${it.duration} weeks` : 'One time';
      const cat = SHOP_CAT[it.key] || 'life';
      return `<div class="ac-shop-item${st.owned ? ' owned' : ''}" data-cat="${cat}">
        <div class="ac-shop-head"><span class="ac-shop-icon" data-keep-emoji>${it.icon}</span><b>${esc(it.label)}</b><span class="ac-cost">${money(it.price)}</span></div>
        <div class="ac-note">${esc(it.desc)}</div>
        <div class="ac-shop-foot"><span class="ac-note">${phone() ? `<span class="ac-cat">${CAT_LABEL[cat]}</span> · ` : ''}${dur}</span>
          ${st.ok ? `<button class="btn small primary" data-buy="${it.key}">Buy</button>` : `<span class="soft-chip">${esc(st.reason)}</span>`}</div>
      </div>`;
    }).join('');
    return `<div class="card"><div class="card-title"><h2>${phone() ? head('🛍️', 'Spend It', 'c-gold') : '🛍️ Spend It'}</h2></div>
      <div class="ac-note" style="margin-bottom:8px;">NIL money is yours. Spend it on things that help you run, study or feel better, or save it.</div>
      <div class="ac-shop">${items}</div></div>`;
  }

  // The social feed: what moved your following, and why it grows.
  function socialCard(game, m) {
    const g = m.growth || {};
    const mo = m.momentum || 0;
    const moTxt = mo > 0.35 ? '🔥 Hot streak: growing fast' : mo > 0.1 ? '📈 Trending up' : mo < -0.35 ? '🥶 In a slump: growth stalls' : mo < -0.1 ? '📉 Cooling off' : '➖ Steady';
    const why = [
      g.generational ? '⭐ Generational talent: the world watches you grow (+70%)' : null,
      g.stars >= 5 ? '★★★★★ Five-star buzz (+30%)' : g.stars === 4 ? '★★★★ Four-star buzz (+12%)' : 'Results build your name: wins, records, titles',
      m.nilEligible ? '💼 Brands can sign you (NIL)' : `💼 NIL deals open up at ${g.stars >= 4 ? 30 : 42} fame${g.stars >= 5 ? '' : ' (or a 5-star rating)'}`
    ].filter(Boolean);
    const feed = (m.feed || []).map((f) => `<div class="ac-feed-row"><span class="ac-feed-ico">${f.icon}</span><span class="ac-feed-txt">${esc(f.text)}<span class="ac-note"> · ${f.y} Wk ${f.w}</span></span>${f.delta > 0 ? `<span class="ac-trend up">+${compact(f.delta)}</span>` : ''}</div>`).join('');
    return `<div class="card"><div class="card-title"><h2>${phone() ? head('📱', 'Social', 'c-pink') : '📱 Social'}</h2><span class="soft-chip">${esc(moTxt)}</span></div>
      <div class="ac-note">${why.map((w) => (w.startsWith('⭐') ? `<span data-keep-emoji class="gen-mark" title="Generational talent">⭐</span>${esc(w.slice(1))}` : esc(w))).join(' · ')}. Injuries, bad races and weeks without racing slow your growth; a quiet name slowly loses followers.</div>
      <div class="ac-note" style="margin-top:4px;">Peak: <span class="c-fol">${compact(m.peakFollowers || m.followers)}</span> followers</div>
      <div class="ac-feed">${feed || '<div class="ac-note">Race well and people will start to notice.</div>'}</div></div>`;
  }

  function moneyCard(game, m) {
    const rec = Object.entries(m.recurring || {}).map(([k, v]) => `<tr><td>${esc(k)} <span class="ac-note">this season</span></td><td class="num">${signed(v)}</td></tr>`).join('');
    const rows = m.tx.map((t) => `<tr><td><span class="ac-note">${t.y} · Wk ${t.w}</span> ${esc(t.label)}</td><td class="num ${t.amount < 0 ? 'neg' : 'pos'}">${signed(t.amount)}</td></tr>`).join('');
    const last = m.lastYear && m.lastYear.year && (m.lastYear.earned || m.lastYear.spent) ? `<div class="ac-note" style="margin-top:6px;">Last season (${m.lastYear.year}): earned ${money(m.lastYear.earned)}, spent ${money(m.lastYear.spent)}.</div>` : '';
    return `<div class="card"><div class="card-title"><h2>${phone() ? head('💵', 'Money', 'c-green') : '💵 Money'}</h2><span class="soft-chip c-money">${money(m.balance)}</span></div>
      <div class="ac-note">${m.contractNil ? `Your contract pays ${money(m.contractNil)} a year in NIL, about ${money(m.contractNil / 21)} a week while you're on campus.` : 'No NIL in your contract. Deals and brand money still come your way as your fame grows.'}
      ${m.brandWeekly ? ` Brand deals add ${money(m.brandWeekly)} a week.` : m.nilEligible ? ' Brand deals start paying weekly at 35 fame.' : ' Brands sign only the elite: five-stars, generational talents, and runners whose results have made them famous.'}</div>
      <table class="data ac-ledger" style="margin-top:8px;"><tbody>${rec}${rows || '<tr><td class="ac-note">Nothing yet.</td><td></td></tr>'}</tbody></table>
      ${last}</div>`;
  }

  // School and work (Phase 5): the next bill after aid, what's owed, the
  // campus job, the summer plan, and how your aid has moved.
  function schoolCard(game) {
    const Money = window.XCD.engine.AthleteMoney;
    const v = Money && Money.view(game);
    if (!v) return '';
    const nb = v.next;
    const billTile = v.inCollege && nb
      ? tile('Next bill', nb.owed ? money(nb.owed) : 'Covered', `${nb.term === 'fall' ? 'Fall' : 'Spring'} · Week ${nb.week}${nb.aid ? ` · ${nb.aid}% aid on ${money(nb.bill)}` : ` · ${money(nb.bill)}, no aid`}`)
      : tile('School bill', '—', 'starts your freshman fall');
    const owedTile = tile('Owed', v.billOwed ? money(v.billOwed) : '$0', v.billOwed ? 'paid by your job first' : 'nothing owed');
    const js = v.job.status;
    const job = v.inCollege ? `<div class="ac-job${v.job.on ? ' on' : ''}" id="ac-job">
        <div><b>💼 Campus job</b> <span class="ac-note">${money(v.job.pay)} a week · 20% of your week · +1 fatigue</span>
          <div class="ac-note">${v.job.forced ? `You're on the schedule until your bill is paid (${money(v.billOwed)} left).` : v.job.on ? 'You chose to work. Pay goes to your account.' : 'Optional: extra money for less study, running and social time.'}${v.job.weeksThisYear ? ` ${v.job.weeksThisYear} week${v.job.weeksThisYear === 1 ? '' : 's'} worked this season.` : ''}</div>
          ${js.warn && !v.job.forced ? `<div class="ac-warn" style="margin-top:4px;">⚠️ ${esc(js.warn)}</div>` : ''}</div>
        ${v.job.forced ? '<span class="soft-chip">🔒 Required</span>' : `<button class="btn small ${v.job.on ? '' : 'primary'}" data-job="${v.job.on ? 'off' : 'on'}">${v.job.on ? 'Quit' : 'Take the job'}</button>`}
      </div>` : '';
    const summer = v.summerOpen ? `<div class="ac-sub-title">☀️ Summer plan</div>
      <div class="ac-choices ac-summer">${v.plans.map((p) => {
        const on = (v.summer ? v.summer.key : 'train') === p.key;
        return `<button class="ac-choice${on ? ' selected' : ''}${p.status.ok ? '' : ' disabled'}" data-summer="${p.key}" ${p.status.ok ? '' : `disabled title="${esc(p.status.reason)}"`}>
          <b>${p.icon} ${esc(p.label)}${on ? ' <span class="soft-chip">Current</span>' : ''}</b><span>${esc(p.desc)}</span>
          ${p.status.ok ? '' : `<span class="ac-note">${esc(p.status.reason)}</span>`}</button>`;
      }).join('')}</div>
      <div class="ac-note">Summer pay arrives before the fall bill and pays anything still owed first.</div>` : '';
    const bills = v.bills.length ? `<div class="ac-sub-title">Bills</div>${v.bills.map((b) => `<div class="attr-row"><span class="attr-name">${b.y} ${b.term === 'fall' ? 'Fall' : 'Spring'} · ${esc(b.school)}</span><span>${b.owed ? money(b.owed) : 'Covered'}${b.short ? ` <span class="ac-bad">(${money(b.short)} short)</span>` : ''}</span></div>`).join('')}` : '';
    const aid = v.aidHistory.length ? `<div class="ac-sub-title">Your aid</div>${v.aidHistory.map((h) => `<div class="attr-row"><span class="attr-name">${h.year}${h.why ? ` · ${esc(h.why)}` : ''}</span><span>${h.from == null ? '' : `${h.from}% → `}${h.to}%</span></div>`).join('')}` : '';
    return `<div class="card" id="ac-school"><div class="card-title"><h2>${phone() ? head('🎓', 'School &amp; Work', 'c-blue') : '🎓 School &amp; Work'}</h2>${v.inCollege ? `<span class="soft-chip">${v.aid >= 100 ? 'Full ride' : v.aid ? `${v.aid}% aid` : 'No aid'}</span>` : ''}</div>
      <div class="grid cols-2" style="margin-bottom:8px;">${billTile}${owedTile}</div>
      ${job}${summer}${bills}${aid}</div>`;
  }

  function perksCard(m) {
    if (!m.perks.length) return '';
    return `<div class="card"><div class="card-title"><h2>${phone() ? head('✨', 'Active', 'c-gold') : '✨ Active'}</h2></div>
      ${m.perks.map((p) => `<div class="ac-perk"><span>${p.item ? p.item.icon : '✨'} ${esc(p.item ? p.item.label : p.key)}</span><span class="ac-note">${p.weeksLeft == null ? 'owned' : `${p.weeksLeft} wk left`}</span></div>`).join('')}</div>`;
  }

  function storiesCard(game) {
    const st = Life().storiesView(game);
    if (!st.length) return '';
    return `<div class="card"><div class="card-title"><h2>${phone() ? head('📖', 'Storylines', 'c-purple') : '📖 Storylines'}</h2></div>
      ${st.map((s) => `<div class="ac-story">
        <div class="ac-story-head"><b>${s.icon} ${esc(s.title)}</b><span class="soft-chip">${s.done ? 'Finished' : s.weeksToNext ? `Next in ${s.weeksToNext} wk` : 'Now'}</span></div>
        ${s.log.map((l) => `<div class="ac-note">• ${esc(l.text)}</div>`).join('')}
      </div>`).join('')}</div>`;
  }

  let ltab = 'life'; // phone tabs: life | shop | money

  function render(container) {
    const game = UI.state.game;
    if (!Life().active(game)) {
      container.innerHTML = `${UI.screenTitle('Life & NIL')}<div class="card"><div class="ac-note">Your running career is over.</div></div>`;
      return;
    }
    const m = Life().summary(game);
    // iPhone (approved mockup): the page splits into Life / NIL Shop / Money
    // tabs so the shop isn't buried under the rest. Desktop keeps one page.
    const phone = UI.isMobile();
    const affordable = phone ? AC().NIL_SHOP.filter((it) => Life().shopStatus(game, it.key).ok).length : 0;
    const body = !phone
      ? `<div class="grid cols-2">
        <div>${schoolCard(game)}${shopCard(game)}${perksCard(m)}</div>
        <div>${socialCard(game, m)}${moneyCard(game, m)}${storiesCard(game)}</div>
      </div>`
      : ltab === 'shop' ? `<div class="ac-shop-sum ac-note">${affordable} you can afford · ${m.perks.length} active</div>${shopCard(game)}${perksCard(m)}`
        : ltab === 'money' ? `${moneyCard(game, m)}${schoolCard(game)}`
          : `${schoolCard(game)}${perksCard(m)}${socialCard(game, m)}${storiesCard(game)}`;
    container.innerHTML = `
      <div class="screen-header">${UI.screenTitle('Life & NIL', window.XCD.core.Utils.formatDate(game.week, game.year))}
        ${phone ? `<div class="actions"><div class="pill-tabs ac-life-tabs">
          <button data-ltab="life" class="${ltab === 'life' ? 'active' : ''}">Life</button>
          <button data-ltab="shop" class="${ltab === 'shop' ? 'active' : ''}">NIL Shop</button>
          <button data-ltab="money" class="${ltab === 'money' ? 'active' : ''}">Money</button>
        </div></div>` : ''}</div>
      ${m.suspension ? `<div class="card ac-hold"><div class="card-title"><h2>⛔ ${m.suspension.clean ? 'Ineligible pending review' : 'Suspended'}</h2></div><div>You can't race for ${m.suspension.weeks} more week${m.suspension.weeks === 1 ? '' : 's'}: ${esc(m.suspension.reason)}.${m.suspension.clean ? ' You did nothing wrong: your coach and your development don\'t count it against you.' : ''}</div></div>` : ''}
      ${UI.athleteDecisionCard(game)}
      <div class="grid cols-4 ac-life-tiles" style="margin-bottom:14px;">
        ${tile('Bank', `<span class="c-money">${money(m.balance)}</span>`, `earned ${money(m.earnedYear)} · spent ${money(m.spentYear)} this season`)}
        ${tile('Fame', `<span class="c-fame">⭐ ${m.fame}</span>`, `deals pay ${m.dealMult.toFixed(1)}× base`)}
        ${tile('Followers', `<span class="c-fol">${compact(m.followers)}</span>`, m.weekGain ? `${m.weekGain > 0 ? '+' : '−'}${compact(Math.abs(m.weekGain))} this week` : 'grows with results')}
        ${tile('NIL a week', `<span class="c-nil">${money(m.weeklyContract + m.brandWeekly)}</span>`, m.contractNil ? `${money(m.contractNil)} a year contract` : 'no contract NIL')}
      </div>
      ${body}`;
    container.querySelectorAll('[data-ltab]').forEach((b) => b.addEventListener('click', () => { ltab = b.dataset.ltab; render(container); }));
    container.querySelectorAll('[data-buy]').forEach((b) => b.addEventListener('click', () => {
      const r = Life().buy(game, b.dataset.buy);
      UI.toast(r.ok ? `${r.message}${r.lines && r.lines.length ? ` ${r.lines.join(', ')}` : ''}` : r.message, r.ok ? 'success' : 'error');
      if (r.ok) save(game);
      UI.renderShell();
    }));
    container.querySelectorAll('[data-decide]').forEach((b) => b.addEventListener('click', () => UI.athleteDecision(game)));
    const Money = window.XCD.engine.AthleteMoney;
    container.querySelectorAll('[data-job]').forEach((b) => b.addEventListener('click', () => {
      const r = Money.setJob(game, b.dataset.job === 'on');
      UI.toast(r.message, r.ok ? 'success' : 'error');
      if (r.ok) save(game);
      UI.renderShell();
    }));
    container.querySelectorAll('[data-summer]').forEach((b) => b.addEventListener('click', () => {
      const r = Money.setSummerPlan(game, b.dataset.summer);
      UI.toast(r.message, r.ok ? 'success' : 'error');
      if (r.ok) save(game);
      UI.renderShell();
    }));
    UI.athleteDecisionCatchUp(game);
  }

  UI.screens.athlife = {
    render,
    reset() { ltab = 'life'; },
    openTab(t) { if (['life', 'shop', 'money'].includes(t)) ltab = t; }
  };
})();
