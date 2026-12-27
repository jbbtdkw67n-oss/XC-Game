/*
 * Real school colors for every program SCHOOL_META does not cover by hand.
 *
 * Before this table, the ~620 programs outside SCHOOL_META wore a color pair
 * picked from a 24-entry palette by a hash of the name, so most of Division I
 * and nearly all of DII/DIII raced in another school's colors (Washburn in
 * maroon and gold, Emporia State in navy and orange). Each entry is
 * [primary, secondary]: the dominant kit color, then the trim. Mascots still
 * come from schools-meta.js; only the colors live here.
 *
 * D.schoolMeta reads this table, so new worlds pick the colors up directly;
 * saves made before it are updated on load by D.migrateSchoolColors for every
 * school whose colors were never customized (see GameState.fromJSON).
 */
(function () {
  const D = window.XCD.data;

  D.SCHOOL_COLORS = {
    // ---------------- Division I ----------------
    // America East
    'Albany': ['#46166b', '#eeb211'], 'Binghamton': ['#005a43', '#ffffff'], 'Bryant': ['#000000', '#b5a36a'],
    'Maine': ['#003263', '#b0d7ff'], 'New Hampshire': ['#041e42', '#ffffff'], 'NJIT': ['#d22630', '#071d49'],
    'UMass Lowell': ['#0067b1', '#c8102e'], 'UMBC': ['#000000', '#fdb515'], 'Vermont': ['#154734', '#ffd100'],
    // American
    'Charlotte': ['#005035', '#a49665'], 'East Carolina': ['#592a8a', '#fdc82f'], 'Florida Atlantic': ['#003366', '#cc0000'],
    'Memphis': ['#003087', '#898d8d'], 'North Texas': ['#00853e', '#ffffff'], 'Rice': ['#00205b', '#7c7e7f'],
    'South Florida': ['#006747', '#cfc493'], 'Temple': ['#9d2235', '#ffffff'], 'Tulane': ['#006747', '#418fde'],
    'UAB': ['#1e6b52', '#f4c300'], 'UTSA': ['#0c2340', '#f15a22'],
    // ASUN
    'Austin Peay': ['#c8102e', '#ffffff'], 'Bellarmine': ['#a6192e', '#a2aaad'], 'Central Arkansas': ['#4f2d7f', '#818a8f'],
    'Eastern Kentucky': ['#861f41', '#ffffff'], 'Florida Gulf Coast': ['#00285e', '#00843d'], 'Jacksonville': ['#00563f', '#ffffff'],
    'Lipscomb': ['#331e54', '#f4aa00'], 'North Alabama': ['#46166b', '#db9f11'], 'North Florida': ['#00246b', '#a2aaad'],
    'Queens University': ['#002855', '#b9975b'], 'Stetson': ['#0a5640', '#ffffff'], 'West Georgia': ['#cc0000', '#0b2240'],
    // Atlantic 10
    'Davidson': ['#ac1a2f', '#000000'], 'Dayton': ['#c8102e', '#004b8d'], 'Duquesne': ['#ba0c2f', '#041e42'],
    'Fordham': ['#860038', '#ffffff'], 'George Mason': ['#006633', '#ffcc33'], 'George Washington': ['#033c5a', '#aa9868'],
    'La Salle': ['#003a70', '#d4a12a'], 'Loyola Chicago': ['#7d2935', '#f1b434'], 'Rhode Island': ['#75b2dd', '#002147'],
    'Richmond': ['#990000', '#000066'], "Saint Joseph's": ['#9e1b32', '#a2aaad'], 'Saint Louis': ['#003da5', '#ffffff'],
    'St. Bonaventure': ['#54261a', '#ffffff'], 'UMass': ['#881c1c', '#ffffff'], 'VCU': ['#000000', '#f8b00e'],
    // Big East
    'Creighton': ['#005ca9', '#ffffff'], 'DePaul': ['#005eb8', '#e4002b'], 'Marquette': ['#003366', '#ffcc00'],
    'Seton Hall': ['#004488', '#ffffff'], "St. John's": ['#ba0c2f', '#ffffff'], 'UConn': ['#000e2f', '#ffffff'],
    'Xavier': ['#0c2340', '#9ea2a2'],
    // Big Sky
    'Eastern Washington': ['#a10022', '#ffffff'], 'Idaho': ['#f1b300', '#000000'], 'Idaho State': ['#f47920', '#000000'],
    'Montana': ['#70263d', '#999999'], 'Northern Colorado': ['#013c65', '#f6b000'], 'Portland State': ['#154734', '#ffffff'],
    'Sacramento State': ['#043927', '#c4b581'],
    // Big South
    'Charleston Southern': ['#002855', '#a89968'], 'Gardner-Webb': ['#bf2c37', '#000000'], 'High Point': ['#330072', '#ffffff'],
    'Longwood': ['#002f6c', '#a2aaad'], 'Presbyterian': ['#0060a9', '#9d2235'], 'Radford': ['#c2011b', '#ffffff'],
    'UNC Asheville': ['#003da5', '#ffffff'], 'USC Upstate': ['#006241', '#000000'], 'Winthrop': ['#872434', '#ffcc00'],
    // Big West
    'Cal Poly': ['#154734', '#bd8b13'], 'Cal State Bakersfield': ['#003594', '#ffc72c'], 'Cal State Fullerton': ['#00274c', '#ff7900'],
    'Cal State Northridge': ['#d22030', '#000000'], 'Hawaii': ['#024731', '#ffffff'], 'Long Beach State': ['#000000', '#ffc72a'],
    'UC Davis': ['#022851', '#ffbf00'], 'UC Irvine': ['#0064a4', '#ffd200'], 'UC Riverside': ['#2d6cc0', '#f1ab00'],
    'UC San Diego': ['#182b49', '#c69214'], 'UC Santa Barbara': ['#003660', '#febc11'],
    // CAA
    'Campbell': ['#ff7f00', '#000000'], 'Charleston': ['#800000', '#ffffff'], 'Delaware': ['#00539f', '#ffd200'],
    'Drexel': ['#07294d', '#ffc600'], 'Elon': ['#73000a', '#b59a57'], 'Hampton': ['#00539b', '#ffffff'],
    'Hofstra': ['#00338d', '#ffc72c'], 'Monmouth': ['#002d72', '#ffffff'], 'North Carolina A&T': ['#004684', '#fdb927'],
    'Northeastern': ['#c8102e', '#000000'], 'Stony Brook': ['#990000', '#16243e'], 'Towson': ['#ffbb00', '#000000'],
    'UNC Wilmington': ['#006666', '#ffd400'], 'William & Mary': ['#115740', '#b9975b'],
    // Conference USA
    'FIU': ['#081e3f', '#b6862c'], 'Jacksonville State': ['#cc0000', '#ffffff'], 'Kennesaw State': ['#fdbb30', '#000000'],
    'Liberty': ['#002d62', '#c41230'], 'Louisiana Tech': ['#002f8b', '#e31b23'], 'Middle Tennessee': ['#0066cc', '#ffffff'],
    'New Mexico State': ['#8c0b42', '#ffffff'], 'Sam Houston': ['#f47321', '#ffffff'], 'UTEP': ['#ff8200', '#041e42'],
    'Western Kentucky': ['#c60c30', '#ffffff'],
    // Horizon
    'Cleveland State': ['#006a4d', '#ffffff'], 'Green Bay': ['#006f3b', '#ffffff'], 'IU Indianapolis': ['#990000', '#ffd100'],
    'Milwaukee': ['#000000', '#ffbd00'], 'Northern Kentucky': ['#000000', '#ffc72c'], 'Oakland': ['#000000', '#b59a57'],
    'Purdue Fort Wayne': ['#000000', '#cfb991'], 'Robert Morris': ['#14234b', '#a6192e'], 'Wright State': ['#046a38', '#cba052'],
    'Youngstown State': ['#c8102e', '#ffffff'],
    // MAAC
    'Canisius': ['#003da5', '#ffc72c'], 'Fairfield': ['#c8102e', '#ffffff'], 'Manhattan': ['#00703c', '#ffffff'],
    'Marist': ['#c8102e', '#ffffff'], "Mount St. Mary's": ['#002856', '#ffffff'], 'Niagara': ['#582c83', '#ffffff'],
    'Quinnipiac': ['#0a2240', '#ffb81c'], 'Rider': ['#9e1b32', '#ffffff'], 'Sacred Heart': ['#ce1141', '#a2aaad'],
    'Siena': ['#006b54', '#ffc72c'],
    // MAC
    'Akron': ['#041e42', '#a89968'], 'Ball State': ['#ba0c2f', '#ffffff'], 'Bowling Green': ['#fe5000', '#4f2c1d'],
    'Buffalo': ['#005bbb', '#ffffff'], 'Central Michigan': ['#6a0032', '#ffc82e'], 'Eastern Michigan': ['#006633', '#ffffff'],
    'Kent State': ['#002664', '#eaab00'], 'Miami (Ohio)': ['#c3142d', '#ffffff'], 'Northern Illinois': ['#ba0c2f', '#000000'],
    'Ohio University': ['#00694e', '#ffffff'], 'Toledo': ['#15397f', '#ffda00'], 'Western Michigan': ['#6c4023', '#b5a167'],
    // MEAC
    'Coppin State': ['#2b3990', '#ffc72c'], 'Delaware State': ['#c8102e', '#00b5e2'], 'Howard': ['#003a63', '#e51937'],
    'Maryland Eastern Shore': ['#862633', '#a2aaad'], 'Morgan State': ['#003da5', '#f47920'], 'NC Central': ['#862633', '#a2aaad'],
    'Norfolk State': ['#007a53', '#f2a900'], 'South Carolina State': ['#841f27', '#0033a0'],
    // Missouri Valley
    'Belmont': ['#002d5f', '#c8102e'], 'Bradley': ['#a50000', '#ffffff'], 'Drake': ['#004477', '#ffffff'],
    'Evansville': ['#4f2d7f', '#f47920'], 'Illinois State': ['#ce1126', '#ffffff'], 'Indiana State': ['#00669a', '#ffffff'],
    'Missouri State': ['#5e0009', '#ffffff'], 'Murray State': ['#002144', '#ecac00'], 'Northern Iowa': ['#4b116f', '#ffcc00'],
    'Southern Illinois': ['#720000', '#ffffff'], 'UIC': ['#d50032', '#001e62'], 'Valparaiso': ['#613318', '#ffcc00'],
    // Mountain West
    'Fresno State': ['#db0032', '#002e6d'], 'Nevada': ['#003366', '#807f84'], 'San Diego State': ['#a6192e', '#000000'],
    'San Jose State': ['#0055a2', '#e5a823'], 'UNLV': ['#cf0a2c', '#666666'], 'Utah State': ['#0f2439', '#ffffff'],
    // NEC
    'Central Connecticut': ['#1b49a2', '#ffffff'], 'Chicago State': ['#006747', '#ffffff'], 'Fairleigh Dickinson': ['#003da5', '#c8102e'],
    'LIU': ['#005aa7', '#ffc72c'], 'Merrimack': ['#003768', '#f2a900'], 'Saint Francis': ['#c8102e', '#ffffff'],
    'Stonehill': ['#2f2161', '#ffffff'], 'Wagner': ['#006747', '#ffffff'],
    // OVC
    'Eastern Illinois': ['#004b83', '#a2aaad'], 'Lindenwood': ['#000000', '#b5a36a'], 'Little Rock': ['#6f263d', '#a2aaad'],
    'Morehead State': ['#005eb8', '#ffc72c'], 'SIU Edwardsville': ['#e00122', '#000000'], 'Southeast Missouri State': ['#c8102e', '#000000'],
    'Tennessee State': ['#00539f', '#ffffff'], 'Tennessee Tech': ['#4f2984', '#ffdd00'], 'UT Martin': ['#0e1c36', '#ff6600'],
    // Patriot League
    'American University': ['#c8102e', '#00205b'], 'Boston University': ['#cc0000', '#ffffff'], 'Holy Cross': ['#602d89', '#ffffff'],
    'Lafayette': ['#910029', '#ffffff'], 'Loyola Maryland': ['#006747', '#a2aaad'],
    // Southern
    'Chattanooga': ['#00386b', '#e0aa0f'], 'East Tennessee State': ['#041e42', '#ffc72c'], 'Mercer': ['#f76800', '#000000'],
    'Samford': ['#002855', '#c8102e'], 'The Citadel': ['#3975b7', '#ffffff'], 'VMI': ['#ae122a', '#ffd200'],
    'Western Carolina': ['#592c88', '#c1a875'], 'Wofford': ['#000000', '#886e4c'],
    // Southland
    'East Texas A&M': ['#00386c', '#ffc333'], 'Houston Christian': ['#00539f', '#f58025'], 'Incarnate Word': ['#cb333b', '#000000'],
    'Lamar': ['#e31b23', '#ffffff'], 'McNeese': ['#0055a5', '#ffd200'], 'New Orleans': ['#003da5', '#a2aaad'],
    'Nicholls': ['#c41230', '#a2aaad'], 'Northwestern State': ['#492f92', '#f47920'], 'Southeastern Louisiana': ['#006341', '#eaaa00'],
    'Stephen F. Austin': ['#3c1053', '#ffffff'], 'Texas A&M-Corpus Christi': ['#0067c5', '#007f3e'],
    // Summit League
    'Denver': ['#8b2332', '#8b6f4e'], 'Kansas City': ['#004b87', '#ffc72c'], 'North Dakota': ['#009a44', '#ffffff'],
    'North Dakota State': ['#0a5640', '#ffc72a'], 'Omaha': ['#d71920', '#000000'], 'Oral Roberts': ['#002855', '#c5b358'],
    'South Dakota': ['#ad0000', '#ffffff'], 'South Dakota State': ['#0033a0', '#ffd100'], 'St. Thomas': ['#510c76', '#a2aaad'],
    // Sun Belt
    'Appalachian State': ['#000000', '#ffcc00'], 'Arkansas State': ['#cc092f', '#000000'], 'Coastal Carolina': ['#006f71', '#a27752'],
    'Georgia Southern': ['#011e41', '#ffffff'], 'Georgia State': ['#0039a6', '#cc0000'], 'James Madison': ['#450084', '#cbb677'],
    'Louisiana': ['#ce181e', '#ffffff'], 'Louisiana Monroe': ['#800029', '#bd955a'], 'Marshall': ['#00b140', '#ffffff'],
    'Old Dominion': ['#003057', '#7c878e'], 'South Alabama': ['#00205b', '#bf0d3e'], 'Southern Miss': ['#000000', '#ffab00'],
    'Texas State': ['#501214', '#8d734a'], 'Troy': ['#8a2432', '#b2b4b2'],
    // SWAC
    'Alabama A&M': ['#660000', '#ffffff'], 'Alabama State': ['#000000', '#c99700'], 'Alcorn State': ['#46166b', '#ffc72c'],
    'Arkansas-Pine Bluff': ['#000000', '#ffc72c'], 'Bethune-Cookman': ['#6f263d', '#ffb81c'], 'Florida A&M': ['#f47920', '#00704a'],
    'Grambling State': ['#000000', '#ffc72c'], 'Jackson State': ['#002147', '#ffffff'], 'Mississippi Valley State': ['#00703c', '#c8102e'],
    'Prairie View A&M': ['#4f2d7f', '#ffc72c'], 'Southern University': ['#0033a0', '#ffc72c'], 'Texas Southern': ['#6d2c41', '#a2aaad'],
    // WAC
    'Abilene Christian': ['#4f2d7f', '#ffffff'], 'California Baptist': ['#002554', '#a37400'], 'Seattle University': ['#aa0000', '#ffffff'],
    'Southern Utah': ['#cc0000', '#ffffff'], 'Tarleton State': ['#4f2d7f', '#ffffff'], 'UT Rio Grande Valley': ['#f05023', '#646469'],
    'Utah Tech': ['#ba1c21', '#003058'], 'Utah Valley': ['#275d38', '#ffffff'],
    // West Coast
    'Loyola Marymount': ['#ab0c2f', '#00335f'], 'Pacific': ['#f47920', '#000000'], 'Pepperdine': ['#00205c', '#ee7624'],
    "Saint Mary's": ['#d80024', '#06315b'], 'San Diego': ['#003b70', '#84bce8'], 'San Francisco': ['#00543c', '#fdbb30'],
    'Santa Clara': ['#862633', '#ffffff'],

    // ---------------- Division II ----------------
    // CCAA
    'Cal Poly Pomona': ['#1e4d2b', '#ffb500'], 'Cal State Dominguez Hills': ['#8c1d40', '#ffc72c'], 'Cal State East Bay': ['#c8102e', '#000000'],
    'Cal State LA': ['#000000', '#ffc72c'], 'Cal State Monterey Bay': ['#002f5f', '#c4a000'], 'Cal State San Bernardino': ['#0065bd', '#000000'],
    'Cal State San Marcos': ['#002f6c', '#a2aaad'], 'San Francisco State': ['#463077', '#c99700'], 'Sonoma State': ['#004c97', '#ffffff'],
    'Stanislaus State': ['#c8102e', '#ffc72c'],
    // CIAA
    'Bowie State': ['#000000', '#ffc72c'], 'Claflin': ['#f58025', '#7a1f2b'], 'Elizabeth City State': ['#0033a0', '#ffffff'],
    'Fayetteville State': ['#003da5', '#ffffff'], 'Johnson C. Smith': ['#002855', '#ffc72c'], 'Lincoln (PA)': ['#f47920', '#002855'],
    'Livingstone': ['#003da5', '#000000'], 'Shaw': ['#862633', '#ffffff'], 'Virginia State': ['#f47920', '#003da5'],
    'Virginia Union': ['#7a1f2b', '#8d9093'], 'Winston-Salem State': ['#c8102e', '#ffffff'],
    // Conference Carolinas
    'Barton': ['#003da5', '#ffffff'], 'Belmont Abbey': ['#c8102e', '#ffffff'], 'Chowan': ['#002855', '#ffffff'],
    'Converse': ['#002855', '#ffc72c'], 'Emmanuel (GA)': ['#c8102e', '#003da5'], 'Erskine': ['#862633', '#ffc72c'],
    'Francis Marion': ['#c8102e', '#002855'], 'King': ['#002855', '#c8102e'], 'Lees-McRae': ['#003da5', '#ffffff'],
    'Mount Olive': ['#006747', '#ffffff'], 'North Greenville': ['#c8102e', '#000000'], 'Southern Wesleyan': ['#ffc72c', '#000000'],
    // GAC
    'Arkansas Tech': ['#006747', '#ffc72c'], 'Arkansas-Monticello': ['#006747', '#ffffff'], 'East Central': ['#f47920', '#000000'],
    'Harding': ['#000000', '#ffc72c'], 'Henderson State': ['#c8102e', '#a2aaad'], 'Oklahoma Baptist': ['#006747', '#ffc72c'],
    'Ouachita Baptist': ['#4f2d7f', '#ffc72c'], 'Southeastern Oklahoma State': ['#003da5', '#ffc72c'], 'Southern Arkansas': ['#002d72', '#ffc72c'],
    'Southern Nazarene': ['#9d2235', '#ffffff'], 'Southwestern Oklahoma State': ['#002d72', '#ffffff'],
    // GLIAC
    'Davenport': ['#000000', '#c8102e'], 'Ferris State': ['#cd1041', '#f7b700'], 'Lake Superior State': ['#003f7d', '#ffc72c'],
    'Michigan Tech': ['#000000', '#ffcd00'], 'Northern Michigan': ['#014421', '#ffc425'], 'Northwood': ['#003da5', '#ffffff'],
    'Purdue Northwest': ['#000000', '#cfb991'], 'Roosevelt': ['#006747', '#ffffff'], 'Saginaw Valley State': ['#cc0033', '#002f6c'],
    'Wayne State (MI)': ['#0c5449', '#ffcc33'],
    // Great Midwest
    'Ashland': ['#4d2c80', '#f1b434'], 'Cedarville': ['#002d72', '#ffc72c'], 'Findlay': ['#f47920', '#000000'],
    'Hillsdale': ['#003da5', '#ffffff'], 'Kentucky Wesleyan': ['#4f2d7f', '#ffffff'], 'Lake Erie': ['#006747', '#ffffff'],
    'Malone': ['#c8102e', '#002855'], 'Ohio Dominican': ['#000000', '#ffc72c'], 'Thomas More': ['#003da5', '#ffffff'],
    'Tiffin': ['#006747', '#ffc72c'], 'Trevecca Nazarene': ['#4f2d7f', '#ffffff'], 'Walsh': ['#4f2d7f', '#ffc72c'],
    // Great Northwest
    'Alaska Anchorage': ['#00583d', '#ffc425'], 'Alaska Fairbanks': ['#003366', '#ffcc00'], 'Central Washington': ['#a10022', '#000000'],
    'MSU Billings': ['#003da5', '#ffc72c'], 'Northwest Nazarene': ['#c8102e', '#000000'], "Saint Martin's": ['#c8102e', '#ffffff'],
    'Seattle Pacific': ['#6e1a33', '#ffffff'], 'Western Oregon': ['#c8102e', '#000000'], 'Western Washington': ['#003f87', '#ffffff'],
    // Lone Star
    'Angelo State': ['#003da5', '#ffc72c'], 'Cameron': ['#000000', '#ffc72c'], 'Dallas Baptist': ['#003da5', '#c8102e'],
    'Eastern New Mexico': ['#00573f', '#a2aaad'], 'Lubbock Christian': ['#003da5', '#c8102e'], "St. Edward's": ['#002f6c', '#ffc72c'],
    "St. Mary's (TX)": ['#002f6c', '#ffc72c'], 'Texas A&M-Kingsville': ['#003da5', '#ffc72c'], 'UT Permian Basin': ['#f47920', '#000000'],
    'UT Tyler': ['#003da5', '#f47920'], 'West Texas A&M': ['#6f263d', '#ffffff'], 'Western New Mexico': ['#4f2d7f', '#ffc72c'],
    // MIAA
    'Central Missouri': ['#c8102e', '#000000'], 'Central Oklahoma': ['#003da5', '#b5a36a'], 'Emporia State': ['#000000', '#ffc72c'],
    'Fort Hays State': ['#000000', '#ffc72c'], 'Missouri Southern': ['#006747', '#ffc72c'], 'Missouri Western': ['#000000', '#ffc72c'],
    'Nebraska Kearney': ['#003da5', '#ffc72c'], 'Newman': ['#002855', '#ffffff'], 'Northeastern State': ['#006747', '#ffffff'],
    'Northwest Missouri State': ['#006747', '#ffffff'], 'Pittsburg State': ['#9d2235', '#ffc72c'], 'Rogers State': ['#c8102e', '#000000'],
    'Washburn': ['#003da5', '#ffffff'],
    // NE10
    'Adelphi': ['#4e2a1e', '#ffc72c'], 'American International': ['#ffc72c', '#000000'], 'Assumption': ['#003da5', '#ffffff'],
    'Bentley': ['#002855', '#b9975b'], 'Franklin Pierce': ['#c8102e', '#000000'], 'Le Moyne': ['#006747', '#ffc72c'],
    'New Haven': ['#002855', '#ffc72c'], 'Pace': ['#002855', '#ffc72c'], 'Saint Anselm': ['#003da5', '#ffffff'],
    "Saint Michael's": ['#4f2d7f', '#ffc72c'], 'Southern Connecticut': ['#003da5', '#ffffff'], 'Southern New Hampshire': ['#002855', '#ffc72c'],
    // NSIC
    'Augustana (SD)': ['#002855', '#ffc72c'], 'Bemidji State': ['#006747', '#ffffff'], 'Concordia St. Paul': ['#002855', '#ffc72c'],
    'Minnesota Duluth': ['#7a0019', '#ffcc33'], 'Minnesota State': ['#4f2d7f', '#ffc72c'], 'Minot State': ['#c8102e', '#006747'],
    'MSU Moorhead': ['#c8102e', '#ffffff'], 'Northern State': ['#7a1f2b', '#ffc72c'], 'Sioux Falls': ['#4f2d7f', '#ffc72c'],
    'Southwest Minnesota State': ['#862633', '#ffc72c'], 'St. Cloud State': ['#c8102e', '#000000'], 'U-Mary': ['#002855', '#ffc72c'],
    'Wayne State (NE)': ['#000000', '#ffc72c'], 'Winona State': ['#4f2d7f', '#ffffff'],
    // PacWest
    'Academy of Art': ['#c8102e', '#000000'], 'Azusa Pacific': ['#000000', '#8c1d18'], 'Biola': ['#c8102e', '#ffffff'],
    'Chaminade': ['#003da5', '#ffffff'], 'Concordia Irvine': ['#002855', '#ffc72c'], 'Dominican (CA)': ['#000000', '#ffffff'],
    'Fresno Pacific': ['#003da5', '#ffffff'], 'Hawaii Hilo': ['#c8102e', '#000000'], 'Hawaii Pacific': ['#006747', '#ffffff'],
    'Point Loma Nazarene': ['#006747', '#ffc72c'],
    // PBC
    'Clayton State': ['#003da5', '#f47920'], 'Columbus State': ['#c8102e', '#002855'], 'Flagler': ['#c8102e', '#ffffff'],
    'Georgia College': ['#002855', '#006747'], 'Georgia Southwestern': ['#003da5', '#ffc72c'], 'Lander': ['#003da5', '#ffc72c'],
    'UNC Pembroke': ['#000000', '#ffc72c'], 'USC Aiken': ['#002855', '#ffc72c'], 'USC Beaufort': ['#003da5', '#ffc72c'],
    'Young Harris': ['#4f2d7f', '#ffffff'],
    // PSAC
    'Bloomsburg': ['#862633', '#ffc72c'], 'East Stroudsburg': ['#c8102e', '#000000'], 'Gannon': ['#862633', '#ffc72c'],
    'IUP': ['#9d2235', '#a2aaad'], 'Kutztown': ['#862633', '#ffc72c'], 'Lock Haven': ['#9d2235', '#ffffff'],
    'Mercyhurst': ['#006747', '#002855'], 'Millersville': ['#000000', '#ffc72c'], 'PennWest California': ['#c8102e', '#000000'],
    'Seton Hill': ['#9d2235', '#ffc72c'], 'Shepherd': ['#003da5', '#ffc72c'], 'Shippensburg': ['#c8102e', '#002855'],
    'Slippery Rock': ['#006747', '#ffffff'], 'West Chester': ['#4f2d7f', '#ffc72c'],
    // RMAC
    'Black Hills State': ['#006747', '#ffc72c'], 'Chadron State': ['#c8102e', '#ffffff'], 'Colorado Christian': ['#002855', '#ffc72c'],
    'CSU Pueblo': ['#c8102e', '#002855'], 'Fort Lewis': ['#003da5', '#ffc72c'], 'MSU Denver': ['#002855', '#c8102e'],
    'New Mexico Highlands': ['#4f2d7f', '#ffffff'], 'South Dakota Mines': ['#003da5', '#ffc72c'], 'UC Colorado Springs': ['#000000', '#cfb87c'],
    // SAC
    'Anderson (SC)': ['#000000', '#ffc72c'], 'Carson-Newman': ['#f47920', '#002855'], 'Catawba': ['#003da5', '#ffffff'],
    'Coker': ['#002855', '#ffc72c'], 'Emory & Henry': ['#002855', '#ffc72c'], 'Lenoir-Rhyne': ['#c8102e', '#000000'],
    'Limestone': ['#003da5', '#ffc72c'], 'Lincoln Memorial': ['#002855', '#a2aaad'], 'Mars Hill': ['#002855', '#ffc72c'],
    'Newberry': ['#c8102e', '#a2aaad'], 'Tusculum': ['#f47920', '#000000'], 'UVA Wise': ['#c8102e', '#a2aaad'],
    'Wingate': ['#002855', '#ffc72c'],
    // SIAC
    'Albany State': ['#003da5', '#ffc72c'], 'Benedict': ['#4f2d7f', '#ffc72c'], 'Clark Atlanta': ['#c8102e', '#000000'],
    'Fort Valley State': ['#003da5', '#ffc72c'], 'Kentucky State': ['#006747', '#ffc72c'], 'Lane': ['#9d2235', '#003da5'],
    'Miles': ['#4f2d7f', '#ffc72c'], 'Morehouse': ['#862633', '#ffffff'], 'Savannah State': ['#003da5', '#f47920'],
    'Tuskegee': ['#9d2235', '#ffc72c'],
    // Sunshine State
    'Eckerd': ['#00838f', '#000000'], 'Embry-Riddle': ['#002855', '#ffc72c'], 'Florida Southern': ['#c8102e', '#ffffff'],
    'Florida Tech': ['#9d2235', '#a2aaad'], 'Lynn': ['#003da5', '#ffffff'], 'Nova Southeastern': ['#002855', '#a2aaad'],
    'Palm Beach Atlantic': ['#002855', '#ffc72c'], 'Rollins': ['#003da5', '#ffc72c'], 'Saint Leo': ['#006747', '#ffc72c'],
    'Tampa': ['#c8102e', '#000000'],

    // ---------------- Division III ----------------
    // American Rivers
    'Buena Vista': ['#002855', '#ffc72c'], 'Central (IA)': ['#c8102e', '#ffffff'], 'Coe': ['#9d2235', '#ffc72c'],
    'Dubuque': ['#003da5', '#ffffff'], 'Loras': ['#4f2d7f', '#ffc72c'], 'Luther': ['#003da5', '#ffffff'],
    'Nebraska Wesleyan': ['#ffc72c', '#000000'], 'Simpson': ['#c8102e', '#ffc72c'],
    // C2C
    'Christopher Newport': ['#002855', '#a2aaad'], 'Mary Washington': ['#002855', '#a2aaad'], 'Pfeiffer': ['#000000', '#ffc72c'],
    'Salisbury': ['#862633', '#ffc72c'], 'Southern Virginia': ['#002855', '#c8102e'], 'York (PA)': ['#006747', '#ffffff'],
    // CCIW
    'Augustana (IL)': ['#002855', '#ffc72c'], 'Carthage': ['#9d2235', '#000000'], 'Elmhurst': ['#002855', '#ffc72c'],
    'Illinois Wesleyan': ['#006747', '#ffffff'], 'Millikin': ['#002855', '#ffffff'], 'North Park': ['#003da5', '#ffc72c'],
    'Wheaton (IL)': ['#f47920', '#002855'],
    // Centennial
    'Dickinson': ['#c8102e', '#ffffff'], 'Franklin & Marshall': ['#002855', '#ffffff'], 'Gettysburg': ['#f47920', '#002855'],
    'Haverford': ['#9d2235', '#000000'], 'Johns Hopkins': ['#002d72', '#000000'], 'McDaniel': ['#006747', '#ffc72c'],
    'Muhlenberg': ['#9d2235', '#a2aaad'], 'Swarthmore': ['#7a1f2b', '#a2aaad'], 'Ursinus': ['#c8102e', '#000000'],
    'Washington (MD)': ['#862633', '#000000'],
    // Empire 8
    'Alfred': ['#4f2d7f', '#ffc72c'], 'Elmira': ['#4f2d7f', '#ffc72c'], 'Hartwick': ['#003da5', '#ffffff'],
    'Houghton': ['#4f2d7f', '#ffc72c'], 'Nazareth': ['#4f2d7f', '#ffc72c'], 'Sage': ['#006747', '#ffffff'],
    'St. John Fisher': ['#c8102e', '#ffc72c'], 'Utica': ['#f47920', '#002855'],
    // Landmark
    'Catholic': ['#c8102e', '#000000'], 'Drew': ['#006747', '#ffffff'], 'Elizabethtown': ['#002855', '#a2aaad'],
    'Goucher': ['#002855', '#ffc72c'], 'Juniata': ['#002855', '#ffc72c'], 'Moravian': ['#002855', '#a2aaad'],
    'Scranton': ['#4f2d7f', '#ffffff'], 'Susquehanna': ['#f47920', '#862633'],
    // Liberty League
    'Bard': ['#c8102e', '#ffffff'], 'Clarkson': ['#006747', '#ffc72c'], 'Hobart & William Smith': ['#4f2d7f', '#f47920'],
    'Ithaca': ['#003da5', '#ffc72c'], 'RIT': ['#f76902', '#000000'], 'RPI': ['#d6001c', '#ffffff'],
    'Skidmore': ['#006747', '#ffc72c'], 'St. Lawrence': ['#9d2235', '#4e3629'], 'Union': ['#7a1f2b', '#a2aaad'],
    'Vassar': ['#6f263d', '#a2aaad'],
    // Little East
    'Castleton': ['#006747', '#ffffff'], 'Eastern Connecticut': ['#002855', '#ffffff'], 'Keene State': ['#c8102e', '#ffffff'],
    'Plymouth State': ['#006747', '#ffffff'], 'Rhode Island College': ['#ffc72c', '#000000'], 'Southern Maine': ['#003da5', '#ffc72c'],
    'UMass Boston': ['#005a8b', '#ffffff'], 'UMass Dartmouth': ['#002855', '#ffc72c'], 'Western Connecticut': ['#003da5', '#ffffff'],
    // MIAA (DIII)
    'Adrian': ['#ffc72c', '#000000'], 'Albion': ['#4f2d7f', '#ffc72c'], 'Alma': ['#862633', '#e8e3d3'],
    'Calvin': ['#862633', '#ffc72c'], 'Hope': ['#f47920', '#002855'], 'Kalamazoo': ['#f47920', '#000000'],
    'Olivet': ['#9d2235', '#ffffff'], "Saint Mary's (IN)": ['#002855', '#ffffff'], 'Trine': ['#003da5', '#ffffff'],
    // MIAC
    'Augsburg': ['#862633', '#a2aaad'], 'Bethel (MN)': ['#003da5', '#ffc72c'], 'Concordia Moorhead': ['#862633', '#ffc72c'],
    'Gustavus Adolphus': ['#000000', '#ffc72c'], 'Hamline': ['#c8102e', '#a2aaad'], 'Macalester': ['#f47920', '#002855'],
    "Saint Mary's (MN)": ['#c8102e', '#ffffff'], "St. John's (MN)": ['#c8102e', '#ffffff'], 'St. Olaf': ['#000000', '#ffc72c'],
    // NCAC
    'Allegheny': ['#002855', '#ffc72c'], 'Denison': ['#c8102e', '#ffffff'], 'DePauw': ['#000000', '#ffc72c'],
    'Hiram': ['#c8102e', '#002855'], 'Kenyon': ['#4f2d7f', '#ffffff'], 'Oberlin': ['#9d2235', '#ffc72c'],
    'Ohio Wesleyan': ['#c8102e', '#000000'], 'Wabash': ['#9d2235', '#ffffff'], 'Wittenberg': ['#c8102e', '#ffffff'],
    'Wooster': ['#000000', '#ffc72c'],
    // NESCAC
    'Amherst': ['#3f1f69', '#ffffff'], 'Bates': ['#881124', '#000000'], 'Bowdoin': ['#000000', '#ffffff'],
    'Colby': ['#002878', '#a2aaad'], 'Connecticut College': ['#002855', '#ffffff'], 'Hamilton': ['#002f86', '#e5a823'],
    'Middlebury': ['#0d395f', '#ffffff'], 'Trinity (CT)': ['#002855', '#ffc72c'], 'Tufts': ['#3172ae', '#4e3629'],
    'Wesleyan': ['#c8102e', '#000000'],
    // NEWMAC
    'Babson': ['#006747', '#ffffff'], 'Clark (MA)': ['#c8102e', '#000000'], 'Coast Guard': ['#002855', '#f47920'],
    'Emerson': ['#4f2d7f', '#ffc72c'], 'Springfield': ['#862633', '#ffffff'], 'Wheaton (MA)': ['#003da5', '#ffffff'],
    'WPI': ['#ac2b37', '#a9b0b7'],
    // ODAC
    'Bridgewater (VA)': ['#9d2235', '#ffc72c'], 'Eastern Mennonite': ['#003da5', '#ffffff'], 'Guilford': ['#9d2235', '#a2aaad'],
    'Hampden-Sydney': ['#7a1f2b', '#a2aaad'], 'Lynchburg': ['#9d2235', '#ffffff'], 'Randolph-Macon': ['#ffc72c', '#000000'],
    'Roanoke': ['#862633', '#a2aaad'], 'Shenandoah': ['#c8102e', '#002855'], 'Virginia Wesleyan': ['#002855', '#a2aaad'],
    'Washington and Lee': ['#002855', '#ffffff'],
    // SAA
    'Berry': ['#002855', '#a2aaad'], 'Centre': ['#ffc72c', '#ffffff'], 'Hendrix': ['#f47920', '#000000'],
    'Millsaps': ['#4f2d7f', '#ffffff'], 'Oglethorpe': ['#000000', '#ffc72c'], 'Rhodes': ['#c8102e', '#000000'],
    'Sewanee': ['#4f2d7f', '#ffffff'],
    // SCAC
    'Austin College': ['#9d2235', '#ffc72c'], 'Colorado College': ['#000000', '#ffc72c'], 'Dallas': ['#002855', '#c8102e'],
    'Schreiner': ['#862633', '#ffffff'], 'Southwestern': ['#000000', '#ffc72c'], 'St. Thomas (TX)': ['#006747', '#ffc72c'],
    'Texas Lutheran': ['#000000', '#ffc72c'], 'Trinity (TX)': ['#862633', '#ffffff'],
    // Skyline
    'Farmingdale State': ['#006747', '#ffffff'], 'Mount Saint Mary (NY)': ['#002855', '#ffffff'], 'Old Westbury': ['#006747', '#ffffff'],
    'Purchase': ['#003da5', '#ffffff'], 'Sarah Lawrence': ['#006747', '#ffffff'], "St. Joseph's (LI)": ['#003da5', '#ffc72c'],
    'Yeshiva': ['#003da5', '#ffffff'],
    // SUNYAC
    'Brockport': ['#006747', '#ffc72c'], 'Buffalo State': ['#f47920', '#000000'], 'Cortland': ['#c8102e', '#ffffff'],
    'Fredonia': ['#002855', '#ffc72c'], 'Geneseo': ['#003da5', '#ffffff'], 'New Paltz': ['#f47920', '#002855'],
    'Oneonta': ['#c8102e', '#ffffff'], 'Oswego': ['#006747', '#ffc72c'], 'Plattsburgh': ['#c8102e', '#ffffff'],
    'Potsdam': ['#862633', '#ffffff'],
    // UAA
    'Brandeis': ['#003478', '#ffffff'], 'Carnegie Mellon': ['#c41230', '#6d6e71'], 'Case Western Reserve': ['#0a304e', '#ffffff'],
    'Chicago': ['#800000', '#ffffff'], 'Emory': ['#012169', '#f2a900'], 'NYU': ['#57068c', '#ffffff'],
    'Rochester (NY)': ['#003b71', '#ffd82b'], 'Washington U. (MO)': ['#a51417', '#005f41'],
    // WIAC
    'UW-Eau Claire': ['#002855', '#ffc72c'], 'UW-Oshkosh': ['#000000', '#ffc72c'], 'UW-Platteville': ['#002855', '#f47920'],
    'UW-River Falls': ['#c8102e', '#ffffff'], 'UW-Stevens Point': ['#4f2d7f', '#ffc72c'], 'UW-Stout': ['#002855', '#ffffff'],
    'UW-Superior': ['#000000', '#ffc72c'], 'UW-Whitewater': ['#4f2d7f', '#ffffff']
  };

  // Hand-set colors corrected in the same pass: what SCHOOL_META held before,
  // so saves made with the old colors are recognized and updated on load.
  D.SCHOOL_COLORS_WAS = {
    'California': ['#1a3d6d', '#f7c948'],
    'Lehigh': ['#472f92', '#a89968'],
    'Montana State': ['#003875', '#a2aaad'],
    'Colorado Mines': ['#21314d', '#c7a854'],
    'North Central (IL)': ['#00205b', '#c8102e'],
    'Carleton': ['#002d62', '#ffffff'],
    'Wartburg': ['#f2a900', '#000000'],
    'UW-La Crosse': ['#59113d', '#c0a875']
  };

  const same = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length >= 2 && b.length >= 2 &&
    String(a[0]).toLowerCase() === String(b[0]).toLowerCase() && String(a[1]).toLowerCase() === String(b[1]).toLowerCase();

  /*
   * Bring one school in an older save onto its real colors. Only a school
   * still wearing the colors the game gave it by default (the old hash
   * palette, or a hand-set pair corrected above) changes: colors a custom
   * league or the League Editor chose are left alone (pass a school's
   * `leagueBase` when it has one: that is its own identity under the
   * editor's changes). The kit keeps its pattern. Returns true on a change.
   */
  D.migrateSchoolColors = function (school) {
    if (!school || !school.name) return false;
    const now = D.schoolMeta(school.name).colors;
    if (same(school.colors, now)) return false;
    const old = D.SCHOOL_COLORS_WAS[school.name] || (D.legacyFallbackColors && D.legacyFallbackColors(school.name));
    if (!old || !same(school.colors, old)) return false;
    school.colors = now.slice();
    school.kit = Object.assign({}, school.kit || D.kitFor(school.name), { primary: now[0], secondary: now[1] });
    return true;
  };
})();
