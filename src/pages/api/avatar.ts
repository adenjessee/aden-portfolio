import type { APIRoute } from "astro";
import { budgetRemaining, chargeBudget } from "../../guard/budget";
import { checkRateLimit } from "../../guard/rateLimit";
import { countMessage } from "../../guard/sessionCap";
import { anamAvatar, anamKey, clientIp, sessionCookie, sessionId } from "../../lib/env";
import { json, sameOrigin } from "../../lib/http";
import { recordEvent } from "../../telemetry/events";

export const prerender = false;

/** Video sessions per visit. The page closes each one after a minute of quiet, so a visit rarely needs more. */
const SESSIONS_PER_VISIT = 4;
/** Anam's hard stop for one session; the page's idle close usually ends it much sooner. */
const MAX_SESSION_SECONDS = 300;
// Anam bills streaming minutes (about $0.15 each); this reserves a typical two-minute session.
const ESTIMATED_SESSION_USD = 0.3;

/**
 * Hands the page a short-lived Anam session token for the talking video of Aden. Audio passthrough
 * is on: Anam renders the face and our own ElevenLabs speech drives the lips, so the voice and the
 * answers stay exactly what /api/ask produces. The API key never reaches the browser.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  if (!sameOrigin(request)) return json({ error: "Cross-site request." }, { status: 403 });
  const env = locals.runtime?.env;
  const sid = sessionId(request);
  const cookie = sessionCookie(sid);
  const key = anamKey(env);
  const avatar = anamAvatar(env);
  if (!key || !avatar) return json({ unavailable: "not_configured" }, { status: 503, cookie });
  if (!(await checkRateLimit(env, clientIp(request))).ok) return json({ error: "Too many requests from this network." }, { status: 429, cookie });
  if ((await budgetRemaining(env)).exhausted) return json({ unavailable: "budget" }, { status: 503, cookie });
  if (!(await countMessage(env, `${sid}:avatar`, SESSIONS_PER_VISIT))) return json({ unavailable: "visit_limit" }, { status: 503, cookie });

  const response = await fetch("https://api.anam.ai/v1/auth/session-token", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      personaConfig: {
        avatarId: avatar.id,
        avatarModel: avatar.model,
        enableAudioPassthrough: true,
        maxSessionLengthSeconds: MAX_SESSION_SECONDS,
      },
    }),
  });
  if (!response.ok) {
    recordEvent(env, { name: "avatar_error", reason: `token_${response.status}` });
    return json({ unavailable: "token_failed" }, { status: 503, cookie });
  }
  const { sessionToken } = (await response.json()) as { sessionToken?: string };
  if (!sessionToken) return json({ unavailable: "token_failed" }, { status: 503, cookie });
  await chargeBudget(env, ESTIMATED_SESSION_USD);
  recordEvent(env, { name: "avatar_session", costUsd: ESTIMATED_SESSION_USD });
  return json({ token: sessionToken }, { cookie });
};
