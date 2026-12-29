// Netlify Function: extract-marks
//
// Receives one image (as base64) of a marks-summary sheet, sends it to
// Google Gemini, and returns the exam details + question-by-question
// marks as structured JSON. Marks are never invented: Gemini is told to
// mark anything unclear as "unreadable" rather than guess.
//
// Required environment variable (set in Netlify site settings, never in code):
//   GEMINI_API_KEY
// Optional:
//   GEMINI_MODEL  (defaults to "gemini-2.0-flash")

const PROMPT = `You are reading a school's handwritten marks-summary sheet, used by teachers to \
record marks they have already awarded on paper exam scripts. You are only transcribing what is \
written — never judging whether an answer was correct.

The sheet has two parts:

1. Student / exam information, usually including: name of examination, session, day, date, \
roll number in numbers, roll number in words, class, section, subject, set, and number of \
supplementary answer books used.

2. A marks table split into four groups of ten questions each (1-10, 11-20, 21-30, 31-40). Each \
question has a "Marks Obtained" box. Each group has a subtotal. There is a total marks obtained, \
a total in words, and a maximum marks value.

Rules:
- Transcribe marks exactly as written, including fractions such as "1/2", "½", "1½".
- A blank box is NOT zero. Leave "marks" as an empty string and set status to "unreadable" if a \
box is genuinely blank or you cannot tell what is written.
- If a value was crossed out and corrected, use the corrected value if it is clearly the final \
one, and set status to "needs_review" so a teacher double-checks it. If you cannot tell which \
value is final, set status to "unreadable".
- Never invent or guess a mark. If in doubt, mark it unreadable rather than estimate.
- status must be one of: "ok" (clear, confident reading), "needs_review" (readable but a human \
should confirm, e.g. a correction or unusual mark), or "unreadable" (cannot be read at all).
- confidence must be one of: "high", "medium", "low".
- If the sheet does not actually have 40 questions, still return all 40 entries; use status \
"unreadable" and an empty "marks" value for any question number that is not on the sheet.

Respond with ONLY a single JSON object (no markdown fences, no commentary) matching exactly this \
shape:

{
  "examName": "",
  "session": "",
  "day": "",
  "date": "",
  "rollNumber": "",
  "rollNumberWords": "",
  "class": "",
  "section": "",
  "subject": "",
  "set": "",
  "supplementaryBooksUsed": "",
  "maximumMarks": "",
  "questions": [ { "qNo": 1, "marks": "", "status": "ok", "confidence": "high" }, ... for qNo 1 through 40 ],
  "subtotals": { "group1_10": "", "group11_20": "", "group21_30": "", "group31_40": "" },
  "totalMarksObtained": "",
  "totalMarksWords": ""
}`;

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return respond(405, { error: "Use POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return respond(500, {
      error:
        "No Gemini API key is set up on this site yet. Add GEMINI_API_KEY in Netlify under Site settings → Environment variables, then redeploy.",
    });
  }

  let payload;
  try {
    payload = JSON.parse(event.body || "{}");
  } catch {
    return respond(400, { error: "Could not read the uploaded file." });
  }

  const { imageBase64, mimeType } = payload;
  if (!imageBase64 || !mimeType) {
    return respond(400, { error: "No file was received." });
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.0-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const requestBody = {
    contents: [
      {
        parts: [
          { text: PROMPT },
          { inlineData: { mimeType, data: imageBase64 } },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0,
    },
  };

  let geminiRes;
  try {
    geminiRes = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(requestBody),
    });
  } catch (err) {
    return respond(502, { error: "Could not reach Gemini: " + err.message });
  }

  const geminiJson = await geminiRes.json().catch(() => null);

  if (!geminiRes.ok) {
    const message =
      (geminiJson && geminiJson.error && geminiJson.error.message) ||
      `Gemini returned an error (status ${geminiRes.status}).`;
    return respond(502, { error: message });
  }

  const text =
    geminiJson &&
    geminiJson.candidates &&
    geminiJson.candidates[0] &&
    geminiJson.candidates[0].content &&
    geminiJson.candidates[0].content.parts &&
    geminiJson.candidates[0].content.parts[0] &&
    geminiJson.candidates[0].content.parts[0].text;

  if (!text) {
    return respond(502, { error: "Gemini did not return any readable content for this sheet." });
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return respond(502, {
      error: "Gemini's reply was not in the expected format. Try again, or use a clearer photo.",
    });
  }

  return respond(200, parsed);
};

function respond(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}
