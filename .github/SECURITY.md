# Security policy

## Supported version
The latest release on the [Releases page](../../releases/latest).

## Reporting a vulnerability
Please **do not open a public issue** for security problems. Use GitHub's private reporting: **Security → Report a vulnerability** on this repository. Include the affected version, steps to reproduce and the impact. You will get a reply within a few days.

## Scope notes
- The app is offline by design. The only network feature is the optional, manual Supabase sign-in and *Sync now*, which talks only to a `*.supabase.co` project you configure.
- Never commit `sync.config.json`, a Supabase service-role/secret key, or real patient data. The public (anon/publishable) key is designed to be shipped in an app; row-level security in [`supabase_setup.sql`](../FULL_CODE/docs/supabase_setup.sql) is what protects the data.
- The release APK is signed with the Android debug key because it is a sideload build, not a Play Store build.
