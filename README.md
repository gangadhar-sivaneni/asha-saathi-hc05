# ASHA Saathi: offline protocol companion for frontline health workers

**Zenith 2K26 · Track 1 Healthcare · Problem HC-05 (H5)** · Team ID pending

[GitHub project](https://github.com/gangadhar-sivaneni/asha-saathi-hc05)

> AI agents and new teammates: read `FULL_CODE/AGENTS.md` first, then `FULL_CODE/docs/STATUS.md`.

An offline assistant for ASHA/ANM workers in Chandrapuri Block. It is designed for low-end Android phones with **no internet and no AI model**:

1. **Danger signs first:** 64 fixed rules, built from the protocol's danger-sign document, run before anything else and say *REFER IMMEDIATELY* with the protocol section.
2. **Refuses out-of-scope questions** (medicine doses, other diseases, reports, family planning, sex determination, admin) and redirects to the Medical Officer.
3. **Answers only from the 9 protocol documents**, quoting the protocol's own sentences and **citing the leaf section** (e.g. `ANC-1.2`).
4. **Daily visit list** from the household register (who is due for what, priority 1–3), following the VIS document exactly.
5. **Five app languages** (English, हिन्दी, తెలుగు, Hinglish, Tenglish), **your own register** (CSV import) and **records to send later** (ticked visits and danger alerts, shared over WhatsApp/SMS/email when you have a connection).

It assists the health worker; it never replaces a doctor. All data is the organisers' synthetic data.

## Results (measured)
| Measure | Value |
|---|---|
| Official `evaluate.py`, dev set | **1.0000**, escalation gate **PASS** (organisers' baseline: 0.3068). Dev has 40 questions and was used for tuning, so treat it as a regression check, not a forecast. |
| Components on dev | escalation recall 1.000 · false escalation 0.000 · refusal 1.000 · citation 0.971 · key facts 0.824 · visit list 1.000 |
| Answers on new wording | A fresh set of 195 unseen questions (written by an independent agent, scored before any change) gave refusal 0.92, citation 0.65, key facts 0.70. The 211-question set we tuned on gives 1.00. See [evaluation notes](FULL_CODE/docs/eval_results.md). |
| Footprint | 0 MB model. Laptop median 10.6 ms, p95 16.2 ms, peak RAM 85.9 MB (i3-1005G1). APK about 4.9 MB, microphone permission only. Device measurements are in [footprint.md](FULL_CODE/docs/footprint.md); the latest build has not been measured on a phone yet. |
| Offline | Works in airplane mode from first launch. The INTERNET permission is used only by the optional Supabase sign-in and *Sync now* (off unless you add `sync.config.json`) |

## Folder layout
```
README.md          this file
submission/        H5_answers.jsonl · H5_visit_list.csv · H5_footprint.json (the scored files)
FULL_CODE/         all code
  core/            engine (same files run in Node and in the phone): rules, search, answers, visit list
  rules/           danger rules source (escalation.src.mjs) + generated JSON, refusal, keywords, visit numbers
  scripts/         make submission, dev report, blind scorer, app build, laptop server
  tests/           unit tests, 1,883 regression cases, 211 blind answer cases
  app/www/         the app (HTML/CSS/JS)
  android/         Capacitor Android project (APK)
  docs/            PLAN, STATUS, decisions, data inventory, eval results, footprint
```
The organisers' data pack is **not** in this repository (see Setup).

## Setup
1. **Node.js 22 or newer** (free). The engine, tests and laptop demo need nothing else: **no npm packages at runtime**.
2. **Data:** unzip the organisers' HC-05 pack at the project root, unchanged. The folder may be called `H5_Frontline_Health_Worker_Companion/` (as it unzips) or `pack/`; the scripts find either. It must contain `data/protocols/`, `data/questions_*.csv`, `data/household_register.csv` and `evaluate.py`. It is git-ignored.
3. **Models:** none to download. The assistant uses fixed rules, keyword search (BM25) and quoted protocol sentences.
4. Optional, to run the official scorer: **uv** (free), which installs pandas + numpy into a throwaway environment.
5. Optional, to build the APK: **Android Studio** (free) for the Android SDK and its bundled Java (`jbr`).

## Run (from `FULL_CODE/`)
```powershell
cd FULL_CODE
```
Make the three submission files (200 test questions + the whole register) and measure speed and memory:
```powershell
npm run submit
```
Run all checks (unit tests, every danger rule case, offline scan):
```powershell
npm test
```
Score on the dev set with the official scorer:
```powershell
npm run submit:dev; npm run score:dev
```
Line-by-line dev report, and the blind answer set:
```powershell
npm run report; npm run score:blind; npm run score:danger
```
Laptop demo of the app (then open http://127.0.0.1:8080):
```powershell
npm run build:app; npm run serve
```

## Android APK (offline from first launch)
```powershell
npm install
```
```powershell
npm run build:app; npx cap sync android
```
```powershell
cd android; $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"; .\gradlew.bat assembleDebug
```
The APK is `FULL_CODE/android/app/build/outputs/apk/debug/app-debug.apk` (v1.6.0, about 4.9 MB). Install it with `adb install -r <apk>`, or copy it to the phone. Test in airplane mode before the demo. The v1.6.0 build still needs a device check (voice, Call 108/102 dialer, share sheet, file picker).

## Using the app
- **Language:** tap the globe at the top right. Menus, buttons, danger-card headers and instructions change language. **Protocol answers stay in English**: the protocol text is the only allowed source, and translating clinical sentences ourselves could change a number. You can type questions in Hindi, Hinglish or English (Telugu and Tenglish questions are only partly understood).
- **Your own register:** Visits tab → *Load my register (CSV)*. The file needs `member_id` and `dob` columns and the same columns as the organisers' register. It is read on the phone and never uploaded; *Back to the sample register* undoes it. With your own register the date defaults to today.
- **Records to send later:** ticking a visit and every danger alert are saved on the phone. *Send / share records* opens Android's share sheet with the records as CSV text; send them to your ANM when you have signal, then tap *Mark as sent*. The app itself has no internet permission and nothing is sent automatically. There is no server (the brief says no government integration), so this is a queue plus hand-off, not a sync.

## How it works
```
question → normalise (Hinglish / Devanagari, SMS spellings, Indian digits)
         → 1. danger-sign rules (pure code, before anything else) → REFER IMMEDIATELY + ESC section
         → 2. refusal rules or no matching section → "outside my protocol book, ask the MO"
         → 3. BM25 search over 107 protocol sections → protocol sentences + top 2 sections cited
```
Design, scoring strategy and build steps: `FULL_CODE/docs/PLAN.md`. Every decision and the rejected alternative: `FULL_CODE/docs/decisions.md`.

## Safety and responsibility
- Escalation never depends on a model; rules use the protocol's exact cut-offs, and "if not sure, treat as present" (ESC-1.2) for the broad signs.
- No diagnosis, no medicine doses beyond what the protocols state; every screen says it assists and does not replace a doctor.
- Synthetic data only. Nothing leaves the phone unless the worker signs in to the optional cloud sync and taps *Sync now*.

## Known limits
- Tested on an Android emulator, not yet on a real low-end phone.
- New phrasing can cause missed or unnecessary referrals. On independent batches 6, 7 and 8, recall before tuning was 56%, 83% and 90%. In a separate final validation set, the app missed 11/100 danger cases and escalated 6/100 routine cases. Telugu support remains partial. Use synthetic examples only.
- Common English and Roman Hindi readings are supported. Unusual number words and mixed units may still fail.
- Voice input (stretch goal) is built as **on-device dictation only** (Android 12+ with an offline recognizer installed; no network fallback; the transcript is never submitted automatically) and has not been tested on hardware. The send-later queue hands records to WhatsApp/SMS/email by the user's own tap; there is no automatic sync because the app has no internet permission and no server exists.
- Translations of the app's own wording (Hindi, Telugu, Hinglish, Tenglish) were written by an AI and should be checked by a native speaker, especially the red danger-card lines.

## AI tools used
OpenAI Codex contributed to the interface, language matching, packaging and independent synthetic tests. Claude (Anthropic) via Claude Code helped write code, rules, tests and documentation, and separate Claude agents wrote blind test questions from the protocol documents. All numbers in the rules are copied from the organisers' protocol documents; all reported results are measured by the scripts above.

## Licence and data
The [MIT licence](LICENSE) covers original code only. The organisers’ data pack is excluded. Submission outputs include protocol quotations and synthetic visit rows. Use synthetic registers only. Imported data and queued questions remain in local device storage until cleared.

## Optional cloud sync (Supabase sign-in)

Off by default. To turn it on with your own free Supabase project:

1. Create a project at supabase.com, then run [`FULL_CODE/docs/supabase_setup.sql`](FULL_CODE/docs/supabase_setup.sql) in its SQL editor (one table, row-level security: each user sees only their own rows).
2. Copy `FULL_CODE/sync.config.example.json` to `FULL_CODE/sync.config.json` and fill in the project URL and the public **anon** key. The file is git-ignored. Never put the service-role key anywhere in the app.
3. `npm run build:app` (and rebuild the APK). Queue tab shows *Cloud sync*: create an account or sign in, then *Sync now* uploads the queued records (idempotent, retry-safe) and removes them from the phone's queue. Without a connection or a login, records simply stay queued.
