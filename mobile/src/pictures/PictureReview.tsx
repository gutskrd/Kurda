import { useRef, useState } from 'react';
import { Linking, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Picture } from '../theme/Picture';
import { Text, TextInput } from '../theme/Text';
import { HELPLINE_URL, PICTURE_REVIEW_NOTE_MAX, type PendingPicture, type PictureRejection } from '@kurda/shared';
import { keep, useKept } from '../api/kept';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useOpenLegal } from '../legal/links';
import type { TranslationKey } from '../i18n/translations';
import { useOfflineLine } from '../net/saysOffline';
import { useDirection } from '../reports/direction';
import { BottomSheet, SheetScrollView } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { SheetSlot } from '../theme/SheetSlot';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useLargeText } from '../a11y/useFontScale';
import { REFUSAL_KEY, askForReview, askOutcome } from './review';

/**
 * What the owner sees while a picture is checked: why one was refused, with the helpline after a self-harm refusal and
 * a way to ask a person to look again; and, for one held, a calm "being checked" mark and what it means. Said in the
 * same quiet tone everywhere, since nothing here is a mistake made just now.
 */

/**
 * Why, and that nobody but the automatic check has looked. A refusal that names no reason leads to the rules instead,
 * so it is never only a no.
 */
function Why({ rejection }: { rejection: PictureRejection }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const openLegal = useOpenLegal();
  return (
    <>
      <Text style={[styles.text, dir.text, { color: colors.textPrimary }]}>{t(REFUSAL_KEY[rejection.reason])}</Text>
      {rejection.decidedBy === 'automatic' ? (
        <Text style={[styles.text, dir.text, { color: colors.textSecondary }]}>{t('picture.automatic')}</Text>
      ) : null}
      {rejection.reason === 'other' ? (
        <PressableScale
          onPress={() => openLegal('rules')}
          accessibilityRole="link"
          style={[styles.rules, { alignSelf: dir.rtl ? 'flex-end' : 'flex-start' }]}
          testID="picture-rules"
        >
          <Text style={[styles.helpText, { color: colors.primary }]}>{t('picture.rules')}</Text>
        </PressableScale>
      ) : null}
    </>
  );
}

/** Where somebody who may be hurting themselves finds a person to talk to. */
function Helpline(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <PressableScale
      onPress={() => void Linking.openURL(HELPLINE_URL)}
      accessibilityRole="link"
      style={[styles.help, { flexDirection: dir.row, backgroundColor: colors.successFill }]}
      testID="picture-helpline"
    >
      <Icon name="lifebuoy" size={18} color={colors.success} grows />
      <Text style={[styles.helpText, { color: colors.textPrimary }]}>{t('report.help.find')}</Text>
    </PressableScale>
  );
}

/**
 * A refused picture, said in place: the reason's sentence, the helpline where it may help, and "Ask a person to check"
 * when the server allows it, which opens a small sheet for an optional note. Once asked, the promise takes the button's
 * place.
 */
export function PictureRefusal({
  rejection,
  label,
  style,
  testID,
}: {
  rejection: PictureRejection;
  /** Which picture this is about, where there are several. */
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [asking, setAsking] = useState(false);
  const [answered, setAnswered] = useState(rejection.asked ? t('picture.ask.already') : null);
  const start = dir.rtl ? 'flex-end' : 'flex-start';
  const helpline = rejection.reason === 'self_harm';
  return (
    <View style={[styles.refusal, { backgroundColor: colors.controlTrack }, style]} accessibilityLiveRegion="polite" testID={testID}>
      <View style={[styles.row, { flexDirection: dir.row }]}>
        <Icon name="shield" size={18} color={colors.textSecondary} />
        <View style={styles.flex}>
          {label ? <Text style={[styles.label, dir.text, { color: colors.textSecondary }]}>{label}</Text> : null}
          <Why rejection={rejection} />
        </View>
      </View>
      {helpline || answered || rejection.reviewId ? (
        // Under the words, past the icon, on the side they start from.
        <View style={[styles.next, { alignItems: start }, dir.rtl ? { paddingRight: TEXT_INSET } : { paddingLeft: TEXT_INSET }]}>
          {helpline ? <Helpline /> : null}
          {answered ? (
            <Text style={[styles.text, dir.text, { color: colors.textSecondary }]} testID="picture-asked">
              {answered}
            </Text>
          ) : rejection.reviewId ? (
            <ClayButton label={t('picture.ask.button')} variant="outline" tone="primary" onPress={() => setAsking(true)} testID="picture-ask" />
          ) : null}
        </View>
      ) : null}
      <SheetSlot>
        {asking && rejection.reviewId ? (
          <AskPersonSheet
            reviewId={rejection.reviewId}
            onClose={() => setAsking(false)}
            onDone={(text) => {
              setAsking(false);
              setAnswered(text);
            }}
          />
        ) : null}
      </SheetSlot>
    </View>
  );
}

/** What a photo was refused with, and the photo itself as the phone has it. */
export interface RefusedPhoto {
  rejection: PictureRejection;
  uri: string;
}

/**
 * A new profile or group photo the check refused, said in a sheet over the page: it was just chosen, so what became of
 * it is not left to be found further down. The photo, why, and two ways on: another photo, or a person to look at this
 * one, asked in the same sheet. `onAnother` opens the phone's pictures once the sheet has gone.
 */
export function PhotoRefused({ photo, onClose, onAnother }: { photo: RefusedPhoto | null; onClose: () => void; onAnother: () => void }): React.JSX.Element {
  const again = useRef(false);
  return (
    <SheetSlot
      onGone={() => {
        if (!again.current) return;
        again.current = false;
        onAnother();
      }}
    >
      {photo ? (
        <PhotoRefusedSheet
          {...photo}
          onClose={onClose}
          onAnother={() => {
            again.current = true;
            onClose();
          }}
        />
      ) : null}
    </SheetSlot>
  );
}

function PhotoRefusedSheet({ rejection, uri, onClose, onAnother }: RefusedPhoto & { onClose: () => void; onAnother: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [answered, setAnswered] = useState(rejection.asked ? t('picture.ask.already') : null);
  // Letters twice their size need the room: the photo steps aside, and the reason stands before the second way on.
  const large = useLargeText();
  if (asking && rejection.reviewId) {
    return (
      <BottomSheet visible onClose={onClose} dismissible={!busy} title={t('picture.ask.button')} contentStyle={styles.sheetScroller} testID="photo-refused">
        <AskPersonForm
          reviewId={rejection.reviewId}
          onBusy={setBusy}
          onDone={(text) => {
            setAsking(false);
            setAnswered(text);
          }}
        />
      </BottomSheet>
    );
  }
  const ask =
    rejection.reviewId && !answered ? (
      <ClayButton label={t('picture.ask.button')} variant="outline" tone="primary" onPress={() => setAsking(true)} testID="picture-ask" />
    ) : null;
  return (
    <BottomSheet visible onClose={onClose} title={t('profile.photoFailed')} testID="photo-refused">
      <SheetScrollView style={styles.refused} contentContainerStyle={styles.refusedWords}>
        {large ? null : (
          <View style={[styles.refusedFace, { alignSelf: dir.rtl ? 'flex-end' : 'flex-start' }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <Picture uri={uri} style={styles.refusedPhoto} />
            <View style={[styles.refusedMark, dir.rtl ? { left: 0 } : { right: 0 }, { backgroundColor: colors.danger, borderColor: colors.surface }]}>
              <Icon name="close" size={14} color={colors.surface} />
            </View>
          </View>
        )}
        <Why rejection={rejection} />
        {rejection.reason === 'self_harm' ? <Helpline /> : null}
        {answered ? (
          <Text style={[styles.text, dir.text, { color: colors.textPrimary }]} accessibilityLiveRegion="polite" testID="picture-asked">
            {answered}
          </Text>
        ) : null}
        {large ? ask : null}
      </SheetScrollView>
      <View style={styles.refusedNext}>
        <ClayButton label={t('picture.another')} tone="primary" onPress={onAnother} testID="photo-another" />
        {large ? null : ask}
      </View>
    </BottomSheet>
  );
}

/** The small sheet behind "Ask a person to check". */
function AskPersonSheet({ reviewId, onClose, onDone }: { reviewId: string; onClose: () => void; onDone: (text: string) => void }): React.JSX.Element {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return (
    <BottomSheet visible onClose={onClose} dismissible={!busy} title={t('picture.ask.button')} contentStyle={styles.sheetScroller} testID="picture-ask-sheet">
      <AskPersonForm reviewId={reviewId} onBusy={setBusy} onDone={onDone} />
    </BottomSheet>
  );
}

/** An optional note to the person who will look, and Send. A failure is said under the note, which stays. */
function AskPersonForm({ reviewId, onBusy, onDone }: { reviewId: string; onBusy: (busy: boolean) => void; onDone: (text: string) => void }): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  // Still there after a look elsewhere.
  const written = `picture-ask:${reviewId}`;
  const [note, setNote] = useKept(written, '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useOfflineLine(error);
  const label = t('picture.ask.note');
  const send = async (): Promise<void> => {
    setBusy(true);
    onBusy(true);
    setError(null);
    const outcome = askOutcome(await askForReview(client, reviewId, note), t);
    setBusy(false);
    onBusy(false);
    if (outcome.done) {
      keep(written, '');
      onDone(outcome.text);
    } else setError(outcome.text);
  };
  return (
    <SheetScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetBody}>
      <Text style={[styles.label, dir.text, { color: colors.textSecondary }]}>{label}</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        maxLength={PICTURE_REVIEW_NOTE_MAX}
        multiline
        textAlignVertical="top"
        accessibilityLabel={label}
        style={[styles.note, dir.own, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
        testID="picture-ask-note"
      />
      {error ? (
        <Text style={[styles.text, dir.text, { color: colors.danger }]} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      <ClayButton label={t('appeal.send')} tone="primary" busy={busy} onPress={() => void send()} testID="picture-ask-send" />
    </SheetScrollView>
  );
}

/** The quiet mark on something of yours that waits for a person: a clock and "Being checked". */
export function HeldChip({ style }: { style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const { t } = useI18n();
  return (
    <View style={[styles.chip, { flexDirection: dir.row, backgroundColor: colors.controlTrack, alignSelf: dir.rtl ? 'flex-end' : 'flex-start' }, style]}>
      <Icon name="clock" size={14} color={colors.textSecondary} grows />
      <Text style={[styles.chipText, { color: colors.textPrimary }]}>{t('picture.held.chip')}</Text>
    </View>
  );
}

/** A held post or letter as its owner sees it: the chip, and who can see it until a person has looked. */
export function HeldNote({ body = 'picture.held.body', style, testID }: { body?: TranslationKey; style?: StyleProp<ViewStyle>; testID?: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.held, style]} testID={testID}>
      <HeldChip />
      <Text style={[styles.text, dir.text, { color: colors.textSecondary }]}>{t(body)}</Text>
    </View>
  );
}

/**
 * A new profile or group photo waiting for a person, on its owner's own screens: the photo small, beside who sees which
 * meanwhile. Its private link lasts minutes, so a picture that no longer opens leaves the words alone.
 */
export function PendingPhoto({ pending, body, testID }: { pending: PendingPicture | null; body: TranslationKey; testID?: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [broken, setBroken] = useState(false);
  return (
    <View style={[styles.pending, { flexDirection: dir.row, backgroundColor: colors.controlTrack }]} testID={testID}>
      {broken || !pending ? null : (
        <Picture
          uri={pending.url}
          onError={() => setBroken(true)}
          style={[styles.pendingPhoto, { backgroundColor: colors.separator }]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={t('picture.held.chip')}
        />
      )}
      <View style={styles.flex}>
        <HeldChip />
        <Text style={[styles.text, dir.text, { color: colors.textSecondary }]}>{t(body)}</Text>
      </View>
    </View>
  );
}

const PENDING = 48;
const REFUSED = 72;
/** The icon's width and the gap after it: what follows the words lines up with them. */
const TEXT_INSET = 18 + spacing.sm;

const styles = StyleSheet.create({
  flex: { flex: 1, gap: spacing.xs },
  refusal: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.md },
  row: { alignItems: 'flex-start', gap: spacing.sm },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  text: { fontSize: typography.sizes.text, lineHeight: 21 },
  next: { gap: spacing.sm },
  help: { alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET, paddingHorizontal: spacing.md, borderRadius: radii.pill },
  helpText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  rules: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  refused: { flexGrow: 0 },
  refusedWords: { gap: spacing.xs, paddingBottom: spacing.sm },
  refusedPhoto: { width: REFUSED, height: REFUSED, borderRadius: REFUSED / 2 },
  refusedMark: { position: 'absolute', bottom: 0, width: 26, height: 26, borderRadius: radii.pill, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  refusedFace: { marginBottom: spacing.xs },
  refusedNext: { gap: spacing.sm },
  // The ScrollView keeps the gutter, so the note scrolls edge to edge while the keyboard is up.
  sheetScroller: { paddingHorizontal: 0 },
  sheetBody: { paddingHorizontal: layout.gutter, paddingBottom: spacing.sm, gap: spacing.sm },
  note: { minHeight: 96, maxHeight: 180, borderRadius: radii.md, padding: spacing.md, fontSize: typography.sizes.text },
  chip: { alignItems: 'center', gap: 5, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.pill },
  chipText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  held: { gap: spacing.xs },
  pending: { alignItems: 'center', gap: spacing.md, padding: spacing.ms, borderRadius: radii.md },
  pendingPhoto: { width: PENDING, height: PENDING, borderRadius: radii.sm },
});
