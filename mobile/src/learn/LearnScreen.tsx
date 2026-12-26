import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useScrollToTop } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { type ScrollView } from '../theme/Scroll';
import { GradientBackground, Segmented } from '../theme/glass';
import { SwipePager } from '../theme/SwipePager';
import { layout, spacing } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { TabHeader } from '../navigation/TopBar';
import { LEARN_VIEWS, type LearnView } from '../navigation/tabs';
import type { DailyGoalStatus } from '@kurda/shared';
import type { Streak } from '../streak/format';
import { StoriesView } from '../stories/StoriesView';
import { LessonsView } from './LessonsView';
import { GamesView } from './GamesView';
import { useLearnView } from './useLearnView';
import { LearnBar } from './LearnBar';
import { onDailyClaimed } from '../rewards/daily';
import { onRoadSealed } from '../road/sealMoment';

/** The three groups, in the order the switch shows them: Lessons · Stories · Games. */
export const VIEWS: readonly LearnView[] = LEARN_VIEWS;

const VIEW_LABEL: Record<LearnView, TranslationKey> = {
  lessons: 'learn.view.lessons',
  stories: 'learn.view.stories',
  games: 'learn.view.games',
};

/**
 * The Learn tab: lessons, stories and games behind one switch, so all three are one tap away and read as practice
 * together. Stories sit in the middle: reading first, a quiz after. The three lie side by side under the switch
 * (theme/SwipePager), so a swipe or a tap turns between them, and each keeps its place.
 *
 * `view` is what a link asked for (`hevalo://play` asks for Games); `onViewShown` clears it so the same link
 * works again. `code` is an invite link's join code, which Games opens Join with a code with; `onCodeShown` clears it.
 * `editRoad` opens the road's sheet over the lessons once; `onEditRoadShown` clears it.
 */
export function LearnScreen({
  view: requested,
  onViewShown,
  code,
  onCodeShown,
  editRoad = false,
  onEditRoadShown,
}: {
  view?: LearnView;
  onViewShown?: () => void;
  code?: string;
  onCodeShown?: () => void;
  editRoad?: boolean;
  onEditRoadShown?: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const [view, setView] = useLearnView(requested, onViewShown);

  /* Tapping Learn while on Learn scrolls the visible view back to the top; the others stay where they were. */
  const lessonsRef = useRef<ScrollView>(null);
  const storiesRef = useRef<ScrollView>(null);
  const gamesRef = useRef<ScrollView>(null);
  const shown = useRef(view);
  shown.current = view;
  const top = useMemo(
    () => ({
      current: {
        scrollToTop: () => {
          const list = (shown.current === 'games' ? gamesRef : shown.current === 'stories' ? storiesRef : lessonsRef).current;
          list?.scrollTo({ y: 0, animated: true });
        },
      },
    }),
    [],
  );
  useScrollToTop(top);

  // The streak the bar reads, for the lessons' own moments; pulled to refresh, the bar reads it again.
  const [streak, setStreak] = useState<Streak | null>(null);
  const [barKey, setBarKey] = useState(0);
  const reloadBar = useCallback(() => setBarKey((k) => k + 1), []);
  // The goal the bar reads, for the road's card; changed on the road's sheet, the bar reads it again.
  const [goal, setGoal] = useState<DailyGoalStatus | null>(null);
  const goalSaved = useCallback(
    (next: DailyGoalStatus) => {
      setGoal(next);
      reloadBar();
    },
    [reloadBar],
  );
  // Today's Zêr is claimed on Home; the purse here shows it when Learn is next in view.
  useEffect(() => onDailyClaimed(reloadBar), [reloadBar]);
  // A road sealed as Learn opens (the one built before the account) sets the goal the bar may have just read.
  useEffect(() => onRoadSealed((next) => (next ? goalSaved(next) : reloadBar())), [goalSaved, reloadBar]);
  // The daily view's "Go to Learn", pressed here: back to the lessons and to the lesson to do now (counted, so each press asks again).
  const [toLesson, setToLesson] = useState(0);
  const goLearn = useCallback(() => {
    setView('lessons');
    setToLesson((n) => n + 1);
  }, [setView]);

  return (
    <GradientBackground>
      {/* Today's status at the reading edge, where other tabs show their name: the tab bar's book already marks Learn. */}
      <TabHeader lead={<LearnBar reloadKey={barKey} onStreak={setStreak} onGoal={setGoal} onLearn={goLearn} />} />
      <View style={styles.head}>
        <Segmented options={VIEWS} value={view} onChange={setView} labelOf={(v) => t(VIEW_LABEL[v])} size="large" />
      </View>
      <SwipePager
        pages={VIEWS}
        value={view}
        onChange={setView}
        testID="learn-pages"
        renderPage={(page) =>
          page === 'games' ? (
            <GamesView scrollRef={gamesRef} code={code} onCodeShown={onCodeShown} />
          ) : page === 'stories' ? (
            <StoriesView scrollRef={storiesRef} inTab />
          ) : (
            <LessonsView
              scrollRef={lessonsRef}
              streak={streak}
              onRefresh={reloadBar}
              toLesson={toLesson}
              goal={goal}
              onGoalSaved={goalSaved}
              editRoad={editRoad}
              onEditRoadShown={onEditRoadShown}
            />
          )
        }
      />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: layout.gutter, gap: spacing.ms, paddingBottom: spacing.xs },
});
