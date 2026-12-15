import { useEffect, useState } from 'react';
import { Animated, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { JOIN_CODE_LENGTH, typedJoinCode, type PlayGame } from '@kurda/shared';
import type { Translate } from '../api/errors';
import type { ApiError } from '../api/types';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { LastLetterRoom } from '../lastletter/LastLetterScreen';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { joinCodeError } from '../play/joinCode';
import { QuizRoom } from '../quiz/QuizScreen';
import { useDirection } from '../reports/direction';
import { MatchRoom } from '../rhyme/RhymeMatchScreen';
import { useErrorShake } from '../theme/animate';
import { ClayButton, GradientBackground } from '../theme/glass';
import { KEYBOARD_ROOM } from '../theme/keyboard';
import { Text, TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { WhoAmITableRoom } from '../whoami/WhoAmIScreen';
import { BattleRoom } from '../wordle/WordleBattleScreen';
import { FormError } from './parts';

/** The games a child's profile can join by code: the ones where nobody writes to anyone (api play/access.ts). */
const CHILD_GAME_NAME = {
  quiz: 'games.quiz.name',
  'last-letter': 'games.lastLetter.name',
  'who-am-i': 'games.whoAmI.name',
  'wordle-battle': 'games.battle.name',
  'rhyme-match': 'games.rhymeMatch.name',
} as const satisfies Partial<Record<PlayGame, TranslationKey>>;
type ChildGame = keyof typeof CHILD_GAME_NAME;

const isChildGame = (game: string): game is ChildGame => Object.prototype.hasOwnProperty.call(CHILD_GAME_NAME, game);

/** A child's room offers no rematch or next round, so nothing inside it opens another game. */
const stay = (): void => undefined;

/**
 * Play with a code, on a child's profile: the code from a grown-up's screen, then that game in child mode, read and
 * played on the child's own routes (api family/child-gate.ts). The server admits a child only to a game with no
 * writing in it that their family hosts, or, once a parent allows it, to anyone's open one; any other code finds
 * nothing. The rooms show no names list, invites, reports or rematch: only the game, Leave and the places.
 */
export function ChildCodeGamesScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const [table, setTable] = useState<{ game: ChildGame; id: string } | null>(null);
  const another = (): void => setTable(null);
  return (
    <GradientBackground>
      <ScreenHeader title={t(table ? CHILD_GAME_NAME[table.game] : 'child.codeGames.title')} onBack={onExit} />
      {/* Last letter and rhyme match type under the board: iOS insets the scroller for the keyboard, Android gives up its height. */}
      <KeyboardAvoidingView style={styles.flex} behavior={KEYBOARD_ROOM} enabled={Platform.OS === 'android'}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        >
          {table ? <ChildTable key={table.id} game={table.game} id={table.id} onAnother={another} onExit={onExit} /> : <JoinWithCode onJoined={setTable} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </GradientBackground>
  );
}

function ChildTable({ game, id, onAnother, onExit }: { game: ChildGame; id: string; onAnother: () => void; onExit: () => void }): React.JSX.Element {
  switch (game) {
    case 'quiz':
      return <QuizRoom id={id} onNew={onAnother} onOpen={stay} child />;
    case 'last-letter':
      return <LastLetterRoom id={id} onNew={onAnother} onOpen={stay} child />;
    case 'who-am-i':
      return <WhoAmITableRoom id={id} onNew={onAnother} onOpen={stay} child />;
    case 'wordle-battle':
      return <BattleRoom id={id} onLeave={onAnother} onOpen={stay} onExit={onExit} child />;
    case 'rhyme-match':
      return <MatchRoom id={id} onLeave={onAnother} onOpen={stay} onExit={onExit} child />;
  }
}

/** A refusal in words for a child: a code that finds nothing points to whoever gave it, never to strangers' games. */
function joinError(error: ApiError, t: Translate, notFound: string): string {
  return error.code === 'GAME_NOT_FOUND' || error.status === 404 ? notFound : joinCodeError(error, t);
}

function JoinWithCode({ onJoined }: { onJoined: (table: { game: ChildGame; id: string }) => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Whether a parent lets this profile into anyone's open game; until the answer comes, the family's games are the ones meant.
  const [open, setOpen] = useState(false);
  const ready = code.length === JOIN_CODE_LENGTH;
  const shake = useErrorShake();

  useEffect(() => {
    let live = true;
    void client.get<{ allowed: boolean }>('/me/code-games').then((res) => {
      if (live && res.ok) setOpen(res.data.allowed === true);
    });
    return () => {
      live = false;
    };
  }, [client]);

  const notFound = t(open ? 'child.codeGames.notFoundOpen' : 'child.codeGames.notFoundFamily');
  const join = async (): Promise<void> => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    const res = await client.post<{ game: string; lobbyId: string }>('/me/code-games/join', { code });
    setBusy(false);
    if (res.ok && res.data && isChildGame(res.data.game)) {
      haptic('tap');
      onJoined({ game: res.data.game, id: res.data.lobbyId });
      return;
    }
    shake.run();
    setError(res.ok ? notFound : joinError(res.error, t, notFound));
  };

  return (
    <View style={styles.join}>
      <Text style={[styles.body, dir.text, { color: colors.textPrimary }]}>{t(open ? 'child.codeGames.introOpen' : 'child.codeGames.introFamily')}</Text>
      <Animated.View style={{ transform: [{ translateX: shake.translateX }] }}>
        <TextInput
          value={code}
          onChangeText={(text) => {
            setCode(typedJoinCode(text));
            setError(null);
          }}
          onSubmitEditing={() => void join()}
          autoCapitalize="characters"
          autoCorrect={false}
          autoComplete="off"
          maxLength={JOIN_CODE_LENGTH * 2}
          accessibilityLabel={t('child.codeGames.code')}
          testID="child-code-games-code"
          style={[styles.field, { color: colors.textPrimary, backgroundColor: colors.glassFill, borderColor: error ? colors.danger : 'transparent' }]}
        />
      </Animated.View>
      {error ? <FormError text={error} testID="child-code-games-error" /> : null}
      <ClayButton
        label={t('child.codeGames.join')}
        tone="primary"
        size="large"
        busy={busy}
        disabled={!ready}
        whyDisabled={t('press.why.codeFirst')}
        onPress={() => void join()}
        testID="child-code-games-join"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  join: { gap: spacing.md },
  body: { fontSize: typography.sizes.text, lineHeight: 24 },
  field: {
    minHeight: MIN_TOUCH_TARGET + 20,
    borderRadius: radii.lg,
    borderWidth: 2,
    paddingHorizontal: spacing.md,
    fontSize: typography.sizes.title,
    fontWeight: typography.weights.semibold,
    letterSpacing: 8,
    textAlign: 'center',
  },
});
