/**
 * How the app's code is built. Remembering what was drawn is switched on in app.json (`experiments.reactCompiler`); this
 * says how it is done.
 */

/**
 * A small function that needs nothing around it would be taken out of the one it stands in. Taken out of a worklet it is
 * no worklet any more, and the app closes as soon as the drawing thread calls it.
 */
const remembering = { environment: { enableFunctionOutlining: false } };

module.exports = (api) => {
  // While it is worked on, the shared index is asked, so that a new name is there without building everything again.
  const forPhones = !api.caller((caller) => caller?.isDev);
  return { presets: [[require('expo/internal/babel-preset'), { 'react-compiler': remembering }]], plugins: forPhones ? [require('./shared-names.cjs').fromItsFile] : [] };
};
module.exports.remembering = remembering;
