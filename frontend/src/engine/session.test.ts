import { describe, expect, it } from 'vitest';
import { readToken, writeToken } from './session';

describe('tab session token', () => {
  it('keeps the token for this tab only by default', () => {
    writeToken('t1', false);
    expect(sessionStorage.getItem('fos:session-token')).toBe('t1');
    expect(localStorage.getItem('fos:session-token')).toBeNull();
    expect(readToken()).toBe('t1');
  });

  it('also keeps it across tabs when remembered', () => {
    writeToken('t2', true);
    sessionStorage.clear();
    expect(readToken()).toBe('t2');
  });

  it('prefers this tab over a remembered token', () => {
    writeToken('remembered', true);
    sessionStorage.setItem('fos:session-token', 'this-tab');
    expect(readToken()).toBe('this-tab');
  });

  it('clears both on sign out', () => {
    writeToken('t3', true);
    writeToken(null, false);
    expect(readToken()).toBeNull();
  });
});
