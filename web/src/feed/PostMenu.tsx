import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { CloseButton } from '../components/CloseButton';
import { ConfirmButton } from '../components/ConfirmButton';
import { IconSwap } from '../components/IconSwap';
import { BlockIcon, CheckIcon, FlagIcon, LinkIcon, MoreIcon, ShareIcon, TrashIcon, UserIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import type { FeedItem } from '../lib/types';
import { useBlock } from '../reports/block';
import { keepInView } from '../reports/keepInView';
import { ReportSheet } from '../reports/ReportSheet';

/** How long "Copied" shows before the menu closes on its own. */
const COPIED_MS = 1400;

type Panel = 'menu' | 'block';

/** A post as its menu needs it, on the wall or on its own page. */
export type MenuPost = Pick<FeedItem, 'targetType' | 'id' | 'href' | 'review' | 'title' | 'author'>;

/**
 * The ⋯ menu in a post's header, kept out of the everyday action row. On somebody else's post: copy its link, share it
 * out where the device can, open the author's profile, report it, or block the author after a confirming step. On your
 * own: copy the link, or delete it, which confirms in place (components/ConfirmButton). Signed out, only the link.
 */
export function PostMenu({
  item,
  onDelete,
  onOpenProfile,
  onBlocked,
  onBlockRefused,
}: {
  item: MenuPost;
  /** Deletes your own post; absent where deleting lives elsewhere, as on a story's own page. */
  onDelete?: () => Promise<void>;
  /** Opens the author's profile; absent where their account cannot be shown. */
  onOpenProfile?: () => void;
  /** The author was blocked: the card takes itself away before the server answers. */
  onBlocked?: () => void;
  /** The server refused the block: the card comes back. */
  onBlockRefused?: () => void;
}): React.JSX.Element | null {
  const t = useT();
  const { user, status } = useAuth();
  const block = useBlock();
  const [panel, setPanel] = useState<Panel | null>(null);
  const [reporting, setReporting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [canShareOut, setCanShareOut] = useState(false);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLSpanElement>(null);

  // Some desktop browsers have `share` but refuse plain data, so support is checked once on mount, as SharePost does.
  useEffect(() => {
    setCanShareOut(typeof navigator !== 'undefined' && typeof navigator.share === 'function');
  }, []);

  // The ⋯ sits at the edge of a phone screen, so the open menu is nudged back inside the window.
  useLayoutEffect(() => {
    if (panel && listRef.current) keepInView(listRef.current);
  }, [panel]);

  useEffect(() => {
    if (!panel) return;
    listRef.current?.querySelector<HTMLElement>('[role="menuitem"], button')?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setPanel(null);
        buttonRef.current?.focus();
      }
    };
    const onDown = (e: PointerEvent): void => {
      if (!wrapRef.current?.contains(e.target as Node)) setPanel(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [panel]);

  const signedIn = status === 'signedIn';
  // Only the author may delete it; the server checks again, this only decides what to offer.
  const mine = signedIn && user?.id === item.author.id;
  // Nobody else can open a post whose picture is still being checked, so its link is not offered yet.
  const linkable = item.review !== 'held';
  const url = new URL(item.href, window.location.origin).toString();
  const name = item.author.username;
  if (!signedIn && !linkable) return null;

  /** Closes the menu with focus back on the ⋯, since the item pressed is about to go. */
  const close = (): void => {
    buttonRef.current?.focus();
    setPanel(null);
  };

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => {
        setCopied(false);
        setPanel((p) => (p === 'menu' ? null : p));
      }, COPIED_MS);
    } catch {
      // A refused clipboard is not worth a dialog; Share on the action row still offers the link in a field.
      close();
    }
  }

  async function shareOut(): Promise<void> {
    close();
    try {
      await navigator.share({ title: item.title?.trim() || 'Hevalo', url });
    } catch {
      // The sheet was dismissed, which is a choice rather than a failure.
    }
  }

  function confirmBlock(): void {
    close();
    onBlocked?.();
    void block(item.author.id, onBlockRefused);
  }

  return (
    <span className={`msg-menu fcard-menu${panel ? ' is-open' : ''}`} ref={wrapRef}>
      <button
        ref={buttonRef}
        type="button"
        className="msg-menu-btn"
        aria-haspopup="menu"
        aria-expanded={panel !== null}
        aria-label={t('report.aboutPost')}
        title={t('report.aboutPost')}
        onClick={() => setPanel((p) => (p ? null : 'menu'))}
      >
        <MoreIcon size={24} weight="bold" />
      </button>
      {panel === 'menu' && (
        <span className="msg-menu-list" role="menu" ref={listRef} aria-label={t('report.aboutPost')}>
          {linkable && (
            <button type="button" role="menuitem" className="user-menu-item fcard-menu-item" onClick={() => void copy()}>
              <IconSwap swapped={copied} from={<LinkIcon size={18} />} to={<CheckIcon size={18} />} />
              <span aria-live="polite">{copied ? t('share.copied') : t('share.copy')}</span>
            </button>
          )}
          {linkable && canShareOut && (
            <button type="button" role="menuitem" className="user-menu-item fcard-menu-item" onClick={() => void shareOut()}>
              <ShareIcon size={18} /> {t('share.shareOut')}
            </button>
          )}
          {signedIn && !mine && onOpenProfile && (
            <button
              type="button"
              role="menuitem"
              className="user-menu-item fcard-menu-item"
              onClick={() => {
                close();
                onOpenProfile();
              }}
            >
              <UserIcon size={18} /> {t('groups.viewProfile')}
            </button>
          )}
          {signedIn && !mine && (
            <button
              type="button"
              role="menuitem"
              className="user-menu-item fcard-menu-item"
              onClick={() => {
                close();
                setReporting(true);
              }}
            >
              <FlagIcon size={18} /> {t('moderation.report')}
            </button>
          )}
          {signedIn && !mine && !item.author.unavailable && (
            <button type="button" role="menuitem" className="user-menu-item fcard-menu-item is-danger" onClick={() => setPanel('block')}>
              <BlockIcon size={18} /> {t('friends.blockWho', { name })}
            </button>
          )}
          {mine && onDelete && (
            <ConfirmButton
              role="menuitem"
              className="user-menu-item fcard-menu-item is-danger fcard-delete"
              title={t('feed.delete')}
              label={
                <>
                  <TrashIcon size={18} /> {t('feed.deleteShort')}
                </>
              }
              confirmLabel={t('feed.deleteConfirm')}
              busyLabel="…"
              onConfirm={onDelete}
            />
          )}
        </span>
      )}
      {panel === 'block' && (
        <span className="msg-menu-list fcard-menu-block" role="dialog" aria-label={t('friends.blockWho', { name })} ref={listRef}>
          <span className="user-menu-head">
            <strong>{t('moderation.blockWhoTitle', { name })}</strong>
            <CloseButton className="is-inline" label={t('common.close')} onClick={close} />
          </span>
          <span className="user-menu-note">{t('moderation.blockNote')}</span>
          <span className="user-menu-actions">
            <Button variant="secondary" size="sm" onClick={close}>
              {t('common.cancel')}
            </Button>
            <button type="button" className="btn btn-sm user-menu-danger" onClick={confirmBlock}>
              {t('friends.block')}
            </button>
          </span>
        </span>
      )}
      {signedIn && !mine && (
        <ReportSheet
          open={reporting}
          onClose={() => setReporting(false)}
          target={{ targetType: item.targetType === 'image' ? 'image_post' : 'library_post', targetId: item.id }}
          block={{ userId: item.author.id, name: item.author.username }}
          onBlocked={onBlocked}
          onBlockRefused={onBlockRefused}
        />
      )}
    </span>
  );
}
