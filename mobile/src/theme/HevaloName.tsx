import { StyleSheet, type StyleProp, type TextProps, type TextStyle } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { NAME_FACE, useNameFace } from './nameFace';
import { Text } from './Text';

/**
 * Hevalo's name, or Hevalo+, in its own lettering, wherever it stands as a name: over the welcome, in the title of the
 * membership's page. It is text, so it can stand inside a line and is read out. In a sentence the name is a word like any other.
 */
export function HevaloName({ plus = false, style, ...props }: { plus?: boolean; style?: StyleProp<TextStyle> } & Omit<TextProps, 'style' | 'children'>): React.JSX.Element {
  const { t } = useI18n();
  return (
    <Text style={[style, useNameLetters()]} {...props}>
      {plus ? t('profile.premium') : 'Hevalo'}
    </Text>
  );
}

/** The lettering alone, for the opening, whose name moves; null while a browser has yet to load it. */
export function useNameLetters(): TextStyle | null {
  return useNameFace() ? styles.drawn : null;
}

const styles = StyleSheet.create({
  // The face is carried in this one cut, so no other weight or slant may be asked of it.
  drawn: { fontFamily: NAME_FACE, fontWeight: 'normal', fontStyle: 'normal', letterSpacing: 0 },
});
