import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { JointSpoken, PostVoice, VoiceDraft } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { dropPicture, pictureExists } from '../composer/drafts';
import { describePostError } from '../composer/errors';
import { usePostVoice, type PostVoiceDesk } from '../composer/PostVoice';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { deviceStore } from '../keyboard/deviceStore';
import { VoicePlayer } from '../library/VoicePlayer';
import { uploadVoiceNote } from '../library/voiceUpload';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { spacing } from '../theme/tokens';
import { speakOn } from './api';

/**
 * One's own recording on a page made together, one for each person. It is taken as for any post (composer/PostVoice.tsx)
 * and goes up as soon as it is, since the friends are there to hear it. One that could not go up stays on the phone, also
 * when the page is left, until it has or is taken off.
 */

export interface MyVoice {
  mic: PostVoiceDesk;
  /** What stands in its row: the new take, or the one the board has. */
  voice: PostVoice | null;
  going: boolean;
  /** Sends one that could not go up once more; null when there is none. */
  again: (() => void) | null;
  remove: () => void;
}

export const takeKey = (me: string, board: string): string => `hevalo:joint-voice:${me}:${board}`;

/** A recording on this phone. */
type Take = VoiceDraft & { localUri: string };

function takeIn(raw: string | null): Take | null {
  try {
    const kept = raw ? (JSON.parse(raw) as Take) : null;
    return typeof kept?.localUri === 'string' ? kept : null;
  } catch {
    return null;
  }
}

export function useMyVoice({
  boardId,
  me,
  saved,
  onSpoken,
  tell,
}: {
  boardId: string;
  me: string;
  saved: PostVoice | null;
  onSpoken: (spoken: JointSpoken) => void;
  tell: (text: string) => void;
}): MyVoice {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const [take, setTake] = useState<{ draft: Take; stuck: boolean } | null>(null);
  const [leaves, setLeaves] = useState(false);
  const key = takeKey(me, boardId);
  const alive = useRef(true);

  const forget = (draft: Take): void => {
    void deviceStore.remove(key);
    void dropPicture(draft.localUri);
  };
  const send = async (draft: Take): Promise<void> => {
    setTake({ draft, stuck: false });
    void deviceStore.set(key, JSON.stringify(draft));
    const up = await uploadVoiceNote(client, { uri: draft.localUri, bars: draft.bars }, t, locale);
    const res = up.ok ? await speakOn(client, boardId, up.audioMediaId) : null;
    if (res?.ok) forget(draft);
    if (!alive.current) return;
    if (res?.ok) {
      onSpoken(res.data);
      return setTake(null);
    }
    setTake({ draft, stuck: true });
    tell(!up.ok ? up.error : res && !res.ok ? describePostError(res.error, t) : t('error.generic'));
  };
  const mic = usePostVoice(take?.draft ?? null, (draft) => void (draft?.localUri && send({ ...draft, localUri: draft.localUri })));

  // One from an earlier visit that never went up.
  const goOn = useEffectEvent(async () => {
    const draft = takeIn(await deviceStore.get(key));
    if (!draft || !alive.current || take) return;
    if (await pictureExists(draft.localUri)) await send(draft);
    else void deviceStore.remove(key);
  });
  useEffect(() => {
    alive.current = true;
    void goOn();
    return () => void (alive.current = false);
  }, []);

  const remove = async (): Promise<void> => {
    haptic('tap');
    if (take) {
      forget(take.draft);
      return setTake(null);
    }
    setLeaves(true);
    const res = await speakOn(client, boardId, null);
    if (res.ok) onSpoken(res.data);
    if (!alive.current) return;
    setLeaves(false);
    if (!res.ok) tell(describePostError(res.error, t));
  };

  return {
    mic,
    voice: take ? { url: take.draft.localUri, ms: take.draft.ms, bars: take.draft.bars } : leaves ? null : saved,
    going: take !== null && !take.stuck,
    again: take?.stuck ? () => void send(take.draft) : null,
    remove: () => void remove(),
  };
}

/** The recording over the tools, to hear, to send again or to take off. */
export function MyVoiceRow({ mine }: { mine: MyVoice }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  if (!mine.voice) return null;
  return (
    <View style={[styles.row, { flexDirection: dir.row }]} testID="joint-voice">
      <View style={styles.player}>
        <VoicePlayer voice={mine.voice} />
      </View>
      {mine.again ? (
        <PressableScale onPress={mine.again} accessibilityRole="button" accessibilityLabel={t('common.retry')} style={styles.side} testID="joint-voice-again">
          <Icon name="undo" size={22} color={colors.accentText} />
        </PressableScale>
      ) : null}
      {mine.going ? (
        <View style={styles.side} testID="joint-voice-going">
          <Loading />
        </View>
      ) : (
        <PressableScale onPress={mine.remove} accessibilityRole="button" accessibilityLabel={t('recorder.remove')} style={styles.side} testID="joint-voice-remove">
          <Icon name="close" size={20} color={colors.textSecondary} />
        </PressableScale>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingBottom: spacing.xs },
  player: { flex: 1 },
  side: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
});
