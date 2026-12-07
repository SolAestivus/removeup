// Persistence. The API is async on purpose: on Android you can swap the body of these three
// functions for @capacitor/preferences (which is async) without touching any caller.

function makeBackend() {
  try {
    const probe = '__removeup_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    // Private mode / blocked storage: fall back to memory so the game still works for the session.
    const mem = new Map();
    return {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => void mem.set(k, String(v)),
      removeItem: (k) => void mem.delete(k),
    };
  }
}

export function createStorage() {
  const backend = makeBackend();
  return {
    async get(key, fallback = null) {
      try {
        const raw = backend.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },
    async set(key, value) {
      try {
        backend.setItem(key, JSON.stringify(value));
      } catch {
        /* quota or blocked: not fatal */
      }
    },
    async remove(key) {
      try {
        backend.removeItem(key);
      } catch {
        /* ignore */
      }
    },
  };
}
