import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FlatList } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import type { MyReport } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { ApiError } from '../api/types';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { EmptyState } from '../theme/EmptyState';
import { usePullRefresh } from '../net/usePullRefresh';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeProvider';
import { GlassCard, GradientBackground } from '../theme/glass';
import { Icon, type IconName } from '../theme/Icon';
import { KEYBOARD_INSETS, KeyboardRoom } from '../theme/KeyboardScrollView';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { myReports } from './api';
import { AppealForm } from './AppealForm';
import { useDirection } from './direction';
import { CATEGORY_LABEL, REPORT_STATUS_LABEL, TARGET_LABEL } from './labels';
import { formatDay } from './sendErrors';
import { heldDim } from '../theme/MotionParts';

/**
 * My reports: everything you reported and what became of it. The receipt shows at once ("Waiting for review"), then the
 * outcome: "We took action" with no word about what (that is the other person's), or "it doesn't break our rules", with
 * a way to ask for a second look, once.
 */
export function MyReportsScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t } = useI18n();
  const [reports, setReports] = useState<MyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    return myReports(client).then((res) => {
      setLoading(false);
      if (res.ok) {
        setReports(res.data.reports);
        setError(null);
      } else setError(res.error);
    });
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);
  // Pulled down, the reports are read again: an outcome may have come since.
  const pull = usePullRefresh(load);

  return (
    <GradientBackground>
      <ScreenHeader title={t('reports.title')} onBack={onExit} />
      <AsyncBoundary
        loading={loading && reports.length === 0}
        error={reports.length === 0 ? error : null}
        isEmpty={reports.length === 0}
        empty={<EmptyState scene="cat" title={t('reports.empty')} body={t('reports.emptyBody')} />}
        onRetry={load}
      >
        <KeyboardRoom>
          <FlatList
            data={reports}
            keyExtractor={(r) => r.id}
            contentContainerStyle={styles.list}
            refreshControl={pull}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets={KEYBOARD_INSETS}
            renderItem={({ item }) => <ReportRow report={item} />}
          />
        </KeyboardRoom>
      </AsyncBoundary>
    </GradientBackground>
  );
}

const STATUS_ICON: Record<MyReport['status'], IconName> = {
  open: 'flag',
  actioned: 'check',
  no_violation: 'shield',
};

function ReportRow({ report }: { report: MyReport }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const [asking, setAsking] = useState(false);
  const [filed, setFiled] = useState(false);
  const what = report.targetLabel ?? t(TARGET_LABEL[report.targetType]);
  const statusColor = report.status === 'actioned' ? colors.success : colors.textSecondary;

  return (
    <GlassCard style={styles.card}>
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Text style={[styles.what, report.targetLabel ? dir.free : dir.text, { color: colors.textPrimary }]} numberOfLines={1}>
          {what}
        </Text>
        <Text style={[styles.date, { color: colors.textSecondary }]}>
          {t('reports.reported', { date: formatDay(report.createdAt, locale) })}
        </Text>
      </View>
      <Text style={[styles.category, dir.text, { color: colors.textSecondary }]}>{t(CATEGORY_LABEL[report.category])}</Text>
      <View style={[styles.status, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]}>
        <Icon name={STATUS_ICON[report.status]} size={18} color={statusColor} grows />
        <Text style={[styles.statusText, dir.text, { color: colors.textPrimary }]}>{t(REPORT_STATUS_LABEL[report.status])}</Text>
      </View>
      {filed ? (
        <Text style={[styles.note, dir.text, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
          {t('appeal.sent')}
        </Text>
      ) : report.canAppeal && report.caseId ? (
        asking ? (
          <AppealForm client={client} subject={{ caseId: report.caseId }} onFiled={() => setFiled(true)} />
        ) : (
          <Pressable onPress={() => setAsking(true)} accessibilityRole="button" style={({ pressed }) => [styles.ask, pressed && heldDim]}>
            <Text style={[styles.askText, dir.text, { color: colors.primary }]}>{t('reports.askSecondLook')}</Text>
          </Pressable>
        )
      ) : null}
    </GlassCard>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, paddingBottom: spacing.lg, gap: spacing.md },
  card: {},
  head: { alignItems: 'baseline', gap: spacing.sm },
  what: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  date: { fontSize: typography.sizes.text },
  category: { fontSize: typography.sizes.text, marginTop: 2 },
  status: {
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
  },
  statusText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 21 },
  note: { fontSize: typography.sizes.text, marginTop: spacing.sm },
  ask: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  askText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
