# Athlete Career recruiting: divisions, one recruiting board, and offers that matter

Status: **Not started.** This is the implementation prompt for the next Athlete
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
> 4. **Offers you can work.** Add an "Ask for more" negotiation, side-by-side
>    offer comparison, offer history, and filters and sorting on the board.
> 5. **Scholarships that matter after signing.** The aid you sign for decides
>    your out-of-pocket cost in college. It is reviewed every offseason, so a
>    walk-on can earn a scholarship.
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
| Changing it mid-fall | You can **add** a division at any time from the Recruitment screen; new programs start calling the next week, with a one-week catch-up burst. You can **remove** a division only if you aren't committed there. Its live offers are declined after a confirm. |
| DI-only runner with no offers | At the fallback week the game does not quietly add DII/DIII schools. It sends a one-time prompt: "No Division I offers yet. Open your recruitment to DII and DIII?" There are three choices: **Open DII + DIII**, **DI walk-on only**, and **Keep waiting**. *DI walk-on only* brings in preferred walk-on offers from DI programs whose rosters you'd crack. The rule that "nobody reaches Signing Day without a place to run" still holds: if the player keeps waiting, Signing Day offers at least one DI preferred walk-on spot. |
| DIII money | DIII still gives no athletic aid (`scholarshipModel: 'none'`). DIII offers become *Roster spot* plus an optional **academic aid** percentage, driven by the runner's academics and the school's academics and want. The label reads *Roster spot · 40% academic aid*. |
| DII money | DII stays partial. Rarely, a top DII program gives a full scholarship to a runner it projects as its #1 or #2. |
| Offer labels | One helper (`offerTier`) produces every offer label in the game: the board, Top 5, pitch, signing pop-up, My Runner card, portal and news. |
| After signing | Scholarship % sets your yearly out-of-pocket cost. That cost builds **student debt**, which is tracked and does not come out of weekly cash. Cash starts at $400, and charging tuition from it would break the money game. Aid is reviewed each offseason. |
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
  `academics ≥ 75` and `runner academic standing ≥ B` can send an early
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
  - Find the runner's academic standing first. Look in `js/models/models.js`
    and `js/engine/athletelife.js` for an HS GPA or academic rating. If there is
    none, derive a 0–100 value from the `academic` tendency, the major's
    difficulty and the Scholar template's priorities, store it on the recruit at
    creation, and note this in the code.
  - `label`: "Roster spot · 40% academic aid", or "Roster spot" when aid is 0.
- **DI** unchanged, except that the `nilFor` eligibility rules stay as they are.
- Move the duplicate `scholarshipFor` in `js/engine/athleteportal.js:44` onto a
  shared `AthleteRecruiting.scholarshipFor` (or a shared helper in
  `js/data/athletecareer.js`) so portal offers follow the same rules.

### 2.7 Visits
`canVisit`: a DII/DIII school with a pre-read, or one with `want ≥ 45`
(down from 50) in a targeted division, may invite you on a visit.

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
  | **Offer** | colored pill from `tier.tone` with `tier.label`. DI with NIL adds a second line, "$12,500 NIL / yr". `tier.change` adds "↑ from 60% (Wk 9)" in green or "↓" in red. A pulled offer shows the struck-through old label and "Pulled Wk 9: reason". | `tier.rank` |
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
per school, with these rows: Offer, NIL, est. yearly out-of-pocket (Phase 5),
Depth chart and role, Training/Race philosophy, Team rank, Distance, Visit
grade, Your fit, and the fit breakdown (`fitFor().parts` per priority, with
hidden values shown as "?" until a visit). Highlight the best value in each
row.

### 4.4 News and inbox
- Add first-time moments: "🎓 First offer!", "🏅 First full scholarship
  offer", "📚 First DIII offer with academic aid", "📈 Offer raised" and
  "🚫 Offer pulled". Use the existing `Events().emit` → inbox path, and
  don't flood: each type fires once per fall except raises and pulls.
- National news stays limited to 4★+ or prestige ≥ 80, as now.

### 4.5 Help
Add a collapsible "How divisions differ" note under the board, built from
`AC.DIVISION_PITCH`, with one line each on scholarships, NIL, walk-ons and
academic aid.

---

## Phase 5: Scholarships that matter after signing

### 5.1 Cost and student debt
- Add a yearly cost of attendance per school, `D.costOfAttendance(school)`.
  Make it deterministic from the school id hash, academics and division, in the
  range $18k–$64k. DIII and high-academic schools sit higher. Cache it on the
  school.
- `contract` gains `aidPct`, which is the scholarship pct, or DIII `aidPct`, or 0
  for walk-ons, and `coa`.
- Each college semester (two charges a year at existing calendar beats; find
  where `athletelife.js` handles the term or week), add
  `coa/2 × (1 − aidPct/100) × (1 − familyShare)` to `gs.athleteCareer.debt`.
  `familyShare` is 0.35 by default; the hometown and a future background option
  could vary it. **Do not take it out of cash.**
- Life screen (`js/ui/screens/athlife.js`): add a "Student debt" tile and a
  per-year line in the money breakdown.
- Graduation (`athletegrad.js`): show the final debt. If the player becomes a
  coach, it reduces starting savings, or adds a one-time "loan payments" note.
  Add a "Debt-free degree" accomplishment.

### 5.2 Yearly aid review (offseason)
- At each college offseason, the head coach reviews your aid. This is
  `athletecoach.js`'s relationship and buy-in plus the season's results: team
  scorer, All-Conference, All-Region or All-American, GPA standing, and
  discipline from dilemmas.
- Outcomes:
  - **Raise**, for a strong season with good buy-in: 10–30 points, up to full.
  - **Hold.**
  - **Cut**, DII only, rare, for a poor season and poor buy-in: −10 to −20.
  - **Put on scholarship**: walk-on to 20–50% when they became a top-7
    scorer. Clear `isWalkOn` and celebrate it in a pop-up ("Coach calls you in
    after practice…").
- DIII: academic aid holds if GPA standing ≥ C, and is cut by 10 below that.
- Store `contract.aidHistory = [{ year, from, to, why }]` and show it on the
  Life screen.

### 5.3 Transfer portal
`athleteportal.js` offers use the shared `scholarshipFor` and `offerTier`. The
portal list shows the same Offer pill. Respect `targetDivisions` there too, so
the player can only hear from divisions they're open to, with the same
"open more divisions" control.

---

## Save compatibility
- `spec.targetDivisions` missing means all three, via `AC.targetDivisions`.
- `st.plan.target` (old) is converted to `byDiv` the first time
  `contactsThisWeek` runs.
- Old offers with no `offerHistory`, `aidPct` or `aidKind` work through
  `offerTier` without errors. Old DIII offers read as "Roster spot".
- `contract.aidPct` missing is derived from `contract.scholarship`. `debt`
  missing is 0. Debt only builds from the first semester after the update, with
  no back-charging.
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
9. **Phase 5:** debt builds by semester as cost × (1−aid), the offseason review
   raises a strong walk-on to a scholarship, and the save round-trip keeps
   debt, aid history and target divisions.
10. **Old save:** load a save made before this work (strip the new fields from
    a fresh save) and play one week with no errors.

### Update existing tests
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
| `js/engine/athletelife.js`, `js/ui/screens/athlife.js` | debt, semester charges, Life tiles |
| `js/engine/athletecoach.js` or the offseason hook | yearly aid review |
| `js/engine/athletegrad.js`, `js/engine/athletemilestones.js` | final debt, accomplishments |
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
5. Phase 5 (debt, aid review, portal) → tests 9 and 10.
6. README entry, then `npm test`, and report any failures with their output.
