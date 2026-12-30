/**
 * No phone's spelling checker knows Kurdish, so Android drew a red line under right words. A field asks the window it
 * stands in for that checker; the app's window answers that there is none, which Android understands from version 10 on.
 * The keyboard's own suggestions stay. An iPhone is told field by field (theme/Text.tsx).
 */
const { withMainActivity } = require('expo/config-plugins');

const OPENS = 'class MainActivity : ReactActivity() {\n';
const NONE = `  /** No spelling checker for the fields (plugins/withUnmarkedWords.cjs). */
  override fun getSystemService(name: String): Any? =
      if (name == android.content.Context.TEXT_SERVICES_MANAGER_SERVICE && android.os.Build.VERSION.SDK_INT >= 29) null else super.getSystemService(name)

`;

/** The app's window with that answer in it; run again over its own work it changes nothing. */
function leaveUnmarked(activity) {
  if (activity.includes(NONE)) return activity;
  if (!activity.includes(OPENS)) throw new Error('plugins/withUnmarkedWords.cjs: the app’s window no longer opens as it did');
  return activity.replace(OPENS, () => OPENS + NONE);
}

module.exports = (config) =>
  withMainActivity(config, (cfg) => {
    cfg.modResults.contents = leaveUnmarked(cfg.modResults.contents);
    return cfg;
  });
module.exports.leaveUnmarked = leaveUnmarked;
