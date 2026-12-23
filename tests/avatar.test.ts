import { describe, expect, it, vi } from "vitest";
import { AvatarSpeech, type AnamAvatar, type AvatarState } from "../src/voice/avatar";
import type { SpeechPlayer } from "../src/voice/player";

// 24 kHz, 16-bit mono: 4,800 bytes is 0.1 s of audio.
const CHUNK = btoa("\0".repeat(4800));

function fakes(initial: AvatarState) {
  let resolveConnect: (ok: boolean) => void = () => undefined;
  const avatar = {
    state: initial,
    send: vi.fn(),
    endTurn: vi.fn(),
    interrupt: vi.fn(),
    connect: vi.fn(() => new Promise<boolean>((resolve) => (resolveConnect = resolve))),
  };
  const player = { unlock: vi.fn(), stop: vi.fn(), enqueue: vi.fn(), speaking: false, remaining: 0 };
  const speech = new AvatarSpeech(avatar as unknown as AnamAvatar, player as unknown as SpeechPlayer);
  return { avatar, player, speech, open: (ok: boolean) => resolveConnect(ok) };
}

describe("AvatarSpeech", () => {
  it("sends audio straight to the video when it is open", () => {
    const { avatar, player, speech } = fakes("live");
    speech.enqueue(CHUNK, 24000, 0, null);
    speech.enqueue(CHUNK, 24000, 0, null);
    speech.finish();
    expect(avatar.send).toHaveBeenCalledTimes(2);
    expect(avatar.send.mock.calls[0].slice(0, 2)).toEqual([CHUNK, 24000]);
    expect(avatar.endTurn).toHaveBeenCalledOnce();
    expect(player.enqueue).not.toHaveBeenCalled();
    // 0.48 s for Anam to start, plus 0.2 s of audio.
    expect(speech.remaining).toBeGreaterThan(0.6);
    expect(speech.speaking).toBe(true);
  });

  it("plays through the speakers when the video is off", () => {
    const { avatar, player, speech } = fakes("failed");
    speech.enqueue(CHUNK, 24000, 0, null);
    expect(player.enqueue).toHaveBeenCalledOnce();
    expect(avatar.send).not.toHaveBeenCalled();
  });

  it("holds audio while the video connects, then sends it in order and ends the turn", async () => {
    const { avatar, speech, open } = fakes("connecting");
    speech.enqueue(btoa("a".repeat(48)), 24000, 0, null);
    speech.enqueue(btoa("b".repeat(48)), 24000, 0, null);
    speech.finish();
    expect(avatar.send).not.toHaveBeenCalled();
    expect(avatar.endTurn).not.toHaveBeenCalled();
    avatar.state = "live";
    open(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(avatar.send.mock.calls.map((c) => atob(c[0])[0])).toEqual(["a", "b"]);
    expect(avatar.endTurn).toHaveBeenCalledOnce();
  });

  it("falls back to the speakers with everything it held if the video never opens", async () => {
    const { avatar, player, speech, open } = fakes("connecting");
    speech.enqueue(CHUNK, 24000, 0, null);
    speech.enqueue(CHUNK, 24000, 1, null);
    avatar.state = "failed";
    open(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(player.enqueue).toHaveBeenCalledTimes(2);
    speech.enqueue(CHUNK, 24000, 2, null);
    expect(player.enqueue).toHaveBeenCalledTimes(3);
    expect(avatar.send).not.toHaveBeenCalled();
  });

  it("a new question interrupts both outputs and picks the route afresh", () => {
    const { avatar, player, speech } = fakes("failed");
    speech.enqueue(CHUNK, 24000, 0, null);
    speech.stop();
    expect(avatar.interrupt).toHaveBeenCalledOnce();
    expect(player.stop).toHaveBeenCalledOnce();
    avatar.state = "live";
    speech.enqueue(CHUNK, 24000, 0, null);
    expect(avatar.send).toHaveBeenCalledOnce();
  });
});
