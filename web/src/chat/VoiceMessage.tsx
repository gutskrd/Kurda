import { useState } from 'react';
import { CHAT_VOICE_GONE, CHAT_VOICE_KEPT_DAYS, chatVoiceExpired, type ChatMessageKind, type ChatVoice, type ChatVoiceLink } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { PlayIcon } from '../components/icons';
import { VoicePlayer } from '../components/VoicePlayer';
import { useDigits, useT } from '../i18n/I18nProvider';
import { clockText } from '../lib/clock';

/**
 * A voice message sent from the phone app: play it, or read that it no longer plays once it is past its days. The
 * file's link is asked for at the first press, since most voices in a thread were heard long ago.
 */
export function VoiceMessage({ voice, createdAt, from, name }: { voice: ChatVoice; createdAt: string; from: string; /** who said it; null for the reader's own */ name: string | null }): React.JSX.Element {
  const t = useT();
  const digits = useDigits();
  const { client } = useAuth();
  const [src, setSrc] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);

  if (refused === CHAT_VOICE_GONE || voice.gone || chatVoiceExpired(createdAt)) {
    return <p className="voice-gone">{name ? t('chat.voice.gone', { name }) : t('chat.voice.goneMine', { days: CHAT_VOICE_KEPT_DAYS })}</p>;
  }
  const listen = async (): Promise<void> => {
    if (asking) return;
    setAsking(true);
    setRefused(null);
    const res = await client.get<ChatVoiceLink>(from);
    setAsking(false);
    if (res.ok) setSrc(res.data.url);
    else setRefused(res.error.code ?? 'failed');
  };
  // The link works for a few minutes; one that no longer does gives way to a new press.
  if (src) return <VoicePlayer src={src} label={t('chat.preview.voice')} ms={voice.ms} now onFailed={() => (setSrc(null), setRefused('failed'))} />;
  return (
    <div className="voice" role="group" aria-label={t('chat.preview.voice')}>
      <button type="button" className="story-player-btn is-main voice-toggle" onClick={() => void listen()} aria-label={t('voice.play')} aria-busy={asking || undefined}>
        {asking ? <span className="spinner story-player-spinner" aria-hidden /> : <PlayIcon size={18} />}
      </button>
      <span className="story-player-clock" dir="ltr">
        {digits(clockText(voice.ms))}
      </span>
      {refused && (
        <p className="voice-failed" role="alert">
          {t(refused === 'VOICE_CLOSED' ? 'chat.voice.closed' : 'voice.failed')}
        </p>
      )}
    </div>
  );
}

/** The bubble's inside for a voice message, or nothing for any other. `thread` is the thread's messages, as the api names them. */
export function voiceBody(
  m: { id: string; kind?: ChatMessageKind; voice?: ChatVoice | null; createdAt: string; senderId: string; username?: string; displayName?: string | null },
  thread: string,
  myId: string | undefined,
  someone: string,
): React.JSX.Element | undefined {
  if (m.kind !== 'voice' || !m.voice) return undefined;
  return <VoiceMessage voice={m.voice} createdAt={m.createdAt} from={`${thread}/${m.id}/voice`} name={m.senderId === myId ? null : m.displayName?.trim() || m.username || someone} />;
}
