import { lessonPath } from '@kurda/shared';
import { useEffect, useState } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAuth } from '../auth/AuthContext';
import { firstCourse } from '../coursemap/path';
import type { CourseMap, CourseSummary } from '../coursemap/types';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { duration } from '../theme/motion';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';

/** How many lessons of their road somebody has finished, and how many it has. */
interface Road {
  done: number;
  total: number;
}

/** The road Learn would open on, counted lesson by lesson; null while unread, false where it could not be read. */
function useRoad(enabled: boolean): Road | false | null {
  const { client } = useAuth();
  const [road, setRoad] = useState<Road | false | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void (async () => {
      const list = await client.get<{ courses: CourseSummary[] }>('/courses');
      const maps = list.ok ? await Promise.all(list.data.courses.map((c) => client.get<CourseMap>(`/courses/${c.id}/map`))) : [];
      if (!live) return;
      const entries = list.ok ? list.data.courses.map((course, i) => ({ course, map: maps[i]?.ok ? maps[i].data : null })) : [];
      const map = entries.find((e) => e.course.id === firstCourse(entries))?.map;
      const skills = map ? lessonPath(map).units.flatMap((u) => u.stops.flatMap(({ stop }) => (stop.kind === 'skill' ? [stop] : []))) : [];
      const total = skills.reduce((sum, s) => sum + s.lessonsTotal, 0);
      // a skill in its second round has all its lessons behind it
      const done = skills.reduce((sum, s) => sum + (s.rounds > 0 ? s.lessonsTotal : s.lessonsDone), 0);
      setRoad(total > 0 ? { done, total } : false);
    })();
    return () => {
      live = false;
    };
  }, [client, enabled]);
  return enabled ? road : false;
}

/**
 * The line under the page's title, on its sky: how far along their own road the reader is, which Hevalo+ helps them finish. Only
 * their own true count stands here, never a promise of how likely they are to finish. A member, somebody at the road's
 * end and a phone that could not read it are told what members keep free for everyone instead.
 */
export function RoadLead({ member }: { member: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const road = useRoad(!member);
  const seen = useAnimated(0);
  const settled = road !== null;
  useEffect(() => {
    if (settled) Animated.timing(seen, { toValue: 1, duration: reduce ? 0 : duration.slow, useNativeDriver: true }).start();
  }, [settled, reduce, seen]);
  const key = !road || road.done >= road.total ? 'plus.keepsFree' : road.done > 0 ? 'plus.road.along' : 'plus.road.ahead';
  const numbers: Record<string, string> = road ? { done: formatNumber(road.done, locale), total: formatNumber(road.total, locale) } : {};
  return (
    // Its two lines are kept while the count is read, so nothing under it moves.
    <Animated.View style={[styles.lead, { opacity: seen }]} testID="plus-lead">
      <Text style={[styles.text, { writingDirection: dir.rtl ? 'rtl' : 'ltr', color: colors.textPrimary }]}>
        {t(key)
          .split(/\{(done|total)\}/)
          .map((part, i) =>
            i % 2 === 1 ? (
              <Text key={part} style={[styles.number, { color: colors.goldText }]}>
                {numbers[part]}
              </Text>
            ) : (
              part
            ),
          )}
      </Text>
    </Animated.View>
  );
}

const LINE = 24;

const styles = StyleSheet.create({
  lead: { minHeight: LINE * 2, justifyContent: 'center' },
  text: { fontSize: typography.sizes.text, lineHeight: LINE, textAlign: 'center' },
  number: { fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
});
