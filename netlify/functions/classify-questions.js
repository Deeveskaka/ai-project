const PROMPT = `Read this school question paper. Return ONLY JSON:
{"questions":[{"qNo":1,"text":"","level":"Remember","confidence":"high","reason":"","max":""}]}
level is one of Remember, Understand, Apply, Analyse, Evaluate, Create. Judge the real thinking required, not keywords.
One entry per question number (1-40), because marks are recorded per question number. Include all subparts and
internal choices in text. If subparts test different levels, choose the one carrying most marks and say so in reason.
max is the printed maximum marks, or "" if not printed. Never invent it. confidence is high, medium or low.`;

exports.handler = async (event) => {
  const reply = (statusCode, body) => ({ statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const key = process.env.GEMINI_API_KEY;
  if (event.httpMethod !== "POST") return reply(405, { error: "Use POST." });
  if (!key) return reply(500, { error: "GEMINI_API_KEY is not set in Netlify." });
  try {
    const { imageBase64, mimeType } = JSON.parse(event.body);
    const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: PROMPT }, { inlineData: { mimeType, data: imageBase64 } }] }],
        generationConfig: { responseMimeType: "application/json" },
      }),
    });
    const json = await res.json();
    if (!res.ok) return reply(502, { error: json.error?.message || "Gemini error." });
    return reply(200, JSON.parse(json.candidates[0].content.parts.map((p) => p.text || "").join("")));
  } catch (err) {
    return reply(502, { error: "Could not read the paper: " + err.message });
  }
};
