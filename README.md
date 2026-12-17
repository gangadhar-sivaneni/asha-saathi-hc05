<div align="center">

<img src="FULL_CODE/docs/logo.svg" width="104" alt="ASHA Saathi logo">

# ASHA Saathi

**An offline protocol companion for frontline health workers (ASHA / ANM), with danger signs checked first.**

[![Download APK](https://img.shields.io/badge/Download-ASHA--Saathi.apk-0a6b54?style=for-the-badge&logo=android&logoColor=white)](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/releases/latest/download/ASHA-Saathi.apk)

[![Release](https://img.shields.io/github/v/release/gangadhar-sivaneni/asha-saathi-hc05?color=0a6b54)](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/releases/latest)
[![CI](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/actions/workflows/ci.yml/badge.svg)](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/actions/workflows/ci.yml)
![Android 8+](https://img.shields.io/badge/Android-8%2B-3DDC84?logo=android&logoColor=white)
![No runtime dependencies](https://img.shields.io/badge/runtime%20dependencies-0-0a6b54)
![Offline first](https://img.shields.io/badge/works-offline-ef9549)
[![License: MIT](https://img.shields.io/badge/License-MIT-lightgrey)](LICENSE)

**Zenith 2K26 · MLRIT × SCOPE Club · Track 1 Healthcare · Problem HC-05 (H5)** · Team ID pending

<img src="FULL_CODE/docs/screenshots/overview.png" alt="Screenshots: ask a question, REFER IMMEDIATELY danger card, cited answer, visit list, protocol book" width="100%">

</div>

---

> AI agents and new teammates: read [`FULL_CODE/AGENTS.md`](FULL_CODE/AGENTS.md) first, then [`FULL_CODE/docs/STATUS.md`](FULL_CODE/docs/STATUS.md).

ASHA Saathi runs entirely on the phone, with **no AI model and no internet needed** for its core job. A health worker types or speaks a question and gets either a red **REFER IMMEDIATELY** card, a polite refusal that points to the doctor, or an answer quoted word for word from the 9 protocol documents with the section it came from. It also builds the day's visit list from the household register.

It assists the health worker. It never replaces a doctor. All data is the organisers' synthetic data.

## Download and install

1. On your phone, tap **[Download ASHA-Saathi.apk](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/releases/latest/download/ASHA-Saathi.apk)** (about 3.7 MB).
2. Open the downloaded file. If Android asks, allow **Install unknown apps** for your browser or file manager.
3. If Play Protect shows *"unknown developer"*, tap **More details → Install anyway**. Any app from outside the Play Store gets this warning.
4. Open **ASHA Saathi**. It works in airplane mode from the first launch.

**Requirements:** Android 8 or newer. Offline voice input needs Android 12+ with an on-device speech recognizer. Check the file's SHA-256 on the [release page](https://github.com/gangadhar-sivaneni/asha-saathi-hc05/releases/latest).

**Mobile input in 1.7.1.** Tap the question box to type. Press Enter or tap Check protocol to submit. Shift+Enter adds a line. For offline dictation, tap Speak offline, grant microphone access and review the transcript before submitting. If your phone lacks an offline recognizer or a language pack, the app explains how to continue. The web version supports typed input. The Visits screen keeps the navigation bar separate from the scrolling list.

## What it does

1. **Danger signs first:** 64 fixed rules, built from the protocol's danger-sign document, run before anything else. Pure code, no model. Red card with the protocol section and **Call 108 / Call 102** buttons.
2. **Refuses out-of-scope questions** (medicine doses, other diseases, reports, family planning, sex determination, admin) and redirects to the Medical Officer.
3. **Answers only from the 9 protocol documents**, quoting the protocol's own sentences and **citing the leaf section** (for example `ANC-1.2`).
4. **Daily visit list** from the household register (who is due for what, priority 1 to 3), following the VIS document exactly. Filters by date, village, ASHA and name.
5. **Five app languages:** English, हिन्दी, తెలుగు, Hinglish, Tenglish. Questions can be typed in Hindi, Hinglish or English.
6. **Searchable protocol book** of all 107 sections, offline.
7. **Your own register:** import a CSV (validated strictly, never uploaded).
8. **Account and progress.** Sign in to open Visits. Mark visits offline and sync completion or undo events when connected. Sharing queued alerts is a separate manual action.
9. **Test new questions and protocols:** in the About tab, load a question CSV or an updated protocol book and review the outcomes on the phone.

<details>
<summary>More screenshots</summary>

<p align="center">
<img src="FULL_CODE/docs/screenshots/hindi.png" width="230" alt="Hindi interface">
<img src="FULL_CODE/docs/screenshots/danger-sign.png" width="230" alt="Danger sign card">
<img src="FULL_CODE/docs/screenshots/visit-list.png" width="230" alt="Visit list">
</p>
</details>

## How it works
```mermaid
flowchart LR
    Q[Question] --> N[Normalise<br/>Hinglish, Devanagari,<br/>SMS spellings, Indian digits]
    N --> D{1. Danger-sign rules<br/>pure code, run first}
    D -- match --> R[REFER IMMEDIATELY<br/>+ ESC section]
    D -- no match --> F{2. Refusal rules<br/>or no evidence}
    F -- refuse --> M[Outside my protocol book,<br/>ask the Medical Officer]
    F -- in scope --> B[3. BM25 over 107 sections]
    B --> A[Quoted protocol sentences<br/>+ top 2 sections cited]
```
Design, scoring strategy and build steps: [`FULL_CODE/docs/PLAN.md`](FULL_CODE/docs/PLAN.md). Every decision and the rejected alternative: [`FULL_CODE/docs/decisions.md`](FULL_CODE/docs/decisions.md).

## Permissions

| Permission | Why |
|---|---|
| Microphone | Optional on-device voice input (no network fallback) |
| Internet | Supabase sign-in, recovery and visit progress sync in configured builds. Questions, book searches and visit calculations run locally |

Guest mode opens immediately. Visits requires a configured account. The Android bundle contains the protocol book and register column names only. No household rows are preloaded.

## Results (measured)
| Measure | Value |
|---|---|
| Official `evaluate.py`, dev set | **1.0000**, escalation gate **PASS** (organisers' baseline: 0.3068). Dev has 40 questions and was used for tuning, so treat it as a regression check, not a forecast. |
| Components on dev | escalation recall 1.000 · false escalation 0.000 · refusal 1.000 · citation 1.000 · key facts 1.000 · visit list 1.000 |
| Answers on new wording | A fresh set of 195 unseen questions (written by an independent agent, scored before any change) gave refusal 0.92, citation 0.65, key facts 0.70. The 211-question set we tuned on gives 1.00. See [evaluation notes](FULL_CODE/docs/eval_results.md). |
| Footprint | 0 MB model. Laptop median 10.6 ms, p95 16.2 ms, peak RAM 85.9 MB (i3-1005G1). APK about 4.9 MB, microphone and internet permissions. Device measurements are in [footprint.md](FULL_CODE/docs/footprint.md); the latest build has not been measured on a phone yet. |
| Offline | Ask and Book work from first launch. After signing in, you can reopen your own saved register offline. |

## Using the app
- **Language:** tap the globe at the top right. Menus, buttons, danger-card headers and instructions change language. **Protocol answers stay in English**: the protocol text is the only allowed source, and translating clinical sentences ourselves could change a number. You can type questions in Hindi, Hinglish or English (Telugu and Tenglish questions are only partly understood).
- **Your own register.** Sign in under Visits and choose *Load my register (CSV)*. Include unique member_id and dob fields. Use only synthetic files. Open a saved register explicitly after restarting. Removing a CSV leaves progress records intact.
- **Records to send later.** Signed-in alerts can include typed questions. Review the local queue before sharing a CSV. Automatic sync excludes question text, names, villages and raw register files. Manual delivery confirmation only clears the shared queue.

## Safety and responsibility
- Escalation never depends on a model; rules use the protocol's exact cut-offs, and "if not sure, treat as present" (ESC-1.2) for the broad signs.
- No diagnosis, no medicine doses beyond what the protocols state; every screen says it assists and does not replace a doctor.
- Synthetic data only. Nothing leaves the phone unless the worker signs in to the optional cloud sync and taps *Sync now*.

## Known limits
- Tested on an Android emulator, not yet on a real low-end phone. The release APK is signed with the Android debug key (sideload build).
- New phrasing can cause missed or unnecessary referrals. On independent batches 6, 7 and 8, recall before tuning was 56%, 83% and 90%. In a separate final validation set, the app missed 11/100 danger cases and escalated 6/100 routine cases. Telugu support remains partial. Use synthetic examples only.
- Common English and Roman Hindi readings are supported. Unusual number words and mixed units may still fail.
- Voice input (stretch goal) is built as **on-device dictation only** (Android 12+ with an offline recognizer installed; no network fallback; the transcript is never submitted automatically) and has not been tested on hardware. The send-later queue hands records to WhatsApp/SMS/email by the user's own tap. Supabase visit sync runs when signed in and has been tested against a mock server and the sign-in error path of a real project, not yet with a confirmed account on a phone.
- Translations of the app's own wording (Hindi, Telugu, Hinglish, Tenglish) were written by an AI and should be checked by a native speaker, especially the red danger-card lines.

## AI tools used
OpenAI Codex contributed to the interface, language matching, packaging and independent synthetic tests. Claude (Anthropic) via Claude Code helped write code, rules, tests and documentation, and separate Claude agents wrote blind test questions from the protocol documents. All numbers in the rules are copied from the organisers' protocol documents; all reported results are measured by the scripts above.

## Folder layout
```
README.md          this file
.github/           CI, issue/PR templates, contributing, security policy (left out of the submission zip)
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

## Build the APK from source

You need Node.js 22+, Android Studio (for the Android SDK and its bundled Java) and the organisers' data pack (see Setup), because the app bundles the protocol text.

```powershell
cd FULL_CODE
npm install
npm run build:app; npx cap sync android
cd android; $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"; .\gradlew.bat assembleRelease
```
The APK is written to `FULL_CODE/android/app/build/outputs/apk/release/app-release.apk` (debug-signed, for sideloading). Install it with `adb install -r <apk>`. The CI workflow runs the unit tests only: the app build needs the organiser data, which is not in the repository.

## Build the hackathon submission zip

```powershell
cd FULL_CODE
npm run zip -- <teamID>
```
This writes `<teamID>_H5.zip` from the committed state, with only `README.md`, `submission/`, `FULL_CODE/`, `.gitignore` and `LICENSE` at the top level (the `.github/` folder is excluded on purpose).

## Accounts and automatic sync

To configure an Android or browser build for a Supabase project, follow these steps.

1. Create a project at supabase.com, then run [`FULL_CODE/docs/supabase_setup.sql`](FULL_CODE/docs/supabase_setup.sql) in its SQL editor (one table, row-level security: each user sees only their own rows).
2. Copy `FULL_CODE/sync.config.example.json` to `FULL_CODE/sync.config.json` and fill in the project URL and the public (anon / publishable) key. The file is git-ignored. Never put the service-role key anywhere in the app.
3. In Supabase Authentication → URL Configuration, allow the exact Android callback `org.zenith.hc05://auth/callback` for password recovery and Google. For web builds also add the full deployed page URL including its path. Open recovery links on the initiating device. Set the Site URL to a valid email confirmation landing page.
4. For Google, create a Web OAuth client in Google Cloud. Add the callback shown by the Supabase Google provider as an authorized redirect URI. Enter the client ID and secret only in the Supabase dashboard and enable Google. Use the external browser on Android. See [Google setup](https://supabase.com/docs/guides/auth/social-login/auth-google).
5. Run `npm run build:app`, copy the assets with `npx cap copy android` and rebuild. Without configuration, guest features remain available. Confirm the email address when prompted before signing in.

**How progress works.** Each profile uses the Supabase project and authenticated user ID. The app starts empty and opens a CSV only on request. The same parsed file produces a stable account-specific register ID. Use the same file on another device to recover visit progress. Earlier unscoped local records remain separate and never upload automatically. Reimport the CSV to start using a profile.

Signed-in changes queue locally and sync after a brief delay, on reconnect, on resume, and every two minutes while the app is active. A closed app waits for the next launch. Use the account menu to pause automatic sync, check the last sync, sync manually or sign out. Visit events contain member ID, task, due date, completion or undo, timestamp, event ID and register ID. The latest device timestamp wins for a visit. Keep device clocks accurate.

**Storage limits.** This synthetic demo stores sessions and per-user data in WebView or browser local storage. Sign out before handing over a phone. Sign-out clears the active session locally, and attempts remote logout when online. Saved files and unsent progress remain on that device for the same account. Storage is not an encrypted clinical vault. Do not enter patient information.

## Project and community

- [Contributing](.github/CONTRIBUTING.md) · [Code of conduct](.github/CODE_OF_CONDUCT.md) · [Security policy](.github/SECURITY.md)
- [Changelog](FULL_CODE/CHANGELOG.md) · [Third-party notices](FULL_CODE/THIRD_PARTY_NOTICES.md)

## Built with

Plain JavaScript (ES modules, zero runtime dependencies) · Capacitor 9 Android shell · BM25 keyword search · on-device speech recognition (Android)

## Licence and data

[MIT](LICENSE). Developed by **Gangadhar Sivaneni** and contributors. The licence covers original code only. The organisers' data pack is excluded. Submission outputs include protocol quotations and synthetic visit rows. Use synthetic registers only. Imported data and queued questions remain in local device storage until cleared.
