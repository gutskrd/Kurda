/**
 * The engine keeps some memory for every piece of source it is handed until the app ends, over half a megabyte on
 * Android, and the native modules' library hands it one for each class a module has, some twenty in Hevalo. Here
 * it hands over one that makes them all, as the library's own next version does. Its file is changed as the build starts,
 * so only ever on the machine that builds.
 */
const { withProjectBuildGradle } = require('expo/config-plugins');

const FILE = 'common/cpp/JSI/JSIUtils.cpp';
const EACH = `jsi::Function createClass(jsi::Runtime &runtime, const char *name, ClassConstructor constructor) {
  std::string nativeConstructorKey("__native_constructor__");

  // Create a string buffer of the source code to evaluate.
  std::stringstream source;
  source << "(function " << name << "(...args) { return this." << nativeConstructorKey << "(...args); })";
  std::shared_ptr<jsi::StringBuffer> sourceBuffer = std::make_shared<jsi::StringBuffer>(source.str());

  // Evaluate the code and obtain returned value (the constructor function).
  jsi::Object klass = runtime.evaluateJavaScript(sourceBuffer, "").asObject(runtime);
`;
const ONE = `static constexpr jsi::UUID classMakerId{0x5b0d2f6e, 0x7c31, 0x4e0a, 0x9d52, 0x3fa8c1706be4};

static std::shared_ptr<jsi::Function> classMaker(jsi::Runtime &runtime) {
  if (std::shared_ptr<void> kept = runtime.getRuntimeData(classMakerId)) return std::static_pointer_cast<jsi::Function>(kept);
  auto source = std::make_shared<jsi::StringBuffer>(
    "(function (name) {"
    "  const made = function (...args) { return this.__native_constructor__(...args); };"
    "  Object.defineProperty(made, 'name', { value: name });"
    "  return made;"
    "})");
  auto maker = std::make_shared<jsi::Function>(runtime.evaluateJavaScript(source, "class-maker.js").asObject(runtime).asFunction(runtime));
  runtime.setRuntimeData(classMakerId, maker);
  return maker;
}

jsi::Function createClass(jsi::Runtime &runtime, const char *name, ClassConstructor constructor) {
  std::string nativeConstructorKey("__native_constructor__");

  jsi::Object klass = classMaker(runtime)->call(runtime, jsi::String::createFromUtf8(runtime, name)).asObject(runtime);
`;
const MARK = '// The modules’ classes are made by one piece of source';

const oneMaker = `
${MARK} (plugins/withOneClassMaker.cjs).
def modulesLibrary = new File(
  providers.exec {
    workingDir(rootDir)
    commandLine("node", "--print", "require.resolve('expo-modules-core/package.json', { paths: [require.resolve('expo/package.json')] })")
  }.standardOutput.asText.get().trim()
).getParentFile()
def classesFile = new File(modulesLibrary, "${FILE}")
def classesBefore = classesFile.getText("UTF-8")
def classesAfter = classesBefore.replace('''${EACH}''', '''${ONE}''')
if (classesAfter == classesBefore && !classesBefore.contains("classMakerId")) throw new GradleException("plugins/withOneClassMaker.cjs: the library no longer reads as it did")
if (classesAfter != classesBefore) classesFile.setText(classesAfter, "UTF-8")
`;

/** The project's build file with the change at its end; run again over its own work it changes nothing. */
const makeOnce = (gradle) => (gradle.includes(MARK) ? gradle : `${gradle.trimEnd()}\n${oneMaker}`);

module.exports = (config) =>
  withProjectBuildGradle(config, (cfg) => {
    cfg.modResults.contents = makeOnce(cfg.modResults.contents);
    return cfg;
  });
Object.assign(module.exports, { makeOnce, EACH, ONE, FILE });
