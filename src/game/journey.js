// The visitor's journey as a pure state machine.
// Legacy harbor: profile → loading → sailing ⇄ workshop ⇄ panel, with `failed` as fallback.
// Stage 2 island: loading → sailing ⇄ (workshop | exhibit) ⇄ panel, plus `text` and autopilot.
// radio: idle → playing → answered (and back to playing on a replay).

export const initial = {
  mode: 'profile',
  loaded: false,
  nearDock: false,
  nearPlace: null,
  radio: 'idle',
  activeExhibit: null,
  activePanel: 'repo-qa-mcp',
  panelReturnMode: 'workshop',
  autopilot: null,
  textReturnMode: null,
};

const IN_WORLD = ['sailing', 'workshop', 'exhibit', 'panel'];

/** Returns the next state, or the same object when the event does not apply. */
export function transition(state, event) {
  const { mode, loaded, nearDock, nearPlace, radio } = state;

  switch (event.type) {
    case 'setSail':
      if (mode !== 'profile' && mode !== 'failed') return state;
      return { ...state, mode: loaded ? 'sailing' : 'loading', autopilot: null };

    case 'loaded':
      if (mode === 'loading') return { ...state, mode: 'sailing', loaded: true };
      // The visitor went back to the profile or text view while loading: keep the world ready.
      if ((mode === 'profile' || mode === 'text') && !loaded) return { ...state, loaded: true };
      return state;

    case 'loadFailed':
      // Also reached when the WebGL context is lost: the world is gone, so the next Set sail reloads it.
      // A world lost while reading the profile or text version fails quietly; text remembers to retry on return.
      if (mode === 'profile') {
        return loaded ? { ...initial, mode } : state;
      }
      if (mode === 'text') {
        return { ...initial, mode: 'text', textReturnMode: 'failed' };
      }
      if (mode !== 'loading' && !IN_WORLD.includes(mode)) return state;
      return { ...initial, mode: 'failed' };

    case 'dock': {
      const nextNear = Boolean(event.near);
      const nextPlace = event.place !== undefined ? event.place : (nextNear ? (nearPlace ?? 'workshop') : null);
      if (mode !== 'sailing' || (nearDock === nextNear && nearPlace === nextPlace)) return state;
      return { ...state, nearDock: nextNear, nearPlace: nextPlace };
    }

    case 'startAutopilot':
      if (mode !== 'sailing' || !event.place) return state;
      return {
        ...state,
        autopilot: { place: event.place, action: event.action ?? null },
      };

    case 'cancelAutopilot':
      return state.autopilot ? { ...state, autopilot: null } : state;

    case 'arriveAutopilot':
      if (!state.autopilot) return state;
      return {
        ...state,
        autopilot: null,
        nearDock: true,
        nearPlace: state.autopilot.place,
      };

    case 'enterWorkshop':
      return mode === 'sailing' && (nearDock || nearPlace === 'workshop')
        ? {
            ...state,
            mode: 'workshop',
            radio: 'idle',
            activeExhibit: 'workshop',
            activePanel: 'repo-qa-mcp',
            autopilot: null,
          }
        : state;

    case 'enterExhibit':
      if (mode !== 'sailing' || !event.exhibit) return state;
      if (event.exhibit === 'workshop') {
        return {
          ...state,
          mode: 'workshop',
          radio: 'idle',
          activeExhibit: 'workshop',
          activePanel: 'repo-qa-mcp',
          autopilot: null,
        };
      }
      return {
        ...state,
        mode: 'exhibit',
        activeExhibit: event.exhibit,
        activePanel: event.projectId ?? state.activePanel,
        autopilot: null,
      };

    case 'playRadio':
      return mode === 'workshop' && radio !== 'playing' ? { ...state, radio: 'playing' } : state;

    case 'radioDone':
      return mode === 'workshop' && radio === 'playing' ? { ...state, radio: 'answered' } : state;

    case 'exploreProject':
      return mode === 'workshop' && radio === 'answered'
        ? { ...state, mode: 'panel', activePanel: 'repo-qa-mcp', panelReturnMode: 'workshop' }
        : state;

    case 'openPanel':
      if (!IN_WORLD.includes(mode) || !event.panelId) return state;
      return {
        ...state,
        mode: 'panel',
        activePanel: event.panelId,
        panelReturnMode: mode === 'panel' ? state.panelReturnMode : mode,
        autopilot: null,
      };

    case 'closePanel':
      return mode === 'panel' ? { ...state, mode: state.panelReturnMode ?? 'workshop' } : state;

    case 'backToBoat':
      if (mode !== 'workshop' && mode !== 'exhibit' && mode !== 'panel') return state;
      return {
        ...state,
        mode: 'sailing',
        nearDock: true,
        nearPlace: nearPlace ?? 'workshop',
        activeExhibit: null,
        autopilot: null,
      };

    case 'showProfile':
      return mode === 'profile' ? state : { ...state, mode: 'profile', autopilot: null };

    case 'showText':
      if (mode === 'text') return state;
      return {
        ...state,
        mode: 'text',
        activeExhibit: null,
        autopilot: null,
        textReturnMode: mode === 'failed' ? 'failed' : (mode === 'profile' ? 'profile' : (loaded ? 'sailing' : 'loading')),
      };

    case 'closeText':
      if (mode !== 'text') return state;
      return {
        ...state,
        mode: loaded ? 'sailing' : (state.textReturnMode === 'failed' ? 'failed' : (state.textReturnMode === 'profile' ? 'profile' : 'loading')),
        textReturnMode: null,
      };

    default:
      return state;
  }
}
