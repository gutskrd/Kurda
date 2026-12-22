/**
 * The composer's head: Cancel or Back, what is being written, the way to drafts kept from before, and a ⋯ menu of what
 * is set less often (who may reply, a title, a source, and starting over).
 */
import type { ReplyRule } from '@kurda/shared';
import { ConfirmButton } from '../components/ConfirmButton';
import { LinkIcon, MoreIcon, NoteIcon, TextIcon, TrashIcon } from '../components/icons';
import { usePopMenu } from '../feed/popMenu';
import { RuleIcon } from '../feed/ReplyRuleSheet';
import { useDigits, useT } from '../i18n/I18nProvider';

/** What the ⋯ menu offers; Start over only on a new post, whose draft it clears. */
export interface ComposerMenuItems {
  rule: ReplyRule;
  onReplyRule: () => void;
  title: boolean;
  onTitle: () => void;
  source: boolean;
  onSource: () => void;
  onStartOver?: () => void;
}

function ComposerMenu({ items, busy }: { items: ComposerMenuItems; busy: boolean }): React.JSX.Element {
  const t = useT();
  const menu = usePopMenu();
  /** Closes the menu, then does what was picked. */
  const pick = (then: () => void) => () => {
    menu.close();
    then();
  };
  return (
    <span ref={menu.wrapRef} className={`msg-menu cmp-menu${menu.open ? ' is-open' : ''}`} onKeyDown={menu.onKeyDown}>
      <button
        ref={menu.buttonRef}
        type="button"
        className="msg-menu-btn cmp-menu-btn"
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-label={t('composer.more')}
        title={t('composer.more')}
        disabled={busy}
        onClick={menu.toggle}
      >
        <MoreIcon size={22} weight="bold" />
      </button>
      {menu.open && (
        <span ref={menu.listRef} className="msg-menu-list" role="menu" aria-label={t('composer.more')}>
          <button type="button" role="menuitem" className="user-menu-item fcard-menu-item" aria-haspopup="dialog" onClick={pick(items.onReplyRule)}>
            <RuleIcon rule={items.rule} size={18} /> {t('reply.sheet.open')}
          </button>
          <button type="button" role="menuitem" className="user-menu-item fcard-menu-item" onClick={pick(items.onTitle)}>
            <TextIcon size={18} /> {items.title ? t('composer.removeTitle') : t('composer.addTitle')}
          </button>
          <button type="button" role="menuitem" className="user-menu-item fcard-menu-item" onClick={pick(items.onSource)}>
            <LinkIcon size={18} /> {items.source ? t('composer.removeSource') : t('composer.addSource')}
          </button>
          {items.onStartOver && (
            <>
              <span role="separator" className="fcard-menu-sep" />
              <ConfirmButton
                role="menuitem"
                className="user-menu-item fcard-menu-item is-danger"
                title={t('composer.startOver')}
                label={
                  <>
                    <TrashIcon size={18} /> {t('composer.startOver')}
                  </>
                }
                onConfirm={pick(items.onStartOver)}
              />
            </>
          )}
        </span>
      )}
    </span>
  );
}

export function ComposerHead({
  titleId,
  title,
  back,
  busy,
  onCancel,
  drafts,
  menu,
}: {
  titleId: string;
  title: string;
  /** A picture is being edited or stickered, so Cancel goes back to the words. */
  back: boolean;
  busy: boolean;
  onCancel: () => void;
  /** Drafts kept from before, opened from the head's end; left out when there are none. */
  drafts: { count: number; onOpen: () => void } | null;
  /** The ⋯ menu, while the words are being written. */
  menu: ComposerMenuItems | null;
}): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  return (
    <header className="cmp-head">
      <button type="button" className="cmp-cancel" onClick={onCancel} disabled={busy}>
        {back ? t('composer.back') : t('common.cancel')}
      </button>
      <h2 className="cmp-title" id={titleId}>
        {title}
      </h2>
      <span className="cmp-head-end">
        {drafts && (
          <button
            type="button"
            className="cmp-drafts glass"
            onClick={drafts.onOpen}
            disabled={busy}
            aria-label={`${t('composer.drafts')} (${drafts.count})`}
            title={t('composer.drafts')}
          >
            <NoteIcon size={20} />
            <span className="cmp-drafts-count" aria-hidden="true">
              {digits(drafts.count)}
            </span>
          </button>
        )}
        {menu && <ComposerMenu items={menu} busy={busy} />}
      </span>
    </header>
  );
}
