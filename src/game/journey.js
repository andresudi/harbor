// The visitor's journey as a pure state machine.
// mode:  profile → loading → sailing ⇄ workshop ⇄ panel, with `failed` as the 3D fallback.
// radio: idle → playing → answered (and back to playing on a replay).

export const initial = { mode: 'profile', loaded: false, nearDock: false, radio: 'idle' };

const IN_WORLD = ['sailing', 'workshop', 'panel'];

/** Returns the next state, or the same object when the event does not apply. */
export function transition(state, event) {
  const { mode, loaded, nearDock, radio } = state;

  switch (event.type) {
    case 'setSail':
      if (mode !== 'profile' && mode !== 'failed') return state;
      return { ...state, mode: loaded ? 'sailing' : 'loading' };

    case 'loaded':
      if (mode === 'loading') return { ...state, mode: 'sailing', loaded: true };
      // The visitor went back to the page while the world was loading: it waits for the next Set sail.
      if (mode === 'profile' && !loaded) return { ...state, loaded: true };
      return state;

    case 'loadFailed':
      // Also reached when the WebGL context is lost: the world is gone, so the next Set sail reloads it.
      // A world lost while the visitor reads the profile fails quietly; there is nothing to show yet.
      if (mode === 'profile') return loaded ? initial : state;
      if (mode !== 'loading' && !IN_WORLD.includes(mode)) return state;
      return { ...initial, mode: 'failed' };

    case 'dock':
      if (mode !== 'sailing' || nearDock === event.near) return state;
      return { ...state, nearDock: event.near };

    case 'enterWorkshop':
      return mode === 'sailing' && nearDock ? { ...state, mode: 'workshop', radio: 'idle' } : state;

    case 'playRadio':
      return mode === 'workshop' && radio !== 'playing' ? { ...state, radio: 'playing' } : state;

    case 'radioDone':
      return mode === 'workshop' && radio === 'playing' ? { ...state, radio: 'answered' } : state;

    case 'exploreProject':
      return mode === 'workshop' && radio === 'answered' ? { ...state, mode: 'panel' } : state;

    case 'closePanel':
      return mode === 'panel' ? { ...state, mode: 'workshop' } : state;

    case 'backToBoat':
      if (mode !== 'workshop' && mode !== 'panel') return state;
      return { ...state, mode: 'sailing', nearDock: true };

    case 'showProfile':
      return mode === 'profile' ? state : { ...state, mode: 'profile' };

    default:
      return state;
  }
}
