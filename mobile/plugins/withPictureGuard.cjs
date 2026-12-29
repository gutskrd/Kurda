/**
 * Taking a picture of a page (theme/TurningSheet.tsx, share/cardPicture.ts, welcome/Glass.tsx) and leaving that page can
 * happen in the same moment. The drawing library then finds no view to picture: on Android it answers that there is none,
 * on the iPhone it stops the app. Here the iPhone's part is made to answer the same, as the pods are put in place, so the
 * library's files are only ever changed on the machine that builds.
 */
const { withPodfile } = require('expo/config-plugins');

const FILE = 'apple/ViewScreenshotService.mm';
const STOPS = 'RCTFatal(RCTErrorWithMessage(@"Could not find view with tag"));';
const HOOK = 'post_install do |installer|\n';
const MARK = '# A page that is gone has no picture';

const guard = `    ${MARK} (plugins/withPictureGuard.cjs).
    skia = File.dirname(\`node --print "require.resolve('@shopify/react-native-skia/package.json')"\`.strip)
    pictures = File.join(skia, '${FILE}')
    before = File.read(pictures)
    after = before.sub('${STOPS}', '')
    raise 'plugins/withPictureGuard.cjs: the library no longer reads as it did' if after == before && before.include?('RCTFatal')
    File.write(pictures, after) unless after == before
`;

/** The Podfile with the change in its last step; run again over its own work it changes nothing. */
function guardPictures(podfile) {
  if (podfile.includes(MARK)) return podfile;
  if (!podfile.includes(HOOK)) throw new Error('plugins/withPictureGuard.cjs: the Podfile has no post_install');
  return podfile.replace(HOOK, () => HOOK + guard);
}

module.exports = (config) =>
  withPodfile(config, (cfg) => {
    cfg.modResults.contents = guardPictures(cfg.modResults.contents);
    return cfg;
  });
module.exports.guardPictures = guardPictures;
module.exports.STOPS = STOPS;
module.exports.FILE = FILE;
