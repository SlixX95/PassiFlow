import type { ComponentType } from "react";
import { Calendar, Link2, SkillStack, Terminal } from "../icons";

export type IntegrationsSection = "connectors" | "skills" | "calendars" | "cli";

export const DEFAULT_INTEGRATIONS_SECTION: IntegrationsSection = "calendars";

export const INTEGRATIONS_SECTION_GROUPS: ReadonlyArray<{
  id: "assistant" | "meetings" | "developer";
  sections: readonly IntegrationsSection[];
}> = [
  { id: "meetings", sections: ["calendars"] },
  { id: "assistant", sections: ["connectors", "skills"] },
  { id: "developer", sections: ["cli"] },
];

export const INTEGRATIONS_SECTION_ICONS: Record<
  IntegrationsSection,
  ComponentType<{ size?: number; className?: string }>
> = {
  connectors: Link2,
  skills: SkillStack,
  calendars: Calendar,
  cli: Terminal,
};

export interface SectionCountInput {
  /** `ready`: the logins that can act now. */
  connectors: { blockedByOrg: boolean; ready: number };
  connectedCalendars: number;
}

/** How many connections a section has, shown beside it in the nav; null shows nothing. */
export function sectionCount(
  section: IntegrationsSection,
  { connectors, connectedCalendars }: SectionCountInput
): number | null {
  switch (section) {
    case "connectors":
      // Turned off by the organization: no login can act.
      return connectors.blockedByOrg ? null : connectors.ready || null;
    case "calendars":
      return connectedCalendars || null;
    case "skills":
    case "cli":
      return null;
  }
}

export const INTEGRATIONS_SECTIONS: readonly IntegrationsSection[] =
  INTEGRATIONS_SECTION_GROUPS.flatMap((group) => group.sections);
