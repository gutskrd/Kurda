/** Asks before a game passed round on one phone is left: its cards and points are kept nowhere else, so leaving loses them. */
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { useT } from '../i18n/I18nProvider';
import './leave-couch.css';

/** `to` is where leaving would go, or null while nothing is asked. */
export function LeaveCouch({ to, onStay }: { to: string | null; onStay: () => void }): React.JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  return (
    <Modal open={to !== null} onClose={onStay} label={t('games.whoAmI.couch.leave.title')}>
      <div className="couch-leave">
        <h2 className="couch-leave-title">{t('games.whoAmI.couch.leave.title')}</h2>
        <p className="couch-leave-body">{t('games.whoAmI.couch.leave.body')}</p>
        <div className="couch-leave-actions">
          <Button variant="secondary" onClick={() => to !== null && navigate(to)}>
            {t('play.room.leaveGame')}
          </Button>
          <Button onClick={onStay}>{t('games.whoAmI.couch.leave.stay')}</Button>
        </div>
      </div>
    </Modal>
  );
}
