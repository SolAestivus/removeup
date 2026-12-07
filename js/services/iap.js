// In-app purchases — placeholder. The product we plan to sell is a one-time "Remove Ads" unlock.
//
// On Android this becomes Google Play Billing (e.g. via a Capacitor billing plugin):
//   products: 'removeup_remove_ads' (non-consumable)
//   isAdFree() must be answered from the verified purchase, cached locally for offline launches.

export const PRODUCTS = { REMOVE_ADS: 'removeup_remove_ads' };

export function createNoIap() {
  return {
    provider: 'none',
    async init() {},
    /** True once the player owns the ad-free unlock. */
    isAdFree() {
      return false;
    },
    async purchase(/* productId */) {
      return { ok: false, reason: 'unavailable' };
    },
    async restorePurchases() {
      return { ok: false, reason: 'unavailable' };
    },
  };
}
