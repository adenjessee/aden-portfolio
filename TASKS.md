# Tasks

What's left to make AI Aden top tier, in priority order. **Owner** says who unblocks it: *Aden* (needs your accounts, voice, face or judgment), *Claude* (I can do it in a session), *Both* (you decide or supply, I build). Update the status as things land.

## P0. Before it goes public

| # | Task | Owner | Status | Notes |
|---|---|---|---|---|
| 1 | Review `private/review/facts.md` (344 facts from your prompt corpus): tick what's true and public, fix wording | Aden | todo | 20 to 40 minutes. Fastest way to replace the `[MOCK]` career notes. |
| 2 | `npm run ingest -- promote`, then fold the bullets into prose and mark notes verified | Both | todo | Tell Claude "promote and write up the reviewed facts". |
| 3 | Replace every `[MOCK …]` in `content/kb` (timeline, experience, location and availability, compensation, client work, interests) | Aden | todo | /notes shows them in red. Answer the questions in one sitting with Claude. |
| 4 | Your voice: Instant Voice Clone today, then a Professional Voice Clone | Aden | todo | docs/VOICE.md. The recording session doubles as interview content. |
| 5 | Listen to the six A/B samples; decide on audio tags | Aden | todo | If yes, Claude enables tags in the prompt and strips them from the log. |
| 6 | Add the **Speech to Text** permission to the ElevenLabs key, then set `STT_PROVIDER=elevenlabs` | Aden | todo | Until then the mic uses the browser's recognition (Chrome, Safari, Edge; not Firefox). |
| 7 | Deploy: Cloudflare login, KV + Vectorize, secrets (`ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY`, `INBOX_TOKEN`), domain move | Aden, then Claude | todo | docs/DEPLOY.md. Then `npm run embed-kb`. |
| 8 | Push `launch-ready` and open a PR | Claude | todo | Say the word. |
| 9 | Disclosure line on /ask: "AI voice and avatar of Aden, answering from his notes" | Both | done | Under the input on /ask and /inspect. |

## P1. Quality

| # | Task | Owner | Status | Notes |
|---|---|---|---|---|
| 10 | Anam video of Aden: account + key, custom avatar from a reshot photo, `ANAM_API_KEY` + `ANAM_AVATAR_ID` | Aden, then Claude | todo | docs/AVATAR.md. The code is in; a first source photo is in `private/avatar/anam-source.png`. |
| 11 | LinkedIn export → `npm run ingest -- linkedin` | Aden, then Claude | todo | The export takes up to a day to arrive. |
| 12 | ChatGPT export → `npm run ingest -- chatgpt` | Aden, then Claude | todo | Under $1 even for a big history. |
| 13 | Gap log: record questions that got "not in my notes" (question text only, no identity, 30 days) so you know what to write next | Claude | todo | Needs a privacy-page line. Highest-value feedback loop. |
| 14 | Tune `voice_settings` (stability, similarity) on your clone | Both | todo | By ear, after task 4. |
| 15 | Blind listening test: your PVC on ElevenLabs vs Hume Octave 2 | Both | later | Only if the PVC still sounds synthetic. One new `streamSentence` implementation. |
| 16 | Live calls through Anam (ElevenLabs agent signed URL in the Anam token) | Claude | todo | After task 10. docs/AVATAR.md, Next. |
| 17 | Answer cache for the 20 most common questions (text + audio) | Claude | todo | Cuts cost and makes the usual questions instant. |
| 18 | Real-time voice turn-taking (talk over it naturally, no button) | Claude | later | Voice activity detection on the mic plus barge-in; or an ElevenLabs Agent pointed at /api/ask. |

## P2. Polish and hardening

| # | Task | Owner | Status | Notes |
|---|---|---|---|---|
| 19 | Director Notes cues from the answer's emotion, so the face matches the tone | Claude | later | After task 10. |
| 20 | Atomic budget counter (Durable Object) instead of KV read-then-write | Claude | later | Only matters under real traffic. |
| 21 | Budget alert: email when the day passes 80% | Both | later | Cloudflare Email Routing or a cron Worker. |
| 22 | OG image, poster, and `still.jpg` from a frame of the Anam video | Claude | todo | After task 10. |
| 23 | Mobile Safari pass: audio unlock, mic permission, safe areas | Both | todo | Needs your phone. |
| 24 | Watch Anam minutes for a week and set the plan | Aden | later | Starter to build, Explorer to launch. |

## Done (this branch)

- Notes rewritten and expanded (39 notes), all claims cited, placeholders bracketed and never stated
- Hybrid retrieval, Claude Haiku 5.5 streaming, citation checking, injection screen, 33 evals (pass in both modes)
- /ask: full-screen video of Aden (Anam, audio passthrough) over a still photo, 7-line log, input, mic; streamed voice (ElevenLabs v4 Turbo)
- /inspect: sources, answer maps, cost meter, actions (message, call request, job-fit check)
- 3D VRM stage retired; parked on the `avatar-3d` branch
- Knowledge intake pipeline with privacy gates and a review step; first corpus run done
- Clean-up: one model interface, one voice path, a testable ask turn, dead code removed, e2e rewritten
