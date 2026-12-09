/** The story's check: back to an unfinished solo game on it, or a new one with the assessment's settings. */
import { useCallback, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { STORY_ASSESSMENT, type StoryDetail } from '@kurda/shared';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { activeGames, createGame } from './api';
import { createErrorMessage } from './SetupSheet';

export interface StoryCheck {
  starting: boolean;
  /** Why the last start failed. */
  startError: string | null;
  /** An unfinished solo game on this story, offered before a new one is made. */
  unfinished: string | null;
  startCheck: (fresh?: boolean) => Promise<void>;
  resumeUnfinished: () => void;
  dismissUnfinished: () => void;
  /** Forgets a failure and an open offer, for another telling. */
  resetCheck: () => void;
}

/** `stopSound` runs before a game opens; `flush` saves the reading position before a new one is made. */
export function useStoryCheck(story: StoryDetail | null, extraTime: boolean, stopSound: () => void, flush: () => void): StoryCheck {
  const { client } = useAuth();
  const gate = useAccountGate();
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [unfinished, setUnfinished] = useState<string | null>(null);

  const startCheck = async (fresh = false): Promise<void> => {
    if (!story || starting) return;
    if (!gate.require('play')) return;
    setStartError(null);
    setStarting(true);
    if (!fresh) {
      const existing = await findUnfinishedSolo(story);
      if (existing) {
        setStarting(false);
        setUnfinished(existing);
        return;
      }
    }
    stopSound();
    flush();
    const res = await createGame(client, { ...STORY_ASSESSMENT, storyId: story.id, extraTime });
    setStarting(false);
    if (!res.ok) {
      setStartError(createErrorMessage(res.error, t));
      return;
    }
    setUnfinished(null);
    navigation.navigate('StoryGame', { id: res.data.id });
  };

  /** An unfinished solo game on this story, to resume rather than discard. */
  const findUnfinishedSolo = async (s: StoryDetail): Promise<string | null> => {
    const res = await activeGames(client);
    if (!res.ok) return null;
    return res.data.games.find((g) => g.mode === 'solo' && g.storyId === s.id)?.id ?? null;
  };

  const resumeUnfinished = (): void => {
    const id = unfinished;
    if (!id) return;
    setUnfinished(null);
    stopSound();
    navigation.navigate('StoryGame', { id });
  };
  const dismissUnfinished = (): void => setUnfinished(null);
  const resetCheck = useCallback(() => {
    setStartError(null);
    setUnfinished(null);
  }, []);
  return { starting, startError, unfinished, startCheck, resumeUnfinished, dismissUnfinished, resetCheck };
}
