# High School World: implementation plan

Status: **plan only, nothing built yet.** This document covers a persistent
high school cross country world: real schools and runners that last from year
to year, team scores at every meet, rankings, titles and history. It also adds
a High School tab that both college coaches and athletes can use.

## Decisions already made

| Topic | Decision |
|---|---|
| Who plays it | Athlete Career only (no high school coach mode). The world also runs in college coach saves, where you can watch it. |
| Classifications | None. One champion per state, boys and girls. |
| Runners | Real underclassmen, freshman to senior, who stay in the save. Each year's juniors become the next recruiting class. |
| Transfers | None. A runner stays at one high school. |
| Simulation detail | The full race engine runs every championship (sectional, state, NXR, NXN) in every state, plus every meet the player's runner or a followed team is in. A quick results-only sim runs all other regular-season meets. |
| Team titles | League, sectional, state, Nike Cross Regionals (NXR), Nike Cross Nationals (NXN). Big invitational wins also go into school history. |
| Individual honors | State champion, who also counts as that state's Runner of the Year (no separate award). All-State is the top 10 at state. NXR champion. NXN champion. NXN All-American is the top 15, matching the real meet; the game already uses 15. |
| Profiles | State and national titles, team and individual, show on athlete profiles and stay with them into college. |
| Following | Any player can ★ a high school. Its meets use the full engine and its results go into a Following feed. |
| News | National stories only (NXN, the #1 rankings, national upsets). No state-level news. |
| Starting history | A new world simulates 10 past seasons, so schools start with title histories and records. |
| Genders | Boys and girls both run every season. |
| History storage | Full results are kept for state, NXR and NXN. Every other meet is compacted into a year-by-year summary for each school. |
| iPhone | The sim runs in small batches, high school data gets its own save record, the game saves when the app goes to the background, and there's a setting for Full or Championships-only detail. |

## How it works today (what this builds on)

- `js/engine/highschool.js` runs the athlete's **senior season** only, stored in
  `gs.athleteCareer.hs`. Each year `registry()` rebuilds the school list from
  that year's senior recruits, grouped by hometown. The rest of each roster is
  made-up filler runners. Nothing carries over to the next year.
- Team scores are already calculated for every race the race engine runs
  (`scoreRace` in `js/engine/races.js`), and qualifying already uses them.
- `otherStateMeets()` already runs a full race for the state meet of every
  state, boys and girls. Outside the player's state, though, the state fields
  are picked by team strength instead of from sectional results.
- The recruiting class (3,000 per gender) is generated fresh every year by
  `generateClass()` in `js/engine/recruiting.js`. In coach saves,
  `assignHsCredentials()` picks each state champion from ratings rather than a
  race.
- The player card (`js/ui/screens/playercard.js`) already has a "High School"
  honors group: `hsStateChamp`, `hsStateTeamChamp`, `hsAllState`,
  `nxrChampion`, `nxnChampion` and `nxnAllAmerican`.
- Saves use IndexedDB (`js/engine/savemanager.js`). Large collections are
  compacted by `SaveCodec` in `js/engine/gamestate.js`.

---

## Phase 0: Groundwork and performance baseline

**Goal:** decide where the data lives and measure the current game before
anything is added.

- Move high school state from `gs.athleteCareer.hs` to a top-level `gs.hs`
  that exists in every save. Athlete-only data (rest weeks, the player's log)
  stays under `athleteCareer`.
- Add the setting **High School world: Full / Championships only**
  (`js/engine/settings.js`).
- Write down baseline numbers from the existing soak and speed tests
  (`test-20seasons`, `test-100seasons`, `test-racecenter-speed`,
  `test-save-compaction`): time per simmed week, save size after 20 and 100
  seasons, and time to create a world. Every later phase is checked against
  these.
- Set performance targets for the oldest iPhone to support (iPhone 11 or SE):
  a week sims in ≲ 1 s, a save stays ≲ a few tens of MB after 20 seasons, and
  a new world loads in ≲ 10 s with a progress bar.

**Done when:** `gs.hs` exists, old saves load unchanged, and the baseline
numbers are written down in this doc.

## Phase 1: Permanent schools

**Goal:** a fixed list of high schools that exists from world creation and never
gets rebuilt.

- Build the school list once per world from the town data (`US_TOWN_STATES`,
  `townsFor`). Keep about the current number of schools per state (16–44,
  scaled by state size).
- Keep the current ID format (`hs-ST-town`) so old meet results still point at
  the right school.
- Each school gets colors, a mascot, a home course, a **league** and a
  **sectional**. Leagues and sectionals are assigned once by distance and stay
  fixed, so rivalries last.
- Each school gets a **program strength** rating that changes slowly. It stands
  in for coaching and school culture, so strong programs tend to stay strong
  even as their talent changes year to year.
- Boys' and girls' teams share one school record.
- Migration: an old save builds its school list the first time it loads.

**Tests:** IDs stay the same across rollovers; every state has enough schools
for a sectional and a state meet; saving and loading keeps the list identical.

## Phase 2: The underclassmen pipeline

**Goal:** real runners who move from freshman to senior, become recruits, and
leave the same college recruiting balance as today.

- A new world creates four high school classes per gender, each runner assigned
  to a school.
- Store underclassmen compactly: ratings, potential, school, grade, development
  profile and honors. A runner gets a full `Recruit` record only when they
  become a senior.
- Split `generateClass()`:
  - **Promote:** last year's juniors become this year's senior class. Then the
    existing passes run on the promoted class: the blue-chip floor, hidden
    gems, generational rolls, `rankPool` for stars, and division preference.
    Stars are assigned **by rank** so the star spread matches today's.
  - **New freshmen:** a new freshman class is generated each year.
  - JUCO and international recruits are still generated fresh each year. They
    never attend a US high school.
- Every high schooler develops each offseason with the existing whole-step
  progression. Late bloomers and early peakers come naturally from the existing
  development profiles.
- Fillers remain only as non-scoring depth on small schools, so a team always
  has 7 runners.
- No transfers.
- The player's runner is added to their hometown school's pipeline at world
  creation, which sets up the Phase 6 backstory.

**Tests:** existing balance tests pass unchanged (`test-balance`,
`test-update15-balance`, `test-prestige-longrun`, `test-realism`). Star
counts per class stay within today's range. A 20-season soak shows save growth
within budget.

**Risk:** this is the riskiest phase, because college recruiting depends on
what each class looks like. Build it behind the setting and compare classes
side by side before switching it on everywhere.

## Phase 3: A full season everywhere, with team scores at every meet

**Goal:** every school races a full schedule, and every meet has team and
individual results.

- Generalize `build()` from the player's school only to every school. Each
  school gets locals, invitationals, a marquee invite, league, sectional, then
  state, NXR and NXN if it qualifies. Meets are shared, so one invitational is
  one event that many schools attend.
- **Two levels of simulation:**
  - **Full race engine:** every sectional, state meet, all nine NXR meets and
    NXN, boys and girls. Also every meet with the player's runner or a ★
    followed school.
  - **Quick sim:** every other regular-season meet. It ranks runners from race
    rating, course and conditions, and randomness, with no splits or
    broadcast, then scores teams with the existing `scoreRace`. It is a new
    small function, tuned to match the full engine's average results.
- **Real qualifying everywhere:** sectional results decide every state meet
  field. This replaces the team-strength shortcut in `otherStateMeets()` and
  `qualify()`. State results then feed the NXR meets, and NXR results feed
  NXN, including the at-large bids.
- **Team scores shown at every meet:** the Race Center and results screens
  always show the team table, including for quick-sim meets.
- **Batched processing:** a week's meets run in small batches with short pauses
  between them, so the screen never freezes.
- **Championships only:** with that setting, the quick sim skips meets that
  don't involve the player, but championships still run in full.
- Remove the ratings-based state champion pick in `assignHsCredentials()` for
  classes the world now races. The state meet decides the champion in every
  mode.

**Tests:** every state crowns one boys' and one girls' champion every season;
NXN always has 22 teams from all nine regions; quick-sim times line up with
full-engine times; time per week stays within the Phase 0 targets.

## Phase 4: Rankings

**Goal:** team and individual rankings at the national, region and state
levels, updated weekly.

- Use the approach in `js/engine/rankings.js`: preseason rankings come from
  roster strength, and from then on rankings are driven by results
  (margin-aware head-to-head for teams, course-adjusted season bests for
  individuals).
- Lists:
  - Team: national top 50, top 25 per NXN region, and a top 10 to 25 per
    state (smaller states get shorter lists).
  - Individual: national top 100, top 50 per region, and a top 25 per state.
  - Boys and girls each have their own lists.
- Calculate all lists once per sim week and store them. Screens only read the
  stored lists.
- Track each team's and runner's peak rank, plus final rankings after NXN, for
  history.

**Tests:** rankings respond to head-to-head results (like
`test-rankings-h2h`); final rankings agree reasonably with NXN results; the
weekly calculation stays within budget.

## Phase 5: Titles, honors and school history

**Goal:** every title is recorded on the school and on each runner, and stays in
their profile.

- **Team titles:** league, sectional, state, NXR and NXN. Every runner on the
  winning team gets the honor. Add new honor types `nxrTeamChamp` and
  `nxnTeamChamp`, and `hsStateTeamChamp` already exists. Big invitational wins
  go into school history only.
- **Individual honors:** state champion (the state's Runner of the Year),
  All-State for the top 10 at state (already in place), NXR champion, NXN
  champion, and NXN All-American for the top 15 (already in place).
- **Profiles:** add the new types to the player card's "High School" group.
  Confirm honors follow a recruit into college through `Legacy.recordAccolade`.
- **School history**, one compact row per school per year:
  - finishes at league, sectional, state, NXR and NXN
  - final state, region and national ranks
  - titles won
  - the top runner
- **Records:** each school's all-time top 10 performers, state meet records,
  and NXR and NXN meet records. Prep course records already exist.
- **What's kept:** full results stay for state, NXR and NXN. Older years keep
  the top 60 finishers, as `onRollover` does today. Every other meet is reduced
  to the school-year summary at rollover.

**Tests:** title counts add up (one state team champion per state per gender
per year); honors appear on the college athlete's card after enrollment; saves
stay within budget after 100 seasons.

## Phase 6: Starting history and the player's backstory

**Goal:** a new world starts with 10 years of history, and the player's senior
has a real freshman-to-junior record.

- At world creation, simulate 10 past seasons with the quick sim, using the
  full engine only for NXN, and run Phase 2's yearly promotion between them.
  Show a progress bar and run in batches.
- The player's runner is in the pipeline for the last three of those seasons,
  so their freshman, sophomore and junior results are actually raced. That can
  include a junior state title, which shows on their profile.
- Old saves get the same backfill once, the first time they load with this
  update.

**Tests:** creating a world stays under the Phase 0 target on the oldest
supported phone; backfilled history looks like normal simulated history; the
player's past honors match their past results.

## Phase 7: The High School tab, in every mode

**Goal:** one place to follow high school cross country, for both college
coaches and athletes.

- New screen `js/ui/screens/highschool.js` with a nav entry in both
  `NAV_ITEMS` and `ATHLETE_NAV_ITEMS`.
- Sections:
  - **Rankings:** team or individual, national, region or state, boys or
    girls.
  - **Results:** any meet, including every state meet, the NXR meets and NXN,
    with team scores.
  - **Schools:** a school page with roster by grade, year-by-year history,
    trophy case, records, and its schedule and results this season.
  - **Records:** state, NXR and NXN meet records.
  - **Following:** ★ schools and their latest results.
- Runner names link to recruit profiles. For a college coach, a junior's page
  works as an early scouting look. Recruiting rules stay unchanged.
- Athlete mode keeps the current senior-season Schedule, Roster and Rankings
  screens, which now read from the shared world.
- Built for phones: long lists load in pages, filters stay put, and nothing
  heavy is calculated when the tab opens.

## Phase 8: National news

**Goal:** a few high school stories that matter nationally, without crowding
out college news.

- Stories: NXN team and individual winners, a new #1 team or runner nationally,
  a national #1 losing, NXN title streaks ("third straight NXN title"), and a
  generational phenom watch.
- No state or local stories. Followed schools show only in the Following feed.
- Limit to about two high school stories per week (`js/engine/newsengine.js`).

## Phase 9: iPhone hardening and release

**Goal:** the bigger world runs smoothly on a phone.

- **A separate save record:** high school history and the pipeline get their
  own IndexedDB record, written only when they change (mostly once a season).
  Weekly autosaves stay about as fast as today.
- **Save on leaving the app:** save on `visibilitychange` / `pagehide`, or with
  the Capacitor App plugin's `pause` event in the native app.
- **Optional:** store saves with the Capacitor Filesystem plugin so iOS treats
  them as app data and doesn't clear them when the phone runs low on storage.
  Keep export and import as the manual backup.
- **Memory:** check peak memory on a device. Trim old full results each season.
- **Device testing:** on an iPhone 11 or SE through Safari Web Inspector: a
  20-season soak, time per week, save size, and time to create a world, all
  against the Phase 0 targets.
- **Shipping:** add the new files to the service worker precache (covered by
  `test-sw-precache`), add version notes to `README.md`, and update
  `docs/EXTENSION-POINTS.md`.
- **Later, if needed:** move the simulation off the screen's thread into a Web
  Worker (already noted in `docs/APP-STORE.md`).

---

## Order and dependencies

```
0 Groundwork
└─ 1 Permanent schools
   └─ 2 Underclassmen pipeline
      └─ 3 Season everywhere + team scores
         ├─ 4 Rankings
         ├─ 5 Titles, honors, history
         │  └─ 6 Starting history + backstory
         └─ 7 High School tab (can start once 3 is in; fills out as 4–5 land)
            └─ 8 National news
9 iPhone hardening (checks run in every phase; the final pass happens last)
```

Each phase should ship working on its own, with the existing test suite
passing, so the game is never left half-built between phases.

## Main risks

1. **Recruiting balance (Phase 2).** Classes now come from runners who grew up
   in the world instead of being rolled fresh. Mitigation: assign stars by
   rank, keep the existing passes, and compare classes before switching over.
2. **Save size over long dynasties.** Mitigation: compact underclassmen,
   school-year summaries, trimmed results, and a separate save record, all
   checked in the 100-season soak.
3. **Time per week on old phones.** Mitigation: the quick sim, batched
   processing, the Championships-only setting, and a Web Worker later if
   needed.
4. **Old saves.** Mitigation: build the world and backfill it once on load,
   with a fallback that leaves the game playable if that fails. `migrate()`
   already does this today.
