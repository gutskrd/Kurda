import type { MakerVoice, PostVoice } from '@kurda/shared';
import type { Translate } from '../i18n/I18nProvider';
import type { Author } from './PostAuthor';

/** Whose post it is: its author, and the others who made it with them where there are any. */
export interface Made {
  author: Author;
  makers?: readonly Author[];
}

/** Everybody who made a post together, whoever can still be shown first; null for one person's post. */
export function makersOf({ author, makers }: Made): Author[] | null {
  if (!makers?.length) return null;
  const all = [author, ...makers];
  return [...all.filter((p) => !p.unavailable), ...all.filter((p) => p.unavailable)];
}

const nameOf = (p: Author, t: Translate): string => (p.unavailable ? t('account.unavailableByline') : p.displayName?.trim() || p.username);

/** One name, both names of two, or one and how many more. */
export function madeBy(post: Made, t: Translate): string {
  const people = makersOf(post);
  if (!people) return nameOf(post.author, t);
  const name = nameOf(people[0]!, t);
  return people.length === 2 ? t('post.made.two', { name, other: nameOf(people[1]!, t) }) : t('post.made.many', { name, count: people.length - 1 });
}

/** Everybody by name, for whoever rests on the line; undefined for one person's post. */
export function madeByAll(post: Made, t: Translate): string | undefined {
  const people = makersOf(post);
  return people ? `${t('post.made.title')}: ${people.map((p) => nameOf(p, t)).join(', ')}` : undefined;
}

/** What is said on a post, each with a name to it: its writer's voice, or those of the people who made it together. */
export function voicesOf(post: Made & { voice?: PostVoice | null; voices?: MakerVoice[] }, t: Translate): { name: string | null; voice: PostVoice; label: string }[] {
  if (!post.voices?.length) return post.voice ? [{ name: null, voice: post.voice, label: t('post.voice') }] : [];
  const people = [post.author, ...(post.makers ?? [])];
  return post.voices.flatMap((voice) => {
    const by = people.find((p) => p.id === voice.by);
    const name = by ? nameOf(by, t) : null;
    return name ? [{ name, voice, label: `${name}: ${t('post.voice')}` }] : [];
  });
}
