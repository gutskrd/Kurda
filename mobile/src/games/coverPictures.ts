import type { ImageSourcePropType } from 'react-native';
import type { CoverName } from '@kurda/shared';
import peyvok from '../../assets/covers/peyvok.webp';
import rhyme from '../../assets/covers/rhyme.webp';
import race from '../../assets/covers/race.webp';
import memoryThief from '../../assets/covers/memory-thief.webp';
import detective from '../../assets/covers/detective.webp';
import lastLetter from '../../assets/covers/last-letter.webp';
import impostor from '../../assets/covers/impostor.webp';
import whoAmI from '../../assets/covers/who-am-i.webp';
import quiz from '../../assets/covers/quiz.webp';
import cloudFlight from '../../assets/covers/cloud-flight.webp';
import colouring from '../../assets/covers/colouring.webp';
import buildSentence from '../../assets/covers/build-sentence.webp';
import hearIt from '../../assets/covers/hear-it.webp';
import proverbs from '../../assets/covers/proverbs.webp';
import riddles from '../../assets/covers/riddles.webp';
import practiceMistakes from '../../assets/covers/practice-mistakes.webp';
import practiceWords from '../../assets/covers/practice-words.webp';
import practiceListen from '../../assets/covers/practice-listen.webp';
import practiceSpeak from '../../assets/covers/practice-speak.webp';
import practiceChapter from '../../assets/covers/practice-chapter.webp';

/** Every cover as a still picture, made from its drawing by mobile/scripts/generate-covers.ts. */
export const COVER_PICTURES: Readonly<Record<CoverName, ImageSourcePropType>> = {
  peyvok,
  rhyme,
  race,
  'memory-thief': memoryThief,
  detective,
  'last-letter': lastLetter,
  impostor,
  'who-am-i': whoAmI,
  quiz,
  'cloud-flight': cloudFlight,
  colouring,
  'build-sentence': buildSentence,
  'hear-it': hearIt,
  proverbs,
  riddles,
  'practice-mistakes': practiceMistakes,
  'practice-words': practiceWords,
  'practice-listen': practiceListen,
  'practice-speak': practiceSpeak,
  'practice-chapter': practiceChapter,
};
