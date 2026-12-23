import type { AnamClient } from "@anam-ai/js-sdk";
import type { SpeechPlayer } from "./player";
import type { TtsAlignment } from "./ttsStream";

export type AvatarState = "off" | "connecting" | "live" | "failed";

/** Anam starts moving the lips once it holds this much of a turn's audio (fixed on their side). */
const STARTUP_BUFFER_S = 0.48;
/** Anam bills every minute the video is open, so it closes after this much quiet. */
const IDLE_CLOSE_MS = 60_000;

type AudioStream = ReturnType<AnamClient["createAgentAudioInputStream"]>;

/**
 * The talking video of Aden, rendered by Anam. It has no brain and no voice of its own: audio
 * passthrough means our ElevenLabs speech goes in and lip-synced video comes out. Opened on demand,
 * closed after a minute of quiet; when it can't open, the page keeps the still photo and the voice.
 */
export class AnamAvatar {
  state: AvatarState = "off";
  private client: AnamClient | null = null;
  private stream: AudioStream | null = null;
  private rate = 0;
  private opening: Promise<boolean> | null = null;
  private idle: ReturnType<typeof setTimeout> | undefined;
  private disabled = false;

  constructor(
    private readonly videoId: string,
    private readonly onState: (state: AvatarState) => void,
  ) {}

  /** Not configured, or it failed once this visit: stay on the still photo and plain audio. */
  disable(): void {
    this.disabled = true;
    void this.close();
  }

  /** Opens the video if it isn't open. Safe to call on every question; it starts at most one session. */
  connect(): Promise<boolean> {
    if (this.state === "live") return Promise.resolve(true);
    if (this.disabled) return Promise.resolve(false);
    this.opening ??= this.open().finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  private async open(): Promise<boolean> {
    this.set("connecting");
    try {
      const response = await fetch("/api/avatar", { method: "POST" });
      const payload = (await response.json().catch(() => ({}))) as { token?: string };
      if (!response.ok || !payload.token) throw new Error(`no session (${response.status})`);
      const { createClient, AnamEvent } = await import("@anam-ai/js-sdk");
      const client = createClient(payload.token, { disableInputAudio: true });
      client.addListener(AnamEvent.CONNECTION_CLOSED, () => {
        if (this.client === client) this.reset("off");
      });
      await client.streamToVideoElement(this.videoId);
      if (this.disabled) {
        await client.stopStreaming().catch(() => undefined);
        return false;
      }
      this.client = client;
      this.set("live");
      this.keepAlive(0);
      return true;
    } catch (error) {
      console.warn("avatar:", error);
      this.disabled = true;
      this.reset("failed");
      return false;
    }
  }

  /** One chunk of 16-bit mono PCM, base64, exactly as /api/ask streams it. */
  send(base64: string, sampleRate: number, busyForSeconds: number): void {
    if (!this.client) return;
    if (!this.stream || this.rate !== sampleRate) {
      this.stream?.endSequence();
      this.stream = this.client.createAgentAudioInputStream({ encoding: "pcm_s16le", sampleRate, channels: 1 });
      this.rate = sampleRate;
    }
    this.stream.sendAudioChunk(base64);
    this.keepAlive(busyForSeconds);
  }

  /** The answer's last chunk has been sent. */
  endTurn(): void {
    this.stream?.endSequence();
  }

  /** A new question cuts the current answer off mid-sentence. */
  interrupt(): void {
    if (!this.client) return;
    this.client.interruptPersona();
    this.stream?.endSequence();
  }

  async close(): Promise<void> {
    const client = this.client;
    this.reset(this.disabled && this.state === "failed" ? "failed" : "off");
    await client?.stopStreaming().catch(() => undefined);
  }

  private keepAlive(busyForSeconds: number): void {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => void this.close(), IDLE_CLOSE_MS + busyForSeconds * 1000);
  }

  private reset(state: AvatarState): void {
    clearTimeout(this.idle);
    this.client = null;
    this.stream = null;
    this.rate = 0;
    this.set(state);
  }

  private set(state: AvatarState): void {
    if (this.state === state) return;
    this.state = state;
    this.onState(state);
  }
}

type Chunk = { audio: string; sampleRate: number; index: number; alignment: TtsAlignment | null };

/** What the conversation UIs need from "the thing that speaks the answer". */
export type Speech = {
  unlock(): void;
  stop(): void;
  enqueue(audio: string, sampleRate: number, index: number, alignment: TtsAlignment | null): void;
  finish(): void;
  readonly speaking: boolean;
  readonly remaining: number;
};

/**
 * Sends each answer's audio to whichever output is ready: the Anam video when it is open or opening,
 * otherwise the page's own audio player. Audio that arrives while the video is still connecting is
 * held and sent once it opens, or played through the speakers if it never does.
 */
export class AvatarSpeech implements Speech {
  private route: "avatar" | "player" | null = null;
  private held: Chunk[] = [];
  private ended = false;
  private endsAt = 0;

  constructor(
    readonly avatar: AnamAvatar,
    readonly player: SpeechPlayer,
  ) {}

  unlock(): void {
    this.player.unlock();
  }

  stop(): void {
    this.avatar.interrupt();
    this.player.stop();
    this.route = null;
    this.held = [];
    this.ended = false;
    this.endsAt = 0;
  }

  enqueue(audio: string, sampleRate: number, index: number, alignment: TtsAlignment | null): void {
    const chunk = { audio, sampleRate, index, alignment };
    this.route ??= this.avatar.state === "live" || this.avatar.state === "connecting" ? "avatar" : "player";
    if (this.route === "player") return this.player.enqueue(audio, sampleRate, index, alignment);
    if (this.avatar.state === "live" && !this.held.length) return this.push(chunk);
    this.held.push(chunk);
    if (this.held.length === 1) {
      void this.avatar.connect().then((ok) => (ok ? this.flush() : this.fallBack()));
    }
  }

  finish(): void {
    this.ended = true;
    if (this.route === "avatar" && !this.held.length && this.avatar.state === "live") this.avatar.endTurn();
  }

  get speaking(): boolean {
    return this.route === "avatar" ? this.held.length > 0 || performance.now() / 1000 < this.endsAt : this.player.speaking;
  }

  get remaining(): number {
    if (this.route !== "avatar") return this.player.remaining;
    const held = this.held.reduce((sum, c) => sum + seconds(c), 0);
    return Math.max(0, this.endsAt - performance.now() / 1000) + held + (this.held.length ? STARTUP_BUFFER_S : 0);
  }

  private push(chunk: Chunk): void {
    const now = performance.now() / 1000;
    if (this.endsAt < now) this.endsAt = now + STARTUP_BUFFER_S;
    this.endsAt += seconds(chunk);
    this.avatar.send(chunk.audio, chunk.sampleRate, this.endsAt - now);
  }

  private flush(): void {
    if (this.route !== "avatar") return;
    const pending = this.held;
    this.held = [];
    for (const chunk of pending) this.push(chunk);
    if (this.ended) this.avatar.endTurn();
  }

  private fallBack(): void {
    if (this.route !== "avatar") return;
    this.route = "player";
    const pending = this.held;
    this.held = [];
    for (const c of pending) this.player.enqueue(c.audio, c.sampleRate, c.index, c.alignment);
  }
}

/** Duration of a base64 chunk of 16-bit mono PCM. */
function seconds(chunk: Chunk): number {
  const bytes = Math.floor((chunk.audio.length * 3) / 4) - (chunk.audio.endsWith("==") ? 2 : chunk.audio.endsWith("=") ? 1 : 0);
  return bytes / 2 / chunk.sampleRate;
}
