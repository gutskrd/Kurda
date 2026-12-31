import { CLOUD_BANK, PLUS_SKY, cloudBankSvg, type CloudBank } from '@kurda/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { usePageWidth } from '../theme/pageWidth';
import { DarkScheme, useTheme } from '../theme/ThemeProvider';
import { layout, spacing } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';

/** How far each bank drifts to either side, in points, and how long it takes there and back. */
const DRIFT: Readonly<Record<CloudBank, { by: number; ms: number }>> = { far: { by: 16, ms: 34_000 }, mid: { by: -11, ms: 26_000 }, near: { by: 5, ms: 20_000 } };
/** How much of each bank's drawing hangs below the sky's own end, where what follows is already written on it. */
const BELOW: Readonly<Record<CloudBank, number>> = { far: 16, mid: 28, near: 30 };
/** The clouds' height where nobody stands in them. */
const BARE = 104;
/** What still belongs to the sky when the page is pulled down past its top. */
const OVER = 600;

/** One bank of cloud, drifting while its page is in front. */
function Bank({ bank }: { bank: CloudBank }): React.JSX.Element {
  const { scheme } = useTheme();
  const alive = useMotionAlive();
  const page = usePageWidth();
  const at = useAnimated(0);
  const { by, ms } = DRIFT[bank];
  useEffect(() => {
    if (!alive) {
      at.setValue(0);
      return;
    }
    const to = (toValue: number, share: number) =>
      Animated.timing(at, { toValue, duration: ms * share, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false });
    const loop = Animated.loop(Animated.sequence([to(1, 0.25), to(-1, 0.5), to(0, 0.25)]));
    loop.start();
    return () => loop.stop();
  }, [alive, at, ms]);
  const xml = useMemo(() => cloudBankSvg(bank, scheme), [bank, scheme]);
  const width = Math.max(CLOUD_BANK.width, page + 2 * Math.abs(by) + spacing.xxl);
  const height = (width * CLOUD_BANK.height) / CLOUD_BANK.width;
  return (
    <Animated.View pointerEvents="none" style={[styles.bank, { width, height, left: (page - width) / 2, bottom: -BELOW[bank], transform: [{ translateX: Animated.multiply(at, by) }] }]}>
      <SvgXml xml={xml} width={width} height={height} />
    </Animated.View>
  );
}

/**
 * The Hevalo+ page's top: an evening sky with `children` written on it, and under them banks of cloud that turn into the
 * page. `face` stands in the clouds, before the far ones and behind the nearest.
 */
export function CloudTop({ top, face, children }: { top: number; face?: ReactNode; children: ReactNode }): React.JSX.Element {
  const { scheme } = useTheme();
  const sky = PLUS_SKY[scheme];
  return (
    <View style={styles.sky}>
      <View pointerEvents="none" style={[styles.over, { backgroundColor: sky[0] }]} />
      <LinearGradient pointerEvents="none" colors={[...sky]} locations={[0, 0.6, 1]} style={styles.air} />
      <DarkScheme>
        <View style={[styles.words, { paddingTop: top }]}>{children}</View>
      </DarkScheme>
      <View style={face ? null : styles.bare}>
        <Bank bank="far" />
        <Bank bank="mid" />
        {face}
        <Bank bank="near" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sky: { marginHorizontal: -layout.gutter },
  over: { position: 'absolute', left: 0, right: 0, top: -OVER, height: OVER },
  // It ends inside the clouds, whose solid foot hides where.
  air: { position: 'absolute', left: 0, right: 0, top: 0, bottom: spacing.sm },
  words: { paddingHorizontal: layout.gutter, gap: spacing.xs },
  bare: { height: BARE },
  bank: { position: 'absolute' },
});
