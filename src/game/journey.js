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
      return mode === 'loading' ? { ...state, mode: 'sailing', loaded: true } : state;

    case 'loadFailed':
      // Also reached when the WebGL context is lost mid-journey: the world is gone, so reload it.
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
