import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  COUCH_CLUE_SECONDS,
  COUCH_DEFAULTS,
  COUCH_MAX_PLAYERS,
  COUCH_MIN_PLAYERS,
  COUCH_NAME_MAX,
  COUCH_ROUNDS,
  COUCH_TALK_SECONDS,
  COUCH_TWO_IMPOSTORS_FROM,
  COUCH_VOTES,
  COUCH_WAYS,
  couchNames,
  impostorCategoriesInOrder,
  impostorCategoryTone,
  impostorWayTone,
  meaningShown,
  type CouchKept,
  type CouchOffer,
  type CouchSettings,
  type GameDialect,
  type GameDifficulty,
} from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { DealRefused, type DealRefusal } from '../games/DealRefused';
import { RoundNote, RoundPlayed, type DailyRound } from '../games/dailyRound';
import { dialectNameKey } from '../i18n/dialectName';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useCourseDialect } from '../learn/courseDialect';
import { PARTY_LEVEL_KEY } from '../party/PartyStart';
import { PlayerNames } from '../party/PlayerNames';
import { useDirection } from '../reports/direction';
import { ChoiceChips, SectionLabel } from '../stories/ui';
import { Segmented } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { KeyboardScrollView } from '../theme/KeyboardScrollView';
import { heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { CategoryArt, WayArt } from './art';
import { leftFits, readKept, type CardsLeft } from './couchEvening';
import { couchStyles } from './couchStyles';
import { kurdishStyle } from './ImpostorBoard';
import type { CouchAsk } from './ImpostorStart';
import { Card, GoButton, PictureCards, PictureTiles, StepTitle } from './parts';
import { WAY_KEY, WAY_NOTE } from './ways';
import { useReader } from '../games/reader';

/**
 * Who is playing the couch game, and how: the names round the room, the way to play, the variety, level and category,
 * and the rules folded under what they are set to, with Deal the cards always under a thumb.
 */

const VOTE_KEY: Record<CouchSettings['vote'], TranslationKey> = { secret: 'games.couch.vote.secret', open: 'games.couch.vote.open' };
/** Any category. */
const ANY = '';

export function CouchSetup({
  offers,
  busy,
  failed,
  daily,
  left,
  ask,
  onStart,
}: {
  offers: readonly CouchOffer[];
  busy: boolean;
  failed: DealRefusal | null;
  /** The day's round of the game. */
  daily: DailyRound;
  /** Cards of an evening under way, which the setup opens on and a start goes on with. */
  left: CardsLeft | null;
  /** A way to play or category chosen on the start; it wins over what this phone remembers. */
  ask?: CouchAsk;
  onStart: (names: string[], settings: CouchSettings, dialect: GameDialect, difficulty: GameDifficulty, category: string | null) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t, digits } = useI18n();
  const reader = useReader();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const [names, setNames] = useState<string[]>(() => Array.from({ length: COUCH_MIN_PLAYERS + 1 }, () => ''));
  const [settings, setSettings] = useState<CouchSettings>(() => ({ ...COUCH_DEFAULTS, ...(ask?.way ? { way: ask.way } : {}) }));
  // The learner's own Kurdish first, where the game is offered in it, until the room chooses another.
  const preferred = useCourseDialect();
  const [chosenDialect, setDialect] = useState<GameDialect | null>(left?.dialect ?? null);
  const dialect = chosenDialect ?? (offers.some((o) => o.dialect === preferred) ? preferred : offers[0]!.dialect);
  const [difficulty, setDifficulty] = useState<GameDifficulty | null>(left?.difficulty ?? null);
  const [category, setCategory] = useState((left ? left.category : ask?.category) ?? ANY);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [slip, setSlip] = useState<TranslationKey | null>(null);
  // What the phone kept arrives a moment after the screen: it fills the form only if nobody has started typing.
  const touched = useRef(false);
  // The way asked for on the way in still wins over the phone's memory.
  const keptArrived = useEffectEvent((kept: CouchKept | null) => {
    if (!kept || touched.current) return;
    if (kept.names.length >= COUCH_MIN_PLAYERS) setNames(kept.names);
    setSettings({ ...kept.settings, ...(ask?.way ? { way: ask.way } : {}) });
  });
  useEffect(() => {
    let alive = true;
    void readKept().then((kept) => {
      if (alive) keptArrived(kept);
    });
    return () => {
      alive = false;
    };
  }, []);

  const offer = offers.find((o) => o.dialect === dialect) ?? offers[0]!;
  const level = offer.difficulties.find((d) => d.difficulty === difficulty) ?? offer.difficulties[0]!;
  const chosenCategory = level.categories.some((c) => c.slug === category) ? category : ANY;
  const goesOn = leftFits(left, offer.dialect, level.difficulty, chosenCategory || null);
  const set = <K extends keyof CouchSettings>(key: K, value: CouchSettings[K]): void => {
    touched.current = true;
    setSettings((s) => ({ ...s, [key]: value }));
  };
  const rename = (next: string[]): void => {
    touched.current = true;
    setNames(next);
  };
  const roomForTwo = names.length >= COUCH_TWO_IMPOSTORS_FROM;
  // An empty box takes the name on its placeholder: "Player 3".
  const named = names.map((n, i) => (n.trim() === '' ? t('games.couch.playerName', { n: i + 1 }) : n));
  const script = kurdishStyle(offer.dialect);
  const clueNow = settings.clueSeconds === 0 ? t('games.couch.noClock') : t('games.party.seconds', { count: settings.clueSeconds });
  const talkNow = settings.talkSeconds === 0 ? t('games.couch.noClock') : t('games.couch.minutes', { count: settings.talkSeconds / 60 });

  function start(): void {
    const checked = couchNames(named);
    if (!checked.ok) return setSlip(checked.reason === 'same' ? 'games.couch.names.same' : 'games.couch.names.empty');
    setSlip(null);
    const impostors = checked.names.length >= COUCH_TWO_IMPOSTORS_FROM ? settings.impostors : 1;
    onStart(checked.names, { ...settings, impostors }, offer.dialect, level.difficulty, chosenCategory || null);
  }

  return (
    <View style={couchStyles.screen}>
      <KeyboardScrollView style={couchStyles.screen} contentContainerStyle={couchStyles.content} showsVerticalScrollIndicator={false}>
        <Text style={[couchStyles.blurb, { color: colors.textSecondary }]}>{t('games.couch.blurb')}</Text>

        <Card style={couchStyles.form}>
          <StepTitle n={1}>{t('games.couch.players')}</StepTitle>
          <PlayerNames names={names} onNames={rename} min={COUCH_MIN_PLAYERS} max={COUCH_MAX_PLAYERS} maxLength={COUCH_NAME_MAX} />
          {slip ? (
            <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={[couchStyles.note, { color: colors.danger }]}>
              {t(slip)}
            </Text>
          ) : null}
        </Card>

        <Card style={couchStyles.form}>
          <StepTitle n={2}>{t('games.couch.way')}</StepTitle>
          <PictureCards<CouchSettings['way']>
            label={t('games.couch.way')}
            value={settings.way}
            onChange={(v) => set('way', v)}
            options={COUCH_WAYS.map((w) => ({ value: w, label: t(WAY_KEY[w]), hint: t(WAY_NOTE[w]), art: <WayArt way={w} size={56} />, tone: impostorWayTone(w) }))}
          />
          {roomForTwo ? (
            <View style={styles.field}>
              <SectionLabel>{t('games.couch.impostors')}</SectionLabel>
              <Segmented<string>
                groupLabel={t('games.couch.impostors')}
                options={['1', '2']}
                value={String(settings.impostors)}
                onChange={(v) => set('impostors', v === '2' ? 2 : 1)}
                labelOf={digits}
              />
            </View>
          ) : null}
        </Card>

        <Card style={couchStyles.form}>
          <StepTitle n={3}>{t('games.impostor.category')}</StepTitle>
          {offers.length > 1 ? (
            <View style={styles.field}>
              <SectionLabel>{t('stories.variety')}</SectionLabel>
              <Segmented<GameDialect>
                groupLabel={t('stories.variety')}
                options={offers.map((o) => o.dialect)}
                value={offer.dialect}
                onChange={setDialect}
                labelOf={(d) => t(dialectNameKey(d))}
              />
            </View>
          ) : null}
          {offer.difficulties.length > 1 ? (
            <View style={styles.field}>
              <SectionLabel>{t('games.party.level')}</SectionLabel>
              <Segmented<GameDifficulty>
                groupLabel={t('games.party.level')}
                options={offer.difficulties.map((d) => d.difficulty)}
                value={level.difficulty}
                onChange={setDifficulty}
                labelOf={(d) => t(PARTY_LEVEL_KEY[d])}
              />
            </View>
          ) : null}
          {level.categories.length > 0 ? (
            <View style={{ direction: script.writingDirection }}>
              <PictureTiles<string>
                label={t('games.impostor.category')}
                value={chosenCategory}
                onChange={setCategory}
                first={12}
                moreLabel={(count) => t('common.showMoreCount', { count })}
                options={[
                  { value: ANY, label: t('games.couch.anyCategory'), art: <CategoryArt category={null} size={48} />, tone: impostorCategoryTone(null) },
                  ...impostorCategoriesInOrder(level.categories).map((c) => ({
                    value: c.slug,
                    label: c.ku,
                    hint: meaningShown(c.meanings, reader) ?? undefined,
                    art: <CategoryArt category={c.slug} size={48} />,
                    tone: impostorCategoryTone(c.slug),
                  })),
                ]}
              />
            </View>
          ) : null}
        </Card>

        {/* The rules have sensible answers already, so they wait folded, saying what they are set to. */}
        <Card style={couchStyles.form}>
          <Pressable
            onPress={() => setRulesOpen((open) => !open)}
            accessibilityRole="button"
            accessibilityLabel={t('games.couch.rules')}
            accessibilityState={{ expanded: rulesOpen }}
            aria-expanded={rulesOpen}
            style={({ pressed }) => [styles.rulesHead, { flexDirection: dir.row }, pressed && heldDim]}
          >
            <Icon name="filter" size={18} color={colors.textPrimary} />
            <Text style={[styles.rulesTitle, { color: colors.textPrimary }]}>{t('games.couch.rules')}</Text>
            <View style={styles.rulesNow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {[digits(`× ${settings.rounds}`), clueNow, talkNow].map((now, i) => (
                <View key={i} style={[styles.rulesChip, { backgroundColor: colors.controlTrack }]}>
                  <Text style={[styles.rulesChipText, { color: colors.textSecondary }]} numberOfLines={1}>
                    {now}
                  </Text>
                </View>
              ))}
            </View>
            <View style={rulesOpen ? styles.turned : null}>
              <Icon name="chevron-down" size={18} color={colors.textSecondary} />
            </View>
          </Pressable>
          {rulesOpen ? (
            <>
              <View style={styles.field}>
                <SectionLabel>{t('games.couch.rounds')}</SectionLabel>
                <Segmented<string>
                  groupLabel={t('games.couch.rounds')}
                  options={COUCH_ROUNDS.map(String)}
                  value={String(settings.rounds)}
                  onChange={(v) => set('rounds', Number(v) as CouchSettings['rounds'])}
                  labelOf={digits}
                />
              </View>
              <View style={styles.field}>
                <SectionLabel>{t('games.impostor.clueTime')}</SectionLabel>
                <ChoiceChips<string>
                  label={t('games.impostor.clueTime')}
                  options={COUCH_CLUE_SECONDS.map(String)}
                  value={String(settings.clueSeconds)}
                  onChange={(v) => set('clueSeconds', Number(v) as CouchSettings['clueSeconds'])}
                  labelOf={(sec) => (sec === '0' ? t('games.couch.noClock') : t('games.party.seconds', { count: Number(sec) }))}
                />
              </View>
              <View style={styles.field}>
                <SectionLabel>{t('games.couch.talkTime')}</SectionLabel>
                <ChoiceChips<string>
                  label={t('games.couch.talkTime')}
                  options={COUCH_TALK_SECONDS.map(String)}
                  value={String(settings.talkSeconds)}
                  onChange={(v) => set('talkSeconds', Number(v) as CouchSettings['talkSeconds'])}
                  labelOf={(sec) => (sec === '0' ? t('games.couch.noClock') : t('games.couch.minutes', { count: Number(sec) / 60 }))}
                />
              </View>
              <View style={styles.field}>
                <SectionLabel>{t('games.impostor.vote.phase')}</SectionLabel>
                <Segmented<CouchSettings['vote']>
                  groupLabel={t('games.impostor.vote.phase')}
                  options={COUCH_VOTES}
                  value={settings.vote}
                  onChange={(v) => set('vote', v)}
                  labelOf={(v) => t(VOTE_KEY[v])}
                  wrap
                />
              </View>
            </>
          ) : null}
        </Card>
      </KeyboardScrollView>

      {/* Deal the cards stays under the list, where a thumb is, however the list is scrolled. */}
      <View style={[styles.go, { paddingBottom: insets.bottom + spacing.sm, borderTopColor: colors.separator, backgroundColor: colors.background }]}>
        {daily.spent && !goesOn ? (
          <RoundPlayed round={daily} small />
        ) : (
          <>
            {failed ? <DealRefused refusal={failed} /> : null}
            {/* The game starting is felt once it has (`begin`). */}
            <GoButton label={t('games.couch.start')} busy={busy} felt={false} onPress={start} />
            <RoundNote round={daily} />
          </>
        )}
        <Text style={[styles.goNote, { color: colors.textSecondary }]}>{t('games.couch.noPay')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  rulesHead: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', gap: spacing.sm },
  rulesTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  rulesNow: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 6 },
  rulesChip: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radii.pill },
  rulesChipText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  turned: { transform: [{ rotate: '180deg' }] },
  // The screen's one divider: what scrolls ends here, and what is always in reach begins.
  go: { gap: spacing.sm, paddingTop: spacing.sm, paddingHorizontal: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth },
  goNote: { fontSize: typography.sizes.text, textAlign: 'center' },
});
