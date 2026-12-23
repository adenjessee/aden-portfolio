import type { TtsAlignment } from "./ttsStream";

/**
 * Plays text-to-speech audio through the speakers as it streams in. This is the voice whenever the
 * video of Aden isn't open: not configured, still connecting and given up on, or during a live call.
 */
export class SpeechPlayer {
  private ctx: AudioContext | null = null;
  private nextTime = 0;
  private sources = new Set<AudioBufferSourceNode>();

  /** Must run inside the key press or click that sent the question, or browsers keep it muted. */
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
    }
    void this.ctx.resume();
  }

  /** Cuts the current answer off, for when the visitor asks something new mid-sentence. */
  stop(): void {
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        // already ended
      }
    }
    this.sources.clear();
    this.nextTime = 0;
  }

  get speaking(): boolean {
    return Boolean(this.ctx && this.ctx.currentTime < this.nextTime);
  }

  /** Seconds until everything queued has played. */
  get remaining(): number {
    return this.ctx ? Math.max(0, this.nextTime - this.ctx.currentTime) : 0;
  }

  enqueue(base64: string, sampleRate: number, _index?: number, _alignment?: TtsAlignment | null): void {
    if (!this.ctx) return;
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const samples = new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
    if (samples.length === 0) return;
    const buffer = this.ctx.createBuffer(1, samples.length, sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) channel[i] = samples[i] / 32768;

    const startAt = Math.max(this.ctx.currentTime + 0.05, this.nextTime);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.ctx.destination);
    source.start(startAt);
    this.sources.add(source);
    source.onended = () => this.sources.delete(source);
    this.nextTime = startAt + buffer.duration;
  }
}
