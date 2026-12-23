import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api, getPersona, setPersona } from './api';
import type { Bootstrap } from './api';
import type { User } from '../shared/types';

interface AppState extends Bootstrap {
  me: User;
  switchTo: (id: string) => void;
  userName: (id: string | null | undefined) => string;
  user: (id: string | null | undefined) => User | undefined;
  toast: (msg: string, error?: boolean) => void;
  reload: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);
export const useApp = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useApp outside provider');
  return c;
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [meId, setMeId] = useState(getPersona());
  const [toastMsg, setToast] = useState<{ msg: string; error: boolean } | null>(null);
  const [failed, setFailed] = useState('');

  const reload = useCallback(async () => {
    try {
      setBoot(await api.bootstrap());
    } catch (e) {
      setFailed((e as Error).message);
    }
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);

  const toast = useCallback((msg: string, error = false) => {
    setToast({ msg, error });
    window.setTimeout(() => setToast((t) => (t?.msg === msg ? null : t)), error ? 6000 : 3200);
  }, []);

  if (failed) return <div className="empty"><h3>Countersign could not load</h3>{failed}</div>;
  if (!boot) return <div className="empty faint">Loading…</div>;
  const me = boot.users.find((u) => u.id === meId) ?? boot.users.find((u) => u.id === 'u_priya')!;
  const user = (id: string | null | undefined) => boot.users.find((u) => u.id === id);

  return (
    <Ctx.Provider
      value={{
        ...boot,
        me,
        switchTo: (id) => {
          setPersona(id);
          setMeId(id);
        },
        user,
        userName: (id) => user(id)?.name ?? 'Unassigned',
        toast,
        reload,
      }}
    >
      {children}
      {toastMsg && (
        <div className={`toast ${toastMsg.error ? 'error' : ''}`} role="status">
          {toastMsg.msg}
        </div>
      )}
    </Ctx.Provider>
  );
}
