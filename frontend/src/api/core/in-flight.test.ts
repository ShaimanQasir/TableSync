import { describe, expect, it, vi } from 'vitest';
import { once, stableStringify } from './in-flight';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('once (duplicate request guard)', () => {
  it('sends an identical request one time while it is pending, and both callers get the answer', async () => {
    const gate = deferred<string>();
    const send = vi.fn(() => gate.promise);
    const first = once('POST /pay {}', send);
    const second = once('POST /pay {}', send);
    expect(send).toHaveBeenCalledTimes(1);
    gate.resolve('paid');
    expect(await Promise.all([first, second])).toEqual(['paid', 'paid']);
  });

  it('sends again once the first request has finished', async () => {
    const send = vi.fn(async () => 'ok');
    await once('GET /menu', send);
    await once('GET /menu', send);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('keeps different requests apart', async () => {
    const send = vi.fn(async () => 'ok');
    await Promise.all([once('POST /a', send), once('POST /b', send)]);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('frees the key after a failure so the user can try again', async () => {
    const gate = deferred<string>();
    const pending = once('POST /x', () => gate.promise);
    gate.reject(new Error('boom'));
    await expect(pending).rejects.toThrow('boom');
    const send = vi.fn(async () => 'ok');
    expect(await once('POST /x', send)).toBe('ok');
  });
});

describe('stableStringify', () => {
  it('treats objects with the same content as the same request, whatever the key order', () => {
    expect(stableStringify({ a: 1, b: { d: 4, c: 3 } })).toBe(stableStringify({ b: { c: 3, d: 4 }, a: 1 }));
  });
  it('keeps array order and tells different values apart', () => {
    expect(stableStringify([1, 2])).not.toBe(stableStringify([2, 1]));
    expect(stableStringify({ a: 1 })).not.toBe(stableStringify({ a: 2 }));
  });
  it('is empty for no body', () => expect(stableStringify(undefined)).toBe(''));
});
