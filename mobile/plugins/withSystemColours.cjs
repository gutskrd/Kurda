/**
 * The colours of what Android draws by itself, where no page can tell it one: words marked in a text that can be copied,
 * their handles, and the glow at a page's end on older phones. One green on light and a brighter one on dark, as in the
 * app (`ACCENT` in @kurda/shared). A field the phone has filled in would lie under a yellow box; it stays as it is.
 */
const { AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidStyles } = require('expo/config-plugins');

const GREEN = { light: '#00863B', dark: '#32D46B' };
const NAME = 'systemGreen';
const PARTS = [
  { name: 'colorPrimary', value: `@color/${NAME}` },
  { name: 'colorAccent', value: `@color/${NAME}` },
  { name: 'android:autofilledHighlight', value: '@android:color/transparent', targetApi: '26' },
];

const coloured = (value) => (cfg) => {
  cfg.modResults = AndroidConfig.Colors.assignColorValue(cfg.modResults, { name: NAME, value });
  return cfg;
};

/** The app's theme with a colour in each of the places Android looks for one. */
function paint(styles) {
  const parent = AndroidConfig.Styles.getAppThemeGroup();
  return PARTS.reduce((xml, part) => AndroidConfig.Styles.assignStylesValue(xml, { add: true, parent, ...part }), styles);
}

module.exports = (config) =>
  withAndroidStyles(withAndroidColorsNight(withAndroidColors(config, coloured(GREEN.light)), coloured(GREEN.dark)), (cfg) => {
    cfg.modResults = paint(cfg.modResults);
    return cfg;
  });
module.exports.GREEN = GREEN;
module.exports.paint = paint;
