import { useEffect, useRef, useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../auth/AuthContext';
import type { FlowStep } from '../../auth/guide/StepFlow';
import { haptic } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import { currentMaintenance } from '../../maintenance/maintenance';
import type { AuthStackParamList, FirstRunStep } from '../../navigation/authStack';
import { INTRO_KEYS, useIntroSteps } from '../../onboarding/introSteps';
import { holdJourney, releaseJourney } from '../../onboarding/journey';
import { useRoadSteps } from '../../road/RoadBuilder';
import { useRoadDraft } from '../../road/useRoadDraft';
import { Finale } from '../../welcome/Finale';
import { SkyFlow } from '../../welcome/SkySheet';
import { WelcomeWorld } from '../../welcome/world';
import { GuestStartFlow } from './GuestStartFlow';
import { useSignUpSteps } from './signUpSteps';

type Props = NativeStackScreenProps<AuthStackParamList, 'Welcome'> & {
  /** Where a fresh start opens: the welcome on a first launch, the sign-in choice after that. */
  opensOn: FirstRunStep;
  /** The learner is past the intro, so a later launch opens on the sign-in choice. */
  onIntroSeen: () => void;
};

/** How many of `steps` the dots count. */
const counted = (steps: readonly FlowStep[]): number => steps.filter((s) => !s.alone).length;

/** The road's questions, for unsealing a road someone comes back to change. */
const ROAD_KEYS: ReadonlySet<string> = new Set(['dialect', 'for', 'level', 'goal', 'when', 'name']);

/**
 * Everything before the app, as one step-by-step flow on the welcome's evening sky (welcome/): the welcome and its
 * swipe, then on a sheet under one bar the language (onboarding/introSteps), the road (road/RoadBuilder),
 * the end where the oak grows and the ways in wait (welcome/Finale), and signing up (signUpSteps), after which the
 * emailed code carries the same bar on (onboarding/journey). Sign-in, the reset form
 * and a child's code open over it from the choice; trying as a guest takes its place until left.
 *
 * With the road built, the choice leads with the first lesson: it starts a guest session straight away, the road
 * bringing its goal (RoadDraftApplier), and the lesson opens as the app comes up. The account is offered when the
 * lesson ends (lesson/components/SaveProgressOffer.tsx), where claiming it keeps what was learned.
 */
export function FirstRunFlow({ navigation, route, opensOn, onIntroSeen }: Props): React.JSX.Element {
  const { t } = useI18n();
  const { continueAsGuest, ended } = useAuth();
  const { draft } = useRoadDraft();
  const [guest, setGuest] = useState(false);
  // The server would not start another guest here: the guest flow opens on its answer to that (GuestStartFlow).
  const [refused, setRefused] = useState(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  // Where the flow is, so coming back from trying as a guest returns to the same step.
  const at = useRef<string>(route.params?.at ?? opensOn);
  const introSeen = useRef(!(INTRO_KEYS as readonly string[]).includes(opensOn));

  const intro = useIntroSteps({ skipTo: 'dialect', onHaveAccount: () => navigation.navigate('Login') });
  const road = useRoadSteps({ mode: 'draft', onHaveAccount: () => navigation.navigate('Login'), look: 'sky' });
  // The questions before the choice: the welcome and the choice stand alone and are not counted among them.
  const beforeChoice = counted(intro) + road.steps.length;
  const signUp = useSignUpSteps({
    onSignIn: (email) => navigation.navigate('Login', email ? { email } : undefined),
    onForgotPassword: (email) => navigation.navigate('ForgotPassword', { email }),
    // The code's screen takes over the moment the account exists, so its place is left before asking.
    creating: (made) => {
      if (made === null) holdJourney({ before: counted(steps), count: counted(steps) + 1 }, 'code');
      else if (!made) releaseJourney();
    },
  });

  const firstLesson = async (): Promise<void> => {
    if (starting) return;
    setStarting(true);
    setStartError(null);
    const error = await continueAsGuest();
    // Started: the app root shows the signed-in screens, and this flow is gone.
    if (!error) return;
    setStarting(false);
    haptic('error');
    if (error.code === 'SIGNUP_REJECTED') {
      setRefused(true);
      setGuest(true);
      return;
    }
    // Maintenance is shown by the screen over the app, not under the button.
    if (!currentMaintenance()) setStartError(error.message);
  };

  const choice: FlowStep = {
    key: 'choice',
    question: draft ? t('register.road.title') : t('welcome.title'),
    says: t('guide.welcome.says'),
    alone: true,
    render: (tools) => (
      <Finale
        road={draft}
        ended={ended}
        onEmail={() => tools.goTo('username')}
        onSignIn={() => navigation.navigate('Login')}
        onGuest={() => setGuest(true)}
        onFirstLesson={() => void firstLesson()}
        starting={starting}
        startError={startError}
        onChildCode={() => navigation.navigate('ChildCode')}
        // An account made with Apple or Google asks the birth month next, as two more steps of the same dots.
        beforeProvider={() => holdJourney({ before: beforeChoice, count: beforeChoice + 2 }, 'birth')}
        onBack={tools.back}
      />
    ),
  };
  const steps: FlowStep[] = [...intro, ...road.steps, choice, ...signUp.steps];

  // A link asking for a step (Create account on the sign-in form) moves the flow there each time it is followed.
  const [request, setRequest] = useState<{ key: string; seq: number } | null>(null);
  const asked = route.params?.at;
  useEffect(() => {
    if (asked) setRequest((r) => ({ key: asked, seq: (r?.seq ?? 0) + 1 }));
  }, [asked, route.params]);

  const onStep = (key: string): void => {
    at.current = key;
    if (!introSeen.current && !(INTRO_KEYS as readonly string[]).includes(key)) {
      introSeen.current = true;
      onIntroSeen();
    }
    if (ROAD_KEYS.has(key)) road.unseal();
  };

  if (guest) {
    return (
      <GuestStartFlow
        refused={refused}
        onExit={() => setGuest(false)}
        onSignIn={() => {
          setGuest(false);
          navigation.navigate('Login');
        }}
        // Signing up opens where the email button leads, the first of its questions.
        onRegister={() => {
          at.current = 'username';
          setGuest(false);
        }}
      />
    );
  }

  return (
    // The welcome's evening holds the whole flow; opened past the welcome, the sky is already up.
    <WelcomeWorld opened={opensOn !== 'welcome'}>
      <SkyFlow
        steps={steps}
        initialStep={at.current}
        goTo={request}
        onStep={onStep}
        notice={signUp.notice}
        // On the last step the account is made, and the app root moves on to the emailed code by itself.
        onFinish={() => undefined}
        testID="first-run"
      />
    </WelcomeWorld>
  );
}
