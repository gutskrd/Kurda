import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { MENTION_RULES, offeredLocales, type MentionRule } from '@kurda/shared';
import { birthMonthLabel } from '../auth/birthMonth';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { useMessageSoundPref, useSoundPref } from '../feedback/soundPref';
import { useAutoplayPref } from '../feedback/autoplayPref';
import { useFilmPref } from '../feedback/filmPref';
import { isKnownAdult } from '../gifts/nudges';
import { usePostVoicePref } from '../feedback/postVoicePref';
import { useCharacterVoicesPref } from '../feedback/voicesPref';
import { useVibrationPref } from '../feedback/vibrationPref';
import { useI18n } from '../i18n/I18nContext';
import { LOCALE_LABEL, type Locale, type TranslationKey } from '../i18n/translations';
import { KeyboardSettingsList } from '../keyboard/KeyboardSettings';
import { SUPPORT_EMAIL } from '../legal/links';
import { useDirection } from '../reports/direction';
import { CREDIT_LINES, splitCredit } from '../screens/credits';
import { MENTION_LABEL, VISIBILITIES, VISIBILITY_HINT, visibilityOffered, visibilityWord, type Visibility } from '../social/format';
import { PREFERENCE_LABEL, THEME_PREFERENCES, type ThemePreference } from '../theme/appearance';
import { BottomSheet } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { useEventTheme } from '../theme/EventThemeContext';
import type { IconName } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing, typography } from '../theme/tokens';
import { CodePage } from '../parental/CodePage';
import { ConnectPage } from '../parental/ConnectPage';
import { ParentalPage } from '../parental/ParentalPage';
import { BedtimePage, LimitPage, TeenPage } from '../parental/TeenPage';
import { AddChildPage } from '../family/AddChildPage';
import { ChildPage, PairingPage } from '../family/ChildPage';
import { FamilyPage } from '../family/FamilyPage';
import { useMyAccount } from './account';
import { AppIconPage } from './AppIconPage';
import { AboutPage, AccountPage, DisplayPage, HelpPage, PrivacyPage, SafetyPage } from './CategoryPages';
import { SettingsChoice, SettingsNote, SettingsPage, SettingsRow, SettingsSection, SettingsSwitch } from './list';
import { StoragePage } from './StoragePage';
import { WindowWidgetPage } from '../widget/WindowWidgetPage';
import { GiftLimitPage } from '../gifts/GiftLimitPage';
import { LessonLanguageList } from '../lesson/LessonLanguage';
import { PurchaseHistory } from '../checkout/PurchaseHistory';
import { AskWhenBack } from '../net/backOnline';

/**
 * The pages behind Settings: one per category on the home, the parental pages behind those, and the choices with
 * several answers behind a row. Opened through the one `SettingsPage` route; a page about one teen also takes its id.
 */
export const SETTINGS_PAGES = [
  'account',
  'parental',
  'parentalConnect',
  'parentalCode',
  'parentalTeen',
  'parentalLimit',
  'parentalBedtime',
  'family',
  'familyAddChild',
  'familyChild',
  'familyPairing',
  'display',
  'privacy',
  'safety',
  'storage',
  'help',
  'about',
  'birthMonth',
  'language',
  'lessonLanguage',
  'theme',
  'appIcon',
  'sounds',
  'keyboard',
  'leagues',
  'homeToday',
  'homeScreen',
  'visibility',
  'mentions',
  'giftLimit',
  'credits',
  'purchases',
] as const;
export type SettingsPageKey = (typeof SETTINGS_PAGES)[number];

/** One Settings page: a short list of one kind of choice, each explained beside it and saved as soon as it changes. */
export function SettingsPageScreen({ page, teenId = '', onExit }: { page: SettingsPageKey; teenId?: string; onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  // The two pages with a moment over their header draw their own frame.
  if (page === 'parentalConnect') return <ConnectPage onExit={onExit} />;
  if (page === 'parentalCode') return <CodePage onExit={onExit} />;
  if (page === 'familyAddChild') return <AddChildPage onExit={onExit} />;
  if (page === 'familyPairing') return <PairingPage teenId={teenId} onExit={onExit} />;
  const { title, Body } = PAGES[page];
  return (
    <SettingsPage title={t(title)} onExit={onExit}>
      <Body key={teenId} teenId={teenId} />
    </SettingsPage>
  );
}

/** Each page's title and list; a page about one teen is drawn afresh for another. */
type Page = { title: TranslationKey; Body: (props: { teenId: string }) => React.JSX.Element };
const PAGES: Record<Exclude<SettingsPageKey, 'parentalConnect' | 'parentalCode' | 'familyAddChild' | 'familyPairing'>, Page> = {
  account: { title: 'settings.group.account', Body: AccountPage },
  parental: { title: 'parental.title', Body: ParentalPage },
  parentalTeen: { title: 'parental.title', Body: TeenPage },
  parentalLimit: { title: 'parental.dailyLimit', Body: LimitPage },
  parentalBedtime: { title: 'parental.bedtime', Body: BedtimePage },
  family: { title: 'family.title', Body: FamilyPage },
  familyChild: { title: 'family.title', Body: ChildPage },
  display: { title: 'settings.cat.display', Body: DisplayPage },
  privacy: { title: 'settings.cat.privacy', Body: PrivacyPage },
  safety: { title: 'settings.cat.safety', Body: SafetyPage },
  storage: { title: 'settings.cat.storage', Body: StoragePage },
  help: { title: 'settings.cat.help', Body: HelpPage },
  about: { title: 'settings.cat.about', Body: AboutPage },
  birthMonth: { title: 'age.label', Body: BirthMonth },
  language: { title: 'settings.language', Body: LanguageList },
  lessonLanguage: { title: 'lessonLang.title', Body: LessonLanguageList },
  theme: { title: 'appearance.theme', Body: ThemeList },
  appIcon: { title: 'settings.icon.title', Body: AppIconPage },
  sounds: { title: 'settings.soundsVibration', Body: SoundsList },
  keyboard: { title: 'keyboard.settings.title', Body: KeyboardSettingsList },
  leagues: { title: 'settings.leagues.title', Body: LeaguesList },
  homeToday: { title: 'settings.homeToday.title', Body: HomeTodayList },
  homeScreen: { title: 'windowWidget.title', Body: WindowWidgetPage },
  visibility: { title: 'settings.privacy.title', Body: VisibilityList },
  mentions: { title: 'settings.mentions.title', Body: MentionList },
  giftLimit: { title: 'settings.giftLimit.title', Body: GiftLimitPage },
  credits: { title: 'settings.credits.title', Body: Credits },
  purchases: { title: 'checkout.history.title', Body: PurchaseHistory },
};

/**
 * The birth month on record, given once. With none on record, the way to the one-time question, which the app shows
 * over every screen once the account it holds says one is missing.
 */
function BirthMonth(): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const { refreshUser } = useAuth();
  const { birth, failed, retry } = useMyAccount();
  if (!birth) return <SettingsSection first>{failed ? <NotRead failed={failed} retry={retry} /> : null}</SettingsSection>;
  if (birth.year && birth.month) {
    return (
      <SettingsSection first footer={t('settings.birthMonth.help', { email: SUPPORT_EMAIL })}>
        <Text style={[styles.birth, dir.text, { color: colors.textPrimary }]} testID="birth-month">
          {birthMonthLabel(t, locale, birth.year, birth.month)}
        </Text>
      </SettingsSection>
    );
  }
  return (
    <SettingsSection first footer={t('age.prompt.body')}>
      <View style={styles.birthAdd}>
        <ClayButton label={t('letters.refusal.birthMonthAction')} tone="primary" onPress={() => void refreshUser()} testID="birth-month-add" />
      </View>
    </SettingsSection>
  );
}

/** Every language the app is in, each named in itself so it can be found by someone who reads no other. */
function LanguageList(): React.JSX.Element {
  const { t, locale, setLocale } = useI18n();
  return (
    <SettingsSection first>
      <SettingsChoice<Locale> label={t('settings.language')} options={offeredLocales(locale).map((l) => l.code)} value={locale} labelOf={(l) => LOCALE_LABEL[l]} onChange={setLocale} />
    </SettingsSection>
  );
}

/** Light, dark or the system setting, plus the seasonal themes; a choice applies across the app at once. */
function ThemeList(): React.JSX.Element {
  const { t } = useI18n();
  const { scheme, preference, setPreference } = useTheme();
  const { optedOut, setOptedOut } = useEventTheme();
  return (
    <>
      <SettingsSection first footer={t('appearance.currentlyScheme', { scheme: t(scheme === 'dark' ? 'appearance.scheme.dark' : 'appearance.scheme.light') })}>
        <SettingsChoice<ThemePreference>
          label={t('appearance.theme')}
          options={THEME_PREFERENCES}
          value={preference}
          labelOf={(p) => t(PREFERENCE_LABEL[p])}
          onChange={setPreference}
        />
      </SettingsSection>
      <SettingsSection>
        <SettingsSwitch icon="star" title={t('settings.eventThemes')} value={!optedOut} onValueChange={(on) => setOptedOut(!on)} />
      </SettingsSection>
    </>
  );
}

/**
 * The app's sounds and haptics. Turning either on plays it once; turning it off does nothing noticeable. The second
 * switch keeps a conversation quiet while the other sounds play, and plays its sound when turned on. Spoken Kurdish in
 * lessons always plays when asked; the fourth switch sets whether it also plays after each answer, the fifth whether
 * Hevalo and Xezo say their short lines.
 */
function SoundsList(): React.JSX.Element {
  const { t } = useI18n();
  const { user } = useAuth();
  const [vibration, setVibration] = useVibrationPref();
  const [sounds, setSounds] = useSoundPref();
  const [messages, setMessages] = useMessageSoundPref();
  const [autoplay, setAutoplay] = useAutoplayPref();
  const [postVoices, setPostVoices] = usePostVoicePref();
  const [films, setFilms] = useFilmPref();
  const [voices, setVoices] = useCharacterVoicesPref();
  return (
    <SettingsSection first>
      <SettingsSwitch
        icon="speaker"
        title={t('settings.sounds')}
        subtitle={t('settings.sounds.hint')}
        value={sounds}
        onValueChange={(on) => {
          setSounds(on);
          if (on) setTimeout(() => playSound('correct'), 0);
        }}
      />
      <SettingsSwitch
        icon="send"
        title={t('settings.sounds.messages')}
        subtitle={t('settings.sounds.messagesHint')}
        value={messages}
        onValueChange={(on) => {
          setMessages(on);
          if (on) setTimeout(() => playSound('message-received'), 0);
        }}
      />
      <SettingsSwitch
        icon="vibrate"
        title={t('settings.vibration')}
        subtitle={t('settings.vibration.hint')}
        value={vibration}
        onValueChange={(on) => {
          setVibration(on);
          if (on) haptic('select');
        }}
      />
      <SettingsSwitch
        icon="speaker-high"
        title={t('settings.sounds.autoplay')}
        subtitle={t('settings.sounds.autoplayHint')}
        value={autoplay}
        onValueChange={setAutoplay}
      />
      <SettingsSwitch
        icon="microphone"
        title={t('settings.sounds.postVoices')}
        subtitle={t('settings.sounds.postVoicesHint')}
        value={postVoices}
        onValueChange={setPostVoices}
      />
      {isKnownAdult(user) ? (
        <SettingsSwitch
          icon="video"
          title={t('settings.sounds.films')}
          subtitle={t('settings.sounds.filmsHint')}
          value={films}
          onValueChange={setFilms}
        />
      ) : null}
      <SettingsSwitch
        icon="chat"
        title={t('settings.sounds.characterVoices')}
        subtitle={t('settings.sounds.characterVoicesHint')}
        value={voices}
        onValueChange={setVoices}
      />
    </SettingsSection>
  );
}

/** The account could not be read, so show the error and a retry rather than a switch left disabled. */
function NotRead({ failed, retry }: { failed: string; retry: () => void }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <>
      <AskWhenBack ask={retry} />
      <SettingsNote>{failed}</SettingsNote>
      <SettingsRow icon="history" title={t('common.retry')} opens={false} onPress={retry} />
    </>
  );
}

/** In or out of the weekly leagues, and what a league is, said before it is chosen. */
function LeaguesList(): React.JSX.Element {
  const { t } = useI18n();
  const { leagues, minor, failed, retry, changeLeagues } = useMyAccount();
  return (
    <SettingsSection first footer={t('settings.leagues.help')}>
      <SettingsSwitch icon="trophy" title={t('settings.leagues.toggle')} value={leagues === true} disabled={leagues === null} onValueChange={changeLeagues} />
      {leagues === null && failed ? <NotRead failed={failed} retry={retry} /> : null}
      {minor ? <SettingsNote>{t('settings.leagues.minorHint')}</SettingsNote> : null}
    </SettingsSection>
  );
}

/** The day's row over Home's posts, or only the fire by Home's title, and what the row holds, said before it is chosen. */
function HomeTodayList(): React.JSX.Element {
  const { t } = useI18n();
  const { homeToday, failed, retry, changeHomeToday } = useMyAccount();
  return (
    <SettingsSection first footer={t('settings.homeToday.help')}>
      <SettingsSwitch icon="flame" title={t('settings.homeToday.toggle')} value={homeToday === true} disabled={homeToday === null} onValueChange={changeHomeToday} />
      {homeToday === null && failed ? <NotRead failed={failed} retry={retry} /> : null}
    </SettingsSection>
  );
}

/**
 * Profile visibility: each of the four options with its meaning, so the difference is clear before choosing.
 * Under 18, the open web is not offered, and below 16 the profile is for friends. At 16 or 17, showing it to all
 * learners is said once more in a sheet whose two answers weigh the same.
 */
function VisibilityList(): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const { visibility, privateAccount, minor, under16, failed, retry, changeVisibility } = useMyAccount();
  // A private account shows its profile to the people it let in at most, so there is no wider choice.
  const closed = privateAccount === true && !minor;
  const [asking, setAsking] = useState(false);
  const change = (next: Visibility): void => {
    if (next === 'members' && minor && !under16 && visibility !== 'members') setAsking(true);
    else changeVisibility(next);
  };
  const confirm = (): void => {
    setAsking(false);
    changeVisibility('members');
  };
  return (
    <SettingsSection first>
      <SettingsChoice<Visibility>
        label={t('settings.privacy.title')}
        options={closed ? VISIBILITIES.filter((v) => v !== 'everyone') : VISIBILITIES}
        value={closed && visibility === 'everyone' ? 'members' : visibility}
        labelOf={(v) => t(visibilityWord(v, closed))}
        hintOf={(v) => t(closed && v === 'members' ? 'settings.visibility.followersHint' : VISIBILITY_HINT[v])}
        isDisabled={(v) => !visibilityOffered(v, minor, under16)}
        onChange={change}
      />
      {/* None of the four ticked is a page that has not been told which one it is. */}
      {visibility === null && failed ? <NotRead failed={failed} retry={retry} /> : null}
      {minor ? <SettingsNote>{t(under16 ? 'settings.visibility.under16Hint' : 'settings.visibility.minorHint')}</SettingsNote> : null}
      <BottomSheet visible={asking} onClose={() => setAsking(false)} title={t('settings.visibility.membersSheet.title')} testID="visibility-members-sheet">
        <Text style={[styles.sheetLine, dir.text, { color: colors.textSecondary }]}>{t('settings.visibility.membersSheet.body')}</Text>
        <View style={styles.sheetActions}>
          <ClayButton label={t('settings.visibility.membersSheet.cancel')} variant="outline" onPress={() => setAsking(false)} testID="visibility-members-keep" />
          <ClayButton label={t('settings.visibility.membersSheet.confirm')} variant="outline" onPress={confirm} testID="visibility-members-show" />
        </View>
      </BottomSheet>
    </SettingsSection>
  );
}

/** Who may mention you. A name nobody may mention is left as plain text, wherever it was written. */
function MentionList(): React.JSX.Element {
  const { t } = useI18n();
  const { mentions, minor, failed, retry, changeMentions } = useMyAccount();
  return (
    <SettingsSection first footer={t('settings.mentions.help')}>
      <SettingsChoice<MentionRule>
        label={t('settings.mentions.title')}
        options={MENTION_RULES}
        value={mentions}
        labelOf={(rule) => t(MENTION_LABEL[rule])}
        isDisabled={(rule) => minor && rule === 'everyone'}
        onChange={changeMentions}
      />
      {mentions === null && failed ? <NotRead failed={failed} retry={retry} /> : null}
      {minor ? <SettingsNote>{t('settings.mentions.minorHint')}</SettingsNote> : null}
    </SettingsSection>
  );
}

/** Whose work the app uses, and under which licence (see ../screens/credits): one row each, on the list's card. */
function Credits(): React.JSX.Element {
  const { t } = useI18n();
  return (
    <>
      <SettingsNote>{t('settings.credits.lead')}</SettingsNote>
      <SettingsSection footer={t('settings.credits.art')}>
        {CREDIT_LINES.map((key, i) => {
          const { work, licence } = splitCredit(t(key));
          return <SettingsRow key={key} icon={CREDIT_ICONS[i]} title={work} subtitle={licence ?? undefined} />;
        })}
      </SettingsSection>
    </>
  );
}

/** The writing faces, the icons and the emoji, in `CREDIT_LINES` order. */
const CREDIT_ICONS: readonly IconName[] = ['text', 'text', 'star', 'image'];

const styles = StyleSheet.create({
  birth: { paddingHorizontal: layout.gutter, paddingVertical: spacing.sm, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  birthAdd: { paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  sheetLine: { fontSize: typography.sizes.text, lineHeight: 23 },
  sheetActions: { gap: spacing.sm, marginTop: spacing.sm },
});
