# ASHA Connect: peak-readiness and deployment checklist

Scope: fictional hackathon data, not a live medical dispatch system. The clinical question and visit evaluator path is unchanged. The app always offers direct emergency calling; a queued, routed or push-accepted request does not prove a responder has received it.

## Required before live testing
1. In the existing Supabase SQL Editor, run `docs/connect_setup.sql` (the current version, not an older copy).
2. Enable Supabase Cron. Run the scheduling command at the bottom of the migration. Confirm the scheduled job runs and check its run history.
3. Create four distinct test Auth accounts. In SQL Editor, bootstrap a verified administrator with the exact UID from Auth Users (the command is at the bottom of the migration); use Connect → Administration to enroll a primary ASHA, a backup ANM and a coordinator if desired. Configure a fictional village.
4. With four distinct existing synthetic Auth user UUIDs, edit the placeholders in `docs/connect_smoke_test.sql` and run it in the SQL Editor. It is transactional and rolls back; it checks authorization logic, duplicate retries, timed forwarding and state transitions. This is not a test of network delivery or actual Cron timing.
5. Install a freshly built APK on two or more phones, sign in to different accounts, and create a synthetic request. Confirm it appears in the intended worker inbox only; acknowledge and verify status on the citizen phone. Repeat with the primary worker unavailable and confirm backup routing. Turn off Internet, create a synthetic request, verify the pending label and retry on reconnection. Never call real emergency numbers in a demo.
6. For optional background notifications, register the Android app ID in Firebase, place its client configuration at `android/app/google-services.json` (keep private keys out of source), run `docs/connect_push.sql`, deploy `supabase/functions/connect-notify`, and configure an authenticated server-side schedule with `CONNECT_CRON_SECRET` and `FCM_SERVICE_ACCOUNT_JSON` as server secrets. Enable notification permission on the worker device. Test actual delivery on a physical phone with the app in the background. See Firebase HTTP v1 and Supabase Cron documentation. Never put server credentials in the APK.

## Peak-load design
- Active cases sorted before history, SOS before referrals and visits; server pages of 150, UI batches of 30. Badge and worker counts are computed across authorized records.
- Polling is single-flight, with jitter, network backoff and no repeated inbox DOM rebuild on an identical snapshot. Network failure labels existing information stale.
- Client queue is bounded to 20 pending items and sends at most five per drain. Concurrent triggers share one drain, preserve request IDs, prioritize urgent requests, and do not silently send an SOS more than 10 minutes old.
- DB row locks protect acknowledgement versus forwarding, user locks protect request rate limits, indexes support routing and history. Push claims use bounded leases and retries; dispatcher sends in groups of five with timeouts. These are design limits, not verified production capacity.
- Field dashboard reuses the visit list and aggregates village counts in one pass.

## Local benchmark (19 December 2026 IST)
Run from FULL_CODE: `node scripts/bench_connect.js`. Measured on this Windows laptop, in-memory transport only:
- 2,234 register rows → 346 visits in 64.60 ms.
- 22,340 synthetic rows → 3,460 visits in 309.30 ms.
- 1,000 QR encodings in 72.64 ms.
- 200 queued synthetic requests, 500 simultaneous drain triggers per batch: 200 unique sends, peak one concurrent send, 3.48 ms CPU wall time with in-memory transport.
- Peak RSS across the benchmark: 145.82 MB.
This is not a server throughput benchmark, nor a phone measurement. Re-run on devices and the deployed backend with synthetic users, inspect Cron and Edge Function metrics, and tune load limits only after successful testing.


## Verification status
67 automated tests passed (including eight Connect tests), official dev gate PASS and primary 1.0000; the 211 tuned question regression remained perfect. Full browser run: 40/41, including all visit tests and the 200 committed answer comparisons; last layout sweep timed out. Hidden-list rendering was subsequently optimized, but the isolated layout rerun could not initialize. ConnectTools Java class compiled against Android SDK and Capacitor classes; full Android release build and live Supabase/Firebase remain unverified.
