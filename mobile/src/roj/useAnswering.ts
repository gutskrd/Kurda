import { useState } from 'react';
import type { MessageMark, RojMark } from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { FaceRowState } from './FaceRow';
import { deleteFace, forgetPlain, useFaces, type AnswerHow, type Answered, type FacesNow } from './faces';
import { useSender, type Sender } from './sending';
import { Alert } from '../theme/Alert';

/**
 * What the row of faces does, on a day, a post and a chat message alike: a tap sends what is kept for a mark, takes the
 * chosen one off again, or opens the camera where no face has been made yet; and a kept face can be deleted, once asked.
 */
export interface KeptFaces {
  faces: FacesNow;
  row: FaceRowState;
  setRow: (row: FaceRowState) => void;
  /** Deletes the face kept for a mark, or has the next tap take one where its owner had wanted none. */
  forget: (mark: MessageMark) => void;
}

export interface Answering<T, Mark extends MessageMark = RojMark> extends KeptFaces {
  /** A reaction whose face is being taken, and what it answers. */
  taking: { to: T; mark: Mark } | null;
  pick: (to: T, mark: Mark) => void;
  /** Answers at once, whatever the camera could still do. */
  give: (to: T, mark: Mark, how?: AnswerHow) => void;
  takeOff: (to: T) => void;
  /** The camera is done with, without an answer. */
  leave: () => void;
}

/** The reader's own faces in a row, and changing them. */
export function useKeptFaces({
  sender,
  once,
  say,
  onDeleted,
}: {
  sender: Sender | null;
  /** One of many on a page: the faces are read once for them all. */
  once?: boolean;
  /** Tells the reader something; `wrong` when it did not go through. */
  say: (text: string, wrong: boolean) => void;
  /** A face is deleted, and with it wherever it stood. */
  onDeleted?: (sender: Sender, mark: MessageMark) => void;
}): KeptFaces {
  const { t } = useI18n();
  const faces = useFaces(sender, once);
  const [row, setRow] = useState<FaceRowState>('shut');
  return {
    faces,
    row,
    setRow,
    forget: (mark) => {
      if (!sender) return;
      // Only an emoji, so there is nothing to lose: the next tap takes a picture for it.
      if (!faces.face(mark)) {
        forgetPlain(sender, mark);
        return setRow('open');
      }
      Alert.alert(t('roj.face.delete', { emoji: mark }), t('common.cantUndo'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            setRow('open');
            void deleteFace(sender, mark).then((error) => {
              if (error !== null) say(error, true);
              else onDeleted?.(sender, mark);
            });
          },
        },
      ]);
    },
  };
}

export function useAnswering<T, Mark extends MessageMark = RojMark>({
  chosen,
  send,
  ...kept
}: Omit<Parameters<typeof useKeptFaces>[0], 'sender'> & {
  chosen: (to: T) => Mark | null;
  send: (sender: Sender, to: T, mark: Mark | null, how?: AnswerHow) => Promise<Answered<unknown>>;
}): Answering<T, Mark> {
  const { t } = useI18n();
  const sender = useSender();
  const { faces, row, setRow, forget } = useKeptFaces({ ...kept, sender });
  const [taking, setTaking] = useState<Answering<T, Mark>['taking']>(null);

  const answer = async (to: T, mark: Mark | null, how?: AnswerHow): Promise<void> => {
    if (!sender) return;
    setTaking(null);
    setRow('shut');
    const { error, checking } = await send(sender, to, mark, how);
    if (error !== undefined) kept.say(error, true);
    else if (checking) kept.say(t('roj.checking'), false);
  };
  return {
    faces,
    row,
    setRow,
    forget,
    taking,
    pick: (to, mark) => {
      if (chosen(to) === mark) void answer(to, null);
      else if (faces.way(mark) === 'take') setTaking({ to, mark });
      else {
        haptic('tap');
        void answer(to, mark);
      }
    },
    give: (to, mark, how) => void answer(to, mark, how),
    takeOff: (to) => void answer(to, null),
    leave: () => setTaking(null),
  };
}
