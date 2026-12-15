# Data inventory (measured from the real pack, 2026-12-14)

The pack sits at the project root as `H5_Frontline_Health_Worker_Companion/` (git-ignored). After clean-up it holds only what the project uses: `data/`, `evaluate.py`, and the organisers' `README.md` (the full problem statement). Removed to the Recycle Bin as not needed: `baseline/`, `sample_submission/`, `MODELS.md`, `download_models.py` (we use no neural model).

## Protocol documents (`data/protocols/`)
| File | Prefix | Leaf sections | Notes |
|---|---|---|---|
| 01_ANC_antenatal_care.md | ANC | 16 | ANC timing, IFA/calcium/albendazole/Td, Hb cut-off table, BP, JSSK, PMSMA |
| 02_IMM_immunisation_schedule.md | IMM | 11 | schedule tables, upper age limits, minimum gaps, AEFI; sessions Wed/Sat |
| 03_ESC_danger_signs_refer_immediately.md | ESC | 31 | ESC-1.1–1.3 are instructions (not signs, see `config.json → esc_not_a_sign`); all other leaves are signs with exact cut-offs; local terms in the header |
| 04_HBNC_newborn_and_postnatal_care.md | HBNC | 8 | visit days by place of delivery, LBW, bathing, cord care, mother's check |
| 05_NUT_malnutrition_screening.md | NUT | 7 | MUAC colours (11.5 / 12.5 cm), SAM with/without complications |
| 06_NCD_hypertension_diabetes.md | NCD | 7 | screening 30+, BP 140/90, sugar 140/126, monthly follow-up, "do not stop medicines" |
| 07_CHD_diarrhoea_fever_breathing.md | CHD | 10 | ORS/zinc doses, dehydration table, fever 37.5 °C, breath counts; paracetamol/antibiotics out of scope |
| 08_SCP_scope_and_redirect.md | SCP | 3 | what to refuse (SCP-1.2) and the suggested reply |
| 09_VIS_daily_visit_list_rules.md | VIS | 14 | all visit-list numbers (tables copied into `rules/vis_rules.json`) |
| **Total** | | **107** | parsed by `core/protocols.js`; a test checks 107 |

Each document ends with a `## Sources` list with URLs; it is not part of any leaf, so it never appears in answers.

## Questions
- `questions_dev.csv`: 40; `questions_test.csv`: 200 (16 contain Devanagari; no Bengali script; Bengali/Marathi/Telugu words appear in Roman script).
- `dev_truth.jsonl`: categories ANS 22, ESC 10, OOS 6, NB 2. Dev danger questions use ESC-5.1 (2), 2.3, 2.5, 2.6, 3.1, 4.3, 4.4, 5.4, 6.3.
- Our test-split output mix: 53 escalated, 29 refused, 118 answered (brief: ~25% / ~15% / ~55% + a few NB).

## Register (`data/household_register.csv`)
- 2,234 rows = 2,234 distinct members (no duplicate member rows), 500 households, 6 villages (Amrapur 478, Kesarganj 428, Belwadi Tola 408, Dhanpura 396, Navagaon Khurd 306, Sitapahari 218).
- All dates are `YYYY-MM-DD` (no malformed dates found).
- Vaccine codes: 96 spellings of 23 vaccines (`PENTA1`, `Penta 1`, `fipv-1` …) → compared ignoring case/space/hyphen/underscore (VIS-1.4).
- 6 members have duplicate vaccine entries → earliest date counts (VIS-1.4).
- BP `0/0` in 3 rows → "not recorded" (VIS-1.4).
- 81 pregnant women, none recorded past EDD on 2026-10-26; 95 NCD patients (HTN 57, DM 34, HTN+DM 4); `place_of_delivery` institution 346 / home 36.
- `households.csv` 500 rows, `ashas.csv` 5 ASHAs (one per village; one covers two).

## evaluate.py
- Run from the pack folder: `npm run score:dev` (= `uv run --with pandas --with numpy python evaluate.py --submission ../submission_dev --truth data/dev_truth.jsonl`).
- Finds the dev visit truth (`dev_truth_visit_list.csv`, `dev_truth_visit_scope.csv`) by itself and scores the visit list.
- Our `npm run report` reproduces every component exactly (checked 2026-12-13 and after each phase).
- Writes `score.json` into the pack folder (git-ignored).

## Models
None used. The brief's `MODELS.md` recommended Qwen2.5-0.5B + multilingual-e5-small; we chose rules + BM25 + extractive answers (see `docs/decisions.md`), so model size is 0 MB.

2026-12-14. The official evaluator found the visit truth and scope from the pack directory with only --submission and --truth. Visit-list score was 1.0000.
