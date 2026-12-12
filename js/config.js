// ============================================================
//  SkillSwap settings. This is the ONLY file you need to edit
//  to connect the website to Firebase and to add colleges.
// ============================================================

var CONFIG = {
  // 1) Paste your Firebase web app config here (Firebase console >
  //    Project settings > Your apps > SDK setup and configuration).
  //    While apiKey is empty the site runs in DEMO MODE: sample
  //    students, data saved only in this browser.
  firebase: {
    apiKey: "AIzaSyA8l9mUtYRZdLSVj9xeRIghCkqj621a8S0",
    authDomain: "skillswap-sjbit.netlify.app",
    projectId: "skillswap-sjbit",
    storageBucket: "skillswap-sjbit.firebasestorage.app",
    messagingSenderId: "288971786981",
    appId: "1:288971786981:web:b586055e735979df2e620c"
  },

  // 2) Microsoft sign-in. "organizations" lets students of ANY college
  //    sign in with their college Microsoft account (your Azure app must
  //    be set to "Accounts in any organizational directory").
  microsoftTenant: "organizations",

  // 3) Colleges. The part after @ in a student's email decides their
  //    college. Students only see and get matched with their own college.
  //    - domains: every email ending the college uses (CHECK these with
  //      a student of each college before going live)
  //    - coordinators: emails that see the Coordinator page for that college
  //    - guides: staff who see individual partner ratings for that college
  //    Keep this list the same as the COLLEGES map in firestore.rules.
  colleges: [
    {
      id: "sjbit", name: "SJB Institute of Technology", short: "SJBIT",
      domains: ["sjbit.edu.in"],
      coordinators: ["adm25cse9010@sjbit.edu.in", "adm25cse9032@sjbit.edu.in", "adm25cse9410@sjbit.edu.in", "adm25cse9379@sjbit.edu.in"],
      guides: ["manjulahs@sjbit.edu.in"],
      // Student email format for SkillSwap-password accounts: ADM + year + branch + serial
      // e.g. ADM25CSE9010. Add the new year here each year (and in firestore.rules).
      studentEmail: { years: ["25", "26"], example: "ADM25CSE9010" },
      // names shown on coordinator/guide profiles (optional)
      names: {
        "adm25cse9010@sjbit.edu.in": "Sanjana K", "adm25cse9032@sjbit.edu.in": "Soujanya R",
        "adm25cse9410@sjbit.edu.in": "Tejas T K", "adm25cse9379@sjbit.edu.in": "Yashwanth Urs M S",
        "manjulahs@sjbit.edu.in": "Mrs. Manjula H S"
      }
    },
    { id: "rnsit", name: "RNS Institute of Technology", short: "RNSIT", domains: ["rnsit.ac.in"], coordinators: [], guides: [] },
    { id: "bnmit", name: "BNM Institute of Technology", short: "BNMIT", domains: ["bnmit.in"], coordinators: [], guides: [] },
    { id: "bmsce", name: "BMS College of Engineering", short: "BMSCE", domains: ["bmsce.ac.in"], coordinators: [], guides: [] },
    { id: "rvce", name: "RV College of Engineering", short: "RVCE", domains: ["rvce.edu.in"], coordinators: [], guides: [] }
  ],

  // 4) Matching runs automatically when students open the site, so a
  //    college with no coordinator still works. Coordinators can also
  //    click "Run matching" anytime.
  autoMatching: true,

  // Offline "real look" version: hides the demo bar and demo account list.
  // Sign-in buttons open an account chooser of accounts on this laptop.
  presentation: false
};

// Programme rules (change numbers here if your guide asks).
var RULES = {
  firstDays: 28,      // first period of every pair: 4 weeks
  extraDays: 14,      // each "Continue" adds 2 weeks
  codeMinutes: 60,    // check-in code valid for 60 minutes
  quietDays: 7,       // no session for 7 days  -> "quiet"
  remindDays: 10,     // 10 days -> reminder shown to both
  inactiveDays: 14,   // 14 days -> pair closed, both re-matched
  perkCredits: 3,     // credits needed for priority matching
  strong: 4,          // self-rating 4-5 = can teach
  weak: 2,            // self-rating 1-2 = needs help
  circleMax: 6,       // max members in a study circle
  seniorAfterDays: 7  // a junior gets a volunteer senior only after waiting
                      // this many days without a same-semester partner
};

var DEMO_MODE = !CONFIG.firebase.apiKey;

// Which college an email belongs to (null = not a listed college)
function collegeOf(email) {
  const d = String(email || "").toLowerCase().split("@")[1];
  return CONFIG.colleges.find(c => c.domains.includes(d)) || null;
}
function collegeById(id) { return CONFIG.colleges.find(c => c.id === id) || null; }
