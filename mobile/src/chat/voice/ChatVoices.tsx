import { createContext, useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AudioPlayer, AudioStatus } from 'expo-audio';
import { CHAT_VOICE_GONE, chatVoiceExpired, type ChatVoice } from '@kurda/shared';
import { useScreenAwake } from '../../a11y/useMotionAlive';
import { isMaintenance, notReached } from '../../api/errors';
import { useAuth } from '../../auth/AuthContext';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { useAwakeWhile } from '../../recording/awake';
import { useListening } from '../../recording/audioSession';
import { useLatePlayer, useStatusOf } from '../../recording/latePlayer';
import { leaveTurn, takeTurn } from '../../recording/oneVoice';
import { showNotice } from '../../theme/notice';
import { useBox, type Box } from '../../theme/useBox';
import { useSteady } from '../../theme/useSteady';
import { voiceToHear } from './files';
import { useHeard } from './heard';

/**
 * The voices of one open chat. One player serves the whole thread, so a voice plays on while its message is scrolled away, and
 * the next one nobody listened to yet begins by itself when it ends. It is made as the first voice is played, and stops
 * when the chat is left. Only the message being heard follows its clock; the others are drawn once.
 */

/** A voice message as the thread has it; one still on its way is played from its file here. */
export interface VoiceMessage {
  id: string;
  senderId: string;
  createdAt: string;
  voice?: (ChatVoice & { uri?: string }) | null;
  deleted?: boolean;
}

/** How often the player says where it is, and so how smoothly the bars fill. */
export const TICK_MS = 100;
/** The speeds a voice can be heard at, in the order a tap goes through them; the last one is for learners. */
const RATES = [1, 1.5, 2, 0.75] as const;
/** The speed chosen last, for every chat until the app is closed. */
let chosen: number = RATES[0];

export interface VoiceDesk {
  /** Once it has the voice of the message being heard, which may have to be fetched first. */
  player: AudioPlayer | null;
  /** The second that voice is at, as last told. */
  place: Box<number>;
  /** The message being heard, or paused where it is. */
  now: { id: string; on: boolean } | null;
  rate: number;
  toggle: (message: VoiceMessage) => void;
  /** Goes to a part of it, from 0 to 1, and plays on from there. */
  seek: (message: VoiceMessage, part: number) => void;
  faster: () => void;
  isGone: (message: VoiceMessage) => boolean;
  isNew: (message: VoiceMessage) => boolean;
  /** Opens an answer that asks for this voice again; undefined where the reader cannot write. */
  onAsk?: (message: VoiceMessage) => void;
}

const VoiceDeskContext = createContext<VoiceDesk | null>(null);
export const useVoiceDesk = (): VoiceDesk | null => useContext(VoiceDeskContext);

export function ChatVoices({
  thread,
  pathOf,
  onAsk,
  children,
}: {
  /** Everything in the chat, oldest first. */
  thread: readonly VoiceMessage[];
  /** Where the link to a message's voice is asked for. */
  pathOf: (id: string) => string;
  onAsk?: (message: VoiceMessage) => void;
  children: ReactNode;
}): React.JSX.Element {
  const { client, user } = useAuth();
  const { t } = useI18n();
  const awake = useScreenAwake();
  const { player, ready, pause } = useLatePlayer(TICK_MS);
  // The message whose voice the player has.
  const [has, setHas] = useState<string | null>(null);
  const place = useBox(0);
  const [now, setNow] = useState<VoiceDesk['now']>(null);
  const [rate, setRate] = useState(chosen);
  const [missing, setMissing] = useState<ReadonlySet<string>>(() => new Set());
  const { isNew: unheard, mark } = useHeard();
  const on = now?.on === true;
  useListening(on);
  useAwakeWhile(on);
  // Which press is the newest: one that comes back late from the network does not play over it.
  const turn = useRef(0);

  const stop = useCallback(() => {
    turn.current += 1;
    setNow((was) => (was?.on ? { ...was, on: false } : was));
    pause();
  }, [pause]);

  const isGone = useCallback((m: VoiceMessage): boolean => !m.voice?.uri && (m.voice?.gone === true || missing.has(m.id) || chatVoiceExpired(m.createdAt)), [missing]);

  const play = useSteady(async (m: VoiceMessage, part?: number) => {
    const resumed = has === m.id && player?.isLoaded === true;
    takeTurn(stop);
    const mine = ++turn.current;
    setNow({ id: m.id, on: true });
    if (!resumed) {
      const got = m.voice?.uri ? ({ ok: true, data: m.voice.uri } as const) : await voiceToHear(client, pathOf(m.id), m.id);
      if (turn.current !== mine) return;
      if (!got.ok) {
        setNow(null);
        if (got.error.code === CHAT_VOICE_GONE || got.error.status === 404) setMissing((all) => new Set([...all, m.id]));
        else if (got.error.code === 'VOICE_CLOSED') showNotice(t('chat.voice.closed'));
        else if (!isMaintenance(got.error)) showNotice(t(notReached(got.error) ? 'games.hear.cantPlay' : 'error.generic'));
        return;
      }
      place.set(0);
      ready().replace({ uri: got.data });
      setHas(m.id);
    }
    const voice = ready();
    const seconds = (m.voice?.ms ?? 0) / 1000;
    if (part !== undefined) void voice.seekTo(part * seconds);
    else if (resumed && voice.currentTime >= seconds - 0.05) void voice.seekTo(0);
    voice.shouldCorrectPitch = true;
    voice.setPlaybackRate(chosen);
    voice.play();
    mark(m.id);
  });

  const toggle = useSteady((m: VoiceMessage) => {
    haptic('tap');
    if (now?.id === m.id && now.on) stop();
    else play(m);
  });
  const seek = useSteady((m: VoiceMessage, part: number) => play(m, Math.min(1, Math.max(0, part))));
  const faster = useCallback(() => {
    haptic('select');
    chosen = RATES[(RATES.indexOf(chosen as (typeof RATES)[number]) + 1) % RATES.length]!;
    setRate(chosen);
    player?.setPlaybackRate(chosen);
  }, [player]);

  /** It ended: the next of theirs that was not heard yet goes on, as a conversation would. */
  const ended = useSteady(() => {
    const at = thread.findIndex((m) => m.id === now?.id);
    const next = at < 0 || thread[at]!.senderId === user?.id ? undefined : thread.slice(at + 1).find((m) => m.voice && !m.deleted && m.senderId !== user?.id);
    if (next && !isGone(next) && unheard(next.id, next.createdAt)) return play(next);
    stop();
    void player?.seekTo(0);
  });
  const over = useBox(false);
  const follow = useSteady(({ currentTime, didJustFinish }: AudioStatus) => {
    place.set(currentTime);
    const ends = didJustFinish && !over.get();
    over.set(didJustFinish);
    if (ends) ended();
  });
  useStatusOf(player, follow);

  const leave = useEffectEvent(() => stop());
  useEffect(() => {
    if (!awake) leave();
  }, [awake]);
  useEffect(
    () => () => {
      // One still on its way comes too late: the player goes with the chat.
      turn.current += 1;
      leaveTurn(stop);
    },
    [stop],
  );
  // Taken back while it is heard: it falls silent.
  const heardStays = now === null || thread.some((m) => m.id === now.id && m.voice && !m.deleted);
  const silence = useEffectEvent(() => {
    stop();
    setNow(null);
  });
  useEffect(() => {
    if (!heardStays) silence();
  }, [heardStays]);

  const isNew = useCallback((m: VoiceMessage): boolean => m.senderId !== user?.id && unheard(m.id, m.createdAt), [unheard, user?.id]);
  const heard = now && has === now.id ? player : null;
  const desk = useMemo<VoiceDesk>(
    () => ({ player: heard, place, now, rate, toggle, seek, faster, isGone, isNew, onAsk }),
    [heard, place, now, rate, toggle, seek, faster, isGone, isNew, onAsk],
  );
  return <VoiceDeskContext.Provider value={desk}>{children}</VoiceDeskContext.Provider>;
}

/** The second the voice of a message is at; null for one that is not being heard, which then never hears the player's clock. */
export function useHeardAt(desk: VoiceDesk | null, id: string): number | null {
  const here = desk?.now?.id === id;
  const player = here ? desk.player : null;
  const place = desk?.place;
  const [at, setAt] = useState(0);
  const follow = useCallback((status: AudioStatus) => setAt(status.currentTime), []);
  useStatusOf(player, follow);
  // One scrolled back to while it is paused says nothing by itself.
  useEffect(() => setAt(player && place ? place.get() : 0), [player, place]);
  return here ? at : null;
}
