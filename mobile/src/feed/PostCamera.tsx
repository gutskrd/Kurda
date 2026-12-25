import { StatusBar } from 'expo-status-bar';
import type { RojMark } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useI18n } from '../i18n/I18nContext';
import { RojFaceCamera } from '../roj/RojFaceCamera';
import type { Answering } from '../roj/useAnswering';
import { Modal } from '../theme/Modal';
import { ReachReset } from '../theme/Pressable';

/** Taking the face for a reaction to a post, over the whole screen with the tab bar under it. `writer` is null where only friends will see it. */
export function PostCamera({ answering, mark, writer }: { answering: Answering<null>; mark: RojMark; writer: string | null }): React.JSX.Element {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  return (
    <Modal visible transparent statusBarTranslucent animationType={reduced ? 'none' : 'fade'} onRequestClose={answering.leave}>
      <ReachReset>
        <StatusBar style="light" />
        <RojFaceCamera
          mark={mark}
          solid
          who={writer ? t('post.face.who', { name: writer }) : t('post.face.friends')}
          onSend={(shot) => answering.give(null, mark, { shot })}
          onWithout={() => answering.give(null, mark, { plain: true })}
          onClose={answering.leave}
        />
      </ReachReset>
    </Modal>
  );
}
