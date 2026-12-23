import { VoiceConversation } from "@elevenlabs/client";

export type LiveHandlers = {
  onUserSaid: (text: string) => void;
  onAgentSaid: (text: string) => void;
  onMode: (mode: "speaking" | "listening") => void;
  onEnded: (reason: string) => void;
};

/** Thrown when the site cannot place a live call (not configured, budget, visit limit). */
export class LiveUnavailable extends Error {}

/**
 * A live, full-duplex voice call with the ElevenLabs agent over WebRTC: it listens, decides when
 * you've finished, answers in Aden's voice, and stops when you talk over it.
 */
export class LiveCall {
  private conversation: VoiceConversation | null = null;
  private mode: "speaking" | "listening" = "listening";

  get active(): boolean {
    return this.conversation !== null;
  }

  get speaking(): boolean {
    return this.mode === "speaking";
  }

  async start(handlers: LiveHandlers): Promise<void> {
    const response = await fetch("/api/live", { method: "POST" });
    const payload = (await response.json().catch(() => ({}))) as { token?: string; unavailable?: string; error?: string };
    if (!response.ok || !payload.token) throw new LiveUnavailable(payload.unavailable ?? payload.error ?? "unavailable");

    this.conversation = await VoiceConversation.startSession({
      conversationToken: payload.token,
      connectionType: "webrtc",
      onMessage: ({ message, role }) => (role === "user" ? handlers.onUserSaid(message) : handlers.onAgentSaid(message)),
      onModeChange: ({ mode }) => {
        this.mode = mode;
        handlers.onMode(mode);
      },
      onDisconnect: (details) => {
        this.conversation = null;
        this.mode = "listening";
        handlers.onEnded(details.reason);
      },
      onError: (message) => console.warn("live call:", message),
    });
  }

  /** Typed input during a call goes to the same conversation. */
  send(text: string): void {
    this.conversation?.sendUserMessage(text);
  }

  /** Loudness of the visitor's mic, 0..1, for the button's ring. */
  inputLevel(): number {
    return this.conversation?.getInputVolume() ?? 0;
  }

  async end(): Promise<void> {
    const conversation = this.conversation;
    this.conversation = null;
    await conversation?.endSession();
  }
}
