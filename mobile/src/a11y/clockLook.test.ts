import { describe, expect, it } from 'vitest';

/** Node's own part, which this workspace's types do not describe. */
const FS = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ FS)) as { readFileSync(path: URL, encoding: 'utf8'): string };
const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const library = (path: string): string => read(`../../../node_modules/${path}`);

/** Nothing on a phone complains when one of these is gone: the clock only stands dark on a dark page again. */
describe('the clock over Hevalo’s pages on an iPhone', () => {
  const own = read('../../modules/hevalo-front/ios/HevaloClockSubscriber.swift');

  it('is taught as the app starts', () => {
    const { apple } = JSON.parse(read('../../modules/hevalo-front/expo-module.config.json')) as { apple: { appDelegateSubscribers: string[] } };
    expect(apple.appDelegateSubscribers).toEqual(['HevaloClockSubscriber']);
    expect(own).toContain('public class HevaloClockSubscriber: ExpoAppDelegateSubscriber');
  });

  it('asks pages that still go by the name the navigation library gives them, and still answer for themselves', () => {
    const [, page] = /NSClassFromString\("(\w+)"\)/.exec(own)!;
    expect(library('react-native-screens/ios/RNSScreen.h')).toContain(`@interface ${page} : UIViewController`);
    const answers = library('react-native-screens/ios/RNSScreen.mm');
    expect(answers).toContain('- (UIStatusBarStyle)preferredStatusBarStyle\n');
    expect(answers).toContain('- (BOOL)prefersStatusBarHidden\n');
  });

  it('takes the answer from a page that knows what the app asked for', () => {
    const root = library('expo-modules-core/ios/ReactDelegates/ExpoRootViewController.swift');
    expect(root).toMatch(/var preferredStatusBarStyle: UIStatusBarStyle \{\s+return RCTStatusBarAppearance\.style/);
    expect(root).toMatch(/var prefersStatusBarHidden: Bool \{\s+return RCTStatusBarAppearance\.hidden/);
  });
});
