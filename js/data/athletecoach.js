/*
 * XC Dynasty - Athlete Career, Phase 5: you and your coach.
 *
 *   AC.COACH_TALKS     11 conversations you start (one a week, each with a
 *                      cooldown). Success odds rise with your relationship,
 *                      the coach's Relationships rating and the situation.
 *   AC.COACH_MEETINGS  10 meetings your coach calls, delivered like a
 *                      dilemma (pop-up + My Runner card).
 *   AC.COACH_GOALS     season goals set at the preseason meeting and judged
 *                      at the exit meeting.
 *
 * A talk: { key, icon, label, desc, cooldown (weeks), base (success odds),
 *   win: fx, lose: fx }  - extra conditions and odds live in
 *   js/engine/athletecoach.js (talkStatus / talkOdds).
 * Meeting choices use the dilemma fx keys (js/data/athletedilemmas.js) plus:
 *   rel: change to your coach relationship now
 *   standing: lasting credit with the coach (fades slowly)
 *   coach: an engine action ('goal:top7', 'exit', 'exitAsk', 'portal', ...)
 * Text tokens: {coach} {teammate} {note} {goal} {spot} {freshman}.
 */
(function () {
  'use strict';
  const AC = window.XCD.data.ATHLETE_CAREER;

  AC.COACH = {
    STANDING_DECAY: 0.93,  // lasting credit fades ~7% a week
    STANDING_MAX: 20,
    CASE_BONUS: 5,         // a Top 7 case that lands: season-board points
    DOGHOUSE: 28,          // below this the coach buries you on the board
    TALKS_PER_WEEK: 1
  };

  // tier: how hard the goal is (1-4). The Week 17 review pays more for a
  // hard goal met, and costs more for an easy goal missed. An individual
  // national title is the only tier-4 goal.
  AC.COACH_GOALS = [
    { key: 'natchamp', icon: '🌟', label: 'Win the national title', tier: 4, desc: 'Win the individual title at the NCAA Championships.', pc: ['The biggest payoff there is', 'One runner in the country gets it'] },
    { key: 'confchamp', icon: '🎖️', label: 'Win the conference title', tier: 3, desc: 'Win the individual title at the conference championship.', pc: ['Big payoff if you hit it', 'Beat the whole conference'] },
    { key: 'allamerican', icon: '🏅', label: 'All-American', tier: 3, desc: 'Finish top 40 at the NCAA Championships.', pc: ['Big payoff if you hit it', 'Hardest to reach'] },
    { key: 'teamlead', icon: '👑', label: 'Lead the team', tier: 3, desc: "Finish the season #1 on your team's season board.", pc: ['Big payoff if you hit it', 'Beat every teammate'] },
    { key: 'winrace', icon: '🥇', label: 'Win a race', tier: 2, desc: 'Win any race this season.', pc: ['One great day does it', 'Needs a win'] },
    { key: 'nationals', icon: '🏟️', label: 'Race at nationals', tier: 2, desc: 'Run at the NCAA Championships, with the team or on your own.', pc: ['A season-long target', 'Needs a strong postseason'] },
    { key: 'allconf', icon: '🏆', label: 'All-Conference', tier: 2, desc: 'Finish top 14 at the conference championship.', pc: ['A clear championship target', 'One race decides it'] },
    { key: 'allregion', icon: '🗺️', label: 'All-Region', tier: 2, desc: 'Finish top 25 at the regional championship.', pc: ['A clear championship target', 'One race decides it'] },
    { key: 'top7', icon: '7️⃣', label: 'Make the Top 7', tier: 1, desc: 'Race in the championship Top 7.', pc: ['A clear, reachable target', 'Must beat teammates for it'] },
    { key: 'develop', icon: '📈', label: 'Develop', tier: 1, desc: 'Raise your overall by 3 or more this year.', pc: ['Rewards steady work', 'Needs real progress'] },
    { key: 'healthy', icon: '🩺', label: 'Stay healthy', tier: 1, desc: 'Get through the season without an injury.', pc: ['Rewards smart training', 'One injury ends it'] },
    { key: 'grades', icon: '📚', label: 'Grades first', tier: 1, desc: 'Post a 3.0 or better in the fall.', pc: ['Takes pressure off racing', 'Coach expects the grades'] }
  ];

  /* ================= 10 talks you start ================= */
  /*
   * Coach personalities: every head coach has one (fixed for the coach).
   *   relUp / relDown  scale relationship gains and losses
   *   keep             how often they keep a promise when it comes due
   *   race             how much a pre-race talk with them is worth
   *   nil              their pull with the NIL collective
   */
  AC.COACH_PERSONALITIES = [
    { key: 'mentor', icon: '🤝', label: "Players' coach", relUp: 1.3, relDown: 0.8, keep: 0.8, race: 1, nil: 1,
      desc: 'Warm and loyal. Trust builds faster, slips slower, and they usually keep their word.' },
    { key: 'taskmaster', icon: '📋', label: 'Taskmaster', relUp: 0.85, relDown: 1.3, keep: 0.55, race: 1.1, nil: 0.9,
      desc: 'Demanding and old-school. Trust is slow to earn and quick to lose.' },
    { key: 'tactician', icon: '🧠', label: 'Tactician', relUp: 1, relDown: 1, keep: 0.65, race: 1.6, nil: 1,
      desc: 'A race-day strategist. Talking a race through with them is worth the most.' },
    { key: 'builder', icon: '🏛️', label: 'Program builder', relUp: 0.95, relDown: 0.95, keep: 0.45, race: 0.8, nil: 1.35,
      desc: 'Busy with recruits and boosters. Promises come easy and slip often, but they can find NIL money.' }
  ];

  // What a coach promises at the preseason meeting, and when it comes due.
  AC.COACH_PROMISES = {
    top7: { icon: '🏁', text: 'Keep improving and you will race the championships.', due: 'The championship call' },
    aid: { icon: '💰', text: 'Hit your goal and I will find you more scholarship money.', due: 'The end-of-season meeting' },
    nil: { icon: '💵', text: 'Have a big year and I will take your name to the collective.', due: 'The end-of-season meeting' }
  };

  AC.COACH_TALKS = [
    { key: 'feedback', icon: '🗣️', label: 'Ask for feedback', cooldown: 3, base: 0.85,
      desc: 'Ask how they think you are doing. Shows how they read your training, and a good talk sharpens the next few weeks.',
      win: { rel: 2, dev: [1.04, 3], text: '{coach} walked you through your last few weeks. {note}' },
      lose: { text: '{coach} was slammed and told you to keep doing what you are doing.' } },
    { key: 'top7', icon: '7️⃣', label: 'Make your case for the Top 7', cooldown: 4, base: 0.3,
      desc: 'Outside the Top 7? Ask for a shot. Lands best when you are close on the season board and the coach trusts you.',
      win: { rel: 2, coach: 'case', text: '{coach} agreed you have earned a look. You get the benefit of the doubt on the season board.' },
      lose: { rel: -3, text: '{coach} told you to earn it in races, not in their office.' } },
    { key: 'downweek', icon: '🛌', label: 'Ask for a down week', cooldown: 4, base: 0.55,
      desc: 'Ask to back off this week. Easier to get when you are actually tired.',
      win: { rel: 1, fatigue: -10, coach: 'excuseEase', text: '{coach} agreed. Easy miles this week, no questions asked.' },
      lose: { rel: -2, text: '{coach} wants you on the plan this week.' } },
    { key: 'scholarship', icon: '🎓', label: 'Ask for more scholarship money', cooldown: 21, base: 0.12,
      desc: 'Offseason only, once a year. Needs a strong relationship and a season to point to.',
      win: { rel: 1, coach: 'raise', text: '{coach} went to bat for you. Your scholarship goes up next year.' },
      lose: { rel: -4, text: '{coach} said the money just isn\'t there this year.' } },
    { key: 'nil', icon: '💵', label: 'Make your case for an NIL deal', cooldown: 8, base: 0.22,
      desc: 'Division I only, once a year, and only for high-caliber runners: All-Americans, conference champions and the team\'s top two. Ask the program to get you NIL money, or more of it. How you have been racing, your spot on the team, your name, your relationship and how much NIL money the program has all count.',
      win: { rel: 1, coach: 'nil', text: '{coach} took your case to the collective, and they came through.' },
      lose: { rel: -3, text: '{coach} said the NIL money is spoken for right now. Win some races and ask again next year.' } },
    { key: 'tactics', icon: '🗺️', label: 'Talk this week\'s race through', cooldown: 1, base: 0.6,
      desc: 'Race weeks only. Go over the course and the field: a good talk makes this week\'s race a little faster. A tactician coach makes it count most.',
      win: { rel: 1, coach: 'tactics', text: '{coach} walked you through the course mile by mile. You know exactly where to move.' },
      lose: { text: '{coach} was busy with the travel plans. "Just run your race."' } },
    { key: 'pitch', icon: '🧭', label: 'Pitch your own training ideas', cooldown: 6, base: 0.4,
      desc: 'Win them over and "Do my own thing" costs you nothing with the coach for four weeks, and works a little better.',
      win: { rel: 2, coach: 'bless', text: '{coach} liked your thinking. Run your own plan for a month, with their blessing.' },
      lose: { rel: -3, buyIn: -2, text: '{coach} wasn\'t having it. "I write the plan."' } },
    { key: 'study', icon: '📚', label: 'Ask for study flexibility', cooldown: 6, base: 0.75,
      desc: 'Lighter training around a heavy stretch of classes: better grades for four weeks, slightly less development.',
      win: { rel: 1, gpa: [0.25, 4], dev: [0.96, 4], text: '{coach} moved a couple of sessions so you can study.' },
      lose: { rel: -1, text: '{coach} told you to manage your time better.' } },
    { key: 'disagree', icon: '✋', label: 'Push back on a coaching decision', cooldown: 6, base: 0.32,
      desc: 'Tell them you think they are wrong about something. High risk, high reward.',
      win: { rel: 3, standing: 6, text: '{coach} heard you out and changed course. They respect that you spoke up.' },
      lose: { rel: -7, standing: -4, text: '{coach} did not take it well.' } },
    { key: 'confidence', icon: '💪', label: 'Talk about your confidence', cooldown: 4, base: 0.8,
      desc: 'Open up about doubts or a slump.',
      win: { rel: 2, confidence: 5, morale: 3, text: '{coach} told you exactly what they see in you. You walked out taller.' },
      lose: { confidence: 1, text: '{coach} said the right things, but it didn\'t quite land.' } },
    { key: 'skip', icon: '⏭️', label: 'Ask to skip the next invitational', cooldown: 5, base: 0.45,
      desc: 'Rest through the next regular-season meet. Easier when you are tired or banged up; championships are off the table.',
      win: { fatigue: -4, coach: 'skip', text: '{coach} agreed. You\'ll rest through the next invitational.' },
      lose: { rel: -3, text: '{coach} needs you on the line.' } },
    { key: 'thanks', icon: '🙏', label: 'Thank your coach', cooldown: 6, base: 0.95,
      desc: 'A small thank-you goes a long way.',
      win: { rel: 2, standing: 1, text: '{coach} didn\'t say much, but they were smiling all practice.' },
      lose: { text: '{coach} nodded and moved on.' } }
  ];

  /* ================= 10 meetings your coach calls ================= */
  AC.COACH_MEETINGS = [
    // The goals offered fit where you stand: a team leader, a contender for
    // the Top 7, or a runner working their way up. Judged in Week 17.
    { key: 'preseason', icon: '🎯', title: 'Season goals', ignore: 1,
      text: '{coach} wants to set a goal for your season. They will review it with you in Week 17: hit it and they reward you, miss it and it costs you their trust.',
      variants: {
        elite: [
          { label: 'All-American', hint: 'Top 40 at the NCAA Championships', fx: { coach: 'goal:allamerican', rel: 1, confidence: 2, text: 'Big goal. {coach} likes the ambition.' } },
          { label: 'Lead the team', hint: '#1 on the season board', fx: { coach: 'goal:teamlead', rel: 1, confidence: 1, text: '"Then lead," {coach} said.' } },
          { label: 'Win the national title', hint: 'NCAA individual champion', fx: { coach: 'goal:natchamp', rel: 1, confidence: 3, text: '{coach} didn\'t blink. "Then we train like champions."' } },
          { label: 'Win the conference title', hint: 'Conference individual champion', fx: { coach: 'goal:confchamp', rel: 1, confidence: 2, text: '"Own your conference first," {coach} said.' } },
          { label: 'Win a race', hint: 'Any race this season', fx: { coach: 'goal:winrace', rel: 1, text: '{coach} circled a few meets on the schedule.' } },
          { label: 'Race at nationals', hint: 'The NCAA Championships', fx: { coach: 'goal:nationals', rel: 1, text: 'A season pointed at November.' } },
          { label: 'Grades first', hint: '3.0+ this fall', fx: { coach: 'goal:grades', rel: 1, text: '{coach} respects that you have your priorities straight.' } }],
        contender: [
          { label: 'Make the Top 7', hint: 'Race the championships', fx: { coach: 'goal:top7', rel: 1, text: 'A clear target. {coach} wrote it on the whiteboard.' } },
          { label: 'All-Conference', hint: 'Top 14 at conference', fx: { coach: 'goal:allconf', rel: 1, confidence: 1, text: '{coach} likes it: "Be a scorer when it counts."' } },
          { label: 'All-Region', hint: 'Top 25 at regionals', fx: { coach: 'goal:allregion', rel: 1, text: '"Regionals is where seasons are made," {coach} said.' } },
          { label: 'Develop', hint: '+3 overall this year', fx: { coach: 'goal:develop', rel: 1, text: '{coach} nodded. "Get better every week."' } },
          { label: 'Grades first', hint: '3.0+ this fall', fx: { coach: 'goal:grades', rel: 1, text: '{coach} respects that you have your priorities straight.' } }],
        depth: [
          { label: 'Make the Top 7', hint: 'Race the championships', fx: { coach: 'goal:top7', rel: 1, confidence: 1, text: 'Ambitious. {coach} likes it.' } },
          { label: 'Develop', hint: '+3 overall this year', fx: { coach: 'goal:develop', rel: 1, text: '{coach} nodded. "Get better every week."' } },
          { label: 'Stay healthy', hint: 'No injuries all season', fx: { coach: 'goal:healthy', rel: 1, text: '"Consistency first," {coach} said.' } },
          { label: 'Grades first', hint: '3.0+ this fall', fx: { coach: 'goal:grades', rel: 1, text: '{coach} respects that you have your priorities straight.' } }]
      },
      choices: [] },
    { key: 'midseason', icon: '📋', title: 'Midseason review', ignore: 0,
      text: '{coach} sits you down halfway through the season. {note}',
      choices: [
        { label: 'Recommit to the plan', hint: 'Buy-in up', fx: { buyIn: 5, rel: 2, coach: 'follow', text: 'You told {coach} you are all in. Back on the plan.' } },
        { label: 'Explain your approach', hint: 'Depends on trust', fx: {}, outcomes: [
          { p: 0.5, fx: { rel: 2, standing: 3, text: '{coach} understood where you are coming from.' } },
          { p: 0.5, fx: { rel: -3, text: '{coach} heard excuses.' } }] },
        { label: 'Ask what to fix', hint: 'Better training', fx: { dev: [1.05, 4], rel: 1, text: '{coach} gave you two things to work on. You are on it.' } }
      ] },
    { key: 'bad_race', icon: '😤', title: 'A hard conversation', ignore: 0,
      text: 'That race was well below what {coach} expects from you. They want to talk.',
      choices: [
        { label: 'Own it', hint: 'Accountability', fx: { rel: 3, confidence: -1, ratings: { mentalToughness: 1 }, text: 'You took responsibility. {coach} respected it.' } },
        { label: 'Blame the conditions', hint: 'Excuses', fx: { rel: -3, text: '{coach} has heard that one before.' } },
        { label: 'Ask for a plan to fix it', hint: 'Learn', fx: { rel: 1, ratings: { raceIQ: 1 }, text: 'You left with a race plan for next time.' } }
      ] },
    { key: 'great_race', icon: '🌟', title: 'Coach is impressed', ignore: 2,
      text: '{coach} pulls you aside after your race. "That is what I have been waiting for."',
      choices: [
        { label: 'Credit the team', hint: 'Bonds', fx: { bond: 3, rel: 2, text: 'You pointed at your teammates. {coach} loved it.' } },
        { label: 'Ask for a bigger role', hint: 'Leadership, trust', fx: {}, outcomes: [
          { p: 0.6, fx: { ratings: { leadership: 1 }, standing: 3, text: '{coach} said you will be leading workouts from now on.' } },
          { p: 0.4, fx: { rel: -1, text: '{coach} said one race does not make a leader.' } }] },
        { label: 'Keep it short', hint: 'Quiet confidence', fx: { confidence: 2, text: 'A nod and a handshake.' } }
      ] },
    { key: 'mentor', icon: '🧑‍🤝‍🧑', title: 'Mentor a freshman', ignore: 1,
      text: '{coach} asks you to take {freshman}, a freshman who is struggling with the jump to college, under your wing.',
      choices: [
        { label: 'Take them under your wing', hint: 'Leadership, a little tired', fx: { ratings: { leadership: 2 }, bond: 4, rel: 3, fatigue: 2, text: '{freshman} is settling in, and {coach} noticed who made it happen.' } },
        { label: 'Not right now', hint: 'Focus on yourself', fx: { rel: -2, text: '{coach} found someone else.' } }
      ] },
    { key: 'grades', icon: '📉', title: 'Your grades', ignore: 1,
      text: '{coach} has seen your grades. "{note}" They want to know how you will fix it.',
      choices: [
        { label: 'Go to study hall', hint: 'Student First week', fx: { coach: 'studyHall', rel: 2, text: 'Study hall every night. Your week now leans toward class.' } },
        { label: 'Hire a tutor', cost: 600, hint: '−$600, grades up', fx: { money: -600, gpa: [0.3, 6], rel: 1, text: 'A tutor twice a week. {coach} is relieved.' } },
        { label: "I've got it handled", hint: 'Coach unconvinced', fx: { rel: -2, text: '{coach} said they will be checking.' } }
      ] },
    { key: 'conduct', icon: '🚨', title: 'In the office', ignore: 0,
      text: '{coach} closes the door. They heard about what happened, and they are not happy.',
      choices: [
        { label: 'Accept the consequences', hint: 'Extra miles, trust back', fx: { fatigue: 5, rel: 3, standing: 2, text: 'Punishment miles at dawn for a week. You did every one.' } },
        { label: 'Apologize to the team', hint: 'Bonds', fx: { bond: 4, rel: 2, text: 'You stood up in front of the team. It mattered.' } },
        { label: 'Argue', hint: 'Risky', fx: { rel: -6, text: '{coach} ended the meeting early.' } }
      ] },
    { key: 'lineup', icon: '📣', title: 'The championship call', ignore: 0,
      text: '{note}',
      variants: {
        in: [
          { label: "I'm ready", hint: 'Confidence', fx: { confidence: 2, text: 'You will be on the line for the championships.' } },
          { label: 'Ask for a race role', hint: 'Race smarts', fx: { ratings: { raceIQ: 1 }, rel: 1, text: '{coach} gave you a job for the race: cover the early moves.' } }],
        out: [
          { label: 'Accept the alternate role', hint: 'Team first', fx: { bond: 4, rel: 3, text: 'You will travel as the alternate and help the team any way you can.' } },
          { label: 'Demand a spot', hint: 'Long shot', fx: {}, outcomes: [
            { p: 0.25, fx: { coach: 'case', standing: 2, text: '{coach} changed their mind. You are in.' } },
            { p: 0.75, fx: { rel: -8, text: '{coach} did not appreciate the ultimatum.' } }] },
          { label: 'Stay quiet', hint: 'Swallow it', fx: { morale: -3, text: 'You nodded and walked out.' } }]
      },
      choices: [] },
    // Before the regional and the national championships (the conference
    // one has the championship call).
    { key: 'prerace', icon: '🗺️', title: 'Race-week talk', ignore: 2,
      text: '{note}',
      choices: [
        { label: "Run {coach}'s race plan", hint: 'Faster if you trust it', pc: [['Faster race, with buy-in'], ['Their plan, not yours']], fx: { coach: 'prerace:plan' } },
        { label: 'Ask for one thing to focus on', hint: 'Calm and confident', fx: { confidence: 3, race: [0.998, 1], text: '"Stay relaxed through two miles, then go." Simple.' } },
        { label: 'Tell them your own plan', hint: 'Confidence, some friction', fx: { confidence: 2, rel: -2, text: '{coach} let you have it your way, but did not love it.' } }
      ] },
    { key: 'exit', icon: '🗓️', title: 'End-of-season meeting', ignore: 0,
      text: '{coach} looks back at your season. {note}',
      variants: {
        ok: [
          { label: 'Commit to next season', hint: 'Loyalty', fx: { coach: 'exit', rel: 2, text: 'You told {coach} you are all in for next year.' } },
          { label: 'Ask for a bigger scholarship', hint: 'Needs trust and a good year', fx: { coach: 'exitAsk' } },
          { label: "Say you're thinking about transferring", hint: 'Relationship takes a hit', fx: { rel: -10, flag: 'portalIntent', coach: 'exit', text: '{coach} went quiet. "I hope you stay."' } }],
        // Your last season: no next year to plan, just a goodbye.
        farewell: [
          { label: 'Thank them for everything', hint: 'A good goodbye', fx: { coach: 'exit', rel: 3, morale: 4, text: '{coach} gave you a hug. "Proud of what you built here."' } },
          { label: 'Ask about coaching someday', hint: 'A door left open', fx: { coach: 'exit', rel: 2, ratings: { leadership: 1 }, text: '{coach} smiled. "Call me when you are ready. I will make some calls."' } }],
        cut: [
          { label: 'Fight for your spot', hint: 'Stay, but lose your scholarship', fx: { coach: 'exitCut', rel: 6, standing: 5, text: 'You told {coach} you will prove them wrong. They said, "Show me."' } },
          { label: 'Enter the transfer portal', hint: 'Find a fresh start', fx: { coach: 'portal', text: 'You put your name in the portal.' } }]
      },
      choices: [] },
    { key: 'job_rumor', icon: '📰', title: 'Coaching rumors', ignore: 1,
      text: 'Word is going around that {coach} is a candidate for another job.',
      choices: [
        { label: 'Ask them directly', hint: 'Trust', fx: { rel: 1, text: '{coach} said they are focused on this team. For now.' } },
        { label: 'Stay focused on running', hint: 'Composure', fx: { confidence: 1, text: 'Rumors are rumors.' } },
        { label: 'Start looking around', hint: 'Relationship takes a hit', fx: { rel: -3, flag: 'portalIntent', text: 'You started looking at other programs, just in case.' } }
      ] }
  ];
})();
