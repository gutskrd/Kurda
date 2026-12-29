/**
 * A video on somebody's day: up to fifteen seconds, recorded in the app, watched by whoever the day is for. Who may share
 * one is a switch in the console, so it can be opened to every adult without a new version of the app. The server takes
 * its frames out itself and checks them, and a person listens to somebody's first few, since nothing can check a sound.
 */

import type { RojMark } from './roj-faces.js';

export const ROJ_VIDEO_MAX_SECONDS = 15;
/** Fifteen seconds at the phone's own quality are about four megabytes; the rest is room for a phone that takes more. */
export const ROJ_VIDEO_MAX_BYTES = 12 * 1024 * 1024;
export const ROJ_VIDEO_TYPES = ['video/mp4', 'video/quicktime'] as const;
export type RojVideoType = (typeof ROJ_VIDEO_TYPES)[number];
/** The most one person shares in a day, among the day's others. */
export const ROJ_VIDEOS_PER_DAY = 5;
/** So many of a person's videos wait until somebody of the team has watched and heard them. */
export const ROJ_VIDEOS_SEEN_FIRST = 3;
/** How many frames of one are checked, spread over its length. */
export const ROJ_VIDEO_FRAMES = 10;

/** Who may share a video. Watching one is open to whoever the day is for. */
export const ROJ_VIDEO_POSTERS = ['nobody', 'plus', 'everyone'] as const;
export type RojVideoPosters = (typeof ROJ_VIDEO_POSTERS)[number];

/**
 * What the camera offers the reader: `open`, a video; `plus`, that members can share one; `closed`, nothing about videos,
 * as for anybody not known to be an adult.
 */
export type RojVideoDoor = 'open' | 'plus' | 'closed';

export function rojVideoDoor(posters: RojVideoPosters, { adult, member }: { adult: boolean; member: boolean }): RojVideoDoor {
  if (!adult || posters === 'nobody') return 'closed';
  return posters === 'everyone' || member ? 'open' : 'plus';
}

/** What `POST /roj/videos` answers: where the phone puts the file, straight into storage, and the id to share it by. */
export interface RojVideoUpload {
  id: string;
  upload: { url: string; headers: Record<string, string> };
}

/*
 * The console's page of videos: which got how many looks, reactions and shares, for the days a video is kept. A contest can be
 * read off it, so it also says what makes a number doubtful, and how many others' videos somebody reacted to themselves.
 */

export const VIDEO_SORTS = ['newest', 'reactions', 'likes', 'shares', 'ended', 'seen'] as const;
export type VideoSort = (typeof VIDEO_SORTS)[number];

/** `unwatched`: up now or earlier, and nobody of the team watched it. */
export const VIDEO_VIEWS = ['all', 'live', 'unwatched', 'waiting', 'removed'] as const;
export type VideoView = (typeof VIDEO_VIEWS)[number];

export type VideoStanding = 'making' | 'waiting' | 'live' | 'over' | 'removed';

/** A reaction from an account younger than this is told apart, since bought ones come from such accounts. */
export const NEW_REACTOR_DAYS = 7;
/** Reactions to this many other people's videos, marked on the page as taking part. */
export const VIDEO_TAKES_PART = 10;
export const VIDEOS_PAGE = 24;

export interface AdminVideo {
  id: string;
  by: { id: string; username: string; displayName: string | null };
  standing: VideoStanding;
  /** when it went up, or was sent while it is not */
  at: string;
  ms: number;
  audience: 'friends' | 'everyone';
  /** what is written over it */
  words: string | null;
  /** public addresses, null while it waits (it is watched on the Picture checks page then) and once it was removed */
  picture: string | null;
  video: string | null;
  seen: number;
  /** of those, how many saw its end */
  ended: number;
  reactions: number;
  /** how many of each, the most first */
  each: { reaction: RojMark; count: number }[];
  /** the loving eyes, which a long swipe sends */
  likes: number;
  /** people who passed it on in a chat */
  shares: number;
  /** reactions from accounts younger than `NEW_REACTOR_DAYS` */
  fromNew: number;
  reports: number;
  teamSaw: { at: string; by: string | null } | null;
  /** how many other people's videos its owner reacted to in the same days */
  reactedTo: number;
}

export interface AdminVideos {
  videos: AdminVideo[];
  /** how many there are in the days and the view asked for */
  total: number;
  posters: RojVideoPosters;
}
