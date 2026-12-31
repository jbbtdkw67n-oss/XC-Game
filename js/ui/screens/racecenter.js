/*
 * Race Center: animated replay of the player's most recent meet.
 * Races are simulated instantly during Advance Week; this screen plays
 * back the stored splits as a live broadcast — progress bars, a rolling
 * leaderboard, live team scores, then final results.
 */
(function () {
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const Races = () => window.XCD.engine.Races;

  let activeGender = 'M';
  let anim = null; // { raf, start, speed, duration }
  // Playback speed the player picked. Kept across replays and Men/Women
  // switches so the highlighted button always matches what's playing.
  const SPEEDS = [1, 2, 4];
  let replaySpeed = 1;

  // Whose team is "yours" in the meet on screen: the coach's program, or in
  // Athlete Career the runner's high school or college team. ME is the
  // runner (highlighted everywhere they appear).
  const VIEW = { sid: undefined, me: null };
  function mySid(game) { return VIEW.sid !== undefined ? VIEW.sid : game.playerSchoolId; }
  const isMe = (id) => !!(VIEW.me && id === VIEW.me);
  const meTag = (id) => (isMe(id) ? ' <span class="me-chip" title="You">YOU</span>' : '');
  const genderWord = (meet, g) => (meet && meet.hs ? (g === 'M' ? 'Boys' : 'Girls') : (g === 'M' ? 'Men' : 'Women'));

  // The meet on screen. Coaches watch their latest meet; a runner picks from
  // every race they (or their team) ran, high school and college.
  function currentMeet(game) {
    const athlete = game.isAthlete && game.isAthlete();
    if (!athlete) { VIEW.sid = undefined; VIEW.me = null; return game.lastPlayerMeetId && game.season.meets[game.lastPlayerMeetId]; }
    const AR = window.XCD.engine.AthleteRaces;
    const list = AR ? AR.racedMeets(game) : [];
    // A race you picked (or were cut to) holds for the week it was picked;
    // once the week moves on, the screen opens on the newest race again.
    const now = `${game.year}-${game.week}`;
    if ((UI.state.raceMeetId || null) !== VIEW.pickId) { VIEW.pickId = UI.state.raceMeetId || null; VIEW.pickAt = now; }
    else if (VIEW.pickId && VIEW.pickAt !== now) { UI.state.raceMeetId = null; VIEW.pickId = null; }
    let meet = UI.state.raceMeetId ? AR.findMeet(game, UI.state.raceMeetId) : null;
    if (!meet || !list.includes(meet)) {
      meet = list[0] || null;
      // In college, a new season with no races yet starts empty: your old
      // high-school races (NXN included) stay in the picker, not on screen.
      const inCollege = (game.athleteCareer || {}).phase === 'college';
      if (meet && meet.hs && inCollege) meet = null;
    }
    VIEW.sid = meet ? AR.mySchoolId(game, meet) : null;
    VIEW.me = game.playerAthleteId;
    VIEW.list = list;
    if (meet) {
      const a = game.getPlayerAthlete();
      if (a && meet.results[a.gender]) activeGender = a.gender;
    }
    return meet;
  }

  function meetPickerHtml(game, meet) {
    const list = VIEW.list || [];
    if (!(game.isAthlete && game.isAthlete()) || list.length < (meet ? 2 : 1)) return '';
    const a = game.getPlayerAthlete();
    const label = (m) => {
      const res = m.results[a.gender];
      const me = res && res.finishers.find((f) => f.athleteId === a.id);
      const yr = m.hs ? `HS ${m.year}` : `${game.season.year}`;
      return `${yr} · Wk ${m.week} · ${m.name}${me ? ` — ${Utils.ordinal(me.place)}` : m.hs && !m.playerIn ? ' (watched)' : ''}`;
    };
    return `<label class="rc-meet-pick"><span>Race</span>
      <select id="rc-meet-select">${meet ? '' : '<option value="" selected>This season: no races yet</option>'}${list.map((m) => `<option value="${Utils.escapeHtml(m.id)}" ${m === meet ? 'selected' : ''}>${Utils.escapeHtml(label(m))}</option>`).join('')}</select></label>`;
  }

  // High-school course record (prep 5K), set before and after this race.
  function hsRecordLine(game, meet) {
    const HS = window.XCD.engine.HighSchool;
    const h = game.athleteCareer && game.athleteCareer.hs;
    if (!meet || !meet.hs || !h || !h.records) return '';
    const key = String(meet.courseMeta.course || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const rec = h.records[key];
    if (!rec || !HS) return '';
    const ft = Races().formatTime;
    return `<div class="course-record-line" style="color:var(--text-dim); font-size:12.5px; margin-bottom:10px;">
      🏁 <strong style="color:var(--text);">Course Record</strong> — ${meet.gender === 'W' ? 'Girls' : 'Boys'} 5K: <strong>${ft(rec.time)}</strong>
      <span class="cr-year">${Utils.escapeHtml(rec.name)}, ${rec.year}</span></div>`;
  }

  function stopAnim() {
    if (anim && anim.raf) cancelAnimationFrame(anim.raf);
    anim = null;
  }

  function render(container) {
    stopAnim();
    const game = UI.state.game;
    const meet = currentMeet(game);
    UI.state.raceFinalShown = false;

    // If only one gender raced (e.g. a single squad made nationals), show it.
    if (meet && !meet.results[activeGender]) {
      const other = activeGender === 'M' ? 'W' : 'M';
      if (meet.results[other]) activeGender = other;
    }

    if (!meet || !meet.results[activeGender]) {
      container.innerHTML = `
        <div class="screen-header">${UI.screenTitle('Race Center', 'No race footage yet')}<div class="actions">${meetPickerHtml(game, null)}</div></div>
        <div class="card" style="color:var(--text-dim);">
          No race footage yet. Advance to a race week — your meet will be
          broadcast here after it runs.${game.isAthlete && game.isAthlete() ? ' Check the Schedule for your next meet.' : ''}
        </div>`;
      const pick0 = container.querySelector('#rc-meet-select');
      if (pick0) pick0.addEventListener('change', () => { if (pick0.value) { UI.state.raceMeetId = pick0.value; render(container); } });
      return;
    }

    const res = meet.results[activeGender];
    const ft = Races().formatTime;
    const hasSplits = res.splits && Object.keys(res.splits).length;

    container.innerHTML = `
      <div class="screen-header">
        ${UI.screenTitle('Race Center', `<strong style="color:var(--text);">${Utils.escapeHtml(meet.name)}</strong> · Week ${meet.week}, ${meet.year || game.season.year}${meet.hs ? ` · <span class="hs-chip">High School · ${Utils.escapeHtml((window.XCD.data.HIGH_SCHOOL.KIND_LABEL || {})[meet.hsKind] || '')}</span>` : ''}`)}
        <div class="actions">
          ${meetPickerHtml(game, meet)}
          <div class="pill-tabs">
            ${!meet.hs || meet.results.M ? `<button id="g-m" class="${activeGender === 'M' ? 'active' : ''}">${genderWord(meet, 'M')}</button>` : ''}
            ${!meet.hs || meet.results.W ? `<button id="g-w" class="${activeGender === 'W' ? 'active' : ''}">${genderWord(meet, 'W')}</button>` : ''}
          </div>
          ${hasSplits ? `
            <button class="btn" id="btn-replay">▶ Replay</button>
            <div class="pill-tabs" id="speed-tabs" title="Replay speed">
              ${SPEEDS.map((s) => `<button data-speed="${s}" class="${s === replaySpeed ? 'active' : ''}" aria-pressed="${s === replaySpeed}">${s}×</button>`).join('')}
            </div>
            <button class="btn" id="btn-skip">⏭ Final</button>` : ''}
        </div>
      </div>
      ${(() => {
        const hostHtml = window.XCD.engine.Scheduling.meetHostHtml
          ? window.XCD.engine.Scheduling.meetHostHtml(game, meet) : '';
        return hostHtml
          ? `<div style="color:var(--text-dim); font-size:13px; margin-bottom:8px; line-height:1.5;">${hostHtml}</div>`
          : '';
      })()}
      <div style="color:var(--text-dim); font-size:13px; margin-bottom:10px;">
        ${gDist(meet, activeGender)} • ${UI.weatherText(meet.conditions)} •
        Hills ${meet.conditions.hilliness}/100 • ${meet.conditions.altitude} altitude • ${UI.meetSpeedTag(meet)}
      </div>
      ${meet.hs ? hsRecordLine(game, meet) : (UI.meetCourseRecordLine ? UI.meetCourseRecordLine(game, meet) : '')}
      <div class="race-layout">
        <div class="card" id="race-track" style="min-height:300px;"></div>
        <div>
          <div class="card" id="live-board" style="margin-bottom:16px;"></div>
          <div class="card" id="live-teams" style="margin-bottom:16px;"></div>
          <div class="card" id="live-ticker"></div>
        </div>
      </div>`;

    const gm = container.querySelector('#g-m');
    const gw = container.querySelector('#g-w');
    if (gm) gm.addEventListener('click', () => { activeGender = 'M'; render(container); });
    if (gw) gw.addEventListener('click', () => { activeGender = 'W'; render(container); });
    const pick = container.querySelector('#rc-meet-select');
    if (pick) pick.addEventListener('change', () => { UI.state.raceMeetId = pick.value; render(container); });
    if (UI.wireCourseRecordLines) UI.wireCourseRecordLines(container, game);

    if (!hasSplits) {
      showFinal(game, meet, container);
      return;
    }

    const replayBtn = container.querySelector('#btn-replay');
    const skipBtn = container.querySelector('#btn-skip');
    replayBtn.addEventListener('click', () => startReplay(game, meet, container));
    container.querySelectorAll('#speed-tabs [data-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        replaySpeed = Number(btn.dataset.speed);
        if (anim) anim.speed = replaySpeed; // takes effect mid-replay
        container.querySelectorAll('#speed-tabs [data-speed]').forEach((b) => {
          const on = Number(b.dataset.speed) === replaySpeed;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', String(on));
        });
      });
    });
    skipBtn.addEventListener('click', () => { stopAnim(); showFinal(game, meet, container); });

    startReplay(game, meet, container);
  }

  function gDist(meet, gender) {
    if (meet.hs) return `${gender === 'M' ? "Boys'" : "Girls'"} ${Races().distKey(meet.distances[gender])}`;
    return `${gender === 'M' ? "Men's" : "Women's"} ${Races().distKey(meet.distances[gender])}`;
  }

  /*
   * Build replay dataset: for each shown runner, cumulative split times.
   * Progress at race-time t = fraction of the course covered.
   */
  function buildReplay(game, meet) {
    const res = meet.results[activeGender];
    const splits = res.splits;
    const finishers = res.finishers;
    const shown = [];
    const playerIds = new Set();
    finishers.forEach((f) => { if (f.schoolId === mySid(game) || isMe(f.athleteId)) playerIds.add(f.athleteId); });
    // Show top 25 + all player runners
    finishers.forEach((f, i) => {
      if (i < 25 || playerIds.has(f.athleteId)) {
        shown.push({ ...f, splits: splits[f.athleteId], mine: playerIds.has(f.athleteId), me: isMe(f.athleteId) });
      }
    });
    const lastFinish = Math.max(...shown.map((r) => r.time));
    return { shown, lastFinish };
  }

  const EVENT_TEXT = {
    surge: (e) => `⚡ ${e.name} throws in a surge!`,
    fade: (e) => `🥵 ${e.name} is tying up — the tank is empty.`,
    kick: (e) => `🚀 ${e.name} unleashes a huge finishing kick!`,
    lead: (e) => `🔥 ${e.name} takes the lead!`
  };

  function startReplay(game, meet, container) {
    stopAnim();
    const { shown, lastFinish } = buildReplay(game, meet);
    const res = meet.results[activeGender];
    const track = container.querySelector('#race-track');
    const ticker = container.querySelector('#live-ticker');
    const board = container.querySelector('#live-board');
    const teams = container.querySelector('#live-teams');
    const S = Races().SEGMENTS;

    // Broadcast events (from the sim) get timestamped by segment so the
    // ticker fires as the replay reaches them.
    const avgSeg = lastFinish / S;
    const raceEvents = (res.events || []).map((e) => ({ ...e, at: (e.seg + 0.5) * avgSeg }));
    let nextEvent = 0;
    const prevPos = new Map(); // athlete order snapshot for movement arrows

    // Each runner gets a lane that slides to its live position, so the bars
    // re-sort as the race unfolds, the same way the Live Leaders list does.
    const LANE_H = 22;
    track.innerHTML = `<h2 id="race-clock" style="margin-bottom:2px;">0:00</h2>
      <div style="color:var(--text-faint); font-size:11px; margin-bottom:8px;">Leader's bar shows true course progress · gaps behind the leader are magnified so the spread is visible</div>
      <div class="race-lanes" style="height:${shown.length * LANE_H}px;">` + shown.map((r, i) => `
      <div class="race-lane" id="lane-${i}" style="height:${LANE_H - 5}px; transform:translateY(${i * LANE_H}px);">
        <div class="race-runner-name${r.me ? ' me-name' : r.mine ? ' rc-mate' : ''}" style="width:150px; font-size:11.5px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; ${r.mine ? 'color:var(--accent-hover); font-weight:700;' : 'color:var(--text-dim);'}">
          ${r.me ? '⭐ ' : ''}${Utils.escapeHtml(r.name)}
        </div>
        <div class="meter" style="flex:1; height:9px;"><span id="bar-${i}" style="width:0%; ${r.me ? 'background:var(--gold, #d4af37);' : r.mine ? '' : 'background:#5a6b85;'}"></span></div>
        <div style="width:52px; text-align:right; font-size:11px; color:var(--text-faint);" id="pos-${i}"></div>
      </div>`).join('') + `</div>`;
    const lanePos = shown.map((_, i) => i);

    ticker.innerHTML = `<h3>📡 Race Feed</h3><div class="race-ticker"><div class="tick">The gun goes off — ${shown.length} runners shown of ${res.finisherCount}.</div></div>`;

    const playedSeconds = 48; // broadcast length at 1×
    anim = { speed: replaySpeed, elapsed: 0, last: performance.now(), raf: null, lastSnap: 0 };

    function progressAt(r, t) {
      // t = race seconds; splits are cumulative per segment (equal distance)
      const sp = r.splits;
      if (!sp) return t >= r.time ? 1 : t / r.time;
      if (t >= r.time) return 1;
      let seg = 0;
      while (seg < S && sp[seg] < t) seg++;
      const segStart = seg === 0 ? 0 : sp[seg - 1];
      const segEnd = sp[Math.min(seg, S - 1)];
      const within = segEnd > segStart ? (t - segStart) / (segEnd - segStart) : 0;
      return Utils.clamp((seg + within) / S, 0, 1);
    }

    function frame(now) {
      if (!anim) return;
      anim.elapsed += ((now - anim.last) / 1000) * anim.speed;
      anim.last = now;
      const raceT = (anim.elapsed / playedSeconds) * lastFinish;

      const clock = document.getElementById('race-clock');
      if (!clock) { stopAnim(); return; } // navigated away
      clock.textContent = `⏱ ${Races().formatTime(Math.min(raceT, lastFinish))}`;

      const standings = shown
        .map((r, i) => ({ r, i, p: progressAt(r, raceT) }))
        .sort((a, b) => (b.p - a.p) || (a.r.time - b.r.time));

      // Real gaps are only a few percent of the course, so plain progress bars
      // all look the same length. Keep the leader's bar at true progress and
      // magnify everyone's distance behind the leader, scaled so the shown
      // field spreads across roughly a third of the leader's bar (at most 8×).
      const lead = standings[0].p;
      const maxGap = lead - standings[standings.length - 1].p;
      const zoom = maxGap > 0 ? Utils.clamp((0.35 * lead) / maxGap, 1, 8) : 8;

      standings.forEach((s, pos) => {
        const bar = document.getElementById(`bar-${s.i}`);
        const posEl = document.getElementById(`pos-${s.i}`);
        const shownP = s.p >= 1 ? 1 : Math.max(0, lead - (lead - s.p) * zoom);
        if (bar) bar.style.width = `${(shownP * 100).toFixed(1)}%`;
        if (lanePos[s.i] !== pos) {
          lanePos[s.i] = pos;
          const lane = document.getElementById(`lane-${s.i}`);
          if (lane) lane.style.transform = `translateY(${pos * LANE_H}px)`;
        }
        if (posEl) posEl.textContent = s.p >= 1 ? `✓ ${Races().formatTime(s.r.time)}` : Utils.ordinal(pos + 1);
      });

      // Broadcast ticker: fire events as the race reaches them.
      while (nextEvent < raceEvents.length && raceEvents[nextEvent].at <= raceT) {
        const e = raceEvents[nextEvent++];
        const text = (EVENT_TEXT[e.type] || ((x) => x.type))(e);
        const mineE = e.schoolId === mySid(UI.state.game) || isMe(e.athleteId);
        const div = document.createElement('div');
        div.className = `tick ${e.type === 'lead' || e.type === 'kick' ? 'hot' : ''} ${mineE ? 'mine' : ''}`;
        div.textContent = `${Races().formatTime(e.at)} — ${text}`;
        const feed = ticker.querySelector('.race-ticker');
        if (feed) {
          feed.prepend(div);
          while (feed.children.length > 24) feed.lastChild.remove();
        }
      }

      // Live leaderboard with position-movement arrows (vs ~a second ago).
      board.innerHTML = `<h3>Live Leaders</h3>` + standings.slice(0, 10).map((s, pos) => {
        const prev = prevPos.get(s.r.athleteId);
        let move = '<span class="pos-move"> </span>';
        if (prev !== undefined && prev !== pos + 1) {
          move = prev > pos + 1
            ? `<span class="pos-move up">▲${prev - pos - 1}</span>`
            : `<span class="pos-move down">▼${pos + 1 - prev}</span>`;
        }
        return `
        <div class="attr-row" style="padding:2.5px 0;">
          <span class="${s.r.me ? 'me-name' : s.r.mine ? 'rc-mate' : ''}" style="${s.r.mine ? 'color:var(--accent-hover); font-weight:700;' : ''}">${pos + 1}. ${move}${Utils.escapeHtml(s.r.name)}${meTag(s.r.athleteId)}</span>
          <span style="color:var(--text-faint); font-size:11.5px;">${Utils.escapeHtml(UI.state.game.getSchool(s.r.schoolId)?.name || '')}</span>
        </div>`;
      }).join('');
      if (anim && (!anim.lastSnap || now - anim.lastSnap > 900)) {
        anim.lastSnap = now;
        standings.forEach((s, pos) => prevPos.set(s.r.athleteId, pos + 1));
      }

      // Live team score projection (Section 17): recomputed every frame from
      // the current position of every runner in the field. Leads change,
      // surges and fades move the score, and the board only locks once every
      // counted runner has crossed the line.
      const live = projectedScore(res, raceT);
      const prevTeamPos = anim.prevTeamPos || (anim.prevTeamPos = new Map());
      teams.innerHTML = `<h3>${live.locked ? '🔒 Final Team Score' : '📊 Projected Team Score'}</h3>` +
        live.teams.slice(0, 8).map((t, i) => {
          const prev = prevTeamPos.get(t.schoolId);
          let move = '<span class="pos-move"> </span>';
          if (prev !== undefined && prev !== i + 1) {
            move = prev > i + 1
              ? `<span class="pos-move up">▲</span>`
              : `<span class="pos-move down">▼</span>`;
          }
          return `
          <div class="attr-row" style="padding:2.5px 0;">
            <span style="${t.schoolId === mySid(UI.state.game) ? 'color:var(--accent-hover); font-weight:700;' : ''}">${i + 1}. ${move}${Utils.escapeHtml(UI.state.game.getSchool(t.schoolId)?.name || '?')}</span>
            <span>${t.points}${i > 0 ? ` <span style="color:var(--text-faint); font-size:10.5px;">+${t.points - live.teams[0].points}</span>` : ''}</span>
          </div>`;
        }).join('') +
        playerTeamPanel(UI.state.game, live.teams, live.entries, live.locked);
      if (anim && (!anim.lastTeamSnap || now - anim.lastTeamSnap > 900)) {
        anim.lastTeamSnap = now;
        live.teams.forEach((t, i) => prevTeamPos.set(t.schoolId, i + 1));
      }

      if (raceT >= lastFinish) {
        stopAnim();
        showFinal(UI.state.game, meet, document.getElementById('screen-container'));
        return;
      }
      anim.raf = requestAnimationFrame(frame);
    }
    anim.raf = requestAnimationFrame(frame);
  }

  /*
   * Live Team Score Projection (spec Part 2, Section 17). The projection is
   * computed from the CURRENT position of every runner in the field — the
   * live order blends finished runners (by time) with in-progress runners
   * (by distance covered from their real splits) — so team standings surge,
   * fade, and trade the lead naturally until the last scorer crosses.
   */
  function liveOrderAt(res, raceT) {
    const S = Races().SEGMENTS;
    const splits = res.splits || {};
    return res.finishers
      .map((f) => {
        const done = raceT >= f.time;
        let p = 1;
        if (!done) {
          const sp = splits[f.athleteId];
          if (!sp) p = raceT / f.time;
          else {
            let seg = 0;
            while (seg < S && sp[seg] < raceT) seg++;
            const segStart = seg === 0 ? 0 : sp[seg - 1];
            const segEnd = sp[Math.min(seg, S - 1)];
            const within = segEnd > segStart ? (raceT - segStart) / (segEnd - segStart) : 0;
            p = Utils.clamp((seg + within) / S, 0, 0.9999);
          }
        }
        return { f, p, done };
      })
      .sort((a, b) => (b.p - a.p) || (a.f.time - b.f.time));
  }

  // Project team scores from live positions. Once every counted runner
  // (top 7 of each scoring team) has finished, the score is locked final.
  function projectedScore(res, raceT) {
    const order = liveOrderAt(res, raceT);
    const entries = order.map((x) => ({ ...x.f, done: x.done }));
    const teams = Races().scoreRace(entries);
    const counted = entries.filter((e) => e.scoringPlace);
    const locked = counted.length > 0 && counted.every((e) => e.done);
    return { teams, entries, locked };
  }

  // The player's live scoring detail: who scores right now, displacement,
  // and the point gaps to the leader and the team chasing them.
  function playerTeamPanel(game, teams, entries, locked) {
    const mine = teams.find((t) => t.schoolId === mySid(game));
    if (!mine) return '';
    const idx = teams.indexOf(mine);
    const leader = teams[0];
    const behind = teams[idx + 1];
    const squad = entries.filter((e) => e.scoringPlace && e.schoolId === mySid(game));
    const scorers = squad.slice(0, 5);
    const displacers = squad.slice(5, 7);
    return `
      <div style="border-top:1px solid var(--border); margin-top:8px; padding-top:8px;">
        <div style="display:flex; justify-content:space-between; font-size:12px; color:var(--text-dim);">
          <span>${locked ? 'Final' : 'Projected'}: <strong style="color:var(--text);">${Utils.ordinal(mine.place)} — ${mine.points} pts</strong></span>
          <span>${mine.place === 1
            ? (teams[1] ? `Lead: ${teams[1].points - mine.points} pts` : '')
            : `Leader: +${mine.points - leader.points}`}${behind && mine.place !== 1 ? ` • Chaser: −${behind.points - mine.points}` : ''}</span>
        </div>
        <div style="font-size:11.5px; color:var(--text-faint); margin-top:4px;">
          Scoring: ${scorers.map((s) => `${Utils.escapeHtml(s.name.split(' ').pop())} (${s.scoringPlace}${s.done ? '' : '·live'})`).join(', ') || '—'}
        </div>
        ${displacers.length ? `<div style="font-size:11.5px; color:var(--text-faint);">Displacing: ${displacers.map((s) => `${Utils.escapeHtml(s.name.split(' ').pop())} (${s.scoringPlace})`).join(', ')}</div>` : ''}
      </div>`;
  }

  // Pack-gap color, relative to the field in that race: the tightest
  // quarter of packs is gold, the next quarter green, the loosest red.
  function gapTone(gap, res) {
    const gaps = ((res && res.teamScores) || []).map((t) => t.gap).filter((g) => typeof g === 'number').sort((a, b) => a - b);
    if (gaps.length < 4) return 'ok';
    const pct = gaps.filter((g) => g < gap).length / gaps.length;
    return pct < 0.25 ? 'tight' : pct < 0.5 ? 'good' : pct < 0.75 ? 'ok' : 'loose';
  }

  /*
   * Pack Report: how tightly the player's five scorers ran together — the
   * 1–5 gap, their average time, and a strip placing each scorer between the
   * team's 1st and 5th runner.
   */
  function packReportHtml(game, res) {
    const R = Races();
    const mine = R.packStats(res, mySid(game));
    if (!mine) return '';
    const ft = R.formatTime;
    const fg = R.formatGap;
    const scorers = res.finishers.filter((f) => f.schoolId === mySid(game)).slice(0, 5);
    const best = R.tightestPack(res);
    const winner = res.teamScores[0];
    const span = Math.max(0.1, mine.gap);
    const dots = scorers.length === 5 ? scorers.map((f, i) => {
      const pct = ((f.time - scorers[0].time) / span) * 100;
      return `<span class="pack-dot" style="left:${pct.toFixed(1)}%;" title="${Utils.escapeHtml(f.name)} — ${ft(f.time)} (${Utils.ordinal(f.place)})">${i + 1}</span>`;
    }).join('') : '';
    return `
      <div class="pack-report">
        <h3>🧩 Pack Report</h3>
        <div class="pack-stats">
          <div class="pack-stat ${gapTone(mine.gap, res)}"><div class="v">${fg(mine.gap)}</div><div class="l">1–5 gap</div></div>
          <div class="pack-stat"><div class="v">${ft(mine.avg)}</div><div class="l">Top-5 average</div></div>
        </div>
        ${dots ? `<div class="pack-strip" aria-label="Scorers between your 1st and 5th runner"><div class="pack-line"></div>${dots}</div>
        <div class="pack-strip-ends"><span>${ft(scorers[0].time)}</span><span>${ft(scorers[4].time)}</span></div>` : ''}
        <div class="pack-note">
          ${best ? `Tightest pack: <strong>${Utils.escapeHtml(game.getSchool(best.schoolId)?.name || '?')}</strong> (${fg(best.gap)})` : ''}
          ${winner && typeof winner.gap === 'number' && winner.schoolId !== mySid(game) ? ` · Winners ${Utils.escapeHtml(game.getSchool(winner.schoolId)?.name || '?')}: ${fg(winner.gap)}` : ''}
        </div>
      </div>`;
  }

  function showFinal(game, meet, container) {
    UI.state.raceFinalShown = true;
    // Athlete Career: accomplishment and result pop-ups wait for the final.
    if (game.isAthlete && game.isAthlete() && UI.athletePopups) {
      setTimeout(() => { if (!document.getElementById('active-modal') && UI.state.currentScreen === 'racecenter') UI.athletePopups(game); }, 700);
    }
    const res = meet.results[activeGender];
    const track = container.querySelector('#race-track');
    const board = container.querySelector('#live-board');
    const teams = container.querySelector('#live-teams');
    if (!track) return;
    const ft = Races().formatTime;

    // Regional-meet Nationals-qualification badges (Update 20): once the field
    // is set, a completed regional shows who advances — automatic team bids,
    // at-large team bids, and individual qualifiers.
    // High school: the sectional sends teams and runners to State (🎟 ST),
    // Nike Cross Regionals sends them to NXN — the same markers.
    const isRegional = meet.type === 'regional' || meet.hsKind === 'nxr';
    const isSectional = meet.hsKind === 'regional';
    const natLabel = meet.hs ? 'NXN' : 'Nationals';
    const teamBidBadge = (t) => {
      if (isSectional && t.stateBid) return ' <span title="Qualified for the State Championship" style="color:var(--success); font-weight:700; font-size:10.5px;">🎟 ST</span>';
      if (!isRegional || !t.nationalsBid) return '';
      return t.nationalsBid === 'auto'
        ? ` <span title="Qualified for ${natLabel} — automatic bid" style="color:var(--success); font-weight:700; font-size:10.5px;">🎟 NQ</span>`
        : ` <span title="Qualified for ${natLabel} — at-large bid" style="color:var(--accent); font-weight:700; font-size:10.5px;">🎟 AL</span>`;
    };
    const indivQualBadge = (f) => (isSectional && f.stateIndividual)
      ? ' <span title="Qualified for the State Championship as an individual" style="color:var(--accent); font-weight:700; font-size:10.5px;">🎟 ST</span>'
      : (isRegional && f.nationalsIndividual && !f.nationalsTeamQualifier)
      ? (f.nationalsIndividualAtLarge ? ' <span title="Qualified for Nationals as a national at-large individual" style="color:var(--accent); font-weight:700; font-size:10.5px; white-space:nowrap;">🎟 IQ·AL</span>' : '') || ' <span title="Qualified for Nationals as an individual (a top-10 regional finish)" style="color:var(--accent); font-weight:700; font-size:10.5px;">🎟 IQ</span>'
      : '';

    const winner = res.finishers[0];
    // A course record set in this race (Course Records): headline it.
    const crFinisher = res.finishers.find((f) => f.cr === 'NCR');
    const crBanner = crFinisher ? `
      <div style="margin:0 0 12px; padding:10px 12px; background:var(--accent-soft); border:1px solid var(--accent); border-radius:8px; font-size:13px;">
        🏆 <strong>NEW COURSE RECORD</strong> — ${UI.personName(game, 'ath', crFinisher.athleteId, crFinisher.name)}
        (${Utils.escapeHtml(game.getSchool(crFinisher.schoolId)?.name || '?')}) runs <strong>${ft(crFinisher.time)}</strong> — the fastest ${activeGender === 'M' ? "men's" : "women's"} time ever on this course.
      </div>` : '';
    // A national record set in this race: the biggest headline of all.
    const nrFinisher = res.finishers.find((f) => f.nr);
    const nrBanner = nrFinisher ? `
      <div style="margin:0 0 12px; padding:10px 12px; background:var(--accent-soft); border:1px solid var(--gold, #d4af37); border-radius:8px; font-size:13px;">
        🇺🇸 <strong>NEW NATIONAL RECORD</strong> — ${UI.personName(game, 'ath', nrFinisher.athleteId, nrFinisher.name)}
        (${Utils.escapeHtml(game.getSchool(nrFinisher.schoolId)?.name || '?')}) runs <strong>${ft(nrFinisher.time)}</strong> — the fastest ${activeGender === 'M' ? "men's" : "women's"} ${gDist(meet, activeGender)} ever run.
      </div>` : '';
    // Full individual results (Update 12): every finisher is published, and
    // at championship races the honor earners — All-Americans at nationals,
    // All-Conference at the conference meet — are marked with the honor
    // emoji (Update 13: no gold highlighting — the symbol is the award).
    const honor = UI.meetHonorInfo(meet);
    track.innerHTML = `
      <h2>Final — ${gDist(meet, activeGender)}</h2>
      <div style="margin:10px 0 14px; padding:12px; background:var(--accent-soft); border-radius:8px;">
        🥇 <strong class="clickable${isMe(winner.athleteId) ? ' me-name' : !VIEW.me ? ' rc-mate' : ''}" data-ath="${winner.athleteId}" style="cursor:pointer; color:var(--accent-hover);">${Utils.escapeHtml(winner.name)}</strong> (<span class="clickable" data-school="${winner.schoolId}" style="cursor:pointer;">${Utils.escapeHtml(game.getSchool(winner.schoolId)?.name || '?')}</span>)
        — ${ft(winner.time)}${UI.crTag ? UI.crTag(winner) : ''}${UI.nrTag ? UI.nrTag(winner) : ''}
      </div>
      ${nrBanner}
      ${crBanner}
      ${honor ? `<div style="margin:0 0 10px; padding:8px 12px; border:1px solid var(--border); border-radius:8px; color:var(--text-dim); font-size:12.5px;">
        <span data-keep-emoji>${honor.icon}</span> Championship race — the top ${honor.count} finishers earn <strong>${honor.label}</strong> honors, marked <span data-keep-emoji>${honor.icon}</span> below.
      </div>` : ''}
      <h3 style="margin-bottom:6px;">Full Results — ${res.finishers.length} finishers${res.dnfs && res.dnfs.length ? ` • ${res.dnfs.length} DNF` : ''}</h3>
      ${(res.finishers.some((f) => f.cr) || res.finishers.some((f) => f.nr)) ? `<div style="color:var(--text-faint); font-size:11.5px; margin-bottom:6px;">${res.finishers.some((f) => f.cr) ? '<span class="cr-badge">CR</span> Course Record' : ''}${res.finishers.some((f) => f.nr) ? `${res.finishers.some((f) => f.cr) ? ' · ' : ''}<span class="cr-badge nr">NR</span> National Record` : ''}</div>` : ''}
      <div class="table-wrap" style="max-height:420px; overflow-y:auto;">
        <table class="data">
          <thead><tr><th class="col-rank">Pl</th><th class="col-grow">Runner</th><th class="hide-mobile">School</th><th class="num">Time</th></tr></thead>
          <tbody>
            ${res.finishers.map((f) => {
              const honored = honor && f.place <= honor.count;
              const mine = f.schoolId === mySid(game);
              return `
              <tr class="${isMe(f.athleteId) ? 'me-row' : ''}" ${mine || isMe(f.athleteId) ? 'style="background:var(--accent-soft);"' : ''}>
                <td>${f.place}</td>
                <td class="clickable${isMe(f.athleteId) ? ' me-name' : mine || !VIEW.me ? ' rc-mate' : ''}" data-ath="${f.athleteId}" style="cursor:pointer; color:var(--accent-hover);">${UI.avatar(game.getAthlete(f.athleteId) || (game.world.recruits || {})[f.athleteId] || { name: f.name, gender: activeGender }, { size: 20 })} ${Utils.escapeHtml(f.name)}${meTag(f.athleteId)}${honored ? ` <span data-keep-emoji class="honor-mark" title="${honor.label}">${honor.icon}</span>` : ''}${indivQualBadge(f)}${f.pb && isMe(f.athleteId) ? ' <span class="pb-chip" title="Personal best">PB</span>' : ''}<div class="cell-sub mobile-only rk-ind-sub">${Utils.escapeHtml(game.getSchool(f.schoolId)?.name || '?')}</div></td>
                <td class="clickable hide-mobile" data-school="${f.schoolId}" style="font-size:12px; cursor:pointer;">${Utils.escapeHtml(game.getSchool(f.schoolId)?.name || '?')}</td>
                <td class="num">${ft(f.time)}${UI.crTag ? UI.crTag(f) : ''}${UI.nrTag ? UI.nrTag(f) : ''}</td>
              </tr>`;
            }).join('')}
            ${(res.dnfs || []).map((d) => {
              const mine = d.schoolId === mySid(game);
              return `
              <tr ${mine ? 'style="background:var(--accent-soft); color:var(--text-faint);"' : 'style="color:var(--text-faint);"'}>
                <td title="Did Not Finish">DNF</td>
                <td class="clickable" data-ath="${d.athleteId}" style="cursor:pointer;">${UI.avatar(game.getAthlete(d.athleteId) || { name: d.name, gender: activeGender }, { size: 20 })} ${Utils.escapeHtml(d.name)}<div class="cell-sub mobile-only rk-ind-sub">${Utils.escapeHtml(game.getSchool(d.schoolId)?.name || '?')}</div></td>
                <td class="clickable hide-mobile" data-school="${d.schoolId}" style="font-size:12px; cursor:pointer;">${Utils.escapeHtml(game.getSchool(d.schoolId)?.name || '?')}</td>
                <td class="num" title="${d.reason === 'bonk' ? 'Ran out of energy' : 'Injury or mishap'}">DNF</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;

    const fg = Races().formatGap;
    board.innerHTML = `<h3>Final Team Scores</h3>
      <div class="attr-row team-score-head"><span>Team</span><span>Pts · <span title="1–5 gap: the time between a team's 1st and 5th scorer">1–5 gap</span></span></div>` + res.teamScores.slice(0, 15).map((t) => `
      <div class="attr-row clickable" data-school="${t.schoolId}" style="padding:3px 0; cursor:pointer;">
        <span style="${t.schoolId === mySid(game) ? 'color:var(--accent-hover); font-weight:700;' : ''}">${t.place}. ${UI.meetPollTag(game, res, t.schoolId, activeGender)}${Utils.escapeHtml(game.getSchool(t.schoolId)?.name || '?')}${teamBidBadge(t)}</span>
        <span>${t.points}${typeof t.gap === 'number' ? ` <span class="pack-gap-chip ${gapTone(t.gap, res)}">${fg(t.gap)}</span>` : ''}</span>
      </div>`).join('') + (isRegional && res.teamScores.some((t) => t.nationalsBid) ? `
      <div style="color:var(--text-faint); font-size:11px; margin-top:6px;">🎟 <strong style="color:var(--success);">NQ</strong> auto bid · <strong style="color:var(--accent);">AL</strong> at-large · <strong style="color:var(--accent);">IQ</strong> individual → ${natLabel}</div>` : '')
      + (isSectional && res.teamScores.some((t) => t.stateBid) ? `
      <div style="color:var(--text-faint); font-size:11px; margin-top:6px;">🎟 <strong style="color:var(--success);">ST</strong> team and individual qualifiers → the State Championship</div>` : '');

    // Every runner and team on the results board opens a profile (Phase 3).
    const wire = (root) => {
      root.querySelectorAll('[data-ath]').forEach((el) => {
        el.addEventListener('click', (e) => { e.stopPropagation(); UI.openAthlete(game, el.dataset.ath); });
      });
      root.querySelectorAll('[data-school]').forEach((el) => {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          const s = game.getSchool(el.dataset.school);
          if (s && s.hs) { if (UI.showHsSchoolCard) UI.showHsSchoolCard(s, game); }
          else if (s) UI.showSchoolCard(s, game);
        });
      });
    };
    wire(track); wire(board);

    const mySplits = res.splits && res.finishers.filter((f) => f.schoolId === mySid(game) || isMe(f.athleteId))
      .sort((x, y) => (isMe(y.athleteId) - isMe(x.athleteId)) || (x.place - y.place)).slice(0, 7);
    teams.innerHTML = packReportHtml(game, res) + planLine(res) + (mySplits && mySplits.length ? `<h3>Your Splits (per km)</h3>` +
      mySplits.map((f) => {
        const sp = res.splits[f.athleteId];
        if (!sp) return '';
        const kms = Races().kmSplits(sp, res.distanceM);
        return `<div class="km-splits" style="margin-bottom:8px;">
          <div style="font-size:12.5px;" class="${isMe(f.athleteId) ? 'me-name' : ''}">${UI.personName(game, 'ath', f.athleteId, f.name, { link: false, size: 18 })}${meTag(f.athleteId)} — ${ft(f.time)} (${Utils.ordinal(f.place)})</div>
          <div style="font-size:11px; color:var(--text-faint);">${kms.map((k) => `<span class="km-split" title="${Number.isInteger(k.km) ? `${k.km} km` : `${k.km} km finish`} — ${ft(k.at)} elapsed">${Number.isInteger(k.km) ? `${k.km}k` : 'Fin'} ${ft(k.split)}</span>`).join(' · ')}</div>
        </div>`;
      }).join('') : '<h3>Team Scores Locked</h3>');

  }

  // Athlete Career: the race plan your runner ran and how it played out.
  function planLine(res) {
    const p = res.myPlan;
    if (!p || !VIEW.me) return '';
    const D = window.XCD.data;
    const coach = D.racePhilosophy(p.coach);
    const own = p.key !== 'team' && (D.ATHLETE_CAREER.RACE_STRATEGIES.find((s) => s.key === p.key) || null);
    const plan = own ? `${own.icon} ${own.label} (your own plan)` : `📋 Coach's plan: ${coach.label}`;
    const how = `${Utils.ordinal(p.early)} at 2K${p.place ? ` → ${Utils.ordinal(p.place)} at the finish` : ' → did not finish'}${p.faded ? ' · faded late' : ''}`;
    return `<div class="ac-note race-plan-line" style="margin:6px 0 10px;"><b>Your race plan:</b> ${plan} · ${how}</div>`;
  }

  // Back to the screen's load-in defaults (tabs, sub-tabs, toggles, filters).
  // Called by the shell whenever the player navigates INTO this screen, so
  // leaving a tab and coming back always lands on its default view.
  function reset() {
    activeGender = 'M';
  }

  UI.screens.racecenter = { render, reset, projectedScore, liveOrderAt, playerTeamPanel, packReportHtml, gapTone };
})();
