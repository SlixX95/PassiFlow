import type { InferenceScope } from "../config/inferenceScopes";

/**
 * Fast mode's token price relative to Standard, for every model OpenAI lists on
 * both its Fast price table and its Fast mode page. OpenAI rejects or ignores the
 * tier elsewhere, so an unlisted model is never offered it: add one here only once
 * both pages name it. Prices as of FAST_MODE_PRICES_CHECKED_ON.
 * https://developers.openai.com/api/docs/pricing?latest-pricing=fast
 * https://openai.com/api-priority-processing/
 */
const FAST_MODE_PRICE_MULTIPLIERS: Readonly<Record<string, number>> = Object.freeze({
  "gpt-6.3-astra": 2,
  "gpt-6.2-astra": 2,
  "gpt-6.2-sol": 2,
  "gpt-6.1-sol": 2,
  "gpt-6.1-terra": 2,
  "gpt-6-astra": 2,
  "gpt-6-luna": 2,
  "gpt-5.6-sol": 2,
  "gpt-5.6-terra": 2,
  "gpt-5.6-luna": 2,
  "gpt-5.5": 2.5,
  "gpt-5.2": 2,
  "gpt-4.1": 1.75,
  "gpt-4.1-mini": 1.75,
});

export const FAST_MODE_PRICES_CHECKED_ON = "2026-12-27";

/** The models Fast is switched on for, by scope. Absent means normal speed. */
export type OpenAiFastModels = Partial<Record<InferenceScope, string[]>>;

/** Null when Fast isn't available: another provider, or a model OpenAI doesn't list. */
export function getFastModePriceMultiplier(
  provider: string | null | undefined,
  model: string | null | undefined
): number | null {
  if (provider !== "openai" || !model || !Object.hasOwn(FAST_MODE_PRICE_MULTIPLIERS, model)) {
    return null;
  }
  return FAST_MODE_PRICE_MULTIPLIERS[model];
}

export function isFastModeEnabled(
  fastModels: OpenAiFastModels | null | undefined,
  scope: InferenceScope | null | undefined,
  provider: string | null | undefined,
  model: string | null | undefined
): boolean {
  if (!scope || !model || getFastModePriceMultiplier(provider, model) === null) return false;
  return fastModels?.[scope]?.includes(model) ?? false;
}

/** Reads the stored choices; anything malformed reads as normal speed, never as Fast. */
export function parseOpenAiFastModels(stored: string | null | undefined): OpenAiFastModels {
  try {
    const parsed: unknown = JSON.parse(stored || "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).flatMap(([scope, models]) => {
        if (!Array.isArray(models)) return [];
        const ids = [...new Set(models.filter((id) => typeof id === "string" && id))];
        return ids.length > 0 ? [[scope, ids]] : [];
      })
    );
  } catch {
    return {};
  }
}

export function withFastModeChoice(
  fastModels: OpenAiFastModels,
  scope: InferenceScope,
  model: string,
  enabled: boolean
): OpenAiFastModels {
  const { [scope]: current = [], ...others } = fastModels;
  const kept = current.filter((id) => id !== model);
  const next = enabled ? [...kept, model] : kept;
  return next.length > 0 ? { ...others, [scope]: next } : others;
}
