# Third-party notices

ASHA Saathi's own code is MIT licensed (see `../LICENSE`). The app has **no runtime JavaScript dependencies**. The Android shell uses these open-source components, all under permissive licences:

| Component | Licence | Used for |
|---|---|---|
| Capacitor (`@capacitor/core`, `@capacitor/android`) | MIT | WebView app shell |
| `@capacitor/share` | MIT | Android share sheet for the send-later queue |
| Lucide icons (selected SVG paths in `app/www/index.html`), © Lucide Contributors, portions © Cole Bemis (Feather, MIT) | ISC | Interface icons |
| AndroidX (AppCompat, CoordinatorLayout, Core SplashScreen) | Apache-2.0 | Android UI support libraries |

Dev-only tools (not shipped): `@capacitor/cli` (MIT).

The organisers' HC-05 data pack (protocol documents, questions, household register, `evaluate.py`) is **not** part of this repository and is not covered by this licence. Quoted protocol sentences in `submission/` belong to the organisers.
