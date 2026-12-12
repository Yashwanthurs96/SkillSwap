// ============================================================
//  SUBJECT LIST (SJBIT 2026-27, 1st and 3rd semester only)
//  id = course code. 1st semester: every first-year subject is
//  offered to every branch, because first-year subjects depend on
//  the section, not the branch. 3rd semester: by branch.
//  Each subject has a 5-statement quiz (QUIZ below). Students rate
//  each statement 1-5; the score out of 100 is taken before the pair
//  starts and again when it ends, to measure progress.
//  Not included: English, Constitution, Kannada, Innovation & Design
//  Thinking, Skills for Success, projects, PE / NSS / Yoga / Arts,
//  skill labs and add-on (AE) courses.
// ============================================================

const BRANCHES = ["CSE", "ISE", "AI&ML", "ECE", "EEE", "MECH", "CIVIL"];
const SEMS = [1, 3];
const ALL = BRANCHES;
const S1 = (id, name) => ({ id, name, sem: 1, branches: ALL, firstYear: true });
const S3 = (id, name, branch) => ({ id, name, sem: 3, branches: [branch] });

const SUBJECTS = [
  // ---- Semester 1 (first year, all branches) ----
  S1("25MAT11A", "Calculation and Vector Spaces"),
  S1("25MAT11B", "Differential Equations & Linear Algebra"),
  S1("25MAT11D", "Differential Calculus and Linear Algebra"),
  S1("25CHI12A", "Applied Chemistry for Smart Materials"),
  S1("25CHI12D", "Applied Chemistry for Advanced Mechanical Materials"),
  S1("25PHI12A", "Applied Physics of Quantum Systems and Applications"),
  S1("25PHI12B", "Applied Physics for Advanced Materials and Sensors"),
  S1("25ECT13", "Introduction to Electronics & Communication Engineering"),
  S1("25EET13", "Introduction to Electrical Engineering"),
  S1("25CVT13", "Introduction to Building Science and Communication Engineering"),
  S1("25ITT13", "Essentials of Information Technology"),
  S1("25CDI14", "Computer Aided Engineering Drawing"),
  S1("25ECI14", "Fundamentals of Electronics & Communication Engineering"),
  S1("25ITI14", "Programming in C"),
  S1("25PLT15A", "Python Programming"),
  S1("25PLT15B", "Introduction to C Programming"),
  S1("25ITT15", "Introduction to AI and Applications"),

  // ---- Semester 3 ----
  S3("25CST301", "Discrete Mathematics and Graph Theory", "CSE"),
  S3("25CSI302", "Logic Design", "CSE"),
  S3("25CST303", "Data Structures and Applications", "CSE"),
  S3("25CST304", "Computer Organization", "CSE"),
  S3("25CST305", "Operating Systems", "CSE"),
  S3("25CSL306", "Data Structures Laboratory", "CSE"),

  S3("25IST301", "Discrete Mathematics and Graph Theory", "ISE"),
  S3("25ISI302", "Object Oriented Programming using C++", "ISE"),
  S3("25IST303", "Data Structures and Applications", "ISE"),
  S3("25IST304", "Computer Organization", "ISE"),
  S3("25IST305", "Operating Systems", "ISE"),

  S3("25AIT301", "Discrete Mathematics and Graph Theory", "AI&ML"),
  S3("25AII302", "Object Oriented Programming with Java", "AI&ML"),
  S3("25AIT303", "Data Structures and Applications", "AI&ML"),
  S3("25AIT304", "Computer Networks", "AI&ML"),
  S3("25AIT305", "Operating Systems", "AI&ML"),
  S3("25AIL306", "Data Structures Lab with C", "AI&ML"),

  S3("25ECT301", "Transform Techniques and Optimization Theory", "ECE"),
  S3("25ECI302", "Digital System Design using Verilog", "ECE"),
  S3("25ECT303", "Network Analysis", "ECE"),
  S3("25ECT304", "Analog Electronics and Linear Integrated Circuits", "ECE"),
  S3("25ECT305", "Sensors and Measurements", "ECE"),
  S3("25ECL306", "Analog Electronics and Linear IC Lab", "ECE"),

  S3("25EET301", "Transform Techniques and Optimization Theory", "EEE"),
  S3("25EEI302", "Analog & Digital Circuits", "EEE"),
  S3("25EET303", "Electric Circuit Analysis", "EEE"),
  S3("25EET304", "Transformers and Generators", "EEE"),
  S3("25EET305", "Power Generation and Economics", "EEE"),
  S3("25EEL306", "Electrical Machines Lab I", "EEE"),

  S3("25MET301", "Statistical Methods and Probability Distributions", "MECH"),
  S3("25MEI302", "Material Science and Metallurgy", "MECH"),
  S3("25MET303", "Thermodynamics", "MECH"),
  S3("25MET304", "Mechanical Measurements, Metrology and Quality Control", "MECH"),
  S3("25MET305", "Manufacturing Technology", "MECH"),
  S3("25MEL306", "Modelling and Design of Mechanical Components", "MECH"),

  S3("25CVT301", "Probability Distributions and Statistical Methods", "CIVIL"),
  S3("25CVI302", "Mechanics of Materials", "CIVIL"),
  S3("25CVT303", "Surveying and Geospatial Engineering", "CIVIL"),
  S3("25CVT304", "Building Materials and Construction Practices", "CIVIL"),
  S3("25CVT305", "Earth Resources Engineering", "CIVIL"),
  S3("25CVL306", "Computer Aided Building Planning and Drawing", "CIVIL")
];

// ---------------- Subject quizzes: 5 statements each ----------------
// Students answer "How confident are you?" 1 (not at all) to 5 (fully).
const Q = {};
const C_PROG = ["I can write a C program using if-else, switch and loops on my own.", "I can use arrays and strings to solve a problem.", "I can write functions, including recursive ones.", "I can use pointers and explain what they store.", "I can use structures and read/write files in C."];
const STATS = ["I can find mean, median, variance and standard deviation of data.", "I can find correlation and fit a regression line.", "I can solve probability problems, including Bayes' theorem.", "I can use binomial, Poisson and normal distributions in problems.", "I can do a basic test of hypothesis (t-test / chi-square)."];
const DMGT = ["I can build truth tables and check if two logic statements are equivalent.", "I can write a proof using mathematical induction.", "I can work with sets, relations and functions (one-one, onto).", "I can solve counting problems using permutations, combinations and pigeonhole.", "I can find Euler and Hamiltonian paths and work with trees in a graph."];
const DSA = ["I can implement a stack and a queue using arrays.", "I can write insert, delete and display for a singly linked list.", "I can build a binary search tree and write in/pre/post-order traversals.", "I can write BFS and DFS for a graph.", "I can explain and code a sorting or searching method (e.g. quick sort, binary search)."];
const DS_LAB = ["I can write and run stack and queue programs in C without help.", "I can write linked list programs and test them with different inputs.", "I can write tree programs (create, traverse, search) in C.", "I can debug my program when the output is wrong.", "I can explain my lab program and its output to the examiner."];
const CO = ["I can convert numbers between binary, octal, hex and do signed arithmetic.", "I can explain instruction formats and addressing modes.", "I can explain how the CPU fetches and executes an instruction.", "I can explain cache memory, mapping methods and the memory hierarchy.", "I can explain interrupts and DMA for input/output."];
const OS = ["I can explain processes, threads and process states.", "I can solve FCFS, SJF, priority and round-robin scheduling problems.", "I can explain semaphores and solve producer-consumer type problems.", "I can detect and avoid deadlock using the Banker's algorithm.", "I can solve paging and page-replacement (FIFO, LRU) problems."];
const TRANSFORMS = ["I can find Laplace and inverse Laplace transforms.", "I can expand a function as a Fourier series.", "I can find Fourier transforms of standard functions.", "I can find Z-transforms and use them to solve difference equations.", "I can solve a simple optimization (linear programming) problem."];
const NETWORKS = ["I can solve circuits using mesh and nodal analysis.", "I can apply Thevenin's, Norton's and superposition theorems.", "I can use the maximum power transfer theorem.", "I can analyse transients in RL and RC circuits.", "I can solve resonance and two-port network problems."];
const DIGITAL = ["I can simplify Boolean expressions using K-maps.", "I can design adders, multiplexers and decoders.", "I can explain flip-flops and design counters and shift registers.", "I can design a simple finite state machine.", "I can write and simulate a basic Verilog module with a testbench."];
const ANALOG = ["I can bias a BJT/FET and analyse a simple amplifier.", "I can explain negative feedback and how oscillators work.", "I can explain op-amp characteristics (gain, CMRR, slew rate).", "I can design op-amp circuits: inverting, non-inverting, integrator, comparator.", "I can explain the 555 timer and voltage regulator ICs."];
const CDI = ["I can draw orthographic projections of points and lines.", "I can draw projections of planes and solids.", "I can draw isometric projections.", "I can draw sections and development of surfaces.", "I can use CAD software commands to make a drawing."];
Object.assign(Q, {
  "25MAT11A": ["I can solve a system of linear equations using matrix methods.", "I can work with vector spaces: subspaces, basis and dimension.", "I can find eigenvalues and eigenvectors of a matrix.", "I can find partial derivatives and maxima/minima of two variables.", "I can evaluate double and triple integrals."],
  "25MAT11B": ["I can solve first-order differential equations (linear, Bernoulli, exact).", "I can solve higher-order linear differential equations with constant coefficients.", "I can apply differential equations to real problems like circuits.", "I can find the rank of a matrix and check if a system is consistent.", "I can find eigenvalues and eigenvectors of a matrix."],
  "25MAT11D": ["I can find partial derivatives and Jacobians.", "I can expand functions using Taylor and Maclaurin series.", "I can find maxima and minima of functions of two variables.", "I can solve linear equations using Gauss elimination / Gauss-Seidel.", "I can find eigenvalues and eigenvectors of a matrix."],
  "25CHI12A": ["I can explain electrode potential and use the Nernst equation.", "I can explain how batteries and fuel cells work.", "I can explain smart materials like shape-memory alloys and piezoelectric materials.", "I can explain corrosion and methods to prevent it.", "I can explain instrumental methods like pH-metry, conductometry and potentiometry."],
  "25CHI12D": ["I can explain types of corrosion and how to prevent them.", "I can explain metal finishing and electroplating.", "I can explain properties and uses of alloys and composites.", "I can explain polymers and lubricants used in machines.", "I can explain fuels and calculate calorific value."],
  "25PHI12A": ["I can explain wave-particle duality and de Broglie wavelength.", "I can apply the Heisenberg uncertainty principle.", "I can solve the Schrödinger equation for a particle in a box.", "I can explain qubits, superposition and basic quantum gates.", "I can solve numerical problems on quantum energy levels."],
  "25PHI12B": ["I can explain band theory, Fermi level and semiconductors.", "I can explain dielectric and magnetic materials and their uses.", "I can explain how temperature, pressure and optical sensors work.", "I can explain lasers and optical fibres.", "I can solve numerical problems from these topics."],
  "25ECT13": ["I can explain diodes and how rectifiers work.", "I can explain a transistor as an amplifier and as a switch.", "I can explain basic op-amp circuits.", "I can convert number systems and use logic gates.", "I can explain the basics of communication and modulation (AM/FM)."],
  "25EET13": ["I can solve DC circuits using Ohm's and Kirchhoff's laws.", "I can explain AC quantities: RMS value, phase and power factor.", "I can solve simple single-phase and three-phase AC problems.", "I can explain how transformers and electric motors work.", "I can explain domestic wiring, earthing and electrical safety."],
  "25CVT13": ["I can explain common building materials and their uses.", "I can explain the main components of a building.", "I can explain basic surveying and levelling.", "I can explain green and sustainable building ideas.", "I can explain basics of roads, transport and infrastructure."],
  "25ITT13": ["I can explain computer hardware parts and how an OS works.", "I can explain how networks and the internet work.", "I can explain data, files and basic databases.", "I can explain cloud computing and cyber security basics.", "I can use spreadsheets and office tools for tasks."],
  "25CDI14": CDI,
  "25ECI14": ["I can explain PN and Zener diodes and their circuits.", "I can explain BJT and FET biasing.", "I can explain op-amp applications.", "I can design simple combinational logic circuits.", "I can explain the blocks of a communication system."],
  "25ITI14": C_PROG, "25PLT15B": C_PROG,
  "25PLT15A": ["I can write Python programs using if, loops and input/output.", "I can use lists, tuples and dictionaries.", "I can write functions and use modules.", "I can work with strings and read/write files.", "I can write simple classes and handle exceptions."],
  "25ITT15": ["I can explain what AI is and give real applications.", "I can explain search methods like BFS and DFS.", "I can explain supervised and unsupervised learning.", "I can work with a simple dataset and model in Python.", "I can explain ethical issues in AI."],
  "25CST301": DMGT, "25IST301": DMGT, "25AIT301": DMGT,
  "25CSI302": DIGITAL.slice(0, 4).concat(["I can write basic HDL code for a combinational circuit."]),
  "25CST303": DSA, "25IST303": DSA, "25AIT303": DSA,
  "25CSL306": DS_LAB, "25AIL306": DS_LAB,
  "25CST304": CO, "25IST304": CO,
  "25CST305": OS, "25IST305": OS, "25AIT305": OS,
  "25ISI302": ["I can write classes and create objects in C++.", "I can use constructors, destructors and friend functions.", "I can overload operators and functions.", "I can use inheritance and virtual functions (polymorphism).", "I can use templates and exception handling."],
  "25AII302": ["I can write classes and create objects in Java.", "I can use inheritance and interfaces correctly.", "I can use packages and handle exceptions.", "I can write a simple multithreaded program.", "I can use collections like ArrayList and HashMap."],
  "25AIT304": ["I can explain the layers of OSI and TCP/IP models.", "I can do IP addressing and subnetting.", "I can explain the difference between TCP and UDP.", "I can explain routing algorithms like distance vector and link state.", "I can explain DNS, HTTP and other application protocols."],
  "25ECT301": TRANSFORMS, "25EET301": TRANSFORMS,
  "25ECI302": DIGITAL,
  "25ECT303": NETWORKS, "25EET303": NETWORKS,
  "25ECT304": ANALOG,
  "25ECT305": ["I can explain measurement errors, accuracy and precision.", "I can solve problems on AC and DC bridges.", "I can explain how common transducers and sensors work.", "I can use a CRO/DSO to measure signals.", "I can explain a data acquisition system."],
  "25ECL306": ["I can build and test amplifier circuits on a breadboard.", "I can build op-amp circuits and check their output.", "I can use a CRO and function generator correctly.", "I can take readings and plot frequency response.", "I can find and fix faults in my circuit."],
  "25EEI302": ["I can analyse diode and BJT circuits.", "I can design basic op-amp circuits.", "I can simplify Boolean expressions using K-maps.", "I can design combinational circuits like adders and multiplexers.", "I can explain flip-flops, counters and registers."],
  "25EET304": ["I can explain transformer construction and derive its EMF equation.", "I can draw the equivalent circuit and find losses and efficiency.", "I can solve voltage regulation problems.", "I can explain three-phase transformer connections.", "I can explain how DC and AC generators work."],
  "25EET305": ["I can explain how thermal, hydro and nuclear power plants work.", "I can explain solar and wind power generation.", "I can draw load curves and find load and demand factors.", "I can explain tariffs and power plant economics.", "I can solve numerical problems on power generation."],
  "25EEL306": ["I can do open-circuit and short-circuit tests on a transformer.", "I can do a load test on a machine.", "I can connect machines safely and correctly.", "I can take readings and plot characteristics.", "I can calculate efficiency and regulation from my readings."],
  "25MET301": STATS, "25CVT301": STATS,
  "25MEI302": ["I can explain crystal structures and defects.", "I can read the iron-carbon phase diagram.", "I can explain heat treatment processes.", "I can explain mechanical tests like tensile and hardness tests.", "I can explain composites and ceramics."],
  "25MET303": ["I can apply the first law of thermodynamics to systems.", "I can explain the second law and solve entropy problems.", "I can use steam tables and a Mollier chart.", "I can analyse Otto and Diesel cycles.", "I can solve heat engine and efficiency numericals."],
  "25MET304": ["I can explain limits, fits and tolerances.", "I can use linear and angular measuring instruments.", "I can explain comparators and gauges.", "I can explain measurement of force, torque and pressure.", "I can draw and read statistical quality control charts."],
  "25MET305": ["I can explain casting processes.", "I can explain welding processes.", "I can explain metal forming processes.", "I can explain machining on lathe and milling machines.", "I can choose cutting tools and cutting parameters."],
  "25MEL306": ["I can create 3D part models in CAD.", "I can make assemblies from parts.", "I can create 2D drawings from 3D models.", "I can design basic machine elements.", "I can add dimensions and tolerances (GD&T) to drawings."],
  "25CVI302": ["I can explain stress, strain and elastic constants.", "I can draw shear force and bending moment diagrams.", "I can find bending and shear stresses in beams.", "I can solve torsion problems.", "I can find deflection of beams and buckling of columns."],
  "25CVT303": ["I can do chain/tape and compass surveying.", "I can do levelling and reduce levels.", "I can use a theodolite.", "I can explain total station and GPS surveying.", "I can explain GIS and remote sensing basics."],
  "25CVT304": ["I can explain properties of stones, bricks and cement.", "I can explain concrete and its basic tests.", "I can explain types of masonry.", "I can explain types of foundations.", "I can explain doors, windows, roofs and finishes."],
  "25CVT305": ["I can identify common rocks and minerals.", "I can explain geological structures like folds and faults.", "I can explain groundwater and its sources.", "I can explain how soil forms and its properties.", "I can explain earthquakes and other natural hazards."],
  "25CVL306": ["I can draw building plans in CAD.", "I can draw elevations and sections.", "I can apply building bye-laws in a plan.", "I can use layers, dimensions and text in CAD.", "I can plan a residential building."]
});

function quizFor(id) { return Q[id] || ["I can follow the lectures in this subject.", "I can solve problems in this subject on my own.", "I can explain the main ideas to a classmate.", "I can answer previous-year exam questions.", "I feel confident about the next internal assessment."]; }
// 5 answers of 1-5 -> score 0-100
function quizScore(answers) { const n = answers.length; return Math.round((answers.reduce((a, b) => a + b, 0) - n) / (4 * n) * 100); }

// If another college has a different syllabus, give it its own list here,
// same format as SUBJECTS:  rvce: [ { id: ..., ... }, ... ]
const COLLEGE_SUBJECTS = {};
let ACTIVE_LIST = null;
function useCollegeSubjects(collegeId) { ACTIVE_LIST = COLLEGE_SUBJECTS[collegeId] || null; }
function subjectList() { return ACTIVE_LIST || SUBJECTS; }

function subject(id) { return subjectList().find(s => s.id === id); }
function subjectName(id) { const s = subject(id); return s ? s.name : id; }
function isFirstYear(sem) { return +sem <= 2; }
// All subjects a student of this branch and semester can choose from
function currentSubjects(branch, sem) { return subjectList().filter(s => s.sem === +sem && s.branches.includes(branch)); }
function subjectsFor(u) { return u && u.sem ? currentSubjects(u.branch, u.sem) : []; }
// Subjects from earlier semesters a senior could volunteer to help juniors with
function earlierSubjects(branch, sem) { return subjectList().filter(s => s.sem < +sem && s.branches.includes(branch)); }
