/** A step the first-run flow can be opened on or sent to: the welcome, the language, the sign-in choice, or signing up. */
export type FirstRunStep = 'welcome' | 'language' | 'choice' | 'username';

/** Route params for the pre-login stack. */
export type AuthStackParamList = {
  /** Everything before the app as one flow (screens/auth/FirstRunFlow), from the welcome to signing up. */
  Welcome: { at?: FirstRunStep } | undefined;
  /** `email`: what was typed on the screen that sent you here, so it is not typed twice. */
  Login: { email?: string } | undefined;
  /** Signing up: a step of the first-run flow before signing in, the claim form over the app for a guest. */
  Register: undefined;
  ForgotPassword: { email?: string } | undefined;
  /** "My parent gave me a code": a child’s own phone signing in with the eight digits (family/ChildCodeScreen). */
  ChildCode: undefined;
};

/** The first-run flow, kept as the root so the sign-in form and the others can go back to it. */
export const AUTH_INITIAL_ROUTE: keyof AuthStackParamList = 'Welcome';
