import { useEffect, useMemo, useState } from "react";
import type { DatabaseAccountScope } from "../types/electron";

/** The person a note's recorder is compared with; without a profile there is no name to show. */
export interface LocalNoteOwner {
  id: string;
  name: null;
  email: null;
}

/**
 * Whose notes this device shows: the one account it was used with before accounts were removed,
 * so notes that account recorded still read as the user's own. Null when there was none, or
 * several, when no attributed note can be told to be the user's. Notes without an owner are the
 * user's either way (ownsNote).
 */
export function useLocalNoteOwnerState() {
  const [id, setId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let active = true;
    let changed = false;
    const stop = window.electronAPI?.onDatabaseAccountScopeChanged?.(
      (scope: DatabaseAccountScope) => {
        changed = true;
        if (active) setId(scope.visibleAccountId);
      }
    );
    void Promise.resolve(window.electronAPI?.getDatabaseAccountScope?.())
      .catch(() => null)
      .then((scope) => {
        if (active && !changed) setId(scope?.visibleAccountId ?? null);
      });
    return () => {
      active = false;
      stop?.();
    };
  }, []);
  const user = useMemo<LocalNoteOwner | null>(
    () => (id ? { id, name: null, email: null } : null),
    [id]
  );
  return { user, isLoaded: id !== undefined };
}

export function useLocalNoteOwner(): LocalNoteOwner | null {
  return useLocalNoteOwnerState().user;
}
