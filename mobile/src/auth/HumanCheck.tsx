import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { onHumanCheck } from '../api/client';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { Loading } from '../theme/Loading';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { SHEET_RANK, useSheetTurn } from '../theme/sheetTurns';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { useNewest } from '../theme/useNewest';
import { useAuth } from './AuthContext';
import { useChallenge } from './challenge/useChallenge';

/**
 * The short check the bot scoring can ask of an account before its next lesson, review or download (the server's
 * antibot/human-check.ts), as the website shows it. The request that met it waits while this sheet runs the sign-up
 * check, tells the server it passed and then goes again (api/client.ts `onHumanCheck`); closing it lets that request
 * fail with its own words.
 */
export function HumanCheck(): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0);
  const [failed, setFailed] = useState(false);
  const answer = useRef<((passed: boolean) => void) | null>(null);
  const turn = useSheetTurn(SHEET_RANK.humanCheck, open);

  const finish = useCallback((passed: boolean) => {
    answer.current?.(passed);
    answer.current = null;
    setOpen(false);
  }, []);

  useEffect(() => {
    const stop = onHumanCheck(
      () =>
        new Promise<boolean>((resolve) => {
          answer.current = resolve;
          setFailed(false);
          setRound((n) => n + 1);
          setOpen(true);
        }),
    );
    return () => {
      stop();
      // Signed out meanwhile: the waiting request fails as it would have.
      answer.current?.(false);
      answer.current = null;
    };
  }, []);

  const retry = (): void => {
    setFailed(false);
    setRound((n) => n + 1);
  };

  return (
    <BottomSheet visible={turn} onClose={() => finish(false)} title={t('humanCheck.title')} icon="shield" testID="human-check">
      <View style={styles.body}>
        <Text style={[styles.line, dir.free, { color: colors.textSecondary }]}>{t('humanCheck.body')}</Text>
        {/* A fresh page for every try, so one that failed on this phone is loaded again. */}
        {turn ? <CheckRound key={round} onPassed={() => finish(true)} onFailed={() => setFailed(true)} /> : null}
        {failed ? (
          <>
            <Text style={[styles.line, dir.free, { color: colors.danger }]} accessibilityRole="alert">
              {t('auth.challenge.failed')}
            </Text>
            <ClayButton label={t('common.retry')} tone="primary" size="large" onPress={retry} style={styles.retry} testID="human-check-retry" />
          </>
        ) : (
          <View style={[styles.wait, { flexDirection: dir.row }]} accessibilityLiveRegion="polite">
            <Loading label={t('humanCheck.checking')} />
            {/* Said once, by the spinner's label. */}
            <Text style={[styles.line, { color: colors.textSecondary }]} accessibilityElementsHidden importantForAccessibility="no">
              {t('humanCheck.checking')}
            </Text>
          </View>
        )}
        <Pressable onPress={() => finish(false)} accessibilityRole="button" style={({ pressed }) => [styles.cancel, pressed && styles.pressed]} testID="human-check-cancel">
          <Text style={[styles.cancelText, { color: colors.textSecondary }]}>{t('common.cancel')}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

/** One try: the check out of sight unless it wants a tap, its token as soon as it has one, and the server's answer. */
function CheckRound({ onPassed, onFailed }: { onPassed: () => void; onFailed: () => void }): React.JSX.Element | null {
  const { client } = useAuth();
  const { scheme } = useTheme();
  const { view, token, spend } = useChallenge('lesson', { dark: scheme === 'dark' });
  const said = useRef({ onPassed, onFailed, client, token, spend });
  useNewest(said, { onPassed, onFailed, client, token, spend });

  // Once per try: a new round is a new mount (its key), so nothing that re-renders the sheet sends the check again.
  useEffect(() => {
    let gone = false;
    void (async () => {
      const captchaToken = await said.current.token();
      if (gone) return;
      const res = await said.current.client.post<{ required: boolean }>('/antibot/challenge', captchaToken ? { captchaToken } : {});
      said.current.spend();
      if (gone) return;
      if (res.ok && !res.data.required) said.current.onPassed();
      else said.current.onFailed();
    })();
    return () => {
      gone = true;
    };
  }, []);

  return view;
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm, paddingBottom: spacing.sm },
  line: { fontSize: typography.sizes.text, lineHeight: 23 },
  wait: { alignItems: 'center', gap: spacing.sm, minHeight: MIN_TOUCH_TARGET },
  retry: { marginTop: spacing.sm },
  cancel: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  cancelText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  pressed: { opacity: pressedDim },
});
