/**
 * A sheet the drawing engine paints on belongs to the thread it was made on, and its library gives it back there. Since
 * lately what draws on a sheet keeps hold of it too, for another engine than the one Hevalo draws with, and lets go of
 * it wherever the app's memory is tidied up. Now and then that closed the app while somebody drew, and every sheet, a
 * whole screen of it, stayed in memory until the tidying. Here only the other engine keeps hold of it. The library's
 * file is changed as the build starts, so only ever on the machine that builds; an iPhone's build makes this library
 * itself (`buildFromSource` in package.json), as one that came ready made could not be changed.
 */
const { withPodfile, withProjectBuildGradle } = require('expo/config-plugins');

const FILE = 'cpp/api/JsiSkSurface.h';
const KEEPS = '    canvas->setSurface(surface);\n';
const LETS_GO = `#if defined(SK_GRAPHITE)\n${KEEPS}#endif\n`;
const HOOK = 'post_install do |installer|\n';
const MARK = 'A sheet that was drawn on is handed back where it was made (plugins/withSheetsHandedBack.cjs)';
const WRONG = 'plugins/withSheetsHandedBack.cjs: the library no longer reads as it did';

const pods = `    # ${MARK}.
    engine = File.dirname(\`node --print "require.resolve('@shopify/react-native-skia/package.json')"\`.strip)
    sheet = File.join(engine, '${FILE}')
    before = File.read(sheet)
    unless before.include?(${JSON.stringify(LETS_GO)})
      raise '${WRONG}' unless before.scan(${JSON.stringify(KEEPS)}).length == 1
      File.write(sheet, before.sub(${JSON.stringify(KEEPS)}, ${JSON.stringify(LETS_GO)}))
    end
`;
const gradle = `
// ${MARK}.
def drawingEngine = new File(
  providers.exec {
    workingDir(rootDir)
    commandLine("node", "--print", "require.resolve('@shopify/react-native-skia/package.json')")
  }.standardOutput.asText.get().trim()
).getParentFile()
def sheetFile = new File(drawingEngine, "${FILE}")
def sheetBefore = sheetFile.getText("UTF-8")
if (!sheetBefore.contains('''${LETS_GO}''')) {
  if (sheetBefore.split(java.util.regex.Pattern.quote('''${KEEPS}'''), -1).length != 2) throw new GradleException("${WRONG}")
  sheetFile.setText(sheetBefore.replace('''${KEEPS}''', '''${LETS_GO}'''), "UTF-8")
}
`;

/** The Podfile with the change in its last step; run again over its own work it changes nothing. */
function inPods(podfile) {
  if (podfile.includes(MARK)) return podfile;
  if (!podfile.includes(HOOK)) throw new Error('plugins/withSheetsHandedBack.cjs: the Podfile has no post_install');
  return podfile.replace(HOOK, () => HOOK + pods);
}
/** The project's build file with the change at its end, likewise. */
const inGradle = (file) => (file.includes(MARK) ? file : `${file.trimEnd()}\n${gradle}`);

module.exports = (config) => {
  const both = withPodfile(config, (cfg) => {
    cfg.modResults.contents = inPods(cfg.modResults.contents);
    return cfg;
  });
  return withProjectBuildGradle(both, (cfg) => {
    cfg.modResults.contents = inGradle(cfg.modResults.contents);
    return cfg;
  });
};
Object.assign(module.exports, { inPods, inGradle, FILE, KEEPS, LETS_GO });
