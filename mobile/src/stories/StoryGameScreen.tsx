import { useEffect, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { gameEnd, glossFor, storyCoverFor, type StoryGameView, type StoryGlossEntry } from '@kurda/shared';
import { leftResults, reportGameFinished } from '../feedback/gameFinished';
import type { RootNavigation } from '../navigation/rootStack';
import { useRoundUnderWay } from '../play/roundUnderWay';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useHardwareBack } from '../navigation/hardwareBack';
import { askLeaveGame } from '../play/backOut';
import { GradientBackground } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { display } from '../theme/fonts';
import { spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { useGameStory } from './game/useGameStory';
import { Lobby } from './game/Lobby';
import { Question } from './game/Question';
import { Reading } from './game/Reading';
import { Results } from './game/Results';
import { Reveal } from './game/Reveal';
import { ENGLISH_TEXT_PROPS, ENGLISH_TEXT_STYLE, storyTextProps, storyTextStyle } from './storyText';
import { Sheet, useAnnouncer } from './ui';
import { GameGround } from '../games/GameGround';
import { GamePage } from '../games/GamePage';
import { EmptyNote } from '../theme/EmptyState';
import { TileButton } from '../theme/Tile';
import { useStoryGame } from './useStoryGame';
import { Loading } from '../theme/Loading';

/**
 * A story game in any mode (contract §A1): lobby, reading, questions and reveals, and results, following the game's
 * status via the long-poll in `useStoryGame`. Opening a game you are not in joins it if allowed. One live region
 * serves the whole game (iOS is told directly), so announcements are said once without moving the reader's place.
 * iOS swiping is disabled (App.tsx); the header's back and Android's ask "Leave this game?" while the story is being played.
 */
export function StoryGameScreen({ id, onExit }: { id: string; onExit: () => void }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const game = useStoryGame(id);
  const view = game.view;
  const story = useGameStory(id, !!view && view.status !== 'lobby');
  // Invites wait while the story is being read and answered, since the banner would cover the timer.
  const playing = !!view && !game.gone && (view.status === 'reading' || view.status === 'question' || view.status === 'reveal');
  useRoundUnderWay(playing);
  useHardwareBack(playing ? () => askLeaveGame(t, onExit) : null);
  useStoryFinish(id, game.gone ? null : view);
  const { announce, region } = useAnnouncer();
  const [gloss, setGloss] = useState<StoryGlossEntry | null>(null);

  // Back to the library it was started from, or one in its place, never a second library over the game.
  const toStories = (): void => navigation.popTo('Stories');

  let body: React.ReactNode;
  if (game.gone) {
    body = (
      <GamePage centred foot={<TileButton label={t('stories.results.back')} onPress={toStories} />}>
        <EmptyNote scene="hen">
          {game.gone === 'started' ? t('stories.join.started') : game.gone === 'full' ? t('stories.join.full') : t('stories.game.unavailable')}
        </EmptyNote>
      </GamePage>
    );
  } else if (game.asking) {
    body = <JoinFirst join={game.join} />;
  } else if (!view) {
    body = <Loading style={styles.loading} />;
  } else if (view.status === 'cancelled') {
    body = (
      <GamePage centred foot={<TileButton label={t('stories.results.back')} onPress={toStories} />}>
        <EmptyNote scene="hen">{t('stories.game.cancelled')}</EmptyNote>
      </GamePage>
    );
  } else if (view.status === 'lobby') {
    body = <Lobby view={view} apply={game.apply} onLeft={onExit} />;
  } else if (view.status === 'reading') {
    body = <Reading view={view} story={story} apply={game.apply} serverNow={game.serverNow} onGloss={setGloss} />;
  } else if (view.status === 'question') {
    body = (
      <Question
        view={view}
        story={story}
        apply={game.apply}
        refresh={game.refresh}
        serverNow={game.serverNow}
        announce={announce}
        onGloss={setGloss}
      />
    );
  } else if (view.status === 'reveal') {
    body = <Reveal view={view} story={story} apply={game.apply} announce={announce} />;
  } else {
    body = (
      <Results
        view={view}
        story={story}
        onOpenGame={(next) => navigation.replace('StoryGame', { id: next })}
        // Back to the reader this game was opened from if it is still underneath, else a new reader for the story.
        onRead={(slug) => navigation.popTo('StoryReader', { slug })}
        onBack={toStories}
        onExit={onExit}
      />
    );
  }

  // The last page has its own picture up to the screen's top, and its own way out over it.
  if (view?.status === 'finished' && !game.gone) {
    return (
      <>
        {body}
        {region}
      </>
    );
  }

  const page = (
    <>
      {/* The story's title is in the body in its own script; the bar only says where you are, as the reader's does. */}
      <ScreenHeader title={t('stories.title')} onBack={playing ? () => askLeaveGame(t, onExit) : onExit} />
      {game.trouble ? <Trouble /> : null}
      {body}
      {region}
      {gloss && view ? <GlossMeaning entry={gloss} dialect={view.settings.dialect} onClose={() => setGloss(null)} /> : null}
    </>
  );
  // A game is played in the colour of its story's cover, as every game is in its own.
  return view ? (
    <GameGround colour={storyCoverFor({ slug: view.settings.storySlug, cover: view.settings.storyCover }).page}>{page}</GameGround>
  ) : (
    <GradientBackground>{page}</GradientBackground>
  );
}

/** Said while the server is out of reach; a piece of its own, so it is written in the page's ink. */
function Trouble(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return (
    <Text style={[styles.trouble, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
      {t('stories.game.reconnecting')}
    </Text>
  );
}

/**
 * Tells the rating box (feedback/gameFinished) about a game that ended while played on this screen, not one opened
 * already finished, and as given up when this player left. A win is first place in a group; a duo has no winner.
 * Leaving the results closes a box that came with them.
 */
function useStoryFinish(id: string, view: StoryGameView | null): void {
  const seen = useRef({ id, playing: false, reported: false });
  if (seen.current.id !== id) seen.current = { id, playing: false, reported: false };
  useEffect(() => {
    if (!view) return;
    const s = seen.current;
    if (view.status !== 'finished') {
      if (view.status !== 'cancelled') s.playing = true;
      return;
    }
    if (!s.playing || s.reported) return;
    s.reported = true;
    const mine = view.results?.me;
    const places = (view.results?.standings ?? []).map((s) => s.place);
    const won = view.mode === 'group' && places.length > 2 && gameEnd(mine?.place, places, (mine?.score ?? 0) > 0) === 'won';
    reportGameFinished({ moment: won ? 'won' : 'other', gaveUp: view.players.find((p) => p.isMe)?.gone ?? false });
  }, [view]);
  const onResults = view?.status === 'finished';
  useEffect(() => (onResults ? () => leftResults() : undefined), [onResults]);
}

function GlossMeaning({ entry, dialect, onClose }: { entry: StoryGlossEntry; dialect: 'kurmanci' | 'sorani'; onClose: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const meaning = glossFor(entry, locale);
  const english = meaning.lang === 'en' && locale !== 'en';
  return (
    <Sheet title={t('stories.reader.meaning')} onClose={onClose}>
      <View style={styles.gloss}>
        <Text {...storyTextProps(dialect)} style={[styles.glossTerm, { color: colors.textPrimary }, storyTextStyle(dialect)]}>
          {entry.term}
        </Text>
        <Text {...(english ? ENGLISH_TEXT_PROPS : {})} style={[styles.glossMeaning, { color: colors.textPrimary }, english ? ENGLISH_TEXT_STYLE : null]}>
          {meaning.text}
        </Text>
      </View>
    </Sheet>
  );
}

/** A game somebody was only sent the address of: they see what it is and take a seat themselves. */
function JoinFirst({ join }: { join: () => Promise<void> }): React.JSX.Element {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return (
    <GamePage
      centred
      foot={
        <TileButton
          label={t('play.room.join')}
          accessibilityLabel={busy ? t('games.joining') : undefined}
          busy={busy}
          testID="story-game-join"
          onPress={() => {
            setBusy(true);
            void join();
          }}
        />
      }
    >
      <EmptyNote scene="stork">{t('stories.library.together')}</EmptyNote>
    </GamePage>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xxl },
  trouble: { fontSize: typography.sizes.text, textAlign: 'center', paddingBottom: spacing.xs },
  gloss: { gap: spacing.sm },
  glossTerm: { ...display(typography.sizes.title) },
  glossMeaning: { fontSize: typography.sizes.text, lineHeight: 28 },
});
