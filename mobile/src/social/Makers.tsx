import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { Translate } from '../api/errors';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { Avatar } from '../profile/Avatar';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { SheetSlot } from '../theme/SheetSlot';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { PersonRow } from './PersonRow';
import { shownName } from './format';

/**
 * The people a post was made by where it was more than one: two of their faces lying over each other and "Hamo and 2 others"
 * in the place of a writer's face and name. A tap on them shows everybody, each opening their profile.
 */

export interface Maker {
  id: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  unavailable?: true;
}
interface Made {
  author: Maker;
  makers?: readonly Maker[];
}

/** Everybody who made a post together, whoever can still be shown first; null for one person's post. */
export function makersOf({ author, makers }: Made): Maker[] | null {
  if (!makers?.length) return null;
  const all = [author, ...makers];
  return [...all.filter((p) => !p.unavailable), ...all.filter((p) => p.unavailable)];
}

/** Whose post it is, in words: its writer's name, both names of two, or one and how many others. */
export function madeBy(post: Made, t: Translate): string {
  const name = (p: Maker): string => (p.unavailable ? t('account.unavailableByline') : shownName(p));
  const people = makersOf(post);
  if (!people) return name(post.author);
  const [first, second] = people;
  return people.length === 2 ? t('people.two', { name: name(first!), other: name(second!) }) : t('people.many', { name: name(first!), count: people.length - 1 });
}

/** How large each of the two faces is beside one writer's, and the ring of the ground between them. */
const SHARE = 0.72;
const RING = 2;
/** How far the second lies over the first where they stand side by side. */
const OVER = 0.36;

/**
 * Two of the faces. In a writer's place they take the room of one, from corner to corner; `row` sets them side by side at
 * their full size, for the smallest lines.
 */
export function MakerFaces({ people, size, ground, row = false }: { people: readonly Maker[]; size: number; ground: string; row?: boolean }): React.JSX.Element {
  const dir = useDirection();
  const face = row ? size : Math.round(size * SHARE);
  const wide = row ? Math.round(size * (2 - OVER)) : size;
  const [near, far] = dir.rtl ? (['right', 'left'] as const) : (['left', 'right'] as const);
  return (
    <View style={{ width: wide, height: size }} testID="maker-faces">
      {people.slice(0, 2).map((p, i) => (
        <View key={p.id} style={[styles.face, i === 0 ? { top: 0, [near]: 0 } : { bottom: -RING, [far]: -RING, padding: RING, backgroundColor: ground }]}>
          <Avatar name={p.unavailable ? '' : shownName(p)} size={face} photoUrl={p.unavailable ? null : p.avatarUrl} />
        </View>
      ))}
    </View>
  );
}

/** The makers of a post shown with a tap, and the sheet for its host to draw; null for one person's post. */
export function useMakers(post: Made): { people: Maker[]; open: () => void; sheet: ReactNode } | null {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const [up, setUp] = useState(false);
  // Whose profile was asked for, opened once the sheet has slid off.
  const chosen = useRef<string | null>(null);
  const people = makersOf(post);
  if (!people) return null;
  return {
    people,
    open: () => setUp(true),
    sheet: (
      <SheetSlot
        onGone={() => {
          const userId = chosen.current;
          chosen.current = null;
          if (userId) navigation.navigate('UserProfile', { userId });
        }}
      >
        {up ? (
          <BottomSheet visible title={t('post.made.title')} toEdge onClose={() => setUp(false)} contentStyle={styles.sheet} testID="makers-sheet">
            <SheetScrollView contentContainerStyle={styles.people}>
              {people.map((p) =>
                p.unavailable ? (
                  <View key={p.id} style={[styles.gone, { flexDirection: dir.row }]}>
                    <Avatar name="" size={GONE} photoUrl={null} />
                    <Text style={[styles.goneName, dir.text, { color: colors.textSecondary }]}>{t('account.unavailableByline')}</Text>
                  </View>
                ) : (
                  <PersonRow
                    key={p.id}
                    person={{ userId: p.id, username: p.username, displayName: p.displayName, avatarUrl: p.avatarUrl }}
                    onOpen={() => {
                      chosen.current = p.id;
                      setUp(false);
                    }}
                  />
                ),
              )}
            </SheetScrollView>
          </BottomSheet>
        ) : null}
      </SheetSlot>
    ),
  };
}

const GONE = 48;

const styles = StyleSheet.create({
  face: { position: 'absolute', borderRadius: radii.pill },
  sheet: { paddingHorizontal: 0 },
  people: { paddingHorizontal: layout.gutter, paddingBottom: spacing.md, gap: spacing.sm },
  gone: { alignItems: 'center', gap: spacing.ms, padding: spacing.ms },
  goneName: { flex: 1, fontSize: typography.sizes.text },
});
