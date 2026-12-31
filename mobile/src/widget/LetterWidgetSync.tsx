import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Notifications from 'expo-notifications';
import { letterNoticeOf } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { pushSupported } from '../push/device';
import { reloadLetterWidget } from './reload';
import { ensureWidgetToken, forgetWidgetToken } from './tokens';
import { clearWindowDay, leaveWindowLocale } from './windowDay';
import { forgetLetterDrafts } from '../letters/drafts';
import { forgetChatDrafts } from '../chat/drafts';
import { forgetOutbox } from '../chat/outbox';
import { forgetWaitingComments } from '../comments/waiting';
import { SEARCH_RECENTS_KEY } from '../dictionary/recents';
import { deviceStore } from '../keyboard/deviceStore';

/**
 * Keeps the home-screen letter widget in step with the account. Renders nothing; mounted once under the account
 * (App.tsx) so every kind of sign-out is noticed. Signed in with pen pals, the widget gets a token (tokens.ts)
 * and reloads; signed out or a guest, the token is revoked and the widget says to open Hevalo, and unfinished
 * letters and messages are discarded (letters/drafts.ts, chat/drafts.ts). A letter notice while the app is open reloads the widget;
 * opening the app or coming back to it replaces a refused token and reloads at most every ten minutes.
 *
 * It also tells "Hevalo's window" (window.ts) the app's language and clears the learner's day from it on a sign-out; the
 * day itself comes from where the app hears of it (windowDay.ts).
 */

/** How often opening the app or coming back to it may reload the widget. */
const FRONT_RELOAD_MS = 10 * 60_000;

/** A letter notification: a pen pal's, or your own bird home with an answer (api letters/service.ts sends `kind: 'letter'`). */
export function isLetterNotice(data: unknown): boolean {
  return letterNoticeOf(data) !== null;
}

/** Sees to the widget's token, and to a reload; a token just made has reloaded the widget already. */
async function keepWidget(account: Parameters<typeof ensureWidgetToken>[0]): Promise<void> {
  if ((await ensureWidgetToken(account)) === 'kept') reloadLetterWidget({ unlessWithinMs: FRONT_RELOAD_MS });
}

export function LetterWidgetSync(): null {
  const { client, status, isGuest, user, baseUrl } = useAuth();
  const { locale } = useI18n();
  // A guest or a child has no pen pals, and an address not yet confirmed has no letters to show.
  const withLetters = status === 'signedIn' && !isGuest && user !== null && user.emailVerified !== false && user.kind !== 'child';

  useEffect(() => {
    if (status === 'restoring') return;
    if (withLetters) void keepWidget({ client, apiBase: baseUrl, locale });
    else void forgetWidgetToken();
  }, [status, withLetters, client, baseUrl, locale]);

  useEffect(() => {
    if (status !== 'restoring') void leaveWindowLocale(locale);
  }, [status, locale]);

  useEffect(() => {
    if (status !== 'signedOut') return;
    void forgetLetterDrafts();
    void forgetChatDrafts();
    void forgetOutbox();
    void forgetWaitingComments();
    void clearWindowDay();
    void deviceStore.remove(SEARCH_RECENTS_KEY).catch(() => undefined);
  }, [status]);

  useEffect(() => {
    if (!withLetters) return;
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') void keepWidget({ client, apiBase: baseUrl, locale });
    });
    return () => front.remove();
  }, [withLetters, client, baseUrl, locale]);

  useEffect(() => {
    if (!withLetters || !pushSupported()) return;
    const letterCame = (data: unknown): void => {
      if (isLetterNotice(data)) reloadLetterWidget();
    };
    const shown = Notifications.addNotificationReceivedListener((n) => letterCame(n.request.content.data));
    const tapped = Notifications.addNotificationResponseReceivedListener((r) => letterCame(r.notification.request.content.data));
    return () => {
      shown.remove();
      tapped.remove();
    };
  }, [withLetters]);

  return null;
}
