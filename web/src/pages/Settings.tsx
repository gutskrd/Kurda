import { useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import { failureText, useOptimistic } from '../lib/optimistic';
import { useApiGet } from '../lib/useApi';
import { useMediaQuery } from '../lib/useMediaQuery';
import type { MeProfile } from '../lib/types';
import { ErrorState } from '../components/states';
import { Skeleton, SkeletonRegion } from '../components/Skeleton';
import { Button } from '../components/Button';
import { HoldButton } from '../components/HoldButton';
import { Sheet } from '../components/Sheet';
import {
  AtIcon,
  BlockIcon,
  GiftIcon,
  BookIcon,
  CalendarIcon,
  ChatsIcon,
  CopyrightIcon,
  DeviceIcon,
  EyeIcon,
  FlagIcon,
  HelpIcon,
  KeyIcon,
  HomeIcon,
  KeyboardIcon,
  LanguageIcon,
  LockIcon,
  MailIcon,
  PlantIcon,
  ProfileIcon,
  RulesIcon,
  SignOutIcon,
  StandingIcon,
  StarIcon,
  ThemeIcon,
  TrashIcon,
  TrophyIcon,
} from '../components/icons';
import { MONTH_KEY } from '../auth/BirthMonthFields';
import { BlockedUsers } from '../settings/BlockedUsers';
import { ChangePassword } from '../settings/ChangePassword';
import { ChangeUsername } from '../settings/ChangeUsername';
import { SignedInDevices } from '../settings/SignedInDevices';
import { setCalmGarden, useCalmGarden } from '../garden/calm';
import { SettingsChoices, SettingsDanger, SettingsFrame, SettingsRow, SettingsSection, SettingsSwitch, searchable } from '../settings/SettingsList';
import { SettingsHome, THEME_LABEL, useLimited } from '../settings/SettingsHome';
import { StorageData } from '../settings/StorageData';
import {
  LEAF_CATEGORY,
  MOVED,
  PAGE_TITLE,
  SETTINGS_HOME,
  SUPPORT_EMAIL,
  categoryOf,
  isLeaf,
  isSettingsPage,
  readSettingsPath,
  settingsPath,
  type MeState,
  type SettingsPage,
} from '../settings/catalogue';
import { GiftSoundSetting } from '../gifts/GiftSoundSetting';
import { LessonLanguageSetting } from '../learn/LessonLanguage';
import { GiftLimitSetting } from '../gifts/GiftLimitSetting';
import { VibrationSetting } from '../settings/VibrationSetting';
import { NotificationPrefsCard } from '../notifications/NotificationPrefsCard';
import { APP_LOCALES, figureDigits, isAppLocale, lessonLangName, offeredLocales, type AppLocale } from '@kurda/shared';
import { type Translate, useI18n, useLocale, useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { KeyboardCard } from '../keyboard/KeyboardCard';
import { ACCENT_LABEL } from '../keyboard/KeyboardSettings';
import { useKeyboardPrefs } from '../keyboard/prefs';
import { SendFeedbackCard } from '../feedback/SendFeedbackCard';
import { MY_REPORTS_PATH, STANDING_PATH } from '../reports/restriction';
import { THEME_PREFERENCES, useThemePreference } from '../theme/theme';
import { PARENTAL_PATH, type ParentalOverview } from '../parental/api';
import { ParentalSettings } from '../parental/ParentalSettings';

const VISIBILITIES = ['everyone', 'members', 'friends', 'nobody'] as const;
type Visibility = (typeof VISIBILITIES)[number];

/**
 * The visibility labels. The widest setting really is the public web, readable without an account, so it says so;
 * "Everyone" alone would read as "everyone here", which is what Members means.
 */
const VIS_LABEL_KEY: Record<Visibility, MessageKey> = {
  everyone: 'settings.visibility.everyone',
  members: 'settings.visibility.members',
  friends: 'settings.visibility.friends',
  nobody: 'settings.visibility.nobody',
};

const VIS_HINT_KEY: Record<Visibility, MessageKey> = {
  everyone: 'settings.visibility.everyoneHint',
  members: 'settings.visibility.membersHint',
  friends: 'settings.visibility.friendsHint',
  nobody: 'settings.visibility.nobodyHint',
};

/** The page shown beside the list on a wide screen before one is picked: the one most often looked for. */
const FIRST_PAGE: SettingsPage = 'notifications';

/** From this width the list and its page sit side by side. */
const WIDE = '(min-width: 960px)';

/**
 * Settings: a home of quick tiles and ten categories (settings/SettingsHome.tsx), each category a page of the rows it
 * holds, and each row its own page, at /app/settings/<page>; on a wide screen the open page sits beside the home.
 * Parental controls keep their own pages under theirs. Old addresses still land.
 */
export function Settings(): React.JSX.Element {
  const t = useT();
  const location = useLocation();
  const wide = useMediaQuery(WIDE);
  // Fetched fresh: each page's controls start from this answer, so a stale one would show wrong values.
  const { data, loading, error, reload } = useApiGet<{ user: MeProfile }>('/me', { fresh: true });
  // Changes made here since /me answered, so the list shows them at once.
  const [changed, setChanged] = useState<Partial<MeProfile>>({});
  const user = data ? { ...data.user, ...changed } : null;
  const me: MeState = { user, loading, error, reload, onChanged: (patch) => setChanged((c) => ({ ...c, ...patch })) };
  // Read once for the home's line under Parental controls and for the page itself, so both say the same.
  const parental = useApiGet<ParentalOverview>(PARENTAL_PATH);

  const { page: named, rest } = readSettingsPath(location.pathname);
  const page = isSettingsPage(named) ? named : undefined;
  // What is on screen now; a page opened from the list takes the reader to its title, as a new screen would.
  const showing = wide ? `${page ?? FIRST_PAGE}/${rest}` : page ? `${page}/${rest}` : 'home';
  const before = useRef<string | null>(null);
  const moved = before.current !== null && before.current !== showing;
  useEffect(() => {
    before.current = showing;
  });

  // The notification settings' old address, from links already sent.
  if (!named && location.hash === '#notifications') return <Navigate to={settingsPath('notifications')} replace />;
  if (named && MOVED[named]) return <Navigate to={{ pathname: settingsPath(MOVED[named]), search: location.search }} replace />;
  if (named !== undefined && !page) return <Navigate to={SETTINGS_HOME} replace />;
  // Only parental controls have pages of their own below them.
  if (page && rest && page !== 'parental') return <Navigate to={settingsPath(page)} replace />;

  if (wide) {
    const shown = page ?? FIRST_PAGE;
    return (
      <div className="container settings settings-wide">
        <nav className="settings-nav" aria-label={t('settings.title')}>
          <SettingsHome me={me} parental={parental.data} current={categoryOf(shown)} />
        </nav>
        <div className="settings-pane">
          <SettingsPageView key={shown} page={shown} rest={rest} me={me} parental={parental} heading="h2" single={false} focus={moved} />
        </div>
      </div>
    );
  }

  if (page) {
    return (
      <div className="container container-narrow settings">
        <SettingsPageView key={page} page={page} rest={rest} me={me} parental={parental} heading="h1" single focus={moved} />
      </div>
    );
  }

  return (
    <div className="container container-narrow settings">
      <SettingsHome me={me} parental={parental.data} />
    </div>
  );
}

/**
 * One page: a category's rows or a setting's controls, under its title. On a phone a category goes back to the home and
 * a setting to its category; beside the list only a setting needs a way back, to its category.
 */
function SettingsPageView({
  page,
  rest,
  me,
  parental,
  heading,
  single,
  focus,
}: {
  page: SettingsPage;
  rest: string;
  me: MeState;
  parental: ReturnType<typeof useApiGet<ParentalOverview>>;
  heading: 'h1' | 'h2';
  /** A phone, where the list is not beside the page. */
  single: boolean;
  /** Opened from the list rather than landed on, so focus goes to its title. */
  focus: boolean;
}): React.JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const { logout } = useAuth();

  if (page === 'parental') return <ParentalSettings rest={rest} overview={parental} heading={heading} single={single} focus={focus} />;

  /** A page needing the account waits for it in its own shape, and says so if it failed. */
  const needsAccount = (render: (user: MeProfile) => React.ReactNode): React.ReactNode =>
    me.user ? (
      render(me.user)
    ) : me.loading ? (
      <SkeletonRegion label={t('settings.loading')}>
        <div className="settings-page-skeleton">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} line w={['70%', '56%', '64%'][i]} />
          ))}
        </div>
      </SkeletonRegion>
    ) : (
      <ErrorState message={me.error ?? t('settings.unavailable')} onRetry={me.reload} />
    );

  let body: React.ReactNode;
  switch (page) {
    case 'account':
      body = <AccountRows me={me} />;
      break;
    case 'display':
      body = <DisplayRows me={me} />;
      break;
    case 'privacy':
      body = <PrivacyRows me={me} />;
      break;
    case 'sounds':
      body = (
        <>
          <GiftSoundSetting />
          <VibrationSetting />
        </>
      );
      break;
    case 'notifications':
      body = <NotificationPrefsCard />;
      break;
    case 'safety':
      body = <SafetyRows />;
      break;
    case 'storage':
      body = <StorageData onCleared={me.reload} />;
      break;
    case 'help':
      body = <HelpRows />;
      break;
    case 'about':
      body = <AboutRows />;
      break;
    case 'username':
      body = <ChangeUsername onChanged={(name) => me.onChanged({ username: name })} />;
      break;
    case 'birth-month':
      body = needsAccount((user) => <BirthMonth user={user} />);
      break;
    case 'password':
      body = <ChangePassword />;
      break;
    case 'devices':
      body = <SignedInDevices />;
      break;
    case 'language':
      body = <Language current={me.user?.locale} />;
      break;
    case 'lesson-language':
      body = <LessonLanguageSetting current={me.user?.lessonLang} />;
      break;
    case 'theme':
      body = <Appearance />;
      break;
    case 'keyboard':
      body = <KeyboardCard />;
      break;
    case 'home-today':
      body = needsAccount((user) => <HomeToday shown={user.homeToday !== false} onChanged={(on) => me.onChanged({ homeToday: on })} />);
      break;
    case 'leagues':
      body = needsAccount((user) => (
        <Leagues enabled={user.leaguesEnabled !== false} minor={user.minor === true} onChanged={(on) => me.onChanged({ leaguesEnabled: on })} />
      ));
      break;
    case 'visibility':
      body = needsAccount((user) => (
        <Privacy
          current={user.profileVisibility}
          minor={user.minor === true}
          under16={user.restrictedMode === true}
          onChanged={(v) => me.onChanged({ profileVisibility: v })}
        />
      ));
      break;
    case 'blocked':
      body = <BlockedUsers />;
      break;
    case 'gift-limit':
      body = <GiftLimitSetting />;
      break;
    case 'feedback':
      body = <SendFeedbackCard />;
      break;
    case 'delete':
      body = (
        <DangerZone
          onDeleted={() => {
            void logout().then(() => navigate('/'));
          }}
        />
      );
      break;
  }

  const parent = isLeaf(page) ? LEAF_CATEGORY[page] : null;
  const back = parent ? { to: settingsPath(parent), label: t(PAGE_TITLE[parent]) } : single ? { to: SETTINGS_HOME, label: t('standing.backToSettings') } : undefined;
  return (
    <SettingsFrame title={t(PAGE_TITLE[page])} heading={heading} back={back} focus={focus} className={`settings-page-${page}`}>
      {/* The sounds page keeps its parts' headings, since it holds both sounds and vibration. */}
      <div className="settings-page-body" data-keep-headings={page === 'sounds' ? '' : undefined}>
        {body}
      </div>
    </SettingsFrame>
  );
}

/** A value from the account: a short grey bar until it answers, nothing if it failed. */
function fromAccount(me: MeState, value: string | undefined): React.ReactNode {
  return me.user ? value : me.loading ? <Skeleton line w={64} className="settings-row-value-skeleton" /> : undefined;
}

/** Account: who you are here and where you are signed in, then, last and in the danger zone, deleting it. */
function AccountRows({ me }: { me: MeState }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const user = me.user;
  return (
    <>
      <SettingsSection>
        <SettingsRow icon={<ProfileIcon />} title={t('profile.edit')} to="/app/profile/edit" />
        <SettingsRow
          icon={<AtIcon />}
          title={t('settings.username.title')}
          // A handle reads left to right in every language, @ first.
          value={user ? <span dir="ltr">@{user.username}</span> : fromAccount(me, undefined)}
          to={settingsPath('username')}
        />
        <SettingsRow icon={<CalendarIcon />} title={t('age.label')} value={fromAccount(me, user ? birthMonthText(t, locale, user) : undefined)} to={settingsPath('birth-month')} />
        <SettingsRow icon={<KeyIcon />} title={t('settings.password.title')} to={settingsPath('password')} />
        <SettingsRow icon={<DeviceIcon />} title={t('settings.devices.title')} to={settingsPath('devices')} />
        <SignOutEverywhere />
      </SettingsSection>
      <SettingsDanger note={t('settings.delete.help')}>
        <SettingsRow icon={<TrashIcon />} title={t('settings.delete.title')} destructive to={settingsPath('delete')} />
      </SettingsDanger>
    </>
  );
}

/** How long "Sure?" waits for the second press, as the app's other two-step buttons do. */
const ARMED_MS = 4_000;

/** Signing out of every device, this one included: the first press asks, the second does it. */
function SignOutEverywhere(): React.JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const { client, logout } = useAuth();
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), ARMED_MS);
    return () => window.clearTimeout(timer);
  }, [armed]);

  async function press(): Promise<void> {
    if (busy) return;
    if (!armed) {
      setArmed(true);
      return;
    }
    setBusy(true);
    await client.delete('/me/sessions');
    await logout();
    navigate('/');
  }

  return (
    <SettingsRow
      icon={<SignOutIcon />}
      title={t('settings.sessions.signOutEverywhere')}
      value={busy ? t('settings.devices.signingOut') : armed ? t('common.sure') : undefined}
      attention={armed}
      onClick={() => void press()}
    />
  );
}

/**
 * Content and display: the interface's language, the language lessons explain Kurmancî in, its look, the keyboard for
 * Kurdish letters, the day's row on Home, and whether the garden keeps still on this device.
 */
function DisplayRows({ me }: { me: MeState }): React.JSX.Element {
  const t = useT();
  const calm = useCalmGarden();
  const current = me.user?.locale;
  const lessonLang = me.user?.lessonLang;
  const { locale } = useI18n();
  const [theme] = useThemePreference();
  const [keyboard] = useKeyboardPrefs();
  const language = APP_LOCALES.find((l) => l.code === (isAppLocale(current) ? current : locale))?.nativeName ?? locale;
  return (
    <SettingsSection>
      <SettingsRow icon={<LanguageIcon />} title={t('language.settingsTitle')} value={language} to={settingsPath('language')} />
      <SettingsRow icon={<BookIcon />} title={t('lessonLang.title')} value={lessonLang ? lessonLangName(lessonLang) : undefined} to={settingsPath('lesson-language')} />
      <SettingsRow icon={<ThemeIcon />} title={t('settings.appearance.title')} value={t(THEME_LABEL[theme])} to={settingsPath('theme')} />
      <SettingsRow icon={<KeyboardIcon />} title={t('keyboard.settings.title')} value={t(ACCENT_LABEL[keyboard.accentMode])} to={settingsPath('keyboard')} />
      <SettingsRow
        icon={<HomeIcon />}
        title={t('settings.homeToday.title')}
        value={fromAccount(me, me.user ? t(me.user.homeToday !== false ? 'settings.on' : 'settings.off') : undefined)}
        to={settingsPath('home-today')}
      />
      <li>
        <SettingsSwitch icon={<PlantIcon />} title={t('settings.calmGarden.title')} subtitle={t('settings.calmGarden.help')} checked={calm} onChange={setCalmGarden} />
      </li>
    </SettingsSection>
  );
}

/** Privacy and social: who sees your profile, who you have blocked, and the weekly leagues. */
function PrivacyRows({ me }: { me: MeState }): React.JSX.Element {
  const t = useT();
  const user = me.user;
  return (
    <SettingsSection>
      <SettingsRow icon={<EyeIcon size={22} />} title={t('settings.privacy.title')} value={fromAccount(me, user ? t(VIS_LABEL_KEY[user.profileVisibility]) : undefined)} to={settingsPath('visibility')} />
      <SettingsRow icon={<BlockIcon />} title={t('settings.blocked.title')} to={settingsPath('blocked')} />
      <SettingsRow icon={<GiftIcon />} title={t('settings.giftLimit.title')} to={settingsPath('gift-limit')} />
      <SettingsRow
        icon={<TrophyIcon />}
        title={t('settings.leagues.title')}
        value={fromAccount(me, user ? t(user.leaguesEnabled !== false ? 'settings.on' : 'settings.off') : undefined)}
        to={settingsPath('leagues')}
      />
    </SettingsSection>
  );
}

/** Safety: the reports you made and how each went, and whether anything is limited on the account. */
function SafetyRows(): React.JSX.Element {
  const t = useT();
  const limited = useLimited();
  return (
    <SettingsSection>
      <SettingsRow icon={<FlagIcon />} title={t('reports.mine.title')} to={MY_REPORTS_PATH} />
      <SettingsRow icon={<StandingIcon />} title={t('standing.title')} value={limited ? t('settings.safety.limited') : undefined} attention={limited} to={STANDING_PATH} />
    </SettingsSection>
  );
}

/** Help and feedback: telling us what you think, the common questions, and a person to write to. */
function HelpRows(): React.JSX.Element {
  const t = useT();
  return (
    <SettingsSection>
      <SettingsRow icon={<ChatsIcon />} title={t('appFeedback.settingsTitle')} to={settingsPath('feedback')} />
      <SettingsRow icon={<HelpIcon />} title={t('footer.faq')} to="/faq" />
      <SettingsRow icon={<MailIcon />} title={t('settings.support')} subtitle={SUPPORT_EMAIL} href={`mailto:${SUPPORT_EMAIL}`} />
    </SettingsSection>
  );
}

/** About: how Hevalo teaches and who makes it, the terms and policies, and whose work it uses. */
function AboutRows(): React.JSX.Element {
  const t = useT();
  return (
    <SettingsSection>
      <SettingsRow icon={<BookIcon />} title={t('footer.teach')} to="/how-hevalo-teaches" />
      <SettingsRow icon={<HelpIcon />} title={t('settings.group.about')} to="/about" />
      <SettingsRow icon={<RulesIcon />} title={t('settings.terms')} to="/terms" />
      <SettingsRow icon={<LockIcon />} title={t('settings.privacyPolicy')} to="/privacy" />
      <SettingsRow icon={<CopyrightIcon />} title={t('footer.copyright')} to="/copyright" />
      <SettingsRow icon={<StarIcon size={22} />} title={t('about.creditsTitle')} to="/about#credits" />
    </SettingsSection>
  );
}

/** The birth month on record as the reader says it ("March 2008"), or that there is none yet. */
function birthMonthText(t: Translate, locale: string, user: MeProfile): string {
  const month = user.birthMonth ? MONTH_KEY[user.birthMonth - 1] : undefined;
  return month && user.birthYear ? `${t(month)} ${figureDigits(locale)(user.birthYear)}` : t('settings.birthMonth.none');
}

/**
 * The birth month on record, given once. With none on record, the way to the one-time question, which the app shows
 * over every page once the account it holds says one is missing.
 */
function BirthMonth({ user }: { user: MeProfile }): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  const { refreshUser } = useAuth();
  if (user.birthYear && user.birthMonth) {
    return (
      <>
        <p className="settings-birth-month">{birthMonthText(t, locale, user)}</p>
        <p className="settings-page-intro">{t('settings.birthMonth.help', { email: SUPPORT_EMAIL })}</p>
      </>
    );
  }
  return (
    <>
      <p className="settings-page-intro">{t('age.prompt.body')}</p>
      <Button onClick={() => void refreshUser()}>{t('letters.refusal.birthMonthAction')}</Button>
    </>
  );
}

/**
 * The interface language: applied at once and saved to the account in the background, since waiting would feel broken
 * on a slow connection and a failed save is easily undone. Saved on the account so it follows you to other devices.
 * Each language is written in itself and in the current language, so someone in the wrong one can find theirs.
 */
function Language({ current }: { current?: string | null }): React.JSX.Element {
  const { client, refreshUser } = useAuth();
  const { locale, setLocale } = useI18n();
  const t = useT();
  const [failed, setFailed] = useState(false);

  // Quick changes end in the last one (lib/optimistic.ts).
  const [chosen, want] = useOptimistic<AppLocale>(isAppLocale(current) ? current : locale, (next) => client.request('PATCH', '/me', { body: { locale: next } }), {
    // So /me carries the new value if this page is revisited.
    onSaved: () => void refreshUser(),
    // Revert rather than leave the interface in a language the account does not have.
    onFailed: (_, saved) => {
      setLocale(saved);
      setFailed(true);
    },
  });

  function change(next: AppLocale): void {
    setLocale(next);
    setFailed(false);
    want(next);
  }

  const name = APP_LOCALES.find((l) => l.code === locale)?.nativeName ?? locale;
  const options = useMemo(
    () =>
      offeredLocales(locale).map((l) => {
        const here = locale === 'en' ? l.englishName : nameIn(locale, l.code);
        return {
          value: l.code as AppLocale,
          title: l.nativeName,
          lang: l.code,
          subtitle: here && searchable(here) !== searchable(l.nativeName) ? here : undefined,
        };
      }),
    [locale],
  );

  return (
    <>
      <p className="settings-page-intro">{t('language.settingsHelp')}</p>
      <SettingsChoices name="language" label={t('language.settingsTitle')} value={chosen} options={options} onChange={change} />
      <p className="settings-page-note" role="status">
        {failed ? <span className="settings-page-error">{t('language.failed')}</span> : t('language.savedTo', { language: name })}
      </p>
    </>
  );
}

/** A language's name in another language, where the browser knows it. */
function nameIn(locale: string, code: string): string | null {
  try {
    const name = new Intl.DisplayNames([locale], { type: 'language' }).of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
}

/** Dark, light or the device's setting, applied at once and kept per device, since it is about the screen in front of you. */
function Appearance(): React.JSX.Element {
  const t = useT();
  const [preference, setPreference] = useThemePreference();
  return (
    <>
      <p className="settings-page-intro">{t('settings.appearance.help')}</p>
      <SettingsChoices
        name="theme"
        label={t('settings.appearance.title')}
        value={preference}
        options={THEME_PREFERENCES.map((p) => ({ value: p, title: t(THEME_LABEL[p]), subtitle: p === 'system' ? t('settings.appearance.systemHint') : undefined }))}
        onChange={setPreference}
      />
    </>
  );
}

/**
 * In or out of the weekly leagues in one tap, since a leaderboard that cannot be left is pressure the app avoids.
 * Leaving takes effect at once (off this week's table) and changes nothing else earned. Minors start out and are told
 * why.
 */
function Leagues({ enabled, minor, onChanged }: { enabled: boolean; minor: boolean; onChanged: (on: boolean) => void }): React.JSX.Element {
  const { client, refreshUser } = useAuth();
  const t = useT();
  const [msg, setMsg] = useState<string | null>(null);
  const [on, want] = useOptimistic(enabled, (next) => client.request('PATCH', '/me', { body: { leaguesEnabled: next } }), {
    onSaved: (_, sent) => {
      setMsg(t('common.saved'));
      onChanged(sent);
      void refreshUser();
    },
    onFailed: (error) => setMsg(failureText(error, t)),
  });

  function change(next: boolean): void {
    setMsg(null);
    want(next);
  }

  return (
    <>
      <p className="settings-page-intro">{t('settings.leagues.help')}</p>
      <SettingsSwitch title={t('settings.leagues.toggle')} checked={on} onChange={change} />
      {minor && <p className="settings-page-note">{t('settings.leagues.minorHint')}</p>}
      {msg && (
        <p className="settings-page-note" role="status">
          {msg}
        </p>
      )}
    </>
  );
}

/** Whether Home shows the day's row over the wall; hidden, the fire by Home's title stays and opens the day. */
function HomeToday({ shown, onChanged }: { shown: boolean; onChanged: (on: boolean) => void }): React.JSX.Element {
  const { client, refreshUser } = useAuth();
  const t = useT();
  const [msg, setMsg] = useState<string | null>(null);
  const [on, want] = useOptimistic(shown, (next) => client.request('PATCH', '/me', { body: { homeToday: next } }), {
    onSaved: (_, sent) => {
      setMsg(t('common.saved'));
      onChanged(sent);
      void refreshUser();
    },
    onFailed: (error) => setMsg(failureText(error, t)),
  });

  return (
    <>
      <p className="settings-page-intro">{t('settings.homeToday.help')}</p>
      <SettingsSwitch
        title={t('settings.homeToday.toggle')}
        checked={on}
        onChange={(next) => {
          setMsg(null);
          want(next);
        }}
      />
      {msg && (
        <p className="settings-page-note" role="status">
          {msg}
        </p>
      )}
    </>
  );
}

/**
 * Profile visibility as four rows, each with what it means, so "everyone here" and "everyone at all" are read before
 * choosing. Under 16 a profile is for friends or nobody; at 16 and 17, who would see it is said before it opens to
 * every learner, with yes and no side by side.
 */
function Privacy({
  current,
  minor,
  under16,
  onChanged,
}: {
  current: Visibility;
  minor: boolean;
  under16: boolean;
  onChanged: (v: Visibility) => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const t = useT();
  const [msg, setMsg] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [vis, want] = useOptimistic<Visibility>(current, (next) => client.request('PUT', '/me/privacy', { body: { visibility: next } }), {
    onSaved: (_, sent) => {
      setMsg(t('common.saved'));
      onChanged(sent);
    },
    onFailed: (error) => setMsg(failureText(error, t)),
  });

  function change(next: Visibility): void {
    setMsg(null);
    if (next === 'members' && minor && !under16 && vis !== 'members') setAsking(true);
    else want(next);
  }

  return (
    <>
      <p className="settings-page-intro">{t('settings.privacy.help')}</p>
      <SettingsChoices
        name="visibility"
        label={t('settings.privacy.title')}
        value={vis}
        options={VISIBILITIES.map((v) => ({
          value: v,
          title: t(VIS_LABEL_KEY[v]),
          subtitle: t(VIS_HINT_KEY[v]),
          // Under 18 a profile is never public, and under 16 it is for friends; the server refuses both too.
          disabled: (minor && v === 'everyone') || (under16 && v === 'members'),
        }))}
        onChange={change}
      />
      {minor && <p className="settings-page-note">{t(under16 ? 'settings.visibility.under16Hint' : 'settings.visibility.minorHint')}</p>}
      <Sheet open={asking} onClose={() => setAsking(false)} label={t('settings.visibility.membersSheet.title')}>
        <h2 className="report-heading">{t('settings.visibility.membersSheet.title')}</h2>
        <p className="report-intro">{t('settings.visibility.membersSheet.body')}</p>
        <div className="report-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setAsking(false)}>
            {t('settings.visibility.membersSheet.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setAsking(false);
              want('members');
            }}
          >
            {t('settings.visibility.membersSheet.confirm')}
          </button>
        </div>
      </Sheet>
      {msg && (
        <p className="settings-page-note" role="status">
          {msg}
        </p>
      )}
    </>
  );
}

function DangerZone({ onDeleted }: { onDeleted: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function del(): Promise<void> {
    setBusy(true);
    setError(null);
    const res = await client.delete<{ deletionScheduled: boolean; graceDays: number }>('/me');
    setBusy(false);
    if (res.ok) onDeleted();
    else setError(describeError(res.error, t));
  }

  return (
    <>
      <p className="settings-page-intro">{t('settings.delete.help')}</p>
      {error && <div className="msg msg-error">{error}</div>}
      {confirming ? (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy}>
            {t('common.cancel')}
          </Button>
          {/* Held, not pressed, so an ending this large cannot happen by a slip. */}
          <HoldButton tone="danger" busy={busy} onConfirm={() => void del()}>
            {t('press.holdToDelete')}
          </HoldButton>
        </div>
      ) : (
        <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>
          {t('settings.delete.title')}
        </button>
      )}
    </>
  );
}
