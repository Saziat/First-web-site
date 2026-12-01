import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { authFetch, clearToken, getToken, setToken } from "./session";

type Status = "loading" | "out" | "in";
type Auth = {
  status: Status;
  username: string;
  display: string;
  role: 'user' | 'admin';
  isAdmin: boolean;
  login: (username: string, password: string) => Promise<string | null>;
  register: (username: string, password: string) => Promise<string | null>;
  logout: () => void;
};

const Ctx = createContext<Auth | null>(null);

type AuthReply = { ok: boolean; username?: string; display?: string; role?: 'user' | 'admin'; token?: string; error?: string }

async function postAuth(path: string, username: string, password: string): Promise<AuthReply> {
  try {
    const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
    return await r.json();
  } catch {
    return { ok: false, error: "Cannot reach the server. Is it running?" };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>("loading");
  const [username, setUsername] = useState("");
  const [display, setDisplay] = useState("");
  const [role, setRole] = useState<'user' | 'admin'>('user');

  // clears this browser's login (used when the server already ended the session)
  const endSession = useCallback(() => {
    clearToken();
    setUsername("");
    setDisplay("");
    setRole('user');
    setStatus("out");
  }, []);

  // the user pressed "Log out": also free this device's slot on the server
  const logout = useCallback(() => {
    const t = getToken();
    if (t) fetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${t}` }, keepalive: true }).catch(() => undefined);
    endSession();
  }, [endSession]);

  // Restore an existing session
  useEffect(() => {
    if (!getToken()) {
      setStatus("out");
      return;
    }
    let alive = true;
    authFetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (!alive) return;
        if (d?.ok && d.username) {
          setUsername(d.username);
          setDisplay(d.display || d.username);
          setRole(d.role === 'admin' ? 'admin' : 'user');
          setStatus("in");
        } else {
          endSession();
        }
      })
      .catch(() => alive && endSession());
    return () => {
      alive = false;
    };
  }, [endSession]);

  // Any API call that answers 401 ends the session
  useEffect(() => {
    window.addEventListener("auth:expired", endSession);
    return () => window.removeEventListener("auth:expired", endSession);
  }, [endSession]);

  const finish = (d: AuthReply) => {
    if (d.ok && d.token && d.username) {
      setToken(d.token);
      setUsername(d.username);
      setDisplay(d.display || d.username);
      setRole(d.role === 'admin' ? 'admin' : 'user');
      setStatus("in");
      return null;
    }
    return d.error || "Something went wrong.";
  };

  const login = useCallback(async (u: string, p: string) => finish(await postAuth("/api/auth/login", u, p)), []);
  const register = useCallback(async (u: string, p: string) => finish(await postAuth("/api/auth/register", u, p)), []);

  const value = useMemo(
    () => ({ status, username, display, role, isAdmin: role === 'admin', login, register, logout }),
    [status, username, display, role, login, register, logout],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): Auth {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}
