import { useEffect, useEffectEvent, useState } from 'react';
import { isStickerKind, type StickerKind } from '@kurda/shared';
import { keep, kept, useKept } from '../api/kept';
import { useIntents, useSayNotSaved } from '../api/optimistic';
import type { ApiError } from '../api/types';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { onAccountChange } from '../auth/accountReset';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore } from '../keyboard/deviceStore';
import { showSnack } from '../theme/snack';

/**
 * The stickers a person comes back to: the favourites they keep, which the account holds (api letters/favourite-stickers.ts),
 * and the last few they stuck on, which stay on this phone.
 */

export interface FavouriteStickers {
  /** The favourites, the newest first; null until they are known. */
  favourites: readonly StickerKind[] | null;
  /** The read failed and nothing is held from before. */
  error: ApiError | null;
  retry: () => void;
  isFavourite: (kind: StickerKind) => boolean;
  /** Keeps one or lets it go, at once; whether it is one now, or null where an account is needed first. */
  toggle: (kind: StickerKind) => boolean | null;
}

const KEPT = 'favourite-stickers';

export function useFavouriteStickers(): FavouriteStickers {
  const { client } = useAuth();
  const { require } = useAccountGate();
  const [list, setList] = useKept<readonly StickerKind[] | null>(KEPT, null);
  const [error, setError] = useState<ApiError | null>(null);
  // Those wanted from here that the list does not hold yet, the newest first.
  const [asked, setAsked] = useState<readonly StickerKind[]>([]);
  const keeping = useIntents<StickerKind, boolean, { on: boolean }>(
    async (kind, on) => {
      const path = `/me/stickers/favourites/${kind}`;
      const res = await (on ? client.put<{ on: boolean }>(path, {}) : client.delete<{ on: boolean }>(path));
      if (res.ok) setList((was) => (on ? [kind, ...(was ?? []).filter((k) => k !== kind)] : (was ?? []).filter((k) => k !== kind)));
      return res;
    },
    { answered: (data) => data.on },
  );

  const read = async (): Promise<void> => {
    setError(null);
    const res = await client.get<{ favourites: string[] }>('/me/stickers');
    if (res.ok) setList(res.data.favourites.filter(isStickerKind));
    else setError(res.error);
  };
  const first = useEffectEvent(() => void read());
  useEffect(() => first(), []);

  const held = list ?? [];
  const isFavourite = (kind: StickerKind): boolean => keeping.shown(kind, held.includes(kind));
  const coming = asked.filter((kind) => !held.includes(kind) && isFavourite(kind));
  return {
    favourites: list || coming.length > 0 ? [...coming, ...held.filter(isFavourite)] : null,
    error: list ? null : error,
    retry: () => void read(),
    isFavourite,
    toggle: (kind) => {
      if (!require('save')) return null;
      const on = !isFavourite(kind);
      haptic('select');
      if (on) setAsked((was) => [kind, ...was.filter((k) => k !== kind)]);
      keeping.want(kind, on, held.includes(kind));
      return on;
    },
  };
}

/** Whether a sticker met in a chat is a favourite, as far as this phone knows, and the way to keep it or let it go. */
export function useKeepSticker(): (kind: StickerKind) => { on: boolean; toggle: () => void } {
  const { client } = useAuth();
  const { require } = useAccountGate();
  const { t } = useI18n();
  const sayNotSaved = useSayNotSaved();
  return (kind) => {
    const on = kept<readonly StickerKind[]>(KEPT)?.includes(kind) ?? false;
    const change = async (): Promise<void> => {
      const path = `/me/stickers/favourites/${kind}`;
      const res = await (on ? client.delete(path) : client.put(path, {}));
      if (!res.ok) return sayNotSaved(res.error);
      const others = kept<readonly StickerKind[]>(KEPT)?.filter((k) => k !== kind);
      if (others) keep(KEPT, on ? others : [kind, ...others]);
      showSnack({ text: t(on ? 'letters.sticker.letGo' : 'letters.sticker.kept') });
    };
    return {
      on,
      toggle: () => {
        if (require('save')) void change();
      },
    };
  };
}

const LATELY = 'hevalo_lately_stickers_v1';
const LATELY_MOST = 8;
let lately: readonly StickerKind[] = [];
let reading: Promise<void> | null = null;

const readLately = (): Promise<void> =>
  (reading ??= deviceStore.get(LATELY).then((raw) => {
    if (lately.length > 0 || !raw) return;
    try {
      const kept: unknown = JSON.parse(raw);
      if (Array.isArray(kept)) lately = kept.filter(isStickerKind).slice(0, LATELY_MOST);
    } catch {
      lately = [];
    }
  }));

/** Forgets what was stuck on last, here and on the phone. */
export async function forgetLately(): Promise<void> {
  lately = [];
  await deviceStore.remove(LATELY);
}
onAccountChange(() => void forgetLately());

/** One was stuck on. */
export function noteLately(kind: StickerKind): void {
  lately = [kind, ...lately.filter((k) => k !== kind)].slice(0, LATELY_MOST);
  void deviceStore.set(LATELY, JSON.stringify(lately));
}

/** The last few stuck on when this was opened, the newest first, so they keep their places while one is picked. */
export function useLately(): readonly StickerKind[] {
  const [shown, setShown] = useState(lately);
  useEffect(() => {
    let live = true;
    void readLately().then(() => {
      if (live) setShown(lately);
    });
    return () => {
      live = false;
    };
  }, []);
  return shown;
}
