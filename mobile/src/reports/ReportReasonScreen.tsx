import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Linking, StyleSheet, View } from 'react-native';
import { HELPLINE_URL, MAX_REPORT_NOTE_LEN, REPORT_CATEGORIES, type ReportCategory, type ReportReceipt } from '@kurda/shared';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { describeError } from '../api/errors';
import { useKept } from '../api/kept';
import { useIntents, useSayNotSaved } from '../api/optimistic';
import type { ApiError } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { quietPerson } from '../feed/quiet';
import { haptic } from '../feedback/haptics';
import { useLeaveGroup } from '../groups/api';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { BackButton } from '../navigation/BackButton';
import { useGameBack } from '../navigation/hardwareBack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { SettingsRow, SettingsSection, SettingsSwitch } from '../settings/list';
import { useBlocking } from '../social/blocks';
import { Alert } from '../theme/Alert';
import { display } from '../theme/fonts';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { KeyboardScrollView } from '../theme/KeyboardScrollView';
import { Text, TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { fileReport } from './api';
import { endReport, requestFor, type ReportAsk } from './ask';
import { useDirection } from './direction';
import { CATEGORY_LABEL } from './labels';

/**
 * Reporting, once the reason is chosen: where to find help first when someone may hurt themselves, then a note nobody
 * has to write, then thanks. The report cannot be taken back, so the thank-you closes with an ✕ and leads nowhere back:
 * `onDone` closes every page of the report.
 */
export function ReportReasonScreen({
  id,
  ask,
  why,
  onExit,
  onDone,
  onMine,
}: {
  id: string;
  ask: ReportAsk;
  why: ReportCategory;
  onExit: () => void;
  onDone: () => void;
  onMine: () => void;
}): React.JSX.Element {
  const [step, setStep] = useState<'help' | 'note'>(REPORT_CATEGORIES.find((c) => c.key === why)?.showsHelp ? 'help' : 'note');
  const [receipt, setReceipt] = useState<ReportReceipt | null>(null);
  useGameBack(receipt ? onDone : null);
  if (receipt) return <Thanks id={id} ask={ask} receipt={receipt} onDone={onDone} onMine={onMine} />;
  return (
    <GradientBackground>
      <ScreenHeader onBack={onExit} />
      {step === 'help' ? <HelpFirst onContinue={() => setStep('note')} /> : <NoteStep id={id} ask={ask} why={why} onSent={setReceipt} />}
    </GradientBackground>
  );
}

/** What a page says once it has changed in place, for a screen reader, whose focus does not move by itself. */
function useAnnounce(text: string): void {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility?.(text);
  }, [text]);
}

/** The room under a page's last thing: the home indicator or a phone's own button bar, and a step. */
const useFoot = (): number => useSafeAreaInsets().bottom + spacing.lg;

/** Help for whoever it is about, or for the reader, who may be the one at risk. The report goes on after it. */
function HelpFirst({ onContinue }: { onContinue: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const foot = useFoot();
  return (
    <KeyboardScrollView contentContainerStyle={[styles.page, { paddingBottom: foot }]} showsVerticalScrollIndicator={false}>
      <View style={styles.head}>
        <View style={[styles.disc, { backgroundColor: colors.accentSoft }]}>
          <Icon name="lifebuoy" size={32} color={colors.accentText} />
        </View>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('report.help.title')}
        </Text>
        <Text style={[styles.words, dir.text, { color: colors.textPrimary }]}>{t('report.help.body')}</Text>
      </View>
      <View style={styles.grow} />
      <ClayButton label={t('report.help.find')} tone="primary" size="large" icon="globe" onPress={() => void Linking.openURL(HELPLINE_URL)} />
      <ClayButton label={t('report.help.continue')} size="large" variant="outline" onPress={onContinue} />
    </KeyboardScrollView>
  );
}

function NoteStep({ id, ask, why, onSent }: { id: string; ask: ReportAsk; why: ReportCategory; onSent: (receipt: ReportReceipt) => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const foot = useFoot();
  // Going back for another reason keeps what was written.
  const [note, setNote] = useKept(`report-note:${id}`, '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const label = t('report.noteLabel');
  useAnnounce(label);

  const send = (): void => {
    if (busy) return;
    setBusy(true);
    setError(null);
    void fileReport(client, requestFor(ask.target, why, note)).then((res) => {
      setBusy(false);
      if (res.ok) onSent(res.data);
      else setError(reportErrorText(res.error, t));
    });
  };

  return (
    <KeyboardScrollView contentContainerStyle={[styles.page, { paddingBottom: foot }]} showsVerticalScrollIndicator={false}>
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
          {label}
        </Text>
        <Text style={[styles.words, styles.centre, { color: colors.textSecondary }]}>{t('report.chosen', { category: t(CATEGORY_LABEL[why]) })}</Text>
      </View>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={t('report.notePlaceholder')}
        placeholderTextColor={colors.textSecondary}
        multiline
        maxLength={MAX_REPORT_NOTE_LEN}
        accessibilityLabel={label}
        style={[styles.input, dir.own, { color: colors.textPrimary, backgroundColor: colors.glassFill }]}
      />
      {error ? (
        <Text style={[styles.words, dir.text, { color: colors.danger }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <ClayButton label={t('report.send')} tone="primary" size="large" busy={busy} onPress={send} />
    </KeyboardScrollView>
  );
}

/**
 * Thanks, who looks at it, and what helps at once: hearing nothing more of the person, or being out of the group. Each
 * is done at once and the server told after; a refusal takes it back and says why here, or wherever the reader is by then.
 */
function Thanks({ id, ask, receipt, onDone, onMine }: { id: string; ask: ReportAsk; receipt: ReportReceipt; onDone: () => void; onMine: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const foot = useFoot();
  const { blockable, leavable, post } = ask;
  const [blocked, setBlocked] = useState(false);
  const [left, setLeft] = useState(false);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = t('report.done.title');
  useAnnounce(heading);
  useEffect(() => {
    haptic('correct');
  }, []);
  useEffect(() => endReport(id, { blocked, left }), [id, blocked, left]);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  /** Puts back what was refused and says why, while this is still on the screen. */
  const saidHere = (refusal: ApiError, back: () => void): boolean => {
    if (!here.current) return false;
    back();
    setError(describeError(refusal, t));
    return true;
  };
  const say = useSayNotSaved();
  const setBlock = useBlocking((refusal, still) => saidHere(refusal, () => setBlocked(still)));
  const leaveNow = useLeaveGroup((refusal) => saidHere(refusal, () => setLeft(false)));
  const muting = useIntents<string, boolean>((userId, on) => quietPerson(client, 'mute', userId, on), {
    failed: (refusal, _userId, still) => {
      if (!saidHere(refusal, () => setMuted(still))) say(refusal);
    },
  });

  const block = (on: boolean): void => {
    if (!blockable) return;
    const change = (): void => {
      setError(null);
      setBlocked(on);
      setBlock(blockable.userId, on);
    };
    if (!on) {
      change();
      return;
    }
    // Asked first, as everywhere else: a block hides them from the reader at once and ends what they shared.
    Alert.alert(blockable.name ? t('moderation.blockWhoTitle', { name: blockable.name }) : t('moderation.blockThemTitle'), t('moderation.blockNote'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('moderation.block'), style: 'destructive', onPress: change },
    ]);
  };
  const mute = (on: boolean): void => {
    if (!post) return;
    setError(null);
    setMuted(on);
    muting.want(post.authorId, on, !on);
  };
  const leave = (): void => {
    if (!leavable || left) return;
    setError(null);
    setLeft(true);
    leaveNow(leavable.groupId);
  };

  return (
    <GradientBackground>
      <ScreenHeader right={<BackButton kind="close" onPress={onDone} />} />
      <KeyboardScrollView testID="report-thanks" contentContainerStyle={styles.thanks} showsVerticalScrollIndicator={false}>
        <View style={[styles.head, styles.gutter]}>
          <View style={[styles.disc, { backgroundColor: colors.accent }]}>
            <Icon name="check" size={32} weight="bold" color={colors.textOnAccent} />
          </View>
          <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
            {heading}
          </Text>
          <Text style={[styles.words, styles.centre, { color: colors.textSecondary }]}>{t(receipt.deduped ? 'report.done.deduped' : 'report.next.body')}</Text>
        </View>
        <SettingsSection first>
          {receipt.help ? (
            <SettingsRow icon="lifebuoy" title={t('report.help.find')} onPress={() => void Linking.openURL(receipt.help?.url ?? HELPLINE_URL)} />
          ) : null}
          <SettingsRow icon="flag" title={t('reports.title')} onPress={onMine} />
        </SettingsSection>
        {post?.authorName || blockable || leavable ? (
          <SettingsSection>
            {post?.authorName ? <SettingsSwitch icon="mute" title={t('feed.muteWho', { name: post.authorName })} value={muted} onValueChange={mute} /> : null}
            {blockable ? (
              <SettingsSwitch
                icon="block"
                title={blockable.name ? t('report.done.block', { name: blockable.name }) : t('report.done.blockThem')}
                value={blocked}
                onValueChange={block}
              />
            ) : null}
            {leavable ? (
              <SettingsRow
                icon={left ? 'check' : 'sign-out'}
                title={left ? t('report.done.left') : t('groups.leave', { group: leavable.name })}
                onPress={left ? undefined : leave}
                opens={false}
              />
            ) : null}
          </SettingsSection>
        ) : null}
        {error ? (
          <Text style={[styles.words, styles.error, dir.text, { color: colors.danger }]} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
      </KeyboardScrollView>
      <View style={[styles.gutter, { paddingTop: spacing.sm, paddingBottom: foot }]}>
        <ClayButton label={t('common.done')} tone="primary" size="large" onPress={onDone} />
      </View>
    </GradientBackground>
  );
}

/** The report's own refusals in plain words; anything else as every screen says it. */
function reportErrorText(error: ApiError, t: (key: TranslationKey, vars?: Record<string, string | number>) => string): string {
  if (error.code === 'REPORT_LIMIT') return t('report.error.limit');
  if (error.code === 'TARGET_NOT_FOUND') return t('report.error.gone');
  if (error.code === 'SELF_REPORT') return t('report.error.self');
  return describeError(error, t);
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: layout.gutter, gap: spacing.ms },
  thanks: { flexGrow: 1, paddingBottom: spacing.lg },
  gutter: { paddingHorizontal: layout.gutter },
  grow: { flex: 1 },
  head: { alignItems: 'center', gap: spacing.ms, paddingTop: spacing.sm, paddingBottom: spacing.md },
  disc: { width: 64, height: 64, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  title: { ...display(typography.sizes.title), textAlign: 'center', paddingHorizontal: spacing.sm },
  words: { fontSize: typography.sizes.text, lineHeight: 23 },
  centre: { textAlign: 'center' },
  error: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm },
  input: { minHeight: 140, textAlignVertical: 'top', borderRadius: radii.lg, padding: spacing.md, fontSize: typography.sizes.text, lineHeight: 23 },
});
