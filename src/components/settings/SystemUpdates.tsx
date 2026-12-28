import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSettingsStore } from "../../stores/settingsStore";
import { useUpdater, type UpdateChannel } from "../../hooks/useUpdater";
import { useDialogs } from "../../hooks/useDialogs";
import { useToast } from "../ui/useToast";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { Download, RefreshCw } from "../icons";
import { SettingsPanel, SettingsPanelRow, SettingsRow, SectionHeader } from "../ui/SettingsSection";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { Toggle } from "../ui/toggle";
import { DownloadUpdateLabel, UpdateReleaseNotes } from "../UpdateReleaseNotes";
import { KeepAlive } from "./KeepAlive";
import { updatePolicyMessageKey } from "../../utils/updatePolicyMessage";
import { getCachedPlatform } from "../../utils/platform";

const SystemUpdates = React.memo(function SystemUpdates({
  showAlertDialog,
  showConfirmDialog,
}: {
  showAlertDialog: ReturnType<typeof useDialogs>["showAlertDialog"];
  showConfirmDialog: ReturnType<typeof useDialogs>["showConfirmDialog"];
}) {
  const { t } = useTranslation();
  const { toast } = useToast();
  const autoUpdatesEnabled = useSettingsStore((s) => s.autoUpdatesEnabled);
  const setAutoUpdatesEnabled = useSettingsStore((s) => s.setAutoUpdatesEnabled);
  const [currentVersion, setCurrentVersion] = useState("");
  const {
    status: updateStatus,
    info: updateInfo,
    downloadProgress: updateDownloadProgress,
    isChecking: checkingForUpdates,
    isDownloading: downloadingUpdate,
    isInstalling: installInitiated,
    installStalled,
    consumeInstallStall,
    checkForUpdates,
    setUpdateChannel,
    downloadUpdate,
    installUpdate: installUpdateAction,
    getAppVersion,
  } = useUpdater();
  // Covers the check that follows a switch too.
  const [changingChannel, setChangingChannel] = useState(false);
  const channelTriggerRef = useRef<HTMLButtonElement>(null);
  const restoreChannelFocus = useRef(false);
  const updateChannel = updateStatus.channel ?? "stable";
  const organizationManagesUpdates = updateStatus.updateMode === "it_managed";
  const updatePolicyUnavailable =
    updateStatus.policyReady === false && updateStatus.policyUnavailable === true;
  const updatePolicyPending = updateStatus.policyReady === false && !updatePolicyUnavailable;
  const updateToggleLocked =
    updatePolicyPending || updateStatus.updateMode === "always_on" || organizationManagesUpdates;
  const isUpdateAvailable =
    !updateStatus.isDevelopment && (updateStatus.updateAvailable || updateStatus.updateDownloaded);
  const showUpdateDetails =
    !organizationManagesUpdates && (isUpdateAvailable || updateStatus.updateDownloaded);
  const channelLocked =
    changingChannel ||
    checkingForUpdates ||
    downloadingUpdate ||
    installInitiated ||
    updatePolicyPending ||
    updateStatus.isDevelopment;

  useEffect(() => {
    let mounted = true;
    const timer = setTimeout(async () => {
      if (!mounted) return;
      const version = await getAppVersion();
      if (version && mounted) setCurrentVersion(version);
    }, 100);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [getAppVersion]);

  // A stall raised while this section wasn't mounted (an install started
  // elsewhere, or here before Settings closed) is dropped; only one seen while
  // mounted alerts.
  useEffect(() => {
    consumeInstallStall();
  }, [consumeInstallStall]);

  useEffect(() => {
    if (!installStalled || !consumeInstallStall()) return;
    showAlertDialog({
      title: t("settingsPage.general.updates.dialogs.almostThere.title"),
      description: t("settingsPage.general.updates.dialogs.almostThere.description"),
    });
  }, [installStalled, consumeInstallStall, showAlertDialog, t]);

  const runCheck = async () => {
    const showCheckFailed = () =>
      showAlertDialog({
        title: t("settingsPage.general.updates.dialogs.checkFailed.title"),
        description: t("settingsPage.general.updates.dialogs.checkFailed.description"),
      });
    try {
      const result = await checkForUpdates();
      const policyMessage = updatePolicyMessageKey(result);
      if (policyMessage) {
        toast({ title: t(policyMessage) });
      } else if (result?.code) {
        showCheckFailed();
      } else if (result && !result.updateAvailable) {
        toast({
          title: t("settingsPage.general.updates.dialogs.noUpdates.title"),
          description: t("settingsPage.general.updates.dialogs.noUpdates.description"),
        });
      }
    } catch {
      showCheckFailed();
    }
  };

  const changeChannel = async (channel: UpdateChannel) => {
    if (channelLocked || channel === updateChannel) return;
    setChangingChannel(true);
    restoreChannelFocus.current = true;
    try {
      if (await setUpdateChannel(channel).catch(() => false)) {
        await runCheck();
      } else {
        toast({
          title: t("updateFeed:channelFailedTitle"),
          description: t("updateFeed:channelFailedDescription"),
          variant: "destructive",
        });
      }
    } finally {
      setChangingChannel(false);
    }
  };

  // Disabled, the selector loses keyboard focus to the page or the dialog around it.
  useEffect(() => {
    if (channelLocked || !restoreChannelFocus.current) return;
    restoreChannelFocus.current = false;
    const trigger = channelTriggerRef.current;
    if (trigger && document.activeElement?.contains(trigger)) trigger.focus();
  }, [channelLocked]);

  return (
    <div>
      <SectionHeader title={t("settingsPage.general.updates.title")} />
      <SettingsPanel>
        <SettingsPanelRow>
          <SettingsRow
            label={t("settingsPage.general.updates.currentVersion")}
            description={
              organizationManagesUpdates
                ? t("settingsPage.general.updates.itManaged")
                : updateStatus.isDevelopment
                  ? t("settingsPage.general.updates.devMode")
                  : !updateStatus.isSupported
                    ? t("settingsPage.general.updates.managedByPackageManager")
                    : isUpdateAvailable
                      ? t("settingsPage.general.updates.newVersionAvailable")
                      : updatePolicyPending
                        ? t("settingsPage.general.updates.policyLoading")
                        : updatePolicyUnavailable
                          ? t("settingsPage.general.updates.policyUnavailable")
                          : t("settingsPage.general.updates.latestVersion")
            }
          >
            <div className="flex items-center gap-2.5">
              <span dir="ltr" className="text-xs tabular-nums text-secondary font-mono">
                {currentVersion || t("settingsPage.general.updates.versionPlaceholder")}
              </span>
              {organizationManagesUpdates ? (
                <Badge variant="outline">{t("settingsPage.general.updates.managedBadge")}</Badge>
              ) : updateStatus.isDevelopment ? (
                <Badge variant="warning">{t("settingsPage.general.updates.badges.dev")}</Badge>
              ) : isUpdateAvailable ? (
                <Badge variant="success">{t("settingsPage.general.updates.badges.update")}</Badge>
              ) : (
                <Badge variant="outline">{t("settingsPage.general.updates.badges.latest")}</Badge>
              )}
            </div>
          </SettingsRow>
        </SettingsPanelRow>

        {updateStatus.isSupported && (
          <SettingsPanelRow>
            <SettingsRow
              label={t("settingsPage.general.updates.automaticUpdates")}
              description={t(
                updatePolicyPending
                  ? "settingsPage.general.updates.policyLoading"
                  : updateToggleLocked
                    ? "settingsPage.general.updates.managedByOrganization"
                    : "settingsPage.general.updates.automaticUpdatesDescription"
              )}
            >
              <Toggle
                ariaLabel={t("settingsPage.general.updates.automaticUpdates")}
                checked={updateStatus.effectiveAutoUpdatesEnabled ?? autoUpdatesEnabled}
                onChange={setAutoUpdatesEnabled}
                disabled={updateToggleLocked}
              />
            </SettingsRow>
          </SettingsPanelRow>
        )}

        {getCachedPlatform() === "win32" &&
          updateStatus.isSupported &&
          !organizationManagesUpdates && (
            <SettingsPanelRow>
              <SettingsRow
                label={t("updateFeed:channel")}
                description={t(
                  updateChannel === "beta"
                    ? "updateFeed:betaDescription"
                    : "updateFeed:stableDescription"
                )}
              >
                <Select
                  value={updateChannel}
                  onValueChange={(value) =>
                    void changeChannel(value === "beta" ? "beta" : "stable")
                  }
                  disabled={channelLocked}
                >
                  <SelectTrigger
                    ref={channelTriggerRef}
                    className="w-40"
                    aria-label={t("updateFeed:channel")}
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="stable">{t("updateFeed:stable")}</SelectItem>
                    <SelectItem value="beta">{t("updateFeed:beta")}</SelectItem>
                  </SelectContent>
                </Select>
              </SettingsRow>
            </SettingsPanelRow>
          )}

        {showUpdateDetails && (
          <SettingsPanelRow>
            <div className="space-y-3">
              <UpdateReleaseNotes info={updateInfo} />
              {isUpdateAvailable && !updateStatus.updateDownloaded && (
                <div className="space-y-2">
                  <Button
                    onClick={async () => {
                      try {
                        await downloadUpdate();
                      } catch (error) {
                        const policyMessage = updatePolicyMessageKey(error);
                        if (policyMessage) {
                          toast({ title: t(policyMessage) });
                          return;
                        }
                        showAlertDialog({
                          title: t("settingsPage.general.updates.dialogs.downloadFailed.title"),
                          description: t(
                            "settingsPage.general.updates.dialogs.downloadFailed.description"
                          ),
                        });
                      }
                    }}
                    disabled={downloadingUpdate || changingChannel}
                    variant="success"
                    className="w-full"
                    size="sm"
                  >
                    <Download
                      size={13}
                      className={`me-1.5 ${downloadingUpdate ? "animate-pulse" : ""}`}
                    />
                    {downloadingUpdate ? (
                      t("settingsPage.general.updates.downloading", {
                        progress: Math.round(updateDownloadProgress),
                      })
                    ) : (
                      <DownloadUpdateLabel version={updateInfo?.version} />
                    )}
                  </Button>
                  {downloadingUpdate && (
                    <div className="h-1 w-full overflow-hidden rounded-full bg-surface-secondary/50">
                      <div
                        className="h-full bg-green-solid transition-[width] duration-200 rounded-full"
                        style={{ width: `${Math.min(100, Math.max(0, updateDownloadProgress))}%` }}
                      />
                    </div>
                  )}
                </div>
              )}

              {updateStatus.updateDownloaded && (
                <Button
                  onClick={() => {
                    showConfirmDialog({
                      title: t("settingsPage.general.updates.dialogs.installUpdate.title"),
                      description: t(
                        "settingsPage.general.updates.dialogs.installUpdate.description",
                        { version: updateInfo?.version || "" }
                      ),
                      confirmText: t(
                        "settingsPage.general.updates.dialogs.installUpdate.confirmText"
                      ),
                      onConfirm: async () => {
                        try {
                          await installUpdateAction();
                        } catch (error) {
                          const policyMessage = updatePolicyMessageKey(error);
                          if (policyMessage) {
                            toast({ title: t(policyMessage) });
                            return;
                          }
                          showAlertDialog({
                            title: t("settingsPage.general.updates.dialogs.installFailed.title"),
                            description: t(
                              "settingsPage.general.updates.dialogs.installFailed.description"
                            ),
                          });
                        }
                      },
                    });
                  }}
                  disabled={installInitiated || changingChannel}
                  className="w-full"
                  size="sm"
                >
                  <RefreshCw
                    size={14}
                    className={`me-2 ${installInitiated ? "animate-spin" : ""}`}
                  />
                  {installInitiated
                    ? t("settingsPage.general.updates.restarting")
                    : t("settingsPage.general.updates.installAndRestart")}
                </Button>
              )}
            </div>
          </SettingsPanelRow>
        )}
      </SettingsPanel>
      {organizationManagesUpdates && updateStatus.stagedUpdate && (
        <p role="status" className="mt-3 text-xs text-amber">
          {t("settingsPage.general.updates.stagedBeforePolicy")}
        </p>
      )}
      <div className="mt-5 flex justify-end">
        <Button
          onClick={() => void runCheck()}
          disabled={
            checkingForUpdates ||
            changingChannel ||
            updatePolicyPending ||
            (!organizationManagesUpdates &&
              (updateStatus.isDevelopment || !updateStatus.isSupported))
          }
          variant="outline"
          size="sm"
        >
          <RefreshCw size={13} className={`me-1.5 ${checkingForUpdates ? "animate-spin" : ""}`} />
          {checkingForUpdates
            ? t("settingsPage.general.updates.checking")
            : t("settingsPage.general.updates.checkForUpdates")}
        </Button>
      </div>
    </div>
  );
});

export default function SystemUpdatesKeepAlive({
  active,
  showAlertDialog,
  showConfirmDialog,
}: {
  active: boolean;
  showAlertDialog: ReturnType<typeof useDialogs>["showAlertDialog"];
  showConfirmDialog: ReturnType<typeof useDialogs>["showConfirmDialog"];
}) {
  return (
    <KeepAlive active={active}>
      <SystemUpdates showAlertDialog={showAlertDialog} showConfirmDialog={showConfirmDialog} />
    </KeepAlive>
  );
}
