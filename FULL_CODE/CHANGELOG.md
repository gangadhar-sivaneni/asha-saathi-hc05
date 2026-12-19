# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com). Versions are the Android `versionName`.

## [1.19.2] - 2026-12-19
### Fixed
- A question that says a sign is absent ("bleeding nahi hai, 3rd ANC kab hota hai?", "no bleeding. when is the 3rd ANC visit?") is answered from the section it asks about (ANC-1.2) instead of quoting the bleeding danger section. Danger checks are unchanged: a present sign is still referred.
- The decision-log hint said "use fictional data only", which the app's wording check forbids; it now says not to enter real patient data, in all five languages.

## [1.19.1] - 2026-12-19
### Fixed
- Family and ASHA pages: the "How this works" box overflowed its card, so the bottom of the page was cut off behind the tab bar.

## [1.19.0] - 2026-12-19
### Added
- **Separate family and ASHA experiences** after sign-in, decided by the server role:
  - **Family account:** tabs Ask, Book, **My ASHA**, About. "My ASHA" shows the chosen village, its ASHA and availability, three big buttons (SOS, ask ASHA to visit home, help with a referral) and the latest requests. The household register (Visits) and the test tools are hidden.
  - **ASHA account:** tabs Ask, Visits, Book, **Inbox** (with a count), About. Connect opens straight on the inbox; family-only pages are hidden.
- `docs/connect_demo_setup.md`: how to make one account an ASHA and another a family and fill test requests.
### Fixed
- Worker and admin pages no longer crash before the first server reply.

## [1.18.0] - 2026-12-19
### Added
- **Values from your question** on every result card (BP, temperature, weeks, age in days or months, Hb, MUAC, breathing rate, weight, sugar), also in English, Hindi and Telugu number words and digits, and stored in the decision log. Display only: the decision itself is unchanged.
- **Account data** (account panel, when signed in): *Back up register* stores the loaded register in your account, *Restore register* brings it back on another phone (your visit ticks return with the next sync), *Download my synced data* exports every synced record as CSV.
- **Connect: "How Connect works"** guide at the top, showing what families and ASHA workers each do and which role you are signed in as.
### Changed
- **Register import is forgiving:** header spellings like "Member ID" or "Date of birth", semicolon or tab separators, dates such as 18/12/2026 or 18-Dec-2026, Yes/No words. Bad rows are skipped and listed (row and column) instead of rejecting the whole file.
### Fixed
- Connect crashed while signed in before the first server reply (no data yet).

## [1.17.0] - 2026-12-19
### Added
- About → **Safety check**: runs 290 saved danger, routine and out-of-scope questions on the phone (offline) and shows pass/fail, time taken and fingerprints of the rules and protocol book. The same cases are a unit test (`tests/selftest.test.js`), built into the app by `scripts/selftest_cases.js`.
- About → **Decision log**: every referral and refusal is recorded locally with rule IDs, signs, cited section, version and question; view the latest, export as CSV, or clear. Not synced; latest 300 kept.

## [1.16.1] - 2026-12-19
### Fixed
- Connect → Training: progress is now counted without an account (kept for the session) and the counter updates as soon as an answer is chosen.

## [1.16.0] - 2026-12-19
### Added
- Optional *Connect* tab: emergency call options and training work without an account; signed-in workers get request inbox, acknowledgement and backup routing, family profiles, referral cards and QR. Needs `docs/connect_setup.sql` on the Supabase project (see `docs/CONNECT_DEPLOYMENT.md`). Optional Firebase push builds only when `android/app/google-services.json` exists.

### Fixed
- Visit-list batches no longer render while the Visits tab is hidden.

## [1.15.1] - 2026-12-18
### Fixed
- The app no longer lags when ticking visits in a long list with sync on. The visit list is built in small batches (about 40 rows at a time), a sync updates ticks in place instead of rebuilding every row, and the list of waiting records is only built while it is open. Measured on a 943-visit register (desktop browser): the list render that blocks the screen dropped from about 430 ms to 18 ms, and a tick from about 20 ms to 5 ms. Not yet measured on a phone.

## [1.15.0] - 2026-12-18
### Added
- About → *Test question and visit files*: load a visits CSV, see a check summary (members, visits, priority counts), open the visit list, or delete the file. Bad files show a row-level error and change nothing.

### Changed
- `submission/` also answers the 40 dev questions, so `evaluate.py` gives the right score with either the test or the dev truth file.

## [1.14.0] - 2026-12-18
### Changed
- The official protocol book is loaded by default again, so the app works offline from the first launch.
- Uploading your own protocols stays; "Restore default protocols" brings the default book back.

## [1.13.0] - 2026-12-18
### Changed
- Danger detection leans further towards safety: fewer missed danger signs, slightly more alerts.
- Danger words and "not" are understood in Bengali, Telugu and Marathi.
### Fixed
- A newborn's mild fever is a danger sign again (ESC-4.3).
- Ages in Marathi ("aath mahinyacha") are read for the breathing limits.

## [1.12.0] - 2026-12-17
### Changed
- The app starts empty. The user adds the protocol files, and the app answers only from them. Danger checks work from the first launch.
- "Restore original" is gone; "Delete all protocols" is new.
### Fixed
- A book with only one or two short sections is now searched properly.
- A document is no longer used to answer about a disease or medicine it never mentions.
- File pickers show every file. Some phones label .md or .csv files differently and hid them.

## [1.11.1] - 2026-12-17
### Fixed
- Routine questions about zinc, vaccines, check-up dates or feeding are no longer sent as danger when the worker mentions a mild illness.
- Better section for high BP limits in pregnancy, the 9-month polio injection and ages given in weeks.

## [1.11.0] - 2026-12-17
### Added
- Add, replace, delete and restore protocol documents in the Book tab, with a review of every danger limit, danger sign and visit rule that changes.
- Danger limits, new danger signs and visit rules follow the loaded protocol text.
- New topics are answered in all supported languages.
- End-to-end test (`npm run e2e`).
### Changed
- Better section choice and danger detection on unseen questions.
### Fixed
- A normal blood pressure in pregnancy no longer raises an alarm.
- Footprint reports the real size of the trained weights.

## [1.10.0] - 2026-12-17
### Added
- Visits works offline without an account; the saved register reopens by itself.
- Second danger check for wording the fixed rules do not know. Example questions help find the right section.
- Bottom-sheet language, calendar and filter pickers; full-screen sign-in; Android back button support.
- Dictation shows words live and finishes after a short pause or a second tap.
### Changed
- Compact header, tab bar, icons and spacing.
### Fixed
- Extra Android title bar above the app header.
- General questions about danger signs are answered instead of escalated.

## [1.9.0] - 2026-12-17
### Changed
- Redesigned interface: white header, mint hero, emergency and protocol topic tiles, date-block visit cards, solid red referral card, Lucide icons. Launcher icon, splash and logo recoloured.
- Question CSV and protocol book testing moved from Ask to About.

## [1.7.0] - 2026-12-16
### Added
- Optional **cloud sync**: Supabase email sign-in and a manual *Sync now* button (plain `fetch`, no SDK). Off unless the build includes a git-ignored `sync.config.json`. Records carry a phone-generated UUID, so retries never duplicate. Setup SQL with row-level security in `docs/supabase_setup.sql`.
- Release APK (`ASHA-Saathi.apk`, about 3.7 MB) published on the Releases page.
- Repository polish: README with download button and screenshots, CI, issue/PR templates, security policy, code of conduct, third-party notices, `npm run zip` to build the submission zip with the required layout.

### Changed
- Android manifest now declares `INTERNET` (used only by the optional sync). The core path (questions, danger rules, refusals, visit list) still never touches the network.

## [1.6.0] - 2026-12-16
### Fixed
- Over-refusal of answerable questions (admin-leave phrases no longer catch "SNCU se chhutti"; "koi dawai nahi leta" is answered, not refused).
### Added
- 195-question unseen answer set; refusal accuracy on unseen wording 0.92 → 0.995 after the fix (no longer independent of the fix).

## [1.5.x] and earlier - 2026-12-13 to 2026-12-15
- Zero-dependency engine: 64 danger-sign rules, 17 refusal rules, BM25 retrieval over 107 protocol sections, quoted answers with 1 to 2 cited sections.
- Visit list from the household register following the VIS document (priority and status).
- Capacitor Android app in five languages, register CSV import, send-later record queue, on-device voice, question-CSV and protocol-book tester.
