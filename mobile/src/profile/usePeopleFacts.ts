import { useNavigation } from '@react-navigation/native';
import type { FollowList, ProfileCounts } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber } from '../i18n/format';
import type { RootNavigation } from '../navigation/rootStack';
import type { ProfileFact } from './ProfileFacts';

/**
 * The three figures beside a face, on every profile: what they posted, who follows them and whom they follow. The first
 * goes down to the posts, the others open the people. `counts` is null while it loads. `closed`: a private account
 * shows the figures to somebody it has not let in, and nothing behind them.
 */
export function usePeopleFacts(person: { userId: string; name: string }, counts: ProfileCounts | null, onPosts: () => void, closed = false): ProfileFact[] {
  const { t, locale } = useI18n();
  const own = useAuth().user?.id === person.userId;
  const navigation = useNavigation<RootNavigation>();
  // Shortened (5230 → 5.2K) so all three fit beside the face; a screen reader hears the whole number.
  const figure = (n: number | undefined): Pick<ProfileFact, 'value' | 'whole'> => {
    if (n === undefined) return { value: null };
    const short = formatCompact(n, locale);
    const whole = formatNumber(n, locale);
    return { value: short, whole: short === whole ? undefined : whole };
  };
  const people = (list: FollowList) => () => navigation.navigate('People', { ...person, list });
  return [
    { key: 'posts', label: t(counts?.posts === 1 ? 'profile.posts.one' : 'profile.tab.posts'), ...figure(counts?.posts), onPress: !closed && counts && counts.posts > 0 ? onPosts : undefined },
    { key: 'followers', label: t(counts?.followers === 1 ? 'follow.follower.one' : 'follow.followers'), ...figure(counts?.followers), onPress: counts && !closed ? people('followers') : undefined },
    { key: 'following', label: t(own ? 'follow.mine' : 'follow.following'), ...figure(counts?.following), onPress: counts && !closed ? people('following') : undefined },
  ];
}
