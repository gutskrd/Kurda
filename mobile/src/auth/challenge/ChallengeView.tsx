import { StyleSheet, View } from 'react-native';
import { WebView, type WebViewProps } from 'react-native-webview';
import { challengeUrl, fromPage, readMessage, saidByPage, type ChallengeAction, type ChallengeMessage } from './page';

/** The check runs on the phone; the web build has its own file, where it does not (ChallengeView.web.tsx). */
export const CHALLENGE_RUNS = true;

/** The tick box's height when the check asks for a tap, with a little room under it. */
const ASKING_HEIGHT = 72;

type LoadRequest = Parameters<NonNullable<WebViewProps['onShouldStartLoadWithRequest']>>[0];

/**
 * The check's page in a web view (page.ts). Out of sight and taking no room while it works alone; shown at the tick
 * box's height when it asks for a tap. It may not leave its page, and only its page is listened to.
 */
export function ChallengeView({
  action,
  locale,
  dark,
  shown,
  onMessage,
}: {
  action: ChallengeAction;
  locale: string;
  dark: boolean;
  shown: boolean;
  onMessage: (message: ChallengeMessage) => void;
}): React.JSX.Element {
  return (
    <View
      style={shown ? styles.shown : styles.hidden}
      pointerEvents={shown ? 'auto' : 'none'}
      // Nothing to read while it works out of sight.
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      aria-hidden={!shown}
      testID="challenge"
    >
      <WebView
        source={{ uri: challengeUrl(action, locale, dark) }}
        originWhitelist={['https://*']}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        // The page itself, and the check's own frames inside it; a link in the tick box does not take the view away.
        onShouldStartLoadWithRequest={(request: LoadRequest) => !request.isTopFrame || fromPage(request.url)}
        onMessage={(event) => {
          if (!saidByPage(event.nativeEvent.url)) return;
          const message = readMessage(event.nativeEvent.data);
          if (message) onMessage(message);
        }}
        onError={() => onMessage({ kind: 'error' })}
        onHttpError={() => onMessage({ kind: 'error' })}
        style={styles.page}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // A pixel rather than nothing, so the page keeps running while out of sight.
  hidden: { height: 1, opacity: 0, overflow: 'hidden' },
  shown: { height: ASKING_HEIGHT, marginBottom: 8 },
  page: { backgroundColor: 'transparent' },
});
