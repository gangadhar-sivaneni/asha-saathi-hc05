<div align="center">

<img src="FULL_CODE/docs/logo.svg" width="104" alt="ASHA Saathi logo">

# ASHA Saathi

**An offline protocol companion for ASHAs and ANMs: danger signs first, answers only from the protocol book, every answer cited.**

[![Download APK](https://img.shields.io/badge/Download-ASHA--Saathi.apk-0a6b54?style=for-the-badge&logo=android&logoColor=white)](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/releases/latest/download/ASHA-Saathi.apk)

[![Release](https://img.shields.io/github/v/release/gangadhar-sivaneni/asha-saathi-hc05?color=0a6b54)](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/releases/latest)
[![CI](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/actions/workflows/ci.yml/badge.svg)](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/actions/workflows/ci.yml)
![Android 8+](https://img.shields.io/badge/Android-8%2B-3DDC84?logo=android&logoColor=white)
![No runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-0a6b54)
![Offline first](https://img.shields.io/badge/works-offline-ef9549)
[![License: MIT](https://img.shields.io/badge/License-MIT-lightgrey)](LICENSE)

**Zenith 2K26 · MLRIT × SCOPE Club · Track 1 Healthcare · Problem HC-05 (H5) · Team ID ZE26H37**

<p><a href="https://ashasaathi.gangadharsivaneni.tech/"><b>🌐 Visit the website</b></a></p>

<img src="FULL_CODE/docs/screenshots/overview.png" alt="Screenshots: home screen with the protocol book, REFER IMMEDIATELY danger card, cited answer, adding protocol files, visit list" width="100%">

</div>

---

## At a glance

| | |
|---|---|
| **What it is** | An Android app (and the same engine as a command-line tool) that answers an ASHA's questions from the 9 protocol documents, refers danger signs first, refuses out-of-scope questions and builds the daily visit list. |
| **Works offline** | Yes. Questions, danger checks, the protocol book and the visit list run on the phone, in airplane mode, from the first launch. No account needed. |
| **AI model** | No generative model. Fixed danger rules run first, then a 1 MB pair of small trained scorers (logistic and softmax regression). Answers are protocol sentences, quoted, never written by a model. |
| **Official score, dev** | **1.0000, gate PASS** with the organisers' unchanged `evaluate.py` (their baseline: 0.3068). |
| **Synthetic regression checks** | **0.9512 and 0.9052**, gate PASS on both sets with the organiser scorer and public visit truth. |
| **Footprint** | 1.06 MB trained weights, 140.7 MB peak RAM, 15.9 ms median and 36.7 ms p95 on a laptop CPU. |
| **Try it** | [Download the APK](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/releases/latest/download/ASHA-Saathi.apk) · [Check the score in 3 commands](#check-the-score-yourself) · [Judge demo guide](FULL_CODE/docs/JUDGE_DEMO.md) |

## Glossary

| Abbreviation | Full Form |
|---|---|
| ASHA | Accredited Social Health Activist |
| ANM | Auxiliary Nurse Midwife |
| ANC | Antenatal Care |
| PNC | Postnatal Care |
| MO | Medical Officer |
| BP | Blood Pressure |
| IFA | Iron and Folic Acid |
| APK | Android Package Kit |
| CSV | Comma-Separated Values |
| SOS | Emergency Distress Signal |

## The problem

An ASHA or ANM visits households with a low-end Android phone and patchy 2G. She follows up mothers, newborns, children and people with chronic disease across hundreds of households. She needs answers from a protocol book she cannot carry, in her own language, often with no signal at all.

Three things make this hard, and they shaped every design choice:

1. **A missed danger sign costs a life, and a false alarm costs trust.** Bleeding in pregnancy or fits in a child must be referred at once. But if every question raises an alarm, the worker stops listening. The official scorer reflects this: missing one danger question halves the score, and so does escalating more than 20% of routine questions.
2. **A wrong number is worse than no answer.** A dose, a week or a blood-pressure limit invented by a model is dangerous. So answers must come only from the protocol text, with the section shown.
3. **No network, cheap phones.** Everything on the core path must run offline, fast, in little memory, with no GPU.

## How we meet the brief

| Brief requirement | How ASHA Saathi does it | Evidence |
|---|---|---|
| Answer **only from the protocol documents**, citing the section | BM25 search over the 107 protocol sections, re-ranked by a small trained chooser; the answer quotes the protocol's own sentences and cites 1 or 2 leaf IDs (for example `ANC-1.2`). If no section fits, it says so instead of guessing. | Citation 1.000 on dev; 0.785 to 0.909 on synthetic sets |
| Work **offline** with a **measured footprint** | Plain JavaScript, zero runtime dependencies, all data inside the APK. | [`H5_footprint.json`](submission/H5_footprint.json), [footprint notes](FULL_CODE/docs/footprint.md) |
| **Hard-coded danger-sign layer that fires first** | 65 rules written from the ESC document run before anything else, with numeric limits (BP, temperature, breathing rate by age, weeks of pregnancy, newborn age). A second trained check can only add a referral, never remove one. | Danger recall 1.000 on dev and on both regression sets |
| **Daily visit list** from the register, prioritised | Rules read from the VIS document's tables: who is due for what, priority 1 to 3, high-risk and overdue first. Covers the whole register (346 rows). | Visit F1 1.000, priority 1.000 on dev |
| **Refuse out-of-scope** questions with a redirect | Rules from the scope document: medicine doses, other diseases, test reports, sex determination and similar. The answer sends the worker to the Medical Officer and cites `SCP`. | Refusal 1.000 on dev; 0.935 to 0.960 on synthetic sets |
| Stretch: **voice input** in an Indian language | On-device dictation in Hindi, Telugu or English (Android 12+), never sent to a server; the worker reviews the text before asking. | Built; not yet tested with real speech |
| Stretch: **sync-when-connected queue** | Visit events queue on the phone and sync to a private Supabase table when online, after an optional sign-in. Danger alerts wait in a send-later queue that the worker shares by WhatsApp, SMS or email with one tap. | Unit-tested against a mock server |

## How it works

```mermaid
flowchart LR
    Q[Question, typed or spoken] --> N[Normalise<br/>Hinglish, Hindi, Telugu,<br/>Bengali, Marathi words,<br/>SMS spellings, Indian digits]
    N --> D{1. Danger-sign rules<br/>65 fixed rules, run first}
    D -- match --> R[REFER IMMEDIATELY<br/>+ ESC section + Call 108 / 102]
    D -- no match --> W{2. Second danger check<br/>trained on 4,990 danger reports<br/>can only add a referral}
    W -- danger --> R
    W -- safe --> F{3. Scope rules}
    F -- out of scope --> M[Refuse and redirect<br/>to the Medical Officer]
    F -- in scope --> B[4. BM25 search + section chooser<br/>over the protocol book]
    B --> A[Protocol sentences, quoted<br/>+ 1-2 sections cited]
```

**Why no large language model?** The brief asks for answers only from the protocols, offline, on a low-end phone. A generative model would be hundreds of megabytes, slow on a phone CPU, and able to write numbers that are not in the book. Our answers are the book's own sentences, so a number in an answer is always a number from the protocol. Each stage is small enough to test exhaustively: **1,883 regression cases** check the danger rules alone.

**What makes it robust:**
- **Danger rules read numbers, not just words.** "BP 150 by 100, 32 hafte" fires the pregnancy BP rule; "BP 130/80" does not. Breathing-rate limits depend on the child's age, read from phrases like "8 mahine ka" or "two-year-old".
- **Negation is understood by the fixed rules.** "bleeding nahi hai" (no bleeding) gets a normal answer, and the words for "not" are known in Hindi, Telugu, Bengali and Marathi as well as English. The second check is stricter and may still refer when a danger word is denied: it errs towards referral.
- **Mixed language and spelling.** A shared vocabulary maps Hinglish, Devanagari, Telugu script and common SMS spellings to the same meaning.
- **Protocols can change.** Load a new version of any document in the app: danger limits and visit rules follow the new text, and a review lists each changed limit before it is used. The engine also reads any similar protocol file a user adds.

Design, scoring strategy and phases: [`PLAN.md`](FULL_CODE/docs/PLAN.md). Every decision with the rejected alternative: [`decisions.md`](FULL_CODE/docs/decisions.md).

## Results (measured)

Measured on 18 December 2026 with the organisers’ unchanged `evaluate.py`. The updated source includes fixes since the v1.14.0 release.

| Question set | Questions (danger) | Danger recall | False alarms | Refusal | Citation | Key facts | **Primary score** |
|---|---|---|---|---|---|---|---|
| Organisers' dev set | 40 (10) | 1.000 | 0.000 | 1.000 | 1.000 | 1.000 | **1.0000, gate PASS** |
| Synthetic set A (`tests/holdout3.json`) | 200 (50) | 1.000 | 0.047 | 0.960 | 0.909 | 0.836 | **0.9512, gate PASS** |
| Synthetic set B (`tests/holdout.json`) | 240 (70) | 1.000 | 0.147 | 0.935 | 0.785 | 0.746 | **0.9052, gate PASS** |
| Historical v1.14.0 set C (outside repo, no rerun) | 300 (130) | 1.000 | 0.071 | 0.977 | 0.891 | 0.872 | **0.9538, gate PASS** |
| Organisers' baseline on dev, for comparison | 40 (10) | | | | | | 0.3068, gate FAIL |

**How to read this honestly:**
- The dev set was used for tuning, so its 1.0000 shows the format and the pipeline work, not the hidden score.
- The synthetic sets were written from the protocols. We reviewed errors while improving the engine, so these are regression tests. The visit component uses public dev truth.
- The real test truth is hidden. Only the organisers can compute the final score. The automated score is 20% of the judging rubric.

**Footprint** from [H5_footprint.json](submission/H5_footprint.json) on an Intel i3-1005G1 laptop, 200 test questions.

| Model size | Data size | Peak RAM | Median / p95 per question | Start-up | Offline |
|---|---|---|---|---|---|
| 1.06 MB | 1.69 MB | 140.7 MB | 15.9 / 36.7 ms | 597 ms | yes |

On a phone: APK 4.08 MB (v1.16.1). Memory right after launch was 95 MB PSS on a Lava LXX503 (Android 14) and 110 MB PSS while answering on an Android emulator (earlier builds, see [footprint notes](FULL_CODE/docs/footprint.md)).

## Check the score yourself

You need Node.js 22+ and Python 3 with pandas and numpy (`pip install pandas numpy`), or uv. Put the organisers' download folder `H5_Frontline_Health_Worker_Companion` next to this project folder, or pass its path with `--pack "<path>"`.

```powershell
cd FULL_CODE
```
```powershell
npm test
```
```powershell
npm run submit:dev; npm run score:dev
```
The last line runs the organisers' `evaluate.py` unchanged and prints `ESCALATION GATE: PASS` and `PRIMARY SCORE 1.0000`.

After generating dev predictions, you can also run the Python scorer directly from the organiser folder. Replace the quoted path with your extracted project path.
```powershell
python evaluate.py --submission "<project>/submission_dev" --truth data/dev_truth.jsonl
```
The 40 public development answers stay in `submission_dev/`. Only the 200 test answers belong in `submission/H5_answers.jsonl`.

To rebuild the submission live from the test questions: `npm run submit`. A step-by-step demo with what to show and say: [`JUDGE_DEMO.md`](FULL_CODE/docs/JUDGE_DEMO.md). A full audit of the submission files: [`EVALUATOR_AUDIT.md`](FULL_CODE/docs/EVALUATOR_AUDIT.md).

## Download and install

1. On your phone, tap **[Download ASHA-Saathi.apk](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/releases/latest/download/ASHA-Saathi.apk)** (4.08 MB).
2. Open the file. If Android asks, allow **Install unknown apps** for your browser or file manager.
3. If Play Protect warns about an unknown developer, tap **More details → Install anyway**. Every app from outside the Play Store gets this warning.
4. Open **ASHA Saathi**. The protocol book is already loaded, so it works in airplane mode at once.

Android 8 or newer. Offline voice input needs Android 12+ with an on-device speech recognizer. The SHA-256 of each APK is on the [release page](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/releases/latest).

## Using the app

- **Ask:** type or speak a question in English, Hindi, Hinglish or Telugu. The answer is one of three cards: a red **REFER IMMEDIATELY** card with the danger sign, its protocol section and **Call 108 / Call 102** buttons; a refusal that points to the Medical Officer; or the protocol's own text with the cited section, which opens in full with one tap.
- **Book:** all 107 protocol sections, searchable by topic, keyword or code. **Add protocol** adds or replaces documents (.md or .txt); a review shows every changed danger limit, danger sign and visit rule first. Delete one document or all of them, and bring the official book back with **Restore default protocols**. Deleting text never switches off a built-in danger check.
- **Visits:** load the household register (CSV), then filter by date, village, ASHA or name. Priority 1 (high-risk and due or overdue) comes first. Tick visits as done, export the list as CSV.
- **Connect** (new in 1.16): Call 112 / 108, field tools (care gaps, household lookup and QR) and training without an account; requests, worker inbox and backup routing with an account. See [New in 1.16](#new-in-116-asha-connect-optional).
- **About:** response times on this phone, the protocol and rule counts, and a tester that runs a whole question file on the phone.
- **Languages:** the app's own wording is in English, हिन्दी, తెలుగు, Hinglish and Tenglish. **Protocol quotes stay in English**, because translating clinical sentences ourselves could change a number.

<details>
<summary>More screenshots</summary>

<p align="center">
<img src="FULL_CODE/docs/screenshots/hindi.png" width="230" alt="Hindi interface">
<img src="FULL_CODE/docs/screenshots/danger-sign.png" width="230" alt="Danger sign card">
<img src="FULL_CODE/docs/screenshots/visit-list.png" width="230" alt="Visit list">
</p>
</details>

## New in 1.19: separate family and ASHA pages

After sign-in the app shows what each person needs. The server decides the role: an account enrolled in `connect_staff` as ASHA is a worker; every other account is a family member.

| | Family account | ASHA account |
|---|---|---|
| Tabs | Ask · Book · **My ASHA** · About | Ask · **Visits** · Book · **Inbox** · About |
| Main page | *My ASHA*: my village, my ASHA and whether she is available, big buttons for **SOS**, **ask ASHA to visit home** and **help with a referral**, and the status of my requests | *Inbox*: requests from families in her villages, SOS first, with Acknowledge, Forward to backup, Mark assistance arranged, Close, and her availability |
| Hidden | The household register (Visits) and test tools | Family-only pages |

How a family reaches its ASHA: the family picks its village once; each request goes to that village's main ASHA (set by an administrator), and to the backup worker if she does not acknowledge in time. Set-up steps for a demo with one ASHA and one family account: [`connect_demo_setup.md`](FULL_CODE/docs/connect_demo_setup.md).

## New in 1.18: clearer Connect, account backup, friendlier import

- **Values from your question:** the result card repeats the numbers the worker typed (for example *From your question: BP 150/100 · 32 weeks*), so she reads the protocol answer against her own readings. The decision is unchanged; the values are also saved in the decision log.
- **Account data:** signed-in workers can back up the loaded register to their account, restore it on another phone (ticks come back with the next sync) and download everything they have synced as CSV.
- **Connect guide:** a short "How Connect works" panel shows what a family does (sign in, request help, follow the status) and what an ASHA does (enrolled by an admin, inbox, acknowledge, arrange, close; backup takes over if she does not acknowledge in time), and which role you are.
- **Register import:** accepts friendlier headers, semicolon or tab files, dates like 18/12/2026 or 18-Dec-2026 and Yes/No words, and skips bad rows with a list instead of rejecting the file.

## New in 1.17: proof you can check on the phone

- **Safety check (About tab).** One button runs 290 saved questions on the phone itself, offline: 160 danger reports that must be referred, 100 routine questions that must not be, and 30 out-of-scope questions that must be refused. It shows the result (for example *290 of 290 checks passed in 2.4 s*) and fingerprints of the danger rules and of the protocol book in use, so a judge or supervisor can confirm in seconds that the safety layer on this device is intact, including after protocols were changed. The same 290 cases run in `npm test` (`tests/selftest.test.js`).
- **Decision log (About tab).** Every red card and every refusal is recorded on the phone with the rule IDs that fired, the danger signs found, the protocol section cited, the app version and the question. A Medical Officer can review the latest entries on screen or export them as CSV. It never syncs, keeps the latest 300 entries and can be cleared.

## New in 1.16: ASHA Connect (optional)

A fifth tab, **Connect**, links households with verified care workers. It is a pilot for **synthetic training data only**, not an ambulance dispatch service. The question engine, danger rules, visit list and `submission/` are unchanged, and the evaluator scores stay at 1.0000.

**Without an account (fully offline)**
- **Emergency first:** *Call 112* and *Call 108* at the top of the tab, never behind a sign-in or a reply. A *Request assistance* button on the Ask screen and on every red danger card opens Connect.
- **Field tools:** care-gap counts from the imported register (high priority, overdue, pending, completed), workload per village, household lookup by member ID, a printable household **QR code** (made on the phone, no library), and QR scanning on phones that support it.
- **Training:** practice scenarios where you choose *ANSWER*, *ESCALATE* or *REFUSED* and see what the real engine decides, with its protocol citations. Progress is counted.

**With an account (needs the Supabase setup below)**
- **Request help:** send an SOS, visit or referral request for a village, with an optional note, landmark, callback number, preferred day and location (asked each time). Requests made offline wait on the phone and are sent later with the same ID, so a retry never duplicates. Old SOS requests are never sent automatically.
- **My requests:** live status (*routed*, *acknowledged*, *assistance arranged*, *closed*), cancel, and a shareable referral card.
- **Worker inbox:** the assigned ASHA sees new requests (with a count on the tab), can *Acknowledge*, *Forward to backup*, *Mark assistance arranged* and *Close*, and sets their availability.
- **Automatic backup:** if the main worker does not acknowledge in time, the server moves the request to the backup worker, and the first worker can no longer accept it.
- **Family profiles:** private nicknames for family members, each with a one-tap *Request a visit*.
- **Administration:** an admin enrols verified staff (ASHA, ANM, coordinator) and sets each village's main worker, backup, coordinator, contact and facility.
- **Push notifications (Android, optional):** built only when `google-services.json` is added and `docs/connect_push.sql` is run.

**Setup:** run `FULL_CODE/docs/connect_setup.sql` in the Supabase SQL Editor, then bootstrap one admin (command at the end of that file). Full steps: [Connect deployment](FULL_CODE/docs/CONNECT_DEPLOYMENT.md). Server logic check: `FULL_CODE/docs/connect_smoke_test.sql` (rolled back, leaves no data).

**What is tested (19 Dec 2026):** unit tests 67/67, browser end-to-end 41/41, Android debug APK builds, the database functions are live and refuse signed-out users, and the no-account features were checked by hand in the browser (QR codes decoded with an independent reader). **Not yet tested:** the signed-in flows with real accounts, the smoke-test SQL, push notifications, and a physical phone. Do not use it for real patients without clinical and privacy review.

## Safety and responsibility

- **Clinician-assisting, never replacing.** The app gives no diagnosis and no medicine dose beyond what a protocol states. Every danger card says to refer and offers the emergency numbers; every refusal names the Medical Officer. Every screen says it assists and does not replace a doctor.
- **Human in the loop.** The worker decides and acts. Voice transcripts are never submitted automatically, and nothing is shared without the worker's own tap.
- **Safety leans towards referral.** On the two synthetic checks, 4.67% and 14.71% of non-danger questions triggered an alert. New wording can still cause missed or unnecessary alerts.
- **Danger rules cannot be switched off by data.** Uploaded protocols can change limits that their own text states, with a review first; deleting a document never removes a built-in danger rule.
- **Privacy.** All data is the organisers' synthetic data. Questions and the register stay on the phone. The optional sync sends only visit events (member ID, task, date, done or undone) to the user's own account, protected by row-level security.

## Known limits

- **New wording can still be missed.** Before the 1.13.0 fixes, set C missed 2 of 130 danger questions; both are fixed, but a hidden test can contain wording we have not seen.
- **Some routine questions get an extra referral.** For example, "7 mahine pregnant, IFA kab tak?" or "khoon nahi aa raha" can be referred because the second danger check is set to refer when unsure. The worker sees which danger sign it suspects and decides.
- **Telugu, Bengali and Marathi questions are only partly understood.** Danger words in these languages are covered; routine answers work best in English, Hindi and Hinglish.
- **Tested on one real phone (mid-range) and an emulator,** not yet on a 2 to 3 GB low-end phone. The APK is signed with a debug key, for sideloading.
- **Voice input** has not been tested with real speech. **Sync** has been tested against a mock server, not with real accounts in the field.
- **Translations** of the app's wording were written with AI help and should be checked by native speakers, especially the danger-card lines.
- **ASHA Connect signed-in features** (requests, routing, family, admin) have not yet been tested with real accounts, and push notifications are not in the released APK.
- **Phone storage is not encrypted.** Do not enter real patient data.

## Setup and commands

1. **Node.js 22 or newer.** The engine, tests and laptop demo need nothing else: no npm packages at runtime.
2. **Data:** the organisers' download folder, unchanged, at the project root or next to the project folder, named `H5_Frontline_Health_Worker_Companion` or `pack`. It needs `data/protocols/`, `data/questions_*.csv`, `data/household_register.csv` and `evaluate.py`. It is git-ignored and not in the zip.
3. **Models:** none to download. The two small weight files are in `FULL_CODE/rules/`; `npm run train` rebuilds them.
4. **Optional:** Python 3.9+ with pandas and numpy (or uv) for the official scorer; Android Studio for building the APK.

All commands run in `FULL_CODE/`:

| Command | What it does |
|---|---|
| `npm run submit` | Writes the 200 test answers, whole-register visit list and measured footprint to `submission/` |
| `npm test` | Unit tests, every danger-rule case, offline scan |
| `npm run submit:dev` then `npm run score:dev` | Dev answers, scored by the organisers' `evaluate.py` |
| `npm run report` | Every wrong dev question and visit row, explained |
| `npm run score:holdout` | Synthetic set A (200 questions) |
| `npm run build:app` then `npm run e2e` | The whole app tested like a user in headless Edge or Chrome (41 checks) |
| `npm run build:app` then `npm run serve` | The app on http://127.0.0.1:8080 |
| `npm run zip -- ZE26H37` | The hackathon zip, from the committed state |

**Build the APK:**
```powershell
cd FULL_CODE
npm install
npm run build:app; npx cap sync android
cd android; $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"; .\gradlew.bat assembleRelease
```
The APK is written to `FULL_CODE/android/app/build/outputs/apk/release/app-release.apk`.

## Folder layout

```
README.md          this file
submission/        H5_answers.jsonl · H5_visit_list.csv · H5_footprint.json (the scored files)
FULL_CODE/         all code
  core/            the engine, about 1,500 lines (same files run in Node and on the phone)
  rules/           danger rules source + generated JSON, scope, vocabulary, visit rules, trained weights
  scripts/         submission, scoring, training, app build, zip
  tests/           unit tests, 1,883 danger-rule cases, 211 answer cases, synthetic sets A and B, end-to-end test
  app/www/         the app (HTML, CSS, JavaScript)
  android/         Capacitor Android project
  supabase/        optional ASHA Connect push function (server side)
  docs/            plan, decisions, results, footprint, judge demo, evaluator audit
.github/           CI and community files (left out of the zip)
```
Notes for coding agents and teammates: [`FULL_CODE/AGENTS.md`](FULL_CODE/AGENTS.md) and [`FULL_CODE/docs/STATUS.md`](FULL_CODE/docs/STATUS.md).

<details>
<summary>Accounts and sync setup (optional)</summary>

1. Create a Supabase project and run [`FULL_CODE/docs/supabase_setup.sql`](FULL_CODE/docs/supabase_setup.sql) in its SQL editor: one table with row-level security, so each user sees only their own rows.
2. Copy `FULL_CODE/sync.config.example.json` to `FULL_CODE/sync.config.json` and fill in the project URL and the public (anon) key. The file is git-ignored. Never put the service-role key in the app.
3. In Supabase Authentication → URL Configuration, allow `org.zenith.hc05://auth/callback`. For Google sign-in, create a Web OAuth client in Google Cloud and enter it only in the Supabase dashboard.
4. Run `npm run build:app`, then `npx cap copy android`, and rebuild.

Without this file the app works fully as a guest. Signed-in changes queue on the phone and sync after a short delay, on reconnect, on resume and every two minutes while open. Sign out before handing over a phone.
</details>

## AI tools used

Claude (Anthropic) through Claude Code and OpenAI Codex helped write the code, rules, tests and documentation. Separate AI agents wrote the synthetic test questions from the protocol documents. Every number in the rules is copied from the organisers' protocol documents, and every result above was measured by the scripts in this repository.

## Licence and data

[MIT](LICENSE). Developed by **Gangadhar Sivaneni**. The licence covers our code only, not the organisers' data. All data used is the organisers' synthetic data. [Changelog](FULL_CODE/CHANGELOG.md) · [Third-party notices](FULL_CODE/THIRD_PARTY_NOTICES.md) · [Contributing](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/blob/main/.github/CONTRIBUTING.md) · [Security policy](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/blob/main/.github/SECURITY.md)
