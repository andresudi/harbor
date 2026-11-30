import { describe, expect, test } from 'vitest';
import { castVote, createVoteState, resetVote, splitPayout } from '../../src/game/contracts.js';

describe('voting contract simulation', () => {
  test('starts unlocked with initial 3 / 2 tally', () => {
    const state = createVoteState();
    expect(state).toEqual({
      counts: { a: 3, b: 2 },
      hasVoted: false,
      choice: null,
      blocked: false,
      message: '',
    });
  });

  test('first vote increments chosen option and locks the address', () => {
    const initial = createVoteState();
    const after = castVote(initial, 'a');

    expect(after.counts).toEqual({ a: 4, b: 2 });
    expect(after.hasVoted).toBe(true);
    expect(after.choice).toBe('a');
    expect(after.blocked).toBe(false);
    expect(after.message).toBe('Vote recorded · 1 per address');
    // Does not mutate previous state.
    expect(initial.counts).toEqual({ a: 3, b: 2 });
    expect(initial.hasVoted).toBe(false);
  });

  test('second vote on same or different option is blocked without mutating counts', () => {
    const first = castVote(createVoteState(), 'a');
    const secondSame = castVote(first, 'a');
    const secondOther = castVote(first, 'b');

    for (const blocked of [secondSame, secondOther]) {
      expect(blocked.counts).toEqual({ a: 4, b: 2 });
      expect(blocked.hasVoted).toBe(true);
      expect(blocked.choice).toBe('a');
      expect(blocked.blocked).toBe(true);
      expect(blocked.message).toBe('Already voted — blocked by contract');
    }
  });

  test('resetVote restores fresh unlocked state and starting counts', () => {
    const locked = castVote(castVote(createVoteState(), 'b'), 'a');
    expect(locked.counts).toEqual({ a: 3, b: 3 });
    expect(locked.blocked).toBe(true);

    const fresh = resetVote();
    expect(fresh).toEqual({
      counts: { a: 3, b: 2 },
      hasVoted: false,
      choice: null,
      blocked: false,
      message: '',
    });
  });
});

describe('music streaming payout split', () => {
  test('splitPayout(10) splits 9 to artist (90%) and 1 to platform (10%)', () => {
    expect(splitPayout(10)).toEqual({
      total: 10,
      artist: 9,
      platform: 1,
      artistPct: 90,
      platformPct: 10,
    });
  });

  test('defaults to 10 tokens and preserves exact sum for other amounts', () => {
    expect(splitPayout()).toEqual({
      total: 10,
      artist: 9,
      platform: 1,
      artistPct: 90,
      platformPct: 10,
    });

    const twenty = splitPayout(20);
    expect(twenty.artist).toBe(18);
    expect(twenty.platform).toBe(2);
    expect(twenty.artist + twenty.platform).toBe(twenty.total);
  });
});
