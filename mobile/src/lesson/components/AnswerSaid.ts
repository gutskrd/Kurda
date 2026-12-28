import { createContext } from 'react';
import type { WindowSpeech } from '../../characters/CharacterWindow';

/** The answer's own recording as the verdict plays it, so whoever's line it is says it at the question's window; null while it is not heard. */
export const AnswerSaid = createContext<WindowSpeech | null>(null);
