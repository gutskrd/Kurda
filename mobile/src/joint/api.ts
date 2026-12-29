import type { JointCard, JointChange, JointChanged, JointFriend, JointPerson, JointSpoken, JointView, LetterPaper, ReplyRule } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';

/** The calls behind posts made together (api joint/routes.ts); shared joint.ts has the shapes and what they are held to. */

export const listBoards = (client: ApiClient): Promise<ApiResult<{ boards: JointCard[]; canStart: boolean }>> => client.get('/joint');
/** One's friends, each with why they cannot be asked onto this board, or onto a new one. */
export const friendsToAsk = (client: ApiClient, board?: string): Promise<ApiResult<{ people: JointFriend[] }>> => client.get(board ? `/joint/friends?board=${board}` : '/joint/friends');
export const startBoard = (client: ApiClient, friends: readonly string[], paper?: LetterPaper): Promise<ApiResult<JointView>> => client.post('/joint', { friends, paper });
/** The board, or what changed on it after `since`. */
export const openBoard = (client: ApiClient, id: string, since = 0): Promise<ApiResult<JointView>> => client.get(since > 0 ? `/joint/${id}?since=${since}` : `/joint/${id}`);
export const askOnto = (client: ApiClient, id: string, friend: string): Promise<ApiResult<{ people: JointPerson[] }>> => client.post(`/joint/${id}/ask`, { friend });
export const joinBoard = (client: ApiClient, id: string): Promise<ApiResult<JointView>> => client.post(`/joint/${id}/join`);
export const sendChanges = (client: ApiClient, id: string, changes: readonly JointChange[]): Promise<ApiResult<JointChanged>> => client.post(`/joint/${id}/things`, { changes });
export const changePaper = (client: ApiClient, id: string, paper: LetterPaper): Promise<ApiResult<{ seq: number; paper: LetterPaper }>> => client.put(`/joint/${id}/paper`, { paper });
/** Puts one's own recording on it, by the key it went up under, or takes it off with null. */
export const speakOn = (client: ApiClient, id: string, audioMediaId: string | null): Promise<ApiResult<JointSpoken>> => client.put(`/joint/${id}/voice`, { audioMediaId });
export const sayReady = (client: ApiClient, id: string, ready: boolean): Promise<ApiResult<{ people: JointPerson[] }>> => client.post(`/joint/${id}/ready`, { ready });
export const postBoard = (client: ApiClient, id: string, post: { seq: number; tags?: string[]; replyRule?: ReplyRule }): Promise<ApiResult<{ postId: string; held: boolean }>> =>
  client.post(`/joint/${id}/post`, post);
/** Takes somebody and everything of theirs off it: oneself, or by whoever started it anybody. */
export const takeOff = (client: ApiClient, id: string, person: string): Promise<ApiResult<null>> => client.delete(`/joint/${id}/people/${person}`);
export const throwAway = (client: ApiClient, id: string): Promise<ApiResult<null>> => client.delete(`/joint/${id}`);
