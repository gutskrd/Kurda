/**
 * Which of a story's dictionary words are in the reader's vocabulary, and Save word / Saved on them: on screen at once,
 * then on the server; a refusal reverts and says why (a full vocabulary, limits/limitCopy.ts).
 */
import { useCallback, useEffect, useState } from 'react';
import { describeError } from '../api/errors';
import { useIntents } from '../api/optimistic';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { limitErrorText } from '../limits/limitCopy';
import { saveWord, savedWords } from './api';

export interface SavedWords {
  isSaved: (entryId: string | null | undefined) => boolean;
  toggleSave: (entryId: string) => void;
  /** The last save refused, and why. */
  saveError: { entryId: string; text: string } | null;
  clearSaveError: () => void;
}

/** `headwords`: whether the story has any word the dictionary has; only then is the vocabulary asked for. */
export function useSavedWords(headwords: boolean): SavedWords {
  const { client } = useAuth();
  const { t } = useI18n();
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const [saveError, setSaveError] = useState<{ entryId: string; text: string } | null>(null);
  useEffect(() => {
    if (!headwords) return;
    let live = true;
    void savedWords(client).then((res) => {
      if (live && res.ok) setSaved(new Set(res.data.words.map((w) => w.entryId)));
    });
    return () => {
      live = false;
    };
  }, [client, headwords]);

  const saving = useIntents<string, boolean>(
    async (entryId, on) => {
      const res = await saveWord(client, entryId, on);
      if (res.ok) {
        setSaved((was) => {
          const next = new Set(was);
          if (on) next.add(entryId);
          else next.delete(entryId);
          return next;
        });
      }
      return res;
    },
    { failed: (error, entryId) => setSaveError({ entryId, text: limitErrorText(error, t) ?? describeError(error, t) }) },
  );
  const isSaved = (entryId: string | null | undefined): boolean => !!entryId && saving.shown(entryId, saved.has(entryId));
  const toggleSave = (entryId: string): void => {
    haptic('tap');
    setSaveError(null);
    saving.want(entryId, !isSaved(entryId), saved.has(entryId));
  };
  const clearSaveError = useCallback(() => setSaveError(null), []);
  return { isSaved, toggleSave, saveError, clearSaveError };
}
