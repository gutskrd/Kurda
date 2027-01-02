import { registerRootComponent } from 'expo';
import App from './App';
import { readReducedMotion } from './src/a11y/useReducedMotion';
import { installCrashReporting } from './src/errors/crashReporting';
import { loadAutoplayPref } from './src/feedback/autoplayPref';
import { loadPostVoicePref } from './src/feedback/postVoicePref';
import { loadSoundPref } from './src/feedback/soundPref';
import { loadCharacterVoicesPref } from './src/feedback/voicesPref';
import { holdSplash } from './src/navigation/launch/holdSplash';
import { wakeGestures } from './src/navigation/launch/wakeGestures';
import { startStoreConsent } from './src/storeConsent/storeConsent';
import { registerLetterWidget } from './src/widget/register';
// Loaded as the app starts, so the vibration switch is read before the first buzz; a screen loads it only when it buzzes.
import './src/feedback/haptics';

holdSplash();
// before the first render, so an error in the first frame is reported like any other
installCrashReporting();
// The sound switches, read before anything plays, so the first chime or spoken line already follows them.
void Promise.all([loadSoundPref(), loadAutoplayPref(), loadPostVoicePref(), loadCharacterVoicesPref()]).catch(() => undefined);
// Before the first screen, so it does not animate in full under Reduce Motion.
readReducedMotion();
// On iPhone, notes the first version this phone ran and takes a parent's answers about a significant change.
startStoreConsent();
// Android's first page cannot be drawn without it.
wakeGestures();
registerRootComponent(App);
// Android may run this code with no screen at all, only to update the home-screen letter widget
registerLetterWidget();
