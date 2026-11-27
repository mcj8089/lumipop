/**
 * Domain licence — the garden only blooms on pipygames.com and localhost.
 *
 * Unlisted hosts finish loading, see the lock card, and are redirected after
 * three seconds. Keep these values mirrored in src/sdk/sdk.config.js: the
 * shared SDK owns the runtime check when it loads successfully; this module
 * is the fallback that keeps the rule alive if the SDK file is missing.
 */
export const DOMAIN_CONFIG = {
  allowedHosts: [
    "localhost",
    "127.0.0.1",
    "::1",
    "pipygames.com",
    "www.pipygames.com",
    "*.pipygames.com"
  ],
  redirectUrl: "https://pipygames.com",
  redirectDelayMs: 3000,
  allowFileProtocol: true,
  allowIframe: true,
  debug: true
};
