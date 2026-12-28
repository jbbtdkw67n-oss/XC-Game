/*
 * XC Dynasty - Athlete Career, Phase 4: life off the course.
 *
 *   AC.DILEMMAS     64 one-off social dilemmas
 *   AC.STORYLINES   30 multi-week storylines (romance included); school: true
 *                   marks one tied to your school, which ends if you transfer. Each a
 *                   chain of stages scheduled weeks apart. scheduled: true
 *                   keeps one out of the random pool (the false rumor has its
 *                   own career roll, AC.FALSE_RUMOR)
 *   AC.LIFE_EVENTS  things that happen to you (a breakup when you transfer)
 *   AC.NIL_SHOP     what NIL money buys, with real effects
 *   AC.FAME         how fame turns into followers and brand money
 *
 * A dilemma:
 *   { key, icon, title, text, weight, ignore (choice index taken if the
 *     week advances unanswered), when: { level: 'hs'|'college'|'any',
 *     weeks: [from, to], minFame, flag, noFlag, raced (a race this week),
 *     gender, final (only in your last season), notFinal (never in it),
 *     captain (only while you are team captain) },
 *     choices: [{ label, hint, cost (money needed), fx, outcomes,
 *       pc: [[pros], [cons]] (named pros and cons, for a coach's call) }] }
 * A choice's fx (all optional):
 *   morale, confidence, fatigue, fame, bond (team bonds), buyIn (coach),
 *   money (dollars, + or −), nil (a base deal scaled by fame),
 *   gpa: [grade points per week, weeks], dev: [development mult, weeks],
 *   inj: [injury-risk mult, weeks], ratings: { key: delta },
 *   race: [race-time mult (below 1 is faster), weeks],
 *   injure: weeks out, suspend: [weeks, reason] (a third element 'clean'
 *   means ineligible through no fault of yours: no coach or development
 *   cost), clearSuspend: true (cleared, eligible now), flag / unflag: name,
 *   portal: true (enter the transfer portal, if it is open to you),
 *   captain: true (you are team captain this year), mate: bond change with
 *   the named {teammate} (a choice naming {teammate} also moves it by bond),
 *   text: the result line
 * outcomes: [{ p, fx }] rolls one (p sums to 1) on top of fx.
 * A storyline stage choice (or one of its outcomes) may carry
 * next: [stageKey, weeksLater]; weeksLater may be 'offseason' (the week
 * after nationals). A storyline's varsFrom: [keys] reuses another
 * storyline's people (a breakup keeps the partner's name).
 *
 * Text tokens: {teammate} {rival} {partner} {school} {coach} {town}
 *   Partner pronouns, from the partner's gender: {ps} he/she, {po} him/her,
 *   {pp} his/her; capitalized {Ps} {Po} {Pp} start a sentence.
 * {coachName} (the head coach when a storyline began, even after they are
 * gone; a choice's coach: 'fire:<why>' dismisses that coach)
 * {major} {otherSchool} (a bigger program) {sponsor} (your team's apparel
 * brand) {brand} (a rival brand) {deal} (a choice's scaled NIL amount). People are referred to as
 * "they" throughout.
 */
(function () {
  'use strict';
  const AC = window.XCD.data.ATHLETE_CAREER;

  AC.DILEMMA_RATE = 0.36;       // chance of a new dilemma in a quiet week
  AC.DILEMMA_REPEAT_YEARS = 2;  // a one-off can come back after this long

  /* ================= 64 one-off dilemmas ================= */
  AC.DILEMMAS = [
    // ---- High school (5) ----
    { key: 'hs_homecoming', icon: '🏈', title: 'Homecoming weekend', weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [4, 9] },
      text: "Homecoming is Friday night, and your friends want you at the dance and the after-party. Your coach scheduled a long run for 7 a.m. Saturday.",
      choices: [
        { label: 'Go all out', hint: 'Fun now, rough run tomorrow', fx: { morale: 6, fatigue: 6, bond: 0, text: 'Best night of senior year. The long run was ugly.' } },
        { label: 'Leave early and sleep', hint: 'A little of both', fx: { morale: 2, fatigue: -2, text: 'You danced, ducked out at ten and nailed the long run.' } },
        { label: 'Skip it', hint: 'All business', fx: { morale: -4, fatigue: -3, confidence: 1, text: 'You heard all about it Monday.' } }
      ] },
    { key: 'hs_paper', icon: '📰', title: 'The local paper calls', weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [3, 14] },
      text: 'The {town} paper wants a feature on your senior season and where you might sign.',
      choices: [
        { label: 'Do the interview', hint: 'Fame, a little pressure', fx: { fatigue: 2, fame: 4, confidence: 1, text: 'You made the front of the sports section.' } },
        { label: 'Keep it low-key', hint: 'No distractions', fx: { confidence: 1, text: 'You told them to check back after Signing Day.' } }
      ] },
    { key: 'hs_club', icon: '🧑‍🏫', title: 'A private coach', weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [1, 21] },
      text: 'A former college runner in {town} offers eight weeks of private sessions for $400.',
      choices: [
        { label: 'Pay for it', cost: 400, hint: '−$400, better training', fx: { money: -400, dev: [1.1, 8], ratings: { raceIQ: 1 }, text: 'You learned more about pacing in a month than in three years.' } },
        { label: 'Stick with your team', hint: 'Free', fx: { bond: 2, text: 'Your teammates appreciated you sticking around.' } }
      ] },
    { key: 'hs_skip', icon: '🏖️', title: 'Senior skip day', weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [14, 21] },
      text: "The senior class is cutting school for a beach day. It's $80 for gas and food, and you'd miss a quiz.",
      choices: [
        { label: 'Go', cost: 80, hint: '−$80, morale', fx: { money: -80, morale: 5, gpa: [-0.2, 2], text: 'Sunburned and happy. The quiz did not go well.' } },
        { label: 'Stay in class', hint: 'Grades', fx: { gpa: [0.1, 2], morale: -2, text: 'You aced the quiz to an empty room.' } }
      ] },
    { key: 'hs_prom', icon: '💃', title: 'Prom or the meet?', weight: 1, ignore: 0,
      when: { level: 'hs', weeks: [16, 21] },
      text: 'Prom is the night before the state track meet. Tickets, dinner and the rest run $250.',
      choices: [
        { label: 'Go to prom', cost: 250, hint: '−$250, a memory', fx: { money: -250, morale: 7, fatigue: 5, text: 'A great night. A slow morning.' } },
        { label: 'Skip prom for the meet', hint: 'Focus', fx: { morale: -3, confidence: 2, fame: 2, text: 'You ran well and your friends sent photos.' } }
      ] },

    // ---- High school: earning money and senior-year life (15 more) ----
    { key: 'hs_summer_job', icon: '🏊', title: 'A summer job', weight: 1.4, ignore: 2,
      when: { level: 'hs', weeks: [1, 2] },
      text: 'The town pool needs lifeguards for the rest of the summer, and the youth running camp needs counselors. Or you could just train.',
      choices: [
        { label: 'Lifeguard', hint: '+$600, less training', fx: { money: 600, dev: [0.9, 3], text: 'Long days in the sun and a nice paycheck.' } },
        { label: 'Coach at the running camp', hint: '+$300, leadership', fx: { money: 300, ratings: { leadership: 2 }, fatigue: 2, text: 'Forty fourth-graders now think you are famous.' } },
        { label: 'Train full-time', hint: 'Summer boost', fx: { dev: [1.08, 3], text: 'Two runs a day and a lot of naps.' } }
      ] },
    { key: 'hs_lawns', icon: '🌱', title: 'Mowing lawns', weight: 1.1, ignore: 1,
      when: { level: 'hs', weeks: [3, 11] },
      text: 'Three neighbors will pay you to mow their lawns every Sunday for the rest of the fall.',
      choices: [
        { label: 'Take all three', hint: '+$240, tired legs', fx: { money: 240, fatigue: 3, text: 'Sunday afternoons are now for mowing. Your legs feel it Monday.' } },
        { label: 'Just one', hint: '+$80', fx: { money: 80, text: 'One lawn, one hour, a little spending money.' } },
        { label: 'No thanks', hint: 'Rest day stays a rest day', fx: { fatigue: -1, text: 'Sunday stays your day off.' } }
      ] },
    { key: 'hs_babysit', icon: '🍼', title: 'Babysitting Friday', weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [3, 12] },
      text: 'The neighbors need a babysitter Friday night and will pay $80. The team has its pasta dinner the same night.',
      choices: [
        { label: 'Babysit', hint: '+$80, miss the dinner', fx: { money: 80, bond: -2, text: 'Easy money. Your teammates sent you photos from the dinner.' } },
        { label: 'Go to the pasta dinner', hint: 'Team bond', fx: { bond: 3, morale: 2, text: 'Too much pasta, a lot of laughing and a fired-up team.' } }
      ] },
    { key: 'hs_prize', icon: '🏅', title: 'Prize money', weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [1, 21], raced: true },
      text: 'You won a local road race on the side, and the director hands you an envelope with $250. Accepting prize money can put your NCAA eligibility at risk.',
      choices: [
        { label: 'Take the money', hint: '+$250, risky', fx: { money: 250 }, outcomes: [
          { p: 0.65, fx: { text: 'Nobody ever asked about it.' } },
          { p: 0.35, fx: { money: -250, morale: -5, fame: -2, text: 'A college compliance office asked about it. You had to pay it back to stay eligible.' } }] },
        { label: 'Ask for running gear instead', hint: 'Allowed', fx: { morale: 2, text: 'New shoes and a watch, and no eligibility questions.' } },
        { label: 'Turn it down', hint: 'Play it safe', fx: { confidence: 1, text: 'You handed the envelope back and kept the trophy.' } }
      ] },
    { key: 'hs_sat', icon: '✏️', title: 'The SAT on a meet weekend', weight: 1.1, ignore: 2,
      when: { level: 'hs', weeks: [4, 10] },
      text: 'Your SAT is Saturday morning, the same day as an invitational.',
      choices: [
        { label: 'Take the test', hint: 'Grades, miss the race', fx: { gpa: [0.2, 3], ratings: { academics: 1 }, text: 'You finished the test with time to spare. The team ran without you.' } },
        { label: 'Reschedule it', cost: 60, hint: '−$60', fx: { money: -60, text: 'A $60 change fee, and you race Saturday.' } },
        { label: 'Race, then take it tired next month', hint: 'Grades take a small hit', fx: { gpa: [-0.1, 2], text: 'You raced. The make-up test date is the week of finals.' } }
      ] },
    { key: 'hs_prank', icon: '🎭', title: 'The crosstown rival', weight: 0.9, ignore: 1,
      when: { level: 'hs', weeks: [4, 11] },
      text: 'Your teammates want to paint the rival school\'s rock the night before the big dual meet.',
      choices: [
        { label: 'Go with them', hint: 'Fun, risky', fx: { bond: 4 }, outcomes: [
          { p: 0.7, fx: { morale: 3, text: 'Your school colors were on their rock by sunrise.' } },
          { p: 0.3, fx: { suspend: [1, 'a school prank the night before a meet'], text: 'Security cameras. The whole group sat out the meet.' } }] },
        { label: 'Stay home', hint: 'Sleep', fx: { fatigue: -2, text: 'You heard all about it on the bus.' } },
        { label: 'Talk them out of it', hint: 'Leadership', fx: { ratings: { leadership: 1 }, bond: -1, text: 'A few called you a buzzkill. Nobody got suspended.' } }
      ] },
    { key: 'hs_visit_trip', icon: '🚗', title: 'An unofficial visit', weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [2, 12] },
      text: 'Your dream school is a six-hour drive away. An unofficial visit means gas, a hotel and a weekend off training.',
      choices: [
        { label: 'Make the trip', cost: 200, hint: '−$200, motivation', fx: { money: -200, morale: 5, confidence: 2, text: 'You stood on their course and pictured yourself racing there.' } },
        { label: 'Take the virtual tour', hint: 'Free', fx: { text: 'A video tour and a nice email from an assistant coach.' } }
      ] },
    { key: 'hs_highlight', icon: '🎬', title: 'A recruiting video', weight: 1, ignore: 2,
      when: { level: 'hs', weeks: [3, 12] },
      text: 'Recruits are posting race videos for college coaches. A local filmer charges $120.',
      choices: [
        { label: 'Hire the filmer', cost: 120, hint: '−$120, more attention', fx: { money: -120, fame: 4, text: 'Drone shots, slow motion and a lot of views.' } },
        { label: 'Make it yourself', hint: 'Some attention', fx: { fame: 2, fatigue: 1, text: 'Your phone, your mom on the course and a free editing app.' } },
        { label: 'Let the results talk', hint: 'Skip it', fx: { confidence: 1, text: 'Your times are on the internet already.' } }
      ] },
    { key: 'hs_run_store', icon: '👟', title: 'The running store', weight: 1.2, ignore: 1,
      when: { level: 'hs', weeks: [1, 21] },
      text: 'The local running store offers you weekend shifts: $300 for the season, plus a shoe discount.',
      choices: [
        { label: 'Take the shifts', hint: '+$300, less rest', fx: { money: 300, fatigue: 2, dev: [0.96, 4], text: 'You now know every shoe in the store by feel.' } },
        { label: 'Say no', hint: 'Rest', fx: { text: 'Weekends stay for racing and recovery.' } }
      ] },
    { key: 'hs_parent_plan', icon: '📋', title: "Your parent's training plan", weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [3, 11] },
      text: 'Your parent read an article and wants you running doubles on top of team practice.',
      choices: [
        { label: 'Run the doubles', hint: 'Faster, injury risk', fx: { dev: [1.08, 4], inj: [1.35, 4], fatigue: 3, text: 'Morning miles before school. Your legs are heavy.' } },
        { label: 'Stick with the coach', hint: 'Safe', fx: { morale: -1, text: 'You talked it through at dinner. The coach\'s plan stays.' } },
        { label: 'A few easy doubles', hint: 'Middle ground', fx: { dev: [1.03, 4], fatigue: 1, text: 'Short, easy shakeouts twice a week.' } }
      ] },
    { key: 'hs_quitting', icon: '🚪', title: 'A teammate wants to quit', weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [3, 10] },
      text: '{teammate} tells you they are thinking about quitting the team to focus on other things.',
      choices: [
        { label: 'Talk them into staying', hint: 'Team bond', fx: { bond: 3, ratings: { leadership: 1 }, text: '{teammate} is staying through the end of the season.' } },
        { label: 'Support their choice', hint: 'Kind', fx: { morale: 1, text: '{teammate} thanked you for not making it weird.' } }
      ] },
    { key: 'hs_fundraiser', icon: '🍫', title: 'The team fundraiser', weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [2, 9] },
      text: 'Everyone has to sell candy bars to pay for the team bus to state. Your box is $100 worth.',
      choices: [
        { label: 'Sell them door to door', hint: 'Team bond, tired', fx: { bond: 3, fatigue: 2, text: 'Every neighbor on your street bought one.' } },
        { label: 'Buy the box yourself', cost: 100, hint: '−$100', fx: { money: -100, text: 'You are eating candy bars until Christmas.' } },
        { label: 'Skip it', hint: 'Teammates notice', fx: { bond: -3, text: 'The coach noticed your empty sales sheet.' } }
      ] },
    { key: 'hs_calc_test', icon: '📐', title: 'The calculus test', weight: 1.1, ignore: 2,
      when: { level: 'hs', weeks: [5, 12] },
      text: 'A calculus test on Friday could decide your semester grade, and colleges will see it.',
      choices: [
        { label: 'Study all week', hint: 'Grades, tired', fx: { gpa: [0.3, 3], fatigue: 2, text: 'You know derivatives in your sleep now.' } },
        { label: 'Cram Thursday night', hint: 'A gamble', fx: { fatigue: 2 }, outcomes: [
          { p: 0.5, fx: { gpa: [0.15, 2], text: 'It worked. Barely.' } },
          { p: 0.5, fx: { gpa: [-0.2, 2], text: 'It did not work.' } }] },
        { label: 'Hope for the best', hint: 'Grades slip', fx: { gpa: [-0.15, 2], morale: 1, text: 'A C-minus. Your parents were not thrilled.' } }
      ] },
    { key: 'hs_essay', icon: '📝', title: 'A local scholarship', weight: 1, ignore: 1,
      when: { level: 'hs', weeks: [15, 21] },
      text: 'The town Rotary Club gives a $500 scholarship to a senior athlete. It takes an essay and an interview.',
      choices: [
        { label: 'Apply', hint: 'Maybe $500', fx: { fatigue: 1 }, outcomes: [
          { p: 0.45, fx: { money: 500, morale: 4, text: 'You won. The check comes at graduation.' } },
          { p: 0.55, fx: { ratings: { academics: 1 }, text: 'Runner-up. The essay will come in handy for college.' } }] },
        { label: 'Skip it', hint: 'Not worth it', fx: { text: 'Somebody else got the check.' } }
      ] },
    { key: 'hs_grad_money', icon: '🎁', title: 'Graduation money', weight: 1.4, ignore: 0,
      when: { level: 'hs', weeks: [18, 21] },
      text: 'Relatives are giving you graduation money: $400 in cards so far.',
      choices: [
        { label: 'Save it for college', hint: '+$400', fx: { money: 400, text: 'It is in the bank for textbooks and pizza.' } },
        { label: 'Throw a grad party', hint: '+$150, a great night', fx: { money: 150, morale: 6, bond: 2, text: 'Your whole team came. Best night of senior year.' } },
        { label: 'Buy a summer training trip', hint: 'A fitter freshman fall', fx: { flag: 'altitudeSummer', morale: 2, text: 'Two weeks at a summer running camp in the mountains.' } }
      ] },
    // ---- College, in season and out (35) ----
    { key: 'party_before_meet', icon: '🎉', title: 'Party the night before a meet', weight: 1.2, ignore: 2,
      when: { level: 'college', weeks: [4, 14] },
      text: '{teammate} is throwing a party Friday night. The team bus leaves at 6 a.m.',
      choices: [
        { label: 'Go and stay late', hint: 'Bonds up, legs down', fx: { bond: 6, fatigue: 8, buyIn: -3, morale: 3, text: 'Legendary party. You slept the whole bus ride.' } },
        { label: 'Show up, leave by ten', hint: 'Balanced', fx: { bond: 3, morale: 1, text: 'You made an appearance and got your sleep.' } },
        { label: 'Stay in', hint: 'Fresh legs', fx: { bond: -2, fatigue: -2, buyIn: 1, text: 'Quiet night. Sharp legs.' } }
      ] },
    { key: 'spring_break', icon: '🌴', title: 'Spring break', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [16, 19] },
      text: 'Your friends are going to Florida for spring break. Your share is $900. The team has an optional training week on campus.',
      choices: [
        { label: 'Go to Florida', cost: 900, hint: '−$900, morale', fx: { money: -900, morale: 8, dev: [0.8, 2], text: 'Tan, broke, happy.' } },
        { label: 'Training week', hint: 'Fitness, coach notices', fx: { buyIn: 4, dev: [1.15, 2], morale: -2, text: 'A week of doubles with the die-hards.' } }
      ] },
    { key: 'exam_workout', icon: '📝', title: 'Exam day, workout day', weight: 1.2, ignore: 1,
      when: { level: 'college', weeks: [5, 12] },
      text: 'Your hardest midterm lands the morning after the key workout of the week.',
      choices: [
        { label: 'Study all night', hint: 'Grade over workout', fx: { gpa: [0.4, 1], fatigue: 5, text: 'You crushed the exam and dragged through the workout.' } },
        { label: 'Ask to move the workout', hint: 'Talk to the coach', fx: { buyIn: -1, gpa: [0.2, 1], text: '{coach} let you run it solo the next day.' } },
        { label: 'Wing the exam', hint: 'Workout first', fx: { gpa: [-0.5, 1], dev: [1.05, 1], text: 'Great workout. The exam was a guessing game.' } }
      ] },
    { key: 'local_ad', icon: '🍕', title: 'A local ad', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [1, 21], minFame: 28, nil: true },
      text: "A pizza place near campus wants you in a TV spot. It's a half-day shoot for {deal}.",
      choices: [
        { label: 'Take the deal', hint: '{deal}, a little fame', fx: { fatigue: 2, nil: 600, fame: 3, text: 'You are now "the pizza runner" around town.' } },
        { label: 'Pass', hint: 'Keep it simple', fx: { text: 'You told them maybe after the season.' } }
      ] },
    { key: 'brand_post', icon: '📱', title: 'A sponsored post', weight: 1.1, ignore: 1,
      when: { level: 'college', weeks: [1, 21], minFame: 30, nil: true },
      text: 'An energy drink brand offers {deal} for one sponsored post. Your followers might notice it is not your usual drink.',
      choices: [
        { label: 'Post it', hint: '{deal}', fx: { morale: -2, nil: 300, fame: 1, text: 'Easy money. A few comments called you a sellout.' } },
        { label: 'Decline', hint: 'Authenticity', fx: { fame: 1, text: 'Your followers liked that you keep it real.' } }
      ] },
    // A brand conflict: the team's apparel contract comes first, unless
    // your coach signs off (the odds follow your relationship).
    { key: 'shoe_rep', icon: '👟', title: 'A brand conflict', weight: 1.2, ignore: 2,
      when: { level: 'college', weeks: [1, 21], minFame: 28, nil: true },
      text: "{brand} wants you in a campaign for {deal}. {school} is a {sponsor} school, and the team contract says no rival brands without the coach's approval.",
      choices: [
        { label: 'Ask {coach} to sign off', hint: 'Depends on your relationship', pc: [['The deal, if approved'], ['Coach may say no']], fx: { coach: 'brandAsk' } },
        { label: 'Sign it anyway', hint: '{deal}, breaks the team contract', fx: { nil: 2500, rel: -4 }, outcomes: [
          { p: 0.55, fx: { text: 'The money cleared, and nobody said a word. Yet.' } },
          { p: 0.3, fx: { rel: -6, buyIn: -4, text: 'The equipment manager saw the post. {coach} made you take it down, and you are on thin ice.' } },
          { p: 0.15, fx: { suspend: [1, 'breaking the team apparel contract'], fame: -3, bond: -2, text: '{sponsor} complained to the athletic director. You sit out a week.' } }] },
        { label: 'Turn it down', hint: 'Loyalty', fx: { buyIn: 2, rel: 1, text: 'You told them you are a {sponsor} athlete. {coach} heard about it.' } }
      ] },
    { key: 'study_group', icon: '📚', title: 'The late-night study group', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [3, 13] },
      text: 'A study group in your {major} class meets from 9 p.m. to midnight. They are good, and they want you in.',
      choices: [
        { label: 'Join', hint: 'Grades up, sleep down', fx: { gpa: [0.3, 4], fatigue: 3, text: 'Your notes have never been better.' } },
        { label: 'Study alone, earlier', hint: 'Protect sleep', fx: { bond: -1, gpa: [0.1, 4], text: 'You kept your bedtime.' } }
      ] },
    { key: 'part_time_job', icon: '☕', title: 'A part-time job', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [1, 21] },
      text: 'The campus coffee shop needs weekend shifts. It pays about $1,200 over the next two months.',
      choices: [
        { label: 'Take the shifts', hint: '+$1,200, more fatigue', fx: { money: 1200, fatigue: 4, dev: [0.92, 6], text: 'You can make a mean oat latte now.' } },
        { label: 'No thanks', hint: 'Time to run', fx: { text: 'You kept your weekends for running.' } }
      ] },
    { key: 'help_teammate', icon: '🤝', title: 'A teammate in a slump', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [3, 15] },
      text: "{teammate} is in a slump and asks if you'll do their easy runs with them for a couple of weeks.",
      choices: [
        { label: 'Run with them', hint: 'Bonds, leadership', fx: { dev: [0.97, 2], bond: 6, ratings: { leadership: 1 }, morale: 2, text: '{teammate} is back on track, and they will not forget it.' } },
        { label: 'Stay on your own schedule', hint: 'Your training first', fx: { bond: -2, text: 'You told them you had your own plan.' } }
      ] },
    { key: 'pace_workout', icon: '⏱️', title: 'Pace a teammate', weight: 1, ignore: 0,
      when: { level: 'college', weeks: [3, 14] },
      text: "{coach} asks you to pace {teammate}'s hard workout on what should be your easy day.",
      choices: [
        { label: 'Do it', hint: 'Coach trust, fatigue', fx: { buyIn: 5, fatigue: 5, bond: 3, text: 'Perfect splits. {coach} noticed.' } },
        { label: 'Ask to skip it', hint: 'Protect your legs', fx: { buyIn: -3, fatigue: -1, text: 'Someone else paced it. {coach} was a little short with you.' } }
      ] },
    { key: 'charity_5k', icon: '🎗️', title: 'A charity 5K', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [1, 21] },
      text: "A children's hospital wants you to run their charity 5K on Sunday and sign autographs after.",
      choices: [
        { label: 'Run it', hint: 'Fame, morale, fatigue', fx: { fame: 3, morale: 4, fatigue: 3, text: 'You raised money and signed a lot of race bibs.' } },
        { label: 'Send a signed shirt', hint: 'Rest', fx: { fame: 1, text: 'They auctioned the shirt for $300.' } }
      ] },
    { key: 'podcast', icon: '🎙️', title: 'A podcast invite', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [1, 21], minFame: 12 },
      text: 'A popular running podcast wants an hour with you. They like spicy takes.',
      choices: [
        { label: 'Bring the heat', hint: 'Big fame swing', fx: {}, outcomes: [
          { p: 0.55, fx: { fame: 7, confidence: 2, text: 'The episode blew up. Everyone is quoting you.' } },
          { p: 0.45, fx: { fame: 2, buyIn: -5, morale: -3, text: 'A comment about your conference got clipped. {coach} was not amused.' } }] },
        { label: 'Play it safe', hint: 'Small fame', fx: { fame: 3, text: 'A solid, friendly interview.' } },
        { label: 'Decline', hint: 'Nothing', fx: { text: 'Maybe next year.' } }
      ] },
    { key: 'trash_talk', icon: '💬', title: 'Trash talk online', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [3, 15], minFame: 10 },
      text: 'A runner from a rival school posted that you are "all hype." People are tagging you.',
      choices: [
        { label: 'Clap back', hint: 'Fame, pressure', fx: { fame: 4, confidence: 2, buyIn: -2, text: 'Your reply got more likes than their post.' } },
        { label: 'Let your racing talk', hint: 'Composure', fx: { ratings: { mentalToughness: 1 }, text: 'You screenshotted it and taped it to your wall.' } }
      ] },
    { key: 'fad_diet', icon: '🥗', title: 'The miracle diet', weight: 0.8, ignore: 1,
      when: { level: 'college', weeks: [1, 21] },
      text: '{teammate} swears a very strict diet made them faster. They want you to try it for a month.',
      choices: [
        { label: 'Try it', hint: 'Risky', fx: {}, outcomes: [
          { p: 0.3, fx: { fatigue: -3, confidence: 2, text: 'You actually feel lighter and sharper.' } },
          { p: 0.7, fx: { fatigue: 8, inj: [1.3, 4], morale: -3, text: 'You were running on empty. Your legs felt awful.' } }] },
        { label: 'Talk to the team dietitian', hint: 'Safe', fx: { fatigue: -1, text: 'The dietitian talked you both out of it.' } }
      ] },
    { key: 'gaming_tourney', icon: '🎮', title: 'The all-night tournament', weight: 0.9, ignore: 1,
      when: { level: 'college', weeks: [1, 21] },
      text: 'Your roommate is hosting a video game tournament that runs until 3 a.m. The prize pool is $200.',
      choices: [
        { label: 'Enter', hint: 'Fun, sleep loss', fx: { fatigue: 6, morale: 4 }, outcomes: [
          { p: 0.3, fx: { money: 200, text: 'You won the whole thing. $200 richer.' } },
          { p: 0.7, fx: { text: 'Out in the semifinals at 2 a.m.' } }] },
        { label: 'Earplugs and bed', hint: 'Sleep', fx: { morale: -1, text: 'You slept through most of it.' } }
      ] },
    { key: 'internship', icon: '💼', title: 'A summer internship', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [16, 20] },
      text: 'A company in your field offers a paid summer internship: $3,000 and real experience, but long days.',
      choices: [
        { label: 'Take it', hint: '+$3,000, less summer training', fx: { money: 3000, ratings: { academics: 2 }, dev: [0.75, 6], text: 'Great experience. Your summer mileage suffered.' } },
        { label: 'Train all summer', hint: 'Fitness', fx: { dev: [1.1, 6], buyIn: 2, text: 'You stacked up a big summer of miles.' } }
      ] },
    { key: 'altitude_invite', icon: '🏔️', title: 'A teammate altitude trip', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [16, 21], notFinal: true },
      text: "A few teammates are renting a cabin at altitude for three weeks. Your share is $1,200.",
      choices: [
        { label: 'Go', cost: 1200, hint: '−$1,200, summer boost', fx: { money: -1200, bond: 6, flag: 'altitudeSummer', text: 'Thin air, long runs, great company.' } },
        { label: 'Stay home', hint: 'Save money', fx: { bond: -2, text: 'You followed their runs on social media.' } }
      ] },
    { key: 'birthday_21', icon: '🎂', title: "A friend's 21st", weight: 1, ignore: 1,
      when: { level: 'college', weeks: [1, 21] },
      text: "Your best friend's 21st birthday is a full weekend in the city. It will cost about $300.",
      choices: [
        { label: 'Celebrate', cost: 300, hint: '−$300, morale', fx: { money: -300, morale: 6, fatigue: 6, text: 'A weekend you will tell stories about.' } },
        { label: 'Dinner only', hint: 'Middle ground', cost: 60, fx: { money: -60, morale: 2, text: 'You made the toast and went home.' } },
        { label: 'Skip it', hint: 'Training', fx: { morale: -4, text: 'They said they understood. They sort of did.' } }
      ] },
    { key: 'research_lab', icon: '🔬', title: 'A professor notices you', weight: 0.9, ignore: 1,
      when: { level: 'college', weeks: [1, 21] },
      text: 'Your {major} professor invites you to help in their lab, about eight hours a week.',
      choices: [
        { label: 'Join the lab', hint: 'Academics up, less time', fx: { ratings: { academics: 3 }, gpa: [0.2, 6], fatigue: 2, text: 'You are learning more than any class could teach.' } },
        { label: 'Politely decline', hint: 'Focus on running', fx: { text: 'They told you the door stays open.' } }
      ] },
    { key: 'captain_vote', icon: '©️', title: 'Captain elections', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [1, 3] },
      text: 'The team is voting for captains. You could put your name in.',
      choices: [
        { label: 'Run for captain', hint: 'Leadership', fx: {}, outcomes: [
          { p: 0.5, fx: { ratings: { leadership: 3 }, bond: 5, buyIn: 3, morale: 4, captain: true, text: 'You were voted a captain. The team is yours to lead this year.' } },
          { p: 0.5, fx: { ratings: { leadership: 1 }, morale: -2, text: 'You came up a few votes short, but people noticed you stepped up.' } }] },
        { label: 'Back a teammate', hint: 'Bonds', fx: { bond: 4, text: 'You campaigned for {teammate}. They won.' } }
      ] },
    { key: 'media_day', icon: '📸', title: 'Media day', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [2, 5], minFame: 10 },
      text: 'At conference media day a reporter asks if your team can win the title.',
      choices: [
        { label: '"We are winning it."', hint: 'Bold', fx: { fame: 4, confidence: 3, buyIn: -1, text: 'Your quote made every preview.' } },
        { label: '"One race at a time."', hint: 'Humble', fx: { buyIn: 2, text: '{coach} liked that answer.' } }
      ] },
    { key: 'supplement', icon: '💊', title: 'A sketchy supplement', weight: 0.8, ignore: 1,
      when: { level: 'college', weeks: [1, 21] },
      text: 'A guy at the gym swears by a "recovery" supplement. The label lists ingredients you do not recognize.',
      choices: [
        { label: 'Try it', hint: 'Risky', fx: {}, outcomes: [
          { p: 0.6, fx: { fatigue: -3, text: 'Nothing bad happened. Maybe it helped?' } },
          { p: 0.4, fx: { suspend: [4, 'a failed drug test from a tainted supplement'], morale: -8, fame: -4, text: 'It was laced with a banned substance. You failed a test.' } }] },
        { label: 'Ask the team trainer', hint: 'Safe', fx: { buyIn: 1, text: 'The trainer threw it straight in the trash.' } }
      ] },
    { key: 'thanksgiving', icon: '🦃', title: 'Thanksgiving at home?', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [14, 17] },
      text: 'Flights home for Thanksgiving are $450. The team stays on campus to train.',
      choices: [
        { label: 'Fly home', cost: 450, hint: '−$450, morale', fx: { money: -450, morale: 7, text: 'You needed that.' } },
        { label: 'Stay with the team', hint: 'Bonds', fx: { bond: 5, morale: -2, buyIn: 2, text: 'A team Friendsgiving. Not bad.' } }
      ] },
    { key: 'kid_fan', icon: '🧒', title: 'Your biggest fan', weight: 0.8, ignore: 0,
      when: { level: 'college', weeks: [1, 21], minFame: 18 },
      text: "A ten-year-old wrote you a letter. They want to run with you someday.",
      choices: [
        { label: 'Invite them to practice', hint: 'Fame, morale', fx: { fatigue: 2, fame: 3, morale: 5, text: 'The video of you two running a lap went everywhere.' } },
        { label: 'Write back', hint: 'Kind', fx: { morale: 2, text: 'You sent a signed photo and a note.' } }
      ] },
    { key: 'booster_gift', icon: '⌚', title: 'An alum with a gift', weight: 0.8, ignore: 1,
      when: { level: 'college', weeks: [1, 21], minFame: 25 },
      text: 'An alum wants to give you a $2,000 watch "for representing {school} so well." It is not part of any NIL deal.',
      choices: [
        { label: 'Accept it', hint: 'Against the rules', fx: { money: 0, flag: 'watchGift' }, outcomes: [
          { p: 0.7, fx: { morale: 3, text: 'You wear it to class. Nobody asks.' } },
          { p: 0.3, fx: { suspend: [2, 'an impermissible benefit from an alum'], morale: -5, text: 'Compliance found out. You sat out two weeks.' } }] },
        { label: 'Turn it into an NIL deal', hint: 'Do it right', fx: { nil: 800, text: 'Compliance helped you sign a proper appearance deal instead.' } },
        { label: 'Decline', hint: 'Safe', fx: { buyIn: 1, text: 'You thanked them and declined.' } }
      ] },
    { key: 'icy_roads', icon: '🧊', title: 'Ice on the roads', weight: 0.8, ignore: 0,
      when: { level: 'college', weeks: [15, 21] },
      text: 'The roads are icy for your long run. The treadmill is boring but safe.',
      choices: [
        { label: 'Treadmill', hint: 'Safe', fx: { morale: -2, text: 'Ninety minutes staring at a wall.' } },
        { label: 'Brave the ice', hint: 'Risky', fx: { morale: 2 }, outcomes: [
          { p: 0.8, fx: { text: 'Slow, careful and fine.' } },
          { p: 0.2, fx: { injure: 2, text: 'You slipped and tweaked your ankle.' } }] }
      ] },
    { key: 'team_tattoo', icon: '🖋️', title: 'The team tattoo pact', weight: 0.7, ignore: 1,
      when: { level: 'college', weeks: [14, 18] },
      text: 'After the season, the seniors want everyone to get a matching tattoo. It is $150.',
      choices: [
        { label: 'Get it', cost: 150, hint: 'Bonds', fx: { money: -150, bond: 8, morale: 3, text: 'Forever {school}.' } },
        { label: 'Pass', hint: 'Not for you', fx: { bond: -2, text: 'They gave you a little grief about it.' } }
      ] },
    { key: 'group_project', icon: '👥', title: 'The group project', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [6, 13] },
      text: 'Your group project partners have vanished. It is due Friday.',
      choices: [
        { label: 'Do it yourself', hint: 'Grade safe, tired', fx: { gpa: [0.2, 2], fatigue: 4, text: 'Two late nights and an A.' } },
        { label: 'Email the professor', hint: 'Fair', fx: { morale: -2, gpa: [0.1, 2], text: 'The professor split the grades.' } },
        { label: 'Let it slide', hint: 'Grade hit', fx: { gpa: [-0.4, 2], text: 'The project was a mess.' } }
      ] },
    { key: 'tutor_kids', icon: '🍎', title: 'Tutoring kids', weight: 0.8, ignore: 1,
      when: { level: 'college', weeks: [1, 21] },
      text: 'A local school needs athletes to tutor kids two afternoons a week.',
      choices: [
        { label: 'Sign up', hint: 'Morale, fame', fx: { morale: 4, fame: 2, fatigue: 1, ratings: { leadership: 1 }, text: 'The kids think you are the coolest person alive.' } },
        { label: 'Not this semester', hint: 'No time', fx: { text: 'Maybe next semester.' } }
      ] },
    { key: 'skip_recovery', icon: '🧊', title: 'Ice bath or concert?', weight: 0.9, ignore: 1,
      when: { level: 'college', weeks: [4, 14] },
      text: 'Your favorite band is in town tonight, right after a brutal workout. Recovery is supposed to come first.',
      choices: [
        { label: 'Go to the concert', cost: 90, hint: '−$90, morale, fatigue', fx: { money: -90, morale: 6, fatigue: 5, text: 'Worth it. Your legs disagree.' } },
        { label: 'Recover', hint: 'Fresh legs', fx: { fatigue: -3, morale: -2, text: 'Ice bath, foam roller, bed by ten.' } }
      ] },
    { key: 'freshman_prank', icon: '🤡', title: 'The freshman prank', weight: 0.8, ignore: 1,
      when: { level: 'college', weeks: [2, 10] },
      text: "The underclassmen are planning to fill the seniors' van with balloons before a meet.",
      choices: [
        { label: 'Help out', hint: 'Bonds, coach risk', fx: { bond: 6 }, outcomes: [
          { p: 0.7, fx: { morale: 3, text: 'Everyone, even the seniors, loved it.' } },
          { p: 0.3, fx: { buyIn: -5, fatigue: 4, text: '{coach} found out and made everyone run extra hill repeats.' } }] },
        { label: 'Stay out of it', hint: 'Safe', fx: { text: 'You watched from a safe distance.' } }
      ] },
    { key: 'shortcut', icon: '✂️', title: 'Cutting the long run', weight: 1, ignore: 1,
      when: { level: 'college', weeks: [3, 14] },
      text: "A group wants to cut today's long run short and say they ran the full distance.",
      choices: [
        { label: 'Cut it with them', hint: 'Bonds, less training', fx: { bond: 3, dev: [0.9, 1], fatigue: -2 }, outcomes: [
          { p: 0.75, fx: { text: 'Nobody noticed.' } },
          { p: 0.25, fx: { buyIn: -8, text: "{coach} checked everyone's watch data. Busted." } }] },
        { label: 'Run the full thing', hint: 'Coach trust', fx: { buyIn: 3, bond: -2, text: 'You finished alone, a little smug.' } }
      ] },
    { key: 'merch_line', icon: '👕', title: 'Your own merch', weight: 0.8, ignore: 1,
      when: { level: 'college', weeks: [1, 21], minFame: 25 },
      text: 'A designer offers to launch a shirt line with your name. You put up $500 for the first run.',
      choices: [
        { label: 'Launch it', cost: 500, hint: '−$500, could pay off', fx: { money: -500 }, outcomes: [
          { p: 0.55, fx: { money: 1800, fame: 4, text: 'Sold out in a weekend. $1,800 back.' } },
          { p: 0.45, fx: { money: 200, text: 'You still have most of the shirts in your closet.' } }] },
        { label: 'Not now', hint: 'Keep your money', fx: { text: 'Maybe after a big season.' } }
      ] },
    { key: 'investment', icon: '📈', title: 'A hot investment tip', weight: 0.7, ignore: 1,
      when: { level: 'college', weeks: [1, 21] },
      text: '{teammate} is sure a new crypto coin will double. They want you to put in $1,000.',
      choices: [
        { label: 'Invest $1,000', cost: 1000, hint: 'Gamble', fx: { money: -1000 }, outcomes: [
          { p: 0.35, fx: { money: 2200, morale: 3, text: 'It more than doubled. You cashed out.' } },
          { p: 0.65, fx: { money: 150, morale: -3, text: 'It crashed. You got $150 back.' } }] },
        { label: 'Pass', hint: 'Safe', fx: { text: 'You kept your money in the bank.' } }
      ] },
    { key: 'car_trouble', icon: '🚗', title: 'Car trouble', weight: 0.8, ignore: 1,
      when: { level: 'college', weeks: [1, 21] },
      text: 'Your ride died. A repair is $700, or you can bike and bus everywhere for a while.',
      choices: [
        { label: 'Fix it', cost: 700, hint: '−$700', fx: { money: -700, text: 'Back on the road.' } },
        { label: 'Bike and bus', hint: 'Tiring', fx: { fatigue: 3, morale: -2, text: 'Extra miles you did not ask for.' } }
      ] },
    // ---- Choices with consequences (2026 update) ----
    { key: 'ride_home', icon: '🚗', title: 'The ride home', weight: 0.8, ignore: 2,
      when: { level: 'college', weeks: [1, 21] },
      text: "It's 1 a.m. after a party. {teammate} has been drinking all night and offers to drive you both home.",
      choices: [
        { label: 'Get in the car', hint: 'Risky', fx: {}, outcomes: [
          { p: 0.7, fx: { text: 'You made it home. You both got lucky, and you both know it.' } },
          { p: 0.18, fx: { injure: 6, morale: -8, text: 'They clipped a curb at forty. Your ankle took the hit: six weeks out.' } },
          { p: 0.12, fx: { suspend: [2, 'a team rules violation after a DUI stop'], bond: -4, fame: -5, rel: -6, text: 'Police lights. {teammate} was arrested, and the team suspended you both.' } }] },
        { label: 'Take the keys, call a ride', cost: 35, hint: '−$35, leadership', fx: { money: -35, bond: 2, ratings: { leadership: 1 }, text: '{teammate} was mad that night and grateful in the morning.' } },
        { label: 'Walk home', hint: 'Long night', fx: { fatigue: 3, text: 'Two miles in the cold. You were in bed by two.' } }
      ] },

    // ---- Captain decisions (only while you are captain) ----
    { key: 'cap_curfew', icon: '🌙', title: 'Curfew', weight: 1.4, ignore: 2,
      when: { level: 'college', weeks: [4, 14], captain: true },
      text: '{teammate} snuck out the night before a meet and you are the only one who knows. As captain, it is your call.',
      choices: [
        { label: 'Tell the coach', hint: 'Coach trust, a teammate upset', fx: { rel: 3, mate: -6, text: '{teammate} sat out the race. {coach} trusts you more; {teammate} will not look at you.' } },
        { label: 'Handle it yourself', hint: 'Team trust, a risk', fx: { mate: 2 }, outcomes: [
          { p: 0.7, fx: { bond: 3, ratings: { leadership: 1 }, text: 'A hard talk on the bus. It will not happen again.' } },
          { p: 0.3, fx: { rel: -5, text: '{coach} found out anyway and wanted to know why their captain kept quiet.' } }] },
        { label: 'Let it slide', hint: 'Easy now', fx: { mate: 3, buyIn: -2, text: 'Nothing happened. This time.' } }
      ] },
    { key: 'cap_meeting', icon: '🗣️', title: "A captain's meeting", weight: 1.4, ignore: 2,
      when: { level: 'college', weeks: [5, 13], captain: true },
      text: 'The team ran flat last weekend, and everyone is looking at you to say something.',
      choices: [
        { label: 'Call a players-only meeting', hint: 'Could go either way', fx: {}, outcomes: [
          { p: 0.65, fx: { bond: 6, confidence: 2, ratings: { leadership: 1 }, text: 'Honest words, a few tears and a fired-up practice the next day.' } },
          { p: 0.35, fx: { bond: -3, text: 'It turned into a blame session. Not your best moment.' } }] },
        { label: 'Talk to the coach for the team', hint: 'Coach trust', fx: { rel: 3, bond: 1, text: '{coach} heard you out and lightened the next workout.' } },
        { label: 'Lead by example', hint: 'Extra miles', fx: { fatigue: 4, ratings: { workEthic: 1 }, bond: 2, text: 'You were first to practice and last to leave all week.' } }
      ] },
    { key: 'cap_bonding', icon: '🏕️', title: 'Team bonding', weight: 1.2, ignore: 2,
      when: { level: 'college', weeks: [1, 6], captain: true },
      text: 'As captain, you get to plan the team bonding weekend. It comes out of your pocket.',
      choices: [
        { label: 'A cabin weekend', cost: 300, hint: '−$300, big team bond', fx: { money: -300, bond: 8, morale: 3, fatigue: 2, text: 'Campfires, a lake run and inside jokes for the rest of the season.' } },
        { label: 'A team dinner', cost: 100, hint: '−$100', fx: { money: -100, bond: 4, text: 'Pasta for thirty and a lot of laughing.' } },
        { label: 'Skip it this year', hint: 'Saves money', fx: { bond: -3, text: 'A few teammates asked what happened to bonding weekend.' } }
      ] },
    { key: 'cap_feud', icon: '🥊', title: 'A team feud', weight: 1.2, ignore: 2,
      when: { level: 'college', weeks: [3, 14], captain: true },
      text: '{teammate} and {rival} are feuding, and it is splitting the team in two.',
      choices: [
        { label: 'Sit them both down', hint: 'Leadership, could fail', fx: {}, outcomes: [
          { p: 0.6, fx: { bond: 5, mate: 2, ratings: { leadership: 2 }, text: 'They shook hands. The locker room exhaled.' } },
          { p: 0.4, fx: { bond: -2, mate: -2, text: 'It got loud. Now they are both annoyed with you.' } }] },
        { label: "Take {teammate}'s side", hint: 'One friend closer', fx: { mate: 8, bond: -3, text: 'You backed {teammate}. Half the team noticed.' } },
        { label: 'Stay out of it', hint: 'Not your fight', fx: { bond: -2, text: 'It fizzled out eventually. Some people wished you had stepped in.' } }
      ] },

    // ---- Your last season (only in it) ----
    { key: 'senior_night', icon: '🌹', title: 'Senior night', weight: 1.6, ignore: 0,
      when: { level: 'college', weeks: [8, 11], final: true },
      text: "It's your last home meet. Your family is flying in for the senior ceremony, and {coach} offers to let you sit out the race and just enjoy the night.",
      choices: [
        { label: 'Race it for them', hint: 'One more home race', fx: { morale: 5, confidence: 2, fatigue: 2, bond: 3, text: 'You ran your heart out on your home course with your family at the finish.' } },
        { label: 'Take the night off', hint: 'Fresh for the championships', fx: { morale: 4, fatigue: -4, text: 'Flowers, photos and a long dinner with your family. Your legs thanked you.' } },
        { label: 'Give your spot to a freshman', hint: 'Team first', fx: { bond: 5, ratings: { leadership: 2 }, rel: 2, text: 'A freshman got their first home race. The team will remember that.' } }
      ] },
    { key: 'last_race', icon: '🏁', title: 'The last championship run', weight: 1.6, ignore: 1,
      when: { level: 'college', weeks: [12, 14], final: true },
      text: "This is your last championship season. Your body is tired, and it's the last time you'll wear this jersey.",
      choices: [
        { label: 'Leave nothing out there', hint: 'All in, tired legs', fx: { confidence: 3, ratings: { mentalToughness: 2 }, fatigue: 3, text: 'You told yourself there is no saving anything for next year now.' } },
        { label: 'Soak it all in', hint: 'Calm and loose', fx: { morale: 6, fatigue: -2, text: 'You stopped worrying about times and started enjoying every mile.' } },
        { label: 'Write letters to the team', hint: 'Team bond', fx: { bond: 6, ratings: { leadership: 1 }, text: 'One letter for every teammate. A few of them cried.' } }
      ] },
    { key: 'grad_school', icon: '🎓', title: 'What comes next', weight: 1.4, ignore: 2,
      when: { level: 'college', weeks: [16, 20], final: true },
      text: "Grad school applications are due, and a running club wants you to keep racing after college. You can't do both well this month.",
      choices: [
        { label: 'Apply to grad school', hint: 'Grades and academics', fx: { gpa: [0.3, 3], ratings: { academics: 2 }, fatigue: 2, flag: 'gradSchool', text: 'Three applications, one personal statement you are proud of.' } },
        { label: 'Keep training to race after college', hint: 'Fitness', fx: { dev: [1.12, 4], flag: 'postCollegiate', text: 'You told the club you are in. The mileage is creeping up.' } },
        { label: 'Take a real break', hint: 'Rest and morale', fx: { morale: 6, fatigue: -6, text: 'You slept in for the first time in four years.' } }
      ] },
    { key: 'summer_job', icon: '🧰', title: 'Summer job or summer miles', weight: 1.2, ignore: 1,
      when: { level: 'college', weeks: [1, 3] },
      text: 'A summer job pays $1,800, but the shifts start at 6 a.m., right when your mileage should peak.',
      choices: [
        { label: 'Take the job', hint: '+$1,800, less training', fx: { money: 1800, dev: [0.88, 3], fatigue: 3, text: 'Good money, early alarms and a lot of tired runs.' } },
        { label: 'Train full-time', hint: 'Summer boost', fx: { dev: [1.1, 3], money: -200, text: 'Run, eat, sleep, repeat. Your bank account noticed.' } },
        { label: 'Work weekends only', hint: 'A little of both', fx: { money: 600, text: 'A weekend shift at the running store. Some money, most of the miles.' } }
      ] },
  ];


  /* The romance's middle (shared by 'romance' and 'romanceW'; partner
   * pronouns come from the {ps}/{po}/{pp} tokens). Making it official leads
   * to the birthday conflict, then a meet, jealousy (or a rough patch) and
   * meeting the family before the summer. Keeping it casual has its own
   * branch. */
  const ROMANCE_MIDDLE = {
    casual: { title: 'Just casual', ignore: 1,
      text: 'You said casual. Now someone has posted a photo of {partner} at a party with someone else.',
      choices: [
        { label: 'Ask to make it official', hint: 'Could go either way', fx: {}, outcomes: [
          { p: 0.6, fx: { morale: 6, flag: 'dating', text: '"I was waiting for you to ask." You\'re officially a couple.' }, next: ['conflict', 3] },
          { p: 0.4, fx: { morale: -6, text: '"You had your chance." {Ps} is seeing the other person now.' } }] },
        { label: 'Keep it casual', hint: 'No strings', fx: { morale: -1 }, outcomes: [
          { p: 0.5, fx: { text: 'Casual it is. You still see each other.' }, next: ['future', 5] },
          { p: 0.5, fx: { morale: -3, text: 'It faded out on its own.' } }] },
        { label: 'End it', hint: 'Focus', fx: { morale: -3, dev: [1.03, 2], text: 'You deleted the photos and went for a long run.' } }] },
    meet: { title: '{partner} at the meet', ignore: 1,
      text: '{partner} wants to come watch your next race: front row at the finish, holding a sign {ps} made. The team will meet {po} for the first time.',
      choices: [
        { label: 'Love it', hint: 'A lift, or nerves', fx: { morale: 3 }, outcomes: [
          { p: 0.6, fx: { confidence: 3, race: [0.993, 1], text: 'You heard {po} at the two-mile mark and found another gear.' }, next: ['jealous', 3] },
          { p: 0.4, fx: { confidence: -2, race: [1.006, 1], text: 'You spent the first mile looking for {po} in the crowd. Not your best race.' }, next: ['jealous', 3] }] },
        { label: 'Bring {po} to the team dinner instead', hint: 'Team bond', fx: { bond: 3, morale: 3, text: 'Your teammates grilled {po} for an hour. {Ps} passed.' }, next: ['jealous', 3] },
        { label: 'Ask {po} to watch the stream', hint: 'Race-day focus', fx: { morale: -2, confidence: 1, text: '{Ps} said it was fine. It was mostly fine.' }, next: ['jealous', 3] }] },
    jealous: { title: 'Jealous', ignore: 0,
      text: '{partner} has noticed how many long runs you do with {teammate}, and the late-night texts about splits. {Ps} asks, quietly, whether something is going on.',
      choices: [
        { label: 'Reassure {po}', hint: 'Probably enough', fx: {}, outcomes: [
          { p: 0.7, fx: { morale: 2, text: 'A long talk on the couch. {Ps} believes you.' }, next: ['holidays', 3] },
          { p: 0.3, fx: { morale: -3, text: '{Ps} says {ps} believes you. {Ps} still glances at your phone when it buzzes.' }, next: ['holidays', 3] }] },
        { label: 'Get {po} and {teammate} together', hint: 'A friend and a partner', fx: { mate: 3, morale: 3, text: 'Tacos for three. By the end of the night {partner} and {teammate} were teasing you together.' }, next: ['holidays', 3] },
        { label: 'Get defensive', hint: 'Risky', fx: {}, outcomes: [
          { p: 0.5, fx: { morale: -4, text: 'It turned into your first real fight.' }, next: ['rocky', 2] },
          { p: 0.5, fx: { morale: -1, text: 'You snapped, then apologized. {Ps} let it go.' }, next: ['holidays', 3] }] }] },
    rocky: { title: 'A rough patch', ignore: 1,
      text: 'Since the fight, {partner} has been distant: short texts, early nights, "I\'m just tired."',
      choices: [
        { label: 'A grand gesture', cost: 150, hint: '−$150, romance', fx: { money: -150 }, outcomes: [
          { p: 0.75, fx: { morale: 6, text: 'A picnic where you first studied together. {Ps} laughed for the first time in weeks.' }, next: ['holidays', 3] },
          { p: 0.25, fx: { morale: -8, unflag: 'dating', text: '"Flowers don\'t fix it." {Ps} ended it that night.' } }] },
        { label: 'Give {po} space', hint: 'Could go either way', fx: {}, outcomes: [
          { p: 0.5, fx: { morale: 2, text: 'A week later {ps} showed up at your door with coffee.' }, next: ['holidays', 3] },
          { p: 0.5, fx: { morale: -8, unflag: 'dating', text: 'The space became permanent.' } }] },
        { label: 'End it', hint: 'A clean break', fx: { morale: -6, unflag: 'dating', ratings: { mentalToughness: 1 }, text: 'You both knew. It still hurt.' } }] },
    holidays: { title: 'Meeting the family', ignore: 2,
      text: '{partner} wants you to come home with {po} over break and meet {pp} family. Your own family is expecting you, and your coach wants big miles over break.',
      choices: [
        { label: 'Go home with {po}', hint: 'Romance, your family misses you', fx: { morale: 4, flag: 'metFamily' }, outcomes: [
          { p: 0.7, fx: { morale: 3, text: '{Pp} parents loved you. {Pp} little brother wants to run cross country now.' }, next: ['future', 5] },
          { p: 0.3, fx: { morale: -3, text: '{Pp} dad asked what you plan to do "for a real job." Dinner was long.' }, next: ['future', 5] }] },
        { label: 'Bring {po} home to yours', cost: 250, hint: '−$250 travel', fx: { money: -250, morale: 6, flag: 'metFamily', text: 'Your mom pulled out the baby pictures. {Ps} has never laughed harder.' }, next: ['future', 5] },
        { label: 'Split the break', hint: 'Both, tired legs', fx: { morale: 3, fatigue: 5, text: 'Two families, two airports and a long run in each town.' }, next: ['future', 5] },
        { label: 'Too soon', hint: 'Training', fx: { dev: [1.04, 2] }, outcomes: [
          { p: 0.6, fx: { text: '{Ps} understood. You ran a lot of miles.' }, next: ['future', 5] },
          { p: 0.4, fx: { morale: -4, text: '"Too soon" landed badly.' }, next: ['future', 5] }] }] }
  };

  /* ================= multi-week storylines ================= */
  AC.STORYLINES = [
    // ---- High school storylines (they end when you leave for college) ----
    { key: 'hs_pizza_job', icon: '🍕', title: 'The pizza place', weight: 1.1, when: { level: 'hs', weeks: [2, 9] }, stages: {
      start: { title: 'Now hiring', ignore: 1,
        text: "Tony's Pizza is hiring for Friday and Saturday nights. It pays, and half the school hangs out there.",
        choices: [
          { label: 'Take the job', hint: 'Money every week', fx: { money: 150, morale: 2, text: 'First shift done: $150 and a free large pie.' }, next: ['busy', 3] },
          { label: 'Pass', hint: 'Keep weekends for running', fx: { text: 'Your Saturday mornings stay fresh.' } }] },
      busy: { title: 'Championship season shifts', ignore: 1,
        text: "Tony wants you to work the Friday before the league meet. It's his busiest night.",
        choices: [
          { label: 'Work the shift', hint: '+$120, tired legs', fx: { money: 120, fatigue: 4, text: 'Home at midnight smelling like garlic. The race was rough.' }, next: ['end', 6] },
          { label: 'Ask for the night off', hint: 'He might not like it', fx: {}, outcomes: [
            { p: 0.6, fx: { text: '"Go win it, kid." Tony gave you the night off.' }, next: ['end', 6] },
            { p: 0.4, fx: { morale: -3, text: 'Tony gave your shifts to someone else. You are out of a job.' } }] }] },
      end: { title: 'Last shift', ignore: 0,
        text: 'The season is over, and Tony asks if you want to keep working through the winter.',
        choices: [
          { label: 'Keep working', hint: '+$400 through spring', fx: { money: 400, dev: [0.95, 4], text: 'A winter of shifts and a fat savings account for college.' } },
          { label: 'Hang up the apron', hint: 'Focus on spring', fx: { money: 60, morale: 2, text: 'Tony gave you a going-away tip and a free pizza for life.' } }] }
    } },
    { key: 'hs_recruit_circus', icon: '📞', title: 'The recruiting circus', weight: 1.1, when: { level: 'hs', weeks: [2, 8], minFame: 8 }, stages: {
      start: { title: 'The phone will not stop', ignore: 1,
        text: 'College coaches are calling and texting every night. Your homework is piling up.',
        choices: [
          { label: 'Answer every call', hint: 'Attention, tired', fx: { fame: 3, fatigue: 2, gpa: [-0.15, 2], text: 'You know every coach in the country by voice now.' }, next: ['pressure', 4] },
          { label: 'Set call hours', hint: 'Balance', fx: { ratings: { mentalToughness: 1 }, text: 'Tuesdays and Thursdays, 7 to 9. The rest of the week is yours.' }, next: ['pressure', 4] },
          { label: 'Let your parents screen them', hint: 'Calm', fx: { morale: 2, fame: -1, text: 'Your mom now has a spreadsheet.' }, next: ['pressure', 4] }] },
      pressure: { title: 'A hard sell', ignore: 1,
        text: 'One coach says your scholarship offer expires Friday if you do not commit.',
        choices: [
          { label: 'Call their bluff', hint: 'Confidence', fx: {}, outcomes: [
            { p: 0.7, fx: { confidence: 3, text: 'Friday came and went. The offer is still there.' } },
            { p: 0.3, fx: { morale: -3, text: 'They gave the spot to someone else. Plenty of schools left.' } }] },
          { label: 'Ask your coach for advice', hint: 'Trust', fx: { ratings: { raceIQ: 1 }, text: '"Exploding offers are a tactic. Take your time."' } }] }
    } },
    { key: 'hs_club_conflict', icon: '⚔️', title: 'Club vs. school', weight: 0.9, when: { level: 'hs', weeks: [3, 8] }, stages: {
      start: { title: 'Two coaches', ignore: 1,
        text: 'Your summer club coach wants you racing a club meet the same weekend as a school invitational.',
        choices: [
          { label: 'Race for your school', hint: 'Loyalty', fx: { bond: 3, text: 'Your school coach noticed. So did your teammates.' } },
          { label: 'Race the club meet', hint: 'A faster field', fx: { confidence: 2, bond: -3, text: 'A fast field and a big PR. Your teammates were not thrilled.' }, next: ['fallout', 2] }] },
      fallout: { title: 'The fallout', ignore: 0,
        text: 'Your school coach wants to talk about where your loyalty is.',
        choices: [
          { label: 'Apologize', hint: 'Mend it', fx: { bond: 2, morale: -1, text: '"Just tell me next time." Fair.' } },
          { label: 'Defend your choice', hint: 'Stand firm', fx: {}, outcomes: [
            { p: 0.5, fx: { confidence: 1, text: 'You two agreed to disagree.' } },
            { p: 0.5, fx: { suspend: [1, 'missing a team meet without permission'], text: 'You sit out the next meet.' } }] }] }
    } },
    { key: 'hs_local_legend', icon: '📰', title: 'Local legend', weight: 1, when: { level: 'hs', weeks: [4, 10], raced: true }, stages: {
      start: { title: 'Front page', ignore: 1,
        text: 'The local paper wants to put you on the front page of the sports section.',
        choices: [
          { label: 'Do the interview', hint: 'Fame', fx: { fame: 4, morale: 2, text: '"{town} runner chases a state title." Your grandma bought ten copies.' }, next: ['expectations', 3] },
          { label: 'Decline', hint: 'Stay under the radar', fx: { text: 'They ran a box score instead.' } }] },
      expectations: { title: 'Everyone is watching', ignore: 0,
        text: 'Strangers at the grocery store ask if you are going to win state. The pressure is real.',
        choices: [
          { label: 'Use it as fuel', hint: 'Confidence or nerves', fx: {}, outcomes: [
            { p: 0.6, fx: { confidence: 4, text: 'You love the spotlight.' } },
            { p: 0.4, fx: { confidence: -3, morale: -2, text: 'Your stomach is in knots before every race now.' } }] },
          { label: 'Talk to your coach about nerves', hint: 'Calm', fx: { ratings: { mentalToughness: 2 }, text: '"Run your race. The rest is noise."' } }] }
    } },
    { key: 'hs_best_friend', icon: '🫂', title: 'Recruited together', weight: 1, when: { level: 'hs', weeks: [5, 12] }, stages: {
      start: { title: 'A pact', ignore: 1,
        text: '{teammate}, your best friend on the team, wants the two of you to commit to the same college.',
        choices: [
          { label: 'Make the pact', hint: 'Friendship, less freedom', fx: { bond: 4, morale: 3, text: 'You shook on it. Now you both need offers from the same place.' }, next: ['choice', 8] },
          { label: 'Keep your options open', hint: 'Honest', fx: { bond: -1, text: '{teammate} understood. Mostly.' } }] },
      choice: { title: 'Different offers', ignore: 1,
        text: '{teammate} got an offer from a school that did not offer you, and they want to take it.',
        choices: [
          { label: 'Tell them to go', hint: 'A good friend', fx: { morale: -1, ratings: { leadership: 1 }, text: 'You helped them pack for their official visit.' } },
          { label: 'Ask them to wait', hint: 'Strains things', fx: { bond: -3, text: 'They waited a week, then signed anyway.' } }] }
    } },
    // Romance comes in two storylines, one for each gender of runner.
    { key: 'romance', icon: '💕', title: 'Romance', weight: 1.2, when: { level: 'college', weeks: [2, 18], gender: 'M' }, stages: {
      start: { title: 'A study partner', ignore: 1,
        text: 'A girl from your {major} class, {partner}, asks if you want to study together before the exam. She is funny, and you keep thinking about her.',
        choices: [
          { label: 'Say yes', hint: 'See where it goes', fx: { morale: 3, gpa: [0.1, 2], text: 'Three hours of "studying." Mostly talking.' }, next: ['date', 2] },
          { label: 'Keep it about class', hint: 'Ends it', fx: { gpa: [0.15, 2], text: 'You kept it about class. She got the message.' } }] },
      date: { title: 'The first date', ignore: 2,
        text: '{partner} asks you to dinner Friday. The team leaves early Saturday.',
        choices: [
          { label: 'Go and stay out late', hint: 'Romance, tired legs', fx: { morale: 6, fatigue: 5, money: -60, text: 'You closed the restaurant down.' }, next: ['official', 3] },
          { label: 'Early dinner', hint: 'Both', fx: { morale: 4, money: -40, text: 'Dinner at six, home by nine. She thought it was cute.' }, next: ['official', 3] },
          { label: 'Rain check', hint: 'Risky', fx: { morale: -2 }, outcomes: [
            { p: 0.5, fx: { text: 'She understood. Next week, then.' }, next: ['official', 3] },
            { p: 0.5, fx: { morale: -3, text: 'She stopped texting back.' } }] }] },
      official: { title: 'Making it official', ignore: 1,
        text: '{partner} wants to know what this is. Is she your girlfriend now?',
        choices: [
          { label: 'Make it official', hint: 'Happy, needs time', fx: { morale: 8, confidence: 2, flag: 'dating', text: 'You are officially a couple.' }, next: ['conflict', 4] },
          { label: 'Keep it casual', hint: 'Freedom', fx: { morale: -2, text: 'She said okay, but she seemed hurt.' }, next: ['casual', 3] }] },
      conflict: { title: 'A birthday on race weekend', ignore: 2,
        text: "{partner}'s birthday falls on the weekend of a big meet. She knows you can't be there, but she's disappointed.",
        choices: [
          { label: 'Plan a surprise for after', cost: 200, hint: '−$200, romance', fx: { money: -200, morale: 6, text: 'You came home with flowers and a reservation. She cried (the good kind).' }, next: ['meet', 3] },
          { label: 'Ask to skip the trip', hint: 'Coach will not love it', fx: { buyIn: -8, morale: 4, text: "{coach} said no, and now you're in their doghouse." }, next: ['meet', 3] },
          { label: 'Video call between races', hint: 'Small gesture', fx: { morale: -1, text: 'It was sweet, but it was a phone screen.' }, next: ['meet', 3] }] },
      ...ROMANCE_MIDDLE,
      future: { title: 'Summer plans', ignore: 0,
        text: '{partner} landed a summer internship across the country. What happens to you two?',
        choices: [
          { label: 'Try long distance', hint: 'Uncertain', fx: {}, outcomes: [
            { p: 0.6, fx: { morale: 5, flag: 'longTerm', text: 'Daily calls and a visit in July. It is working.' } },
            { p: 0.4, fx: { morale: -8, unflag: 'dating', text: 'By August it had faded out.' } }] },
          { label: 'End it kindly', hint: 'Sad, clean', fx: { morale: -6, unflag: 'dating', ratings: { mentalToughness: 1 }, text: 'A hard conversation, done with care.' } },
          { label: 'Spend the summer with her', hint: 'Morale up, training down', fx: { morale: 8, dev: [0.8, 6], flag: 'longTerm', text: 'A summer you will never forget. Your mileage log is thin.' } }] }
    } },
    { key: 'romanceW', icon: '💕', title: 'Romance', weight: 1.2, when: { level: 'college', weeks: [2, 18], gender: 'W' }, stages: {
      start: { title: 'A study partner', ignore: 1,
        text: 'A guy from your {major} class, {partner}, asks if you want to study together before the exam. He is funny, and you keep thinking about him.',
        choices: [
          { label: 'Say yes', hint: 'See where it goes', fx: { morale: 3, gpa: [0.1, 2], text: 'Three hours of "studying." Mostly talking.' }, next: ['date', 2] },
          { label: 'Keep it about class', hint: 'Ends it', fx: { gpa: [0.15, 2], text: 'You kept it about class. He got the message.' } }] },
      date: { title: 'The first date', ignore: 2,
        text: '{partner} asks you out to dinner Friday. The team leaves early Saturday.',
        choices: [
          { label: 'Go and stay out late', hint: 'Romance, tired legs', fx: { morale: 6, fatigue: 5, money: -60, text: 'You closed the restaurant down.' }, next: ['official', 3] },
          { label: 'Early dinner', hint: 'Both', fx: { morale: 4, money: -40, text: 'Dinner at six, home by nine. He thought it was cute.' }, next: ['official', 3] },
          { label: 'Rain check', hint: 'Risky', fx: { morale: -2 }, outcomes: [
            { p: 0.5, fx: { text: 'He understood. Next week, then.' }, next: ['official', 3] },
            { p: 0.5, fx: { morale: -3, text: 'He stopped texting back.' } }] }] },
      official: { title: 'Making it official', ignore: 1,
        text: '{partner} wants to know what this is. Is he your boyfriend now?',
        choices: [
          { label: 'Make it official', hint: 'Happy, needs time', fx: { morale: 8, confidence: 2, flag: 'dating', text: 'You are officially a couple.' }, next: ['conflict', 4] },
          { label: 'Keep it casual', hint: 'Freedom', fx: { morale: -2, text: 'He said okay, but he seemed hurt.' }, next: ['casual', 3] }] },
      conflict: { title: 'A birthday on race weekend', ignore: 2,
        text: "{partner}'s birthday falls on the weekend of a big meet. He knows you can't be there, but he's disappointed.",
        choices: [
          { label: 'Plan a surprise for after', cost: 200, hint: '−$200, romance', fx: { money: -200, morale: 6, text: 'You came home with a cake and a reservation. He was speechless.' }, next: ['meet', 3] },
          { label: 'Ask to skip the trip', hint: 'Coach will not love it', fx: { buyIn: -8, morale: 4, text: "{coach} said no, and now you're in their doghouse." }, next: ['meet', 3] },
          { label: 'Video call between races', hint: 'Small gesture', fx: { morale: -1, text: 'It was sweet, but it was a phone screen.' }, next: ['meet', 3] }] },
      ...ROMANCE_MIDDLE,
      future: { title: 'Summer plans', ignore: 0,
        text: '{partner} landed a summer internship across the country. What happens to you two?',
        choices: [
          { label: 'Try long distance', hint: 'Uncertain', fx: {}, outcomes: [
            { p: 0.6, fx: { morale: 5, flag: 'longTerm', text: 'Daily calls and a visit in July. It is working.' } },
            { p: 0.4, fx: { morale: -8, unflag: 'dating', text: 'By August it had faded out.' } }] },
          { label: 'End it kindly', hint: 'Sad, clean', fx: { morale: -6, unflag: 'dating', ratings: { mentalToughness: 1 }, text: 'A hard conversation, done with care.' } },
          { label: 'Spend the summer with him', hint: 'Morale up, training down', fx: { morale: 8, dev: [0.8, 6], flag: 'longTerm', text: 'A summer you will never forget. Your mileage log is thin.' } }] }
    } },
    { key: 'roommate', icon: '🛏️', title: 'The roommate', weight: 1, when: { level: 'college', weeks: [1, 8] }, stages: {
      start: { title: 'A messy roommate', ignore: 3,
        text: 'Your roommate has people over until 2 a.m. most nights, and the room is a disaster.',
        choices: [
          { label: 'Talk to them', hint: 'Direct', fx: {}, outcomes: [
            { p: 0.6, fx: { fatigue: -3, morale: 2, text: 'They apologized and set quiet hours.' } },
            { p: 0.4, fx: { morale: -2, text: 'They rolled their eyes.' }, next: ['worse', 2] }] },
          { label: 'Go to the RA', hint: 'Official', fx: { fatigue: -2, morale: -1, text: 'The RA stepped in. Things are icy but quiet.' } },
          { label: 'Move out', cost: 600, hint: '−$600', fx: { money: -600, fatigue: -4, morale: 3, text: 'New room, new peace.' } },
          { label: 'Put up with it', hint: 'Sleep suffers', fx: { fatigue: 4, text: 'You bought earplugs and hoped for the best.' }, next: ['worse', 2] }] },
      worse: { title: 'It gets worse', ignore: 0,
        text: 'You have barely slept in two weeks. Your training log shows it.',
        choices: [
          { label: 'Sleep on a teammate\'s couch', hint: 'Bonds', fx: { bond: 4, fatigue: -4, morale: -2, text: '{teammate} let you crash until housing found you a new room.' } },
          { label: 'Pay to move', cost: 600, hint: '−$600', fx: { money: -600, fatigue: -5, text: 'Done. You should have done it sooner.' } },
          { label: 'Grit it out', hint: 'Fatigue', fx: { fatigue: 7, morale: -4, text: 'The semester ends eventually.' } }] }
    } },
    { key: 'hidden_pain', icon: '🦴', title: 'The nagging pain', weight: 1, when: { level: 'college', weeks: [3, 13] }, stages: {
      start: { title: 'A sore shin', ignore: 1,
        text: 'Your shin has ached for a week. It gets better once you warm up, mostly.',
        choices: [
          { label: 'Tell the trainer', hint: 'Lose a week', fx: { injure: 1, buyIn: 2, text: 'Shin splints. A week of cross-training and it settled down.' } },
          { label: 'Keep running', hint: 'Gamble', fx: { inj: [1.3, 3], text: 'You iced it and kept quiet.' }, next: ['worse', 2] }] },
      worse: { title: 'It is getting worse', ignore: 1,
        text: 'Now it hurts walking to class. You can still run, sort of.',
        choices: [
          { label: 'Come clean now', hint: 'Two or three weeks out', fx: { injure: 3, buyIn: -1, text: 'A stress reaction caught early. Three weeks off.' } },
          { label: 'Hide it until the season ends', hint: 'Big gamble', fx: {}, outcomes: [
            { p: 0.45, fx: { morale: 2, text: 'Somehow it held up.' } },
            { p: 0.55, fx: { injure: 8, buyIn: -6, morale: -8, text: 'It became a stress fracture. Eight weeks out, and the staff is upset you hid it.' } }] }] }
    } },
    { key: 'old_exams', icon: '🗂️', title: 'The answer key', weight: 0.9, when: { level: 'college', weeks: [4, 12] }, stages: {
      start: { title: 'Last year\'s exam', ignore: 0,
        text: "A friend has last year's final for your hardest class, answers included. Rumor says the professor reuses questions.",
        choices: [
          { label: 'Decline', hint: 'Honest', fx: { ratings: { mentalToughness: 1 }, text: 'You studied the hard way.' } },
          { label: 'Take a look', hint: 'Grades up, risky', fx: { gpa: [0.6, 3], text: 'Half the questions looked very familiar.' }, next: ['hearing', 3] }] },
      hearing: { title: 'An honor code hearing', ignore: 1,
        text: 'Half the class aced the final. The professor reported it, and you have been called in.',
        choices: [
          { label: 'Confess', hint: 'Grade hit, no suspension', fx: { gpa: [-1.2, 3], morale: -4, buyIn: -2, text: 'You took a zero on the exam. It could have been worse.' } },
          { label: 'Deny everything', hint: 'Gamble', fx: {}, outcomes: [
            { p: 0.5, fx: { text: 'They could not prove anything.' } },
            { p: 0.5, fx: { suspend: [4, 'an honor code violation'], gpa: [-1, 3], morale: -8, fame: -4, text: 'They had the group chat. You are suspended from competition.' } }] }] }
    } },
    { key: 'viral', icon: '🔥', title: 'Going viral', weight: 1, when: { level: 'college', weeks: [4, 15], raced: true, minFame: 18 }, stages: {
      start: { title: 'Your finish goes viral', ignore: 1,
        text: 'A clip of your finish from this week has two million views. Your phone will not stop buzzing.',
        choices: [
          { label: 'Lean in: post content', hint: 'Fame, distraction', fx: { fame: 10, fatigue: 2, text: 'Your follower count exploded.' }, next: ['brand', 2] },
          { label: 'Stay focused', hint: 'Small fame', fx: { morale: -2, fame: 4, buyIn: 2, text: 'You turned your notifications off.' } }] },
      brand: { title: 'The big brand calls', ignore: 1,
        text: 'A national sportswear brand offers {deal} for a three-month campaign.',
        choices: [
          { label: 'Sign it', hint: '{deal}', fx: { nil: 4000, fame: 5, text: 'Your face is on a billboard downtown.' }, next: ['backlash', 3] },
          { label: 'Turn it down', hint: 'Stay humble', fx: { buyIn: 2, text: 'You said you wanted to earn it on the course first.' } }] },
      backlash: { title: 'The backlash', ignore: 0,
        text: 'People are saying you care more about content than racing. Your last race was not great.',
        choices: [
          { label: 'Post a response video', hint: 'Fame swing', fx: {}, outcomes: [
            { p: 0.5, fx: { fame: 4, morale: 3, text: 'Your honest video won people back.' } },
            { p: 0.5, fx: { fame: -3, morale: -4, text: 'It made it worse.' } }] },
          { label: 'Go quiet and train', hint: 'Composure', fx: { ratings: { mentalToughness: 2 }, buyIn: 2, text: 'You logged off and let your next race speak.' } }] }
    } },
    { key: 'family', icon: '🏠', title: 'Trouble at home', weight: 0.9, when: { level: 'college', weeks: [1, 21] }, stages: {
      start: { title: 'A call from home', ignore: 2,
        text: 'Your parent lost their job. They tell you not to worry, but money is tight at home.',
        choices: [
          { label: 'Send $1,000 home', cost: 1000, hint: '−$1,000', fx: { money: -1000, morale: 2, text: 'They argued, then said thank you.' }, next: ['update', 4] },
          { label: 'Pick up a job', hint: '+money, fatigue', fx: { money: 600, fatigue: 4, dev: [0.9, 4], text: 'Extra shifts to help where you can.' }, next: ['update', 4] },
          { label: 'Focus on school and running', hint: 'Worry lingers', fx: { morale: -4, text: 'You call home more often.' }, next: ['update', 4] }] },
      update: { title: 'News from home', ignore: 0,
        text: 'Your parent found a new job. They are proud of how you handled it.',
        choices: [
          { label: 'Celebrate with them', hint: 'Morale', fx: { morale: 7, text: 'A long phone call and a lot of laughing.' } }] }
    } },
    { key: 'rival', school: true, icon: '⚔️', title: 'The teammate rivalry', weight: 1, when: { level: 'college', weeks: [3, 10] }, stages: {
      start: { title: 'A rival on your own team', ignore: 2,
        text: '{rival} is fighting you for the last varsity spots, and it is getting tense at practice.',
        choices: [
          { label: 'Train together', hint: 'Push each other', fx: { bond: 4, dev: [1.08, 3], text: 'You started doing every workout side by side.' }, next: ['race', 2] },
          { label: 'Get in their head', hint: 'Confidence, bonds down', fx: { confidence: 3, bond: -5, text: 'A few comments at practice. They noticed.' }, next: ['race', 2] },
          { label: 'Ignore it', hint: 'Neutral', fx: { text: 'You kept your head down.' }, next: ['race', 2] }] },
      race: { title: 'The showdown', ignore: 0,
        text: 'This weekend you and {rival} are side by side for the last mile. Everyone is watching.',
        choices: [
          { label: 'Go with them, then kick', hint: 'Compete', fx: {}, outcomes: [
            { p: 0.5, fx: { confidence: 4, morale: 3, text: 'You out-kicked {rival} at the line.' } },
            { p: 0.5, fx: { confidence: -2, ratings: { mentalToughness: 1 }, text: '{rival} edged you. You will remember it.' } }] },
          { label: 'Work together to pass others', hint: 'Team first', fx: { bond: 5, buyIn: 3, text: 'You two moved up ten places together.' } }] }
    } },
    { key: 'booster', school: true, icon: '💵', title: 'The booster', weight: 0.8, when: { level: 'college', weeks: [1, 21], minFame: 12 }, stages: {
      start: { title: 'Cash in an envelope', ignore: 0,
        text: 'A booster slips you an envelope with $5,000 "to help with expenses." No contract, no paperwork.',
        choices: [
          { label: 'Give it back', hint: 'Clean', fx: { ratings: { mentalToughness: 1 }, text: 'You handed it back.' } },
          { label: 'Report it to compliance', hint: 'Coach trust', fx: { buyIn: 5, fame: 1, text: 'Compliance thanked you, and the booster was banned.' } },
          { label: 'Keep it', hint: 'Against the rules', fx: { money: 5000, text: 'You put the envelope in your sock drawer.' }, next: ['inquiry', 4] }] },
      inquiry: { title: 'An NCAA inquiry', ignore: 1,
        text: 'NCAA investigators are asking about payments to athletes, and your name came up.',
        choices: [
          { label: 'Come clean', hint: 'Short suspension, repay', fx: { money: -5000, suspend: [3, 'an impermissible benefit'], buyIn: -4, morale: -5, text: 'You repaid it and sat out three weeks.' } },
          { label: 'Deny it', hint: 'Big gamble', fx: {}, outcomes: [
            { p: 0.5, fx: { text: 'The inquiry went nowhere.' } },
            { p: 0.5, fx: { money: -5000, suspend: [8, 'impermissible benefits and lying to investigators'], buyIn: -10, fame: -8, morale: -10, text: 'They found the bank deposit. Eight weeks suspended.' } }] }] }
    } },
    { key: 'anxiety', icon: '🧠', title: 'Race-day nerves', weight: 0.9, when: { level: 'college', weeks: [4, 14] }, stages: {
      start: { title: 'The nerves are winning', ignore: 1,
        text: 'You have barely slept before the last two races, and you felt sick on the start line.',
        choices: [
          { label: 'See the team counselor', hint: 'Long-term help', fx: { morale: 3, text: 'You started weekly sessions.' }, next: ['progress', 3] },
          { label: 'Push through it', hint: 'Risky', fx: {}, outcomes: [
            { p: 0.4, fx: { ratings: { mentalToughness: 2 }, text: 'You found a way through.' } },
            { p: 0.6, fx: { confidence: -5, morale: -4, text: 'It got worse.' }, next: ['progress', 3] }] },
          { label: 'Talk to {coach}', hint: 'Coach trust', fx: { buyIn: 3, morale: 2, text: '{coach} shared their own story. It helped.' }, next: ['progress', 3] }] },
      progress: { title: 'Finding your calm', ignore: 0,
        text: 'You have a pre-race routine now: breathing, music, a few words you repeat to yourself.',
        choices: [
          { label: 'Stick with the routine', hint: 'Confidence', fx: { confidence: 6, ratings: { mentalToughness: 2, consistency: 1 }, morale: 3, text: 'You toed the next line calm and ready.' } }] }
    } },
    { key: 'party_crew', icon: '🍻', title: 'The party crew', weight: 0.9, when: { level: 'college', weeks: [2, 9] }, stages: {
      start: { title: 'An invitation', ignore: 1,
        text: 'A group of upperclassmen, the team\'s party crew, want you to come out with them every weekend.',
        choices: [
          { label: 'Join them', hint: 'Bonds, grades and legs down', fx: { bond: 7, gpa: [-0.2, 4], fatigue: 3, flag: 'partyCrew', text: 'Your weekends got a lot more interesting.' }, next: ['crackdown', 3] },
          { label: 'Now and then', hint: 'Balanced', fx: { bond: 3, text: 'You go out once in a while.' }, next: ['crackdown', 3] },
          { label: 'Not your scene', hint: 'Focus', fx: { bond: -3, buyIn: 1, text: 'They stopped asking.' } }] },
      crackdown: { title: 'The crackdown', ignore: 0,
        text: '{coach} heard about the weekends and called a team meeting.',
        choices: [
          { label: 'Own your part', hint: 'Honest', fx: { buyIn: 4, fatigue: 4, text: 'You owned it and ran the punishment miles without complaint.' } },
          { label: 'Keep quiet', hint: 'Gamble', fx: {}, outcomes: [
            { p: 0.5, fx: { text: 'Your name never came up.' } },
            { p: 0.5, fx: { buyIn: -6, fatigue: 6, text: '{coach} knew exactly who was there.' } }] }] }
    } },
    // ---- Choices with consequences (2026 update): what happens next varies
    //      from career to career. ----
    { key: 'epo', icon: '🩸', title: 'The blood booster', weight: 0.7, when: { level: 'college', weeks: [1, 12] }, stages: {
      start: { title: 'An offer in the parking lot', ignore: 1,
        text: 'A runner from your summer group pulls you aside. They have EPO, microdosed so it "clears in days." "Everyone at the top is on something." A cycle costs $800.',
        choices: [
          { label: 'Take it', cost: 800, hint: 'Immensely faster for weeks, huge risk', fx: { money: -800, race: [0.955, 9], dev: [1.2, 9], inj: [1.15, 9], confidence: 5, fatigue: -6, flag: 'epo', text: 'Your workouts suddenly felt easy. Too easy. You are running splits you have never seen.' }, outcomes: [
            { p: 0.4, fx: {}, next: ['test', 5] },
            { p: 0.3, fx: {}, next: ['test', 8] },
            { p: 0.3, fx: {}, next: ['again', 9] }] },
          { label: 'Turn it down', hint: 'Clean', fx: { ratings: { mentalToughness: 2 }, confidence: 1, text: 'You walked away. You will beat them the honest way.' } },
          { label: 'Tell your coach', hint: 'Coach trust, team drama', fx: { rel: 4, buyIn: 3, bond: -2, text: '{coach} thanked you and reported it. Word got around about who talked.' } }] },
      test: { title: 'The testers are here', ignore: 0,
        text: 'Two drug testers are waiting at practice with your name on their list.',
        choices: [
          { label: 'Give the sample', hint: 'Pray', fx: {}, outcomes: [
            { p: 0.5, fx: { morale: -6, text: 'The A sample came back positive. Until the B sample confirms it, you can still race.' }, next: ['bsample', 3] },
            { p: 0.5, fx: { text: 'Clean. The microdose cleared in time. Nobody knows.' }, next: ['again', 6] }] },
          { label: 'Duck the test', hint: 'A missed test counts too', fx: {}, outcomes: [
            { p: 0.6, fx: { suspend: [12, 'a missed drug test'], fame: -8, rel: -10, text: 'A missed test is a violation. You are suspended for twelve weeks.' } },
            { p: 0.4, fx: { flag: 'missedTest', text: 'You said you were sick. They bought it, but you are on their radar now.' }, next: ['test', 4] }] }] },
      bsample: { title: 'The B sample', ignore: 0,
        text: 'The lab has tested your B sample. It matches the first one.',
        choices: [
          { label: 'Accept the result', hint: 'Banned', fx: { suspend: [42, 'a positive test for EPO'], fame: -25, morale: -15, rel: -25, coach: 'exitCut', flag: 'doper', text: 'Confirmed. You are banned from competition for two seasons, your scholarship is gone, and every result since the parking lot carries an asterisk.' } },
          { label: 'Fight it with a lawyer', cost: 2000, hint: '−$2,000, a long shot', fx: { money: -2000 }, outcomes: [
            { p: 0.25, fx: { text: 'Your lawyer finds a broken seal on the sample kit. The case is thrown out.' } },
            { p: 0.75, fx: { suspend: [42, 'a positive test for EPO'], fame: -30, morale: -15, rel: -25, coach: 'exitCut', flag: 'doper', text: 'The appeal fails. Two seasons banned, your scholarship gone and your name in every headline.' } }] }] },
      again: { title: 'Another cycle?', ignore: 1,
        text: 'Your supplier texts: "Championship season is coming. Want another cycle?"',
        choices: [
          { label: 'One more cycle', cost: 800, hint: 'Immensely faster again, more risk', fx: { money: -800, race: [0.955, 9], dev: [1.18, 9], inj: [1.15, 9], confidence: 3, text: 'Another cycle. Your times kept dropping.' }, outcomes: [
            { p: 0.55, fx: {}, next: ['test', 3] },
            { p: 0.45, fx: {}, next: ['retest', 24] }] },
          { label: 'Stop for good', hint: 'Walk away', fx: { morale: 2 }, outcomes: [
            { p: 0.7, fx: { text: 'You blocked the number. Nobody ever found out.' } },
            { p: 0.3, fx: { text: 'You blocked the number. You hope that is the end of it.' }, next: ['retest', 30] }] }] },
      retest: { title: 'The retest', ignore: 0,
        text: 'An anti-doping lab retested stored samples with a new method. Your name is on the list.',
        choices: [
          { label: 'Admit it', hint: 'Banned, but honest', fx: { suspend: [21, 'a positive retest for EPO'], fame: -20, rel: -15, morale: -10, flag: 'doper', text: 'You admitted it. Your old results now carry an asterisk.' } },
          { label: 'Hire a lawyer', cost: 2000, hint: '−$2,000, a gamble', fx: { money: -2000 }, outcomes: [
            { p: 0.4, fx: { text: "The lab's chain of custody had holes. The case was dropped." } },
            { p: 0.6, fx: { suspend: [42, 'a positive retest for EPO'], fame: -30, rel: -20, morale: -12, coach: 'exitCut', flag: 'doper', text: 'You lost. Two seasons banned, your scholarship gone and your name in every headline.' } }] }] }
    } },
    { key: 'betting', icon: '🎲', title: 'The betting app', weight: 0.8, when: { level: 'college', weeks: [3, 13] }, stages: {
      start: { title: 'Just a little action', ignore: 1,
        text: "Your roommate's betting app takes bets on college cross country. NCAA rules ban athletes from betting on any college sport.",
        choices: [
          { label: 'Bet $100 on yourself', hint: 'Against the rules', fx: { money: -100 }, outcomes: [
            { p: 0.5, fx: { money: 260, morale: 2, text: 'You hit. $260 back. That was easy.' }, next: ['bigger', 3] },
            { p: 0.5, fx: { morale: -2, text: 'You lost the $100.' }, next: ['bigger', 3] }] },
          { label: 'Delete the app', hint: 'Stay clean', fx: { text: 'Not worth your eligibility.' } }] },
      bigger: { title: 'A bigger bet', ignore: 1,
        text: "{teammate} hears you bet and has a tip: a rival team's #3 runner is hurt. Bet $500 against them?",
        choices: [
          { label: 'Bet $500', cost: 500, hint: 'Big money, big risk', fx: { money: -500 }, outcomes: [
            { p: 0.45, fx: { money: 1200, text: 'They finished fifth as a team. $1,200 back.' }, next: ['compliance', 6] },
            { p: 0.3, fx: { text: 'Their #3 raced anyway. You lost the $500.' }, next: ['compliance', 6] },
            { p: 0.25, fx: { money: 1200, text: 'You won $1,200, and nobody noticed. You deleted the app.' } }] },
          { label: 'Stop now', hint: 'Quit while ahead', fx: {}, outcomes: [
            { p: 0.75, fx: { text: 'You quit, and it never came up again.' } },
            { p: 0.25, fx: { text: 'You quit. You hope nobody kept records.' }, next: ['compliance', 8] }] }] },
      compliance: { title: 'Compliance calls', ignore: 0,
        text: 'The NCAA flagged betting accounts linked to athletes. The compliance office wants to talk to you.',
        choices: [
          { label: 'Come clean', hint: 'Short suspension', fx: { suspend: [5, 'sports betting'], rel: -6, fame: -6, text: 'You told them everything. Five weeks out.' } },
          { label: 'Say a friend used your account', hint: 'A gamble', fx: {}, outcomes: [
            { p: 0.45, fx: { rel: -2, text: 'They let it go with a warning.' } },
            { p: 0.55, fx: { suspend: [12, 'sports betting and lying to investigators'], rel: -12, fame: -10, morale: -8, text: 'They had your login history. Lying made it worse.' } }] }] }
    } },
    { key: 'cortisone', icon: '💉', title: 'The cortisone shot', weight: 1, when: { level: 'college', weeks: [11, 13], noFlag: 'cortisoneDone' }, stages: {
      start: { title: 'A sore foot before championships', ignore: 2,
        text: 'Your foot has ached for a week. A doctor says a cortisone shot would hide the pain through the championships, but if it is a stress reaction, racing on it could break it.',
        choices: [
          { label: 'Take the shot and race', hint: 'Race free now, risk later', fx: { race: [0.99, 2], confidence: 2, flag: 'cortisoneDone' }, outcomes: [
            { p: 0.55, fx: { text: 'You felt nothing and raced free. The foot healed on its own.' } },
            { p: 0.45, fx: { text: 'You felt nothing. For now.' }, next: ['broke', 2] }] },
          { label: 'Get an MRI first', cost: 300, hint: '−$300, the truth', fx: { money: -300, flag: 'cortisoneDone' }, outcomes: [
            { p: 0.5, fx: { confidence: 2, text: 'The MRI was clean. You raced with peace of mind.' } },
            { p: 0.5, fx: { injure: 4, text: 'A stress reaction. Four weeks out, but no break.' } }] },
          { label: 'Race on it, no shot', hint: 'Tough it out', fx: { flag: 'cortisoneDone', ratings: { mentalToughness: 1 } }, outcomes: [
            { p: 0.6, fx: { fatigue: 3, text: 'It hurt every step, but it held.' } },
            { p: 0.4, fx: { injure: 6, text: 'It gave out on a workout. Six weeks out.' } }] }] },
      broke: { title: 'The foot gives out', ignore: 0,
        text: 'Three days after the race, the shot wore off and your foot gave out on an easy run. The X-ray shows a fracture.',
        choices: [
          { label: 'Rest and rehab', hint: 'Out a long time', fx: { injure: 10, morale: -6, text: 'A boot, a scooter and ten weeks of cross-training.' } },
          { label: 'Ask about surgery', cost: 1500, hint: '−$1,500, faster back', fx: { money: -1500, injure: 7, morale: -4, text: 'A screw in your foot, and back in seven weeks.' } }] }
    } },
    { key: 'paper_mill', icon: '📝', title: 'The paper mill', weight: 0.9, when: { level: 'college', weeks: [5, 13] }, stages: {
      start: { title: 'Twelve pages by Monday', ignore: 1,
        text: 'A website will write your twelve-page term paper for $250 in a day. You have a meet Saturday and nothing written.',
        choices: [
          { label: 'Buy the paper', cost: 250, hint: 'Rested now, risky later', fx: { money: -250, gpa: [0.3, 3], fatigue: -3 }, outcomes: [
            { p: 0.55, fx: { text: 'An A-minus. Nobody noticed.' } },
            { p: 0.45, fx: { text: 'It came back with an A-minus.' }, next: ['flagged', 3] }] },
          { label: 'Pull an all-nighter', hint: 'Tired legs', fx: { fatigue: 6, gpa: [0.15, 2], ratings: { workEthic: 1 }, text: 'Written at 4 a.m., raced at 10 a.m.' } },
          { label: 'Ask for an extension', hint: 'Maybe', fx: {}, outcomes: [
            { p: 0.6, fx: { gpa: [0.1, 2], text: 'The professor gave you a week.' } },
            { p: 0.4, fx: { gpa: [-0.3, 2], text: 'No extension. A late penalty.' } }] }] },
      flagged: { title: 'Flagged', ignore: 1,
        text: "The professor's software flagged your paper. You have a meeting with the dean of students.",
        choices: [
          { label: 'Admit it', hint: 'Grade hit', fx: { gpa: [-1, 3], buyIn: -2, morale: -4, text: 'A zero on the paper. You can still pass the class.' } },
          { label: 'Fight it', hint: 'A gamble', fx: {}, outcomes: [
            { p: 0.4, fx: { text: 'They could not prove it. Case closed.' } },
            { p: 0.6, fx: { suspend: [3, 'academic dishonesty'], gpa: [-1.2, 3], rel: -6, text: 'The website kept records. You are suspended from competition.' } }] }] }
    } },

    // ---- More storylines (2026 update) ----
    { key: 'teammate_injury', school: true, icon: '🩼', title: "A teammate's injury", weight: 1, when: { level: 'college', weeks: [4, 12] }, stages: {
      start: { title: 'A bad fall', ignore: 1,
        text: '{teammate} went down hard on the trail during a workout. It is a broken leg, and they are done for the season.',
        choices: [
          { label: 'Be there for them', hint: 'Team bond, less sleep', fx: { bond: 6, fatigue: 2, ratings: { leadership: 1 }, text: 'Rides to physical therapy and late-night movies. They will not forget it.' }, next: ['comeback', 8] },
          { label: 'Dedicate your season to them', hint: 'Motivation', fx: { confidence: 3, morale: 2, bond: 3, text: 'You wrote their initials on your spikes.' }, next: ['comeback', 8] },
          { label: 'Stay focused on yourself', hint: 'All business', fx: { bond: -3, text: 'You sent a text. The team noticed you kept your distance.' } }] },
      comeback: { title: 'The comeback', ignore: 0,
        text: '{teammate} is cleared to run again and asks you to do their first runs with them.',
        choices: [
          { label: 'Run with them', hint: 'Easy miles, team bond', fx: { bond: 4, fatigue: -1 }, outcomes: [
            { p: 0.7, fx: { morale: 4, text: 'Slow miles and a lot of laughing. They are back.' } },
            { p: 0.3, fx: { morale: -4, text: 'The leg never felt right. They had to medically retire.' } }] },
          { label: 'Too busy', hint: 'Your own training', fx: { bond: -2, text: 'They found someone else to run with.' } }] }
    } },
    { key: 'coach_scandal', school: true, icon: '🗞️', title: 'Trouble in the office', weight: 0.7, when: { level: 'college', weeks: [5, 18] }, stages: {
      start: { title: 'A reporter calls', ignore: 1,
        text: 'A reporter is working on a story about {coach}: former runners say they were pushed to train hurt. They want a quote from you.',
        choices: [
          { label: 'Defend your coach', hint: 'Loyalty', fx: { rel: 5, text: 'You told them {coach} has always looked out for you.' }, next: ['verdict', 5] },
          { label: 'No comment', hint: 'Stay out of it', fx: { text: 'You hung up and told the team to do the same.' }, next: ['verdict', 5] },
          { label: 'Tell your story', hint: 'Coach will not like it', fx: { rel: -10, fame: 3, ratings: { mentalToughness: 1 }, text: 'You told the truth about your own experience. {coach} has not looked at you since.' }, next: ['verdict', 5] }] },
      verdict: { title: 'The investigation', ignore: 0,
        text: 'The school finished its review of {coach}.',
        choices: [
          { label: 'Read the report', hint: 'What happened', fx: {}, outcomes: [
            { p: 0.45, fx: { rel: 2, morale: 2, text: '{coach} was cleared. The team moved on.' } },
            { p: 0.35, fx: { morale: -3, bond: 2, text: '{coach} was reprimanded and has to follow new rules about injuries. The team came out closer.' } },
            { p: 0.2, fx: { morale: -6, rel: -6, fame: -3, text: '{coach} was suspended for a month. Practice is tense, and recruits are asking questions.' } }] }] }
    } },
    { key: 'breakup', icon: '💔', title: 'The breakup', weight: 1.1, varsFrom: ['romance', 'romanceW'], when: { level: 'college', weeks: [3, 15], flag: 'longTerm', noFlag: 'engaged' }, stages: {
      start: { title: 'We need to talk', ignore: 1,
        text: '{partner} says you are never around anymore: practice, meets, travel. {Ps} wants to talk tonight, the night before a race.',
        choices: [
          { label: 'Talk it through tonight', hint: 'Late night', fx: { fatigue: 3 }, outcomes: [
            { p: 0.55, fx: { morale: 4, text: 'A long, honest talk. You two are okay.' } },
            { p: 0.45, fx: { morale: -8, unflag: 'longTerm', text: 'It ended that night. You raced the next morning on no sleep.' }, next: ['after', 3] }] },
          { label: 'Ask to talk after the race', hint: 'Risky', fx: {}, outcomes: [
            { p: 0.4, fx: { morale: 2, text: '{Ps} waited. Sunday brunch fixed a lot.' } },
            { p: 0.6, fx: { morale: -6, unflag: 'longTerm', text: '"That is exactly the problem." {Ps} ended it by text.' }, next: ['after', 3] }] },
          { label: 'End it', hint: 'Clean break', fx: { morale: -5, unflag: 'longTerm', ratings: { mentalToughness: 1 }, text: 'You both knew it was coming.' }, next: ['after', 3] }] },
      after: { title: 'After the breakup', ignore: 1,
        text: 'It has been a few weeks since you and {partner} split up.',
        choices: [
          { label: 'Pour it into training', hint: 'Mileage up', fx: { dev: [1.08, 4], fatigue: 3, text: 'Every run was therapy.' } },
          { label: 'Lean on the team', hint: 'Team bond', fx: { bond: 5, morale: 4, text: 'Team dinners every night. You were never alone.' } },
          { label: 'Go out every weekend', hint: 'Fun, tired legs', fx: { morale: 5, fatigue: 5, buyIn: -2, text: 'A great month for your social life. A rough one for your splits.' } }] }
    } },
    { key: 'tampering', school: true, icon: '📲', title: 'Another school calls', weight: 0.9, when: { level: 'college', weeks: [5, 12], notFinal: true }, stages: {
      start: { title: 'A message from {otherSchool}', ignore: 1,
        text: "An assistant from {otherSchool} messages you: \"If you ever think about transferring, we'd love to have you.\" Contacting you during the season is against the rules.",
        choices: [
          { label: 'Hear them out', hint: 'Keeps a door open', fx: { flag: 'portalIntent' }, outcomes: [
            { p: 0.7, fx: { text: 'A phone call, a big scholarship number and a promise to call after nationals.' }, next: ['offer', 'offseason'] },
            { p: 0.3, fx: { rel: -8, text: '{coach} found out. "Are you even on this team?"' }, next: ['offer', 'offseason'] }] },
          { label: 'Tell your coach', hint: 'Loyalty', fx: { rel: 6, standing: 2, text: '{coach} reported the contact and thanked you for your loyalty.' } },
          { label: 'Ignore it', hint: 'Stay focused', fx: { text: 'You left the message on read.' } }] },
      offer: { title: '{otherSchool} calls back', ignore: 0,
        text: 'Nationals are over. {otherSchool} calls again: there is a spot for you if you enter the transfer portal.',
        choices: [
          { label: 'Stay where you are', hint: 'Loyalty', fx: { rel: 3, unflag: 'portalIntent', text: 'You told them no. You are staying.' } },
          { label: 'Enter the transfer portal', hint: 'A fresh start', fx: { portal: true } }] }
    } },

    // ---- Scandals (college) ----
    // The coach's "recovery shots": an investigation that can end with your
    // coach fired. Where you end up depends on what you told investigators.
    { key: 'coach_shots', school: true, icon: '💉', title: 'The recovery shots', weight: 0.45, when: { level: 'college', weeks: [6, 12], notFinal: true }, stages: {
      start: { title: 'Recovery shots', ignore: 1,
        text: '{coach} has hired a "performance consultant," who set up in the trainer\'s room this week. Everyone on varsity gets a "recovery injection" before the conference meet: no label on the vial, no paperwork, and {coach} says it\'s "just vitamins. The pros do it."',
        choices: [
          { label: 'Take the shot', hint: 'Faster now, a risk later', fx: { race: [0.985, 3], fatigue: -5, flag: 'tookShot', text: 'A sting in the shoulder. By Thursday your legs felt brand new.' }, next: ['fallout_shot', 4] },
          { label: 'Refuse it quietly', hint: 'Coach notices', fx: { rel: -4, text: 'You said you\'re scared of needles. {coach} gave you a long look.' }, next: ['fallout', 4] },
          { label: 'Ask what\'s in it', hint: 'Coach won\'t like it', fx: { rel: -6, text: 'The consultant said "proprietary blend." {coach} said "That\'s enough questions."' }, next: ['pressure', 2] },
          { label: 'Tip off compliance', hint: 'Anonymous, for now', fx: { ratings: { mentalToughness: 1 } }, outcomes: [
            { p: 0.65, fx: { text: 'You sent an anonymous email from a library computer. For a week, nothing happened.' }, next: ['fallout_whistle', 4] },
            { p: 0.35, fx: { rel: -5, text: 'You sent an anonymous email. Two days later {coach} asked to see you.' }, next: ['pressure', 2] }] }] },
      pressure: { title: 'The closed door', ignore: 0,
        text: '{coach} closes the office door. "I hear you\'ve been asking questions about our recovery program. Loyal runners race at nationals. Are you loyal?"',
        choices: [
          { label: 'Promise to keep quiet', hint: 'Coach trust, a bad feeling', fx: { rel: 5, standing: 2, morale: -3, text: '"Good." {coach} shook your hand. You felt sick walking out.' }, next: ['fallout', 3] },
          { label: 'Secretly record it', hint: 'Evidence', fx: { ratings: { mentalToughness: 1 }, text: 'Your phone was face-down on your knee the whole time. You have every word.' }, next: ['fallout_whistle', 3] },
          { label: 'Walk out', hint: 'Doghouse', fx: { rel: -8, buyIn: -4, text: 'You said "Show me a label" and left. You ran with the third group all week.' }, next: ['fallout', 3] }] },
      fallout: { title: 'The investigation', ignore: 2,
        text: '{teammate} failed a drug test after the conference meet, and the banned substance matches the "recovery shots." The NCAA and the university have opened an investigation into the program, and an investigator wants to interview you this week.',
        choices: [
          { label: 'Tell them everything', hint: 'The truth, a target on your back', fx: { rel: -12, fame: 3, ratings: { mentalToughness: 1 }, text: 'Two hours on the record: the consultant, the vials and everything {coach} said.' }, next: ['verdict_strong', 'offseason'] },
          { label: 'Protect {coach}', hint: 'Loyalty, a risk', fx: { rel: 6 }, outcomes: [
            { p: 0.6, fx: { text: 'You said the shots were vitamins as far as you knew. The investigator wrote it all down.' }, next: ['verdict_weak', 'offseason'] },
            { p: 0.4, fx: { suspend: [3, 'misleading NCAA investigators'], fame: -4, text: 'Three teammates told a different story. Misleading investigators costs you three weeks.' }, next: ['verdict_weak', 'offseason'] }] },
          { label: 'Say you don\'t know anything', hint: 'Stay out of it', fx: { text: 'You kept your answers short. The investigator didn\'t look convinced.' }, next: ['verdict_mid', 'offseason'] }] },
      fallout_whistle: { title: 'Someone talked', ignore: 1,
        text: 'Your tip landed. {teammate} failed a drug test after the conference meet, the substance matches the shots, and investigators are all over the program. {coach} told the team that "whoever went outside this family" will regret it. Investigators want your statement on the record.',
        choices: [
          { label: 'Testify on the record', hint: 'Fame, coach fury', fx: { rel: -15, fame: 5, ratings: { mentalToughness: 2 }, text: 'You gave them your name, your story and everything you saw.' }, next: ['verdict_strong', 'offseason'] },
          { label: 'Stay anonymous', hint: 'Safer', fx: { morale: -2, text: 'You let the evidence speak for itself and kept your name out of it.' }, next: ['verdict_mid', 'offseason'] },
          { label: 'Take it back', hint: 'Cold feet', fx: { rel: 3, morale: -5, text: 'You told investigators you might have been wrong about the vials. You hated every word.' }, next: ['verdict_weak', 'offseason'] }] },
      fallout_shot: { title: 'Your name is on the list', ignore: 0,
        text: '{teammate} failed a drug test after the conference meet, and the banned substance matches the "recovery shots." You got the same shot. Testers will be at practice tomorrow, and investigators want to talk to everyone who was injected.',
        choices: [
          { label: 'Give the sample', hint: 'Hope it cleared', fx: {}, outcomes: [
            { p: 0.55, fx: { suspend: [6, 'a positive test from team-given injections'], fame: -8, morale: -10, text: 'Positive. Because the staff gave you the shot, the NCAA cut the ban to six weeks. It still feels like being robbed.' }, next: ['verdict_shot', 'offseason'] },
            { p: 0.45, fx: { morale: 3, text: 'Clean: it had cleared your system. You still have to talk to the investigators.' }, next: ['fallout', 1] }] },
          { label: 'Cooperate for leniency', hint: 'Tell all, a short ban', fx: { suspend: [2, 'a team-given banned substance (reduced for cooperating)'], fame: -2, rel: -15, ratings: { mentalToughness: 1 }, text: 'You told investigators everything before the test came back. Two weeks out, and your statement is the heart of their case.' }, next: ['verdict_strong', 'offseason'] },
          { label: 'Skip practice tomorrow', hint: 'A missed test counts too', fx: { suspend: [10, 'a missed drug test'], fame: -6, rel: -4, text: 'A missed test is a violation. Ten weeks out, and now it looks like you had something to hide.' }, next: ['verdict_mid', 'offseason'] }] },
      // The verdicts: your testimony moves the odds that the coach is fired.
      verdict_strong: { title: 'The report', ignore: 0,
        text: 'The investigation is finished, and your testimony is all over the report.',
        choices: [
          { label: 'Read the report', hint: 'What happens to {coachName}', fx: {}, outcomes: [
            { p: 0.9, fx: { coach: 'fire:doping', fame: 6, morale: 4, confidence: 3, text: '{coachName} is fired. The report credits "a current athlete" with breaking the case open, and everyone knows who that is.' }, next: ['new_era', 1] },
            { p: 0.1, fx: { morale: -8, text: 'The consultant takes the fall. {coachName} keeps the job with a reprimand and knows exactly what you told investigators.' }, next: ['frozen', 1] }] }] },
      verdict_mid: { title: 'The report', ignore: 0,
        text: 'The investigation is finished. The report runs 200 pages.',
        choices: [
          { label: 'Read the report', hint: 'What happens to {coachName}', fx: {}, outcomes: [
            { p: 0.7, fx: { coach: 'fire:doping', morale: -2, text: '{coachName} is fired. The team is stunned, and nobody knows who to trust anymore.' }, next: ['new_staff', 1] },
            { p: 0.3, fx: { text: 'The consultant takes the fall. {coachName} keeps the job and calls the team together to "move forward."' } }] }] },
      verdict_weak: { title: 'The report', ignore: 0,
        text: 'The investigation is finished. Your interview defending {coachName} is in the appendix.',
        choices: [
          { label: 'Read the report', hint: 'What happens to {coachName}', fx: {}, outcomes: [
            { p: 0.6, fx: { coach: 'fire:cover', fame: -4, morale: -4, text: '{coachName} is fired anyway. Your statement defending them is quoted in the report, and the new staff has read it.' }, next: ['transcripts', 1] },
            { p: 0.4, fx: { rel: 8, standing: 4, morale: 2, text: '{coachName} survives with a reprimand and a new compliance officer down the hall. "I won\'t forget who stood by me."' } }] }] },
      verdict_shot: { title: 'The report', ignore: 0,
        text: 'The investigation is finished. You are one of the runners it names.',
        choices: [
          { label: 'Read the report', hint: 'What happens to {coachName}', fx: {}, outcomes: [
            { p: 0.85, fx: { coach: 'fire:doping', morale: 3, text: '{coachName} is fired. The report says the staff injected runners without telling them what it was. You were a victim, and now it\'s on paper.' }, next: ['new_staff', 1] },
            { p: 0.15, fx: { morale: -6, text: 'The consultant takes the fall. {coachName} keeps the job, and you served a suspension for a shot the staff gave you.' } }] }] },
      // Where it leaves you.
      new_era: { title: 'A new era', ignore: 2,
        text: '{coach} is taking over a program in pieces, and calls you first. "The report says you\'re the reason this program gets to start over. I want you leading it."',
        choices: [
          { label: 'Speak at the first team meeting', hint: 'Lead', fx: { bond: 5, rel: 4, ratings: { leadership: 2 }, text: 'You told the team what happened and why you spoke up. A few teammates still won\'t look at you. Most will.' } },
          { label: 'Tell your story to the press', hint: 'Fame, NIL', fx: { fame: 6, nil: 1500, bond: -3, text: 'A long feature runs nationally, and a brand calls about a campaign. Some teammates think you\'re cashing in.' } },
          { label: 'Keep your head down and train', hint: 'Quiet', fx: { dev: [1.05, 4], confidence: 2, text: 'You let the new staff do the talking and put in the best winter of miles you\'ve ever run.' } }] },
      new_staff: { title: 'Starting over', ignore: 1,
        text: '{coach} is the new head coach, and the team that\'s left is shaken. Two runners have already entered the portal.',
        choices: [
          { label: 'Rally the team', hint: 'Leadership', fx: { bond: 4, rel: 3, ratings: { leadership: 1 }, text: 'You organized team runs over break. The new staff noticed.' } },
          { label: 'Give {coach} a chance', hint: 'Buy in', fx: { rel: 4, buyIn: 4, text: 'You were first in line for the new training plan.' } },
          { label: 'Look at your options', hint: 'Just in case', fx: { rel: -2, flag: 'portalIntent', text: 'You started reading about other programs, just in case.' } }] },
      transcripts: { title: 'The transcripts', ignore: 0,
        text: '{coach}, the new head coach, has read every interview in the report, including yours defending {coachName}.',
        choices: [
          { label: 'Own it', hint: 'Honest', fx: { rel: 6, ratings: { mentalToughness: 1 }, text: '"I protected the wrong person." {coach} nodded. "Then we start from here."' } },
          { label: 'Stand by what you said', hint: 'Loyal to the end', fx: { rel: -8, morale: 2, text: '"{coachName} recruited me. I\'m not going to pile on." {coach} said they respected that. They didn\'t look like it.' } },
          { label: 'Ask for a fresh start elsewhere', hint: 'The transfer portal', fx: { portal: true } }] },
      frozen: { title: 'Frozen out', ignore: 2,
        text: '{coach} kept the job, and you\'re off the travel list, out of the team group chat and running workouts alone. The message is clear.',
        choices: [
          { label: 'Enter the transfer portal', hint: 'A fresh start', fx: { portal: true } },
          { label: 'Try to clear the air', hint: 'Could go either way', fx: {}, outcomes: [
            { p: 0.35, fx: { rel: 8, text: '"You did what you thought was right. So did I." A truce, for now.' } },
            { p: 0.65, fx: { rel: -4, morale: -4, text: '{coach} listened for thirty seconds and pointed at the door.' } }] },
          { label: 'Tough it out', hint: 'Alone', fx: { morale: -5, ratings: { mentalToughness: 2 }, text: 'You trained alone all winter. Every rep is a message back.' } }] }
    } },

    // A fake doping report. Started by its own roll (AC.FALSE_RUMOR), only
    // for a runner people have heard of. You're ineligible until it's sorted
    // out (a clean suspension: it costs races, nothing else), unless a
    // lawyer sorts it out at once.
    { key: 'false_rumor', scheduled: true, icon: '📵', title: 'The rumor', when: { level: 'college', weeks: [3, 15], minFame: 20 }, stages: {
      start: { title: 'The post', ignore: 3,
        text: 'An anonymous account posts a "leaked" lab report: your name, a positive test for EPO, and a claim that {school} buried it. It has two million views by lunch. Compliance has declared you ineligible until the NCAA reviews it, and {sponsor} has paused your appearances.',
        choices: [
          { label: 'Hire a lawyer', cost: 2500, hint: '−$2,500, cleared at once', fx: { money: -2500, fame: 2, morale: -2, text: 'Your lawyer has your real test records in front of the NCAA by dinner. The report is a fake, and you\'re cleared before you miss a race.' }, outcomes: [
            { p: 0.6, fx: {}, next: ['source_mate', 3] },
            { p: 0.4, fx: {}, next: ['source_fan', 3] }] },
          { label: 'Post your real test history', hint: 'Ineligible for weeks', fx: { suspend: [4, 'a review of a fake doping report', 'clean'], fame: -3, morale: -6, text: 'You post every clean test you\'ve ever taken. The replies are split, and the review will take weeks.' }, next: ['review', 3] },
          { label: 'Fire back', hint: 'Fame, could backfire', fx: { suspend: [5, 'a review of a fake doping report', 'clean'], morale: -4 }, outcomes: [
            { p: 0.45, fx: { fame: 4, confidence: 2, text: 'Your reply calls the account a coward with a photo-editing app. It gets more views than the post.' }, next: ['review', 4] },
            { p: 0.55, fx: { fame: -5, text: 'You fire back, and the account fires back harder. Now it\'s a story.' }, next: ['escalate', 2] }] },
          { label: 'Stay quiet and wait', hint: 'Ineligible for weeks', fx: { suspend: [6, 'a review of a fake doping report', 'clean'], morale: -8, fame: -5, ratings: { mentalToughness: 1 }, text: 'You log off and let the review run. Every week it sits there, the rumor gets a little more believable.' }, next: ['review', 5] }] },
      escalate: { title: 'It gets worse', ignore: 2,
        text: 'A second post: a blurry photo of you "with a syringe" (it\'s an inhaler) and a promise of "more receipts." A national outlet picks it up. You\'re still ineligible.',
        choices: [
          { label: 'Hire a lawyer now', cost: 3500, hint: '−$3,500, cleared at once', fx: { money: -3500, clearSuspend: true, text: 'Your lawyer sends letters to the account, the outlet and the platform. By Friday the posts are down and you\'re cleared.' }, outcomes: [
            { p: 0.6, fx: {}, next: ['source_mate', 2] },
            { p: 0.4, fx: {}, next: ['source_fan', 2] }] },
          { label: 'Sit down with a reporter', hint: 'Could go either way', fx: { suspend: [4, 'a review of a fake doping report', 'clean'] }, outcomes: [
            { p: 0.55, fx: { fame: 5, morale: 4, text: 'A fair, careful story: the fake report, the inhaler, your clean history. The tide turns.' }, next: ['review', 3] },
            { p: 0.45, fx: { fame: -6, morale: -6, text: 'The headline reads "Star runner denies doping." Nobody reads past the headline.' }, next: ['review', 3] }] },
          { label: 'Log off completely', hint: 'Wait it out', fx: { suspend: [5, 'a review of a fake doping report', 'clean'], morale: -5, ratings: { mentalToughness: 1 }, text: 'You delete every app. The review grinds on without you.' }, next: ['review', 4] }] },
      review: { title: 'Cleared', ignore: 1,
        text: 'The NCAA review is done: the "lab report" was fake. There was never a positive test, and the lab that supposedly ran it doesn\'t exist. You\'re eligible again, effective today.',
        choices: [
          { label: 'Find out who did it', hint: 'The story continues', fx: { clearSuspend: true, morale: 3 }, outcomes: [
            { p: 0.6, fx: { text: 'A friend in the computer science department offers to dig.' }, next: ['source_mate', 2] },
            { p: 0.4, fx: { text: 'You and the school\'s IT office start pulling on the thread.' }, next: ['source_fan', 2] }] },
          { label: 'Race angry', hint: 'Training', fx: { clearSuspend: true, confidence: 4, dev: [1.05, 3], text: 'You print the fake report and tape it inside your locker.' } },
          { label: 'Tell your side', hint: 'Fame, NIL', fx: { clearSuspend: true, fame: 6, nil: 1500, text: 'A long interview on the biggest running podcast. {sponsor} un-pauses your deal and adds a bonus.' } }] },
      source_mate: { title: 'Behind the account', ignore: 1,
        text: 'The trail leads back to {rival}: the account was made on {rival}\'s laptop the week you passed them on the season board.',
        choices: [
          { label: 'Confront {rival} privately', hint: 'Could go either way', fx: {}, outcomes: [
            { p: 0.55, fx: { bond: 3, ratings: { leadership: 1 }, text: '{rival} broke down and apologized, and deleted the account in front of you.' } },
            { p: 0.45, fx: { bond: -4, morale: -3, text: '{rival} denied everything to your face. The team is split on who to believe.' } }] },
          { label: 'Take it to {coach}', hint: 'Coach trust, team drama', fx: { rel: 3, bond: -3, text: '{coach} suspended {rival} from the team. Practice got very quiet.' } },
          { label: 'Expose {rival} publicly', hint: 'Fame, team drama', fx: { fame: 5, bond: -8, morale: 2, text: 'You post the receipts. {rival} is gone from the program by the end of the semester.' } },
          { label: 'Forgive {rival}', hint: 'The bigger person', fx: { bond: 5, morale: -2, ratings: { leadership: 2 }, text: 'You tell {rival} you know, and that you\'re letting it go. The team hears about it, and not from you.' } }] },
      source_fan: { title: 'Behind the account', ignore: 2,
        text: 'The account belongs to a superfan of {otherSchool} who has held a grudge since you beat their top runner.',
        choices: [
          { label: 'Sue for defamation', cost: 1500, hint: '−$1,500, a payout or nothing', fx: { money: -1500 }, outcomes: [
            { p: 0.55, fx: { money: 8000, fame: 3, text: 'They settle: $8,000 and a public apology.' } },
            { p: 0.45, fx: { morale: -3, text: 'The case drags on and gets dropped. You\'re out the fees.' } }] },
          { label: 'Turn it into a campaign', hint: 'NIL money', fx: { nil: 2500, fame: 4, text: '"Tested. Clean. Fast." {sponsor} puts it on a T-shirt, and it sells out.' } },
          { label: 'Let it go', hint: 'Move on', fx: { morale: 2, ratings: { mentalToughness: 1 }, text: 'You block the account and get back to work.' } }] }
    } },

    // ---- Sketchy choices: you might get away with it, but usually you don't ----
    { key: 'focus_pill', icon: '💊', title: 'The focus pill', weight: 0.8, when: { level: 'college', weeks: [4, 14] }, stages: {
      start: { title: 'The focus pill', ignore: 2,
        text: '{teammate}\'s roommate sells "focus pills": somebody else\'s prescription stimulant, $5 a pill. Half the library is on them before exams. They\'re also on the banned list, and the NCAA tests for them at meets.',
        choices: [
          { label: 'Buy a bottle', cost: 100, hint: 'Grades up, a big risk', fx: { money: -100, gpa: [0.35, 3], fatigue: 2, flag: 'focusPill', text: 'You read four chapters in one night and reorganized your sock drawer at 3 a.m.' }, outcomes: [
            { p: 0.55, fx: {}, next: ['race_day', 2] },
            { p: 0.45, fx: {}, next: ['test', 3] }] },
          { label: 'Just one, for the exam', hint: 'A smaller risk', fx: { gpa: [0.2, 2] }, outcomes: [
            { p: 0.65, fx: { text: 'One pill, one exam, one A-minus. You hope that was the end of it.' }, next: ['test', 1] },
            { p: 0.35, fx: { text: 'One pill, one exam, one A-minus. It wore off, and so did your curiosity.' } }] },
          { label: 'Pass', hint: 'Clean', fx: { gpa: [0.05, 2], fatigue: 3, text: 'You did it the hard way: coffee and flashcards.' } }] },
      race_day: { title: 'Race-day edge', ignore: 1,
        text: 'There are a few pills left in the bottle. {teammate} swears half of one before a race makes everything sharp: the start, the surges, the kick.',
        choices: [
          { label: 'Take one before the race', hint: 'Faster, a test risk', fx: { race: [0.985, 1], confidence: 2, text: 'Everything was sharp. Too sharp: you could hear your own heartbeat on the start line.' }, outcomes: [
            { p: 0.7, fx: {}, next: ['test', 1] },
            { p: 0.3, fx: { text: 'Nobody tested after the race. You got away with it, this time.' } }] },
          { label: 'Flush them', hint: 'Done with it', fx: { morale: 1 }, outcomes: [
            { p: 0.6, fx: { text: 'Down the toilet. You slept well for the first time in a week.' } },
            { p: 0.4, fx: { text: 'Down the toilet. But the testers keep a list, and your name is on it.' }, next: ['test', 2] }] }] },
      test: { title: 'A random test', ignore: 0,
        text: 'A drug tester is waiting at the finish line after Saturday\'s race with a list of names. Yours is third.',
        choices: [
          { label: 'Give the sample', hint: 'Hope it cleared', fx: {}, outcomes: [
            { p: 0.8, fx: { suspend: [6, 'a positive test for a banned stimulant'], fame: -8, rel: -8, morale: -8, text: 'Positive for a banned stimulant. Six weeks out, and {coach} finds out from the compliance office.' } },
            { p: 0.2, fx: { morale: 3, text: 'Clean: it had cleared your system. You threw the rest of the bottle away in the parking lot.' } }] },
          { label: 'Admit it before the result', hint: 'A shorter ban', fx: { suspend: [3, 'a banned stimulant (reduced for admitting it)'], fame: -3, rel: -3, ratings: { mentalToughness: 1 }, text: 'You told compliance before the result came back. Coming clean cut the ban in half.' } },
          { label: 'Claim a prescription', hint: 'A lie, a big risk', fx: {}, outcomes: [
            { p: 0.2, fx: { text: 'An old doctor\'s note from high school did the trick. Somehow.' } },
            { p: 0.8, fx: { suspend: [10, 'a banned stimulant and a false medical claim'], fame: -12, rel: -12, morale: -10, text: 'There\'s no prescription on file anywhere. Ten weeks out, for the pill and the lie.' } }] }] }
    } },

    { key: 'super_shoes', icon: '👟', title: 'The illegal prototype', weight: 0.8, when: { level: 'college', weeks: [3, 12] }, stages: {
      start: { title: 'The prototype', ignore: 2,
        text: 'A rep from {brand} slips you a shoebox in the parking lot: prototype racing shoes with a foam stack far over the legal limit. "Nobody measures at regular-season meets. Wear them Saturday and there\'s a check in it for you." Your team is under contract with {sponsor}.',
        choices: [
          { label: 'Race in them', hint: 'Much faster, a big risk', fx: { race: [0.982, 1], nil: 1500, text: 'It felt like running on trampolines. A big PR, and a check from {brand}.' }, outcomes: [
            { p: 0.6, fx: {}, next: ['protest', 1] },
            { p: 0.4, fx: {}, next: ['more', 2] }] },
          { label: 'Train in them only', hint: 'Better workouts, a smaller risk', fx: { dev: [1.04, 3] }, outcomes: [
            { p: 0.65, fx: { text: 'Your workouts flew. Then {teammate} posted a video of your long run.' }, next: ['sponsor', 2] },
            { p: 0.35, fx: { text: 'Your workouts flew, and nobody noticed what was on your feet.' } }] },
          { label: 'Give them back', hint: 'Clean', fx: { rel: 1, text: 'You handed the box back. The rep shrugged and walked to the next car.' } }] },
      protest: { title: 'The protest', ignore: 0,
        text: 'A rival coach zoomed in on your race photos and filed a protest. The meet referee wants to see the shoes, and {coach} wants to know what\'s going on.',
        choices: [
          { label: 'Hand them over', hint: 'Take your punishment', fx: { suspend: [2, 'racing in illegal shoes'], fame: -5, rel: -5, text: 'The stack is way over the limit. Your PR is wiped from the results, and you sit out two weeks.' }, next: ['sponsor', 1] },
          { label: 'Say you wore your normal pair', hint: 'A lie', fx: {}, outcomes: [
            { p: 0.3, fx: { text: 'The photos were too blurry to prove it. The protest is dismissed.' } },
            { p: 0.7, fx: { suspend: [5, 'illegal shoes and misleading meet officials'], fame: -8, rel: -8, text: 'A finish-line camera has the soles in perfect focus. Five weeks out, for the shoes and the lie.' }, next: ['sponsor', 1] }] },
          { label: 'Blame the {brand} rep', hint: 'Half true', fx: {}, outcomes: [
            { p: 0.45, fx: { suspend: [1, 'racing in illegal shoes'], fame: -2, text: 'Officials believe you were played. One week out, and {brand} gets a warning letter.' } },
            { p: 0.55, fx: { suspend: [3, 'racing in illegal shoes'], fame: -5, rel: -3, text: '"You took the check, too." Three weeks out.' }, next: ['sponsor', 1] }] }] },
      more: { title: 'They want more', ignore: 1,
        text: '{brand} loved the result. The rep is back: wear them at the conference championship, and the check doubles.',
        choices: [
          { label: 'Do it again', hint: 'Faster, a bigger risk', fx: { race: [0.982, 2], nil: 3000, text: 'Two more races on trampolines. Another check.' }, outcomes: [
            { p: 0.75, fx: {}, next: ['protest', 1] },
            { p: 0.25, fx: { text: 'Nobody filed a protest. The shoes are in the back of your closet, and you hope they stay there.' } }] },
          { label: 'Stop now', hint: 'Walk away', fx: {}, outcomes: [
            { p: 0.55, fx: { text: 'You told the rep you\'re done. Your PR still stands, for now.' } },
            { p: 0.45, fx: { text: 'You told the rep you\'re done. Then a rival coach started asking about your race photos.' }, next: ['protest', 2] }] }] },
      sponsor: { title: '{sponsor} calls', ignore: 1,
        text: '{sponsor}, the brand that outfits your whole team, has seen you in {brand} shoes. Their rep is on the phone with {coach}, and {coach} isn\'t happy.',
        choices: [
          { label: 'Apologize to everyone', hint: 'Eat it', fx: { rel: -2, fame: -2, morale: -3, text: 'You apologized to {coach}, the {sponsor} rep and the team. Nobody is thrilled, but it\'s over.' } },
          { label: 'Say they were a gift', hint: 'Could go either way', fx: {}, outcomes: [
            { p: 0.35, fx: { text: '{sponsor} let it go with a warning.' } },
            { p: 0.65, fx: { money: -1500, rel: -5, text: '{sponsor} wants its gear stipend back: $1,500. {coach} leaves you off the next travel list.' } }] }] }
    } },

    { key: 'fake_injury', icon: '🤕', title: 'Faking it', weight: 0.8, when: { level: 'college', weeks: [3, 13] }, stages: {
      start: { title: 'Faking it', ignore: 2,
        text: 'This weekend\'s invitational is a six-hour bus ride to a muddy course that counts for nothing, and your legs are dead. {teammate} swears the trainers can\'t tell a real hamstring strain from a fake one: "Just grab the back of your leg on a stride."',
        choices: [
          { label: 'Fake a hamstring strain', hint: 'Rest now, a big risk', fx: { fatigue: -8, morale: 3, coach: 'skip', text: 'You pulled up on the last stride, grabbed your leg and winced. The trainer wrote "hamstring strain, grade 1."' }, outcomes: [
            { p: 0.65, fx: {}, next: ['questions', 1] },
            { p: 0.35, fx: { text: 'A quiet weekend on the couch. Nobody asked a single question.' } }] },
          { label: 'Ask {coach} for a rest week', hint: 'Honest', fx: {}, outcomes: [
            { p: 0.55, fx: { coach: 'skip', rel: 1, fatigue: -4, text: '{coach} agreed: "Thanks for telling me instead of limping off a stride."' } },
            { p: 0.45, fx: { fatigue: 2, text: '{coach} said no. Everyone gets on the bus.' } }] },
          { label: 'Get on the bus', hint: 'Tough it out', fx: { fatigue: 3, buyIn: 2, ratings: { mentalToughness: 1 }, text: 'Six hours, ankle-deep mud and a mediocre race. You did it anyway.' } }] },
      questions: { title: 'The trainer has questions', ignore: 0,
        text: 'Your "strained" hamstring passed every strength test without pain. The trainer has ordered an MRI and copied {coach}. Meanwhile, someone posted a video of you dancing at a party on Saturday night.',
        choices: [
          { label: 'Come clean', hint: 'Punishment miles', fx: { rel: -6, buyIn: -4, fatigue: 6, standing: -2, text: 'You admitted it. Punishment miles at 6 a.m. for two weeks, and {coach} doesn\'t trust you like before.' } },
          { label: 'Double down', hint: 'A big risk', fx: {}, outcomes: [
            { p: 0.25, fx: { text: 'The MRI shows "mild inflammation," and the video gets buried under other posts. You got away with it.' } },
            { p: 0.75, fx: { suspend: [2, 'faking an injury to miss a meet'], rel: -14, bond: -3, fame: -3, text: 'A clean MRI and the party video, side by side on {coach}\'s desk. Suspended by the team for two weeks.' } }] },
          { label: 'Get {teammate} to back you up', hint: 'Drags them in', fx: {}, outcomes: [
            { p: 0.3, fx: { mate: 3, text: '{teammate} swears you were limping all night. The story holds.' } },
            { p: 0.7, fx: { suspend: [1, 'faking an injury to miss a meet'], rel: -10, mate: -6, text: 'You both got caught. {teammate} sits out a meet too, and blames you for it.' } }] }] }
    } },

    // ---- The relationship, year two: after a first romance that lasted ----
    { key: 'together', icon: '💞', title: 'Getting serious', weight: 1.1, varsFrom: ['romance', 'romanceW'], when: { level: 'college', weeks: [1, 10], flag: 'longTerm', noFlag: 'engaged' }, stages: {
      start: { title: 'Moving in?', ignore: 2,
        text: '{partner} found a one-bedroom near campus for next semester and wants to sign the lease together. Your teammates are counting on you for the team house.',
        choices: [
          { label: 'Sign the lease together', cost: 1200, hint: '−$1,200, all in', fx: { money: -1200, morale: 6, bond: -2, flag: 'livingTogether', text: 'Two names on the lease and one very small kitchen.' }, next: ['crisis', 4] },
          { label: 'Live with the team', hint: 'Team bond', fx: { bond: 4 }, outcomes: [
            { p: 0.6, fx: { morale: -1, text: '{Ps} gets it. Weekends are yours.' }, next: ['crisis', 4] },
            { p: 0.4, fx: { morale: -5, text: '"So I come second to the team house?" It stung.' }, next: ['crisis', 4] }] },
          { label: 'Not yet', hint: 'Slow down', fx: { morale: -2, text: 'You told {po} you want to wait a year. {Ps} said okay.' }, next: ['crisis', 5] }] },
      crisis: { title: 'When {ps} needs you', ignore: 1,
        text: '{partner}\'s mom is in the hospital, three hours away. It\'s the week of your biggest workout block of the season.',
        choices: [
          { label: 'Drive {po} home', hint: 'Be there, miss workouts', fx: { morale: 4, dev: [0.9, 2], fatigue: -4, buyIn: -3, text: 'You slept in a hospital chair for three nights. {Ps} will never forget it.' }, next: ['big_race', 4] },
          { label: 'Train, and call every night', hint: 'Risky', fx: { dev: [1.03, 2] }, outcomes: [
            { p: 0.55, fx: { morale: -2, text: 'Long calls every night. {Ps} said {ps} understood.' }, next: ['big_race', 4] },
            { p: 0.45, fx: { morale: -5, text: '"You were at practice while I sat in the ICU waiting room."' }, next: ['ultimatum', 2] }] },
          { label: 'Ask {coach} for a few days off', hint: 'Coach decides', fx: {}, outcomes: [
            { p: 0.65, fx: { rel: 2, morale: 4, dev: [0.95, 1], text: '{coach} said family comes first, and that includes {partner}.' }, next: ['big_race', 4] },
            { p: 0.35, fx: { rel: -3, morale: -4, text: '{coach} said no. You went to practice angry, and {partner} went home alone.' }, next: ['ultimatum', 2] }] }] },
      ultimatum: { title: '"Running or me"', ignore: 2,
        text: '{partner} is done coming second. "I need to know where I stand. Is it running, or me?"',
        choices: [
          { label: 'Choose {po}', hint: 'Cut back on running', fx: { morale: 6, dev: [0.85, 4], buyIn: -4, text: 'You skipped doubles for a month and made every dinner. {Ps} noticed.' }, next: ['big_race', 4] },
          { label: 'Choose running', hint: 'It ends', fx: { morale: -10, confidence: -2, unflag: 'longTerm', ratings: { mentalToughness: 1 }, text: 'You said you couldn\'t promise that. {Ps} packed a bag that night.' } },
          { label: 'Find a middle ground', hint: 'Could go either way', fx: {}, outcomes: [
            { p: 0.5, fx: { morale: 4, text: 'Sundays are yours together, no matter what. It works.' }, next: ['big_race', 4] },
            { p: 0.5, fx: { morale: -9, unflag: 'longTerm', text: '"That\'s not an answer." It was over by the weekend.' } }] }] },
      big_race: { title: '{partner} at the big one', ignore: 1,
        text: '{partner} wants to fly to your championship meet and has been looking at flights for weeks.',
        choices: [
          { label: 'Fly {po} out', cost: 400, hint: '−$400, a lift', fx: { money: -400, morale: 3, confidence: 4, race: [0.994, 2], text: '{Ps} was at the finish with your parents. The best weekend of the year.' }, next: ['next_step', 'offseason'] },
          { label: 'Keep the trip about the team', hint: 'Focus', fx: { bond: 2, morale: -2, text: 'You video-called {po} from the bus. {Ps} made you a race-day playlist.' }, next: ['next_step', 'offseason'] }] },
      next_step: { title: 'What comes next', ignore: 1,
        text: '{partner} has a job offer in a city across the country, starting next fall. {Ps} wants to know if you see a future together.',
        choices: [
          { label: 'Propose', cost: 3000, hint: '−$3,000 ring, a big moment', fx: { money: -3000 }, outcomes: [
            { p: 0.85, fx: { morale: 12, confidence: 3, fame: 3, flag: 'engaged', text: 'On one knee, on the course where you ran your first college race. {Ps} said yes before you finished the question.' } },
            { p: 0.15, fx: { morale: -10, text: '{Ps} cried and said {ps} isn\'t ready. You\'re still together, and the ring is in a drawer.' } }] },
          { label: 'Try long distance', hint: 'Uncertain', fx: {}, outcomes: [
            { p: 0.6, fx: { morale: 4, text: 'Flights booked for every break. You\'ll make it work.' } },
            { p: 0.4, fx: { morale: -8, unflag: 'longTerm', text: 'You tried. By spring the calls got shorter, then stopped.' } }] },
          { label: 'Plan your life around {po}', hint: 'Follow {po} after college', fx: { morale: 6, flag: 'followPartner', text: 'After your last race, you\'ll move to {pp} city. You\'ve already looked up running clubs there.' } },
          { label: 'End it kindly', hint: 'Different paths', fx: { morale: -6, unflag: 'longTerm', ratings: { mentalToughness: 1 }, text: 'You love {po}. You also know you\'re going different ways.' } }] }
    } },
  ];

  // The false rumor: about one career in ten. A roll made once per career
  // (22%) and fame (minFame 20, which a bit under half of college runners
  // reach) decide it; then it comes the first eligible week it hits its
  // weekly odds.
  AC.FALSE_RUMOR = { CAREER_P: 0.22, WEEK_P: 0.18 };

  // Transferring ends a relationship: morale lost when it happens.
  AC.TRANSFER_BREAKUP_MORALE = 12;
  // Things that happened to you, shown as a decision (AthleteLife.queued).
  AC.LIFE_EVENTS = [
    { key: 'transfer_breakup', icon: '💔', title: 'It\'s over', ignore: 0, when: { level: 'college' },
      text: '{partner} broke it off the day you left for your new school. "I\'m not doing long distance with someone who just picked another school over me." It hurts.',
      choices: [
        { label: 'Throw yourself into the new team', hint: 'Team bond', fx: { bond: 4, text: 'You said yes to every team dinner. New friends, fast.' } },
        { label: 'Pour it into training', hint: 'Development', fx: { dev: [1.05, 3], fatigue: 3, text: 'Every run was therapy.' } },
        { label: 'Call home', hint: 'Feels a little better', fx: { morale: 4, text: 'Your family talked you through it for two hours.' } }
      ] }
  ];

  /* ================= NIL money ================= */
  // What money buys. kind: 'once' applies now; a duration in weeks (or
  // 'season' = through nationals, 'year' = until the rollover) keeps a
  // perk active. fx per week for perks: fatigue, morale; mods: gpa (grade
  // points), inj (risk mult), dev (development mult), race (time mult),
  // summer (summer development mult).
  /*
   * Exam weeks (Phase 4B): one choice each midterm and finals week between a
   * real reward and studying. Every scenario has three answers: take the
   * reward (the exam drops 1.6-2.4, about a 0.4-0.6 hit on the semester),
   * a middle answer with part of it (−0.5 to −0.9), or study (+0.2 to
   * +0.4, sometimes at a small cost). Unanswered, the middle answer is
   * taken. `reward` sorts them: training, money, morale, coach. {exam} is
   * "midterms" or "finals".
   */
  const REWARD = [-2.4, -1.6], MIDDLE = [-0.9, -0.5], STUDY = [0.2, 0.4];
  AC.EXAM_DILEMMAS = [
    // ---- Training and racing ----
    { key: 'ex_altitude', reward: 'training', icon: '🏔️', title: 'Altitude weekend, {exam} week', ignore: 1, when: { level: 'college' },
      text: 'The team is driving up to altitude for a long-run weekend, right as {exam} start. The training would be great. So would a good grade.',
      choices: [
        { label: 'Go up the mountain', hint: 'Better training, a rough exam', fx: { exam: REWARD, dev: [1.08, 3], bond: 2, text: 'Thin air, big miles, a blue book you barely filled.' } },
        { label: 'Go up for one day', hint: 'Some of both', fx: { exam: MIDDLE, dev: [1.04, 2], text: 'One day at altitude and a late-night cram.' } },
        { label: 'Stay and study', hint: 'A better exam', fx: { exam: STUDY, bond: -1, text: 'The team sent pictures from the summit. You sent back a good grade.' } }
      ] },
    { key: 'ex_block', reward: 'training', icon: '🏋️', title: 'An extra workout block', ignore: 1, when: {},
      text: 'Your coach offers a few of you an extra strength and speed block during {exam} week: two sessions a day.',
      choices: [
        { label: 'Do the whole block', hint: 'Faster development, tired brain', fx: { exam: REWARD, dev: [1.06, 4], fatigue: 3, text: 'Your legs got stronger. Your exam answers got shorter.' } },
        { label: 'Do the morning sessions', hint: 'Half the block', fx: { exam: MIDDLE, dev: [1.03, 3], text: 'Mornings in the weight room, nights in the library.' } },
        { label: 'Skip it this time', hint: 'A better exam', fx: { exam: STUDY, text: 'You hit the books. The block will come around again.' } }
      ] },
    { key: 'ex_race', reward: 'training', icon: '🏁', title: 'A race on exam weekend', ignore: 1, when: { level: 'college', weeks: [3, 15] },
      text: 'A fast invitational wants you this weekend, in the middle of {exam}. Good competition, a long bus ride, no time to study.',
      choices: [
        { label: 'Race it', hint: 'A race-day edge, a bad exam', fx: { exam: REWARD, race: [0.992, 3], confidence: 3, text: 'You ran fast and studied on the bus. One of those went well.' } },
        { label: 'Race and study on the bus', hint: 'Some of both', fx: { exam: MIDDLE, race: [0.996, 2], text: 'Flashcards at the start line.' } },
        { label: 'Stay home and study', hint: 'A better exam', fx: { exam: STUDY, confidence: -1, text: 'You watched the results online from the library.' } }
      ] },
    { key: 'ex_clinic', reward: 'training', icon: '🥇', title: 'A clinic with an Olympian', ignore: 1, when: {},
      text: 'A former Olympian is running a two-day clinic in town during {exam}: workouts, film, race tactics.',
      choices: [
        { label: 'Go both days', hint: 'Race IQ, a bad exam', fx: { exam: REWARD, ratings: { raceIQ: 2 }, confidence: 2, text: 'You learned how a champion thinks. Your professor learned how you don\'t.' } },
        { label: 'Go one day', hint: 'Some of both', fx: { exam: MIDDLE, ratings: { raceIQ: 1 }, text: 'One day of tactics, one day of review.' } },
        { label: 'Study instead', hint: 'A better exam', fx: { exam: STUDY, text: 'You read about the clinic later. Your grade was worth it.' } }
      ] },
    // ---- Money ----
    { key: 'ex_shift', reward: 'money', icon: '🧾', title: 'An extra shift', ignore: 1, when: {},
      text: 'Your manager needs someone to cover double shifts all {exam} week. It pays well, and money is money.',
      choices: [
        { label: 'Take every shift', hint: '+$450, a bad exam', fx: { exam: REWARD, money: 450, fatigue: 2, text: 'Your paycheck is fat. Your exam was thin.' } },
        { label: 'Take two shifts', hint: '+$200, some studying', fx: { exam: MIDDLE, money: 200, text: 'A little money, a little review.' } },
        { label: 'Say no', hint: 'A better exam', fx: { exam: STUDY, text: 'Someone else covered. You covered the material.' } }
      ] },
    { key: 'ex_camp', reward: 'money', icon: '🏕️', title: 'A paid youth camp', ignore: 1, when: {},
      text: 'A local running camp needs a counselor for the weekend, during {exam}. Good pay, and the kids would love you.',
      choices: [
        { label: 'Work the whole camp', hint: '+$900, a bad exam', fx: { exam: REWARD, money: 900, morale: 2, text: 'Thirty kids now want to be you. Your exam did not go as well.' } },
        { label: 'Work one day', hint: '+$400, some studying', fx: { exam: MIDDLE, money: 400, text: 'One day of camp, one day of cramming.' } },
        { label: 'Pass on it', hint: 'A better exam', fx: { exam: STUDY, text: 'They found another counselor. You found the answers.' } }
      ] },
    { key: 'ex_nil', reward: 'money', icon: '📸', title: 'An NIL appearance', ignore: 1, when: { nil: true },
      text: 'A sporting goods store wants you for a signing event during {exam} week, for {deal}.',
      choices: [
        { label: 'Do the event', hint: '{deal}, a bad exam', fx: { exam: REWARD, nil: 1200, fame: 3, text: 'You signed a hundred posters and zero study guides.' } },
        { label: 'Do a short version', hint: 'Less money, some studying', fx: { exam: MIDDLE, nil: 500, fame: 1, text: 'An hour of autographs, then the library.' } },
        { label: 'Reschedule after exams', hint: 'A better exam', fx: { exam: STUDY, fame: -1, text: 'They moved on to another athlete. Your grade stayed put.' } }
      ] },
    { key: 'ex_gig', reward: 'money', icon: '📦', title: 'A moving job', ignore: 1, when: {},
      text: 'A neighbor will pay cash for two days of help moving, smack in the middle of {exam}.',
      choices: [
        { label: 'Take both days', hint: '+$500, a bad exam', fx: { exam: REWARD, money: 500, fatigue: 3, text: 'You carried a couch up four flights. Your brain stayed downstairs.' } },
        { label: 'Help one day', hint: '+$250, some studying', fx: { exam: MIDDLE, money: 250, text: 'Half the boxes, half the notes.' } },
        { label: 'Turn it down', hint: 'A better exam', fx: { exam: STUDY, text: 'They hired movers. You hired a highlighter.' } }
      ] },
    // ---- Morale and fame ----
    { key: 'ex_roadtrip', reward: 'morale', icon: '🚗', title: 'A road trip', ignore: 1, when: {},
      text: '{teammate} is organizing a road trip with friends the weekend of {exam}. Everyone is going.',
      choices: [
        { label: 'Go on the trip', hint: 'Morale and friends, a bad exam', fx: { exam: REWARD, morale: 7, bond: 4, text: 'Best weekend of the year. Worst exam of the year.' } },
        { label: 'Join for a day', hint: 'Some of both', fx: { exam: MIDDLE, morale: 3, bond: 2, text: 'You drove back early and studied until 2 a.m.' } },
        { label: 'Stay and study', hint: 'A better exam, miss out', fx: { exam: STUDY, morale: -2, mate: -1, text: 'You saw it all on everyone\'s stories.' } }
      ] },
    { key: 'ex_formal', reward: 'morale', icon: '🕺', title: 'The formal', ignore: 1, when: {},
      text: 'The big formal is the night before your hardest {exam} exam. You have a date and an outfit.',
      choices: [
        { label: 'Go and stay late', hint: 'A great night, a bad exam', fx: { exam: REWARD, morale: 6, bond: 2, text: 'You danced until close. The exam started at 8 a.m.' } },
        { label: 'Go and leave early', hint: 'Some of both', fx: { exam: MIDDLE, morale: 3, text: 'You left at ten and reviewed in your dress clothes.' } },
        { label: 'Skip it and study', hint: 'A better exam, miss out', fx: { exam: STUDY, morale: -3, text: 'You heard it was a great night. Your grade was a great grade.' } }
      ] },
    { key: 'ex_viral', reward: 'morale', icon: '📱', title: 'Your video is going viral', ignore: 1, when: {},
      text: 'A clip of your last race is blowing up. You could spend {exam} week riding it: posting, replying, doing interviews.',
      choices: [
        { label: 'Ride the wave', hint: 'Fame and followers, a bad exam', fx: { exam: REWARD, fame: 7, morale: 3, text: 'Thousands of new followers. A professor who is not one of them.' } },
        { label: 'Post once a day', hint: 'Some of both', fx: { exam: MIDDLE, fame: 3, text: 'A post a day and the rest on your notes.' } },
        { label: 'Log off and study', hint: 'A better exam', fx: { exam: STUDY, fame: 1, text: 'The clip kept going without you.' } }
      ] },
    { key: 'ex_concert', reward: 'morale', icon: '🎤', title: 'Concert tickets', ignore: 1, when: {},
      text: 'Your friends scored tickets to a sold-out show the night before {exam}. Two hours away.',
      choices: [
        { label: 'Go to the show', hint: 'A great night, a bad exam', fx: { exam: REWARD, morale: 7, text: 'You lost your voice and most of what you studied.' } },
        { label: 'Go, skip the after-party', hint: 'Some of both', fx: { exam: MIDDLE, morale: 3, text: 'Home by one, up at six to review.' } },
        { label: 'Give your ticket away', hint: 'A better exam', fx: { exam: STUDY, morale: -2, bond: 1, text: 'Your friend owes you one. Your exam owes you nothing.' } }
      ] },
    // ---- Coach and team standing ----
    { key: 'ex_host', reward: 'coach', icon: '🤝', title: 'Host a recruit', ignore: 1, when: { level: 'college' },
      text: '{coach} asks you to host a top recruit on an official visit during {exam} week.',
      choices: [
        { label: 'Host the whole visit', hint: 'Coach relationship, a bad exam', fx: { exam: REWARD, rel: 5, standing: 2, text: 'The recruit committed. {coach} said you sold it. Your exam did not go as smoothly.' } },
        { label: 'Host for dinner only', hint: 'Some of both', fx: { exam: MIDDLE, rel: 2, text: 'Dinner and a campus tour, then the library.' } },
        { label: 'Ask someone else to host', hint: 'A better exam', fx: { exam: STUDY, rel: -1, text: '{coach} found another host. You found time to study.' } }
      ] },
    { key: 'ex_service', reward: 'coach', icon: '🌱', title: 'Team service trip', ignore: 1, when: {},
      text: 'The team is spending exam weekend running a charity 5K and helping at a food bank.',
      choices: [
        { label: 'Go all weekend', hint: 'Team bonds, a bad exam', fx: { exam: REWARD, bond: 5, morale: 3, text: 'The team has never been closer. Your notes have never been further away.' } },
        { label: 'Go Saturday only', hint: 'Some of both', fx: { exam: MIDDLE, bond: 2, text: 'One day of service, one day of review.' } },
        { label: 'Stay back and study', hint: 'A better exam', fx: { exam: STUDY, bond: -1, text: 'The team missed you. Your grade did not.' } }
      ] },
    { key: 'ex_coachclinic', reward: 'coach', icon: '📋', title: 'Help the coach', ignore: 1, when: { level: 'college' },
      text: '{coach} needs help running a high-school clinic during {exam}: setting up, demos, talking to parents.',
      choices: [
        { label: 'Help all weekend', hint: 'Coach relationship, a bad exam', fx: { exam: REWARD, rel: 6, text: '{coach} won\'t forget it. Neither will your professor, for other reasons.' } },
        { label: 'Help with setup', hint: 'Some of both', fx: { exam: MIDDLE, rel: 2, text: 'You set up the cones and slipped out to study.' } },
        { label: 'Say you need to study', hint: 'A better exam', fx: { exam: STUDY, rel: -1, text: '{coach} understood. Mostly.' } }
      ] },
    { key: 'ex_banquet', reward: 'coach', icon: '🍽️', title: 'Plan the team banquet', ignore: 1, when: {},
      text: 'The team wants you to plan the end-of-season banquet, and the planning lands on {exam} week.',
      choices: [
        { label: 'Run the whole thing', hint: 'Team standing, a bad exam', fx: { exam: REWARD, bond: 4, ratings: { leadership: 1 }, text: 'Everyone loved it. Your exam, less so.' } },
        { label: 'Split it with {teammate}', hint: 'Some of both', fx: { exam: MIDDLE, bond: 2, mate: 1, text: 'You and {teammate} split the work.' } },
        { label: 'Hand it off', hint: 'A better exam', fx: { exam: STUDY, bond: -1, text: 'Someone else planned it. It was fine.' } }
      ] }
  ];

  // Made-up apparel brands. Every program wears one (AthleteLife.teamSponsor).
  AC.BRANDS = ['Stridewell', 'Apexa', 'Northline', 'Kestrel', 'Vela Athletics', 'Halcyon Run', 'Ridgeback', 'Tempo Labs'];

  AC.NIL_SHOP = [
    { key: 'spikes', icon: '👟', label: 'Carbon racing spikes', price: 350, duration: 'season', mods: { race: 0.997 }, desc: 'The latest super-spikes for race day: about 0.3% faster through nationals.' },
    { key: 'tutor', icon: '🧑‍🏫', label: 'Private tutor', price: 600, duration: 8, mods: { gpa: 0.35 }, exam: 0.2, desc: 'Twice-a-week sessions: +0.35 on every week\'s grade for eight weeks, and +0.2 on any exam in that time. Rescues a semester that\'s sliding.' },
    { key: 'examprep', icon: '📝', label: 'Exam prep course', price: 400, duration: 'untilUsed', exam: 0.6, consume: 'exam', desc: 'A weekend cram course: +0.6 on your next exam (midterms or finals). Take the exam-week reward and still pass.' },
    { key: 'acadcoach', icon: '🎓', label: 'Academic coach', price: 1500, duration: 'semester', desc: 'A learning specialist for the rest of the semester: +1 Academics every three weeks, and on probation your study plan needs 25% of your week instead of 35%.' },
    { key: 'physio', icon: '💆', label: 'Physio and massage', price: 1200, duration: 8, mods: { inj: 0.8 }, weekly: { fatigue: -1 }, desc: 'Weekly sessions: 20% less injury risk and fresher legs for eight weeks.' },
    { key: 'nutrition', icon: '🥑', label: 'Nutrition plan', price: 900, duration: 'season', weekly: { fatigue: -0.7 }, desc: 'A sports dietitian and meal prep: recover a little better every week through nationals.' },
    { key: 'psych', icon: '🧠', label: 'Sports psychologist', price: 1000, duration: 'year', once: { confidence: 4, mentalToughness: 2 }, desc: 'A few sessions on race-day mindset: confidence and mental toughness up. Once a year.' },
    { key: 'altitude', icon: '🏔️', label: 'Summer altitude camp', price: 3000, duration: 'year', offseason: true, mods: { summer: 1.12 }, desc: 'Four weeks at elevation: 12% more summer development. Offseason only.' },
    { key: 'apartment', icon: '🏢', label: 'Upgrade your apartment', price: 4000, duration: 'year', weekly: { morale: 0.4, fatigue: -0.4 }, desc: 'Your own room and real sleep, until next season.' },
    { key: 'laptop', icon: '💻', label: 'New laptop', price: 1300, duration: 'year', mods: { study: 5 }, once: { academics: 2 }, desc: 'Schoolwork goes faster: counts as 5% more study time all year without taking it from running or friends, plus +2 Academics.' },
    { key: 'car', icon: '🚙', label: 'A car', price: 9000, duration: 'forever', weekly: { morale: 0.3 }, desc: 'Freedom. A small morale lift every week from now on.' },
    { key: 'family', icon: '💌', label: 'Send money home', price: 1000, duration: 0, once: { morale: 4 }, desc: 'Help out your family. Feels good.' },
    { key: 'watch', icon: '⌚', label: 'Designer watch', price: 2500, duration: 0, once: { morale: 2, fame: 2 }, desc: 'A flex. Your followers notice.' },
    { key: 'donate', icon: '🎽', label: 'Donate to your hometown team', price: 1500, duration: 0, once: { morale: 3, fame: 3 }, desc: 'New uniforms for your old high school team.' },
    { key: 'coldplunge', icon: '🛁', label: 'Cold-plunge tub', price: 2200, duration: 'year', mods: { inj: 0.88 }, weekly: { fatigue: -0.5 }, desc: 'Ice-cold recovery at home every night: 12% less injury risk and fresher legs until next season.' },
    { key: 'tent', icon: '⛺', label: 'Altitude tent', price: 2800, duration: 'season', mods: { dev: 1.05 }, weekly: { fatigue: 0.3 }, desc: 'Sleep at 9,000 feet in your own bed: 5% more development through nationals, but thin air means slightly worse sleep.' },
    { key: 'gpswatch', icon: '⌚', label: 'GPS running watch', price: 450, duration: 'forever', once: { raceIQ: 1, consistency: 1 }, desc: 'Pace, splits and heart rate on your wrist: Race IQ +1 and Consistency +1, for good.' },
    { key: 'dog', icon: '🐕', label: 'Adopt a dog', price: 600, duration: 'forever', weekly: { morale: 0.3 }, desc: 'A running buddy who is always happy to see you. A morale lift every week from now on.' },
    { key: 'supps', icon: '💊', label: 'Supplement pack', price: 1000, duration: 8, mods: { race: 0.998, inj: 0.95 }, weekly: { fatigue: -0.4 }, desc: 'Tested, legal recovery supplements for eight weeks: slightly fresher legs, 5% less injury risk and about 0.2% faster races. Buy it again when it runs out.' },
    { key: 'designer', icon: '🧥', label: 'Designer clothes', price: 1800, duration: 0, once: { morale: 2, fame: 3 }, desc: 'A new wardrobe for the cameras. Your followers notice.' }
  ];

  // Fame (0-100): followers and passive brand money.
  AC.FAME = {
    followers: (f) => Math.round(150 * Math.pow(1.088, Math.max(0, f))),
    // A deal's base amount scales with fame: 0.5x at 0, 1x at 25, 3x at 100.
    dealMult: (f) => 0.5 + Math.max(0, f) / 50 + Math.max(0, f - 50) / 50,
    // Weekly passive brand income once you have a following.
    weeklyBrand: (f) => (f >= 35 ? Math.round((f - 30) * 9) : 0),
    decay: 0.985
  };
})();
