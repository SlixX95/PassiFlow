import { create } from "zustand";
import { calendarProviders } from "../config/agentCapabilities";
import type { CalendarProvider } from "../utils/calendarConnect";

interface CalendarConfigState {
  /** Providers this build has no OAuth client for, so they can't be connected. */
  unconfigured: ReadonlySet<CalendarProvider>;
  loaded: boolean;
}

export const useCalendarConfigStore = create<CalendarConfigState>(() => ({
  unconfigured: new Set(),
  loaded: false,
}));

let loading: Promise<void> | null = null;

async function load(): Promise<void> {
  const api = window.electronAPI;
  try {
    const [google, microsoft] = await Promise.all([
      api?.gcalGetConnectionStatus?.(),
      api?.mcalGetConnectionStatus?.(),
    ]);
    if (!google || !microsoft) return;
    const unconfigured = new Set<CalendarProvider>();
    if (google.configured === false) unconfigured.add("google");
    if (microsoft.configured === false) unconfigured.add("microsoft");
    useCalendarConfigStore.setState({ unconfigured, loaded: true });
  } catch {
    // Unknown stays connectable, and main refuses an unconfigured connect
    // itself. `loaded` stays false, so the next call tries again.
  }
}

/** Loads once per window; which clients a build has doesn't change while it runs. */
export async function ensureCalendarConfig(): Promise<void> {
  if (useCalendarConfigStore.getState().loaded) return;
  loading ??= load().finally(() => {
    loading = null;
  });
  await loading;
}

/** Main refused a connect for want of a client before the load said so. */
export function markCalendarUnconfigured(provider: CalendarProvider): void {
  useCalendarConfigStore.setState((state) => ({
    unconfigured: new Set(state.unconfigured).add(provider),
  }));
}

/** The calendars that can be connected on this platform in this build. */
export function connectableCalendarProviders(
  { unconfigured }: Pick<CalendarConfigState, "unconfigured"> = useCalendarConfigStore.getState()
): CalendarProvider[] {
  return calendarProviders().filter((provider) => !unconfigured.has(provider));
}
