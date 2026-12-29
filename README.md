# B-TAS Marks Reader

A small web tool: a teacher uploads a photo of a marks-summary sheet (like the Choithram School
one you shared), and the page shows back an editable table of every question's marks, so the
teacher can check it before using it anywhere else.

It does **not** grade anything. It only reads numbers that a teacher already wrote by hand, and
it never assumes a blank box is a zero.

This is the first, focused piece of the bigger B-TAS plan — just the "upload and read a marks
sheet" step. The exam-creation, Bloom's Taxonomy classification, analytics and report modules
from the original plan are not in this version; ask any time you want the next piece built.

---

## What's in this folder

```
btas-netlify/
├── public/                    the webpage itself
│   ├── index.html
│   ├── style.css
│   └── script.js
├── netlify/functions/
│   └── extract-marks.js       the one piece of server-side code: talks to Google Gemini
├── netlify.toml                tells Netlify where everything is
├── package.json
├── .env.example                 which secret values are needed (not the real values)
└── README.md                    this file
```

You will **not** need to write or edit any code. You only need to:
1. Get a free Gemini API key (a password that lets this tool use Google's AI).
2. Put this folder online using Netlify.
3. Paste the key into Netlify's settings (never into the code itself).

---

## Step 1 — Get a free Gemini API key

1. Go to **https://aistudio.google.com/apikey** and sign in with a Google account.
2. Click **Create API key**.
3. Copy the long string of letters and numbers it gives you. Keep it somewhere safe for a
   moment — you'll paste it into Netlify in Step 3.

This key is like a password. Never put it inside any file in this project, never email it, and
never paste it into the webpage itself — it only ever goes into Netlify's private settings.

---

## Step 2 — Put this project on Netlify (no coding required)

This uses GitHub only as a way to hand the files to Netlify — you will not type any git commands.

**A. Create a free GitHub account** (skip if you already have one)
   - Go to **https://github.com** and sign up.

**B. Create a new, empty repository**
   - Click the **+** in the top right → **New repository**.
   - Name it something like `btas-marks-reader`.
   - Leave everything else as default, and click **Create repository**.

**C. Upload these files**
   - On the new repository's page, click **Add file → Upload files**.
   - Open this `btas-netlify` folder on your computer and drag in **everything inside it**
     (the `public` folder, the `netlify` folder, `netlify.toml`, `package.json`, `.gitignore`,
     and this `README.md`). Keep the folder structure as it is — GitHub will keep the folders
     when you drag them in together.
   - Scroll down and click **Commit changes**.

**D. Create a free Netlify account**
   - Go to **https://app.netlify.com** and sign up (choosing "sign up with GitHub" is simplest).

**E. Import the project**
   - Click **Add new site → Import an existing project**.
   - Choose **GitHub**, then pick the `btas-marks-reader` repository.
   - Netlify will show build settings. Set them exactly like this:
     - **Publish directory**: `public`
     - **Functions directory**: `netlify/functions`
     - **Build command**: leave this empty — there is nothing to build.
   - Click **Deploy site**.

Netlify will give the site a random web address like `glowing-cupcake-123.netlify.app`. You can
rename this later under **Site settings → Change site name**, or add your own domain.

---

## Step 3 — Add your Gemini key to Netlify

1. On your new site in Netlify, go to **Site configuration → Environment variables**.
2. Click **Add a variable**.
3. Key: `GEMINI_API_KEY` — Value: paste the key you copied in Step 1.
4. Click **Add a variable** again. Key: `GEMINI_MODEL` — Value: `gemini-3.5-flash-lite`
   (this just picks which Gemini model reads the sheets; you can leave this one out and it
   will use the same default automatically).
5. Go to **Deploys** and click **Trigger deploy → Deploy site** once, so the site picks up the
   new key.

---

## Step 4 — Try it

1. Open your site's web address.
2. Upload a photo of a marks-summary sheet.
3. Click **Read sheet** and wait — it can take up to around 30 seconds.
4. Check every field and every question's marks against the real paper sheet. Anything marked
   **Needs review** or **Unreadable** needs your eyes on it.
5. Click **Recalculate from the marks above** to total the four groups and the whole sheet from
   whatever is currently in the boxes — useful for cross-checking against the examiner's own
   subtotal.
6. Click **Download as CSV** to save a spreadsheet file of everything on the page.

Nothing is saved on the website itself. If you close the tab, you'll need to upload the sheet
again — that's expected for this first version. Say the word if you'd like the next version to
save sheets permanently (this needs adding one more free service, a small database, on top of
Netlify).

---

## Troubleshooting

**"No Gemini API key is set up on this site yet."**
You haven't added `GEMINI_API_KEY` in Netlify yet, or you added it but haven't redeployed since.
Redo Step 3.

**It reads some marks wrongly.**
This is expected sometimes with handwriting — that's exactly why every field stays editable and
why unclear ones are flagged. Correct them by hand before downloading.

**"Gemini returned an error..."**
Usually means the key was typed with an extra space, or the free Gemini usage limit for the day
was reached. Check the key in Netlify's environment variables, or try again in a few minutes.

**The page loads but uploading does nothing.**
Open the browser's developer tools (press F12) and look at the **Console** tab for a red error
message — that will say exactly what went wrong, and is worth sharing if you ask for help fixing
it.

---

## A note on privacy

Each photo you upload is sent once to Google's Gemini API to be read, using the key you added.
Make sure your school is comfortable with scanned answer sheets being processed by an external
AI service before using this with real student data — the original B-TAS plan asked for this to
be made explicit to the school, and that still applies here.

---

## Version 2 (replaces the single-sheet steps above)

Flow: Create Examination, Question Classification (approve), Upload Answer Sheets, Marks Verification (approve), analytics, reports.
Set `GEMINI_MODEL` to `gemini-3.5-flash-lite` in Netlify. Data is saved in this browser only; use Dashboard > Download backup often.
Sheet pictures are not saved after the page is closed.
