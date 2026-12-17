# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com). Versions are the Android `versionName`.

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
