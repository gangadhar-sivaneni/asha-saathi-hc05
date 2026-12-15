# Footprint (measured numbers only)

## Laptop CPU
2026-12-14, after abac6bc, `npm run submit` on Intel Core i3-1005G1, Windows, Node v26.14.0. Test split of 200 questions.

| Metric | Value |
|---|---|
| Model size | 0 MB |
| Data size | 0.218 MB |
| Peak RAM | 80.4 MB |
| Median / p95 latency per question | 8.235 / 13.473 ms |
| Start-up | 67.2 ms |

## Previous build on Android emulator (2026-12-14) — NOT yet a real low-end phone
Device: Android Studio emulator "gal", Android 16, x86_64, 3 GB RAM, on the i3-1005G1 laptop. Fresh install, airplane mode on, app has **no INTERNET permission** (`dumpsys package` shows none).

| Metric | Value | How |
|---|---|---|
| APK size (debug) | **about 4.9 MB** (v1.6.0 build 2026-12-16: 4.9 MB; earlier builds 4.7 to 4.9 MB) | `android/app/build/outputs/apk/debug/app-debug.apk` |
| Neural model size | 0 MB (none) | BM25 + rules |
| Memory while answering | **110 MB PSS** (113,162 KB; RSS 249 MB incl. shared WebView) | `adb shell dumpsys meminfo org.zenith.hc05` |
| One danger answer | 88 ms (first question after launch) | About/answer card |
| Works in airplane mode, no INTERNET permission | yes: Ask (escalation card), Visits (346 rows) | screenshots in session |

## Real phone (2026-12-14, first install)
Lava LXX503, Android 14, MediaTek MT6833 (8 cores), 5.7 GB RAM visible. Note: mid-range hardware, not a 2–3 GB low-end phone.

| Metric | Value | How |
|---|---|---|
| Install | `adb install -r app-debug.apk`: Success | USB |
| INTERNET permission | none (0 entries) | `dumpsys package org.zenith.hc05` |
| Memory right after launch | **95 MB PSS** (97,353 KB) | `adb shell dumpsys meminfo org.zenith.hc05` |
| Response times while the user tests | see About screen; to be copied here | About tab, "Last answers (ms)" |

## Low-end phone (still to do)
Phone model, Android version, RAM, CPU:

| Metric | Value | How |
|---|---|---|
| APK size | | file size |
| Installed size | | Settings → Apps → ASHA Saathi → Storage |
| Memory while answering | | `adb shell dumpsys meminfo org.zenith.hc05` (TOTAL PSS) |
| Median / p95 latency (30 questions) | | About screen |
| Cold start to ready | | stopwatch |
| Works in airplane mode from fresh install | | demo video |

### 2026-12-15 · Android 1.1

Test split on i3-1005G1 laptop via npm run submit, 200 questions and 346 rows. Median 18.64 ms, p95 38.965 ms, peak 77.6 MB, startup 120.7 ms, data 0.225 MB. Android performance unmeasured.

### 2026-12-15 · Phase 1, version 1.2

Phase 1, 200 test predictions, median 9.413 ms, p95 15.96 ms, peak RSS 97 MB, data 0.237 MB via scripts/make_submission.js --split test. Laptop only, no device measurements.

## 2026-12-15 • 1.3

node scripts/make_submission.js --split test --out ../submission on laptop CPU, 200 predictions. Median 9.997 ms, p95 16.724 ms, peak 103.2 MB. Android measurements pending.

## Note (2026-12-16)
The numbers above for the Lava phone and the emulator were measured on **older builds**. The v1.6.0 build (new UI, offline voice, microphone permission) has not been measured on a device. The laptop figures in `submission/H5_footprint.json` are current (median 10.6 ms, p95 16.2 ms, peak RAM 85.9 MB).
