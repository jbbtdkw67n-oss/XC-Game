# Athlete Career recruiting: divisions, one recruiting board, and offers that matter

Status: **Phase 0 done** (same-name highlight fix, `tests/test-me-highlight.js`); **Phase 1 done** (division picker, strict targeting, DI-only prompt, mid-fall Divisions bar; `tests/test-athlete-recruit-divisions.js`); **Phase 2 done** (per-division prestige and contact quotas, regional distance, DII partials, DIII academic aid with a grade re-check and pre-reads, shared portal aid; `tests/test-athlete-recruit-balance.js`); **Phase 3 done** (one Programs board with an Offer column, `offerTier`/`programs`, offer history, the pitch's Offer block; `tests/test-athlete-recruit-board.js`); **Phase 4 done** (Ask for more, rival matching, Compare, the divisions note; `tests/test-athlete-recruit-work.js`); **Phase 4B done** (exam weeks, probation, academic items, the retuned weekly grade; `tests/test-athlete-grades.js`); **Phase 5 done** (semester bills, the campus job, the summer plan, the yearly aid review; `js/engine/athletemoney.js`, `tests/test-athlete-money.js`). This is the implementation prompt for the next Athlete
Career recruiting update. Work through it phase by phase. Each phase should
ship on its own, with its tests passing, before the next one starts.

---

## The prompt

> You are working in the XC Dynasty repo (plain browser JS, no build step,
> modules hang off `window.XCD`, tests are Playwright scripts in `tests/`).
> First fix a highlight bug (Phase 0): another runner with your name must not
> be highlighted as you. Then improve the Athlete Career's senior-fall
> recruitment in five ways:
>
> 1. **Division targeting in character creation.** On the College step of the
>    athlete wizard, the player picks which divisions they want to hear from:
>    any mix of Division I, Division II and Division III, with at least one
>    picked. Only those divisions recruit them. The player can open up more
>    divisions later from the Recruitment screen.
> 2. **Real DII and DIII recruiting.** Right now a 2★ underdog still hears mostly
>    from DI programs, and DIII barely shows up. Make the lower divisions
>    recruit a runner at their level as hard as DI recruits a 4★: early, often,
>    and with real offers.
> 3. **One recruiting board.** Replace the two tables on the Recruitment
>    screen ("🎓 Offers" and "👀 Interested Programs") with one table, "Programs
>    Recruiting You". It lists every program that is recruiting the player and
>    adds an **Offer** column showing what each one offers: *Full scholarship*,
>    *80% scholarship*, *60% scholarship*, … *Preferred walk-on*, *Roster spot*
>    (DIII, with any academic aid), *Offer likely*, *No offer*, or *Offer
>    pulled*.
>    Each offer also shows the school bill you would pay after aid.
> 4. **Offers you can work.** Add an "Ask for more" negotiation, rival schools
>    matching a better offer, side-by-side offer comparison, offer history, and
>    filters and sorting on the board.
> 5. **Grades that matter (Phase 4B).** Retune the GPA so a 4.0 is
>    possible and you can actually fail, add exam-week choices that trade
>    grades for real rewards, and add academic probation before
>    ineligibility.
> 6. **Scholarships that cost or save real money.** Each college semester
>    posts a school bill, and your aid covers its share: a full ride pays $0, a
>    walk-on pays all of it. If you can't pay, you're put on a part-time job
>    that costs training, study and social time until the bill is paid. Runners
>    who aren't famous get new ways to earn: an optional campus job, and a
>    summer job or youth running camps in the offseason. Aid can rise each
>    offseason, so a walk-on can earn a scholarship.
>
> Follow the phases, decisions, file map, acceptance bands and tests in
> `docs/ATHLETE-RECRUITING-DIVISIONS-PLAN.md`. Keep the code style of the
> surrounding files: IIFE modules, short comments that say *why*, plain-English
> UI copy, and emoji icons that match the ones already in use. Old saves must
> load. Don't hand-edit `ios/App/App/public/`, which is a build copy. Add a
> README version entry at the end.

---

## Decisions (defaults to build unless the user says otherwise)

| Topic | Decision |
|---|---|
| Division picker | Three toggle cards (DI / DII / DIII). At least one is required. Default: all three. Every quick-start template defaults to all three. |
| Changing it mid-fall | **Add or remove.** You can **add** a division at any time from the Recruitment screen; new programs start calling the next week, with a one-week catch-up burst. You can **remove** a division only if you aren't committed there. Its live offers are declined after a confirm. |
| DI-only runner with no offers | At the fallback week the game does not quietly add DII/DIII schools. It sends a one-time prompt: "No Division I offers yet. Open your recruitment to DII and DIII?" There are three choices: **Open DII + DIII**, **DI walk-on only**, and **Keep waiting**. *DI walk-on only* brings in preferred walk-on offers from DI programs whose rosters you'd crack. The rule that "nobody reaches Signing Day without a place to run" still holds: if the player keeps waiting, Signing Day offers at least one DI preferred walk-on spot. |
| DIII money | DIII still gives no athletic aid (`scholarshipModel: 'none'`). DIII offers become *Roster spot* plus an optional **academic aid** percentage, driven by the runner's academics and the school's academics and want. The label reads *Roster spot · 40% academic aid*. |
| DII money | DII stays partial. Rarely, a top DII program gives a full scholarship to a runner it projects as its #1 or #2. |
| Offer labels | One helper (`offerTier`) produces every offer label in the game: the board, Top 5, pitch, signing pop-up, My Runner card, portal and news. |
| School bill | Each college semester posts a bill of **$1,500–$4,000** (game-sized, varies by school). You pay `bill × (1 − aid%)` from your wallet. A full ride pays $0. DIII academic aid cuts the bill the same way a scholarship does. There's no stipend: aid only lowers the bill. |
| Can't pay | **Forced part-time job.** Whatever the wallet can't cover becomes `billOwed`, and a campus job turns on automatically until it's paid. The job takes time from training, study and social life, adds a little fatigue, and its pay goes to the bill first. It turns off the week the bill is paid. There's no debt and no account hold. |
| Earning money without fame | Two new sources: an **optional campus job** you can turn on or off any college week (the same costs as the forced job, with pay going to your wallet), and a **summer plan** in the offseason: train full-time, work a summer job, or coach youth running camps. No family support. |
| Aid after signing | Build on the existing `setScholarship` raises (coach promise, ask for a raise, NCAA All-America). Add a yearly offseason aid review, where a walk-on can be put on scholarship. The next bill always uses your current aid. |
| Scope guard | CPU-to-CPU recruiting (`js/engine/recruiting.js`) does not change, except for the one spot where it touches the player's own recruit. |

---

## How it works today (what this builds on)

### Character creation
- `js/ui/athletewizard.js`: the screens are Quick Start → You → Talent → Style →
  **College** → Review. `renderCollege()` (≈ line 494) asks two things: where you
  want to go (`spec.locationDir`: near/far/any) and up to `AC.PRIORITY_PICKS`
  priorities. `renderReview()` shows a College box.
- `js/engine/athletecareer.js`: `defaultSpec()` (≈ line 29), `effective()`,
  `validate()`, `applyTemplate()`, `applyPriorities()`.
- `js/data/athletecareer.js`: `AC.TEMPLATES` (≈ line 299), where *Underdog* is
  2★ / 84 potential; `AC.RECRUITING_PREFS`; `AC.RECRUITING` (≈ line 391), which
  holds `CONTACT_TARGET`, `STAR_PRESTIGE`, `NIL_SHARE`, `FALLBACK_WEEK: 14` and
  `MAX_VISITS: 5`.
- The spec ends up on `gs.athleteCareer.spec`. `menu.js:69` passes it to
  `GameState.newGame({ athleteSpec })`, which calls `newAthleteGame`.

### Recruiting engine: `js/engine/athleterecruiting.js`
- `realism(school, rec)`: compares `STAR_PRESTIGE[stars]` with the school's
  **raw** prestige. That one scale is used for all three divisions.
- `pickContacts()`: weight = `(want/100)^2.2 × realism × geo`. Regional divisions
  (DII/DIII) get `geo` 0.15 beyond 700 miles and 0.5 beyond 400 miles. DI gets
  0.75 beyond 1,500 miles.
- `contactsThisWeek()`: one total contact budget per star rating
  (`CONTACT_TARGET`, 2★ = 11, 1★ = 7). Runners rated 2★ or lower are weighted
  *late*: 0.6 early and 1.4 after week 6. Contacts stop after week 13.
- `addContact()`: rolls whether the school will offer, with
  `p = clamp((want-48)/38, .03, .9)`, halved when `realism < 0.5`.
- `scholarshipFor()`: DI uses `full`, DII `partial` (60–80% at best, never
  full) and DIII gives a `roster` spot. Anything that would be 0% becomes
  *Preferred walk-on*.
- `makeOffer()` stores `s.offer = { scholarship:{type,pct,label}, nil, spot,
  role, …, division }`. `bumpOffer()` raises or cuts the pct and NIL.
- `syncFromEngine()`: when a CPU staff offers in the normal economy, that
  school joins the player's recruitment, **whatever its division**.
- Fallback (week ≥ 14, fewer than 2 live offers): adds non-DI schools within
  600 miles, and then any DIII school.
- `offers(gs)` and `contacts(gs)` split the schools by whether they have
  offered. `pitch()`, `fitFor()`, `prefScores()` and `interestLabel()` feed the
  UI.
- `recordSigning()` copies the offer to `gs.athleteCareer.contract` and sets
  `rec.isWalkOn` for walk-ons. In college, `js/engine/athletecoach.js`
  (`setScholarship`, ≈ line 210) can **raise** the percentage: a preseason
  coach promise (`'aid'`), the ask-for-a-raise interaction (+20) and NCAA
  All-America rewards (+10/20/40, capped at 80% in DII). But the percentage
  **does nothing**: no money (weekly income is only the NIL contract and brand
  deals), no effect on lineups, development or the coach relationship. A
  walk-on only gets a "WO" tag, because the player's runner is never cut in
  DI roster trims (`portal.js` `trimRosters`). Phase 5 should build on
  `setScholarship` rather than add a second aid system.

### CPU side
- `js/engine/recruiting.js:862`: `recruit.divisionPreference` (a single value)
  gives +16 fit to the preferred division and −14 to DI. It is deleted at
  enrollment (≈ line 2249). `Rec().fitScore` feeds `wantFor()`.

### Divisions and prestige
- `js/data/divisions.js`: `scholarshipModel` (full / partial / none), `nil`,
  `recruitingScope` (national / regional), `academicEmphasis` (DIII 1.5).
- `js/engine/worldgen.js` `tierPrestigeRange`: DII ranges from 24–46 (tier 3)
  to 42–64 (tier 1), and DIII from 20–40 to 34–54.
  `D.DIVISION_PRESTIGE_CAP = { DI: 99, DII: 85, DIII: 75 }`.

### Recruitment UI: `js/ui/screens/athrecruit.js`
- `render()` (line 51) draws stat tiles (Status, Signing Day, Offers, Official
  Visits), then the NXN card, `top5Card`, `offersCard` (line 150), `contactsCard`
  (line 185) and `historyCard`.
- `offersCard` columns: School, Div, Scholarship, NIL/yr, Depth chart,
  Philosophy, Team, From home, Your fit, and actions (+Top 5, Visit, Commit).
- `contactsCard` columns: School, Div, Their interest (with "offer likely"),
  Proj. spot, Team, Your fit, and actions.
- `UI.openSchoolPitch` (line 348), `UI.openOfficialVisit` (line 435),
  `showSigned` (line 512).
- `js/ui/screens/athlete.js:31`: the `recruitmentCard` summary on My Runner.
- `js/ui/framework.js:541`: the sortable table renderer
  (`columns: [{ key, label, numeric?, render?, sortValue? }]`). Use it for the
  new board instead of building a table by hand.
- `js/engine/athleteportal.js:44`: a second, duplicate `scholarshipFor`.

### Measured baseline (before this work)

These are full senior falls from `AthleteCareer.applyTemplate` and
`GameState.newGame`, run to Signing Day. The counts are contacts / live
offers, by division:

| Runner | DI | DII | DIII |
|---|---|---|---|
| Underdog 2★, KS | 8 / 2 | 5 / 4 (1 fallback) | 2 / 0 |
| Underdog 2★, OH | 6 / 4 | 3 / 3 | 5 / 2 |
| Underdog 2★, CA | 10 / 2 | 2 / 2 | 1 / 1 |
| Hometown Hero 3★, PA | 13 / 13 | 2 / 1 | 4 / 3 |
| Scholar 3★, MA | 15 / 12 | 1 / 0 | 4 / 4 |
| National 4★, CO | 19 / 13 | 3 / 3 | 0 / 0 |

Even the underdog hears from more DI programs than DII and DIII combined, and
gets only 0–2 DIII offers.

### Why lower-division recruiting is thin
1. **One prestige scale for three divisions.** A 2★ "belongs" at prestige 46,
   but most DIII schools sit at 20–40, so `realism` comes out at 0.35 or 0.12. A
   3★ (58) is a long shot for nearly every DIII school, even though they are a
   star recruit at that level.
2. **One shared contact budget.** DI wins the weighted draw: its national scope
   makes `geo` 1 nearly everywhere, while regional divisions fall to 0.15 past
   700 miles. A 2★ gets only 11 contacts in total.
3. **Late timing.** Runners rated 2★ or lower are weighted to *late* contacts,
   contacts stop at week 13 and the fallback comes at week 14. So the little
   DII/DIII interest there is arrives in the last few weeks.
4. **Flat DIII offers.** Every DIII offer is *Roster spot (no athletic aid)*, so
   there is nothing to compare between them.
5. **No player intent.** The engine can't tell that the runner *wants* DII or
   DIII, so those coaches act as if a DI-level runner would never come.

---

## Phase 0: Bug fix — a same-named recruit is highlighted as you

**Symptom.** In the recruiting rankings, and anywhere else on screen, any
recruit or athlete with the same full name as your runner is shown in gold,
as if it were you.

**Cause (confirmed).** `highlightPass()` in `js/ui/screens/athteam.js`
(≈ lines 578–620) marks you in two ways:
1. By ID: elements with `data-ath="<your id>"` get `.me-hl`, and their `<tr>`
   gets `.me-row`. This part is correct.
2. By name: a `TreeWalker` scans **every text node on the page** for
   `a.fullName` and wraps each match in `<span class="me-name">`. Nothing
   checks whose row the text is in, so another "Jordan Reyes" turns gold too.
   The recruiting board's rows carry `data-rec="${r.id}"`
   (`js/ui/screens/recruiting.js:407`), and ranking rows carry
   `data-ath="${athleteId}"` (`js/ui/screens/rankings.js:95, 234`). That's
   enough to tell the two runners apart.

**Fix.**
- In the name pass's `acceptNode`, find the nearest element carrying an
  athlete ID: `p.closest('[data-ath], [data-rec], [data-recruit], [data-athlete-id]')`.
  If none is found nearer, use the closest `tr`/`.lrow` and check whether it
  contains one of those elements. If an ID is found and it isn't the player's
  (`game.playerAthleteId`, which is the same id as the runner's recruit
  record), reject the node.
- Keep the name pass for free text that carries no ID, such as news sentences.
  Where those are generated, prefer passing `athleteId` through. `news.js:53`
  already does this.
- Grep for every row renderer that shows athlete or recruit names without an
  ID attribute (`grep -rn "fullName" js/ui/screens | grep -v "data-ath\|data-rec"`).
  Add `data-ath` / `data-rec` to those rows so they can be told apart. Include
  recruit rankings, class rankings, NXN results, the commitments feed and the
  school pitch roster.
- Race Center's `isMe(f.athleteId)` / `r.me` and `athteam.js` `rowClass`
  already compare IDs; leave them.

**Test** (put this in `tests/test-athlete-recruit-divisions.js` or a small
`tests/test-me-highlight.js`): rename a CPU recruit in the same class to the
player's exact `firstName`/`lastName`/`fullName`, then open the Recruiting
rankings, Rankings and News. Assert that `.me-name, .me-hl, tr.me-row` appear
only inside rows whose ID attribute is the player's, and that the twin's row
has none.

---

## Phase 1: Division targeting in character creation

### Data
- `defaultSpec()`: add `targetDivisions: ['DI', 'DII', 'DIII']`.
- `AC.TEMPLATES`: leave the `set` objects alone. `applyTemplate` must keep
  `targetDivisions` if the template doesn't set it.
- `validate(spec)`: error "Pick at least one division." if the list is empty or
  holds anything other than DI/DII/DIII.
- Add a helper `AC.targetDivisions(gsOrSpec)` that returns the list and falls
  back to all three when it's missing (old saves).
- Add `AC.DIVISION_PITCH`: one line of copy per division for the cards and help.
  - DI: "Full scholarships and NIL money. National recruiting, deepest teams, hardest to crack the top 7."
  - DII: "Partial scholarships. Regional recruiting, strong programs, a quicker path to the varsity."
  - DIII: "No athletic scholarships, but academic aid. Academics first, and you race right away."

### Wizard UI (`renderCollege`)
- Add a third section **above** "Where do you want to go to school?":
  `UI.sectionLabel('Which divisions do you want to hear from?')` with three
  toggle cards. Reuse the `.acw-dir` / `.acw-dir-grid` look, but use
  multi-select with `aria-pressed`. Tapping the last selected card does nothing,
  and a note explains why ("Keep at least one").
- Add an honest live hint under the cards, keyed to the current star rating
  (use `ENG.effective(spec).stars`):
  - DI only, ≤ 2★: "⚠️ As a 2★, Division I offers will be rare and mostly preferred walk-on spots. Keep DII and DIII on for a full recruitment."
  - DI only, 3★: "Expect DI interest, but fewer offers than with every division open."
  - No DI, ≥ 4★: "Every DII/DIII coach in range will call. You'll be their top target."
  - Otherwise, say nothing.
- Add the picked divisions to the `lean` explainer sentence.
- `renderReview()`: add a line to the College box ("🎯 Divisions: DI · DII · DIII").
- Update the wizard copy "Two quick questions" to "Three quick questions".

### Engine wiring
- Read the list with `AC.targetDivisions(gs)` in `athleterecruiting.js`. Never
  read `spec.targetDivisions` directly.
- `pickContacts()`, `addContact()`: skip schools outside the target divisions.
- `syncFromEngine()`: ignore CPU-economy interest from schools outside the
  target divisions. Don't add them as contacts or offers.
- Fallback block: limit it to target divisions. Replace the silent DIII
  last resort with the DI-only prompt described in Decisions. Emit it as an
  `athlete:divisionPrompt` event and add a `blockingDecision` entry so it can't
  be missed. Store the answer on `st.divisionPrompt`.
- CPU fit on the player's own recruit: if exactly one lower division is
  targeted and DI isn't, set `rec.divisionPreference` to it. Otherwise set it to
  `null`. This lets the existing +16/−14 logic in `recruiting.js` match what
  the player asked for, and it is already cleared at enrollment.

### Recruitment screen control
- Add a small **"🎯 Divisions"** chip row in the board header (Phase 2), with
  ✓ on the targeted divisions. Tapping an off division turns it on: confirm,
  then set `st.plan.catchUp = { div, week }` for the next-week burst. Tapping an
  on division asks to remove it. If you're committed there it's disabled, with
  a tooltip; otherwise a confirm lists the offers you'd decline. Log the change
  to `st.history` (`type: 'divisions'`).
- Changes made here update `gs.athleteCareer.spec.targetDivisions`, so later
  screens (the portal) can respect them too.

---

## Phase 2: Real DII and DIII recruiting (engine rebalance)

All tunables go in `AC.RECRUITING`. Keep the old keys if other code reads them;
check with `grep -rn "CONTACT_TARGET\|STAR_PRESTIGE" js tests`.

### 2.1 Prestige measured within each division
Replace the single `STAR_PRESTIGE` lookup in `realism()` with a table per
division:

```js
STAR_PRESTIGE_BY_DIV: {
  DI:   { 5: 84, 4: 72, 3: 58, 2: 46, 1: 36 },   // today's values
  DII:  { 5: 66, 4: 60, 3: 52, 2: 44, 1: 36 },
  DIII: { 5: 58, 4: 52, 3: 45, 2: 37, 1: 30 }
}
```

- The "over-qualified" side (`gap >= 0`) stays as it is for DI. For DII and
  DIII it becomes **intent-aware**: if the runner targeted that division *and*
  left DI out, the long-shot penalty is mostly lifted (multiply realism by
  ≥ 0.75, never below 0.4). Coaches know the runner wants their level. If DI is
  still targeted, keep a milder penalty, because a 4★ with DI offers is a
  genuine long shot for a DIII school.

### 2.2 A contact budget for each division
Replace the single `CONTACT_TARGET` with per-division quotas:

```js
CONTACT_TARGET_BY_DIV: {
  5: { DI: 32, DII: 2, DIII: 1 },
  4: { DI: 21, DII: 5, DIII: 3 },
  3: { DI: 11, DII: 7, DIII: 6 },
  2: { DI: 4,  DII: 9, DIII: 9 },
  1: { DI: 1,  DII: 6, DIII: 8 }
}
```

- `st.plan` becomes `{ byDiv: { DI: n, DII: n, DIII: n }, extra: 0 }`, with the
  same ±15% jitter. Migrate an old `st.plan.target` by splitting it with the
  table's ratios.
- **Redistribution** when a division is left out: move 60% of its quota to the
  targeted divisions in proportion to their share, capped at
  `min(quota × 2.5, plausible pool)`. The pool is the count of schools in that
  division with `want ≥ 30` and reasonable distance. Example: a DIII-only 3★
  ends up with about 6 + 0.6 × 18 ≈ 17 DIII contacts.
- `contactsThisWeek()` runs once per division. `pickContacts()` takes a
  division filter.

### 2.3 Distance for the regional divisions
Regional `geo` becomes 1.0 under 400 mi, 0.7 to 700 mi, 0.35 to 1,100 mi and
0.12 beyond. Today it drops to 0.15 past 700 miles, which leaves a runner in a
thinly populated state with no DII or DIII programs. If the runner is ≥ 3★ and
targets the division, add +0.15, since good runners get called from farther
away.

### 2.4 Timing
- DII and DIII contacts begin in week 2 and run steadily through week 13
  (weight 1.0 in every week). Keep the early/late tilt for DI only.
- **DIII early read (week 5–7):** academic-fit DIII schools with
  `academics ≥ 75` and a senior-fall GPA of 3.0 or better can send an early
  "Admissions pre-read: you're likely in" note. This adds +6 interest and lets
  them invite an official visit before they offer. Inbox flavour comes from an
  `athlete:preRead` event.
- `FALLBACK_WEEK` stays at 14, but by then the fallback should rarely be needed.

### 2.5 Offer odds
- In `addContact`, lower divisions offer more readily to a runner who would
  crack their top 7: `p += 0.15` if `spot ≤ 7` and the division is targeted.
  Keep the cap at 0.9.
- Allow offer delays as short as 1 week for DII/DIII when `want ≥ 70`.

### 2.6 Offer generation
- **DII** (`scholarshipFor`, model `partial`): spot 1–2 at a DII school with
  `prestige ≥ 55` and `want ≥ 80` gets a 25% chance of a full scholarship and
  60–90% otherwise. Spot ≤ 3 gets 50–80%, ≤ 7 gets 30–60%, ≤ 10 gets 10–30%,
  and anything below that is a preferred walk-on.
- **DIII** (model `none`): return
  `{ type: 'roster', pct: 0, aidPct, aidKind: 'academic', label }`, where
  `aidPct` is in steps of 10 from 0–60. It's driven by
  `academicStanding × 0.5 + school.academics × 0.3 + want × 0.2`, mapped to a
  band, with ±10 jitter.
  - **Academic standing** (0–100) is the runner's **senior-fall GPA so far**
    (`athleteweek.js` tracks it as the HS term; `hsGpa` / `cumulative(gs, 'hs')`
    ≈ lines 495–518), mapped as 2.0 → 20, 3.0 → 55, 4.0 → 95. Blend it 70/30
    with the Academics rating early in the fall, before many grades exist.
    Grades earned during the recruiting fall therefore change DIII offers.
  - **Re-check at the fall grade report:** when senior-fall grades post, live
    DIII offers move toward the new standing by one step (±10). A pop-up says
    so ("Your 3.7 fall GPA: Kenyon raises your academic aid to 50%.").
  - Higher-academics schools also have higher bills (`D.semesterBill`), so
    strong grades are what make them affordable.
  - `label`: "Roster spot · 40% academic aid", or "Roster spot" when aid is 0.
- **DI** unchanged, except that the `nilFor` eligibility rules stay as they are.
- Move the duplicate `scholarshipFor` in `js/engine/athleteportal.js:44` onto a
  shared `AthleteRecruiting.scholarshipFor` (or a shared helper in
  `js/data/athletecareer.js`) so portal offers follow the same rules.

### 2.7 Visits
`canVisit`: a DII/DIII school with a pre-read, or one with `want ≥ 45`
(down from 50) in a targeted division, may invite you on a visit.

### As built (tuning changes from the tables above)
- 5★ quota is `{ DI: 32, DII: 1, DIII: 1 }` and 3★ is `{ DI: 12, DII: 7, DIII: 5 }`,
  so the 5★ (≤ 3) and 3★ (30–55%) bands hold with room to spare.
- The left-out-division cap is 3× the division's own share (not 2.5×).
- DI aid is capped for low-star recruits (`DI_LOW_STAR_CAP`: 2★ 40%, 1★ 20%),
  so an underdog's DI offers are walk-on or small money, as the 2★ band asks.
- Lower divisions add +0.25 offer odds for a projected top 3 (+0.15 for a top 7).
- A DII/DIII program that wants you (interest ≥ 55) and that you'd crack the
  top 7 of gets a 12% weekly chance to decide to offer, through week 13
  (`LOWER_REOFFER_WANT` / `LOWER_REOFFER_P`). Without it, a program that skipped
  the one roll at first contact never offered all fall.
- A school on your announced Top 5 that answers with an offer also gains +5
  interest, like the other positive reactions.
- Measured over 8 seeds: 2★ gets 82% of contacts from DII/DIII and about 5–6
  DII/DIII offers (before: 27% and under 1). The offer counts move a little
  between runs, because some offer draws use `Math.random`.

### Acceptance bands (the test asserts these over at least 8 seeds per profile)

| Profile (all divisions targeted unless noted) | Must hold |
|---|---|
| Underdog 2★ | ≥ 60% of contacts are DII+DIII; ≥ 4 DII+DIII live offers on average; ≥ 1 DII and ≥ 1 DIII contact in ≥ 90% of runs; DI offers ≤ 3 on average, mostly preferred walk-on or ≤ 40% |
| 3★ | DII+DIII share of contacts is 30–55% |
| 4★ | DI is the majority, with 3–10 DII+DIII contacts on average |
| 5★ | DII+DIII contacts ≤ 3 on average |
| 3★, DIII only | ≥ 12 DIII contacts and ≥ 6 DIII offers on average; zero non-DIII contacts |
| 2★, DII + DIII | zero DI contacts or offers, even when CPU staffs offer (check `syncFromEngine`) |
| 2★, DI only | zero DII/DIII contacts; the division prompt fires if live offers < 1 at week 14; *Keep waiting* still produces ≥ 1 DI preferred walk-on by Signing Day |
| Any | every runner reaches Signing Day with ≥ 1 live offer in a targeted division (or a pending division prompt they answered) |

---

## Phase 3: One recruiting board with an Offer column

### Engine: one list and one source of labels
Add these to `athleterecruiting.js` and export them:

```js
// The single source of every offer label shown anywhere.
offerTier(gs, sid) -> {
  key:   'full' | 'pct' | 'pwo' | 'roster' | 'likely' | 'none' | 'pulled',
  label: 'Full scholarship' | '80% scholarship' | 'Preferred walk-on'
       | 'Roster spot · 40% academic aid' | 'Offer likely' | 'No offer' | 'Offer pulled',
  short: 'Full' | '80%' | 'PWO' | 'Roster+40%' | 'Likely' | '—' | 'Pulled',
  rank:  number,          // sort key, full 1000 > pct 100+pct > pwo/roster 80+aid/10 > likely 20 > none 0 > pulled -10
  tone:  'gold' | 'good' | 'ok' | 'muted' | 'bad',
  nil:   number,          // DI only; 0 otherwise
  change: { from, to, week } | null   // last raise or cut, for the ↑/↓ arrow
}

programs(gs) -> [{ sid, s, school, tier }]   // everyone, sorted by tier.rank then fit
```

- `offerTier` reads `s.offer` and `s.pulled` (`pulled` shows the *previous*
  label struck through in the UI), plus `s.planOffer` for *likely*.
- `bumpOffer()` and `makeOffer()` write the offer history to
  `s.offerHistory = [{ week, label }]`, capped at 6 entries. `change` reads from
  it.
- Keep `offers()` and `contacts()` working for the existing callers and tests.
  Implement them on top of `programs()`.
- Route every label through `offerTier().label`: `offerSummary()` in the Top 5
  card, the pitch modal, `showSigned`, `recordSigning`'s news line, `athlete.js`
  `recruitmentCard`, the `athlete:offer` event text and the portal offer
  display.

### UI: `athrecruit.js`
- Delete `offersCard` and `contactsCard`, and add a `programsCard` titled
  **"🎓 Programs Recruiting You"**. Its subtitle reads "Every school recruiting
  you. Click a school for the full pitch."
- Build it with the framework sortable table (`framework.js:541`). Columns:
  | Column | Content | Sort value |
  |---|---|---|
  | School | crest/name, 🤝 committed, Top 5 badge (#n), latest reaction tag (`rxTag`) | name |
  | Div | `divShort` | DI < DII < DIII |
  | **Offer** | colored pill from `tier.tone` with `tier.label`. DI with NIL adds a second line, "$12,500 NIL / yr". Every offer adds a faint line, "You pay $1,040 / semester" (from `D.semesterBill` × (1 − aid), Phase 5); a full ride reads "School paid in full". `tier.change` adds "↑ from 60% (Wk 9)" in green or "↓" in red. A pulled offer shows the struck-through old label and "Pulled Wk 9: reason". | `tier.rank` |
  | Interest | `interestLabel` icon and label | `s.want` |
  | Depth chart | `#spot · role` with the role description as a tooltip | spot |
  | Philosophy | training, with race as a sub-line | – |
  | Team | `teamLine` | rank |
  | From home | miles | distance |
  | Your fit | `fitBadge` | fit |
  | (actions) | +Top 5, 🛫 Visit, 💬 Ask for more (Phase 4), Commit (only with a live offer), ⚖️ Compare checkbox (Phase 4) | – |
- **Default sort:** Offer, descending, then fit. Pulled offers always sit at the
  bottom.
- **Filter chips** above the table: `All (n)` · `Offers (n)` · `DI (n)` ·
  `DII (n)` · `DIII (n)`. Show only the division chips that are targeted. Keep
  the active sort and filter in `UI.state.athRecruitView`, which is not saved.
- **Divisions control** (Phase 1) sits in the same header row.
- **Phone width:** use the framework's card layout. A card shows School + Div,
  then the Offer pill (large), then Interest · Spot · Fit, then actions.
  Philosophy, Team and distance live in the pitch. Check at 390 px wide.
- **Empty state:** "No programs yet. Programs reach out first, then offer.
  Strong races, a Top 5 and official visits speed it up." If divisions are
  narrow, add "Only {DI} is open. Open more divisions to hear from more
  programs."
- **Stat tiles:** change "Offers" to **"Programs"**. The value is the live offer
  count, followed by "offers". The sub-line is "{n} recruiting · DI a · DII b ·
  DIII c". Show the best offer in the Status tile sub-line when uncommitted.
- **Top 5 card:** its Offer column uses the same pill.
- **Pitch modal (`UI.openSchoolPitch`):** put an "Offer" block at the top with
  the pill, the NIL, the academic aid explanation for DIII ("DIII schools can't
  give athletic scholarships; this is merit aid your coach pushed for"), the
  offer history list, and a hint on what could raise it. The hint comes from
  `rxFactors`: "They need you (#2 on their depth chart) and have money to spend.
  An official visit or a Top 5 spot could move this up."
- **My Runner card (`athlete.js:31`):** "Offers: 6 (DI 1 · DII 3 · DIII 2) ·
  best: 80% scholarship, Pittsburg State".

### As built
- Column headers are **Depth** and **Fit** (not "Depth chart" and "Your fit"),
  so the table fits a 1400 px window with the action buttons showing. The
  role ("Scoring five") sits on a second line under the spot.
- A DIII roster spot's pill on the board reads **Roster spot**, with
  "+ 30% academic aid" on the line below; the full label is used everywhere
  else (pitch, Top 5, signing).
- The table action buttons are compact: **+5**, **🛫** and **Commit** (full
  words on phone cards).
- The Divisions chips moved into the board's header row; the separate
  Divisions card is gone.
- `UI.renderSortableTable` gained `onSort(key, dir)` (to remember the sort in
  `UI.state.athRecruitView`) and `pinBottom(row)` (pulled offers stay last
  whatever the sort).
- The "You pay $X / semester" line is wired but shows nothing until Phase 5
  adds `D.semesterBill`.

---

## Phase 4: Offers you can work

### 4.1 💬 Ask for more
- Engine: `AthleteRecruiting.canAsk(gs, sid)` / `askForMore(gs, sid, rng)`.
- Rules: you can ask once per school per fall, only with a live, uncommitted
  offer, and at most two asks per week. A full scholarship plus NIL at its
  ceiling can't be asked about ("They've offered everything they can.").
- Odds come from `rxFactors` (need, money, rel, craft) plus **leverage**: your
  best competing live offer with a higher `tier.rank` from a school with
  prestige ≥ this one's − 8 adds up to +0.25. A visit graded B+ or better adds
  +0.1. Being in your Top 5 adds +0.1.
- Outcomes:
  - **Raise:** call `bumpOffer(+1)`. For DIII this raises `aidPct` by 10–20.
    For walk-ons it becomes a 20% scholarship, which is already supported.
  - **Hold:** "That's our best offer."
  - **Annoyed:** `want −8`. If `want < 40`, there's a 25% chance the offer is
    pulled ("They don't like being shopped.").
- Log it with `logReaction(gs, 'ask', sid, type, text)` and `st.history`
  (`type: 'ask'`). The reactions modal shows the result right away.
- "Leverage" is shown in the confirm: "You'll mention your 80% offer from X."

### 4.2 Rival matching
In the weekly tick, when a new offer outranks a Top 5 school's offer, that
school has a 20–35% chance (`need`/`money`-weighted) to match or beat it the
next week. Emit this as a `raise` reaction: "Hearing about your new offer, Y
matches: 60% → 80% scholarship."

### 4.3 ⚖️ Compare
Tick 2–3 rows to enable a **Compare** button. It opens a modal with one column
per school, with these rows: Offer, NIL, school bill after aid per semester and per year (Phase 5),
Depth chart and role, Training/Race philosophy, Team rank, Distance, Visit
grade, Your fit, and the fit breakdown (`fitFor().parts` per priority, with
hidden values shown as "?" until a visit). Highlight the best value in each
row.

### 4.4 News
National news stays limited to 4★+ recruits or programs with prestige ≥ 80, as
now. No new inbox messages for first offers or raises: the board's ↑/↓ arrows
and the reactions modal already show them.

### 4.5 Help
Add a collapsible "How divisions differ" note under the board, built from
`AC.DIVISION_PITCH`, with one line each on scholarships, NIL, walk-ons and
academic aid.

### As built
- Ask odds: `0.12 + 0.25·need + 0.15·money + 0.15·rel + 0.1·craft` plus
  leverage, visit and Top 5, clamped to 5–85% (`askOdds`). For DIII, "money"
  is a flat 0.5: aid comes from admissions, not the athletic budget.
  Leverage is 0.125–0.25, scaled by how far the better offer beats this one.
  Of the rest, 20–55% of answers are "annoyed" (more when the relationship
  is weak); the others are "That's our best offer."
- "Can't be asked": a full ride with no NIL, or NIL at the program's ceiling
  (its NIL pool × the top of the runner's NIL share); a DIII roster spot at
  60% aid.
- The confirm shows the odds in words (Good odds, A fair shot, A long shot,
  Unlikely) rather than a percentage, plus the leverage line.
- `bumpOffer` now moves DIII academic aid ±10–20% (capped at 60%), so Top 5
  "raise" reactions mean something for DIII schools too.
- Rival matching runs at the start of the next week's tick, over the offers
  made the week before (`st.newOffers`). A Top 5 school bumps its offer up
  to three steps until it matches or beats the rival's tier. It's logged as a
  `match` reaction (board tag, timeline), with no inbox message.
- The Compare tick box sits at the start of the School cell (the table has no
  room for another column); Ask is an icon button (💬) in the table and
  "💬 Ask" on phone cards. The Compare modal is wider (980 px).
- The School bill row in Compare appears once Phase 5 adds `D.semesterBill`.

---

## Phase 4B: Grades that matter (build before Phase 5)

Phase 5's academic aid and aid reviews depend on GPA, so this lands first. The
goal: grades play a real role and you *can* become ineligible, without
academics turning into a chore. Study time and choices count about equally.
The big grade decisions come only in exam weeks.

### What's wrong today (measured)
Term GPA from `expectedGrade` (`js/engine/athleteweek.js` ≈ line 290) plus
weekly noise, 400 simulated semesters each, Undecided major:

| Runner (Academics) | 10% study | 20% | 35% (Balanced) | 50% | 70% |
|---|---|---|---|---|---|
| Underdog / Blue-Chip / Hometown (62) | 2.53 | 3.04 | 3.47 | 3.66 | 3.77 |
| Scholar (76) | 3.01 | 3.50 | 3.83 | 3.86 | 3.86 |

- **A 4.0 is impossible.** `expectedGrade` clamps to 4.0, and then
  `academicsWeek` (≈ line 362) adds noise with σ 0.35 and clamps again, so
  every unlucky week counts and no lucky week can make up for it. The best
  semester out of 400 was 3.99, and the ceiling average is about 3.86.
- **You can't fail.** No semester fell under 2.0, even at the 10% study floor.
- **Choices are too small.** Dilemma grade effects (`fx.gpa`) are mostly
  ±0.1–0.3 for 2–3 weeks, and a 12-week average absorbs them.

### 4B.1 Retune the weekly grade (study time is half of it)
- Clamp the *expected* grade at **4.3**, not 4.0, and lower the noise to
  σ 0.25. Then clamp the weekly grade to [0, 4]. A runner who studies hard and
  makes no bad trades can average 3.95–4.0.
- Steepen the effort curve so low study really hurts. Example:
  `g = 0.2 + 1.7·ability + 2.6·effort − 0.2·(difficulty − 2)` with
  `effort = 1 − exp(−share / 26)`. Tune it to these bands (Undecided major,
  Academics 62, no choice effects):

  | Study share | Target term GPA |
  |---|---|
  | 10% | 1.8–2.1 (fails about half the time) |
  | 20% | 2.5–2.8 |
  | 35% (Balanced) | 3.1–3.4 |
  | 50% | 3.5–3.7 |
  | 70% | 3.8–4.0 |

  Scholar (Academics 76) should be about +0.3 over each band, capped at 4.0. A
  hard major (difficulty 5) should be about −0.5.
- Keep the slow Academics-rating drift with study time as it is.
- `budgetEffects` and the time-budget UI already show projected GPA. They
  must use the new formula so the projection stays honest.

### 4B.2 Exam weeks: the big choice (study vs. a real reward)
- **Exam weeks:** midterms in week 6 (the existing `MIDTERM_WEEK`) and finals in
  week 11 for the fall, and weeks 17 and 20 for the spring. They apply in the
  HS senior fall too, since senior-fall grades feed DIII academic aid and the
  2.3 freshman qualifier.
- **The exam counts for 25% of the semester.** Store `A.term.exam = [grade, …]`
  and blend it in: `termGpa = 0.75 · weekly average + 0.25 · exam average`.
  The exam grade is the week's expected grade plus the choice's exam effect.
- In each exam week, a **choice pop-up** opens through the existing dilemma
  system (`js/data/athletedilemmas.js`, `athletelife.js` picker), in a new
  `exam` pool. It always has three answers:
  1. **Take the reward.** The exam drops 0.8–1.5, a semester hit of about 0.2–0.4.
  2. **A middle option** with part of the reward. The exam drops 0.3–0.6.
  3. **Study.** The exam gets +0.2–0.4. Sometimes you pay a small cost
     (a teammate is let down, or you miss a fun night).
- **Rewards** cover all four kinds you picked. Each is about as strong as a
  shop item worth $500–$2,000, so the trade is tempting:
  - **Training and racing:** a team altitude weekend, an extra workout block or
    a race on exam weekend (development mod for 2–4 weeks, or a race-day edge).
  - **Money:** an extra shift, a paid camp or an NIL appearance ($300–$1,200;
    the NIL one only for `nilEligible` runners).
  - **Morale and fame:** a road trip, a formal or a viral moment (morale,
    team bonds, followers).
  - **Coach and team standing:** hosting a recruit, a team trip, helping the
    coach (coach relationship, standing on the team).
- Write about 16 exam scenarios (4 per reward kind) with the existing dilemma
  fields (`fx`, `hint`, pros and cons). Weight the pick toward the runner's
  situation: money ones when `billOwed > 0` (Phase 5), and training ones in
  championship-season exam weeks.
- **One per exam week**, never stacked with another dilemma in the same week.
  If the week advances unanswered, the existing "let it ride" rule takes the
  middle option.
- The pop-up shows a **projected semester GPA for each answer** ("Study: about
  3.2 · Reward: about 2.8") and warns when an answer could drop you under 2.0 or
  hurt academic aid.

### 4B.3 Other grade effects
- Keep the random dilemmas' `fx.gpa` effects, but make them count. Double the
  small ones, so ±0.1–0.3 becomes ±0.2–0.6 over the same number of weeks.
- Fatigue above 70 (−0.25) and burnout (−0.2) stay as they are.
- The forced part-time job (Phase 5) costs study time through the time budget,
  as planned.

### 4B.4 Probation, then ineligibility
- **First semester under 2.0 → academic probation.** You can still race. A
  pop-up explains it, and the coach relationship takes a small hit. A required
  **study plan** keeps your academics share at **35% or more** until the next
  semester's grades post. The time-budget UI locks the floor and says why.
- **Under 2.0 again while on probation → ineligible** under today's rules
  (`setIneligible`): a failed fall costs the postseason, and a failed spring
  costs next fall until midterms. Probation stays on.
- **Probation clears** after one semester at 2.3 or better.
- **Midterm warning:** the week-6 report already warns under 2.2. Add the same
  for spring midterms, and mention probation in it.
- The HS senior-year rules (the 2.3 freshman qualifier) don't change. There is
  no probation in high school.

### 4B.5 Academic shop items: money buys grades
Failing has to be a real risk, so spending on academic help is a real choice
next to bills, spikes and physio. Today the 🧑‍🏫 private tutor ($600, +0.3 a
week for 8 weeks) helps, but the 💻 laptop ($1,300, +2 Academics) is worth
about +0.05 GPA, which is almost nothing. Retune the existing items and add two
new ones in `AC.SHOP` (`js/data/athletedilemmas.js` ≈ line 1040). Item `mods`
already feed `gradeMod` through `activeMods(gs, 'gpa')`.

| Item | Price | Effect (new) | Its job |
|---|---|---|---|
| 🧑‍🏫 Private tutor (existing) | $600 | +0.35 weekly grade for 8 weeks, plus +0.2 on any exam in that window | Rescue a semester that's sliding |
| 💻 New laptop (existing) | $1,300 | Counts as **+5% study time** for the year without taking it from running or social, plus +2 Academics once | Cheaper grades all year |
| 📝 Exam prep course (new) | $400 | +0.6 on your **next exam** only (used up at the next exam week) | Take the exam-week reward and still pass |
| 🎓 Academic coach (new) | $1,500 | For one semester: +1 Academics every 3 weeks, and on probation the study floor is 25% instead of 35% | Long-term fix for a weak student |

- Shop rules stay the same: buy with wallet money and the existing
  `duration` handling. The laptop's study-time bonus is a new `study` mod that
  `academicsWeek` adds to `share` before computing effort.
- When the projected GPA is under 2.3, or you're on probation, the time-budget
  panel and exam pop-up show one line pointing to the academic items ("A
  tutor ($600) would put you at about 2.4.").

**Balance targets** (Undecided major, Academics 62):
- **No items, 20% study, the reward taken at every exam:** at least 35% of
  semesters fall under 2.0.
- **The same runner with a tutor every semester and the prep course before
  finals:** under 10% of semesters fall under 2.0.
- **Balanced (35%), the reward taken at every exam, no items:** a 2.6–2.9
  semester, so passing but with academic aid at risk.
- **Scholar (Academics 76), 50% study, tutor, study answer at exams:** a 4.0
  in at least 25% of semesters.
- **A walk-on paying bills** can afford a tutor about once a year from job and
  summer money, but not every item. That's the trade-off.
- **No money, still passable:** items make school easier, but they're never
  the only way to pass. A runner who buys nothing, studies at Balanced (35%) or
  more and picks "study" at every exam stays at 2.0 or above in at least 97% of
  semesters (Academics 62, Undecided major). Being broke is harder because
  that runner pays in running and social time instead of money, not because
  passing is out of reach.
- **Probation without money:** the 35% study floor alone must be enough to
  clear probation (2.3+) in at least 80% of semesters for that same runner.

### 4B.6 Tests (add to the new test file)
- The 4B.1 bands hold over at least 300 semesters per row, and a 4.0 happens
  in at least 5% of semesters at 70% study for a Scholar.
- At 10% study with Academics 62, at least 30% of semesters fall under 2.0.
- Exam weeks open exactly one exam pop-up, and "take the reward" lowers the
  semester GPA by about 0.2–0.4 compared with "study" for the same runner and
  seed.
- First fail → probation (still eligible, study floor locked). Second fail →
  ineligible. A 2.3 semester clears probation.
- The 4B.5 balance targets hold over at least 300 semesters each: failing is
  common without academic items, rare with them, and a 4.0 is possible for a
  strong student.
- **No-money path:** a runner with $0 who studies at 35%+ and picks "study"
  at every exam stays at 2.0 or above in at least 97% of semesters, and clears
  probation at the 35% floor in at least 80%.
- The exam prep course is used up at the next exam. The laptop's study bonus
  shows in the projected GPA.
- Save round-trip keeps probation, exam grades, the term state and active
  academic items.

### As built
- **Weekly grade** (`AthleteWeek.expectedGrade`, constants in
  `AC.ACADEMICS`): `0.3 + 1.7·ability + 3.1·(1 − e^(−study/30)) −
  0.17·(difficulty − 2)`, plus tendencies, fatigue, `gpa` mods and burnout,
  capped at 4.3 before noise. Each semester draws an offset N(0, 0.15) and
  each week adds N(0, 0.2). **Change from the plan:** each week is graded as
  a transcript letter (`AC.gradePoints`: ≥3.85 is a 4.0, ≥3.5 a 3.7 …), which
  is what makes a 4.0 reachable without making every strong student perfect.
  A laptop is a `study` mod (+5 points of study time) read by
  `AthleteLife.studyMod`.
- **Exams:** `EXAM_WEEKS {6, 11, 17, 20}`, 25% of the semester
  (`termGpa`). `AC.EXAM_DILEMMAS` holds 16 scenarios (4 each: training,
  money, morale, coach). Every one has reward / middle / study answers with
  `fx.exam` ranges `[-2.4,-1.6]`, `[-0.9,-0.5]`, `[0.2,0.4]`. **Change from
  the plan:** the reward drop is bigger than the 0.8–1.5 first sketched, so
  taking it on both exams costs about 0.6 on the semester against studying
  (one exam about 0.3); the smaller drop barely registered. The pop-up is
  presented during the week before the exam (it takes priority over meetings,
  stories and dilemmas) and answered in exam week; `AthleteLife.resolve`
  records it with `AthleteWeek.recordExam`. An unanswered exam settles to the
  middle answer at the start of `AthleteWeek.processWeek`, so the midterm
  report and the fall posting include it. Money scenarios weigh double under
  $500; training ones weigh double around the championships; the NIL one
  needs NIL eligibility.
- **Pop-up projections:** `pendingView` adds `projected` (the semester GPA if
  this exam goes that way: weeks so far, the rest at the expected grade) and
  `warn` (probation, ineligibility on probation, the HS 2.3 qualifier, not
  clearing probation, a DIII academic-aid risk) to each choice, and
  `exam.hint` naming a tutor or exam prep when grades are shaky.
- **Dilemma grade effects:** `fx.gpa` values up to ±0.3 count double
  (`DILEMMA_GPA_MULT`).
- **Probation:** `AthleteWeek.judgeTerm` handles each posted college
  semester. The first under 2.0 sets `academics.probation` (news, inbox, a −4
  coach relationship hit), and the study plan holds the academics share at
  35% (25% with an academic coach) in `setShare`/`setBudget`/each week. A
  second fail while on probation makes the runner ineligible with the
  existing rules; a 2.3 clears it. The time budget card locks presets under
  the floor; the Academics card shows probation, exam grades and the next
  exam; spring now has a midterm report (Week 17) too.
- **Shop:** tutor $600 (+0.35 a week for 8 weeks, +0.2 on exams), laptop
  $1,300 (+5 study, +2 Academics), exam prep $400 (+0.6 on the next exam, used
  up; duration `untilUsed`), academic coach $1,500 (rest of the semester; +1
  Academics every third week; the 25% floor). The budget card hints at a
  tutor or an academic coach when the semester projects under 2.3 or you're
  on probation.
- **Measured (300 semesters a row, Academics 62 unless noted):** 10% study
  1.96 (59% fail); 35% 3.20; 70% 3.84; a Scholar (76) at 70% runs a 4.0 in
  56% of semesters; 20% + reward answers 49% fail, 0.7% with a tutor and exam
  prep; a broke runner at 35% who studies never fails (3.29); reward vs study
  at 35% is 0.6 apart.

---

## Phase 5: Scholarships that cost or save real money

The college economy is small. The wallet starts at $400, shop items
(`js/data/athletedilemmas.js` ≈ line 1040) cost $350–$9,000, and a runner who
isn't famous earns almost nothing. Contract NIL and brand money only go to
elite or famous runners (`nilEligible`, `athletelife.js` ≈ line 881), so the
only other income is the occasional choice event worth $80–$1,800. Everything
below is sized to that economy.

### 5.1 The semester bill
- `D.semesterBill(school)`: deterministic from a hash of the school id plus its
  academics and prestige, in **$1,500–$4,000**. Higher academics and prestige
  cost more. Being deterministic means nothing new has to be saved.
- `contract.aidPct`: the scholarship pct, or the DIII academic `aidPct`, or 0
  for a walk-on. Derive it from `contract.scholarship` when it's missing.
  `setScholarship` keeps it in step.
- **When:** the fall bill posts in college week 1 and the spring bill at
  `CALENDAR.OFFSEASON_START` (week 16). The calendar is 21 weeks, and the
  spring semester grades post at the rollover (`athleteweek.js` header).
  Charge in college years only (`inCollege(gs)`), starting with the freshman
  fall.
- **Paying:** `owed = round(bill × (1 − aidPct/100), $10)`. Take it from the
  wallet with `addMoney(gs, -x, 'School bill')`. If the wallet can't cover it,
  take what's there (the wallet never goes below $0) and put the rest in
  `ac.billOwed`. That starts the forced job (5.2).
- **Telling the player:** a notice the week before ("Spring bill due next week:
  about $1,040 after your 60% scholarship"), and a pop-up when it posts that
  shows the bill, what aid covered and what you paid or owe. A full ride
  gets a one-line note ("Your scholarship covers the whole bill.").
- **Life screen (`js/ui/screens/athlife.js`):** a "School bill" tile showing the
  next bill after aid and its week, and the amount owed if any. Bills appear in
  the money breakdown as their own line.

### 5.2 Part-time job: forced and optional
One job system, `ac.job = { on, forced, since, pay }`.
- **Pay:** $150–$250 a week, set once per school (town cost of living), and
  deposited as 'Campus job'.
- **Cost:** the job takes **20% of the weekly time budget** (Academics /
  Running / Social in `athleteweek.js`), taken from the three shares in
  proportion. So it lowers GPA (less study), development (less running) and
  morale (less social) through the systems that already exist. It also adds
  +1 fatigue a week. Show a "💼 Work 20%" segment in the time budget UI when
  the job is on. Find how the shares are read; the cleanest hook is to scale
  the three shares by 0.8 wherever their effects are computed.
- **Forced:** it turns on automatically when `billOwed > 0`, and its pay goes to
  `billOwed` first. It can't be turned off until the bill is paid. It turns off
  by itself the week the bill is paid, with a short note ("Bill paid. You're
  off the schedule."). A pop-up explains it the first time.
- **Optional:** a "💼 Campus job" toggle on the Life screen, available any
  college week. Pay goes to the wallet. During conference, regional and
  national weeks, the toggle warns that the job costs training time.
- **Balance targets** (checked in tests; tune pay and the share to hit them),
  for a mid-cost school (about $2,600 a semester) with no NIL and the summer
  plan set to train full-time:
  - Full ride: never works.
  - 60% scholarship: forced to work about 2–5 weeks a semester. A summer job
    covers most of a year.
  - Walk-on: forced to work about 8–12 weeks a semester, or about half that
    with a summer job.
  - A runner with an NIL contract at their level almost never needs the job.

### 5.3 Summer plan (offseason)
In the offseason (weeks 16–21, before summer training), the Life screen offers
a **Summer plan** choice that applies to the coming summer development:
| Plan | Pay | Effect |
|---|---|---|
| 🏃 Train full-time (default) | $0 | normal summer development |
| 🧰 Summer job | about $2,000–$2,800 | summer development × 0.85 |
| 👟 Coach youth running camps | about $1,200–$1,800 | summer development × 0.94, Leadership +1, small fame bump |
- Pay arrives in instalments over the summer weeks, so it can clear
  `billOwed` from the spring bill.
- Apply the effect through `summerMod` (`athletelife.js` ≈ line 141). The
  summer job and the 🏔️ altitude camp shop item can't both be picked (both take
  the summer); camps and altitude can.

### 5.4 Aid after signing (build on what exists)
- Keep the current raises in `athletecoach.js`: the preseason `'aid'` promise,
  the ask-for-a-raise interaction (+20) and NCAA All-America rewards. They now
  save real money on the next bill. Say so in their result lines ("Your bill
  drops to $780 a semester.").
- Add a **yearly offseason aid review** that uses `setScholarship`, based on
  coach relationship and buy-in plus the season's results: team scorer,
  All-Conference, All-Region or All-American, GPA and discipline from
  dilemmas.
  - **Raise** 10–30 points for a strong season with good buy-in, up to the
    division cap. **Hold** otherwise. **Cut** (DII only, rare) −10 to −20 for a
    poor season and poor buy-in.
  - **Put on scholarship:** a walk-on who became a top-7 scorer goes to 20–50%.
    Clear `isWalkOn` and celebrate it in a pop-up ("Coach calls you in after
    practice…").
  - **DIII academic aid** follows your yearly GPA: 3.5 or better adds 10
    points (up to 60%), 2.5–3.49 holds, and below 2.5 drops 10 points. Under
    2.0 you're already academically ineligible to race (existing rule).
  - **GPA in the athletic review (DI/DII):** a GPA under 2.5 blocks a raise
    that year, and 3.5 or better adds a small tilt toward one.
- Keep `contract.aidHistory = [{ year, from, to, why }]` and show it on the
  Life screen.

### 5.5 Transfer portal
`athleteportal.js` offers use the shared `scholarshipFor` and `offerTier`, and
show the bill after aid at the new school. The portal list shows the same Offer
pill. Respect `targetDivisions` there too, with the same "open more divisions"
control. After a transfer, bills use the new school's `semesterBill`. Any
`billOwed` carries over.

### As built
- **Module:** `js/engine/athletemoney.js` (`AthleteMoney`), state in
  `athleteCareer.money = { billOwed, job: { on, forced, since, weeks }, summer,
  bills, explained, reviewed }`. Constants in `AC.MONEY`.
- **Bill:** `data.semesterBill(school)` hashes the school id with academics
  (50%) and prestige (30%) into $1,500–4,000; `data.jobPay(school)` is
  $200–280 a week. Aid comes from `contract.scholarship` itself
  (`AthleteMoney.aidOf`: full 100, a %, a DIII roster spot's `aidPct`, a
  walk-on 0), so there's no separate `contract.aidPct` to keep in step. The
  fall bill posts in Week 1 and the spring bill in Week 16 (college only),
  from `AthleteLife.processWeek`; a heads-up goes to the news the week before.
  Bill, job and aid pop-ups reuse the coach-notice pop-up
  (`AthleteCoach.notice`).
- **Job:** `AthleteWeek.work(gs, budget)` scales all three shares by 0.8
  wherever their effects are computed (grades, development, morale, summer
  running, the budget card), so the job costs study, running and social time
  through the existing systems. Burnout still reads the shares you chose.
  **Change from the plan:** pay is $200–280 (not $150–250), because a
  21-week year leaves only 6 weeks after the spring bill; at the lower pay a
  walk-on with no summer job fell further behind every year.
- **Summer plan:** picked in the offseason; the effect applies through
  `Life.summerMod` at the rollover, and **the pay arrives in one go at the
  rollover** (not in instalments: the summer has no weeks of its own), before
  the fall bill, paying anything owed first. Camps add +1 Leadership and a
  little fame. A summer job and the altitude camp block each other.
- **Aid review** (`AthleteMoney.aidReview`, at the rollover after summer
  pay): DIII aid ±10 on the year's GPA (3.5+ / under 2.5, cap 60); DI/DII:
  a walk-on who scored for the team (top 5 on the team at conference,
  regionals or nationals) goes to 20–50% and loses `isWalkOn`; a strong
  season (scorer, All-Conference/Region/American, GPA 3.5+ tilt) with buy-in
  55+ and relationship 45+ raises 10–30 up to the cap; a GPA under 2.5 blocks
  a raise; DII can cut 10–20 after a quiet season with buy-in under 40.
  `contract.aidHistory` logs every change, including the coach's existing
  raises (`setScholarship` notes them and their inbox message names the new
  bill) and transfers.
- **Fix found on the way:** `setScholarship` used to overwrite a DIII roster
  spot with a walk-on (wiping its academic aid) whenever an athletic raise or
  cut fired; DIII now ignores athletic-scholarship calls.
- **Portal:** offer cards show the bill after aid at that school; the aid
  history and anything owed follow a transfer. Strict `targetDivisions` in the
  portal was left out: the portal's division chips already filter offers.
- **Measured** (a $2,600 school, a neutral player, the second college year):
  see the `forced-job weeks` line `tests/test-athlete-money.js` prints. A
  full ride never works; a 60% scholarship works a few weeks; a walk-on works
  most of the year; a summer job cuts both.

### Not doing
No weekly scholarship stipend, no student debt, no account holds, no family
support, and the wallet never goes negative.

---

## Save compatibility
- `spec.targetDivisions` missing means all three, via `AC.targetDivisions`.
- `st.plan.target` (old) is converted to `byDiv` the first time
  `contactsThisWeek` runs.
- Old offers with no `offerHistory`, `aidPct` or `aidKind` work through
  `offerTier` without errors. Old DIII offers read as "Roster spot".
- `contract.aidPct` missing is derived from `contract.scholarship`. `billOwed`
  and `job` missing mean nothing owed and no job. Bills start with the first
  semester after the update, with no back-charging for past semesters.
- Run `tests/test-save-compaction.js` and `tests/test-save-pacing.js`. New
  default-valued fields should be left out of saves the same way existing ones
  are.

## Tests

### New: `tests/test-athlete-recruit-divisions.js`
Use the Playwright plus `page.evaluate` pattern from
`tests/test-athlete-phase2.js`, and `pinRandom` for repeatability.
1. **Acceptance bands** from Phase 2, at least 8 seeds per profile, run in the
   engine. Print a compact table of the numbers in the log.
2. **Targeting is strict:** with DII + DIII only, no DI school ever appears in
   `st.schools`, even after forcing a CPU staff offer through `rec.interests`.
3. **Division prompt:** DI-only 1★ in a remote state. The prompt fires at
   week 14 and blocks the week. Each of the three answers does what it says, and
   Signing Day always has an offer.
4. **Mid-fall changes:** adding DIII at week 8 brings DIII contacts within 2
   weeks. Removing DII declines its offers after confirming, and can't remove a
   committed division.
5. **`offerTier`:** every key appears across the seeds, labels match the
   pattern (`/^(Full scholarship|\d0% scholarship|Preferred walk-on|Roster spot( · \d0% academic aid)?|Offer likely|No offer|Offer pulled)$/`),
   and sorting by rank gives full > pct > pwo/roster > likely > none > pulled.
6. **DIII aid:** a Scholar runner averages more academic aid than an Underdog at
   the same DIII schools. DIII never has `type: 'scholarship'` or NIL.
7. **Ask for more:** it can raise, hold or annoy, works once per school, and is
   refused when committed. Leverage raises the success rate measurably over
   200 trials.
8. **UI, through the real wizard:** division cards toggle, the last one can't
   be turned off, the 2★ DI-only warning shows, and Review lists the divisions.
   The Recruitment screen has **one** board (no `👀 Interested Programs`
   heading), every row has an Offer cell, the filter chips change the row count,
   sorting by Offer works, Compare opens with two rows ticked, and there are no
   console errors at 1280 px and 390 px.
9. **Phase 5:**
   - Bills post in weeks 1 and 16 as `semesterBill × (1 − aid)`. A full ride
     pays $0. DIII academic aid reduces the bill.
   - A wallet that is short leaves `billOwed`, the forced job turns on and
     can't be turned off, its pay clears the bill, and it turns itself off. The
     wallet never goes below $0.
   - With the job on, GPA, development and morale come out measurably lower
     than an identical runner without it, over 6 weeks.
   - The Phase 5.2 balance targets hold over at least 6 seeds per aid level.
   - The summer job and camps pay and lower summer development by their
     factors. The summer job and altitude camp can't both be picked.
   - The offseason review puts a strong walk-on on scholarship, and the next
     bill drops.
   - The save round-trip keeps `billOwed`, `job`, the summer plan, aid history
     and target divisions.
10. **Old save:** load a save made before this work (strip the new fields from
    a fresh save) and play one week with no errors.

### Update existing tests
- **`tests/test-athlete-phase2.js` was already failing before this work**
  (checked December 2026, on the code before the Phase 0 fix and after it). It
  fails in the "advance through NXN" pop-up loop (≈ lines 244–266): a pop-up
  the loop doesn't close blocks `#btn-advance-week`, or the NXN result is never
  seen. A likely cause is one of the newer pop-ups, such as the Week 17
  review or a high-school dilemma. Fix the loop with `settlePopups` from
  `tests/helpers.js` when Phase 3 rewrites this test's board checks.
- `tests/test-athlete-phase2.js`: it asserts that DIII offers have
  `type === 'roster'`. Keep that, and allow the new `aidPct` and `aidKind`. Any
  assertion about the old two-table UI (`Offers` heading or `contactsCard`) moves
  to the new board.
- `grep -rn "Interested Programs\|ac-offers\|offersCard\|contactsCard" tests js`
  and update anything that matches.
- Add the new file to `tests/README.md`. `scripts/run-tests.js` picks up
  `tests/test-*.js` by itself.

### Verify by hand (run skill or Playwright screenshots)
- Create an Underdog with all three divisions, sim to week 10, and screenshot
  the Recruitment screen at desktop and phone width. The board should show a
  mix of divisions and offer pills.
- Create a DIII-only Scholar and screenshot the board with its academic aid
  labels.

## Files to touch (expected)

| File | Change |
|---|---|
| `js/ui/screens/athteam.js` (+ row renderers missing IDs) | Phase 0: name highlight respects athlete IDs |
| `js/data/athletecareer.js` | `targetDivisions` helper, `DIVISION_PITCH`, per-division `STAR_PRESTIGE_BY_DIV`, `CONTACT_TARGET_BY_DIV`, aid tunables |
| `js/engine/athletecareer.js` | `defaultSpec`, `validate`, `applyTemplate` keeps divisions, academic standing at creation |
| `js/ui/athletewizard.js` | division cards, hint, Review line |
| `js/engine/athleterecruiting.js` | realism, per-division budget, geo, timing, odds, `scholarshipFor`, `offerTier`, `programs`, history, ask/match, division prompt, filters in `syncFromEngine` and the fallback |
| `js/ui/screens/athrecruit.js` | `programsCard`, filters, divisions control, compare modal, ask flow, pitch offer block, stat tiles |
| `js/ui/screens/athlete.js` | recruitment summary card |
| `js/engine/athleteportal.js` | shared `scholarshipFor` / `offerTier`, division respect |
| `js/engine/athletelife.js`, `js/ui/screens/athlife.js` | semester bill, forced and optional job, summer plan, Life tiles and toggles |
| `js/engine/athleteweek.js` (+ its time-budget UI) | the job's 20% Work share and fatigue |
| `js/data/constants.js` or `js/data/athletecareer.js` | `D.semesterBill`, job and summer-plan tunables |
| `js/engine/athletecoach.js` or the offseason hook | yearly aid review |
| `js/engine/athleteweek.js`, `js/data/athletecareer.js` (`ACADEMICS`) | 4B: grade formula, exam weeks, probation and the study floor |
| `js/data/athletedilemmas.js`, `js/engine/athletelife.js` | 4B: `exam` dilemma pool, about 16 scenarios, doubled `fx.gpa` effects, retuned and new academic shop items |
| `js/engine/athletemilestones.js` | optional accomplishments ("Walk-on to scholarship", "Never missed a bill") |
| `css/main.css` | offer pill tones, division toggle state, compare modal, phone card tweaks |
| `tests/test-athlete-recruit-divisions.js`, `tests/README.md`, `tests/test-athlete-phase2.js` | tests |
| `README.md` | new version entry at the top (follow the "Version 16.7" style) |

## Order of work
0. Phase 0 (same-name highlight bug) → its test.
1. Phase 1 (data, wizard, strict filtering) → tests 2, 3, 4 and 8 (wizard part).
2. Phase 2 (rebalance) → test 1. Tune the tables until the bands hold, then
   re-run `test-athlete-phase2`, `test-athlete-soak` and `test-athlete-phase7`.
3. Phase 3 (the board and `offerTier`) → tests 5 and 8 (board part), plus
   screenshots.
4. Phase 4 (ask, match, compare, news) → tests 6 and 7.
4B. Phase 4B (GPA retune, exam choices, probation, academic shop items) → the 4B.6 tests.
5. Phase 5 (bill, jobs, summer plan, aid review, portal) → tests 9 and 10.
6. README entry, then `npm test`, and report any failures with their output.
