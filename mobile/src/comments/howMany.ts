import type { Translate } from '../api/errors';

/** "3 comments", "1 comment", and only "Comments" while there are none; `figure` is the number as it is written. */
export function howManyComments(count: number, figure: string, t: Translate): string {
  if (count === 0) return t('comments.title');
  return count === 1 ? t('composer.commentOne') : t('feed.comments', { count: figure });
}
