import { useId } from 'react';
import { GROUP_NOTIFY_MUTES, type GroupNotifyMute } from '@kurda/shared';
import { Button } from '../components/Button';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';

/** Each length a group can be muted for, as the choice is worded. */
const MUTE_LABEL: Record<GroupNotifyMute, MessageKey> = {
  '1h': 'groups.notify.for1h',
  '8h': 'groups.notify.for8h',
  '1w': 'groups.notify.for1w',
  always: 'groups.notify.always',
};

/**
 * How long a group keeps from buzzing the reader's phone; its chat still shows every message as it comes. Going back
 * without a choice is the dialog's own close, so there is no separate Cancel.
 */
export function MuteChoices({
  busy,
  error,
  onPick,
}: {
  busy: boolean;
  error?: string | null;
  onPick: (mutedFor: GroupNotifyMute) => void;
}): React.JSX.Element {
  const t = useT();
  const id = useId();
  return (
    <div className="ginfo-ask">
      <h2 className="ginfo-ask-title" id={`${id}-title`}>
        {t('groups.notify.title')}
      </h2>
      <p className="ginfo-ask-body">{t('groups.notify.body')}</p>
      <div className="mute-choices" role="group" aria-labelledby={`${id}-title`}>
        {GROUP_NOTIFY_MUTES.map((mutedFor, i) => (
          <Button key={mutedFor} variant="secondary" block disabled={busy} autoFocus={i === 0} onClick={() => onPick(mutedFor)}>
            {t(MUTE_LABEL[mutedFor])}
          </Button>
        ))}
      </div>
      {error && (
        <div className="msg msg-error" role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
