import { StyleSheet, View } from 'react-native';
import { Skeleton } from '../../theme/Skeleton';
import { spacing } from '../../theme/tokens';

/** A page while the first posts are on their way: where the words will stand. */
export function PageSkeleton(): React.JSX.Element {
  return (
    <View style={styles.lines} testID="page-skeleton">
      <Skeleton width="86%" height={34} />
      <Skeleton width="94%" height={34} />
      <Skeleton width="58%" height={34} />
    </View>
  );
}

const styles = StyleSheet.create({ lines: { gap: spacing.md } });
