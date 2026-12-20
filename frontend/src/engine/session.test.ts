import { describe, expect, it } from 'vitest';
import { readSession, writeSession } from './session';

const session = { userId: 'u1', role: 'kitchen', token: 't', expiresAt: 2_000 };

describe('tab session', () => {
  it('round-trips through sessionStorage', () => {
    writeSession(session);
    expect(readSession(sessionStorage, 1_000)).toEqual(session);
  });

  it('drops an expired session', () => {
    writeSession(session);
    expect(readSession(sessionStorage, 2_000)).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it('clears on sign out', () => {
    writeSession(session);
    writeSession(null);
    expect(readSession(sessionStorage, 1_000)).toBeNull();
  });

  it('survives corrupt storage', () => {
    sessionStorage.setItem('fos:session', '{not json');
    expect(readSession(sessionStorage, 1_000)).toBeNull();
  });
});
