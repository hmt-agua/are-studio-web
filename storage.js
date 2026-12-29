const hosted =
  document.documentElement.hasAttribute("data-library") &&
  location.protocol !== "file:";
const divisions = {
  PA: [
    "Programming & Analysis",
    "Environmental & Contextual Conditions",
    "Codes & Regulations",
    "Site Analysis & Programming",
    "Building Analysis & Programming",
  ],
  PPD: [
    "Project Planning & Design",
    "Environmental Conditions & Context",
    "Codes & Regulations",
    "Building Systems, Materials, & Assemblies",
    "Project Integration of Program & Systems",
    "Project Costs & Budgeting",
  ],
  PDD: [
    "Project Development & Documentation",
    "Integration of Building Materials & Systems",
    "Construction Documentation",
    "Project Manual & Specifications",
    "Codes & Regulations",
    "Construction Cost Estimates",
  ],
};
const objectives = {
  PA: [
    "Site opportunities|Environmental constraints|Onsite resources",
    "Applicable codes|Land use|Local requirements",
    "Site attributes|Site reports|Site graphics",
    "Building attributes|Assessments|Program priorities|Spatial relationships|Budget and schedule|System alternatives|Program graphics",
  ],
  PPD: [
    "Siting|Sustainable design|Neighborhood context",
    "Zoning and environment|Building codes|Multiple codes",
    "MEP|Structure|Special systems|Materials",
    "Configuration|System integration|Program integration|Environmental context",
    "Program alternatives|Estimates|Cost decisions",
  ],
  PDD: [
    "Architectural systems|MEP sizing|Structural sizing|Special systems|Integration details|Coordination",
    "Building drawings|Site drawings|System details|Drawing standards|Revisions",
    "Project manual|Specifications|Document coordination",
    "Building code details|Specialty codes",
    "Estimate analysis",
  ],
};
function objective(d, o) {
  const [s, n] = o.split(".");
  return objectives[d]?.[s - 1]?.split("|")[n - 1];
}
const unique = (a) => new Set(a).size === a.length;
const day = (t = Date.now()) => {
  const d = new Date(t);
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
};
const validTime = (t) =>
  Number.isSafeInteger(t) && t > 0 && t < 8640000000000000;
const string = (s) => typeof s === "string" && s.trim() && s.length <= 10000;
function check(ok, message = "Invalid or incompatible file") {
  if (!ok) throw Error(message);
}
function selection(a, q) {
  return (
    Array.isArray(a) &&
    unique(a) &&
    a.length > 0 &&
    a.every((i) => Number.isInteger(i) && i >= 0 && i < q.choices.length)
  );
}
function correct(q, a) {
  return a.length === q.answer.length && a.every((i) => q.answer.includes(i));
}
function bank(file, existing = []) {
  const embedded =
    file === window.embeddedBank ||
    (file.questions === window.embeddedBank?.archive &&
      Array.isArray(file.questions));
  check(
    file.version === 1 &&
      Array.isArray(file.questions) &&
      file.questions.length,
  );
  const ids = new Set(existing.map((q) => q.id));
  for (const q of file.questions) {
    if (q.concept !== undefined) {
      const c = q.concept;
      check(
        c &&
          string(c.term) &&
          string(c.zh) &&
          [c.en, c.tag].every((v) => v === undefined || string(v)),
        "Invalid concept for " + q.id,
      );
    }
    if (!embedded)
      check(
        !["kind", "front", "back", "tiles", "related", "selfCheck"].some((k) =>
          Object.hasOwn(q, k),
        ),
        "Media fields require a private build",
      );
    check(
      [q.id, q.division, q.topic, q.objective, q.prompt, q.en, q.zh].every(
        string,
      ) &&
        /^[A-Za-z0-9_-]{1,80}$/.test(q.id) &&
        !ids.has(q.id),
      "Missing field or duplicate/invalid ID",
    );
    check(
      Object.hasOwn(divisions, q.division) &&
        ((embedded && q.objective === "—") ||
          (/^[1-5]\.[1-7]$/.test(q.objective) &&
            objective(q.division, q.objective))) &&
        typeof q.reference === "string",
      "Check objective and reference for " + q.id,
    );
    check(
      Array.isArray(q.choices) &&
        q.choices.length >= 2 &&
        q.choices.length <= 10 &&
        unique(q.choices.map((x) => x.trim())) &&
        q.choices.every(string) &&
        selection(q.answer, q) &&
        q.answer.length < q.choices.length,
      "Check choices and answer indexes for " + q.id,
    );
    ids.add(q.id);
  }
  return file.questions;
}
const defaults = () => ({
  version: 1,
  custom: [],
  bookmarks: [],
  history: [],
  session: null,
  settings: { theme: "auto", goal: 10, zh: false },
  since: Date.now(),
  exported: 0,
});
function migrate(raw) {
  const s = structuredClone(raw);
  // Add sequential upgrades here before accepting a new schema.
  check(s.version === 1, "Unsupported data version. Keep your original file.");
  return s;
}
// A question imported before publication may now be in the built-in bank.
// Retain distinct local edits and remap every reference on the cloned state.
function reconcileImports(s) {
  bank({ version: 1, questions: s.custom });
  const built = new Map([...starter, ...archive].map((q) => [q.id, q]));
  const used = new Set([...built.keys(), ...s.custom.map((q) => q.id)]);
  const remap = new Map();
  s.custom = s.custom.filter((q) => {
    const published = built.get(q.id);
    if (!published) return true;
    if (
      Object.keys(q).every(
        (k) => JSON.stringify(q[k]) === JSON.stringify(published[k]),
      )
    )
      return false;
    let id,
      i = 1;
    do {
      id = "local-" + i++ + "-" + q.id.slice(0, 60);
    } while (used.has(id));
    used.add(id);
    remap.set(q.id, id);
    q.id = id;
    return true;
  });
  if (remap.size) {
    const resolve = (id) => remap.get(id) ?? id;
    s.bookmarks = s.bookmarks.map(resolve);
    for (const h of s.history) h.id = resolve(h.id);
    if (s.session) s.session.ids = s.session.ids.map(resolve);
  }
}
function validate(raw) {
  check(raw && Object.keys(raw).every((k) => Object.hasOwn(defaults(), k)));
  const s = migrate(raw);
  check(
    Array.isArray(s.custom) &&
      Array.isArray(s.history) &&
      Array.isArray(s.bookmarks) &&
      unique(s.bookmarks) &&
      validTime(s.since) &&
      (s.exported === 0 || validTime(s.exported)),
  );
  if (s.custom.length) reconcileImports(s);
  const map = new Map(
    [...starter, ...archive, ...s.custom].map((q) => [q.id, q]),
  );
  const { theme, goal, zh } = s.settings;
  check(
    ["auto", "light", "dark"].includes(theme) &&
      Number.isInteger(goal) &&
      goal > 0 &&
      goal <= 500 &&
      typeof zh === "boolean" &&
      s.bookmarks.every((id) => map.has(id)),
  );
  for (const h of s.history) {
    const q = map.get(h.id);
    check(
      q &&
        validTime(h.time) &&
        selection(h.picks, q) &&
        (q.answer.length > 1 || h.picks.length === 1) &&
        h.ok === correct(q, h.picks) &&
        typeof h.day === "string" &&
        Number.isFinite(Date.parse(h.day)) &&
        /^\d{4}-\d\d-\d\d$/.test(h.day),
    );
  }
  const a = s.session;
  if (a !== null) {
    check(
      string(a.name) &&
        Array.isArray(a.ids) &&
        unique(a.ids) &&
        a.ids.length &&
        a.ids.every((id) => map.has(id)) &&
        (a.end === 0 || validTime(a.end)) &&
        Number.isInteger(a.start) &&
        a.start >= 0 &&
        a.start <= s.history.length &&
        typeof a.feedback === "boolean",
    );
    const rows = s.history.slice(a.start);
    check(
      rows.every((h, i) => h.id === a.ids[i]) &&
        (!a.feedback || (rows.length > 0 && !a.end)),
    );
  }
  // Only migrate validated clones. Preserve the answered prefix for session results.
  if (archive.length) {
    s.bookmarks = [
      ...new Set(s.bookmarks.map((id) => replacements.get(id) ?? id)),
    ];
    if (a) {
      const answered = s.history.length - a.start;
      a.ids = a.ids.filter(
        (id, i) =>
          i < answered ||
          !archivedIds.has(id) ||
          (a.archiveStudy === true && !replacements.has(id)),
      );
      if (!a.ids.length) s.session = null;
    }
  }
  return s;
}
// Historical keys remain available for backup validation, never for new scoring.
let archive = [],
  archivedIds = new Set(),
  replacements = new Map();
let db,
  revision = 0,
  state,
  starter,
  key;
const request = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
const read = (k) =>
  request(db.transaction("records").objectStore("records").get(k));
async function openStore(name) {
  key =
    "are-studio:" + location.pathname.replace(/index.html$/, "") + ":" + name;
  try {
    const prefs = JSON.parse(localStorage.getItem(key));
    if (["auto", "light", "dark"].includes(prefs?.theme))
      document.documentElement.dataset.theme = prefs.theme;
  } catch {}
  const r = indexedDB.open(key, 1);
  r.onupgradeneeded = () => r.result.createObjectStore("records");
  db = await request(r);
  db.onversionchange = () => db.close();
  const saved = await read("current");
  if (saved)
    check(
      Number.isSafeInteger(saved.revision) && saved.revision > 0,
      "Unrecognized revision. Your records have not been changed.",
    );
  revision = saved?.revision ?? 0;
  state = saved ? validate(saved.data) : defaults();
  await commit(state, false, true);
}
// All local writes cross this boundary. A future opt-in sync adapter can consume committed revisions.
async function commit(next, replacing = false, install = false) {
  const tx = db.transaction("records", "readwrite");
  const store = tx.objectStore("records");
  const done = new Promise((resolve, reject) => {
    tx.oncomplete = resolve;
    tx.onabort = () =>
      reject(
        tx.error ||
          Error("Another tab changed your data. Reload before continuing."),
      );
  });
  const r = store.get("current");
  r.onsuccess = () => {
    if ((r.result?.revision ?? 0) !== revision) {
      tx.abort();
      return;
    }
    const today = day();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 6);
    const keys = store.getAllKeys();
    keys.onsuccess = () =>
      keys.result
        .filter((k) => k.startsWith("daily:") && k.slice(6) < day(+cutoff))
        .forEach((k) => store.delete(k));
    if (install && archive.length && r.result && !r.result.cleanBank)
      store.put(r.result.data, "before-clean");
    if (install && !hosted) store.put(starter, "starter");
    if (replacing) store.put(state, "previous");
    store.put(next, "daily:" + today);
    store.put(
      { revision: revision + 1, data: next, cleanBank: !!archive.length },
      "current",
    );
  };
  await done;
  revision++;
  state = next;
  try {
    localStorage.setItem(key, JSON.stringify(next.settings));
  } catch {}
}
