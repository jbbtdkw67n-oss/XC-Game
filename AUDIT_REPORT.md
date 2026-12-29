# XC Dynasty — QA Audit Report

Branch: `claude/bold-curie-dfheav` · Code version v14.0.0 · Audit date 2026-12-28

This audit found and verified the issues below by running the game. Each one is
marked **CONFIRMED** (reproduced, root cause traced in code) or **SUSPECTED**
(the data points to a problem, but it is unproven or may be intended). Nothing
was run against real player saves: every save test used throwaway IndexedDB
profiles in a headless Chromium.

---

## 1. How the audit was run

| Method | What it covered |
|---|---|
| **Existing test suite** (`scripts/run-tests.js`, 98 Playwright tests) | All 98 run, soaks included. Every test passes on this branch except `test-balance`, a pre-existing failure (§5). |
| **Multi-season soak harness** (invariants checked every week) | DI head coach, 20 seasons · DII head coach, 20 seasons · DIII head coach, 12 seasons · DI assistant coach, 12 seasons. All four had 0 crashes and 0 console errors. |
| **Invariants checked** | Duplicate or dangling roster IDs, `schoolId` ↔ roster mismatch, staff-seat corruption, eligibility/class desync, overall vs potential, prestige bounds, orphan athletes, heap size, week timings, save JSON round-trip equality |
| **Targeted probes** | Roster sizes and cuts, summer portal, championship fields and distances, scoring, training A/B tests, awards, save/load/backup/delete, performance profiling |
| **UI sweep** | 18 screens × 3 viewports (1280×800, 820×1180, 390×844) × 4 points in the season (summer, regular season, post-season, offseason). Every tab clicked, profile links opened, checks for console errors, screen-error cards and horizontal overflow, plus screenshots |
| **Code review** | `gamestate.js`, `portal.js`, `races.js`, `recruiting.js`, `training.js`, `savemanager.js`, `awards.js`, `sim.js`, the UI framework and the main screens |

---

## 2. Issues by category

Severity scale: **Critical** = data loss, crash or a blocked game · **High** = a core system
behaves wrong or the game is badly degraded · **Medium** = a feature is broken or
misleading · **Low** = cosmetic or an edge case.

### A. Roster and portal systems

#### A1. DII/DIII rosters balloon to 40–80 athletes per squad — **High · CONFIRMED · FIXED in this session**
- **System:** Portal summer window (`js/engine/portal.js`)
- **Repro:** Sim 2+ seasons with any division, then look at DII/DIII squad sizes in the World screen.
- **Expected:** Squads stay a realistic size.
- **Actual:**
  - Max squad: 73 (DII) and 83 (DIII) in season 2, and still 37–61 in seasons 5–10.
  - Example: Lander (DII) took in 61 transfers.
  - In the final summer week (wk 2→3), 81 squads grew by a total of 271 athletes, with one squad gaining 29.
- **Root cause:** Three gaps in the summer window:
  1. `resolveSummerDecisions` lets every athlete with an offer commit on the final week, with no capacity check.
  2. `applySummerMove` pushes onto the roster unconditionally.
  3. `pursuitScore` counted spots as `returning − pending`. In summer, seniors are still on the roster and summer moves are already on it, so open spots were overstated and offers never used them up.
- **Fix applied:** The user asked for a 24-athlete DII/DIII limit; see §6.
- **Related:** Recruiting `signingTarget`, walk-on fill at rollover, `placeCutAthlete`.

#### A2. DI walk-on share climbs steadily (0% → 7% in year 2 → 16% by year 20) — **Medium · CONFIRMED (cause partly SUSPECTED)**
- **System:** Recruiting / rollover / portal interaction
- **Repro:** Run a 20-season soak and track the share of `isWalkOn` athletes on DI rosters.
- **Expected:** DI rosters are mostly scholarship athletes. Walk-ons are rare depth.
- **Actual:**
  - About 300–570 DI squads end each year over 14, and 570–1,435 DI athletes are cut each year.
  - At the same time, other DI squads fall under 14 and get walk-ons: 565 DI walk-ons were added in 2029.
  - Over-limit squads hold about 1,100–1,700 new freshmen against only about 130–180 new transfers. Over-signing comes from recruiting classes, not the portal.
  - After 4 seasons, 386 of 708 DI squads carry at least one walk-on, and only 29 walk-ons are in a top 7.
- **Root cause:**
  - Confirmed: `signingTarget` (`recruiting.js:130`) deliberately over-signs by up to 3 per class (the "upgrade" allowance), plus a 2-recruit youth floor. The excess is cut at rollover. This is by design.
  - Suspected: the fall portal's departures apply at rollover (`applyTransfers`), *after* signing day (wk 19). A squad that loses runners to the portal can no longer backfill with recruits, so `rolloverYear` fills it to 14 with walk-ons. Talent pools in some squads while others fill with walk-ons.
- **Recommended fix (needs approval):** Pick one of:
  - count the fall portal's outgoing entries in `signingTarget`, so programs recruit for spots they are about to lose; or
  - let CPU programs under 14 at rollover claim leftover DI cuts before generating walk-ons (`placeCutAthlete` already exists for this).
- **Related:** A1, A3, `trimRosters`, `keepScore`.

#### A3. Many DII/DIII walk-ons remain after the 24 cap — **Medium · CONFIRMED (new finding from the fix)**
- **System:** Rollover walk-on fill, summer-window placement
- **Actual:** After 4 seasons with the new cap:
  - DII has 384 walk-ons. 82 of them are DI walk-on cuts who relocated, and only 15 are in a top 7.
  - DIII has 322 walk-ons. 90 relocated from DI, and 8 are in a top 7.
  - 202 DII walk-ons and 264 DIII walk-ons sit on squads of 15–24, so the 24 cap never touches them.
  - An idle player's DII squad was 13 of 14 walk-ons by year 4 (they never recruited).
- **Root cause:**
  - Walk-ons are created by the fill-to-14 floor (`gamestate.js`, rollover step 2d).
  - They persist for up to 5 years, and are only cut when a squad goes over its limit.
  - The summer window and `placeCutAthlete` also move DI walk-on cuts down into DII/DIII.
- **Recommended options (design choice, needs approval):**
  - (a) CPU programs release walk-ons beyond 14 at rollover when they don't make the top 10;
  - (b) DI walk-on cuts retire rather than relocate;
  - (c) lower the walk-on floor for DII/DIII.

### B. Awards and history

#### B1. Academic All-Americans are never awarded — **Medium · CONFIRMED · FIXED** (see §8)
- **System:** `js/engine/awards.js:284`
- **Repro:** Complete any season, then open News → Awards. The Academic All-American list is always empty, and no athlete ever gets the accolade.
- **Expected:** Up to 10 per gender per division.
- **Root cause:** `divRankings(gender)` reads `gameState.rankings[gender]`, which are **team** polls with no `athleteId`. `gameState.world.athletes[r.athleteId]` is always undefined, so the filter returns nothing. The other callers (Coach of the Year, at lines 194 and 239) correctly use `r.schoolId`.
- **Recommended fix:** Build the scholar list from the national meet individual results (`natMeet.results[gender]`, which are already in scope), or from the individual rankings, filtered by `academics >= 80`.
- **Related:** Legacy accolades, the athlete profile honors list, Hall of Fame scoring.

### C. Save system

#### C1. Deleting the current dynasty can bring it back — **Medium · CONFIRMED · FIXED** (see §8)
- **System:** `js/engine/savemanager.js:837` (`deleteDynasty`), `js/ui/screens/saves.js:148`
- **Repro:**
  1. Open the in-game Save/Load screen.
  2. Delete the dynasty you're playing.
  3. Press Main Menu.
- **Expected:** The dynasty stays deleted.
- **Actual:** The quit-to-menu flush (`autoSave(force)` / `flush`) writes it back.
- **Root cause:** `deleteDynasty` clears `histCache`, `lastWrite` and `backupYears`, but not the module-level `pending` map (line 61) or `inflight`. The game object is still referenced and gets re-saved.
- **Recommended fix:** In `deleteDynasty`, add `pending.delete(dynId)` and mark any inflight write as stale/aborted. In `saves.js`, also clear `UI.state.game` when the deleted dynasty is the current one.

#### C2. Save screen says "Autosaves every week" — **Low · CONFIRMED · FIXED**
- **System:** `js/ui/screens/saves.js:21`
- **Actual:** Autosave is paced to every few sim weeks or about 2 minutes, plus season changes and leaving the app (`autosaveDue`).
- **Fix:** Change the subtitle to "Autosaves every few weeks and when you leave".

#### C3. Rolling backup is once per in-game year — **Low · CONFIRMED (by design, worth knowing)**
- **Actual:** If the primary record is corrupted, recovery from `__bak` works (verified), but it can lose up to a season of progress.
- **Recommended fix:** Optionally keep a second backup at mid-season (e.g. after nationals).

#### C4. A rename through SaveManager on a stale in-memory game gets overwritten — **Low · CONFIRMED (edge case) · FIXED**
- **Actual:** Renaming via `SaveManager` while another in-memory copy of that dynasty is pending: the next autosave writes the old name back.
- **Note:** `saves.js` already handles the current dynasty, so players are unlikely to hit this.

#### C5. Save size grows to ~69 MB of JSON by year 20 — **Low · SUSPECTED risk**
- **Actual:**
  - Save JSON grows from 50 MB in year 1 to 69 MB in year 20. It is gzip-compressed in IndexedDB.
  - Round-trip stringify plus parse takes about 4–8 s.
  - This is fine on desktop, but may hit quota or memory limits on older phones. This was not tested on real devices.

### D. Training and balance

#### D1. The untouched default training setup is a trap for new players — **Medium · CONFIRMED · FIXED** (root cause corrected; see §8)
- **System:** `js/engine/training.js` (`chronicMileage` starts at 0; default plan is balanced at 75 mpw)
- **Repro:** Start a new dynasty and advance through the season without touching Training.
- **Actual:** Over the season with the default setup:
  - average fatigue about 56
  - in-season OVR change −0.54
  - 11 injuries
  - **worse than resting every week**

  With the built-in Ideal plan + Ideal mileage tools: fatigue 35, 3 injuries, development +2.23. The CPU staff on the same squad: +2.23, fatigue 27.
- **Root cause (corrected during the fix):** Not the mileage. World generation already seeds `chronicMileage`. The cause is the plan: the static `DEFAULT_WEEK_PLAN` stays in force every week, all season, with no recovery block and no taper. An A/B run on the same squad isolated it: the Ideal *plan* alone at the default 75 mpw gave +1.00 OVR, fatigue 26, 6 injuries; Ideal *mileage* alone on the default plan gave −1.92, fatigue 61, 12 injuries.
- **Recommended fix:** Pick one:
  - seed `chronicMileage` from the athlete's prior volume at world generation and rollover; or
  - default new games to the "Ideal" settings.

#### D2. Very low mileage costs almost nothing — **Low · SUSPECTED balance**
- **Actual:** Ideal plan at 30 mpw: development +1.84 vs +2.23 with ideal mileage, fatigue about 2, and race results often *better* in invitationals. Low volume may be too forgiving.

#### D3. DNF rate 3.16% of starters — **Low · SUSPECTED**
- **Actual:** The code and docs describe DNFs as rare. At a field of 300, that is about 9 DNFs per race.
- **Recommendation:** Confirm whether this is the intended rate.

#### D4. The "pack" race philosophy doesn't tighten a team's 1–5 spread — **Medium · NOT A GAME BUG: the test was flawed · test FIXED** (see §8)
- **System:** Race sim (`js/engine/races.js`), coach `racePhilosophy`
- **Repro:** `node tests/test-balance.js` (seeded; deterministic). It fails identically on the original code and on this branch.
- **Expected:** Per the test and the design, pack-running teams finish with a tighter 1–5 gap than aggressive teams.
- **Actual:** Average 1–5 spread is 80.2 s for pack vs 79.5 s for aggressive, over 134 team results. Pack running has no measurable grouping effect.
- **Root cause (SUSPECTED, from reading the code; not instrumented):** The pack mechanic is applied (`races.js:1061–1066`). In the early and middle segments, each runner's time moves 12.6% / 8.4% toward the team's middle pace. The runners pulled faster pay an energy cost of `pull × w × 110`, which is about 2× the saving the front runners get (`× 60`). That debt is spent in the closing segments, so the back of the pack fades and the gap reopens by the finish. The pack still forms mid-race, but the finishing spread doesn't shrink.
- **Recommended fix:** Measure the 1–5 gap per segment to confirm, then tune: reduce the pull cost, or carry part of the pack effect into the final segments. Re-run `test-balance`.
- **Related:** Coach race-strategy setting, team scoring.

### E. World/long-run balance

#### E1. The world strengthens over time — **Low · SUSPECTED**
- **Actual:**
  - Initial generation is weaker than steady state: mean DI overall is 45 at start vs about 52 after year 1.
  - Top-7 strength then inflates about +0.25 OVR per year (DI 60 → 65 over 20 years).
  - DII/DIII max prestige rises to the caps (85/75), and DI minimum prestige falls to about 5.
- **Impact:** Year-1 records and comparisons are soft. Record books fill early.

#### E2. Coach firings — **observation, not a bug**
- **Actual:** An idle DI head coach was fired after about 6 seasons and landed at a lower program, so the firing and rehire flow works.
- **Note:** Afterwards, the idle player was not fired again at low-prestige programs in 4–6 more seasons, even as prestige fell to 5. This may be intended, since expectations are low there. I did not verify it further.

### F. Performance

#### F1. Week sim blocks the UI for 0.5–2.3 s (rollover about 4.7 s) on a desktop CPU — **High · CONFIRMED · FIXED** (see §8)
- **System:** `GameState.advanceWeek()` is fully synchronous.
- **Per-season cost breakdown:**

  | Step | Time per season |
  |---|---|
  | `Training.processWeek` | 13.9 s |
  | Races | 9.5 s |
  | Recruiting | 4.9 s |
  | `Rankings.compute` | 3.1 s |
  | Portal | 2.3 s |

- **Other measurements:**
  - Heap is stable at 167–199 MB.
  - No slowdown over 20 years.
  - Season time is 26–54 s in headless Chromium.
- **Impact:** On mid-range phones each advance will likely freeze for several seconds (an estimate; not measured on real devices). Sim-to-race multiplies this.
- **Recommended fix (no gameplay change):**
  - Yield to the event loop between phases, e.g. with `await` between steps of a chunked `advanceWeek`, so the UI can paint a progress state.
  - Profile `Training.processWeek` for CPU schools first, since it is the biggest cost.

### G. UI / responsive

#### G1. Phone: Save/Load table action buttons are cut off — **Medium · CONFIRMED · FIXED**
- **Repro:** At 390×844, the Load / Rename / Delete buttons on the Save/Load screen are clipped off the right edge.
- **Fix:** Stack the actions under each row, or let the table scroll horizontally, below about 480px.

#### G2. Phone: pill-tab rows need horizontal scroll, and History's "Hall of Fame" pill is clipped — **Low · CONFIRMED · FIXED** (see §8)
- **Fix:** Add a fade or scroll affordance, or let the pills wrap.

#### G3. Phone: the floating "Training first" flow pill overlaps the bottom of screen content — **Low · NOT REPRODUCED on re-check · no change** (see §8)
- **Fix:** Add bottom padding to the content equal to the pill's height.

#### G4. Roster-limit text said "Division I" — **Low · FIXED** (part of §6)

**Passed:** no console errors, no screen-error cards and no page-level horizontal overflow on any of the 18 screens, at any viewport or point in the season.

### H. Code-level notes (no player impact found)

- `scoreRace` stores `sixth: Infinity`, which serializes to `null`. Readers already handle it.
- The history fingerprint is a 32-bit FNV hash. Collision risk is negligible at this scale.
- Non-player athletes' `raceLog` is trimmed to 4 entries on load, so in-memory and reloaded games differ slightly. This is harmless, but it's the only difference in round-trip checks.

---

## 3. Systems that passed

- **Season loop:** 21-week calendar, rollover order, 64 soak-seasons in total with no crash, freeze or console error.
- **Data integrity:** no duplicate or dangling roster IDs, no `schoolId` mismatches, no staff-seat corruption, no eligibility or class desync, in any division over 12–20 seasons.
- **Eligibility:** the 5-season clock in all divisions (redshirts were removed by design).
- **Race scoring:** synthetic checks show displacement works, 6th/7th runners displace, the 8th is excluded, and incomplete teams are handled.
- **Championships, per division:**
  - Conference meets: one per conference (69).
  - Every school is in a regional.
  - Nationals fields: DI 31, DII 32, DIII 32 teams.
  - About 33–46 individual qualifiers.
  - 40 All-Americans per division per gender.
  - Distances are right: DI/DII men 10K, DIII men 8K at championships, women 6K.
  - Winning times are realistic.
- **Recruiting by division:** signing coverage DI 98.9%, DII 100%, DIII 96.6%. No player/CPU development asymmetry beyond the documented 5%.
- **Coaching carousel:** firing, rehiring, assistant mode, and the carousel open/close/reapply rules (`test-update11`).
- **Saves:**
  - multi-dynasty isolation
  - reload fidelity, including across rollover
  - backup recovery from a corrupted primary
  - history sections intact after 20 years (alumni about 8.7k, coach registry about 3k, Hall of Fame about 275)
- **Memory:** no leak over 20 seasons.

## 4. Not fully tested

- Real phones and tablets (iOS Safari, Android Chrome): touch input, IndexedDB quota, memory limits, real sim speed. Only viewport emulation in Chromium was used.
- Save export/import to file, and custom league/division/award labels.
- Shop/economy balance and achievements beyond rendering and the existing tests.
- Athlete Career mode beyond its existing tests: no long multi-season Career soak.
- Accessibility (keyboard navigation, screen readers, contrast).
- Seasons beyond 20 in my harness. The project's own `test-100seasons` passed.

## 5. Test-suite results

- **First run** (old code, `--soak --jobs 3`): stopped after 19 tests (18 passed, 1 failed), so the suite could be rerun on the new code.
  - Passed: `test-100seasons` (38 min), `test-20seasons`, the `test-athlete-*` phases 2–7, achievements, drama, grades, money, nationals, the recruit-board tests, and more.
  - Failed: `test-athlete-scandals`, which the roster-limit change caused (see below).
- **`test-athlete-scandals` failure:**
  - It fails on the new code and passes on the original code.
  - Cause: the test waits 20 weeks for an 18%-per-week random event that only rolls in weeks 3–15, so it misses about 8% of the time.
  - The roster-limit change shifts the shared RNG stream, and this seed landed in the miss case. A probe confirmed the event fires in week 4 of the next season.
  - I widened the wait to 40 weeks (about 0.6% miss chance). No assertion was loosened.
- **Rerun on the new code** (standard suite, `--jobs 4`): **93 of 95 passed** in 44 minutes.
  - `test-athlete-phase2` failed for the same reason as the scandals test: a seed-path change. This time the high-school runner qualified for NXN during the test's off-screen fast-forward, so the NXN pop-up was still queued ahead of the Signing Day pop-up. The game behaves correctly. I fixed the test by marking that off-screen result as seen. It now passes.
  - `test-balance` is a **pre-existing** failure: it fails identically on the original code (see D4).
- **Soak tests on the new code:** `test-update15-balance`, `test-prestige-longrun` and `test-athlete-phase2` all passed. `test-100seasons` passed in the first run.
- **Net result:** every test passes on this branch except `test-balance`, which was already failing before this change.

## 6. Change made in this session (requested): DII/DIII roster limit of 24

| File | Change |
|---|---|
| `js/data/divisions.js` | `rosterLimit` per division (DI 14, DII 24, DIII 24) and `D.rosterLimitFor()` |
| `js/engine/gamestate.js` | `rosterLimitStatus()` uses the division limit, so a DII/DIII player over 24 gets the Week 1 cut task. Rollover news text updated. |
| `js/engine/portal.js` | `trimRosters` trims every division to its limit at rollover (walk-ons cut first; never the player's own program or the Athlete Career runner). `cutAthlete` works for DII/DIII. The summer window never pushes a squad past its limit: commits are filtered to suitors with room, `applySummerMove` checks capacity, and a player can't add points for a summer transfer when full. `pursuitScore` counts the full summer roster, and DII/DIII target 18. Summer news no longer says "Division I". |
| `js/ui/screens/roster.js`, `dashboard.js` | Limit text uses the division's label (e.g. "over the Division II limit") |
| `js/engine/recruiting.js`, `README.md` | Comments and docs |
| `tests/test-week1.js` | New checks: limits 14/24/24; CPU DII/DIII squads ≤ 24 after rollover; a DII player at 25 can cut to 24 and no further |
| `tests/test-athlete-scandals.js`, `tests/test-athlete-phase2.js` | Seed-sensitive tests made robust (see §5); no assertion loosened |

**Verification:**
- 5-season DII probe: DII/DIII max squad 24 with **0 squads over** at every checkpoint, vs 37–83 before.
- `test-week1`, `test-update11`, `test-offseason` and `test-athlete-scandals` pass.
- Real UI check: a DII squad of 26 shows the cut banner, the dashboard warning and 26 cut buttons, with no errors.
- **Limitation:** the cap removes the bloated 40–80 squads, but overall DII/DIII walk-on share is about the same (about 6% by year 5, before and after). Most walk-ons sit on squads of 14–24 (see A3).

## 7. Prioritized fix list (approved — see §8 for what was done)

1. **F1** — keep the UI responsive during week sim (chunk or yield `advanceWeek`). *High.*
2. **C1** — clear `pending`/`inflight` on delete so a deleted dynasty stays deleted. *Medium, small fix.*
3. **B1** — Academic All-Americans: use individual results. *Medium, small fix.*
4. **D1** — seed `chronicMileage` or default to Ideal settings so the default isn't a trap. *Medium.*
5. **D4** — make pack running actually tighten the 1–5 spread (fixes the pre-existing `test-balance` failure). *Medium.*
6. **A2 / A3** — walk-on accumulation: count fall-portal departures in `signingTarget`, and pick one of the A3 options. *Medium, needs a design decision.*
7. **G1** — phone Save/Load action buttons. *Medium, CSS.*
8. **C2, G2, G3** — copy and CSS polish. *Low.*
9. **C3, C5, D2, D3, E1** — review whether these are intended balance. *Low.*

## 8. Fixes made after approval ("fix all the bugs")

Each fix was checked with a probe or a test, listed below. Items not fixed, and why, are at the end.

### F1 — the UI no longer freezes during a week sim
- **What changed:**
  - `GameState.advanceWeek()` is now built from steps: `weekSteps()` and `rolloverSteps()`, plus `processWeekSteps` in Races, Training, Recruiting and Portal. The steps pause between meets, between schools in training, between recruiting phases, between portal entries and between rollover stages.
  - The plain `advanceWeek()` runs every step at once, so it behaves exactly as before for the engine, the tests and sim-to-date.
  - The new `advanceWeekAsync()` runs the steps in 30 ms slices and lets the browser paint between them. The Advance button and Race & Advance use it, and show a "Simulating…" bar if the week takes longer than 120 ms.
  - Saving while a week is running waits for the week to finish, or finishes it at once for a fast save on page exit. A half-simulated week is never saved.
- **Checked:**
  - Same game state, sync vs sliced, over 24 weeks including a rollover: identical once random draws and IDs are pinned.
  - Longest time the page goes without painting: about 445 ms (worst single step), down from 1.3–3.0 s per week and about 4.7 s at rollover.
  - UI tests that click Advance now wait for the week to finish (`settleAdvance` in `tests/helpers.js`). The click returns at once.

### C1 / C2 / C4 — save system
- **C1:** Deleting a dynasty now also drops its queued and in-flight writes, and blocks any later save of that game object. Deleting the dynasty you're playing asks for confirmation and returns to the main menu, so it can't be written back.
- **C2:** The Save/Load subtitle now reads "Autosaves every few weeks, each new season, and when you leave".
- **C4:** Renaming also renames any open copy waiting to be saved, so the old name isn't written back.

### B1 — Academic All-Americans are awarded again
- The list now comes from the individual rankings (athletes, filtered by division and `academics >= 80`), not the team polls.
- **Checked:** after a full season, DI 10 men / 10 women, DII 4 / 3, DIII 10 / 10. Before the fix, every list was empty.

### D1 — the untouched training plan follows the calendar
- **Corrected root cause:** the plan, not the mileage (see D1 above).
- **What changed:**
  - A new program's plan is the Ideal plan for the current phase. Each new week, while the coach hasn't changed it, it moves to that week's Ideal plan: base, build, peak, taper.
  - Changing any day, or copying a plan onto a squad, hands that plan to the coach for good. Pressing "Ideal" hands it back to the calendar. The Training screen shows a note while a plan follows the calendar.
  - Saves from before this change have no flag, so their plans stay exactly as they were.
  - The same applies when the player takes a new head-coaching job.
- **Checked (same squad, one season, never touching Training):**

  | | In-season OVR | Fatigue | Injuries |
  |---|---|---|---|
  | Before | −0.54 | 55.9 | 11 |
  | After | +1.15 | 28.9 | 3 |

  This is in line with using both Ideal tools by hand.

### D4 — pack running works; the test was wrong
- **Finding:**
  - The race sim tightens pack teams as designed. The 1–5 gap is smaller for pack teams at every segment from the second on (seed 13: 81 s vs 89 s at the finish).
  - Run as a paired comparison (the same team and race under each strategy, same random draws), pack is tighter in 70–86% of team-races, by 7–10 s on average, across 4 world seeds.
  - The old test split the world's teams into two groups and compared *different* teams. Natural differences between teams outweighed the effect, so it failed on the original code too.
- **What changed:** test section 5 of `tests/test-balance.js` now runs the paired comparison. Result: 73.6 s pack vs 81.4 s aggressive over 73 team-races. No engine change. `test-balance` passes.

### A2 / A3 — walk-on build-up
- **What changed** (CPU programs only; the player's roster is never touched):
  1. At rollover, before the roster trim, walk-ons outside a squad's top 10 leave when the squad is above 14 (recorded as alumni). They are no longer cut onto the summer market, where DII/DIII programs picked them up.
  2. Division I squads short of 14 claim the best-fitting scholarship runners other DI programs just cut, before walk-ons are generated. This is option 2 from A2. Only DI depth is claimed: a cut rated at or above the typical DIII 7th man (the median 7th-best across DII and DIII squads, whichever is lower, per gender, recomputed each summer) always goes to the DII/DIII summer window, where they can start. All other cuts go to the summer window as before.
  3. When a transfer or a cut runner joins a squad above 14, a surplus walk-on outside the top 10 makes room.
- **Not done:** option 1 from A2 (counting fall-portal departures in `signingTarget`). I tried it and measured no effect. Portal departures are known only from week 16, three weeks before Signing Day, too late to change a class. I reverted it.
- **Checked (4 seasons, same seed; "before" is the 24-cap commit `fbd43b5`, run the same way):**

  | | Before | After |
  |---|---|---|
  | DI walk-ons | 1,314 (on 402 of 708 squads) | 253 (on 64 squads) |
  | DII walk-ons | 374 | 292 |
  | DIII walk-ons | 316 | 186 |
  | DI walk-ons who moved down to DII/DIII | 78 / 84 | 0 / 0 |
  | Walk-ons on squads above 14 | 229 DII, 228 DIII | 0 DII, 1 DIII |
  | DI scholarship runners now on DII/DIII rosters | 1,366 | 663 |

  Runs of the same code vary by about 7% (ID order affects some sorts), so small differences mean little. The big ones are well outside that.
- **Follow-up (your call after the first version):** the first version of the backfill kept 88–99% of DI cuts in DI, including the ones good enough to start lower down. Before the fix, 93–102 DI cuts a year landed in a DII/DIII top 7; that version left 0. I added the drop-down bar described in step 2 above.
- **Checked with the bar (3 summers, same seed):**

  | | Before the fix | First version | With the bar |
  |---|---|---|---|
  | DI cuts sent to DII/DIII each summer | 440–560 | 5–69 | 136–168 |
  | Typical rating of those cuts | 38–40 | 25–30 | 48–49 |
  | Landing in a DII/DIII top 7 | 93–102 | 0 | 56–78 |
  | Claimed by short DI squads | 0 | 509–533 | 424–446 |
  | Left the sport | 24–39 | 0–3 | 2–5 |

  The runners who still start lower down are now a larger share of a much smaller group. The old flow also sent hundreds of depth runners down, and some of them started on weak DIII teams.
- **Cuts that find no roster:** a cut gets weeks 1–3 of the summer market. When the window closes, the game tries once more to place them on any non-player team with room (DII/DIII squads under 20) whose level is within 30 of theirs. If none fits, or on an 8% chance to walk away, they leave the sport: recorded as an alumnus, removed from the world, and counted in the window-close news line. In every traced summer the close-of-window placement placed nobody, so in practice a cut the market doesn't sign leaves the sport. Almost all who left were rated 20–30.

### G1 / G2 / G3 — phone layout
- **G1:** On phones, the Save/Load table moves the school under the dynasty name. Load / Rename / Delete now sit inside the card (buttons at 268–345 px, card edge at 376 px; before, they ran to 386 px and were clipped).
- **G2:** Tab rows already scroll sideways with an edge shade. The real bug: picking a tab near the end (History → Hall of Fame) re-drew the row scrolled back to the start, so the chosen tab was out of sight. Each newly drawn tab row now scrolls to show its active tab (`js/main.js`). Rows already on screen aren't moved. Checked: Hall of Fame is visible after selection.
- **G3:** **Not reproduced on re-check, so no change.** Scrolled to the bottom, content clears the floating button on all six screens checked (gaps of 30–324 px), thanks to the 132 px bottom padding already there. Mid-scroll, content passes under the button, which is normal for a floating button. My original "confirmed" was wrong.

### Also fixed
- **Transfer news grammar:** "picks X over 0 other offer." now reads "picks X." The count is never negative, and "offer(s)" is pluralized correctly.

### Not changed (design calls or not bugs)
C3, C5, D2, D3, E1, E2 and H are unchanged; see each item.

### Test results after the fixes
- **Full suite with soaks** (`--soak --jobs 4`, 57 min): **97 of 98 passed**, including `test-100seasons`, `test-20seasons`, `test-update15-balance`, `test-prestige-longrun` and `test-balance` (failing before D4's test fix).
- **The one failure, `test-phase4`:** it judges "too deterministic" from one fixed-seed race (0.971 against a 0.965 ceiling; 0.961 on the old code).
  - Over many races, the new code is no more predictable than the old: mean rank correlation 0.957–0.963 vs 0.958–0.965 across 3 seeds.
  - The old code itself lands above 0.965 in 7 of 18 single races.
  - The test now averages every race of that meet week, with the same thresholds. It passes on both the new code (0.958) and the old (0.955).
- **UI tests that click Advance:** fixed to wait for the sliced week, and all pass.
- **UI sweep:** 18 screens × desktop/tablet/phone × 4 points in the season, with no console errors, no screen-error cards and no page overflow.

## 9. Athlete mode check (requested after the fixes)

Checked on the current branch, with this session's changes included. AM1–AM5 were fixed afterwards; see "Fixes" at the end of this section.

### How it was checked
- **The 20 athlete tests**, including `test-athlete-soak` (whole careers) and the recruiting-balance soak: 19 passed. `test-athlete-phase2` failed once under heavy parallel load and passed when rerun alone (see AM6).
- **A career harness (11 careers):** each plays a runner from senior fall through five college seasons into the first coaching season, checking every week that:
  - the runner exists exactly when the career says they should;
  - the runner is on exactly one roster, the one the career names;
  - ratings are numbers between 0 and 100, eligibility is never negative, and the points ledger balances;
  - the save round-trips at every rollover with no change.

  It covers DIII 1-star, DII 2-star, a DI 4-star who transferred twice (DI → DII → DI), a generational talent, a 5-star, a never-commit runner, and forced coach changes in the offseason and in the summer window (five portal transfers in all). Decisions were picked at random from a seeded sequence to explore branches. **All invariants held in every career.** The never-commit runner stops at "Signing Day: choose your school", which is the intended hold.
- **A UI sweep:** every athlete screen and tab at desktop, tablet and phone, at 11 career points from senior week 1 through the graduation weeks into the first coaching season.
- **Code review:** how athlete mode interacts with this session's changes (sliced week advance, roster trim, walk-on release, DI backfill, calendar training plans). The runner is protected from every cut and release (`isPlayerAthlete`). In athlete mode `playerSchoolId` is null, so every school runs as a CPU program, as intended.

### Findings

#### AM1. Courses → Record Log crashes during senior year — FIXED — **Medium · CONFIRMED**
- **Repro:** Athlete mode, senior year (before enrolling). Once the record log has entries (by Signing Day week in the sweep), open Courses → Record Log. A page error is thrown: `Cannot read properties of null (reading 'id')` at `courses.js:344`. Reproduced at all three viewports.
- **Root cause:** `logTab`'s `row()` compares `e.schoolId === school.id`, but `UI.homeSchool(game)` is null until the runner has a college. The "mine" filter a few lines up already guards with `!!school`, and the My Program tab is hidden in this case (`noHome`).
- **Fix:** use `!!school && e.schoolId === school.id` for the row's `tone` and `mine`. Coach mode is unaffected, because a coach always has a school.

#### AM2. A summer transfer can push a DI squad to 15 — FIXED — **Low · CONFIRMED**
- **Repro:** A coach change in weeks 1–3 → enter the portal → commit to a DI offer. In three runs the destination squad went to 15 (Colgate, Wyoming, Portland) and stayed there all season. Moves into DII (15–21) stayed within the 24 limit.
- **Root cause:** `AthletePortal.candidates` doesn't check roster room, and `move()` pushes onto the destination roster. A fall transfer moves at rollover before the trim, so that path is fine. A summer move comes after the trim, and almost every DI squad sits at exactly 14 then.
- **Fix (pick one):** in the summer window, only take offers from programs with room under their division limit; or have the destination release its lowest walk-on (the same surplus rule CPU programs use) when the runner arrives.

#### AM3. For the first 120 ms of an advance, the screen still takes input — FIXED — **Low · CONFIRMED by code reading · introduced this session (F1)**
- **Root cause:** `UI.advanceOneWeek` shows the input-blocking "Simulating…" card only after 120 ms, to avoid a flash on fast weeks. A click in that window (for example on an athlete decision) runs between slices while the engine is mid-week. Not reproduced by hand; it needs a very fast click.
- **Fix:** put up a transparent input blocker at once, and show the visible card after 120 ms as now. Affects coach mode too.

#### AM4. The high school week step runs as one block of up to ~0.55 s — FIXED — **Low · CONFIRMED (performance)**
- **Measured:** over 46 sliced weeks (senior year plus the first college season), the longest stretch without a repaint was 551 ms, at senior week 12. All of it was `HighSchool.processWeek`. Every other athlete hook was under 10 ms. Coach mode's worst is about 445 ms.
- **Fix:** add yields inside `HighSchool.processWeek` (per meet), as was done for college races.

#### AM5. Division and filter chips on the Recruitment screen are 22 px tall on touch screens — FIXED — **Low · cosmetic**
- The D1/D2/D3 toggles and the All/Offers/D1/D2/D3 filters measure 22 px tall at 390 px wide, just under the 24 px minimum tap size the sweep checks. They're usable, but tight.

#### AM6. `test-athlete-phase2` is timing-sensitive — **Low · test only, NOT reproduced**
- It failed once while about a dozen browsers shared the CPU: it timed out waiting for a Signing Day commit button. Rerun alone, it passed (25 offers, 25 commit buttons, hold card shown). The test closes pop-ups on timers (a 900 ms "quiet" wait), so under heavy load it can take a different path through the career. No game bug found.

### Passed
- Recruiting → signing → enrolment, at every star level and division tried.
- Coach changes (stay or portal), voluntary portal entry, and fall and summer transfers, including back-to-back moves.
- The roster-limit and walk-on changes never touch the player's runner.
- Graduation → assistant coach: the old assistant is released properly, points carry over, and you hold one staff seat.
- Save round-trips at every rollover in every career.
- No console errors, screen-error cards or page overflow on any athlete screen, except AM1.

### Not tested
- Real phones and tablets.
- Loading athlete saves made by older versions of the game.
- Athlete-mode saves written to IndexedDB mid-week through the UI. Only the JSON round trip was checked here; the save-piece tests cover coach mode.

### Fixes
- **AM1** (`screens/courses.js`): the Record Log rows check that you have a school before comparing. The sweep at Signing Day week is now clean at all three viewports.
- **AM2** (`athleteportal.js`, `portal.js`): new `Portal.hasRoomFor`. A summer-window offer comes only from a program with room under its division limit, or with a surplus walk-on who would step aside. On arrival, `Portal.releaseSurplusWalkOns` runs, the same rule as for any other transfer. Rerunning the forced summer coach changes, DI destinations ended at 14 (Cornell, Arkansas, Iowa State) and DII/DIII at 16–19, and DI offers still came in.
- **AM3** (`framework.js`, `simmenu.js`, `main.css`): the cover over the screen goes up at once, but clear (`sim-quiet`). The card itself shows after 120 ms as before, so there's no flash on a fast week. Sim To does the same from the start of its run; before, its card only appeared after the first week.
- **AM4** (`highschool.js`, `gamestate.js`): `HighSchool.processWeekSteps` yields between the other states' championship races, which took about 670 ms of the state-meet week in one block. The sync `processWeek` still runs the same steps in one go. The longest senior-year stretch without a repaint fell from 551 ms to 130 ms. Sliced and one-go weeks still give identical saves over 16 weeks.
- **AM5** (`main.css`): on touch screens the division toggles and filter chips are at least 32 px tall. The sweep no longer flags them.
- **Verification:** 30/30 passed: all 20 athlete tests (including the career soak and the recruiting-balance soak), test-save-pieces (the Sim To card), test-hspb, test-state-champions, test-racecenter-speed, test-roadmap-features, test-update12b, test-week1, test-offseason, test-portal-contender and test-transferrisk.
