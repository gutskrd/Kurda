import { transformFileSync } from '@babel/core';
import { describe, expect, it } from 'vitest';
import { remembering } from '../../babel.config.cjs';

/** Node's own parts, which this workspace's types do not describe. */
const [URL, FS] = ['node:url', 'node:fs'];
const { fileURLToPath } = (await import(/* @vite-ignore */ URL)) as { fileURLToPath(url: string): string };
const { readFileSync } = (await import(/* @vite-ignore */ FS)) as { readFileSync(path: string, encoding: 'utf8'): string };
const SRC = fileURLToPath(import.meta.url).replace(/theme\/[^/]+$/, '');

/**
 * The pages and parts with the most on them, and those a person meets most. The build remembers what each has drawn, but
 * leaves out a whole component without a word when it cannot follow one line of it: a ref read or written while drawing,
 * a changed variable, a `finally`. Everything on it is then drawn again at every change. A small hook may be left out: what
 * needs such a line is put into one, so that the component using it is not.
 */
const FOLLOWED = [
  'chat/MessagePile.tsx',
  'chat/MessageRow.tsx',
  'comments/CommentList.tsx',
  'composer/ComposeScreen.tsx',
  'coursemap/LessonPath.tsx',
  'coursemap/SkillNodeView.tsx',
  'feed/CivakScreen.tsx',
  'feed/page/PostPage.tsx',
  'games/SoloGameShell.tsx',
  'garden/GardenPurse.tsx',
  'garden/GardenScene.tsx',
  'garden/GardenScreen.tsx',
  'leagues/Leaderboard.tsx',
  'learn/LearnBar.tsx',
  'learn/LessonsView.tsx',
  'lesson/components/FeedbackFooter.tsx',
  'library/VoicePlayer.tsx',
  'messages/MessagesScreen.tsx',
  'net/usePullRefresh.tsx',
  'screens/ProfileScreen.tsx',
  'search/SearchScreen.tsx',
  'wordle/WordleBoard.tsx',
  'wordle/WordleScreen.tsx',
];

interface Told {
  kind: string;
  fnLoc?: { start?: { line?: number } } | null;
  detail?: { reason?: string; options?: { reason?: string } };
}

/** The components of `file` the build could not follow, by line and reason; and how much it did follow. */
function readBy(file: string): { lost: string[]; followed: number } {
  const lines = readFileSync(SRC + file, 'utf8').split('\n');
  const lost: string[] = [];
  let followed = 0;
  const logger = {
    logEvent(_: unknown, told: Told): void {
      if (told.kind === 'CompileSuccess') followed += 1;
      if (!/Error|Skip/.test(told.kind)) return;
      const at = told.fnLoc?.start?.line ?? 0;
      if (!/function use[A-Z]/.test(lines[at - 1] ?? '')) lost.push(`${at} ${told.detail?.options?.reason ?? told.detail?.reason ?? told.kind}`);
    },
  };
  transformFileSync(SRC + file, {
    babelrc: false,
    configFile: false,
    code: false,
    parserOpts: { plugins: ['typescript', 'jsx'] },
    plugins: [['babel-plugin-react-compiler', { ...remembering, logger }]],
  });
  return { lost, followed };
}

describe('what the build remembers of a page', () => {
  it.each(FOLLOWED)('%s is followed whole', (file) => {
    const { lost, followed } = readBy(file);
    expect(lost).toEqual([]);
    expect(followed).toBeGreaterThan(0);
    // The largest pages take the builder seconds on a busy machine.
  }, 30_000);
});
