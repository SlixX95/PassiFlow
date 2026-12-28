import React, { useMemo } from "react";
import { useStore } from "zustand";
import type { SettingsNavigationStore } from "../stores/settingsNavigationStore";
import { useTranslation } from "react-i18next";
import { usePolicyStore } from "../stores/policyStore";
import { Sliders, Mic, Brain, Wrench, Keyboard, Shield, ShieldCheck, Palette } from "./icons";
import SidebarModal, { type SidebarItem } from "./ui/SidebarModal";
import SettingsPage from "./SettingsPage";
import { SETTINGS_NAV, type SettingsSectionType } from "../lib/settingsNav";

const SECTION_ICONS: Record<SettingsSectionType, React.ComponentType<{ className?: string }>> = {
  general: Sliders,
  toneStyle: Palette,
  hotkeys: Keyboard,
  speechToText: Mic,
  llms: Brain,
  privacyData: Shield,
  system: Wrench,
};

interface SettingsModalProps {
  navigation: SettingsNavigationStore;
  onOpenChange: (open: boolean) => void;
}

export default function SettingsModal({
  navigation,
  onOpenChange,
}: SettingsModalProps): React.ReactElement | null {
  const activeSection = useStore(navigation, (state) => state.section);
  const requestedSubTab = useStore(navigation, (state) => state.requestedSubTab);
  const openSettings = useStore(navigation, (state) => state.openSettings);
  const { t } = useTranslation();
  const deviceManaged = usePolicyStore((s) => s.deviceManaged);
  const localOnly = usePolicyStore((s) => s.localOnly);

  const sidebarItems: SidebarItem<SettingsSectionType>[] = useMemo(
    () =>
      SETTINGS_NAV.map(({ id, group }) => ({
        id,
        label: t(`settingsModal.sections.${id}.label`),
        icon: SECTION_ICONS[id],
        description: t(`settingsModal.sections.${id}.description`),
        group: group && t(`settingsModal.groups.${group}`),
      })),
    [t]
  );

  const handleSectionChange = (section: SettingsSectionType, subTab?: string): void => {
    if (section !== activeSection || subTab !== undefined) openSettings(section, subTab);
  };

  if (!activeSection) return null;

  return (
    <SidebarModal<SettingsSectionType>
      open
      onOpenChange={onOpenChange}
      title={t("settingsModal.title")}
      sidebarItems={sidebarItems}
      activeSection={activeSection}
      onSectionChange={handleSectionChange}
      notice={
        deviceManaged
          ? {
              icon: <ShieldCheck className="h-3.5 w-3.5 shrink-0" />,
              label: t("common.managedDevice"),
              description: localOnly
                ? t("common.deviceLocalOnly")
                : t("settingsModal.managedByOrg"),
            }
          : undefined
      }
    >
      <SettingsPage
        navigation={navigation}
        activeSection={activeSection}
        onNavigateToSection={handleSectionChange}
        initialSubTab={requestedSubTab ?? undefined}
      />
    </SidebarModal>
  );
}
