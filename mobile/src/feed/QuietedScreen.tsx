import { useCallback } from 'react';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { PeopleToUndo, type ListedPerson } from '../social/PeopleToUndo';
import { quietPerson, type Quieting } from './quiet';

type Quieted = ListedPerson & { how: Quieting };

/** Everybody the reader muted or wants less from (quiet.ts), so either can be undone after its snack has gone. */
export function QuietedScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const read = useCallback((offset: number) => client.get<{ people: Quieted[]; total: number }>(`/me/quieted?offset=${offset}`), [client]);
  return (
    <PeopleToUndo<Quieted>
      title={t('settings.quieted.title')}
      help={t('settings.quieted.help')}
      none={t('settings.quieted.none')}
      noneBody={t('settings.quieted.noneBody')}
      undo={t('common.undo')}
      keyOf={(person) => `${person.how}:${person.userId}`}
      about={(person) => t(`settings.quieted.${person.how}`)}
      read={read}
      onUndo={(person, take) => take(() => quietPerson(client, person.how, person.userId, false))}
      onExit={onExit}
    />
  );
}
