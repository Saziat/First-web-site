// Talks to this app's own server (/api/planner/*), which stores each logged-in user's data
// separately. The login token is added by authFetch.
import { useCallback, useState } from "react";
import { authFetch } from "../../auth/session";

async function json(res: Response) {
  try {
    return await res.json();
  } catch {
    throw new Error("Server returned an invalid response");
  }
}

function useAction<A, R>(fn: (arg: A) => Promise<R>) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trigger = useCallback(
    async (arg: A) => {
      setLoading(true);
      setError(null);
      try {
        return await fn(arg);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        throw e;
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  return { trigger, loading, error };
}

export function useLoadState() {
  return useAction<void, unknown>(async () => json(await authFetch("/api/planner/state")));
}

export function useSaveState() {
  return useAction<{ state: unknown }, unknown>(async ({ state }) =>
    json(
      await authFetch("/api/planner/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state }),
      }),
    ),
  );
}

/** Save that survives the page closing (used on tab hide / logout). */
export function saveStateKeepalive(state: unknown) {
  return authFetch("/api/planner/state", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ state }),
    keepalive: true,
  });
}

export function useLookupWord() {
  return useAction<{ word: string }, unknown>(async ({ word }) =>
    json(
      await authFetch("/api/planner/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ word }),
      }),
    ),
  );
}
