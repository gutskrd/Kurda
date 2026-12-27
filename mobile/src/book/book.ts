import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import type { BookContents } from '@kurda/shared';
import { useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';

/** What is in the book and whether it is open to this reader, brought up to date each time the screen is come back to. */
export function useBookContents(): { contents: BookContents | null; error: ApiError | null; load: () => void } {
  const { client } = useAuth();
  const [contents, setContents] = useKept<BookContents | null>('book', null);
  const [error, setError] = useState<ApiError | null>(null);
  const load = useCallback(() => {
    setError(null);
    void client.get<BookContents>('/books/road').then((res) => {
      if (res.ok) setContents(res.data);
      else setError(res.error);
    });
  }, [client, setContents]);
  useFocusEffect(load);
  return { contents, error: contents ? null : error, load };
}
