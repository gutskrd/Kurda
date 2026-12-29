import { useCallback, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation, usePreventRemove, type NavigationAction } from '@react-navigation/native';
import { useI18n } from '../i18n/I18nContext';
import { BottomSheet } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { spacing } from '../theme/tokens';
import type { RootNavigation } from './rootStack';

/**
 * Something typed on a page and not saved: leaving asks first, whichever way (the header's back, a swipe, Android's
 * back), with keeping on editing the first answer, as in the composer. The page draws `sheet`, and calls `saved` before
 * it closes itself with the changes in.
 */
export function useUnsaved(unsaved: boolean, testID: string): { sheet: React.JSX.Element; saved: () => void } {
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const [leaving, setLeaving] = useState<NavigationAction | null>(null);
  const kept = useRef(false);
  usePreventRemove(unsaved, ({ data }) => {
    if (kept.current) navigation.dispatch(data.action);
    else setLeaving(data.action);
  });
  const saved = useCallback(() => {
    kept.current = true;
  }, []);
  const discard = (): void => {
    const action = leaving;
    setLeaving(null);
    if (action) navigation.dispatch(action);
  };
  const sheet = (
    <BottomSheet visible={leaving !== null} onClose={() => setLeaving(null)} pulledUp title={t('composer.close.editTitle')} testID={testID}>
      <View style={styles.actions}>
        <ClayButton label={t('composer.close.stay')} tone="primary" onPress={() => setLeaving(null)} />
        <ClayButton label={t('composer.close.discard')} tone="danger" variant="outline" onPress={discard} />
      </View>
    </BottomSheet>
  );
  return { sheet, saved };
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm },
});
