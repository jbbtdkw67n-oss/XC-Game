/*
 * High-school cross country (Athlete Career: the senior season).
 *
 *   HS.SCHEDULE         the senior fall, week by week: preseason, small
 *                       local meets, invitationals, league, the sectional
 *                       regional, the state meet, Nike Cross Regionals, NXN
 *   HS.NXN_REGIONS      the nine Nike Cross Regionals and their states
 *   HS.FAMOUS_INVITES   real marquee prep invitationals by state
 *   HS.STATE_MEETS      state-meet courses (generic course in the largest
 *                       town for states not listed)
 *   HS.STATE_ELEVATION  a typical course elevation per state (feet)
 *   HS.QUAL             qualifying rules (teams / individuals that advance)
 *
 * Prep races are 5K for boys and girls alike.
 */
(function () {
  const D = window.XCD.data;
  const HS = {};

  HS.DISTANCE = 5000;
  HS.ROSTER = 7;

  // kind: local | invite | big | league | regional | state | nxr | nxn
  HS.SCHEDULE = [
    { week: 1, kind: 'preseason', label: 'Summer base and team camp' },
    { week: 2, kind: 'preseason', label: 'Summer base: time-trial prep' },
    { week: 3, kind: 'local', name: 'Season Opener' },
    { week: 4, kind: 'local', name: 'Tri-Meet' },
    { week: 5, kind: 'invite' },
    { week: 6, kind: 'local', name: 'Dual Meet' },
    { week: 7, kind: 'big' },
    { week: 8, kind: 'local', name: 'Quad Meet' },
    { week: 9, kind: 'invite' },
    { week: 10, kind: 'league' },
    { week: 11, kind: 'regional' },
    { week: 12, kind: 'state' },
    { week: 13, kind: 'nxr' },
    { week: 14, kind: 'rest', label: 'Final tune-up for Nationals' },
    { week: 15, kind: 'nxn' }
  ];
  HS.KIND_LABEL = {
    local: 'Local meet', invite: 'Invitational', big: 'Marquee invitational', league: 'League championship',
    regional: 'Regional (state qualifier)', state: 'State championship', nxr: 'Nike Cross Regionals', nxn: 'Nike Cross Nationals'
  };
  HS.CHAMPIONSHIP = { league: true, regional: true, state: true, nxr: true, nxn: true };

  // Who advances.
  HS.QUAL = {
    regionalTeams: 5, regionalIndiv: 7,       // sectional → state
    stateTeams: 16, stateIndiv: 30,           // the state meet field
    nxrTeams: 2, nxrIndiv: 5,                 // regional → NXN (individuals not on a qualifying team)
    nxnAtLargeTeams: 4,                       // national at-large team bids
    nxrFieldTeams: 26, nxrFieldIndiv: 70      // a Nike Cross Regionals field
  };

  HS.NXN_REGIONS = [
    { key: 'northwest', label: 'Northwest', states: ['WA', 'OR', 'ID', 'MT', 'AK', 'WY'], venue: { course: 'Eagle Island State Park', city: 'Eagle', state: 'ID', altitudeFt: 2550, hilliness: 30 } },
    { key: 'california', label: 'California', states: ['CA', 'HI'], venue: { course: 'Woodward Park', city: 'Fresno', state: 'CA', altitudeFt: 350, hilliness: 42 } },
    { key: 'southwest', label: 'Southwest', states: ['AZ', 'NM', 'NV', 'UT', 'CO'], venue: { course: 'Cave Creek Golf Course', city: 'Phoenix', state: 'AZ', altitudeFt: 1300, hilliness: 24 } },
    { key: 'heartland', label: 'Heartland', states: ['IA', 'KS', 'MN', 'MO', 'NE', 'ND', 'SD'], venue: { course: 'Rim Rock Farm', city: 'Lawrence', state: 'KS', altitudeFt: 900, hilliness: 62 } },
    { key: 'midwest', label: 'Midwest', states: ['IL', 'IN', 'KY', 'MI', 'OH', 'WI'], venue: { course: 'LaVern Gibson Championship Course', city: 'Terre Haute', state: 'IN', altitudeFt: 500, hilliness: 18 } },
    { key: 'south', label: 'South', states: ['TX', 'OK', 'AR', 'LA', 'MS', 'AL'], venue: { course: 'Old Settlers Park', city: 'Round Rock', state: 'TX', altitudeFt: 700, hilliness: 30 } },
    { key: 'southeast', label: 'Southeast', states: ['FL', 'GA', 'SC', 'NC', 'TN', 'VA'], venue: { course: 'WakeMed Soccer Park', city: 'Cary', state: 'NC', altitudeFt: 400, hilliness: 40 } },
    { key: 'northeast', label: 'Northeast', states: ['PA', 'NJ', 'MD', 'DE', 'DC', 'CT', 'MA', 'RI', 'NH', 'VT', 'ME', 'WV'], venue: { course: 'Wickham Park', city: 'Manchester', state: 'CT', altitudeFt: 250, hilliness: 52 } },
    { key: 'newyork', label: 'New York', states: ['NY'], venue: { course: 'Bowdoin Park', city: 'Wappingers Falls', state: 'NY', altitudeFt: 200, hilliness: 70 } }
  ];
  // NXN's December course in Portland is famously slow: mud, hay bales and
  // a soaked golf course. `slow` is a flat time cost (5%) on top of the
  // weather, and `wet` the chance the ground is muddy on race day, so even
  // the best in the country rarely break 14:30 (boys) or 16:30 (girls) here.
  HS.NXN_VENUE = { course: 'Glendoveer Golf Course', city: 'Portland', state: 'OR', altitudeFt: 200, hilliness: 30, slow: 0.05, wet: 0.55 };
  HS.nxnRegionFor = (st) => HS.NXN_REGIONS.find((r) => r.states.includes(st)) || HS.NXN_REGIONS[4];

  // Real marquee prep invitationals (their real weekend is approximate).
  HS.FAMOUS_INVITES = [
    { name: 'Woodbridge Cross Country Classic', state: 'CA', city: 'Irvine', course: 'Oso Creek Trail', hilliness: 12, altitudeFt: 200, size: 28 },
    { name: 'Clovis Invitational', state: 'CA', city: 'Fresno', course: 'Woodward Park', hilliness: 42, altitudeFt: 350, size: 26 },
    { name: 'Mt. SAC Invitational', state: 'CA', city: 'Walnut', course: 'Mt. San Antonio College', hilliness: 68, altitudeFt: 600, size: 26 },
    { name: 'Nike Portland XC', state: 'OR', city: 'Portland', course: 'Blue Lake Park', hilliness: 20, altitudeFt: 50, size: 24 },
    { name: 'Bob Firman Invitational', state: 'ID', city: 'Eagle', course: 'Eagle Island State Park', hilliness: 30, altitudeFt: 2550, size: 24 },
    { name: 'Sundodger Invitational (HS)', state: 'WA', city: 'Seattle', course: 'Lower Woodland Park', hilliness: 45, altitudeFt: 150, size: 22 },
    { name: 'Liberty Bell Invitational', state: 'CO', city: 'Littleton', course: 'Clement Park', hilliness: 34, altitudeFt: 5450, size: 22 },
    { name: 'Desert Twilight Festival', state: 'AZ', city: 'Phoenix', course: 'Cave Creek Golf Course', hilliness: 24, altitudeFt: 1300, size: 24 },
    { name: 'Rim Rock Classic', state: 'KS', city: 'Lawrence', course: 'Rim Rock Farm', hilliness: 62, altitudeFt: 900, size: 22 },
    { name: 'Griak Invitational (HS)', state: 'MN', city: 'Falcon Heights', course: 'Les Bolstad Golf Course', hilliness: 48, altitudeFt: 950, size: 22 },
    { name: 'Lake Park Invitational', state: 'IL', city: 'Roselle', course: 'Lake Park', hilliness: 22, altitudeFt: 750, size: 24 },
    { name: 'Peoria Notre Dame Invitational', state: 'IL', city: 'Peoria', course: 'Detweiler Park', hilliness: 38, altitudeFt: 650, size: 26 },
    { name: 'Culver Invitational', state: 'IN', city: 'Culver', course: 'Culver Academies', hilliness: 30, altitudeFt: 780, size: 20 },
    { name: 'Tiffin Carnival', state: 'OH', city: 'Tiffin', course: 'Hedges-Boyer Park', hilliness: 28, altitudeFt: 760, size: 26 },
    { name: 'Manhattan Invitational', state: 'NY', city: 'New York City', course: 'Van Cortlandt Park', hilliness: 58, altitudeFt: 100, size: 28 },
    { name: 'McQuaid Invitational', state: 'NY', city: 'Rochester', course: 'Genesee Valley Park', hilliness: 18, altitudeFt: 520, size: 24 },
    { name: 'Great American Cross Country Festival', state: 'NC', city: 'Cary', course: 'WakeMed Soccer Park', hilliness: 40, altitudeFt: 400, size: 28 },
    { name: 'Wiregrass Invitational', state: 'GA', city: 'Wesley Chapel', course: 'Panther Creek', hilliness: 26, altitudeFt: 900, size: 20 },
    { name: 'FSU Pre-State', state: 'FL', city: 'Tallahassee', course: 'Apalachee Regional Park', hilliness: 34, altitudeFt: 150, size: 24 },
    { name: 'McNeil Invitational', state: 'TX', city: 'Round Rock', course: 'Old Settlers Park', hilliness: 30, altitudeFt: 700, size: 26 },
    { name: 'Briarcliff Invitational', state: 'PA', city: 'Hershey', course: 'Hershey Parkview Course', hilliness: 56, altitudeFt: 400, size: 24 },
    { name: 'Shore Coaches Invitational', state: 'NJ', city: 'Holmdel', course: 'Holmdel Park', hilliness: 72, altitudeFt: 200, size: 26 },
    { name: 'Ocean State Invitational', state: 'RI', city: 'Warwick', course: 'Goddard Memorial State Park', hilliness: 36, altitudeFt: 60, size: 18 },
    { name: 'Coaches Classic', state: 'KY', city: 'Lexington', course: 'Masterson Station Park', hilliness: 40, altitudeFt: 980, size: 20 },
    { name: 'Hoover Invitational', state: 'AL', city: 'Hoover', course: 'Hoover Met Complex', hilliness: 36, altitudeFt: 700, size: 20 },
    { name: 'Chile Pepper Festival (HS)', state: 'AR', city: 'Fayetteville', course: 'Agri Park', hilliness: 44, altitudeFt: 1300, size: 20 }
  ];

  // State-meet courses for the bigger prep states.
  HS.STATE_MEETS = {
    CA: { course: 'Woodward Park', city: 'Fresno', hilliness: 42, altitudeFt: 350 },
    TX: { course: 'Old Settlers Park', city: 'Round Rock', hilliness: 30, altitudeFt: 700 },
    OR: { course: 'Lane Community College', city: 'Eugene', hilliness: 40, altitudeFt: 500 },
    WA: { course: 'Sun Willows Golf Course', city: 'Pasco', hilliness: 22, altitudeFt: 400 },
    ID: { course: 'Eagle Island State Park', city: 'Eagle', hilliness: 30, altitudeFt: 2550 },
    CO: { course: 'Norris Penrose Event Center', city: 'Colorado Springs', hilliness: 50, altitudeFt: 6000 },
    AZ: { course: 'Cave Creek Golf Course', city: 'Phoenix', hilliness: 24, altitudeFt: 1300 },
    UT: { course: 'Sugar House Park', city: 'Salt Lake City', hilliness: 44, altitudeFt: 4300 },
    IL: { course: 'Detweiler Park', city: 'Peoria', hilliness: 38, altitudeFt: 650 },
    IN: { course: 'LaVern Gibson Championship Course', city: 'Terre Haute', hilliness: 18, altitudeFt: 500 },
    OH: { course: 'Fortress Obetz', city: 'Obetz', hilliness: 14, altitudeFt: 720 },
    MI: { course: 'Michigan International Speedway', city: 'Brooklyn', hilliness: 16, altitudeFt: 950 },
    WI: { course: 'Ridges Golf Course', city: 'Wisconsin Rapids', hilliness: 46, altitudeFt: 1050 },
    MN: { course: 'St. Olaf College', city: 'Northfield', hilliness: 50, altitudeFt: 950 },
    IA: { course: 'Kate Mitchell Park', city: 'Fort Dodge', hilliness: 40, altitudeFt: 1050 },
    MO: { course: 'Gans Creek Cross Country Course', city: 'Columbia', hilliness: 45, altitudeFt: 740 },
    KS: { course: 'Rim Rock Farm', city: 'Lawrence', hilliness: 62, altitudeFt: 900 },
    NE: { course: 'Kearney Country Club', city: 'Kearney', hilliness: 30, altitudeFt: 2150 },
    NY: { course: 'Vernon-Verona-Sherrill', city: 'Verona', hilliness: 40, altitudeFt: 500 },
    PA: { course: 'Parkview Course', city: 'Hershey', hilliness: 56, altitudeFt: 400 },
    NJ: { course: 'Holmdel Park', city: 'Holmdel', hilliness: 72, altitudeFt: 200 },
    MA: { course: 'Gardner Municipal Golf Course', city: 'Gardner', hilliness: 58, altitudeFt: 1050 },
    VA: { course: 'Great Meadow', city: 'The Plains', hilliness: 48, altitudeFt: 500 },
    NC: { course: 'Ivey Redmon Sports Complex', city: 'Kernersville', hilliness: 42, altitudeFt: 900 },
    GA: { course: 'Carrollton High School', city: 'Carrollton', hilliness: 46, altitudeFt: 1100 },
    FL: { course: 'Apalachee Regional Park', city: 'Tallahassee', hilliness: 34, altitudeFt: 150 },
    TN: { course: 'Percy Warner Park', city: 'Nashville', hilliness: 60, altitudeFt: 650 },
    KY: { course: 'Kentucky Horse Park', city: 'Lexington', hilliness: 38, altitudeFt: 950 },
    AL: { course: 'Oakville Indian Mounds Park', city: 'Moulton', hilliness: 34, altitudeFt: 650 },
    OK: { course: 'Edmond Santa Fe', city: 'Edmond', hilliness: 30, altitudeFt: 1150 },
    MD: { course: 'Hereford High School', city: 'Parkton', hilliness: 66, altitudeFt: 750 },
    CT: { course: 'Wickham Park', city: 'Manchester', hilliness: 52, altitudeFt: 250 },
    NM: { course: 'Rio Rancho High School', city: 'Rio Rancho', hilliness: 28, altitudeFt: 5300 },
    NV: { course: 'Rancho San Rafael Park', city: 'Reno', hilliness: 40, altitudeFt: 4600 },
    MT: { course: 'Missoula Linda Vista', city: 'Missoula', hilliness: 48, altitudeFt: 3200 },
    WY: { course: 'Cheyenne Airport Golf Course', city: 'Cheyenne', hilliness: 26, altitudeFt: 6100 }
  };

  // A typical prep course elevation (feet) by state.
  HS.STATE_ELEVATION = {
    CO: 5600, WY: 6000, UT: 4500, NM: 5000, NV: 3500, MT: 3300, ID: 2600, AZ: 1500,
    SD: 1600, ND: 1500, NE: 1500, KS: 1200, OK: 1100, TX: 700, WV: 1100, OR: 400, WA: 400
  };
  HS.elevationFor = (st) => HS.STATE_ELEVATION[st] ?? 650;

  // Generic invitational names, filled with the host town.
  HS.INVITE_PATTERNS = ['{town} Invitational', '{town} Twilight Invitational', '{town} Classic', '{town} Early Bird', '{town} Harvest Classic', '{state} Preview', '{town} Stampede', '{town} Fall Festival'];
  HS.LEAGUE_WORDS = ['Valley', 'Metro', 'River', 'Lakes', 'Capital', 'Mountain', 'Central', 'Coast', 'Prairie', 'Heartland', 'Big Eight', 'Tri-County', 'Mid-State', 'Frontier'];
  HS.SCHOOL_SUFFIXES = ['High School', 'High School', 'High School', 'High School', 'Central', 'North', 'South', 'West', 'East', 'Senior High'];
  HS.COLORS = [['#7a1f2b', '#f2c14e'], ['#0b3d91', '#ffffff'], ['#1f6f3f', '#f5f5f5'], ['#4b2e83', '#e8d3a2'], ['#c8102e', '#111111'],
    ['#003865', '#ffb81c'], ['#f47a20', '#1a1a1a'], ['#00843d', '#ffd100'], ['#5b2c6f', '#c0c0c0'], ['#9e1b32', '#ffffff'],
    ['#13294b', '#e84a27'], ['#2a6ebb', '#f0ab00'], ['#000000', '#c99700'], ['#006747', '#cfc493'], ['#8a1538', '#a7a8aa']];

  // Fame from prep results, by meet kind (multiplies the place-based base).
  HS.FAME_WEIGHT = { local: 0.35, invite: 0.7, big: 1.2, league: 0.6, regional: 0.8, state: 1.6, nxr: 1.5, nxn: 2.6 };

  D.HIGH_SCHOOL = HS;
})();
