/**
 * A unit's download, under its heading on the lesson road: download it, watch it come in, see it kept, or bring it up
 * to date after the road changed a lesson. Asking first fetches the unit's lessons, which say how much room it takes,
 * and the download is made only once that is agreed. Someone who is not a member sees, under the unit they are in now
 * and only where Hevalo+ may be offered, one calm line that it comes with Hevalo+.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { OFFLINE_MAX_UNITS, type OfflineUnit } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { describeError } from '../api/errors';
import { plusOfferAllowed } from '../gifts/nudges';
import { formatNumber, formatSize } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { Loading } from '../theme/Loading';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useOffline } from './OfflineContext';

/** The sheet that asks before a download: the size once the lessons arrive, or why it cannot be made. */
type Asking = { kind: 'full' } | { kind: 'sizing' } | { kind: 'ready'; pack: OfflineUnit } | { kind: 'failed'; message: string };

export function UnitDownload({
  unitId,
  title,
  lessonIds,
  current,
}: {
  unitId: string;
  title: string;
  /** the lessons the road has for the unit now, to tell a kept download that is out of date */
  lessonIds: readonly string[];
  /** the unit the learner is in now, the only one a non-member is told about */
  current: boolean;
}): React.JSX.Element | null {
  const offline = useOffline();
  const { user } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const [asking, setAsking] = useState<Asking | null>(null);
  const [stopped, setStopped] = useState(false);

  if (!offline?.supported || lessonIds.length === 0) return null;
  if (!offline.member) {
    if (!current || !plusOfferAllowed(user)) return null;
    return <Line icon="lock" words={t('offline.locked')} tint={colors.textSecondary} onPress={() => navigation.navigate('Plus', { from: 'offline' })} testID="unit-download-locked" />;
  }

  const state = offline.stateOf(unitId, lessonIds);
  const ask = (): void => {
    const replacing = offline.units.some((u) => u.unitId === unitId);
    if (!replacing && offline.units.length >= OFFLINE_MAX_UNITS) {
      setAsking({ kind: 'full' });
      return;
    }
    setAsking({ kind: 'sizing' });
    void offline.prepare(unitId).then((res) => setAsking(res.ok ? { kind: 'ready', pack: res.data } : { kind: 'failed', message: describeError(res.error, t) }));
  };
  const start = (pack: OfflineUnit): void => {
    setAsking(null);
    setStopped(false);
    void offline.download(pack).then((whole) => setStopped(!whole));
  };

  let line: React.JSX.Element;
  if (state.kind === 'downloading') {
    const percent = Math.round(state.share * 100);
    line = (
      <View style={styles.going} accessible accessibilityRole="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} testID="unit-download-progress">
        <Text style={[styles.words, dir.text, { color: colors.textSecondary }]}>{t('offline.downloading', { percent: formatNumber(percent, locale) })}</Text>
        <View style={[styles.track, { backgroundColor: colors.meterTrack }]}>
          <View style={[styles.fill, { width: `${percent}%`, backgroundColor: colors.accent }, dir.rtl && styles.fillEnd]} />
        </View>
      </View>
    );
  } else if (state.kind === 'kept') {
    line = <Line icon="check" words={t('offline.kept')} tint={colors.textSecondary} onPress={() => navigation.navigate('Downloads')} testID="unit-download-kept" />;
  } else if (state.kind === 'outdated') {
    line = <Line icon="download" words={t('offline.update')} tint={colors.accentText} onPress={ask} testID="unit-download-update" />;
  } else if (state.kind === 'stopped' || stopped) {
    line = <Line icon="alert" words={t('offline.stopped')} tint={colors.textSecondary} onPress={() => void offline.resume(unitId).then((whole) => setStopped(!whole))} testID="unit-download-stopped" />;
  } else {
    line = <Line icon="download" words={t('offline.download')} tint={colors.accentText} onPress={ask} testID="unit-download" />;
  }

  const sheetKey: TranslationKey = state.kind === 'outdated' ? 'offline.ask.update' : 'offline.ask.title';
  return (
    <>
      {line}
      <BottomSheet visible={asking !== null} onClose={() => setAsking(null)} title={t(sheetKey, { unit: title })} testID="unit-download-sheet">
        {asking?.kind === 'full' ? (
          <>
            <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('offline.full', { count: formatNumber(OFFLINE_MAX_UNITS, locale) })}</Text>
            <ClayButton
              label={t('offline.downloads')}
              tone="primary"
              onPress={() => {
                setAsking(null);
                navigation.navigate('Downloads');
              }}
            />
          </>
        ) : asking?.kind === 'sizing' ? (
          <Loading style={styles.sizing} />
        ) : asking?.kind === 'failed' ? (
          <>
            <Text style={[styles.body, dir.text, { color: colors.textSecondary }]} accessibilityRole="alert">
              {asking.message}
            </Text>
            <ClayButton label={t('common.close')} onPress={() => setAsking(null)} />
          </>
        ) : asking?.kind === 'ready' ? (
          <>
            <Text style={[styles.body, dir.text, { color: colors.textPrimary }]}>{t('offline.ask.size', { size: formatSize(asking.pack.bytes, locale) })}</Text>
            <Text style={[styles.body, dir.text, { color: colors.textSecondary }]}>{t('offline.ask.limit', { count: formatNumber(OFFLINE_MAX_UNITS, locale) })}</Text>
            <View style={styles.actions}>
              <ClayButton label={t('offline.ask.go')} tone="primary" onPress={() => start(asking.pack)} />
              <ClayButton label={t('common.cancel')} variant="outline" onPress={() => setAsking(null)} />
            </View>
          </>
        ) : null}
      </BottomSheet>
    </>
  );
}

/** One quiet line under the heading: a glyph and its words, pressed as one. */
function Line({ icon, words, tint, onPress, testID }: { icon: IconName; words: string; tint: string; onPress: () => void; testID: string }): React.JSX.Element {
  const dir = useDirection();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={words}
      testID={testID}
      style={({ pressed }) => [styles.line, { flexDirection: dir.row, opacity: pressed ? pressedDim : 1 }]}
    >
      <Icon name={icon} size={18} color={tint} grows />
      <Text style={[styles.words, dir.text, { color: tint }]}>{words}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { alignSelf: 'center', alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs, marginTop: spacing.xs },
  words: { fontSize: typography.sizes.text },
  going: { alignSelf: 'center', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs, minWidth: 180 },
  track: { alignSelf: 'stretch', height: 6, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: 6, borderRadius: radii.pill },
  fillEnd: { alignSelf: 'flex-end' },
  body: { fontSize: typography.sizes.text, lineHeight: 23 },
  actions: { gap: spacing.sm, marginTop: spacing.xs },
  sizing: { marginVertical: spacing.lg },
});
