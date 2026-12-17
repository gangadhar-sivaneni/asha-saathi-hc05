# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com). Versions are the Android `versionName`.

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
