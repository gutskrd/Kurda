import type { ImageSourcePropType } from 'react-native';
import HOME from '../../assets/tabs/home.png';
import HOME_FILL from '../../assets/tabs/home-fill.png';
import BOOK from '../../assets/tabs/book.png';
import BOOK_FILL from '../../assets/tabs/book-fill.png';
import SEND from '../../assets/tabs/send.png';
import SEND_FILL from '../../assets/tabs/send-fill.png';
import PERSON from '../../assets/tabs/person.png';
import PERSON_FILL from '../../assets/tabs/person-fill.png';
import POST from '../../assets/tabs/post.png';
import type { TabName } from './tabs';

/**
 * Each tab's glyph as a picture for the system tab bar, in outline and solid (scripts/generate-tab-icons.ts draws them
 * from the glyphs the rest of the app uses). The system tints them, so they are black on clear.
 */
export const TAB_ICONS: Record<TabName, { rest: ImageSourcePropType; chosen: ImageSourcePropType }> = {
  Home: { rest: HOME, chosen: HOME_FILL },
  Learn: { rest: BOOK, chosen: BOOK_FILL },
  Messages: { rest: SEND, chosen: SEND_FILL },
  Profile: { rest: PERSON, chosen: PERSON_FILL },
};

/** The "+" that opens the composer, the same whether or not it was just pressed. */
export const POST_ICON: ImageSourcePropType = POST;
