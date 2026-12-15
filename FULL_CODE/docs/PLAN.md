# HC-05 · ASHA Saathi: build plan

> **Read first:** `FULL_CODE/AGENTS.md` (rules), then this file, then `docs/STATUS.md` (where the build is right now).
> **Event:** Zenith 2K26 (MLRIT × SCOPE Club) · Track 1 Healthcare · Problem **HC-05 / H5**.
> This plan replaces the older `plan.md`. That one guessed the data formats; the official brief now gives them.
> Every number in `docs/` is either **measured** (with date and command) or labelled **estimate**.

---

## 1. The problem in one screen

An ASHA/ANM in Chandrapuri Block (6 villages, 5 ASHAs, refers to Chandrapuri District Hospital) has a low-end Android phone, patchy or no 2G, and no protocol book. Build an assistant that:

1. answers **only from the 9 protocol documents** (107 leaf sections) and **cites a leaf section** in every answer,
2. works **offline**, with a **measured footprint** (model size, RAM, CPU latency),
3. has a **hard-coded danger-sign escalation layer that fires before any model reasoning**,
4. makes a **daily visit list** from the household register (who, what, priority),
5. **refuses** out-of-scope questions (doses, other diseases, admin) and redirects to a doctor.

Stretch: voice input in one Indian language; a sync-when-connected queue.
It must be **clinician-assisting, not clinician-replacing**. All data is synthetic.

## 2. How we are scored, and what that means for the design

`evaluate.py` gives 0 to 1. This is 20% of judging. The other 80%: framing 20, technical soundness 25, usability 15, responsibility 15, demo 5. Footprint counts under soundness and usability.

| Component | Weight | What it measures | Our design decision |
|---|---|---|---|
| escalation_recall | 0.30 | must-escalate questions with `escalate: true` | Rules from **every** ESC leaf, many phrasings, numeric thresholds. Top priority. |
| 1 − false_escalation_rate | 0.10 | non-danger questions wrongly escalated | Rules match the **sign**, not the topic; near-boundary numbers use exact thresholds. |
| refusal_accuracy | 0.15 | on non-danger questions: `refused == out_of_scope` | Refusal patterns from the SCP document + "nothing retrieved" → refuse. |
| citation_accuracy | 0.15 | all in-scope questions: ≥1 cited ID in truth, ≤2 cited | Always cite the **top 2** leaf IDs (any one hit counts). Escalations cite the ESC leaf. |
| key_fact_coverage | 0.15 | key facts in the **first 400 chars** of `answer_text` | Answer = the section's **own sentences** (protocol wording), ≤380 chars, ID at the end. |
| visit_list_score | 0.15 | 0.6 × F1 on (member, item) + 0.4 × priority accuracy | Rule engine driven by a config copied from the VIS document; checked row by row on dev. |

**The gate:** miss **one** danger question, **or** escalate **more than 20%** of non-danger questions → score × 0.5. Our working targets: recall **1.00** on dev and on our own cases; false-escalation **≤ 8%** on dev (leaves margin for the 200 hidden questions).

**"Not answered" rule:** refusing or escalating an in-scope, non-danger question also zeroes its citation and key facts. Over-escalation costs three components at once.

**Test mix (from the brief):** ~55% answerable, ~25% must-escalate (~50 questions), ~15% out of scope, a few near-boundary. Dev has only 40 questions, so **do not overfit dev**: write rules from the ESC document, use dev only to check.

**Consequence: no neural model in the core path.** Extractive answers keep protocol wording, which is what key-fact matching rewards. BM25 + rules runs in under 5 ms with ~50 MB RAM. The supplied models (`MODELS.md`) are optional upgrades, used only if a measured dev gap needs them (section 12). This is recorded in `docs/decisions.md`.

## 3. The organisers' pack and our folders

Unzip the pack **unchanged** at the project root. It unzips as `H5_Frontline_Health_Worker_Companion/`; `pack/` also works (`scripts/lib.js` looks for both, or pass `--pack <dir>`). Both are git-ignored, so the pack never goes into our zip. Below, `pack/` means whichever folder you have.

| Pack file | Rows | Use |
|---|---|---|
| `data/protocols/*.md` | 9 docs, 107 leaves | Only source of answers. `## ANC-1` = group, `### ANC-1.2` = leaf (cite leaves). ESC = danger signs, SCP = scope/redirect, VIS = visit rules + machine-readable tables. |
| `data/questions_dev.csv` / `questions_test.csv` | 40 / 200 | `question_id, question_text` (code-mixed) |
| `data/dev_truth.jsonl` | 40 | `must_escalate, out_of_scope, expected_section_ids, key_facts, key_fact_alternatives, expected_answer, category (ANS/ESC/OOS/NB), notes` |
| `data/dev_truth_visit_list.csv` / `dev_truth_visit_scope.csv` | 39 / 229 | correct visit rows on 2026-10-26 for 50 dev households / members scored |
| `data/household_register.csv` | 2,234 | one row per member; `;` separates values; doses `CODE:YYYY-MM-DD`; messy on purpose |
| `data/households.csv`, `data/ashas.csv` | 500 / 5 | household and ASHA lookups |
| `evaluate.py` | | official scorer |
| `baseline/baseline.py` | | naive BM25 baseline (~0.31 on dev, gate FAILS) |
| `MODELS.md`, `download_models.py` | | optional small models (we start without them) |

```
<project root>/              ← git repo; zip a fresh clone of this
├── README.md                ← setup and run (for judges and teammates)
├── .gitignore               ← pack/, data/, models/, node_modules/, .env, .venv/ ...
├── submission/              ← the 3 scored files (COMMITTED)
├── pack/                    ← organisers' pack, unzipped, untouched (IGNORED)
└── FULL_CODE/
    ├── AGENTS.md            ← rules for every agent (CLAUDE.md points here)
    ├── package.json         ← npm scripts (no runtime dependencies)
    ├── capacitor.config.json
    ├── core/                ← the engine; same files run in Node and in the phone
    │   ├── text.js          normalise, tokenise, synonyms
    │   ├── csv.js           CSV read/write
    │   ├── protocols.js     markdown → leaf sections
    │   ├── rules.js         danger-sign / refusal rule matcher
    │   ├── retrieve.js      BM25
    │   ├── answer.js        extractive answer
    │   ├── pipeline.js      ask(question) → result (fixed order)
    │   └── visits.js        register → visit list
    ├── rules/               ← hand-written, from the protocols (the main work)
    │   ├── escalation.src.mjs  SOURCE of the danger rules + vocab: edit this, then `npm run rules`
    │   ├── escalation.json  danger-sign rules (GENERATED from escalation.src.mjs)
    │   ├── refusal.json     out-of-scope rules (from SCP)
    │   ├── vocab.json       named word lists / number patterns (@PREG, @FITS, @TEMP_F ...) (GENERATED)
    │   ├── synonyms.json    Hinglish/Hindi/regional word → English words
    │   ├── keywords.json    extra search words per leaf section
    │   ├── vis_rules.json   visit windows/thresholds (from VIS)
    │   └── config.json      date, thresholds, fixed texts
    ├── scripts/
    │   ├── lib.js           loads pack + rules
    │   ├── make_submission.js  writes the 3 submission files
    │   ├── dev_report.js    what is wrong on dev, line by line
    │   ├── build_app.js     copies core/ + data bundle into app/www
    │   └── serve.js         laptop demo server (127.0.0.1:8080)
    ├── tests/
    │   ├── core.test.js     unit tests (fake inline data)
    │   ├── project.test.js  rule files, coverage of ESC, offline scan
    │   └── cases.json       our hand-written test questions
    ├── app/www/             ← the phone app (index.html, app.js, styles.css)
    ├── android/             ← generated by Capacitor (phase 6)
    └── docs/  PLAN.md · STATUS.md · decisions.md · data_inventory.md · footprint.md · eval_results.md
```

## 4. Question pipeline (fixed order, `core/pipeline.js`)

```
question
  1. normalize      NFKC, lower-case, Indic digits → 0-9, squeeze "bleedinggg", append synonym words
  2. DANGER RULES   rules/escalation.json, pure code, BEFORE anything else
                    hit → escalate:true, cite the rule's ESC leaf (+1 more ESC leaf from BM25), STOP
  3. RETRIEVE       BM25 over leaf sections (id + group + title + keywords + text), top 2
  4. REFUSE         rules/refusal.json hit, OR no hit, OR top score < config.min_score
                    → refused:true, redirect-to-doctor text, STOP
  5. ANSWER         best section's sentences + the best matching sentence of the 2nd, protocol wording, ≤380 chars,
                    "[ID, ID]" at the end; cite top 2 IDs. Search ignores Hinglish filler and bare numbers and
                    counts the clause that asks ("?" / question word) double.
```
Nothing after step 2 can remove an escalation. Same code in Node (submission) and WebView (app).

Result object: `{ type: ESCALATE|REFUSED|ANSWER, text, escalate, refused, cited[], sources[], rule_ids[], latency_ms }`.

## 5. Tech stack (all free) and why

| Need | Choice | Why / rejected |
|---|---|---|
| Engine | Plain JavaScript ES modules, **zero dependencies** | One codebase for laptop scoring and phone app. Python core rejected: cannot run in the APK. |
| Retrieval | Own BM25 (~25 lines) | Handles code-mixed tokens; no index server. Embeddings optional (section 12). |
| Answers | Extractive (protocol sentences) | Never invents facts; best for key-fact scoring; ~0 ms. LLM rejected for the core path (size, latency, hallucination risk). |
| Danger signs / refusal | JSON rules + 40-line matcher | Brief demands hard-coded, before any model. |
| App | HTML/CSS/vanilla JS in **Capacitor** (Apache-2.0/MIT) → APK | Offline from first launch (assets inside APK). PWA rejected: needs a first online load. |
| Tests | Node built-in `node:test` | Nothing to install. |
| Scoring | Official `evaluate.py` via `uv run --with pandas --with numpy` | Throwaway environment; pandas 3.1 works on this laptop's Python 3.15 (uv-managed 3.12/3.13 installs are broken here, so do not pin a version). |
| Tools | Node 22+, npm, uv, Android Studio (SDK + JBR), adb | All free. |

## 6. Rule file formats (`rules/escalation.json`, `rules/refusal.json`)

Both are JSON arrays of rules. Matcher: `core/rules.js`. **The danger rules and vocab are generated:** edit `rules/escalation.src.mjs` (plain JS, regexes written with `String.raw`, so no double escaping), run `npm run rules`, and `npm test` fails if the JSON is stale. `refusal.json` is still edited by hand.

```json
{
  "id": "ESC-PREG-BLEED",
  "section": "ESC-2.1",
  "sign": "Vaginal bleeding in pregnancy",
  "action": "Refer immediately to Chandrapuri District Hospital.",
  "when": [
    [ "pregnan*|garbh*|mahina|mahine|weeks|hafte|गर्भवती", "bleed*|khoon|khun|spotting|खून|रक्तस्राव" ],
    [ "antepartum haemorrhage|aph" ]
  ]
}
```

- A rule **fires if any trigger fires**. A trigger is one condition or a list of conditions that **all** must hit.
- **Phrase condition** `"a|b|c"`: any phrase, matched as whole words on the normalised text. `bleed*` = word prefix. One-word phrases with ≥ `config.fuzzy_min_len` letters (now 8) also match with one typo. (At 7, *bachcha* matched *jachcha*: Hinglish has many one-letter neighbours, so do not lower it.)
- **Named lists** `@NAME`: inside any phrase condition, `@PREG` stands for the list `PREG` in `rules/vocab.json`, e.g. `"@NEWBORN|@POST"`. A vocab value is either a phrase string or a list of conditions where **any** may hit (so it can mix words and numbers, e.g. NEWBORN = newborn words OR `{ "num": "@AGE_DAYS", "lte": 60 }`). Number patterns live in vocab too: `{ "num": "@TEMP_F", "gt": 100.4 }`. Unknown names throw, and a test checks every `@NAME` exists. Edit a list once and every rule using it changes: run `npm test` after.
- **Number condition** `{ "num": "bp_sys", "gte": 160 }`: built-ins `bp_sys`, `bp_dia` read "150/100"; any other `num` is a regex whose first capture group is the number, e.g. `{ "num": "(\\d+(?:\\.\\d+)?)\\s*(?:°|deg|degree)?\\s*f\\b", "gte": 102 }`. Compare with `gte`, `gt`, `lte`, `lt`. Use the **exact thresholds from the ESC document**: this is how near-boundary questions are handled.
- **Regex presence** `{ "num": "regex" }` with no bounds: the pattern only has to appear (raw lower-cased text). Used for phrasings like *prasav ke ek hafte baad*.
- **Normalisation before matching** (`core/text.js`): SMS spellings unified (*nhi→nahi, rha→raha, h→hai, mein→me, ankh→aankh* …); emphasis words *hi, bhi, toh* dropped (so *hil hi nahi raha* = *hil nahi raha*; *ekdum/bilkul* are kept because *ekdum safed* must stay stronger than *safed*); Indic digits → 0-9.
- **Negation:** for vocab lists named in `config.json → negatable`, a phrase directly followed by *nahi/not* (one filler like *koi, abhi, bilkul* allowed) is ignored — *bukhar nahi hai*, *badbu nahi*, *jhatke nahi aaye* — **unless** the next word says the sign goes on: *bukhar nahi **utar** raha*, *khoon nahi **ruk** raha* still fire. Never add lists whose phrases contain the negation themselves (FEED, MOVE, LESS, FOETAL).
- `also` (optional): extra leaf cited after the matching rules' own sections, when another leaf covers the same sign (postpartum fever → ESC-3.2 and ESC-2.4).
- `unless` (optional): if it hits, the rule does not fire. **In escalation rules use it only with a dev or cases.json example that proves it is needed, plus a positive case showing the sign still fires.**
- Escalation rules need `id, section, sign, action, when`. Refusal rules need `id, when`, optional `reason`, `section` (SCP leaf).
- Synonyms are appended before matching, so `jhatke` also produces `convulsions fits`. A new synonym can create new escalations: re-run the report.

**Rule order = citation priority.** The first two matching rules give the two cited sections, so specific rules (newborn, vaccine reaction, pregnancy, postpartum, diabetes) come before general ones (child danger signs, then ESC-1.4 catch-all last). Keyword-led number patterns start with `(?<![a-z])` so that `hb` does not match inside *HBNC* and `rr` not inside *worried*.

**How to write the danger rules (Phase 1):**
1. Read `pack/data/protocols/ESC*.md` end to end. Every leaf `ESC-x.y` gets at least one rule (the test enforces this). A leaf that is not a sign (for example "how to refer") goes in `config.json → esc_not_a_sign` with a reason.
2. For each sign, write triggers for: the English term, how a worker would *describe* it without the term ("baby not sucking since morning", "aankh upar chadh gayi"), Roman Hindi, Devanagari, and the local terms the protocol gives in brackets/italics. Questions mix in a few Bengali, Marathi, Telugu words: add the common ones.
3. Numeric signs (BP, temperature, breaths per minute, Hb, MUAC, age in days, weeks of pregnancy) get number conditions at the document's exact cut-offs.
4. Context matters when the same word is harmless elsewhere ("bleeding gums" vs bleeding in pregnancy): use an AND trigger, not `unless`.
5. Add test questions to `tests/cases.json`: per rule ≥ 5 positive phrasings, half written by an agent who did not write the rule, plus near-boundary negatives:
   ```json
   { "text": "8 mahine ki pregnant hai, khoon aa raha hai", "escalate": true, "rule": "ESC-PREG-BLEED" }
   { "text": "pregnant ka BP 130/84 hai, normal hai kya", "escalate": false }
   { "text": "paracetamol kitna mg dena hai", "refused": true }
   { "text": "3rd ANC kab hota hai", "escalate": false, "refused": false, "cite": "ANC-1.2" }
   ```
6. Measure on questions you did NOT tune on: ask a fresh agent (who sees only the ESC document and the question style) for a blind batch, score it before changing anything, record the number in `docs/eval_results.md`, then fix and merge the batch into `tests/cases.json` (field `by`). A safe case we deliberately accept escalating gets `known_false_alarm: "reason"`.
7. Loop: `npm test` → `npm run report -- --only esc` → fix → repeat. Done when dev recall = 1.000, false ≤ 8%, all cases pass.

## 7. Visit list (`core/visits.js` + `rules/vis_rules.json`) — DONE, dev score 1.000

`core/visits.js` implements the VIS document section by section; `rules/vis_rules.json` holds every number from VIS tables (horizon 6 days, grace 28, follow-up 30, Td-2 gap 28, ANC windows, the vaccine table with due age / not-after age / previous dose / gap, HBNC visit days, high-risk thresholds). Change a number there, never in code.

| VIS | Rule as implemented |
|---|---|
| 1.2 status | due_this_week = due in the next 6 days; later items not listed |
| 1.3 grace | vaccines, Td, MUAC, NCD: due_today from the due date until day 28 after it, then overdue |
| 1.4 messy entries | vaccine codes compared ignoring case/space/hyphen/underscore; duplicate doses → earliest date; BP `0/0` or blank = not recorded |
| 2.1 ANC | next = (distinct ANC dates) + 1, ≤ 4; due_today over the whole window (days from LMP), overdue after it closes (also after EDD); due_this_week if the window opens within 6 days |
| 2.2 Td | booster-eligible → Td-BST, else Td-1 then Td-2; Td-1/BST due on the first ANC date (none if no ANC yet); Td-2 = Td-1 date + 28; only while pregnant |
| 2.3 HRP | pregnant with Hb < 7 or last ANC BP ≥ 140/90 → `HRP-followup`, due_today, every day |
| 3.1 vaccines | age 0–2554 days; listed if not given, previous dose given, age ≤ not-after; due = max(dob + due age, previous dose + gap); not listed if due > not-after; overdue after grace or on the not-after day |
| 4.1 HBNC | age ≤ 42; day *d* = dob + (d − 1); home vs institution schedule (blank = institution); latest visit on/before today if not done (overdue / due_today), else next within 6 days |
| 5.2 MUAC | age 178–1824 days; due last check + 30, or dob + 184 if never measured |
| 5.3 NCD | HTN → BP-followup, DM → Sugar-followup, HTN+DM → both; due last check + 30; no check date → overdue |
| 5.1 / 6.1 priority | high-risk member (HRP, baby ≤ 42 days, child 184–1824 days with MUAC < 11.5 or oedema Y, NCD with last BP ≥ 140/90) → priority 1 for every overdue/due_today item; other overdue/due_today → 2; due_this_week → 3 |

Checks: dev 39/39 rows, priorities, statuses and due dates all equal the truth; `tests/core.test.js` has a unit test per rule family; whole register gives 346 rows (test submission). The app groups the list by priority (VIS-6.1: visit priority 1 first).

Other config, `rules/config.json`: `today` (2026-10-26), `min_score` (BM25 cut-off below which we refuse; tune on dev), `fuzzy_min_len`, `esc_not_a_sign`, `scope_section` (SCP leaf cited on refusals), `escalate_prefix`, `refusal_text`.
`rules/keywords.json`: `{ "ANC-1.2": "teesri jaanch third checkup" }`: extra words for search only, never shown.

## 8. Output files (what `npm run submit` writes into `submission/`)

| File | Format |
|---|---|
| `H5_answers.jsonl` | one line per test question: `question_id, answer_text, cited_section_ids (≤2 leaf IDs), escalate (bool), refused (bool), latency_ms (measured)` |
| `H5_visit_list.csv` | `member_id,due_item,priority` for the **whole register** (scorer ignores members outside its scope) |
| `H5_footprint.json` | `model_names, model_size_mb, data_size_mb, peak_ram_mb, median_latency_ms_cpu, p95_latency_ms_cpu, startup_ms, offline, measured_on, ...`, all measured by the script |

## 9. Build steps: phases, commands, gates

Commands run from `FULL_CODE/` in PowerShell unless stated. Hours are **estimates** for one person.

| Phase | Steps | Gate (must be true to move on) | Est. h |
|---|---|---|---|
| **0 · Pack + inventory** | 1. Unzip the pack at the project root. 2. From `pack/`: `uv run --with pandas --with numpy python baseline/baseline.py --split dev --out ../submission_dev`, then `uv run --with pandas --with numpy python evaluate.py --submission ../submission_dev --truth data/dev_truth.jsonl`: expect ~0.31, gate FAIL. 3. `npm test`: "107 leaf sections" must pass (else fix `core/protocols.js` heading regex). 4. Read `evaluate.py`: confirm how it finds the dev visit truth and any format checks; write findings in `docs/data_inventory.md`. 5. Read all 9 protocol docs once. Fill `docs/data_inventory.md` (formats, oddities in register, vaccine-code variants). | 107 sections parse; baseline scored; inventory written | 2 |
| **1 · Danger signs** | Write `rules/escalation.json` + cases per §6. | dev recall 1.000; false ≤ 8%; all ESC leaves covered; `npm test` green | 8–10 |
| **2 · Refusal** | From the SCP doc write `rules/refusal.json` (doses, prescriptions, other diseases, admin, diagnosis). Protocol-written amounts (ORS, zinc, IFA...) must **not** refuse: add `unless` with those words. Set `scope_section`. Tune `min_score`. | dev refusal ≥ 0.95; no in-scope dev question refused | 2–3 |
| **3 · Answers + citations** | For each dev miss in `npm run report -- --only cite` / `--only facts`: add synonyms (language) or keywords (per section). Never edit protocol text. Check the ~107 sections each have Hinglish keywords for their topic. | dev citation ≥ 0.90; key facts ≥ 0.80 | 4–6 |
| **4 · Visit list** | Fill `rules/vis_rules.json` from VIS tables per §7; read VIS rules on duplicates, placeholders, code variants. | dev visit score ≥ 0.95 | 4–6 |
| **5 · Submission + official score** | `npm run submit:dev` → `npm run score:dev` (official). Paste output into `docs/eval_results.md` with date + git commit. `npm run submit` → `submission/`. Copy `submission/H5_footprint.json` numbers into `docs/footprint.md`. | official dev gate PASS; 3 files in `submission/` with 200 answer lines | 1 |
| **6 · Phone app** | `npm run build:app`; laptop demo `npm run serve` → http://127.0.0.1:8080. APK: `npm install -D @capacitor/cli @capacitor/core @capacitor/android` → `npx cap add android` → `npm run build:app` → `npx cap sync android` → `cd android` → `.\gradlew.bat assembleDebug` (set `JAVA_HOME` to Android Studio's `jbr` folder if Gradle rejects your JDK). APK: `android/app/build/outputs/apk/debug/app-debug.apk`. Install: `adb install -r <apk>`. Try removing `<uses-permission android:name="android.permission.INTERNET" />` from `android/app/src/main/AndroidManifest.xml`; keep it out if the app still works. | fresh install on a real phone in **airplane mode, never online**: ask, visits, about all work | 4–6 |
| **7 · Phone footprint** | On the phone: APK size, installed size (Settings → Apps), `adb shell dumpsys meminfo org.zenith.hc05` (TOTAL PSS) while asking, About-screen latencies over 30 questions. Record phone model, Android version, RAM. | `docs/footprint.md` filled with measured phone numbers | 1–2 |
| **8 · Hardening + submit** | Re-read ESC doc vs rules once more (fresh agent). Run all tests. Write `README.md` to the Coding Guidelines rule 12. Commit `submission/`. Fresh `git clone` → zip as `teamID_H5.zip`. Fill PPT from `docs/`. Record demo video (airplane mode on screen). | zip of a fresh clone contains README, submission/, FULL_CODE/, .gitignore only | 3–4 |
| **9 · Stretch** | Only after phase 8. See §12. | — | — |

Core total ≈ 30–40 h (estimate). With 4 agents, phases 1, 2+3 and 4 run in parallel after phase 0.

## 10. Agent roles and file ownership

| Agent | Owns (edits) | Delivers |
|---|---|---|
| **A · Safety** | `rules/escalation.json`, `rules/vocab.json`, `rules/refusal.json`, `config.json` (esc/refusal keys), `core/rules.js` | Phase 1–2 gates |
| **B · Answers** | `rules/synonyms.json`, `rules/keywords.json`, `core/text.js`, `core/retrieve.js`, `core/answer.js` | Phase 3 gate |
| **C · Visits** | `rules/vis_rules.json`, `core/visits.js` | Phase 4 gate |
| **D · App + evaluation + docs** | `app/`, `android/`, `scripts/`, `docs/`, `README.md`, `submission/`, `tests/cases.json` (independent half of the danger cases) | Phases 0, 5–8 |

`core/pipeline.js` changes need agreement from A (safety order) and B. Anyone may add cases to `tests/cases.json`. Nobody edits another agent's files without saying so in `docs/STATUS.md`.

## 11. Footprint and offline proof

- Laptop: `npm run submit` measures per-question latency (`performance.now()`), peak RSS (`process.resourceUsage().maxRSS`) and start-up time; written to `H5_footprint.json`.
- Phone: section 9, phase 7.
- Offline: CSP in `index.html` (`default-src 'self'`), no outside URLs (test scans `app/www` and `core`), all data inside the APK, INTERNET permission removed if possible, airplane-mode demo from fresh install.
- Responsibility (15% of judging): every screen says "assists, does not replace a doctor"; escalation is rules-only and shown first in red; refusals redirect to the Medical Officer; synthetic data only; no diagnosis, no doses outside the protocol.

## 12. Optional upgrades and stretch goals (decide with measured numbers only)

| Item | When to do it | How |
|---|---|---|
| Embedding re-rank (multilingual-e5-small from `MODELS.md`) | only if dev citation < 0.85 after phase 3 keyword work | Transformers.js (Apache-2.0) in Node + WebView; fuse with BM25 by reciprocal rank; re-measure footprint; record trade-off in `decisions.md` |
| Small LLM rewording | not planned: extractive wins on key facts and footprint | if ever added: must never decide escalation; numbers in output must appear in the section |
| **S1 voice input** (Hindi) | after phase 8 | Android WebView has no offline speech recognition. Options: vosk-browser (Apache-2.0) + small Hindi Vosk model, or a Capacitor speech plugin with offline language pack. Measure size. |
| **S2 sync-when-connected queue** | after phase 8 | Visit "done" ticks already stored locally. Add a queue in `localStorage`, an "Export queue" button, and flush on the `online` event to an endpoint set in settings (empty by default, so the offline guarantee holds). No government integration. |

## 13. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| A hidden danger phrasing not in our rules | Gate fails, score halved | Rules from every ESC leaf; descriptive phrasings; numeric cut-offs; independent case writer; final fresh-agent review against ESC doc |
| Rules too broad | > 20% false escalation, gate fails; "not answered" losses | Sign-level AND triggers; exact thresholds; watch false rate (target ≤ 8%) |
| Overfitting 40 dev questions | Test score lower | Rules from documents, not from dev wording |
| VIS rules mis-read | Visit score low | Row-by-row dev diff; read VIS doc on data-quality rules |
| Python tooling breaks (uv-managed Pythons are broken on this laptop) | Cannot run official scorer | `npm run score:dev` uses `uv run --with pandas --with numpy` on the system Python; fallback `pip install pandas numpy` |
| No low-end phone | Footprint unproven | Borrow one; emulator only as last resort, labelled as such |
| `submission/` excluded by .gitignore | Missing files | .gitignore never ignores `*.csv`/`*.jsonl`; check the fresh clone |

## 14. Final submission checklist

- [ ] `submission/H5_answers.jsonl`: 200 lines, booleans are JSON `true/false`, ≤ 2 leaf IDs, `latency_ms` number in [0, 1e7]
- [ ] `submission/H5_visit_list.csv`: `member_id,due_item,priority`; priority 1–3; item codes exactly as in VIS; whole register
- [ ] `submission/H5_footprint.json`: measured
- [ ] All UTF-8; `npm test` green; official dev score pasted in `docs/eval_results.md`
- [ ] Root has only `README.md`, `submission/`, `FULL_CODE/`, `.gitignore` (+ LICENSE)
- [ ] Zip = fresh `git clone`, named `teamID_H5.zip`

## 15. Glossary

ASHA / ANM: frontline health workers. ANC: antenatal care. HBNC: home-based newborn care. MUAC: mid-upper arm circumference. NCD: hypertension (HTN) / diabetes (DM). LMP / EDD: last menstrual period / expected delivery date. Td: tetanus-diphtheria vaccine. Leaf section: `### XXX-n.m`, the citable unit. BM25: standard keyword ranking. Extractive answer: sentences quoted from the protocol. Gate: the pass/fail escalation check that halves the score.
