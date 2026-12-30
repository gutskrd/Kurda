import { useCallback, useState } from 'react';
import type { BookContents } from '@kurda/shared';
import { useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { useTabFocusLoad } from '../navigation/tabFocusLoad';

/**
 * What is in the book and whether it is open to this reader, brought up to date each time the screen is come back to;
 * `shown: false` while what shows it lies on a page beside the one on show.
 */
export function useBookContents(shown = true): { contents: BookContents | null; error: ApiError | null; load: () => void } {
  const { client } = useAuth();
  const [contents, setContents] = useKept<BookContents | null>('book', null);
  const [error, setError] = useState<ApiError | null>(null);
  const load = useCallback(async () => {
    setError(null);
    const res = await client.get<BookContents>('/books/road');
    if (res.ok) setContents(res.data);
    else setError(res.error);
    return res.ok;
  }, [client, setContents]);
  useTabFocusLoad(load, 0, shown);
  return { contents, error: contents ? null : error, load: () => void load() };
}
