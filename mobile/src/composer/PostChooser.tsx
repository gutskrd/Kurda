import { useCallback, useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { SvgXml } from 'react-native-svg';
import { POST_WAYS, postWaySvg, type PostWay } from '@kurda/shared';
import { useAccountGate } from '../auth/AccountGate';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import type { RootNavigation, RootStackParamList } from '../navigation/rootStack';
import { useParentalOff } from '../parental/supervision';
import { useAccountHeld } from '../reports/HeldNotice';
import { PlusMenu } from '../theme/PlusMenu';
import { useTheme } from '../theme/ThemeProvider';
import type { WhatsNewPrompt } from './whatsNew';

/**
 * The ways to share from the "+": the "+" turns into a ✕ and opens into your day, which friends see for 24 hours, and
 * three ways into a post, take a photo, choose photos or write, each opening the composer ready for it. Only an account
 * may post, so a guest is offered one instead; a held account, or one a parent has kept from posting, goes straight to
 * the composer, which says why.
 */

/**
 * The way into a new post from the tab bar's "+" and the wall's "What’s new?" row: straight to the composer with the
 * words ready to type, since its toolbar holds the camera and the pictures, asking what the row showed. A guest is
 * offered an account instead; a held account, or one a parent has kept from posting, still reaches the composer, which
 * says why.
 */
export function useStartPost(): (prompt?: WhatsNewPrompt) => void {
  const navigation = useNavigation<RootNavigation>();
  const { require } = useAccountGate();
  const held = useAccountHeld();
  const postsOff = useParentalOff('posts');
  return useCallback(
    (prompt?: WhatsNewPrompt) => {
      if (!require('post')) return;
      navigation.navigate('Compose', held || postsOff ? undefined : { start: 'write', ...(prompt ? { prompt } : {}) });
    },
    [require, held, postsOff, navigation],
  );
}

/** Each way's name, and how the composer opens for a post. */
const WAYS: Record<PostWay, { label: TranslationKey; params?: NonNullable<RootStackParamList['Compose']> }> = {
  day: { label: 'roj.mine' },
  camera: { label: 'postCamera.take', params: { start: 'camera' } },
  photos: { label: 'postStart.photos', params: { pickPictures: true } },
  write: { label: 'postStart.write', params: { start: 'write' } },
};

/** How big a way's picture is in its disc. */
const ART = 40;

/**
 * Opens the chooser, or what stands in its place for someone who may not post yet. Render `sheet` once on the screen
 * that has the "+".
 */
export function usePostChooser(): { open: () => void; sheet: React.JSX.Element } {
  const navigation = useNavigation<RootNavigation>();
  const { require } = useAccountGate();
  const held = useAccountHeld();
  const postsOff = useParentalOff('posts');
  const [showing, setShowing] = useState(false);

  const open = useCallback(() => {
    if (!require('post')) return;
    // The composer explains a hold or a parent's switch; ways in that all end there would only delay it.
    if (held || postsOff) navigation.navigate('Compose');
    else setShowing(true);
  }, [require, held, postsOff, navigation]);

  // The menu has closed by the time a way runs, and has already felt the press.
  const choose = useCallback((way: PostWay) => (way === 'day' ? navigation.navigate('RojMake') : navigation.navigate('Compose', WAYS[way].params)), [navigation]);

  const sheet = <PostChooserMenu visible={showing} onClose={() => setShowing(false)} onChoose={choose} />;
  return { open, sheet };
}

/** The ways in, out of the "+" itself (theme/PlusMenu.tsx), each with its picture. */
export function PostChooserMenu({
  visible,
  onClose,
  onChoose,
}: {
  visible: boolean;
  onClose: () => void;
  onChoose: (way: PostWay) => void;
}): React.JSX.Element | null {
  const { t } = useI18n();
  const { scheme } = useTheme();
  const items = useMemo(
    () =>
      POST_WAYS.map((way) => ({
        key: way,
        label: t(WAYS[way].label),
        art: <SvgXml xml={postWaySvg({ way, dark: scheme === 'dark', size: ART })} width={ART} height={ART} />,
        onPress: () => onChoose(way),
        testID: `post-way-${way}`,
      })),
    [t, scheme, onChoose],
  );
  return <PlusMenu visible={visible} items={items} title={t('composer.newTitle')} onClose={onClose} testID="post-chooser" />;
}
