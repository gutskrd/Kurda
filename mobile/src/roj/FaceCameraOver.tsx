import { StatusBar } from 'expo-status-bar';
import type { MessageMark } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { Modal } from '../theme/Modal';
import { ReachReset } from '../theme/Pressable';
import type { AnswerHow } from './faces';
import { RojFaceCamera } from './RojFaceCamera';

/** Taking the face for a reaction to a post or a message, over the whole screen with the tab bar under it. `who` says who will see it. */
export function FaceCameraOver({ mark, who, onGive, onLeave }: { mark: MessageMark; who: string; onGive: (how: AnswerHow) => void; onLeave: () => void }): React.JSX.Element {
  const reduced = useReducedMotion();
  return (
    <Modal visible transparent statusBarTranslucent animationType={reduced ? 'none' : 'fade'} onRequestClose={onLeave}>
      <ReachReset>
        <StatusBar style="light" />
        <RojFaceCamera mark={mark} solid who={who} onSend={(shot) => onGive({ shot })} onWithout={() => onGive({ plain: true })} onClose={onLeave} />
      </ReachReset>
    </Modal>
  );
}
