import { afterEach, vi } from 'vitest';
import { configure } from '@testing-library/dom';
import { forgetKept } from '../api/kept';
import { resetSheetTurns } from '../theme/sheetTurns';
import { resetWebViews } from '../auth/challenge/testing/webview';
import { onlyPhoneIntl } from './phoneIntl';

/* Words are tested with the little a phone's engine knows of languages, not with all this machine does. */
onlyPhoneIntl();

/* Tests never reach the network: any fetch a test has not stubbed fails here as a network error. */
globalThis.fetch = (() => Promise.reject(new TypeError('tests do not reach the network'))) as typeof fetch;

/* The live connection's address is the live server too, so a socket a test has not stubbed never opens. */
globalThis.WebSocket = class extends EventTarget {
  readyState = 0;
  send(): void {}
  close(): void {}
} as unknown as typeof WebSocket;

/*
 * A longer wait for findBy… and waitFor: react-native-web screens with art can take more than a second to draw
 * when the whole suite runs on a busy machine. Passing tests are no slower, since the wait ends early.
 */
configure({ asyncUtilTimeout: 4000 });

/* The browser's views stand in for the phone's; a list of theirs leaves no timer behind when its page is gone. */
vi.mock('react-native-web', async (original) => (await import('./quietLists')).withQuietLists(await original()));

/* Whether the phone is online, and its own files, are native modules; every test gets stand-ins: online, and with nowhere to write. */
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null, cacheDirectory: null, deleteAsync: async () => undefined }));

/* Pictures for the home-screen window are cut by the phone and kept in its files; every test gets the browser's, which keeps none. */
vi.mock('../widget/ownPictures', () => import('../widget/ownPictures.web'));

/* The clipboard is a native module; every test gets the stand-in, which records what was copied. */
vi.mock('expo-clipboard', () => import('../reports/testing/stubs'));

/* What opened the app, a link or a tapped notification, is the phone's to say; in every test it was opened from its icon. */
vi.mock('expo-linking', () => ({ getInitialURL: async () => null }));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));

/* The phone's own status bar is not on a page a test can see. */
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));

/* Gradients are drawn natively; every test gets a plain view in their place. */
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));

/* Drags and the motion that follows them run in the phone's own engine; every test gets stand-ins on the one thread it has. */
vi.mock('react-native-gesture-handler', () => import('./gestures'));
vi.mock('react-native-reanimated', () => import('./reanimated'));
vi.mock('react-native-worklets', () => import('./worklets'));

/* The keyboard is the phone's; every test gets one it can move itself. */
vi.mock('react-native-keyboard-controller', () => import('./keyboard'));

/* Pictures from the internet are drawn by the phone's own picture engine; every test gets react-native's image in its place. */
vi.mock('expo-image', () => import('./picture'));

/* Drawings are painted with Skia, which tests cannot run; every test gets a stand-in that shows them as SVG paths. */
vi.mock('@shopify/react-native-skia', () => import('./skia'));

/* The welcome's glass is drawn with Skia, which tests cannot run; every test gets a stand-in that draws nothing. */
vi.mock('../welcome/Glass', () => import('../welcome/testing/glass'));

/* So is a page that turns: its stand-in takes no picture of a page, and so the pages slide. */
vi.mock('../theme/TurningSheet', () => import('../theme/TurningSheet.web'));

/* The phone requires each language's strings by name, which only the bundler resolves; tests import them all instead. */
vi.mock('../i18n/catalogueFiles', () => import('../i18n/testing/catalogueFiles'));

/* Web views are native; every test gets a stand-in whose page a test can play (auth/challenge/testing/webview). */
vi.mock('react-native-webview', () => import('../auth/challenge/testing/webview'));

/* The game's page is a file the bundler puts in the app; every test gets an empty one. */
vi.mock('../games/flight/pageFile', () => ({ readFlightPage: async () => '<html lang="en"></html>' }));

/* Tests run without the human check, as the web build does; the check's own tests put the phone's view back. */
vi.mock('../auth/challenge/ChallengeView', () => import('../auth/challenge/ChallengeView.web'));

/* Every test has agreed to pictures being checked (legal/pictureCheck.ts); that question's own tests use the real one. */
vi.mock('../legal/pictureCheck', () => ({ allowsPictureCheck: () => Promise.resolve(true), pictureCheckAllowed: () => true }));

/*
 * Each test starts with no sheet up or just gone, since sheets that open by themselves take turns (theme/sheetTurns),
 * and with no page held from the test before (api/kept).
 */
afterEach(() => {
  forgetKept();
  resetSheetTurns();
  resetWebViews();
});

/*
 * Home's day and a finished lesson tell the home-screen widget (widget/windowDay.ts), so nearly every screen reaches the
 * phone's keystore and the Android widget library, which only a phone can load. A test that means to look at either
 * mocks it itself.
 */
// The microphone and the player are native; a test that hears or records drives these stand-ins (recording/testing/fakeMic).
vi.mock('expo-audio', () => import('../recording/testing/fakeMic'));
vi.mock('expo-video', () => import('../roj/film/testing/video'));
// So is what keeps the screen lit while one of them is at work.
vi.mock('expo-keep-awake', () => ({ activateKeepAwakeAsync: async () => undefined, deactivateKeepAwake: async () => undefined }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => undefined, deleteItemAsync: async () => undefined }));
vi.mock('react-native-android-widget', () => ({ requestWidgetUpdate: async () => undefined, registerWidgetTaskHandler: () => undefined }));
