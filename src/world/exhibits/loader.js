// Fetches the exhibits' code after the harbor is on screen. The background takes one exhibit at
// a time, so the first seconds of sailing keep the bandwidth; the pier the boat docks at goes
// next, and a visitor who presses an exhibit's button gets it fetched at once.

/**
 * @param {Map<string, () => Promise<Function>>} loaders exhibit id → its factory, fetched on call
 */
export function createExhibitLoader(loaders) {
  const factories = new Map();
  const inFlight = new Map();
  let queue = [...loaders.keys()];
  let started = false;
  let stopped = false;
  let background = null; // the exhibit the background is waiting on

  /** One fetch per exhibit at a time; the background and a visitor's press share it. */
  function fetch(id) {
    if (inFlight.has(id)) return inFlight.get(id);
    let pending;
    try {
      pending = Promise.resolve(loaders.get(id)());
    } catch (error) {
      pending = Promise.reject(error);
    }
    const promise = pending.then((factory) => {
      inFlight.delete(id);
      // A world disposed meanwhile has no use for it.
      if (stopped) throw new Error('stopped');
      factories.set(id, factory);
      return factory;
    }, (error) => {
      inFlight.delete(id);
      throw error;
    });
    inFlight.set(id, promise);
    return promise;
  }

  function pump() {
    if (!started || stopped || background) return;
    const next = queue.findIndex((id) => !factories.has(id) && !inFlight.has(id));
    if (next < 0) return;
    const [id] = queue.splice(next, 1);
    background = id;
    // A failure leaves the exhibit unloaded; the visitor's press asks for it again.
    fetch(id).catch(() => {}).finally(() => {
      background = null;
      pump();
    });
  }

  return {
    ids: () => [...loaders.keys()],
    has: (id) => loaders.has(id),
    get: (id) => factories.get(id) ?? null,
    loaded: () => [...loaders.keys()].filter((id) => factories.has(id)),
    load(id) {
      if (stopped) return Promise.reject(new Error('stopped'));
      if (!loaders.has(id)) return Promise.reject(new Error('unknown exhibit'));
      if (factories.has(id)) return Promise.resolve(factories.get(id));
      return fetch(id);
    },
    start() {
      started = true;
      pump();
    },
    prioritize(ids) {
      const front = ids.filter((id) => loaders.has(id) && !factories.has(id) && !inFlight.has(id));
      queue = [...front, ...queue.filter((id) => !front.includes(id))];
      pump();
    },
    stop() {
      stopped = true;
      queue = [];
    },
  };
}
