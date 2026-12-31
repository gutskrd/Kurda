import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLargeText } from '../a11y/useFontScale';
import { Text } from '../theme/Text';
import { SEASON_FRAME_INNER, type ProfileWordTag } from '@kurda/shared';
import { useDirection } from '../reports/direction';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { CosmeticBackground, PremiumSeal } from './cosmetic-parts';
import { TagPill } from './TagPill';
import type { ProfileBackground } from './types';

/** The face on a full profile; a frame is drawn round it, so the face keeps its size inside one. */
export const FACE = 96;
/** The face in a frame: the frame's outer size. */
export const FRAMED = Math.round(FACE / SEASON_FRAME_INNER);
/** The ring of page colour that cuts the face out of the banner. */
const RING = 4;
const BANNER = 128;

/**
 * The top of a full profile, laid out as a social app's and the website's (web/src/profile/ProfileHead.tsx): the
 * banner, the face over its lower edge with the figures beside it, the name, the handle with the badge row, then
 * what the screen adds under it (the bio, who they know, what only the owner sees) and the actions. It sits on the page, not in
 * a card; nothing is written over the banner. In large letters the figures take a row of their own under the face.
 */
export function ProfileHead({
  width,
  background,
  face,
  framed = false,
  stats,
  name,
  nameAside,
  premium,
  tag,
  handle,
  handleAside,
  children,
  actions,
}: {
  /** The page's width, which the banner spans edge to edge. */
  width: number;
  background?: ProfileBackground | null;
  /** The face in its frame, as a button on your own profile. */
  face: ReactNode;
  /** Whether a frame is drawn round the face, which makes it larger. */
  framed?: boolean;
  /** The figures beside the face. */
  stats?: ReactNode;
  name: string;
  /** At the far end of the name's line: your own three dots. */
  nameAside?: ReactNode;
  premium?: boolean;
  /** The word tag worn by the name. */
  tag?: ProfileWordTag | null;
  /** The handle. */
  handle: string;
  /** After the handle on its line, wrapping under it where the line is short: the badge row. */
  handleAside?: ReactNode;
  /** Under the handle: who can see the page, the bio, who they know. */
  children?: ReactNode;
  /** Edit and share on your own profile, the friend buttons on somebody else's. */
  actions?: ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const large = useLargeText();
  return (
    <View style={styles.head}>
      {/* With nothing worn the banner is the page itself, only tall enough to hold the face; a worn background's tint shows only while its picture loads. */}
      <View style={[styles.banner, { width, height: background ? BANNER : bareBanner(framed), backgroundColor: background ? colors.controlTrack : colors.background }]}>
        {background ? <CosmeticBackground background={background} style={StyleSheet.absoluteFill} /> : null}
      </View>

      {/* Half the face over the banner's lower edge. The figures start a clear step under a worn banner, never on its edge; on the bare page they stand level with the face. */}
      <View style={[styles.top, background ? null : styles.beside, { flexDirection: dir.row, marginTop: -overlap(framed) }]}>
        <View style={framed ? styles.framed : [styles.face, { borderColor: colors.background, backgroundColor: colors.background }]}>{face}</View>
        {stats && !large ? <View style={[styles.stats, background ? { marginTop: overlap(framed) + spacing.md } : null]}>{stats}</View> : null}
      </View>
      {stats && large ? stats : null}

      <View style={styles.names}>
        <View style={[styles.nameLine, { flexDirection: dir.row }]}>
          <View style={[styles.nameRow, { flexDirection: dir.row }]}>
            {/* A long name wraps to a second line rather than being cut, and the member's seal keeps to it. */}
            <View style={[styles.nameMark, { flexDirection: dir.row }]}>
              <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={2} accessibilityRole="header">
                {name}
              </Text>
              {premium ? <PremiumSeal /> : null}
            </View>
            {tag ? <TagPill tag={tag} /> : null}
          </View>
          {nameAside}
        </View>
        <View style={[styles.handleRow, { flexDirection: dir.row }]}>
          <Text style={[styles.handle, dir.text, { color: colors.textSecondary }]} numberOfLines={2}>
            {handle}
          </Text>
          {handleAside}
        </View>
      </View>

      {children}
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

/** The head while a profile loads, in `ProfileHead`'s own layout; each screen passes what sits under it. */
export function ProfileHeadSkeleton({
  width,
  face,
  name,
  handle,
  stats,
  handleAside,
  children,
  actions,
}: {
  width: number;
  /** What the page before this one already showed of them. */
  face?: ReactNode;
  name?: string | null;
  handle?: string | null;
  stats?: ReactNode;
  /** The badge row's place beside the handle. */
  handleAside?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const large = useLargeText();
  return (
    <View style={styles.head}>
      {/* Most profiles wear no background, so the head holds the bare banner's place. */}
      <View style={[styles.banner, { width, height: bareBanner(false) }]} />
      <View style={[styles.top, styles.beside, { flexDirection: dir.row, marginTop: -overlap(false) }]}>
        <View style={[styles.face, { borderColor: colors.background, backgroundColor: colors.background }]}>
          {face ?? <Skeleton width={FACE} height={FACE} radius={radii.pill} />}
        </View>
        {stats && !large ? <View style={styles.stats}>{stats}</View> : null}
      </View>
      {stats && large ? stats : null}
      <View style={styles.names}>
        <View style={[styles.nameRow, { flexDirection: dir.row }]}>
          {name ? (
            <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} numberOfLines={2}>
              {name}
            </Text>
          ) : (
            <SkeletonText size={typography.sizes.title} width={160} />
          )}
        </View>
        <View style={[styles.handleRow, { flexDirection: dir.row }]}>
          {handle ? (
            <Text style={[styles.handle, dir.text, { color: colors.textSecondary }]} numberOfLines={2}>
              {handle}
            </Text>
          ) : (
            <SkeletonText size={typography.sizes.text} width={72} />
          )}
          {handleAside}
        </View>
      </View>
      {children}
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

/** How far the face, with its ring of page colour, stands over the banner: half of it. */
const overlap = (framed: boolean): number => (framed ? FRAMED / 2 : FACE / 2 + RING);
/** The banner with nothing worn: just the room the face rises into, plus a small step under the top. */
const bareBanner = (framed: boolean): number => overlap(framed) + spacing.sm;

const styles = StyleSheet.create({
  head: { alignSelf: 'stretch', gap: spacing.sm + 2, paddingBottom: spacing.xs },
  // Edge to edge, under the page's gutter.
  banner: { height: BANNER, marginHorizontal: -layout.gutter, overflow: 'hidden' },
  top: { alignItems: 'flex-start', gap: spacing.sm },
  beside: { alignItems: 'center' },
  // A bare face is set off from the banner by a ring of the page's colour.
  face: { borderRadius: radii.pill, borderWidth: RING },
  // A frame is its own edge, and its picture keeps clear room round it, which the gutter and the figures may use.
  framed: { marginHorizontal: -spacing.sm },
  stats: { flex: 1, minWidth: 0 },
  // Room between the name and the handle with its badge row, so neither crowds the other.
  names: { gap: spacing.sm },
  // The handle and the badge row on one line that wraps, the row under the handle where the line is short.
  handleRow: { alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm + 2, rowGap: spacing.xs },
  nameLine: { alignItems: 'center', gap: spacing.sm },
  nameRow: { flex: 1, minWidth: 0, minHeight: 34, alignItems: 'center', flexWrap: 'wrap', columnGap: spacing.sm + 2, rowGap: spacing.xs },
  nameMark: { flexShrink: 1, alignItems: 'center', gap: spacing.sm },
  name: { flexShrink: 1, fontSize: typography.sizes.title, fontWeight: typography.weights.bold },
  handle: { fontSize: typography.sizes.text },
  actions: { marginTop: spacing.xs },
});
