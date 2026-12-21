/**
 * The tab's session token. It lives in sessionStorage, so a customer tab and
 * a kitchen tab on the same device can be signed in as different people. With
 * "remember me" it is also kept in localStorage so it survives closing the
 * tab. The worker can't reach either store, so the main thread keeps the token
 * and hands it to the worker when it starts.
 */
const KEY = 'fos:session-token';

type Stores = { session?: Storage; local?: Storage };

function stores(): Stores {
  const get = (name: 'sessionStorage' | 'localStorage') => {
    try {
      return typeof globalThis[name] === 'undefined' ? undefined : globalThis[name];
    } catch {
      return undefined;
    }
  };
  return { session: get('sessionStorage'), local: get('localStorage') };
}

export function readToken(s: Stores = stores()): string | null {
  try {
    return s.session?.getItem(KEY) ?? s.local?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
}

export function writeToken(token: string | null, remember: boolean, s: Stores = stores()): void {
  try {
    if (token) {
      s.session?.setItem(KEY, token);
      if (remember) s.local?.setItem(KEY, token);
      else s.local?.removeItem(KEY);
    } else {
      s.session?.removeItem(KEY);
      s.local?.removeItem(KEY);
    }
  } catch {
    /* blocked storage: the session lasts until the tab reloads */
  }
}
