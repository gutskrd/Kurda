import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { describeError, isMaintenance } from '../api/errors';
import { useFocusRead } from '../api/focusRead';
import { useIntents } from '../api/optimistic';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { MentionRule } from '@kurda/shared';
import { useUnread } from '../messages/unread';
import { visibilityOffered, type Visibility } from '../social/format';

/**
 * The account fields Settings shows and changes, from GET /me: username, birth month, profile visibility, who may mention them, league
 * participation, whether the day's row shows on Home, and whether the user is 13–17 or below 16 (which decide what is offered). Refetched whenever a settings
 * screen comes into view, so rows reflect changes made on a page behind them. Each is null until loaded, so a row
 * shows no value rather than a guess.
 */
export interface MyAccount {
  username: string | null;
  /** The birth month on record, its fields null when none is. */
  birth: { year: number | null; month: number | null } | null;
  visibility: Visibility | null;
  /** Who may mention them; for somebody under 18, friends at most. */
  mentions: MentionRule | null;
  leagues: boolean | null;
  homeToday: boolean | null;
  /** Whether people ask before they follow this account. */
  privateAccount: boolean | null;
  minor: boolean;
  /** Known to be below 16: the profile is for friends only. */
  under16: boolean;
  /** The error from loading the account, until the next attempt; a page that needs it shows the error and a retry. */
  failed: string | null;
  retry: () => void;
  changeVisibility: (next: Visibility) => void;
  changeMentions: (next: MentionRule) => void;
  changeLeagues: (on: boolean) => void;
  changeHomeToday: (on: boolean) => void;
  changePrivateAccount: (on: boolean) => void;
}

interface Me {
  user: {
    profileVisibility: Visibility;
    mentionRule?: MentionRule;
    username: string;
    minor?: boolean;
    restrictedMode?: boolean;
    leaguesEnabled?: boolean;
    homeToday?: boolean;
    privateAccount?: boolean;
    birthYear?: number | null;
    birthMonth?: number | null;
  };
}

export function useMyAccount(): MyAccount {
  const { client, refreshUser } = useAuth();
  const { report } = useUnread();
  const { t } = useI18n();
  const [username, setUsername] = useState<string | null>(null);
  const [birth, setBirth] = useState<MyAccount['birth']>(null);
  const [visibility, setVisibility] = useState<Visibility | null>(null);
  const [mentions, setMentions] = useState<MentionRule | null>(null);
  const [leagues, setLeagues] = useState<boolean | null>(null);
  const [homeToday, setHomeToday] = useState<boolean | null>(null);
  const [privateAccount, setPrivateAccount] = useState<boolean | null>(null);
  const [minor, setMinor] = useState(false);
  const [under16, setUnder16] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const retry = useFocusRead(
    useCallback(
      (live: () => boolean) => {
        setFailed(null);
        void client.get<Me>('/me').then((res) => {
          if (!live()) return;
          if (!res.ok) {
            // Hevalo offline for a while is said by the screen over the app.
            if (!isMaintenance(res.error)) setFailed(describeError(res.error, t));
            return;
          }
          setUsername(res.data.user.username);
          setBirth({ year: res.data.user.birthYear ?? null, month: res.data.user.birthMonth ?? null });
          setVisibility(res.data.user.profileVisibility);
          setMentions(res.data.user.mentionRule ?? null);
          setMinor(res.data.user.minor === true);
          setUnder16(res.data.user.restrictedMode === true);
          setLeagues(res.data.user.leaguesEnabled !== false);
          setHomeToday(res.data.user.homeToday !== false);
          setPrivateAccount(res.data.user.privateAccount ?? null);
        });
      },
      [client, t],
    ),
  );

  // Each choice is shown at once and saved in the background; a refusal puts it back and says why.
  const privacy = useIntents<'visibility', Visibility>(
    async (_key, next) => {
      const res = await client.put('/me/privacy', { visibility: next });
      if (res.ok) setVisibility(next);
      return res;
    },
    {
      failed: (error) => {
        if (!isMaintenance(error)) Alert.alert(t('settings.privacy.title'), describeError(error, t));
      },
    },
  );
  const shownVisibility = visibility === null ? null : privacy.shown('visibility', visibility);
  const changeVisibility = (next: Visibility): void => {
    if (visibility === null || !visibilityOffered(next, minor, under16)) return;
    privacy.want('visibility', next, visibility);
  };

  const mentioning = useIntents<'mentions', MentionRule>(
    async (_key, next) => {
      const res = await client.put('/me/privacy', { mentions: next });
      if (res.ok) setMentions(next);
      return res;
    },
    {
      failed: (error) => {
        if (!isMaintenance(error)) Alert.alert(t('settings.mentions.title'), describeError(error, t));
      },
    },
  );
  const shownMentions = mentions === null ? null : mentioning.shown('mentions', mentions);
  const changeMentions = (next: MentionRule): void => {
    if (mentions !== null) mentioning.want('mentions', next, mentions);
  };

  /**
   * Join or leave the weekly leagues. Leaving removes you from this week's table at once and changes nothing else
   * you have earned.
   */
  const taking = useIntents<'leagues', boolean>(
    async (_key, on) => {
      const res = await client.patch('/me', { leaguesEnabled: on });
      if (res.ok) setLeagues(on);
      return res;
    },
    {
      failed: (error) => {
        if (!isMaintenance(error)) Alert.alert(t('settings.leagues.title'), describeError(error, t));
      },
    },
  );
  const shownLeagues = leagues === null ? null : taking.shown('leagues', leagues);
  const changeLeagues = (on: boolean): void => {
    if (leagues !== null) taking.want('leagues', on, leagues);
  };

  // The day's row on Home, or only the fire by Home's title; Home reads it from the account, so that is read again.
  const showing = useIntents<'homeToday', boolean>(
    async (_key, on) => {
      const res = await client.patch('/me', { homeToday: on });
      if (res.ok) {
        setHomeToday(on);
        void refreshUser();
      }
      return res;
    },
    {
      failed: (error) => {
        if (!isMaintenance(error)) Alert.alert(t('settings.homeToday.title'), describeError(error, t));
      },
    },
  );
  // Private or open; the words for who sees a day follow it, so the account is read again.
  const closing = useIntents<'private', boolean>(
    async (_key, on) => {
      const res = await client.put('/me/privacy', { privateAccount: on });
      if (res.ok) {
        setPrivateAccount(on);
        void refreshUser();
        // Whoever waited is let in when it opens.
        if (!on) report({ requests: 0 });
      }
      return res;
    },
    {
      failed: (error) => {
        if (!isMaintenance(error)) Alert.alert(t('settings.private.title'), describeError(error, t));
      },
    },
  );
  const shownPrivate = privateAccount === null ? null : closing.shown('private', privateAccount);
  const changePrivateAccount = (on: boolean): void => {
    if (privateAccount !== null) closing.want('private', on, privateAccount);
  };

  const shownHomeToday = homeToday === null ? null : showing.shown('homeToday', homeToday);
  const changeHomeToday = (on: boolean): void => {
    if (homeToday !== null) showing.want('homeToday', on, homeToday);
  };

  return {
    username,
    birth,
    visibility: shownVisibility,
    mentions: shownMentions,
    leagues: shownLeagues,
    homeToday: shownHomeToday,
    privateAccount: shownPrivate,
    minor,
    under16,
    failed,
    retry,
    changeVisibility,
    changeLeagues,
    changeHomeToday,
    changePrivateAccount,
    changeMentions,
  };
}
