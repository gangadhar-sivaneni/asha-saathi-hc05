# AGENTS.md: rules for every agent on HC-05 (ASHA Saathi)

Any agent (Claude, Codex, Gemini, Cursor, a teammate) can pick up this project from these files alone.

## Start of every session (in this order)
1. Read this file.
2. Read `docs/STATUS.md`: current phase, last numbers, open items, handoff log.
3. Read the part of `docs/PLAN.md` for your phase (§9 lists phases; §6 danger rules; §7 visit rules).
4. Check the pack: `pack/data/protocols/` or `H5_Frontline_Health_Worker_Companion/data/protocols/` must exist at the project root (called `pack/` below). If neither does, stop and ask the user to unzip the organisers' pack there.
5. Run `npm test` and `npm run report` from `FULL_CODE/` so you start from measured numbers, not from memory.

## Hard rules
1. **No network on the core path.** Questions, danger rules, refusals and visit lists never touch the network. No outside URLs, CDNs, web fonts, analytics or cloud AI in `core/` or `app/`. The only exception is the optional, manual Supabase sign-in + *Sync now* (`core/sync.js`, host `*.supabase.co` only, inert without `sync.config.json`). A test enforces both.
2. **Answers come only from the protocol text.** Never write clinical facts, numbers, schedules or thresholds from your own knowledge into code, rules or answers. Every number in `rules/` must be copied from a protocol document. If it is not in the pack, it does not exist for this app.
3. **Danger rules run first and are pure code.** Nothing may remove or override an escalation. No model ever decides escalation.
4. **Recall first, then false alarms.** Missing one danger question halves the score. But more than 20% false escalations also halves it, so match the *sign*, not the topic. Targets: dev recall 1.000, dev false-escalation ≤ 8%.
5. **Every answer cites 1–2 leaf IDs** (`XXX-n.m`). Never a group ID.
6. **Never edit `pack/`.** It is the organisers' data, git-ignored. Our data lives in `FULL_CODE/rules/`.
7. **Do not overfit dev.** 40 dev questions, 200 hidden. Write rules from the documents; use dev only to check.
8. **Report only measured numbers**, with date and command. Unmeasured = "estimate".
9. **Free tools only.** No paid APIs or accounts.
10. **Keep it small.** Plain JS ES modules, no framework, no build step, no runtime dependencies. Add a dependency only if a few lines of our own code cannot do it, and record why in `docs/decisions.md`.
11. **Stay in your lane.** Edit only the files your role owns (`docs/PLAN.md` §10). Need a change elsewhere? Note it in `docs/STATUS.md` under "Requests".
12. **Clinician-assisting, never replacing.** No diagnosis, no medicine doses beyond what a protocol states, always a path to a doctor.
13. **Keep the zip layout.** The *zip* holds only `README.md`, `submission/`, `FULL_CODE/`, `.gitignore` (+ LICENSE). The repo also has `.github/` and `.gitattributes`, which `export-ignore` drops: build the zip with `npm run zip -- <teamID>`, never by zipping the working folder. `submission/` is committed. Never ignore `*.csv` or `*.jsonl`.
14. **Commits** only when the user asks. No AI co-author lines in commits.

## Work loop
```
edit rules/ or core/  →  npm test  →  npm run report [-- --only esc|ref|cite|facts|visits]  →  repeat
milestone reached     →  npm run submit:dev && npm run score:dev  (official scorer)  →  record in docs/eval_results.md
```
A change is **done** when: `npm test` is green, neither `npm run report` (dev) nor `npm run score:blind` shows a regression, and `docs/STATUS.md` is updated. Dev has only 40 questions: never accept a change that helps dev but hurts the blind set.

## Danger rules: where to edit
Edit `rules/escalation.src.mjs`, then `npm run rules`. Never hand-edit `rules/escalation.json` or `rules/vocab.json` (a test fails if they drift from the source). Every number must come from the ESC document. After any change: `npm test` (1,883 cases must pass) and `npm run report -- --only esc` (dev recall 1.000, false ≤ 8%).

## If you change a format
Rule or config format changes (`rules/*.json`, result object, visit config) must update `docs/PLAN.md` §6/§7 **in the same change**, plus a unit test in `tests/core.test.js`.

## End of every session: hand off
Append to `docs/STATUS.md` → "Handoff log": date, agent/role, what changed (files), measured numbers before → after, what is next, anything blocked. Tick finished items in the phase checklist. Write decisions in `docs/decisions.md` (date, decision, rejected alternative, reason).

## Commands (run from `FULL_CODE/`)
| Command | Does |
|---|---|
| `npm test` | unit tests + rule checks + 800+ danger cases + offline scan |
| `npm run rules` | regenerate escalation.json + vocab.json from rules/escalation.src.mjs |
| `npm run report` | dev report: every wrong question and visit row, estimated score |
| `npm run score:blind` | blind answer set (211 questions dev does not have): refusal, citation, key facts |
| `npm run submit:dev` / `npm run score:dev` | dev submission → official `evaluate.py` |
| `npm run submit` | the real `submission/` folder (test split) |
| `npm run build:app` then `npm run serve` | app on http://127.0.0.1:8080 |
