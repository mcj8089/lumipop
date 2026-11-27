/**
 * Ad slots — wired now, switched off until an ad account exists.
 *
 * Going live later is three edits:
 *   1. enabled: true
 *   2. provider: "poki" | "crazygames" | "mock" | "custom"
 *   3. paste placement ids (and mirror them in src/sdk/sdk.config.js)
 *
 * With enabled:false every entry point hides itself: no revive button, no
 * "extra shots" offer, no interstitial between stages. The game stays whole.
 */
export const ADS_CONFIG = {
  enabled: false,
  provider: "mock",
  testMode: true,

  global: {
    pauseGameDuringAd: true,
    muteAudioDuringAd: true,
    fillTimeoutMs: 9000,
    simulateMs: 1400
  },

  placements: {
    // second chance after running out of shots
    revive: { format: "rewarded", id: "", enabled: true, maxPerRun: 1, cooldownMs: 0, sdk: "" },
    // mid-stage top-up: +5 shots
    extraShots: { format: "rewarded", id: "", enabled: true, maxPerRun: 2, cooldownMs: 60000, sdk: "" },
    // between stages, not after every one
    stageClear: { format: "interstitial", id: "", enabled: true, everyNLevels: 3, cooldownMs: 45000, sdk: "" },
    gameOver: { format: "interstitial", id: "", enabled: false, everyNPlays: 2, cooldownMs: 60000, sdk: "" }
  },

  providerConfig: {
    poki: { sdkUrl: "https://game-cdn.poki.com/scripts/v2/poki-sdk.js", gameId: "" },
    crazygames: { sdkUrl: "https://sdk.crazygames.com/crazygames-sdk-v3.js" },
    custom: { scriptUrl: "", adapterGlobal: "LumipopAdAdapter" }
  }
};
