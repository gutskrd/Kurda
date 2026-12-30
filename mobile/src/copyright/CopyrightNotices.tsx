import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { PROVIDER, type MyCopyrightNotice } from '@kurda/shared';
import { useFocusRead } from '../api/focusRead';
import { useAuth } from '../auth/AuthContext';
import { isKnownAdult } from '../gifts/nudges';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { writeTo } from '../legal/links';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { formatDay } from '../reports/sendErrors';
import { ClayButton, GlassCard } from '../theme/glass';
import { sectionLabel } from '../theme/fonts';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { myCopyrightNotices } from './api';

const STATUS: Record<MyCopyrightNotice['status'], TranslationKey> = {
  actioned: 'counter.status.actioned',
  countered: 'counter.status.countered',
};

/**
 * On Account standing: what was taken down after a copyright notice, each with its counter-notice (DMCA §512(g)) while
 * there is time. Nothing shows for somebody without one, and a list that could not be read is left out, since the
 * decision above still offers its review.
 */
export function CopyrightNotices(): React.JSX.Element | null {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [notices, setNotices] = useState<MyCopyrightNotice[]>([]);
  // Read again each time the page comes back, so one just answered says so.
  useFocusRead(
    useCallback(
      async (live) => {
        const res = await myCopyrightNotices(client);
        if (res.ok && live()) setNotices(res.data.notices);
        return res.ok;
      },
      [client],
    ),
  );
  if (notices.length === 0) return null;
  // The copy with a home address goes to somebody nobody has checked, so the server takes one from known adults only.
  const guardian = !isKnownAdult(user);
  return (
    <>
      <Text style={[styles.section, dir.text, { color: colors.textSecondary }]}>{t('settings.copyright.title')}</Text>
      {guardian && notices.some((n) => n.canCounter) ? (
        <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('counter.guardianWhy')}</Text>
      ) : null}
      {notices.map((notice) => (
        <NoticeCard key={notice.id} notice={notice} guardian={guardian} />
      ))}
    </>
  );
}

function NoticeCard({ notice, guardian }: { notice: MyCopyrightNotice; guardian: boolean }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const facts: Array<[TranslationKey, string]> = [
    ['counter.claimant', notice.claimant],
    ['counter.work', notice.work],
    ...(notice.decidedAt ? [['counter.decided', formatDay(notice.decidedAt, locale)] as [TranslationKey, string]] : []),
  ];
  const line = (text: string): React.JSX.Element => <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{text}</Text>;
  const until = notice.counterDeadline ? line(t('counter.until', { date: formatDay(notice.counterDeadline, locale) })) : null;
  return (
    <GlassCard>
      <View style={styles.card} testID={`copyright-notice-${notice.id}`}>
        <Text style={[styles.status, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
          {t(STATUS[notice.status])}
        </Text>
        {line(notice.reference)}
        {facts.map(([key, value]) => (
          <View key={key}>
            {line(t(key))}
            <Text style={[styles.line, dir.free, { color: colors.textPrimary }]}>{value}</Text>
          </View>
        ))}
        {notice.counterNotice ? (
          line(t('counter.sentOn', { date: formatDay(notice.counterNotice.createdAt, locale) }))
        ) : !notice.canCounter ? (
          line(t('counter.closed'))
        ) : guardian ? (
          <>
            {line(t('counter.guardianHow', { reference: notice.reference }))}
            <ClayButton label={PROVIDER.copyrightEmail} icon="mail" variant="outline" onPress={() => void writeTo(PROVIDER.copyrightEmail, t)} testID="counter-email" />
            {until}
          </>
        ) : (
          <>
            <ClayButton label={t('counter.start')} variant="outline" onPress={() => navigation.navigate('CounterNotice', { id: notice.id })} testID="counter-start" />
            {until}
          </>
        )}
      </View>
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  section: { ...sectionLabel, marginTop: spacing.sm },
  card: { gap: spacing.sm },
  status: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text, lineHeight: 21 },
});
