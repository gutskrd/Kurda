/**
 * Android's network library only leaves a connection that went silent, as in a tunnel, once a time limit of its own has
 * run out, and the framework takes all its limits away: every later request then hung on the same dead connection. This
 * gives them back. Something read is waited for a little less long than the app waits itself (api/client.ts), so the
 * library has found its connection dead by the time the app asks again. The kept answers stay, in one store for all.
 *
 * The library also sends a server five questions at a time and lets the rest wait, meant for connections that carry one
 * each. Where one connection carries them all, that only makes the app open later, so there it sends many together.
 */
const { withMainApplication } = require('expo/config-plugins');

/** More than the app ever asks together as it opens. */
const AT_ONCE = 32;

const STARTS = '    super.onCreate()\n';
const LIMITS = `    // The network library's time limits (plugins/withAnswerTimes.cjs).
    val answers = okhttp3.Cache(java.io.File(cacheDir, "http-cache"), 10L * 1024 * 1024)
    val seconds = java.util.concurrent.TimeUnit.SECONDS
    val sending = okhttp3.Dispatcher()
    com.facebook.react.modules.network.OkHttpClientProvider.setOkHttpClientFactory {
      com.facebook.react.modules.network.OkHttpClientProvider.createClientBuilder()
        .cache(answers)
        .dispatcher(sending)
        .connectTimeout(10, seconds)
        .writeTimeout(25, seconds)
        .readTimeout(25, seconds)
        .addInterceptor { chain -> (if (chain.request().method == "GET") chain.withReadTimeout(12, seconds) else chain).proceed(chain.request()) }
        .addNetworkInterceptor { chain ->
          if (chain.connection()?.protocol() == okhttp3.Protocol.HTTP_2 && sending.maxRequestsPerHost < ${AT_ONCE}) sending.maxRequestsPerHost = ${AT_ONCE}
          chain.proceed(chain.request())
        }
        .build()
    }
`;

/** The app's start with the limits in it; run again over its own work it changes nothing. */
function giveLimits(application) {
  if (application.includes(LIMITS)) return application;
  if (application.split(STARTS).length !== 2) throw new Error('plugins/withAnswerTimes.cjs: the app no longer starts as it did');
  return application.replace(STARTS, () => STARTS + LIMITS);
}

module.exports = (config) =>
  withMainApplication(config, (cfg) => {
    cfg.modResults.contents = giveLimits(cfg.modResults.contents);
    return cfg;
  });
module.exports.giveLimits = giveLimits;
