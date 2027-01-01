import type { RootStackParamList, TabParamList } from '../navigation/rootStack';
import { warmSounds, type SoundPlace } from './sounds';

/** The pages a right or wrong answer, a message or the garden is heard on. Anywhere else a sound loads the first time it plays. */
const HEARD_ON: Partial<Record<keyof RootStackParamList | keyof TabParamList, SoundPlace>> = {
  Lesson: 'answers',
  Practice: 'answers',
  JumpTest: 'answers',
  Wordle: 'answers',
  WordleBattle: 'answers',
  Rhyme: 'answers',
  RhymeMatch: 'answers',
  LastLetter: 'answers',
  Impostor: 'answers',
  Quiz: 'answers',
  WhoAmI: 'answers',
  Race: 'answers',
  BuildSentence: 'answers',
  HearIt: 'answers',
  Colouring: 'answers',
  MemoryThief: 'answers',
  Detective: 'answers',
  StoryGame: 'answers',
  Riddle: 'answers',
  ProverbRound: 'answers',
  Alphabet: 'answers',
  Chat: 'chat',
  GroupThread: 'chat',
  Garden: 'garden',
};

let place: SoundPlace | undefined;
let stop = (): void => undefined;

/** Called with the page in front whenever it changes: readies what is heard on it once it stands. */
export function soundsFor(page: string | undefined): void {
  const next = HEARD_ON[page as keyof typeof HEARD_ON];
  if (next === place) return;
  stop();
  place = next;
  stop = next ? warmSounds(next) : () => undefined;
}
