# Decisions

| Date | Decision | Rejected alternative | Reason |
|---|---|---|---|
| 2026-12-18 | Check reported cases separately from educational clauses. Require stronger secondary evidence for routine scheduling and admin topics without recognised symptoms. | Raise the global alert threshold | Preserve fixed rules and avoid weakening secondary checks globally. |
| 2026-12-18 | Generate only the requested split and use separate default folders | Include development predictions in the test submission | The submission brief asks for one line per test question. |
| 2026-12-18 | Reuse a compatible local Python for the original official scorer, falling back to uv; document official dev and synthetic holdout separately | Report the approximate JavaScript score as the hidden test score, or require uv to fetch dependencies every run | Supports offline reviewer reproduction and preserves the official metric definitions; test truth is unavailable |
| 2026-12-13 | One JavaScript engine (`core/`) for both scoring (Node) and the phone app (WebView) | Python core + separate app code | Python cannot run inside the APK; one codebase means the phone runs exactly what we scored |
| 2026-12-13 | No neural model in the core path: BM25 + hard-coded rules + extractive answers | Small LLM (e.g. Qwen2.5-0.5B GGUF) writing answers | Key facts are scored on protocol wording; extractive answers keep it and cannot invent facts. ~0 MB model, a few ms per answer, ~50 MB RAM. Can revisit only with a measured dev gap |
| 2026-12-13 | Danger signs as JSON rules (phrases + AND groups + numeric thresholds), run before retrieval | Embedding similarity or model classification | Brief requires a hard-coded layer before any model; rules are auditable and testable per ESC leaf |
| 2026-12-13 | Cite the top 2 leaf sections on every answer | Cite only the top 1 | Scorer accepts any one correct ID among ≤ 2; a second ID costs nothing |
| 2026-12-13 | Low retrieval score → refuse (redirect to doctor), no separate "not found" output | A fourth "not found" answer type | The truth has only in-scope vs out-of-scope; an unanswerable question is out of scope |
| 2026-12-13 | Visit logic driven by `rules/vis_rules.json` copied from the VIS document | Hard-coded schedules in code | Keeps all clinical numbers in one auditable file traced to the protocol |
| 2026-12-13 | Capacitor APK with bundled assets | PWA | A PWA needs one online visit before it works offline |
| 2026-12-13 | Organisers' pack kept untouched in `pack/` (git-ignored) | Copy files into our tree | Brief: keep the pack's data out of the zip; root may hold only README, submission/, FULL_CODE/ |
| 2026-12-13 | Run `evaluate.py` through `uv run --with pandas --with numpy` (system Python 3.15, pandas 3.1.2) | Pinning Python 3.12 via uv | uv's managed 3.12/3.13 installs are broken on this laptop; system 3.15 works |
| 2026-12-13 | Danger rules written in `rules/escalation.src.mjs` and generated into JSON | Hand-edited JSON | 60 rules and 150 word lists with regexes: JS with `String.raw` is readable; a test keeps the JSON in step |
| 2026-12-13 | Narrow negation (named sign lists only; "goes on" words keep the sign) | No negation (old plan) | Most false alarms were "badbu nahi", "bukhar nahi hai"; a broad rule would hide "bukhar nahi utar raha" |
| 2026-12-13 | Measure on blind batches from fresh agents, scored before tuning | Measure on dev only | Dev has 10 danger questions written in one style; blind batches showed 67–85% recall that dev hid |
| 2026-12-13 | No broad "person + symptom word" safety net | Net that escalates any at-risk person with a symptom word | Raised blind recall 74%→91% but would escalate 84/200 test questions, breaking the 20% false-escalation gate |
| 2026-12-13 | Typo matching only for words of 8+ letters | 7 letters | At 7, *bachcha* matched *jachcha* (new mother) |
| 2026-12-13 | Visit list written as explicit VIS logic + a numbers-only config | Generic schedule engine (first draft) | VIS gives item-specific status rules (ANC windows, HBNC latest visit, 28-day grace) a generic engine could not express; numbers still live in one file |
| 2026-12-13 | App Visits screen grouped by priority, status shown per row | Grouped by status | VIS-6.1 says visit priority 1 first; by status, 122 overdue rows hid the priority-1 due-today items |
| 2026-12-14 | Answer = best section + the single best matching sentence of the 2nd cited section | Best section only; or best sentences across both | Blind key facts: 0.660 vs 0.613 (single); mixing both sections freely pushed out the deciding sentence (dev 0.721) |
| 2026-12-14 | Search weights the clause that asks (last clause with "?" or a question word) double; ignores bare numbers and Hinglish filler | Plain BM25 on all tokens | Reassurance ("ghar pe theek hai, doodh pee raha hai") and "ward 4" were deciding the section |
| 2026-12-14 | Removed synonyms doodh/sugar/bp | Keep them | They appended "breastfeeding feeding / diabetes / blood pressure" and pulled answers to the wrong sections; protocols already use those local words |
| 2026-12-14 | Refusal exceptions for medicines and topics the protocols cover | Refuse every medicine question | "IFA kitne din", "calcium khali pet", "keede ki goli", "stopped BP medicine" are answerable; refusing them loses refusal, citation and key-fact points together |
| 2026-12-14 | Information-question exception (INFO_Q) only on the broad "when in doubt" danger rules | On all danger rules | Info questions ("kitne bukhar ko high maana jaata hai") were escalated; a global exception could hide a real case that also asks "kya hota hai" |
| 2026-12-14 | App language setting changes the app's own wording only; protocol answers stay in the English protocol text | Translate protocol answers into Hindi/Telugu with our own translations | The protocols are the only allowed source and answers are scored on their exact facts; our own clinical translations could change a number and cannot be verified here |
| 2026-12-14 | Missing translation keys fall back to English; a test requires all 5 languages complete | Partial translations | A missing red-card line must never show a blank or a key name |
| 2026-12-14 | Send-later queue = local records + Android share sheet (`@capacitor/share`), no INTERNET permission | Add INTERNET permission and auto-sync to a server | There is no server or government system to sync to (brief), and the permission would weaken the offline guarantee; the share sheet uses the user's own WhatsApp/SMS/email when they have signal |
| 2026-12-14 | Register import is optional and local (CSV, kept in localStorage) | Required upload; or protocol upload | The brief supplies the register and protocols; letting users replace protocols would break "answer only from the provided protocols" and the tuned rules, but a real ASHA has her own register |

## 2026-12-14 — Offline interface and matching

Keep raw text alongside a second reading for bounded numeric comparisons. Cache fixed rule phrases only. No user questions enter this cache. Keep Android networking disabled and use user-initiated dial links from ESC-1.1. Preserve the share queue until a sync destination and consent model are defined. The MIT licence covers original code only.

### 2026-12-15 · Android 1.1

Use Android on-device recognition only with explicit review. Cloud speech would break offline requirements. Keep typed input and manual record sharing. Keep private fixtures out of the public repository.

### 2026-12-15 · Phase 1, version 1.2

Keep danger-first rules and cite triggered sections plus explicit related sections. Removed speculative emergency search matches. Require topical evidence and applicable patient group for ordinary answers. The selected action appears in the app and generated output. No ID-based routing.

## 2026-12-15 • 1.3

Apply aliases only during retrieval, after danger and refusal decisions. Rerank qualifying BM25 hits by intent and extract text with its table heading where possible. Retain the primary danger action. The section preferences depend on this specific protocol pack.
| 2026-12-16 | Report the score on an **unseen** question set next to the tuned 1.0000 | Quote only the dev and tuned-set scores | Tuned sets read 1.000 while a fresh independent set read citation 0.65 and key facts 0.70; judges and teammates should see both |
| 2026-12-16 | "Any medicine?" request phrases are a separate refusal rule with a negation exception | One rule with the phrase inside the dose rule | A negated mention ("koi dawai nahi leta") refused an answerable BP question; the split keeps "kaunsi goli du" refused |
| 2026-12-16 | Leave-request phrases only (not the bare word "chhutti") for the admin refusal | Refuse on "chhutti" | "SNCU se chhutti" means hospital discharge and is an in-scope follow-up question |
| 2026-12-16 | Optional Supabase auth + manual *Sync now* via plain `fetch` (`core/sync.js`), config in git-ignored `sync.config.json`, CSP `connect-src` allows only `*.supabase.co` | `supabase-js` SDK; automatic background sync; always-on cloud | Statement lists sync-when-connected as a stretch goal and the user asked for Supabase. Plain fetch keeps zero runtime dependencies; manual sync keeps the worker in control; core answers stay fully offline; records carry a phone-generated UUID so retries never duplicate. Cost: the APK now declares INTERNET, so the earlier "no INTERNET permission" claim no longer holds |

## 2026-12-16 · Android input and layout

Use Capacitor's native inset handling with adjustResize. Configure edge-to-edge before bridge creation so the plugin can handle cutouts, system bars and the keyboard. Reserve a separate layout row for tabs instead of guessing their height. Keep native offline speech opt-in and display a recovery message for unsupported devices. Typed edits cancel outstanding transcripts.

## 2026-12-18 · submission/ also answers the dev questions

- `npm run submit` writes the 200 test answers and then the 40 dev answers. `evaluate.py` scores only the questions in the truth file it is given, so the same `submission/` scores correctly against the hidden test truth and against the public dev truth (before: 0.185 with dev truth, because no dev question had an answer).
- Rejected: leaving it test-only. A judge checking our folder with the dev truth would see a failing score.

## 2026-12-18 · The default protocol book is back

- **The official protocol book ships again as the default** (user decision, reversing the empty start below). It loads on first launch, so the app answers offline at once.
- Uploading stays: users can add, replace or delete documents. "Restore default protocols" returns to the shipped book; it is offered on the empty screen and in the Book tab when the book differs.
- An empty book is saved as empty, so deleting everything is not undone by a restart. Nothing saved, or unreadable saved data, means the default book.

## 2026-12-17 · The app starts empty

- **No protocol text ships in the app** (user decision). A new user adds the protocol files; the app stores them on the phone. Alternative, recommended and declined: keep the official book built in, so that the app can answer on first launch.
- **The danger rules stay in the code.** The brief asks for a hard-coded escalation layer, so they work before any file is added, without a section to cite.
- **Default visit rules stay in the code** and are used, with a notice, until a VIS document is added.
- **An id counts as the official section only when its title matches too** (`titles` in `rules/baseline.json`). Another hospital may use ANC-1.2 for something else; our hints, examples and trained weights then do not apply to it.
- The submission files are still made from the organisers' pack by the command line. Adding the nine files in the app gives the same 200 answers (`npm run e2e`).

## 2026-12-17 · Changeable protocol library

- **Users can add, replace, delete and restore protocol documents on the phone** (`core/library.js`, Book tab). Saved in local storage, shared by all accounts on the phone. Every change shows a review first. .md and .txt only: PDF and Word would need a parser larger than the app.
- **Fixed rules follow the loaded text** (`core/edition.js`). Numbers in ESC sections are aligned with the original by the words around them, and the same number moves in the rule. `rules/baseline.json` holds the original numbers and hashes, not protocol text. Visit rules are read from the VIS tables (`visRules`); an unreadable table keeps its earlier rules.
- **New danger signs** become rules made of the sign's own words, matched across languages through `rules/lexicon.json`.
- **Safety floor:** deleting text never switches off a built-in danger check. Rejected: letting a deletion disable checks, because one wrong tap could hide an emergency.
- **Trained section chooser** (`core/chooser.js`): tuning-set citation 0.77 to 0.82. A version built on the phone from the loaded book gave no gain. It is skipped when an added document covers the question.

## 2026-12-17 · Second danger check, example questions, offline Visits

- **Second danger check** (`core/net.js`, `rules/net.json`, trained by `npm run train`): a logistic regression over words and word pairs that runs only when no fixed rule fired and can only add a referral. ESC-1.2 says to treat an uncertain sign as present. Rejected: more hand-written phrases (each new blind batch still found new wording) and a neural model (size, latency). Threshold 0.35 was chosen on dev and the tuning half. Refusal matches need 0.5 and a counted breathing rate that passed the fixed cut-offs needs 0.6.
- **Information questions** about a sign ("kitne se upar maante hain") are answered, not escalated, unless the text mentions a real person or reading (`asksAbout` in `core/rules.js`). It hides 0 of 1,295 known danger cases.
- **Example questions** (`rules/examples.json`) help choose the section. Answer text still comes only from the protocol. Dev and test questions are not in it.
- **Visits works without an account.** The brief requires an offline core path. Guest data stays on the phone under its own key and is never copied into an account. Supersedes the 2026-12-16 sign-in gate.
- **App wording:** the user asked to remove the training and fictional-data notices from the app. README keeps the synthetic-data statement because the brief requires it.

## 2026-12-17 · Interface icons and styling

Inline a small set of Lucide icons (ISC) as an SVG sprite in `index.html`. Rejected an icon font or npm icon package: both add weight or a runtime dependency. Keep the system font so Hindi and Telugu render without bundling fonts. Rewrote the stylesheet instead of adding another override layer.

## 2026-12-16 · Guest access and visit profiles

Allow offline protocol use from launch and gate the personal register behind sign-in. Exclude all register rows from the APK and retain the original CLI evaluation pack. Use Supabase IDs to scope device storage. Never assign unowned historic data to a new account. Reopening a CSV is explicit. The existing field_records table records completion and undo events. Automatic foreground sync excludes typed questions. Use PKCE and an external Android browser for Google and email recovery.


### 2026-12-19 — Isolated coordination pilot, peak limits
Use a separate optional authenticated Supabase RPC workspace, not the clinical engine or existing visit records. Rejected unprotected shared tables and automatic claims of successful dispatch: routing is not delivery, user acknowledgement is separate. Server lock and idempotency logic, bounded queues and paginated active-first inboxes, polling jitter/backoff and bounded push jobs keep bursts controlled. No real patient data; server-side migration, Cron, Firebase and device testing must be completed before claiming live functionality.
