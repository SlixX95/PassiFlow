import { EnterpriseAudioSettings } from "./settings/EnterpriseAudioSettings";
import { useRegistryVersion } from "../hooks/useRegistryVersion";
import React, { useState, useCallback, useEffect, useRef, useId, useMemo } from "react";
import { useStore } from "zustand";
import type { SettingsNavigationStore } from "../stores/settingsNavigationStore";
import { useTranslation } from "react-i18next";
import { useShallow } from "zustand/react/shallow";
import { Button } from "./ui/button";
import {
  Mic,
  Shield,
  FolderOpen,
  Monitor,
  Key,
  Cpu,
  Network,
  ShieldCheck,
  AlertTriangle,
  Loader2,
} from "./icons";
import { resetForAccountChange as resetChatForAccountChange } from "../stores/chatTurnStore";
import MicPermissionWarning from "./ui/MicPermissionWarning";
import PermissionCard from "./ui/PermissionCard";
import TranscriptionModelPicker from "./TranscriptionModelPicker";
import SelfHostedPanel from "./SelfHostedPanel";
import { ConfirmDialog, AlertDialog } from "./ui/dialog";
import { useAutoLearnCorrections } from "../hooks/useSettings";
import { useDialogs } from "../hooks/useDialogs";
import { usePermissions } from "../hooks/usePermissions";
import { useSystemAudioPermission } from "../hooks/useSystemAudioPermission";
import SystemUpdates from "./settings/SystemUpdates";
import HotkeysSection from "./settings/HotkeysSection";
import { getCachedPlatform } from "../utils/platform";
import { Toggle } from "./ui/toggle";
import { VendorCloudRemovedNotice } from "./settings/VendorCloudRemovedNotice";
import DeveloperSection from "./DeveloperSection";
import GpuDeviceSelector from "./settings/GpuDeviceSelector";
import LlmsKeepAlive from "./settings/LlmsSection";
import SpeechToTextTabs from "./settings/SpeechToTextTabs";
import { KeepAlive } from "./settings/KeepAlive";
import { MeetingTranscriptionPanel } from "./settings/MeetingSettings";
import { UploadTranscriptionPanel } from "./settings/UploadSettings";
import { useToast } from "./ui/useToast";
import { useTheme } from "../hooks/useTheme";
import type { InferenceMode } from "../types/electron";
import logger from "../utils/logger";
import {
  SETTINGS_SELECT_CLASS,
  SettingsRow,
  SettingsPanel,
  SettingsPanelRow,
  SectionHeader,
  InferenceModeSelector,
} from "./ui/SettingsSection";
import type { InferenceModeOption } from "./ui/SettingsSection";
import WhisperVadSettings from "./settings/WhisperVadSettings";
import ImportHubSection from "./import/ImportHubSection";
import LinuxPasteSetup from "./settings/LinuxPasteSetup";
import PreferencesSection from "./settings/PreferencesSection";
import type { YdotoolStatus } from "../utils/pasteReadiness";
import { formatBytes } from "../utils/formatBytes";
import { discardPendingLocalSetup } from "./onboarding/pendingLocalModels";
import {
  clearMissingLocalModelSelections,
  reconcileLocalModelSelections,
  selectedLocalSpeechModelIds,
  TRANSCRIPTION_ENTERPRISE_POLICY_PROVIDER_IDS,
  TRANSCRIPTION_POLICY_PROVIDER_IDS,
  useSettingsStore,
} from "../stores/settingsStore";
import {
  effectiveAudioRetentionDays,
  effectiveLocalHistoryEnabled,
  isEnterpriseTranscriptionOfferable,
  lockedLocalHistoryValue,
  maxAudioRetentionDays,
} from "../stores/policyRules";
import { usePolicyModeOptions, usePolicySnapshot } from "../hooks/usePolicy";
import { canManageSystemAudioInApp } from "../utils/systemAudioAccess";
import { usesAppControlPicker } from "../utils/macAppControl";
import type { SettingsSectionType } from "../lib/settingsNav";
import ToneStyleSection from "./settings/ToneStyleSection";
import { enterpriseProviderName, getTranscriptionProvider } from "../models/ModelRegistry";
import { useManagedScopeResolution } from "../stores/enterpriseIdentityStore";
import { supportsLiveTranscriptionPreview } from "../utils/transcriptionPreview";

export type { SettingsSectionType };

interface SettingsPageProps {
  navigation: SettingsNavigationStore;
  /** The section SettingsModal shows. */
  activeSection?: SettingsSectionType;
  onNavigateToSection?: (section: SettingsSectionType, subTab?: string) => void;
  /** Sub-tab for a section opened from another page (e.g. Preferences → Permissions). */
  initialSubTab?: string;
}

const RETENTION_DAY_OPTIONS = [1, 7, 14, 30, 60, 90];

const noop = () => {};

function TranscriptionSection() {
  const { t } = useTranslation();
  const { toast } = useToast();
  const {
    setCloudTranscriptionMode,
    useLocalWhisper,
    setUseLocalWhisper,
    updateTranscriptionSettings,
    cloudTranscriptionProvider,
    setCloudTranscriptionProvider,
    cloudTranscriptionModel,
    setCloudTranscriptionModel,
    localTranscriptionProvider,
    setLocalTranscriptionProvider,
    whisperModel,
    setWhisperModel,
    parakeetModel,
    setParakeetModel,
    cohereModel,
    setCohereModel,
    cloudTranscriptionBaseUrl,
    setCloudTranscriptionBaseUrl,
    transcriptionMode,
    setTranscriptionMode,
    remoteTranscriptionUrl,
    setRemoteTranscriptionUrl,
    remoteTranscriptionModel,
    setRemoteTranscriptionModel,
    remoteTranscriptionConvertToWav,
    setRemoteTranscriptionConvertToWav,
    showTranscriptionPreview,
    setShowTranscriptionPreview,
  } = useSettingsStore(
    useShallow((s) => ({
      setCloudTranscriptionMode: s.setCloudTranscriptionMode,
      useLocalWhisper: s.useLocalWhisper,
      setUseLocalWhisper: s.setUseLocalWhisper,
      updateTranscriptionSettings: s.updateTranscriptionSettings,
      cloudTranscriptionProvider: s.cloudTranscriptionProvider,
      setCloudTranscriptionProvider: s.setCloudTranscriptionProvider,
      cloudTranscriptionModel: s.cloudTranscriptionModel,
      setCloudTranscriptionModel: s.setCloudTranscriptionModel,
      localTranscriptionProvider: s.localTranscriptionProvider,
      setLocalTranscriptionProvider: s.setLocalTranscriptionProvider,
      whisperModel: s.whisperModel,
      setWhisperModel: s.setWhisperModel,
      parakeetModel: s.parakeetModel,
      setParakeetModel: s.setParakeetModel,
      cohereModel: s.cohereModel,
      setCohereModel: s.setCohereModel,
      cloudTranscriptionBaseUrl: s.cloudTranscriptionBaseUrl,
      setCloudTranscriptionBaseUrl: s.setCloudTranscriptionBaseUrl,
      transcriptionMode: s.transcriptionMode,
      setTranscriptionMode: s.setTranscriptionMode,
      remoteTranscriptionUrl: s.remoteTranscriptionUrl,
      setRemoteTranscriptionUrl: s.setRemoteTranscriptionUrl,
      remoteTranscriptionModel: s.remoteTranscriptionModel,
      setRemoteTranscriptionModel: s.setRemoteTranscriptionModel,
      remoteTranscriptionConvertToWav: s.remoteTranscriptionConvertToWav,
      setRemoteTranscriptionConvertToWav: s.setRemoteTranscriptionConvertToWav,
      showTranscriptionPreview: s.showTranscriptionPreview,
      setShowTranscriptionPreview: s.setShowTranscriptionPreview,
    }))
  );
  const policySnapshot = usePolicySnapshot();
  const enterpriseTranscriptionSetupMode = useSettingsStore(
    (s) => s.enterpriseTranscriptionSetupMode
  );
  const setEnterpriseTranscriptionSetupMode = useSettingsStore(
    (s) => s.setEnterpriseTranscriptionSetupMode
  );
  const selfHostedHeaders = useSettingsStore((s) => s.selfHostedSttHeaders.dictation);
  const setSelfHostedSttHeaders = useSettingsStore((s) => s.setSelfHostedSttHeaders);
  const managed = useManagedScopeResolution("transcription", enterpriseTranscriptionSetupMode);
  const managedAvailable = useManagedScopeResolution("transcription", "managed");
  const {
    modes: transcriptionModes,
    effectiveMode: effectiveTranscriptionMode,
    isModeAllowed,
  } = usePolicyModeOptions<InferenceModeOption>(
    [
      {
        id: "providers",
        label: t("settingsPage.transcription.modes.providers"),
        description: t("settingsPage.transcription.modes.providersDesc"),
        icon: <Key className="w-4 h-4" />,
      },
      {
        id: "local",
        label: t("settingsPage.transcription.modes.local"),
        description: t("settingsPage.transcription.modes.localDesc"),
        icon: <Cpu className="w-4 h-4" />,
      },
      {
        id: "self-hosted",
        label: t("settingsPage.transcription.modes.selfHosted"),
        description: t("settingsPage.transcription.modes.selfHostedDesc"),
        icon: <Network className="w-4 h-4" />,
      },
      ...(isEnterpriseTranscriptionOfferable(policySnapshot)
        ? [
            {
              id: "enterprise" as const,
              label: t("settingsPage.transcription.modes.enterprise"),
              description: t("settingsPage.transcription.modes.enterpriseDesc"),
              icon: <ShieldCheck className="w-4 h-4" />,
            },
          ]
        : []),
    ],
    "transcription",
    transcriptionMode,
    {
      byokProviders: TRANSCRIPTION_POLICY_PROVIDER_IDS,
      enterpriseProviders: TRANSCRIPTION_ENTERPRISE_POLICY_PROVIDER_IDS,
    }
  );
  const handleTranscriptionModeSelect = (mode: InferenceMode) => {
    if (mode === "openwhispr" || !isModeAllowed(mode)) return;
    // Only the explicit enterprise controls change the shared setup mode. Managed setup
    // outranks the personal mode, which stays as the user left it so "Use personal
    // setup" returns to it.
    if (mode === "enterprise") {
      if (enterpriseTranscriptionSetupMode === "managed") return;
      setEnterpriseTranscriptionSetupMode("managed");
    } else {
      if (mode === effectiveTranscriptionMode) return;
      setTranscriptionMode(mode);
      setUseLocalWhisper(mode === "local");
      updateTranscriptionSettings({ useLocalWhisper: mode === "local" });
      setCloudTranscriptionMode("byok");
    }

    const toastKey = {
      providers: "switchedProviders",
      local: "switchedLocal",
      "self-hosted": "switchedSelfHosted",
      enterprise: "switchedEnterprise",
    }[mode];
    toast({
      title: t(`settingsPage.transcription.toasts.${toastKey}.title`),
      description: t(`settingsPage.transcription.toasts.${toastKey}.description`),
      variant: "success",
      duration: 3000,
    });
  };

  const handleLocalModelSelect = useCallback(
    (modelId: string, providerId?: string) => {
      const provider = providerId ?? localTranscriptionProvider;
      if (provider === "nvidia") {
        setParakeetModel(modelId);
      } else if (provider === "cohere") {
        setCohereModel(modelId);
      } else {
        setWhisperModel(modelId);
      }
    },
    [localTranscriptionProvider, setParakeetModel, setCohereModel, setWhisperModel]
  );

  const selectedCloudModelStreams = Boolean(
    getTranscriptionProvider(cloudTranscriptionProvider)?.models.some(
      (model) => model.id === cloudTranscriptionModel && model.streaming
    )
  );
  const previewAvailable = supportsLiveTranscriptionPreview(
    effectiveTranscriptionMode,
    selectedCloudModelStreams
  );

  const renderPreviewToggle = () => (
    <SettingsPanel>
      <SettingsPanelRow>
        <SettingsRow
          label={t("settingsPage.transcription.transcriptionPreview")}
          description={t("settingsPage.transcription.transcriptionPreviewDescription")}
        >
          <Toggle
            ariaLabel={t("settingsPage.transcription.transcriptionPreview")}
            checked={showTranscriptionPreview}
            onChange={setShowTranscriptionPreview}
          />
        </SettingsRow>
      </SettingsPanelRow>
    </SettingsPanel>
  );

  const renderTranscriptionPicker = (
    mode?: "cloud" | "local",
    afterLocalModels?: React.ReactNode
  ) => (
    <TranscriptionModelPicker
      selectedCloudProvider={cloudTranscriptionProvider}
      onCloudProviderSelect={setCloudTranscriptionProvider}
      selectedCloudModel={cloudTranscriptionModel}
      onCloudModelSelect={setCloudTranscriptionModel}
      selectedLocalModel={
        localTranscriptionProvider === "nvidia"
          ? parakeetModel
          : localTranscriptionProvider === "cohere"
            ? cohereModel
            : whisperModel
      }
      onLocalModelSelect={handleLocalModelSelect}
      selectedLocalProvider={localTranscriptionProvider}
      onLocalProviderSelect={setLocalTranscriptionProvider}
      useLocalWhisper={mode === "local" || (!mode && useLocalWhisper)}
      onModeChange={
        mode
          ? noop
          : (isLocal) => {
              setUseLocalWhisper(isLocal);
              updateTranscriptionSettings({ useLocalWhisper: isLocal });
              if (isLocal) setCloudTranscriptionMode("byok");
            }
      }
      mode={mode}
      afterLocalModels={afterLocalModels}
      cloudTranscriptionBaseUrl={cloudTranscriptionBaseUrl}
      setCloudTranscriptionBaseUrl={setCloudTranscriptionBaseUrl}
      variant="settings"
    />
  );

  // Local decoding still serves meetings and uploads under a managed-config
  // error, so this stays a card alongside the rest of the section (including
  // the GPU selector below) instead of an early return that hides it.
  const errorCard =
    managed.kind === "error" ? (
      <div className="rounded-lg border border-red-solid/30 bg-red-solid/5 p-3" role="alert">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-solid" />
          <div>
            <p className="text-sm font-medium">
              {t("settingsPage.aiModels.managedEnterprise.errorTitle")}
            </p>
            <p className="mt-0.5 text-xs text-secondary">
              {managed.messageKey ? t(managed.messageKey) : managed.message}
            </p>
          </div>
        </div>
      </div>
    ) : null;

  const managedCard =
    managed.kind === "managed" ? (
      <div className="space-y-3 rounded-lg border border-brand-solid/20 bg-brand-solid/[0.03] p-3">
        <div className="flex items-start gap-2.5">
          <div className="rounded-md bg-brand-solid/10 p-1.5 text-brand-solid">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">
              {t("settingsPage.aiModels.managedEnterprise.title")}
            </p>
            <p className="mt-0.5 text-xs text-secondary">
              {enterpriseProviderName(managed.provider)} ·{" "}
              <span className="font-mono">{managed.model}</span>
            </p>
            <p className="mt-1 text-xs text-secondary">
              {t("settingsPage.aiModels.managedEnterprise.description")}
            </p>
          </div>
        </div>
        {managed.mode !== "managed_required" && managed.allowManualSetup && (
          <div className="flex flex-wrap items-center gap-2 border-t border-default/70 pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEnterpriseTranscriptionSetupMode("manual")}
            >
              {t("settingsPage.aiModels.managedEnterprise.usePersonalSetup")}
            </Button>
          </div>
        )}
      </div>
    ) : null;

  return (
    <div className="space-y-4">
      {errorCard}
      {managedCard}
      <EnterpriseAudioSettings />
      {!errorCard && !managedCard && (
        <>
          {enterpriseTranscriptionSetupMode === "manual" && managedAvailable.kind === "managed" && (
            <div className="flex items-center justify-between gap-3 rounded-lg border bg-surface-secondary/30 p-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {t("settingsPage.aiModels.managedEnterprise.availableTitle")}
                </p>
                <p className="text-xs text-secondary">
                  {t("settingsPage.aiModels.managedEnterprise.availableDescription", {
                    provider: enterpriseProviderName(managedAvailable.provider),
                  })}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => setEnterpriseTranscriptionSetupMode("managed")}
              >
                {t("settingsPage.aiModels.managedEnterprise.useManaged")}
              </Button>
            </div>
          )}
          <InferenceModeSelector
            modes={transcriptionModes}
            activeMode={effectiveTranscriptionMode}
            onSelect={handleTranscriptionModeSelect}
          />

          {effectiveTranscriptionMode === "openwhispr" && <VendorCloudRemovedNotice />}
          {effectiveTranscriptionMode === "providers" && renderTranscriptionPicker("cloud")}
          {effectiveTranscriptionMode === "local" &&
            renderTranscriptionPicker(
              "local",
              previewAvailable ? renderPreviewToggle() : undefined
            )}
          {previewAvailable && effectiveTranscriptionMode !== "local" && renderPreviewToggle()}

          {effectiveTranscriptionMode === "self-hosted" && (
            <SelfHostedPanel
              service="transcription"
              url={remoteTranscriptionUrl}
              onUrlChange={setRemoteTranscriptionUrl}
              model={remoteTranscriptionModel}
              onModelChange={setRemoteTranscriptionModel}
              headers={selfHostedHeaders}
              onHeadersChange={(rows) => setSelfHostedSttHeaders("dictation", rows)}
              convertToWav={remoteTranscriptionConvertToWav}
              onConvertToWavChange={setRemoteTranscriptionConvertToWav}
            />
          )}
        </>
      )}

      {/* Local decoding still serves meetings and uploads, so the GPU choice stays reachable. */}
      <GpuDeviceSelector purpose="transcription" />
    </div>
  );
}

// Settings/policy/locale updates belong to the retained children.
const DictationPanel = React.memo(function DictationPanel() {
  return (
    <div className="space-y-6">
      <TranscriptionSection />
      <WhisperVadSettings context="dictation" />
    </div>
  );
});

export default function SettingsPage({
  navigation,
  activeSection: shownSection,
  onNavigateToSection,
  initialSubTab,
}: SettingsPageProps) {
  const registryVersion = useRegistryVersion();
  const navigationSection = useStore(navigation, (state) => state.section ?? "general");
  const openVocabulary = useStore(navigation, (state) => state.openVocabulary);
  const activeSection = shownSection ?? navigationSection;
  // Stable children still isolate hidden panels from unrelated page renders.
  const speechPanels = useMemo(
    () => ({
      noteRecording: (
        <div className="space-y-6">
          <MeetingTranscriptionPanel />
          <WhisperVadSettings context="meeting" />
        </div>
      ),
      upload: (
        <div className="space-y-6">
          <UploadTranscriptionPanel />
        </div>
      ),
    }),
    []
  );
  const settingsId = useId();
  const {
    confirmDialog,
    alertDialog,
    showConfirmDialog,
    showAlertDialog,
    hideConfirmDialog,
    hideAlertDialog,
  } = useDialogs();

  const { autoLearnCorrections, setAutoLearnCorrections } = useAutoLearnCorrections();
  const {
    uiLanguage,
    preferredLanguage,
    chineseScriptPreference,
    englishVariantPreference,
    microphoneSelectionMode,
    selectedMicDeviceId,
    selectedMicDeviceLabel,
    micWarmHoldSeconds,
    setMicrophoneSelectionMode,
    setSelectedMicDevice,
    setMicWarmHoldSeconds,
    setUiLanguage,
    updateTranscriptionSettings,
    notificationsEnabled,
    setNotificationsEnabled,
    notifyMeetingDetection,
    setNotifyMeetingDetection,
    notifyCalendarReminders,
    setNotifyCalendarReminders,
    audioCuesEnabled,
    setAudioCuesEnabled,
    pauseMediaOnDictation,
    setPauseMediaOnDictation,
    autoPasteEnabled,
    setAutoPasteEnabled,
    keepTranscriptionInClipboard,
    setKeepTranscriptionInClipboard,
    floatingIconAutoHide,
    setFloatingIconAutoHide,
    startMinimized,
    setStartMinimized,
    panelStartPosition,
    setPanelStartPosition,
    audioRetentionDays,
    setAudioRetentionDays,
    transcriptRetentionDays,
    setTranscriptRetentionDays,
    dataRetentionEnabled,
    setDataRetentionEnabled,
    saveDiscardedTranscriptions,
    setSaveDiscardedTranscriptions,
    noteFilesEnabled,
    setNoteFilesEnabled,
    noteFilesPath,
    setNoteFilesPath,
  } = useSettingsStore(
    useShallow((settings) => ({
      uiLanguage: settings.uiLanguage,
      preferredLanguage: settings.preferredLanguage,
      chineseScriptPreference: settings.chineseScriptPreference,
      englishVariantPreference: settings.englishVariantPreference,
      microphoneSelectionMode: settings.microphoneSelectionMode,
      selectedMicDeviceId: settings.selectedMicDeviceId,
      selectedMicDeviceLabel: settings.selectedMicDeviceLabel,
      micWarmHoldSeconds: settings.micWarmHoldSeconds,
      setMicrophoneSelectionMode: settings.setMicrophoneSelectionMode,
      setSelectedMicDevice: settings.setSelectedMicDevice,
      setMicWarmHoldSeconds: settings.setMicWarmHoldSeconds,
      setUiLanguage: settings.setUiLanguage,
      updateTranscriptionSettings: settings.updateTranscriptionSettings,
      notificationsEnabled: settings.notificationsEnabled,
      setNotificationsEnabled: settings.setNotificationsEnabled,
      notifyMeetingDetection: settings.notifyMeetingDetection,
      setNotifyMeetingDetection: settings.setNotifyMeetingDetection,
      notifyCalendarReminders: settings.notifyCalendarReminders,
      setNotifyCalendarReminders: settings.setNotifyCalendarReminders,
      audioCuesEnabled: settings.audioCuesEnabled,
      setAudioCuesEnabled: settings.setAudioCuesEnabled,
      pauseMediaOnDictation: settings.pauseMediaOnDictation,
      setPauseMediaOnDictation: settings.setPauseMediaOnDictation,
      autoPasteEnabled: settings.autoPasteEnabled,
      setAutoPasteEnabled: settings.setAutoPasteEnabled,
      keepTranscriptionInClipboard: settings.keepTranscriptionInClipboard,
      setKeepTranscriptionInClipboard: settings.setKeepTranscriptionInClipboard,
      floatingIconAutoHide: settings.floatingIconAutoHide,
      setFloatingIconAutoHide: settings.setFloatingIconAutoHide,
      startMinimized: settings.startMinimized,
      setStartMinimized: settings.setStartMinimized,
      panelStartPosition: settings.panelStartPosition,
      setPanelStartPosition: settings.setPanelStartPosition,
      audioRetentionDays: settings.audioRetentionDays,
      setAudioRetentionDays: settings.setAudioRetentionDays,
      transcriptRetentionDays: settings.transcriptRetentionDays,
      setTranscriptRetentionDays: settings.setTranscriptRetentionDays,
      dataRetentionEnabled: settings.dataRetentionEnabled,
      setDataRetentionEnabled: settings.setDataRetentionEnabled,
      saveDiscardedTranscriptions: settings.saveDiscardedTranscriptions,
      setSaveDiscardedTranscriptions: settings.setSaveDiscardedTranscriptions,
      noteFilesEnabled: settings.noteFilesEnabled,
      setNoteFilesEnabled: settings.setNoteFilesEnabled,
      noteFilesPath: settings.noteFilesPath,
      setNoteFilesPath: settings.setNoteFilesPath,
    }))
  );

  // The Settings-wide Linux denial listener must work before Hotkeys is visited.
  const setActivationMode = useSettingsStore((s) => s.setActivationMode);
  const meetingDetectionIgnoredApps = useSettingsStore(
    (state) => state.meetingDetectionIgnoredApps
  );
  const setMeetingDetectionIgnoredApps = useSettingsStore(
    (state) => state.setMeetingDetectionIgnoredApps
  );

  const settingsPolicyState = usePolicySnapshot();
  const historyLockedByPolicy = lockedLocalHistoryValue(settingsPolicyState) !== null;
  const effectiveDataRetentionEnabled = effectiveLocalHistoryEnabled(
    settingsPolicyState,
    dataRetentionEnabled
  );
  const audioRetentionCap = maxAudioRetentionDays(settingsPolicyState);
  const enforcedAudioRetentionDays = effectiveAudioRetentionDays(
    settingsPolicyState,
    audioRetentionDays
  );

  const { t } = useTranslation();
  const { toast } = useToast();

  const [isRemovingModels, setIsRemovingModels] = useState(false);
  const [retiredLocalModels, setRetiredLocalModels] = useState<Array<{ name: string }>>([]);
  const [cachePathHint, setCachePathHint] = useState(
    typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent)
      ? "%USERPROFILE%\\.cache\\openwhispr"
      : "~/.cache/openwhispr"
  );
  useEffect(() => {
    if (activeSection !== "system") return;
    let active = true;
    window.electronAPI
      ?.getModelCacheRoot?.()
      .then((root) => {
        if (active && root) setCachePathHint(root);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeSection]);

  const permissionsHook = usePermissions(showAlertDialog);
  const systemAudio = useSystemAudioPermission();
  const [audioStorageUsage, setAudioStorageUsage] = useState<{
    fileCount: number;
    totalBytes: number;
  }>({ fileCount: 0, totalBytes: 0 });
  const audioUsageRequest = useRef(0);

  useEffect(() => {
    if (activeSection !== "privacyData") return;
    const request = ++audioUsageRequest.current;
    let active = true;
    window.electronAPI
      ?.getAudioStorageUsage?.()
      .then((usage: { fileCount: number; totalBytes: number }) => {
        if (active && usage && request === audioUsageRequest.current) setAudioStorageUsage(usage);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeSection]);

  const handleClearAllAudio = async () => {
    if (!window.electronAPI?.deleteAllAudio) return;
    let failed = true;
    try {
      failed = !!(await window.electronAPI.deleteAllAudio())?.failed;
    } catch {}
    // A read issued while the delete ran may hold the count from before it.
    const request = ++audioUsageRequest.current;
    if (failed) {
      const usage = await window.electronAPI.getAudioStorageUsage?.().catch(() => null);
      if (usage && request === audioUsageRequest.current) setAudioStorageUsage(usage);
    } else {
      setAudioStorageUsage({ fileCount: 0, totalBytes: 0 });
    }
    const title = t("settingsPage.privacy.clearHistoryAudio");
    toast(
      failed
        ? { title, description: t("common.error"), variant: "destructive" }
        : { title, variant: "default" }
    );
  };

  // Wayland paste tool status for diagnostics (shared between Preferences readiness warning and Permissions).
  const [ydotoolStatus, setYdotoolStatus] = useState<YdotoolStatus | null>(null);
  const [ydotoolError, setYdotoolError] = useState(false);

  const ydotoolRequest = useRef(0);
  const refreshYdotoolStatus = useCallback(async () => {
    const request = ++ydotoolRequest.current;
    try {
      const status = await window.electronAPI?.getYdotoolStatus?.();
      if (request !== ydotoolRequest.current) return;
      if (status) {
        setYdotoolStatus(status);
        setYdotoolError(false);
      }
    } catch {
      if (request === ydotoolRequest.current) setYdotoolError(true);
    }
  }, []);

  const checkPasteToolsAvailability = permissionsHook.checkPasteToolsAvailability;
  useEffect(() => {
    if (
      (activeSection === "general" || activeSection === "privacyData") &&
      getCachedPlatform() === "linux"
    ) {
      void refreshYdotoolStatus();
      void checkPasteToolsAvailability?.();
    }
    const requests = ydotoolRequest;
    return () => {
      ++requests.current;
    };
  }, [activeSection, refreshYdotoolStatus, checkPasteToolsAvailability]);

  const permissionsSectionRef = useRef<HTMLDivElement | null>(null);
  const dataRetentionSectionRef = useRef<HTMLDivElement | null>(null);
  const scrolledSubTabRef = useRef<string | null>(null);
  const linuxDiagnosticsSettled =
    getCachedPlatform() !== "linux" ||
    ((ydotoolStatus !== null || ydotoolError) && permissionsHook.pasteToolsInfo !== null);
  useEffect(() => {
    if (activeSection !== "privacyData") {
      scrolledSubTabRef.current = null;
      return;
    }
    if (initialSubTab === "permissions") {
      const key = linuxDiagnosticsSettled ? "permissions:ready" : "permissions:initial";
      if (scrolledSubTabRef.current === "permissions:ready" || scrolledSubTabRef.current === key) {
        return;
      }
      scrolledSubTabRef.current = key;
      permissionsSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
      return;
    }
    if (initialSubTab === "dataRetention") {
      if (scrolledSubTabRef.current === "dataRetention") return;
      scrolledSubTabRef.current = "dataRetention";
      dataRetentionSectionRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
      return;
    }
    scrolledSubTabRef.current = null;
  }, [activeSection, initialSubTab, linuxDiagnosticsSettled]);

  const { theme, setTheme } = useTheme();
  const [linuxPttAvailable, setLinuxPttAvailable] = useState(true);

  const platform = getCachedPlatform();
  const appControl = activeSection === "privacyData" && usesAppControlPicker();

  const [autoStartEnabled, setAutoStartEnabled] = useState(false);
  const [autoStartNeedsApproval, setAutoStartNeedsApproval] = useState(false);
  const [autoStartLoading, setAutoStartLoading] = useState(true);

  const autoStartRequest = useRef(0);
  const autoStartAction = useRef(0);
  const readAutoStartState = useCallback(async () => {
    const request = ++autoStartRequest.current;
    if (!window.electronAPI?.getAutoStartEnabled) {
      setAutoStartLoading(false);
      return;
    }
    setAutoStartLoading(true);
    try {
      const state = await window.electronAPI.getAutoStartEnabled();
      if (request !== autoStartRequest.current) return;
      setAutoStartEnabled(state.enabled);
      setAutoStartNeedsApproval(state.requiresApproval);
    } catch (error) {
      if (request === autoStartRequest.current)
        logger.error("Failed to get auto-start status", error, "settings");
    } finally {
      if (request === autoStartRequest.current) setAutoStartLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeSection !== "general") return;
    void readAutoStartState();
    const requests = autoStartRequest;
    return () => {
      ++requests.current;
    };
  }, [activeSection, readAutoStartState]);

  useEffect(
    () => () => {
      ++autoStartAction.current;
      ++autoStartRequest.current;
    },
    []
  );

  const handleAutoStartChange = async (enabled: boolean) => {
    if (!window.electronAPI?.setAutoStartEnabled) return;
    const action = ++autoStartAction.current;
    const request = ++autoStartRequest.current;
    try {
      setAutoStartLoading(true);
      const result = await window.electronAPI.setAutoStartEnabled(enabled);
      // A completed OS write still needs read-back while Settings is mounted,
      // even if General was hidden meanwhile. Closing Settings ends this owner.
      if (result.success && action === autoStartAction.current) await readAutoStartState();
    } catch (error) {
      if (action === autoStartAction.current)
        logger.error("Failed to set auto-start", error, "settings");
    } finally {
      if (action === autoStartAction.current && request === autoStartRequest.current)
        setAutoStartLoading(false);
    }
  };

  const [noteFilesDefaultPath, setNoteFilesDefaultPath] = useState("");
  const [noteFilesRebuilding, setNoteFilesRebuilding] = useState(false);

  useEffect(() => {
    if (activeSection !== "system" || !noteFilesEnabled) return;
    let active = true;
    window.electronAPI
      ?.noteFilesGetDefaultPath?.()
      .then((p) => {
        if (active && p) setNoteFilesDefaultPath(p);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeSection, noteFilesEnabled]);

  const noteFilesPickingRef = useRef(false);
  const noteFilesToggleRequest = useRef(0);

  const handleNoteFilesToggle = async (enabled: boolean) => {
    const request = ++noteFilesToggleRequest.current;
    const previous = useSettingsStore.getState().noteFilesEnabled;
    const currentPath = useSettingsStore.getState().noteFilesPath;
    setNoteFilesEnabled(enabled);
    try {
      const result = await window.electronAPI?.noteFilesSetEnabled?.(
        enabled,
        currentPath || undefined
      );
      if (request !== noteFilesToggleRequest.current) return;
      if (result && !result.success) {
        setNoteFilesEnabled(previous);
        toast({
          title: t("settings.noteFiles.title"),
          description: result.error || t("common.error"),
          variant: "destructive",
        });
      }
    } catch {
      if (request !== noteFilesToggleRequest.current) return;
      setNoteFilesEnabled(previous);
      toast({
        title: t("settings.noteFiles.title"),
        description: t("common.error"),
        variant: "destructive",
      });
    }
  };

  const handleNoteFilesChangePath = async () => {
    if (noteFilesPickingRef.current) return;
    noteFilesPickingRef.current = true;
    let previous: string | null = null;
    try {
      const result = await window.electronAPI?.noteFilesPickFolder?.();
      if (result?.canceled || !result?.path) return;
      previous = useSettingsStore.getState().noteFilesPath;
      setNoteFilesPath(result.path);
      const saveResult = await window.electronAPI?.noteFilesSetPath?.(result.path);
      if (saveResult && !saveResult.success) {
        setNoteFilesPath(previous);
        toast({
          title: t("settings.noteFiles.path"),
          description: saveResult.error || t("common.error"),
          variant: "destructive",
        });
      }
    } catch {
      if (previous !== null) setNoteFilesPath(previous);
      toast({
        title: t("settings.noteFiles.path"),
        description: t("common.error"),
        variant: "destructive",
      });
    } finally {
      noteFilesPickingRef.current = false;
    }
  };

  const handleNoteFilesRebuild = async () => {
    setNoteFilesRebuilding(true);
    try {
      const result = await window.electronAPI?.noteFilesRebuild?.();
      if (result && !result.success) {
        toast({
          title: t("settings.noteFiles.rebuildError.title"),
          description: result.error || t("settings.noteFiles.rebuildError.description"),
          variant: "destructive",
        });
      }
    } catch {
      toast({
        title: t("settings.noteFiles.rebuildError.title"),
        description: t("settings.noteFiles.rebuildError.description"),
        variant: "destructive",
      });
    } finally {
      setNoteFilesRebuilding(false);
    }
  };

  useEffect(() => {
    const cleanup = window.electronAPI?.onLinuxPttPermissionDenied?.(() => {
      setLinuxPttAvailable(false);
      toast({
        title: t("settingsPage.general.hotkey.linuxPttPermissionTitle"),
        description: t("settingsPage.general.hotkey.linuxPttPermissionDescription"),
        variant: "destructive",
        duration: 15000,
      });
      setActivationMode("tap");
    });
    return () => cleanup?.();
  }, [toast, t, setActivationMode]);

  const resetAccessibilityPermissions = () => {
    const message = t("settingsPage.permissions.resetAccessibility.description");

    showConfirmDialog({
      title: t("settingsPage.permissions.resetAccessibility.title"),
      description: message,
      onConfirm: () => {
        permissionsHook.requestAccessibilityPermission();
      },
    });
  };

  const retiredModelsRequest = useRef(0);
  const refreshRetiredLocalModels = useCallback(async () => {
    const request = ++retiredModelsRequest.current;
    try {
      const models = await window.electronAPI?.listRetiredLocalModels?.(
        selectedLocalSpeechModelIds()
      );
      if (request === retiredModelsRequest.current) {
        setRetiredLocalModels(models ?? []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (activeSection !== "system") return;
    void refreshRetiredLocalModels();
    const requests = retiredModelsRequest;
    return () => {
      ++requests.current;
    };
  }, [activeSection, refreshRetiredLocalModels, registryVersion]);

  const handleRemoveRetiredModels = useCallback(() => {
    showConfirmDialog({
      title: t("settingsPage.developer.retiredModels.confirmTitle"),
      description: t("settingsPage.developer.retiredModels.confirmDescription"),
      confirmText: t("settingsPage.developer.removeModels.confirmText"),
      variant: "destructive",
      onConfirm: async () => {
        const result = await window.electronAPI?.deleteRetiredLocalModels?.(
          selectedLocalSpeechModelIds()
        );
        await refreshRetiredLocalModels();
        if (!result?.success) {
          showAlertDialog({
            title: t("settingsPage.developer.removeModels.failedTitle"),
            description: t("settingsPage.developer.retiredModels.failedDescription"),
          });
        }
      },
    });
  }, [refreshRetiredLocalModels, showConfirmDialog, showAlertDialog, t]);

  const handleRemoveModels = () => {
    if (isRemovingModels) return;

    showConfirmDialog({
      title: t("settingsPage.developer.removeModels.title"),
      description: t("settingsPage.developer.removeModels.description", { path: cachePathHint }),
      confirmText: t("settingsPage.developer.removeModels.confirmText"),
      variant: "destructive",
      onConfirm: async () => {
        setIsRemovingModels(true);
        try {
          const result = await window.electronAPI.modelDeleteAll({ includeSpeech: true });
          if (!result.success) {
            if (result.code !== "MEETING_MODEL_IN_USE") {
              // A partial deletion must refresh inventory without declaring every model gone.
              window.dispatchEvent(new Event("openwhispr-models-cleared"));
              await reconcileLocalModelSelections();
            }
            showAlertDialog({
              title: t("settingsPage.developer.removeModels.failedTitle"),
              description: t(
                result.code === "MEETING_MODEL_IN_USE"
                  ? "transcription.deleteModel.recordingInProgress"
                  : "settingsPage.developer.removeModels.failedDescription"
              ),
            });
          } else {
            // Every local model is gone, so no local selection can still resolve.
            clearMissingLocalModelSelections(() => false);
            discardPendingLocalSetup();
            window.dispatchEvent(new Event("openwhispr-models-cleared"));
            showAlertDialog({
              title: t("settingsPage.developer.removeModels.successTitle"),
              description: t("settingsPage.developer.removeModels.successDescription"),
            });
          }
        } catch {
          showAlertDialog({
            title: t("settingsPage.developer.removeModels.failedTitle"),
            description: t("settingsPage.developer.removeModels.failedDescriptionShort"),
          });
        } finally {
          setIsRemovingModels(false);
        }
      },
    });
  };

  const renderSectionContent = () => {
    switch (activeSection) {
      case "toneStyle":
        return (
          <ToneStyleSection
            onOpenCleanupSettings={() => navigation.getState().openSettings("intelligence")}
          />
        );

      case "general":
        return (
          <PreferencesSection
            theme={theme}
            setTheme={setTheme}
            uiLanguage={uiLanguage}
            setUiLanguage={setUiLanguage}
            autoStartEnabled={autoStartEnabled}
            autoStartNeedsApproval={autoStartNeedsApproval}
            autoStartLoading={autoStartLoading}
            onAutoStartChange={(checked) => void handleAutoStartChange(checked)}
            startMinimized={startMinimized}
            setStartMinimized={setStartMinimized}
            preferredLanguage={preferredLanguage}
            englishVariantPreference={englishVariantPreference}
            chineseScriptPreference={chineseScriptPreference}
            onUpdateTranscriptionSettings={updateTranscriptionSettings}
            autoPasteEnabled={autoPasteEnabled}
            setAutoPasteEnabled={setAutoPasteEnabled}
            keepTranscriptionInClipboard={keepTranscriptionInClipboard}
            setKeepTranscriptionInClipboard={setKeepTranscriptionInClipboard}
            autoLearnCorrections={autoLearnCorrections}
            setAutoLearnCorrections={setAutoLearnCorrections}
            floatingIconAutoHide={floatingIconAutoHide}
            setFloatingIconAutoHide={setFloatingIconAutoHide}
            panelStartPosition={panelStartPosition}
            setPanelStartPosition={setPanelStartPosition}
            microphoneSelectionMode={microphoneSelectionMode}
            selectedMicDeviceId={selectedMicDeviceId}
            selectedMicDeviceLabel={selectedMicDeviceLabel}
            micWarmHoldSeconds={micWarmHoldSeconds}
            setMicrophoneSelectionMode={setMicrophoneSelectionMode}
            setSelectedMicDevice={setSelectedMicDevice}
            setMicWarmHoldSeconds={setMicWarmHoldSeconds}
            audioCuesEnabled={audioCuesEnabled}
            setAudioCuesEnabled={setAudioCuesEnabled}
            pauseMediaOnDictation={pauseMediaOnDictation}
            setPauseMediaOnDictation={setPauseMediaOnDictation}
            notificationsEnabled={notificationsEnabled}
            setNotificationsEnabled={setNotificationsEnabled}
            notifyMeetingDetection={notifyMeetingDetection}
            setNotifyMeetingDetection={setNotifyMeetingDetection}
            meetingDetectionIgnoredApps={meetingDetectionIgnoredApps}
            setMeetingDetectionIgnoredApps={setMeetingDetectionIgnoredApps}
            notifyCalendarReminders={notifyCalendarReminders}
            setNotifyCalendarReminders={setNotifyCalendarReminders}
            platform={platform}
            accessibilityPermissionGranted={
              permissionsHook.accessibilityChecked
                ? permissionsHook.accessibilityPermissionGranted
                : undefined
            }
            pasteToolsInfo={permissionsHook.pasteToolsInfo}
            ydotoolStatus={ydotoolStatus}
            effectiveDataRetentionEnabled={effectiveDataRetentionEnabled}
            historyLockedByPolicy={historyLockedByPolicy}
            onOpenPermissions={() => {
              if (onNavigateToSection) onNavigateToSection("privacyData", "permissions");
              else navigation.getState().openSettings("privacyData", "permissions");
            }}
            onOpenPrivacyData={() => {
              if (onNavigateToSection) onNavigateToSection("privacyData", "dataRetention");
              else navigation.getState().openSettings("privacyData", "dataRetention");
            }}
            onOpenDictionary={
              openVocabulary
                ? () => {
                    openVocabulary("dictionary");
                    navigation.getState().setSettingsOpen(false);
                  }
                : undefined
            }
          />
        );

      case "hotkeys":
      case "speechToText":
      case "llms":
        return null;

      case "privacyData":
        return (
          <div className="space-y-6">
            {/* Audio Retention */}
            <div>
              <SectionHeader
                title={t("settingsPage.privacy.audioRetention")}
                description={t("settingsPage.privacy.audioRetentionDescription")}
              />

              <SettingsPanel>
                <SettingsPanelRow>
                  <SettingsRow
                    label={t("settingsPage.privacy.audioRetentionDuration")}
                    htmlFor={`${settingsId}-audio-retention`}
                  >
                    <select
                      id={`${settingsId}-audio-retention`}
                      value={enforcedAudioRetentionDays}
                      onChange={(e) => {
                        const days = parseInt(e.target.value, 10);
                        if (audioRetentionCap !== null && days > audioRetentionCap) return;
                        setAudioRetentionDays(days);
                      }}
                      className={SETTINGS_SELECT_CLASS}
                    >
                      <option value={0}>{t("settingsPage.privacy.audioRetentionDisabled")}</option>
                      {enforcedAudioRetentionDays > 0 &&
                        !RETENTION_DAY_OPTIONS.includes(enforcedAudioRetentionDays) && (
                          <option value={enforcedAudioRetentionDays}>
                            {t("settingsPage.privacy.retentionDays", {
                              count: enforcedAudioRetentionDays,
                            })}
                          </option>
                        )}
                      {RETENTION_DAY_OPTIONS.map((days) => (
                        <option
                          key={days}
                          value={days}
                          disabled={audioRetentionCap !== null && days > audioRetentionCap}
                        >
                          {t("settingsPage.privacy.retentionDays", { count: days })}
                        </option>
                      ))}
                    </select>
                  </SettingsRow>
                </SettingsPanelRow>
                <SettingsPanelRow>
                  <SettingsRow
                    label={t("settingsPage.privacy.audioStorageUsage")}
                    description={
                      audioStorageUsage.fileCount > 0
                        ? t("settingsPage.privacy.audioStorageHistoryFiles", {
                            count: audioStorageUsage.fileCount,
                            size: formatBytes(audioStorageUsage.totalBytes),
                          })
                        : t("settingsPage.privacy.audioStorageHistoryEmpty")
                    }
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      disabled={audioStorageUsage.fileCount === 0}
                      onClick={handleClearAllAudio}
                    >
                      {t("settingsPage.privacy.clearHistoryAudio")}
                    </Button>
                  </SettingsRow>
                </SettingsPanelRow>
              </SettingsPanel>
            </div>

            {/* Data Retention */}
            <div ref={dataRetentionSectionRef} className="border-t border-default/70 pt-6">
              <SettingsPanel>
                <SettingsPanelRow>
                  <SettingsRow
                    label={t("settingsPage.privacy.dataRetention")}
                    description={
                      historyLockedByPolicy
                        ? t("common.managedByOrg")
                        : t("settingsPage.privacy.dataRetentionDescription")
                    }
                  >
                    <Toggle
                      ariaLabel={t("settingsPage.privacy.dataRetention")}
                      checked={effectiveDataRetentionEnabled}
                      disabled={historyLockedByPolicy}
                      onChange={setDataRetentionEnabled}
                    />
                  </SettingsRow>
                </SettingsPanelRow>
                <SettingsPanelRow>
                  <SettingsRow
                    label={t("settingsPage.privacy.transcriptRetention")}
                    htmlFor={`${settingsId}-transcript-retention`}
                    description={t("settingsPage.privacy.transcriptRetentionDescription")}
                  >
                    <select
                      id={`${settingsId}-transcript-retention`}
                      value={transcriptRetentionDays}
                      disabled={!effectiveDataRetentionEnabled}
                      onChange={(e) => {
                        setTranscriptRetentionDays(parseInt(e.target.value, 10));
                      }}
                      className={SETTINGS_SELECT_CLASS}
                    >
                      <option value={0}>
                        {t("settingsPage.privacy.transcriptRetentionForever")}
                      </option>
                      {RETENTION_DAY_OPTIONS.map((days) => (
                        <option key={days} value={days}>
                          {t("settingsPage.privacy.retentionDays", { count: days })}
                        </option>
                      ))}
                    </select>
                  </SettingsRow>
                </SettingsPanelRow>
                <SettingsPanelRow>
                  <SettingsRow
                    label={t("settingsPage.privacy.saveDiscarded")}
                    description={t("settingsPage.privacy.saveDiscardedDescription")}
                  >
                    <Toggle
                      ariaLabel={t("settingsPage.privacy.saveDiscarded")}
                      checked={saveDiscardedTranscriptions}
                      disabled={!effectiveDataRetentionEnabled || enforcedAudioRetentionDays === 0}
                      onChange={setSaveDiscardedTranscriptions}
                    />
                  </SettingsRow>
                </SettingsPanelRow>
              </SettingsPanel>
            </div>

            {/* Permissions */}
            <div ref={permissionsSectionRef} className="border-t border-default/70 pt-6">
              <SectionHeader
                title={t("settingsPage.permissions.title")}
                description={t("settingsPage.permissions.description")}
              />

              <div className="space-y-3">
                <PermissionCard
                  icon={Mic}
                  title={t("settingsPage.permissions.microphoneTitle")}
                  description={t("settingsPage.permissions.microphoneDescription")}
                  granted={permissionsHook.micPermissionGranted}
                  onRequest={permissionsHook.requestMicPermission}
                  buttonText={t("settingsPage.permissions.grantAccess")}
                />

                {(platform === "darwin" || canManageSystemAudioInApp(systemAudio)) && (
                  <>
                    {platform === "darwin" && (
                      <PermissionCard
                        icon={Shield}
                        title={
                          appControl
                            ? t("settingsPage.permissions.appControlTitle")
                            : t("settingsPage.permissions.accessibilityTitle")
                        }
                        description={t("settingsPage.permissions.accessibilityDescription")}
                        granted={permissionsHook.accessibilityPermissionGranted}
                        onRequest={permissionsHook.requestAccessibilityPermission}
                        buttonText={t("settingsPage.permissions.grantAccess")}
                        hint={
                          appControl
                            ? t("settingsPage.permissions.appControlHint", {
                                grantAccess: t("settingsPage.permissions.grantAccess"),
                              })
                            : undefined
                        }
                      />
                    )}
                    {canManageSystemAudioInApp(systemAudio) && (
                      <PermissionCard
                        icon={Monitor}
                        title={t("settingsPage.permissions.systemAudioTitle")}
                        description={t("settingsPage.permissions.systemAudioDescription")}
                        granted={systemAudio.granted}
                        onRequest={systemAudio.request}
                        buttonText={t("settingsPage.permissions.grantAccess")}
                        badge={t("settingsPage.permissions.optional")}
                      />
                    )}
                  </>
                )}
              </div>

              {!permissionsHook.micPermissionGranted && permissionsHook.micPermissionError && (
                <MicPermissionWarning
                  error={permissionsHook.micPermissionError}
                  onOpenSoundSettings={permissionsHook.openSoundInputSettings}
                  onOpenPrivacySettings={permissionsHook.openMicPrivacySettings}
                />
              )}

              <LinuxPasteSetup
                platform={platform}
                ydotoolStatus={ydotoolStatus}
                ydotoolError={ydotoolError}
                onRefreshYdotool={() => {
                  void refreshYdotoolStatus();
                  void checkPasteToolsAvailability?.();
                }}
                pasteToolsInfo={permissionsHook.pasteToolsInfo}
                isCheckingPasteTools={permissionsHook.isCheckingPasteTools}
                onCheckPasteTools={permissionsHook.checkPasteToolsAvailability}
              />

              {platform === "darwin" && (
                <div className="mt-5">
                  <p className="text-xs font-medium text-primary mb-3">
                    {t("settingsPage.permissions.troubleshootingTitle")}
                  </p>
                  <SettingsPanel>
                    <SettingsPanelRow>
                      <SettingsRow
                        label={
                          appControl
                            ? t("settingsPage.permissions.appControlTitle")
                            : t("settingsPage.permissions.resetAccessibility.label")
                        }
                        description={
                          appControl
                            ? t("settingsPage.permissions.appControlReview")
                            : t("settingsPage.permissions.resetAccessibility.rowDescription")
                        }
                      >
                        <Button
                          onClick={
                            appControl
                              ? permissionsHook.openAccessibilitySettings
                              : resetAccessibilityPermissions
                          }
                          variant="ghost"
                          size="sm"
                          className="text-primary/70 hover:text-primary"
                        >
                          {appControl
                            ? t("onboarding.permissions.openSystemSettings")
                            : t("settingsPage.permissions.troubleshoot")}
                        </Button>
                      </SettingsRow>
                    </SettingsPanelRow>
                  </SettingsPanel>
                </div>
              )}
            </div>
          </div>
        );

      case "system":
        return (
          <div className="space-y-6">
            {/* Import from another app */}
            <div>
              <ImportHubSection showAlertDialog={showAlertDialog} />
            </div>

            {/* Data Management & Local Storage */}
            <div className="border-t border-default/70 pt-6">
              <SectionHeader
                title={t("settingsPage.developer.dataManagementTitle")}
                description={t("settingsPage.developer.dataManagementDescription")}
              />

              <div className="space-y-4">
                {/* Save Notes as Files */}
                <SettingsPanel>
                  <SettingsPanelRow>
                    <SettingsRow
                      label={t("settings.noteFiles.title")}
                      description={t("settings.noteFiles.description")}
                    >
                      <Toggle
                        ariaLabel={t("settings.noteFiles.title")}
                        checked={noteFilesEnabled}
                        onChange={(checked) => void handleNoteFilesToggle(checked)}
                      />
                    </SettingsRow>
                  </SettingsPanelRow>
                  {noteFilesEnabled && (
                    <>
                      <SettingsPanelRow>
                        <SettingsRow
                          label={t("settings.noteFiles.path")}
                          description={
                            <span dir="ltr" className="block break-all">
                              {noteFilesPath || noteFilesDefaultPath || "..."}
                            </span>
                          }
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            onClick={() => void handleNoteFilesChangePath()}
                          >
                            {t("settings.noteFiles.changePath")}
                          </Button>
                        </SettingsRow>
                      </SettingsPanelRow>
                      <SettingsPanelRow>
                        <SettingsRow
                          label={t("settings.noteFiles.rebuild")}
                          description={t("settings.noteFiles.rebuildDescription")}
                        >
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs"
                            disabled={noteFilesRebuilding}
                            onClick={() => void handleNoteFilesRebuild()}
                          >
                            {noteFilesRebuilding ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              t("settings.noteFiles.rebuild")
                            )}
                          </Button>
                        </SettingsRow>
                      </SettingsPanelRow>
                    </>
                  )}
                </SettingsPanel>

                <SettingsPanel>
                  <SettingsPanelRow>
                    <SettingsRow
                      label={t("settingsPage.developer.modelCache")}
                      description={
                        <span dir="ltr" className="block break-all">
                          {cachePathHint}
                        </span>
                      }
                    >
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => window.electronAPI?.openWhisperModelsFolder?.()}
                        >
                          <FolderOpen className="me-1.5 h-3.5 w-3.5" />
                          {t("settingsPage.developer.open")}
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={handleRemoveModels}
                          disabled={isRemovingModels}
                        >
                          {isRemovingModels
                            ? t("settingsPage.developer.removing")
                            : t("settingsPage.developer.clearCache")}
                        </Button>
                      </div>
                    </SettingsRow>
                  </SettingsPanelRow>
                  {retiredLocalModels.length > 0 && (
                    <SettingsPanelRow>
                      <SettingsRow
                        label={t("settingsPage.developer.retiredModels.label")}
                        description={t("settingsPage.developer.retiredModels.description", {
                          models: retiredLocalModels.map(({ name }) => name).join(", "),
                        })}
                      >
                        <Button variant="destructive" size="sm" onClick={handleRemoveRetiredModels}>
                          {t("settingsPage.developer.retiredModels.remove")}
                        </Button>
                      </SettingsRow>
                    </SettingsPanelRow>
                  )}
                </SettingsPanel>
              </div>
            </div>

            {/* Developer Tools */}
            <div className="border-t border-default/70 pt-6">
              <DeveloperSection />
            </div>

            {/* Danger Zone: Reset App Data */}
            <div className="border-t border-default/70 pt-6">
              <SettingsPanel>
                <SettingsPanelRow>
                  <SettingsRow
                    label={t("settingsPage.developer.resetAppData")}
                    description={t("settingsPage.developer.resetAppDataDescription")}
                  >
                    <Button
                      onClick={() => {
                        showConfirmDialog({
                          title: t("settingsPage.developer.resetAll.title"),
                          description: t("settingsPage.developer.resetAll.description"),
                          onConfirm: async () => {
                            resetChatForAccountChange();
                            try {
                              const cleanup = await window.electronAPI?.cleanupApp();
                              if (cleanup && !cleanup.success) {
                                showAlertDialog({
                                  title: t("settingsPage.developer.resetAll.failedTitle"),
                                  description: t(
                                    "settingsPage.developer.resetAll.failedDescription"
                                  ),
                                });
                              } else {
                                showAlertDialog({
                                  title: t("settingsPage.developer.resetAll.successTitle"),
                                  description: t(
                                    "settingsPage.developer.resetAll.successDescription"
                                  ),
                                });
                              }
                              // cleanup-app closes the database before removing files; relaunch reopens it.
                              setTimeout(() => window.electronAPI?.relaunchApp(), 1000);
                            } catch {
                              showAlertDialog({
                                title: t("settingsPage.developer.resetAll.failedTitle"),
                                description: t("settingsPage.developer.resetAll.failedDescription"),
                              });
                            }
                          },
                          variant: "destructive",
                          confirmText: t("settingsPage.developer.resetAll.confirmText"),
                        });
                      }}
                      variant="outline"
                      size="sm"
                      className="text-red border-red-solid/30 hover:bg-red-solid/10 dark:hover:bg-red-solid/10 hover:border-red-solid"
                    >
                      {t("common.reset")}
                    </Button>
                  </SettingsRow>
                </SettingsPanelRow>
              </SettingsPanel>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <>
      <ConfirmDialog
        open={confirmDialog.open}
        onOpenChange={(open) => !open && hideConfirmDialog()}
        title={confirmDialog.title}
        description={confirmDialog.description}
        onConfirm={confirmDialog.onConfirm}
        variant={confirmDialog.variant}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
      >
        {confirmDialog.content}
      </ConfirmDialog>

      <AlertDialog
        open={alertDialog.open}
        onOpenChange={(open) => !open && hideAlertDialog()}
        title={alertDialog.title}
        description={alertDialog.description}
        onOk={() => {}}
      />

      {/* Mounted on first visit and kept alive so model-download progress and IPC listeners survive section switches. */}
      <KeepAlive active={activeSection === "speechToText"}>
        <SpeechToTextTabs
          navigation={navigation}
          dictation={<DictationPanel />}
          noteRecording={speechPanels.noteRecording}
          upload={speechPanels.upload}
        />
      </KeepAlive>
      <HotkeysSection
        active={activeSection === "hotkeys"}
        linuxPttAvailable={linuxPttAvailable}
        showAlertDialog={showAlertDialog}
        onOpenTransforms={() => {
          const { openVocabulary, setSettingsOpen } = navigation.getState();
          openVocabulary?.("transforms");
          setSettingsOpen(false);
        }}
      />
      <LlmsKeepAlive navigation={navigation} />
      <SystemUpdates
        active={activeSection === "system"}
        showAlertDialog={showAlertDialog}
        showConfirmDialog={showConfirmDialog}
      />
      {renderSectionContent()}
    </>
  );
}
