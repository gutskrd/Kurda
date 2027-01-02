/**
 * Each time an iPhone's player tells how it stands, its library also asks the recording for the hour it was made, as
 * live radio has one. That question waits until the recording has come, so a voice started on a slow connection held
 * the whole app still for as long. Here it is asked only of what is live and has come, as in the library's own next
 * version. Its file is changed as the pods are put in place, so only ever on the machine that builds.
 */
const { withPodfile } = require('expo/config-plugins');

const FILE = 'ios/AudioPlayer.swift';
const WAITS = 'guard let currentDate = ref.currentItem?.currentDate() else {';
const ASKS = 'guard let item = ref.currentItem, item.status == .readyToPlay, item.duration.isIndefinite, let currentDate = item.currentDate() else {';
const HOOK = 'post_install do |installer|\n';
const MARK = '# A voice still on its way is not waited for';

const unwaited = `    ${MARK} (plugins/withUnwaitedVoices.cjs).
    voices = File.dirname(\`node --print "require.resolve('expo-audio/package.json')"\`.strip)
    player = File.join(voices, '${FILE}')
    told = File.read(player)
    unwaited = told.sub('${WAITS}', '${ASKS}')
    raise 'plugins/withUnwaitedVoices.cjs: the library no longer reads as it did' unless unwaited.include?('${ASKS}')
    File.write(player, unwaited) unless unwaited == told
`;

/** The Podfile with the change in its last step; run again over its own work it changes nothing. */
function waitForNone(podfile) {
  if (podfile.includes(MARK)) return podfile;
  if (!podfile.includes(HOOK)) throw new Error('plugins/withUnwaitedVoices.cjs: the Podfile has no post_install');
  return podfile.replace(HOOK, () => HOOK + unwaited);
}

module.exports = (config) =>
  withPodfile(config, (cfg) => {
    cfg.modResults.contents = waitForNone(cfg.modResults.contents);
    return cfg;
  });
Object.assign(module.exports, { waitForNone, WAITS, ASKS, FILE });
