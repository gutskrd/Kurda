import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { COUCH_MAX_PLAYERS, COUCH_WAYS, IMPOSTOR_MAX_PLAYERS, IMPOSTOR_MIN_PLAYERS, impostorCategoriesInOrder, impostorCategoryTone, impostorWayTone, meaningShown, type CouchWay } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useCourseDialect } from '../learn/courseDialect';
import { InviteSheet } from '../play/InviteSheet';
import { JoinCodeCard } from '../play/JoinByCode';
import { usePartyOffer } from '../party/offer';
import { useDirection } from '../reports/direction';
import { GlassCard } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { CategoryArt, EmblemArt, WayArt } from './art';
import { useImpostorCategories } from './categories';
import { kurdishStyle } from './ImpostorBoard';
import { Cloth, GoButton } from './parts';
import { TABLE } from './table';
import { WAY_KEY, WAY_NOTE } from './ways';
import { pressedDim } from '../theme/motion';
import { FadeEdges } from '../theme/FadeEdges';
import { SheetSlot } from '../theme/SheetSlot';
import { useReader } from '../games/reader';

const STEPS = ['games.impostor.how.card', 'games.impostor.how.clues', 'games.impostor.how.vote'] as const;

/** A choice made on the start, which the setup opens with. */
export interface CouchAsk {
  way?: CouchWay;
  category?: string;
}

/**
 * The start of Impostor on the phone, in the order a person decides: the hand of cards and "Play on this phone" first,
 * since most games begin with people already in a room; then the three ways to play and the categories, each opening
 * the setup with that choice made; then how a round goes, and joining by code. Nothing is offered where there are no
 * approved word cards, and the screen says so. Categories are in the learner's own Kurdish where offered.
 */
export function ImpostorStart({ onCouch }: { onCouch: (ask?: CouchAsk) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const offer = usePartyOffer('impostor');
  const [inviting, setInviting] = useState(false);
  const preferred = useCourseDialect();
  const dialect = (offer?.find((o) => o.dialect === preferred) ?? offer?.[0])?.dialect ?? null;
  const couch = useImpostorCategories(dialect);
  if (offer === null) return <Loading style={styles.loading} />;
  if (dialect === null) {
    return (
      <GlassCard>
        <View style={styles.none}>
          <Icon name="people" size={40} tone="primary" />
          <Text style={[styles.body, styles.centre, { color: colors.textSecondary }]}>{t('games.impostor.notOffered')}</Text>
        </View>
      </GlassCard>
    );
  }
  const categories = impostorCategoriesInOrder(couch?.difficulties[0]?.categories ?? []);
  const script = kurdishStyle(dialect);
  return (
    <>
      <Cloth style={styles.hero}>
        <EmblemArt emblem="cards" size={168} />
        <Text style={styles.meta}>{t('games.impostor.hero.meta', { min: IMPOSTOR_MIN_PLAYERS, max: IMPOSTOR_MAX_PLAYERS, couch: COUCH_MAX_PLAYERS })}</Text>
        <Text accessibilityRole="header" style={styles.tagline}>
          {t('games.impostor.hero.tagline')}
        </Text>
        <GoButton label={t('games.couch.open')} icon="audio-play" onPress={() => onCouch()} style={styles.play} />
        <Pressable
          onPress={() => setInviting(true)}
          accessibilityRole="button"
          accessibilityLabel={t('games.party.withFriends')}
          style={({ pressed }) => [styles.friends, { opacity: pressed ? pressedDim : 1 }]}
        >
          <Icon name="people" size={18} color={TABLE.ink} />
          <Text style={styles.friendsText}>{t('games.party.withFriends')}</Text>
        </Pressable>
      </Cloth>

      <View style={styles.shelf}>
        <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
          {t('games.impostor.ways')}
        </Text>
        {COUCH_WAYS.map((way) => (
          <Pressable
            key={way}
            onPress={() => onCouch({ way })}
            accessibilityRole="button"
            accessibilityLabel={`${t(WAY_KEY[way])}. ${t(WAY_NOTE[way])}`}
            style={({ pressed }) => [styles.way, { flexDirection: dir.row, backgroundColor: colors.surface, opacity: pressed ? pressedDim : 1 }]}
          >
            <View style={[styles.wayArt, { backgroundColor: `${impostorWayTone(way)}33` }]}>
              <WayArt way={way} size={60} />
            </View>
            <View style={styles.wayText}>
              <Text style={[styles.wayName, dir.text, { color: colors.textPrimary }]}>{t(WAY_KEY[way])}</Text>
              <Text style={[styles.wayNote, dir.text, { color: colors.textSecondary }]} numberOfLines={2}>
                {t(WAY_NOTE[way])}
              </Text>
            </View>
            <View style={dir.flip}>
              <Icon name="chevron-right" size={18} color={colors.textSecondary} />
            </View>
          </Pressable>
        ))}
      </View>

      {categories.length > 0 ? (
        <View style={styles.shelf}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
            {t('games.impostor.categories')}
          </Text>
          <FadeEdges style={styles.strip}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.fill} contentContainerStyle={styles.stripRow}>
              {categories.map((c) => {
                const meaning = meaningShown(c.meanings, reader);
                return (
                  <Pressable
                    key={c.slug}
                    onPress={() => onCouch({ category: c.slug })}
                    accessibilityRole="button"
                    accessibilityLabel={meaning ? `${c.ku} · ${meaning}` : c.ku}
                    style={({ pressed }) => [styles.cat, { backgroundColor: colors.surface, opacity: pressed ? pressedDim : 1 }]}
                  >
                    <View style={[styles.catArt, { backgroundColor: `${impostorCategoryTone(c.slug)}33` }]}>
                      <CategoryArt category={c.slug} size={48} />
                    </View>
                    <View style={styles.catWords}>
                      <Text style={[c.ku.length > 9 ? styles.catNameLong : styles.catName, { color: colors.textPrimary, writingDirection: script.writingDirection }]} numberOfLines={2}>
                        {c.ku}
                      </Text>
                      {meaning ? (
                        <Text style={[styles.catMeaning, { color: colors.textSecondary }]} numberOfLines={2}>
                          {meaning}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </FadeEdges>
        </View>
      ) : null}

      <GlassCard>
        <View style={styles.how}>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.textPrimary }]}>
            {t('games.party.howTitle')}
          </Text>
          <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('games.impostor.intro')}</Text>
          {STEPS.map((key, i) => (
            <View key={key} style={[styles.howStep, { flexDirection: dir.row }]}>
              {/* Numbered as the setup's steps, in the page's ink: this card is off the table, where gold is kept for
                 what is earned. */}
              <View style={[styles.howN, { backgroundColor: colors.textPrimary }]}>
                <Text style={[styles.howNText, { color: colors.background }]}>{i + 1}</Text>
              </View>
              <Text style={[styles.howText, dir.text, { color: colors.textPrimary }]}>{t(key)}</Text>
            </View>
          ))}
        </View>
      </GlassCard>

      {/* A game somebody else made: its code opens it, whichever game it is. */}
      <JoinCodeCard />
      <SheetSlot>{inviting ? <InviteSheet target={{ kind: 'new', game: 'impostor' }} onClose={() => setInviting(false)} /> : null}</SheetSlot>
    </>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: spacing.xl },
  none: { alignItems: 'center', gap: spacing.sm },
  centre: { textAlign: 'center' },
  body: { fontSize: typography.sizes.text, lineHeight: 24 },
  hero: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.lg, paddingBottom: spacing.lg, paddingHorizontal: spacing.md },
  meta: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, textAlign: 'center', color: TABLE.inkSoft, maxWidth: 300 },
  tagline: { fontSize: typography.sizes.title, lineHeight: 34, fontWeight: typography.weights.bold, textAlign: 'center', color: TABLE.ink, maxWidth: 280 },
  play: { alignSelf: 'stretch', marginTop: spacing.md },
  friends: {
    alignSelf: 'stretch',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: TABLE.veil,
  },
  friendsText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, color: TABLE.ink },
  shelf: { gap: spacing.sm },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  // Plain cards of one height; only each picture's tile takes its colour.
  way: { minHeight: 96, alignItems: 'center', gap: 12, padding: 12, borderRadius: radii.lg },
  wayArt: { width: 64, height: 64, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  wayText: { flex: 1, gap: 2 },
  wayName: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  wayNote: { fontSize: typography.sizes.text, lineHeight: 21 },
  strip: { flexGrow: 0, marginHorizontal: -layout.gutter },
  fill: { flexGrow: 0 },
  stripRow: { gap: spacing.sm, paddingHorizontal: layout.gutter },
  // Every category the same size: the picture's tile at the top, the name and its meaning centred under it.
  cat: { width: 112, height: 172, alignItems: 'center', gap: spacing.sm, paddingTop: 12, paddingBottom: spacing.sm, paddingHorizontal: 6, borderRadius: radii.lg },
  catArt: { width: 64, height: 64, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  catWords: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'flex-start', gap: 2 },
  catName: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  catNameLong: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  catMeaning: { fontSize: typography.sizes.text, textAlign: 'center' },
  how: { gap: spacing.sm },
  howStep: { alignItems: 'flex-start', gap: spacing.sm },
  howN: { width: 26, height: 26, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  howNText: { fontWeight: typography.weights.bold },
  howText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
});
