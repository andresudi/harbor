// Pure local smart-contract simulation rules for the Lighthouse Cape exhibits.
// Zero Three.js or DOM imports.

export const VOTE_OPTIONS = ['a', 'b'];

export const VOTE_MESSAGES = {
  recorded: 'Vote recorded · 1 per address',
  blocked: 'Already voted — blocked by contract',
};

/**
 * Initial voting state. Option A starts at 3 and Option B at 2 so casting the
 * first vote for Option A brings the tally to 4–2.
 */
export function createVoteState() {
  return {
    counts: { a: 3, b: 2 },
    hasVoted: false,
    choice: null,
    blocked: false,
    message: '',
  };
}

/**
 * Enforces one vote per address. The first valid vote increments that option's
 * count and locks the address; any subsequent vote leaves counts unchanged and
 * marks the attempt as blocked.
 */
export function castVote(state, optionId) {
  if (!VOTE_OPTIONS.includes(optionId)) return state;
  if (state.hasVoted) {
    return {
      counts: { ...state.counts },
      hasVoted: true,
      choice: state.choice,
      blocked: true,
      message: VOTE_MESSAGES.blocked,
    };
  }
  return {
    counts: {
      ...state.counts,
      [optionId]: state.counts[optionId] + 1,
    },
    hasVoted: true,
    choice: optionId,
    blocked: false,
    message: VOTE_MESSAGES.recorded,
  };
}

/** Returns a fresh, unlocked voting state. */
export function resetVote() {
  return createVoteState();
}

/**
 * Splits a token payment using DIndieMusicStreaming's 90% artist / 10% platform rule.
 */
export function splitPayout(tokens = 10) {
  const total = Math.max(0, Math.round(Number(tokens) || 0));
  const artist = Math.round(total * 0.9);
  const platform = total - artist;
  return {
    total,
    artist,
    platform,
    artistPct: 90,
    platformPct: 10,
  };
}
