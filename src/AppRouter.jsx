import React, { Suspense, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import App from "./App.jsx";
import MeetingNotificationOverlay from "./components/MeetingNotificationOverlay.tsx";
import { PermissionGuideOverlay } from "./components/onboarding/PermissionGuideOverlay";
import BackgroundModelDownloadTray from "./components/onboarding/BackgroundModelDownloadTray.tsx";
import { SettingsHost } from "./components/SettingsHost.tsx";
import { useControlPanelWindowDrag } from "./hooks/useControlPanelWindowDrag";
import { useTheme } from "./hooks/useTheme";
import { usePolicyStore } from "./stores/policyStore";
import { useSettingsStore } from "./stores/settingsStore";
import { resolveMacAccessibilityReadiness } from "./utils/macAccessibilityReadiness.ts";
import {
  isAgentWindow,
  isAnnotateWindow,
  isControlPanelWindow,
  isGuideOverlayWindow,
} from "./utils/windowContext.ts";

const ControlPanel = React.lazy(() => import("./components/ControlPanel.tsx"));
const OnboardingFlow = React.lazy(() => import("./components/OnboardingFlow.tsx"));
const AgentWindow = React.lazy(() => import("./components/agent/AgentWindow.tsx"));
const AnnotateOverlay = React.lazy(() => import("./components/annotate/AnnotateOverlay.tsx"));
const DesktopGuideOverlay = React.lazy(() =>
  import("./components/agent/DesktopGuideOverlay.tsx").then((m) => ({
    default: m.DesktopGuideOverlay,
  }))
);

export default function AppRouter() {
  if (isGuideOverlayWindow()) {
    if (typeof document !== "undefined") {
      document.documentElement.style.background = "transparent";
      document.body.style.background = "transparent";
    }
    return (
      <Suspense fallback={null}>
        <DesktopGuideOverlay />
      </Suspense>
    );
  }
  return <AppRouterShell />;
}

function AppRouterShell() {
  useTheme();
  const { t } = useTranslation();
  const deviceReady = usePolicyStore((state) => state.deviceReady);
  const invalid = usePolicyStore((state) => state.code === "DEVICE_POLICY_INVALID");
  const blocked = usePolicyStore(
    (state) =>
      state.requireSignIn ||
      state.workspaceRequired ||
      (state.localOnly && state.status === "error")
  );
  useEffect(() => {
    void usePolicyStore.getState().bootstrap();
  }, []);
  useEffect(() => {
    if (deviceReady && isControlPanelWindow() && (invalid || blocked)) {
      void window.electronAPI?.setOnboardingWindowMode?.("restore");
    }
  }, [deviceReady, invalid, blocked]);
  if (!deviceReady) return <LoadingFallback />;
  // A local installation cannot satisfy an administrator's required cloud identity.
  if (invalid || blocked) {
    return (
      <LoadingFallback
        error
        message={t(invalid ? "common.devicePolicyInvalid" : "common.managedPolicyConflict")}
      />
    );
  }
  const params = window.location.search;
  if (params.includes("permission-guide=true")) return <PermissionGuideOverlay />;
  if (params.includes("meeting-notification=true")) return <MeetingNotificationOverlay />;
  if (isAgentWindow())
    return (
      <Suspense fallback={null}>
        <AgentWindow />
      </Suspense>
    );
  if (isAnnotateWindow())
    return (
      <Suspense fallback={null}>
        <AnnotateOverlay />
      </Suspense>
    );
  return <MainApp />;
}

function MainApp() {
  const isControlPanel = isControlPanelWindow();
  const [completed, setCompleted] = useState(
    () => localStorage.getItem("onboardingCompleted") === "true"
  );
  const [initialSection, setInitialSection] = useState(undefined);
  useControlPanelWindowDrag(isControlPanel);

  useEffect(() => {
    const { noteFilesEnabled, noteFilesPath } = useSettingsStore.getState();
    void window.electronAPI?.noteFilesSetEnabled?.(noteFilesEnabled, noteFilesPath || undefined, {
      startup: true,
    });
  }, []);

  useEffect(() => {
    if (isControlPanel && completed) {
      void window.electronAPI?.setOnboardingWindowMode?.("restore");
    } else if (!isControlPanel && !completed) {
      window.electronAPI?.hideWindow?.();
    }
    void window.electronAPI?.setOnboardingActive?.(!completed);
    let cancelled = false;
    void resolveMacAccessibilityReadiness({
      normalAppVisible: completed,
      isControlPanel,
      isSignedIn: false,
      authSkipped: true,
      readActiveAccountScope: window.electronAPI?.getActiveAccountScope,
    }).then((readiness) => {
      if (!cancelled && readiness) {
        window.electronAPI?.markMacAccessibilityFeaturesReady?.(readiness.expectedAccountScope);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [completed, isControlPanel]);

  const handleOnboardingComplete = (options) => {
    if (options?.openSettings) setInitialSection("transcription");
    localStorage.setItem("onboardingCompleted", "true");
    setCompleted(true);
  };

  if (!isControlPanel) return <App />;
  return (
    <Suspense fallback={<LoadingFallback />}>
      {completed ? (
        <SettingsHost initialSection={initialSection}>
          {(settingsNavigation) => <ControlPanel settingsNavigation={settingsNavigation} />}
        </SettingsHost>
      ) : (
        <OnboardingFlow onComplete={handleOnboardingComplete} />
      )}
      <BackgroundModelDownloadTray placement={completed ? undefined : "onboarding"} />
    </Suspense>
  );
}

function LoadingFallback({ message, error = false }) {
  const { t } = useTranslation();
  return (
    <div
      role={error ? "alert" : "status"}
      className="min-h-screen bg-surface-primary flex flex-col gap-4 items-center justify-center"
    >
      {!error && (
        <div className="w-7 h-7 rounded-full border-[2.5px] border-transparent border-t-brand-solid animate-[spinner-rotate_0.8s_cubic-bezier(0.4,0,0.2,1)_infinite] motion-reduce:animate-none motion-reduce:border-t-text-secondary motion-reduce:opacity-50" />
      )}
      <p className="text-[13px] font-medium text-secondary">{message || t("common.loading")}</p>
    </div>
  );
}
