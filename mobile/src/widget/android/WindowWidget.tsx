'use no memo';
import type { ImageRequireSource, ImageSourcePropType } from 'react-native';
import { FlexWidget, ImageWidget, OverlapWidget, SvgWidget, TextWidget, type HexColor, type ImageWidgetSource } from 'react-native-android-widget';
import { isRTL } from '../../i18n/format';
import type { Locale } from '../../i18n/translations';
import { ICON_PATHS, ICON_VIEWBOX } from '../../theme/icon-paths';
import { LIGHT } from '../../theme/palette';
import { fitted, radii, typography } from '../../theme/tokens';
import { windowCount, windowLabel, windowLink, type WindowView } from '../window';
import { windowFire } from '../windowFires';
import type { WindowPictures } from './windowPictures';

/**
 * "Hevalo's window" (../window.ts) as Android draws it, laid out as on iPhone: a square widget has the window above,
 * the line on the shutter's boards below and the streak on a sign in the corner; a wide one has the boards beside the
 * window. A picture or a line of their own takes the place of Hevalo's. Plain functions, as in LetterWidget.tsx, because no screen of the app is running.
 */

/** The line's size and the sign's, for a box that cannot grow with the words. */
const LINE_FIT = 0.82;
const SIGN_FIT = 0.9;

/** The words on the boards, the dark edge where the picture ends, and the sign's green once today is done. */
const CREAM: HexColor = '#fff1dc';
const EDGE: HexColor = '#3f2516';
const DONE = LIGHT.accentLip as HexColor;

/** The boards under the window: room for two lines, or three when the line is long and the widget narrow. */
const STRIP = { two: 50, three: 66 } as const;
/** From this width a widget has room for the line at its full size, on one or two lines. */
const ROOMY = 250;
const LONG_LINE = 36;
/** How much of the picture must be left in a low widget, or the boards make way for it: less, and the sill loses its feet. */
const PICTURE_LEFT = 0.8;

/** A bundled picture is a number to Metro; the declarations (images.d.ts) allow for the browser's too. */
const bundled = (picture: ImageSourcePropType): ImageRequireSource => picture as ImageRequireSource;

const fill = { width: 'match_parent', height: 'match_parent' } as const;

interface Props {
  view: WindowView;
  pictures: WindowPictures | null;
  /** Today's picture of their own, as the widget takes one; null when there is none, or its file is gone. */
  picture?: ImageWidgetSource | null;
  width: number;
  height: number;
  locale: Locale;
}

/** Whether the boards stand beside the window rather than under it. */
export const isWide = (width: number, height: number): boolean => width >= height * 1.5;

export function WindowWidget({ view, pictures, picture = null, width, height, locale }: Props): React.JSX.Element {
  const Face = isWide(width, height) ? Beside : Below;
  return (
    <OverlapWidget
      style={{ ...fill, backgroundColor: EDGE, borderRadius: radii.xl, overflow: 'hidden' }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: windowLink(view) }}
      accessibilityLabel={windowLabel(view, locale)}
    >
      {pictures ? <ImageWidget image={bundled(pictures.boards)} imageWidth={width} imageHeight={height} resizeMode="cover" /> : null}
      <Face view={view} pictures={pictures} picture={picture} width={width} height={height} locale={locale} />
    </OverlapWidget>
  );
}

/** Hevalo's window at this hour, or today's picture of their own. */
const sceneOf = ({ view, pictures, picture }: Pick<Props, 'view' | 'pictures' | 'picture'>): ImageWidgetSource | null =>
  picture ?? (pictures ? bundled(pictures.scenes[view.scene]) : null);

function Below({ view, pictures, picture: own, width, height, locale }: Props): React.JSX.Element {
  const lines = width < ROOMY && view.line.length > LONG_LINE ? 3 : 2;
  const strip = lines === 3 ? STRIP.three : STRIP.two;
  const room = height - strip;
  // A picture of their own without words of their own is left whole.
  const boards = room >= width * PICTURE_LEFT && (!own || view.ownWords);
  const scene = sceneOf({ view, pictures, picture: own });
  const rtl = isRTL(locale);
  const picture = boards ? room : height;
  return (
    <FlexWidget style={{ ...fill, flexDirection: 'column' }}>
      <OverlapWidget style={{ width: 'match_parent', height: picture, overflow: 'hidden' }}>
        {scene ? <ImageWidget image={scene} imageWidth={width} imageHeight={picture} resizeMode="cover" /> : null}
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', justifyContent: rtl ? 'flex-end' : 'flex-start', padding: 8 }}>
          <Sign view={view} locale={locale} />
        </FlexWidget>
      </OverlapWidget>
      {boards ? (
        <FlexWidget style={{ width: 'match_parent', height: strip, justifyContent: 'center', paddingHorizontal: 12, borderTopWidth: 1, borderColor: EDGE }}>
          <Line view={view} rtl={rtl} lines={lines} fit={width < ROOMY ? LINE_FIT : 1} />
        </FlexWidget>
      ) : null}
    </FlexWidget>
  );
}

function Beside({ view, pictures, picture: own, width, height, locale }: Props): React.JSX.Element {
  const rtl = isRTL(locale);
  const side = Math.min(height, Math.round(width / 2));
  const scene = sceneOf({ view, pictures, picture: own });
  const picture = scene ? <ImageWidget image={scene} imageWidth={side} imageHeight={height} resizeMode="cover" /> : null;
  const count = view.count === null ? null : windowCount(view.count, locale);
  const fire = view.count === null ? null : <Flames key="fire" days={view.count} side={62} />;
  const number = count ? (
    <FlexWidget key="number" style={{ flexDirection: 'column', alignItems: rtl ? 'flex-end' : 'flex-start', marginHorizontal: 6 }}>
      <TextWidget text={count.number} style={{ fontSize: typography.sizes.title, fontWeight: 'bold', color: CREAM }} />
      {/* The mark of a day done stands where the word "days" does until then. */}
      {view.done ? <DoneMark /> : <TextWidget text={count.word} maxLines={1} style={{ fontSize: fitted(typography.sizes.text, SIGN_FIT), fontWeight: '600', color: CREAM }} />}
    </FlexWidget>
  ) : view.done ? (
    <DoneMark key="number" />
  ) : null;
  return (
    <FlexWidget style={{ ...fill, flexDirection: 'row' }}>
      {rtl ? null : picture}
      <FlexWidget style={{ flex: 1, height: 'match_parent', flexDirection: 'column', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 }}>
        <FlexWidget style={{ width: 'match_parent', flexDirection: 'row', alignItems: 'center', justifyContent: rtl ? 'flex-end' : 'flex-start' }}>
          {rtl ? [number, fire] : [fire, number]}
        </FlexWidget>
        <Line view={view} rtl={rtl} lines={3} fit={LINE_FIT} />
      </FlexWidget>
      {rtl ? picture : null}
    </FlexWidget>
  );
}

function Line({ view, rtl, lines, fit }: { view: WindowView; rtl: boolean; lines: number; fit: number }): React.JSX.Element {
  return (
    <TextWidget
      text={view.line}
      maxLines={lines}
      truncate="END"
      style={{ width: 'match_parent', fontSize: fitted(typography.sizes.text, fit), fontWeight: '600', color: CREAM, textAlign: rtl ? 'right' : 'left' }}
    />
  );
}

/** The fire and the number on a small board; painted green once today is done. */
function Sign({ view, locale }: Pick<Props, 'view' | 'locale'>): React.JSX.Element | null {
  if (view.count === null) return view.done ? <DoneMark /> : null;
  return (
    <FlexWidget
      style={{ height: 32, flexDirection: 'row', alignItems: 'center', paddingLeft: 4, paddingRight: 8, borderRadius: radii.md, backgroundColor: view.done ? DONE : EDGE }}
    >
      <Flames days={view.count} side={27} />
      <TextWidget
        text={windowCount(view.count, locale).number}
        style={{ fontSize: typography.sizes.text, fontWeight: 'bold', color: CREAM, marginLeft: 3 }}
      />
    </FlexWidget>
  );
}

function DoneMark(): React.JSX.Element {
  const mark = ICON_PATHS['check-circle-fill'].map((d) => `<path d="${d}" fill="${DONE}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${ICON_VIEWBOX} ${ICON_VIEWBOX}"><circle cx="128" cy="128" r="80" fill="${CREAM}"/>${mark}</svg>`;
  return <SvgWidget svg={svg} style={{ width: 28, height: 28 }} />;
}

function Flames({ days, side }: { days: number; side: number }): React.JSX.Element {
  return <ImageWidget image={bundled(windowFire(days))} imageWidth={side} imageHeight={side} resizeMode="contain" />;
}
