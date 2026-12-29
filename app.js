const $ = (s) => document.querySelector(s);
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const paths = {
  logo: "M2 7 12 2l10 5-10 5Z M2 12l10 5 10-5M2 17l10 5 10-5",
  Home: "M3 10 12 3l9 7v11h-6v-7H9v7H3Z",
  Practice: "M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15",
  Review: "M6 3h12v18l-6-4-6 4Z",
  Progress: "M4 20V10m8 10V3m8 17V7",
  settings:
    "M3 7h4m5 0h9M3 17h9m5 0h4M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M12 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0",
  next: "m9 6 6 6-6 6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  shuffle:
    "M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2",
  PA: "M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15",
  PPD: "M2 21h20M4 21V9l9-6v18m0-13 7 3v10M8 11v1m0 3v1m9-3v1m0 3v1",
  PDD: "M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10M8 5l9 5v4",
  check: "m4 12 5 5L20 6",
  wrong: "M5 5l14 14M19 5 5 19",
  edit: "m4 16 13-13 4 4-13 13-5 1Zm10-10 4 4",
  grid: "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3Zm11 0h7v7h-7Z",
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
const btn = (action, label, css = "", attr = "") =>
  `<button data-do="${esc(action)}" class="${css}" ${attr}>${label}</button>`;
const row = (action, k, title, subtitle = "", color = "") =>
  btn(
    action,
    `<i class="${color}">${icon(k)}</i><span>${esc(title)}<small>${esc(subtitle)}</small></span>${icon("next")}`,
    "row card",
  );
const options = (a, selected) =>
  a
    .map(
      ([v, label]) =>
        `<option value="${esc(v)}" ${v === selected ? "selected" : ""}>${esc(label)}</option>`,
    )
    .join("");
const select = (id, label, a, v) =>
  `<label>${label}<select id="${id}">${options(a, v)}</select></label>`;
const pct = (n, m) => (m ? Math.round((100 * n) / m) : 0);
const bar = (n) =>
  `<div class="bar"><div style="width:${Math.min(100, n)}%"></div></div>`;
const all = () => [...starter, ...state.custom];
const records = () => [...all(), ...archive];
const topics = () => [...new Set(records().map((q) => q.topic))].sort();
const byId = () => new Map(records().map((q) => [q.id, q]));
function latest() {
  return new Map(state.history.map((h) => [h.id, h]));
}
const missed = () =>
  [...latest().values()]
    .filter((h) => !h.ok && !archivedIds.has(h.id))
    .map((h) => h.id);
const divs = Object.keys(divisions);
let page = "Home",
  division = "",
  section = "",
  obj = "",
  topic = "",
  mode = "Practice",
  picks = [],
  busy = false,
  profile,
  offline = false;
// Derive the next set from existing answer history, including pre-upgrade backups.
function schedule(questions, history, now = Date.now()) {
  const records = new Map(),
    weak = new Set();
  const today = Date.parse(day(now));
  for (const [i, h] of history.entries()) {
    const prev = records.get(h.id);
    const streak = h.ok
      ? (prev?.streak || 0) + Number(!prev?.h.ok || prev.h.day !== h.day)
      : 0;
    records.set(h.id, {
      i,
      h,
      streak,
      errors: (prev?.errors || 0) + Number(!h.ok),
    });
  }
  const tags = (q) => [
    q.concept?.tag || q.topic,
    ...(q.objective === "—" ? [] : [q.division + ":" + q.objective]),
  ];
  for (const q of questions) {
    const record = records.get(q.id);
    if (record && !record.h.ok) tags(q).forEach((t) => weak.add(t));
  }
  // Prioritize a replacement for a missed scan once, without copying its score.
  const followUp = new Set();
  for (const [oldId, id] of replacements) {
    if (records.get(oldId)?.h.ok === false && !records.has(id))
      followUp.add(id);
  }
  const retry = [],
    review = [],
    related = [],
    fresh = [];
  for (const q of shuffled(questions)) {
    const r = records.get(q.id);
    if (!r) {
      if (followUp.has(q.id)) review.push(q.id);
      else (tags(q).some((t) => weak.has(t)) ? related : fresh).push(q.id);
      continue;
    }
    if (!r.h.ok) {
      if (history.length - 1 - r.i >= 5 || now - r.h.time >= 600000)
        retry.push(q.id);
      continue;
    }
    const intervals = [1, 3, 7, 14, 30];
    const delay = intervals[Math.min(4, r.streak - Number(r.errors > 0))];
    if (today - Date.parse(r.h.day) >= delay * 86400000) review.push(q.id);
  }
  retry.sort(
    (a, b) =>
      records.get(b).errors - records.get(a).errors ||
      records.get(a).i - records.get(b).i,
  );
  review.sort(
    (a, b) => (records.get(a)?.i ?? Infinity) - (records.get(b)?.i ?? Infinity),
  );
  const ids = [];
  // Every ten slots: four missed, two due, two related, two other unseen.
  const pattern = [
    retry,
    related,
    fresh,
    retry,
    review,
    retry,
    related,
    fresh,
    retry,
    review,
  ];
  const queues = [retry, review, related, fresh];
  for (const list of queues) list.reverse();
  while (queues.some((list) => list.length)) {
    const preferred = pattern[ids.length % 10];
    const fallback =
      preferred === retry
        ? [review, related, fresh]
        : [related, fresh, review, retry];
    ids.push(
      (preferred.length
        ? preferred
        : fallback.find((list) => list.length)
      ).pop(),
    );
  }
  return ids;
}
function shuffled(input) {
  const ids = [...input];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[j], ids[i]] = [ids[i], ids[j]];
  }
  return ids;
}
const isAdapted = (q) =>
  isQuiz(q) && /^FC-(PA|PPD|PDD)-[0-9]{4}-Q[0-9]+$/.test(q.id);
const cleanBank = !!window.embeddedBank?.archive;
const inGroup = (q, k) =>
  k === "converted"
    ? /^BP-(PA|PPD|PDD)-\d{4}-Q\d+$/.test(q.id)
    : k === "adapted"
      ? isAdapted(q)
      : k === "mixed"
        ? isQuiz(q) || q.kind === "pdf_item"
        : k === "quiz"
          ? isQuiz(q)
          : q.kind === k;
function dailySource() {
  const value = localStorage.getItem(key + ":source");
  return dailyFormats.some(([id]) => id === value)
    ? value
    : cleanBank
      ? "quiz"
      : "mixed";
}
function sourceMenu() {
  const source = dailySource(),
    items = all();
  const due = schedule(
    items.filter((q) => inGroup(q, source)),
    state.history,
  ).length;
  return `<section class="card pad sources">${select(
    "source",
    "Daily practice · 练习题源",
    dailyFormats.map(([id, name]) => [
      id,
      name + " (" + items.filter((q) => inGroup(q, id)).length + ")",
    ]),
    source,
  )}
 <small>${due} ready · 错题优先，答对后间隔复习</small>
 <details><summary>选题规则 · 共 ${items.length} 条资料</summary>
 <p>${cleanBank ? "755 built-in questions plus your imports. Both collections are included in All questions. Archived results stay in Progress." : "Mixed includes text questions and provisional exam items."}</p>
 <p>错题隔 5 道其他题或 10 分钟后可重练。每 10 题优先给到期错题 4 个位置，不足时由其他题补位。答对后通常隔 3、7、14、30 天复习，错后首次答对隔天再练。按组开始时排题。</p></details></section>`;
}

const week = 604800000;
function home() {
  const count = state.history.filter((h) => h.day === day()).length,
    g = state.settings.goal,
    seen = latest();
  return `<small class="date">${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</small>
 ${hasLibrary ? "<small>ARE Studio · Private study</small>" : ""}<h1>Study dashboard</h1>
 ${Date.now() - (state.exported || state.since) >= week ? row("Settings", "clock", "Weekly backup due", "Save a copy outside this browser") : ""}
 ${resume()}
 <section class="hero"><div class="goal">Daily goal ${btn("goal", icon("edit"), "", 'aria-label="Edit daily goal"')}</div>
 <div class="number">${count} <b>/ ${g}</b> <small>questions</small></div>
 ${bar(pct(count, g))}
 ${btn("daily", (count >= g ? "Keep practicing" : "Start practice") + icon("arrow"), "primary")}</section>
 ${hasLibrary ? sourceMenu() : ""}
 <h2>Exam divisions</h2><div class="cards">${divs
   .map((d) => {
     const qs = all().filter((q) => q.division === d),
       n = qs.filter((q) => seen.has(q.id)).length;
     return btn(
       d,
       `<div class="flex"><i>${icon(d)}</i><strong>${d}</strong>${icon("next")}</div><span>${divisions[d][0]}</span>${bar(pct(n, qs.length))}<small>${n} of ${qs.length} practiced</small>`,
       "card division " + d,
     );
   })
   .join("")}</div>
 <h2>Quick practice</h2><div class="quick">${row("random", "shuffle", "Random practice", "10 items · selected source", "purple")}${row("mock", "clock", "Timed mock exam", "Choose a division", "orange")}</div>`;
}
function resume() {
  const a = state.session;
  return a
    ? row(
        "Study",
        "Practice",
        "Resume · " + a.name,
        state.history.length - a.start + " / " + a.ids.length + " answered",
      )
    : "";
}
const formats = cleanBank
  ? [
      ["quiz", "All questions"],
      ["adapted", "Flashcard questions"],
      ["converted", "Rewritten exam questions"],
      ["pdf_practice_set", "Archive · chapter sets"],
      ["image_flashcard", "Archive · flashcards"],
      ["card_match", "Archive · card matching"],
    ]
  : [
      ["mixed", "Mixed · 文字题 + 教材试题"],
      ["quiz", "All text · 全部文字题"],
      ["adapted", "Flashcard quiz · 闪卡改编题"],
      ["image_flashcard", "Flashcards · self-check"],
      ["card_match", "Match source cards"],
      ["pdf_item", "2016 exam · provisional keys"],
      ["pdf_practice_set", "2016 practice sets · self-check"],
    ];
const dailyFormats = cleanBank ? formats.slice(0, 3) : formats;
let format = "quiz";
const hasLibrary =
  cleanBank || window.embeddedBank?.questions?.some((q) => q.kind);
const isQuiz = (q) =>
  !q.kind || ["single_choice", "multiple_select"].includes(q.kind);
function front(q) {
  const svg = window.embeddedBank?.figures?.[q.id];
  return svg
    ? `<img class="source" alt="Question diagram" src="data:image/svg+xml;base64,${esc(svg)}">`
    : images(q.front);
}
function images(paths = []) {
  return paths
    .map(
      (path) =>
        `<img class="source" loading="lazy" alt="Study material · ${esc(path.split("/").pop())}" ${window.encryptedLibrary ? "data-media" : "src"}="${esc(path)}">`,
    )
    .join("");
}
function note(q) {
  if (q.kind === "pdf_item")
    return (
      "2016 · Provisional OCR key. Verify the numbered item and solution. " +
      (q.adapted
        ? "Use the adapted options below."
        : "Use only letters printed for this question.")
    );
  if (q.kind === "pdf_practice_set")
    return "2016 · Check current code requirements. Rate the whole set after review.";
  if (q.kind === "card_match") return "Match the image to its source card.";
  return "";
}
function pool(ignoreTopic = false) {
  return (
    cleanBank && !dailyFormats.some(([id]) => id === format) ? archive : all()
  ).filter(
    (q) =>
      inGroup(q, format) &&
      (!division || q.division === division || q.related?.includes(division)) &&
      q.objective.startsWith(section) &&
      (!obj || q.objective === obj) &&
      (ignoreTopic || !topic || q.topic === topic),
  );
}
function practice() {
  const ss = division ? divisions[division].slice(1) : [];
  const os = section ? objectives[division][section - 1].split("|") : [];
  const size =
    mode === "Practice"
      ? schedule(pool(), state.history).length
      : pool().length;
  return `<h1>Practice</h1>${resume()}<section class="card pad">
 ${hasLibrary ? select("format", "Practice type", formats, format) : ""}
 ${
   !["quiz", "adapted", "converted"].includes(format)
     ? "<p>Source materials · Practice only. Results include self-ratings and provisional keys.</p>"
     : select(
         "mode",
         "Session",
         ["Practice", "Timed mock"].map((x) => [x, x]),
         mode,
       )
 }
 ${select("division", "Division", [["", "All divisions"], ...divs.map((x) => [x, x + " · " + divisions[x][0]])], division)}
 ${division && ["quiz", "adapted", "converted"].includes(format) ? select("section", "Section", [["", "All sections"], ...ss.map((x, i) => [String(i + 1), i + 1 + ". " + x])], section) : ""}
 ${section ? select("obj", "Objective", [["", "All objectives"], ...os.map((x, i) => [section + "." + (i + 1), section + "." + (i + 1) + " " + x])], obj) : ""}
 ${select("topic", "Knowledge topic", [["", "All topics"], ...[...new Set(pool(true).map((q) => q.topic))].sort().map((x) => [x, x])], topic)}
 <p>${size} available · ${mode === "Practice" ? "Spaced practice" : "Random order"}</p>
 <label>Questions<input id="count" type="number" min="1" max="${size}" value="${Math.min(size, mode === "Practice" ? 10 : 30)}"></label>
 ${mode === "Practice" ? "" : `<label>Minutes<input type="number" min="1" max="600" id="minutes" value="45"></label><p>Short mock · Time continues while away. Results appear at the end.</p>`}
 ${btn("begin", "Start session", "primary", size ? "" : "disabled")}</section>`;
}
// Only link terms in untimed study prompts. Imported prompts remain plain text.
const glossary = [
  [
    "plasticity index",
    "塑性指数 PI",
    "The width of the moisture range over which fine-grained soil can be molded without crumbling or flowing.",
    "细粒土能捏成形并保持形状的含水率区间宽度。PI = 液限 − 塑限，数值越大，可塑区间越宽。",
  ],
  [
    "liquid limit",
    "液限 LL",
    "Water content at the boundary between plastic and liquid behavior.",
    "从可塑状态转向流动状态时的界限含水率，即可塑区间的上限。",
  ],
  [
    "plastic limit",
    "塑限 PL",
    "Water content at the boundary between semisolid and plastic behavior.",
    "从半固态转为可塑状态的界限含水率。再干一些，细土条搓揉时就容易碎裂。",
  ],
  [
    "impervious area|impervious coverage",
    "不透水面积与不透水率",
    "Surfaces that prevent or greatly reduce water infiltration, such as roofs and conventional asphalt paving. Coverage is their combined area divided by site area.",
    "屋顶、普通沥青路面等会阻止或显著减少雨水渗入土壤，通常会增加地表径流。不透水率 = 不透水面积 ÷ 地块总面积 × 100%。例如，1,000 平方米的地块上有 300 平方米屋顶和 100 平方米不重叠的硬化铺装，不透水率为 40%。透水铺装是否计入取决于当地法规。",
  ],
  [
    "roof footprint",
    "屋顶水平投影面积",
    "The area covered by a roof when viewed from directly above. It differs from the surface area of a sloped roof.",
    "从正上方看，屋顶在水平面上的投影面积。斜屋面的实际表面积通常更大。屋檐是否计入要查看当地规定。",
  ],
  [
    "lot coverage",
    "建筑覆盖率",
    "The percentage of a lot occupied by building footprints as defined by local zoning.",
    "建筑占地面积占地块总面积的百分比。露天停车场通常不计入建筑覆盖率，但不透水的停车场铺装通常计入不透水面积。",
  ],
  [
    "FAR|floor area ratio",
    "容积率",
    "The sum of counted floor areas divided by the lot area. Check the zoning rules for exclusions.",
    "计容总建筑面积除以地块面积。多层建筑要把各层计容面积相加，不能只看首层占地。",
  ],
  [
    "parcel|lot area",
    "地块与地块面积",
    "A parcel is a defined tract of land. Its area is often the denominator for zoning ratios.",
    "地块是有明确边界的一块土地。计算容积率或覆盖率时，通常用地块总面积作分母。",
  ],
  [
    "paving",
    "铺装",
    "A constructed ground surface, such as asphalt, concrete or pavers. Permeability depends on the entire assembly.",
    "铺在地面上的材料和构造。普通混凝土路面通常不透水，透水砖配合透水基层则可让雨水下渗。",
  ],
  [
    "runoff",
    "地表径流",
    "Water flowing over land rather than soaking into the ground.",
    "降水中沿地表流走的部分。暴雨强度、土壤渗透性和地面覆盖都会影响径流量。",
  ],
  [
    "slope|grade",
    "坡度",
    "For a uniform incline, percent slope equals vertical change divided by horizontal run times 100.",
    "坡度百分比 = 高差 ÷ 水平距离 × 100%。分母用水平距离，不用斜面长度。",
  ],
  [
    "tributary area",
    "从属面积",
    "The area contributing load to a particular structural element.",
    "将荷载传给某个结构构件的区域。均布面荷载乘以从属面积可估算该构件承担的荷载。",
  ],
  [
    "thermal bridging|thermal bridge",
    "热桥",
    "A relatively conductive path through the building envelope that increases heat transfer.",
    "围护结构中传热较快的局部通道，例如穿过保温层的金属构件。连续保温可以减轻热桥效应。",
  ],
  [
    "VAV",
    "变风量系统",
    "A variable air volume system regulates the airflow supplied to a zone as its load changes.",
    "变风量系统根据区域负荷调节送风量。不同区域的末端装置可以分别控制风量。",
  ],
  [
    "occupant load",
    "设计人数",
    "The number of people used to size egress and other life safety provisions.",
    "用于确定疏散能力等要求的人数。按面积估算时，要先确认规范要求使用净面积还是总面积。",
  ],
];
const terms = new Map(
  glossary.flatMap(([names], index) =>
    names.split("|").map((name) => [name.toLowerCase(), index]),
  ),
);
const termPattern = new RegExp(
  "\\b(" + [...terms.keys()].join("|") + ")\\b",
  "gi",
);
function studyPrompt(text) {
  return text
    .split(termPattern)
    .map((word, i) =>
      i % 2
        ? btn("term:" + terms.get(word.toLowerCase()), esc(word), "term")
        : esc(word),
    )
    .join("");
}
function showTerm(index, label) {
  const [, zh, en, detail] = glossary[index];
  const panel = document.createElement("dialog");
  panel.className = "definition";
  panel.setAttribute("aria-labelledby", "term-title");
  panel.innerHTML = `<form method="dialog"><button aria-label="Close">×</button></form>
 <small>Knowledge · ARE Studio</small><h2 id="term-title">${esc(label)}</h2>
 <p>${esc(en)}</p>${state.settings.zh ? `<section lang="zh-Hans"><strong>${zh}</strong><p>${detail}</p></section>` : ""}`;
  document.body.append(panel);
  panel.onclose = () => panel.remove();
  panel.onclick = (e) => {
    if (e.target === panel && e.clientY < panel.getBoundingClientRect().top)
      panel.close();
  };
  panel.showModal();
}

function languageSwitch(zh) {
  return `<div class="language-switch" role="group" aria-label="${zh ? "解析语言" : "Explanation language"}">
    ${[
      ["zh-Hans", "简体中文"],
      ["en", "English"],
    ]
      .map(([lang, label]) => {
        const selected = zh === (lang === "zh-Hans");
        return btn(
          selected ? "current-language" : "zh",
          label,
          "",
          `lang="${lang}" aria-pressed="${selected}"`,
        );
      })
      .join("")}
  </div>`;
}
function feedback(q, h) {
  const zh = state.settings.zh;
  const local = (cn, en) => (zh ? cn : en);
  const verdict = h.ok
    ? local("回答正确", "Correct")
    : local("回答错误", "Incorrect");
  const answer = q.selfCheck
    ? local("自评", "Self-check")
    : q.kind === "pdf_item"
      ? local("暂定答案", "Provisional key")
      : local("正确答案", "Answer");
  const choice = q.selfCheck
    ? h.ok
      ? local("已掌握", "Remembered")
      : local("再复习", "Review again")
    : q.answer
        .map((i) => {
          const letter = String.fromCharCode(65 + i);
          return letter === q.choices[i]
            ? letter
            : letter + " · " + esc(q.choices[i]);
        })
        .join(" + ");
  // Some banks append a formula already present in the translated solution.
  const lines = local(q.zh, q.en).trim().split("\n");
  const formula = lines.at(-1).trim();
  if (formula.includes("=") && lines.slice(0, -1).join("\n").includes(formula))
    lines.pop();
  const concept = q.concept,
    detail = zh ? concept?.zh : concept?.en;
  return `<div class="explain" lang="${local("zh-Hans", "en")}">
    ${languageSwitch(zh)}
    <b class="result-line ${h.ok ? "good" : "bad"}">${icon(h.ok ? "check" : "wrong")}${verdict}</b>
    <div class="answer-line"><small>${answer}</small><strong>${choice}</strong></div>
    ${
      concept
        ? `<section class="concept"><small>${local("知识点", "Key concept")}</small>
    <strong lang="en">${esc(concept.term)}</strong>${detail ? `<p lang="${local("zh-Hans", "en")}">${esc(detail)}</p>` : ""}</section>`
        : ""
    }
    <b>${local("本题解法", "Explanation")}</b>
    <p class="reason" lang="${local("zh-Hans", "en")}">${esc(lines.join("\n"))}</p>
    ${images(q.back)}
    ${q.reference ? `<details class="reference"><summary>${local("查看参考资料", "References")}</summary><small>${esc(q.reference)}</small></details>` : ""}
  </div>`;
}
function mark(id) {
  id = replacements.get(id) ?? id;
  return btn(
    "mark:" + id,
    icon("Review"),
    state.bookmarks.includes(id) ? "marked" : "",
    'aria-label="Toggle bookmark" aria-pressed="' +
      state.bookmarks.includes(id) +
      '"',
  );
}
function review() {
  const wrong = missed(),
    saved = state.bookmarks,
    map = byId(),
    recent = latest();
  return (
    "<h1>Review</h1>" +
    [
      ["Incorrect answers", wrong, "wrong"],
      ["Bookmarks", saved, "Review"],
      ...(cleanBank
        ? [
            [
              "Archived mistakes",
              [...recent.values()]
                .filter((h) => !h.ok && archivedIds.has(h.id))
                .map((h) => h.id),
              "archive",
            ],
          ]
        : []),
    ]
      .map(
        ([title, ids, k]) => `
 <h2>${title} · ${ids.length}</h2>${k === "archive" ? "<p>Past attempts only · excluded from practice scores for new questions.</p>" : ids.length ? btn(k === "wrong" ? "retry" : "saved", "Practice set", "primary") : "<p>Nothing here yet.</p>"}
 ${ids
   .map((id) => {
     const q = map.get(id),
       h = recent.get(id);
     return `<details class="card pad"><summary>${esc(q.prompt)}</summary>${mark(id)}${front(q)}${h ? "Your latest answer · " + h.picks.map((i) => esc(q.choices[i])).join(", ") + feedback(q, h) : ""}</details>`;
   })
   .join("")}`,
      )
      .join("")
  );
}
function analytics() {
  const map = byId();
  return (
    "<h1>Progress</h1><p>" +
    state.history.length +
    ` answers · All-time accuracy${hasLibrary ? " · includes self-ratings and provisional keys" : ""}</p>` +
    [
      ["Division", divs, "division"],
      ["Topic", topics(), "topic"],
    ]
      .map(
        ([label, group, k]) =>
          "<h2>By " +
          label.toLowerCase() +
          '</h2><section class="card pad">' +
          group
            .map((x) => {
              const a = state.history.filter((h) => map.get(h.id)[k] === x),
                n = a.filter((h) => h.ok).length,
                v = pct(n, a.length);
              return `<div class="flex"><b>${esc(x)}</b><small>${n}/${a.length} correct · ${a.length ? v + "%" : "—"}</small></div>${bar(v)}`;
            })
            .join("") +
          "</section>",
      )
      .join("")
  );
}
function study() {
  const a = state.session,
    rows = state.history.slice(a.start),
    i = rows.length - Number(a.feedback),
    map = byId();
  if (i === a.ids.length || (a.end && Date.now() >= a.end)) {
    const n = rows.filter((h) => h.ok).length;
    return (
      `<h1>Session results</h1><section class="card pad"><h2>${pct(n, a.ids.length)}% · ${n} of ${a.ids.length} correct</h2><p>${a.ids.length - rows.length} unanswered</p>${btn("finish", "Done", "primary")}</section>` +
      rows
        .map((h) => {
          const q = map.get(h.id);
          return `<details class="card pad"><summary>${h.ok ? "✓" : "×"} · ${esc(q.prompt)}</summary>${mark(q.id)}${front(q)}Your answer · ${h.picks.map((j) => esc(q.choices[j])).join(", ")}${feedback(q, h)}</details>`;
        })
        .join("")
    );
  }
  const q = map.get(a.ids[i]),
    h = rows[i],
    multi = q.answer.length > 1;
  return `<div class="flex"><b>${esc(a.name)} · ${i + 1}/${a.ids.length}</b>${a.end ? '<b id="timer"></b>' : ""}${mark(q.id)}</div>${bar(pct(i + 1, a.ids.length))}
 <section class="card pad"><small>${q.division} · ${q.objective === "—" ? "Source study" : q.objective + " " + objective(q.division, q.objective)} · ${esc(q.topic)}</small>
 <h2>${a.end ? esc(q.prompt) : studyPrompt(q.prompt)}</h2>${note(q) ? `<p>${note(q)}</p>` : ""}${front(q)}
 ${q.selfCheck && !h ? `<details><summary>Reveal solution & rate yourself</summary>${images(q.back)}` : ""}
 <p>${q.selfCheck ? "Self-assessment" : multi ? "Select all that apply" : "Select one answer"}</p>
 ${q.choices
   .map((x, j) => {
     const selected = (h ? h.picks : picks).includes(j);
     return btn(
       "pick:" + j,
       `<b>${String.fromCharCode(65 + j)}</b> ${q.tiles?.[j] ? `<span>${images(q.tiles[j])}</span>` : esc(x)} ${h && q.answer.includes(j) ? icon("check") : selected ? icon(h ? "wrong" : "check") : ""}`,
       "option " +
         (h && q.answer.includes(j)
           ? "good"
           : selected
             ? h
               ? "bad"
               : "chosen"
             : ""),
       'aria-pressed="' + selected + '" ' + (h ? "disabled" : ""),
     );
   })
   .join("")}
 ${q.selfCheck && !h ? "</details>" : ""}
 ${h ? feedback(q, h) : ""}
 ${btn(h ? "next" : "submit", h ? (i + 1 === a.ids.length ? "View results" : "Next question") : a.end ? "Submit & continue" : "Check answer", "primary", !h && !picks.length ? "disabled" : "")}</section>`;
}
function settings() {
  const s = state.settings;
  return `<h1>Settings</h1>${window.encryptedLibrary ? btn("lock", "Lock library", "link") : ""}<section class="card pad"><b>Local profile · ${esc(profile)}</b>
 <p>Profiles separate records on this device. Anyone using this browser can switch profiles.</p>
 ${btn("profile", "Switch or create profile", "link")}
 ${select(
   "theme",
   "Appearance",
   [
     ["auto", "System"],
     ["light", "Light"],
     ["dark", "Dark"],
   ],
   s.theme,
 )}
 ${btn("goal", "Daily goal · " + s.goal, "link")} <label>Explanation language</label>${languageSwitch(s.zh)}</section>
 <h2>Data protection</h2><section class="card pad">
 <b>${window.encryptedLibrary ? "Encrypted library · Images available offline once cached" : hosted ? "Online access required" : offline ? "Offline files ready" : "Offline cache not confirmed"}</b><p>Last export requested · ${state.exported ? new Date(state.exported).toLocaleString() : "Never"}</p>
 <p>Save a copy to Files weekly. Clearing browser data removes local records and snapshots.</p>
 ${btn("export", "Export full backup", "primary")}
 <label>Restore full backup<input type="file" id="restore" accept=".json,application/json"></label>
 <div id="snapshots"></div></section>
 <h2>Question bank</h2><section class="card pad">${starter.length} built in · ${state.custom.length} imported
 <p>${btn("template", "Download JSON template", "link")}</p>
 <label>Add questions<input type="file" id="import" accept=".json,application/json"></label>
 </section><p>ARE Studio ${hasLibrary ? "V2.1" : "V1"} · Objectives mapped to the <a href="https://www.ncarb.org/sites/default/files/ARE5-Guidelines.pdf" rel="noreferrer" target="_blank">NCARB ARE 5.0 Guidelines</a> (October 2026).</p>`;
}
const tabs = {
  Home: home,
  Practice: practice,
  Review: review,
  Progress: analytics,
};
function render(top = false) {
  const expanded = [...document.querySelectorAll("details[open] summary")].map(
    (n) => n.textContent,
  );
  document.documentElement.dataset.theme = state.settings.theme;
  $("header").innerHTML =
    btn("Home", icon("logo") + "ARE Studio", "brand") +
    "<small>" +
    icon("check") +
    " Saved locally</small>" +
    btn("Settings", icon("settings"), "gear", 'aria-label="Settings"');
  $("nav").innerHTML = Object.keys(tabs)
    .map((k) =>
      btn(
        k,
        icon(k) + k,
        page === k || (page === "Study" && k === "Practice") ? "active" : "",
      ),
    )
    .join("");
  $("main").innerHTML =
    { ...tabs, Settings: settings, Study: study }[page]() +
    "<footer>Independent study tool · Not an official NCARB product</footer>";
  if (!top)
    document
      .querySelectorAll("details")
      .forEach(
        (d) =>
          (d.open = expanded.includes(d.querySelector("summary").textContent)),
      );
  if (page === "Settings") snapshots().catch(fail);
  if (top) scrollTo(0, 0);
  tick();
}
async function snapshots() {
  const keys = await request(
    db.transaction("records").objectStore("records").getAllKeys(),
  );
  const el = $("#snapshots");
  if (el)
    el.innerHTML =
      "<h3>Local recovery</h3>" +
      keys
        .reverse()
        .filter(
          (k) =>
            k === "before-clean" || k === "previous" || k.startsWith("daily:"),
        )
        .map((k) =>
          btn(
            "recover:" + k,
            k === "before-clean"
              ? "Before Clean 755"
              : k === "previous"
                ? "Before last restore"
                : k.slice(6),
            "link",
          ),
        )
        .join(" ");
}
function tick() {
  if (!$("#timer")) return;
  const left = Math.ceil((state.session.end - Date.now()) / 1000);
  if (left <= 0) {
    render(true);
    return;
  }
  $("#timer").textContent =
    Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0");
}
setInterval(() => {
  if (!busy) tick();
}, 500);
function go(p) {
  page = p;
  if (page === "Study") picks = [];
  render(true);
}
function configure(d = "", m = "Practice") {
  division = d;
  section = obj = topic = "";
  format = "quiz";
  mode = m;
  go("Practice");
}
async function save(change, replacing = false) {
  $("header small").textContent = "Saving…";
  const next = structuredClone(state);
  change(next);
  await commit(next, replacing);
}
async function start(name, ids, n = ids.length, minutes = 0, ordered = false) {
  if (!ids.length)
    throw Error("暂无到期题目。可切换题源，或到 Review 手动重练。");
  if (
    state.session &&
    !confirm(
      "Replace the previous session? Recorded answers will stay in history.",
    )
  )
    return;
  if (!ordered) ids = shuffled(ids);
  await save(
    (s) =>
      (s.session = {
        name,
        ids: ids.slice(0, n),
        archiveStudy: ids.some((id) => archivedIds.has(id)),
        start: s.history.length,
        feedback: false,
        end: minutes ? Date.now() + minutes * 60000 : 0,
      }),
  );
  go("Study");
}
function download(data, name) {
  const href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = href;
  link.download = name + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
async function restore(raw) {
  const data = validate(raw);
  if (
    !confirm(
      "Replace this profile with " +
        data.history.length +
        " answers and " +
        data.custom.length +
        " imported questions? This also replaces the previous recovery copy.",
    )
  )
    return;
  $("header small").textContent = "Saving…";
  await commit(data, true);
  configure();
}
async function action(k, trigger) {
  if (k === "lock") return location.reload();
  const a = state.session;
  if (
    ["Review", "Progress"].includes(k) &&
    a?.end > Date.now() &&
    state.history.length - a.start < a.ids.length
  )
    throw Error("Review and analytics unlock after your timed mock.");
  if (k === "Practice") return configure();
  if (k in tabs || k === "Settings" || k === "Study") return go(k);
  if (divs.includes(k)) return configure(k);
  if (k === "mock") return configure("", "Timed mock");
  if (k === "daily" || k === "random") {
    const source = hasLibrary ? dailySource() : "quiz";
    const remaining =
      state.settings.goal - state.history.filter((h) => h.day === day()).length;
    return start(
      k === "daily" ? "Daily practice" : "Random practice",
      schedule(
        all().filter((q) => inGroup(q, hasLibrary ? source : "quiz")),
        state.history,
      ),
      k === "daily" && remaining > 0 ? remaining : 10,
      0,
      true,
    );
  }
  if (k === "retry" || k === "saved")
    return start(
      k === "retry" ? "Incorrect answers" : "Bookmarks",
      k === "retry" ? missed() : [...state.bookmarks],
    );
  if (k === "begin") {
    if (
      !$("#count").reportValidity() ||
      ($("#minutes") && !$("#minutes").reportValidity())
    )
      return;
    return start(
      (division || "Mixed") + " · " + mode,
      mode === "Practice"
        ? schedule(pool(), state.history)
        : pool().map((q) => q.id),
      +$("#count").value,
      Number($("#minutes")?.value || 0),
      mode === "Practice",
    );
  }
  if (k.startsWith("mark:")) {
    const id = k.slice(5);
    if (state.bookmarks.includes(id) && !confirm("Remove this bookmark?"))
      return;
    await save(
      (s) =>
        (s.bookmarks = s.bookmarks.includes(id)
          ? s.bookmarks.filter((v) => v !== id)
          : [...s.bookmarks, id]),
    );
  }
  if (k === "goal") {
    const goal = prompt("Questions per day (1–500)", state.settings.goal);
    if (goal === null) return;
    check(
      Number.isInteger(+goal) && +goal >= 1 && +goal <= 500,
      "Enter a goal from 1 to 500.",
    );
    await save((s) => (s.settings.goal = +goal));
  }
  if (k === "current-language") return;
  if (k === "zh") {
    const groups = [...document.querySelectorAll(".language-switch")];
    const index = groups.findIndex((g) => g.contains(trigger));
    const y = groups[index]?.getBoundingClientRect().top;
    await save((s) => (s.settings.zh = !s.settings.zh));
    render();
    const current = document.querySelectorAll(".language-switch")[index];
    if (current) {
      scrollBy(0, current.getBoundingClientRect().top - y);
      current
        .querySelector("[aria-pressed=true]")
        .focus({ preventScroll: true });
    }
    return;
  }
  if (k === "profile") {
    const name = prompt(
      "Enter a new or existing profile name",
      profile,
    )?.trim();
    if (!name) return;
    check(name.length <= 60, "Use up to 60 characters.");
    localStorage.setItem(profileKey, name);
    location.reload();
    return;
  }
  if (k === "finish") {
    await save((s) => (s.session = null));
    return go("Home");
  }
  if (k === "next") {
    await save((s) => (s.session.feedback = false));
    return go("Study");
  }
  if (k.startsWith("pick:") || k === "submit") {
    if (a.end && a.end <= Date.now()) return render(true);
    const id = a.ids[state.history.length - a.start],
      q = byId().get(id);
    if (a.feedback || !q) return;
    if (k === "submit") {
      check(selection(picks, q), "Choose an answer.");
      const time = Date.now();
      await save((s) => {
        s.history.push({
          id,
          picks: [...picks],
          time,
          day: day(time),
          ok: correct(q, picks),
        });
        s.session.feedback = !a.end;
      });
      picks = [];
      render(!!a.end);
      if (!a.end) $(".explain").scrollIntoView({ block: "start" });
      return;
    }
    const j = Number(k.slice(5));
    picks =
      q.answer.length === 1
        ? [j]
        : picks.includes(j)
          ? picks.filter((v) => v !== j)
          : [...picks, j];
  }
  if (k === "template")
    download(
      {
        version: 1,
        questions: [
          {
            ...starter[2],
            concept: {
              term: "Example term",
              zh: "用简体中文解释概念及常见误区。",
              en: "Explain the idea in plain English.",
              tag: "example-topic",
            },
            id: "custom-001",
            prompt:
              "Replace this example before importing. " + starter[2].prompt,
          },
        ],
      },
      "question-template",
    );
  if (k === "export") {
    const exported = Date.now();
    download({ ...state, exported }, "ARE-backup-" + day() + "-" + exported);
    await save((s) => (s.exported = exported));
  }
  if (k.startsWith("recover:")) return restore(await read(k.slice(8)));
  render();
}
async function change(el) {
  const v = el.value;
  switch (el.id) {
    case "source":
      localStorage.setItem(key + ":source", v);
      break;
    case "theme":
      await save((s) => (s.settings.theme = v));
      break;
    case "format":
      format = v;
      mode = "Practice";
      topic = section = obj = "";
      break;
    case "mode":
      mode = v;
      break;
    case "division":
      topic = "";
      division = v;
      section = obj = "";
      break;
    case "section":
      topic = "";
      section = v;
      obj = "";
      break;
    case "obj":
      topic = "";
      obj = v;
      break;
    case "topic":
      topic = v;
      break;
    case "import":
    case "restore": {
      const f = el.files[0];
      el.value = "";
      if (!f) return;
      const data = JSON.parse(await f.text());
      if (el.id === "restore") return restore(data);
      const qs = bank(data, records());
      if (!confirm("Add " + qs.length + " questions to this profile?")) return;
      await save((s) => (s.custom = s.custom.concat(qs)));
      break;
    }
    default:
      return;
  }
  render();
}
function fail(e) {
  const box = $("[role=alert]");
  box.hidden = false;
  box.textContent = e.message + " · Tap to dismiss";
  box.onclick = () => (box.hidden = true);
  if ($("header small")?.textContent === "Saving…")
    $("header small").textContent = "Save failed";
}
async function run(fn) {
  if (busy) return;
  busy = true;
  try {
    await fn();
  } catch (e) {
    fail(e);
  } finally {
    busy = false;
  }
}
document.onclick = (e) => {
  const b = e.target.closest("[data-do]");
  if (b?.dataset.do.startsWith("term:"))
    return showTerm(Number(b.dataset.do.slice(5)), b.textContent);
  if (b) run(() => action(b.dataset.do, b));
};
document.onchange = (e) => run(() => change(e.target));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !busy && page === "Home" && state && $(".brand"))
    render();
});
const profileKey =
  "studio-profile:" + location.pathname.replace(/index.html$/, "");
async function boot() {
  profile = localStorage.getItem(profileKey) || "Personal";
  if (hosted && !hasLibrary)
    throw Error("Library unavailable. Sign in again and reload.");
  starter = bank(
    window.embeddedBank ||
      (await (await fetch("./data/questions.json")).json()),
  );
  if (cleanBank) {
    const data = window.embeddedBank;
    archive = data.archive;
    bank({ version: 1, questions: archive }, starter);
    archivedIds = new Set(archive.map((q) => q.id));
    replacements = new Map(Object.entries(data.replacements));
  }
  await openStore(profile);
  render();
  if (!hosted && "serviceWorker" in navigator && !window.embeddedBank) {
    await navigator.serviceWorker.register("./sw.js");
    await navigator.serviceWorker.ready;
    offline = true;
    if (page === "Settings") render();
  }
}
boot().catch((e) => {
  if (!$(".brand"))
    $("main").textContent =
      "Could not open study data. Keep browser storage intact and retry.";
  fail(e);
});
