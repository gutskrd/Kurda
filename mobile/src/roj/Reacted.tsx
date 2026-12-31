import { StyleSheet, View } from 'react-native';
import type { MessageReacted } from '@kurda/shared';
import { formatCompact } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { radii } from '../theme/tokens';
import { FaceRound } from './FaceRound';

/** The page seen round each. */
const EDGE = 2;

/**
 * A few of those who reacted, each lying a little over the one before; the last carries how many more there are. `ink` is
 * the page's own where they stand on paper and not over a picture, `line` what is seen between two of them, and `ground`
 * what each stands on where they lie over something else, such as a chat bubble: small there, they stand side by side.
 */
export function Reacted({ count, latest, size, ink, line = 'rgba(12,16,20,0.9)', ground }: { count: number; latest: readonly MessageReacted[]; size: number; ink?: string; line?: string; ground?: string }): React.JSX.Element {
  const dir = useDirection();
  const { locale } = useI18n();
  const more = count - latest.length;
  const under = ground ? -EDGE : -size * 0.34;
  const over = dir.rtl ? { marginRight: under } : { marginLeft: under };
  return (
    <View style={{ flexDirection: dir.row }} testID="roj-reacted">
      {latest.map((r, i) => (
        <View key={i} style={[(latest.length > 1 || ground) && [styles.apart, { borderColor: line, backgroundColor: ground }], i > 0 && over]}>
          <FaceRound mark={r.reaction} face={r.face} size={size} ink={ink} piled={latest.length > 1 && !ground} more={more > 0 && i === latest.length - 1 ? `+${formatCompact(more, locale)}` : null} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  apart: { borderRadius: radii.pill, borderWidth: EDGE },
});
