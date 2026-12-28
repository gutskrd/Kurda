import { CommonActions } from '@react-navigation/native';
import type { RootNavigation } from '../navigation/rootStack';

/** Where the pages of a post made together lead: what was only the way to one goes, so closing it leads back to the app. */

type Navigation = Pick<RootNavigation, 'dispatch'>;

const ON_THE_WAY: ReadonlySet<string> = new Set(['RojMake', 'JointStart', 'Joint']);

function instead(navigation: Navigation, route: { name: string; params: object }): void {
  navigation.dispatch((state) => {
    const routes = [...state.routes.filter(({ name }) => !ON_THE_WAY.has(name)), route];
    return CommonActions.reset({ ...state, routes, index: routes.length - 1 } as Parameters<typeof CommonActions.reset>[0]);
  });
}

export const openBoardFrom =
  (navigation: Navigation) =>
  (boardId: string, on: boolean): void =>
    instead(navigation, { name: 'Joint', params: { boardId, ...(on ? { on: true } : {}) } });

/** The post they made, once it is up. */
export const showPostFrom =
  (navigation: Navigation) =>
  (postId: string): void =>
    instead(navigation, { name: 'LibraryPost', params: { postId } });
