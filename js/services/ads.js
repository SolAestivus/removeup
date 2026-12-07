// Ads — placeholder implementation. The game calls these hooks at natural pauses; today they do nothing.
//
// To add AdMob later (e.g. @capacitor-community/admob):
//   1. Write createAdMobAds() with the same methods as below.
//   2. Pass it to registerServices({ ads: createAdMobAds() }) in app.js when platform.isNative.
//   3. Respect iap.isAdFree(): when true, every method here should return without showing anything.

export function createNoAds() {
  return {
    provider: 'none',
    /** Called once at startup. */
    async init() {},
    /** Called after each finished game. A good place for an interstitial every few games. */
    async onGameOver(/* { gamesThisSession, matchOver } */) {},
    /** Banner on the menu / between games. */
    async showBanner() {},
    async hideBanner() {},
  };
}
