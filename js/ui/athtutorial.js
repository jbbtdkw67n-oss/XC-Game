/*
 * XC Dynasty - Athlete Career tutorial (Phase 7).
 *
 * Two pieces that use the same overlay as the coach tutorial:
 *   - A walkthrough for a new runner: My Runner and the weekly time budget,
 *     recruitment, Life & NIL, your coach, Dynasty Points, the portal, and
 *     where the career ends up (coaching). Offered once, when the runner is
 *     created, and skippable.
 *   - A coaching intro the first time the dynasty opens with your former
 *     runner as an assistant coach: what an assistant does, where the saved
 *     points went, and how the climb to head coach works.
 *
 * State: gs.athleteTutorial = { pending } and gs.athleteCareer.coachIntro =
 * { pending }, both saved with the game.
 */
(function () {
  'use strict';
  const UI = window.XCD.ui;
  const Utils = window.XCD.core.Utils;
  const esc = (s) => Utils.escapeHtml(String(s == null ? '' : s));

  const RUNNER_STEPS = [
    {
      icon: '🏃', title: 'Your Running Career',
      body: (g) => {
        const a = g.getPlayerAthlete();
        return `You are <strong>${esc(a ? a.fullName : 'a runner')}</strong>, a high school senior with college dreams.
          You don't set the training or pick the lineup; you live the life of a runner. Choose how to spend each week,
          race well, keep your grades up, and build the career that turns into a coaching career.
          <br><br>The whole time, the world around you plays out exactly as it does for a coach: other programs recruit,
          race, hire and fire, and the record books fill up.`;
      }
    },
    {
      icon: '⏱', title: 'My Runner and Your Week',
      body: () => `<strong>My Runner</strong> is home base. Each week you split your time between
        <strong>training, school, social life and rest</strong>. More training builds fitness but wears you down;
        school keeps you eligible; rest keeps you healthy; social life keeps you happy.
        <br><br>You also choose how closely to <strong>follow the coach's plan</strong> and your
        <strong>race strategy</strong> for each meet. Press <strong>Advance Week ▸</strong> when you're ready.`
    },
    {
      icon: '🎯', title: 'Getting Recruited',
      body: () => `Your senior fall is recruitment. Programs that like your times reach out, you narrow it to a
        <strong>Top 5</strong>, take <strong>official visits</strong>, and commit. Signing Day is Week 19.
        <br><br>Run well and more doors open. Nike Cross Nationals in December is your last chance to impress.`
    },
    {
      icon: '💸', title: 'Life & NIL',
      body: () => `<strong>Life & NIL</strong> is your money and your story: NIL deals, purchases that help on and off
        the course, and the choices that come up along the way, from parties before big races to friends who need
        help. Many are part of longer storylines, and what you choose follows you.`
    },
    {
      icon: '🧢', title: 'Your Coach',
      body: () => `On the <strong>Coach</strong> screen you track your relationship with your college coach. Talk to
        them about your role, your training or your goals; good standing earns a spot in the top 7 and a bigger
        scholarship. Coaches leave, too: when yours does, you can stay or enter the <strong>transfer portal</strong>.
        You can also enter the portal yourself in the offseason.`
    },
    {
      icon: '⭐', title: 'Dynasty Points',
      body: () => `Titles, honors, wins, good grades and breakthrough seasons earn <strong>Dynasty Points</strong>.
        Spend them on your runner's ratings now, or save them: <strong>every point you haven't spent becomes a coach
        point</strong> when you start coaching.`
    },
    {
      icon: '🎓', title: 'After the Last Race',
      body: () => `You get five seasons. After nationals in your final season, programs offer you a job as an
        <strong>assistant coach</strong>. Your alma mater is always one of them, and better programs come from a
        better alma mater. Your runner graduates into the record books and the dynasty carries on with you as a
        coach, in the same world. Good luck!`
    }
  ];

  const COACH_STEPS = [
    {
      icon: '🧢', title: 'Welcome to the Staff',
      body: (g) => {
        const coach = g.getPlayerCoach();
        const school = g.getPlayerSchool();
        const head = school && g.getCoach(school.coachId);
        const pts = ((g.athleteCareer || {}).graduation || {}).points || 0;
        return `Coach <strong>${esc(coach ? coach.fullName : '')}</strong>, you're the new assistant coach at
          <strong>${esc(school ? school.name : '')}</strong>${head ? ` under head coach ${esc(head.fullName)}` : ''}.
          You start with the standard ratings for a new assistant coach${pts ? `, plus <strong>${pts} coach point${pts === 1 ? '' : 's'}</strong>
          saved from your running career. Spend them under My Program → Coach` : ''}.`;
      }
    },
    {
      icon: '📞', title: 'What an Assistant Does',
      body: () => `As the <strong>recruiting coordinator</strong> you run the recruiting board: letters, calls, visits
        and scholarship offers. The head coach sets training and picks the lineup. Your results build your
        reputation, and the job market opens every offseason: assistant jobs at bigger programs, and in time a
        head coaching chair of your own.`
    },
    {
      icon: '📖', title: 'Your Running Career Lives On',
      body: () => `Your runner is in the record books for good: the alumni ledger, your coach profile's former runner
        line, and <strong>History → My Career</strong>. The full coaching guide is the same one every coach gets:
        the Inbox lists everything that needs you each week.`
    }
  ];

  function overlayEl() { return document.getElementById('tutorial-overlay'); }
  function removeOverlay() { const el = overlayEl(); if (el) el.remove(); }
  function save(game) { try { window.XCD.engine.SaveManager.autoSave(game); } catch (e) { /* best-effort */ } }

  function showOverlay(html, onMount) {
    removeOverlay();
    const el = document.createElement('div');
    el.id = 'tutorial-overlay';
    el.innerHTML = `<div class="tutorial-card">${html}</div>`;
    document.body.appendChild(el);
    if (onMount) onMount(el);
  }

  function showStep(game, steps, i, done, lastLabel) {
    const step = steps[i];
    const last = i === steps.length - 1;
    showOverlay(`
      <div class="tutorial-step">
        <div class="tutorial-dots">${steps.map((s, j) => `<span class="tutorial-dot ${j === i ? 'active' : j < i ? 'done' : ''}"></span>`).join('')}</div>
        <div class="tutorial-emblem">${step.icon}</div>
        <h2>${step.title}</h2>
        <p class="tutorial-step-text">${step.body(game)}</p>
        <div style="display:flex; gap:8px; margin-top:18px;">
          ${i > 0 ? '<button class="btn" id="tut-back">← Back</button>' : ''}
          <button class="btn primary" id="tut-next" style="flex:1;">${last ? lastLabel : 'Next →'}</button>
        </div>
        ${last ? '' : '<button class="btn tutorial-skip-link" id="tut-skip">Skip the rest</button>'}
      </div>`, (el) => {
      const back = el.querySelector('#tut-back');
      if (back) back.addEventListener('click', () => showStep(game, steps, i - 1, done, lastLabel));
      el.querySelector('#tut-next').addEventListener('click', () => (last ? done() : showStep(game, steps, i + 1, done, lastLabel)));
      const skip = el.querySelector('#tut-skip');
      if (skip) skip.addEventListener('click', done);
    });
  }

  function showRunnerIntro(game) {
    const a = game.getPlayerAthlete();
    const finish = () => {
      game.athleteTutorial.pending = false;
      removeOverlay();
      save(game);
      UI.renderShell();
    };
    showOverlay(`
      <div class="tutorial-story">
        <div class="tutorial-emblem">🏃</div>
        <h2>From Runner to Coach</h2>
        <p class="tutorial-story-text">Every legendary coach started somewhere. You start as ${esc(a ? a.firstName : 'a')} high school senior with five college seasons ahead, and the coaching career comes after.</p>
        <button class="btn primary" id="atut-start" style="width:100%; margin-top:16px;">📖 Show Me How It Works</button>
        <button class="btn" id="atut-skip" style="width:100%; margin-top:8px;">Skip, I'll Figure It Out</button>
      </div>`, (el) => {
      el.querySelector('#atut-start').addEventListener('click', () => showStep(game, RUNNER_STEPS, 0, finish, '🏁 Let’s Run!'));
      el.querySelector('#atut-skip').addEventListener('click', finish);
    });
  }

  // The story of the runner's career, from the record: where they ran and
  // what they won.
  function careerStory(game, r) {
    const ac = game.athleteCareer;
    const schools = (r.stops || []).map((x) => x.school).filter(Boolean);
    const where = schools.length > 1 ? `${schools.slice(0, -1).join(', ')} and ${schools[schools.length - 1]}` : schools[0] || r.lastSchool || 'college';
    const h = r.honors || {};
    const acc = r.accolades || [];
    const count = (t) => acc.filter((x) => x.type === t).length;
    const wins = [];
    if (h.natChamp) wins.push(h.natChamp > 1 ? `${h.natChamp} national titles` : 'a national title');
    if (h.allAmerican) wins.push(h.allAmerican > 1 ? `${h.allAmerican} All-American honors` : 'All-American honors');
    if (h.confChamp) wins.push(h.confChamp > 1 ? `${h.confChamp} conference titles` : 'a conference title');
    else if (h.allConference) wins.push('All-Conference honors');
    const hsState = count('hsStateChamp') + count('hsStateChampion');
    const AR = window.XCD.engine.AthleteRecruiting;
    let nxn = null;
    try { const n = AR && AR.state(game) && AR.state(game).nxn; nxn = n && n.place; } catch (e) { nxn = null; }
    if (!nxn) nxn = count('nxnAllAmerican') + count('nxnChampion') || null;
    const hsLine = hsState ? ' A state champion in high school' + (nxn ? ` who raced at Nike Cross Nationals` : '') + ', ' : nxn ? ' A Nike Cross Nationals qualifier in high school, ' : ' ';
    const excelled = h.natChamp || h.allAmerican ? 'excelling' : h.confChamp || h.allConference ? 'starring' : 'competing';
    const list = wins.length ? `, collecting ${wins.length > 1 ? `${wins.slice(0, -1).join(', ')} and ${wins[wins.length - 1]}` : wins[0]}` : '';
    const name = r.first || (r.name || 'you').split(' ')[0];
    return `After ${excelled} as a runner at ${esc(where)}${esc(list)}, ${esc(name)} hangs up the spikes.${esc(hsLine)}${hsLine.trim() ? 'you' : 'You'} know this sport from the start line. Now the same world meets you as a coach: recruit, train, and lead your way to becoming a legendary college coach.`;
  }
  UI.athleteCareerStory = careerStory;

  function showCoachIntro(game) {
    const ac = game.athleteCareer;
    const r = (ac.graduation || {}).runner || {};
    const finish = () => {
      ac.coachIntro.pending = false;
      removeOverlay();
      save(game);
      UI.renderShell();
    };
    showOverlay(`
      <div class="tutorial-story">
        <div class="tutorial-emblem">🎓</div>
        <h2>A New Chapter</h2>
        <p class="tutorial-story-text">${careerStory(game, r)}</p>
        <div class="tutorial-signature">— Coach ${esc(r.last || '')}, ${game.year}</div>
        <button class="btn primary" id="ctut-start" style="width:100%; margin-top:16px;">🧢 Start Coaching</button>
      </div>`, (el) => {
      el.querySelector('#ctut-start').addEventListener('click', () => showStep(game, COACH_STEPS, 0, finish, '🏁 Let’s Coach!'));
    });
  }

  function onShellRender(game) {
    if (!game || overlayEl()) return;
    if (game.isAthlete && game.isAthlete() && game.athleteTutorial && game.athleteTutorial.pending && game.getPlayerAthlete()) {
      showRunnerIntro(game);
      return;
    }
    const ac = game.athleteCareer;
    if (ac && ac.coachIntro && ac.coachIntro.pending && !game.isAthlete()) showCoachIntro(game);
  }

  UI.athleteTutorial = { onShellRender, RUNNER_STEPS, COACH_STEPS, showRunnerIntro, showCoachIntro };
})();
