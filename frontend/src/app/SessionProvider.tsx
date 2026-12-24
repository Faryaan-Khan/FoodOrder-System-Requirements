import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import type { Session } from '../engine/contract';
import { useEngineState } from './EngineProvider';

type SessionState = {
  /** 'checking' until the engine has said whether this tab is signed in. */
  status: 'checking' | 'ready';
  session: Session | null;
  /** Call with the session an engine call returned (register, sign in, change password), or null after signing out. */
  setSession: (session: Session | null) => void;
  /**
   * True from `leaving()` until the page changes: this tab is ending its own
   * session on purpose (sign out, delete account, remove the sample centre)
   * and sends the person somewhere itself, so no page should send them to
   * sign in meanwhile.
   */
  isLeaving: boolean;
  leaving: () => void;
};

const SessionContext = createContext<SessionState>({
  status: 'checking',
  session: null,
  setSession: () => {},
  isLeaving: false,
  leaving: () => {},
});

/**
 * Who is signed in on this tab (FR01). Sessions are per tab unless the person
 * asked to stay signed in. The engine says when a session ends somewhere else
 * (another tab changed the password, the account was deleted, the sample
 * centre was removed), and this tab then asks again.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const engine = useEngineState();
  const client = engine.status === 'ready' ? engine.engine : null;
  const resets = engine.status === 'ready' ? engine.resets : 0;
  const [state, setState] = useState<{ status: 'checking' | 'ready'; session: Session | null }>({
    status: 'checking',
    session: null,
  });

  useEffect(() => {
    if (!client) return;
    let live = true;
    const check = () =>
      client.currentSession().then(
        (session) => live && setState({ status: 'ready', session }),
        () => live && setState({ status: 'ready', session: null }),
      );
    void check();
    const unsubscribe = client.subscribe((event) => {
      if (event.type === 'session.ended' || event.type === 'centre.reset') void check();
    });
    return () => {
      live = false;
      unsubscribe();
    };
  }, [client, resets]);

  const setSession = useCallback((session: Session | null) => setState({ status: 'ready', session }), []);
  const { pathname } = useLocation();
  const [leavingFrom, setLeavingFrom] = useState<string | null>(null);
  const leaving = useCallback(() => setLeavingFrom(pathname), [pathname]);

  return (
    <SessionContext.Provider value={{ ...state, setSession, isLeaving: leavingFrom === pathname, leaving }}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}
