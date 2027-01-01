/**
 * As Android paints a drawing, its library tells the whole app where each single shape lies. Nothing asks for that, but
 * every such word has the library of movements go through all its work again in the middle of painting: close to half
 * the time a drawing took, and far more when it found something to complain about. Here the library keeps it to itself. Its
 * file is changed as the build starts, so only ever on the machine that builds.
 */
const { withProjectBuildGradle } = require('expo/config-plugins');

const FILE = 'android/src/main/java/com/horcrux/svg/VirtualView.java';
const TELLS = `    EventDispatcher eventDispatcher =
        UIManagerHelper.getEventDispatcherForReactTag(mContext, getId());
    if (eventDispatcher != null) {
      eventDispatcher.dispatchEvent(
        new SvgOnLayoutEvent(
          UIManagerHelper.getSurfaceId(VirtualView.this),
          this.getId(),
          left,
          top,
          width,
          height));
    }
`;
const MARK = '// A drawing keeps to itself where its shapes lie';

const quiet = `
${MARK} (plugins/withQuietDrawings.cjs).
def drawings = new File(
  providers.exec {
    workingDir(rootDir)
    commandLine("node", "--print", "require.resolve('react-native-svg/package.json')")
  }.standardOutput.asText.get().trim()
).getParentFile()
def shape = new File(drawings, "${FILE}")
def before = shape.getText("UTF-8")
def after = before.replace('''${TELLS}''', "")
if (after == before && before.contains("new SvgOnLayoutEvent")) throw new GradleException("plugins/withQuietDrawings.cjs: the library no longer reads as it did")
if (after != before) shape.setText(after, "UTF-8")
`;

/** The project's build file with the change at its end; run again over its own work it changes nothing. */
const keepQuiet = (gradle) => (gradle.includes(MARK) ? gradle : `${gradle.trimEnd()}\n${quiet}`);

module.exports = (config) =>
  withProjectBuildGradle(config, (cfg) => {
    cfg.modResults.contents = keepQuiet(cfg.modResults.contents);
    return cfg;
  });
Object.assign(module.exports, { keepQuiet, TELLS, FILE });
