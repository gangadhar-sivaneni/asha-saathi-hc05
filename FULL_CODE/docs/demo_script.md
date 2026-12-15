# Demo video script (about 3 minutes)

Record the phone screen (or the emulator), with the status bar visible so the airplane icon shows.

| Time | Show | Say |
|---|---|---|
| 0:00 | Settings → Apps → ASHA Saathi → Permissions: none. Turn on airplane mode | "No internet permission at all, and airplane mode is on." |
| 0:20 | Open the app. Ask: `32 hafte ki hai, BP 150 by 100 aaya` | "Danger rules run first: 32 weeks pregnant, BP 150/100, so refer immediately, with the protocol section ESC-2.3, in under a tenth of a second." Open the ESC-2.3 expander. |
| 0:50 | Ask: `bachche ko jhatke aa rahe hai` | "Fits in a child: refer immediately, ESC-5.1." |
| 1:05 | Ask: `chautha ANC kitne hafte pe hota hai?` | "A routine question: the answer is the protocol's own sentence, 36 weeks, with ANC-1.2 cited. No model writes it, so nothing is invented." |
| 1:30 | Ask: `2 saal ke bachche ko paracetamol syrup kitna dena hai?` | "Medicine doses are out of scope: it redirects to the Medical Officer and cites the scope rule SCP-1.2." |
| 1:50 | Visits tab; pick a village | "Today's visit list from the register: priority 1 first (high-risk and due), each row with status and due date, following the VIS rules." Tick one visit. |
| 2:10 | Tap the globe, choose తెలుగు | "The app speaks Hindi, Telugu, Hinglish and Tenglish; protocol quotes stay in the protocol's English." Tick a visit, then *Send / share records*. |
| 2:20 | About tab | "Protocol sections, rules and response times on this phone. 4.9 MB app, no AI model." |
| 2:35 | Laptop: `npm run score:dev` output | "Official scorer on the dev set: 1.0000, escalation gate passed (dev was used for tuning, so I also show the unseen-question result: citation 0.65, key facts 0.70). We also tested on 1,883 regression cases, including independently written danger and routine questions." |
| 2:55 | End | "It assists the ASHA; it never replaces the doctor." |
