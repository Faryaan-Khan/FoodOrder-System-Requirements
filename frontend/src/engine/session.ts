/**
 * Sessions live per tab in sessionStorage, so a customer tab and a kitchen
 * tab on the same device can be signed in with different roles.
 */
export type TabSession = {
  userId: string;
  role: string;
  /** Opaque token issued by the engine; checked by the engine on each call. */
  token: string;
  expiresAt: number;
};

const KEY = 'fos:session';

export function readSession(storage: Storage | undefined = safeSessionStorage(), now = Date.now()): TabSession | null {
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return null;
    const session = JSON.parse(raw) as TabSession;
    if (typeof session.expiresAt !== 'number' || session.expiresAt <= now) {
      storage?.removeItem(KEY);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function writeSession(session: TabSession | null, storage: Storage | undefined = safeSessionStorage()): void {
  try {
    if (session) storage?.setItem(KEY, JSON.stringify(session));
    else storage?.removeItem(KEY);
  } catch {
    /* blocked storage: session lasts until the tab reloads */
  }
}

function safeSessionStorage(): Storage | undefined {
  try {
    return typeof sessionStorage === 'undefined' ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
}
