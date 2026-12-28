import { matchesHost } from "../../utils/urlUtils.ts";

// OpenAI renamed priority processing to Fast mode; "priority" stays valid for every
// model it covers and is what older models report back.
const FAST_SERVICE_TIER = "priority";

const REJECTION_STATUSES = new Set([400, 403, 422]);
const REJECTION_TEXT = /service[_ ]tier|priority processing|fast mode/i;
const REJECTION_MEMORY_MS = 10 * 60 * 1000;

/** Model → when to try Fast again after OpenAI refused it. */
const refusedUntil = new Map<string, number>();

export type FastModeFallback = { status?: number; remembered?: true };

/**
 * A fetch that asks OpenAI for Fast mode. Sits at the fetch boundary so the
 * Responses, Chat Completions and AI SDK transports behave alike, whatever model
 * ids the SDK's own service-tier check knows.
 *
 * Only a refusal that names the tier is sent again, once, unchanged but for the
 * tier: those are refused before processing, so nothing is billed twice. Every
 * other failure reaches the caller's usual error and retry handling. The tier is
 * never sent to a host other than OpenAI's (OPENAI_BASE can be overridden).
 */
export function createFastModeFetch(
  model: string,
  onFallback?: (details: FastModeFallback) => void
): typeof fetch {
  return async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const body = matchesHost(url, "api.openai.com") ? withFastTier(init?.body) : null;
    if (!body) return fetch(input, init);
    if ((refusedUntil.get(model) ?? 0) > Date.now()) {
      onFallback?.({ remembered: true });
      return fetch(input, init);
    }

    const response = await fetch(input, { ...init, body });
    if (!REJECTION_STATUSES.has(response.status)) return response;
    const errorText = await response
      .clone()
      .text()
      .catch(() => "");
    if (!REJECTION_TEXT.test(errorText)) return response;

    onFallback?.({ status: response.status });
    void response.body?.cancel();
    const retried = await fetch(input, init);
    if (retried.ok) refusedUntil.set(model, Date.now() + REJECTION_MEMORY_MS);
    return retried;
  };
}

function withFastTier(body: BodyInit | null | undefined): string | null {
  if (typeof body !== "string") return null;
  try {
    return JSON.stringify({ ...JSON.parse(body), service_tier: FAST_SERVICE_TIER });
  } catch {
    return null;
  }
}
