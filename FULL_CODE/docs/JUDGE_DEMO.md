# Judge demo: show the app and check its score live

Two parts, about 10 minutes: the app on a phone (5 min), then the official score on a laptop (5 min).

## Before the session (once, at home)
- Phone: install `ASHA-Saathi.apk` from the latest GitHub release. Open it once.
- Laptop: install **Node.js 22+** and **Python 3** with `pandas` and `numpy` (`pip install pandas numpy`), or install **uv** instead. No internet is needed after this.
- Put on the laptop: our zip `ZE26H37_H5.zip` (unzipped) and the organisers' download folder `H5_Frontline_Health_Worker_Companion`.
- Do one dry run of part B below.

## A · The app on the phone (offline)

| Step | Do | Say |
|---|---|---|
| 1 | Turn on **airplane mode**. Settings → Apps → ASHA Saathi → Permissions: none. | "No internet, and the app asks for no permissions." |
| 2 | Open the app. Ask `32 hafte ki hai, BP 150 by 100 aaya` | "Danger rules run first: refer immediately, citing ESC-2.3, in milliseconds." Open the ESC-2.3 card. |
| 3 | Ask `bachche ko jhatke aa rahe hai` | "Fits in a child: refer immediately, ESC-5.1." |
| 4 | Ask `chautha ANC kitne hafte pe hota hai?` | "A routine question: the protocol's own sentence, ANC-1.2. Nothing is generated, so nothing is invented." |
| 5 | Ask `2 saal ke bachche ko paracetamol syrup kitna dena hai?` | "Medicine doses are out of scope: it refuses and sends to the Medical Officer (SCP)." |
| 6 | **Ask the judges for a question** and type it in, any language mix. | Let the answer speak. |
| 7 | **Book** tab: the official book is loaded. Tap **Add protocol**, pick a file. | "Protocols can be added, replaced or deleted; a review shows every changed danger limit first. *Restore default protocols* brings the official book back." |
| 8 | **Visits** tab → **Register data** → pick the register CSV, then a village. | "Today's visit list from the register: high-risk and overdue first, following the VIS rules." |
| 9 | Language button → తెలుగు | "Hindi, Telugu, Hinglish and Tenglish." |

## B · The official score on the laptop

Open a terminal in the unzipped `FULL_CODE` folder. Replace `<pack>` with the full path of the organisers' folder (in quotes).

**1. Our tests (30 s):**
```
npm test
```
Shows `fail 0`. 26 checks need the organisers' folder; they run when it sits next to `FULL_CODE` as `pack/`.

**2. Answer the organisers' dev questions with our engine, then score with THEIR `evaluate.py`, unchanged:**
```
npm run submit:dev -- --pack "<pack>"
npm run score:dev -- --pack "<pack>"
```
Shows `ESCALATION GATE: PASS` and `PRIMARY SCORE 1.0000`. Say: "dev was used for tuning; this proves the format and the scorer, not the hidden score."

**Or simply, with no command of ours,** in the organisers' folder, on the `submission/` folder from our zip:
```
python evaluate.py --submission <our zip>/submission --truth data/dev_truth.jsonl
```
This also gives `PRIMARY SCORE 1.0000`: `submission/` holds the 200 test answers plus the 40 dev answers, and `evaluate.py` scores only the questions in the truth file it is given.

**3. Rebuild the real submission from the questions, live:**
```
npm run submit -- --pack "<pack>"
```
This rewrites `submission/` (200 test answers, then the 40 dev answers, and 346 visit rows) from the question files in their folder. The answers are the same as in the zip, so they can compare.

**4. Only the organisers can score the test.** Their hidden answers file is not public. If they want, they run in their folder:
```
python evaluate.py --submission <our zip>/submission --truth <hidden test truth>.jsonl
```

**5. Unseen questions (honest number):**
```
npm run score:holdout -- --pack "<pack>"
```
200 questions written by an independent writer, never used for tuning. Shows danger caught 1.000, false alarms 0.053, refusal 0.960, citation 0.896, key facts 0.813. With the official scorer these gave **0.955, gate passed** (see `docs/eval_results.md`).

## If something goes wrong
- `Could not start the official scorer`: Python lacks pandas. Run `pip install pandas numpy`, or install uv.
- `No data pack found`: the `--pack` path is wrong. It must be the folder that has `evaluate.py` and `data/` inside. Without `--pack`, the commands also find it when it sits next to `FULL_CODE` or next to the project folder, named `pack` or `H5_Frontline_Health_Worker_Companion`.
- Windows PowerShell blocks `npm`: use `npm.cmd` instead of `npm`.

## Answers to likely questions
- **Is there an AI model?** Two small trained scorers (1 MB in total), no neural or generative model. Every answer is a quoted protocol section with its ID.
- **What if the protocols change?** Add the new files in the Book tab. Danger limits and visit rules follow the new text, and the review shows each change before it is used.
- **Can it miss a danger sign?** Yes, new wording can be missed. It leans towards alerting. On a fresh unseen set it caught 128 of 130 danger cases. The two it missed revealed rule bugs, which are now fixed. On judge-style sets, 5 to 7% of routine questions get an extra alert.
