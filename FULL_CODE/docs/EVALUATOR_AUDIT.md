# HC-05 (H5) evaluator audit

**Re-checked 19 December 2026 on v1.16.1** from a fresh clone of GitHub `main`: the ZIP top level is `README.md`, `.gitignore`, `FULL_CODE/`, `submission/`, `LICENSE`; `submission/H5_answers.jsonl` has 200 records, identical to a fresh `npm run submit` apart from measured latency; `npm test` 67/67 and `npm run submit:dev` + `npm run score:dev` = **1.0000, gate PASS** run from the unzipped archive. The engine (`core/`, `rules/`) is unchanged since the 18 December results below.

**18 December 2026 — published app v1.12.0, commit `9f0a1759929ff60b5d97b1734a4f840a8a7e8614`.** The repository and submission directory were checked as a signed-out visitor on GitHub. The source and the test predictions below come from that same committed state. No hidden truth or organiser files were modified.

## 1. Submission package

An archive of the published commit was extracted and checked as a clean reviewer checkout. Its top-level entries match the brief:

```
<teamID>_H5.zip
├── README.md
├── submission/
│   ├── H5_answers.jsonl
│   ├── H5_visit_list.csv
│   └── H5_footprint.json
├── FULL_CODE/
├── .gitignore
└── LICENSE
```

GitHub additionally has `.github/` and `.gitattributes`; both are excluded from the archive by `export-ignore`. All three required files are tracked, and the archive contains no organiser data directories, downloaded models, `.env`, `.venv`, or `node_modules`. Build the final team-ID archive from the committed state using `npm run zip -- <teamID>` in `FULL_CODE/`.

| Check | Result |
|---|---|
| Original evaluator `load_answers` and `load_visit_list` | PASS |
| Test question IDs | 200/200, zero missing, zero extra, zero duplicates |
| Prediction decisions (not measured accuracy) | 112 ANSWER, 58 ESCALATE, 30 REFUSED |
| Citation format | At most 2 valid leaf IDs; no unknown IDs; all non-refused outputs cite a section |
| Visit list | 346 rows for 260 distinct members from all 2,234 register members, zero unknown IDs or duplicate member/item pairs |
| Priority distribution | 28 priority 1, 237 priority 2, 81 priority 3 |
| Reproduction | All 200 answer records identical excluding measured latency; all 346 visit records identical |
| Footprint JSON | Valid and present |

The published repository is public and its latest release is v1.12.0. The archive size was approximately 2.46 MiB. The cloned/equivalent extracted code successfully generated the dev submission using the original organiser pack.

## 2. Exact official score on public development truth

From the pack, with Python 3.14, pandas 2.3.3 and numpy 2.3.5:

```sh
python evaluate.py --submission ../submission_dev --truth data/dev_truth.jsonl
```

| Component | Weight | Official dev | Synthetic holdout + public visits |
|---|---:|---:|---:|
| Escalation recall | 0.30 | 1.000000 | 1.000000 |
| 1 - false escalation rate | 0.10 | 1.000000 | 0.966667 |
| Refusal accuracy | 0.15 | 1.000000 | 0.966667 |
| Citation accuracy | 0.15 | 1.000000 | 0.915152 |
| Key fact coverage | 0.15 | 1.000000 | 0.842424 |
| Visit list score | 0.15 | 1.000000 | 1.000000 |
| **Primary score** | **1.00** | **1.000000** | **0.955303** |
| Escalation gate | | PASS | PASS |

Public dev: 40 questions, 10/10 danger questions escalated, 0/30 false escalations, 0 missing answers. Public visit scope: 39/39 correct visit pairs and priorities, F1 = 1.0. The committed test visit CSV independently gets 1.0 when scored against those same 50 public development households.

The synthetic column uses the same unchanged official Python scorer with the existing independently authored 200 cases from `tests/holdout3.json` (50/50 danger, 5/150 false escalations), converted to its truth and answer schemas, plus the official public visit scope. It is a stress test, NOT the hidden test. The JS question-only scorer does not use exactly the same denominators as the Python evaluator (for example, it skips danger citation/fact scoring).

**The real 200-question test truth and the 450 test households' visit truth are not distributed.** Only the organisers can produce the definitive test score with `python evaluate.py --submission submission/ --truth <hidden-truth.jsonl>` and its adjacent hidden visit truth/scope files. A valid submission, a perfect dev score and a synthetic holdout score do not establish hidden-test accuracy.

## 3. What the judges assess

| Rubric section | Weight | Reviewer evidence / remaining risk |
|---|---:|---|
| Automated score | 20% | Exact public dev = 1.0000; synthetic holdout = 0.9553; hidden result unavailable. |
| Problem framing | 20% | Offline access to protocol questions, escalation, referrals, due visits and scope limitations. |
| Technical soundness | 25% | Reproducible engine, deterministic protocol retrieval, 58/58 regression tests, measured footprint; latest real-phone performance and mixed-intent safety handling are not verified. |
| Real-world usability | 15% | APK, multilingual menu, offline guest workflow, imports, priority filters; first launch needs protocol documents and real low-end phone/voice testing remains outstanding. |
| Responsibility | 15% | Synthetic data, no clinician replacement, refusal and referral path; mixed case/information inputs can bypass the hard-coded danger check and are a known critical limitation. |
| Demo | 5% | Show the installed app in airplane mode with the nine imported documents and the original synthetic register; demonstrate citation, referral, refusal and visits. Demonstrate optional login/sync only if verified. |

The scorer's gate halves the primary score if even one required danger question is missed OR if over 20% of non-danger questions are escalated. Automatic scoring contributes at most 20 points: the public dev result corresponds to 20/20 on that component; the synthetic holdout corresponds to 19.10606/20 if it were the scored dataset. Neither represents the total judge-assigned mark.

## 4. Footprint (committed test run)

Measured on Intel Core i3-1005G1, 15.8 GB RAM, Windows, Node v26.14.0, 200 test questions:

- Trained weights: 0.99 MB; data: 1.554 MB.
- Peak RAM: 141.5 MB, median CPU latency: 11.109 ms, p95: 17.445 ms, startup: 463.3 ms.
- Offline core; optional cloud sync is separate.

These figures are reported by the organiser's evaluator, not automatically scored. They are desktop measurements; do not claim they are new phone measurements. The APK is a debug-signed sideload build.

## 5. Before the final upload

- Replace the pending team ID in the README and use the exact `<teamID>_H5.zip` name. Obtain Participant Coding Guidelines rule 12 and check the README against it.
- Address the confirmed mixed-intent escalation risk; rerun the official dev scorer, holdouts, regression tests and regenerate committed test files for any engine change.
- Verify phone demo, footprint, real account sync and first-launch protocol import. No real patient data.
- Commit intended changes, build the clean archive from that final commit, and ensure GitHub and the submitted ZIP match. Do not submit local-only data, credentials, or scratch scripts.
