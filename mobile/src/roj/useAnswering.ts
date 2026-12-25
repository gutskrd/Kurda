import { useState } from 'react';
import { Alert } from 'react-native';
import type { RojMark } from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { FaceRowState } from './FaceRow';
import { deleteFace, forgetPlain, useFaces, type AnswerHow, type Answered, type FacesNow } from './faces';
import { useSender, type Sender } from './sending';

/**
 * What the row of faces does, on a day and on a post alike: a tap sends what is kept for a mark, takes the chosen one off
 * again, or opens the camera where no face has been made yet; and a kept face can be deleted, once asked.
 */
export interface Answering<T> {
  faces: FacesNow;
  row: FaceRowState;
  setRow: (row: FaceRowState) => void;
  /** A reaction whose face is being taken, and what it answers. */
  taking: { to: T; mark: RojMark } | null;
  pick: (to: T, mark: RojMark) => void;
  /** Answers at once, whatever the camera could still do. */
  give: (to: T, mark: RojMark, how?: AnswerHow) => void;
  takeOff: (to: T) => void;
  /** Deletes the face kept for a mark, or has the next tap take one where its owner had wanted none. */
  forget: (mark: RojMark) => void;
  /** The camera is done with, without an answer. */
  leave: () => void;
}

export function useAnswering<T>({
  once,
  chosen,
  send,
  say,
  onDeleted,
}: {
  /** One of many on a page: the faces are read once for them all. */
  once?: boolean;
  chosen: (to: T) => RojMark | null;
  send: (sender: Sender, to: T, mark: RojMark | null, how?: AnswerHow) => Promise<Answered>;
  /** Tells the reader something; `wrong` when it did not go through. */
  say: (text: string, wrong: boolean) => void;
  /** A face is deleted, and with it wherever it stood. */
  onDeleted?: (sender: Sender) => void;
}): Answering<T> {
  const { t } = useI18n();
  const sender = useSender();
  const faces = useFaces(sender, once);
  const [row, setRow] = useState<FaceRowState>('shut');
  const [taking, setTaking] = useState<Answering<T>['taking']>(null);

  const answer = async (to: T, mark: RojMark | null, how?: AnswerHow): Promise<void> => {
    if (!sender) return;
    setTaking(null);
    setRow('shut');
    const { error, checking } = await send(sender, to, mark, how);
    if (error !== undefined) say(error, true);
    else if (checking) say(t('roj.checking'), false);
  };
  return {
    faces,
    row,
    setRow,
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
              else onDeleted?.(sender);
            });
          },
        },
      ]);
    },
    leave: () => setTaking(null),
  };
}
