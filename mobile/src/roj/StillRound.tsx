import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ROJ_H, ROJ_W, type RojItem } from '@kurda/shared';
import { useTheme } from '../theme/ThemeProvider';
import { RojStill } from './RojPicture';

/** The middle of a day's picture in a circle `size` across, as the memories on a profile show it. */
export const StillRound = memo(function StillRound({
  item,
  size,
  owner,
}: {
  item: Pick<RojItem, 'kind' | 'picture' | 'ground' | 'card' | 'layers'>;
  size: number;
  /** Whose garden a card shows; without one the reader's own. */
  owner?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const tall = (size * ROJ_H) / ROJ_W;
  return (
    <View style={[styles.round, { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.controlTrack }]}>
      <View style={[styles.still, { top: -Math.round((tall - size) / 2) }]}>
        <RojStill item={item} width={size} owner={owner} one />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  round: { overflow: 'hidden' },
  still: { position: 'absolute', left: 0 },
});
