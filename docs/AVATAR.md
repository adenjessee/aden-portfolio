# Avatar: the talking video of Aden (Anam)

`/ask` and `/inspect` show a real-time video of Aden rendered by [Anam](https://anam.ai). Anam only draws the face. The answers still come from `/api/ask` (retrieval over Aden's notes, the model, the budget guards), and the voice is still the ElevenLabs stream. With **audio passthrough**, that same 24 kHz mono PCM goes into the Anam session and lip-synced video comes back over WebRTC.

```
question -> /api/ask -> answer text + ElevenLabs PCM chunks
                                      |
            Anam open?  yes -> AnamAvatar.send() -> Anam renders lips -> <video>
                        no  -> SpeechPlayer (speakers) over the still photo
```

- `src/pages/api/avatar.ts` creates the session token (`enableAudioPassthrough`, a 5-minute hard cap) behind the same guards as live calls: same-site check, rate limit, daily budget, 4 sessions per visit. Each session reserves $0.30 against `DAILY_BUDGET_USD`.
- `src/voice/avatar.ts`: `AnamAvatar` opens the session on demand and closes it after 60 s of quiet or when the tab is hidden, because Anam bills every minute the video is open. `AvatarSpeech` routes each answer's audio to the video, holds it while the video connects, and plays it through the speakers if the video never opens.
- `src/components/AvatarVideo.tsx` shows the still photo, with the video fading in over it once it actually plays. The video starts opening as soon as the visitor starts typing, so it is usually ready before the answer.
- Live calls (the mic button with an ElevenLabs agent) still talk to ElevenLabs directly over the still photo. Anam can host that call too (`environment.elevenLabsAgentSettings` with a signed URL); that is the next step, below.

Anam holds 480 ms of each answer's audio before the lips start moving. That delay is fixed on their side, so the face starts talking about half a second after the plain audio would have.

## Set it up

1. Create an account at lab.anam.ai and an API key. Check that your plan includes audio passthrough. Starter ($12/mo, 50 min, 5-minute sessions) is enough to build on; Explorer ($49/mo, 250 min, 10-minute sessions, 3 at once, then $0.14/min) is the launch plan.
2. In Anam Lab, create a custom avatar from a square photo at least 1152 px (under 4.5 MB): face sharp, hands out of frame, space around the head and shoulders. `private/avatar/anam-source.png` is a first version, built from a selfie (background removed, dark background, 1152 px). For the real one, reshoot: daylight from a window in front of you, phone at eye level an arm's length or more away (selfies widen the face), shoulders in frame, black tee.
3. Put these in `.env` for `astro dev`, and in production `npx wrangler secret put ANAM_API_KEY` (the avatar ID can be a plain var):
   ```
   ANAM_API_KEY=
   ANAM_AVATAR_ID=
   # ANAM_AVATAR_MODEL=cara-4
   ```
   `ELEVENLABS_API_KEY` must be set too: the lips move to the ElevenLabs voice.
4. The still photo is `public/avatar/still.jpg`, gitignored because the repo is public. Deploy from a working folder that has it, or the page falls back to `/avatar-poster.svg`. A frame from the Anam video makes the best still, so the hand-off when the video opens is invisible.

## Check it

`npm run dev`, open `/ask`, type a question. Expect a thin cyan line at the top while the video connects, the video fading in over the photo, and the lips starting about half a second after the voice would have. Without the keys, the page skips the video and answers over the still photo with plain audio (that path is what `tests/avatar.test.ts` covers, along with routing and fallback).

## Next

- Live calls through Anam: `/api/live` fetches an ElevenLabs signed URL (`/v1/convai/conversation/get-signed-url`) and returns an Anam token with `environment.elevenLabsAgentSettings`; `LiveCall` runs on the Anam client and builds the log from its transcript events. Switching between typed and live reconnects the video (about 1 to 2 s).
- Director Notes cues from the answer's `performance.emotion`, so the face matches the tone.
- The 3D VRM version is parked on the `avatar-3d` branch.
