// B-TAS Marks Reader — frontend logic.
// Everything stays in the browser until the teacher downloads a CSV.
// Nothing is auto-saved anywhere.

const fileInput = document.getElementById("file-input");
const fileDrop = document.getElementById("file-drop");
const fileLabel = document.getElementById("file-label");
const readBtn = document.getElementById("read-btn");
const statusBox = document.getElementById("status");
const resultsPanel = document.getElementById("results-panel");
const infoGrid = document.getElementById("info-grid");
const tablesGrid = document.getElementById("tables-grid");
const totalsRow = document.getElementById("totals-row");
const recalcBtn = document.getElementById("recalc-btn");
const recalcNote = document.getElementById("recalc-note");
const csvBtn = document.getElementById("csv-btn");
const resetBtn = document.getElementById("reset-btn");

let selectedFile = null;
let currentData = null;

// Netlify Functions reject requests above roughly 6 MB. We resize/compress
// any image down well under that before sending it, since Gemini does not
// need full camera resolution to read handwriting.
const MAX_IMAGE_DIMENSION = 1800; // longest side, in pixels
const JPEG_QUALITY = 0.82;

const INFO_FIELDS = [
  ["examName", "Name of examination"],
  ["session", "Session"],
  ["day", "Day"],
  ["date", "Date"],
  ["rollNumber", "Roll no. (numbers)"],
  ["rollNumberWords", "Roll no. (in words)"],
  ["class", "Class"],
  ["section", "Section"],
  ["subject", "Subject"],
  ["set", "Set"],
  ["supplementaryBooksUsed", "No. of supplementary books used"],
  ["maximumMarks", "Maximum marks"],
];

const GROUPS = [
  { key: "group1_10", title: "Questions 1 – 10", start: 1, end: 10 },
  { key: "group11_20", title: "Questions 11 – 20", start: 11, end: 20 },
  { key: "group21_30", title: "Questions 21 – 30", start: 21, end: 30 },
  { key: "group31_40", title: "Questions 31 – 40", start: 31, end: 40 },
];

fileDrop.addEventListener("click", () => fileInput.click());

fileInput.addEventListener("change", () => {
  const f = fileInput.files[0];
  if (!f) return;
  selectedFile = f;
  fileLabel.textContent = f.name;
  fileDrop.classList.add("has-file");
  readBtn.disabled = false;
});

readBtn.addEventListener("click", readSheet);
recalcBtn.addEventListener("click", recalcTotals);
csvBtn.addEventListener("click", downloadCsv);
resetBtn.addEventListener("click", () => window.location.reload());

function showStatus(message, kind) {
  statusBox.hidden = false;
  statusBox.textContent = message;
  statusBox.className = "status " + (kind || "info");
}

async function readSheet() {
  if (!selectedFile) return;
  readBtn.disabled = true;
  showStatus("Preparing the photo…", "info");

  try {
    const { base64, mimeType } = await prepareFile(selectedFile);

    showStatus("Reading the sheet — this can take up to half a minute…", "info");

    const res = await fetch("/.netlify/functions/extract-marks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ imageBase64: base64, mimeType }),
    });

    let bodyText = await res.text();
    let body;
    try {
      body = JSON.parse(bodyText);
    } catch {
      throw new Error(
        res.status === 413
          ? "The file is still too large after resizing. Try a lower-resolution photo."
          : `The server did not return a readable reply (status ${res.status}). Try again in a moment.`
      );
    }

    if (!res.ok) {
      throw new Error(body.error || "The reading tool returned an error.");
    }

    currentData = normaliseData(body);
    renderResults(currentData);
    showStatus("Done. Check every field below before you download it — nothing here is final yet.", "info");
    resultsPanel.hidden = false;
    resultsPanel.scrollIntoView({ behavior: "smooth" });
  } catch (err) {
    console.error(err);
    showStatus("Could not read the sheet: " + err.message, "error");
  } finally {
    readBtn.disabled = false;
  }
}

// Resizes/compresses images so the upload stays well under Netlify's size
// limit. PDFs are passed through unchanged (they can't be resized this way).
function prepareFile(file) {
  if (file.type === "application/pdf") {
    return fileToBase64(file).then(({ base64 }) => ({ base64, mimeType: "application/pdf" }));
  }
  return resizeImageToBase64(file);
}

function resizeImageToBase64(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();

    reader.onload = () => {
      img.onload = () => {
        let { width, height } = img;
        const longest = Math.max(width, height);
        if (longest > MAX_IMAGE_DIMENSION) {
          const scale = MAX_IMAGE_DIMENSION / longest;
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
        const [, base64] = dataUrl.split(",");
        resolve({ base64, mimeType: "image/jpeg" });
      };
      img.onerror = () => reject(new Error("Could not open that image."));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result; // data:<mime>;base64,<data>
      const [, base64] = result.split(",");
      resolve({ base64, mimeType: file.type || "application/octet-stream" });
    };
    reader.onerror = () => reject(new Error("Could not read the file."));
    reader.readAsDataURL(file);
  });
}

function normaliseData(raw) {
  const data = {
    examName: raw.examName || "",
    session: raw.session || "",
    day: raw.day || "",
    date: raw.date || "",
    rollNumber: raw.rollNumber || "",
    rollNumberWords: raw.rollNumberWords || "",
    class: raw.class || "",
    section: raw.section || "",
    subject: raw.subject || "",
    set: raw.set || "",
    supplementaryBooksUsed: raw.supplementaryBooksUsed || "",
    maximumMarks: raw.maximumMarks || "",
    totalMarksObtained: raw.totalMarksObtained || "",
    totalMarksWords: raw.totalMarksWords || "",
    subtotals: raw.subtotals || {},
    questions: [],
  };

  const byNo = new Map();
  (raw.questions || []).forEach((q) => byNo.set(Number(q.qNo), q));

  for (let n = 1; n <= 40; n++) {
    const q = byNo.get(n);
    data.questions.push({
      qNo: n,
      marks: q && q.marks != null ? String(q.marks) : "",
      status: (q && q.status) || "unreadable",
      confidence: (q && q.confidence) || "low",
    });
  }
  return data;
}

function renderResults(data) {
  // Exam / student info fields
  infoGrid.innerHTML = "";
  INFO_FIELDS.forEach(([key, label]) => {
    const wrap = document.createElement("div");
    wrap.className = "field";
    wrap.innerHTML = `
      <label for="info-${key}">${label}</label>
      <input id="info-${key}" data-key="${key}" value="${escapeAttr(data[key])}" />
    `;
    infoGrid.appendChild(wrap);
  });

  // Four question tables
  tablesGrid.innerHTML = "";
  GROUPS.forEach((group) => {
    const table = document.createElement("div");
    table.className = "q-table";

    const title = document.createElement("div");
    title.className = "q-table-title";
    title.textContent = group.title;
    table.appendChild(title);

    for (let n = group.start; n <= group.end; n++) {
      const q = data.questions[n - 1];
      const row = document.createElement("div");
      row.className = "q-row";
      row.innerHTML = `
        <span class="q-no">Q${n}</span>
        <input data-qno="${n}" class="marks-input" value="${escapeAttr(q.marks)}" placeholder="${q.status === "unreadable" ? "enter marks" : ""}" />
        ${statusBadge(q.status)}
      `;
      table.appendChild(row);
    }

    const subtotal = document.createElement("div");
    subtotal.className = "subtotal-row";
    subtotal.innerHTML = `
      <span></span>
      <span>Subtotal</span>
      <input data-subtotal="${group.key}" value="${escapeAttr(data.subtotals[group.key] || "")}" />
    `;
    table.appendChild(subtotal);

    tablesGrid.appendChild(table);
  });

  // Totals
  totalsRow.innerHTML = `
    <div class="field">
      <label for="total-obtained">Total marks obtained</label>
      <input id="total-obtained" value="${escapeAttr(data.totalMarksObtained)}" />
    </div>
    <div class="field">
      <label for="total-words">Total marks in words</label>
      <input id="total-words" value="${escapeAttr(data.totalMarksWords)}" />
    </div>
    <div class="field">
      <label for="total-max">Maximum marks</label>
      <input id="total-max" value="${escapeAttr(data.maximumMarks)}" />
    </div>
  `;
  recalcNote.textContent = "";
}

function statusBadge(status) {
  if (status === "ok") return `<span class="badge badge-ok">OK</span>`;
  if (status === "needs_review") return `<span class="badge badge-review">Needs review</span>`;
  return `<span class="badge badge-unread">Unreadable</span>`;
}

function parseMarkValue(raw) {
  if (raw == null) return null;
  const v = String(raw).trim();
  if (v === "" || /unread/i.test(v)) return null;
  if (v === "½") return 0.5;
  const fractionMatch = v.match(/^(\d+)\s*½$/);
  if (fractionMatch) return Number(fractionMatch[1]) + 0.5;
  const slashMatch = v.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (slashMatch) return Number(slashMatch[1]) / Number(slashMatch[2]);
  const num = Number(v);
  return Number.isNaN(num) ? null : num;
}

function recalcTotals() {
  let grandTotal = 0;
  let unreadableCount = 0;

  GROUPS.forEach((group) => {
    let groupTotal = 0;
    for (let n = group.start; n <= group.end; n++) {
      const input = tablesGrid.querySelector(`input[data-qno="${n}"]`);
      const val = parseMarkValue(input.value);
      if (val === null) {
        unreadableCount++;
      } else {
        groupTotal += val;
      }
    }
    const subtotalInput = tablesGrid.querySelector(`input[data-subtotal="${group.key}"]`);
    subtotalInput.value = formatNumber(groupTotal);
    grandTotal += groupTotal;
  });

  document.getElementById("total-obtained").value = formatNumber(grandTotal);

  recalcNote.textContent = unreadableCount > 0
    ? `${unreadableCount} question(s) are still blank or marked unreadable, so this total does not include them yet.`
    : "All 40 questions have a value; the total above includes every one of them.";
}

function formatNumber(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

function downloadCsv() {
  const rows = [];
  rows.push(["Field", "Value"]);
  INFO_FIELDS.forEach(([key, label]) => {
    const input = document.getElementById("info-" + key);
    rows.push([label, input ? input.value : ""]);
  });
  rows.push([]);
  rows.push(["Question No.", "Marks Obtained", "Status"]);
  for (let n = 1; n <= 40; n++) {
    const input = tablesGrid.querySelector(`input[data-qno="${n}"]`);
    const q = currentData.questions[n - 1];
    rows.push(["Q" + n, input ? input.value : "", q.status]);
  }
  rows.push([]);
  GROUPS.forEach((group) => {
    const input = tablesGrid.querySelector(`input[data-subtotal="${group.key}"]`);
    rows.push(["Subtotal " + group.title, input ? input.value : ""]);
  });
  rows.push(["Total marks obtained", document.getElementById("total-obtained").value]);
  rows.push(["Total marks in words", document.getElementById("total-words").value]);
  rows.push(["Maximum marks", document.getElementById("total-max").value]);

  const csv = rows.map((r) => r.map(csvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const rollFragment = (document.getElementById("info-rollNumber") || {}).value || "sheet";
  a.download = `marks-${rollFragment}.csv`.replace(/\s+/g, "_");
  a.click();
  URL.revokeObjectURL(url);
}

function csvCell(v) {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function escapeAttr(v) {
  return String(v == null ? "" : v).replace(/"/g, "&quot;");
}
