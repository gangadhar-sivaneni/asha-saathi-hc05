# STATUS: where the build is now

Update this at the end of every session (see `AGENTS.md`). Newest handoff at the top of the log.

## Current numbers (re-measured 2026-12-16)
| Metric | Value | How measured |
|---|---|---|
| Official dev score (`evaluate.py`) | **1.0000**, gate **PASS**. Dev has only 40 questions and was used for tuning, so this is **not** a forecast. History: 0.3068 organisers' baseline, 0.1839 empty rules, 0.7296 danger rules, 0.8796 + visit list, 0.9691 + refusal/retrieval, 1.0000 after the later retrieval phases | `npm run submit:dev` then `npm run score:dev` |
| Dev components | recall 1.000 (10/10), false escalation 0.000 (0/30), refusal 1.000, citation 1.000, key facts 1.000, visit list 1.000 | same |
| 211-question answer set (`tests/answer_cases.json`, tuned on) | refusal 1.000, citation 1.000, key facts 1.000 | `npm run score:blind` |
| **Unseen answer set** (195 questions, 140 answerable, written by a fresh agent, scored before any change on 2026-12-16; `tests/answer_cases_fresh.json`) | refusal **0.923**, citation **0.650**, key facts **0.696**, false escalation 0.087 (the set has many "what counts as a danger sign" information questions, so it is harsher than the real test). After the refusal fix it reads 0.995 / 0.700 / 0.746, but it is no longer independent | `node scripts/score_cases.js --file tests/answer_cases_fresh.json` |
| Danger recall on independent batches (first pass, before tuning) | 56% to 90% (Codex batches 6 to 9; latest reserved batch 89/100 with 6/100 false) and 67% to 85% (Claude batches 1 to 5). The 95% target is **unmet** | `docs/eval_results.md` |
| Danger regression cases | 1,883 questions (1,075 danger) in `tests/cases.json`; all strict cases pass, 30 `known_false_alarm` | `npm test` (34 tests pass) |
| Test split output (200 questions) | 55 escalated, 30 refused, 115 answered. Format validated against every checklist item; regenerating reproduces the files | `npm run submit` |
| Laptop speed and memory | median 10.6 ms, p95 16.2 ms, peak RAM 85.9 MB, model 0 MB (i3-1005G1) | `npm run submit` |
| APK | v1.7.0 release (debug-signed), about 3.7 MB, permissions: microphone + INTERNET (INTERNET used only by the optional Supabase sync) | `aapt2 dump permissions` |

## Phase checklist (details: `docs/PLAN.md` section 9)
- [x] **0** Pack, inventory, baseline
- [x] **1** Danger rules (64 rules from `rules/escalation.src.mjs`). **Open risk:** independent-batch recall 56% to 90% before tuning
- [x] **2** Refusal (17 rules from SCP-1.2 in `rules/refusal.json`); dev 1.000, unseen 0.923 before the 2026-12-16 fix
- [x] **3** Retrieval and answers (BM25 + keywords + intent re-rank; quoted protocol sentences). Unseen citation 0.650, key facts 0.696
- [x] **4** Visit list (dev 1.000, 39/39 rows)
- [x] **5** Official dev score recorded; `submission/` written and validated
- [x] **6** APK builds (Capacitor 9, v1.6.0, about 4.9 MB, no INTERNET); redesigned UI with Ask, Visits, Book, About, Call 108/102 buttons
- [~] **7** Phone footprint: Lava LXX503 (Android 14, mid-range) measured 95 MB at launch on an older build. **The v1.6.0 build (voice, new UI) has not been run on any device yet**
- [ ] **8** Team ID and name, README against Guidelines rule 12 (never seen), fresh-clone zip `teamID_H5.zip`, deck placeholders, demo video
- [~] **9** Stretch: offline voice built (on-device recognizer only, Android 12+, untested on hardware); send-later queue: share-sheet hand-off, plus optional manual Supabase sign-in + Sync now (built, tested with mocks; not yet run against a real project)

## Open questions
- Guidelines **rule 12** text (what the README must cover). Team ID and team name.
- Real-device checks of v1.6.0: voice, Call 108/102 dialer, share sheet, CSV file picker, Telugu rendering, response times.
- GitHub repo `asha-saathi-hc05` is **public**. One early commit there carries a personal email address; the rest use the GitHub no-reply address.
- Native-speaker review of Hindi, Telugu, Hinglish and Tenglish strings.

## Next for the danger layer
- More independent batches (writers who have **not** seen the rules **or the test questions**); score before tuning; target 95% first-pass recall. Information questions about danger signs ("kitne bukhar ko high maante hain") still escalate on several rules: accepted (recall first) but it costs the false-escalation rate and "not answered" points.
- Telugu script and Tenglish questions are only partly understood.

## Next for answers
- Unseen citation 0.650 and key facts 0.696 versus 1.000 on tuned sets: the sets we tune on flatter us. `core/pipeline.js` has a long hand-written `rerank()` with question-specific boosts; consider replacing it with general retrieval improvements, and keep measuring on a **fresh** set each time.
- Known refusal gap: a vague "which injection should I give" question is still answered, not refused.

## Handoff log

### 2026-12-19 IST — negated signs in the book search, 1.19.2

`core/pipeline.js`: symptom words the question denies (`negatedAt`, or "no" before) are left out of the book search, so "bleeding nahi hai, 3rd ANC kab hota hai?" cites ANC-1.2 instead of ESC-2.1. Danger matching untouched. `app/www/strings.json`: logHelp no longer says "fictional" (failing e2e wording check since 1.17.0). Measured after: `npm test` 73/73 (new test in tests/safety.test.js), e2e 41/41, `npm run score:dev` 1.0000 gate PASS, `score:blind` 211 cases 1.000/1.000/1.000, holdout3 and holdout identical before and after (holdout: citation 0.760, key facts 0.708), `score:danger` 0 missed on all sets, 200 submitted answers unchanged.

### 2026-12-19 IST — ASHA Connect live check, 1.16.1

User ran `docs/connect_setup.sql`. All 7 Connect RPCs now exist and refuse signed-out callers (401 / 42501); the push RPCs are absent because `connect_push.sql` is optional and not run. Scores unchanged: `npm run score:dev` 1.0000 (gate PASS), `score:blind` 211 cases refusal/citation/facts 1.000, `score:holdout` recall 1.000 / false 0.047. Guest Connect checked in the browser: emergency calls, Field tools (2,234 members → 346 pending, 28 high priority, lookup, village workload), household QR decoded by an independent spec reader (format L/mask 0, payload matches), Training. Fixed: guest training progress never counted and the counter did not refresh. Signed-in flows (requests, routing, family, admin, availability) not yet exercised: they need test accounts and an admin bootstrap.

### 2026-12-19 IST — ASHA Connect verification

Re-ran on the final source: `npm test` 67/67, `npm run build:app && npm run e2e` 41/41 (includes guest Connect and the 5-tab, 5-language, 5-width layout sweep), `./gradlew assembleDebug` BUILD SUCCESSFUL (full debug APK, no google-services.json). Live Supabase probe: `rpc/connect_snapshot` returns 404 PGRST202, so `docs/connect_setup.sql` is still not applied; the app shows its "migration is not installed" message until it is.

### 2026-12-19 IST — ASHA Connect implementation and peak hardening

App/evaluation role: added separate optional synthetic coordination workspace (citizen requests, verified worker inbox, admin enrolment, availability and backup assignment, family, referral, QR and training), Android ConnectTools and optional Firebase transport. Clinical engine and submission files unchanged; all 67 automated tests passed, unchanged organiser dev scorer 1.0000 / gate PASS, 211-question tuned regression 1.000 refusal/citation/facts. Native ConnectTools compiled directly against Android 36 and Capacitor class jars; this is not a full APK build.

Peak hardening: single-flight drain, maximum 20 queued entries, five sends per drain, SOS priority, stable IDs, expired urgent records not auto-sent, bounded error retry; polling jitter/backoff, active-first request pagination, bounded card render, cached visit aggregation, DB indexes and bounded parallel push dispatch. On laptop (node scripts/bench_connect.js): 2,234 rows → 346 visits, 64.60 ms; 22,340 synthetic rows → 3,460 visits, 309.30 ms; 1,000 QR codes 72.64 ms; 200 synthetic requests with 500 concurrent drain triggers/batch, no duplicate sends, one concurrent send, 3.48 ms in-memory. Peak RSS 145.82 MB. None are cloud or device throughput measurements.

User confirmed migration not yet run. See docs/CONNECT_DEPLOYMENT.md and transactional connect_smoke_test.sql. No actual SQL, Cron, push or physical-device verification yet; no release or push. The earlier browser pass was 37/40 because visit-list tests checked partially rendered batches; waits were fixed, fresh browser run passed 40/41, including corrected visit checks, guest Connect training, and all 200 test-question decisions/citations; final responsive sweep timed out. Hidden visit DOM construction was then deferred and batching switched to a cursor; isolated layout rerun did not initialize (0/0). Do not deploy for real patient use without clinical and privacy validation.


### 2026-12-18 — mixed-intent and submission fixes after 1a068e0

Updated core/rules.js and core/pipeline.js for mixed reports and routine secondary checks, tests/safety.test.js for mixed questions with and without model assistance, scripts/make_submission.js for separate outputs, README and judge notes. All five previously missed reports now escalate. npm test passed 59/59, npm run report and the official dev scorer returned 1.0000, and the 211-question check stayed at 1.000 for refusal, citation and facts. Original Python scorer with synthetic questions and public visits yielded 0.951152 and 0.905204. Harder-set false alarms fell from 32 to 25 out of 170, with 70/70 danger cases detected. Both sets were used for regression checks. Regenerated submission files passed official loaders with 200 test IDs, zero dev IDs, 346 visits and a 200-question footprint. The 40 development answers remain in submission_dev.

User confirmed Google sign-in works. Authentication unchanged. Gradle could not configure the Capacitor Share directory here. A separate ASHA-Saathi-fixed.apk uses the existing v1.14.0 Android shell with only the two JS modules replaced. Verified matching assets, archive integrity and original debug signing certificate. Phone installation and hidden test results remain unverified. No push or release.

### 2026-12-18 - v1.14.0 post-release scan (Codex)

Public GitHub main and local HEAD match `1a068e0`; public latest APK v1.14.0 (tag `adc77df`). Five commits since `08b5028`: multilingual/negation danger rules, trained check threshold and 900 examples, default protocol book restored, judge demo and README, team ID ZE26H37, combined test/dev answers. APK v1.14.0 code 18, 4,058,997 bytes, valid archive/debug signature and SHA-256 matches published `B6BD00F8D3E8AC51FBB8F12A9574364D15FADE6F1DCD6A227EF2D1CB88A1C6EC`; all core and app assets match current source (bundle timestamp only differs). 107 sections, 65 rules, no raw register packaged.

Fresh measured results: 58/58 tests; dev report 1.000; original scorer on regenerated dev and committed submission both **1.000000 PASS**; 211 tuned answers unchanged; original scorer on synthetic holdout3 + public visits **0.950485 PASS** (50/50 danger, 8/150 false alarms, .960 refusal, .909091 citation, .836364 facts); harder holdout **0.892511 PASS** (70/70 danger, 32/170 false alarms, .929412 refusal, .758974 citation, .720513 facts). Third 300-case score in existing docs not independently rerun because the set is outside the repo. The hidden test score remains unavailable.

Committed files pass official loaders: 240 unique answers (200 test + 40 dev), 346 visit rows; test decisions 109 answer/62 escalate/29 refuse. Regenerated all 240 answer semantics and visits identically. Archive top-level correct, but safer to keep only the 200 test rows in final submission/ per brief; use submission_dev separately. Judge demo still quotes outdated 0.955 instead of 0.9505, and older evaluator audit documents v1.12.0. **Critical**: the five prior mixed case/information probes still return ANSWER despite matched danger rules, due to `core/pipeline.js:281-282`. Account/real OAuth issues unchanged; no new physical-device or browser UI test. Only this handoff note edited; no functional changes or push.

### 2026-12-18 · Default book back, uploads kept · 1.14.0 (Claude)

The nine official documents ship again as the default book; uploads, replacement, deletion and "Restore default protocols" stay. `npm run e2e` now starts from the default book (40 checks, 3 runs in a row). Tests 58/58, dev 1.0000; scoring unchanged.


### 2026-12-18 · Fewer missed danger signs · 1.13.0 (Claude)

Danger words in Bengali, Telugu and Marathi; "not" in those languages for rules and trained check; 900 new training cases; safer setting (0.2 / 0.4); two rule bugs fixed (newborn mild fever, Marathi month and breath words). Numbers and the honesty note in `docs/eval_results.md`. Tests 58/58, dev 1.0000. Next: a fresh hidden set would give an unbiased number again.


### 2026-12-18 - evaluator-facing submission audit (Codex)

Verified public GitHub `main` and v1.12.0 release as a signed-out visitor: published HEAD `9f0a1759929ff60b5d97b1734a4f840a8a7e8614` matches local HEAD. Archive and extracted source checked; all three required test files passed original `evaluate.py` loaders: 200/200 question IDs, valid leaf citations, 346 visit rows, zero duplicate pairs or unknown member IDs. Regenerated answer decisions, text and citations and all visit records matched committed outputs. ZIP layout is correct, with no excluded pack data or dependencies. No file moves needed.

Re-measured: 58/58 tests, dev report 1.000, original `evaluate.py` public dev result **1.000000 / PASS** (10/10 danger, 0/30 false alarms, 39/39 visits), reproduced from extracted archive. Converted existing 200-case synthetic holdout3 into the original scorer schema, paired with public visit truth: **0.955303 / PASS** (50/50 danger, 5/150 false alarms, refusal .966667, citation .915152, facts .842424, visits 1.000000). The real hidden test score is unavailable. See `docs/EVALUATOR_AUDIT.md` for complete measurements and rubric.

Edited README and evaluator documentation, and `scripts/score_dev.js` to use an installed Python with pandas/numpy before falling back to uv; confirmed wrapper returns official 1.0000. No engine, test outputs, organiser pack or APK changed. No commit/push. Remaining: team ID and Guidelines rule 12, mixed-intent danger gap, device demo/footprint and actual OAuth test.

### 2026-12-18 - v1.12.0 release audit (Codex)

Read-only app/source review of local HEAD `9f0a175` (three commits after `5adaab0`); no app functionality or release artifact changed. Fresh `npm test`: 58/58; `npm run report`: estimated dev 1.000, 39/39 visits; `npm run score:blind`: 211 cases, refusal/citation/key facts 1.000; `npm run score:holdout`: 200 cases, recall 1.000, false escalations 0.033, refusal 0.967, citation 0.904, key facts 0.822. APK v1.12.0 (version code 16), 4,001,309 bytes, valid archive and same debug signing certificate as prior release; SHA-256 `97DDC1530BFE4178542184217B994569EF30E63FCED529C9E95407C19AA87052`.

**Release blocker:** `core/pipeline.js:281-282` bypasses fixed danger matching when `asksAbout` is true. Five extra synthetic case-plus-information questions produced ANSWER with the official book and REFUSED with no book despite matching danger rules. Example: `Child is unconscious. What counts as a danger sign?` Add mixed-intent regression tests and preserve danger precedence before release. Account review: visit progress is user-scoped/synced; imported registers remain local and imported protocol library is device-wide (`hc18:library`). Reopening Visits after a user switch is required to load the saved register. Consider per-account protocol storage and explicit register sync requirements. Empty APK requires protocol import before ordinary answers. Live OAuth, remote GitHub state (DNS failure), physical-device testing and a fresh browser E2E run remain unverified. Next: fix danger precedence, verify two-user isolation and OAuth against the real project, rerun full tests, then rebuild/release. Only this handoff note was edited.

### 2026-12-17 · Empty start · 1.12.0 (Claude)

The app ships without protocol text. First screen asks for protocol files; danger checks work before that. Removed "restore original"; added "delete all". Fixed on the way: a very small book scored too low and was refused, "hot meal" read as fever, a malaria file answered about dengue. `npm run e2e` starts as a new user (40 checks). Tests 58/58, dev 1.0000, unseen set unchanged.


### 2026-12-17 · Judge run and fewer false alarms · 1.11.1 (Claude)

Scored with the organisers' own download from a fresh clone. Cut false alarms of the second danger check on routine questions, fixed wrong sections (BP limit in pregnancy, polio injection at 9 months, singular "week"). Numbers in `docs/eval_results.md`. `npm run e2e` (35 checks) now also proves the app gives the same 200 answers as `submission/`. Tests 55/55, dev 1.0000.


### 2026-12-17 · Changeable protocols, end-to-end test · 1.11.0 (Claude)

Added the protocol library (add, replace, delete, restore), rules that follow the loaded text, new danger signs and topics in several languages, visit rules read from the VIS tables, a section chooser and a retrained danger scorer. Fixed: a normal BP in pregnancy (for example 120/80) raised an alarm; footprint said 0 MB model although trained weights were in use since 1.10.0. `npm run e2e` drives the real app in headless Edge (34 checks). Numbers: `docs/eval_results.md`. Next: voice on hardware, native review of translations, PDF and Word import if wanted.


### 2026-12-17 · Compact UI, offline Visits, second danger check · 1.10.0 (Claude)

Phone feedback: a native title bar showed above the app (splash theme never replaced; fixed with `installSplashScreen`), spacing, nav height, login, native pickers, slow voice. Now: one 52 px header, 46 px tab bar, full-screen login, bottom sheets for language, calendar and filters, Android back handling, live partial dictation with a 1.5 s pause cut-off and tap-to-finish. Visits opens without an account and reopens the saved register. Training and fictional-data notices removed from the app at the user's request. Engine changes and numbers: `docs/eval_results.md`, `docs/decisions.md`. Tests 46/46, official dev 1.0000. `submission/` regenerated. Voice speed on hardware still to be confirmed by the user. Next: raise citation accuracy on unseen wording, native review of translations.


### 2026-12-17 · UI redesign · 1.9.0 (Claude)

Rebuilt the interface to the two healthcare reference designs the user supplied. `app/www/styles.css` was rewritten from scratch (490 → about 280 lines), `index.html` now has a white header, mint hero, emergency tiles (danger signs, 108, 102), protocol topic tiles and a Lucide icon sprite (ISC, inlined, no network), and `app.js` renders the red referral card, cited-answer card, date-block visit cards and About stat tiles. Quoted table rows show on separate lines (display only; `plain` is now exported from `core/answer.js`). The question CSV / protocol book tester moved from Ask to About. Launcher icon, splash and logo use the new green. No rule, retrieval or visit logic changed.

Before and after: npm test 44/44, official dev 1.0000 gate PASS, score:blind 1.000 / 1.000 / 1.000, all 200 test answers and 346 visit rows reproduce `submission/`. Checked in the browser at 320, 390 and 1100 px, all five languages, no horizontal overflow. **Not checked on a phone.**

Visits still needed a sign-in in this version (fixed in 1.10.0).


### 2026-12-16 · Profile access and automatic visit sync · 1.8.0

Ask and Book remain open to guests. Visits requires a Supabase identity and explicit CSV selection. The APK includes column names only. Account-scoped device storage, sync on reconnect and resume, periodic foreground sync, progress restoration, undo, PKCE browser return, recovery and sign-out are implemented. No automatic question upload. Mobile build verified against previous signing identity. No household data or project credentials added to Git.

npm test passed 44/44 (previously 41). npm run report retained 1.000 estimated primary. npm run score:blind retained 1.000 refusal, citation and key fact metrics on 211 cases. Edge tests with simulated authentication and storage verified two-account isolation, recovery, Google callback, offline, reconnect, undo and manual sync. Production settings show email enabled with confirmation, Google disabled. Configure Google credentials and callback allowlist. Live account, email recovery, cross-device RLS and physical Android remain unverified.


### 2026-12-16 · Mobile UI and input · 1.7.1

Reported issues included typing, dictation, blue tap feedback, system bar visibility, bottom overlap and Visits alignment. Updated the Android activity, offline voice plugin, manifest, Capacitor configuration and web UI. Kept the worker filter, export and queue available alongside daily visits.

Before and after, npm test passed all 41 tests. npm run report gave an estimated 1.000 and 39/39 matched visits. npm run score:blind retained 1.000 refusal, citation and fact scores across 211 cases. Edge tested five languages at widths 320, 360, 390, 430 and 768, keyboard-height layout, editing, IME composition, mocked dictation and cancellation, tap highlighting and last-row clearance. On-device checks remain open for microphone, permission prompts, keyboard, cutouts and gesture or three-button navigation. No device was connected.


### 2026-12-16 · audit, refusal fix, sync (Claude)
Audited the repo after the Codex phases. Findings: two unrelated git histories (GitHub 9 commits, trimmed "public subset" without `docs/`; local 5 commits plus 63 uncommitted files); scores on tuned sets (1.000) overstate performance (unseen set 0.923 / 0.650 / 0.696); docs and deck stale. Fixes: `rules/refusal.json` (split the "any medicine?" trigger so "koi dawai nahi leta" no longer refuses, anaemia/Hb tablets are in scope, Hindi-script and Marathi request words, lab/ECG report terms, a few unrelated topics, leave requests), `core/pipeline.js` (Hindi-script spellings of protocol terms, Hindi ordinals, vaccine-session "dose" is not a medicine dose). Effect on the 200 test answers: 3 changed (BP 142/88 now answered NCD-1.2 instead of refused; Hindi calcium question now cites ANC-2.3 instead of ESC-2.2); no escalation changed; visit list unchanged. Tests 34/34, dev 1.0000. Docs, README, deck (v4) and repos synchronised. **Next:** items under Open questions.

### 2026-12-15 • Mobile interface 1.4
Added Book, direct danger reference, illustrated Ask, interactive visit counts and completion filters, visible register source, data checks during packaging and labels for five language modes. No clinical logic changes. The full test suite passed 26/26 and the public subset 13/13. Browser harness passed 163 checks including rendering all 107 sections, input/search, mock speech and mock sharing. Android hardware and native-speaker checks remain open. Public push requires the signed-in user environment.

### 2026-12-15 • Phase 2 • 1.3
Search vocabulary, intent ranking, focused table excerpts and citation selection updated. Official dev 1.0000. All 200 submission answers fit 400 characters. Fresh phrasing checks scored 18/20 for citations and facts before the last fix, 20/20 after tuning. See eval_results.md. Physical Android checks and hidden score remain open.
- **2026-12-14, Codex (safety, retrieval, app and packaging)** Updated core/text.js, core/rules.js, rule source and generated files, keywords, tests, app/www, Android branding and docs. Dev 0.9691 before and after. Citation and key facts on 211 questions moved from 0.881/0.748 to 0.931/0.792. See eval_results.md for independent rounds. Public repository target approved. Remote publication, team metadata, rule 12, native review, rebuilt APK, device measurements, screenshots and demo recording remain pending.
- **2026-12-14 · languages, register import, record queue (Claude):** Audit: the 3 submission files pass every checklist rule in the statement (200 ids in order, booleans, ≤2 valid leaf IDs, numeric latency, 346 visit rows, valid item codes). App: language switcher (en, hi, te, hinglish, tenglish; `app/www/strings.json`, missing keys fall back to English; test keeps all 5 in step), optional CSV register import (localStorage, nothing uploaded), local queue of ticked visits and danger alerts shared as CSV text through `@capacitor/share` (no INTERNET permission). Engine unchanged except two extra result fields (`signs`, `reason`): tests 20/20, dev 0.9691, submission files unchanged. Tested: browser (Telugu, import, bad file, queue) and Android emulator (share sheet opens with the CSV). Installed on the real phone (Lava LXX503); the share button was NOT tested on it because the user was typing; phone disconnected during checks. **Open:** native-speaker review of translations; Telugu/Tenglish question understanding is partial (a blind Telugu/Tenglish batch would measure it); real-phone check of Share and file picker.
- **2026-12-14 · finishing tasks (Claude):** Pack trimmed (baseline, sample_submission, MODELS.md, download_models.py, score.json, submission_dev moved to the Recycle Bin). `docs/data_inventory.md` filled from measured data. Blind batch 5 (209 q): 83.5% danger recall and 13/100 false before tuning; fixes are general (Devanagari negation "नहीं", "to" dropped, "2.5 saal", "upar wala 178", numbers after "delivery" no longer count as illness days, awareness/meeting questions excepted on catch-all rules only, CHILD-SAM cited before general signs). 63 rules, 1,243 cases pass. README rewritten; first commits made; fresh clone checked (root = README, submission, FULL_CODE, .gitignore; tests pass; submission reproduced). APK rebuilt: 4.9 MB. Round-1 deck updated to v3 with measured numbers and a new diagram (Downloads). **Next:** team ID, team name and GitHub link in README + deck; push to GitHub; zip a fresh clone as teamID_H5.zip; demo video; real-phone test if a phone is available.
- **2026-12-14 · phase 6 (Claude):** Capacitor 9 added (`npm install -D @capacitor/cli@9 @capacitor/core@9 @capacitor/android@9`, `npx cap add android`). INTERNET permission removed from `android/app/src/main/AndroidManifest.xml`; the app still loads (Capacitor serves bundled assets in-process). Build: `npm run build:app && npx cap sync android`, then in `android/` with `JAVA_HOME` = Android Studio `jbr`: `gradlew.bat assembleDebug` (first build 8 min, downloads Gradle 9.8.2). APK 4.7 MB. Emulator (Android 16, 3 GB): airplane mode, danger question → red card in 88 ms, Visits 346 rows, 110 MB PSS. Emulator quirks: "System UI isn't responding" after snapshot restore (tap Wait), stylus tutorial steals `adb input text`. **Next:** install `app-debug.apk` on a real low-end phone (copy the file or `adb install -r`), airplane mode from first launch, fill `docs/footprint.md` phone table; signed release APK only if the organisers ask for one.
- **2026-12-14 · phases 2-3 (Claude):** Refusal rules from SCP-1.2 (medicines by name and dose questions, other conditions/reports, adult jaundice, COVID and non-schedule vaccines, family planning, sex determination, admin, unrelated), with exceptions for what the protocols cover (IFA, calcium, albendazole, ORS, zinc, Vitamin A, Td, "stopped BP medicine" NCD-2.2, hepatitis B birth dose). Retrieval: keywords.json for all sections (deduplicated in the index), Hinglish stopwords, bare numbers ignored, the asking clause counts double. Answer: best section filling 380 chars + the single best matching sentence of the 2nd section (chosen over single-section by a blind test: key facts 0.660 vs 0.613). Synonyms doodh/sugar/bp removed (they pulled in feeding/NCD sections). Broad "when in doubt" danger rules got an information-question exception (INFO_Q) after 3 false escalations on blind info questions. New: `scripts/score_cases.js`, `tests/answer_cases.json` (211 blind answerable/OOS questions), `npm run score:blind`. Official dev 0.9691. **Next:** phase 6 APK + airplane-mode test; phase 7 phone footprint; one more blind danger batch before submission; README to guideline rule 12.
- **2026-12-13 · phase 4 (Claude):** Rewrote `core/visits.js` to follow the VIS document exactly (item-specific status: ANC window, HBNC latest visit, 28-day grace for the rest; HRP-followup; Td/Td-BST; vaccine table with not-after ages and gaps; MUAC at 184 days if never measured; NCD with no check date → overdue; high-risk → priority 1). `rules/vis_rules.json` now holds the VIS tables. Dev: 39/39 rows, all priorities, statuses and due dates equal the truth; official dev 0.8796. Hand-checked HBNC, Td, BCG and newborn rows on the whole register against VIS. App Visits screen now groups by priority (P1 first) with status per row; village filter works. **Next:** phase 2 refusal (dev 0.80) and phase 3 citations/key facts (0.76 / 0.63); one more blind danger batch before submission.
- **2026-12-13 · phase 1 (Claude):** Danger layer built and measured. Matcher gained: named word lists (`rules/vocab.json`, `@NAME`), AND-of-concepts triggers, SMS spelling map + dropped emphasis words (`core/text.js`), narrow negation for named sign lists (`config.negatable`; *bukhar nahi utar raha* still fires), regex presence conditions, BP read from `150/100`, `150 by 100`, `upar 150 neeche 100`, `150 upar 100 neeche`. Rules are generated from `rules/escalation.src.mjs` (`npm run rules`; a test fails if stale). Escalation answers name the protocol's sign wording (key facts) and cite the first two matching rules' leaves. Four blind batches by fresh agents: before tuning 67%, 72.5%, 85%, 74% recall; after fixes 1,034 cases pass (2 `known_miss`, 6 `known_false_alarm`). Rejected a broad safety net (would escalate 84/200 test questions). Official dev 0.7296, gate PASS; test escalates 54/200. **Next:** phase 2 refusal (dev refusal 0.80), phase 3 citations/key facts, phase 4 visit rules (0.15 of the score, currently 0); one more blind danger batch before submission.
- **2026-12-13 · phase 0 start (Claude):** Pack appeared at the project root as `H5_Frontline_Health_Worker_Companion/` (could not rename: folder in use), so `scripts/lib.js` now finds either name. Real data: 107 leaf sections parse, 13 of 14 tests pass; the failing one lists the ESC leaves without a rule (the phase 1 work list). Baseline 0.3068, ours 0.1839 with empty rules. Python: uv-managed Pythons are broken on this laptop; `uv run --with pandas --with numpy` on system 3.15 works. **Next:** fill `data_inventory.md`, then phase 1 (danger rules) and phase 4 (visit rules) in parallel.
- **2026-12-13 · setup (Claude):** Wrote the zero-dependency JS engine (`core/`), rule files (empty, to fill from the protocols), scripts (submission, dev report, app build, server), offline app (Ask / Visits / About), tests, and these docs. Tests 10 pass, 4 skip (need pack). Fake mini-pack run: all three submission files written, report and app work. **Next:** unzip the pack into `pack/` and do phase 0. Then phases 1 (A), 2+3 (A/B), 4 (C) in parallel.
- 2026-12-14 Codex, app UI. Redesigned Ask, Visits and About in app/www. Added search, queue confirmation and occurrence-specific completion keys. Earlier undated checks cannot safely identify a due date. Existing queued records are retained. 21 development tests, 8 public checks, 37 browser assertions in a bundled test harness. Native share stubbed. Android sync passed, Gradle rejected the capacitor-share project directory. No physical device attached. Clean source commit 8fada5b pending push due to DNS.

### 2026-12-15 · Android 1.1

Codex updated core retrieval, speech normalization, escalation vocabulary, Android voice plugin, app controls and submission. Dev score rose from 0.9691 to 1.0000. Device checks and remote push remain to verify.

### 2026-12-15 · Phase 1, version 1.2

Codex implemented Phase 1 in core/pipeline.js, rules.js, text.js, escalation source and generated vocabulary, refusal rules, configuration, app.js, Android version and tests/safety.test.js. Official dev remains 1.0000. Check offline Android voice, physical dialer and local language review before demonstration.
