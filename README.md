# Cross Country Dynasty

A browser-based college cross country coaching dynasty game. Coach a program in **NCAA Division I, II, or III** over decades: recruit, train, race, and build the greatest dynasty in NCAA history.

Built entirely in vanilla HTML/CSS/JavaScript — no build step, no backend.

## How to Play

Open `index.html` in any modern browser. That's it.

(If your browser restricts `file://` pages, serve the folder with any static server, e.g. `python3 -m http.server` and open http://localhost:8000.)

On an iPhone: serve the folder over HTTPS, open it in Safari, and **Add to
Home Screen** — it installs as a full-screen, offline-capable app. See
[`docs/APP-STORE.md`](docs/APP-STORE.md) for the full path to the App Store.

## Version 16.16 — Realistic Progression

How much athletes improve, and when, now follows how real distance runners
develop. Before, almost all of a runner's improvement came as a freshman,
seniors barely moved, and almost nobody had a bad year. Measured over four
simulated seasons of the whole world (1 overall ≈ 5 s over 8K):

| Year on campus | Before | Now |
|---|---|---|
| Freshman | +7.4 | +3.3 |
| Sophomore | +4.4 | +4.3 |
| Junior | +3.0 | +4.0 |
| Senior | +1.1 | +2.6 |
| Fifth year | — | +1.7 |

Four years add up to a little less than before (about +14 instead of +16),
and a fifth year makes up the difference. About one season in eight is now flat or worse (one in three for
fifth-years, who are closing in on their ceiling), instead of almost none.

### What drives improvement
- **Training age, not age.** Every runner has a Training Age: years of
  serious training, built from healthy miles and seeded from their
  high-school mileage. Nothing is lost to age any more (the old age and class
  penalties are gone).
- **Each rating has its own pace.** VO₂max comes quickly and levels off after
  two or three serious years; threshold and economy improve slowly but keep
  climbing; stamina follows the miles a runner carries; speed is mostly
  natural. Young runners gain through VO₂max, upperclassmen through
  threshold, economy and stamina, so seniors keep improving.
- **The freshman year is a transition year** (new mileage, new distance, new
  life), and so is a transfer's first year or a first year under a new coach.
- **Raw talent comes from untrained capacity.** A gifted runner off low
  high-school mileage surges (about +9-12 in their first year); the same
  talent with years of training behind them doesn't.
- **Training response (hidden).** Runners respond differently to the same
  training: Volume Responders (often late bloomers, still maturing early),
  Intensity Responders (quick early gains that level off), Balanced, Slow and
  the rare Exceptional Responder. Careers come out of that response meeting
  the training they get, rather than a scripted curve. You learn each of your
  runners' response after about 8 weeks of coaching them; other programs'
  runners show Unknown.
- **Year quality.** Each summer rolls how well the coming year goes, shifted by
  last year's continuity: weeks healthy (the biggest factor), sudden mileage
  jumps, weeks spent overtrained, morale and grades, plus luck, and loosely
  linked to the year before.

### When it shows up
- **Less in the meet season, more in the summer and spring.** Most of a meet
  season's training now shows up as race form (fitness, sharpness, the
  taper) rather than new ratings, and training lands in the ratings over the
  next few weeks instead of the same week. The meet season now produces about
  a fifth of a year's rating gains (it was about a third).

### Regression: setbacks you can see, prevent and recover from
- **Setbacks are banked, not erased.** Injuries, overtraining, underfueling,
  a summer of coasting and burnout move ratings into a deficit that comes
  back much faster than it was built, but only once the cause is fixed.
  Non-injury setbacks take at most about 3 overall in a year. Permanent loss
  stays rare (repeated major injuries).
- **Overtraining:** three straight weeks deep in fatigue stop the building and
  start costing a point a week until the load comes down.
- **Underfueling (low energy availability):** high mileage near a runner's
  limit and fatigue that won't clear can tip a runner into a spell of weeks
  where they barely develop, slowly lose fitness and are far more prone to
  bone injuries. It is more common in women, a strong training center
  (including nutrition) cuts the risk, and cutting their mileage ends it
  sooner.
- **Coasting over the summer:** a runner with low work ethic or low morale can
  report out of shape; it comes back over the first weeks of the season.
- **The Offseason Report says why.** Every decline names its cause, and big
  gains name what drove them.
- **The transfer portal** reacts less to an explained stall (an injury, a
  first year somewhere new, a setback still being won back) than to a runner
  standing still for no reason.

## Version 16.15 — Race Inside the Week & the Freshman Ramp

Two training realism fixes: the meet is now part of the training week, and
freshmen arrive on high-school mileage instead of being treated as if they
were already used to college volume.

### The race is part of the week
- **The meet takes Saturday.** In a week a runner races, the race replaces
  whatever the plan has on Saturday and counts as one of the week's hard
  sessions. Runners who aren't entered do the plan's Saturday session, so
  Saturday is now "what the rest of the squad does".
- **The textbook race week** is one workout early in the week, the race, and
  the long run on Sunday. It develops as much as a balanced training week.
  Two workouts plus the race and the long run is now a heavy week, and three
  is an aggressive block. A Championship Simulation in a race week counts as
  a second race effort, with the same extra fatigue and injury risk as two
  simulations.
- **The run-in.** Hard work in the two days before a race leaves the legs
  heavy on race day. A session on Friday costs its full amount, one on
  Thursday about a third. That's up to about 2% of race time for a
  Championship Simulation the day before (roughly 30 s over 8K), 1.4% for
  intervals or hills, 1.2% for a long run, 1% for a tempo and 0.6% for speed
  work. Easy running and rest cost nothing, a runner on Reduced load pays
  about half, and a resting runner pays nothing. The news tells you when it
  cost your squad at a meet.
- **The long run the day after a race** is the normal college weekend, so it
  doesn't count as two hard days in a row. A long run the day *before* a race
  still does.
- **Tapers and the peak work as before.** A taper this week still peaks the
  squad for next week's race. The race doesn't count as the taper's quality
  session, so a cut week with only the race in it is still a recovery week
  and saves your peak.
- **Phases count the race.** In the Specific and Peak phases the race counts
  as race-specific work, and in the Championship phase it doesn't use up the
  week's one session.
- **The planner** shows 🏁 Race on Saturday in race weeks, with a "Not
  racing:" pick for everyone else. It also shows how many runners are
  entered, previews the racers' week with the race in it, and says whether
  Thursday and Friday are fresh or how much time they will cost.
- **Ideal plans and CPU staffs plan around the meet.** Reset Ideal Training
  in a race week gives intervals on Tuesday, easy days to the race, a tempo on
  Saturday for non-racers, and the long run on Sunday. The Championship and
  taper weeks move their tempo from Friday to Tuesday. Competent CPU staffs
  use the same race week, and poor staffs who overtrain into big meets now
  pay for it on race day.

### Freshmen arrive on high-school mileage
- New freshmen carry the weekly mileage they ran in high school as their
  recent load: about 30-45 mpw for a typical boy (55-70 for the best and
  hungriest) and about 25-38 for a typical girl (up to about 55). Ability,
  work ethic, durability and the High-Mileage tendency raise it. JUCO
  transfers and international recruits arrive on more.
- Moving a freshman straight onto the varsity's miles is now a load spike,
  with the injury risk that goes with one, for their first few weeks.
  **Ideal Mileage** builds them up gradually, and so do competent CPU
  staffs. Poor staffs don't, and their freshmen get hurt more.
- Older saves keep their current runners as they are. The change applies
  to each new freshman class.

## Version 16.14 — Phone Performance Pass 2: Long Dynasties

Long dynasties no longer get slower to save as the years pile up, and the
screen no longer freezes while saving, loading or simming.

- **Sim To shows its progress.** ⏩ Sim pauses after every week, so the
  screen keeps drawing: a card shows where the sim is going, a progress bar,
  the current week, and **Stop**, which ends the sim cleanly at the end of
  the week. A whole season used to freeze the screen until it was done.
- **Saves are written in pieces.** The save used to be built as one copy of
  the whole world and one huge string before it was compressed. Now each
  piece (a batch of 500 athletes, the schools, a season's meets…) is
  compacted, compressed and dropped before the next, with a pause every few
  milliseconds. Loading reads it back piece by piece too. If the week
  advances while a save is being written, that save is thrown away and the
  new week is written instead, so a save never mixes two weeks.
- **History is stored on its own.** Each part of the history (alumni,
  coach registry, records, awards…) has its own record and is rewritten
  only when it changed. During a season most autosaves rewrite 4 of its 26
  parts, so an autosave writes about 11 MB whether the dynasty is in year 5
  or year 200 (it used to grow to 24 MB). The main save and its history land
  together, and a history part that doesn't match falls back to the yearly
  backup.
- **Shorter race logs for other teams.** Runners outside your team keep
  their last 4 races on their player card (your team and your Athlete Career
  runner keep 8). That cuts about 5 MB from every save and changes no
  results. Older saves are trimmed when they load.
- Older saves (one-piece compressed or plain) still load. Export and import
  are unchanged.

Measured on one dynasty saved at seasons 0 to 200 (Chromium on a cloud
machine; "4× slower CPU" stands in for an older iPhone). Use the
before/after, not the absolute numbers:

| | Season 10 | Season 100 | Season 200 |
|---|---|---|---|
| Longest freeze while autosaving | 1.0 → 0.1 s | 1.8 → 0.2 s | 3.1 → 0.4 s |
| … with a 4× slower CPU | 4.7 → 0.3 s | 9.2 → 0.8 s | 13.6 → 1.4 s |
| Data written per autosave | 11.9 → 10.4 MB | 17.9 → 11.0 MB | 24.1 → 11.2 MB |
| Extra memory while saving | 300 → 123 MB | 443 → 68 MB | 580 → 128 MB |
| Longest freeze while loading | 1.4 → 0.2 s | 2.0 → 0.2 s | 2.4 → 0.5 s |
| Longest freeze in a 4-week sim | 2.2 → 1.2 s | 2.4 → 1.2 s | 2.5 → 1.3 s |

Loading takes about as long as before in total (at season 200, 3.3 s → 3.6 s),
but the screen keeps drawing through it.

The smallest amount of script memory a dynasty needs to load, play a week and
save (below it the page runs out of memory, which is how a phone closes the
app) is about half what it was: **264 → 144 MB** at season 0, **456 → 200 MB**
at season 25, **648 → 304 MB** at season 100 and **about 920 → 440 MB** at
season 200. It now grows about 1.4 MB a season (it was about 2.5).

## Version 16.13 — Achievements & a Speed Pass

### Achievements (sidebar → Program → 🏆 Achievements)
A trophy case for the whole dynasty, with a **Coach Mode** tab (22) and an
**Athlete Mode** tab (15). The page opens on the mode you're playing. Each
tile says what it takes, then shows either the season it was earned or a
progress bar (37 / 100 All-Americans, 2 / 3 divisions…). An unlock lands in
the news and the Inbox, with a toast. Achievements are saved with the
dynasty. A runner who becomes a coach keeps their athlete achievements and
starts on the coaching ones, and an older save catches up on load from its
history, quietly.

**Coach Mode**
- 🥉 Small School, Big Banner · 🥈 Division II Crown · 🥇 Top of the
  Mountain: a team national title in Division III, II and I
- 👑 Triple Crown: team titles in all three divisions in one career
- 👫 Clean Sweep: the men's and women's titles in the same season
- 7️⃣ Magnificent Seven: all seven of a team's nationals runners make All-America
- ⭐ Once in a Generation: sign a generational talent
- 🔁 Three-Peat: three straight titles with the same team
- 🐺 Pack Attack: win nationals with 50 points or fewer
- 🏅 Double Gold: the team title and the individual champion in the same race
- ✌️ One-Two Punch: your runners finish first and second at nationals
- 🎖 Podium Sweep: your runners finish first, second and third
- 🗓 Fifteen Straight: take your men's or women's team to nationals 15
  seasons in a row (changing jobs keeps the streak alive)
- 👠 Cinderella: win nationals with a team outside its preseason top 25
- 💯 Perfect Season: one team wins every meet it runs, nationals included
- 🧗 The Long Climb: start at a Division III school, win a Division I title
- 🔥 Redemption Arc: get fired, then win a national title
- 🧠 Coach of the Decade: national Coach of the Year three times
- 🇺🇸 All-America Factory: 100 career All-Americans
- ✍️ Signing Day Kings: your division's #1 recruiting class
- 💎 Diamond in the Rough: coach a one-star recruit to All-America
- 🏛 Dynasty: 10 team national titles

**Athlete Mode**
- 🌎 Everywhere Man: All-American in Division I, II and III in one career
- 🏆 State Champion · 👟 Best in the Nation (Prep): win your state title, win NXN
- 🥇 NCAA Champion · 🔁 Back-to-Back: the individual title, then two in a row
- 4️⃣ Four-Time All-American
- 🧵 Wire to Wire: win NXN, then the NCAA title
- 🤝 Banner Raiser: score for an NCAA team champion
- 🏅 Double Gold: the individual and team titles in the same race
- 🚶 Nobody Recruited Me: start as a one-star recruit and become an All-American
- 🎓 Scholar-Athlete: Academic All-American with a 3.70 college GPA
- ⚡ Fastest Ever: a national record in a college race
- 📱 Household Name: 500,000 followers
- 🐕 Two Stars, One Crown: a two-star (or lower) recruit wins the NCAA title
- 🔄 Full Circle: graduate, become a coach, win a team national title

### Retire into an Athlete Career
Retiring no longer has to mean a new coach. In the offseason, **My Program →
🏁 Retire** offers two paths:
- **🧢 New coach**: the succession you know, with any program open.
- **🏃 Start over as a runner**: create a high-school senior in the athlete
  creator. Your coach finishes the year (My Program shows the coming
  retirement, with *Keep Coaching* to call it off). When the new season
  begins, the coaching career goes into the record books, your old program
  hires a new head coach, and your runner's senior fall starts in the same
  world, with every program, rival and record still there. Use ⏩ Sim → Next
  Season to get there right away.
Coaching achievements stay earned; the runner's athlete achievements count
only what that runner does.

Measured on a cloud machine in Chromium, so use the before/after, not the
absolute numbers.
- **Release bundle.** `npm run build:www` now joins the game's 106 scripts
  into one `js/app.js` with comments and extra whitespace removed (3.4 MB →
  2.4 MB). Nothing is renamed or rewritten, so it runs exactly like the
  separate files. The service worker precaches the bundle, versioned by its
  contents. Cold start with the CPU slowed 4× (phone-like): **838 → 527 ms**.
  `npm run build:www -- --no-bundle` copies the separate files as before.
- **World screen** opens in **47 ms instead of 127 ms**: its tables draw the
  first 100 rows with a *Show more* button (search and sort still cover every
  program).
- **Transfer portal.** CPU programs read each coach's identity once per
  week instead of once per transfer, and sort only the schools that clear
  the interest bar: **13% less portal time**, with identical results (the
  same 45-week dynasty ends in an identical save).
- Tried and dropped: packing race logs in the save. It cut the raw save by
  7% but made the autosave slower, and gzip already removes most of that.

## Version 16.12 — League Editor & Real School Colors

### League Editor (Settings → League)
- Rename the league itself ("NCAA"), the three divisions, any conference,
  and the awards (Runner, Freshman and Coach of the Year, All-American,
  All-Conference). Change any team's name, mascot and two colors.
- Colors come from a shades grid (12 color families in 7 shades, plus
  greys), spectrum sliders (color, strength, light/dark) or a hex code.
  Recently used colors are one tap away.
- Every change saves on the device at once and shows in the open dynasty
  right away. Renamed teams keep their titles: past champion lists follow
  the new name, while old news keeps the name used at the time.
- **Saved leagues.** Keep several named sets of names and colors ("My
  League", "Fantasy League"…). One is the default for every dynasty; any
  dynasty can follow a different one, or "No league here" for the real
  names. Duplicate, rename, delete, and export a league as a file (or
  text) to back it up or share it; import one from a file or pasted text.

### New Dynasty: pick a league
- Custom League is gone from the home screen. A League box now sits above
  the school list (and on the athlete Review step): pick a saved league,
  Standard, or a **league link** that only this dynasty uses. A link can
  add teams and rosters, rename conferences and set the league name; where
  it and your saved league disagree, the link wins. An exported league file
  works as a link.

### Real school colors
- 623 programs that wore a color pair borrowed from a 24-color palette now
  wear their real colors (Washburn is blue and white, Emporia State black
  and gold, Pittsburg State crimson and gold…). Lehigh, North Central (IL),
  Wartburg, UW-La Crosse, Carleton, California, Montana State and Colorado
  Mines were corrected too. Existing dynasties update on load, except for
  colors you or a league chose.

## Version 16.11 — Athlete Career: Scandals, Rumors & Romance

### The recovery shots (your coach can be fired)
- A rare college storyline, once per career at most: your coach's new
  "performance consultant" gives the team unlabeled "recovery injections."
  Take the shot, refuse, ask what's in it, or tip off compliance. Ask too
  many questions and your coach pulls you into a closed-door meeting, where
  you can promise silence, walk out or secretly record it.
- A teammate fails a drug test and the NCAA investigates. What you tell
  investigators sets the odds: tell everything (or testify after your tip)
  and the coach is fired nine times in ten; protect them and it's six in
  ten. If you took the shot, you face a test of your own first.
- The verdict lands after nationals. A fired coach is dismissed for real: a
  free agent with a damaged name, never rehired there. The school hires a
  new coach at once, and you choose to stay or enter the portal.
- Your ending depends on your path: you lead the team's fresh start, you
  answer to a new coach who read your defense of the old one, you rebuild
  after a firing, you're frozen out by a coach who survived your testimony,
  or a coach you protected owes you.

### EPO: much faster, until it catches up with you
- A cycle now makes your races about 4.5% faster with 20% more development
  for nine weeks, and no test comes for at least five weeks. A positive
  first sample still lets you race until the B sample confirms it; then
  comes the two-season ban. Fight it with a lawyer for a long shot.

### The rumor
- About one career in ten, once you're well known, an anonymous account
  posts a fake positive drug test and claims your school buried it. You're
  **ineligible until it's sorted out**, unless you hire a lawyer, who
  clears you at once.
- Post your test history, fire back (it can blow up into a second, worse
  post), or wait for the review. When it's over, find out who did it: a
  jealous teammate or a rival school's fan. Confront them, report them,
  expose them, forgive them, sue, or turn it into an NIL campaign.
- Sitting out over the rumor is the one ineligibility that costs you
  nothing else: your coach doesn't hold it against you and your
  development isn't touched. You only miss races.

### Sketchy choices (you usually get caught)
- **The focus pill:** someone else's prescription stimulant for exams, and
  maybe one before a race. Random tests come for you more often than not.
- **The illegal prototype:** a rival brand's shoes with an illegal stack.
  Race in them for a PR and a check, then face a protest, your team's
  sponsor, or a second offer to go again.
- **Faking it:** fake a hamstring strain to skip a pointless invitational.
  The trainer and a party video usually catch up with you.

### Romance, fleshed out
- After making it official: your partner comes to a meet, gets jealous of a
  training partner (a fight can start a rough patch), and invites you home
  to meet the family. Keeping it casual has its own branch.
- **Getting serious** (year two, if it lasted): move in together, be there
  when your partner's family is in crisis (or face "running or me"), fly
  them to your championship, then decide the future: propose, try long
  distance, follow them, or end it.
- **Transferring ends it.** Leave for a new school while you're together
  and your partner breaks it off: morale drops at once, and the breakup
  pop-up follows the next week.

### New things to buy with NIL money
- Cold-plunge tub, altitude tent, GPS running watch, a dog, a supplement
  pack (lasts eight weeks, then buy it again) and designer clothes.

### Recruiting: rankings and coaches
- Every program on your recruiting board shows its national rank within its
  own division ("#38 in D2"), not just the top 25. A program without a poll
  ranking yet reads "Unranked." The compare view and the school pitch use
  the same wording.
- The board's Philosophy column is now **Coach**: the head coach's name sits
  above their philosophies, and clicking it opens that coach's profile. The
  coach's name in a school's pitch opens it too. Nothing new in the menu.

## Version 16.10 — Athlete Career: Title Goals & the Champion's Interview

### Aim for a title
- Two new **season goals** for a team leader at the preseason meeting:
  **Win the national title** (NCAA individual champion) and **Win the
  conference title**.
- The national title is the biggest goal there is: hit it and the Week 17
  review pays the most of any goal (coach relationship +12, morale +6, and
  twice the scholarship or NIL raise of an All-American goal). Miss it and
  it costs the least trust of any goal: it was a long shot.
- The conference title pays like All-American: a big reward, a little more
  scholarship or NIL money.

### The champion's interview
- Win the individual NCAA title and a reporter meets you at the finish, live
  on TV, right after the title pop-up. Thank your team, call your shot, tell
  your story, or keep it short: every answer builds your fame, the bold
  ones the most.

### Fixes
- **Pop-ups open the week they happen.** Closing one opens the next one
  waiting: hurt the week you won a race, the injury pop-up shows and then
  the win, instead of the win waiting a week. An injury behind a coach's
  note, or a decision behind an injury, opens right away too.
- **The transfer portal has room to breathe** on the Coach screen: a clear
  gap before the rest of the screen, more padding, and "Withdraw and stay"
  in its own footer under the offers. The **Enter the transfer portal**
  card gets the same room: more padding, the button in its own row, and a
  wider gap before the rest of the screen.

## Version 16.9 — Athlete Career: Recruiting Drama

### Commit by Friday (every recruit)
- In about **a third of careers**, and at most once, two programs on your
  **Top 5** that have offered you call on the same night in weeks 6-12:
  commit by Friday or the offer is gone.
- **Commit** to either one, **ask both for more time** (a strong
  relationship or a good visit helps), or **call their bluff** (also what
  happens if you don't answer).
- Each program decides on its own whether it was bluffing: the more it wants
  you, the likelier it's a bluff, and a generational talent almost always
  calls it right. A program that meant it **pulls its offer for good**, and
  its **coach holds a grudge**: the board marks it, that coach's program
  won't take you in the transfer portal, and if they ever end up coaching you
  your relationship starts in a hole.

### Generational talents
- **An envelope from a booster:** $25,000 in cash from a program recruiting
  you. Take it (that program goes all in), slide it back, or report it.
  Taken money can come back in college: an **NCAA probe** if you signed
  there, or the jilted booster talking if you didn't. Tell the truth, deny
  it, or hire a lawyer: suspensions, and the cash repaid.
- **The documentary:** a streaming crew films your senior season, a
  three-part storyline (sign on, cameras everywhere, the premiere).
- **The biggest podcast in running:** bring the heat, keep it humble, or
  pass.
- **Commitment day, live:** a national TV show the day you commit, a hat
  fake-out that burns a finalist (and earns a grudge), or a quiet post with
  your family.
- **"Overrated":** after a loss, a national analyst and a rival senior pile
  on. Fire back, train angry, or say nothing.
- Each lands in some careers but not all, a few weeks apart.

### Fixes
- Buying something or spending an upgrade no longer makes the page jerk:
  a redraw of the screen you're on skips the slide-in animation, and the
  card you clicked stays exactly where it was on screen.

## Version 16.8 — Athlete Career: Pick Your Divisions, One Recruiting Board & Grades That Matter

### Recruiting at every level
- **Choose your divisions** in character creation (DI, DII, DIII, any mix),
  and add or drop one mid-fall from the Recruitment screen. Only those
  divisions recruit you.
- **DII and DIII recruit for real:** prestige is measured within each
  division, every division has its own contact budget, regional programs
  favor nearby runners, DII offers partial scholarships and DIII offers a
  roster spot with academic aid that depends on your grades.
- **One board, Programs Recruiting You:** every interested school in one
  sortable table with an **Offer** column (full, 60%, roster spot + aid,
  preferred walk-on, no offer yet, pulled) and filters.
- **Work your offers:** 💬 *Ask for more* (leverage from a comparable offer,
  a good visit and a Top 5 spot help; push too hard and they may pull it),
  rival programs matching a new offer, and ⚖️ *Compare* for two or three
  schools side by side.

### Grades that matter
- Study time is about half of your grade. Each week is graded like a
  transcript, so a strong student who studies can run a **4.0**, and a runner
  who barely studies can **fail**.
- **Exam weeks** (midterms and finals each semester, 25% of the grade) ask
  one choice: take a real reward (an altitude weekend, extra shifts, a road
  trip, hosting a recruit) or study. Each answer shows the semester GPA it
  leads to.
- **Probation before ineligibility:** your first college semester under 2.0
  puts you on probation with a study plan (35% of your week on academics);
  a second one benches you; a 2.3 clears it.
- **Academic items** in Life & NIL: a tutor, a laptop, an exam prep course
  and an academic coach. They rescue a sliding semester, but a broke runner
  who studies still passes.

### Scholarships are real money
- Every school charges a **semester bill** ($1,500–4,000; more at strong
  academic schools). Your scholarship, or a DIII spot's academic aid, covers
  its share: a full ride pays it all, a walk-on pays it all themselves.
- Can't pay? You go on a **campus job** ($200–280 a week) until the bill is
  paid. It takes 20% of your week (less study, running and social time). You
  can also take the job by choice for extra money.
- **Summer plan** in the offseason: train full-time, work a summer job, or
  coach youth camps. Work pays, but costs some summer development.
- **Yearly aid review:** a strong season earns a raise, a walk-on who scores
  goes on scholarship, and DIII academic aid follows your GPA. The School &
  Work card on Life & NIL tracks your bills, the job and your aid history.

### Fixes
- A dynasty no longer fails to open with "Load failed … school.name": a
  coaching save with a missing school or coach is repaired on load, and a
  screen that can't be drawn shows what broke instead of blocking the game.

## Version 16.7 — Athlete Career: The Senior Season, Fame & Recruiting Battles

### Your high-school senior season is playable
- A full senior fall before college: local meets, invitationals, a marquee
  invitational, league, regionals and the state meet, then Nike Cross
  Regionals and Nike Cross Nationals. Fields are drawn from the real
  recruiting class (fillers round out each team). Every race uses the same
  Race Center as college: watch it live or sim it.
- **NXN is earned**, not handed out: qualify through your state meet and
  Nike Cross Regionals. Schedule (with the road to NXN), Roster and Recruit
  Rankings (national, state and regional ranks, filters by state, stars and
  source, plus **Find me**) work like the coach screens, with your runner
  highlighted everywhere. NXN runs on Portland's slow December course, often
  muddy, so sub-14 (boys) and sub-16 (girls) times are rare there.
- **The state champion is whoever wins the state meet.** The title,
  accolade and profile badge move from the class generator's pick to the
  race winner.
- High-school development uses the same whole-step progression as college
  training. Your choices still help or hurt, but they are capped to the
  range CPU runners have, so the player's runner gets no hidden edge.

### Fame and social media
- Followers grow from results: big meets, records, state titles, NXN,
  All-American finishes and NCAA titles. Bad races, injuries and quiet
  stretches slow growth. Generational talents and 5★ recruits start louder,
  but 3★ and 4★ runners can become famous by winning.
- **NIL deals are for elite athletes**: generational, 5★, or anyone whose
  fame has earned it (the Life & NIL screen says where you stand).

### Recruiting battles
- Schools react when you announce a Top 5 and when you commit. Each
  school's reaction depends on its prestige, roster need, relationship and
  resources. Some raise their offer, some pull out, and some keep pursuing
  after you commit. A pop-up shows every reaction, and each offer row
  carries a tag.

### Decisions with clear trade-offs
- Every choice shows short (+) and (−) labels, with no hidden numbers.
  🎲 marks a risky outcome. Dominant options were rebalanced, and your
  personality, coach relationship and reputation shape how outcomes land.

### Accomplishments, menus and coaching
- Pop-ups for every milestone (state title, NXN, All-American, national
  title, records), one at a time, after the race broadcast ends.
- An athlete card in the sidebar, Race Center in the athlete menu, your
  latest race on My Runner, and your profile shows your accolades. The same
  player card that every runner has is one tap away.
- The transfer portal option disappears when the window closes, and the
  portal is closed in Week 1 unless you are cut. The coach's Portal table
  was widened.
- **A former runner gets their own coaching story.** "The Road to
  Legendary" intro is only for dynasties that start as a coach. A runner
  turned coach gets an intro built from their real career: where they ran
  and what they won.

## Version 16.6 — Athlete Career, Phase 7: From Runner to Coach

This completes Athlete Career. A runner now plays all five college seasons,
graduates, and carries the same dynasty on as an assistant coach.

### Athlete Career at a glance

Start a new game with **New Athlete Career** and create a high school
senior. Then:

1. **Senior fall:** you get recruited (Top 5, official visits, Nike Cross
   Nationals, Signing Day in Week 19).
2. **Five college seasons:**
   - Split each week's time between training, school, social life and rest.
   - Follow (or don't follow) the coach's plan, and pick a race strategy.
   - Make the choices in Life & NIL.
   - Work on your relationship with your coach.
   - Spend or save dynasty points.
   - Use the transfer portal when you need to.
3. **Graduation:** take an assistant coaching job and keep playing as a
   coach, in the same world.

### Graduation

- **Offers:** after nationals in your final season (the week after,
  Week 16), programs offer you a job as an **assistant coach** (recruiting
  coordinator). They reach the Inbox and a new **Graduation** screen.
  - **Your alma mater always offers.** If you transferred, every school
    you ran for does.
  - **The rest depend on your alma mater's prestige, not your times.**
    They come from programs in any division, from a little above your best
    alma mater's prestige down to about 20 points below it.
  - Each offer shows the head coach (and their ratings and training
    philosophy), the program tier and the recruiting budget.
- **The Graduation screen** sums up your running career and lists the
  offers. You also pick your **coaching identity**: an archetype (Recruiter,
  Developer, Tactician or Players Coach), a training philosophy and a race
  philosophy.
- **Deadline:** you must choose before the year rolls over; the last week
  waits on it. You can change your choice until then.

### Becoming a coach

At the rollover your runner graduates into the record books, and you
become that program's assistant coach:

- **Ratings start at the standard levels for a new assistant coach:** 50s
  across the board, 64 in your archetype's rating, at least 58 in
  recruiting, and reputation 12.
- **Saved points carry over:** every unspent athlete dynasty point becomes
  one coach dynasty point (1 for 1). Spent points don't.
- **You stay you:** your name, look and hometown carry over, and your last
  school becomes your alma mater.
- **A fresh start in the same world:** the previous assistant moves on. A
  new coaching career, Week 1 checklist and recruiting board begin.
- **A short intro** explains the assistant's job.

### Your running career lives on

- **The alumni ledger** always keeps your runner, whatever the honors.
- **History → My Career** opens with a **Running Career** section: schools,
  years, peak overall, races, wins, honors and points carried. It opens the
  runner's profile.
- **Your coach card** shows a "Former runner" line with your schools, years
  and major honors. The line stays when you eventually retire and a
  successor takes over.

### Tutorial

A new Athlete Career offers a short, skippable walkthrough:

- My Runner and your weekly time
- Recruitment
- Life & NIL
- Your coach and the portal
- Dynasty Points
- Where the career leads

## Version 16.5 — Athlete Career, Phase 6: Dynasty Points and the Transfer Portal

Your runner now earns dynasty points for what they accomplish, and can enter
the transfer portal on their own.

### Athlete dynasty points

- **Earn them** for what you accomplish. Each pays once:
  - **Honors:** individual national champion (+10), national runner-up
    (+6), NXN champion (+6), All-American, National Freshman of the Year
    and a team national title (+4 each), conference and regional titles,
    Conference Runner of the Year, Academic All-American and NXN
    All-American (+3 each), All-Conference, Conference Freshman of the
    Year, a course record (+2 each), and a high school state title (+2).
  - **Racing:** a regular-season win (+2) or podium (+1), and racing the
    conference championship in the Top 7 (+1).
  - **Off the course:** the Dean's List (a 3.5+ term, +1) and a season goal
    met with your coach (+2).
  - **Growth:** a breakthrough season (+5 overall in a season, +1) and
    reaching 60, 70, 80 and 90 overall (+1, +1, +2, +3).
- **Spend them** on the new **Dynasty Points** screen (in the menu) to raise
  a rating by one:
  - **Physical:** VO2 Max, Lactate Threshold, Running Economy, Stamina,
    Speed, Durability (Injury Resistance) and Strength (Hill Adaptation).
  - **Mental:** Composure (Mental Toughness), Race IQ, Consistency,
    Confidence, Work Ethic and Leadership.
  - The price climbs with the rating: 1 point below 60, then 2, 3, 4 and 6,
    up to 8 at 90 and above.
  - **Your potential is the ceiling.** A physical rating can go 8 points
    past it and a mental rating 12, and points can't lift your overall above
    it.
- **Or save them.** Every point you haven't spent becomes one coach dynasty
  point when you start coaching. The screen shows that value, along with
  how to earn points and a ledger. New points reach the Inbox, and My Runner
  shows your balance.

### The transfer portal, on your own

- **When:** after nationals (Weeks 16–19), once per offseason. The summer
  window before the season (Weeks 2–3) is only for a runner the coach cut
  ("not in their plans" at the end-of-season meeting). Not in your first summer at a
  school, not while academically ineligible, and not without eligibility
  left to use somewhere else.
- **Where:** the Coach screen. Programs from **every division** make
  offers, filterable by division, one card per program: your projected
  spot, the aid, NIL, the head coach, and how well the program fits what you
  said you wanted in recruiting.
- **How many:** it depends on how good you are, measured against every
  Division I runner. The top tenth hears from **30 to 40 programs** (about
  half Division I, a quarter each from II and III), most of them right away
  and the rest a week later. A strong runner (top third or so) hears from 10
  to 24; everyone else from the usual handful. This is your runner only: the
  portal everywhere else in the game is unchanged.
- **The cost:** your coach finds out (−12 relationship) and so do your
  teammates (team bond −6). Withdraw, or let the window close, and you go
  back. Your scholarship may be cut while you were gone, more likely if
  your relationship is weak.
- **A last-ditch offer.** Enter on good terms with the coach and the team
  (relationship and team bond both strong) and the coach may call to keep
  you: a scholarship raise, an NIL deal if your aid is maxed, or a bigger
  role. The chance grows with the relationship, the bond, your standing and
  your spot on the team, and is zero on poor terms. A pop-up lets you take
  it (out of the portal, with your relationship back, team bond +4 and no
  penalty for coming back) or keep shopping. Closed without an answer, it
  comes back the next week while you're still in the portal.
- **Your old coach stays out of it.** A meeting the coach called goes
  unanswered once you enter; their reviews and other pop-ups stop while
  you're in the portal; and when you transfer, storylines tied to the old
  school (its coach, a teammate rivalry, a booster, a teammate's injury,
  another school's calls) end.
- **Moving:**
  - A commit after nationals moves you at the start of next season.
  - A summer commit moves you right away.
  - Every trip is recorded in your portal history.

## Version 16.4 — Athlete Career, Phase 5: Your Coach

Your college coach is now a relationship you manage. How much they trust you
decides where you sit on the season board, how well the plan fits you, and
whether your scholarship grows. A coaching change can send you into the
transfer portal.

### The relationship

- **One score, 10–99**, shown on the new **Coach** screen (in the menu) and
  on My Runner. It drifts each week toward a target set by:
  - **Buy-in.** Following the plan and the race plan raises it.
  - **Your training choices.** Doing your own thing more than about a third
    of the time costs trust.
  - **Grades.** Strong grades help; low grades, and above all academic
    ineligibility, hurt.
  - **Conduct.** A suspension hurts badly.
  - **Talks and meetings**, which add standing that fades over a few weeks.
  - Your racing, health, morale and the coach's own style, as for every
    runner.
- **What trust does:**
  - **Season board (Top 7).** A strong relationship adds up to about four
    points; your case for the Top 7 adds five for the season. Below 28
    you're **in the doghouse**, and the coach buries you on the board.
  - **Development.** Up to 6% better with a coach who believes in you, and
    up to 6% worse in the doghouse.
  - **Talk odds** and **scholarship money** at the end of the season.

### 23 coach interactions

- **12 talks you start** on the Coach screen, one a week. Each has a
  cooldown and shows your odds of it going your way. Odds rise with your
  relationship and with a coach who is good with people.
  - Ask for feedback.
  - Make your case for the Top 7.
  - Ask for a down week. The coach can excuse it, so it doesn't count
    against your buy-in.
  - Ask for more scholarship money. This is offseason only, once a year.
  - Make your case for an NIL deal (Division I only, once a year). Only
    high-caliber runners can ask: All-Americans, national or conference
    champions and the team's top two. Your spot on the team, your best
    finish this season, your name, your relationship and the program's NIL
    money set the odds, which top out at 75%; a case that lands raises your
    NIL contract (up to a fifth of the program's NIL money).
  - **A big day at nationals pays on its own.** All-American, top 10 or a
    national title raises your scholarship (+10, +20 or +40 points); with
    your aid maxed it brings an NIL deal instead, and a national champion
    gets both. A pop-up from the coach tells you.
  - Pitch your own training ideas. With the coach's blessing, doing your
    own thing costs nothing for four weeks and works a little better.
  - Ask for study flexibility.
  - Push back on a coaching decision. High risk, high reward.
  - Talk about your confidence.
  - Ask to rest through an invitational. Championships always count.
  - Talk this week's race through (race weeks only): a good talk makes that
    week's race a little faster.
  - Say thank you.
- **11 meetings the coach calls**, which arrive as decisions like Phase 4's:
  - **Preseason goal-setting.** The goals on offer fit where you stand:
    a team leader picks from All-American, Lead the team (#1 on the season
    board), Win a race, Race at nationals or Grades first; a Top 7
    contender from Make the Top 7, All-Conference (top 14), All-Region (top
    25), Develop or Grades first; a runner working up from Make the Top 7,
    Develop, Stay healthy or Grades first.
  - **The Week 17 season review** opens as a pop-up. A goal met earns
    coach trust (more for a harder goal), standing, morale and confidence;
    the hardest goals also earn more scholarship money (or NIL money if
    your aid is maxed). A goal missed costs trust (more for an easy one),
    buy-in and morale. A coach you're leaving in the portal skips it.
  - **Midseason review.**
  - **After a bad race**, and **after a great one.**
  - **Mentor a freshman.**
  - **A grades check-in.**
  - **A conduct meeting** after a suspension.
  - **The championship call:** you're in the Top 7, or you're not.
  - **The end-of-season meeting.** Commit to next year, ask for more money,
    or say you're thinking about transferring. In the doghouse with two or
    more years left, the coach tells you you're not in their plans: fight
    for your spot and lose your scholarship, or enter the portal.
  - **Race-week talks** before the regional and national championships, if
    you're on the line: run the coach's race plan (faster the more you've
    bought in), ask for one thing to focus on, or tell them your own plan.
  - **Job rumors** about your coach.
  The end-of-season meeting can't be skipped by a conduct or grades meeting
  the same week: it waits a week instead. In your last season it's a
  farewell.
- **Coach personalities.** Every head coach is a Players' coach (trust
  builds faster and slips slower, keeps their word), a Taskmaster (slow to
  trust, quick to lose it), a Tactician (race-week talks are worth the
  most) or a Program builder (can find NIL money, but promises slip). The
  Coach screen shows yours.
- **Promises.** At the preseason meeting the coach may promise you a
  championship spot, more scholarship money or an NIL push. A Top 7
  promise comes due at the championship call (a coach who keeps their word
  makes your case on the season board if you're close); money promises
  come due at the end-of-season meeting if you hit your goal. A kept
  promise builds trust; a broken one costs it and your morale. A coach who
  leaves takes their promises with them.
- **Goals and scholarship.** Meet your season goal with a strong
  relationship and the end-of-season meeting can raise your aid, up to what
  your division allows. DIII gives no athletic aid.

### Coaching changes and the transfer portal

- If your coach is **fired or leaves**, the week holds until you choose:
  - **Stay.** The new staff starts from a first impression and gives credit
    for loyalty.
  - **Enter the transfer portal.** Programs from **every division** that
    have room for you make offers over the next week or two. Each offer
    shows your projected spot on their roster, the aid, NIL where the
    division allows it, and the head coach.
- **Commit to an offer:**
  - After nationals, you transfer at the start of next season.
  - After a change at the year rollover, you transfer right away, and a
    walk-on fills your old spot.
- **Withdraw**, or let the window close, and you stay.
- With no eligibility left, a coaching change is news only.
- A transfer starts you fresh: a new coach relationship and new teammates.
  It is recorded as a stop in your career and in the transfer ledger.
- Coaching changes, portal offers, commits, transfers and scholarship changes
  all reach the Inbox.

## Version 16.3 — Athlete Career, Phase 4: Life Off the Course

Your runner now has a life outside practice: decisions every couple of
weeks, a real bank account, fame and followers, and storylines that play out
over weeks.

### Decisions

- **88 situations.** 64 one-off dilemmas (parties before meets, exam weeks,
  spring break, sponsored posts, a sketchy supplement, captain elections,
  car trouble, a drunk teammate's ride home, and more) and **24 multi-week
  storylines**. Some only appear once you're famous enough to get the
  offer.
- **High school has its own.** 20 one-offs and 5 storylines are for high
  school only, and the rest are for college only: none crosses over. A
  high-school storyline still open when you leave for college ends there,
  and an unanswered high-school decision settles on its default. High
  school brings ways to earn money (a summer lifeguard or camp job, mowing
  lawns, babysitting, running-store shifts, a pizza-place job, a local
  scholarship, graduation money) along with the SAT on a meet weekend, a
  recruiting video, an unofficial visit, prize money that can risk your
  NCAA eligibility, the recruiting circus, club vs. school, becoming a
  local legend and a best friend's commitment pact. A high-school
  suspension sits you out of meets too.
- **You start with $400** in the bank as a high-school senior.
- **Choices with consequences.** Five situations play out differently from
  career to career: an EPO offer (much faster races for eight weeks, with a
  real chance of a positive test, a two-season ban and a lost scholarship,
  or of a retest catching you a year later, or of never getting caught), a
  sports-betting app, a cortisone shot before the championships, a
  ghostwritten term paper, and a drunk teammate offering a ride home. The
  same choice can end in a different place each time.
- **Timed to your career.** Your last season brings senior night, a last
  championship run and a "what comes next" choice (grad school, racing
  after college, or a break). Summers bring a summer job versus summer
  miles choice. Training-for-next-year situations never come in your last
  season, and your coach's end-of-season meeting in it is a farewell.
- **Your team.** The Roster screen's **Your Team** card shows:
  - **Team chemistry** and what it's worth on race day for every
    teammate. Your team bond (social time, team choices) feeds it.
  - **A training partner** you pick from your teammates. A stronger partner
    pulls your development up (up to +6%) and adds a little fatigue, and
    your bond with them grows each week. You can switch every four weeks.
  - **Named bonds** with every teammate, from Tension to Best friend.
    Decisions about a named teammate move that bond.
  - **Captaincy.** Win the captain vote and you're the team's captain for
    the year: your Leadership becomes the captain edge the team carries on
    race day, and four captain decisions can come your way (curfew, a
    players-only meeting, team bonding weekend, a team feud).
- **New storylines.** A teammate's season-ending injury and comeback, a
  reporter digging into your coach, a breakup (only once you're in a
  long-term relationship, and with the same partner), and another school
  contacting you during the season, which can lead to the transfer portal
  once it opens after nationals.
- **How they arrive.** About one decision every two to three weeks. It opens
  as a pop-up after the week advances and waits on My Runner as a decision
  card. **Decide later** keeps it open for the week; if the week advances
  with no answer, the dilemma's default choice is taken for you (shown on
  the card). If a decision arrives during a race broadcast, the next
  **Advance Week** opens it instead of skipping past it.
- **Real effects.** Choices move morale, confidence, fatigue, team bonds,
  your coach's read on your buy-in, fame and money. They can also change
  your grades or development for a few weeks, raise or lower injury risk,
  adjust ratings (Leadership, Mental Toughness, Academics, and others),
  sideline you with an injury, or **suspend you from competition**, which
  keeps you out of every race until it ends. Some choices are gambles with
  more than one possible outcome; a choice that costs money can't be picked
  without the money.
- **Storylines.** Each one runs once per career, in stages a few weeks
  apart, and what you choose decides the next stage:
  - **Romance:** a study partner, a first date, making it official, a
    birthday on race weekend, and summer plans. There are two versions, one
    per gender: a female runner is asked out by a guy (he/him throughout),
    and a male runner's version keeps its own text. Turn them down at the
    start ("Keep it about class") and the storyline ends.
  - **The roommate**, **the nagging pain** (tell the trainer, or hide it
    and risk a stress fracture), **the answer key** (an honor-code
    hearing), and **going viral** (a big brand deal, then the backlash).
  - **Trouble at home**, **the teammate rivalry**, **the booster** (cash in
    an envelope, then an NCAA inquiry), **race-day nerves**, and **the party
    crew** (then the coach's crackdown).
- **Decisions reach the Inbox**, and Life & NIL keeps each storyline's
  steps.

### NIL is real money

- **A bank account.** The NIL in your signing contract is paid weekly once
  you're on campus. Deals from dilemmas pay real dollars and grow with your
  fame. Once you reach 35 fame, brand deals pay every week. Spending,
  investments, jobs and gifts move the balance too.
- **Brand conflicts.** Every program wears one apparel brand. When a rival
  brand offers you a campaign, you can ask your coach to sign off (a strong
  relationship and standing make a yes more likely), sign it anyway (the
  money, with a chance you're caught: coach trust lost, or a week's
  suspension), or turn it down.
- **Fame and followers.** Fame (0–100) starts from your star rating. It grows
  with wins and podiums (more at championships), a big NXN or NCAA run, a
  social week, and viral moments, and it fades slowly. Higher fame means
  bigger deals and more followers.
- **Spend it** on the new **Life & NIL** screen (in the menu, and **Life** on
  the phone bar):
  - **Carbon racing spikes:** about 0.3% faster on race day, through
    nationals.
  - **Private tutor:** better grades for eight weeks.
  - **Physio and massage:** less injury risk and fresher legs.
  - **Nutrition plan:** better recovery every week through nationals.
  - **Sports psychologist:** more confidence and mental toughness, once a
    year.
  - **Summer altitude camp:** more summer development; offseason only.
  - An apartment upgrade, a laptop (+Academics), a car, sending money home,
    a watch, or new uniforms for your old high school team.
- The screen also shows your balance, this season's income and spending,
  the ledger, what's active and your storylines. My Runner
  shows your bank, fame, followers and weekly NIL at a glance.

## Version 16.2 — Athlete Career, Phase 3: Your Week, and Lineups for Every Mode

### Everyone races; the Top 7 earn the championships (all modes)

- **Whole squads race the regular season.** At every invitational each team
  races all of its healthy runners, and only a team's first seven finishers
  score. Coaches rest a reserve running on fumes (78+ fatigue); the varsity
  always races.
- **Championships race the Top 7.** Conference, regionals, nationals and
  Pre-Nationals race each team's Top 7, chosen from **season performance**:
  how each runner has finished against their own teammates this fall, with
  recent races counting more. Before the first race, overall decides it. A
  runner who keeps beating higher-rated teammates earns the spot. CPU
  programs pick this way too.
- **Roster screen.** The **Championship Top 7** card has three presets:
  **Season Performance** (the new default), **Highest Overall**, and
  **Custom**. A new **Form** column shows each runner's place on the season
  board. Saves that used the old Highest Overall default switch to Season
  Performance once; custom lineups are kept.
- **Transfer risk follows suit.** A runner left outside the Top 7 still wants
  more racing. Only a Custom lineup that seats lower-rated runners ahead of
  them counts as being benched by the coach; losing the spot on the season
  board doesn't.
- **Smaller saves.** Five training fields that sit at zero for nearly every
  runner are no longer written to the save.

### Athlete Career: My Runner becomes your weekly hub

My Runner opens on a new **This Week** tab (your profile is on the
**Profile** tab):

- **Your week.** Pick one of five presets for your 60 free hours:
  Balanced, Student First, All-In Runner, Social Life or Grind Mode. Each
  preset's card shows its hours for **Academics**, **Running** and
  **Social** and what it does every week (development, fatigue, injury
  risk, projected GPA, morale, burnout risk). There are no sliders. Your
  choice stays until you change it, all year, in high school and college:
  - **Running** speeds your development and your summer gains, and adds
    fatigue and injury risk at the high end.
  - **Academics** drives your GPA, together with your Academics rating and
    your major's workload.
  - **Social** keeps morale up and builds bonds with your teammates (and,
    over time, leadership). Weeks with no time off start a burnout clock.
  - Your personality changes how each share lands: a Social runner needs
    friends, an Introvert doesn't, an Academically Motivated runner likes
    the library.
- **Grades and eligibility.** Each week earns a grade that rolls into the
  semester GPA. A midterm report comes after Week 6. Fall grades post after
  Week 12, before conference week; spring grades post at the year rollover.
  - Under **2.0** in the fall: academically ineligible for the postseason.
  - Under 2.0 in the spring: ineligible next fall until a passing midterm.
  - A freshman needs a **2.3 high-school GPA** to race right away; otherwise
    they sit until a passing midterm.
  - An ineligible runner races nothing. Passing grades restore eligibility.
- **The coach's plan.** Each week you see your team's training plan and your
  miles, and choose:
  - **Follow the plan.** Normal development, and the coach notices.
  - **Push harder.** Faster development, more fatigue and injury risk.
  - **Ease off.** Recover, develop slower.
  - **Do my own thing**, with a focus: aerobic engine, speed, hills, weight
    room, or a recovery week. The focus develops about twice as fast.

  A **buy-in** meter tracks what the coach thinks of your choices (the coach
  relationship arrives in Phase 5). Coachable runners get more from the
  plan, Independent ones from their own.
- **Your race plan.** Run the coach's race plan or your own: go out hard,
  sit and kick, even pace, start conservative, or run with the pack. A plan
  that suits your running tendencies (a Kicker sitting and kicking, say)
  adds a small edge. Your own plan is bolder than a team philosophy: go out
  hard and you are really up front early (and really at risk of fading).
  The Race Center shows the plan you ran, where you were at 2K and where you
  finished.
- **Injuries.** When your runner gets hurt (high school or college), a
  pop-up names the injury, how many weeks you are out, when you should be
  back, and the races you will miss.
- **Season board.** See your spot on the team's season-performance board and
  the Top 7 cut, plus your results this season with your place on the team.
  Before conference week the Inbox tells you whether you made the Top 7.
- **Inbox.** Midterm reports, semester grades, ineligibility, reinstatement,
  the Top 7 call and burnout warnings.

## Version 16.1 — Athlete Career, Phase 2: Your Senior-Fall Recruitment

Your runner's recruitment is now fully playable, from the first phone call to
Signing Day.

- **Programs reach out across the fall, from all three divisions.** Who calls
  depends on:
  - **Your level:** would you crack their lineup next year?
  - **Realism, both ways:** a small school rarely chases a star, and a power
    rarely calls a runner it doesn't need.
  - **Where you're from:** DII and DIII programs recruit regionally, and a
    school near home always has a shot.
  - **Your recruiting preferences and tendencies:** a high-mileage program
    wants a High-Mileage Runner, a sit-and-kick team wants a Kicker, and so on.

  A 5★ hears from 30 to 40 programs, nearly all of them DI. A 2★ hears mostly
  from smaller DI, DII and DIII programs.
- **Every offer is a full pitch:**
  - **NIL money:** DI only, a share of the program's NIL pool.
  - **Aid:** a full or partial scholarship, a preferred walk-on spot, or a
    DIII roster spot.
  - **Your projected depth-chart spot and role:** front-runner, scoring five,
    varsity seven, varsity contender or development.
  - **The program:** the coach's training and race philosophies, the team's
    prestige and poll rank, and the distance from home.
- **The school pitch.** Click any school for:
  - the offer;
  - why they want you;
  - the coach and their philosophies;
  - next year's depth chart with you slotted in;
  - a breakdown of how the school matches each of your priorities.

  Some scores stay hidden until you visit: development until you meet the
  coach, culture until you run or go out with the team.
- **Your Top 5.** Rank up to five schools yourself or auto-fill by fit.
  - Schools on the list push harder and offer sooner.
  - From Week 8, schools left off it cool off and can pull their offers.
  - **Announce** it, once every three weeks: listed schools get fired up and
    the rest back off.
- **Official visits:** five per fall, one per week.
  - Pick three of eight activities: meet the coach, run with the team, a
    night out, tour the facilities, sit in on a class, meet the NIL
    collective, explore the town, or a film session.
  - Your personality changes how each one lands.
  - You leave with a visit grade and new information. A great weekend can
    bring an offer on the spot, and the collective can raise your NIL number.
- **Commit, flip and decommit.**
  - Committing sends most other schools away. A few keep calling to flip you.
  - Visiting elsewhere while committed strains the commitment.
  - Programs remember: a second decommitment usually costs that offer and
    lowers NIL numbers everywhere.
- **Nike Cross Nationals.** The only way in is Nike Cross Regionals: finish
  high enough there (on your team or as an individual) and you race NXN.
  Star rating plays no part. You race in Nationals week, and your
  place, time and the top 10 open in a pop-up. An All-American run makes a
  4★ a 5★ and brings calls from the big programs.
- **Signing Day.** The week holds until you commit. When it advances you sign
  your letter of intent (pop-up included), your offer becomes your contract,
  and you enroll next season as a freshman with five seasons of eligibility.
  No one reaches Signing Day empty-handed: if you're short on offers late in
  the fall, walk-on and roster-spot programs near home step in.
- **Recruitment screen.** It shows your status, a Signing Day countdown, your
  offers, your official visits, NXN, your Top 5, the offers table,
  interested programs and a timeline. My Runner shows a summary. Offers,
  pulled offers, NXN, flip calls and Signing Day land in the Inbox.

## Version 16.0 — Athlete Career, Phase 1: Create Your Runner

A new way to play: start as a high-school senior, run five college seasons,
and (in later phases) move into coaching in the same dynasty. Phase 1 builds
the foundation and the runner creator.

- **New Athlete Career** on the main menu. The CPU runs every program,
  including yours; you control one runner.
- **A short, tap-only creator.** No sliders: every choice is a tap.
  - **Quick start:** pick a template (Blue-Chip Star, National Recruit,
    Underdog, Late Bloomer, Scholar-Athlete, Hometown Hero) or Build My Own.
    A template fills Talent, Style and College, and everything stays
    editable.
  - **You:** name, men's or women's team, a real hometown, a major (rated by
    workload), and the avatar builder, all on one screen.
  - **Talent:** a 1★–5★ starting level, a potential ceiling set with − / +
    or by tapping a ceiling tier (Varsity to Legend), and a development type
    (Steady Climber, Early Riser, Late Bloomer or Phenom). A **Generational
    Talent** option forces 5★, 99 potential and Phenom.
  - **Style:** running and personality tendencies on one screen. There are
    no slot limits. Strengths cost points, flaws give points back, and
    opposites can't be combined.
  - **College:** two questions. Where you want to go (stay close to home,
    somewhere new, or doesn't matter), and your top three priorities in
    order. Your picks become your recruiting motivations, and a line explains
    which schools you'll lean toward.
  - **Review:** each section with an Edit button, your starting ratings and
    points breakdown, an optional story name, and a final check.
  - Your ratings come from your stars and your style; there is no separate
    ratings screen.
- **Creation budget with No limits.** Every pick from Talent on costs points
  from a 65-point budget. A bar pinned at the top shows your face, stars,
  starting overall, ceiling and points left. No limits removes the budget.
- **A real recruit.** Your runner joins the current recruiting class with the
  star rating you chose. Their ratings are fitted to that star band in the
  real class, keeping the shape you built. They get a national and state
  rank, a high-school 5K PB, and a state title if they beat that state's best
  runner.
- **Running tendencies change the races:**
  - **Kicker:** 30% stronger finishing kick.
  - **Hill Specialist:** handles climbs better and gains more from hill work.
  - **Consistent / Inconsistent:** narrower or wider race-day swings.
  - **Big-Meet Runner:** a little faster at championship meets.
  - **High Mileage:** a higher safe weekly load and fewer overuse injuries.
  - **Injury Prone:** more injuries.
  - **Aerobic Engine** and **Pure Speed:** shift where training gains land.
- **My Runner.** A home screen with your profile, ratings, tendencies, talent
  and development type, priorities, and the schools showing interest. The
  menu is runner-only: My Runner, Inbox, News, Rankings, History, Course
  Records, World, Settings and Save/Load.
- **Signing Day hold.** The week and the sim pause at Signing Day until you
  commit (see Phase 2).
- **Under the hood.** Every screen and engine path that assumed a player
  school is now safe without one. Saves carry the Athlete role and the career
  state.

## Version 15.17 — Prestige Tiers

- **Blue bloods stay near the top.** Northern Arizona, BYU, Oklahoma State,
  Stanford, Oregon, Arkansas, Colorado and Wisconsin can never fall below 85
  prestige. A bad era still costs them standing, but they stay among the top
  20 or so programs in Division I.
- **The divisions stay apart.** Division II programs top out at 85 prestige
  and Division III programs at 75. Gains slow over the last 10 points before
  the cap, so only a true powerhouse reaches it.
- **A smaller summit.** Prestige used to keep climbing: within a decade two
  dozen Division I programs sat at 85+ and the top eight were all stuck at
  99. Now each program has a ceiling set by its prestige rank within its
  division. The top 5 can reach the cap; below them the ceiling drops about
  10 points each time the rank doubles. A program above its ceiling gains
  little and is pulled back toward it. In long simulations about 12 DI
  programs hold 90+ and about 20 hold 85+, and the club still rotates on
  results. Ties at the top are broken by the season's national finish.
- **Champions still vary.** Across six simulated worlds over 20 seasons,
  each title race still crowned 6-16 different champions, about the same as
  before. Division I men's reigns run a little longer: the most titles by one
  program averaged 7.5 of 20 (was 5.3). A new soak test watches title
  variety in all six races.
- **Existing saves** are brought within the new floors and caps when
  loaded. The summit squeeze then settles inflated programs over a few
  seasons (at most 4 points a year).
- The title screen no longer has an **Import Save File** button. Import a
  save from the in-game Saves screen.

## Version 15.16 — Smarter CPU Staffs, Earned Legends & Elite Parity

- **CPU programs develop runners like a good player does.** On the same
  school with the same coach, a season run by the CPU used to develop runners
  7-14% less than a sensible player plan. Three fixes close that gap:
  - **They train through regular-season meets.** A week's training happens
    after its meet, so the CPU's "race week" mini-taper was just a lost week
    of development (five of the eight build weeks for some staffs). Competent
    staffs now run a real week: two quality sessions, a rest day and the long
    run. Only poor staffs still waste it sometimes.
  - **They set mileage runner by runner,** like the player's Ideal Mileage:
    durable runners build toward what their body can absorb, fragile ones
    stay lower. Better staffs get closer; low-mileage believers only go part
    of the way. Taper and championship weeks are unchanged.
  - **A 5% base development rate** for every CPU program. The difficulty
    slider multiplies on top, so Rookie, Normal, Veteran and Legend keep
    their spacing. Your own roster is never scaled.
- **Coach reputation is earned with hardware.** Results alone now carry a
  coach into the 80s and no further. Titles and awards do the rest, and they
  count far more than before:
  - **National honors** move a name most and taper only lightly: a
    Division I national title is worth 7 points (5 in DII/DIII), a national
    runner-up 2.2, national Coach of the Year 2.5, and each individual
    national champion 1 (up to 2).
  - **Routine honors** come every year at a strong program, so they count
    with the results: a conference title 0.8, a regional title 0.4, a
    national podium 0.9, conference Coach of the Year 0.5, and each
    All-American 0.12 (up to 1.2).
  - The top spreads out instead of piling up at 99: gains above 90 count
    60%, and above 95 just 30%.
  - **A legacy floor:** a national champion's name never falls below
    50 + 7 per national title + 3 per national Coach of the Year (at most 88).
  - **Upkeep:** above 85, a name fades 0.13 a year for every point over 85
    unless national honors renew it, so the 90s belong to
    coaches who are still winning.
- **Reputation decides who will be an assistant.** No head coach with a
  reputation of 75 or more takes an assistant's job: sitting heads and
  out-of-work former heads at that level show as "Too prominent" on the
  Staff market, CPU staffs never raid them, and you stop getting assistant
  offers yourself once you reach 75.
- **Elite parity.** A Division I program at 85+ prestige now gets exactly
  what a power-conference program gets, whatever league it plays in: the
  same budget and NIL money, travel budget, school size (fundraising and
  recruits' size preference), portal pull, appeal to recruits who want a
  big-conference stage, assistant quality and Hot Seat volatility. Below 85
  the conference applies as before.
- **Falls are real but rarely permanent.** Every program still slides when
  it stops winning, just less steeply: the penalty for stacked poor seasons
  is gentler (−0.35 a year, at most −1.0), a fallen power is pulled back
  toward 65% of its heritage (was 55%), and heritage erodes after five poor
  seasons (was four).
- **Three new recruiting motivations,** hidden until you scout them like the
  others:
  - **Wants a stable coaching staff:** favors a head coach who has been
    there a while with a safe seat. A staff that just turned over, a hot or
    warm seat, or a coach near retirement all cost you. Calls, home visits
    and overnights from a long-tenured coach build more trust.
  - **Believes in a specific training philosophy:** the recruit names one
    (Norwegian, High Mileage, Polarized, Speed or Strength Endurance) once
    revealed. A coach who trains that way gets a big boost and pitches land
    harder; a Balanced coach is neutral; any other style is a mismatch.
  - **Wants a program that produces All-Americans:** reads each school's
    recent record (All-Americans and individual national champions, fading
    30% a year). Campus visits and Meet the Team land harder at a program
    full of them.
- **Job security in the coach history.** Coach Profile → History now shows
  each head-coaching season's job security beside the school name: 🟢 Stable,
  🟠 Warm Seat or 🔥 Hot Seat, and 🚪 Fired (or Dismissed) on the last season
  of a tenure that ended in a firing. Firings show for older saves too;
  seat statuses are recorded from this version on.
- **Training screen:** the Freshmen and Recovery mileage presets are gone.
  +10, −10, Championship taper, Ideal Mileage and Down Week remain.

## Version 15.15 — The Staff Market, a Restless Carousel & Organized Screens

- **The staff market.** My Program has a new **Staff** tab. Instead of three
  candidates a week, a head coach now hires an assistant from the whole
  market:
  - **Applicants:** this week's applicants. They came to you, so they say yes.
  - **Free agents:** every coach out of work, career history and all.
  - **Assistants on other staffs,** who only move for a program at least 6
    prestige bigger than their own.
  - **Head coaches at smaller programs,** who give up their own chair only
    for a program at least 22 prestige bigger. A blue blood has dozens to
    choose from; a rebuilding program has none.
- **Hiring reach.** A program can only attract coaches up to a reputation
  cap: 60% of program prestige, plus 20% of your own reputation, plus a
  little for Staff Management. Anyone above it is shown locked, out of reach.
  Colorado (90 prestige) with a first-year coach reaches 63; a 34-prestige
  program reaches 29.
- **Interest.** A coach with a job has to want the move. Interest is the
  chance they accept, and it depends on how big the step up is, their hidden
  ambition, how long they have been where they are, and for a head coach how
  hot their seat is and how much they have won. The answer is fixed for the
  offseason: asking again never changes a no, and a no does not spend your
  one hire.
- **A yes moves the coach for real.** Hire an assistant away and their old
  program replaces them. Hire a head coach and their program opens a real
  search, filled through the carousel with all its chain reactions. The offer
  dialog compares the candidate with your current assistant, craft by craft,
  before you commit.
- **CPU blue bloods do it too.** A program at 78+ prestige with an open
  assistant seat sometimes talks a small-program head coach onto its staff.
- **A livelier coaching carousel.** Coaches used to stay too long: after 15
  seasons the average head coach had been at their program 11 years and half
  had been there 10 or more. Now about one program in eight changes head
  coaches each year (it was one in sixteen), the average tenure settles
  near 6 years, and under 10% of coaches reach 15 years at one program.
  - **Shock exits:** each offseason about 1% of head coaches resign, are
    dismissed after an internal review, retire without warning, or leave for
    a professional training group. Any program can be hit, so the top of the
    job board is never predictable.
  - **Long tenures run their course:** past seven or eight seasons a coach
    and a program are steadily more likely to part ways.
  - **Late dominoes:** another surprise exit can fall in any offseason week,
    and the chair joins your job board that week.
  - **Deeper poaching chains:** a hire can now set off three moves instead of
    two, near-lateral moves happen, and a Loyal coach can turn a job down.
  - **Earlier retirements:** the retirement window opens at 60 and widens
    every year.
  - Moves at small programs outside your conference stay out of the news
    feed, so the bigger carousel does not bury everything else.
- **Every menu brought up to the Course Records standard:** a four-tile
  summary on top, clear sections, filters with a running count, and a short
  note explaining what you are looking at.
  - **News:** stories are grouped by week and filter to My Program, Coaching,
    Recruiting, Transfers, Results or Injuries, with a search box. Stories
    about your program are highlighted.
  - **Portal:** between windows it is now a briefing (when the next window
    opens, how the last one went for you, who on your roster might leave, and
    how the windows work). During a window you can filter to runners still
    deciding, your targets, or those who have committed.
  - **World:** summary tiles, a filter bar, and a Coaches view that shows the
    year each coach is in at their program, their job security, and the free
    agents.
  - **Rankings:** your men's and women's poll rank, conference standing and
    regional standing sit above every tab, and your program is always shown
    in the national poll even outside the Top 25.
  - **Roster, Schedule and Save / Load** each open with a summary of the
    squad, the season, and the save.
  - **History → My Career:** one card per season with the men's and women's
    finish side by side, in the order the season was run.
  - **Available Jobs:** summary tiles and filters (Good Odds, Step Up, My
    Division) for a job board that is now much longer.
- **Tests:** `test-staff-market` covers the market, the reach cap, the offer
  flow, and ten seasons of carousel turnover.
## Version 15.14 — A Fair Conservative Start, Faces With Feelings & Honest Expectations

- **Conservative is no longer a trap.** Its runners used to tuck into the
  pack around them, and because they started slower the pack around them was
  a slower one, so they stayed stuck in that traffic all race. They were about
  4 seconds down at 7K and rarely got it back. Now they run their own steady
  race (about 2 seconds down at 2K and 3 at 7K) and spend the saved energy in
  the final third. The late push now depends on how much energy is actually
  left in the tank. Measured head to head (every team in a 24-team field runs
  each strategy on the same course):
  - **Fresh legs at 8K:** all five strategies land within about 0.05 places
    of each other.
  - **A tired squad or a 10K:** Conservative is among the best picks (a
    modest edge, around 0.1 to 0.2 places over Even Pace; Pack Running is
    close), and Aggressive is the worst.
  - **A fresh title contender:** Aggressive is the best pick and Conservative
    the worst. Front-runners get away from you.
- **Aggressive** goes out a touch less hard and banks 3% more energy. It was
  a little behind everyone else even on fresh legs. It still runs the
  fastest raw times, wins the most individual races and fades the most.
- **Not everyone is smiling.** Athletes and coaches now have one of eight
  expressions: Smile, Grin, Neutral, Determined, Smirk, Stern, Calm or
  Worried. Brows, eyes and mouth all change. A person keeps the same
  expression on every screen. You can pick your own coach's expression in
  the creator (existing coaches keep their smile).
- **Preseason expectations follow the roster, not the brand.** Roster talent
  and the preseason poll now set 70% of the target, last season's finish 20%,
  and prestige only 10% (prestige used to be 20%). With no finish on record,
  as in a dynasty's first season, last season's share used to go to prestige.
  It now goes to talent and the poll. A blue blood with a thin roster is
  expected to finish mid-pack, and a loaded small program is expected near
  the top.

## Version 15.13 — Balanced Philosophies & Strategies, New Course Records, New Faces, Faster Sims

- **Threshold Focus is gone.** It overlapped the Norwegian Method. Coaches
  who ran it (yours included, in existing saves) now run the Norwegian
  Method.
- **Every training philosophy is a real trade-off.** Before, Polarized,
  Norwegian and Balanced had no downsides at all, and High Mileage was plainly
  the worst pick. Each philosophy now has ratings it develops *slower*, and
  each one also shapes your season form:
  - **Norwegian Method:** Threshold +25%, the fewest injuries, less fatigue.
    Speed develops 15% slower and legs sharpen a little slower.
  - **High Mileage:** Stamina +30%, Base builds 18% faster, and the taper
    peak is 13% bigger. Legs are flat all regular season, injuries are up 5%,
    and Speed develops 15% slower. Its big-week fatigue relief now also works
    for women (68+ miles) instead of only at 82+.
  - **Polarized:** VO2 Max +20% and the best fatigue control. Threshold
    develops 18% slower and injuries are up 6%. With five or more easy or rest
    days in the week your quality stays fresh; cram in more hard days and the
    squad goes stale faster than anyone's.
  - **Speed Development:** Speed +32%, Economy +12%, and Sharpening builds 14%
    faster, so you are quickest in September and October. Stamina develops 12%
    slower, the base is thinner, and the taper peak is 5% smaller.
  - **Strength Endurance:** Economy +20%, injuries down 12%, hill strength
    builds 50% faster, and runners gain Injury Resistance over a career. VO2
    Max develops 5% slower and legs sharpen slower.
  - **Balanced:** nothing develops slower and everything is slightly safer,
    but nothing is ever the best in the field and the taper peak is 6% smaller.
- **How balanced?** Measured on identical squads running identical plans (a
  season plus what it leaves behind): the old philosophies ranged from 5
  seconds per 8K better than the field (Polarized) to 8 seconds worse (High
  Mileage). The new ones average within about a second of each other across
  six ways of training. Each specialist is 1.5 to 5 seconds better on the
  training it is built around, and none is better on every style.
- **Race strategies are balanced too.** Over full seasons with strategies
  dealt at random, Sit & Kick teams used to finish 5.6 percentile points above
  what their runners' ability predicted and Pack Running teams 2.2 below. All
  five now land within about one point, each in its own way:
  - **Sit & Kick:** the best kick (+22%), which lifts your 4th and 5th
    runners most. It no longer gets a free fast start.
  - **Aggressive:** the fastest raw times and the most individual wins, the
    weakest kick, and the most fades and DNFs.
  - **Conservative:** the most energy saved and a stronger late grind. It
    gives away the opening stretch and wins fewer individual races.
  - **Even Pace:** the steadiest results, less mid-race drift, and the fewest
    surges.
  - **Pack Running** now really runs as a pack. Your top five run to the
    group's pace through the early and middle miles: the spread is tighter and
    the work is shared, but your best runner is held back several seconds.
- **Course Records, reorganized.** The screen opens with the record book at a
  glance, then four tabs:
  - **My Program:** your home course, every course on this season's schedule
    with the records to chase, and every record your program holds.
  - **Featured:** national championship venues and the famous invitational
    courses.
  - **All Courses:** the full book with the same search, division and state
    filters.
  - **Record Log:** every record broken, grouped by season, with the mark it
    replaced. Filter to men, women, or your own program.

  Each course's record book is cleaner too: both records side by side, the
  course at a glance, every distance in one table, and the record history as
  a timeline. A course on your schedule that nobody has raced yet opens a
  blank book instead of an error.
- **New avatars.** Everyone is redrawn in the same illustrated style as the
  game's icons, with outlines and real faces. This fixes several appearance
  bugs: blank faces (beards and mustaches floated on nothing), men's long
  hair drawn as two bars under the ears, hair that vanished against a
  matching skin tone, and dark team kits that vanished into the background.
  Some people now wear glasses, and older coaches look their age.
- **New avatar creator.** Sliders are replaced by named color swatches and
  thumbnails of your own coach wearing each hair style and beard, with a
  glasses option and a bigger live preview.
- **Faster simulation.** A full simulated season takes about 40% less time
  (15.9 s down to 9.6 s in testing; the weekly training step is 2.4 times
  faster). The speed-ups change no results: a 30-week seeded world came out
  identical before and after.

## Version 15.12 — Honest Scouting Notes, Phenom Generationals & Tabs That Reset

- **The scout's notebook only praises real upside.** Lines like "Late
  bloomer." or "Huge upside." used to show up on recruits who were already at
  their potential. Now a recruit gets a line only when their true ceiling is
  high (66+) and well above their current overall (22+ points). Each line
  also has to fit the runner: "Late bloomer." and "Body still catching up to
  the engine." only go to Late Bloomers, and the work-ethic lines only to
  real grinders. Hidden gems still carry their tells, and enough ordinary
  high-ceiling recruits share them that a note never gives a gem away. Old
  notes in existing saves that no longer fit are hidden.
- **Every generational talent is a 99-potential Phenom.** Generational
  recruits now always have 99 potential and the Phenom development curve.
  Generational recruits and athletes in existing saves are upgraded on load,
  except that potential already lost to injury stays lost. Phenom is still
  very rare for ordinary runners: about 1 in 700 recruits and generated
  athletes, plus the rare walk-on legend.
- **Screens reset when you leave them.** Coming back to a screen now opens
  its default view, just like a fresh load. For example: My Program →
  History → Roster → My Program lands on Overview. This covers tabs,
  sub-tabs, Men/Women toggles and filters. Redrawing the screen you are on
  (a tab click, advancing the week) keeps your place, and Inbox links still
  open the tab they point to.
- **Fixed: Region and Conference rankings showed national poll moves.** The
  ▲/▼ arrows on the Region and Conference tabs now show how a team moved
  within that region or conference since last week.

## Version 15.11 — Faster Men's 6Ks, Safer Drop-Downs & a New Tutorial

- **Men's 6K times are quicker.** Early-season men's 6K races now run about
  15–20 seconds faster on average (about 18 s across the field in test
  seasons; winners about 11–16 s). The 8K, 10K and every women's distance are
  unchanged, and so are finishing order and scoring.
- **Drop-downs no longer crash on iPhone.** Safari crashes the page if a
  drop-down is destroyed while its picker is still closing. Two drop-downs
  still did that: the **Sort by** box above every card list (roster,
  recruiting, portal, world and more on phones) and the **conference picker**
  on News → Awards. Both now stay in place and only the list below them
  redraws.
- **Fixed: overlapping text in a coach's History tab on phones and tablets.**
  The Season-by-Season list squeezed every season into a 40px row on touch
  screens, piling the Men and Women lines on top of each other. Each season
  now gets its full height and the list scrolls.
- **The tutorial covers today's game.** The first-season walkthrough now
  explains the Inbox and Sim menu, the Week 1 checklist and Schedule Builder,
  Base and Sharpening, the one peak per season and Down Weeks, how runners
  develop, the Race-Day Top 7, head-to-head polls and Kolas selection,
  expectations and the Hot Seat, and the offseason (job offers, runners who
  follow you, the portal). New first-season tips cover the Inbox, Course
  Records and Settings.
- **The origin story no longer names a state:** "After winning back to back
  state championships at a small high school…".

## Version 15.10 — Runners With Character

- **Race IQ is learned on the course.** Every race teaches a little race
  craft (championships teach the most), and every runner learns more over
  the summer, more with a season of races to study. Raw freshmen learn fast;
  a veteran tactician crawls. Students of the sport (work ethic plus a
  personal knack) learn quickest, and the old cap at 90 is gone.
- **Talent and savvy are separate things.** Race IQ and mental toughness now
  follow ability only loosely, so a gifted runner can be naive or fragile and
  a modest one tough and race-smart.
- **Every runner has a build.** New runners get a clear physical strength
  (often a second) and a real weakness: the kicker who fades at 10K, the big
  engine with no finishing gear, the grinder, the smooth economist. A few
  stay well-rounded. Builds change what a runner is good at, not how good.
- **Ratings no longer bunch up.** Hill strength used to fade to the same 30
  for almost everyone, and confidence drifted to the same ~52; each runner
  now settles at their own natural level.
- **Fixed: the Schedule Builder crash on iPhone.** Switching a week to an off
  week (or changing any week) no longer crashes Safari back to the home
  screen.

## Version 15.9 — The Emoji Update & Top-10 Contenders

- **Every emoji is now the game's own icon.** All 147 emoji the game showed
  (trophies, medals, the checkered flag, the bullseye, injury bandages, the
  team bus, weather, news and inbox markers…) are redrawn as colorful
  illustrated icons in the game's palette. Each keeps its meaning: a trophy
  is still a trophy, a bullseye is still a bullseye. Even the faces wear a
  team sweatband.
- **Championship trophies of their own.** National champion teams get an
  ornate gold cup in a laurel wreath; conference champion teams get a silver
  bowl with a blue ribbon; regional champions get a bronze loving cup with a
  compass star (it replaces the map). They mark those titles everywhere:
  news, the Champions history, program records and Hall of Fame, coach
  profiles, season badges, the schedule, the Sim menu, and the inbox when you
  win the meet. Other trophies (course records, dynasty points) keep the plain
  gold cup, and individual national and conference titles keep their medals.
- **Works on old saves too.** News, inbox and history text already in a save
  shows the new icons; nothing in the save format changed.
- **Text-only spots stay clean.** Dropdown options and hover tooltips can't
  hold a picture, so they drop the emoji and keep the words.
- **Top-10 finishers are national contenders.** A transfer who wants a
  national contender now counts any program whose squad finished in its
  division's top 10 last season, not only high-prestige programs.

Under the hood: `js/ui/icons.js` holds the icon art as one SVG sprite and
swaps emoji for icons as screens draw (`XCD.icons.svg('trophy')` or
`XCD.icons.svg('🏆')` returns one icon's markup). The three title trophies have no emoji, so
text marks them `:trophy-national:`, `:trophy-conference:` and `:trophy-regional:`.

## Version 15.8 — Year-by-Year Results, Ranked Teams in Meet Results & Healthy New Seasons

- **Every program has a Year by Year tab.** It lists every finished season
  the program has played, newest first, with one line for the men and one
  for the women: the titles won, the NCAA team finish, and the final poll
  ranking.

      2026 · Coach Name
        Men:   Conference Champion · National Third Place · D1 #3
        Women: Season Complete · D1 #21

  A season with no titles and no trip to Nationals reads "Season Complete".
  Tap a season to open the head coach who led it.
- **Coach profiles use the same lines.** A coach's Season-by-Season list (on
  the History tab) shows the same Men and Women lines for every finished
  season of their career, at every school. Assistant-coach years are marked.
  Only finished seasons are listed; a season is added after its awards.
- **Every season is saved for good.** At the awards ceremony, every
  program's final poll ranking, NCAA team finish, and head coach are
  recorded permanently. Seasons played before this update still list their
  titles, with "Final poll not recorded".
- **Ranked teams stand out in meet results.** In the team results (meet
  results and the Race Center scoreboard), a team that went into the meet
  ranked in its division's top 25 shows its rank and division before its
  name, for example **#4 D1**. It's the rank the team held going into the
  meet, so old results stay accurate as the polls move. Top-10 teams get a
  gold tag. Individual results are unchanged.
- **Fix: every new season starts healthy.** Injuries used to carry over
  into the next season. Now the summer heals every injury, and clears the
  Recovering phase, when the new season begins, for every program. Your
  News feed tells you how many of your runners are back. The career injury
  history is kept.

## Version 15.7 — One Development System

- **Every athlete develops by the same rules, in season and over the
  summer.** Growth comes from **room to grow** (the gap to the athlete's
  ceiling: big gap, fast growth), the **development curve**, the **program**
  (coach and facilities), and **training quality**. Work ethic, morale,
  fatigue, culture, altitude, academics and injuries still matter, as
  smaller effects on top. The summer now uses the same ceiling as the
  season, so it can no longer push a runner past what their program realizes.
- **The basics come quickly.** Below 75 overall, every athlete develops
  faster, up to +40% at 50 overall and under, tapering to the normal rate at
  75. Because growth still depends on room to grow, the boost does the most
  for low-overall, high-potential runners. A Steady freshman at 45 overall
  with 85+ potential now gains about +22 in a year (was about +19).
- **Late Bloomers really bloom.** Their top end stays locked as underclassmen,
  then opens all at once: a junior-year jump of about +17 on average, and
  +20 to +30 for the best. Before, they never had a +20 season. Early Risers
  still have the biggest freshman breakouts (about +30), then level off.
- **Every curve is visible.** The player card shows the true development
  curve. Athletes once disguised as "Steady" now show as **Limited** (tops
  out well short of potential) or **Phenom** (fast every year). A new
  **Ceiling Here** line shows how far the athlete will develop at your
  program. A better coach, better facilities and well-executed training
  raise it toward their potential.

## Version 15.6 — The Absorbing Bar Fills, and Touch Everywhere

- **The Absorbing bar fills under real training.** Training now starts banking
  at about 35 fatigue (was 45), so a squad on a high-mileage block banks work
  within a few weeks. The Squad Form bar measures the bank in **weeks of your
  squad's own training**. It reads full at about 3 weeks. Before, it used a
  fixed points scale that a mature squad could never fill, even at 100
  fatigue. A line under the bar shows what was banked and what landed last
  week. Once about 2 weeks are waiting, the card suggests a Down Week.
- **Touch friendly on every device.** Finger-sized targets used to switch on
  only at phone width, so an iPad got the small desktop controls. They now
  apply on any touchscreen, and every tab, filter, select, sort header,
  chip, toggle and button is about 40–44px. Athlete, coach and school names
  get a larger tap area without moving the text. Sliders have a taller hit
  area around the same thin track. Hover highlights no longer stick after a
  tap.
- **Explanations on touch.** Long-press any control to read its explanation
  without pressing it. Tap a label (like *Absorbing*) to read what it means.
  Tap again, or scroll, to dismiss.

## Version 15.5 — Following the Coach

- **Bring your runners.** Leave one head job for another and up to **three**
  athletes from your old roster can follow you as transfers. The **Bring Your
  Runners** popup opens right after you take the job (and stays on the
  Dashboard and Portal until the transfer window closes). Every eligible
  athlete shows a **chance to follow** ring, their bond with you, and the fit
  reasons behind it. Pick up to three, make one pitch, and watch each decision
  land. Nobody is a sure thing (the cap is 92%), and the roll can't be redone.
- **What sets the odds.** The bond comes first: nobody follows a coach they
  don't trust. Fit at the new program pushes the odds up or down: where they'd
  slot on the depth chart, a step up or down in program or division, distance
  from home, academics, how close they are with the teammates they'd leave,
  how settled they are, and their personality.
- **Followers keep the bond.** They join with the rest of the transfer class
  at the rollover, arrive settled (first-season grace), and bring their Coach
  Relationship with them.
- **CPU coaches do it too.** A CPU head coach poached during the offseason
  brings up to three of their closest runners the same way.
- **Transferred from.** Every transfer now carries a career ledger. The profile
  card shows a **Transferred from** pill with the old school's crest and the
  season they arrived, plus **Followed Coach X** when that's why they came. The
  History tab lists every move. Graduated legends keep the ledger.
- **Coach Relationship is personal.** Teammates no longer drift to the same
  number. Each athlete has their own **rapport** with the head coach (some
  personalities click with some archetypes, and every pairing has its own
  chemistry). Racing in the Top 7 builds trust, sitting behind it wears it
  down (most of all when benched behind weaker runners), morale and overload
  weigh on it, and the weekly moments of a season swing it, more often for the
  better under a coach who communicates well. A **new head coach** means a new
  relationship: it restarts from a first impression.

## Version 15.4 — Season Form: Base, Sharpening & One Peak Per Season

- **Base and Sharpening.** Fitness is now **Base**: built by mileage,
  threshold work, and long runs. It's slow to build and slow to fade, and it
  sets the *ceiling* for sharpening. Sharpness is now **Sharpening**: built
  by intervals, speed, race simulations, and racing itself. It builds fast,
  fades fast, and can never climb past what the Base supports.
- **Staleness.** Hard sharp work held week after week goes flat. Interval-
  and speed-heavy weeks pile up staleness, which drags sharpening and race
  form down. Easy and recovery weeks clear it. Interval blocks in the summer
  make a squad sharp by mid-season, but on a thin base and stale by
  November. Threshold work builds a higher ceiling to sharpen into late.
- **Trade-offs per workout.** Every workout shows what it builds (Base /
  Sharp / Stale pips) and its weekly limit. Threshold stacks deeper (3 tempos
  a week) than intervals or speed (2). Sessions past a limit cost extra
  injury risk, fatigue, and staleness. Four quality sessions plus a long run
  is now a legitimate **aggressive block**: the biggest development of any
  week, paid for in fatigue, injury risk, and staleness.
- **One peak per season.** Normal training charges the taper, reaching full
  after about 4 weeks. Running the **Championship taper** miles (a ~30%
  cut) with at least one quality session spends it. Your squad peaks for
  the **next** week's race, keeps about a third of it the week after, then
  it's gone. Taper for Conference and you'll fly there, but you'll be well
  short of that by Nationals. A second taper that season only sheds fatigue.
  A cut with no quality session is a recovery week and saves the peak.
  Ideal Mileage never spends it by accident.
- **Down Week.** One click on the Training screen sheds fatigue *without*
  tapering. Every runner drops to about 75% of their recent load for the
  week, and you can keep a quality session in. It never spends the peak,
  keeps the taper charge building slowly, sheds extra fatigue and staleness,
  and barely dents the rolling load, so the next week isn't a load spike.
  Each runner's own mileage comes back the week after. The week's fresh
  development is a little lighter, and you can run one at most every 3 weeks.
- **Training is absorbed while you recover.** Above about 35 fatigue, part of
  each week's development is banked instead of landing (up to 60% when a
  runner is deep in the red). It lands as fatigue comes down: a little in a
  normal week, about half in a recovery week or Down Week. Work left
  unabsorbed fades, faster under chronic overload. The Squad Form card shows
  what's waiting under **Absorbing**.
- **Form matters on race day.** A well-timed peak is worth about 2%, and a
  stale or thin-based squad gives up about as much. A peaked runner beats a
  stale one by about 4%, up from about 1.4% before. Race times are centered
  so they stay realistic.
- **Squad Form card.** The Training screen shows your top 7's Base,
  Sharpening against its ceiling, and Staleness. It also shows the taper
  (charging, charged, peaking, or spent), names the meet the peak would land
  on, gives a one-line verdict, and charts form by week. The Squad Monitor
  shows Base and Sharp (⚡ peaking, 🥱 stale), and the Schedule marks your
  peak week with ⚡.
- **The CPU plays by the same rules.** Each CPU staff picks a season style:
  interval-first (speed-minded and poor staffs), threshold-first
  (Norwegian, polarized, high-mileage), or classic. Each week
  until mid-October it reads where its team stands. Contenders peak for
  Nationals, bubble teams for Regionals (they must earn the bid), and
  everyone else for their Conference meet. Poor staffs misjudge their team
  more often and botch about 30% of tapers (a week early, a week late, or
  never), against about 5% for elite staffs. Good staffs also back off when
  their squad goes stale.

## Version 15.3 — Raw Talent Surges

- **Raw talents grow fast.** Development speed has always scaled with the gap
  between a runner's overall and their ceiling, but it stopped growing past
  a gap of about 30. Now a huge gap keeps paying out, in season and over the
  summer. A 23-overall freshman with 99 potential typically jumps +28 to +34
  in their first year, about +20 in the second, then tapers off as they near
  their ceiling. Runners with ordinary gaps develop exactly as before, and
  world-wide average and top-end overalls are unchanged in 8-season tests.
  Spotting these diamonds in the rough is a real recruiting edge. Keeping
  them, once they're good enough to be poached through the portal, is the
  risk.

## Version 15.2 — Load Spikes & Injury Comebacks

- **Big jumps in load raise injury risk.** Each runner now carries a rolling
  average of their recent miles and of their recent quality work (hard
  sessions). A week that jumps miles more than about 20% above that
  average, or quality work about 30% above it, raises injury risk. The
  bigger the jump, the bigger the risk, up to about 2.6×. Cutting load is
  never penalized. The averages fade during an injury layoff, so throwing a
  runner straight back into full training is a spike, and easing them back
  over a few weeks is not.
- **Smart ramping.** Ideal Mileage builds volume gradually. Competent CPU
  staffs ramp volume too, and ease returning runners back on a reduced
  load. Poor staffs don't, and their runners get hurt more. The Training
  screen warns when the week's plan spikes anyone.
- **Injuries cost real overall, and it comes back fast.** Every week out
  costs about 2 overall, aerobic ratings fading fastest, up to a 20-overall
  hole. The loss is banked. Once the runner is training again, a quarter of
  what's left comes back each week, so a six-week layoff (about −12) is
  rebuilt in roughly eight or nine weeks, far faster than it was first
  built. Anything still missing at season's end returns over the summer.
  The Injury Report shows the overall lost so far and what's left to win
  back.

## Version 15.1 — Restless Athletic Directors & Promotion From Within

- **No more lifers at the bottom.** Low prestige no longer protects a coach.
  Every athletic director now expects at least to stay out of the bottom 35%
  of the division. The deeper a program sits below that line, the faster the
  seat heats. A long tenure spent there adds pressure every year, so a
  cellar-dweller no longer keeps its coach for 27 years. CPU athletic
  directors are also a little more impulsive and less predictable. This
  applies to you too.
- **Fair to new hires and rebuilds.** A new coach gets two seasons of grace
  (half the heat), and climbing the standings from one year to the next
  cools the seat.
- **Promotion from within.** As an assistant, if your coach overall rises
  above your head coach's, the athletic director offers you the head job at
  your own program. The offer appears with the job offers after Nationals,
  or later in the offseason the moment spent points put you ahead. Take it
  or turn it down like any offer. If you take it, the old head coach retires
  (62+) or enters the coaching market, and you keep your roster and
  recruiting board.
- **Recruiting coordinators earn more.** As an assistant, a strong
  recruiting class now pays out tiered dynasty points: top 3 = 4, top 5 = 3,
  top 10 = 2, top 25 = 1 (before the 1.5× progression rate; DII ×0.85,
  DIII ×0.7). Head coaches still earn 1 for a top-10 class.

## Version 15.0 — Pick Your Top 7, a Fresh Start Each Season & Championship Upsets

- **🏃 Choose who races.** (Reworked in 16.2: see Season Performance above.)
  The Roster screen has a new **Race-Day Top 7**
  card. The **Highest Overall** preset (then the default) races your seven best
  healthy runners by overall. Pick **Custom**, or tap the **Top 7** button on
  any runner, to choose your own seven. If one of your picks is injured, the
  best healthy runner races in their place until they're back. An open spot
  fills by overall and is shown dashed as *auto*. Your picks are kept in your
  save.
- **Benching has a cost.** Transfer risk now reads your Top 7. A good runner
  you keep out of the lineup counts as buried on the depth chart. A runner
  you race never does, whatever their overall.
- **Transfer risk resets each season.** At the new year every returner's
  morale, and any frayed bond with the coach or teammates, settles most of
  the way back to a new-season baseline. Strong bonds stay, so they keep
  runners home. The season-only reasons (*never raced*, *not developing*)
  now wait until halfway through the regular season (Week 8) instead of
  flagging every runner in Week 1. Risk builds during a season and no longer
  piles up year after year.
- **Championship upsets.** Every team at a conference, regional, or national
  meet now has a collective good or bad day (worth about 1.6 rating points
  either way), and each runner's own form swings a little wider under
  championship pressure. Close title races flip more often. This makes
  single races less predictable. It does not by itself break up long
  dynasties: in 20-season test runs those come from one program holding the
  talent lead for years, which is a recruiting and development question.
- **Transfer points reset with a new coach.** Retiring and starting a
  successor used to carry the old coach's transfer points and open portal
  pursuits into the new job. Now the successor starts the window with a
  fresh budget for their own school, and the old pursuits are withdrawn.
  Taking another job or being let go mid-window does the same.
- **Whole numbers in the Offseason Progression Report.** Ratings that move by
  fractions on race day (Consistency especially) showed long decimals like
  `CON 63.7→64.7`. The report now rounds every rating, and drops changes that
  round away to nothing. Older saved reports are cleaned up when shown.
- **Squad Monitor fills the screen.** On wide screens the name column used
  to take all the spare width, so names sat far left and the data was pushed
  to the right edge. The spare space is now spread across every column, the
  data is centered under its headers, and the meters stretch to fit.

## Version 14.9 — A Restless Roster, Smarter Auto Recruiting & Ideal Mileage

- **Harder difficulty, harder to stack talent.** A new difficulty slider,
  **Roster transfer pressure**, makes every existing reason a runner on *your*
  roster leaves hit harder: not getting to race, being buried on the depth
  chart, a season lost to injury, a frayed bond with the coach or team,
  homesickness, stalled development and the rest. Runners with nothing pushing
  them out are not affected, and CPU rosters are untouched. The presets set it
  for you: Rookie 0.85×, Normal 1.00×, Veteran 1.35×, Legend 1.75×. The
  Transfer Risk shown on each profile includes it.
- **Auto Recruiting works your board first.** Every recruit you put on your
  board is now an order for your staff. Each week the staff works all of your
  picks before anyone else: it offers on first contact (while you have open
  slots), sends one scouting trip, uses the pitch that fits each recruit's
  personality, and tries to flip a pick who commits somewhere else. Your
  picks stay at the top of your board, and turning Auto on no longer wipes
  your board.
- **Smarter fill-ins.** Any points left over go to fill-in targets for roster
  holes. The staff weighs talent against how winnable each battle is, picks
  the best-value action for each recruit, and spends the whole week's points.
  Fill-ins are tagged **🤖 staff** on your board. Remove one and the staff
  never adds it back. The Auto banner shows a weekly staff report, and the
  news notes every offer and flip your staff makes.
- **🎯 Ideal Mileage in one click.** The Roster screen has an **Ideal
  Mileage** button that sets every runner on both squads to their own number:
  the most their body can absorb right now, just under their durable limit.
  It is cut back for the championship taper and the offseason. The Training
  screen's mileage card has the same button for the squad you're viewing.
- **Cleaner Training table.** In the desktop Squad Monitor, each runner's
  name now sits on one line and the columns line up. The Mi/wk boxes are
  compact again.

## Version 14.8 — A Cleaner Schedule Tab, Hidden Forecasts & Cold-Weather PRs

- **A cleaner Meet Browser.** Each meet is now one compact card: the name, a
  single line with the city, the trip (miles and cost), the course speed and
  the field size, then up to six ranked teams or conference rivals. Everyone
  else is behind "+N more". The extra lines (host, hills, altitude, average
  Team Power) and the long filter labels are gone.
- **No weather in the schedule creator.** You pick meets on the course, the
  trip and the field, not on the forecast. Weather appears only in the week
  before a race and in race week (on the Schedule and Dashboard), and on
  results after the race.
- **Real weather for the place and the date.** Each season week is a real
  weekend: Week 4 is the last weekend of August, conference meets are on
  Halloween weekend, regionals in mid-November and Nationals the weekend
  before Thanksgiving. Race-morning weather starts from real fall climate
  normals for the state the course is in. So late August in Texas is hot,
  late September in Minnesota is cool, and Nationals in Wisconsin is cold
  (sometimes snowy). A mountain course is colder than a low one in the same
  state. Rain follows the local wet season, so Oregon and Washington get wet
  in October and November and Arizona stays dry. The open Plains run windier.
- **Weather still varies year to year.** Each autumn runs warmer or colder,
  wetter or drier than normal, and every race day has its own weather on top,
  so the same course is often 15–25°F apart from one season to the next.
- **Hot is slow, cold is fast.** Heat costs time from 60°F up, and more the
  hotter it gets. Cool air below 50°F now speeds everyone up (cold-weather
  runners a little more), so a crisp, cold meet is a PR day. Rain, mud and
  wind still slow times.
- **The locked schedule goes to the top.** Once you finalize, the builder, the
  Meet Browser and the In the Field panel all disappear. Your season schedule
  is the first card on the Schedule tab, with a one-line travel summary.

## Version 14.7 — Real Schedules, Travel Budgets & Fairer Nationals Bids

- **A real meet calendar.** Weeks 4–12 now have meets every weekend, and each
  meet runs on the **same week every year**. The famous invitationals keep
  their real weekends, and a few hundred host programs run an annual home
  invitational. Hosts are placed so every school has plenty of meets within
  bus range.
- **Big meets and small meets.** Every meet has a cap: elite invitationals
  draw 30–40 teams, small local invites 14–22. The CPU always leaves one seat
  open, so you can get into any meet you're eligible for and can afford.
- **Team Power.** A single strength rating (a national percentile from 1 to
  99) that works the same in every division. The elite invitationals take
  strong teams from any division, so an exceptional DII or DIII squad can get
  into Nuttycombe. Division I programs can also get in on prestige or a
  top-25 ranking. **Pre-Nationals** runs once per division, on that division's
  NCAA course, and only that division can enter.
- **Hard travel budgets.** A trip is priced by distance: bus up to 500 miles
  ($800 + $7/mile), a flight beyond that ($5,000 + $4/mile), plus an entry
  fee. Hosting your own meet is free. Each program's budget is set by its
  prestige and its **Travel Program** rating, which you upgrade on My Program
  like a facility. Last season's results swing it up or down: beating the
  preseason poll raises it, falling short lowers it, and championships add a
  boost. Every program can always afford a three-meet local schedule.
- **The CPU builds its schedules first.** Each program races 3–7 times, based
  on its budget, its Team Power, and its coach's scheduling style (some CPU
  coaches race almost every week, others race sparingly). Strong teams fill
  the big meets; everyone else builds around them.
- **Schedule Builder (Week 1).** A drop-down for each week shows every meet's
  cost, distance, bus or flight, whether the course is ⚡ fast or 🐢 slow, and
  the field size against its cap. A budget bar explains your number, and a
  **Meet Browser** shows who's racing where. Filter by division, show only
  meets with ranked teams or conference rivals, and enter a meet with one tap.
  Finalize 3–7 meets.
- **Nationals individual bids.** Every top-10 finisher at each regional goes
  to Nationals, with their team or individually if the team missed the field.
  At-large individual spots go to the best placers just outside the top 10
  (DI 6, DII and DIII 5). If an injury scratches a qualifier, it now shows up
  in the news.
- **Job offers wait a week.** The Available Jobs popup appears on the advance
  from Week 16 into Week 17, so you get the awards week to look over the
  nationals results first.

## Version 14.6 — One Clean Look Across Every Screen

- **Every screen title is its menu label** (Dashboard, Schedule, Training,
  Portal, Race Center, …) with a muted context line beneath — the season, a
  count, the meet's name — and no stray emoji.
- **Section labels** (the same small uppercase style as the sidebar) group the
  long screens: the Dashboard (This Week · Program · Season · Squad · Latest
  News), My Program, Schedule and Training. A section with nothing in it this
  week hides itself.
- **Cleaner columns everywhere.** Rank-style columns stay narrow, the name
  column takes the slack, numbers right-align in tabular figures, and headers
  share one style. The poll folds its movement arrow into the Rank column; the
  Recruiting board loses its blank first column; Save / Load actions no longer
  run off the edge (they stack on phones).
- **Awards and Champions, rebuilt.** History → Awards, History → Champions and
  News → Awards share one set of honor tiles (label, avatar or team colors,
  name, school): Men and Women side by side, All-Americans as numbered cards,
  and the regional / conference results as tidy tables (one row per
  region or conference) instead of crowded right-aligned lines.
- **Player profile tidy-up:** the fatigue / sharpness / morale / fitness bars
  use the stat-tile label style, side-by-side panels line up, and labels no
  longer wrap mid-word.

## Version 14.5 — Fast & Slow Courses, Weather, 1 km Splits & the American Rivers

- **Fast and slow courses.** Every course has a fixed speed — **⚡ Fast**,
  **Average** or **🐢 Slow** — set by its terrain: flat, low-altitude courses
  are the fast ones; genuinely hilly or high-altitude courses are slow. Home
  courses now span flat PR courses to hilly grinds, and the speed tag shows on
  the Schedule, Race Center, Dashboard and Course Records (with a sortable
  Speed column). Times differ clearly from course to course: elevation counts
  by the foot, so a 7,000 ft course is far slower than a 4,000 ft one.
- **Course terrain stays the same every year.** A course races on identical
  hills and elevation every season (the old ±4 yearly hill wobble is gone, and
  a course already in your record book keeps its stored profile).
- **Weather changes year to year — and it matters.** Each season brings its own
  autumn (warm or cold, wet or dry, windy or calm), shifting every meet's
  forecast. Wind beyond a breeze, rain, and **mud** (worst on the hills) now
  slow times, alongside heat and cold. The footing (firm / soft / muddy) shows
  in the forecast and in the conditions stamped on a course record.
- **True 1 km splits.** Race Center splits are per kilometre (1k, 2k, … — a
  partial final leg shows as the finish) instead of the old 0.67/0.83 km legs.
- **Clear Inbox notifications.** A ✕ on every item, **🗑 Clear all** (or
  **Clear shown** for the current filter, with a confirm), and a Clear button
  on the Dashboard's Inbox card. "Needs you now" decisions stay until handled.
- **The American Rivers Conference joins Division III**: Wartburg, Luther,
  Loras, Coe, Central (IA), Simpson, Dubuque, Buena Vista and Nebraska
  Wesleyan — real campus cities, the DIII Central region, its own conference
  championship and awards, and every division/conference filter (World,
  History leaderboards, Rankings, News). Existing dynasties gain the
  conference on load; it races from the next season.
- **Cleaner menu.** The sidebar and the phone's More sheet are grouped into
  This Week · Team · Program · League · Game.
- **Dashboard cleanup.** The Week 1 season-setup checklist sits at the very top
  of the Dashboard all of Week 1 and disappears once setup is confirmed. The
  Trophy Case tile and the Coach's Desk card are gone, and the Pack Report
  drops the broken "Pack in field" stat.

## Version 14.4 — Sim to a Date, the Inbox, Difficulty & Real NCAA Selection

- **Sim to a date.** The ⏩ menu in the top bar (the ▾ beside Sim to Race)
  sims to the next race, Conference, Regionals, Nationals, the awards week,
  Signing Day or next season. It stops at the **start** of that week so you
  still make the call, never skips a new season's Week 1 setup, and — with
  "Stop when something needs me" on — stops early for a 4+ week injury, the
  job market opening, a firing, or your assistant leaving. A **Sim Report**
  then shows why it stopped, what needs you, and every race you ran.
- **The Inbox.** One place for every decision: a live **Needs you now** list
  (training, recruiting, the Week 1 checklist, job offers, an empty assistant
  chair, roster cuts, portal departures) above a saved feed of injuries,
  commits and decommits, race results, the portal opening, Signing Day,
  Selection Day, the job market and the Hot Seat. Filters, mark read, and an
  Open button that jumps to the right screen. Unread counts sit on the top bar
  and the sidebar; the Dashboard shows the top items.
- **Difficulty settings** (⚙️ Settings): CPU recruiting strength, injury
  frequency (0 = none), Hot Seat patience (2–6 seasons before a firing), CPU
  athlete development and prestige volatility — with Rookie / Normal /
  Veteran / Legend presets. All are wired into the engine; Normal plays
  exactly as before.
- **Light theme and text size**, per dynasty (the menu remembers the last look).
- **Real NCAA at-large selection (Kolas).** The top 2 per regional qualify
  automatically; at-large bids then go one at a time to whichever region's
  best remaining team has the most **Kolas points** — wins this season over
  teams already in the field — recounting after every pick. **Rankings →
  🎟 Selection** shows the picks in order, the first teams out, and (before
  regionals) an At-Large Watch with your Kolas résumé.
- **Real DI individual qualifying.** From each of the 9 regionals, the first
  4 finishers from non-qualifying teams advance — if they finish in the top
  25 — plus 2 national at-large individuals (the best regional placers who
  missed the cut): 38 per gender. Marked 🎟 IQ / IQ·AL in the results.
- **Pack stats.** Every team score carries its 1–5 gap and top-5 average.
  Race Center adds a **Pack Report** (gap, average, and a strip placing each
  scorer); result tables show a 1–5 Gap column,
  colored against the rest of the field.
- **Fix: the Available Jobs popup appears once.** It opens right after the
  national meet (when the broadcast ends, or when you leave the Race Center)
  and never again that offseason. Turning offers down now really closes the
  market for the cycle, and that choice survives a reload.

## Version 14.3 — Faces Everywhere, Team Wins & Summer Breakouts

- **No more win-loss records.** The dual-meet W–L ledger is gone from every
  screen — coach profiles, My Program, program history/records/statistics,
  school cards, GOAT lists, leaderboards (Win% columns removed), the coach
  registry, the dashboard, the Available Jobs popup, and the save lists.
- **Team wins.** Coaches now track **team wins** — meets their men's or
  women's team won outright. Shown on every coach profile, on My Program, and
  on the Load Dynasty / Save screens where the W–L used to be. (Counting
  starts with this version for existing saves.)
- **An avatar beside every name.** History (Champions, Awards incl. Coach of
  the Year, Records, GOAT lists, Leaderboards, Legends, Hall of Fame), program
  history and records, Course Records, the championship-team card, the coaching
  tree, the offseason report, and more. Names share one type style
  (`.person-name`) everywhere. Champions and Awards page eight seasons at a
  time, and their collapsed conference/regional lists render when opened.
- **Course Records cleanup.** Only search, division, and state filters remain
  (the gender, terrain, type, conference, and current-only filters are gone) —
  every course shows its men's and women's records side by side, and every
  record shows the year it was set.
- **Switchable training philosophy.** Like race philosophy, the training
  (coaching) philosophy can be changed any time on My Program. Each
  philosophy's choices now sit above its Strengths / Weaknesses.
- **Bigger offseason progression.** Summer growth is far more substantial and
  still driven by Work Ethic (a steep curve): 90+ grinders with headroom can
  jump +4/+5 overall, average workers gain +1/+2, low-effort athletes little.
  A per-summer cap prevents freak +15 jumps. Athletes reach their potential a
  year sooner, so world talent settles around ~50 overall instead of ~46.

## Version 14.2 — Update 20: The Newsroom, Season Predictions & Expectations

A media-and-accountability pass: the News screen becomes a proper newsroom,
every season opens with a projected outlook, and expectations now have teeth.

- **Records start blank.** No records are auto-generated at the start of a
  dynasty — not the all-time national marks, and not the per-course record book.
  Every mark is one a runner actually ran: the first athlete to race a distance
  sets its inaugural national record, and the first to race a course sets that
  course's opening mark. Men never race the 5K, so the un-settable men's 5K is
  gone from the record book entirely.
- **The News screen has three tabs.**
  - **News** — the running news log, as before.
  - **Awards** — the season's honors, filterable **National / Conference** and
    by division, with a conference picker. Conference awards and full
    **All-Conference teams** post right after the conference championships; the
    **All-America teams** post after the NCAA meet — all as clean, tappable
    player cards, topped by an original sports-talk recap written fresh each
    season.
  - **Teams to Watch** — the preseason outlook: each division's **predicted
    podium** and the **five runners projected to contend for the national
    title**, plus a **dark horse** and a **program on the rise**, as tappable
    team/player cards under an original sports-talk preview.
- **A Division I national title makes a coach's name.** The deepest field in
  the sport now moves a coach's reputation — and their own ratings — more than
  any other single result.
- **Expectations have teeth.** A program picked for the podium that falls short
  puts its coach on the hot seat, and repeated failures cost them the job — for
  the CPU **and** the player. A fired player isn't done: a rebuilding program
  gives them a fresh start the next offseason.
- **Expectations move every season.** Each preseason the athletic director
  sets a target finish for each squad from four things: last season's finish,
  the preseason poll, roster talent (the top seven by overall), and program
  prestige. A breakthrough raises next year's bar and a rebuild lowers it. The
  Dashboard shows the target and what set it, and the hot seat judges each
  season against it. Nobody is expected to live in the bottom 35% forever.
- **Rising programs are protected.** A season that beats expectations never
  heats the seat. Below 75 prestige, missing a pundit podium pick in a season
  that beat expectations is waived. Putting a squad in the division's final
  Top 25 when far less was expected cools the seat to Stable.
- **First-season athletes are settled.** Every freshman, signee, walk-on and
  transfer reads Very Low transfer risk and never enters that season's portal.
- **Recruiting accountability for assistants.** A recruiting coordinator who
  fails to land a class up to the program's standard several years running can
  be let go.
- **Available Jobs popup.** When the coaching market opens each offseason, a
  full-screen picker presents every open chair — team crest, the kind of move
  (Step up, Lateral, Dream job…), division & conference, season record, the
  school's **interest** in you (your hiring chance), and Program Rating —
  sortable by rating, interest, record, or name. Tap an offer to expand a
  side-by-side comparison with your current program (prestige, roster
  strength, final national ranks, budget, facilities, academics, titles, and
  the finish the AD will expect) plus a plain-language **Why take it / Why
  stay** list. Your current program is shown for reference; a dedicated
  **Turn Down Offers** button recommits you and closes the market for the
  cycle, and **Decide later** leaves the offers open on the Dashboard.
- **Coaching philosophies show their trade-offs.** Every training and race
  philosophy now lists its concrete **Strengths** and **Weaknesses** (e.g.
  High Mileage: biggest Stamina boost, but the most fatigue and injury risk)
  — on the coach-creation cards, the career summary, the My Program screen
  (including the race philosophy you currently run), and the assistant's
  training view.
- CPU head coaches and assistants keep upgrading their craft ratings on the
  same success-driven schedule the player does.

## Version 14.1 — Update 19: DNF Races, Scouting Economy & Coaching Loyalty

A realism-and-quality pass across race day, recruiting, and the coaching
carousel.

- **Runners can DNF.** A small, conditions-driven slice of the field now fails
  to finish — a fall or rolled ankle, sudden illness, or a catastrophic bonk
  deep in the red. DNFs are rare on a temperate day and climb sharply in
  dangerous heat, hit the beaten-up and fragile hardest, and are listed at the
  bottom of every result with no place and no time. A DNF scores nothing and
  does **not** count toward a team's five — so losing a runner mid-race can
  knock a squad out of the team standings entirely. A physical mishap can leave
  a short injury; the athlete's race log keeps the DNF forever.
- **Watch Race is scouting legwork, not a budget line.** The scouting trip now
  costs **2 recruiting points and no money** (was 3 points and $500). Its big
  fog-lifting scouting reveal is unchanged — it's simply no longer a drain on
  the recruiting budget.
- **Coaching loyalty: once you leave, the door closes.** A coach who leaves a
  program — for a bigger job, a promotion, or because they were let go — is
  **never re-hired by that same institution**. Assistants only move when a real
  opportunity opens elsewhere, and a program that loses its coordinator can no
  longer see them turn up on next season's hiring board (a per-program
  former-staff ledger enforces it for the player's staff pool and the whole AI
  carousel alike). The player's own dynasty is exempt — returning to an old
  program is always the coach's choice to make.
- **Race-day conditions advisory.** The dashboard's Next Meet card now flags a
  hot forecast (elevated fade and DNF risk — bring fresh legs), plus lighter
  heads-up notes for frigid, very hilly, and high-altitude races, so the
  weather that's baked into the schedule is something you can plan around.

## Version 14.0 — Update 18: The Course Records System

Cross country is run on named courses, not tracks — and no two are alike. A
brutal, hilly farmland course and a flat, fast championship course produce
completely different times, so this update gives **every course its own record
book**, tracked independently within each dynasty.

- **Every course has a record.** Each course keeps separate men's and women's
  records — by distance — with the holder, school, division, season, meet, and
  the conditions the record was set in (wind, temperature, dry/wet, terrain,
  altitude). Records are **never** compared across courses by raw time; a 23:30
  on one course is not "better" than a 24:00 on another. Each stands alone.
- **A living, dynasty-specific record book.** New dynasties open with realistic
  historical baselines on the real NCAA championship venues and famous
  invitational courses; every program's home course seeds its own baseline the
  first time it hosts. From there each save writes its own history — a record
  holds until an athlete actually runs faster on that same course.
- **Breaking a record is rare and notable.** After every race the field is
  compared to the course record. Performance is shaped by ability, fitness,
  fatigue, weather, terrain, altitude, race tactics, and development — so a
  very strong athlete only occasionally threatens a record, and breaking one is
  a genuine accomplishment. A new record fires a **🏆 NEW COURSE RECORD**
  notification, joins the athlete's résumé and the school's history, and is
  stamped with the season and meet.
- **Course Records page.** A dedicated screen to browse every course, filterable
  by division, men/women, state, terrain, conference, championship vs regular
  season, and current-records-only. Every course opens a profile: location,
  terrain, altitude, the men's/women's records with their conditions, and the
  full **record history** — every time the record has fallen, newest to oldest,
  preserved forever.
- **Records everywhere.** Race results mark record runs with **CR** (course
  record) and **NCR** (new course record). Course profiles across the game show
  their records; clicking a record opens the athlete. Athlete profiles show a
  **🏆 Course Record Holder** accolade listing every course record held; program
  histories track course records held, currently held, and the most held at one
  time. Course records contribute to a résumé — but national and major
  championships remain the true measure of all-time greatness.
- **A livelier coaching carousel.** The offseason job market now maintains a
  realistic floor of open head-coaching chairs every year (weighted toward
  struggling programs and veterans stepping down), so there are always genuine
  moves to consider — and more first head-coach chances for a rising assistant.

## Version 13.0 — Update 17: Recruiting, Eligibility, Race Simulation, Prestige & UI Overhaul

Realism across the board: mileage, eligibility, recruiting strategy, famous
meets, course-driven race simulation, and a prestige economy that finally
breathes.

- **Gendered mileage capacity, fixed.** Men now tolerate more weekly volume
  than women — typical men absorb 65-90 mpw (durable 90-110, exceptional
  110-120), women 50-75 / 75-95 / 95-105. Durability is still the dominant
  driver, with fitness, recovery state (fatigue), and injury history all
  shifting each runner's safe limit; gender only sets the baseline and the
  absolute ceiling.
- **Accurate NCAA eligibility per division.** Division I runs a five-year
  clock with **five seasons of competition**; DII and DIII run four-in-five
  per their regulations. Seasons in which an athlete never races no longer
  burn eligibility (the clock still ticks), redshirts work as before, and
  transfers retain their remaining seasons. Every athlete profile shows
  remaining seasons, academic year, redshirt status, and when the clock
  expires.
- **Sway rebuilt as a genuine flip attempt.** Sway now exists ONLY for
  recruits committed to another school, and only when your program holds a
  real (10%+) commitment chance. Each attempt lands ~35% of the time — a
  success flips the commitment on the spot; the previous school loses the
  pledge immediately. Recruiting rating, the assistant's recruiting craft,
  and the relationship nudge the odds, repeats get harder, and a flip is
  never guaranteed. CPU staffs take the same shot.
- **Top-9 interest rankings with rank-based signing odds.** Each recruit's
  board now shows nine ranked schools, and when recruiting closes the final
  ranking decides the signature: 1st ≈ 40%, 2nd ≈ 25%, 3rd ≈ 15%, then
  10/5/3/1/0.5/0.5%. Finishing first finally pays the way it should.
- **Recruit personality drives action effectiveness.** Academics-first kids
  shrug at the campus tour but lean into the classroom pitch; title-chasers
  hear winning programs louder; impact recruits light up at early playing
  time; homebodies melt for the local in-home visit; culture/family kids
  bond with coaches who genuinely connect; development believers want the
  facilities and the coach who improves runners. Every action's value is
  now dynamic, not static.
- **CPU assistant coaches spend their points.** AI assistants bank a share
  of the program's résumé points and spend their whole balance every season
  — recruiting-focused assistants sharpen Recruiting, training-focused ones
  Training, weaknesses get patched — so elite staffs grow visibly stronger.
- **UI: Shop moved between News and Save/Load** for cleaner navigation.
- **Championship history names the coach.** Conference, regional, national,
  and individual title entries all display Season · Championship · Coach ·
  Program — stamped going forward and reconstructed from the head-coaching
  ledger for old saves.
- **Archive adds Regional Champions.** Every region, every season — team and
  individual — now appears in the Champions archive alongside conference and
  national champions.
- **Coach Timeline fixed.** Every program's complete head-coaching history:
  name, years, record, conference/regional/national titles, Coach of the
  Year awards, the prestige reached, and the reason each tenure ended
  (retired, fired, left for another program…). Every former coach stays
  archived forever.
- **The famous-meet database.** Cowboy Jamboree, Crimson Classic, Panorama
  Farms, Roy Griak, Joe Piane, Paul Short, Nuttycombe, Gans Creek, Chile
  Pepper, and Pre-Nationals — each with its real location, course, altitude,
  hilliness profile, and prestige tier, displayed at meet selection.
- **Courses shape the race.** Flat courses race fast with lower fatigue;
  rolling courses cost a little; hilly courses are significantly slower and
  more tiring — and hill specialists with strong endurance outperform
  expectations on them. Altitude bites: high-altitude meets slow everyone
  and add fatigue, altitude-trained programs carry a much smaller penalty,
  and altitude-trained athletes racing at sea level cash a modest bonus.
- **Invitational balancing.** Elite invitations go out on merit (prestige +
  current poll) and are dealt across the weekend's named meets, so the
  contenders spread out — only the biggest fields occasionally draw nearly
  every title threat. The elite prestige bar dropped a notch, and any top-25
  team qualifies regardless of brand, so risers break in years sooner.
- **Prestige rebalanced.** Conference titles, regional success,
  All-Americans, and title contention move prestige quickly; multiple poor
  seasons compound into real decline; blue-blood inertia fades within a
  handful of bad years; and new powers can climb into prominence within
  several strong seasons — while the very top stays stable, with only a few
  true perennial powers at a time.

## Version 12.3 — Update 16: Assistant Coach Mobility & Transfer Portal Competition

The coaching carousel comes alive and the transfer portal becomes a true
offseason battle — two systems that now feed each other into major offseason
storylines.

- **Your assistants can leave — even for head jobs.** Player assistants no
  longer sit stuck forever. They're candidates on the open carousel like
  everyone else: if a program judges your coordinator the best fit for its
  head-coaching vacancy (or a bigger assistant seat), and their ambition says
  go, they're gone. No special protection. Losing a great assistant genuinely
  matters — recruiting pull, development, and chemistry all change — and the
  seat stays **open** until you hire a replacement from the pool.
- **Hidden coach ambitions.** Every coach carries a private motivation —
  **Career Builder, Loyal, Recruiter, Builder, Prestige Chaser, Money
  Focused** — that shapes when and where they chase the next job. A Career
  Builder jumps at the first head chair; a Loyal grinder stays a decade; a
  Prestige Chaser holds out for a blue blood.
- **Coaching trees form naturally.** Assistants build reputation from
  conference and national titles, team improvement, athlete development,
  recruiting classes, portal wins, **producing All-Americans and national
  champions**, and years of experience — then step up to run their own
  programs, hire the next generation, and the cycle repeats over decades.
- **A real hiring pool.** When you need an assistant, the shortlist is
  varied and specific — a young up-and-comer, a seasoned veteran, a former
  head coach, a decorated DII/DIII assistant, or a retired athlete entering
  coaching — each with a real background and career history, never a generic
  name.
- **The CPU fully works the portal.** Nearly every impact athlete is now
  contested. Elite/All-American-caliber transfers draw **10-15 school bidding
  wars**, good transfers 5-10, average 2-6, depth pieces 0-3. Programs recruit
  on **roster need and program identity** — contenders chase immediate
  contributors, developers chase high-ceiling projects, rebuilders chase
  youth, distance programs value the aerobic engine, kick-based teams value
  speed. Down-year and coaching-change programs attack the portal hardest.
- **Portal storylines.** The top uncommitted transfers become national news
  ("the #1 transfer remains unsigned", "eight schools are pursuing the former
  NCAA champion").
- Validated by `tests/test-update16.js`, and the 40-season balance sim
  confirms the player still lands 3-6 transfers per cycle while star-transfer
  suitors climb to ~9 on average.

## Version 12.2 — Update 15: Transfer Points, the Sway Edge & the First-Season Tutorial

Recruiting and the transfer portal rebalanced around player skill, plus a
full onboarding experience — all iPhone-ready.

- **Transfer Points (Campus-Dynasty-style portal).** Every portal window
  your program earns a points budget from **prestige + your recruiting
  skill** (a high-caliber program with an elite recruiter earns ~300).
  Open any portal athlete's pursuit profile and **slide points onto
  them**: enough points **locks the commit at 100%**, or divide the budget
  across several targets and take your published odds when the window
  closes. Win a national title and next window's budget grows; a genuinely
  poor season shrinks it.
- **Live bidding wars.** Top transfers draw ~5 pursuing schools; the
  pursuit profile shows every school in the race and its live win
  percentage. A max-level program that fits an athlete locks even a star
  for ~1/3 of its budget — a mid-major must empty the tank for the same name.
- **Transfer preferences.** Portal athletes show what they're looking for
  (racing time, a contender, closer to home, academics, development, NIL,
  culture, facilities); every preference your program matches lowers their
  lock cost, so the right fits come cheaper.
- **Sway is now the player's closing weapon.** The human coach's Sway pitch
  succeeds ~80-92% (CPU staffs stay modest), swings more interest per
  success, almost never backfires, and each success banks lasting commit-math
  momentum — the tool that lets a blue-blood player close five-stars while
  keeping recruiting hard.
- **Preferences weighted in regular recruiting.** The visible school-size
  preference now genuinely matters (it previously did nothing), and climate
  preference carries more weight.
- **First-season tutorial.** A new dynasty opens on your coach's origin
  story, then offers a skippable step-by-step walkthrough (recruiting,
  training, race weeks, the portal, where everything lives) plus one-time
  tip banners on every screen during your first season only. It never
  appears again for successor coaches in the same dynasty.
- **Action tooltips.** Every recruiting action button explains what it does.
- Balance-validated with a **40-season stress sim**
  (`tests/test-update15-balance.js`): a blue-blood player lands 3-6
  transfers per cycle and genuine top-5 classes, while CPU powers still win
  their share of titles. (Re-baselined in November 2026: as world talent
  has risen, the same budget buys about two star locks per cycle; see
  `docs/CODE-REVIEW-2026-10.md`.)

## Version 11.2 — Update 14: Full iPhone UI Redesign

The whole interface now works like a native iPhone game — every gameplay
system is untouched; every screen was re-laid-out for a phone.

- **Bottom tab navigation.** On phones the sidebar is replaced by an
  iOS-style bottom tab bar — Home, Team, Train, Recruit — plus a **More**
  sheet that opens every other screen (Schedule, Race Center, Rankings,
  Portal, My Program, History, World, News, Save/Load) in one tap. The
  desktop sidebar layout is unchanged.
- **Cards instead of wide tables.** The roster, recruiting search/board,
  transfer portal, world browser, and schedule render as tappable cards on
  phones — athlete cards show class, overall, potential, fitness, fatigue,
  and morale with the captain/redshirt/cut actions right on the card;
  recruit cards show stars, rank, scouted overall, interest, distance, and
  commitment status. A sort dropdown + direction toggle replaces column-header
  sorting; search still works everywhere.
- **Touch-first controls.** Finger-sized buttons (44px tap targets), big
  slider thumbs, 16px inputs (no iOS zoom-on-focus), collapsible filter
  menus on Recruiting, horizontally scrollable pill tabs, and no
  hover-dependent interactions.
- **Bottom-sheet dialogs.** Every popup (athlete/coach/school profiles,
  recruit cards, meet results, confirmations) slides up as a full-width
  sheet that always fits the screen and scrolls internally.
- **Compact topbar.** Date + phase, the weekly flow strip, and a compact
  Advance/Race button in two tidy rows on phones.
- **Race Center on mobile.** Stacked layout with the live leaderboard and
  team scores directly under the race strip, bigger rows, and the feed below.
- **No horizontal page scrolling anywhere.** Remaining data tables trim
  secondary columns on phones or scroll inside their own container.
- **Custom league from a URL.** The Custom League editor can now load a
  league JSON straight from a link (in addition to paste and file import).
- **Rounder coach polos.** The polo silhouette got rounder shoulders and a
  curved collar.
- Performance: capped mobile list sizes, `content-visibility` on card
  lists, momentum scrolling, and reduced-motion support.

## Version 11.1 — Update 13 (second wave): CPU Coach Progression, Avatar Wardrobe & iPhone Groundwork

- **Championship results, decluttered.** The gold row/text highlighting is
  gone from championship meet results — honor earners are now denoted purely
  by their award emoji (🇺🇸 All-American, 🏅 All-Conference), everywhere
  results are shown.
- **CPU coaches use upgrade points.** Computer coaches now bank coach
  upgrade points from the exact résumé lines the player earns — conference,
  regional, and national titles, individual national champions,
  All-Americans, top-10 recruiting classes, and beating preseason
  expectations — and auto-spend them at the same +1-per-point rate,
  favoring their archetype's signature rating. Rival staffs genuinely grow
  with sustained success.
- **Avatar fixes & wardrobe.**
  - Fixed the bugged female hair styles that rendered in front of the face
    (braid strands ran down the middle of the face; the curly style's puff
    hung over the eyes). Curly/afro styles now hug the crown for men too.
  - **Coaches wear polos** now, like real XC coaches — collar, placket and
    all — replacing the blazer-and-tie. The coach creation wizard gains a
    **Polo Color slider**.
  - No polo or singlet color can blend into the dark UI background — both
    palettes are curated bright.
  - **Singlet straps go over the shoulders** like a real race kit, with a
    scoop neck and contrast trim, instead of floating below bare shoulders.
- **iPhone groundwork.** The game is now installable as a full-screen,
  offline-capable web app (manifest, app icons, service worker, iOS meta
  tags, notch-safe layout, touch-friendly taps), and the repo carries the
  complete **Capacitor** scaffolding (`capacitor.config.json`,
  `npm run ios:add`) to wrap the exact, feature-complete game as a native
  iOS app. The step-by-step App Store path — what to install, what it
  costs, how review works — lives in [`docs/APP-STORE.md`](docs/APP-STORE.md).

## Version 11.0 — Update 13: Balance, Realism, Coach Progression & Training Overhaul

A tuning-focused update that refines nearly every existing system so they
interact more believably. The goal: national championships stay *hard* to win,
sustained dynasties feel *earned*, no single strategy dominates, and every
coaching decision matters over decades of play.

- **Coach reputation, rebalanced.** Reputation now reflects *sustained*
  excellence, not a couple of good seasons. Titles, podiums, top recruiting
  classes, Coach-of-the-Year awards, development, and long-term consistency
  drive it; simply existing barely moves the needle, and each rung toward the
  top is harder to climb. Reaching **Legend** as a head coach now takes
  decades; the assistant ladder (**Unknown → Local Recruiter → Respected
  Assistant → Elite Assistant → National Recruiter → Legend Assistant**)
  realistically takes 15–25 successful seasons.
- **Coach upgrades.** 1 upgrade point now buys **+1** to a rating (was +2), so
  overall pacing stays balanced against the slower reputation curve.
- **Hot Seat with a clock.** Once a coach is genuinely on the Hot Seat a
  counter starts — **three consecutive Hot Seat seasons and they're fired, no
  exceptions.** Good seasons ease the pressure gradually; the player always
  sees exactly where they stand (a "Year X of 3" countdown on the profile).
- **Facility maintenance.** Facilities now slowly decay — a point every few
  years — so programs must reinvest. Upgrades easily outpace the wear, and a
  generous floor means no program is ever punished into ruin.
- **Recruiting depth.** The transfer portal provides less free talent
  (entries throttled to ~75%). A new **"Wants to play for an elite coach"**
  recruit motivation makes coach reputation a decisive draw. A new recruiting
  action — **Sway ($5,000)** — nudges the momentum of a recruit already
  considering you (needs modest interest and a real commitment chance); it can
  boost interest, warm the relationship, do nothing, or occasionally cost a
  little momentum. It is *not* a commitment flip.
- **Training overhaul.** A new **Double Threshold** workout (≈2× a tempo's
  benefit at interval-level fatigue, higher injury risk if overused). The
  **Build phase** advice and evaluation now agree — "2–3 quality sessions plus
  the long run" is rewarded, not penalized. A mandatory **postseason recovery
  week** after Nationals (skip it and development stalls and durability slips),
  then track-prep quality. **Reset Ideal Training** generates a smart,
  phase-appropriate default (customization intact). Easy runs are a touch less
  tiring, women scale to ~60 mpw vs men's ~75, and each training philosophy
  now handles its signature work (double thresholds for Norwegian, big weeks
  for High Mileage, etc.) with a little less fatigue. Smart, long-term workload
  management slowly builds durable runners; injuries chip away at durability.
- **Smarter CPU.** Elite staffs periodize intelligently, work double
  thresholds when appropriate, bank the postseason recovery week, scale
  mileage by gender, and selectively use Sway; weaker staffs make mistakes.
- **GOAT weighting.** Division I accomplishments carry slightly more weight
  than DII, which edge DIII — noticeable but not overwhelming, so dominant
  lower-division careers still rank among the all-time greats.
- **Profile & UI cleanup.** Coach profiles gain a chronological
  **Championships** section; athlete profiles group accolades logically
  (National / Regional / Conference / Academic / High School). **Coach of the
  Year** now goes to a dominant team *or* a drastic overperformer. Meet results
  opened from the Schedule now have **Men / Women tabs** — both squads are
  fully viewable.

## Version 10.0 — Update 12: Living History & Legacy System

The history of the universe comes alive. Every championship, award, and
career is now a permanent, explorable part of a decades-deep record —
great athletes, coaches, teams, and programs are remembered forever, while
average competitors quietly fade after graduation.

- **GOAT Lists (History → 🐐 GOAT Lists).** Four dynamic, weighted
  all-time rankings — **Greatest Athlete, Coach, Program, and Team** —
  recalculated every offseason over the complete historical record and
  capped at the top 40. Scores are *weighted legacy* scores: national
  championships dwarf conference hardware, and major honors dwarf minor
  ones. **Greatest Team** works differently — only national champions
  qualify, then dominance decides (team rating, race performance, margin of
  victory, team score, strength of field), so legendary *teams* stand apart
  from legendary *programs*. The old Coaches tab now lives here.
- **Legacy Leaderboards.** Fully sortable, searchable historical
  leaderboards for programs, coaches, and athletes — every column sorts
  ascending/descending, with division and conference filters.
- **Clickable profiles everywhere.** Every athlete, coach, and program name
  — in meet results, rankings, records, champions, awards, the GOAT lists,
  and program pages — opens the right profile, including **graduated
  legends** via a permanent legend card that survives long after the live
  athlete has left the world.
- **Program History Expansion.** *My Program → History* becomes a complete
  archive: team & individual national champions, conference & regional
  titles (team and individual), and a full coach timeline with records,
  titles, and achievements — all auto-updating after every season.
- **Program Records & School Hall of Fame.** Every program tracks its own
  all-time records (most titles, longest streaks, best coach, best athlete,
  and more) and inducts only its historically significant careers into a
  school Hall of Fame with legacy scores.
- **Notable People system.** History keeps the significant, not everyone.
  The coach registry sheds brief, unremarkable careers a few years after
  they end; only champions, award winners, long tenures, and exceptional
  winners persist. Undecorated athletes fade from the databases after
  graduation.
- **Quality-of-life & fixes.** Quick-set **+10 / −10 mileage** buttons on
  the training planner; some transfer-portal athletes now go **unpursued**
  by rival programs (uncontested depth for an alert coach); and a bug fix
  so **D1 & D2 regionals race the 10K** (men) while **Pre-Nationals races
  the 8K**.

## Version 9.0 — Update 11: Recruiting Balance & The Healthy Ecosystem

Recruiting rebalanced across all three divisions, a second recruiting
window every summer, hidden gems worth hunting, and a coaching carousel
that respects a handshake.

- **Every school recruits to real need — quality over quantity.** A
  program recruits to fill its *genuine* roster holes (open spots plus a
  modest allowance to upgrade past weak, replaceable underclassmen), never
  a flat quota. A blue blood with a full, strong roster signs a **small,
  elite class**; a rebuilding program or one with bad juniors recruits
  aggressively. No program signs 20 kids it will only cut — offer caps are
  tight and scale with prestige (strong programs land nearly every offer),
  so a class you sign is a class you keep. The national pool is right-sized
  to the 727-program world — **3,000 per gender (6,000 recruits)**: enough
  that every school fills its class with real recruits, with a realistic
  unsigned tail, and lean enough that the talent pool never waters down.
- **Class rankings reward talent, not volume.** A recruit's worth to a
  class rises steeply with star rating, and extra signees count with
  diminishing weight — so **three 4-stars outrank eight 3-stars**, and a
  compact haul of blue-chips beats a big class of role players. Landing a
  stud is what moves you up the board.
- **Recruits distribute like real kids.** Lower-rated recruits weigh the
  school down the road and the chance to actually race far more than a
  brand name; a real slice of every class (mostly 2–3★, some 4★)
  actively **prefers the DII/DIII experience** and will pick a strong
  small program over a Division I bench — discoverable through scouting
  as the "small-school" motivation. Programs recruit to their identity:
  volume staffs hunt aerobic engines, speed staffs hunt the kick, and
  graduation holes drive the board.
- **The summer transfer window.** Division I cut day now feeds a real
  second market: every roster cut (walk-ons included) enters a portal
  window across Summer Training **weeks 1–3, exclusive to DII and DIII
  programs**, who aggressively evaluate every available body — roster
  shortages, playing time, distance from home, program fit, and coaching
  stability all matter. Former DI athletes become impact runners a level
  down; nobody vanishes from the sport unclaimed.
- **Diamonds in the rough.** 3–7% of every class hides an elite ceiling
  behind modest stars and rankings. Scouts see a believable (wrong)
  potential; the tells — huge work ethic, coachability, consistency,
  late growth — surface only as soft scouting notes that plenty of
  ordinary grinders also earn. Finding one is the payoff.
- **Class rankings take any signees.** A single signee of any star level
  puts a program on its division's recruiting board — no star threshold.
  DIII boards are fully populated, and low-star classes rank.
- **An intimate portal again.** The fall transfer portal reverted to
  **2–4 pursuing schools per athlete** — top programs still chase the
  top names and small programs the overlooked, only the market size came
  back down.
- **Your pursuit is a real edge.** Chasing a transfer in person now
  matters: you can work up to **6 targets at once**, and an athlete
  genuinely prefers the staff recruiting them hardest — so you reliably
  land the roster help you focus on, while a true star still forces a real
  fight against the blue bloods. The portal also shows each athlete's
  **remaining eligibility** — the seasons they'll actually give your
  program, since transferring uses a year (they move up a class).
- **The carousel respects a handshake.** Accepting any coaching job
  immediately clears every remaining offer, closes the market to you for
  the rest of that offseason, and the accepted chair is final for the
  season. Passed-over schools keep searching and fill their vacancies
  with other candidates; next offseason opens fresh. And the DIII
  assistant climb is real: lower-division recruiting résumés carry more
  weight, and summer-window signings build a small-school recruiter's
  reputation.

## Version 8.0 — Update X: Recruiting Realism & The Living Transfer Market

The recruiting world wakes up: real bidding wars in the portal, a fully
populated Division III, one recruiting economy for humans and CPUs alike,
and no recruit ever left holding an offer nobody honored.

- **Transfer portal bidding wars.** CPU programs no longer stumble into
  the portal at random. Every staff evaluates each transfer against its
  own situation — prestige, roster holes, graduation losses, event needs,
  roster space, recruiting budget, timeline (contender vs. rebuild), and
  the staff's recruiting philosophy. Elite transfers now draw **9–10+
  pursuing schools** and let the market develop before choosing; mid-level
  athletes draw a handful of genuine fits; overlooked runners still hear
  from the programs where they'd matter. The winner skews toward the best
  recruiter and the best program at the table.
- **One recruiting economy for everyone.** CPU schools and Auto
  Recruiting now play by the player's exact rules: the same weekly
  recruiting points, the same yearly budget, the same actions with the
  same costs, gates, and effects. Auto Recruiting spends your real points
  and budget like a competent human assistant — it scouts, calls,
  hosts visits, and extends offers against roster needs until the class
  is filled.
- **Division III lives.** Nearly every D3 program (~95%+) now signs a
  class every year: needs-driven boards, budget-scaled activity, and a
  late-cycle scramble for overlooked recruits. And per NCAA rules, DIII
  programs now **Offer Roster Spots** — never scholarships — everywhere
  in recruiting, while DI/DII keep scholarship language.
- **Every offer gets an answer.** A recruit holding at least one valid
  offer always evaluates the field, ranks the schools, and signs before
  the cycle closes. Only recruits with zero offers go unsigned.
- **A 3,600-recruit national class.** The class grows from 2,400 to
  3,600 (1,800 per gender) so all 727 programs across three divisions can
  genuinely eat — while generational talents still arrive only every
  7–10 years.
- **Assistant careers accelerate.** Assistant reputation now grows from
  the things scouts actually notice: recruiting class rankings (a top-5
  DI class far outweighs a top DII or DIII haul), landing elite portal
  transfers, player development, team success, and conference/national
  titles.
- **CPU fitness management buff.** CPU staffs monitor squad fatigue and
  schedule real recovery weeks, rest struggling runners sooner, taper
  properly into conference and peak again for nationals — even weak
  staffs stop marching exhausted rosters into championship season.
- **Smarter roster building all around.** CPU boards track graduation
  losses, event balance, empty roster spots, redshirt-aware departures,
  and scholarship/roster-spot caps — programs recruit to a long-term
  roster plan, not just the best name available, and dynasties stay
  stable 40+ seasons (soak-verified).
- **The assistant job ladder.** Assistant seats now appear in the job
  market as genuine **step-up moves only**: a head coach grinding at a
  weak program (or sweating a warm seat) gets courted for an elite
  assistant post at a clearly better program, and a low-level assistant
  earns offers for bigger assistant jobs as their recruiting reputation
  grows — alongside their head-coach offers. The ladder runs through
  Division I: a DII seat is a rare flagship call, a DIII seat never
  comes, and no offer is ever lateral or a step down.

## Version 7.9 — Facilities That Matter & Success-Driven Fundraising

Eight decorative facilities become five that genuinely shape training —
verified by a full 100-season soak test.

- **Five living facilities.** 🏋️ **Weight Room** (injury prevention —
  strong bodies break down less), 🏥 **Rehab Center** (faster weekly
  recovery, shorter injury layoffs, less fitness lost while hurt), 🏃
  **Training Center** (development speed and fitness gains for the whole
  roster), 🏟 **Indoor Track** (speed sessions and race simulations
  sharpen more, and Speed develops faster from speed work), and 🎓
  **Alumni Center** (fundraising power). The dead weight — nutrition,
  locker room, altitude room, sports science lab — folds into them; old
  saves migrate automatically, and the facilities panel now states every
  implication on hover.
- **Fundraising follows success and size.** A booster push is now driven
  by how successful the program is (current poll standing, trophy case,
  prestige trajectory) and how big the school is (a power-conference DI
  university dwarfs a DIII college), amplified by the Alumni Center —
  from ~$5k for a struggling small college to $120k+ for a national
  power with a strong donor network. The yearly facilities-fund refill
  compounds with the alumni network too.
- **100-season soak test.** A new `tests/test-100seasons.js` simulates a
  full century (~9 minutes): world talent held flat all hundred years,
  injury/recovery rates stable, every chair and staff filled, every
  roster full and DI-capped, facilities intact, 100 champion years in
  the records, and the save round-trips cleanly.

## Version 7.8 — The Open Coaching Market

Job hunting becomes a real decision with real risk.

- **Every chair, every division.** The offseason dashboard now lists *all*
  open head-coaching jobs in the country — DI, DII, DIII — in one
  organized, scrollable market card. Nothing is hidden behind fit filters:
  the blue-blood dream job is on the board next to the rebuilding DIII
  program.
- **Interest is your chance.** Each listing shows the school's **Interest**
  in you (4–95%) — the literal percent chance an application lands the
  job, built from your reputation, program, results, and hardware against
  what the chair expects. Direct courtships (elite assistant posts,
  assistant promotions) show **Offer** instead and are yours to take.
- **Schools can go another direction.** Apply and fail the roll, and the
  school hires someone else on the spot — the listing greys out ("Went
  another direction"), the chair genuinely fills, and the door stays
  closed for the cycle. Each chair's search outcome is seeded, so
  re-clicking can never reroll a rejection. Rejections cost you nothing
  but the opportunity; your current job is safe.
- **Offseason only.** The market opens with the awards ceremony, moves
  weekly (new searches surface, other chairs fill behind the scenes — all
  in the news), and closes before the season begins. Nothing job-related
  renders on the dashboard in-season.

## Version 7.7 — Assistants That Matter & a Living Job Market

Assistant coaches stop being names on a door (spec Part 2, Sections 12-13 +
the expanded job market).

- **Real coaching value.** An assistant's ratings now feed the systems they
  should: **Dev** multiplies every athlete's weekly development (±12% at
  the extremes), **Cul** feeds squad chemistry, **Mot** lifts struggling
  athletes' morale (a checked-out assistant lets them stew), **Rec** adds
  weekly recruiting points — and powers CPU programs' pushes identically —
  and **Peak** contributes a quarter-weight to championship race-day
  sharpness. Elite assistants are genuinely worth chasing; poor ones
  noticeably underperform.
- **Full comparison profiles.** The Manage Staff panel now shows every
  craft that matters (Rec/Dev/Peak/Cul/Mot/Com/Eval with tooltips
  explaining exactly what each does), both philosophies, age, experience,
  career record, and reputation — plus a Profile button opening the full
  coach card for every candidate.
- **The unemployed pool is real.** Fired and displaced coaches stay in the
  ecosystem: when the pool has anyone, a genuine **free agent** — career
  record, stints, coaching tree and all — replaces one generated candidate
  on the weekly list, badged in the panel.
- **A living job market.** A strong résumé now draws up to **six** head-
  coaching offers across all three divisions in the first wave — and the
  market keeps moving all offseason: new openings surface week to week
  (looser fits included, so there are meaningful choices every cycle) and
  listed vacancies occasionally get filled behind the scenes, all reported
  in the news. Elite assistant posts for sitting head coaches remain.

## Version 7.6 — The Week 1 Administrative Phase

Week 1 becomes the season's front office (spec Part 2, Section 15).

- **The season-setup checklist.** A head coach's Week 1 runs through five
  required tasks on the Dashboard — review the offseason progression
  report, finalize the roster, finalize the schedule, settle the staff
  (keep the assistant or make the one offseason hire), and confirm the
  season setup. **Week 2 stays locked until the checklist is complete**;
  Sim to Race waits too. Assistants are never gated, and the checklist
  resets every rollover.
- **Finalized schedules.** Meet selection and the Pre-Nationals answer now
  live in Week 1 only: pick the slate, then hit **Finalize Schedule** to
  lock it permanently — the selection UI disappears for the season,
  leaving the clean finalized table. Advancing past Week 1 locks the
  slate regardless. Accepting the Pre-Nationals invitation drops it
  straight into the finalized schedule, with a clear ✓ Accepted state
  (no more dead buttons).
- **Division I roster limits.** DI programs carry at most **14 athletes
  per squad**. Enter Week 1 over the limit and the roster task blocks
  until you cut — the Roster screen gains a cut banner and per-athlete
  ✂️ Cut buttons, with overall, potential, class, work ethic, injury
  history, transfer risk, and stats all on hand for the decision. Cut
  athletes enter the portal and land at programs with room (a few walk
  away). **CPU Division I programs make the same intelligent cuts every
  rollover**. DII and DIII programs carry at most **24 athletes per
  squad** under the same rules (CPU trims at the rollover — walk-ons go
  first — a Week 1 cut task for the player, and the summer window never
  pushes a squad past 24).

## Version 7.5 — Live Team Score Projection Overhaul

Team scoring in the Race Center broadcast is now genuinely live (spec
Part 2, Section 17).

- **Every runner, every frame.** The projected team score is recomputed
  continuously from the current position of the entire field — finished
  runners by time, in-progress runners by actual distance covered from
  their real race splits — not from the eventual final order.
- **Real drama.** Standings surge, fade, and trade the lead naturally as
  the race unfolds; team rows carry movement arrows and point gaps back to
  the projected leader, and championship outcomes stay uncertain until the
  last scorers cross.
- **Your scoring detail, live.** A player panel under the board shows your
  projected finish and points, the five currently scoring (tagged ·live
  until they finish), your displacement runners, and the point gaps to the
  leader and the team chasing you.
- **Locked when it's real.** The board reads *Projected* until every
  counted runner (top seven of every scoring team) has finished — then it
  locks, flips to *Final*, and matches the official result exactly.
- **The staffing window** (Section 12 rule): assistant hires are an
  offseason activity — one hire per cycle, with the Manage Staff panel
  explaining the lock during the season. Coaches finish the season they
  signed on for; the CPU's assistant carousel already lives by the same
  yearly rhythm.

## Version 7.4 — High School Personal Bests & Prep History

Recruiting gets a stopwatch (spec Part 2, Section 16): every recruit now
carries an official **5K Personal Best**.

- **Realistic, separate distributions.** Boys' and girls' PBs are generated
  from distinct curves: the nation's elite run genuinely national-class
  times (low-14s / mid-16s) while development projects sit where you'd
  expect, with no artificial spacing — the record realm caps the front,
  believable prep times close the back.
- **Fast now vs. good later.** The PB correlates strongly with current
  ability (overall, stamina, threshold, VO₂ Max) plus race-day noise, but
  potential stays independent enough that a 16:40 kid can hide an elite
  ceiling — and a 14:30 phenom can be nearly a finished product. Balancing
  the stopwatch against the projection is now the recruiting craft.
- **Displayed everywhere.** A sortable 5K PB column on the recruiting
  board, the PB front-and-center on the recruit profile with class year,
  and a permanent **HS 5K PB** line on the college player card, forever.
- **Prep history that follows the athlete.** The best high-school senior in
  each of the 50 states earns a **State Championship** (🏵 permanent badge
  + accolade), NXN now stamps each top-30 **finish** on the athlete for
  life alongside the existing NXN Champion/All-American honors, and all of
  it survives enrollment, transfers, graduation, and the alumni ledger.
- Old saves get deterministic backfilled PBs for the in-progress class.

## Version 7.3 — Transfer Desire & the Transfer Risk Indicator

Transfer decisions become legible (spec Part 2, Section 14 core): every
athlete carries an internal Transfer Desire score — the exact same score the
CPU's portal entries roll against.

- **Five visible levels.** Every rostered athlete's profile now shows a
  **Transfer Risk** indicator — Very Low / Low / Moderate / High / Very
  High — and the roster gains a sortable Risk column. Graduating seniors
  show "finishing career" instead: they never enter the portal.
- **Click to understand.** Expanding the indicator reveals the concrete
  drivers: high risk lists what's pushing them out (poor coach
  relationship, limited development, no racing, injury frustration, a
  program that can't contend…); low risk lists the anchors keeping them
  home (excellent coach relationship, strong team chemistry, consistent
  development, championship contender, winning locker room).
- **New desire inputs.** Development stagnation (real headroom, zero
  growth) and a season lost to the training room now feed transfer desire,
  alongside the existing playing time, culture, morale, relationships,
  homesickness, academics, NIL, training fit, and championship factors.
- **The Zero Morale Rule.** An athlete at rock bottom now almost always
  enters the portal (92%). The only reprieves: an exceptionally strong
  coach or team bond, or a career already in its final season.
- **Program culture matters.** Strong-culture staffs, confident locker
  rooms, and contending programs actively suppress desire, so retention
  naturally varies by school — for the CPU exactly as for you.

## Version 7.2 — Offseason Progression Report & Coaching Logic Fixes

Part 2 of the master spec continues: visible summer development and a fairer
coaching evaluation (Sections 11 + Coaching Logic fixes).

- **The Offseason Progression Report.** Every returning athlete develops
  between seasons — track season, physical maturity, strength gains, aerobic
  development — and the dashboard now presents the full report ahead of
  Week 1: overall before → after for both squads, attribute by attribute
  (VO₂ Max, Economy, Stamina, Threshold, Speed, Consistency, Race IQ), with
  incoming signees tagged. The report persists in the save.
- **Work Ethic is the biggest driver.** Summer is unsupervised: elite
  grinders commonly jump several points while low-effort athletes barely
  move. Underclassmen grow faster than seniors on a realistic maturity
  curve, late bloomers still pop, and injuries or burnout can stall a
  summer entirely. Offseason film sessions also sharpen Race IQ and
  consistency for disciplined, experienced runners.
- **Hot Seat reset (bug fix).** Pressure no longer follows a coach to a new
  school: any job change — head or assistant, player or CPU — starts the
  seat at Stable, with expectations recalculated against the new program
  only. Reputation still travels.
- **Either-program expectations.** Schools now recognize success in either
  gender's squad: the better program carries most of the yearly evaluation
  and a nationally competitive team in either gender actively cools the
  chair. Real pressure only builds when both squads underperform together.

## Version 7.1 — Injury System Expansion: Injuries Shape Careers

Injuries are no longer a temporary absence — they are events a career
remembers (master spec Part 2, Section 10).

- **The layoff has real costs.** An injured runner's fitness bleeds far
  faster than a healthy athlete's (durability and the recovery center slow
  the slide), race sharpness deteriorates every week of the layoff,
  confidence sinks while unable to compete, and morale grinds down harder
  the longer the recovery drags on.
- **Nobody returns at peak form.** When an injury heals the athlete enters a
  visible **Recovering** phase — training quality is reduced, race sharpness
  can't fully peak on rust, and reinjury risk stays elevated — for several
  weeks (longer after longer layoffs) before they're back to full strength.
  Recovering runners can race, but on rebuilding-in-progress fitness,
  sharpness, and confidence. The roster, training planner, dashboard, and
  player card all show the phase and its countdown.
- **A permanent career injury ledger.** Every injury an athlete ever suffers
  is stamped into their profile with the year, week, type, and length — and
  long layoffs are flagged **MAJOR**. The player card renders the full
  history for life.
- **Repeated major injuries shape careers.** One major injury leaves almost
  no scar. A second slightly erodes the development ceiling and slows future
  progression; a third or more cause a noticeable long-term decline — in
  both weekly training development and offseason growth. Athletes never
  suddenly lose ability; their future improvement simply becomes smaller
  than projected, and the player card explains exactly how much ceiling the
  breakdowns have cost.
- **Durability is a genuine roster strategy.** Durable athletes get hurt
  less, recover faster, keep developing, and therefore reach higher
  long-term potential; injury-prone athletes are a real long-term roster
  risk worth weighing on the recruiting trail (Injury Resistance is
  scoutable on every recruit). CPU programs live under exactly the same
  rules.

## Version 7.0 — Update 6: Every Dynasty Tells a Story

Update 6 (the 6.0 master spec, Part 1) turns the game into a living world that
can span centuries: retirement starts the next generation instead of ending
the dynasty, coaching careers connect into family trees, training becomes a
periodized craft, and the CPU recruits and trains like it means it.

- **Legacy Dynasty Mode.** Retiring never ends the dynasty. A new offseason
  **🏁 Retire** action on My Program seals your coach's entire career into the
  permanent record books — the coach registry and a new **Dynasty Lineage**
  ledger on the My Career tab, both viewable forever — then reruns the creation
  wizard for a brand-new successor who can take any chair in the country
  (staying home is the default). Nothing else resets: every program, athlete,
  rivalry, and record continues. Spend generations inside one world.
- **Coach creation rebuilt as a guided wizard.** Six steps like a AAA franchise
  start: identity (name, **age**, **hometown**, **alma mater**, starting
  position), appearance (expanded portrait set with live preview and
  randomize), archetype, training philosophy, race philosophy, and a career
  summary confirmation screen with starting ratings and projected path.
- **Coaching trees.** Every assistant remembers the head coach who first hired
  them (their mentor) and every boss they served under; every head coach's tree
  grows a branch when a former assistant earns their own program — including
  branches added after the mentor retires. Coach profiles render the full tree
  with each protégé's current status. Entire coaching families emerge over
  decades.
- **Training overhaul.** The separate Easy/Recovery runs merge into one
  genuinely restorative **Easy Run** (old plans auto-migrate), and the new
  **Championship Simulation** joins the hard sessions — the biggest sharpness
  stimulus in the game and a confidence rehearsal for fit runners, at heavy
  fatigue/injury cost. The season now moves through six named **periodization
  phases** (Base → Build → Specific → Peak → Championship → Transition) shown
  live on the planner; plans that match the phase develop athletes faster.
  **Training adaptation**: week after week of heavy load dulls the stimulus
  while fresh athletes improve fastest — and a genuinely easy week lets runners
  **absorb** banked hard work into development while body and mind recover.
  Recovery weeks are now legitimate strategy.
- **CPU training intelligence.** AI staffs train at their craft level: elite
  staffs peak correctly, schedule mid-season recovery weeks, rehearse
  championships with race simulations, and rest athletes deep in the red;
  average staffs make occasional odd calls; poor staffs overtrain through race
  weeks, skip the championship taper, and peak too early.
- **CPU wave recruiting.** Elite programs open the cycle laser-focused on 2-4
  elite targets with every push landing harder, expanding the board only after
  commitments land. All boards now **pivot weekly** — once a rival's lead is
  decisive, the CPU drops the lost battle and re-shops the spot instead of
  wasting effort.
- **Generational talent rules.** Once-in-a-generation prospects only originate
  from **high school or international** pipelines — a JUCO transfer can become
  an All-American or a national champion, but never a generational recruit.
- **Staff management.** Head coaches run their staff: a **Manage Staff** panel
  compares the incumbent assistant against three weekly candidates (quality
  scaled by prestige and your Staff Management craft, deterministic per week so
  it can't be reroll-scummed); hiring atomically replaces the incumbent, so no
  program is ever without an assistant.
- **Two-way career paths.** Elite programs occasionally court a proven head
  coach for a **top assistant job** — accepting steps you off your chair (which
  opens for real) and onto a blue-blood staff on the assistant career path,
  with the promotion ladder back to a head job already in place.

## Version 6.0 — Update 5: Living Dynasty & Coaching Careers

Update 5 makes a dynasty feel alive over decades. You can now build a coaching
career from the ground up, athletes carry two-sided loyalty that drives real
transfer stories, every coach's chair carries visible pressure, and elite
talent is guaranteed to keep flowing so Year 30 feels as strong as Year 1.

- **Assistant Coach career path.** Choose your starting role when you create a
  dynasty: begin as a **Head Coach** with full control, or as an **Assistant
  Coach** (recruiting coordinator) who runs *only* recruiting, scholarship
  allocation, and scouting while an established head coach handles training,
  scheduling, redshirts, and race strategy. Build top recruiting classes to
  grow your reputation and earn **head-coaching offers** — recruit your way
  into your own program, then take the reins. Coach creation is identical for
  both paths; only the starting position differs. Saves default every existing
  dynasty to Head Coach.
- **Two-sided athlete loyalty.** The mental model is rebuilt around what
  actually keeps a runner home: **Work Ethic** (drives the biggest offseason
  leaps — 90+ grinders can jump 6-7 overall), **Confidence** (a dynamic belief
  metric built by strong races and PRs, dented by injuries and layoffs, with a
  real race-day payoff), **Mental Toughness** (lose far less on hilly, wet, hot,
  or cold courses), **Academics**, and — new — separate **Coach Relationship**
  and **Team Relationship** attributes. An athlete may stay for a beloved coach
  despite weak team chemistry, or for close friendships despite a frosty staff
  relationship. Both feed the transfer portal with legible, distinct reasons, so
  no two exits feel the same.
- **Coaching expectations & job security.** Every program now carries clear
  annual expectations scaled by prestige, division pressure, budget, history,
  and conference strength, shown on your dashboard. Coach profiles display a
  live **🟢 Stable / 🟠 Warm Seat / 🔥 Hot Seat** status; sustained misses heat
  the seat for AI coaches (who get fired) and for you (you get warned, never
  auto-fired — your dynasty continues).
- **Elite talent that never runs dry.** Every recruiting class is now guaranteed
  a floor of legitimate **blue-chip prospects**, on top of the existing
  ⭐ generational once-in-a-decade talents, so the average Division I runner
  stays as strong deep into a dynasty as on day one.
- **High-altitude programs.** Elevation is a real program characteristic:
  altitude schools get a steady lift to **Stamina** and **Lactate Threshold**,
  but the thin air taxes recovery — athletes fatigue faster, so workload must be
  managed more carefully. A realistic edge, never a free win.
- **Recruiting rating pays off.** A coach's **Recruiting** rating now directly
  buys weekly recruiting points, so elite recruiters meaningfully out-work weak
  ones over many cycles.
- **Nike Cross Nationals (NXN).** A full high-school national championship runs
  the same week as NCAA Nationals. Top prep recruits earn **👟 NXN Champion**
  and **🎽 NXN All-American** honors that stay on their profile forever and are
  carried into college when they enroll — richer recruiting stories, and a
  reason to chase the decorated names.
- **Season Overview dashboard widget.** A season-at-a-glance card: current
  **W–L record**, **national ranking** (M/W), **conference standing**, **next
  opponent**, upcoming meets, and recent results — the player's primary season
  overview.
- **Division-separated recruiting rankings.** D1, D2, and D3 each run their own
  recruiting race, with a within-division rank alongside the national rank, so a
  DII program's #1 DII class is the achievement it should be (and coach
  "best class" ledgers are judged in-division).
- **Lower-division stars can climb.** Exceptionally decorated DII/DIII athletes —
  national champions, multi-time All-Americans, dominant conference champions —
  occasionally draw higher-division interest and may transfer up. Kept uncommon,
  and strong coach/team bonds keep many elite lower-division runners loyal.

Saves upgrade automatically: coaches gain a role, athletes gain their coach/team
relationship attributes (seeded from morale), and every pre-Update-5 dynasty
starts as a Head Coach. Older recruiting-class history renders under Division I.

## Version 5.0 — Update 4: Identity, History & Prestige

Update 4 deepens the dynasty: coaches gain distinct identities, every athlete
carries a complete career record, programs feel like living institutions with
real heritage, and profiles are reachable from nearly everywhere.

- **Expanded athlete accolades.** Every honor is now a permanent, richly
  labeled record — division, conference (when applicable), and year — e.g.
  *2028 D1 Individual National Champion*, *2029 SEC First Team All-Conference*,
  *2031 RMAC Runner of the Year*. Honors earned across multiple divisions or
  conferences (via transfers/realignment) all coexist; nothing is ever
  overwritten. Athlete profiles show the full accolade ledger and a career
  overall-progression chart, and it all survives graduation in the alumni ledger.
- **Coach Training Philosophy.** Chosen at coach creation (switchable later on
  My Program as of 14.3) — its effectiveness scales with the coach's **Training**
  rating. Seven real-world-inspired schools: Norwegian Method, High Mileage,
  Polarized, Threshold Focus, Speed Development, Strength Endurance, and
  Balanced. Each is a genuine trade-off (which attributes develop, fatigue,
  overtraining risk), so none is objectively best. AI coaches receive varied
  philosophies, creating natural coaching diversity across the sim.
- **Coach Race Philosophy (changeable).** Sit & Kick, Aggressive Front Running,
  Conservative, Even Pace, and Pack Running each visibly shape in-race behavior
  — pack discipline, energy conservation, surging, late-race grind, and the
  finishing kick. Changeable anytime on the My Program screen.
- **Custom race scheduling.** A new preseason phase: choose which meets to
  attend each regular-season week, with **eligibility gated by prestige** —
  elite invitationals only invite high-prestige programs, so a rebuild races
  regionals until it earns its way up. Rest a week to bank a training block.
- **Dynamic prestige with real-world heritage.** Historically great programs
  (NAU, Oklahoma State, BYU, Stanford, Oregon… Adams State, Colorado Mines,
  Grand Valley State… North Central, UW–La Crosse, MIT…) start elevated and
  carry *heritage* — resilience that resists collapse until several poor
  seasons pile up, while weak programs can still build into national powers
  over time. Heritage itself is dynamic.
- **Preseason individual rankings** projected from returning ability, fitness,
  and expected development, so favorites return near the top.
- **Champions & Awards, all divisions.** Champions page spans D1/D2/D3 team and
  individual champions plus conference champions grouped by division →
  conference. Awards page carries national awards per division and conference
  awards (Runner of the Year, Freshman of the Year, Coach of the Year) for
  every conference — all permanent history, shown on athlete and coach profiles.
- **Universal profile navigation.** Athletes, coaches, and programs are
  clickable almost everywhere — rankings, standings, champions, awards, meet
  results, schedules, the world table. Program profiles show prestige, coach,
  conference, division, roster, team ratings, season schedule/results, and
  historical achievements; every popup fails gracefully if data is missing.

Saves upgrade automatically (**save v4 → v5**): coaches gain philosophies,
athletes gain their accolade ledger, and programs pick up heritage — all
without disturbing existing rosters, careers, or history.

## Version 4.0 — Update 3: The Three-Division NCAA

Update 3 completes the multi-division architecture: Divisions I, II, and III
now coexist in one living NCAA ecosystem, each with its own real schools,
conferences, recruiting reality, and separate postseason. You can coach in
any division and build a career that climbs (or falls) between them.

- **All three divisions, real programs.** ~200 DII and ~165 DIII schools
  across every major conference (RMAC, GLIAC, PSAC, NSIC, WIAC, NESCAC, UAA,
  MIAC, and more), with division-scaled prestige, budgets, scholarships/NIL,
  and coach stature. Rankings run **within each division** — a DIII #1 is #1
  in DIII, never buried under DI.
- **Cross-division competition, separate championships.** Open invitationals
  and regional meets mix all three divisions; conference, regionals, and
  nationals stay strictly per-division (DI/DII at 10K, DIII at 8K).
- **Pre-Nationals Invitational.** A DI-only elite meet on the NCAA
  Championship course. An invite is an accomplishment; coaches accept or
  decline by philosophy; racing it earns a small course-familiarity edge at
  Nationals and heavy poll weight.
- **Auto Recruiting.** A toggle that hands your board to the *exact* same CPU
  recruiting AI every computer school uses — no cheating, on or off any time.
- **Rest Days** as a selectable weekly workout: sharpen and recover, but
  overuse stalls development.
- **Team Morale** (0-100), driven mostly by coach Team Culture and by results
  vs *expectations* (not raw win/loss) — a bounded race-day modifier,
  amplified at championships, that never overrides talent.
- **Mileage consequences.** Overreaching a body's durable limit drives
  chronic overuse injuries (stress fractures, Achilles, plantar fasciitis),
  burnout, confidence loss, and temporary regression.
- **Coach careers.** Detailed coach profiles (age, titles, Coach of the Year
  awards, athletes coached, full career timeline), ages 25-75 with realistic
  retirement, free movement between divisions, and a richer offseason **Job
  Offer** phase with program detail and accept / stay / wait.
- **Save compatibility.** Existing Update 2 dynasties migrate automatically
  (save v3 → v4): DII and DIII are generated alongside your untouched
  program, roster, and history.

Recruiting-filter crash (Star Rating / High School / JUCO) fixed — the Safari
WebContent crash from rebuilding a `<select>` inside its own change handler is
gone; filters now update in place with graceful empty states.

## Version 3.0 — Update 2: The Living NCAA

Update 2 turns the game from a solid Division I simulator into the framework
for a living, multi-division NCAA coaching universe. Dynasty building is
harder, every decision echoes for decades, and the world writes its own
stories — Cinderella programs, coaching legends, shocking transfers, and
once-in-a-generation recruits — so no two dynasties ever feel the same.

### The new season (Part 5)

A full 21-week year: **Summer Training (wk 1-3) → Regular Season (wk 4-12,
every program racing its own 3-7 meet schedule — see Real Schedules) → Conference
(wk 13) → NCAA Regionals (wk 14) → NCAA Nationals (wk 15) → Offseason
(wk 16-21)**. No byes between championship rounds. All numbers live in
`XCD.data.CALENDAR` — nothing downstream hardcodes the calendar.

### Mileage & tapering (Part 6)

Weekly volume is now its own training dial, independent of the day-by-day
planner: 30-120 miles per week, per squad, with per-athlete overrides.
Mileage is **not** fitness — it drives fitness, fatigue, injury risk,
aerobic adaptation, and race **sharpness**. High volume builds huge
Stamina/Threshold engines at the cost of fatigue, injuries, and flat legs;
low volume races sharp but stagnates. **Durability gates volume**: only
durable runners survive 100-120-mile weeks. Cutting volume below the
chronic load produces a genuine **taper** — sheds fatigue, spikes
sharpness, preserves fitness — and timing it is a real coaching skill. The
training screen adds a program mileage slider, individual sliders,
Quick Set All, and Freshmen / Redshirt / Championship-taper / Recovery
presets.

### Coach reputation & living AI coaches (Parts 1-2)

Every coach carries a national **reputation** (Unknown Assistant → Small
School Coach → Respected Builder → National Coach → Elite Recruiter →
Legend → Hall of Fame Coach), separate from school prestige — a legend at a
mid-major out-recruits an average coach at a blue blood. Reputation feeds
recruiting, the transfer portal, job offers, and media buzz; it's earned by
winning, developing athletes, and producing All-Americans, and lost through
losing seasons and roster exodus. Coaches also gained seven secondary craft
ratings (talent evaluation, motivation, transfer recruiting, international
recruiting, media, staff management, relationship building) and permanent
**tendencies** (mileage-heavy/low-mileage, elite recruiter, development
specialist, transfer expert, international/regional, aggressive/
conservative) that shape their programs for entire careers. Young coaches
improve fast, veterans plateau, and some decline with age — the same rules
for AI and player alike.

### Dynamic prestige (Part 3)

Prestige is no longer static. Every offseason it moves on the year's
evidence — poll finishes vs expectation, titles, nationals trips,
recruiting class ranks, facilities, budget, coach reputation — with
momentum, so sustained eras move mountains. Mid-majors can become national
powers over a decade; sleeping blue bloods decline. Every program tracks a
prestige trajectory chart on its History tab.

### The smart portal (Part 4)

Transfer logic rewritten from scratch. Entries have legible causes: lack of
racing opportunities (elite athletes who never race grow likelier to leave
every year), coach departures, poor culture, homesickness, academics,
championship aspirations, training-philosophy misfit, low coach
relationship, NIL, style mismatch, overtraining, undertraining.
Destinations weigh coach reputation, prestige, genuine racing likelihood,
recent success, facilities, academics, distance, conference, NIL, and
whether the program's volume philosophy fits the athlete's body.

### Prestigious invitationals (Part 7)

Elite programs get invitations to named fall classics — the **Nuttycombe
Invitational**, **Pre-Nationals**, **Joe Piane**, **Roy Griak**, and
**Wisconsin Invitational** — which carry extra poll weight. Everyone else
races regional invitationals close to home, with a few lottery invites for
hot mid-majors.

### Permanent history (Parts 8-10)

- **Program ledgers**: every school permanently tracks meet wins, W/L
  record and winning percentage, conference/regional/national titles, NCAA
  appearances and podiums, best finish, highest ranking, individual
  champions, All-Americans, All-Conference honors, top recruiting classes,
  and its full coaching history — on a new History tab of the program page.
- **Coach history**: career records, stints, titles, All-Americans coached,
  reputation arcs — and retired coaches remain **searchable forever** in the
  new Coach Registry (History → Coaches).
- **Athlete badges**: 🏆 National Champion, 🇺🇸 All-American, 🥇 Conference
  Champion, 🏅 All-Conference — year-stamped, displayed on player cards for
  life, and preserved after graduation in the Decorated Alumni ledger
  (History → Legends).

### The coaching carousel (Part 11)

Schools only hire when a coach retires (randomly, always 75+), is fired, or
leaves. Fired coaches enter a free-agent pool and may resurface; vacancies
cascade as bigger schools poach sitting coaches whose reputations outgrew
their programs; unknown assistants get first breaks. The player receives
offers only from genuine vacancies — step-ups, laterals, step-downs, and
the occasional 🌟 dream job.

### Offseason development & generational talent (Parts 12, 12.5)

Between seasons every athlete in the world progresses **or regresses**
based on potential, work ethic, the coach's training, injuries, burnout,
confidence, consistency, and hidden late-bloomer/plateau profiles.

And roughly once every 7-8 recruiting classes — on weighted odds with no
pattern, streaks and droughts both possible — a **⭐ generational recruit**
appears: immediately among the best runners in the country, capable of
winning NCAAs as a freshman, but never perfect (The Diesel, The Closer, The
Aerobic Freak, The Tactician, The Metronome, The Prodigy — each with a
signature weakness). Their recruitment becomes the story of the year with
rolling news coverage; landing one lifts a program's prestige, buzz, and
roster morale; and they're remembered forever in History → Legends.

### Division architecture (Part 13 — the foundation)

Division I is no longer hardcoded anywhere. A new division layer
(`js/data/divisions.js`) defines scholarships, championship structure
(field sizes, auto-qualifiers, All-America counts, distances), budgets,
NIL, recruiting scope, academic emphasis, and expectations per division —
DI active, DII and DIII fully specified and awaiting schools. Schools carry
a `division`; postseason scheduling, nationals fields, awards, transfer
logic, finances, and the history database are all division-aware, while
regular-season invitationals can mix divisions. Saves are protected by a
versioned migration system (`GameState.SAVE_VERSION` = 3): pre-Update-2
dynasties load cleanly, resuming at the top of the same academic year with
rosters, records, and history intact.

### Architectural changes (for developers)

- `js/data/divisions.js` — the division rule layer (`D.divisionFor(school)`).
- `js/engine/legacy.js` — permanent memory: program ledgers, athlete honor
  years/badges, alumni, coach stints, and the retired-coach registry.
- `js/engine/coaching.js` — reputation updates, age-curve progression,
  tendencies, mileage philosophy.
- `js/engine/prestige.js` — the yearly dynamic-prestige engine.
- `careers.js` rebuilt around vacancies/free agents/poach chains;
  `portal.js` rewritten; `training.js` gained the mileage/sharpness/taper
  layer and offseason development; `races.js` schedules from
  `D.CALENDAR`/`D.ELITE_MEETS` and builds championships per division.
- Save migrations run in `GameState.migrateSave`; entity-level defaults
  live in the model constructors, so every layer heals old data.

### Roadmap — Update 3: Full Division II & III integration

The foundation above makes DII/DIII a data-and-content update, not a rewrite:

1. **School data**: add DII and DIII school datasets (names, states,
   conferences) with `division` set; worldgen already routes budgets,
   scholarships, and facilities through division rules.
2. **Conference data**: add DII/DIII conference tables to `D.CONFERENCES`
   (division-tagged tiers) so postseason grouping picks them up.
3. **Activate divisions**: flip `active: true` in `D.DIVISIONS` and scale
   worldgen counts (target 1,000+ schools; the recruiting pool and rankings
   already partition by division).
4. **Cross-division scheduling polish**: large invitationals inviting
   nearby DII/DIII programs (the invite builder already mixes divisions).
5. **Career-mode starts** at DII/DIII schools, with the carousel's ladder
   (DIII → DII → DI) already in place, plus division-aware job-offer flavor.
6. **UI filters**: division dropdowns on rankings, world, and history
   screens (ranking rows already carry `division`).
7. **Partial-scholarship recruiting** for DII (offer fractions) and
   walk-on-driven DIII recruiting emphasizing academics/campus fit — the
   fit model already reads `scholarshipModel`, `academicEmphasis`, and
   `recruitingScope`.
8. **Performance pass** at 1,000+ schools: pool partitioning per division
   and lazy meet simulation (only detailed meets keep splits).

## Version 2.0 — Update 1: The Simulation Overhaul

A ground-up gameplay overhaul: dynamic racing, a real weekly training planner, six core athlete ratings, a four-rating coach system with archetypes and progression, facilities that matter, and a tight 14-week yearly rhythm.

### Update 1 highlights

- **Live races that breathe**: a segment-by-segment race engine with pack formation, mid-race surges, lactate-threshold pace holding, energy reserves, late-race fades, and a final-800m kick. The Race Center broadcasts it all with a live event feed and position-movement arrows — runners genuinely pass each other all race long.
- **The season** *(superseded by Update 2's 21-week calendar)*: Wk 1 Meet · Wk 2 Training · Wk 3 Meet · Wk 4 Training · Wk 5 **Pre-Nationals** (elite field + invited mid-majors) · Wk 6 Training · Wk 7 Meet · Wk 8 Conference · Wk 9 Regionals · Wk 10 Nationals · Wk 11-14 Offseason (awards, portal, signing day). New seasons always open on the Dashboard.
- **Weekly training planner**: assign one of seven workouts (Easy Run, Recovery Run, Long Run, Tempo, Hills, Intervals, Speed Development) to every day, Monday-Sunday. Balanced weeks develop athletes fastest; stacked hard days cause overtraining, fatigue, and injuries.
- **Six core ratings**: VO₂ Max, Running Economy, Stamina, Injury Resistance, Lactate Threshold, Speed. Each workout trains specific ratings; races are computed straight from them (no more per-distance abilities).
- **Coach creation & progression**: every dynasty starts by creating a coach — name, portrait, and one of four archetypes (Recruiter, Developer, Tactician, Players Coach). Coaches have exactly four ratings — Recruiting, Training, Peaking, Culture — and earn upgrade points from titles, champions, All-Americans, top classes, and beating expectations.
- **The weekly coaching rhythm**: every week you plan training → recruit → advance, in that order, tracked in the top bar.
- **Facilities with teeth**: recruiting pull, development speed, training effectiveness, recovery, injury prevention, and long-run prestige all flow from your buildings.
- **14 + 14 rosters**: every program always fields 14 men and 14 women; shortfalls fill with weak walk-ons — and about 1 in 500 walk-ons is a secret future legend.
- **True NCAA qualifying**: top-2 teams per regional plus at-larges make the 31-team Nationals field, and the top-10 regional finishers not on qualifying teams race Nationals as individuals.
- **Fixed**: the World → Conferences crash in Safari (the filter no longer rebuilds the screen mid-dropdown-dismiss).

Automated end-to-end tests live in `tests/` (Playwright; see `tests/README.md`), including a 20-season stress simulation.

## Version 1.1 — Career Mode & Team Culture

The full dynasty loop is playable indefinitely: recruit → train → race → manage → develop → offseason → repeat, for 100+ seasons.

### v1.1 (Careers & Culture)

- **The coaching ladder**: overachieve at a small program and athletic directors call — accept a job offer to move up (career record travels; the roster stays behind). Elite AI programs also poach breakout small-school coaches, so the whole carousel is alive.
- **Team culture**: name up to two captains per squad; chemistry (morale + discipline + captain leadership + coach culture) feeds weekly development and race-day performance, and high-leadership captains mentor freshmen.
- **Coach rankings**: a national coach leaderboard (titles + polls + résumé) — the scoreboard for becoming the greatest coach in NCAA history.
- **Race logs**: every athlete's last 8 races on their player card.

### Phase 6 (Polish, Finances, Balancing)

- **Facilities & finances**: upgrade all 8 facilities from a facilities fund that refills yearly and swells with championships; a once-a-year booster fundraiser scales with prestige and coach charisma; all 353 AI programs invest in their weakest facilities every offseason; budgets track prestige over time.
- **Dashboard v2**: poll positions with weekly movement, trophy case, next-race card with conditions, and a Coach's Desk that flags injuries, over-fatigued squads, low morale, and portal departures.
- **Sim to Race**: one click simulates ahead to your next race day and drops you into the broadcast.
- **Balancing (10-season audit)**: 8 distinct national champions per decade, stable rating distributions (no inflation), ~5% injury rate, realistic winning times, Hall of Fame tightened to a few legends per class, offseason fatigue equilibrium tuned.
- **Polish**: integer stat displays, race-center auto-gender fix, focus rings, hover states, animated transitions.

### Phase 5 (Portal, Redshirts, News, Awards, History)

- **Transfer portal**: after nationals, unhappy athletes enter with real reasons (playing time, coach departures, homesickness, prestige, facilities, academics, NIL, morale). AI programs make offers; athletes pick by fit; the player can pursue up to 3 transfers per cycle. Moves execute at the year rollover.
- **Redshirts**: true redshirts (preseason choice, blocked once a runner has raced) and automatic medical redshirts for season-ending injuries — both preserve the year of eligibility inside the NCAA five-year clock. AI programs redshirt raw freshmen too.
- **News engine**: upsets, poll surges, new #1s, championship previews, milestone wins, portal entries/commitments, firings, hirings, records, injuries, and award announcements.
- **Awards**: Runner/Freshman/Coach of the Year, 40 All-Americans per gender, conference runners of the year, Academic All-Americans — all archived forever.
- **Coach carousel**: hot seats build for underperforming AI coaches (fired after sustained failure), retirements continue, and roster exodus can follow a coaching change.
- **History & Hall of Fame**: career ledger for your coaching résumé, season-by-season results, every champion, every award, all-time records, and a Hall of Fame that enshrines legendary careers at graduation.

### Phase 4 (Races, Rankings, Championships, Stats)

- **Full season schedule**: 5 invitationals (weeks 5/7/9/11/13, ~20-team fields covering all 354 schools), conference championships (wk 16), 8 regionals (wk 19), and the NCAA Championships (wk 21).
- **Segment-based race simulation**: 8-leg races with adrenaline starts, hill segments, late-race fade vs. stamina/toughness, finishing kicks, pack-running drafting, day-form variance by consistency, and course conditions (heat/cold/rain/altitude/hills) filtered through each runner's ratings and preferences. Readiness from the training engine feeds directly into race performance.
- **NCAA team scoring**: top 5 score, runners 6-7 displace, 8+ excluded, incomplete teams removed, 6th-runner tiebreaks.
- **Championships**: conference titles, regional auto-qualifiers (top 2) plus at-large bids to a 31-team nationals; team & individual national champions recorded forever; prestige moves with results.
- **Race Center**: your meets are broadcast as animated replays — progress bars, live leaderboard, projected team scores, speed controls, final results with per-leg splits for your squad.
- **Rankings**: weekly national/regional/conference team polls (strength + quality-weighted results), individual and freshman rankings.
- **Stats**: career races/wins/top-5s and PRs on every player card, school record boards, all-time national records with news coverage.

### Phase 3 (Training, Development, Fatigue, Injuries)

- **Weekly training plans** per squad: 10 workout types (mileage, intervals, tempo, long run, hills, strength, cross training, easy runs, recovery weeks, rest) with primary/secondary emphasis and three intensity levels; per-athlete load overrides (normal/reduced/rest).
- **Development engine**: every athlete in the world develops weekly from coach development rating, facilities, potential gap, work ethic, coachability, morale, fatigue, age, and academics — routed into the specific attributes your plan trains. Hidden archetypes create early bloomers, late bloomers, and busts; stars plateau near their ceiling.
- **Fatigue system**: training load vs. recovery (athlete recovery rating + recovery center facility); overtraining tanks development and spikes injuries.
- **Injury system**: eight injury types with severity ranges, influenced by fatigue, injury resistance, durability, and plan risk; rehab time shortened by recovery facilities; injured runners rehab automatically and return.
- **Training screen**: plan editor with live load preview, squad monitor (weekly/seasonal development deltas, fitness/fatigue/readiness/morale meters), and a program-wide injury report. AI programs train too, with plans derived from coach personality and the season calendar.

### Phase 2 (Recruiting)

- **National recruiting classes**: 2,400 new recruits per year (HS, JUCO, and international) with star ratings, national/state/regional rankings, hidden motivations, importance priorities, parents' influence, and decision timelines.
- **Nine recruiting actions** (letters, calls, race scouting, assistant/home/campus visits, overnights, team meets, scholarship offers) with a weekly points economy and an annual dollar budget.
- **Fog of war**: recruit ratings display as ranges that tighten as you scout; hidden motivations unlock through calls and home visits.
- **Living market**: all 353 AI programs build boards in their talent range with regional bias, push relationships weekly, and offer scholarships; recruits commit on their own timelines, flip, decommit, and rise late.
- **Signing day** (week 24) locks classes, publishes national class rankings, and signees enroll as freshmen at the year rollover (JUCOs as sophomores).

### Phase 1 (Foundation)

- **World generation**: 354 D1 schools across 31 real conferences, each with prestige, academics, campus appeal, facilities (8 types), budgets, weather/altitude profiles, program history, and in-state rivalries. Seeded RNG makes worlds reproducible.
- **Coaches**: every school has an AI head coach with 8 ratings and a personality; coaches age and retire, and schools hire replacements.
- **Athletes**: ~9,000 generated runners with 21 physical ratings, 9 mental/makeup ratings, hometowns, majors, preferences, potential, fatigue/morale/fitness state, and eligibility tracking.
- **Game loop**: weekly advancement with season phases (summer training → regular season → conference/regional/national championships → offseason), yearly rollover with graduation and incoming classes.
- **UI**: dark-mode dashboard, sortable/searchable roster, full player cards, program page (coach, facilities, budget, history), world browser with conference filters and school pop-ups, news feed.
- **Saves**: IndexedDB multi-slot saves, weekly autosave, JSON export/import.

## Project Structure

```
index.html            entry point, script load order
css/main.css          full dark theme + components
js/core/              namespace, seeded RNG, utilities
js/data/              constants, name pools, 354-school dataset
js/models/            Athlete / Coach / School classes
js/engine/            worldgen, game state + weekly loop, save manager
js/ui/                UI framework (routing, tables, modals, toasts)
js/ui/screens/        menu, dashboard, roster, program, world, news, saves
```

