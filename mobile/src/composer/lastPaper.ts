import { useEffect, useState } from 'react';
import { DEFAULT_WRITING_FONT, INKS, PAPER_STYLES, PAPER_TONES, isWritingFont, type LetterPaper } from '@kurda/shared';
import { deviceStore } from '../keyboard/deviceStore';

/** The paper last chosen for a post, kept on this phone, so the next one begins on it. */

const KEY = 'hevalo_post_paper_v1';
let last: LetterPaper | null = null;
let loading: Promise<void> | null = null;

function read(raw: string | null): LetterPaper | null {
  try {
    const kept = JSON.parse(raw ?? 'null') as Partial<LetterPaper> | null;
    const { style, tone, ink, font } = kept ?? {};
    if (!style || !tone || !ink || !PAPER_STYLES.includes(style) || !PAPER_TONES.includes(tone) || !INKS.includes(ink)) return null;
    return isWritingFont(font) && font !== DEFAULT_WRITING_FONT ? { style, tone, ink, font } : { style, tone, ink };
  } catch {
    return null;
  }
}

export function keepLastPaper({ style, tone, ink, font }: LetterPaper): void {
  last = { style, tone, ink, ...(font ? { font } : {}) };
  void deviceStore.set(KEY, JSON.stringify(last));
}

/** Forgets the paper, here and on the phone, for tests that start from a fresh one. */
export async function resetLastPaper(): Promise<void> {
  last = null;
  loading = null;
  await deviceStore.remove(KEY);
}

export function useLastPaper(): LetterPaper | null {
  const [paper, setPaper] = useState(last);
  useEffect(() => {
    let live = true;
    loading ??= deviceStore.get(KEY).then((raw) => {
      last ??= read(raw);
    });
    void loading.then(() => {
      if (live) setPaper(last);
    });
    return () => {
      live = false;
    };
  }, []);
  return paper;
}
