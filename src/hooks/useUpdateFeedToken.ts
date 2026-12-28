import { useCallback, useEffect, useState } from "react";
import type { UpdateFeedTokenResult, UpdateFeedTokenStatus } from "../types/electron";

const FAILED: UpdateFeedTokenResult = { success: false, code: "UNAVAILABLE" };

/** Whether this device has an access token for the update feed. The token itself stays in main. */
export function useUpdateFeedToken() {
  // null until main has answered.
  const [status, setStatus] = useState<UpdateFeedTokenStatus | null>(null);

  const run = useCallback(async (request: Promise<UpdateFeedTokenResult> | undefined) => {
    try {
      const result = (await request) ?? FAILED;
      if (result.status) setStatus(result.status);
      return result;
    } catch {
      return FAILED;
    }
  }, []);

  useEffect(() => {
    void run(window.electronAPI?.getUpdateFeedTokenStatus?.());
  }, [run]);

  const save = useCallback(
    (token: string) => run(window.electronAPI?.saveUpdateFeedToken?.(token)),
    [run]
  );
  const clear = useCallback(() => run(window.electronAPI?.clearUpdateFeedToken?.()), [run]);

  return { status, save, clear };
}
