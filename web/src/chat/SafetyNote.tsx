import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useT } from '../i18n/I18nProvider';

/** Where each kind of chat keeps the account that has put the note away. */
const SEEN_KEY = { dm: 'hevalo.chatSafety.dm.seen', group: 'hevalo.chatSafety.group.seen' } as const;

function seenBy(kind: keyof typeof SEEN_KEY, userId: string): boolean {
  try {
    return localStorage.getItem(SEEN_KEY[kind]) === userId;
  } catch {
    return false;
  }
}

/**
 * A short word on staying safe at the top of the first conversation, and of the first group, someone under 18 opens:
 * contact details stay out of chats, and how to report and block. Put away once, it stays away in this browser for that
 * account and that kind of chat.
 */
export function SafetyNote({ kind }: { kind: keyof typeof SEEN_KEY }): React.JSX.Element | null {
  const t = useT();
  const { user } = useAuth();
  const [putAway, setPutAway] = useState(false);
  if (!user || user.minor !== true || putAway || seenBy(kind, user.id)) return null;
  const hide = (): void => {
    try {
      localStorage.setItem(SEEN_KEY[kind], user.id);
    } catch {
      // Nowhere to keep it: it is away until the page is opened again.
    }
    setPutAway(true);
  };
  return (
    <section className="chat-safety" aria-labelledby={`chat-safety-${kind}`}>
      <h2 className="chat-safety-title" id={`chat-safety-${kind}`}>
        {t('chat.safety.title')}
      </h2>
      <p className="chat-safety-body">{t('chat.safety.body')}</p>
      <button type="button" className="btn btn-secondary btn-sm" onClick={hide}>
        {t('chat.safety.ok')}
      </button>
    </section>
  );
}
