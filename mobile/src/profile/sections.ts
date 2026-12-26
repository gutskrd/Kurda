/**
 * The activity sections a profile can show, in the order the tabs stand. The names are the server's
 * (`api/src/social/profile-activity.ts`), which would accept an unknown one and drop it silently; `likes` is the posts
 * somebody reacted to.
 */
export const PROFILE_SECTIONS = ['posts', 'games', 'likes', 'reposts', 'saved'] as const;

export type ProfileSection = (typeof PROFILE_SECTIONS)[number];

/** The ones an owner may show to others; Saved is only ever their own, and the server holds to that as well. */
export type ShareableSection = Exclude<ProfileSection, 'saved'>;
export const isShareable = (s: ProfileSection): s is ShareableSection => s !== 'saved';
export const SHAREABLE_SECTIONS = PROFILE_SECTIONS.filter(isShareable);

/**
 * Which of them a profile shows. Partial: the server sends only what has been set, and an absent key means shown, so
 * read it as `!== false`.
 */
export type ProfileSections = Partial<Record<ProfileSection, boolean>>;

/** The tabs of a profile's grid: its sections, with what was posted parted into photos and notes. */
export const PROFILE_TABS = ['photos', 'notes', 'games', 'likes', 'reposts', 'saved'] as const;
export type ProfileTab = (typeof PROFILE_TABS)[number];

/** The section a tab belongs to: hiding Posts hides both of its halves. */
export const sectionOf = (tab: ProfileTab): ProfileSection => (tab === 'photos' || tab === 'notes' ? 'posts' : tab);
