// What are we running inside? Capacitor injects window.Capacitor in the Android/iOS shell.

export function detectPlatform() {
  const cap = typeof window !== 'undefined' ? window.Capacitor : undefined;
  const isNative = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  const name = isNative && typeof cap.getPlatform === 'function' ? cap.getPlatform() : 'web';
  return {
    isNative,
    name, // 'web' | 'android' | 'ios'
    /** Short vibration for a wrong move. Swap for @capacitor/haptics later. */
    haptic(ms = 40) {
      try {
        if (navigator.vibrate) navigator.vibrate(ms);
      } catch {
        /* ignore */
      }
    },
  };
}
