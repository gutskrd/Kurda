/**
 * The activity sections a profile can show, in the order the tabs stand. The names are the server's
 * (`api/src/social/profile-activity.ts`), which would accept an unknown one and drop it silently; `likes` is the posts
 * somebody reacted to.
 */
export const PROFILE_SECTIONS = ['posts', 'likes', 'reposts', 'saved'] as const;

export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

/** Saved is only ever its owner's own, and the server holds to that as well. */
export const isShareable = (s: ProfileSection): boolean => s !== 'saved';

/** What an owner may show or hide: the sections others can open, and `games`, the game they are playing now, which friends see. */
export const PROFILE_CHOICES = ['posts', 'games', 'likes', 'reposts'] as const;
export type ProfileChoice = (typeof PROFILE_CHOICES)[number];

/**
 * What a profile shows. Partial: the server sends only what has been set, and an absent key means shown, so read it as
 * `!== false`.
 */
export type ProfileSections = Partial<Record<ProfileSection | ProfileChoice, boolean>>;

/** The tabs of a profile's grid: its sections, with what was posted parted into photos and notes. */
export const PROFILE_TABS = ['photos', 'notes', 'likes', 'reposts', 'saved'] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

/** The section a tab belongs to: hiding Posts hides both of its halves. */
export const sectionOf = (tab: ProfileTab): ProfileSection => (tab === 'photos' || tab === 'notes' ? 'posts' : tab);
