import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { JointPerson, PostTag, ReplyRule } from '@kurda/shared';
import { ReplyRuleChip, ReplyRuleSheet } from '../composer/ReplyRule';
import { TagsChip, TagsSheet } from '../composer/TagPicker';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { shownName } from '../social/format';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, spacing, typography } from '../theme/tokens';

/** What stands in the tools' place once somebody is done: the way back, and for whoever started it the post going up. */

export function ReadyPanel({ starter, busy, onBack }: { starter: string; busy: boolean; onBack: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={styles.panel} testID="joint-ready-panel">
      <View style={[styles.line, { flexDirection: dir.row }]} accessibilityLiveRegion="polite">
        <Icon name="check-circle-fill" size={28} color={colors.success} />
        <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.text, dir.text, { color: colors.textPrimary }]}>
          {t('joint.ready.said', { name: starter })}
        </Text>
      </View>
      <ClayButton label={t('joint.ready.back')} onPress={onBack} disabled={busy} variant="outline" size="large" testID="joint-ready-back" />
    </View>
  );
}

export function PostPanel({
  waitingFor,
  tags,
  onTags,
  rule,
  onRule,
  busy,
  onPost,
  onBack,
}: {
  /** Who has something on it and is not done. */
  waitingFor: readonly JointPerson[];
  tags: readonly PostTag[];
  onTags: (tags: PostTag[]) => void;
  rule: ReplyRule;
  onRule: (rule: ReplyRule) => void;
  busy: boolean;
  onPost: () => void;
  onBack: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [up, setUp] = useState<'tags' | 'rule' | null>(null);
  const waits = waitingFor.length > 0;
  return (
    <View style={styles.panel} testID="joint-post-panel">
      {waits ? (
        <View style={[styles.line, { flexDirection: dir.row }]} accessibilityLiveRegion="polite">
          <Icon name="clock" size={24} color={colors.textSecondary} />
          <Text maxFontSizeMultiplier={fontScaleCap.page} style={[styles.text, dir.text, { color: colors.textPrimary }]} testID="joint-waits">
            {t('joint.post.waits', { names: waitingFor.map(shownName).join(', ') })}
          </Text>
        </View>
      ) : null}
      <View style={[styles.chips, { flexDirection: dir.row }]}>
        <ReplyRuleChip rule={rule} onPress={() => setUp('rule')} />
        <TagsChip tags={tags} onPress={() => setUp('tags')} />
      </View>
      <View style={[styles.ends, { flexDirection: dir.row }]}>
        <View style={styles.end}>
          <ClayButton label={t('joint.ready.back')} onPress={onBack} disabled={busy} variant="outline" size="large" testID="joint-post-back" />
        </View>
        <View style={styles.end}>
          <ClayButton label={t('composer.publish')} onPress={onPost} disabled={busy || waits} tone="primary" size="large" testID="joint-post-go" />
        </View>
      </View>
      <TagsSheet visible={up === 'tags'} value={tags} onChange={onTags} onClose={() => setUp(null)} />
      <ReplyRuleSheet visible={up === 'rule'} value={rule} onChange={onRule} onClose={() => setUp(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: layout.gutter, paddingTop: spacing.xs, gap: spacing.ms },
  line: { alignItems: 'center', gap: spacing.ms },
  text: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
  chips: { alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  // Side by side while both fit whole, otherwise one under the other.
  ends: { flexWrap: 'wrap', gap: spacing.ms },
  end: { flexGrow: 1 },
});
