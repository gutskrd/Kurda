import { TilesIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import './invite-ticket.css';

/** A friend's invitation to a word battle, as the app shows it in a chat: a ticket whose stub carries the game's mark. A picture only. */
export function InviteTicket(): React.JSX.Element {
  const t = useT();
  return (
    <span className="fp-ticket">
      <span className="fp-ticket-stub">
        <span className="fp-ticket-paper" />
        <TilesIcon size={22} />
      </span>
      <span className="fp-ticket-body">
        <span className="fp-ticket-paper" />
        <span className="fp-ticket-eyebrow">{t('games.invite.eyebrow')}</span>
        <span className="fp-ticket-title">{t('games.invite.join', { game: t('games.battle.name') })}</span>
        <span className="fp-ticket-blurb">{t('games.invite.blurb.battle')}</span>
        <span className="fp-ticket-action">{t('games.battle.join')}</span>
      </span>
    </span>
  );
}
