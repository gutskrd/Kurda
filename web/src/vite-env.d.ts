/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** The build's version, sent with feedback ("web-<this>"); optional. */
  readonly VITE_APP_VERSION?: string;
  /** The sign-in challenge's public site key (auth/challenge.ts); optional. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** A language's slice of the words the front page draws, built from its catalogue (src/i18n/slice.ts, vite.config.ts). */
declare module 'virtual:front-catalogue/*' {
  const slice: Partial<Record<string, string>>;
  export default slice;
}
