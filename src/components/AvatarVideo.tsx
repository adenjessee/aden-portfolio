import { useEffect, useRef, useState } from "react";
import { fetchStatus } from "../client/askClient";
import { AnamAvatar, AvatarSpeech, type AvatarState } from "../voice/avatar";
import { SpeechPlayer } from "../voice/player";

/** Aden's still photo, shown until the video opens and whenever it can't. Gitignored, like any personal image. */
const STILL = "/avatar/still.jpg";
const FALLBACK = "/avatar-poster.svg";

/**
 * One speech output per page: the Anam video when it's configured, the page's audio player otherwise.
 * `warm()` opens the video ahead of the first answer (call it once the visitor starts typing).
 */
export function useAvatar(videoId: string) {
  const [state, setState] = useState<AvatarState>("off");
  const speech = useRef<AvatarSpeech | null>(null);
  const enabled = useRef(false);

  useEffect(() => {
    const avatar = new AnamAvatar(videoId, setState);
    speech.current = new AvatarSpeech(avatar, new SpeechPlayer());
    void fetchStatus().then((status) => {
      enabled.current = Boolean(status?.avatar);
      if (!enabled.current) avatar.disable();
    });
    // A hidden tab still bills video minutes; reopen on the next question instead.
    const onHide = () => {
      if (document.visibilityState === "hidden") void avatar.close();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      avatar.disable();
    };
  }, [videoId]);

  return {
    state,
    speech,
    warm: () => {
      if (enabled.current) void speech.current?.avatar.connect();
    },
    close: () => void speech.current?.avatar.close(),
  };
}

export function AvatarVideo({ id, state, className }: { id: string; state: AvatarState; className?: string }) {
  const [playing, setPlaying] = useState(false);
  const [still, setStill] = useState(STILL);
  useEffect(() => {
    if (state !== "live") setPlaying(false);
  }, [state]);
  return (
    <div className={`avatar-frame ${className ?? ""}`} data-state={state}>
      <img className="avatar-still" src={still} alt="Aden Jessee" onError={() => setStill(FALLBACK)} />
      <video id={id} className="avatar-video" data-playing={playing && state === "live"} autoPlay playsInline onPlaying={() => setPlaying(true)} />
    </div>
  );
}
