// Athlete Career, recruiting Phase 3: one board of every program recruiting
// you, with an Offer column.
// Verifies:
//   - Engine: offerTier labels every kind of offer (full, %, preferred
//     walk-on, DIII roster spot with academic aid, likely, none, pulled) and
//     ranks them full > % > walk-on/roster > likely > none > pulled; a raise
//     or cut is kept in the offer's history and shows as a change; programs()
//     lists everyone best offer first; offers() and contacts() still split it
//   - The signing news line and the offer event use the same labels
//   - UI: one "Programs Recruiting You" board (no separate offers and
//     interested tables) with an Offer column of pills, sorted by offer;
//     a pulled offer sits at the bottom whatever the sort; the filter chips
//     narrow the rows and survive a redraw; the Programs tile; the Top 5
//     card's pill; the pitch's Offer block (pill, history, DIII aid note,
//     a hint); My Runner's offers line; phone cards at 390 px
const { chromium } = require('playwright');
const { wireErrors, launchOpts, pinRandom } = require('./helpers');

async function run() {
  const browser = await chromium.launch(launchOpts());
  const page = await browser.newPage({ viewport: { width: 1400, height: 1000 } });
  const errors = [];
  wireErrors(page, errors);
  const fails = [];
  const ok = (c, m) => { if (!c) fails.push(m); };
  page.setDefaultTimeout(300000);
  await pinRandom(page, 91);
  await page.goto('file://' + require('path').resolve(__dirname, '../index.html'));

  // ---- 1) Engine ----
  const eng = await page.evaluate(() => {
    const X = window.XCD, AR = X.engine.AthleteRecruiting, AC = X.engine.AthleteCareer, L = X.engine.AthleteLife;
    const spec = Object.assign(AC.defaultSpec(), { sandbox: true, stars: 3, potential: 80, seed: 31 });
    const g = X.engine.GameState.newGame({ athleteSpec: spec, seed: 31 });
    while (g.week < 11) {
      for (let i = 0; i < 4; i++) { const v = L.pendingView(g); if (v) L.resolve(g, 0); }
      g.advanceWeek();
    }
    window.__g = g;
    const st = AR.state(g);
    const out = {};
    const T = AR.tierOfScholarship;
    const kinds = [
      { type: 'scholarship', pct: 100 }, { type: 'scholarship', pct: 80 }, { type: 'scholarship', pct: 30 },
      { type: 'roster', aidPct: 40 }, { type: 'roster', aidPct: 0 }, { type: 'walkon' },
      { type: 'roster', label: 'Roster spot (no athletic aid)' }
    ].map(T);
    out.labels = kinds.map((k) => k.label);
    out.keys = kinds.map((k) => k.key);
    out.rankOrder = kinds[0].rank > kinds[1].rank && kinds[1].rank > kinds[2].rank && kinds[2].rank > kinds[3].rank && kinds[3].rank > kinds[5].rank;
    out.tones = [kinds[0].tone, kinds[1].tone, kinds[2].tone];

    const P = AR.programs(g);
    out.count = P.length;
    out.sorted = P.every((x, i) => !i || P[i - 1].tier.rank > x.tier.rank || (P[i - 1].tier.rank === x.tier.rank && P[i - 1].fit >= x.fit));
    out.split = AR.offers(g).length + AR.contacts(g).length === P.length;
    const none = P.find((x) => !x.s.offer && !x.s.planOffer);
    out.none = none ? AR.offerTier(g, none.sid).key + ':' + AR.offerTier(g, none.sid).label : 'none:No offer';
    const likely = P.find((x) => !x.s.offer);
    if (likely) { likely.s.planOffer = { week: 20 }; out.likely = AR.offerTier(g, likely.sid).label; }

    // A raise shows as a change, and is kept in the history.
    const pct = P.find((x) => x.s.offer && x.s.offer.scholarship.type === 'scholarship' && x.s.offer.scholarship.pct <= 70 && !x.s.pulled);
    if (pct) {
      const from = AR.offerTier(g, pct.sid).label;
      let line = null;
      for (let i = 0; i < 6 && !line; i++) line = AR._bumpOffer(g, pct.sid, 1, new X.core.SeededRNG(100 + i));
      const t = AR.offerTier(g, pct.sid);
      out.raise = { from, to: t.label, change: t.change, hist: pct.s.offerHistory.length, line };
      window.__raised = pct.sid;
    }
    // A pulled offer keeps the old label to strike through.
    const pull = AR.programs(g).find((x) => x.s.offer && !x.s.pulled && x.sid !== window.__raised && st.committedTo !== x.sid);
    if (pull) {
      const before = AR.offerTier(g, pull.sid).label;
      AR._pullOffer(g, pull.sid, 'they filled the spot');
      const t = AR.offerTier(g, pull.sid);
      out.pulled = { before, key: t.key, prev: t.prev, reason: t.reason, last: AR.programs(g).slice(-1)[0].sid === pull.sid };
      window.__pulled = pull.sid;
    }
    // A DIII roster offer with academic aid.
    const d3 = AR.programs(g).find((x) => (x.school.division || 'DI') === 'DIII' && x.s.offer && !x.s.pulled);
    if (d3) { d3.s.offer.scholarship = { type: 'roster', pct: 0, aidPct: 30, aidKind: 'academic', label: 'Roster spot · 30% academic aid' }; window.__d3 = d3.sid; out.d3 = AR.offerTier(g, d3.sid).label; }

    // The signing news line uses the same label.
    const sg = X.engine.GameState.fromJSON(JSON.parse(JSON.stringify(g.toJSON())));
    const sid = AR.liveOffers(sg)[0];
    const want = AR.offerTier(sg, sid).label;
    AR.commit(sg, sid);
    while (!AR.state(sg).signed && sg.week < 22) { for (let i = 0; i < 4; i++) { const v = L.pendingView(sg); if (v) L.resolve(sg, 0); } sg.advanceWeek(); }
    out.signNews = (sg.newsLog || []).map((n) => n.text).find((t) => /SIGNED:/.test(t)) || '';
    out.signWant = want;
    return out;
  });
  ok(eng.labels.join('|') === 'Full scholarship|80% scholarship|30% scholarship|Roster spot · 40% academic aid|Roster spot|Preferred walk-on|Roster spot', 'offerTier labels each kind of offer: ' + eng.labels.join('|'));
  ok(eng.keys.join() === 'full,pct,pct,roster,roster,pwo,roster', 'and keys them: ' + eng.keys);
  ok(eng.rankOrder, 'full > 80% > 30% > roster with aid > walk-on');
  ok(eng.tones.join() === 'gold,good,ok', 'tones: full gold, 60%+ green, less blue: ' + eng.tones);
  ok(eng.count >= 8, 'the runner has a board of programs: ' + eng.count);
  ok(eng.sorted, 'programs() lists the best offer first, then fit');
  ok(eng.split, 'offers() and contacts() still split the same list');
  ok(eng.none === 'none:No offer', 'a program that hasn\'t offered reads "No offer": ' + eng.none);
  ok(eng.likely === 'Offer likely', 'a planned offer reads "Offer likely": ' + eng.likely);
  ok(eng.raise && eng.raise.line && eng.raise.change && eng.raise.change.up && eng.raise.change.from === eng.raise.from && eng.raise.change.to === eng.raise.to && eng.raise.hist === 2, 'a raise is kept in the history and shows as a change up: ' + JSON.stringify(eng.raise));
  ok(eng.pulled && eng.pulled.key === 'pulled' && eng.pulled.prev === eng.pulled.before && eng.pulled.reason === 'they filled the spot' && eng.pulled.last, 'a pulled offer keeps its old label and sorts last: ' + JSON.stringify(eng.pulled));
  ok(!eng.d3 || eng.d3 === 'Roster spot · 30% academic aid', 'a DIII roster offer names its academic aid: ' + eng.d3);
  ok(eng.signNews.indexOf(eng.signWant) >= 0, 'the signing news uses the board\'s label: ' + eng.signNews + ' / ' + eng.signWant);

  // ---- 2) UI: desktop ----
  await page.evaluate(() => {
    const X = window.XCD;
    X.ui.state.athRecruitView = null;
    X.ui.state.game = window.__g; X.ui.state.currentScreen = 'athrecruit'; X.ui.renderShell();
    const m = document.getElementById('active-modal'); if (m) m.remove();
  });
  await page.waitForSelector('#ac-programs tbody tr[data-row-id]');
  const ui = await page.evaluate(() => {
    const AR = window.XCD.engine.AthleteRecruiting, g = window.__g;
    const titles = [...document.querySelectorAll('.card h2')].map((h) => h.textContent);
    const rows = [...document.querySelectorAll('#ac-programs tbody tr[data-row-id]')].map((r) => r.dataset.rowId);
    const heads = [...document.querySelectorAll('#ac-programs th')].map((t) => t.textContent.trim());
    const pills = [...document.querySelectorAll('#ac-programs tbody .offer-pill')].length;
    const tile = document.querySelector('#ac-tile-programs').innerText.replace(/\s+/g, ' ');
    const raised = document.querySelector(`#ac-programs tr[data-row-id="${window.__raised}"] .offer-change.up`);
    const pulledRow = document.querySelector(`#ac-programs tr[data-row-id="${window.__pulled}"]`);
    const wrap = document.querySelector('#ac-programs .table-wrap');
    return {
      titles, rows, heads, pills, tile,
      want: AR.programs(g).map((x) => x.sid),
      live: AR.liveOffers(g).length,
      raised: raised ? raised.textContent : '',
      pulled: pulledRow ? { cls: pulledRow.className, s: !!pulledRow.querySelector('.offer-pill s'), last: rows[rows.length - 1] === window.__pulled } : null,
      fits: wrap.scrollWidth <= wrap.clientWidth + 1,
      widths: [...document.querySelectorAll('#ac-programs thead th')].map((t) => t.textContent.trim() + ':' + t.offsetWidth).join(' ') + ` (${wrap.scrollWidth}/${wrap.clientWidth})`
    };
  });
  ok(ui.titles.some((t) => /Programs Recruiting You/.test(t)), 'the board is titled "Programs Recruiting You": ' + ui.titles);
  ok(!ui.titles.some((t) => /^(🎓 )?Offers|Interested/.test(t)), 'no separate Offers or Interested tables: ' + ui.titles);
  ok(['School', 'Div', 'Offer', 'Interest', 'Depth', 'Fit'].every((h) => ui.heads.includes(h)), 'the board has an Offer column among its columns: ' + ui.heads);
  ok(JSON.stringify(ui.rows) === JSON.stringify(ui.want), 'the board is sorted by offer, best first');
  ok(ui.pills === ui.rows.length, 'every row has an offer pill');
  ok(new RegExp(`^Programs ${ui.live} offers? ${ui.rows.length} recruiting`, 'i').test(ui.tile.trim()), 'the Programs tile counts offers and programs: ' + ui.tile);
  ok(/^↑ from/.test(ui.raised), 'a raised offer shows ↑ from the old offer: ' + ui.raised);
  ok(ui.pulled && /ac-pulled/.test(ui.pulled.cls) && ui.pulled.s && ui.pulled.last, 'a pulled offer is struck through and dimmed at the bottom: ' + JSON.stringify(ui.pulled));
  ok(ui.fits, 'the board fits the desktop width (the actions show): ' + ui.widths);

  // Sort by fit: the pulled offer still sits at the bottom; the sort sticks.
  await page.click('#ac-programs th[data-col="fit"]');
  const byFit = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#ac-programs tbody tr[data-row-id]')].map((r) => r.dataset.rowId);
    return { last: rows[rows.length - 1] === window.__pulled, view: window.XCD.ui.state.athRecruitView.sort };
  });
  ok(byFit.last && byFit.view === 'fit', 'sorted by fit, the pulled offer stays last and the sort is remembered: ' + JSON.stringify(byFit));
  await page.click('#ac-programs th[data-col="offer"]');

  // Filters.
  await page.click('[data-board-filter="offers"]');
  const filt = await page.evaluate(() => {
    const AR = window.XCD.engine.AthleteRecruiting, g = window.__g;
    const rows = [...document.querySelectorAll('#ac-programs tbody tr[data-row-id]')].map((r) => r.dataset.rowId);
    return { rows: rows.length, live: AR.liveOffers(g).length, allOffers: rows.every((sid) => AR.state(g).schools[sid].offer && !AR.state(g).schools[sid].pulled) };
  });
  ok(filt.rows === filt.live && filt.allOffers, 'the Offers chip shows only live offers: ' + JSON.stringify(filt));
  await page.click('[data-board-filter="DII"]');
  const d2 = await page.evaluate(() => [...document.querySelectorAll('#ac-programs tbody tr[data-row-id]')].every((r) => (window.__g.getSchool(r.dataset.rowId).division || 'DI') === 'DII'));
  ok(d2, 'the DII chip shows only DII programs');
  // The filter survives a redraw of the screen.
  await page.evaluate(() => window.XCD.ui.renderShell());
  const kept = await page.evaluate(() => ({ on: (document.querySelector('[data-board-filter].on') || {}).dataset, view: window.XCD.ui.state.athRecruitView.filter }));
  ok(kept.on && kept.on.boardFilter === 'DII' && kept.view === 'DII', 'the filter survives a redraw: ' + JSON.stringify(kept));
  await page.click('[data-board-filter="all"]');

  // Every row shows the team's national rank in its own division (top 25
  // or not), and the coach's name opens their profile.
  const rk = await page.evaluate(() => {
    const g = window.__g;
    const rows = [...document.querySelectorAll('#ac-programs tbody tr[data-row-id]')];
    const bad = rows.filter((r) => {
      const s = g.getSchool(r.dataset.rowId);
      const pr = (g.rankings[window.XCD.engine.AthleteRecruiting.runner(g).gender] || []).find((x) => x.schoolId === s.id);
      const t = (r.querySelector('[title="National rank in its division"]') || {}).textContent || '';
      return pr ? t !== `#${pr.rank} in ${{ DI: 'D1', DII: 'D2', DIII: 'D3' }[s.division || 'DI']}` : t !== 'Unranked';
    }).length;
    const deep = rows.some((r) => /#(2[6-9]|[3-9]\d|\d{3,}) in D/.test(r.textContent));
    return { rows: rows.length, bad, deep, links: document.querySelectorAll('#ac-programs [data-coach-card]').length };
  });
  ok(rk.rows && !rk.bad && rk.deep, 'each row shows its rank in its division, past the top 25 too: ' + JSON.stringify(rk));
  ok(rk.links >= rk.rows - 2, 'each coach name is a profile link: ' + JSON.stringify(rk));
  await page.click('#ac-programs [data-coach-card]');
  await page.waitForTimeout(200);
  const cardName = await page.evaluate(() => { const m = document.querySelector('#active-modal'); return m ? m.innerText : ''; });
  const coachName = await page.evaluate(() => document.querySelector('#ac-programs [data-coach-card]').textContent);
  ok(cardName.includes(coachName) && !(await page.$('#pitch-offer')), 'a coach name opens that coach\'s profile (not the school pitch): ' + coachName);
  await page.evaluate(() => window.XCD.ui.closeModal());

  // Top 5 pill: add a school with the row button.
  await page.click(`#ac-programs tr[data-row-id="${await page.evaluate(() => window.XCD.engine.AthleteRecruiting.liveOffers(window.__g)[0])}"] [data-t5-add]`);
  await page.waitForTimeout(150);
  ok(await page.$('table.data td .offer-pill'), 'the Top 5 card shows the offer pill');
  ok(await page.evaluate(() => window.XCD.engine.AthleteRecruiting.state(window.__g).top5.length === 1), 'the row\'s + Top 5 button adds the school once');

  // Pitch: the Offer block.
  const pitchSid = await page.evaluate(() => window.__raised);
  await page.click(`#ac-programs tr[data-row-id="${pitchSid}"] td:first-child`);
  await page.waitForSelector('#pitch-offer');
  const pitch = await page.evaluate(() => {
    const b = document.querySelector('#pitch-offer');
    return { pill: !!b.querySelector('.offer-pill.big'), hist: b.querySelectorAll('.ac-offer-history .ac-note').length, hint: (b.querySelector('.ac-offer-hint') || {}).textContent || '' };
  });
  ok(pitch.pill && pitch.hist === 2, 'the pitch\'s Offer block has the pill and the offer history: ' + JSON.stringify(pitch));
  ok(/depth chart|top 7/.test(pitch.hint) && /could/.test(pitch.hint), 'the pitch hints what could move the offer: ' + pitch.hint);
  await page.evaluate(() => window.XCD.ui.closeModal());
  const d3sid = await page.evaluate(() => window.__d3 || null);
  if (d3sid) {
    await page.click(`#ac-programs tr[data-row-id="${d3sid}"] td:first-child`);
    await page.waitForSelector('#pitch-offer');
    const note = await page.$eval('#pitch-offer', (b) => b.textContent);
    ok(/can't give athletic scholarships/.test(note) && /30% academic aid/.test(note), 'a DIII offer explains academic aid: ' + note.replace(/\s+/g, ' ').slice(0, 200));
    await page.evaluate(() => window.XCD.ui.closeModal());
  }

  // My Runner.
  await page.evaluate(() => window.XCD.ui.navigate('athlete'));
  await page.waitForSelector('#ac-my-offers');
  const mine = await page.$eval('#ac-my-offers', (e) => e.innerText.replace(/\s+/g, ' '));
  ok(/Offers \d+ \(D(I|II|III) \d+/.test(mine) && /best: .+, .+/.test(mine), 'My Runner lists offers by division and the best one: ' + mine);

  // ---- 3) Phone ----
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { window.XCD.ui.navigate('athrecruit'); const m = document.getElementById('active-modal'); if (m) m.remove(); });
  await page.waitForSelector('#ac-programs .m-card');
  const phone = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#ac-programs .m-card')];
    const c = cards[0];
    return { n: cards.length, pill: !!c.querySelector('.ac-bcard-offer .offer-pill'), wide: document.documentElement.scrollWidth <= 391, table: !!document.querySelector('#ac-programs table') };
  });
  ok(phone.n >= 8 && phone.pill && !phone.table, 'phones get cards with the offer pill: ' + JSON.stringify(phone));
  ok(phone.wide, 'the board fits 390 px');

  ok(!errors.length, 'no page errors: ' + errors.slice(0, 3).join(' | '));
  await browser.close();
  if (fails.length) {
    console.log('FAIL test-athlete-recruit-board');
    fails.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('PASS test-athlete-recruit-board: one board of every program, with an Offer column');
}

run().catch((e) => { console.error(e); process.exit(1); });
