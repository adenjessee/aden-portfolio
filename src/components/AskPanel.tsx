import { AvatarVideo, useAvatar } from "./AvatarVideo";
import Conversation from "./Conversation";

const VIDEO_ID = "aden-video-inspect";

/** /inspect: the video of Aden beside the text conversation, sharing one speech output. */
export default function AskPanel() {
  const avatar = useAvatar(VIDEO_ID);
  return (
    <div className="ask-grid">
      <div className="ask-stage">
        <AvatarVideo id={VIDEO_ID} state={avatar.state} className="avatar-stage" />
        <p className="stage-disclosure">AI video and voice of Aden, answering from what he has written.</p>
      </div>
      <Conversation speech={avatar.speech} onAsk={avatar.warm} />
    </div>
  );
}
