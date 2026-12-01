import { expect, test } from 'vitest';
import { createExhibitLoader } from '../../src/world/exhibits/loader.js';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
/** Loaders the test settles by hand; `log` lists every time an exhibit was asked for. */
function manual(ids) {
  const log = [];
  const pending = new Map();
  const loaders = new Map(ids.map((id) => [id, () => {
    log.push(id);
    return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
  }]));
  const settle = async (id, ok = true) => {
    const p = pending.get(id);
    if (ok) p.resolve(`factory:${id}`); else p.reject(new Error(`no ${id}`));
    await flush();
  };
  return { loaders, log, settle };
}

test('nothing loads until start(); then one exhibit at a time, in order', async () => {
  const m = manual(['a', 'b', 'c']);
  const loader = createExhibitLoader(m.loaders);
  expect(m.log).toEqual([]);
  loader.start();
  loader.start();
  expect(m.log).toEqual(['a']);
  await m.settle('a');
  expect(loader.get('a')).toBe('factory:a');
  expect(m.log).toEqual(['a', 'b']);
  await m.settle('b');
  await m.settle('c');
  expect(loader.loaded()).toEqual(['a', 'b', 'c']);
});

test("a docked pier's exhibits go next; one already in flight is left alone", async () => {
  const m = manual(['a', 'b', 'c']);
  const loader = createExhibitLoader(m.loaders);
  loader.start();
  loader.prioritize(['c', 'a']);
  await m.settle('a');
  expect(m.log).toEqual(['a', 'c']);
  await m.settle('c');
  expect(m.log).toEqual(['a', 'c', 'b']);
});

test('before start(), prioritize() only reorders', () => {
  const m = manual(['a', 'b', 'c']);
  const loader = createExhibitLoader(m.loaders);
  loader.prioritize(['c']);
  expect(m.log).toEqual([]);
  loader.start();
  expect(m.log).toEqual(['c']);
});

test('load() starts at once, shares a load in flight, and resolves to the factory', async () => {
  const m = manual(['a', 'b', 'c']);
  const loader = createExhibitLoader(m.loaders);
  loader.start();
  const c = loader.load('c');
  expect(m.log).toEqual(['a', 'c']);
  const a = loader.load('a');
  await m.settle('a');
  await expect(a).resolves.toBe('factory:a');
  // The queue skips c, which is in flight: b is next, and a was asked for once.
  expect(m.log).toEqual(['a', 'c', 'b']);
  await m.settle('c');
  await expect(c).resolves.toBe('factory:c');
});

test('a failed load leaves it unloaded, the queue moves on, and the next load() asks again', async () => {
  const m = manual(['a', 'b', 'c']);
  const loader = createExhibitLoader(m.loaders);
  loader.start();
  await m.settle('a', false);
  expect(loader.get('a')).toBeNull();
  expect(m.log).toEqual(['a', 'b']);
  const failed = loader.load('c').catch((e) => e);
  await m.settle('c', false);
  expect(await failed).toBeInstanceOf(Error);
  const again = loader.load('a');
  expect(m.log).toEqual(['a', 'b', 'c', 'a']);
  await m.settle('a');
  await expect(again).resolves.toBe('factory:a');
});

test('after stop(), late results are dropped, nothing new starts, and load() rejects', async () => {
  const m = manual(['a', 'b']);
  const loader = createExhibitLoader(m.loaders);
  loader.start();
  loader.stop();
  await m.settle('a');
  expect(loader.get('a')).toBeNull();
  expect(m.log).toEqual(['a']);
  await expect(loader.load('b')).rejects.toThrow('stopped');
  expect(m.log).toEqual(['a']);
});

test('it knows its own ids, in order, and nothing else', async () => {
  const loader = createExhibitLoader(manual(['a', 'b', 'c']).loaders);
  expect(loader.ids()).toEqual(['a', 'b', 'c']);
  expect(loader.has('b')).toBe(true);
  expect(loader.has('workshop')).toBe(false);
  await expect(loader.load('nope')).rejects.toThrow('unknown exhibit');
});
