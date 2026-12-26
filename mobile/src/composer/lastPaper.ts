import { useEffect, useState } from 'react';
import type { LetterPaper } from '@kurda/shared';
import { deviceStore } from '../keyboard/deviceStore';
import { unsized } from '../letters/paperKit';
import { readStoredPaper } from './model';

/** The paper last chosen for a post, kept on this phone, so the next one begins on it. */

const KEY = 'hevalo_post_paper_v1';
let last: LetterPaper | null = null;
let loading: Promise<void> | null = null;

function read(raw: string | null): LetterPaper | null {
  try {
    const paper = readStoredPaper(JSON.parse(raw ?? 'null'));
    return paper && unsized(paper);
  } catch {
    return null;
  }
}

export function keepLastPaper(paper: LetterPaper): void {
  last = unsized(paper);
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
