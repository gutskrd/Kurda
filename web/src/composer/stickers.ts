import { DEFAULT_PAPER, STICKERS_MAX, checkLetterDecor, isPlainDecor, type LetterDecor, type PaperSticker } from '@kurda/shared';

/**
 * A post's stickers while it is written: those on its paper, and those on each picture under the picture's own id, so
 * a picture moved or taken off takes its stickers with it. They are counted along the pictures only as the post is sent
 * or kept as a draft (shared `PaperSticker.on`).
 */
export interface PostStickers {
  paper: PaperSticker[];
  on: Readonly<Record<string, PaperSticker[]>>;
}

/** A decor's stickers taken apart; `ids` names the picture each `on` counts to, null for one this page does not show. */
export function splitStickers(decor: LetterDecor | null | undefined, ids: ReadonlyArray<string | null>): PostStickers {
  const paper: PaperSticker[] = [];
  const on: Record<string, PaperSticker[]> = {};
  for (const s of decor?.stickers ?? []) {
    const sticker: PaperSticker = { kind: s.kind, x: s.x, y: s.y, size: s.size, turn: s.turn };
    if (s.on === undefined) paper.push(sticker);
    else {
      const id = ids[s.on];
      if (id) on[id] = [...(on[id] ?? []), sticker];
    }
  }
  return { paper, on };
}

/** The stickers as sent: those on the paper, then those on each picture counted along `ids`, the pictures in order. */
export function joinStickers(stuck: PostStickers, ids: readonly string[]): PaperSticker[] {
  return [...stuck.paper, ...ids.flatMap((id, i) => (stuck.on[id] ?? []).map((s) => ({ ...s, on: i })))];
}

/** A decor of `base`'s paper, drawing, notes and later pages carrying `stickers`, or none where that adds nothing to a plain post. */
export function decorWith(base: LetterDecor | null | undefined, stickers: PaperSticker[]): LetterDecor | null {
  const decor: LetterDecor = { paper: base?.paper ?? DEFAULT_PAPER, strokes: base?.strokes ?? [], notes: base?.notes ?? [] };
  if (stickers.length > 0) decor.stickers = stickers;
  if (base?.sides) decor.sides = base.sides;
  if (base?.pages?.length) decor.pages = base.pages;
  return isPlainDecor(decor) ? null : decor;
}

/**
 * A kept draft's stickers, read back from storage, which can hold anything: each is checked on its own against the
 * draft's `pictures`, and one that does not pass is let go rather than the rest with it.
 */
export function draftStickers(raw: unknown, pictures: number): LetterDecor | null {
  const stored = raw && typeof raw === 'object' ? (raw as { stickers?: unknown }).stickers : undefined;
  const stickers = (Array.isArray(stored) ? stored : []).flatMap((k: unknown) => {
    const check = checkLetterDecor({ paper: DEFAULT_PAPER, stickers: [k] }, { strokes: false, pictures });
    return check.ok ? (check.value.stickers ?? []) : [];
  });
  return decorWith(null, stickers.slice(0, STICKERS_MAX));
}
