import { useId, useRef, useState } from 'react';
import { PICTURE_W, type PaperSticker, type StickerKind } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { StickerBoard, StickerTray, newSticker, pictureRoom, usePictureRatio } from '../letters/Stickers';
import type { ComposerPicture } from './PictureTiles';

/**
 * One of a post's pictures opened large to put stickers on, with the paper's tray and board (letters/Stickers.tsx). The
 * picture is shown whole at its own shape, so a sticker lands where it will be seen on the post.
 */
export function StickerPicture({
  picture,
  n,
  stickers,
  count,
  onChange,
  onDone,
}: {
  picture: ComposerPicture;
  /** its place among the post's pictures, from 1 */
  n: number;
  stickers: readonly PaperSticker[];
  /** every sticker on the post, which the limit counts */
  count: number;
  onChange: (next: PaperSticker[]) => void;
  onDone: () => void;
}): React.JSX.Element {
  const t = useT();
  const hintId = useId();
  const [ratio, onLoad] = usePictureRatio();
  const [chosen, setChosen] = useState<number | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);
  const trayFirst = useRef<HTMLButtonElement>(null);
  const room = pictureRoom(ratio ?? 1);

  /** A sticker from the tray, in the middle of the picture, a little aside for each already there so none hides another. */
  function stickOn(kind: StickerKind): void {
    const step = (stickers.length % 4) * 40;
    onChange([...stickers, newSticker(kind, { x: PICTURE_W / 2 + step, y: room.h / 2 + step }, room)]);
    setChosen(stickers.length);
    setFresh(stickers.length);
  }

  return (
    <section className="cmp-stickers" aria-label={t('composer.stickersOn', { n })}>
      <div className="cmp-stickers-stage" style={{ '--ratio': ratio ?? 1 } as React.CSSProperties}>
        {picture.previewUrl && <img src={picture.previewUrl} alt={picture.altText.trim() || t('composer.pictureN', { n })} draggable={false} onLoad={onLoad} />}
        {ratio !== null && (
          <StickerBoard
            stickers={stickers}
            room={room}
            chosen={chosen !== null && chosen < stickers.length ? chosen : null}
            onChoose={setChosen}
            onChange={(next) => onChange(next)}
            onSettle={() => undefined}
            fresh={fresh}
            onPopped={() => setFresh(null)}
            hintId={hintId}
            label={t('composer.stickersOn', { n })}
            onEmptied={() => trayFirst.current?.focus()}
          />
        )}
      </div>
      <StickerTray count={count} onPick={stickOn} firstRef={trayFirst} />
      <p id={hintId} className="paper-hint">
        {t('letters.stickers.hint')}
      </p>
      <div className="cmp-details-actions">
        <button type="button" className="cmp-chip cmp-chip-strong" onClick={onDone}>
          {t('composer.detailsDone')}
        </button>
      </div>
    </section>
  );
}
