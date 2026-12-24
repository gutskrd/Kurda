import type { KurdishSign } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';

/** "Kurdish and you" (shared kurdish-sign.ts): each answer as it is chosen, and as a friend reads it. */
export const SIGN_WORDS: Record<KurdishSign, { label: TranslationKey; says: TranslationKey }> = {
  speak: { label: 'kurdishYou.speak', says: 'kurdishYou.speakSays' },
  hear: { label: 'kurdishYou.hear', says: 'kurdishYou.hearSays' },
  voice: { label: 'kurdishYou.voice', says: 'kurdishYou.voiceSays' },
  start: { label: 'kurdishYou.start', says: 'kurdishYou.startSays' },
};
