import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FRIEND_CODE_INK, friendCodeDrawing, friendCodeText, friendCodeUrl } from '@kurda/shared';
import { Avatar } from '../components/Avatar';
import { CloseButton } from '../components/CloseButton';
import { COPIED_MS } from '../components/CopyButton';
import { CheckIcon, QrCodeIcon, ShareIcon } from '../components/icons';
import { IconSwap } from '../components/IconSwap';
import { wrapTab } from '../components/Sheet';
import { useT } from '../i18n/I18nProvider';
import { lockPageScroll } from '../lib/scrollLock';
import { shareFriendCode } from './share';

/**
 * Your friend code: a button on your own profile, and the code alone on the screen, large and calm, for a friend's phone
 * to scan. It holds the short `/add/<id>` address (shared friend-code.ts), which opens your profile with its follow
 * button, so following from a scan meets the same rules as from anywhere else.
 */

export interface FriendCodePerson {
  id: string;
  name: string;
  username: string;
  avatarUrl?: string | null;
}

/** The code as drawn for both apps, in its own ink on its own paper so it scans in either scheme, with Hevalo's logo in its middle. */
export function FriendCodeArt({ text, label }: { text: string; label: string }): React.JSX.Element {
  const art = useMemo(() => friendCodeDrawing(text), [text]);
  const { mark } = art;
  const corners = useId();
  return (
    <svg className="fcode-art" viewBox={`0 0 ${art.size} ${art.size}`} role="img" aria-label={label} data-modules={art.modules}>
      <path d={art.d} fill={FRIEND_CODE_INK.ink} />
      {mark && (
        <g>
          <clipPath id={corners}>
            <rect x={mark.x} y={mark.y} width={mark.size} height={mark.size} rx={mark.radius} />
          </clipPath>
          <rect x={mark.x} y={mark.y} width={mark.size} height={mark.size} rx={mark.radius} fill={FRIEND_CODE_INK.tile} />
          <image href="/apple-touch-icon.png" x={mark.x} y={mark.y} width={mark.size} height={mark.size} clipPath={`url(#${corners})`} />
        </g>
      )}
    </svg>
  );
}

/** The button on your own profile that opens your code. */
export function FriendCodeButton({ person }: { person: FriendCodePerson }): React.JSX.Element {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <QrCodeIcon size={16} />
        {t('friendCode.open')}
      </button>
      {open && <FriendCodeView person={person} onClose={() => setOpen(false)} />}
    </>
  );
}

/**
 * The code over the whole window: your face, name and handle, the code, and what it is for, on a light card with room
 * round it. Escape or the ✕ closes it, Tab stays inside, and focus goes back to the button that opened it.
 */
export function FriendCodeView({ person, onClose }: { person: FriendCodePerson; onClose: () => void }): React.JSX.Element {
  const t = useT();
  const screen = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [copied, setCopied] = useState(false);
  const text = friendCodeText(friendCodeUrl(window.location.origin, person.id));

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const unlock = lockPageScroll();
    screen.current?.querySelector<HTMLElement>('.fcode-close')?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') closeRef.current();
      else if (screen.current) wrapTab(e, screen.current);
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      unlock();
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  async function share(): Promise<void> {
    if ((await shareFriendCode(person.id, person.name)) !== 'copied') return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), COPIED_MS);
  }

  // Fixed light colours on the card, whatever the page's scheme, so the code and the words on it read the same.
  const ink = { '--fcode-paper': FRIEND_CODE_INK.paper, '--fcode-ink': FRIEND_CODE_INK.ink, '--fcode-soft': FRIEND_CODE_INK.soft } as React.CSSProperties;

  return createPortal(
    <div className="fcode-screen" role="dialog" aria-modal="true" aria-label={t('friendCode.title')} ref={screen}>
      <CloseButton className="fcode-close" label={t('common.close')} onClick={onClose} />
      <div className="fcode-stage">
        <figure className="fcode-card" style={ink}>
          <span className="fcode-face">
            <Avatar url={person.avatarUrl} glyphSize={34} />
          </span>
          <p className="fcode-name">{person.name}</p>
          <p className="fcode-handle" dir="ltr">
            @{person.username}
          </p>
          <FriendCodeArt text={text} label={t('friendCode.codeOf', { name: person.name })} />
          <figcaption className="fcode-line">{t('friendCode.scanToAdd')}</figcaption>
        </figure>
        <button type="button" className="btn btn-secondary" onClick={() => void share()}>
          <IconSwap swapped={copied} from={<ShareIcon size={18} />} to={<CheckIcon size={18} />} />
          <span aria-live="polite">{copied ? t('share.copied') : t('friendCode.share')}</span>
        </button>
      </div>
    </div>,
    document.body,
  );
}
