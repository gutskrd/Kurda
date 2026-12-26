import type { ChatQuote } from '@kurda/shared';
import { useT } from '../i18n/I18nProvider';
import { messagePreview } from './messagePreview';

/** The message another one answers, small, over the answer: who wrote it and its first words, or that it is gone. */
export function MessageQuote({ quote, myId }: { quote: ChatQuote; myId: string | undefined }): React.JSX.Element {
  const t = useT();
  const name = quote.senderId === myId ? t('chat.you') : (quote.displayName?.trim() || quote.username || t('chat.someone'));
  return (
    <blockquote className="bubble-quote">
      {quote.open ? <strong dir="auto">{name}</strong> : null}
      <span dir="auto">{quote.open ? messagePreview({ body: quote.body, kind: quote.kind ?? undefined }, t) : t('chat.quote.gone')}</span>
    </blockquote>
  );
}
