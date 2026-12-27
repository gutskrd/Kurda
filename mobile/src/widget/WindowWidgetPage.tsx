import { Image, Platform, StyleSheet, View } from 'react-native';
import WINDOW from '../../assets/widget/window-preview.png';
import { useI18n } from '../i18n/I18nContext';
import { SettingsNote, SettingsSection } from '../settings/list';
import { usePageWidth } from '../theme/pageWidth';
import { layout, spacing } from '../theme/tokens';
import { HowToAdd } from './HowToAdd';
import { widgetText } from './strings';

/**
 * Settings' page for "Hevalo's window", the streak's widget (window.ts): what it looks like and how to put it on the
 * home screen, which only the phone's owner can do. This phone's own steps only.
 */

/** The picture's width: a wide widget's, on the widest phone. */
const PICTURE_MAX = 360;
const PICTURE_RATIO = 1014 / 474;

export function WindowWidgetPage(): React.JSX.Element {
  const { t, locale } = useI18n();
  const width = Math.min(PICTURE_MAX, usePageWidth() - layout.gutter * 2);
  const android = Platform.OS === 'android';
  return (
    <>
      <SettingsSection first title={widgetText(locale, 'window.name')}>
        <View style={styles.picture} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Image source={WINDOW} style={{ width, height: width / PICTURE_RATIO }} />
        </View>
        <SettingsNote>{t('windowWidget.body')}</SettingsNote>
      </SettingsSection>
      <SettingsSection title={t('letterWidget.add')}>
        <HowToAdd
          title={t(android ? 'keyboard.guide.onAndroid' : 'keyboard.guide.onIphone')}
          steps={
            android
              ? [t('letterWidget.add.android1'), t('letterWidget.add.android2'), t('windowWidget.android3')]
              : [t('letterWidget.add.iphone1'), t('letterWidget.add.iphone2'), t('letterWidget.add.iphone3')]
          }
        />
        {android ? null : <SettingsNote>{t('windowWidget.lock')}</SettingsNote>}
      </SettingsSection>
    </>
  );
}

const styles = StyleSheet.create({
  picture: { alignItems: 'center', paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
});
