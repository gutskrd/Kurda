import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { isGoalOption, type DailyGoalStatus, type GoalOption } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { spacing } from '../theme/tokens';
import type { RootNavigation } from '../navigation/rootStack';
import { RoadCard, RoadInvite } from './RoadCard';
import { RoadSheet } from './RoadSheet';
import { SoraniNote } from './SoraniNote';
import { takeRoadSealed } from './sealMoment';

/**
 * The road the learner built, with their name and goal on it, heading the lessons as on the website's Learn; until they
 * build one, an invitation to. A road sealed a moment ago presses its seal as Learn comes back into view, once.
 */
export function LearnRoad({ goal, onSaved }: { goal: DailyGoalStatus | null; onSaved: (goal: DailyGoalStatus) => void }): React.JSX.Element | null {
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const [sealed, setSealed] = useState(false);
  const [editing, setEditing] = useState(false);
  const road = user?.road;
  const has = Boolean(road);

  // Asked again when the road arrives while Learn is already in view, as it does when a kept draft is sealed on sign-in.
  useFocusEffect(
    useCallback(() => {
      if (has && takeRoadSealed()) setSealed(true);
      return () => setSealed(false);
    }, [has]),
  );

  // Not known yet (just signed in, /me on its way): nothing, rather than an invitation that then turns into a card.
  if (!user || user.kind === 'child' || road === undefined) return null;
  if (!road) {
    return (
      <View style={styles.wrap}>
        <RoadInvite onBuild={() => navigation.navigate('RoadBuilder')} />
      </View>
    );
  }
  const kept: GoalOption | null = goal && isGoalOption(goal.goal) ? (goal.goal as GoalOption) : null;
  return (
    <View style={styles.wrap}>
      <RoadCard road={road} goal={kept} sealed={sealed} onEdit={kept !== null ? () => setEditing(true) : undefined} testID="learn-road" />
      {kept !== null && <RoadSheet road={road} goal={kept} visible={editing} onClose={() => setEditing(false)} onSaved={onSaved} />}
      <SoraniNote />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', gap: spacing.sm },
});
