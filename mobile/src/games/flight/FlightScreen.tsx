import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewProps } from 'react-native-webview';
import {
  FLIGHT_GAME,
  FLIGHT_TEXT_KEYS,
  FLIGHT_TEXT_SOURCES,
  flightRounds,
  isLetterBird,
  localeDir,
  roundLocale,
  readFlightSaved,
  readFlightToHost,
  type FlightConfig,
  type FlightSaved,
  type FlightTexts,
  type FlightToPage,
  type LettersHome,
} from '@kurda/shared';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { useAuth } from '../../auth/AuthContext';
import { reportUndrawnFlight } from '../../errors/crashReporting';
import { haptic } from '../../feedback/haptics';
import { soundsOn } from '../../feedback/soundPref';
import { useI18n } from '../../i18n/I18nContext';
import { dialectNameKey } from '../../i18n/dialectName';
import { deviceStore } from '../../keyboard/deviceStore';
import { useCourseDialect } from '../../learn/courseDialect';
import { useHardwareBack } from '../../navigation/hardwareBack';
import { ScreenHeader } from '../../navigation/ScreenHeader';
import { askLeaveGame } from '../../play/backOut';
import { useRoundUnderWay } from '../../play/roundUnderWay';
import { ClayButton, ErrorRetry } from '../../theme/glass';
import { Loading } from '../../theme/Loading';
import { useTheme } from '../../theme/ThemeProvider';
import { layout } from '../../theme/tokens';
import { RoundPlayed, useDailyRound } from '../dailyRound';
import { useAvailability } from '../learnGames';
import { useReader } from '../reader';
import { FLIGHT_HAPTICS, FLIGHT_KEPT, answerPage, type PhoneFlightHost } from './host';
import { flightSource, fromFlightPage, saidByFlightPage } from './page';
import { readFlightPage } from './pageFile';

type LoadRequest = Parameters<NonNullable<WebViewProps['onShouldStartLoadWithRequest']>>[0];

/** Room for the phone's own bars, as the page is told it; more than any phone has is a mistake. */
const inset = (px: number): number => Math.max(0, Math.min(200, Math.round(px)));

/**
 * Kevok on the phone: the website's flight, carried in the app (page.ts), in a web view that fills the screen, with the phone as its
 * host (host.ts). The phone makes and grades rounds on the server, keeps the bests on the device and gives the haptics;
 * the page draws everything, its own way out included. Until the page has its config, and if it cannot load, the
 * screen shows its own loading and retry, with a way back. Once the day's round is played (games/dailyRound.tsx) the
 * screen says when the next one comes in the flight's place.
 */
export function FlightScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const reader = useReader();
  const { colors, scheme } = useTheme();
  const dialect = useCourseDialect();
  const { availability, failed, reload } = useAvailability(dialect);
  const reduceMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const view = useRef<WebView<object>>(null);
  // The learner's own letter bird; the first, grey one when they have none or letters are not theirs to use.
  const [bird, setBird] = useState<number | null>(null);
  const [saved, setSaved] = useState<FlightSaved | null>(null);
  // The page has its config and draws the flight; until then the screen's own loading covers it.
  const [flying, setFlying] = useState(false);
  const [broken, setBroken] = useState(false);
  const [html, setHtml] = useState<string | null>(null);
  // Between the page's start and finish of a run: Android's back then asks first, as every other game's does.
  const [inRun, setInRun] = useState(false);
  useRoundUnderWay(inRun);
  // Bumped to load the page afresh after it failed.
  const [loads, setLoads] = useState(0);
  const pageReady = useRef(false);
  const round = useDailyRound('cloud-flight');
  const { asking, spent, refused } = round;

  useEffect(() => {
    let live = true;
    void client.get<Pick<LettersHome, 'bird'>>('/letters/bird').then((res) => {
      if (live) setBird(res.ok && isLetterBird(res.data.bird) ? res.data.bird : 0);
    });
    void deviceStore.get(FLIGHT_KEPT).then((raw) => {
      let kept: unknown = null;
      try {
        kept = raw === null ? null : JSON.parse(raw);
      } catch {
        // a damaged copy reads as nothing kept
      }
      if (live) setSaved(readFlightSaved(kept));
    });
    return () => {
      live = false;
    };
  }, [client]);

  useEffect(() => {
    let live = true;
    readFlightPage().then(
      (page) => live && setHtml(page),
      () => live && setBroken(true),
    );
    return () => {
      live = false;
    };
  }, [loads]);

  const difficulties = useMemo(() => availability?.games.find((g) => g.id === FLIGHT_GAME)?.difficulties ?? null, [availability]);
  const top = inset(insets.top);
  const bottom = inset(insets.bottom);

  const config = useMemo<FlightConfig | null>(() => {
    if (!difficulties || bird === null || !saved) return null;
    return {
      texts: Object.fromEntries(FLIGHT_TEXT_KEYS.map((key) => [key, t(FLIGHT_TEXT_SOURCES[key])])) as FlightTexts,
      locale,
      dir: localeDir(locale),
      dialectName: t(dialectNameKey(dialect)),
      kurdishDir: dialect === 'ckb' ? 'rtl' : 'ltr',
      difficulties,
      bird,
      // With Settings → Sounds off, the flight opens silent too.
      saved: soundsOn() ? saved : { ...saved, muted: true },
      reduceMotion,
      insets: { top, bottom },
    };
  }, [bird, bottom, dialect, difficulties, locale, reduceMotion, saved, t, top]);

  const rounds = useMemo(
    () =>
      flightRounds(
        async <T,>(path: string, body?: unknown) => {
          const res = await client.post<T>(path, body);
          if (!res.ok) refused(res.error);
          return res;
        },
        dialect,
        roundLocale(reader, dialect),
      ),
    [client, dialect, reader, refused],
  );

  // The page's messages are answered with what is current when each arrives, not when the view was first drawn.
  const host = useRef<PhoneFlightHost | null>(null);
  useEffect(() => {
    host.current = {
      rounds,
      config: () => config,
      // What the page says about sound is kept only when it was the page's own switch and not Settings that opened it silent.
      save: (next) => void deviceStore.set(FLIGHT_KEPT, JSON.stringify(soundsOn() || !saved ? next : { ...next, muted: saved.muted })),
      haptic: (kind) => haptic(FLIGHT_HAPTICS[kind]),
      undrawn: reportUndrawnFlight,
      exit: onExit,
    };
  });

  const send = (message: FlightToPage): void => {
    view.current?.postMessage(JSON.stringify(message));
    if (message.type === 'config') setFlying(true);
  };

  // The config can be ready after the page is; then it goes as soon as it is known.
  useEffect(() => {
    if (config && pageReady.current && !flying) {
      view.current?.postMessage(JSON.stringify({ type: 'config', config } satisfies FlightToPage));
      setFlying(true);
    }
  }, [config, flying]);

  const retry = (): void => {
    pageReady.current = false;
    setFlying(false);
    setInRun(false);
    setBroken(false);
    setLoads((n) => n + 1);
    if (!availability) reload();
  };

  const ended = (): void => {
    reportUndrawnFlight('the page was ended');
    setBroken(true);
  };

  // The same object while nothing in it changes, since a new one would load the page afresh.
  const source = useMemo(() => (html === null ? null : flightSource(html, scheme === 'dark')), [html, scheme]);
  const unreachable = broken || (failed && !availability);
  // The flight is on the screen, or on its way there: not while it is asked whether there is one today, nor once it is played.
  const open = !asking && !spent;
  useHardwareBack(open && flying && inRun && !unreachable ? () => askLeaveGame(t, onExit) : null);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} testID="flight">
      {/* Out of the way while the flight fills the screen; the page keeps clear of the notch and home bar itself. */}
      <StatusBar hidden={open && flying && !unreachable} animated />
      {unreachable || !open || !source ? null : (
        <WebView
          key={loads}
          ref={view}
          source={source}
          originWhitelist={['https://*']}
          javaScriptEnabled
          domStorageEnabled
          scrollEnabled={false}
          bounces={false}
          overScrollMode="never"
          setSupportMultipleWindows={false}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          contentInsetAdjustmentBehavior="never"
          // The page alone: a link can never take the view somewhere else.
          onShouldStartLoadWithRequest={(request: LoadRequest) => fromFlightPage(request.url)}
          onMessage={(event) => {
            if (!saidByFlightPage(event.nativeEvent.url) || !host.current) return;
            const message = readFlightToHost(event.nativeEvent.data);
            if (!message) return;
            if (message.type === 'ready') pageReady.current = true;
            if (message.type === 'start' || message.type === 'finish') setInRun(message.type === 'start');
            void answerPage(message, host.current).then((reply) => {
              if (reply) send(reply);
            });
          }}
          onError={() => setBroken(true)}
          // A phone short of room can end the page while it runs: it is offered again, and opens in a simpler look.
          onRenderProcessGone={ended}
          onContentProcessDidTerminate={ended}
          style={[styles.page, { backgroundColor: colors.background }, flying ? null : styles.waiting]}
        />
      )}
      {open && flying && !unreachable ? null : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} testID="flight-waiting">
          <ScreenHeader title={t('games.flight.name')} onBack={onExit} />
          {spent ? (
            <View style={styles.played}>
              <RoundPlayed round={round}>
                <ClayButton label={t('games.solo.backToGames')} tone="neutral" onPress={onExit} />
              </RoundPlayed>
            </View>
          ) : unreachable ? (
            <ErrorRetry onRetry={retry} />
          ) : (
            <Loading size="large" style={styles.loading} />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  page: { flex: 1 },
  // Drawn but not yet shown, so the page loads behind the screen's own loading.
  waiting: { opacity: 0 },
  loading: { flex: 1 },
  played: { flex: 1, justifyContent: 'center', padding: layout.gutter },
});
