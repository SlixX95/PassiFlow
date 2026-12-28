import React from "react";
import { Settings } from "./icons";
import { useTranslation } from "react-i18next";
import { BrandWordmark } from "./BrandIdentity";
import { cn } from "./lib/utils";
import { getCachedPlatform } from "../utils/platform";
import { useControlPanelNavItems, type ControlPanelView } from "./controlPanelNav";

export type { ControlPanelView };

const platform = getCachedPlatform();

const rowIconClass =
  "shrink-0 text-primary/70 group-hover:text-primary/90 dark:text-primary/65 dark:group-hover:text-primary/85 transition-colors duration-150";
const rowLabelClass =
  "min-w-0 truncate text-[13px] text-primary/90 group-hover:text-primary dark:text-primary/85 transition-colors duration-150";
const rowButtonClass =
  "group flex items-center gap-2.5 w-full h-8 px-2.5 rounded-md text-start outline-none hover:bg-text-primary/4 focus-visible:ring-1 focus-visible:ring-brand-solid/30 transition-colors duration-150";

interface ControlPanelSidebarProps {
  activeView: ControlPanelView;
  chatNeedsAttention?: boolean;
  onViewChange: (view: ControlPanelView) => void;
  onOpenSettings: () => void;
  updateAction?: React.ReactNode;
  /**
   * The collapsed sidebar slid in on hover. The top bar's toggle then stays above this
   * strip, where the wordmark sits, so the wordmark steps aside.
   */
  peeking?: boolean;
}

export default function ControlPanelSidebar({
  activeView,
  chatNeedsAttention = false,
  onViewChange,
  onOpenSettings,
  updateAction,
  peeking = false,
}: ControlPanelSidebarProps) {
  const { t } = useTranslation();
  const navItems = useControlPanelNavItems();

  return (
    <div className="w-48 h-full shrink-0 flex flex-col bg-surface-secondary">
      <div
        className={cn(
          "flex h-10 w-full shrink-0 items-center px-4.5 pt-3",
          // Past the macOS traffic lights, which stay at the left in every direction.
          platform === "darwin" && "ltr:ps-[76px]"
        )}
        style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
      >
        {/* Fades back in late, once the toggle has glided off this strip. */}
        <span
          aria-hidden={peeking || undefined}
          className={cn(
            "inline-flex transition-opacity",
            peeking ? "opacity-0 duration-0" : "delay-150 duration-200"
          )}
        >
          <BrandWordmark />
        </span>
      </div>

      <div className="scrollbar-hidden flex min-h-0 flex-1 flex-col overflow-y-auto">
        <nav className="flex flex-col gap-0.5 px-2 pt-2 pb-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;

            return (
              <button
                key={item.id}
                onClick={() => onViewChange(item.id)}
                className={cn(
                  "group relative flex items-center gap-2.5 w-full h-8 px-2.5 rounded-md outline-none transition-colors duration-150 text-start",
                  "focus-visible:ring-1 focus-visible:ring-brand-solid/30",
                  isActive
                    ? "bg-brand-solid/8 dark:bg-brand-solid/10"
                    : "hover:bg-text-primary/4 active:bg-text-primary/6"
                )}
              >
                <Icon
                  size={16}
                  className={cn(
                    "shrink-0 transition-colors duration-150",
                    isActive
                      ? "text-brand-solid"
                      : "text-primary/70 group-hover:text-primary/90 dark:text-primary/65 dark:group-hover:text-primary/85"
                  )}
                />
                <span
                  className={cn(
                    "min-w-0 truncate text-[13px] transition-colors duration-150",
                    isActive
                      ? "text-primary font-medium"
                      : "text-primary/90 group-hover:text-primary dark:text-primary/85"
                  )}
                >
                  {item.label}
                </span>
                {item.id === "chat" && chatNeedsAttention && (
                  <span
                    role="status"
                    aria-label={t("agentWindow.waitingForAnswer")}
                    title={t("agentWindow.waitingForAnswer")}
                    className="ms-auto size-1.5 shrink-0 rounded-full bg-brand-solid"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="shrink-0 px-2 pb-2 space-y-0.5">
        {updateAction && (
          <div className="px-1 pb-1" style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}>
            {updateAction}
          </div>
        )}

        <button
          onClick={onOpenSettings}
          aria-label={t("sidebar.settings")}
          className={rowButtonClass}
        >
          <Settings size={16} className={rowIconClass} />
          <span className={rowLabelClass}>{t("sidebar.settings")}</span>
        </button>
      </div>
    </div>
  );
}
