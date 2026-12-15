# ASHA Saathi

Zenith 2K26 Healthcare, HC-05. This offline Android and browser demo helps frontline workers look up protocol sections and plan household visits. It checks danger signs first, redirects out-of-scope questions and quotes the supplied protocols with section IDs. The same JavaScript engine produces the scored outputs.

**Synthetic hackathon demo only.** A clinician must review decisions. The rules can miss urgent wording and overreact to negation. Version 1.6.0 checks medication requests and patient context before showing ordinary excerpts. It ranks matching sections by the question, selects relevant table rows and cites the excerpts shown. It still uses limited vocabulary and can miss unfamiliar phrasing or misinterpret negation. Verify the supporting section and involve a clinician. Do not use it for clinical care or enter real patient information. Imported registers and queued records are stored locally. Workers share queued records manually and confirm before clearing them. There is no automatic server sync.

## Using the app

- **Ask** a question or review an offline voice transcript before submitting. Open the citation under the answer to check its source. The Danger signs shortcut opens the reference chapter.
- **Visits** shows the active register. Choose a date, village and ASHA worker, tap a count to filter, or switch between pending and visited records. Priority 1 is a subset of due or overdue visits. Use Register data to load a fictional CSV and Records to send to review the waiting records before sharing. Export visits includes only visible rows, with their date, worker ID and completion status. On Android, the share sheet can receive CSV text. The browser downloads CSV if file sharing is unavailable.
- **Book** lets you search 107 sections across nine bundled documents by topic, keyword or section ID. Expand a heading to read the original English text and tables. Book searches browse documents directly and do not run the danger check.
- **About** shows the data counts and local response timings. The language selector changes the interface in all four tabs.

## Testing new questions and protocol editions offline

Open **Ask → Test new questions & protocols**. Type an unseen question directly or choose **Run question CSV**. Use UTF-8 with unique `question_id` and nonempty `question_text` columns. The limit is 500 rows, 2,000 characters per question and 2 MB per selection. Filter by outcome, open a question to inspect the cited text, or export all rows in input order as JSONL. Batch review does not create visit records or danger alerts in the queue. The Android share sheet may receive plain text. Use the browser for a downloadable file.

Use **Load protocol book** only with trusted, organizer-approved synthetic HC-05 material. Select all nine Markdown files together or one combined Markdown file. Preserve all 107 IDs, titles and group headings. ESC, SCP and VIS text must match the bundled rules. An accepted book rebuilds retrieval for the session and clears previous answers. Invalid imports leave previous results intact. Restore the original book or reload to return to the bundled edition. Register imports are separate and persist locally.

Structural checks cannot verify clinical correctness. The assistant uses keyword retrieval and rules tailored to HC-05. Unfamiliar terms, changed schedules and ambiguous questions may produce poor matches. Verify the citation and seek human review. For a different schema or changed safety rules, update and validate the rules before use.

## Working with registers and queued records

Use a UTF-8 CSV with a header, a unique member_id and a valid dob on every row. Use YYYY-MM-DD dates. Expand Register data and CSV columns to see the optional fields. Provide asha_id to enable the worker filter. Missing optional data can suppress follow-ups. A rejected file leaves the active register unchanged. The sample opens on the challenge date. An import starts on the device date.

The queue can contain records from several register imports. Check the source and recipient before sharing. A connectivity event can prompt review. Nothing is transmitted automatically. Confirm delivery only after checking with the receiver. Later additions stay queued. Interrupted sharing leaves the records available to resend. Keep this demo on synthetic data.

## Setup

Use Node.js 26 and npm. The engine uses fixed rules and BM25 retrieval. There are no model downloads or external inference services.

Obtain the HC-05 data pack from the organisers. Extract it as `pack/` beside this README, or set `HC05_PACK` to the absolute path of the extracted folder. The loader also recognises the original `H5_Frontline_Health_Worker_Companion/` folder name. The folder must contain `data/protocols/`, `data/household_register.csv` and the question files. Development evaluation also needs the pack's truth files and `evaluate.py`. Keep these files outside Git.

## Run the browser demo

From the repository root, run the following commands.

```powershell
cd FULL_CODE
npm test
npm run build:app
npm run serve
```

Open http://127.0.0.1:8080. The build creates a local bundle containing the supplied protocols and register. Never publish this generated bundle or a built APK containing it. Rebuild after changing the data or rules. The app supports English, Hindi, Telugu, Hinglish and Tenglish interfaces. Question recognition varies by language and quotations remain in English.

## Reproduce the submission

Run these commands from `FULL_CODE/`. The tests check rule generation, protocol references, offline assets and translations. Pack-dependent checks skip when the pack is absent.

```powershell
npm run report
npm run submit:dev
npm run score:dev
npm run submit
```

The official dev scorer uses uv with Python, pandas and NumPy. Its measured score was 1.0000 on 40 development questions after tuning, with 39 of 39 expected visit entries matched. Hidden test accuracy is unknown. Run `npm run rules` after editing `rules/escalation.src.mjs`.

The final command regenerates the three required files in `submission/`. `H5_answers.jsonl` contains 200 predictions with protocol quotations and citations. `H5_visit_list.csv` contains synthetic member IDs, due items and priorities for 2026-10-26. `H5_footprint.json` records the machine and measurements. On the recorded laptop, median latency was 10.471 ms and peak RAM was 107.7 MB. Timing varies by machine.

## Build Android

Install Android Studio with Android SDK 37 and set JAVA_HOME to the bundled JDK. From `FULL_CODE/` run the following in PowerShell.

```powershell
npm ci
npm run build:app
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. The Android manifest omits internet permission. Version 1.6.0 offers optional dictation on Android 12 or later with a supported on-device recognizer and installed language model. Grant microphone access only for dictation. Review and edit the transcript before tapping the submit button. Typing remains available. Verify the current build on a device before demonstrating it. Device latency and memory have not been established for this version.

## Credits and licence

Claude and OpenAI Codex assisted with implementation, testing and documentation. The MIT licence applies to original project code only. The organisers' data and protocol quotations are excluded from that licence.
