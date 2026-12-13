/**
 * The repost button on a written post: it opens a choice between reposting it as it is and quoting it in a post of
 * your own. The button keeps the toggle's look, colour and count; quoting is held back, with why, where the author has
 * limited who may answer the post.
 */
import { useId } from 'react';
import { TickCount } from '../components/TickCount';
import { useCountForms } from '../components/Count';
import { QuoteIcon, RepostedIcon, RepostIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import type { FeedItem } from '../lib/types';
import { useCompose } from './compose';
import type { Engage } from './FeedCard';
import { usePopMenu } from './popMenu';
import { quoteClosedText } from './replyRule';
import './postAnswers.css';

export function RepostMenu({ item, engage, held }: { item: FeedItem; engage: Engage; held: boolean }): React.JSX.Element {
  const t = useT();
  const compose = useCompose();
  const { short, whole } = useCountForms();
  const menu = usePopMenu();
  const noteId = useId();
  const { engagement: e, justOn, toggle } = engage;
  const closed = item.canReply === false;
  const label = e.reposts ? `${t('repost.menu')} (${whole(e.reposts)})` : t('repost.menu');

  return (
    <span ref={menu.wrapRef} className={`msg-menu fcard-repost-menu${menu.open ? ' is-open' : ''}`} onKeyDown={menu.onKeyDown}>
      <button
        ref={menu.buttonRef}
        type="button"
        className={`fcard-act fcard-repost${e.reposted ? ' is-on' : ''}${justOn?.kind === 'repost' ? ' just-on' : ''}`}
        disabled={held}
        aria-pressed={e.reposted}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-label={label}
        title={t('repost.menu')}
        onClick={menu.toggle}
      >
        {e.reposted ? <RepostedIcon size={20} /> : <RepostIcon size={20} />}
        {e.reposts > 0 && <TickCount value={e.reposts} format={short} className="fcard-count" />}
      </button>
      {menu.open && (
        <span ref={menu.listRef} className="msg-menu-list" role="menu" aria-label={t('repost.menu')}>
          <button
            type="button"
            role="menuitem"
            className="user-menu-item fcard-menu-item"
            onClick={() => {
              menu.close();
              toggle('repost');
            }}
          >
            {e.reposted ? <RepostedIcon size={20} /> : <RepostIcon size={20} />}
            {e.reposted ? t('repost.undo') : t('repost.do')}
          </button>
          <button
            type="button"
            role="menuitem"
            className="user-menu-item fcard-menu-item"
            aria-disabled={closed || undefined}
            aria-describedby={closed ? noteId : undefined}
            onClick={() => {
              if (closed) return;
              menu.close();
              compose.open({ quoteOf: item.id });
            }}
          >
            <QuoteIcon size={20} />
            {t('quote.do')}
          </button>
          {closed && (
            <span id={noteId} className="user-menu-note">
              {quoteClosedText(item.replyRule, t)}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
