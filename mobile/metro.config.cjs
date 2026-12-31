// Expo Metro config for the monorepo.
//
// The api/shared workspaces use NodeNext resolution, where TypeScript
// sources import each other with '.js' specifiers ("./kurdish-text.js"
// on disk as kurdish-text.ts). Metro resolves specifiers literally, so
// we retry without the '.js' suffix before falling back.
//
// On a phone, requires are inlined: a module is evaluated where it is first
// used rather than all at once as the app starts.
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');
const { fingerprint } = require('./shared-names.cjs');

const config = getDefaultConfig(__dirname);

// What was built under other names of the shared workspace's parts is built again.
config.cacheVersion = `${config.cacheVersion}-${fingerprint()}`;

// The web preview fetches the drawing engine the welcome's glass is drawn with as a file of its own.
config.resolver.assetExts = [...config.resolver.assetExts, 'wasm'];

const priorResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const chain = priorResolveRequest ?? context.resolveRequest;
  if ((moduleName.startsWith('./') || moduleName.startsWith('../')) && moduleName.endsWith('.js')) {
    try {
      return chain(context, moduleName.slice(0, -3), platform);
    } catch {
      // fall through to the literal specifier
    }
  }
  return chain(context, moduleName, platform);
};

// The entry file keeps its imports at the top, run in the order written: Expo's own setup first, then the app, crash
// reporting, the letter widget and the vibration switch, each there to run as the app starts. The web preview is unchanged.
const ENTRY = path.join(__dirname, 'index.ts');
const priorTransformOptions = config.transformer.getTransformOptions;
config.transformer.getTransformOptions = async (entryPoints, options, getDependencies) => {
  const prior = await priorTransformOptions(entryPoints, options, getDependencies);
  const phone = options.platform === 'ios' || options.platform === 'android';
  return { ...prior, transform: { ...prior.transform, inlineRequires: phone ? { blockList: { [ENTRY]: true } } : false } };
};

module.exports = config;
