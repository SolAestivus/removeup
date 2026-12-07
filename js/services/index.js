// One place that wires up every platform service. The rest of the app only ever talks to
// `services.*`, so moving to Android means replacing entries here — nothing else changes.

import { detectPlatform } from './platform.js';
import { createStorage } from './storage.js';
import { createAudio } from './audio.js';
import { createNoAds } from './ads.js';
import { createNoIap } from './iap.js';
import { createNoPlayGames } from './playgames.js';

export function createServices(overrides = {}) {
  return {
    platform: detectPlatform(),
    storage: createStorage(),
    audio: createAudio(),
    ads: createNoAds(),
    iap: createNoIap(),
    playGames: createNoPlayGames(),
    ...overrides,
  };
}
