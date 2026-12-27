import { useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { SettingsNote, SettingsSection } from '../settings/list';
import { Icon } from '../theme/Icon';
import { heldDim } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';
import { usePageWidth } from '../theme/pageWidth';
import { Pressable } from '../theme/Pressable';
import { Text, TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { HowToAdd } from './HowToAdd';
import { keepOwnPicture, ownPictureUri } from './ownPictures';
import { readWindow } from './storage';
import { widgetText } from './strings';
import { NOTHING_OWN, OWN_PICTURES_MAX, OWN_WORDS_MAX, windowView, withPicture, type WindowDay, type WindowOwn } from './window';
import { leaveWindowOwn } from './windowDay';
import { WindowPreview } from './WindowPreview';

/**
 * Settings' page for "Hevalo's window", the streak's widget (window.ts): how it looks on this phone, the pictures and
 * words that make it somebody's own, and how to put it on the home screen, which only the phone's owner can do.
 */

const TILE = 72;
/** The words are kept once the typing rests, not at every letter. */
const REST_MS = 500;
/** What the page shows before the first lesson, or where no day was left. */
const SAMPLE: WindowDay = { streak: 7, counts: true, activeOn: '9999-12-31', learnedOn: '2000-01-01' };

/** By day, whatever the hour: the page has Hevalo's window at noon. */
function noon(): Date {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  return now;
}

export function WindowWidgetPage(): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const width = usePageWidth() - (layout.gutter + spacing.ms) * 2;
  const android = Platform.OS === 'android';
  const [day, setDay] = useState<WindowDay>(SAMPLE);
  const [own, setOwn] = useState<WindowOwn | null>(null);
  const [typed, setTyped] = useState('');
  const [adding, setAdding] = useState(false);
  const [places, setPlaces] = useState<Record<string, string>>({});
  const latest = useRef<WindowOwn | null>(null);

  useEffect(() => {
    void readWindow().then((left) => {
      if (left.day && left.day.streak > 0) setDay(left.day);
      latest.current = left.own;
      setOwn(left.own);
      setTyped(left.own.words ?? '');
    });
  }, []);

  const pictures = own?.pictures ?? NOTHING_OWN.pictures;
  useEffect(() => {
    let live = true;
    void Promise.all(pictures.map(async (name) => [name, await ownPictureUri(name)] as const)).then((found) => {
      if (live) setPlaces(Object.fromEntries(found.filter((f): f is [string, string] => f[1] !== null)));
    });
    return () => {
      live = false;
    };
  }, [pictures]);

  const change = (part: Partial<WindowOwn>): void => {
    const now = { ...(latest.current ?? NOTHING_OWN), ...part };
    latest.current = now;
    setOwn(now);
    void leaveWindowOwn(now);
  };

  const words = typed.trim() || null;
  const keepWords = useRef<() => void>(() => undefined);
  useEffect(() => {
    keepWords.current = () => {
      if (latest.current && latest.current.words !== words) change({ words });
    };
  });
  useEffect(() => {
    const rest = setTimeout(() => keepWords.current(), REST_MS);
    return () => clearTimeout(rest);
  }, [words]);
  useEffect(() => () => keepWords.current(), []);

  const add = async (): Promise<void> => {
    if (adding) return;
    // The phone's own picker hands over only the picture chosen, cut square there, so nothing has to be allowed first.
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    const uri = picked.canceled ? null : picked.assets[0]?.uri;
    if (!uri) return;
    setAdding(true);
    const name = await keepOwnPicture(uri);
    setAdding(false);
    if (!name) {
      showNotice(t('windowWidget.own.failed'));
      return;
    }
    haptic('tap');
    change({ pictures: withPicture(latest.current?.pictures ?? [], name, new Date()) });
  };

  const view = windowView(day, noon(), locale, { words, pictures });
  return (
    <>
      <SettingsSection first title={widgetText(locale, 'window.name')} footer={t('windowWidget.body')}>
        <View style={styles.preview}>
          <WindowPreview view={view} picture={view.picture ? (places[view.picture] ?? null) : null} locale={locale} width={width} />
        </View>
      </SettingsSection>
      <SettingsSection title={t('windowWidget.own')} footer={t('windowWidget.own.private')}>
        <Text style={[styles.label, dir.text, { color: colors.textPrimary }]}>{t('windowWidget.own.pictures')}</Text>
        <View style={[styles.tiles, { flexDirection: dir.row }]}>
          {pictures.map((name) => (
            <View key={name} style={[styles.tile, { backgroundColor: colors.controlTrack }]}>
              {places[name] ? <Image source={{ uri: places[name] }} style={styles.picture} /> : null}
              <Pressable
                onPress={() => change({ pictures: pictures.filter((p) => p !== name) })}
                accessibilityRole="button"
                accessibilityLabel={t('windowWidget.own.remove')}
                style={({ pressed }) => [styles.remove, pressed && heldDim]}
              >
                <View style={[styles.removeDot, { backgroundColor: colors.background }]}>
                  <Icon name="close" size={14} color={colors.textPrimary} />
                </View>
              </Pressable>
            </View>
          ))}
          {pictures.length < OWN_PICTURES_MAX ? (
            <Pressable
              onPress={() => void add()}
              disabled={adding}
              accessibilityRole="button"
              accessibilityLabel={t('windowWidget.own.add')}
              accessibilityState={{ busy: adding }}
              testID="window-add-picture"
              style={({ pressed }) => [styles.tile, styles.add, { backgroundColor: colors.controlTrack }, (pressed || adding) && heldDim]}
            >
              <Icon name="plus" size={28} color={colors.primary} />
            </Pressable>
          ) : null}
        </View>
        <SettingsNote>{t('windowWidget.own.turns')}</SettingsNote>
        <Text style={[styles.label, dir.text, { color: colors.textPrimary }]}>{t('windowWidget.own.words')}</Text>
        <TextInput
          value={typed}
          onChangeText={setTyped}
          maxLength={OWN_WORDS_MAX}
          placeholder={t('windowWidget.own.example')}
          placeholderTextColor={colors.textSecondary}
          accessibilityLabel={t('windowWidget.own.words')}
          returnKeyType="done"
          testID="window-own-words"
          style={[styles.field, dir.text, { color: colors.textPrimary, backgroundColor: colors.controlTrack }]}
        />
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
  preview: { alignItems: 'center', paddingVertical: spacing.ms },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, paddingHorizontal: layout.gutter, paddingTop: spacing.md },
  tiles: { flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  tile: { width: TILE, height: TILE, borderRadius: radii.md, overflow: 'hidden' },
  picture: { width: TILE, height: TILE },
  add: { alignItems: 'center', justifyContent: 'center' },
  remove: { position: 'absolute', top: 0, right: 0, width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'flex-end', padding: 4 },
  removeDot: { width: 24, height: 24, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  field: { minHeight: MIN_TOUCH_TARGET + 8, marginHorizontal: layout.gutter, marginTop: spacing.sm, marginBottom: spacing.md, borderRadius: radii.md, paddingHorizontal: spacing.md, fontSize: typography.sizes.text },
});
