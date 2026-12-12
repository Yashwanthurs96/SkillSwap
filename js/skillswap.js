// SkillSwap app code (built file). Settings: js/config.js · Subjects: js/subjects.js
(function () {
"use strict";
const L = (function () {
// Programme rules as plain functions (no screen code here).


const DAY = 86400000;

// Subjects this student wants to learn (chosen by them)
function needs(u) {
  if (!u || !u.sem) return [];
  const ok = new Set(subjectsFor(u).map(s => s.id));
  return (u.learn || []).filter(id => ok.has(id));
}
// Subjects this student can teach: chosen for their semester, plus earlier-semester volunteering
function strengths(u) {
  if (!u || !u.sem) return [];
  return [...new Set((u.teach || []).concat(u.helpWith || []))];
}
function canTeach(u, sid) { return strengths(u).includes(sid); }
// Can `teacher` teach subject `sid` to `learner`? Subject must be in the learner's branch.
function fits(sid, learner) { return needs(learner).includes(sid); }

function activePairOf(uid, pairs) {
  return pairs.find(p => (p.status === "active" || p.status === "proposed") && p.members.includes(uid));
}

const quizBefore = (u, sid) => { const q = (u.quiz || {})[sid]; return q && typeof q.before === "number" ? q.before : null; };
// Match free students. Returns a list of new pair objects (status "proposed").
function runMatching(users, pairs, now) {
  const busy = new Set();
  pairs.filter(p => p.status === "active" || p.status === "proposed").forEach(p => p.members.forEach(m => busy.add(m)));
  const prio = u => (u.rematchFirst ? 0 : 1) * 10 + ((u.credits || 0) >= RULES.perkCredits ? 0 : 1);
  const free = users.filter(u => u.sem && u.consent && !busy.has(u.id))
    .sort((a, b) => prio(a) - prio(b) || (a.registeredAt || 0) - (b.registeredAt || 0));
  const made = [];
  // never re-propose two students who declined each other
  const key = (x, y) => [x, y].sort().join("|");
  const blocked = new Set(pairs.filter(p => p.status === "declined" || p.status === "ended").map(p => key(p.members[0], p.members[1])));
  const take = (a, b, kind, ta, tb) => {
    busy.add(a.id); busy.add(b.id);
    made.push({
      kind, members: [a.id, b.id], teach: { [a.id]: ta, [b.id]: tb }, status: "proposed", createdAt: now,
      accepted: {}, votes: {}, round: 1, roundLen: RULES.firstDays, after: {}, postDue: [], sessionCount: 0,
      before: kind === "two-way" ? { [a.id]: quizBefore(a, tb), [b.id]: quizBefore(b, ta) } : { [b.id]: quizBefore(b, ta) }
    });
  };
  // 1) Two-way swaps: same semester. Same branch first, then other branch on common subjects.
  for (const sameBranch of [true, false]) {
    for (const a of free) {
      if (busy.has(a.id)) continue;
      for (const b of free) {
        if (b.id === a.id || busy.has(b.id) || b.sem !== a.sem || (b.branch === a.branch) !== sameBranch || blocked.has(key(a.id, b.id))) continue;
        const ta = strengths(a).find(s => needs(b).includes(s) && fits(s, b));
        const tb = strengths(b).find(s => needs(a).includes(s) && fits(s, a));
        if (ta && tb) { take(a, b, "two-way", ta, tb); break; }
      }
    }
  }
  // 2) Only if no classmate was found for a while: a senior who volunteered helps a junior (one-way).
  //    Seniors with fewer subjects go first, so versatile seniors stay free.
  const waitingSince = u => Math.max(u.registeredAt || 0, ...pairs.filter(p => p.members.includes(u.id) && (p.status === "ended" || p.status === "declined")).map(p => p.endedAt || 0));
  const waitedEnough = u => now - waitingSince(u) >= RULES.seniorAfterDays * DAY;
  const seniors = () => free.filter(s => !busy.has(s.id) && (s.helpWith || []).length)
    .sort((x, y) => strengths(x).length - strengths(y).length || (y.credits || 0) - (x.credits || 0));
  const canHelp = (s, learner) => s.sem > learner.sem && !blocked.has(key(s.id, learner.id)) && (s.helpWith || []).some(x => needs(learner).includes(x) && fits(x, learner));
  // juniors with the fewest possible volunteers are served first
  const waiting = free.filter(u => needs(u).length && waitedEnough(u))
    .sort((x, y) => seniors().filter(s => canHelp(s, x)).length - seniors().filter(s => canHelp(s, y)).length);
  for (const learner of waiting) {
    if (busy.has(learner.id)) continue;
    for (const s of seniors()) {
      if (s.sem <= learner.sem || blocked.has(key(s.id, learner.id))) continue;
      const t = (s.helpWith || []).find(x => needs(learner).includes(x) && fits(x, learner));
      if (t) { take(s, learner, "senior", t, null); break; }
    }
  }
  return made;
}

// Who learns in this pair, and what
function learnersOf(p) { return p.members.filter(m => { const other = p.members.find(x => x !== m); return !!p.teach[other]; }); }
function learnsWhat(p, uid) { const other = p.members.find(x => x !== uid); return p.teach[other] || null; }

// Status of an active pair right now
function pairStatus(p, sessions, now) {
  const mine = sessions.filter(s => s.kind === "pair" && s.pairId === p.id && (s.checkins || []).length);
  const last = Math.max(p.approvedAt || p.createdAt || 0, ...mine.map(s => s.createdAt));
  const quiet = Math.floor((now - last) / DAY);
  const start = p.roundStart || p.approvedAt || now;
  const len = p.roundLen || RULES.firstDays;
  const day = Math.floor((now - start) / DAY);
  const daysLeft = Math.max(0, len - day);
  const week = Math.min(Math.floor(day / 7) + 1, Math.ceil(len / 7));
  const voteDue = p.status === "active" && day >= len;
  let level = "ok";
  if (quiet >= RULES.inactiveDays) level = "inactive"; else if (quiet >= RULES.remindDays) level = "remind"; else if (quiet >= RULES.quietDays) level = "quiet";
  return { quiet, last, day, len, daysLeft, week, weeks: Math.ceil(len / 7), voteDue, level, sessions: mine.length, progress: Math.min(1, day / len) };
}
function roundLabel(p, st) {
  return p.round > 1 ? `Extension ${p.round - 1} · week ${st.week} of ${st.weeks}` : `Week ${st.week} of ${st.weeks}`;
}

function makeCode() { return String(Math.floor(100000 + Math.random() * 900000)); }

// Improvement numbers for the dashboard
function improvement(pairs) {
  const rows = [];
  pairs.forEach(p => Object.entries(p.after || {}).forEach(([uid, after]) => {
    const before = (p.before || {})[uid];
    if (typeof before === "number" && typeof after === "number") rows.push({ uid, subject: learnsWhat(p, uid), before, after });
  }));
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const bySubject = {};
  rows.forEach(r => { (bySubject[r.subject] = bySubject[r.subject] || []).push(r); });
  return {
    count: rows.length,
    gain: rows.length ? avg(rows.map(r => r.after - r.before)) : null,
    bySubject: Object.entries(bySubject).map(([sid, rs]) => ({ sid, n: rs.length, before: avg(rs.map(r => r.before)), after: avg(rs.map(r => r.after)) }))
  };
}

return { DAY, needs, strengths, canTeach, activePairOf, runMatching, learnersOf, learnsWhat, pairStatus, roundLabel, makeCode, improvement };
})();
const { createStore, inc, union, removeFrom, COLS } = (function () {
// Data + sign-in layer. Two versions with the same functions:
//  - Firebase (live website, shared data, Microsoft sign-in)
//  - Local demo (no setup, sample data saved in this browser)

// Shared lists every member of a college can read
const COLS = ["users", "pairs", "sessions", "circles", "doubts", "answers", "meta", "notices"];
const DAY = 86400000;

// Patch helpers usable in update(): { credits: inc(1) }, { members: union(uid) }
const inc = n => ({ __op: "inc", n });
const union = v => ({ __op: "union", v });
const removeFrom = v => ({ __op: "remove", v });



// Sign-in errors in plain words
function friendly(e) {
  const m = {
    "auth/popup-closed-by-user": "The Microsoft sign-in window was closed before you finished. Please try again.",
    "auth/cancelled-popup-request": "Sign-in was already open. Please try again.",
    "auth/network-request-failed": "No internet connection. Check your connection and try again.",
    "auth/unauthorized-domain": "This website address isn't allowed to sign in yet. Please tell the coordinators.",
    "auth/account-exists-with-different-credential": "This email already has a SkillSwap password account. Sign in with that password instead. If you didn't create it, tell a coordinator.",
    "auth/email-already-in-use": "An account with this email already exists. Please sign in instead, with Microsoft or your SkillSwap password.",
    "auth/invalid-credential": "Email or password is wrong. Please try again.",
    "auth/wrong-password": "Email or password is wrong. Please try again.",
    "auth/user-not-found": "Email or password is wrong. Please try again.",
    "auth/invalid-email": "That email address doesn't look right.",
    "auth/weak-password": "Please choose a stronger password (at least 8 characters, with letters and numbers).",
    "auth/operation-not-allowed": "SkillSwap passwords aren't switched on yet. Please tell the coordinators.",
    "auth/user-disabled": "This account has been turned off. Please contact the coordinators.",
    "auth/too-many-requests": "Too many tries. Please wait a few minutes and try again."
  };
  return new Error(m[e && e.code] || "Sign-in didn't work. Please try again, or open this page in Chrome or Safari.");
}
// ---------------- Local demo store ----------------
function makeLocal() {
  const KEY = "skillswap-site-v8", UKEY = "skillswap-site-user", TKEY = "skillswap-site-clock";
  let mem = null, memUser = null, memClock = 0;
  const ls = () => { try { return window.localStorage; } catch (e) { return null; } };
  const read = (k, d) => { try { const v = ls() && ls().getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  const write = (k, v) => { try { ls() && ls().setItem(k, JSON.stringify(v)); } catch (e) { } };
  let clock = read(TKEY, 0);
  const now = () => Date.now() + (clock || memClock);
  let db = read(KEY, null) || mem;
  if (!db) { db = seed(Date.now()); }
  const save = () => { mem = db; write(KEY, db); };
  save();
  let authCb = () => { };
  const uidFor = email => "u_" + email.toLowerCase().replace(/[^a-z0-9]/g, "");
  const PKEY = "skillswap-site-provider";
  let memProv = null;
  const cur = () => { const e = read(UKEY, null) || memUser; return e ? { uid: uidFor(e), email: e, provider: read(PKEY, null) || memProv || "microsoft.com", verified: false } : null; };
  const login = (email, prov) => { memUser = email; memProv = prov; write(UKEY, email); write(PKEY, prov); authCb(cur()); };
  const apply = (obj, patch) => {
    for (const [k, v] of Object.entries(patch)) {
      if (v && v.__op === "inc") obj[k] = (obj[k] || 0) + v.n;
      else if (v && v.__op === "union") { obj[k] = obj[k] || []; if (!obj[k].includes(v.v)) obj[k].push(v.v); }
      else if (v && v.__op === "remove") { obj[k] = (obj[k] || []).filter(x => x !== v.v); }
      else if (k.includes(".")) { const parts = k.split("."), last = parts.pop(); let o = obj; for (const p of parts) { o[p] = o[p] && typeof o[p] === "object" ? o[p] : {}; o = o[p]; } if (v === undefined) delete o[last]; else o[last] = v; }
      else obj[k] = v;
    }
    return obj;
  };
  return {
    demo: true,
    now,
    async list(col, college) { db[col] = db[col] || {}; return Object.entries(db[col]).filter(([, d]) => d.college === college).map(([id, d]) => ({ id, ...JSON.parse(JSON.stringify(d)) })); },
    async get(col, id) { const d = (db[col] || {})[id]; return d ? { id, ...JSON.parse(JSON.stringify(d)) } : null; },
    async add(col, data) { db[col] = db[col] || {}; const id = col.slice(0, 2) + Math.random().toString(36).slice(2, 9); db[col][id] = data; save(); return id; },
    async set(col, id, data) { db[col] = db[col] || {}; db[col][id] = data; save(); },
    async update(col, id, patch) { if (!(db[col] || {})[id]) throw new Error("Not found"); apply(db[col][id], patch); save(); },
    async remove(col, id) { if (db[col]) delete db[col][id]; save(); },
    async query(col, college, field, value) { return (await this.list(col, college)).filter(d => d[field] === value); },
    newId(col) { return col.slice(0, 2) + Math.random().toString(36).slice(2, 11); },
    // several writes at once: [{ op: "set" | "update" | "delete", col, id, data }]
    async batch(ops) {
      for (const o of ops) if (o.op === "update" && !(db[o.col] || {})[o.id]) throw new Error("Not found");
      for (const o of ops) {
        db[o.col] = db[o.col] || {};
        if (o.op === "set") db[o.col][o.id] = JSON.parse(JSON.stringify(o.data));
        else if (o.op === "update") apply(db[o.col][o.id], o.data);
        else if (o.op === "delete") delete db[o.col][o.id];
      }
      save();
    },
    onAuth(cb) { authCb = cb; setTimeout(() => cb(cur()), 0); },
    async signInMicrosoft() { throw new Error("demo"); },
    async redirectResult() { },
    async signInGoogle() { throw new Error("demo"); },
    async demoSignIn(email) { login(email.toLowerCase(), "microsoft.com"); },
    // demo version of SkillSwap passwords (kept only in this browser)
    async signUpPassword(email, pw) {
      email = email.toLowerCase(); db.auth = db.auth || {};
      const taken = db.auth[email] || Object.values(db.private || {}).some(p => p.email === email);
      if (taken) throw friendly({ code: "auth/email-already-in-use" });
      db.auth[email] = { pw }; save(); login(email, "password");
    },
    async signInPassword(email, pw) {
      email = email.toLowerCase(); const a = (db.auth || {})[email];
      if (!a || a.pw !== pw) throw friendly({ code: "auth/invalid-credential" });
      login(email, "password");
    },
    async sendReset() { throw new Error("In the demo, passwords can't be reset. Ask a coordinator."); },
    async sendEmailLink() { throw new Error("demo"); },
    async completeEmailLink() { return false; },
    async signOut() { memUser = null; memProv = null; try { ls() && ls().removeItem(UKEY); ls() && ls().removeItem(PKEY); } catch (e) { } authCb(null); },
    async deleteAccount() { await this.signOut(); },
    // demo-only helpers
    shiftClock(days) { clock = (clock || 0) + days * DAY; memClock = clock; write(TKEY, clock); },
    clockOffsetDays() { return Math.round((clock || 0) / DAY); },
    reset() { db = seed(Date.now()); clock = 0; memClock = 0; write(TKEY, 0); save(); },
    demoAccounts() {
      return Object.entries(db.users).map(([id, u]) => ({ email: (db.private[id] || {}).email || "", name: u.name, sem: u.sem, branch: u.branch, college: u.college }))
        .concat([{ email: CONFIG.colleges[0].coordinators[2], name: "Tejas (team / coordinator)", team: true, college: CONFIG.colleges[0].id }])
        .concat(CONFIG.colleges.slice(1).map(c => ({ email: "coordinator@" + c.domains[0], name: `${c.short} coordinator (demo)`, team: true, college: c.id })))
        .concat(CONFIG.colleges.map(c => ({ email: c.guides[0] || "guide@" + c.domains[0], name: ((c.names || {})[c.guides[0]] || `${c.short} guide`) + " (guide)", team: true, role: "guide", college: c.id })));
    }
  };
}

// ---------------- Firebase store ----------------

async function makeFirebase() {
  const V = "10.12.2", base = `https://www.gstatic.com/firebasejs/${V}/`;
  const A = await import(base + "firebase-app.js");
  const F = await import(base + "firebase-firestore.js");
  const U = await import(base + "firebase-auth.js");
  const app = A.initializeApp(CONFIG.firebase);
  const db = F.initializeFirestore(app, { ignoreUndefinedProperties: true });
  const auth = U.getAuth(app);
  const conv = patch => {
    const out = {};
    for (const [k, v] of Object.entries(patch)) {
      if (v && v.__op === "inc") out[k] = F.increment(v.n);
      else if (v && v.__op === "union") out[k] = F.arrayUnion(v.v);
      else if (v && v.__op === "remove") out[k] = F.arrayRemove(v.v);
      else if (v === undefined) out[k] = F.deleteField();
      else out[k] = v;
    }
    return out;
  };
  const emailOf = user => {
    if (!user) return null;
    if (user.email) return user.email;
    const p = (user.providerData || []).find(x => x.email);
    return p ? p.email : null;
  };
  return {
    demo: false,
    now: () => Date.now(),
    async list(col, college) { try { const s = await F.getDocs(F.query(F.collection(db, col), F.where("college", "==", college))); return s.docs.map(d => ({ id: d.id, ...d.data() })); } catch (e) { console.warn("No access to " + col, e.code || e); return []; } },
    async get(col, id) { try { const d = await F.getDoc(F.doc(db, col, id)); return d.exists() ? { id: d.id, ...d.data() } : null; } catch (e) { console.warn("No access to " + col + "/" + id, e.code || e); return null; } },
    async add(col, data) { const r = await F.addDoc(F.collection(db, col), data); return r.id; },
    async set(col, id, data) { await F.setDoc(F.doc(db, col, id), data); },
    async update(col, id, patch) { await F.updateDoc(F.doc(db, col, id), conv(patch)); },
    async remove(col, id) { await F.deleteDoc(F.doc(db, col, id)); },
    async query(col, college, field, value) { try { const s = await F.getDocs(F.query(F.collection(db, col), F.where("college", "==", college), F.where(field, "==", value))); return s.docs.map(d => ({ id: d.id, ...d.data() })); } catch (e) { console.warn("No access to " + col, e.code || e); return []; } },
    newId(col) { return F.doc(F.collection(db, col)).id; },
    async batch(ops) {
      const b = F.writeBatch(db);
      for (const o of ops) {
        const r = F.doc(db, o.col, o.id);
        if (o.op === "set") b.set(r, o.data); else if (o.op === "update") b.update(r, conv(o.data)); else if (o.op === "delete") b.delete(r);
      }
      await b.commit();
    },
    onAuth(cb) {
      U.onAuthStateChanged(auth, async user => {
        if (!user) return cb(null);
        const email = emailOf(user);
        if (!collegeOf(email)) { await U.signOut(auth); return cb({ rejected: email || "unknown" }); }
        let provider = "microsoft.com";
        try { provider = (await user.getIdTokenResult()).signInProvider || provider; } catch (e) { }
        cb({ uid: user.uid, email: email.toLowerCase(), provider, verified: !!user.emailVerified });
      });
    },
    // Phones: full-page redirect (popups are often blocked or closed there).
    // Computers: popup, falling back to a redirect if the popup is blocked.
    async signInMicrosoft() {
      const p = new U.OAuthProvider("microsoft.com");
      p.setCustomParameters({ tenant: CONFIG.microsoftTenant, prompt: "select_account" });
      const phone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (window.matchMedia && matchMedia("(pointer: coarse)").matches);
      if (phone) return U.signInWithRedirect(auth, p);
      try { await U.signInWithPopup(auth, p); }
      catch (e) {
        if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") return U.signInWithRedirect(auth, p);
        throw friendly(e);
      }
    },
    async signUpPassword(email, pw) { try { await U.createUserWithEmailAndPassword(auth, email, pw); } catch (e) { throw friendly(e); } },
    async signInPassword(email, pw) { try { await U.signInWithEmailAndPassword(auth, email, pw); } catch (e) { throw friendly(e); } },
    async sendReset(email) { try { await U.sendPasswordResetEmail(auth, email); } catch (e) { throw friendly(e); } },
    async redirectResult() { try { await U.getRedirectResult(auth); } catch (e) { throw friendly(e); } },
    async signInGoogle(domain) {
      const p = new U.GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account", ...(domain ? { hd: domain } : {}) });
      await U.signInWithPopup(auth, p);
    },
    async sendEmailLink(email) {
      await U.sendSignInLinkToEmail(auth, email, { url: location.origin + location.pathname, handleCodeInApp: true });
      try { localStorage.setItem("skillswap-link-email", email); } catch (e) { }
    },
    async completeEmailLink() {
      if (!U.isSignInWithEmailLink(auth, location.href)) return false;
      let email = null;
      try { email = localStorage.getItem("skillswap-link-email"); } catch (e) { }
      if (!email) email = prompt("Confirm your college email");
      await U.signInWithEmailLink(auth, email, location.href);
      history.replaceState(null, "", location.pathname + "#/home");
      return true;
    },
    async signOut() { await U.signOut(auth); },
    async deleteAccount() { try { await auth.currentUser.delete(); } catch (e) { await U.signOut(auth); } }
  };
}

async function createStore() { return DEMO_MODE ? makeLocal() : await makeFirebase(); }

// ---------------- Demo seed data ----------------
function seed(t) {
  const D = n => t - n * DAY;
  const at = (days, hour) => { const d = new Date(t + days * DAY); d.setHours(hour, 0, 0, 0); return d.getTime(); };
  const users = {};
  // sp = { learn: [...], teach: [...], q: { subjectId: quiz score before (0-100) } }
  const st = (key, name, usn, branch, sem, sp, helpWith, credits, joined, college) => {
    const c = CONFIG.colleges.find(x => x.id === (college || "sjbit")) || CONFIG.colleges[0];
    const email = usn.toLowerCase() + "@" + c.domains[0];
    const quiz = {}; Object.entries(sp.q || {}).forEach(([k, v]) => { quiz[k] = { before: v, at: D(joined || 30) }; });
    users["u_" + email.replace(/[^a-z0-9]/g, "")] = { college: c.id, name, email, usn, branch, sem, learn: sp.learn || [], teach: sp.teach || [], quiz, helpWith: helpWith || [], credits: credits || 0, consent: true, consentAt: D(joined || 30), hideFromBoard: false, registeredAt: D(joined || 30) };
    return "u_" + email.replace(/[^a-z0-9]/g, "");
  };
  // CSE sem 3: DMGT 25CST301, Logic Design 25CSI302, DSA 25CST303, CO 25CST304, OS 25CST305
  const kavya = st("s1", "Kavya", "1JB24CS101", "CSE", 3, { teach: ["25CST303"], learn: ["25CST301"], q: { "25CST301": 35 } }, [], 2);
  const rahul = st("s2", "Rahul", "1JB24CS102", "CSE", 3, { teach: ["25CST301"], learn: ["25CST303"], q: { "25CST303": 30 } }, [], 1);
  const meera = st("s3", "Meera", "1JB24CS103", "CSE", 3, { teach: ["25CST305", "25CSI302"], learn: ["25CST301"], q: { "25CST301": 40 } }, [], 3);
  const arun = st("s4", "Arun", "1JB24CS104", "CSE", 3, { teach: ["25CST301"], learn: ["25CST305"], q: { "25CST305": 25 } }, [], 1);
  const imran = st("s5", "Imran", "1JB24CS105", "CSE", 3, { teach: ["25CSI302"], learn: ["25CST303"], q: { "25CST303": 35 } }, [], 0);
  const ravi = st("s6", "Ravi", "1JB24CS106", "CSE", 3, { teach: ["25CST303"], learn: ["25CSI302"], q: { "25CSI302": 30 } }, ["25PLT15A", "25ITI14"], 4);
  const sneha = st("s7", "Sneha", "1JB24CS107", "CSE", 3, { teach: ["25CST301"], learn: ["25CST304"], q: { "25CST304": 40 } }, ["25ITI14"], 1, 3);
  // EEE sem 3: Transform Techniques 25EET301, Electric Circuit Analysis 25EET303
  const arjun = st("s8", "Arjun", "1JB24EE108", "EEE", 3, { teach: ["25EET301"], learn: ["25EET303"], q: { "25EET303": 30 } }, [], 1);
  const divya = st("s9", "Divya", "1JB24EE109", "EEE", 3, { teach: ["25EET303"], learn: ["25EET301"], q: { "25EET301": 35 } }, [], 1);
  // 1st semester
  const nikhil = st("s10", "Nikhil", "1JB26CS110", "CSE", 1, { teach: ["25EET13"], learn: ["25PLT15A"], q: { "25PLT15A": 45 } }, [], 0, 2);
  st("s15", "Harsha", "1JB24CS115", "CSE", 3, { teach: ["25CST304"], learn: ["25CST301"], q: { "25CST301": 30 } }, [], 0, 2);
  const pooja = st("s11", "Pooja", "1JB24CS111", "CSE", 3, { teach: [], learn: ["25CST303"], q: { "25CST303": 20 } }, [], 0, 2);
  const kiran = st("s12", "Kiran", "1JB26EC112", "ECE", 1, { teach: ["25PLT15A"], learn: ["25MAT11B"], q: { "25MAT11B": 30 } }, [], 0, 1);
  // sem 3 students who volunteered to help 1st-sem juniors
  const vikas = st("s13", "Vikas", "1JB24CS113", "CSE", 3, { teach: ["25CST303", "25CST301"], learn: [] }, ["25PLT15A", "25MAT11A", "25ITI14"], 5, 4);
  const asha = st("s14", "Asha", "1JB24CS114", "CSE", 3, { teach: ["25CST305"], learn: [] }, ["25ITI14", "25PLT15A", "25MAT11B"], 2, 4);

  const pairs = {}, sessions = {};
  const pr = (id, a, b, ta, tb, approvedDaysAgo, sess) => {
    pairs[id] = {
      kind: "two-way", members: [a, b], teach: { [a]: ta, [b]: tb }, status: "active",
      createdAt: D(approvedDaysAgo + 1), accepted: { [a]: true, [b]: true }, approvedAt: D(approvedDaysAgo),
      roundStart: D(approvedDaysAgo), roundLen: 28, round: 1, votes: {},
      before: { [a]: (users[a].quiz[tb] || {}).before ?? null, [b]: (users[b].quiz[ta] || {}).before ?? null }, after: {}, postDue: [], sessionCount: sess.length
    };
    sess.forEach(([daysAgo, teacher, topic], i) => {
      const learner = teacher === a ? b : a;
      sessions[id + "s" + i] = { kind: "pair", pairId: id, teacher, learners: [learner], subject: pairs[id].teach[teacher], topic, code: "000000", createdAt: D(daysAgo), expiresAt: D(daysAgo) + 3600000, checkins: [learner] };
    });
  };
  pr("p1", kavya, rahul, "25CST303", "25CST301", 20, [[17, kavya, "Stacks and queues"], [10, rahul, "Graph colouring"], [3, kavya, "Linked lists"]]);
  pr("p2", meera, arun, "25CST305", "25CST301", 26, [[21, meera, "Processes and threads"], [11, arun, "Recurrence relations"]]);
  pr("p3", imran, ravi, "25CSI302", "25CST303", 30, [[25, ravi, "Trees"], [16, imran, "K-maps"], [2, ravi, "Graphs"]]);
  pr("p4", arjun, divya, "25EET301", "25EET303", 12, [[8, divya, "Mesh analysis"], [1, arjun, "Laplace transforms"]]);

  const circles = {
    c1: { host: meera, subject: "25CST305", topic: "CPU scheduling algorithms", when: at(2, 16), place: "Room 204", seats: 6, members: [sneha, arun, rahul, pooja], status: "open", createdAt: D(3) },
    c2: { host: vikas, subject: "25CST301", topic: "Graph theory problems", when: at(3, 13), place: "Library", seats: 6, members: [meera, kavya, divya, imran, pooja], status: "open", createdAt: D(2) },
    c3: { host: ravi, subject: "25PLT15A", topic: "Loops and lists in Python", when: at(-9, 15), place: "Room 110", seats: 5, members: [nikhil, kiran, imran], status: "done", createdAt: D(12) }
  };
  sessions.c3s = { kind: "circle", circleId: "c3", teacher: ravi, learners: [nikhil, kiran, imran], subject: "25PLT15A", topic: "Loops and lists in Python", code: "000000", createdAt: D(9), expiresAt: D(9) + 3600000, checkins: [nikhil, kiran, imran] };

  const doubts = {
    d1: { author: kavya, anon: false, subject: "25CST301", title: "How do I check if a graph is bipartite?", body: "I keep getting confused with odd cycles.", createdAt: D(5), helpfulAnswer: "a1", answerCount: 2 },
    d2: { author: rahul, anon: true, subject: "25CST303", title: "Why does my linked list lose the first node after insertion?", body: "I insert at the head but the old first node disappears.", createdAt: D(1), helpfulAnswer: null, answerCount: 0 },
    d3: { author: nikhil, anon: false, subject: "25PLT15A", title: "What is the difference between = and == in Python?", body: "", createdAt: D(2), helpfulAnswer: null, answerCount: 1 },
    d4: { author: arun, anon: false, subject: "25CST305", title: "What is the difference between a process and a thread?", body: "", createdAt: D(9), helpfulAnswer: "a4", answerCount: 1 }
  };
  const answers = {
    a1: { doubtId: "d1", author: vikas, body: "Try to colour it with two colours using BFS. If two neighbours get the same colour, it has an odd cycle and is not bipartite.", createdAt: D(5) },
    a2: { doubtId: "d1", author: sneha, body: "A graph is bipartite exactly when it has no odd-length cycle.", createdAt: D(4) },
    a3: { doubtId: "d3", author: ravi, body: "= assigns a value. == compares two values.", createdAt: D(2) },
    a4: { doubtId: "d4", author: meera, body: "A process has its own memory. Threads inside one process share that memory, so switching between them is cheaper.", createdAt: D(9) }
  };
  // A second college, to show that colleges never see each other
  const rn1 = st("r1", "Ananya", "1RN24CS201", "CSE", 3, { teach: ["25CST301"], learn: ["25CST303"], q: { "25CST303": 30 } }, [], 1, 6, "rnsit");
  const rn2 = st("r2", "Varun", "1RN24CS202", "CSE", 3, { teach: ["25CST303"], learn: ["25CST301"], q: { "25CST301": 35 } }, [], 0, 6, "rnsit");
  st("r3", "Shreya", "1RN26CS203", "CSE", 1, { teach: [], learn: ["25PLT15A"], q: { "25PLT15A": 25 } }, [], 0, 3, "rnsit");
  st("r4", "Rohan", "1RN24CS204", "CSE", 3, { teach: ["25CST305"], learn: [] }, ["25PLT15A"], 2, 5, "rnsit");
  doubts.r1 = { college: "rnsit", author: rn1, anon: false, subject: "25CST303", title: "How do I reverse a linked list in place?", body: "", createdAt: D(1), helpfulAnswer: null, answerCount: 0 };
  circles.r1 = { college: "rnsit", host: rn2, subject: "25CST303", topic: "Trees and traversals", when: at(2, 15), place: "RNSIT Library", seats: 6, members: [rn1], status: "open", createdAt: D(1) };
  // Demo students for the other colleges
  const more = {
    bnmit: [["Kavitha", "1BN24CS301"], ["Sagar", "1BN24CS302"], ["Nisha", "1BN24CS303"], ["Pavan", "1BN23CS304"]],
    bmsce: [["Aditi", "1BM24CS401"], ["Karthik", "1BM24CS402"], ["Megha", "1BM24CS403"], ["Suhas", "1BM23CS404"]],
    rvce: [["Ishaan", "1RV24CS501"], ["Diya", "1RV24CS502"], ["Tanvi", "1RV24CS503"], ["Abhay", "1RV23CS504"]]
  };
  for (const [col, list] of Object.entries(more)) {
    const [a1, a2, a3, a4] = list;
    st(col + "1", a1[0], a1[1], "CSE", 3, { teach: ["25CST301"], learn: ["25CST303"], q: { "25CST303": 30 } }, [], 1, 6, col);
    st(col + "2", a2[0], a2[1], "CSE", 3, { teach: ["25CST303"], learn: ["25CST301"], q: { "25CST301": 35 } }, [], 0, 6, col);
    st(col + "3", a3[0], a3[1], "CSE", 1, { teach: [], learn: ["25PLT15A"], q: { "25PLT15A": 25 } }, [], 0, 9, col);
    st(col + "4", a4[0], a4[1], "CSE", 3, { teach: ["25CST305"], learn: [] }, ["25PLT15A"], 2, 9, col);
  }
  // a finished earlier pair, to show improvement numbers on the dashboard
  pairs.p0 = {
    kind: "senior", members: [asha, nikhil], teach: { [asha]: "25PLT15A", [nikhil]: null }, status: "ended", endReason: "Both chose to end", endedAt: D(1),
    createdAt: D(45), accepted: { [asha]: true, [nikhil]: true }, approvedAt: D(44), roundStart: D(30), roundLen: 14, round: 2, votes: {},
    before: { [nikhil]: 20 }, after: { [nikhil]: 60 }, postDue: [], sessionCount: 5
  };
  pairs.p6 = {
    kind: "two-way", members: [kiran, nikhil], teach: { [kiran]: "25PLT15A", [nikhil]: "25EET13" }, status: "ended", endReason: "No session for 14 days", endedAt: D(20),
    createdAt: D(60), accepted: { [kiran]: true, [nikhil]: true }, approvedAt: D(58), roundStart: D(58), roundLen: 28, round: 1, votes: {},
    before: { [nikhil]: 25, [kiran]: 35 }, after: { [nikhil]: 35, [kiran]: 40 }, postDue: [], sessionCount: 2
  };
  const feedback = {
    f1: { pairId: "p0", from: nikhil, to: asha, stars: 5, comment: "Explained Python loops really well.", createdAt: D(1) },
    f2: { pairId: "p6", from: nikhil, to: kiran, stars: 3, comment: "Good when we met, but we couldn't find common free time.", createdAt: D(20) },
    f3: { pairId: "p6", from: kiran, to: nikhil, stars: 2, comment: "Missed two sessions.", createdAt: D(20) }
  };
  const out = { users, pairs, sessions, circles, doubts, answers, feedback, meta: { feedback_sjbit: { count: 3, total: 10 } }, notices: {
    n1: { text: "Welcome to SkillSwap! Choose your subjects and take the quick quiz so we can match you this week.", by: "SJBIT coordinators", createdAt: D(2) } } };
  for (const col of ["pairs", "sessions", "circles", "doubts", "answers", "feedback", "meta", "notices"])
    for (const d of Object.values(out[col])) if (!d.college) d.college = "sjbit";
  // Private parts kept apart from what classmates can read
  out.private = {}; out.codes = {}; out.doubtOwners = {};
  for (const [id, u] of Object.entries(users)) { out.private[id] = { college: u.college, email: u.email, usn: u.usn, quiz: u.quiz }; delete u.email; delete u.usn; delete u.quiz; delete u.credits; }
  for (const [id, s] of Object.entries(sessions)) { out.codes[id] = { college: s.college, teacher: s.teacher, code: s.code, expiresAt: s.expiresAt }; delete s.code; }
  for (const [id, d] of Object.entries(doubts)) { delete d.answerCount; if (d.anon) { out.doubtOwners[id] = { college: d.college, author: d.author }; d.author = null; } }
  const fb = {}; for (const f of Object.values(feedback)) fb[f.pairId + "_" + f.from] = f; out.feedback = fb;
  return out;
}

return { createStore, inc, union, removeFrom, COLS };
})();
// SkillSwap — screens and actions




let store;
const S = { auth: null, college: null, staff: null, trusted: false, request: null, approved: null, pwMode: null, pick: null, me: null, data: { users: [], pairs: [], sessions: [], circles: [], doubts: [], answers: [], feedback: [], meta: [], notices: [] }, reg: null, rejected: null, busy: false, adminQ: "" };
const $ = s => document.querySelector(s);
const esc = t => String(t == null ? "" : t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
const now = () => store.now();
const DAY = L.DAY;
// In demo mode, coordinator@<college domain> acts as that college's coordinator.
// Staff = people listed in js/config.js (owners) + people added on the Team page (saved in staff/<college>)
const staffList = k => S.college ? [...new Set((S.college[k] || []).concat(((S.staff || {})[k]) || []))] : [];
// Signed in with the college Microsoft account (or a verified email). SkillSwap-password
// accounts are "weak": they need a coordinator's approval and can never be staff.
const strongAuth = () => !!S.auth && (S.auth.provider !== "password" || !!S.auth.verified);
const isOwner = () => strongAuth() && !!S.college && (S.college.coordinators.includes(S.auth.email) || (store.demo && S.auth.email === "coordinator@" + S.college.domains[0]));
const isCoord = () => strongAuth() && !!S.college && (isOwner() || staffList("coordinators").includes(S.auth.email));
const isGuide = () => strongAuth() && !!S.college && (staffList("guides").includes(S.auth.email) || (store.demo && S.auth.email === "guide@" + S.college.domains[0]));
const isStaffEmail = e => staffList("coordinators").concat(staffList("guides")).includes(e) || (S.college && S.college.coordinators.includes(e));
const add = (col, d) => store.add(col, { ...d, college: S.college.id });
const PICK = "skillswap-college";
const savePick = id => { S.pick = id; try { id ? localStorage.setItem(PICK, id) : localStorage.removeItem(PICK); } catch (e) { } };
const readPick = () => { try { return localStorage.getItem(PICK); } catch (e) { return S.pick; } };
const isStaff = () => isCoord() || isGuide();
const user = id => S.data.users.find(u => u.id === id);
const nameOf = id => { const u = user(id); return u ? u.name : "Former student"; };
const initials = n => String(n || "?").split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase();
const avc = id => "av" + ([...String(id)].reduce((a, c) => a + c.charCodeAt(0), 0) % 5);
const avatar = (id, lg) => `<span class="avatar ${lg ? "lg" : ""} ${avc(id)}">${esc(initials(nameOf(id)))}</span>`;
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const fmtDate = ms => new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const fmtWhen = ms => new Date(ms).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const ago = ms => { const d = Math.floor((now() - ms) / DAY); return d <= 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`; };

const IC = {
  swap: '<path d="M7 7h11l-3-3"/><path d="M17 17H6l3 3"/>',
  home: '<path d="M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  pair: '<circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="10" r="2.5"/><path d="M3 20c0-3.5 2.7-6 6-6s6 2.5 6 6"/><path d="M15 20c0-2 1-4 3-4.5"/>',
  circle: '<circle cx="12" cy="7" r="3"/><circle cx="5" cy="15" r="2.5"/><circle cx="19" cy="15" r="2.5"/><path d="M9 21c0-2 1.3-4 3-4s3 2 3 4"/>',
  chat: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/>',
  chart: '<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  up: '<path d="M3 17 9 11l4 4 8-8"/><path d="M15 7h6v6"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'
};
const icon = (n, size = 18, color = "currentColor", w = 2) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[n]}</svg>`;

function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), 3200); }
function modal(html) { $("#modal").innerHTML = `<div class="modal-bg" data-act="close-modal-bg"><div class="modal glass fade" role="dialog" aria-modal="true">${html}</div></div>`; const f = $("#modal input, #modal textarea, #modal select"); if (f) f.focus(); }
function closeModal() { $("#modal").innerHTML = ""; }

// ---------------- data ----------------
async function load() {
  if (!S.auth || !S.college) { COLS.forEach(c => S.data[c] = []); S.data.feedback = []; S.data.requests = []; S.data.approved = []; S.me = null; S.staff = null; S.trusted = false; return; }
  const cid = S.college.id, uid = S.auth.uid;
  // A SkillSwap-password account sees nothing until a coordinator approves it
  S.approved = strongAuth() ? null : await store.get("approved", uid);
  S.trusted = strongAuth() || !!(S.approved && S.approved.email === S.auth.email);
  S.settings = await store.get("settings", cid);
  if (!S.trusted) {
    COLS.forEach(c => S.data[c] = []); S.data.feedback = []; S.me = null; S.staff = null;
    S.request = await store.get("requests", uid); return;
  }
  S.staff = await store.get("staff", cid);
  const res = await Promise.all(COLS.map(c => store.list(c, cid)));
  COLS.forEach((c, i) => S.data[c] = res[i]);
  const coord = isCoord();
  // Private parts: everyone gets their own; coordinators get all of their college
  const [priv, codes, owners, feedback] = await Promise.all([
    coord ? store.list("private", cid) : store.get("private", uid).then(p => p ? [p] : []),
    store.query("codes", cid, "teacher", uid),
    coord ? store.list("doubtOwners", cid) : store.query("doubtOwners", cid, "author", uid),
    isGuide() ? store.list("feedback", cid) : Promise.resolve([])
  ]);
  S.data.feedback = feedback;
  [S.data.requests, S.data.approved] = coord ? await Promise.all([store.list("requests", cid), store.list("approved", cid)]) : [[], []];
  S.data.log = isStaff() ? await store.list("log", cid) : [];
  const pm = Object.fromEntries(priv.map(p => [p.id, p]));
  S.data.users = S.data.users.map(u => pm[u.id] ? { ...u, email: pm[u.id].email, usn: pm[u.id].usn, quiz: pm[u.id].quiz || {}, signIn: pm[u.id].signIn } : { ...u, quiz: u.quiz || {} });
  const cm = Object.fromEntries(codes.map(c => [c.id, c]));
  S.data.sessions.forEach(s => { if (cm[s.id]) s.code = cm[s.id].code; });
  const om = Object.fromEntries(owners.map(o => [o.id, o.author]));
  S.data.doubts.forEach(d => { if (!d.author && om[d.id]) d.author = om[d.id]; d.answerCount = S.data.answers.filter(a => a.doubtId === d.id).length; });
  // Credits are counted from real activity, so nobody can add them by hand:
  // 1 per student who checked in to your session + 1 per answer marked helpful (+ coordinator adjustment)
  const cr = {};
  S.data.sessions.forEach(s => { cr[s.teacher] = (cr[s.teacher] || 0) + (s.checkins || []).length; });
  S.data.doubts.forEach(d => { const a = d.helpfulAnswer && S.data.answers.find(x => x.id === d.helpfulAnswer); if (a) cr[a.author] = (cr[a.author] || 0) + 1; });
  S.data.users.forEach(u => { u.credits = Math.max(0, (cr[u.id] || 0) + (u.creditAdj || 0)); });
  S.me = user(uid) || null;
}
// Own private data (email, USN, quiz). Older accounts may not have it yet.
async function updatePrivate(patch) {
  const id = S.auth.uid;
  if (!(await store.get("private", id))) await store.set("private", id, { college: S.college.id, email: S.auth.email, usn: S.auth.email.split("@")[0].toUpperCase(), quiz: {} });
  await store.update("private", id, patch);
}
async function refresh() { await load(); await maintain(); render(); }

// Close pairs with no session for 14 days (runs for the signed-in student's pair, or all pairs for staff)
async function maintain() {
  if (!S.auth || !S.college || !S.trusted) return;
  let changed = false;
  for (const p of S.data.pairs.filter(p => p.status === "active" && (isCoord() || p.members.includes(S.auth.uid)))) {
    const st = L.pairStatus(p, S.data.sessions, now());
    if (st.level === "inactive") { await endPair(p, `No session for ${RULES.inactiveDays} days`, null); changed = true; }
  }
  if (CONFIG.autoMatching && !staffList("coordinators").length && (S.me || isStaff())) {
    const made = L.runMatching(S.data.users, S.data.pairs, now());
    for (const p of made) await add("pairs", p);
    if (made.length) changed = true;
  }
  if (changed) await load();
}
async function endPair(p, reason, by) {
  await store.update("pairs", p.id, { status: "ended", endedAt: now(), endReason: reason, endedBy: by || null, postDue: L.learnersOf(p), votes: {} });
}
const myPair = () => S.me && L.activePairOf(S.me.id, S.data.pairs);
const partnerOf = (p, uid) => p.members.find(m => m !== uid);
function openSessionFor(p, uid) {
  return S.data.sessions.filter(s => s.kind === "pair" && s.pairId === p.id && s.expiresAt > now()).sort((a, b) => b.createdAt - a.createdAt)
    .find(s => s.teacher === uid || (s.learners.includes(uid) && !(s.checkins || []).includes(uid)));
}
function postDueForMe() { return S.me ? S.data.pairs.filter(p => p.status === "ended" && (p.postDue || []).includes(S.me.id)) : []; }

// ---------------- layout ----------------
function route() { return (location.hash || "#/").slice(1).split("/").filter(Boolean); }
function navLinks() {
  const r = route()[0] || "home";
  const items = [["home", "Dashboard", "home", "Home"], ["pair", "My pair", "pair", "Pair"], ["circles", "Study circles", "circle", "Circles"], ["doubts", "Doubts board", "chat", "Doubts"], ["leaderboard", "Contributors", "star", "Top"]];
  const links = S.me && S.trusted ? items : [];
  const staff = isStaff() ? [["coord", isCoord() ? "Admin" : "Guide view", "chart"]].concat(S.me ? [] : [["profile", "Profile", "user"]]) : [];
  return { links: links.concat(staff), r };
}
function layout(content) {
  const { links, r } = navLinks();
  const on = k => (k === r || (k === "doubts" && r === "doubt")) ? "on" : "";
  const demo = store.demo && !CONFIG.presentation ? `<div class="demo-banner">Demo mode: sample data saved only in this browser. Add your Firebase settings in <b>js/config.js</b> to go live.${S.auth ? ` · <button data-act="signout">Switch account</button>` : ""}</div>` : "";
  const header = `${demo}<header class="top"><div class="wrap">
    <a class="logo" href="#/${S.auth ? (isStaff() && !S.me ? "coord" : "home") : ""}"><span class="logo-mark">${icon("swap", 20, "#fff", 2.2)}</span>SkillSwap</a>${S.college ? `<span class="pill" title="${esc(S.college.name)}">${esc(S.college.short)}</span>` : ""}
    <nav class="nav" aria-label="Main">${links.map(([k, t]) => `<a class="${on(k)}" href="#/${k}">${t}</a>`).join("")}</nav>
    ${S.auth ? `<a class="me-chip" href="#/${S.me || isStaff() ? "profile" : "home"}" aria-label="Profile">${S.me ? `<span class="who" style="text-align:right"><b style="display:block;font-size:14px;color:var(--ink)">${esc(S.me.name)}</b><span class="tiny soft">${esc(S.me.branch)} · Sem ${S.me.sem}</span></span>${avatar(S.me.id)}` : isStaff() ? `<span class="who" style="text-align:right"><b style="display:block;font-size:14px;color:var(--ink)">${esc(staffName(S.auth.email))}</b><span class="tiny soft">${isCoord() ? "Coordinator" : "Guide"} · ${esc(S.college.short)}</span></span><span class="avatar">${esc(initials(staffName(S.auth.email)))}</span>` : `<span class="avatar">${esc(S.auth.email.slice(0, 2).toUpperCase())}</span>`}</a>`
      : `<a class="btn sm" href="#/signin">Sign in</a>`}
  </div></header>`;
  const tabs = S.me ? `<nav class="tabbar" aria-label="Main">${links.slice(0, 4).concat([["profile", "Me", "user", "Me"]]).map(([k, t, ic, sh]) => `<a class="${on(k)}" href="#/${k}">${icon(ic, 21)}${sh}</a>`).join("")}</nav>` : "";
  return header + content + tabs;
}
const page = inner => `<main class="page"><div class="wrap fade">${inner}</div></main>`;

// ---------------- landing ----------------
function vLanding() {
  return `<section class="hero"><div class="wrap grid" style="grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:56px">
    <div class="stack" style="gap:24px">
      <span class="pill" style="align-self:flex-start;font-size:14px;padding:7px 14px">● Peer mentoring for engineering colleges</span>
      <h1>Learn from your peers.<br><span style="color:var(--blue)">Grow together.</span></h1>
      <p class="muted" style="font-size:19px;line-height:1.65;max-width:540px">SkillSwap matches students by semester, branch and subject, so you can teach what you are good at and learn what you find difficult.</p>
      <div class="row"><a class="btn lg" href="#/signin">Sign in with college account ${icon("arrow")}</a><a class="btn lg ghost" href="#how">How it works</a></div>
      <div class="row small muted" style="gap:20px">${["Your college only", "Free for students", "Private by design"].map(t => `<span class="row" style="gap:6px">${icon("check", 16, "#1F9D6B", 2.4)}${t}</span>`).join("")}</div>
      <div class="row" style="gap:8px"><span class="small soft">Open to:</span>${CONFIG.colleges.map(c => `<span class="pill grey">${esc(c.short)}</span>`).join("")}</div>
    </div>
    <div class="hero-art" style="width:430px;position:relative;height:420px">
      <div class="glass card" style="position:absolute;left:0;top:0;width:380px">
        <div class="between"><h3>Your match</h3><span class="pill green">Approved</span></div>
        <div class="between" style="margin:18px 0">
          <div class="stack" style="align-items:center;gap:6px;width:120px"><span class="avatar lg">TK</span><b>Tejas</b><span class="tiny soft">teaches Data Structures</span></div>
          <span class="logo-mark" style="width:44px;height:44px;border-radius:50%">${icon("swap", 20, "#fff", 2.2)}</span>
          <div class="stack" style="align-items:center;gap:6px;width:120px"><span class="avatar lg av1">PS</span><b>Pooja</b><span class="tiny soft">teaches Maths III</span></div>
        </div>
        <div class="between small soft" style="margin-bottom:8px"><span>Week 2 of 4</span><span>4 sessions</span></div><div class="bar"><i style="width:50%"></i></div>
      </div>
      <div class="glass" style="position:absolute;right:0;top:250px;padding:16px 18px;display:flex;gap:12px;align-items:center"><span class="stat"><span class="ic" style="background:var(--green-bg);width:40px;height:40px;padding:0">${icon("check", 20, "#1F7A55", 2.4)}</span></span><div style="margin-left:-20px"><b>Session checked in</b><div class="small soft">+1 credit for Tejas</div></div></div>
      <div class="dark" style="position:absolute;left:10px;bottom:0;padding:18px 20px;width:220px"><div class="tiny" style="color:#9FB3E8;font-weight:600;letter-spacing:.6px">CONFIDENCE · DS</div><div class="display" style="font-size:32px;font-weight:800">2 → 4</div><div class="tiny" style="color:#9FB3E8">Self-rating out of 5</div></div>
    </div>
  </div></section>
  <section class="wrap stack" style="gap:28px;padding:40px 20px">
    <div><div class="eyebrow">Three ways to learn</div><h1 style="font-size:36px;margin-top:6px">Choose how you want to grow</h1></div>
    <div class="grid g3">
      ${[["pair", "Pair swap", "Two classmates from the same semester teach each other. Four weeks, extended by two if both agree. Seniors can volunteer to help too.", "#EEF2FD", "#2F4BC7"],
      ["circle", "Study circles", "A confident student hosts a short group session for up to six. Attendance is confirmed with a check-in code.", "#E4F6EE", "#1F7A55"],
      ["chat", "Doubts board", "Post a question anytime, anonymously if you prefer. Helpful answers earn the answerer a credit.", "#FFF4E0", "#B7791F"]]
      .map(([ic, t, d, bg, c]) => `<div class="glass card cardlift stack" style="gap:14px"><span class="stat" style="padding:0"><span class="ic" style="background:${bg}">${icon(ic, 24, c)}</span></span><h2>${t}</h2><p class="muted">${d}</p></div>`).join("")}
    </div>
  </section>
  <section id="how" class="wrap" style="padding:20px 20px 40px"><div class="dark" style="padding:44px">
    <div style="text-align:center;margin-bottom:34px"><div class="eyebrow" style="color:#9FB3E8">How it works</div><h1 style="font-size:34px;margin-top:6px">From sign-in to progress in four steps</h1></div>
    <div class="steps">${[["Sign in", "Use your college Microsoft account. No new password."], ["Rate your subjects", "Choose semester and branch, then rate each subject 1 to 5."], ["Get matched", "Paired with a classmate who is strong where you need help, and the reverse."], ["Meet and check in", "Enter the session code, earn credits and track progress."]]
      .map(([t, d], i) => `<div style="text-align:center"><div class="stepn" style="margin:0 auto 10px">${i + 1}</div><h3>${t}</h3><p class="small" style="color:#B7C4E6;margin-top:6px">${d}</p></div>`).join("")}</div>
  </div></section>
  <section class="wrap" style="padding:20px 20px 40px"><div class="glass card between" style="padding:40px;background:rgba(47,75,199,.9);color:#fff;border-color:rgba(255,255,255,.3)">
    <div><h1 style="font-size:32px">Ready to start learning together?</h1><p style="color:#D6DEFA;margin-top:6px">Sign in with your college account. It takes less than a minute.</p></div>
    <a class="btn lg white" href="#/signin">Get started</a></div></section>
  <footer class="foot"><div class="wrap between small"><span><b style="color:#fff;font-family:'Plus Jakarta Sans'">SkillSwap</b> · Community Project 25PRJS03 · SJB Institute of Technology</span><span>Supports SDG 4 · SDG 10 · SDG 17</span></div></footer>`;
}

// ---------------- sign in ----------------
function vSignin() {
  const pick = collegeById(S.pick);
  const err = S.rejected ? `<div class="notice red small">${icon("shield", 18, "#B42318")}<span>${S.rejected}</span></div>` : "";
  const left = `<div class="dark stack signin-hero" style="padding:44px;gap:20px;justify-content:center">
      <h1 style="font-size:38px;line-height:1.15">Every student can learn, and every student can teach.</h1>
      <p style="color:#B7C4E6;font-size:16px">A structured peer mentoring programme inside your own college, matched by semester, branch and subject.</p>
      ${["Only students of your college, nobody else", "Pair swaps, study circles and a doubts board", "Credits and recognition for helping others"].map(t => `<div class="row small" style="gap:10px">${icon("check", 16, "#7EE2B8", 2.6)}${t}</div>`).join("")}
    </div>`;
  if (!pick) return page(`<div class="grid g2" style="align-items:stretch;gap:28px;max-width:1000px;margin:0 auto">${left}
    <div class="glass card stack signin-box" style="padding:36px;gap:18px">
      <div><span class="pill">Step 1 of 2</span><h1 style="margin-top:10px">Choose your college</h1><p class="muted" style="margin-top:6px">You'll only see and be matched with students of your own college.</p></div>
      ${err}
      <div class="stack" style="gap:10px">${CONFIG.colleges.map(c => `<button class="btn ghost" style="height:auto;padding:14px 16px;justify-content:space-between;text-align:left" data-act="pick-college" data-id="${c.id}">
        <span class="row" style="gap:12px;flex-wrap:nowrap"><span class="avatar" style="width:42px;height:42px;font-size:12px">${esc(c.short.slice(0, 4))}</span><span><b style="display:block">${esc(c.short)}</b><span class="tiny soft" style="font-weight:400">${esc(c.name)}</span></span></span>
        <span class="tiny soft" style="font-weight:500">@${esc(c.domains[0])}</span></button>`).join("")}</div>
    </div></div>`);
  const dom = pick.domains[0];
  const demoList = store.demo ? `<div class="stack" style="gap:10px"><div class="between"><b>Demo accounts</b><span class="tiny soft">Click to sign in</span></div>
    <div class="stack" style="gap:6px;max-height:280px;overflow:auto">${store.demoAccounts().filter(a => a.college === pick.id).map(a => `<button class="btn ghost sm" style="justify-content:space-between;height:44px" data-act="demo-signin" data-email="${esc(a.email)}"><span>${esc(a.name)}</span><span class="tiny soft">${a.role === "guide" ? "guide" : a.team ? "coordinator" : `${esc(a.branch)} · Sem ${a.sem}`}</span></button>`).join("") || `<p class="small muted">No demo students here yet. Try a new one below.</p>`}</div>
    <form data-form="demo-email" class="stack" style="gap:8px"><label class="lbl" for="demoemail">Or try a new student</label><div class="row" style="flex-wrap:nowrap"><input id="demoemail" name="email" class="input" type="email" required placeholder="yourusn@${esc(dom)}"><button class="btn">Go</button></div></form></div>` : "";
  return page(`<div class="grid g2" style="align-items:stretch;gap:28px;max-width:1000px;margin:0 auto">${left}
    <div class="glass card stack signin-box" style="padding:36px;gap:18px">
      <div class="between"><span class="pill">Step 2 of 2 · ${esc(pick.short)}</span><button class="btn ghost sm" data-act="change-college">Change college</button></div>
      <div><h1>Sign in</h1><p class="muted" style="margin-top:6px">Use your <b>@${esc(dom)}</b> college account. You don't need a new password.</p></div>
      ${err}
      ${/FBAN|FBAV|Instagram|WhatsApp|Line\/|; wv\)/i.test(navigator.userAgent) ? `<div class="notice amber small">${icon("shield", 18)}<span>You opened this link inside another app. If sign-in doesn't work, tap <b>⋮</b> or <b>Share</b> and choose <b>Open in Chrome</b> (or Safari).</span></div>` : ""}
      ${store.demo && !CONFIG.presentation ? demoList : `<button class="btn lg block" data-act="signin-ms">${icon("lock", 19)} Sign in with Microsoft</button>
      <p class="small soft" style="text-align:center;margin-top:-6px">Use your college Office 365 account (the one you use for Outlook and Teams).</p>`}
      ${pwBox(dom)}
      <div class="notice blue small">${icon("shield", 18, "#2F4BC7")}<span>Only @${esc(dom)} accounts can join ${esc(pick.short)}. We never store your phone number, address or photo.</span></div>
    </div></div>`);
}
// "No Microsoft password?" option: a SkillSwap password, approved by a coordinator
function pwBox(dom) {
  if (!S.pwMode) return `<button class="btn ghost block" data-act="pw-mode" data-m="in">No Microsoft password? Use a SkillSwap password</button>`;
  const up = S.pwMode === "up";
  return `<div class="tint stack" style="gap:12px">
    <div class="between"><b>${up ? "Create a SkillSwap password" : "Sign in with your SkillSwap password"}</b><button class="btn ghost sm" data-act="pw-mode" data-m="">Close</button></div>
    ${up ? `<p class="small muted">For students who can't use their college Microsoft account. A coordinator checks your USN before you can use SkillSwap.</p>` : ""}
    <form data-form="${up ? "pw-up" : "pw-in"}" class="stack" style="gap:10px">
      <div><label class="lbl" for="pwemail">College email</label><input id="pwemail" name="email" class="input" type="email" required autocomplete="username" placeholder="${esc(((collegeById(S.pick) || {}).studentEmail || {}).example || "yourusn").toLowerCase()}@${esc(dom)}"></div>
      <div><label class="lbl" for="pwpass">${up ? "New password" : "Password"}</label><input id="pwpass" name="pw" class="input" type="password" required minlength="${up ? 8 : 1}" autocomplete="${up ? "new-password" : "current-password"}"></div>
      ${up ? `<div><label class="lbl" for="pwpass2">Type the password again</label><input id="pwpass2" name="pw2" class="input" type="password" required autocomplete="new-password"></div>
      <p class="tiny soft">At least 8 characters, with letters and numbers. Don't use your USN or a password you use elsewhere.</p>` : ""}
      <button class="btn block">${up ? "Create account" : "Sign in"}</button></form>
    <div class="between small">${up ? `<a href="#" data-act="pw-mode" data-m="in">I already have a SkillSwap password</a>` : `<a href="#" data-act="pw-mode" data-m="up">Create a SkillSwap password</a><a href="#" data-act="pw-forgot">Forgot password?</a>`}</div></div>`;
}
// Is this a student email in the college's format? (only checked for SkillSwap-password accounts)
function studentEmailProblem(email) {
  const c = collegeOf(email), rule = c && c.studentEmail;
  if (!rule) return null;
  const id = email.split("@")[0].toLowerCase();
  const m = /^adm([0-9]{2})([a-z]{3,5})([0-9]{3,5})$/.exec(id);
  if (!m) return `Use your student email: ADM, then your year, branch and number, for example ${rule.example}@${c.domains[0]}.`;
  if (!rule.years.includes(m[1])) return `Only students who joined in 20${rule.years.join(" or 20")} can sign up with a SkillSwap password right now.`;
  return null;
}
function checkNewPassword(email, pw, pw2) {
  if (pw !== pw2) return "The two passwords don't match.";
  if (pw.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return "Use both letters and numbers.";
  const usn = email.split("@")[0].toLowerCase();
  if (pw.toLowerCase().includes(usn) || usn.includes(pw.toLowerCase())) return "Don't use your USN in your password.";
  if (/^(12345678|password1|qwerty12|abcd1234)/i.test(pw)) return "That password is too easy to guess.";
  return null;
}

// ---------------- waiting for approval (SkillSwap-password accounts) ----------------
function vPending() {
  const r = S.request, usn = S.auth.email.split("@")[0].toUpperCase();
  const head = `<div><span class="pill amber">Waiting for approval</span><h1 style="margin-top:10px">Almost there</h1><p class="muted">You signed in with a SkillSwap password. To keep SkillSwap for real ${esc(S.college.short)} students only, a coordinator must check your USN first.</p></div>`;
  let body;
  if (!r) body = `<form data-form="request-access" class="glass card stack" style="gap:16px"><h2>Tell the coordinators who you are</h2>
      <div><label class="lbl" for="qname">Your name</label><input id="qname" name="name" class="input" required maxlength="60" placeholder="As on your ID card"></div>
      <div class="grid g2"><div><label class="lbl" for="qbranch">Branch</label><select id="qbranch" name="branch" class="input" required><option value="">Choose…</option>${BRANCHES.map(b => `<option>${b}</option>`).join("")}</select></div>
      <div><label class="lbl" for="qsem">Semester</label><select id="qsem" name="sem" class="input" required><option value="">Choose…</option>${SEMS.map(x => `<option value="${x}">Semester ${x}</option>`).join("")}</select></div></div>
      <p class="small soft">USN: <b>${esc(usn)}</b> (from your email)</p>
      <button class="btn" style="align-self:flex-start">Send request</button></form>`;
  else if (r.status === "rejected") body = `<div class="notice red">${icon("shield", 19)}<span><b>Your request was not approved.</b> If this is a mistake, meet a coordinator with your ID card.</span></div>`;
  else body = `<div class="glass card stack" style="gap:12px"><h2>Request sent</h2><p class="muted">Show your ID card (USN <b>${esc(usn)}</b>) to one of the SkillSwap coordinators. Once they approve you, you can choose your subjects.</p>
      <div class="row"><button class="btn" data-act="check-again">Check again</button></div></div>`;
  return page(`<div class="stack" style="max-width:680px;margin:0 auto;gap:20px">${head}${body}<button class="btn ghost" style="align-self:flex-start" data-act="signout">Sign out</button></div>`);
}
function vAdminLog() {
  const all = (S.data.log || []).slice().sort((a, b) => b.at - a.at);
  const who = [...new Set(all.map(l => l.by))];
  const f = S.logBy || "", q = (S.logQ || "").toLowerCase();
  const list = all.filter(l => (!f || l.by === f) && (!q || [l.action, l.target, l.details].join(" ").toLowerCase().includes(q)));
  const nameBy = e => e === "auto" ? "Automatic (switch on)" : staffName(e);
  return `<div class="stack" style="gap:16px">
    <p class="muted">Every action taken by coordinators is recorded here: who did it, what, and when. Entries can't be changed or deleted.</p>
    <form data-form="log-filter" class="row" style="gap:10px;flex-wrap:wrap"><label class="lbl" for="lgby" style="margin:0">Coordinator</label>
      <select id="lgby" name="by" class="input" style="width:auto"><option value="">Everyone</option>${who.map(e => `<option value="${esc(e)}" ${f === e ? "selected" : ""}>${esc(nameBy(e))}</option>`).join("")}</select>
      <input name="q" class="input" style="width:280px;max-width:100%" value="${esc(S.logQ || "")}" placeholder="Search actions or names" aria-label="Search the log"><button class="btn">Show</button></form>
    <div class="glass tablebox"><table class="t"><thead><tr><th scope="col" style="width:16%">When</th><th scope="col" style="width:20%">Who</th><th scope="col" style="width:22%">What</th><th scope="col">Details</th></tr></thead><tbody>
      ${list.slice(0, 300).map(l => `<tr><td class="small">${esc(fmtWhen(l.at))}</td><td class="small"><b>${esc(nameBy(l.by))}</b>${l.by !== "auto" ? `<div class="tiny soft">${esc(l.by)}</div>` : ""}</td><td class="small"><b>${esc(l.action)}</b></td><td class="small">${esc(l.target)}${l.details ? `<div class="tiny soft">${esc(l.details)}</div>` : ""}</td></tr>`).join("") || `<tr><td colspan="4" class="empty">Nothing recorded yet.</td></tr>`}
    </tbody></table></div>
    ${list.length > 300 ? `<p class="small soft">Showing the latest 300 of ${list.length}.</p>` : ""}
    <div class="row"><button class="btn ghost" data-act="export-log">Download log (CSV)</button></div></div>`;
}
function vAdminApprovals() {
  const req = (S.data.requests || []).slice().sort((a, b) => (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) || a.createdAt - b.createdAt);
  const appr = (S.data.approved || []).slice().sort((a, b) => b.at - a.at);
  return `<div class="stack" style="gap:16px">
    <div class="glass card between" style="gap:14px"><div><b>Automatic approval: ${S.settings && S.settings.autoApprove ? `<span style="color:var(--green)">ON</span>` : "OFF"}</b><div class="small muted">${S.settings && S.settings.autoApprove ? "New students with a correct student email are approved about 2 seconds after they send their details. Switch it off to check each student yourself." : "Each new student waits until a coordinator approves them."}</div></div>
      <button class="btn ${S.settings && S.settings.autoApprove ? "danger" : "ghost"}" data-act="admin-auto" data-v="${S.settings && S.settings.autoApprove ? "" : "1"}">${S.settings && S.settings.autoApprove ? "Switch off" : "Switch on"}</button></div>
    <div class="notice amber small">${icon("shield", 18)}<span><b>Before you approve:</b> check the student's ID card or USN in person. Approve only if the name and USN match the email. Never approve a staff email.</span></div>
    <div class="glass tablebox"><table class="t"><thead><tr><th scope="col" style="width:26%">Student</th><th scope="col" style="width:30%">Email</th><th scope="col" style="width:14%">Branch / Sem</th><th scope="col" style="width:12%">Asked</th><th scope="col" style="width:18%">Actions</th></tr></thead><tbody>
      ${req.map(r => `<tr><th scope="row">${esc(r.name)}<div class="tiny soft" style="font-weight:400">USN ${esc(r.usn)}</div></th><td class="small">${esc(r.email)}</td><td>${esc(r.branch)} · ${esc(r.sem)}</td><td class="small soft">${ago(r.createdAt)}</td>
        <td>${r.status === "rejected" ? `<div class="row" style="gap:6px"><span class="pill grey">Rejected</span><button class="btn ghost sm" data-act="admin-clear-request" data-id="${r.id}">Allow to ask again</button></div>`
          : studentEmailProblem(r.email) ? `<span class="pill red">Not a student email</span> <button class="btn ghost sm" data-act="admin-reject" data-id="${r.id}">Reject</button>`
          : isStaffEmail(r.email) ? `<span class="pill red">Staff email: don't approve</span> <button class="btn ghost sm" data-act="admin-reject" data-id="${r.id}">Reject</button>`
          : `<div class="row" style="gap:6px"><button class="btn sm" data-act="admin-approve" data-id="${r.id}">Approve</button><button class="btn ghost sm" data-act="admin-reject" data-id="${r.id}">Reject</button></div>`}</td></tr>`).join("") || `<tr><td colspan="5" class="empty">No one is waiting for approval.</td></tr>`}
    </tbody></table></div>
    <div class="glass card stack" style="gap:6px"><h2>Approved password accounts (${appr.length})</h2><p class="small muted">If someone was approved by mistake, remove their approval: they lose access straight away.</p>
      ${appr.map(a => `<div class="list-item between" style="gap:10px"><span><b class="small">${esc(a.name || a.email)}</b><span class="tiny soft" style="display:block">${esc(a.email)} · ${a.by === "auto" ? "approved automatically" : "approved by " + esc(staffName(a.by || ""))} ${a.at ? ago(a.at) : ""}</span></span><button class="btn ghost sm" data-act="admin-revoke" data-id="${a.id}">Remove approval</button></div>`).join("") || `<p class="small muted">None yet.</p>`}</div>
    <details class="glass card"><summary style="cursor:pointer"><b>A student forgot their SkillSwap password, or someone made an account with their email</b></summary>
      <ol class="small muted" style="line-height:1.8;margin-top:10px"><li>The person who manages Firebase opens <b>Firebase → Authentication → Users</b>, searches the email and chooses <b>Delete account</b>.</li><li>Here, remove their approval (and remove the old profile on the Students tab if needed).</li><li>The student can now sign up again, or sign in with Microsoft if they have that password.</li></ol></details>
  </div>`;
}

// Offline version: account chooser instead of the Microsoft/Google window
function accountChooser(via) {
  const pick = collegeById(S.pick), dom = pick.domains[0];
  const list = store.demoAccounts().filter(a => a.college === pick.id);
  modal(`<div class="stack" style="gap:14px"><div class="between"><h2>Choose your account</h2><button class="btn ghost sm" data-act="close-modal">Cancel</button></div>
    <p class="small muted">Continue to SkillSwap ${esc(pick.short)} with ${via}. Accounts signed in on this device:</p>
    <div class="stack" style="gap:6px;max-height:340px;overflow:auto">${list.map(a => `<button class="btn ghost" style="height:auto;padding:10px 14px;justify-content:flex-start;gap:12px;text-align:left" data-act="choose-account" data-email="${esc(a.email)}">
      <span class="avatar" style="width:36px;height:36px;font-size:13px">${esc(initials(a.name.replace(/\(.*\)/, "")))}</span><span><b style="display:block">${esc(a.name.replace(/ \((demo|guide|team \/ coordinator)\)/, ""))}</b><span class="tiny soft" style="font-weight:400">${esc(a.email)}</span></span></button>`).join("")}</div>
    <form data-form="email-link" class="stack" style="gap:8px"><label class="lbl" for="useother">Use another account</label><div class="row" style="flex-wrap:nowrap"><input id="useother" name="email" class="input" type="email" required placeholder="yourusn@${esc(dom)}"><button class="btn">Next</button></div></form></div>`);
}

// Check a signed-in email against the college the student picked
function wrongCollege(email) {
  const c = collegeOf(email);
  if (!c) return `<b>${esc(email)}</b> is not an account of a listed college.`;
  const pick = collegeById(readPick());
  if (pick && pick.id !== c.id) return `<b>${esc(email)}</b> is a ${esc(c.short)} account, but you chose ${esc(pick.short)}. Choose ${esc(c.short)} or use your @${esc(pick.domains[0])} account.`;
  return null;
}

// ---------------- registration ----------------
function vRegister() {
  const a = S.approved || {};
  const d = S.reg || (S.reg = { step: 1, name: a.name || "", branch: a.branch || "", sem: a.sem || "", consent: false });
  const staffNote = "";
  if (d.step === 1) return page(`<div class="stack" style="max-width:680px;margin:0 auto;gap:20px">${staffNote}
    <div><div class="between"><span class="pill">Step 1 of 3</span><span class="small soft">${esc(S.auth.email)} · <a href="#" data-act="signout">Not you? Sign out</a></span></div><h1 style="margin-top:10px">Welcome to SkillSwap</h1><p class="muted">Tell us your semester and branch so we can show the right subjects.</p></div>
    <form data-form="reg1" class="glass card stack" style="gap:18px">
      <div><label class="lbl" for="rname">Your name</label><input id="rname" name="name" class="input" required maxlength="60" value="${esc(d.name)}" placeholder="As you'd like classmates to see it"></div>
      <div class="grid g2"><div><label class="lbl" for="rbranch">Branch</label><select id="rbranch" name="branch" class="input" required><option value="">Choose…</option>${BRANCHES.map(b => `<option ${d.branch === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div><label class="lbl" for="rsem">Semester</label><select id="rsem" name="sem" class="input" required><option value="">Choose…</option>${SEMS.map(s => `<option value="${s}" ${+d.sem === s ? "selected" : ""}>Semester ${s}</option>`).join("")}</select></div></div>
      <div class="tint stack" style="gap:10px"><b>Before you join</b>
        <ul class="small muted" style="margin:0;padding-left:18px;line-height:1.7"><li>We store your name, college email, branch, semester, the subjects you choose and your quiz answers.</li><li>Only students and coordinators of ${esc(S.college.name)} can see you. Other colleges never see your data.</li><li>Classmates see only your name, branch, semester and subjects. Your email, USN and quiz answers are seen only by you and the coordinators.</li><li>Ratings you give a partner are seen only by you and the project guide.</li><li>You can hide yourself from Top contributors, and leave and delete your data anytime.</li></ul>
        <label class="check"><input type="checkbox" name="consent" required ${d.consent ? "checked" : ""}><span>I agree to take part in SkillSwap and to the use of my data as described above.</span></label></div>
      <div class="row" style="justify-content:flex-end"><button class="btn">Continue ${icon("arrow")}</button></div>
    </form></div>`);
  const subs = currentSubjects(d.branch, +d.sem), earlier = earlierSubjects(d.branch, +d.sem);
  if (!d.chosen) return page(`<div class="stack" style="max-width:820px;margin:0 auto;gap:20px">
    <div><span class="pill">Step 2 of 3</span><h1 style="margin-top:10px">What do you want to learn and teach?</h1><p class="muted">For each subject, choose <b>Want to learn</b>, <b>Can teach</b> or leave it. Pick <b>at least one to learn and at least one to teach</b>: SkillSwap is a two-way swap. You'll be paired with a classmate who can teach what you want to learn.</p></div>
    <form data-form="reg-choose" class="stack" style="gap:14px">
      ${subs.length ? `<div class="glass card stack" style="gap:4px">${chooseRows(subs, [], [])}</div>` : `<div class="glass card empty">No subjects are listed yet for ${esc(d.branch)} semester ${esc(d.sem)}.</div>`}
      ${earlier.length ? volunteerBox(earlier, []) : ""}
      <div class="between"><button type="button" class="btn ghost" data-act="reg-back">Back</button><button class="btn">Continue ${icon("arrow")}</button></div>
    </form></div>`);
  return page(`<div class="stack" style="max-width:820px;margin:0 auto;gap:20px">
    <div><span class="pill">Step 3 of 3</span><h1 style="margin-top:10px">Quick check: where are you now?</h1><p class="muted">Answer honestly for each subject you want to learn. 1 = not at all, 5 = yes, fully. You'll answer the same questions when your pair ends, so we can measure your progress.</p></div>
    <form data-form="reg2" class="stack" style="gap:16px">${quizCards(d.learn)}
      <div class="between"><button type="button" class="btn ghost" data-act="reg-back">Back</button><button class="btn lg">Finish registration</button></div>
    </form></div>`);
}
// "I can ..." -> "Can you ...?"
function asQuestion(t) { return t.replace(/^I can /, "Can you ").replace(/\bmy\b/g, "your").replace(/\bI\b/g, "you").replace(/\.$/, "?"); }
function chooseRows(subs, learn, teach) {
  return subs.map(s => { const v = learn.includes(s.id) ? "learn" : teach.includes(s.id) ? "teach" : "none";
    return `<div class="list-item between" style="gap:10px;flex-wrap:wrap"><span style="flex:1;min-width:200px"><b>${esc(s.name)}</b> <span class="tiny soft">${esc(s.id)}</span></span>
      <div class="scale" role="radiogroup" aria-label="${esc(s.name)}" style="min-width:330px">${[["learn", "Want to learn"], ["teach", "Can teach"], ["none", "Skip"]].map(([k, t]) => `<label><input type="radio" name="c_${s.id}" value="${k}" ${v === k ? "checked" : ""}><span style="font-size:13px;padding:0 6px">${t}</span></label>`).join("")}</div></div>`; }).join("");
}
function volunteerBox(earlier, checked) {
  return `<div class="glass card stack" style="gap:12px"><div><div class="between"><h3>Volunteer to help juniors</h3><span class="pill grey">Optional</span></div><p class="small muted">You'll be paired with a classmate from your semester. If you're also willing to help a 1st-semester junior, tick subjects you could teach. Juniors get a volunteer only when no classmate is available for them.</p></div>
    <div class="grid g2" style="gap:8px">${earlier.map(s => `<label class="check tint" style="padding:10px 12px"><input type="checkbox" name="help" value="${s.id}" ${checked.includes(s.id) ? "checked" : ""}><span>${esc(s.name)} <span class="tiny soft">· Sem ${s.sem}</span></span></label>`).join("")}</div></div>`;
}
function quizCards(ids) {
  return ids.map(sid => `<fieldset class="glass card stack" style="gap:14px;border:1px solid var(--glass-line);margin:0">
    <legend style="position:absolute;left:-9999px">${esc(subjectName(sid))}</legend>
    <div class="between"><h3>${esc(subjectName(sid))}</h3><span class="pill">5 questions</span></div>
    ${quizFor(sid).map((t, i) => `<div class="stack" style="gap:8px"><span class="small" style="font-weight:600">${i + 1}. ${esc(asQuestion(t))}</span>
      <div class="scale" role="radiogroup" aria-label="Question ${i + 1}">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="q_${sid}_${i}" value="${n}" required><span>${n}</span></label>`).join("")}</div></div>`).join("")}
    <div class="between tiny soft"><span>1 = not at all</span><span>5 = yes, fully</span></div></fieldset>`).join("");
}
function readQuiz(f, sid) { return quizScore(quizFor(sid).map((_, i) => +f.get(`q_${sid}_${i}`))); }
// Every student must pick at least one subject to learn and at least one to teach
function needBoth(learn, teach, help) {
  const t = teach.length + (help || []).length;
  if (!learn.length && !t) throw new Error("Choose at least one subject under Want to learn and at least one under Can teach.");
  if (!learn.length) throw new Error("Choose at least one subject under Want to learn.");
  if (!t) throw new Error("Choose at least one subject under Can teach.");
}
function readChoices(f, subs) {
  const learn = [], teach = [];
  subs.forEach(s => { const v = f.get("c_" + s.id); if (v === "learn") learn.push(s.id); if (v === "teach") teach.push(s.id); });
  return { learn, teach };
}

// ---------------- student home ----------------
function vHome() {
  const me = S.me, p = myPair();
  const sessionsTaught = S.data.sessions.filter(s => s.teacher === me.id && (s.checkins || []).length).length;
  const attended = S.data.sessions.filter(s => (s.checkins || []).includes(me.id)).length;
  const answered = S.data.answers.filter(a => a.author === me.id).length;
  const notices = [];
  if (p && p.status === "proposed" && !p.accepted[me.id]) notices.push(["blue", "pair", `You have a new match with <b>${esc(nameOf(partnerOf(p, me.id)))}</b>. <a href="#/pair">Review and accept</a>.`]);
  if (p && p.status === "proposed" && p.accepted[me.id]) notices.push(["blue", "pair", `Waiting for ${esc(nameOf(partnerOf(p, me.id)))} to accept your match.`]);
  if (p && p.status === "active") {
    const st = L.pairStatus(p, S.data.sessions, now());
    if (st.voteDue && !(p.votes || {})[me.id]) notices.push(["amber", "cal", `Your pair period is over. <a href="#/pair">Choose Continue or End</a>.`]);
    if (st.level === "remind") notices.push(["red", "cal", `No session for ${st.quiet} days. Meet soon, or the pair closes after ${RULES.inactiveDays} days.`]);
    else if (st.level === "quiet") notices.push(["amber", "cal", `It's been ${st.quiet} days since your last session.`]);
    const open = openSessionFor(p, me.id);
    if (open && open.teacher !== me.id) notices.push(["green", "check", `${esc(nameOf(open.teacher))} started a session. <a href="#/pair">Enter the check-in code</a>.`]);
  }
  postDueForMe().forEach(() => notices.push(["amber", "up", `Your pair has ended. <a href="#/pair">Take the after-quiz</a> to see your progress.`]));
  const circle = S.data.circles.filter(c => c.status === "open" && (c.members.includes(me.id) || c.host === me.id)).sort((a, b) => a.when - b.when)[0];
  const openCircleCode = S.data.circles.find(c => c.status === "open" && c.members.includes(me.id) && S.data.sessions.some(s => s.kind === "circle" && s.circleId === c.id && s.expiresAt > now() && !(s.checkins || []).includes(me.id)));
  if (openCircleCode) notices.push(["green", "circle", `The "${esc(openCircleCode.topic)}" circle has started. <a href="#/circles">Check in</a>.`]);
  const doubts = S.data.doubts.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 3);
  const hour = new Date(now()).getHours();
  return page(`<div class="stack" style="gap:24px">
    <div class="between"><div><h1>Good ${hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}, ${esc(me.name.split(" ")[0])}</h1><p class="muted">${p && p.status === "active" ? `Paired with ${esc(nameOf(partnerOf(p, me.id)))}.` : "Here's what's happening on SkillSwap."}</p></div>
      <a class="btn" href="#/doubts/ask">${icon("plus", 17, "#fff", 2.4)} Ask a doubt</a></div>
    ${S.data.notices.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 3).map(n => `<div class="notice blue">${icon("mail", 19)}<span><b>Announcement</b> · ${esc(n.text)} <span class="tiny soft">· ${esc(n.by || "Coordinators")}, ${ago(n.createdAt)}</span></span></div>`).join("")}
    ${notices.map(([c, ic, t]) => `<div class="notice ${c}">${icon(ic, 19)}<span>${t}</span></div>`).join("")}
    <div class="grid g4">
      ${stat("star", "#FFF4E0", "#B7791F", "Credits", me.credits || 0)}${stat("cal", "#EEF2FD", "#2F4BC7", "Sessions attended", attended)}
      ${stat("up", "#E4F6EE", "#1F7A55", "Sessions taught", sessionsTaught)}${stat("chat", "#FCE8EC", "#A3324B", "Doubts answered", answered)}
    </div>
    <div class="grid main-side">
      <div class="glass card stack">${pairCardSummary(p)}</div>
      <div class="stack" style="gap:20px">
        <div class="glass card"><div class="between" style="margin-bottom:6px"><h2>Latest doubts</h2><a class="small" href="#/doubts">View all</a></div>
          ${doubts.length ? doubts.map(d => `<a class="list-item" style="display:block;color:inherit" href="#/doubt/${d.id}"><b class="small" style="display:block">${esc(d.title)}</b><span class="tiny ${d.answerCount ? "soft" : ""}" style="${d.answerCount ? "" : "color:var(--amber);font-weight:600"}">${esc(subjectName(d.subject))} · ${d.answerCount ? plural(d.answerCount, "answer") : "Unanswered · earn 1 credit"}</span></a>`).join("") : `<p class="empty">No doubts yet.</p>`}
        </div>
        <div class="dark card stack" style="gap:8px">${circle ? `<span class="tiny" style="color:#9FB3E8;font-weight:600;letter-spacing:.8px">YOUR NEXT STUDY CIRCLE</span><h2>${esc(circle.topic)}</h2><span class="small muted">${esc(fmtWhen(circle.when))} · ${esc(circle.place)} · ${circle.members.length} of ${circle.seats} seats</span><a class="btn white sm" style="align-self:flex-start;margin-top:6px" href="#/circles">Open circles</a>`
      : `<span class="tiny" style="color:#9FB3E8;font-weight:600;letter-spacing:.8px">STUDY CIRCLES</span><h2>Join or host a group session</h2><span class="small muted">Up to ${RULES.circleMax} students, before exams.</span><a class="btn white sm" style="align-self:flex-start;margin-top:6px" href="#/circles">Browse circles</a>`}</div>
      </div>
    </div></div>`);
}
const stat = (ic, bg, c, label, val) => `<div class="glass stat cardlift"><span class="ic" style="background:${bg}">${icon(ic, 22, c)}</span><div><span class="small soft">${label}</span><b>${esc(val)}</b></div></div>`;
function pairCardSummary(p) {
  const me = S.me;
  if (!p) {
    const n = L.needs(me), s = L.strengths(me);
    return `<h2>My pair</h2><div class="tint stack" style="gap:8px"><b>You're in the matching pool</b><span class="small muted">We look for a classmate from your semester first. If none is free after ${RULES.seniorAfterDays} days, a volunteer senior may be offered. You'll get a notice to accept your match.</span></div>
      <div class="grid g2"><div><div class="small soft">You can help with</div><div class="row" style="gap:6px;margin-top:6px">${s.length ? s.map(x => `<span class="pill green">${esc(subjectName(x))}</span>`).join("") : `<span class="small muted">None yet</span>`}</div></div>
      <div><div class="small soft">You'd like help with</div><div class="row" style="gap:6px;margin-top:6px">${n.length ? n.map(x => `<span class="pill amber">${esc(subjectName(x))}</span>`).join("") : `<span class="small muted">None</span>`}</div></div></div>
      ${!n.length && !s.length ? `<p class="small muted">Tip: you haven't chosen any subject to learn or teach yet. <a href="#/profile">Choose subjects</a>.</p>` : ""}`;
  }
  const other = partnerOf(p, me.id), st = L.pairStatus(p, S.data.sessions, now());
  const youTeach = p.teach[me.id], theyTeach = p.teach[other];
  return `<div class="between"><h2>My pair</h2>${p.status === "proposed" ? `<span class="pill amber">Awaiting acceptance</span>` : `<span class="pill">${esc(L.roundLabel(p, st))}</span>`}</div>
    <div class="tint row" style="flex-wrap:nowrap;gap:14px">${avatar(other, true)}<div style="flex:1"><b>${esc(nameOf(other))} · ${esc(user(other)?.branch || "")}, Sem ${esc(user(other)?.sem || "")}</b><div class="small muted">${teachLine(youTeach, theyTeach)}</div></div>${levelPill(p, st)}</div>
    ${p.status === "active" ? `<div><div class="between small soft" style="margin-bottom:8px"><span>${st.daysLeft} days left in this period</span><span>${plural(st.sessions, "session")} checked in</span></div><div class="bar"><i style="width:${Math.round(st.progress * 100)}%"></i></div></div>` : ""}
    <a class="btn" style="align-self:flex-start" href="#/pair">Open my pair ${icon("arrow")}</a>`;
}
const teachLine = (y, t) => [y ? `You teach <b style="color:var(--ink)">${esc(subjectName(y))}</b>` : "", t ? `${y ? "they" : "They"} teach <b style="color:var(--ink)">${esc(subjectName(t))}</b>` : ""].filter(Boolean).join(" · ");
function levelPill(p, st) {
  if (p.status !== "active") return "";
  return st.level === "ok" ? `<span class="pill green">Active</span>` : st.level === "quiet" ? `<span class="pill amber">Quiet ${st.quiet} days</span>` : `<span class="pill red">No session ${st.quiet} days</span>`;
}

// ---------------- my pair ----------------
function vPair() {
  const me = S.me, p = myPair(), due = postDueForMe();
  const past = S.data.pairs.filter(x => x.status === "ended" && x.members.includes(me.id)).sort((a, b) => b.endedAt - a.endedAt);
  let main = "";
  if (due.length) main += due.map(postForm).join("");
  if (!p) main += `<div class="glass card stack">${pairCardSummary(null)}</div>`;
  else if (p.status === "proposed") {
    const other = partnerOf(p, me.id);
    main += `<div class="glass card stack"><div class="between"><h2>New match</h2><span class="pill amber">${p.kind === "senior" ? "Volunteer senior" : "Classmate swap"}</span></div>
      <div class="tint row" style="flex-wrap:nowrap;gap:14px">${avatar(other, true)}<div><b>${esc(nameOf(other))} · ${esc(user(other)?.branch || "")}, Sem ${esc(user(other)?.sem || "")}</b><div class="small muted">${teachLine(p.teach[me.id], p.teach[other])}</div></div></div>
      <p class="small muted">If you both accept, your pair runs for ${RULES.firstDays / 7} weeks. Meet at least once a week and check in with a code.</p>
      ${p.accepted[me.id] ? `<div class="notice blue small">You accepted. Waiting for ${esc(nameOf(other))}.</div>` : `<div class="row"><button class="btn" data-act="accept-pair" data-id="${p.id}">Accept match</button><button class="btn ghost" data-act="decline-pair" data-id="${p.id}">Decline</button></div>`}</div>`;
  } else main += activePair(p);
  return page(`<div class="stack" style="gap:24px"><div><h1>My pair</h1><p class="muted">You're paired with a classmate from your semester. Pairs run for ${RULES.firstDays / 7} weeks, then +${RULES.extraDays / 7} weeks each time you both choose Continue.</p></div>
    ${main}
    ${past.length ? `<div class="glass card"><h2 style="margin-bottom:6px">Past pairs</h2>${past.map(x => `<div class="list-item between"><span><b>${esc(nameOf(partnerOf(x, me.id)))}</b> <span class="small soft">· ${teachLine(x.teach[me.id], x.teach[partnerOf(x, me.id)])}</span></span><span class="small soft">${esc(x.endReason || "Ended")} · ${fmtDate(x.endedAt)}</span></div>`).join("")}</div>` : ""}
  </div>`);
}
function activePair(p) {
  const me = S.me, other = partnerOf(p, me.id), st = L.pairStatus(p, S.data.sessions, now());
  const open = openSessionFor(p, me.id);
  const iTeach = !!p.teach[me.id], iLearn = !!p.teach[other];
  const hist = S.data.sessions.filter(s => s.kind === "pair" && s.pairId === p.id).sort((a, b) => b.createdAt - a.createdAt);
  const myVote = (p.votes || {})[me.id], theirVote = (p.votes || {})[other];
  let session = "";
  if (open && open.teacher === me.id) {
    const done = (open.checkins || []).includes(other);
    session = `<div class="tint stack" style="gap:10px;align-items:flex-start"><span class="small soft">Share this code with ${esc(nameOf(other))}</span><span class="codebox">${esc(open.code)}</span>
      <span class="small ${done ? "" : "soft"}" data-countdown="${open.expiresAt}">${done ? `${icon("check", 16, "#1F7A55", 2.4)} ${esc(nameOf(other))} checked in. +1 credit for you.` : `Waiting for check-in · valid for ${Math.max(1, Math.ceil((open.expiresAt - now()) / 60000))} more minutes`}</span>
      <span class="tiny soft">Topic: ${esc(open.topic)}</span></div>`;
  } else {
    session = `<div class="grid ${iTeach && iLearn ? "g2" : ""}" style="gap:16px">
      ${iTeach ? `<form data-form="start-session" class="tint stack" style="gap:10px"><input type="hidden" name="pairId" value="${p.id}"><b>I'm teaching today</b><span class="small muted">Start the session when you meet. A code appears for ${esc(nameOf(other))} to enter.</span>
        <label class="lbl" for="topic" style="margin:0">Topic</label><input id="topic" class="input" name="topic" required maxlength="80" placeholder="e.g. ${esc(subjectName(p.teach[me.id]))}: linked lists"><button class="btn">Start session</button></form>` : ""}
      ${iLearn ? `<form data-form="checkin" class="tint stack" style="gap:10px"><input type="hidden" name="pairId" value="${p.id}"><b>I'm learning today</b><span class="small muted">Enter the 6-digit code ${esc(nameOf(other))} shows you. It works for ${RULES.codeMinutes} minutes.</span>
        <label class="lbl" for="code" style="margin:0">Check-in code</label><input id="code" class="input code-input" name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required placeholder="______"><button class="btn">Check in</button></form>` : ""}
    </div>`;
  }
  const vote = st.voteDue ? `<div class="notice amber stack" style="gap:12px"><div><b>This period is complete.</b> Do you want to continue for ${RULES.extraDays / 7} more weeks?</div>
      ${myVote ? `<span class="small">You chose <b>${myVote === "continue" ? "Continue" : "End"}</b>. ${theirVote ? "" : `Waiting for ${esc(nameOf(other))}.`}</span>` : `<div class="row"><button class="btn sm" data-act="vote" data-id="${p.id}" data-v="continue">Continue +${RULES.extraDays / 7} weeks</button><button class="btn ghost sm" data-act="vote" data-id="${p.id}" data-v="end">End pair</button></div>`}</div>` : "";
  return `<div class="glass card stack" style="gap:20px">
    <div class="between"><h2>${esc(nameOf(other))}</h2><div class="row" style="gap:8px">${levelPill(p, st)}<span class="pill">${esc(L.roundLabel(p, st))}</span></div></div>
    <div class="tint row" style="flex-wrap:nowrap;gap:14px">${avatar(other, true)}<div style="flex:1"><b>${esc(user(other)?.branch || "")}, Semester ${esc(user(other)?.sem || "")}</b><div class="small muted">${teachLine(p.teach[me.id], p.teach[other])}</div></div></div>
    <div><div class="between small soft" style="margin-bottom:8px"><span>${st.daysLeft} days left in this period</span><span>Last session ${st.sessions ? ago(st.last) : "not yet"}</span></div><div class="bar"><i style="width:${Math.round(st.progress * 100)}%"></i></div></div>
    ${st.level === "remind" ? `<div class="notice red small">${icon("cal", 18)}<span>No session for ${st.quiet} days. The pair closes automatically after ${RULES.inactiveDays} days without a session.</span></div>` : ""}
    ${vote}
    <div><h3 style="margin-bottom:10px">Session check-in</h3>${session}</div>
    <div><h3 style="margin-bottom:4px">Sessions (${hist.filter(s => (s.checkins || []).length).length} checked in)</h3>
      ${hist.length ? hist.map(s => `<div class="list-item between small"><span><b>${esc(s.topic)}</b> <span class="soft">· taught by ${s.teacher === me.id ? "you" : esc(nameOf(s.teacher))}</span></span><span>${(s.checkins || []).length ? `<span class="pill green">Checked in</span>` : s.expiresAt > now() ? `<span class="pill">Open</span>` : `<span class="pill grey">Not checked in</span>`} <span class="soft">${fmtDate(s.createdAt)}</span></span></div>`).join("") : `<p class="small muted">No sessions yet.</p>`}</div>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost sm" data-act="end-early" data-id="${p.id}">End this pair early</button></div>
  </div>`;
}
function postForm(p) {
  const me = S.me, other = partnerOf(p, me.id), sid = L.learnsWhat(p, me.id), before = (p.before || {})[me.id];
  return `<form data-form="post" class="glass card stack" style="gap:16px"><input type="hidden" name="pairId" value="${p.id}">
    <div class="between"><h2>Your pair has ended: check your progress</h2><span class="pill amber">After quiz</span></div>
    <p class="small muted">Your pair with ${esc(nameOf(other))} has ended (${esc(p.endReason || "")}). Answer the same ${esc(subjectName(sid))} questions again.${typeof before === "number" ? ` Your score before was <b>${before}%</b>.` : ""}</p>
    ${quizCards([sid])}
    <div><label class="lbl">How helpful was ${esc(nameOf(other))}? <span class="soft">(only you and the guide see this)</span></label>
      <div class="scale" role="radiogroup">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="stars" value="${n}" required><span>${n}</span></label>`).join("")}</div></div>
    <div><label class="lbl" for="cm_${p.id}">Comment (optional)</label><textarea id="cm_${p.id}" name="comment" class="input" maxlength="300" placeholder="What helped most?"></textarea></div>
    <button class="btn" style="align-self:flex-start">Submit</button></form>`;
}

// ---------------- circles ----------------
function vCircles() {
  const me = S.me, mine = L.strengths(me);
  const open = S.data.circles.filter(c => c.status === "open").sort((a, b) => a.when - b.when);
  const done = S.data.circles.filter(c => c.status === "done").sort((a, b) => b.when - a.when).slice(0, 6);
  const card = c => {
    const isHost = c.host === me.id, joined = c.members.includes(me.id), full = c.members.length >= c.seats;
    const ses = S.data.sessions.filter(s => s.kind === "circle" && s.circleId === c.id).sort((a, b) => b.createdAt - a.createdAt)[0];
    const live = ses && ses.expiresAt > now();
    let actions = "";
    if (c.status === "open") {
      if (isHost) actions = live ? `<div class="tint stack" style="gap:6px"><span class="small soft">Check-in code · ${(ses.checkins || []).length} of ${c.members.length} checked in</span><span class="codebox" style="font-size:32px">${esc(ses.code)}</span></div><button class="btn ghost sm" data-act="circle-done" data-id="${c.id}">Mark as finished</button>`
        : `<div class="row"><button class="btn sm" data-act="circle-start" data-id="${c.id}" ${c.members.length ? "" : "disabled"}>Start session</button><button class="btn ghost sm" data-act="circle-cancel" data-id="${c.id}">Cancel circle</button></div>`;
      else if (joined) actions = live && !(ses.checkins || []).includes(me.id) ? `<form data-form="circle-checkin" class="row" style="flex-wrap:nowrap"><input type="hidden" name="id" value="${c.id}"><label for="cc_${c.id}" style="position:absolute;left:-9999px">Code</label><input id="cc_${c.id}" class="input code-input" name="code" maxlength="6" pattern="[0-9]{6}" required placeholder="______"><button class="btn">Check in</button></form>`
        : live ? `<span class="pill green">${icon("check", 14, "#1F7A55", 2.6)} Checked in</span>` : `<div class="row"><span class="pill green">You're in</span><button class="btn ghost sm" data-act="circle-leave" data-id="${c.id}">Leave</button></div>`;
      else actions = `<button class="btn sm" data-act="circle-join" data-id="${c.id}" ${full ? "disabled" : ""}>${full ? "Full" : "Join circle"}</button>`;
    }
    return `<div class="glass card stack cardlift" style="gap:12px"><div class="between"><span class="pill">${esc(subjectName(c.subject))}</span><span class="small soft">${c.members.length} of ${c.seats} seats</span></div>
      <h2>${esc(c.topic)}</h2><div class="small muted">${icon("cal", 15)} ${esc(fmtWhen(c.when))} · ${esc(c.place)}</div>
      <div class="row" style="gap:8px">${avatar(c.host)}<span class="small">Hosted by <b>${isHost ? "you" : esc(nameOf(c.host))}</b></span></div>${actions}</div>`;
  };
  const canHost = mine.length > 0;
  return page(`<div class="stack" style="gap:24px">
    <div class="between"><div><h1>Study circles</h1><p class="muted">Short group sessions for up to ${RULES.circleMax} students. The host earns 1 credit for each student who checks in.</p></div>
      ${canHost ? `<button class="btn" data-act="new-circle">${icon("plus", 17, "#fff", 2.4)} Host a circle</button>` : ""}</div>
    ${!canHost ? `<div class="notice blue small">${icon("star", 18)}<span>You can host a circle on any subject you chose as "Can teach" or volunteered to help juniors with. <a href="#/profile">Update your subjects</a>.</span></div>` : ""}
    ${open.length ? `<div class="grid g3">${open.map(card).join("")}</div>` : `<div class="glass card empty">No upcoming circles yet.${canHost ? " Be the first to host one!" : ""}</div>`}
    ${done.length ? `<div class="glass card"><h2 style="margin-bottom:6px">Recent circles</h2>${done.map(c => { const s = S.data.sessions.find(x => x.kind === "circle" && x.circleId === c.id); return `<div class="list-item between small"><span><b>${esc(c.topic)}</b> <span class="soft">· ${esc(nameOf(c.host))}</span></span><span class="soft">${s ? (s.checkins || []).length : 0} checked in · ${fmtDate(c.when)}</span></div>`; }).join("")}</div>` : ""}
  </div>`);
}
function circleForm() {
  const opts = L.strengths(S.me);
  const d = new Date(now() + 2 * DAY); d.setMinutes(0, 0, 0); d.setHours(16);
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  modal(`<form data-form="new-circle" class="stack" style="gap:14px"><h2>Host a study circle</h2>
    <div><label class="lbl" for="csub">Subject</label><select id="csub" name="subject" class="input" required>${opts.map(s => `<option value="${s}">${esc(subjectName(s))} (Sem ${subject(s)?.sem})</option>`).join("")}</select></div>
    <div><label class="lbl" for="ctopic">Topic</label><input id="ctopic" name="topic" class="input" required maxlength="80" placeholder="e.g. Inheritance in Java"></div>
    <div class="grid g2" style="gap:12px"><div><label class="lbl" for="cwhen">Date and time</label><input id="cwhen" name="when" type="datetime-local" class="input" required value="${local}"></div>
    <div><label class="lbl" for="cseats">Seats</label><select id="cseats" name="seats" class="input">${[2, 3, 4, 5, 6].map(n => `<option ${n === RULES.circleMax ? "selected" : ""}>${n}</option>`).join("")}</select></div></div>
    <div><label class="lbl" for="cplace">Place</label><input id="cplace" name="place" class="input" required maxlength="60" placeholder="e.g. Library, Room 204"></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="close-modal">Cancel</button><button class="btn">Create circle</button></div></form>`);
}

// ---------------- doubts ----------------
function vDoubts(filter) {
  const me = S.me;
  const subs = [...new Set(S.data.doubts.map(d => d.subject))];
  let list = S.data.doubts.slice().sort((a, b) => b.createdAt - a.createdAt);
  if (filter && filter !== "all") list = filter === "unanswered" ? list.filter(d => !d.answerCount) : list.filter(d => d.subject === filter);
  return page(`<div class="stack" style="gap:24px">
    <div class="between"><div><h1>Doubts board</h1><p class="muted">Ask anything about your subjects. Answer others and earn a credit when the asker marks your answer helpful.</p></div>
      <button class="btn" data-act="ask">${icon("plus", 17, "#fff", 2.4)} Ask a doubt</button></div>
    <div class="row" style="gap:8px">${[["all", "All"], ["unanswered", "Unanswered"]].concat(subs.map(s => [s, subjectName(s)])).map(([k, t]) => `<a class="pill ${(filter || "all") === k ? "" : "grey"}" style="font-size:13px;padding:7px 13px" href="#/doubts/${k}">${esc(t)}</a>`).join("")}</div>
    <div class="glass card">${list.length ? list.map(d => `<a class="list-item" style="display:flex;gap:14px;align-items:flex-start;color:inherit" href="#/doubt/${d.id}">
      ${d.anon || !user(d.author) ? `<span class="avatar" style="background:rgba(255,255,255,.8);color:var(--soft)">?</span>` : avatar(d.author)}
      <div style="flex:1"><b>${esc(d.title)}</b><div class="tiny soft">${esc(subjectName(d.subject))} · ${d.anon ? "Anonymous" : esc(nameOf(d.author))} · ${ago(d.createdAt)}</div></div>
      ${d.helpfulAnswer ? `<span class="pill green">Solved</span>` : d.answerCount ? `<span class="pill">${plural(d.answerCount, "answer")}</span>` : `<span class="pill amber">Unanswered</span>`}</a>`).join("") : `<p class="empty">No doubts here yet.</p>`}</div>
  </div>`);
}
function askForm() {
  const me = S.me;
  const subs = subjectsFor(me).concat(earlierSubjects(me.branch, me.sem));
  modal(`<form data-form="ask" class="stack" style="gap:14px"><h2>Ask a doubt</h2>
    <div><label class="lbl" for="dsub">Subject</label><select id="dsub" name="subject" class="input" required>${subs.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}</select></div>
    <div><label class="lbl" for="dtitle">Your question</label><input id="dtitle" name="title" class="input" required maxlength="140" placeholder="Keep it short and specific"></div>
    <div><label class="lbl" for="dbody">Details (optional)</label><textarea id="dbody" name="body" class="input" maxlength="1000" placeholder="What have you tried?"></textarea></div>
    <label class="check"><input type="checkbox" name="anon"><span>Post anonymously. Other students won't see your name.</span></label>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="close-modal">Cancel</button><button class="btn">Post doubt</button></div></form>`);
}
function vDoubt(id) {
  const me = S.me, d = S.data.doubts.find(x => x.id === id);
  if (!d) return page(`<div class="glass card empty">This doubt was not found. <a href="#/doubts">Back to the board</a></div>`);
  const ans = S.data.answers.filter(a => a.doubtId === id).sort((a, b) => (b.id === d.helpfulAnswer) - (a.id === d.helpfulAnswer) || a.createdAt - b.createdAt);
  const mine = d.author === me.id;
  return page(`<div class="stack" style="gap:20px;max-width:820px;margin:0 auto"><a class="small" href="#/doubts">← Doubts board</a>
    <div class="glass card stack" style="gap:12px"><div class="row" style="gap:8px"><span class="pill">${esc(subjectName(d.subject))}</span>${d.helpfulAnswer ? `<span class="pill green">Solved</span>` : ""}</div>
      <h1 style="font-size:26px">${esc(d.title)}</h1>${d.body ? `<p class="muted" style="white-space:pre-line">${esc(d.body)}</p>` : ""}
      <span class="small soft">Asked by ${mine ? "you" + (d.anon ? " (anonymously)" : "") : d.anon ? "Anonymous" : esc(nameOf(d.author))} · ${ago(d.createdAt)}</span></div>
    <h2>${plural(ans.length, "answer")}</h2>
    ${ans.map(a => `<div class="glass card stack" style="gap:10px;${a.id === d.helpfulAnswer ? "border-color:#7EE2B8" : ""}"><div class="between"><div class="row" style="gap:8px">${avatar(a.author)}<b class="small">${a.author === me.id ? "You" : esc(nameOf(a.author))}</b><span class="tiny soft">${ago(a.createdAt)}</span></div>
      ${a.id === d.helpfulAnswer ? `<span class="pill green">${icon("check", 14, "#1F7A55", 2.6)} Helpful</span>` : mine && !d.helpfulAnswer && a.author !== me.id ? `<button class="btn ghost sm" data-act="helpful" data-id="${a.id}">Mark as helpful</button>` : ""}</div>
      <p style="white-space:pre-line">${esc(a.body)}</p></div>`).join("")}
    ${!mine ? `<form data-form="answer" class="glass card stack" style="gap:12px"><input type="hidden" name="doubtId" value="${d.id}"><label class="lbl" for="abody">Your answer</label><textarea id="abody" name="body" class="input" required maxlength="1500" placeholder="Explain it the way you'd explain it to a friend"></textarea><button class="btn" style="align-self:flex-start">Post answer</button></form>` : ans.length && !d.helpfulAnswer ? `<p class="small muted">Mark the answer that helped you. Its author gets 1 credit.</p>` : ""}
  </div>`);
}

// ---------------- leaderboard ----------------
function vBoard() {
  const me = S.me;
  const list = S.data.users.filter(u => u.sem && !u.hideFromBoard).sort((a, b) => (b.credits || 0) - (a.credits || 0) || a.name.localeCompare(b.name));
  const rank = list.findIndex(u => u.id === me.id);
  return page(`<div class="stack" style="gap:24px;max-width:820px;margin:0 auto">
    <div><h1>Top contributors</h1><p class="muted">1 credit for each session taught, each circle check-in hosted and each helpful answer. ${RULES.perkCredits}+ credits gives priority in matching.</p></div>
    <div class="notice blue small">${icon("star", 18)}<span>${me.hideFromBoard ? "You are hidden from this list." : rank >= 0 ? `You are <b>#${rank + 1}</b> with ${plural(me.credits || 0, "credit")}.` : ""} <a href="#/profile">Change in profile</a>.</span></div>
    <div class="glass card">${list.slice(0, 25).map((u, i) => `<div class="list-item row" style="flex-wrap:nowrap;gap:14px;${u.id === me.id ? "background:rgba(47,75,199,.08);border-radius:14px;padding-left:10px;padding-right:10px" : ""}">
      <b class="display" style="width:28px;color:${i < 3 ? "#B7791F" : "var(--soft)"}">${i + 1}</b>${avatar(u.id)}<span style="flex:1"><b>${esc(u.name)}</b> <span class="tiny soft">· ${esc(u.branch)} Sem ${u.sem}</span></span><b>${plural(u.credits || 0, "credit")}</b></div>`).join("") || `<p class="empty">No one yet.</p>`}</div></div>`);
}

// ---------------- profile ----------------
function vProfile() {
  const me = S.me;
  return page(`<div class="stack" style="gap:24px;max-width:820px;margin:0 auto">
    <div class="between"><div class="row" style="gap:14px">${avatar(me.id, true)}<div><h1>${esc(me.name)}</h1><p class="small muted">${esc(me.email)} · ${esc(me.branch)} · Semester ${me.sem}</p></div></div><div class="row">${isStaff() ? `<a class="btn ghost" href="#/coord">${isCoord() ? "Coordinator" : "Guide view"}</a>` : ""}<a class="btn ghost" href="#/leaderboard">Top contributors</a><button class="btn ghost" data-act="signout">Sign out</button></div></div>
    <form data-form="my-subjects" class="stack" style="gap:14px"><div class="between"><h2>My subjects</h2><span class="small soft">${esc(me.branch)} · Semester ${me.sem}</span></div>
      <div class="glass card stack" style="gap:4px">${chooseRows(subjectsFor(me), me.learn || [], me.teach || [])}</div>
      ${earlierSubjects(me.branch, me.sem).length ? volunteerBox(earlierSubjects(me.branch, me.sem), me.helpWith || []) : ""}
      <button class="btn" style="align-self:flex-start">Save subjects</button></form>
    ${(() => { const pending = L.needs(me).filter(id => !(me.quiz || {})[id]); return pending.length ? `<form data-form="quiz-new" class="stack" style="gap:14px"><div class="notice amber">${icon("up", 18)}<span>Answer the quick quiz for your new subject${pending.length > 1 ? "s" : ""} so we can measure your progress.</span></div>${quizCards(pending)}<button class="btn" style="align-self:flex-start">Save quiz</button></form>` : ""; })()}
    ${Object.keys(me.quiz || {}).length ? `<div class="glass card"><h2 style="margin-bottom:6px">My progress</h2>${Object.entries(me.quiz).map(([sid, q]) => `<div class="list-item between small"><span><b>${esc(subjectName(sid))}</b></span><span>${q.before}%${typeof q.after === "number" ? ` → <b style="color:${q.after >= q.before ? "var(--green)" : "var(--red)"}">${q.after}%</b>` : ` <span class="soft">· after-quiz when your pair ends</span>`}</span></div>`).join("")}</div>` : ""}
    <form data-form="sem-branch" class="glass card grid g2" style="gap:12px"><div><label class="lbl" for="psem">Semester</label><select id="psem" name="sem" class="input">${SEMS.map(s => `<option value="${s}" ${me.sem === s ? "selected" : ""}>Semester ${s}</option>`).join("")}</select></div>
      <div><label class="lbl" for="pbr">Branch</label><select id="pbr" name="branch" class="input">${BRANCHES.map(b => `<option ${me.branch === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div style="grid-column:1/-1" class="between"><span class="tiny soft">Moved to a new semester? Change it here, then choose your new subjects.</span><button class="btn ghost sm">Update</button></div></form>
    <div class="glass card stack" style="gap:14px"><h2>Privacy</h2>
      <label class="check"><input type="checkbox" data-act="toggle-board" ${me.hideFromBoard ? "" : "checked"}><span>Show me on the Top contributors list</span></label>
      <p class="small muted">We store only your name, college email, branch, semester, subject choices, quiz answers and activity. No phone number, address or photo.</p>
      <div class="tint between"><div><b>Leave SkillSwap</b><div class="small muted">Ends your pair, removes you from circles and deletes your profile.</div></div><button class="btn danger sm" data-act="delete-me">Delete my data</button></div></div>
  </div>`);
}

// ---------------- coordinator / guide profile ----------------
function staffName(email) {
  const n = ((S.college && S.college.names) || {})[email] || ((S.staff && S.staff.names) || {})[email];
  if (n) return n;
  if (store.demo && email.startsWith("coordinator@")) return `${S.college.short} Coordinator`;
  if (store.demo && email.startsWith("guide@")) return `${S.college.short} Guide`;
  return email.split("@")[0].toUpperCase();
}
function vStaffProfile() {
  const c = S.college, email = S.auth.email, role = isCoord() ? "Coordinator" : "Guide";
  const people = (list, r) => list.map(e => `<div class="list-item row" style="flex-wrap:nowrap;gap:12px"><span class="avatar">${esc(initials(staffName(e)))}</span><span style="flex:1"><b>${esc(staffName(e))}</b>${e === email ? ` <span class="pill" style="margin-left:6px">You</span>` : ""}<div class="tiny soft">${esc(e)}</div></span><span class="small soft">${r}</span></div>`).join("");
  const coords = staffList("coordinators").length ? staffList("coordinators") : (isCoord() ? [email] : []);
  const reg = S.data.users.filter(u => u.sem).length;
  return page(`<div class="stack" style="gap:24px;max-width:820px;margin:0 auto">
    <div class="between"><div class="row" style="gap:14px"><span class="avatar lg">${esc(initials(staffName(email)))}</span><div><h1>${esc(staffName(email))}</h1><p class="small muted">${esc(email)}</p></div></div>
      <div class="row"><a class="btn ghost" href="#/coord">${isCoord() ? "Admin" : "Guide view"}</a><button class="btn ghost" data-act="signout">Sign out</button></div></div>
    <div class="grid g3">${stat("chart", "#EEF2FD", "#2F4BC7", "Role", role)}${stat("home", "#E4F6EE", "#1F7A55", "College", c.short)}${stat("user", "#FFF4E0", "#B7791F", "Students", reg)}</div>
    <div class="glass card stack" style="gap:10px"><h2>What you can do</h2>
      <ul class="small muted" style="margin:0;padding-left:18px;line-height:1.8">${isCoord()
        ? "<li>See the impact dashboard of " + esc(c.short) + " and download the report as CSV.</li><li>Run matching, create pairs yourself, end or cancel pairs.</li><li>Edit or remove students and adjust their credits.</li><li>Delete doubts, answers and study circles.</li><li>Post announcements and add or remove coordinators.</li><li>See the average partner rating, not individual ratings.</li>"
        : "<li>See the impact dashboard of " + esc(c.short) + ".</li><li>See individual partner ratings and comments, which students and coordinators can't see.</li>"}
      <li>You can't see any other college's data.</li></ul></div>
    <div class="glass card"><h2 style="margin-bottom:4px">${esc(c.short)} team</h2>${people(coords, "Coordinator")}${people(staffList("guides").length ? staffList("guides") : (isGuide() ? [email] : []), "Guide")}
      <p class="tiny soft" style="margin-top:10px">Add or remove team members on the Admin › Team page.</p></div>
  </div>`);
}

// ---------------- coordinator / guide ----------------
function vDashboard() {
  const D = S.data, t = now();
  const reg = D.users.filter(u => u.sem);
  const active = D.pairs.filter(p => p.status === "active"), proposed = D.pairs.filter(p => p.status === "proposed");
  const checked = D.sessions.filter(s => (s.checkins || []).length);
  const pairSes = checked.filter(s => s.kind === "pair").length, circleCheck = D.sessions.filter(s => s.kind === "circle").reduce((a, s) => a + (s.checkins || []).length, 0);
  const imp = L.improvement(D.pairs);
  const busy = new Set(D.pairs.filter(p => p.status === "active" || p.status === "proposed").flatMap(p => p.members));
  const fm = D.meta.find(m => m.id === "feedback_" + S.college.id) || { count: 0, total: 0 };
  const avgStars = fm.count ? (fm.total / fm.count).toFixed(1) : "–";
  const solved = D.doubts.filter(d => d.answerCount).length;
  const demoTools = store.demo && (!CONFIG.presentation || S.tools) ? `<div class="glass card stack" style="gap:12px"><div class="between"><h2>Demo tools</h2><span class="pill amber">Demo mode only</span></div>
    <p class="small muted">Move the clock forward to show reminders, the ${RULES.firstDays / 7}-week vote and auto-closing. Clock is +${store.clockOffsetDays()} days.</p>
    <div class="row"><button class="btn ghost sm" data-act="clock" data-d="1">+1 day</button><button class="btn ghost sm" data-act="clock" data-d="7">+7 days</button><button class="btn ghost sm" data-act="clock" data-d="-${store.clockOffsetDays()}">Reset clock</button><button class="btn danger sm" data-act="demo-reset">Reset all demo data</button></div></div>` : "";
  return (`<div class="stack" style="gap:24px">
    <div class="between"><div><h2>Impact dashboard</h2><p class="muted">${esc(S.college.name)} · participation, engagement and improvement</p></div>
      <div class="row">${isCoord() ? `<button class="btn ghost" data-act="check-activity">Check activity</button><button class="btn" data-act="run-matching">${icon("swap", 17, "#fff", 2.2)} Run matching</button>` : ""}</div></div>
    <div class="grid g4">${stat("user", "#EEF2FD", "#2F4BC7", "Students registered", reg.length)}${stat("pair", "#E4F6EE", "#1F7A55", "Active pairs", active.length)}
      ${stat("check", "#FFF4E0", "#B7791F", "Checked-in sessions", pairSes + circleCheck)}${stat("up", "#FCE8EC", "#A3324B", "Avg. quiz improvement", imp.gain == null ? "–" : (imp.gain >= 0 ? "+" : "") + Math.round(imp.gain) + "%")}</div>
    <div class="grid g2" style="align-items:start">
      <div class="glass card stack" style="gap:14px"><div class="between"><h2>Quiz score before → after</h2><span class="small soft">${plural(imp.count, "learner")}</span></div>
        ${imp.bySubject.length ? imp.bySubject.map(r => `<div><div class="between small" style="margin-bottom:6px"><span>${esc(subjectName(r.sid))} <span class="soft">(${r.n})</span></span><span class="soft">${Math.round(r.before)}% → ${Math.round(r.after)}%</span></div>
          <div class="bar" style="position:relative;height:10px"><i style="position:absolute;width:${r.after}%"></i><i style="position:absolute;width:${r.before}%;background:#A9B8EE"></i></div></div>`).join("") + `<div class="row tiny soft"><span class="row" style="gap:6px"><i style="width:10px;height:10px;border-radius:50%;background:#A9B8EE;display:inline-block"></i>Before</span><span class="row" style="gap:6px"><i style="width:10px;height:10px;border-radius:50%;background:var(--blue);display:inline-block"></i>After</span></div>` : `<p class="small muted">Appears when pairs end and learners answer the end questions.</p>`}</div>
      <div class="glass card stack" style="gap:10px"><h2>Engagement</h2>
        ${[["Pair sessions checked in", pairSes], ["Circle check-ins", circleCheck], ["Study circles held", D.circles.filter(c => c.status === "done").length], ["Doubts posted", D.doubts.length], ["Doubts answered", `${solved} of ${D.doubts.length}`], ["Answers given", D.answers.length], ["Avg. partner rating", `${avgStars} / 5`]].map(([k, v]) => `<div class="list-item between small"><span>${k}</span><b>${esc(v)}</b></div>`).join("")}</div>
    </div>
    ${demoTools}
    ${proposed.length ? `<div class="glass card"><h2 style="margin-bottom:6px">Waiting for students to accept (${proposed.length})</h2>${proposed.map(p => `<div class="list-item between small"><span><b>${p.members.map(nameOf).map(esc).join(p.kind === "senior" ? " → " : " ⇄ ")}</b> <span class="soft">· ${p.members.map(m => p.teach[m]).filter(Boolean).map(subjectName).map(esc).join(" ⇄ ")}</span></span><span class="soft">${p.members.filter(m => p.accepted[m]).length} of 2 accepted</span></div>`).join("")}</div>` : ""}
    <div class="glass card stack" style="gap:10px"><div class="between"><h2>Partner feedback</h2><span class="small soft">${isGuide() ? "Visible to the guide only" : "Team sees averages only"}</span></div>
      ${isGuide() ? (D.feedback.map(f => `<div class="list-item between small"><span><b>${esc(nameOf(f.from))}</b> rated <b>${esc(nameOf(f.to))}</b> ${f.comment ? `<span class="soft">· “${esc(f.comment)}”</span>` : ""}</span><b>${f.stars} / 5</b></div>`).join("") || `<p class="small muted">No feedback yet.</p>`)
      : `<p class="small">Average partner rating: <b>${avgStars} / 5</b> from ${plural(fm.count, "response")}.</p>`}</div>
    <div class="row"><button class="btn ghost" data-act="export">Download report (CSV)</button></div>
  </div>`);
}

// ---------------- admin (coordinators) ----------------
const TABS = () => isCoord()
  ? [["", "Dashboard", "chart"], ["approvals", "Approvals" + ((S.data.requests || []).filter(r => r.status === "pending").length ? ` (${S.data.requests.filter(r => r.status === "pending").length})` : ""), "lock"], ["students", "Students", "user"], ["pairs", "Pairs", "pair"], ["content", "Doubts & circles", "chat"], ["team", "Team & announcements", "shield"], ["log", "Activity log", "cal"]]
  : [["", "Dashboard", "chart"], ["log", "Activity log", "cal"], ["team", "Team & announcements", "shield"]];
const SHORT = { "": "Dashboard", approvals: "Approvals", students: "Students", pairs: "Pairs", content: "Doubts", team: "Team", log: "Log" };
function vCoord(tab) {
  tab = tab || "";
  if (!TABS().some(([k]) => k === tab)) tab = "";
  const body = tab === "log" ? vAdminLog() : tab === "approvals" ? vAdminApprovals() : tab === "students" ? vAdminStudents() : tab === "pairs" ? vAdminPairs() : tab === "content" ? vAdminContent() : tab === "team" ? vAdminTeam() : vDashboard();
  return page(`<div class="stack" style="gap:22px">
    <div class="between adm-head"><div><h1>${isCoord() ? "Admin" : "Guide view"}</h1><p class="muted">${esc(S.college.name)} · ${isCoord() ? "Coordinator" : "Guide"}: ${esc(staffName(S.auth.email))}</p></div>${!S.me ? `<button class="btn ghost" data-act="signout">Sign out</button>` : ""}</div>
    <nav class="adm-nav" aria-label="Admin sections">${TABS().map(([k, t, ic], i) => `<a class="adm-tile c${i % 7}${k === tab ? " on" : ""}" ${k === tab ? 'aria-current="page"' : ""} href="#/coord${k ? "/" + k : ""}"><span class="adm-ic">${icon(ic, 20)}</span><span class="adm-full">${t}</span><span class="adm-short">${SHORT[k] ?? t}${k === "approvals" && /\((\d+)\)/.test(t) ? ` <b class="adm-badge">${t.match(/\((\d+)\)/)[1]}</b>` : ""}</span></a>`).join("")}</nav>
    ${body}</div>`);
}
function vAdminStudents() {
  const D = S.data, q = S.adminQ.toLowerCase();
  const busy = new Set(D.pairs.filter(p => p.status === "active" || p.status === "proposed").flatMap(p => p.members));
  const all = D.users.filter(u => u.sem);
  const pwIds = new Set((D.approved || []).map(a => a.id));
  const how = u => (u.signIn || (pwIds.has(u.id) ? "password" : "microsoft")) === "password"
    ? `<span class="pill amber" style="margin-top:4px" title="Signed up with a SkillSwap password">Password${pwIds.has(u.id) ? "" : " · approval removed"}</span>`
    : `<span class="pill" style="margin-top:4px" title="Signs in with the college Microsoft account">Microsoft</span>`;
  const list = all.filter(u => !q || [u.name, u.email, u.usn, u.branch, "sem " + u.sem, u.signIn || (pwIds.has(u.id) ? "password" : "microsoft")].join(" ").toLowerCase().includes(q)).sort((a, b) => a.sem - b.sem || a.name.localeCompare(b.name));
  return `<div class="stack" style="gap:16px">
    <form data-form="admin-search" class="row" style="flex-wrap:nowrap;max-width:620px"><label for="aq" style="position:absolute;left:-9999px">Search students</label><input id="aq" name="q" class="input" value="${esc(S.adminQ)}" placeholder="Search by name, USN, email, branch, sem, or type password / microsoft"><button class="btn">Search</button>${S.adminQ ? `<button type="button" class="btn ghost" data-act="admin-clear">Clear</button>` : ""}</form>
    <p class="small muted">${plural(list.length, "student")}${q ? ` matching “${esc(S.adminQ)}”` : ""} of ${all.length}. Edit a student's details or credits, or remove them from SkillSwap.</p>
    <div class="glass tablebox"><table class="t"><thead><tr><th scope="col" style="width:24%">Student</th><th scope="col" style="width:11%">Branch / Sem</th><th scope="col" style="width:20%">Can teach</th><th scope="col" style="width:20%">Wants to learn</th><th scope="col" style="width:7%">Credits</th><th scope="col" style="width:18%">Actions</th></tr></thead><tbody>
      ${list.map(u => `<tr><th scope="row">${esc(u.name)}<div class="tiny soft" style="font-weight:400">${esc(u.usn || "")} · ${esc(u.email || "")}</div><div class="row" style="gap:4px">${how(u)}${busy.has(u.id) ? `<span class="pill green" style="margin-top:4px">In a pair</span>` : `<span class="pill grey" style="margin-top:4px">In pool</span>`}</div></th><td>${esc(u.branch)} · ${u.sem}</td><td class="small">${L.strengths(u).map(subjectName).map(esc).join(", ") || "–"}</td><td class="small">${L.needs(u).map(subjectName).map(esc).join(", ") || "–"}</td><td>${u.credits || 0}</td>
        <td><div class="row" style="gap:6px"><button class="btn ghost sm" data-act="admin-edit" data-id="${u.id}">Edit</button><button class="btn danger sm" data-act="admin-remove" data-id="${u.id}">Remove</button></div></td></tr>`).join("") || `<tr><td colspan="6" class="empty">No students found.</td></tr>`}
    </tbody></table></div></div>`;
}
function vAdminPairs() {
  const D = S.data, t = now();
  const order = { proposed: 0, active: 1, ended: 2, declined: 3 };
  const pairs = D.pairs.slice().sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || (b.createdAt || 0) - (a.createdAt || 0));
  const row = p => { const st = L.pairStatus(p, D.sessions, t);
    const status = p.status === "active" ? levelPill(p, st) : p.status === "proposed" ? `<span class="pill amber">Waiting · ${p.members.filter(m => (p.accepted || {})[m]).length} of 2 accepted</span>` : `<span class="pill grey">${esc(p.status === "declined" ? "Declined" : p.endReason || "Ended")}</span>`;
    const act = p.status === "active" ? `<button class="btn ghost sm" data-act="admin-end-pair" data-id="${p.id}">End pair</button>` : p.status === "proposed" ? `<button class="btn ghost sm" data-act="admin-cancel-pair" data-id="${p.id}">Cancel</button>` : "";
    return `<tr><th scope="row">${p.members.map(nameOf).map(esc).join(p.kind === "senior" ? " → " : " ⇄ ")}</th><td class="soft small">${p.members.map(m => p.teach[m]).filter(Boolean).map(subjectName).map(esc).join(" ⇄ ")}</td><td class="soft small">${p.status === "active" ? esc(L.roundLabel(p, st)) : p.status === "proposed" ? "Proposed " + fmtDate(p.createdAt) : "Ended " + fmtDate(p.endedAt || p.createdAt)}</td><td>${st.sessions}</td><td>${status}</td><td>${act}</td></tr>`; };
  return `<div class="stack" style="gap:16px">
    <div class="between"><p class="muted" style="max-width:640px">Run automatic matching, or pair two students yourself. You can end any pair, or cancel a match that students haven't accepted yet.</p>
      <div class="row"><button class="btn ghost" data-act="admin-new-pair">${icon("plus", 17)} Create pair</button><button class="btn" data-act="run-matching">${icon("swap", 17, "#fff", 2.2)} Run matching</button></div></div>
    <div class="glass tablebox"><table class="t"><thead><tr><th scope="col" style="width:26%">Pair</th><th scope="col" style="width:22%">Subjects</th><th scope="col" style="width:17%">Period</th><th scope="col" style="width:8%">Sessions</th><th scope="col" style="width:15%">Status</th><th scope="col" style="width:12%">Actions</th></tr></thead><tbody>
      ${pairs.map(row).join("") || `<tr><td colspan="6" class="empty">No pairs yet. Run matching when students have registered.</td></tr>`}
    </tbody></table></div></div>`;
}
function vAdminContent() {
  const D = S.data;
  const doubts = D.doubts.slice().sort((a, b) => b.createdAt - a.createdAt);
  const circles = D.circles.slice().sort((a, b) => b.when - a.when);
  return `<div class="grid g2" style="align-items:start">
    <div class="glass card stack" style="gap:6px"><div class="between"><h2>Doubts (${doubts.length})</h2><span class="small soft">Remove anything off-topic or rude</span></div>
      ${doubts.map(d => { const ans = D.answers.filter(a => a.doubtId === d.id); return `<details class="list-item"><summary class="between" style="cursor:pointer;gap:10px"><span><b class="small">${esc(d.title)}</b><span class="tiny soft" style="display:block">${esc(subjectName(d.subject))} · ${d.anon ? "Anonymous" + (d.author ? " (" + esc(nameOf(d.author)) + ")" : "") : esc(nameOf(d.author))} · ${ago(d.createdAt)} · ${plural(ans.length, "answer")}</span></span><button class="btn danger sm" data-act="admin-del-doubt" data-id="${d.id}">Delete</button></summary>
        ${d.body ? `<p class="small muted" style="margin:8px 0">${esc(d.body)}</p>` : ""}
        ${ans.map(a => `<div class="tint between small" style="margin-top:6px;gap:10px"><span><b>${esc(nameOf(a.author))}:</b> ${esc(a.body)}</span><button class="btn ghost sm" data-act="admin-del-answer" data-id="${a.id}">Delete</button></div>`).join("")}</details>`; }).join("") || `<p class="empty">No doubts yet.</p>`}</div>
    <div class="glass card stack" style="gap:6px"><div class="between"><h2>Study circles (${circles.length})</h2></div>
      ${circles.map(c => `<div class="list-item between" style="gap:10px"><span><b class="small">${esc(c.topic)}</b><span class="tiny soft" style="display:block">${esc(subjectName(c.subject))} · ${esc(nameOf(c.host))} · ${esc(fmtWhen(c.when))} · ${c.members.length}/${c.seats}</span></span>${c.status === "open" ? `<button class="btn danger sm" data-act="admin-del-circle" data-id="${c.id}">Cancel</button>` : `<span class="pill grey">Done</span>`}</div>`).join("") || `<p class="empty">No circles yet.</p>`}</div>
  </div>`;
}
function vAdminTeam() {
  const c = S.college, extra = S.staff || { coordinators: [], guides: [] };
  const person = (e, role, removable) => `<div class="list-item row" style="flex-wrap:nowrap;gap:12px"><span class="avatar">${esc(initials(staffName(e)))}</span><span style="flex:1"><b>${esc(staffName(e))}</b>${e === S.auth.email ? ` <span class="pill" style="margin-left:6px">You</span>` : ""}<div class="tiny soft">${esc(e)}</div></span>${removable ? `<button class="btn ghost sm" data-act="admin-del-staff" data-role="${role}" data-email="${esc(e)}">Remove</button>` : `<span class="tiny soft">Main ${role === "guides" ? "guide" : "coordinator"}</span>`}</div>`;
  const listOf = role => (c[role] || []).map(e => person(e, role, false)).join("") + ((extra[role] || []).filter(e => !(c[role] || []).includes(e)).map(e => person(e, role, role === "guides" ? isGuide() : isCoord())).join(""));
  const notices = S.data.notices.slice().sort((a, b) => b.createdAt - a.createdAt);
  const addForm = (role, label) => `<form data-form="admin-add-staff" class="stack" style="gap:8px;margin-top:10px"><input type="hidden" name="role" value="${role}"><b class="small">Add ${label}</b><div class="grid g2" style="gap:8px"><input class="input" name="name" maxlength="60" placeholder="Name" aria-label="Name"><input class="input" name="email" type="email" required placeholder="name@${esc(c.domains[0])}" aria-label="College email"></div><button class="btn ghost sm" style="align-self:flex-start">Add</button></form>`;
  return `<div class="grid g2" style="align-items:start">
    <div class="glass card stack" style="gap:12px"><h2>Announcements</h2><p class="small muted">Shown at the top of every student's home page.</p>
      ${isCoord() ? `<form data-form="admin-notice" class="stack" style="gap:8px"><label class="lbl" for="ntext">New announcement</label><textarea id="ntext" name="text" class="input" required maxlength="300" placeholder="e.g. Study circles this week are in the library, 4 pm."></textarea><button class="btn" style="align-self:flex-start">Post announcement</button></form>` : ""}
      ${notices.map(n => `<div class="list-item between" style="gap:10px"><span class="small">${esc(n.text)}<span class="tiny soft" style="display:block">${esc(n.by || "")} · ${ago(n.createdAt)}</span></span>${isCoord() ? `<button class="btn ghost sm" data-act="admin-del-notice" data-id="${n.id}">Delete</button>` : ""}</div>`).join("") || `<p class="small muted">No announcements yet.</p>`}</div>
    <div class="glass card stack" style="gap:4px"><h2>Coordinators</h2><p class="small muted">Coordinators run SkillSwap for ${esc(c.short)}: matching, students, pairs and content.</p>
      ${listOf("coordinators")}${isCoord() ? addForm("coordinators", "a coordinator") : ""}
      <h2 style="margin-top:18px">Guides</h2><p class="small muted">Guides see the dashboard and individual partner ratings. Only a guide can add another guide.</p>
      ${listOf("guides")}${isGuide() ? addForm("guides", "a guide") : ""}
      <p class="tiny soft" style="margin-top:10px">The main coordinators and guide are fixed for this project, so they can't be removed. People you add here can be removed anytime.</p></div>
  </div>`;
}
function adminEditForm(u) {
  modal(`<form data-form="admin-edit" class="stack" style="gap:14px"><input type="hidden" name="id" value="${u.id}"><h2>Edit student</h2><p class="small soft">${esc(u.usn || "")} · ${esc(u.email || "")}</p>
    <div><label class="lbl" for="en">Name</label><input id="en" name="name" class="input" required maxlength="60" value="${esc(u.name)}"></div>
    <div class="grid g2" style="gap:12px"><div><label class="lbl" for="eb">Branch</label><select id="eb" name="branch" class="input">${BRANCHES.map(b => `<option ${u.branch === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div><label class="lbl" for="es">Semester</label><select id="es" name="sem" class="input">${SEMS.map(x => `<option value="${x}" ${u.sem === x ? "selected" : ""}>Semester ${x}</option>`).join("")}</select></div></div>
    <div><label class="lbl" for="ec">Credit adjustment</label><input id="ec" name="adj" class="input" type="number" min="-100" max="100" value="${u.creditAdj || 0}"><span class="tiny soft">Added to the credits earned from sessions and answers (now ${u.credits || 0} in total). Use a negative number to take credits away.</span></div>
    <p class="tiny soft">Changing branch or semester clears the student's subjects, so they choose new ones.</p>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="close-modal">Cancel</button><button class="btn">Save</button></div></form>`);
}
function adminPairForm(step) {
  const busy = new Set(S.data.pairs.filter(p => p.status === "active" || p.status === "proposed").flatMap(p => p.members));
  const free = S.data.users.filter(u => u.sem && !busy.has(u.id)).sort((a, b) => a.sem - b.sem || a.name.localeCompare(b.name));
  const opt = u => `<option value="${u.id}">${esc(u.name)} · ${esc(u.branch)} sem ${u.sem}</option>`;
  if (!step) return modal(`<form data-form="admin-pair-1" class="stack" style="gap:14px"><h2>Create a pair</h2><p class="small muted">Only students who aren't in a pair are listed (${free.length}).</p>
    <div><label class="lbl" for="pa">Student A</label><select id="pa" name="a" class="input" required><option value="">Choose…</option>${free.map(opt).join("")}</select></div>
    <div><label class="lbl" for="pb">Student B</label><select id="pb" name="b" class="input" required><option value="">Choose…</option>${free.map(opt).join("")}</select></div>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="close-modal">Cancel</button><button class="btn">Next</button></div></form>`);
  const a = user(step.a), b = user(step.b);
  const subs = learner => subjectsFor(learner).concat(earlierSubjects(learner.branch, learner.sem));
  const sel = (name, teacher, learner, optional) => `<div><label class="lbl" for="${name}">${esc(teacher.name)} teaches ${esc(learner.name)}</label><select id="${name}" name="${name}" class="input" ${optional ? "" : "required"}>${optional ? `<option value="">Nothing (one-way pair)</option>` : `<option value="">Choose…</option>`}${subs(learner).map(x => `<option value="${x.id}" ${L.needs(learner).includes(x.id) && L.strengths(teacher).includes(x.id) ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></div>`;
  modal(`<form data-form="admin-pair-2" class="stack" style="gap:14px"><input type="hidden" name="a" value="${a.id}"><input type="hidden" name="b" value="${b.id}"><h2>${esc(a.name)} and ${esc(b.name)}</h2>
    ${sel("ta", a, b, false)}${sel("tb", b, a, true)}
    <p class="tiny soft">The pair starts right away (${RULES.firstDays / 7} weeks). Both students see it on their dashboard.</p>
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="close-modal">Cancel</button><button class="btn">Create pair</button></div></form>`);
}

// ---------------- render ----------------
function render() {
  const r = route(), app = $("#app");
  let view;
  if (!S.auth) view = r[0] === "signin" ? vSignin() : vLanding();
  else if (!S.trusted) view = vPending();
  else if (!S.me) view = isStaff() ? (r[0] === "profile" ? vStaffProfile() : vCoord(r[0] === "coord" ? r[1] : "")) : vRegister();   // coordinators never see student registration
  else switch (r[0]) {
    case "pair": view = vPair(); break;
    case "circles": view = vCircles(); break;
    case "doubts": view = vDoubts(r[1] === "ask" ? null : r[1]); break;
    case "doubt": view = vDoubt(r[1]); break;
    case "leaderboard": view = vBoard(); break;
    case "profile": view = vProfile(); break;
    case "coord": view = isStaff() ? vCoord(r[1]) : vHome(); break;
    default: view = vHome();
  }
  app.innerHTML = layout(view);
  labelTables(app);
  if (S.auth && S.me && r[0] === "doubts" && r[1] === "ask") { history.replaceState(null, "", "#/doubts"); askForm(); }
}

// On phones each table row is shown as a card; every cell gets its column name as a label.
function labelTables(root) {
  root.querySelectorAll("table.t").forEach(t => {
    const heads = [...t.querySelectorAll("thead th")].map(th => th.textContent.trim());
    t.querySelectorAll("tbody tr").forEach(tr => [...tr.children].forEach((c, i) => { if (heads[i] && !c.hasAttribute("colspan")) c.setAttribute("data-label", heads[i]); }));
  });
}

// ---------------- actions ----------------
async function guard(fn) {
  if (S.busy) return; S.busy = true;
  try { await fn(); } catch (e) { console.warn(e); toast(e.message && e.message.length < 140 ? e.message : "Something went wrong. Please try again."); }
  finally { S.busy = false; }
}
// A session and its secret code are saved together. Only the teacher can read the code.
async function startSession(d) {
  const cid = S.college.id, id = store.newId("sessions"), expiresAt = now() + RULES.codeMinutes * 60000;
  await store.batch([
    { op: "set", col: "sessions", id, data: { ...d, college: cid, teacher: S.me.id, createdAt: now(), expiresAt, checkins: [] } },
    { op: "set", col: "codes", id, data: { college: cid, teacher: S.me.id, code: L.makeCode(), expiresAt } }]);
}
// Check-in: the learner proves they know the code. On the live site the database rules
// compare it with the secret code, so it can't be skipped by editing the page.
async function secureCheckin(s, code, who) {
  const wrong = `That code doesn't match or has expired. Check it with your ${who}.`;
  if (!/^[0-9]{6}$/.test(code)) throw new Error("Enter the 6-digit code.");
  if (s.expiresAt < now()) throw new Error("This code has expired. Ask your " + who + " to start a new session.");
  if (store.demo) { const c = await store.get("codes", s.id); if (!c || c.code !== code) throw new Error(wrong); }
  try {
    await store.batch([
      { op: "set", col: "proofs", id: s.id + "_" + S.me.id, data: { college: S.college.id, session: s.id, uid: S.me.id, code } },
      { op: "update", col: "sessions", id: s.id, data: { checkins: union(S.me.id) } }]);
  } catch (e) { if (store.demo) throw e; console.warn(e); throw new Error(wrong); }
}
const A = {
  "close-modal": () => closeModal(),
  "close-modal-bg": (d, el, ev) => { if (ev.target === el) closeModal(); },
  "signin-ms": async () => { S.rejected = null; if (store.demo) return accountChooser("Microsoft"); await store.signInMicrosoft(); },
  "signin-google": async () => { S.rejected = null; if (store.demo) return accountChooser("Google"); await store.signInGoogle(collegeById(S.pick)?.domains[0]); },
  "pick-college": d => { S.rejected = null; savePick(d.id); render(); },
  "change-college": () => { S.rejected = null; savePick(null); render(); },
  "choose-account": async d => { closeModal(); await A["demo-signin"](d); },
  "demo-signin": async d => { const w = wrongCollege(d.email); if (w) { S.rejected = w; render(); return; } S.rejected = null; await store.demoSignIn(d.email); },
  signout: async () => { S.rejected = null; S.pwMode = null; S.reg = null; S.request = null; S.approved = null; S.logBy = ""; S.logQ = ""; S.adminQ = ""; await store.signOut(); location.hash = "#/"; },
  "reg-back": () => { if (S.reg.chosen) S.reg.chosen = false; else S.reg.step = 1; render(); },
  "accept-pair": async d => {
    const p0 = S.data.pairs.find(x => x.id === d.id), sid = p0 && L.learnsWhat(p0, S.me.id), q = sid && (S.me.quiz || {})[sid];
    await store.update("pairs", d.id, { ["accepted." + S.me.id]: true, ...(q && typeof q.before === "number" ? { ["before." + S.me.id]: q.before } : {}) });
    const p = await store.get("pairs", d.id);
    if (p.members.every(m => p.accepted[m])) { await store.update("pairs", d.id, { status: "active", approvedAt: now(), roundStart: now(), roundLen: RULES.firstDays, round: 1 }); toast("Match accepted. Your 4 weeks start now!"); }
    else toast("Accepted. Waiting for your partner.");
    await refresh();
  },
  "decline-pair": async d => { if (!confirm("Decline this match? You'll go back into the matching pool.")) return; await store.update("pairs", d.id, { status: "declined", declinedBy: S.me.id, endedAt: now() }); toast("Match declined."); await refresh(); },
  vote: async d => {
    await store.update("pairs", d.id, { ["votes." + S.me.id]: d.v });
    const p = { ...(await store.get("pairs", d.id)) };
    const vs = p.members.map(m => (p.votes || {})[m]);
    if (vs.includes("end")) { await endPair(p, "Chose to end after the period", null); toast("Pair ended. Please answer the end questions."); }
    else if (vs.every(v => v === "continue")) { await store.update("pairs", d.id, { round: inc(1), roundStart: now(), roundLen: RULES.extraDays, votes: {} }); toast(`Both chose Continue. ${RULES.extraDays / 7} more weeks added.`); }
    else toast("Saved. Waiting for your partner's choice.");
    await refresh();
  },
  "end-early": async d => {
    if (!confirm("End this pair now? Your partner will get a new partner first.")) return;
    const p = S.data.pairs.find(x => x.id === d.id); await endPair(p, `Ended early by ${S.me.name}`, S.me.id); toast("Pair ended."); location.hash = "#/pair"; await refresh();
  },
  "new-circle": () => circleForm(),
  "circle-join": async d => {
    const c = await store.get("circles", d.id);
    if (c.members.length >= c.seats) throw new Error("Sorry, this circle is full.");
    await store.update("circles", d.id, { members: union(S.me.id) }); toast("You joined the circle."); await refresh();
  },
  "circle-leave": async d => { await store.update("circles", d.id, { members: removeFrom(S.me.id) }); toast("You left the circle."); await refresh(); },
  "circle-cancel": async d => { if (!confirm("Cancel this circle?")) return; await store.remove("circles", d.id); toast("Circle cancelled."); await refresh(); },
  "circle-done": async d => { await store.update("circles", d.id, { status: "done" }); toast("Circle marked as finished."); await refresh(); },
  "circle-start": async d => {
    const c = S.data.circles.find(x => x.id === d.id);
    await startSession({ kind: "circle", circleId: c.id, learners: c.members, subject: c.subject, topic: c.topic });
    toast("Session started. Share the code with your circle."); await refresh();
  },
  ask: () => askForm(),
  helpful: async d => {
    const a = S.data.answers.find(x => x.id === d.id), doubt = S.data.doubts.find(x => x.id === a.doubtId);
    await store.update("doubts", doubt.id, { helpfulAnswer: a.id });
    toast(`Marked helpful. ${nameOf(a.author)} earned 1 credit.`); await refresh();
  },
  "toggle-board": async (d, el) => { await store.update("users", S.me.id, { hideFromBoard: !el.checked }); toast(el.checked ? "You're shown on Top contributors." : "You're hidden from Top contributors."); await refresh(); },
  "delete-me": () => modal(`<form data-form="delete-me" class="stack" style="gap:14px"><h2>Delete my data</h2><p class="small muted">This ends your pair, removes you from circles, hides your name on your doubts and deletes your profile. This can't be undone.</p>
    <label class="lbl" for="delc">Type DELETE to confirm</label><input id="delc" name="confirm" class="input" required autocomplete="off">
    <div class="row" style="justify-content:flex-end"><button type="button" class="btn ghost" data-act="close-modal">Cancel</button><button class="btn danger">Delete my data</button></div></form>`),
  "run-matching": async () => {
    const t = now();
    const recentlyLeft = new Set(S.data.pairs.filter(p => p.status === "ended" && p.endedBy && t - p.endedAt < 30 * DAY).flatMap(p => p.members.filter(m => m !== p.endedBy)));
    const users = S.data.users.map(u => ({ ...u, rematchFirst: recentlyLeft.has(u.id) }));
    const made = L.runMatching(users, S.data.pairs, t);
    for (const p of made) await add("pairs", p);
    await logAction("Ran matching", made.length ? `${made.length} new match${made.length === 1 ? "" : "es"}` : "no new matches", made.map(p => p.members.map(nameOf).join(" & ")).join("; ").slice(0, 300));
    toast(made.length ? `${(made.length === 1 ? "1 new match" : made.length + " new matches")} proposed. Students will see them on their dashboard.` : "No new matches possible right now.");
    await refresh();
  },
  "check-activity": async () => { const before = S.data.pairs.filter(p => p.status === "active").length; await load(); await maintain(); const after = S.data.pairs.filter(p => p.status === "active").length; await logAction("Checked activity", before - after ? `${before - after} inactive pair(s) closed` : "no pairs closed"); toast(before - after ? `${plural(before - after, "inactive pair")} closed.` : "All active pairs are within the rules."); render(); },
  export: () => exportCsv(),
  clock: async d => { store.shiftClock(+d.d); toast(`Clock moved ${d.d > 0 ? "+" + d.d : "back"} days.`); await refresh(); },
  "pw-mode": d => { S.pwMode = d.m || null; S.rejected = null; render(); const f = $("#pwemail"); if (f) f.focus(); },
  "pw-forgot": () => modal(`<div class="stack" style="gap:14px"><h2>Forgot your SkillSwap password?</h2>
    <p class="small muted">If you can open your college inbox (Outlook), we can email you a reset link. If you can't, ask a SkillSwap coordinator: they will remove your account so you can sign up again.</p>
    <form data-form="pw-reset" class="stack" style="gap:8px"><label class="lbl" for="rsemail">College email</label><input id="rsemail" name="email" class="input" type="email" required><button class="btn">Email me a reset link</button></form>
    <button class="btn ghost" data-act="close-modal">Close</button></div>`),
  "check-again": async () => { await refresh(); toast(S.trusted ? "You're approved! Choose your subjects." : "Not approved yet. Please meet a coordinator."); },
  "admin-approve": async d => {
    const r = (S.data.requests || []).find(x => x.id === d.id); if (!r) return;
    if (isStaffEmail(r.email)) throw new Error("This is a staff email. Don't approve it.");
    if (studentEmailProblem(r.email)) throw new Error("This isn't a student email in the college format.");
    if (!confirm(`Approve ${r.name} (USN ${r.usn})?\n\nOnly approve if you have checked their ID card and it matches ${r.email}.`)) return;
    await store.batch([
      { op: "set", col: "approved", id: r.id, data: { college: S.college.id, email: r.email, name: r.name, usn: r.usn, branch: r.branch, sem: r.sem, by: S.auth.email, at: now() } },
      { op: "delete", col: "requests", id: r.id }]);
    await logAction("Approved student", `${r.name} (${r.usn})`, r.email);
    toast(`${r.name} is approved.`); await refresh();
  },
  "admin-reject": async d => { const r = (S.data.requests || []).find(x => x.id === d.id); if (!r || !confirm(`Reject the request from ${r.email}?`)) return; await store.update("requests", r.id, { status: "rejected", rejectedBy: S.auth.email, rejectedAt: now() }); await logAction("Rejected request", `${r.name} (${r.usn})`, r.email); toast("Request rejected."); await refresh(); },
  "admin-auto": async d => {
    const on = !!d.v;
    if (on && !confirm("Switch on automatic approval? Anyone with a correct student email will get in without an ID check.")) return;
    await store.set("settings", S.college.id, { college: S.college.id, autoApprove: on, changedBy: S.auth.email, at: now() });
    await logAction(on ? "Switched ON automatic approval" : "Switched OFF automatic approval");
    toast(on ? "Automatic approval is ON." : "Automatic approval is OFF. New students will wait for you."); await refresh();
  },
  "admin-clear-request": async d => { const r = (S.data.requests || []).find(x => x.id === d.id); await store.remove("requests", d.id); await logAction("Allowed a new request", r ? `${r.name} (${r.usn})` : "", r ? r.email : ""); toast("They can send a new request."); await refresh(); },
  "admin-revoke": async d => { const a = (S.data.approved || []).find(x => x.id === d.id); if (!a || !confirm(`Remove approval for ${a.email}? They lose access straight away.`)) return; await store.remove("approved", a.id); await logAction("Removed approval", a.name || a.email, a.email); toast("Approval removed."); await refresh(); },
  "export-log": () => {
    const q = v => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
    const rows = [["When", "Who", "Action", "Target", "Details"]].concat((S.data.log || []).slice().sort((a, b) => b.at - a.at).map(l => [new Date(l.at).toLocaleString("en-IN"), l.by, l.action, l.target, l.details]));
    const blob = new Blob([rows.map(r => r.map(q).join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `skillswap-${S.college.id}-activity-log.csv`; document.body.appendChild(a); a.click(); a.remove(); toast("Log downloaded.");
  },
  // ----- admin actions (coordinators) -----
  "admin-clear": () => { S.adminQ = ""; render(); },
  "admin-edit": d => adminEditForm(user(d.id)),
  "admin-remove": async d => {
    const u = user(d.id); if (!u || !confirm(`Remove ${u.name} from SkillSwap? Their profile and quiz answers are deleted and their pair ends. They can register again later.`)) return;
    for (const p of S.data.pairs.filter(p => p.members.includes(u.id) && (p.status === "active" || p.status === "proposed"))) {
      if (p.status === "proposed") await store.remove("pairs", p.id); else await endPair(p, "Student removed by coordinator", null);
    }
    for (const c of S.data.circles.filter(c => c.members.includes(u.id) && c.status === "open")) await store.update("circles", c.id, { members: removeFrom(u.id) });
    await store.remove("private", u.id); await store.remove("users", u.id);
    await logAction("Removed student", `${u.name} (${u.usn || ""})`, u.email || "");
    toast(`${u.name} was removed.`); await refresh();
  },
  "admin-end-pair": async d => { const p = S.data.pairs.find(x => x.id === d.id); if (!p || !confirm(`End the pair ${p.members.map(nameOf).join(" and ")}? Both go back into the matching pool.`)) return; await endPair(p, "Ended by coordinator", null); await logAction("Ended pair", p.members.map(nameOf).join(" & ")); toast("Pair ended."); await refresh(); },
  "admin-cancel-pair": async d => { const p = S.data.pairs.find(x => x.id === d.id); if (!confirm("Cancel this match?")) return; await store.remove("pairs", d.id); await logAction("Cancelled match", p ? p.members.map(nameOf).join(" & ") : ""); toast("Match cancelled."); await refresh(); },
  "admin-new-pair": () => adminPairForm(),
  "admin-del-doubt": async d => {
    const x = S.data.doubts.find(y => y.id === d.id); if (!x || !confirm(`Delete the doubt “${x.title}” and its answers?`)) return;
    for (const a of S.data.answers.filter(a => a.doubtId === x.id)) await store.remove("answers", a.id);
    await store.remove("doubts", x.id); if (x.anon) await store.remove("doubtOwners", x.id).catch(() => { });
    await logAction("Deleted doubt", x.title, x.anon ? "anonymous" : nameOf(x.author));
    toast("Doubt deleted."); await refresh();
  },
  "admin-del-answer": async d => {
    const a = S.data.answers.find(y => y.id === d.id); if (!a || !confirm("Delete this answer?")) return;
    const x = S.data.doubts.find(y => y.id === a.doubtId);
    if (x && x.helpfulAnswer === a.id) await store.update("doubts", x.id, { helpfulAnswer: null });
    await store.remove("answers", a.id); await logAction("Deleted answer", x ? x.title : "", `answer by ${nameOf(a.author)}`); toast("Answer deleted."); await refresh();
  },
  "admin-del-circle": async d => { const c = S.data.circles.find(x => x.id === d.id); if (!confirm("Cancel this study circle?")) return; await store.remove("circles", d.id); await logAction("Cancelled study circle", c ? c.topic : "", c ? "host: " + nameOf(c.host) : ""); toast("Circle cancelled."); await refresh(); },
  "admin-del-notice": async d => { const n = S.data.notices.find(x => x.id === d.id); if (!confirm("Delete this announcement?")) return; await store.remove("notices", d.id); await logAction("Deleted announcement", n ? n.text.slice(0, 80) : ""); toast("Announcement deleted."); await refresh(); },
  "admin-del-staff": async d => {
    if (!confirm(`Remove ${staffName(d.email)} as ${d.role === "guides" ? "guide" : "coordinator"}?`)) return;
    const cur = S.staff || {}; await saveStaff({ [d.role]: (cur[d.role] || []).filter(e => e !== d.email) }); await logAction(d.role === "guides" ? "Removed guide" : "Removed coordinator", staffName(d.email), d.email); toast("Removed."); await refresh();
  },
  "demo-reset": async () => { if (!confirm("Reset all demo data?")) return; store.reset(); toast("Demo data reset."); await refresh(); }
};
const F = {
  "demo-email": async f => {
    const e = f.get("email").trim().toLowerCase();
    const w = wrongCollege(e); if (w) { S.rejected = w; render(); return; }
    S.rejected = null; await store.demoSignIn(e);
  },
  "email-link": async f => {
    const e = f.get("email").trim().toLowerCase();
    const w = wrongCollege(e); if (w) { S.rejected = w; render(); return; }
    if (store.demo) { closeModal(); toast("Signed in with your college email."); await store.demoSignIn(e); return; }
    await store.sendEmailLink(e); toast("Check your college inbox for the sign-in link.");
  },
  reg1: async f => { Object.assign(S.reg, { name: f.get("name").trim(), branch: f.get("branch"), sem: +f.get("sem"), consent: !!f.get("consent"), step: 2, chosen: false }); render(); scrollTo(0, 0); },
  "reg-choose": async f => {
    const d = S.reg, { learn, teach } = readChoices(f, currentSubjects(d.branch, d.sem)), help = f.getAll("help");
    needBoth(learn, teach, help);
    Object.assign(d, { learn, teach, help, chosen: true });
    if (!learn.length) return F.reg2(new FormData());
    render(); scrollTo(0, 0);
  },
  reg2: async f => {
    const d = S.reg, quiz = {};
    d.learn.forEach(sid => { quiz[sid] = { before: readQuiz(f, sid), at: now() }; });
    const usn = S.auth.email.split("@")[0].toUpperCase(), cid = S.college.id;
    await store.batch([
      { op: "set", col: "users", id: S.auth.uid, data: { college: cid, name: d.name, branch: d.branch, sem: d.sem, learn: d.learn, teach: d.teach, helpWith: d.help, consent: true, consentAt: now(), hideFromBoard: false, registeredAt: now() } },
      { op: "set", col: "private", id: S.auth.uid, data: { college: cid, email: S.auth.email, usn, quiz, signIn: S.auth.provider === "password" ? "password" : "microsoft" } }]);
    S.reg = null; toast("You're registered! You'll be matched soon."); location.hash = "#/home"; await refresh();
  },
  "start-session": async f => {
    const p = S.data.pairs.find(x => x.id === f.get("pairId")), other = partnerOf(p, S.me.id);
    await startSession({ kind: "pair", pairId: p.id, learners: [other], subject: p.teach[S.me.id], topic: f.get("topic").trim() });
    toast("Session started. Show the code to your partner."); await refresh();
  },
  checkin: async f => {
    const code = f.get("code").trim(), pid = f.get("pairId");
    await load();
    const s = S.data.sessions.filter(x => x.kind === "pair" && x.pairId === pid && x.learners.includes(S.me.id) && !(x.checkins || []).includes(S.me.id)).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (!s) throw new Error("There's no open session to check in to. Ask your partner to start one.");
    await secureCheckin(s, code, "partner");
    toast(`Checked in! ${nameOf(s.teacher)} earned 1 credit.`); await refresh();
  },
  "circle-checkin": async f => {
    const code = f.get("code").trim(), cid = f.get("id");
    await load();
    const s = S.data.sessions.filter(x => x.kind === "circle" && x.circleId === cid).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (!s) throw new Error("This circle hasn't started yet.");
    if ((s.checkins || []).includes(S.me.id)) throw new Error("You've already checked in.");
    if (!s.learners.includes(S.me.id)) throw new Error("You joined after the session started. Ask the host to start a new one.");
    await secureCheckin(s, code, "host");
    toast("Checked in to the circle."); await refresh();
  },
  "new-circle": async f => {
    const when = new Date(f.get("when")).getTime();
    await add("circles", { host: S.me.id, subject: f.get("subject"), topic: f.get("topic").trim(), when, place: f.get("place").trim(), seats: +f.get("seats"), members: [], status: "open", createdAt: now() });
    closeModal(); toast("Circle created."); await refresh();
  },
  ask: async f => {
    const anon = !!f.get("anon"), cid = S.college.id, id = store.newId("doubts");
    const doubt = { college: cid, author: anon ? null : S.me.id, anon, subject: f.get("subject"), title: f.get("title").trim(), body: (f.get("body") || "").trim(), createdAt: now(), helpfulAnswer: null };
    // For an anonymous doubt, who asked is kept in a separate record that only the asker and coordinators can read
    await store.batch([{ op: "set", col: "doubts", id, data: doubt }].concat(anon ? [{ op: "set", col: "doubtOwners", id, data: { college: cid, author: S.me.id } }] : []));
    closeModal(); toast("Doubt posted."); location.hash = "#/doubt/" + id; await refresh();
  },
  answer: async f => {
    const id = f.get("doubtId");
    await add("answers", { doubtId: id, author: S.me.id, body: f.get("body").trim(), createdAt: now() });
    toast("Answer posted."); await refresh();
  },
  post: async f => {
    const pid = f.get("pairId"), p = S.data.pairs.find(x => x.id === pid), other = partnerOf(p, S.me.id), sid = L.learnsWhat(p, S.me.id);
    const score = readQuiz(f, sid), stars = +f.get("stars");
    await store.update("pairs", pid, { ["after." + S.me.id]: score, postDue: removeFrom(S.me.id) });
    await updatePrivate({ ["quiz." + sid + ".after"]: score, ["quiz." + sid + ".afterAt"]: now() });
    // Rating + running average saved together; the average can only change with a real rating
    const cid = S.college.id, fid = pid + "_" + S.me.id, mid = "feedback_" + cid, m = await store.get("meta", mid);
    await store.batch([{ op: "set", col: "feedback", id: fid, data: { college: cid, pairId: pid, from: S.me.id, to: other, stars, comment: (f.get("comment") || "").trim(), createdAt: now() } },
      m ? { op: "update", col: "meta", id: mid, data: { count: inc(1), total: inc(stars), last: fid } } : { op: "set", col: "meta", id: mid, data: { college: cid, count: 1, total: stars, last: fid } }]);
    const b = (p.before || {})[S.me.id];
    toast(typeof b === "number" ? `Saved. ${subjectName(sid)}: ${b}% → ${score}%.` : "Thank you! Your answers were saved."); await refresh();
  },
  "pw-in": async f => {
    const e = f.get("email").trim().toLowerCase(), w = wrongCollege(e); if (w) { S.rejected = w; render(); return; }
    S.rejected = null; await store.signInPassword(e, f.get("pw"));
  },
  "pw-up": async f => {
    const e = f.get("email").trim().toLowerCase(), w = wrongCollege(e); if (w) { S.rejected = w; render(); return; }
    const fmt = studentEmailProblem(e); if (fmt) throw new Error(fmt);
    const bad = checkNewPassword(e, f.get("pw"), f.get("pw2")); if (bad) throw new Error(bad);
    S.rejected = null; await store.signUpPassword(e, f.get("pw")); toast("Account created. Now tell the coordinators who you are.");
  },
  "pw-reset": async f => { const e = f.get("email").trim().toLowerCase(); if (wrongCollege(e)) throw new Error("Use your college email."); await store.sendReset(e); closeModal(); toast("If that account exists, a reset link was sent to your college inbox."); },
  "request-access": async f => {
    const req = { college: S.college.id, email: S.auth.email, usn: S.auth.email.split("@")[0].toUpperCase(), name: f.get("name").trim(), branch: f.get("branch"), sem: +f.get("sem"), status: "pending", createdAt: now() };
    await store.set("requests", S.auth.uid, req);
    if (S.settings && S.settings.autoApprove) {
      // Automatic approval is switched on by the coordinators: approve after about 2 seconds
      toast("Checking your details…"); await new Promise(r => setTimeout(r, 2000));
      const { status, createdAt, ...info } = req;
      await store.batch([{ op: "set", col: "approved", id: S.auth.uid, data: { ...info, by: "auto", at: now() } }, { op: "delete", col: "requests", id: S.auth.uid },
        { op: "set", col: "log", id: store.newId("log"), data: { college: S.college.id, by: "auto", action: "Approved automatically", target: `${info.name} (${info.usn})`, details: info.email, at: now(), uid: S.auth.uid } }]);
      await refresh(); toast("You're approved! Choose your subjects."); return;
    }
    toast("Request sent. Show your ID card to a coordinator."); await refresh();
  },
  // ----- admin forms -----
  "log-filter": async f => { S.logBy = f.get("by") || ""; S.logQ = (f.get("q") || "").trim(); render(); },
  "admin-search": async f => { S.adminQ = (f.get("q") || "").trim(); render(); const i = $("#aq"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } },
  "admin-edit": async f => {
    const u = user(f.get("id")), sem = +f.get("sem"), branch = f.get("branch");
    const patch = { name: f.get("name").trim(), sem, branch, creditAdj: Math.round(+f.get("adj") || 0) };
    if (sem !== u.sem || branch !== u.branch) Object.assign(patch, { learn: [], teach: [], helpWith: [] });
    await store.update("users", u.id, patch); closeModal();
    const ch = [patch.name !== u.name ? "name" : "", patch.branch !== u.branch ? "branch" : "", patch.sem !== u.sem ? "semester" : "", patch.creditAdj !== (u.creditAdj || 0) ? `credit adjustment ${u.creditAdj || 0} → ${patch.creditAdj}` : ""].filter(Boolean).join(", ");
    await logAction("Edited student", `${patch.name} (${u.usn || ""})`, ch || "no change");
    toast("Student updated."); await refresh();
  },
  "admin-pair-1": async f => { const a = f.get("a"), b = f.get("b"); if (a === b) throw new Error("Choose two different students."); adminPairForm({ a, b }); },
  "admin-pair-2": async f => {
    const a = user(f.get("a")), b = user(f.get("b")), ta = f.get("ta"), tb = f.get("tb") || null, t = now();
    const qb = s => { const q = s && (b.quiz || {})[s]; return q && typeof q.before === "number" ? q.before : null; };
    const qa = s => { const q = s && (a.quiz || {})[s]; return q && typeof q.before === "number" ? q.before : null; };
    await add("pairs", { kind: tb ? "two-way" : "senior", members: [a.id, b.id], teach: { [a.id]: ta, [b.id]: tb }, status: "active", createdAt: t, accepted: { [a.id]: true, [b.id]: true },
      approvedAt: t, roundStart: t, roundLen: RULES.firstDays, round: 1, votes: {}, after: {}, postDue: [], sessionCount: 0, createdBy: S.auth.email,
      before: tb ? { [b.id]: qb(ta), [a.id]: qa(tb) } : { [b.id]: qb(ta) } });
    closeModal(); await logAction("Created pair", `${a.name} & ${b.name}`, [ta && `${a.name} teaches ${subjectName(ta)}`, tb && `${b.name} teaches ${subjectName(tb)}`].filter(Boolean).join("; ")); toast(`${a.name} and ${b.name} are now paired.`); await refresh();
  },
  "admin-notice": async f => { const t = f.get("text").trim(); await add("notices", { text: t, by: staffName(S.auth.email), createdAt: now() }); await logAction("Posted announcement", t.slice(0, 80)); toast("Announcement posted."); await refresh(); },
  "admin-add-staff": async f => {
    const role = f.get("role"), email = f.get("email").trim().toLowerCase(), name = (f.get("name") || "").trim();
    const c = collegeOf(email); if (!c || c.id !== S.college.id) throw new Error(`Use an @${S.college.domains[0]} email.`);
    if (staffList(role).includes(email)) throw new Error("Already on the list.");
    const cur = S.staff || {};
    await saveStaff({ [role]: (cur[role] || []).concat([email]), names: { ...(cur.names || {}), ...(name ? { [email]: name } : {}) } });
    await logAction(role === "guides" ? "Added guide" : "Added coordinator", name || email, email);
    toast("Added. They'll see the " + (role === "guides" ? "guide" : "admin") + " pages next time they sign in."); await refresh();
  },
  "my-subjects": async f => {
    const me = S.me, { learn, teach } = readChoices(f, subjectsFor(me));
    needBoth(learn, teach, f.getAll("help"));
    await store.update("users", me.id, { learn, teach, helpWith: f.getAll("help") });
    const pending = learn.filter(id => !(me.quiz || {})[id]);
    toast(pending.length ? "Saved. Answer the quick quiz for your new subjects below." : "Subjects saved."); await refresh();
  },
  "quiz-new": async f => {
    const me = S.me, patch = {};
    L.needs(me).filter(id => !(me.quiz || {})[id]).forEach(sid => { patch["quiz." + sid] = { before: readQuiz(f, sid), at: now() }; });
    await updatePrivate(patch); toast("Quiz saved."); await refresh();
  },
  "sem-branch": async f => {
    const sem = +f.get("sem"), branch = f.get("branch"), me = S.me;
    if (sem === me.sem && branch === me.branch) return toast("Nothing changed.");
    await store.update("users", me.id, { sem, branch, learn: [], teach: [], helpWith: [] }); toast("Updated. Now choose your new subjects."); await refresh();
  },
  "delete-me": async f => {
    if (f.get("confirm").trim() !== "DELETE") throw new Error("Type DELETE in capital letters to confirm.");
    const me = S.me, p = myPair();
    if (p) await endPair(p, "Student left SkillSwap", me.id);
    for (const c of S.data.circles.filter(c => c.members.includes(me.id))) await store.update("circles", c.id, { members: removeFrom(me.id) });
    for (const c of S.data.circles.filter(c => c.host === me.id && c.status === "open")) await store.remove("circles", c.id);
    for (const a of S.data.answers.filter(a => a.author === me.id)) await store.remove("answers", a.id);
    for (const d of S.data.doubts.filter(d => d.author === me.id)) { await store.remove("doubts", d.id); if (d.anon) await store.remove("doubtOwners", d.id); }
    await store.remove("private", me.id);
    await store.remove("users", me.id);
    closeModal(); await store.deleteAccount(); toast("Your data was deleted."); location.hash = "#/";
  }
};

// Activity log: every coordinator action is recorded (who, what, to whom, when). Entries can't be changed.
async function logAction(action, target, details) {
  try { await add("log", { by: S.auth.email, action, target: target || "", details: details || "", at: now() }); } catch (e) { console.warn("log", e); }
}
async function saveStaff(change) {
  const cur = S.staff || {};
  await store.set("staff", S.college.id, { college: S.college.id, coordinators: cur.coordinators || [], guides: cur.guides || [], names: cur.names || {}, ...change });
}
function exportCsv() {
  const D = S.data, t = now();
  const q = v => `"${String(v == null ? "" : v).replace(/"/g, '""')}"`;
  const rows = [["Section", "Name / Pair", "Email / Subjects", "Branch", "Sem", "Credits", "Status", "Sessions", "Before", "After"]];
  D.users.filter(u => u.sem).forEach(u => rows.push(["Student", u.name, u.email, u.branch, u.sem, u.credits || 0, "", "", "", ""]));
  D.pairs.filter(p => p.status === "active" || p.status === "ended").forEach(p => {
    const st = L.pairStatus(p, D.sessions, t);
    const lr = L.learnersOf(p);
    rows.push(["Pair", p.members.map(nameOf).join(" & "), p.members.map(m => p.teach[m]).filter(Boolean).map(subjectName).join(" & "), "", "", "", p.status === "active" ? L.roundLabel(p, st) : p.endReason || "ended", st.sessions, lr.map(m => (p.before || {})[m] ?? "").join("/"), lr.map(m => (p.after || {})[m] ?? "").join("/")]);
  });
  const blob = new Blob([rows.map(r => r.map(q).join(",")).join("\n")], { type: "text/csv" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `skillswap-${S.college.id}-report.csv`; document.body.appendChild(a); a.click(); a.remove();
  toast("Report downloaded.");
}

// ---------------- start ----------------
document.addEventListener("click", ev => {
  const el = ev.target.closest("[data-act]");
  if (!el || !A[el.dataset.act]) return;
  if (el.tagName === "INPUT" && el.type === "checkbox") return;
  if (el.dataset.act !== "close-modal-bg") ev.preventDefault();
  if (el.dataset.act === "close-modal-bg") return A["close-modal-bg"](el.dataset, el, ev);
  guard(() => A[el.dataset.act](el.dataset, el, ev));
});
document.addEventListener("change", ev => {
  const el = ev.target.closest("input[type=checkbox][data-act]");
  if (el && A[el.dataset.act]) guard(() => A[el.dataset.act](el.dataset, el, ev));
});
document.addEventListener("submit", ev => {
  const f = ev.target.closest("form[data-form]");
  if (!f) return; ev.preventDefault();
  const fn = F[f.dataset.form]; if (fn) guard(() => fn(new FormData(f), f));
});
document.addEventListener("keydown", ev => {
  if (ev.key === "Escape" && $("#modal").innerHTML) closeModal();
  if (ev.ctrlKey && ev.shiftKey && (ev.key === "D" || ev.key === "d") && store && store.demo) { ev.preventDefault(); S.tools = !S.tools; render(); toast(S.tools ? "Demo tools shown" : "Demo tools hidden"); }
});
window.addEventListener("hashchange", () => { closeModal(); render(); scrollTo(0, 0); });
setInterval(() => { if (S.auth && document.visibilityState === "visible" && !S.busy && !$("#modal").innerHTML && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))) refresh().catch(() => { }); }, 30000);

(async function start() {
  try {
    store = await createStore();
    S.pick = readPick();
    try { await store.completeEmailLink(); } catch (e) { toast("That sign-in link didn't work. Please request a new one."); }
    store.redirectResult().catch(e => toast(e.message));
    store.onAuth(async a => {
      if (a && a.rejected) { S.auth = null; S.rejected = wrongCollege(a.rejected); location.hash = "#/signin"; render(); return; }
      if (a) {
        const w = wrongCollege(a.email);
        if (w) { S.rejected = w; await store.signOut(); return; }
        S.college = collegeOf(a.email); savePick(S.college.id); useCollegeSubjects(S.college.id);
      } else S.college = null;
      S.auth = a;
      if (a && (!location.hash || location.hash === "#/" || location.hash === "#/signin")) location.hash = "#/home";
      await refresh();
      if (a && !S.me && isStaff() && route()[0] !== "coord") { history.replaceState(null, "", "#/coord"); render(); }
    });
  } catch (e) {
    console.error(e);
    $("#app").innerHTML = `<div class="wrap" style="padding:80px 20px;text-align:center"><h2>SkillSwap couldn't start</h2><p class="muted" style="margin-top:8px">Check your internet connection and the Firebase settings in js/config.js.</p></div>`;
  }
})();

})();
