import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Alert } from '../../theme/Alert';
import { Text } from '../../theme/Text';
import { Pressable } from '../../theme/Pressable';
import {
  MAX_PLAYERS,
  MIN_PLAYERS_TO_START,
  type StoryGamePlayer,
  type StoryGameView,
  type StoryListItem,
} from '@kurda/shared';
import { useAuth } from '../../auth/AuthContext';
import { haptic } from '../../feedback/haptics';
import { describeError } from '../../api/errors';
import type { ApiError, ApiResult } from '../../api/types';
import { GamePage } from '../../games/GamePage';
import { ClayButton } from '../../theme/glass';
import { Icon } from '../../theme/Icon';
import { TileButton } from '../../theme/Tile';
import { useTheme } from '../../theme/ThemeProvider';
import { display } from '../../theme/fonts';
import { radii, spacing, typography } from '../../theme/tokens';
import { sideBySide } from '../../i18n/format';
import { useI18n } from '../../i18n/I18nContext';
import { LobbyPeople } from '../../play/lobby';
import { LobbyShare } from '../../play/CodeTicket';
import { useDirection } from '../../reports/direction';
import { leaveGame, listStories, removePlayer, startGame, updateSettings } from '../api';
import { ACCESS_KEY, LENGTH_KEY, TEXT_DURING_KEY, timerLabel } from '../labels';
import { StoryCover } from '../covers';
import { StoryPresetFields, useCanHostOpen } from '../SetupSheet';
import { initialSetup, type SetupState } from '../setup';
import { storyTextProps, storyTextStyle } from '../storyText';
import { Note, Sheet } from '../ui';
import { ExtraTimeSwitch } from './ExtraTimeSwitch';
import { heldDim } from '../../theme/MotionParts';
import { SheetSlot } from '../../theme/SheetSlot';

/** A player's name as this viewer may see it: their own, a friend's, or "Player 3". */
export function playerName(p: Pick<StoryGamePlayer, 'name' | 'seat' | 'isMe'>, t: (k: 'stories.player' | 'games.you', v?: Record<string, string | number>) => string): string {
  if (p.isMe) return p.name ? `${p.name} (${t('games.you')})` : t('games.you');
  return p.name ?? t('stories.player', { seat: p.seat });
}

/**
 * A duo or group game's lobby (contract §A1 "Lobby"): the join code ticket (play/CodeTicket) with friends to invite,
 * each invite's state, players by seat, and the settings. The host can change settings, remove a player, and start
 * once enough are in; everyone else waits or leaves.
 */
export function Lobby({
  view,
  apply,
  onLeft,
}: {
  view: StoryGameView;
  apply: (res: ApiResult<StoryGameView>) => ApiError | null;
  onLeft: () => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const ui = useDirection();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const s = view.settings;
  const active = view.players.filter((p) => !p.gone && !p.away).length;
  const needed = MIN_PLAYERS_TO_START[view.mode];
  const canStart = view.isHost && active >= needed;

  const run = async (key: string, work: () => Promise<ApiResult<StoryGameView>>): Promise<void> => {
    setBusy(key);
    setError(null);
    const err = apply(await work());
    setBusy(null);
    if (err) setError(err.code === 'NOT_ENOUGH_PLAYERS' ? t('stories.lobby.needMore') : describeError(err, t));
  };

  const leave = (): void => {
    Alert.alert(
      view.isHost ? t('stories.lobby.cancelTitle') : t('stories.lobby.leaveTitle'),
      view.isHost ? t('stories.lobby.cancelBody') : t('stories.lobby.leaveBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: view.isHost ? t('stories.lobby.cancelGame') : t('stories.lobby.leave'),
          style: 'destructive',
          onPress: () =>
            void leaveGame(client, view.id).then((res) => {
              if (res.ok) onLeft();
              else setError(describeError(res.error, t));
            }),
        },
      ],
    );
  };

  return (
    <GamePage
      foot={
        <>
          {error ? <Note tone="danger" icon="alert">{error}</Note> : null}
          {canStart ? (
            <TileButton
              label={t('stories.lobby.start')}
              busy={busy === 'start'}
              onPress={() => {
                haptic('tap');
                void run('start', () => startGame(client, view.id));
              }}
            />
          ) : (
            <Text style={[styles.waiting, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
              {t(view.isHost ? 'stories.lobby.needMore' : 'stories.lobby.waitingHost')}
            </Text>
          )}
          <ClayButton label={t(view.isHost ? 'stories.lobby.cancelGame' : 'stories.lobby.leave')} tone="neutral" size="large" onPress={leave} />
        </>
      }
    >
      <View style={[styles.head, { flexDirection: ui.row }]}>
        <StoryCover slug={s.storySlug} cover={s.storyCover} style={styles.cover} card />
        <View style={styles.headWords}>
          <Text {...storyTextProps(s.dialect)} style={[styles.title, { color: colors.textPrimary }, storyTextStyle(s.dialect)]} accessibilityRole="header">
            {s.storyTitle}
          </Text>
          <Text style={[styles.settings, ui.text, { color: colors.textSecondary }]}>
            {sideBySide(
              [
                t(LENGTH_KEY[s.length]),
                t('stories.questionsCount', { count: s.questionCount }),
                timerLabel(s.timerSeconds, t),
                t(TEXT_DURING_KEY[s.textDuring]),
                t(ACCESS_KEY[s.access]),
              ],
              locale,
            )}
          </Text>
        </View>
        {view.isHost ? (
          <Pressable
            onPress={() => setEditing(true)}
            accessibilityRole="button"
            accessibilityLabel={t('stories.lobby.changeSettings')}
            style={({ pressed }) => [styles.settingsButton, { backgroundColor: colors.controlTrack }, pressed && heldDim]}
          >
            <Icon name="gear" size={22} color={colors.textPrimary} />
          </Pressable>
        ) : null}
      </View>
      {s.textDuring === 'hidden' ? <Note icon="eye-off">{t('stories.fromMemoryWarning')}</Note> : null}

      <LobbyPeople game="stories" lobbyId={view.id} players={view.players} isHost={view.isHost} onRemove={(seat) => void run(`remove-${seat}`, () => removePlayer(client, view.id, seat))} />

      {/* Only the host may invite friends (the server refuses anyone else); everyone may share the code. */}
      <LobbyShare
        game="stories"
        lobbyId={view.id}
        code={view.code}
        canInvite={view.isHost && active < MAX_PLAYERS[view.mode]}
        mode={view.mode === 'duo' ? 'duo' : 'group'}
        note={s.access === 'open' ? t('stories.lobby.codeOpen') : t('stories.lobby.codeFriends')}
        storyTitle={s.storyTitle}
      />

      <ExtraTimeSwitch view={view} apply={apply} />
      <SheetSlot>{editing ? <SettingsSheet view={view} apply={apply} onClose={() => setEditing(false)} /> : null}</SheetSlot>
    </GamePage>
  );
}

/** The host's settings sheet in the lobby, with the same presets as setup. */
function SettingsSheet({
  view,
  apply,
  onClose,
}: {
  view: StoryGameView;
  apply: (res: ApiResult<StoryGameView>) => ApiError | null;
  onClose: () => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const canHostOpen = useCanHostOpen();
  const s = view.settings;
  const [stories, setStories] = useState<StoryListItem[]>([]);
  const [state, setState] = useState<SetupState>(() => ({
    ...initialSetup({ mode: view.mode, dialect: s.dialect, story: { id: s.storyId, length: s.length } }),
    questionCount: s.questionCount,
    timerSeconds: s.timerSeconds,
    timerChosen: true,
    textDuring: s.textDuring,
    access: s.access,
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void listStories(client, { dialect: s.dialect }).then((res) => {
      if (live && res.ok) setStories(res.data.stories);
    });
    return () => {
      live = false;
    };
  }, [client, s.dialect]);

  const save = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const err = apply(
      await updateSettings(client, view.id, {
        ...(state.storyId && state.storyId !== s.storyId ? { storyId: state.storyId } : {}),
        questionCount: state.questionCount,
        timerSeconds: state.timerSeconds,
        textDuring: state.textDuring,
        access: state.access,
      }),
    );
    setBusy(false);
    if (err) setError(err.code === 'ACCESS_LOCKED' ? t('stories.lobby.accessLocked') : describeError(err, t));
    else onClose();
  };

  return (
    <Sheet
      title={t('stories.lobby.changeSettings')}
      onClose={onClose}
      footer={
        <>
          {error ? <Note tone="danger" icon="alert">{error}</Note> : null}
          <ClayButton label={t('stories.lobby.save')} tone="primary" size="large" busy={busy} onPress={() => void save()} />
        </>
      }
    >
      <StoryPresetFields
        state={state}
        onChange={(next) => setState(next.storyId === null ? { ...next, storyId: s.storyId, length: s.length } : next)}
        stories={stories.filter((x) => x.length === s.length || x.id === state.storyId)}
        canHostOpen={canHostOpen}
        noSurprise
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  cover: { width: 72, height: 96 },
  settingsButton: { width: 48, height: 48, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  title: { ...display(typography.sizes.title) },
  settings: { fontSize: typography.sizes.text, lineHeight: 21 },
  headWords: { flex: 1, gap: 2 },
  waiting: { fontSize: typography.sizes.text, textAlign: 'center' },
});
