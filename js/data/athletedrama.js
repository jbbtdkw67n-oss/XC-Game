/*
 * XC Dynasty - Athlete Career: recruiting drama.
 *
 * Decisions that come from your recruitment itself, scheduled by
 * js/engine/athletedrama.js (never drawn from the random dilemma pool):
 *
 *   For every recruit
 *     rec_ultimatum   two Top 5 programs set a deadline at the same time.
 *                     About a third of careers, at most once, weeks 6-12.
 *
 *   Generational talents only (senior fall)
 *     gen_bag         a booster offers cash under the table; taking it can
 *                     come back in college (gen_bag_probe if you signed
 *                     there, gen_bag_leak if you didn't)
 *     gen_doc         a streaming documentary of your senior season (a
 *                     three-stage storyline)
 *     gen_podcast     the biggest podcast in running wants an hour
 *     gen_show        a network wants your commitment live on TV (plays out
 *                     the day you commit; the hat trick burns a program)
 *     gen_overrated   after a loss, the internet calls you overrated
 *
 * Same shape as AC.DILEMMAS (js/data/athletedilemmas.js). A choice's
 * fx.drama names an effect the drama engine applies (it may return the
 * result text). Tokens on top of the usual ones: {schoolA} {schoolB}
 * {coachA} {coachB} (the ultimatum), {bagSchool} {bagCash}, {clipSchool},
 * {lostMeet} {rivalPhenom} {rivalState}, {decoySchool}.
 */
(function () {
  'use strict';
  const AC = window.XCD.data.ATHLETE_CAREER;

  AC.DRAMA = {
    MIN_GAP: 2,                 // weeks between two drama decisions
    // The ultimatum: a career roll decides whether it can happen at all.
    ULT_CAREER_P: 0.33,
    ULT_WEEKS: [6, 12],
    ULT_WEEK_P: 0.4,            // each eligible week, once the roll says yes
    // How likely a program is bluffing: higher the more it wants you.
    ULT_BLUFF: { base: 0.15, max: 0.85, from: 40, span: 50 },
    ULT_BLUFF_GEN: 0.95,        // nobody really pulls a generational offer
    ULT_TIME: { base: 0.2, rel: 0.5, visit: 0.15, gen: 0.5, max: 0.95 },
    GRUDGE_REL: 18,             // coach relationship lost if a grudge coach ends up coaching you
    // Generational: the week windows and weekly chances.
    // Each lands in roughly two careers out of three to four out of five.
    BAG_WEEKS: [4, 12], BAG_P: 0.25, BAG_CASH: 25000,
    DOC_WEEKS: [2, 6], DOC_P: 0.3,
    POD_WEEKS: [3, 15], POD_P: 0.15,
    SHOW_WEEKS: [3, 17], SHOW_P: 0.3,     // needs two standing offers, before you commit
    LOSS_P: 0.7,                // a loss brings out the "overrated" crowd
    // The booster's cash in college: a yearly roll in weeks 3-12.
    PROBE_WEEKS: [3, 12],
    PROBE_P: 0.25,              // you signed with the school that paid you
    LEAK_P: 0.12                // you signed elsewhere: the booster may talk
  };

  AC.DRAMA_DILEMMAS = [
    // ---------------- every recruit ----------------
    { key: 'rec_ultimatum', icon: '⏰', title: 'Commit by Friday', ignore: 3,
      when: { level: 'hs' },
      text: '{coachA} from {schoolA} and {coachB} from {schoolB} call on the same night with the same message: commit by Friday, or the offer goes to someone else. Both are in your Top 5.',
      choices: [
        { label: 'Commit to {schoolA}', fx: { drama: 'ult:a' }, pc: [['Ends the pressure', 'Locks in this offer'], ['The other program moves on']] },
        { label: 'Commit to {schoolB}', fx: { drama: 'ult:b' }, pc: [['Ends the pressure', 'Locks in this offer'], ['The other program moves on']] },
        { label: 'Ask both for more time', fx: { drama: 'ult:time' }, pc: [['A good relationship can buy time'], ['Risk: they may not wait', 'Risk: a coach holds a grudge']] },
        { label: 'Call their bluff', fx: { drama: 'ult:bluff' }, pc: [['Keeps every option open'], ['Risk: offers pulled', 'Risk: a coach holds a grudge']] }
      ] },

    // ---------------- generational talents ----------------
    { key: 'gen_bag', icon: '💼', title: 'An envelope from {bagSchool}', ignore: 1,
      when: { level: 'hs' },
      text: 'A man who calls himself "a friend of the {bagSchool} program" meets your family at a diner. He slides an envelope across the table: {bagCash} in cash, "for the family," and more once you sign. It isn\'t NIL, and it breaks NCAA rules. He swears nobody will ever know.',
      choices: [
        { label: 'Take the money', fx: { drama: 'bag:take' }, pc: [['Big money now', 'That program goes all in'], ['Against NCAA rules', 'It could come out in college']] },
        { label: 'Slide it back', fx: { drama: 'bag:decline' }, pc: [['Nothing to hide'], ['Passes on the money']] },
        { label: 'Report it to compliance', fx: { drama: 'bag:report' }, pc: [['Clean name', 'Fame'], ['That program cools on you']] }
      ] },

    { key: 'gen_podcast', icon: '🎙️', title: 'The biggest podcast in running', ignore: 2,
      when: { level: 'hs' },
      text: 'The most popular running podcast in the country wants a full hour with you. Every college coach recruiting you listens, and the host loves a hot take.',
      choices: [
        { label: 'Go on and bring the heat', fx: {}, outcomes: [
          { p: 0.55, fx: { fame: 8, confidence: 3, text: 'The episode is the most downloaded of the year. Coaches text you quotes from it.' } },
          { p: 0.45, fx: { fame: 3, morale: -4, drama: 'pod:clip', text: 'One line about {clipSchool} gets clipped and goes everywhere. Their staff stops calling.' } }] },
        { label: 'Go on and keep it humble', fx: { fame: 4, confidence: 1, drama: 'pod:humble', text: 'A warm, thoughtful hour. Coaches who listened like you even more.' } },
        { label: 'Pass for now', fx: { fatigue: -2, text: 'You tell them to ask again after you sign. Your running can do the talking.' } }
      ] },

    { key: 'gen_show', icon: '📺', title: 'Commitment day, live', ignore: 2,
      when: { level: 'hs' },
      text: 'A national network wants to air your commitment live: you at a table, hats from your finalists in front of you, a few million people watching. However you choose, it happens the day you commit.',
      choices: [
        { label: 'Do it live on TV', fx: { drama: 'show:tv', text: 'The network books the show. When you commit, the country will be watching.' }, pc: [['Big fame', 'A night to remember'], ['Pressure']] },
        { label: 'Live, with a hat fake-out', fx: { drama: 'show:fake', text: 'The network loves it. You\'ll pick up one hat, then reach for another.' }, pc: [['Huge fame', 'Goes viral'], ['Burns a finalist', 'A coach holds a grudge']] },
        { label: 'A quiet post with your family', fx: { drama: 'show:quiet', text: 'You turn the network down. When the day comes, it will be your family and a photo.' }, pc: [['Feels like you', 'Team bond'], ['Passes on the attention']] }
      ] },

    { key: 'gen_overrated', icon: '📉', title: '"Overrated"', ignore: 2,
      when: { level: 'hs' },
      text: 'You lost at {lostMeet}, and the internet noticed. A national recruiting analyst calls you "the most overrated No. 1 in years," and {rivalPhenom}, a senior from {rivalState}, reposts it with a laughing emoji.',
      choices: [
        { label: 'Fire back', fx: {}, outcomes: [
          { p: 0.5, fx: { fame: 5, confidence: 3, text: 'Your reply gets ten times the likes. Even the analyst admits it was a good line.' } },
          { p: 0.5, fx: { fame: 2, morale: -4, confidence: -2, text: 'It turns into a week of back-and-forth. Everyone is waiting for your next race now.' } }] },
        { label: 'Train angry', fx: { dev: [1.08, 3], fatigue: 4, confidence: 2, text: 'You put the screenshot on your bedroom wall and double your hill reps.' } },
        { label: 'Say nothing', fx: { morale: -2, ratings: { mentalToughness: 1 }, text: 'You log off for a week. It stings, but you let your next race answer.' } }
      ] },

    // ---------------- the booster's cash, in college ----------------
    { key: 'gen_bag_probe', icon: '🔍', title: 'The NCAA comes calling', ignore: 1,
      when: { level: 'college' },
      text: 'An NCAA enforcement investigator and {school}\'s compliance director want to talk about the booster who met your family before you signed. Someone kept receipts.',
      choices: [
        { label: 'Tell the truth', fx: { suspend: [3, 'an impermissible benefit before enrolling'], fame: -4, drama: 'probe:repay', text: 'You tell them everything. You pay the money back and sit out three weeks.' } },
        { label: 'Deny everything', fx: {}, outcomes: [
          { p: 0.5, fx: { morale: 2, text: 'There\'s no proof it ever reached you. The case goes nowhere.' } },
          { p: 0.5, fx: { suspend: [8, 'lying to NCAA investigators about a booster payment'], fame: -10, morale: -8, drama: 'probe:repay', text: 'The booster\'s bank records tell the story. Lying made it far worse: eight weeks out.' } }] },
        { label: 'Hire a lawyer', cost: 3000, fx: { money: -3000 }, outcomes: [
          { p: 0.7, fx: { suspend: [2, 'an impermissible benefit before enrolling'], fame: -2, drama: 'probe:repay', text: 'Your lawyer negotiates it down: you repay the money and sit out two weeks.' } },
          { p: 0.3, fx: { morale: 3, text: 'Your lawyer gets the case dropped on a technicality.' } }] }
      ] },

    { key: 'gen_bag_leak', icon: '📰', title: 'A booster talks', ignore: 1,
      when: { level: 'college' },
      text: 'Still bitter that you picked {school}, the {bagSchool} booster who handed your family cash tells a reporter all about it. Compliance wants to see you this afternoon.',
      choices: [
        { label: 'Tell the truth', fx: { suspend: [2, 'an impermissible benefit before enrolling'], fame: -3, drama: 'probe:repay', text: 'You come clean. You repay the money and sit out two weeks, and most people respect it.' } },
        { label: 'Deny everything', fx: {}, outcomes: [
          { p: 0.6, fx: { morale: 2, text: 'It\'s his word against yours, and he has a grudge. The story dies.' } },
          { p: 0.4, fx: { suspend: [6, 'lying about a booster payment'], fame: -8, morale: -6, drama: 'probe:repay', text: 'He had photos. Six weeks out, and the story runs for days.' } }] }
      ] }
  ];

  /* ---------------- spotlight moments ---------------- */
  // The interview after an individual NCAA title (AthleteDrama.urgent).
  AC.SPOTLIGHT_DILEMMAS = [
    { key: 'champ_interview', icon: '🎤', title: 'National champion, live on TV', ignore: 3,
      when: { level: 'college' },
      text: 'Seconds after you cross the line at {meet}, a reporter pushes a microphone in front of you. You\'re the national champion, and the whole running world is watching.',
      choices: [
        { label: 'Thank your team and your coach', fx: { fame: 5, bond: 4, buyIn: 3, rel: 3, text: 'You give the credit away. Your teammates mob you in the chute, and {coach} has to look away for a second.' } },
        { label: 'Call your shot: "I\'m not done"', fx: {}, outcomes: [
          { p: 0.7, fx: { fame: 10, confidence: 3, text: 'The clip is everywhere by morning. Everyone wants to see what you do next.' } },
          { p: 0.3, fx: { fame: 5, confidence: 2, buyIn: -2, text: 'Half the internet loves it; the other half calls it arrogant. You\'re the story either way.' } }] },
        { label: 'Tell your story', fx: { fame: 7, morale: 5, nil: 2000, text: 'Your town, your family, the early mornings. A sponsor calls before you reach the bus.' } },
        { label: 'Keep it short', fx: { fame: 2, fatigue: -2, text: 'A quick thank-you, then the cooldown. The title speaks for itself.' } }
      ] }
  ];

  AC.DRAMA_STORYLINES = [
    { key: 'gen_doc', icon: '🎥', title: 'The documentary',
      when: { level: 'hs' },
      stages: {
        start: { title: 'A camera crew', ignore: 2,
          text: 'A streaming service wants to film your senior season: practices, races, your official visits, your family\'s kitchen table. They\'ll pay {deal} up front.',
          choices: [
            { label: 'Sign on', fx: { nil: 4000, fame: 6, dev: [0.95, 4], text: 'The crew shows up Monday. There\'s a microphone clipped to your shirt before warm-up.' }, next: ['midway', 4] },
            { label: 'Race days only', fx: { nil: 1500, fame: 3, text: 'They agree to film your races and nothing else. A smaller show, and a quieter fall.' } },
            { label: 'Say no', fx: { morale: 1, text: 'You turn it down. Senior year is yours.' } }
          ] },
        midway: { title: 'Cameras everywhere', ignore: 1,
          text: 'A month in, the crew is everywhere. {teammate} is tired of microphones in the locker room, and the director wants to film your official visits.',
          choices: [
            { label: 'Give them everything', fx: { fame: 5, bond: -4, fatigue: 3, text: 'Nothing is off limits. The footage is incredible; your teammates are less thrilled.' }, next: ['premiere', 5] },
            { label: 'Set some limits', fx: { fame: 2, bond: 2, text: 'No locker room, no visits. The director grumbles but agrees.' }, next: ['premiere', 5] },
            { label: 'Pull out', fx: { money: -1000, morale: 3, bond: 3, text: 'You end it and pay back part of the fee. The crew packs up for good.' } }
          ] },
        premiere: { title: 'The premiere', ignore: 1,
          text: 'The trailer drops: your races, your recruitment, your mom crying at the kitchen table. Millions of views by lunch.',
          choices: [
            { label: 'Host a watch party', fx: { fame: 6, morale: 4, bond: 3, fatigue: 2, text: 'The whole team comes. They cheer every time they appear on screen.' } },
            { label: 'Don\'t watch it', fx: { fame: 4, confidence: 2, text: 'You leave your phone in a drawer and go for a long run.' } }
          ] }
      } }
  ];
})();
