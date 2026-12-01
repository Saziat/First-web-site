// Session token helpers + fetch wrapper that adds the login token.
const TOKEN_KEY = "ielts_session_token";

export function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}
export function setToken(t: string) {
  try {
    localStorage.setItem(TOKEN_KEY, t);
  } catch {
    /* storage unavailable */
  }
}
export function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function authHeaders(): Record<string, string> {
  const t = getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/** fetch() with the Bearer token; a 401 logs the user out (session expired). */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(input, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), ...authHeaders() } });
  if (res.status === 401) {
    res
      .clone()
      .json()
      .then((j) => {
        // signed out because the account was opened on another device: tell the user on the login page
        if (j?.code === "session_ended" && j.error) {
          try {
            sessionStorage.setItem("auth_notice", j.error);
          } catch {
            /* ignore */
          }
        }
      })
      .catch(() => undefined)
      .finally(() => window.dispatchEvent(new Event("auth:expired")));
  }
  if (res.status === 402) {
    // free trial / subscription ended: the app swaps to the subscribe screen
    res.clone().json().then((j) => j?.code === "locked" && window.dispatchEvent(new Event("billing:locked"))).catch(() => undefined);
  }
  return res;
}
