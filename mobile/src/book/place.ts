import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

/** Where a reader stopped in the book: the chapter and the piece at the top of the page. Kept on this phone. */
export interface BookPlace {
  chapter: number;
  piece: string;
}

const keyOf = (userId: string): string => `hevalo_book_${userId}`;

export async function placeIn(userId: string, store: DeviceStore = deviceStore): Promise<BookPlace | null> {
  try {
    const found = JSON.parse((await store.get(keyOf(userId))) ?? 'null') as Partial<BookPlace> | null;
    return found && typeof found.chapter === 'number' && typeof found.piece === 'string' ? { chapter: found.chapter, piece: found.piece } : null;
  } catch {
    return null;
  }
}

export function keepPlace(userId: string, place: BookPlace, store: DeviceStore = deviceStore): void {
  void store.set(keyOf(userId), JSON.stringify(place));
}

/** The place, read again each time the screen is come back to. */
export function useBookPlace(userId: string | undefined): BookPlace | null {
  const [place, setPlace] = useState<BookPlace | null>(null);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      if (userId) void placeIn(userId).then((found) => live && setPlace(found));
      return () => {
        live = false;
      };
    }, [userId]),
  );
  return place;
}
