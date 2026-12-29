import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { VOICE_MAX_SECONDS } from '@kurda/shared';
import { useScreenAwake } from '../../a11y/useMotionAlive';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { CHAT_SPEECH } from '../../recording/speech';
import { discardRecording, useMicRecorder } from '../../recording/useMicRecorder';
import { showNotice } from '../../theme/notice';
import { useSteady } from '../../theme/useSteady';
import type { VoiceTake } from './send';

/**
 * Recording a voice message, with a finger or without. A tap on the microphone records on its own, to be sent, thrown away or
 * listened to first; holding it records for as long as it is held, and letting go sends. A take that ends by itself, at two
 * minutes or because the app was left, waits to be listened to: it is never sent without being asked.
 */

/** Shorter than this is a slip of the finger. */
const LEAST_MS = 1000;
/** The clock turns red for the last of the time there is. */
export const SOON_MS = (VOICE_MAX_SECONDS - 10) * 1000;

export interface VoiceTakeDesk {
  /** What stands in the message field's place: nothing, the take under way, or the one waiting to be sent. */
  phase: 'none' | 'recording' | 'ready';
  /** The microphone is being asked for or readied, or a take is being finished. */
  busy: boolean;
  /** Recording for as long as the finger is down. */
  held: boolean;
  /** The finger holding it has gone far enough aside that letting go throws it away. */
  away: boolean;
  durationMs: number;
  levels: readonly number[];
  take: VoiceTake | null;
  tap: () => void;
  hold: () => void;
  aside: (away: boolean) => void;
  release: () => void;
  /** Ends the take under way so it can be listened to first. */
  finish: () => void;
  /** Sends the one that waits, or ends the one under way and sends it. */
  send: () => void;
  /** Throws away what there is. */
  drop: () => void;
  /** One that was not taken after all waits again. */
  putBack: (take: VoiceTake) => void;
}

export function useVoiceTake(onSend: (take: VoiceTake) => void): VoiceTakeDesk {
  const { t } = useI18n();
  const awake = useScreenAwake();
  const [take, setTake] = useState<VoiceTake | null>(null);
  const [held, setHeld] = useState(false);
  const [away, setAway] = useState(false);
  // What becomes of the take under way once it has ended.
  const then = useRef<'send' | 'wait' | 'drop'>('wait');
  const finger = useRef(false);

  const mic = useMicRecorder({
    maxMs: VOICE_MAX_SECONDS * 1000,
    speech: CHAT_SPEECH,
    onStop: (made) => {
      const what = then.current;
      const wasHeld = held;
      then.current = 'wait';
      finger.current = false;
      setHeld(false);
      setAway(false);
      if (what === 'drop') return void discardRecording(made?.uri);
      if (!made) return Alert.alert(t('recorder.failed'), t('recorder.couldNotSave'));
      const silent = /^0+$/.test(made.bars);
      if (made.durationMs < LEAST_MS || silent) {
        void discardRecording(made.uri);
        return showNotice(t(silent ? 'recorder.silent' : wasHeld ? 'chat.voice.hint' : 'composer.voice.short'));
      }
      const voice = { uri: made.uri, ms: Math.min(made.durationMs, VOICE_MAX_SECONDS * 1000), bars: made.bars };
      if (what === 'send') onSend(voice);
      else setTake(voice);
    },
  });
  const { start, stop } = mic;

  const begin = useSteady(async (byFinger: boolean) => {
    if (mic.busy || mic.recording || take) return;
    then.current = 'wait';
    finger.current = byFinger;
    setHeld(byFinger);
    haptic('strike');
    const outcome = await start();
    if (outcome === 'recording') {
      // Let go before it was ready, as when the phone first asks for the microphone.
      if (byFinger && !finger.current) {
        then.current = 'drop';
        void stop();
        showNotice(t('chat.voice.hint'));
      }
      return;
    }
    finger.current = false;
    setHeld(false);
    if (outcome === 'denied') {
      Alert.alert(t('recorder.micNeeded'), t('composer.voice.micOff'), [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('notifications.device.openSettings'), onPress: () => void Linking.openSettings() },
      ]);
    } else {
      Alert.alert(t('recorder.failed'), t('recorder.couldNotStart'));
    }
  });
  const end = useSteady((what: 'send' | 'wait' | 'drop') => {
    then.current = what;
    void stop();
  });
  const tap = useCallback(() => begin(false), [begin]);
  const hold = useCallback(() => begin(true), [begin]);
  const aside = useSteady((out: boolean) => {
    if (!held || out === away) return;
    haptic('tap');
    setAway(out);
  });
  const release = useSteady(() => {
    if (!finger.current) return;
    finger.current = false;
    if (mic.recording) end(away ? 'drop' : 'send');
  });
  const finish = useCallback(() => {
    haptic('tap');
    end('wait');
  }, [end]);
  const send = useSteady(() => {
    if (!take) return end('send');
    setTake(null);
    onSend(take);
  });
  const drop = useSteady(() => {
    haptic('tap');
    if (!take) return end('drop');
    setTake(null);
    void discardRecording(take.uri);
  });
  // Under one being recorded meanwhile, whose turn comes first.
  const putBack = useCallback((voice: VoiceTake) => setTake((now) => now ?? voice), []);

  // Another page over the chat: what was said so far waits for its return.
  const left = useEffectEvent(() => {
    if (mic.recording) end('wait');
  });
  useEffect(() => {
    if (!awake) left();
  }, [awake]);
  const gone = useEffectEvent(() => void discardRecording(take?.uri));
  useEffect(() => () => gone(), []);

  const { recording, busy, durationMs, levels } = mic;
  const phase = recording ? 'recording' : take ? 'ready' : 'none';
  return useMemo(
    () => ({ phase, busy, held, away, durationMs, levels, take, tap, hold, aside, release, finish, send, drop, putBack }),
    [phase, busy, held, away, durationMs, levels, take, tap, hold, aside, release, finish, send, drop, putBack],
  );
}
