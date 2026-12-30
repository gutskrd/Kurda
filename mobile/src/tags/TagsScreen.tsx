import { useCallback, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { Alert } from '../theme/Alert';
import { ScrollView } from '../theme/Scroll';
import { Text, TextInput } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { ToggleRow } from '../theme/Toggle';
import { useAuth } from '../auth/AuthContext';
import type { RootNavigation } from '../navigation/rootStack';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { BottomSheet } from '../theme/BottomSheet';
import { ClayButton, GradientBackground } from '../theme/glass';
import { useIntents } from '../api/optimistic';
import { describeError } from '../api/errors';
import type { ApiError } from '../api/types';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { claimTag, myClaimedTags, myTags, setTagDisplayed, tagCatalog, unclaimTag } from './api';
import { TagBadge } from './TagBadge';
import { claimableCatalog, purchasableTags, type ClaimedTag, type ProfileTags, type TagRow } from './types';
import { tagBadgeText, tagName } from './tagName';
import { useI18n } from '../i18n/I18nContext';
import { EmptyState } from '../theme/EmptyState';
import { useDirection } from '../reports/direction';
import { heldDim } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';

/**
 * The user's tags: the effective main tag plus claimable and automatic tags. Self-claim tags can be claimed
 * (sensitive ones need explicit consent), shown or hidden, and revoked; purchase tags link to the Shop.
 */
export function TagsScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t } = useI18n();
  // Rows start on the reading side in Arabic and Soranî.
  const dir = useDirection();

  const [profile, setProfile] = useState<ProfileTags | null>(null);
  const [claimed, setClaimed] = useState<ClaimedTag[]>([]);
  const [catalog, setCatalog] = useState<TagRow[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  // The tag being added, kept while its sheet slides away.
  const [claiming, setClaiming] = useState<TagRow | null>(null);
  const [adding, setAdding] = useState(false);
  const [value, setValue] = useState('');
  const [consent, setConsent] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const [p, mine, c] = await Promise.all([myTags(client), myClaimedTags(client), tagCatalog(client)]);
    if (!p.ok || !mine.ok || !c.ok) {
      setError((!p.ok && p.error) || (!mine.ok && mine.error) || (!c.ok ? c.error : null));
      return;
    }
    setProfile(p.data);
    setClaimed(mine.data.tags);
    setCatalog(c.data.tags);
  }, [client]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const startClaim = (tag: TagRow) => {
    setClaiming(tag);
    setValue('');
    setConsent(false);
    setAdding(true);
  };

  const submitClaim = useCallback(async () => {
    if (!claiming || busy) return;
    if (claiming.sensitive && !consent) {
      showNotice(t('tags.consentHelp'));
      return;
    }
    setBusy(true);
    const res = await claimTag(client, { key: claiming.key, value: value.trim() || undefined, consent: claiming.sensitive ? true : undefined });
    setBusy(false);
    if (!res.ok) {
      showNotice(t('tags.addFailed'));
      return;
    }
    setAdding(false);
    await load();
  }, [claiming, consent, value, busy, client, load, t]);

  // Shown or hidden at once; a refusal puts the switch back and says why.
  const showing = useIntents<string, boolean>(async (key, displayed) => {
    const res = await setTagDisplayed(client, key, displayed);
    if (res.ok) setClaimed((prev) => prev.map((tag) => (tag.key === key ? { ...tag, displayed } : tag)));
    return res;
  });
  const toggleDisplay = (key: string, displayed: boolean): void => {
    const stored = claimed.find((tag) => tag.key === key);
    if (stored) showing.want(key, displayed, stored.displayed);
  };

  const revoke = useCallback(
    (tag: ClaimedTag) => {
      Alert.alert(t('tags.remove'), t('tags.removeConfirm', { label: tagName(tag, t) }), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.remove'),
          style: 'destructive',
          onPress: async () => {
            // Gone as it is confirmed; a refusal puts it back and says why.
            setClaimed((list) => list.filter((one) => one.key !== tag.key));
            const res = await unclaimTag(client, tag.key);
            if (!res.ok) showNotice(describeError(res.error, t));
            await load();
          },
        },
      ]);
    },
    [client, load, t],
  );

  const header = <ScreenHeader title={t('tags.title')} onBack={onExit} browse />;

  const autos = profile ? profile.claimable.filter((t) => t.auto) : [];
  const toClaim = catalog ? claimableCatalog(catalog, claimed) : [];
  const toBuy = profile && catalog ? purchasableTags(catalog, profile.main) : [];

  return (
    <GradientBackground>
        {header}
      <View style={styles.screen}>
        <AsyncBoundary loading={profile === null} error={profile === null ? error : null} onRetry={() => void load()}>
          {() => profile == null ? null : (
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {/* main tag */}
            <Text style={[styles.section, { color: colors.textSecondary }]}>{t('tags.main')}</Text>
            {profile.main ? (
              <View style={[styles.chips, { flexDirection: dir.row }]}>
                <TagBadge label={tagName(profile.main, t)} tone="main" />
              </View>
            ) : (
              <Text style={[styles.hint, { color: colors.textSecondary }]}>{t('tags.noMain')}</Text>
            )}
            {toBuy.map((tag) => (
              <ClayButton key={tag.key} label={t('tags.getTag', { tag: tagName(tag, t) })} tone="primary" onPress={() => navigation.navigate('Shop')} style={styles.buyBtn} />
            ))}

            {/* auto tags */}
            {autos.length > 0 ? (
              <>
                <Text style={[styles.section, { color: colors.textSecondary }]}>{t('tags.automatic')}</Text>
                <View style={[styles.chips, { flexDirection: dir.row }]}>
                  {autos.map((tag) => (
                    <TagBadge key={tag.key} label={tagBadgeText(tag, t)} />
                  ))}
                </View>
              </>
            ) : null}

            {/* My claimed tags. */}
            <Text style={[styles.section, { color: colors.textSecondary }]}>{t('tags.yours')}</Text>
            {claimed.length === 0 ? (
              <EmptyState scene="hedgehog" title={t('tags.none')} part />
            ) : (
              claimed.map((stored) => ({ ...stored, displayed: showing.shown(stored.key, stored.displayed) })).map((tag) => (
                <View key={tag.key} style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
                  {/* The tag's name and text also toggle the switch: they are the bigger target. */}
                  <ToggleRow
                    label={t('tags.showOnProfile', { tag: tagName(tag, t) })}
                    hint={tag.sensitive ? t('tags.sensitive') : undefined}
                    value={tag.displayed}
                    onValueChange={(v) => toggleDisplay(tag.key, v)}
                    style={[styles.rowSwitch, { flexDirection: dir.row }]}
                  >
                    {(toggle) => (
                      <>
                        <View style={styles.rowMain}>
                          <TagBadge label={tagBadgeText(tag, t)} />
                          <Text style={[styles.sensitive, dir.text, { color: colors.textSecondary }]}>
                            {tag.displayed ? t('tags.shownOnProfile') : t('tags.hiddenStatus')}
                            {tag.sensitive ? ` · ${t('tags.sensitive')}` : ''}
                          </Text>
                        </View>
                        {toggle}
                      </>
                    )}
                  </ToggleRow>
                  {/* Removing a tag is a separate, spaced-out target so its reach does not overlap the switch that only hides it. */}
                  <Pressable
                    onPress={() => revoke(tag)}
                    accessibilityRole="button"
                    accessibilityLabel={t('tags.removeTag', { tag: tagName(tag, t) })}
                    style={({ pressed }) => [styles.remove, pressed && heldDim]}
                  >
                    <Icon name="close" size={20} color={colors.danger} />
                  </Pressable>
                </View>
              ))
            )}

            {/* claim new */}
            {toClaim.length > 0 ? (
              <>
                <Text style={[styles.section, { color: colors.textSecondary }]}>{t('tags.add')}</Text>
                {toClaim.map((tag) => (
                  <View key={tag.key} style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
                    <Text style={[styles.claimLabel, dir.text, { color: colors.textPrimary }]}>
                      {tagName(tag, t)}
                      {tag.sensitive ? <Text style={{ color: colors.textSecondary }}>{` · ${t('tags.sensitive')}`}</Text> : null}
                    </Text>
                    <ClayButton label={t('tags.claim')} tone="neutral" onPress={() => startClaim(tag)} />
                  </View>
                ))}
              </>
            ) : null}
          </ScrollView>
          )}
        </AsyncBoundary>
      </View>
      <BottomSheet
        visible={adding}
        onClose={() => setAdding(false)}
        title={claiming ? t('tags.addTitle', { tag: tagName(claiming, t) }) : undefined}
        dismissible={!busy}
        contentStyle={styles.sheet}
        testID="tag-sheet"
      >
        {claiming ? (
          <>
            <TextInput
              style={[styles.input, dir.own, { backgroundColor: colors.controlTrack, color: colors.textPrimary }]}
              accessibilityLabel={t('tags.addTitle', { tag: tagName(claiming, t) })}
              placeholder={t('tags.valuePlaceholder', { tag: tagName(claiming, t).toLocaleLowerCase() })}
              placeholderTextColor={colors.textSecondary}
              value={value}
              onChangeText={setValue}
              maxLength={60}
            />
            {claiming.sensitive ? (
              // The sentence is what is agreed to, so it turns the switch too, and names it to a screen reader.
              <ToggleRow label={t('tags.sensitiveConsent')} value={consent} onValueChange={setConsent} style={[styles.consentRow, { flexDirection: dir.row }]}>
                {(toggle) => (
                  <>
                    {toggle}
                    <Text style={[styles.consentText, dir.text, { color: colors.textSecondary }]}>{t('tags.sensitiveConsent')}</Text>
                  </>
                )}
              </ToggleRow>
            ) : null}
            <ClayButton
              label={t('tags.add')}
              // Adding: the button turns and takes no second press, and a screen reader is told what it is doing.
              accessibilityLabel={busy ? t('tags.adding') : undefined}
              busy={busy}
              tone="primary"
              onPress={submitClaim}
            />
          </>
        ) : null}
      </BottomSheet>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: spacing.lg },

  body: { paddingBottom: spacing.xxl, gap: spacing.sm },
  section: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, marginTop: spacing.md },
  hint: { fontSize: typography.sizes.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  buyBtn: { marginTop: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, padding: spacing.sm },
  rowSwitch: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rowMain: { flex: 1, gap: 2 },
  // A gap's width from the switch on whichever side it stands (the row's gap plus this padding), never a left margin.
  remove: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginHorizontal: spacing.xs },
  sensitive: { fontSize: typography.sizes.text },
  claimLabel: { flex: 1, fontSize: typography.sizes.text },
  sheet: { gap: spacing.md },
  input: { minHeight: MIN_TOUCH_TARGET, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: typography.sizes.text },
  consentRow: { alignItems: 'center', gap: spacing.sm },
  consentText: { flex: 1, fontSize: typography.sizes.text },
});
