# Automated test suite

End-to-end tests that drive the real game in headless Chromium via Playwright.

Run them all with `npm test` (2 at a time, the three long soak runs skipped),
`npm run test:soak` for everything, or `npm test -- <name-filter>`. Logs land in
`tests/.logs/`.

```bash
npm i -g playwright   # or: npm i playwright (and ensure a chromium is installed)
node tests/test-phase1.js      # season structure, rollover→dashboard, conference filter
node tests/test-phase23.js     # weekly planner, 6 core attributes, development balance
node tests/test-phase4.js      # dynamic race engine: passing, kicks, fades, events
node tests/test-phase5.js      # coach creation, 4 ratings, archetypes, upgrade points
node tests/test-phase6to9.js   # facilities, 14/14 rosters + walk-ons, individual qualifiers, weekly flow
node tests/test-update2.js     # Update 2: save migration, mileage/taper, reputation, divisions, ledgers
node tests/test-update3.js     # Update 3: filter stress, 3 divisions, Pre-Nationals, auto-recruit, rest/morale/mileage, 40-season stability
node tests/test-20seasons.js   # 20-season stress sim + balance + full UI sweep + save/load
node tests/test-update5.js     # Update 5: assistant-coach path + promotion, relationship attrs, seat status, altitude, blue-chip floor
node tests/test-update6.js     # Update 6: creation wizard, Legacy Dynasty Mode (retire → successor), coaching trees, training overhaul + periodization, CPU tiers, wave recruiting, staff management
node tests/test-injuries.js    # Injury System Expansion: layoff costs, Recovering return-to-form phase, career injury ledgers, major-injury toll on potential/growth, durability, UI, save round-trip
node tests/test-offseason.js   # Offseason progression report (Work Ethic driven, class curve, full before→after UI), Hot Seat reset on school change, either-program expectations
node tests/test-transferrisk.js # Transfer Desire levels, reasons/anchors reveal, Zero Morale Rule portal entries, stagnation/injury desire inputs, roster + profile UI
node tests/test-hspb.js        # HS 5K PBs: gender distributions, ability correlation + potential independence, state champions, NXN finishes, prep history through enrollment, UI, save round-trip
node tests/test-livescore.js   # Live team score projection: dynamic per-frame scoring from real splits, convergence to the official final, lock timing, player scoring panel, broadcast render
node tests/test-week1.js       # Week 1 admin phase: checklist gates Week 2, schedule finalization + Pre-Nationals lock, DI 14-athlete limit with player cuts + CPU trim, rollover reset
node tests/test-staff-market.js # Staff market: applicants/free agents/other staffs/small-program head coaches, hiring reach cap, interest + fixed answers, a yes refills the old chair, Staff tab UI; carousel: shock exits, tenure-weighted partings, ~1 in 8 programs changing coaches a year
node tests/test-career-realism.js # Career realism: hot seat clock/cooling/anchor, job-market candidacy vs the real field (track record, hopper, stigma, division caps), weekly market moves, post-firing market, assistant pedigree, assistant retention
node tests/test-staff.js       # Assistant value (dev/chemistry/morale/recruiting/peaking wiring), free-agent pool, comparison panel + profiles, open job market (all chairs, Interest %, apply/reject flow, offseason-only)
node tests/test-facilities.js  # Five-facility overhaul: shape + old-save migration, rehab/indoor-track/training-center implications, success+size fundraising, panel UI
node tests/test-100seasons.js  # Century soak (~9 min): talent stability, health rates, staffing/roster/facility integrity, records, save size + round-trip
node tests/test-prestige-longrun.js # Prestige tiers soak (~8 min, 20 seasons): blue-blood floor, DII/DIII caps, small 90+ club, champion variety in all six title races
node tests/test-updatex.js     # Update X: 6,000-recruit classes, DIII "Offer Roster Spot" wording, mandatory signing for offered recruits, near-universal CPU signing coverage, Auto Recruiting real economy, intimate portal markets (2-4 suitors), CPU championship fitness
node tests/test-update11.js    # Update 11: recruit-to-need signing targets (quality over quantity — full coverage, ~3-5/gender, <15% of DI freshmen cut), quality-weighted class rankings (3 four-stars > 8 three-stars; top classes star-heavy), diamonds in the rough (perceived vs true potential, noisy scout notes), division-preference recruits, 2-4 suitor portal, summer transfer window (DI cuts → DII/DIII, weeks 1-3), carousel closes after accepting a job, transfer-in risk grace
node tests/test-update12.js    # Update 12 (Living History & Legacy): GOAT lists (top-40, weighted legacy scores, dynamic recalc), championship-team snapshots, legacy leaderboards (sortable + division/conference filters), clickable profiles everywhere (incl. graduated legends), program history archive/records/hall of fame, mileage +10/-10 quick sets, unpursued transfers, D1/D2 regional 10K + Pre-Nats 8K distance fix, save round-trip of new history
node tests/test-update13-features.js # Update 13 (Balance/Coach Progression/Training): Double Threshold workout, Sway action + gating, elite-coach recruit motivation, role-aware reputation tiers, Reset Ideal Training (phase-appropriate), Build-phase advice/eval alignment, facility decay + floor, Hot Seat 3-season firing, philosophy fatigue relief, mileage scaling M75/W60, GOAT division weighting
node tests/test-groundwork.js       # Groundwork: settings (neutral defaults, clamping, save round-trip), events + inbox, Sim.advanceUntil targets/stops, save index (fast listing, legacy backfill, rename, delete)
node tests/test-save-compaction.js  # Lean saves: default athlete fields omitted, drifting floats rounded, history tuple-packed + string-interned; exact round-trip and pre-compaction saves still load
node tests/test-save-pacing.js     # Phone performance: autosaves paced (every 3 weeks / new season / leaving the page / quit), gzipped saves in small pieces (page stays responsive), exact round trip incl. emoji, writes in order, old plain saves load, rename sticks
node tests/test-save-pieces.js     # Phone performance 2: saves streamed in pieces (gzip-parts) + one record per history section rewritten only when it changed, backup/lenient fallback, old gzip saves load, rename/delete/list; other teams keep 4 races (player's team 8, old saves trimmed); Sim To progress card + Stop
node tests/test-save-safety.js     # Save safety: a tap or a week during a streaming save drops it and a save of one moment follows (one-go save after two drops); tiny history changes saved; delete/rename during a save; two tabs; no saves started during a long sim; corrupt pieces fall back to the backup; emoji/line breaks round-trip; a failed write stays unsaved
node tests/test-racecenter-speed.js # Race Center replay: 1×/2×/4× highlight matches the real playback rate (clock runs 2×/4× as fast), survives Replay + Men/Women switch
node tests/test-roadmap-features.js # Sim-to-date menu + report, pack stats, Kolas at-large + DI individual qualifying (4/regional, top 25, +2 at-large), Inbox, one-time job popup, settings presets/theme/text size, injuryRate 0, no God Mode
node tests/test-achievements.js     # Achievements: 22 coach + 15 athlete goals, unlocks from real ledgers (titles, nationals results, streaks, the runner's accolades), news/Inbox/toast, save round-trip + quiet catch-up, the Coach/Athlete tabs, phone layout
node tests/test-build-bundle.js     # Release bundle: build:www joins the scripts into www/js/app.js, index.html + sw.js point at it, and the game plays from it
node tests/test-retire-athlete.js   # Retire into an Athlete Career: offseason-only choice, saved, can be called off; at the rollover the coach is sealed in the record books, the old program rehires, the runner's senior fall starts in the same world; the runner plays on; the Retire dialog's two paths
node tests/test-update21.js        # Inbox clear (one / filter / all), true 1 km splits, Pack Report w/o pack-in-field, sectioned menu, Week 1 card on top + gone when done, no Trophy Case / Coach's Desk, fixed course terrain + yearly weather + fast/slow courses, American Rivers Conference (DIII) incl. filters + save backfill
node tests/test-clean-ui.js        # Clean UI: titles = menu labels (no emoji), section labels on long screens, table columns, Save/Load actions fit, honor tiles + tables on History Awards/Champions and News Awards
node tests/test-sw-precache.js     # Offline install: sw.js precaches every script/stylesheet index.html loads (no browser needed)
node tests/test-update23.js        # Difficulty-scaled transfer pressure (player only, reasons only), Auto Recruiting works board picks first (offers, stays on board, staff tags, removed picks stay off), one-click ideal mileage, one-line names in the Training squad monitor
node tests/test-dev-rework.js     # Development core: honest training-response labels, foundation boost below 75, Late Bloomers emerge (trail as freshmen, grow more as juniors; nothing locked), summer obeys the ceiling, Training Response + Training Age + Ceiling Here on the player card
node tests/test-progression-realism.js # Progression realism (3 simulated seasons): Fr < So, juniors keep improving, seniors still improve; flat/worse seasons happen, permanent loss rare; training age ~1/yr; late/early bloomers emerge; in-season builds less than the off-season; underfueling (more in women); no age-only regression; setback bank capped + comes back once fixed; year quality follows its causes; raw untrained talent surges; transition years; learned training response; every summer decline has a cause; save round trip
node tests/test-followers.js     # Following the coach: per-athlete coach-relationship spread (rapport, Top 7, new-coach reset), Bring Your Runners pitch (3 picks, bond + fit odds, never 100%, one roll), rollover move with bond intact, CPU followers, Transferred-from pill + ledger, save round-trip
node tests/test-balance.js         # Philosophy & strategy balance: no Threshold Focus (old saves migrate), every philosophy and race strategy has mechanical strengths AND weaknesses, none dominates, form effects reach the engine, pack running tightens the 1-5 spread
node tests/test-update24.js        # Championship Top 7 (Season Performance default + old-save migration, invitationals race the whole squad and score seven, Highest Overall preset, custom picks, injured-pick cover, cap, save round-trip, Roster card + toggles), transfer desire resets each season, whole-number offseason report, championship-day variance, wide-screen squad monitor, transfer points reset on retirement
node tests/test-update30.js        # Version 15.16: no Freshmen/Recovery presets, CPU trains through meets + per-runner mileage + 5% base dev, 85+ elite parity across conferences, stability/philosophy-fit/pro-pipeline motivations, honors-driven reputation (title weight, 95+ taper, legacy floor), 75+ rep heads never assistants, job security pills in coach History
node tests/test-update31.js        # Race Center names blue in coach mode (own runner gold in Athlete mode), no one-team meets (build, Week 1 changes, race day), bigger DII travel budgets, elite CPU coaches pick a race plan per meet (never Conservative at big meets), Phenom only at 99 potential (1 in 5 non-generational 99s) + old-save migration
node tests/test-prestige-tiers.js # Version 15.17: no Import Save File on the title screen, blue-blood 85 floor, DII 85 / DIII 75 caps (worldgen, yearly update, generational bump), old saves clamped on load
node tests/test-athlete-phase1.js  # Athlete Career Phase 1: the runner creator, point budget, athlete shell and nav, My Runner, Signing Day hold
node tests/test-athlete-phase2.js  # Athlete Career Phase 2: offers across divisions, offer details, Top 5 + announce, official visits, commit/flip/decommit, NXN, Signing Day, enrollment
node tests/test-me-highlight.js       # Athlete Career "You" highlight: only the player's runner is marked, never a recruit who shares their name (Recruit Rankings desktop + phone cards, plain names, free text)
node tests/test-romance-pronouns.js  # Athlete Career romance + breakup storylines: the partner is he or she (never they), gender-matched names, older saves fall back right
node tests/test-generational-rank.js  # A generational talent is always #1 in the class: the player's generational runner (national, state, region), CPU generationals above every other recruit, the player first when a class has two
node tests/test-keep-scroll.js      # Redrawing the screen you're on keeps your place: buying a dynasty point, advancing the week (desktop + phone), a coach-mode redraw; a different screen starts at the top
node tests/test-state-champions.js # HS state champions are state-meet winners only: nobody before week 12 (not even the #1 recruit), one per state after, stale titles taken back; titles carry the meet year (same as NXN), old saves shifted once
node tests/test-athlete-recruit-divisions.js # Recruiting Phase 1: only the picked divisions recruit you; the DI-only prompt and its three answers; dropping/adding a division mid-fall; the creator cards and Recruitment Divisions bar
node tests/test-athlete-recruit-balance.js # Recruiting Phase 2: the plan's acceptance bands over 8 seeds per profile (2★-5★, DIII-only, DII+DIII, DI-only), DII partials, DIII academic aid, pre-reads, the grade re-check and portal aid
node tests/test-athlete-recruit-board.js   # Recruiting Phase 3: one board of every program with an Offer column (offerTier labels and ranks, offer history, sort, filters, pulled at the bottom, Top 5 pill, the pitch's Offer block, My Runner, phone cards)
node tests/test-athlete-drama.js           # Recruiting drama: the Top 5 ultimatum (a third of careers, once, bluffs by want, pulled offers + grudges in the portal and with a new coach), generational drama (booster envelope, documentary, podcast, commitment show, "overrated"), the envelope's NCAA probe or leak in college, pop-up and board note
node tests/test-athlete-title-goals.js     # Individual title goals (national tier 4, conference tier 3; met only by winning; the national title pays most, a miss costs least), the national champion's interview (once, only for the NCAA title, every answer builds fame), pop-ups that open the same week: injury then the race win, coach notice then injury then a decision, the title pop-up then the interview
node tests/test-athlete-recruit-work.js    # Recruiting Phase 4: Ask for more (rules, odds, leverage, raise/hold/annoyed/pull, DIII aid), rival matching, the Compare modal, the "How divisions differ" note
node tests/test-racecenter-new-season.js # Race Center: a new college season opens empty (not on senior NXN), old races stay in the picker, last week's pick doesn't stick, then the first college race
node tests/test-athlete-phase3.js  # Athlete Career Phase 3: season-performance Top 7 and whole-squad invitationals (all modes), time budget, GPA and eligibility, coach's plan choices, race strategy, My Runner hub
node tests/test-athlete-phase4.js  # Athlete Career Phase 4: 40 dilemmas and 10 storylines (romance included), NIL wallet and shop, fame, suspensions, decision pop-up and Life & NIL screen
node tests/test-athlete-phase5.js  # Athlete Career Phase 5: coach relationship (drivers and effects), 10 talks and 10 meetings, goals and scholarship, coaching change -> stay or transfer portal (offseason and summer moves, withdraw, deadline), Coach screen
node tests/test-athlete-phase6.js  # Athlete Career Phase 6: dynasty points (earning once per accomplishment, escalating cost, potential ceilings, saved as coach points), voluntary transfer portal (windows, once per offseason, costs, fit, division filter, moves), Dynasty Points screen
node tests/test-athlete-phase7.js  # Athlete Career Phase 7: graduation offers (alma mater always, prestige band), the choice and its hold, becoming an assistant coach (standard ratings, saved points 1:1), running career in history and the coach card, the coaching intro and athlete walkthrough
node tests/test-race-week.js       # Version 16.15: the race takes Saturday and counts as a hard session (textbook race week, sim = 2nd race effort, peak saved), Thursday/Friday run-in costs race time + news, racers vs non-racers in the training step, fresh Ideal/CPU race weeks, freshmen arrive on high-school miles (ramped by Ideal Mileage and competent CPU staffs), planner race slot + run-in note
node tests/test-athlete-soak.js    # Athlete Career soak: three full careers (stay, transfer, non-alma-mater job) into a coach season, with weekly invariants and save round-trips
```

Each script prints `PASS` or `FAIL` with details and exits non-zero on failure.

If your Playwright install doesn't bundle a browser, point the suite at any
Chromium binary: `PLAYWRIGHT_CHROMIUM_PATH=/path/to/chrome node tests/...`.
