const LEVELS = ["Remember","Understand","Apply","Analyse","Evaluate","Create"];
const CATS = ["Strong","Developing","Needs Improvement","Requires Support"];
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// ---------- calculations ----------
function mark(v) {
  const s = String(v ?? "").trim().replace("½", " 1/2").trim();
  let m;
  if ((m = s.match(/^(\d+)\s+1\/2$/))) return +m[1] + 0.5;
  if ((m = s.match(/^(\d+)\/([1-9]\d*)$/))) return m[1] / m[2];
  return /^\d+(\.\d+)?$/.test(s) ? +s : null;
}
const pct = (got, max) => (max ? Math.round((got / max) * 10000) / 100 : null);
// "X" means an optional question the student did not choose: excluded, never counted as zero.
function score(questions, marks) {
  const levels = Object.fromEntries(LEVELS.map((l) => [l, { got: 0, max: 0 }]));
  let got = 0, max = 0;
  questions.forEach((q) => {
    const m = mark(marks[q.qNo]);
    if (m === null) return;
    levels[q.level].got += m; levels[q.level].max += +q.max;
    got += m; max += +q.max;
  });
  return { got, max, pct: pct(got, max), levels: LEVELS.map((l) => pct(levels[l].got, levels[l].max)) };
}
const category = (p, t) => (p === null ? "N/A" : p >= t[0] ? CATS[0] : p >= t[1] ? CATS[1] : p >= t[2] ? CATS[2] : CATS[3]);
const avg = (a) => { const v = a.filter((x) => x !== null); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length * 100) / 100 : null; };
const show = (p) => (p === null ? "N/A" : p + "%");
if (typeof module !== "undefined") module.exports = { mark, score, category, avg };

// ---------- app ----------
if (typeof document !== "undefined") {
let db = { exams: [], current: null, thresholds: [75, 50, 30] };
let canSave = true;
try { db = JSON.parse(localStorage.getItem("btas")) || db; } catch { canSave = false; }
const images = {}; // sheet previews are kept only until the page is closed
let page = "Dashboard", openSheet = null, pick = 0, charts = [];

const save = () => { if (!canSave) return say("Saving is unavailable. Download a backup.", 1); try { localStorage.setItem("btas", JSON.stringify(db)); } catch { say("Could not save: browser storage is full or blocked.", 1); } };
function say(text, bad) { const m = $("#msg"); m.hidden = !text; m.textContent = text; m.className = "status " + (bad ? "error" : "info"); }
const exam = () => db.exams.find((e) => e.id === db.current);
const approved = () => exam().sheets.filter((s) => s.approved);
const table = (head, rows) => `<div class="scroll"><table><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</table></div>`;
const btn = (act, label, i = "") => `<button class="btn btn-primary" data-act="${act}" data-i="${i}">${label}</button> `;
const input = (id, label, type = "text", value = "") => `<div class="field"><label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(value)}"></div>`;
function chart(id, type, labels, datasets) {
  charts.push(new Chart($("#" + id), { type, data: { labels, datasets }, options: type === "bar" ? { scales: { y: { beginAtZero: true, max: 100 } } } : type === "radar" ? { scales: { r: { min: 0, max: 100 } } } : {} }));
}
const canvas = (...ids) => `<div class="charts">${ids.map((i) => `<div><canvas id="${i}"></canvas></div>`).join("")}</div>`;
function csv(name, rows) {
  const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };
  download(name, rows.map((r) => r.map(cell).join(",")).join("\n"), "text/csv");
}
function download(name, text, type) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); }

const PAGES = {
  Dashboard: () => `<h2>Examinations</h2>${db.exams.length ? table(["Exam","Subject","Class","Date","Approved sheets",""], db.exams.map((e) => [esc(e.name), esc(e.subject), esc(e.cls + " " + e.section), esc(e.date), e.sheets.filter((s) => s.approved).length, btn("open", e.id === db.current ? "Selected" : "Select", e.id)])) : "<p>No examinations yet. Start with Create Examination.</p>"}
    ${btn("backup", "Download backup")}<label>Restore backup <input type="file" id="restore" accept=".json"></label>`,
  "Create Examination": () => `<h2>Create examination</h2><div class="info-grid">${input("name","Examination name")}${input("session","Academic session")}${input("subject","Subject")}${input("cls","Class")}${input("section","Section")}${input("date","Date","date")}${input("max","Maximum marks","number")}${input("count","Number of questions (up to 40)","number")}${input("students","Number of students","number")}</div>${btn("create","Create")}`,
  "Question Classification": () => { const e = exam(); return `<h2>Question classification</h2><p>Upload the question paper (PDF or photo). The file is sent to Google Gemini.</p><input type="file" id="paper" accept="image/*,application/pdf">
    ${table(["Q","Question","Level","Max","AI note"], e.questions.map((q, i) => [q.qNo, `<textarea data-q="${i}" data-k="text">${esc(q.text)}</textarea>`, `<select data-q="${i}" data-k="level"><option value="">Choose</option>${LEVELS.map((l) => `<option ${l === q.level ? "selected" : ""}>${l}</option>`).join("")}</select>`, `<input data-q="${i}" data-k="max" value="${esc(q.max)}">`, esc(q.confidence ? q.confidence + ": " + q.reason : "")]))}
    <p>${e.approved ? "Approved." : "Not approved yet."}</p>${btn("approveQ","Approve classifications")}`; },
  "Upload Answer Sheets": () => `<h2>Upload marks sheets</h2><p>One student per file (photo or one-page PDF). You can select many. Each is sent to Google Gemini.</p><input type="file" id="sheets" multiple accept="image/*,application/pdf"><p>${btn("manual","Enter a sheet by hand")}</p>`,
  "Marks Verification": () => {
    const e = exam(), s = e.sheets[openSheet];
    let h = `<h2>Marks verification</h2>${table(["Roll","Name","Status",""], e.sheets.map((x, i) => [esc(x.roll), esc(x.name), x.approved ? "Approved" : "Needs checking", btn("review","Open",i) + btn("delete","Delete",i)]))}`;
    if (!s) return h;
    const img = images[s.id], sum = e.questions.reduce((t, q) => t + (mark(s.marks[q.qNo]) || 0), 0);
    return h + `<p>Type X only for an optional question the student did not choose. Enter 0 where zero applies.</p><div class="sheet"><div>${img ? (img.startsWith("data:application/pdf") ? `<embed src="${img}">` : `<img src="${img}" alt="Uploaded sheet">`) : "No preview. Check against the paper sheet."}</div><div>${input("roll","Roll number","text",s.roll)}${input("sname","Student name","text",s.name)}
      ${table(["Q","Marks","Reading"], e.questions.map((q) => [q.qNo + " (max " + esc(q.max) + ")", `<input data-m="${q.qNo}" value="${esc(s.marks[q.qNo])}">`, esc(s.status[q.qNo] || "manual")]))}
      <p>Sum of marks: <b>${sum}</b>. Total written on sheet: <b>${esc(s.total || "not read")}</b></p>${btn("approveS","Approve sheet")}</div></div>`;
  },
  "Student Analytics": () => {
    const list = approved(); if (!list.length) return "<p>Approve at least one marks sheet first.</p>";
    const e = exam(), s = list[pick] || list[0], r = score(e.questions, s.marks), ranked = LEVELS.map((l, i) => [l, r.levels[i]]).filter((x) => x[1] !== null).sort((a, b) => b[1] - a[1]);
    const weak = ranked.filter((x) => x[1] < db.thresholds[0]);
    return `<select id="pick">${list.map((x, i) => `<option value="${i}" ${x === s ? "selected" : ""}>${esc(x.roll + " " + x.name)}</option>`).join("")}</select><h2>${esc(s.name || "Roll " + s.roll)}</h2>
      <p>${esc(e.name)}, ${esc(e.subject)}, class ${esc(e.cls + " " + e.section)}, roll ${esc(s.roll)}. Total ${r.got}/${r.max} (${show(r.pct)}).</p>
      ${table(["Level","Score","Category"], LEVELS.map((l, i) => [l, show(r.levels[i]), category(r.levels[i], db.thresholds)]))}
      <p>Strongest: ${ranked[0]?.[0] || "N/A"}. Weakest: ${ranked.at(-1)?.[0] || "N/A"}.</p><p>Practise next: ${weak.map((x) => x[0]).join(", ") || "no gaps below the Strong level"}.</p>${canvas("c1","c2")}${btn("print","Print or save as PDF")}`;
  },
  "Classroom Analytics": () => {
    const list = approved(); if (!list.length) return "<p>Approve at least one marks sheet first.</p>";
    const e = exam(), res = list.map((s) => score(e.questions, s.marks)), all = res.map((r) => r.pct).filter((p) => p !== null);
    const lv = LEVELS.map((_, i) => avg(res.map((r) => r.levels[i])));
    const ranked = LEVELS.map((l, i) => [l, lv[i]]).filter((x) => x[1] !== null).sort((a, b) => b[1] - a[1]);
    const qs = e.questions.map((q) => ({ q: q.qNo, p: avg(list.map((s) => { const m = mark(s.marks[q.qNo]); return m === null ? null : pct(m, +q.max); })) }));
    const low = qs.filter((x) => x.p !== null).sort((a, b) => a.p - b.p).slice(0, 5);
    return `<h2>Classroom analytics</h2><p>Students: ${list.length}. Average: ${show(avg(all))}. Highest: ${show(all.length ? Math.max(...all) : null)}. Lowest: ${show(all.length ? Math.min(...all) : null)}.</p>
      <p>Strongest level: ${ranked[0]?.[0] || "N/A"}. Weakest: ${ranked.at(-1)?.[0] || "N/A"}. Lowest questions: ${low.map((x) => `Q${x.q} (${x.p}%)`).join(", ")}.</p>
      <p>Need support: ${list.filter((_, i) => category(res[i].pct, db.thresholds) === CATS[3]).map((s) => esc(s.roll)).join(", ") || "none"}.</p>
      ${table(["Category","Students"], CATS.map((c) => [c, res.filter((r) => category(r.pct, db.thresholds) === c).length]))}
      ${canvas("c1","c2","c3","c4","c5")}<h3>Heatmap</h3>${table(["Roll", ...LEVELS], list.map((s, i) => [esc(s.roll), ...res[i].levels.map((p) => `<div style="background:rgba(30,120,90,${(p ?? 0) / 200})">${show(p)}</div>`)]))}${btn("print","Print or save as PDF")}`;
  },
  "Examination History": () => `<h2>History</h2>${table(["Exam","Subject","Class","Date","Class average"], [...db.exams].sort((a, b) => a.date.localeCompare(b.date)).map((e) => [esc(e.name), esc(e.subject), esc(e.cls + " " + e.section), esc(e.date), show(avg(e.sheets.filter((s) => s.approved).map((s) => score(e.questions, s.marks).pct)))]))}`,
  Reports: () => `<h2>Reports</h2><p>For PDF reports, use the print button on the analytics pages.</p>${btn("csvS","Student results CSV")}${btn("csvQ","Question data CSV")}`,
  Settings: () => `<h2>Performance thresholds (%)</h2><div class="info-grid">${db.thresholds.map((t, i) => input("t" + i, CATS[i] + " from", "number", t)).join("")}</div>${btn("thresholds","Save")}`,
};

function render() {
  charts.forEach((c) => c.destroy()); charts = [];
  $("#nav").innerHTML = Object.keys(PAGES).map((p) => `<button class="btn ${p === page ? "btn-primary" : "btn-ghost"}" data-page="${p}">${p}</button>`).join("");
  const needsExam = !["Dashboard","Create Examination","Examination History","Settings"].includes(page);
  if (needsExam && !exam()) { $("#view").innerHTML = "<p>Create or select an examination first.</p>"; return; }
  if (/Upload|Verification|Analytics|Reports/.test(page) && !exam()?.approved && needsExam) { $("#view").innerHTML = "<p>Approve the question classifications first.</p>"; return; }
  $("#view").innerHTML = PAGES[page]();
  if (!window.Chart || !/Analytics/.test(page) || !$("#c1")) return;
  const e = exam(), list = approved(), res = list.map((s) => score(e.questions, s.marks));
  const vals = page === "Student Analytics" ? (res[pick] || res[0]).levels : LEVELS.map((_, i) => avg(res.map((r) => r.levels[i])));
  chart("c1", "bar", LEVELS, [{ label: "Score %", data: vals }]);
  chart("c2", "radar", LEVELS, [{ label: "Score %", data: vals }]);
  if (page === "Classroom Analytics") {
    chart("c3", "pie", CATS, [{ data: CATS.map((c) => res.filter((r) => category(r.pct, db.thresholds) === c).length) }]);
    chart("c4", "bar", list.map((s) => s.roll), [{ label: "Student %", data: res.map((r) => r.pct) }, { label: "Class average %", data: res.map(() => avg(res.map((r) => r.pct))) }]);
    chart("c5", "bar", e.questions.map((q) => "Q" + q.qNo), [{ label: "Question average %", data: e.questions.map((q) => avg(list.map((s) => { const m = mark(s.marks[q.qNo]); return m === null ? null : pct(m, +q.max); }))) }]);
  }
}

// Shrinks photos so they fit Netlify's upload limit.
async function readFile(file) {
  let url;
  if (file.type.startsWith("image/")) {
    const bmp = await createImageBitmap(file), k = Math.min(1, 2000 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = bmp.width * k; c.height = bmp.height * k; c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    url = c.toDataURL("image/jpeg", 0.85);
  } else {
    if (file.size > 4e6) throw new Error("PDF is over 4 MB.");
    url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file); });
  }
  return { url, imageBase64: url.split(",")[1], mimeType: url.slice(5, url.indexOf(";")) };
}
async function ai(fn, f) {
  const res = await fetch("/.netlify/functions/" + fn, { method: "POST", body: JSON.stringify(f) });
  const body = await res.json().catch(() => ({ error: "The server did not respond in time." }));
  if (!res.ok || body.error) throw new Error(body.error);
  return body;
}
const newSheet = () => ({ id: Date.now() + Math.random(), roll: "", name: "", marks: {}, status: {}, total: "", approved: false });

const ACTIONS = {
  open: (i) => { db.current = +i; openSheet = null; pick = 0; },
  create: () => {
    const v = (id) => $("#" + id).value.trim(), count = +v("count");
    if (!v("name") || !v("subject") || !v("cls") || !(+v("max") > 0) || !Number.isInteger(count) || count < 1 || count > 40) throw new Error("Fill in name, subject, class, maximum marks and 1–40 questions.");
    const e = { id: Date.now(), name: v("name"), session: v("session"), subject: v("subject"), cls: v("cls"), section: v("section"), date: v("date"), max: +v("max"), students: v("students"), approved: false, sheets: [], questions: Array.from({ length: count }, (_, i) => ({ qNo: i + 1, text: "", level: "", max: "" })) };
    db.exams.push(e); db.current = e.id; page = "Question Classification";
  },
  approveQ: () => {
    const e = exam();
    if (e.questions.some((q) => !LEVELS.includes(q.level) || !(mark(q.max) > 0))) throw new Error("Every question needs a level and maximum marks.");
    e.questions.forEach((q) => (q.max = mark(q.max)));
    e.approved = true;
  },
  manual: () => { openSheet = exam().sheets.push(newSheet()) - 1; page = "Marks Verification"; },
  review: (i) => { openSheet = +i; },
  delete: (i) => { const b = $(`[data-act="delete"][data-i="${i}"]`); if (b.textContent !== "Confirm delete") { b.textContent = "Confirm delete"; return false; } exam().sheets.splice(i, 1); openSheet = null; pick = 0; },
  approveS: () => {
    const e = exam(), s = e.sheets[openSheet];
    if (!s.roll.trim()) throw new Error("Enter the roll number.");
    if (e.sheets.some((x) => x !== s && x.roll.trim() === s.roll.trim())) throw new Error("Duplicate: this roll number already has a sheet.");
    const bad = e.questions.filter((q) => { const v = String(s.marks[q.qNo] ?? "").trim(), m = mark(v); return v.toUpperCase() !== "X" && (m === null || m > q.max); });
    if (bad.length) throw new Error("Check Q" + bad.map((q) => q.qNo).join(", Q") + ": blank, unreadable or above maximum.");
    s.approved = true;
  },
  thresholds: () => { const t = [0, 1, 2].map((i) => +$("#t" + i).value); if (!(t[0] <= 100 && t[0] > t[1] && t[1] > t[2] && t[2] > 0)) throw new Error("Thresholds must be in descending order, between 0 and 100."); db.thresholds = t; },
  print: () => { window.print(); return false; },
  backup: () => { download("btas-backup.json", JSON.stringify(db), "application/json"); return false; },
  csvS: () => { const e = exam(); csv("students.csv", [["Roll","Name","Marks","Maximum","Percent", ...LEVELS], ...approved().map((s) => { const r = score(e.questions, s.marks); return [s.roll, s.name, r.got, r.max, r.pct ?? "N/A", ...r.levels.map((p) => p ?? "N/A")]; })]); return false; },
  csvQ: () => { csv("questions.csv", [["Q","Question","Level","Max"], ...exam().questions.map((q) => [q.qNo, q.text, q.level, q.max])]); return false; },
};

document.addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  say("");
  if (b.dataset.page) { page = b.dataset.page; return render(); }
  try { if (ACTIONS[b.dataset.act](b.dataset.i) === false) return; save(); render(); } catch (err) { say(err.message, 1); }
});

document.addEventListener("change", async (ev) => {
  const t = ev.target, e = exam();
  try {
    if (t.id === "restore") { const d = JSON.parse(await t.files[0].text()); if (!Array.isArray(d.exams) || !Array.isArray(d.thresholds)) throw new Error("Not a B-TAS backup."); db = d; canSave = true; save(); return render(); }
    if (t.id === "pick") { pick = +t.value; return render(); }
    if (t.dataset.q) { e.questions[t.dataset.q][t.dataset.k] = t.value; e.approved = false; e.sheets.forEach((s) => (s.approved = false)); return save(); }
    if (t.dataset.m || t.id === "roll" || t.id === "sname") {
      const s = e.sheets[openSheet];
      if (t.dataset.m) s.marks[t.dataset.m] = t.value; else s[t.id === "roll" ? "roll" : "name"] = t.value;
      s.approved = false; return save();
    }
    if (t.id === "paper") {
      say("Reading the question paper…");
      const out = await ai("classify-questions", await readFile(t.files[0]));
      e.questions.forEach((q) => { const found = (out.questions || []).find((x) => +x.qNo === q.qNo); if (found) Object.assign(q, found, { qNo: q.qNo }); });
      e.approved = false; e.sheets.forEach((s) => (s.approved = false)); save(); render(); say("Check every row, then approve.");
    }
    if (t.id === "sheets") {
      const files = [...t.files], failed = [];
      for (const [n, file] of files.entries()) {
        say(`Reading sheet ${n + 1} of ${files.length}…`);
        try {
          const f = await readFile(file), out = await ai("extract-marks", f), s = newSheet();
          s.roll = String(out.rollNumber || ""); s.total = out.totalMarksObtained;
          (out.questions || []).forEach((q) => { s.marks[q.qNo] = q.status === "unreadable" ? "" : q.marks; s.status[q.qNo] = q.status; });
          images[s.id] = f.url; e.sheets.push(s); save();
        } catch (err) { failed.push(file.name + ": " + err.message); }
      }
      const rolls = e.sheets.map((s) => s.roll).filter(Boolean), dup = rolls.filter((r, i) => rolls.indexOf(r) !== i);
      t.value = "";
      say([`Read ${files.length - failed.length} of ${files.length}. Open Marks Verification.`, dup.length ? "Duplicate roll numbers: " + dup.join(", ") : "", ...failed].join(" "), failed.length || dup.length);
    }
  } catch (err) { say(err.message, 1); }
});
render();
}
