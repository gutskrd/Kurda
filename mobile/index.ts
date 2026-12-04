import { registerRootComponent } from 'expo';
import App from './App';
import { installCrashReporting } from './src/errors/crashReporting';
import { registerLetterWidget } from './src/widget/register';
// Loaded as the app starts, so the vibration switch is read before the first buzz; a screen loads it only when it buzzes.
import './src/feedback/haptics';

// before the first render, so an error in the first frame is reported like any other
installCrashReporting();
registerRootComponent(App);
// Android may run this code with no screen at all, only to update the home-screen letter widget
registerLetterWidget();
