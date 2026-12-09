/**
 * Bus room prefix for waking the story games' long-polls on every instance (table-games/notifier.ts with this prefix).
 * Must differ from `user:` (the gateway's per-user channel) and the multiplayer games' `mp-game:`.
 */
export const STORY_GAME_ROOM_PREFIX = 'story-game:';
