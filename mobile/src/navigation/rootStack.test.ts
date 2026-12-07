import { describe, expect, it } from 'vitest';
import { CommonActions, StackRouter, type ParamListBase, type StackNavigationState } from '@react-navigation/routers';
import { libraryPostRouteId, postRouteId } from './rootStack';

/** The root stack's router with the ids App.tsx gives the two post routes. */
function postRouter() {
  const router = StackRouter({});
  const options = {
    routeNames: ['Tabs', 'LibraryPost', 'MemeDetail'],
    routeParamList: {},
    routeGetIdList: {
      LibraryPost: libraryPostRouteId as (o: { params?: object }) => string,
      MemeDetail: postRouteId as (o: { params?: object }) => string,
    },
  };
  let state = router.getInitialState(options) as StackNavigationState<ParamListBase>;
  const go = (name: string, params: object): StackNavigationState<ParamListBase> => {
    state = router.getStateForAction(state, CommonActions.navigate(name, params), options) as StackNavigationState<ParamListBase>;
    return state;
  };
  return { go };
}

const posts = (state: StackNavigationState<ParamListBase>) => state.routes.map((r) => (r.params as { postId?: string } | undefined)?.postId);

describe('the post routes', () => {
  it('give a post opened from another post a page of its own, leaving the first one where it was', () => {
    const { go } = postRouter();
    const first = go('MemeDetail', { postId: 'm1' }).routes[1];
    const both = go('MemeDetail', { postId: 'm2' });
    expect(posts(both)).toEqual([undefined, 'm1', 'm2']);
    expect(both.routes[1]?.key).toBe(first?.key);

    go('LibraryPost', { postId: 'p1' });
    expect(posts(go('LibraryPost', { postId: 'p2' }))).toEqual([undefined, 'm1', 'm2', 'p1', 'p2']);
  });

  it('bring a post already open forward rather than open it twice', () => {
    const { go } = postRouter();
    go('MemeDetail', { postId: 'm1' });
    go('MemeDetail', { postId: 'm2' });
    expect(posts(go('MemeDetail', { postId: 'm1' }))).toEqual([undefined, 'm2', 'm1']);
  });

  it('open a gift given onto a post on a page of its own, so it unwraps even over that post', () => {
    const { go } = postRouter();
    go('LibraryPost', { postId: 'p1', openGift: 'g1' });
    const again = go('LibraryPost', { postId: 'p1', openGift: 'g2' });
    expect(again.routes.map((r) => r.params)).toEqual([undefined, { postId: 'p1', openGift: 'g1' }, { postId: 'p1', openGift: 'g2' }]);
  });
});
