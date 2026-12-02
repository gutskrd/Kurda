import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { StreakTile } from '../daily/StreakTile';
import { LeagueTile } from '../leagues/LeagueTile';
import { QuestsTile } from '../quests/QuestsTile';
import { useDirection } from '../reports/direction';
import { usePageWidth } from '../theme/pageWidth';
import { layout, spacing } from '../theme/tokens';
import { TileSizeContext } from './HomeTile';
import { MomentsProvider } from './moments';

/** The drawings' square: 34 on the narrowest phone, 44 from about 420 wide, as on the website. */
const ART_MIN = 34;
const ART_MAX = 44;

/**
 * The top of Home for a signed-in reader, as on the website: the streak, today's quests and the week's league as three
 * equal square tiles in one row at every width, in reading order. Each opens what its card used to. Nothing for a
 * guest, who has no streak, quests or league yet.
 */
export function HomeTiles({ onLearn }: { onLearn?: () => void }): React.JSX.Element | null {
  const { isGuest } = useAuth();
  const dir = useDirection();
  const width = usePageWidth();
  const size = useMemo(() => {
    const side = Math.floor((width - 2 * layout.gutter - 2 * spacing.sm) / 3);
    return { side, art: Math.round(Math.min(ART_MAX, Math.max(ART_MIN, width * 0.105))) };
  }, [width]);
  if (isGuest) return null;
  return (
    <MomentsProvider>
      <TileSizeContext.Provider value={size}>
        <View style={[styles.row, { flexDirection: dir.row }]} testID="home-tiles">
          <StreakTile onLearn={onLearn} />
          <QuestsTile />
          <LeagueTile />
        </View>
      </TileSizeContext.Provider>
    </MomentsProvider>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'stretch', gap: spacing.sm },
});
