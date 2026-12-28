import { cn } from "./lib/utils";
import { BrandMarkIcon } from "./dictation/BrandMarkIcon";

/**
 * design/passiflow/icon.svg, inlined. The dark field stays in both themes, so its
 * colors are artwork rather than theme tokens. Decorative: show the name beside it.
 */
export function BrandTile({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="16"
        fill="#0a0f0d"
        stroke="#245247"
        strokeWidth="2"
      />
      <g strokeLinecap="round" strokeWidth="6">
        <path d="M12 30v5m10-13v21" stroke="#e8fff6" />
        <path d="M32 50V14h9a13 13 0 0 1 0 26h-9" stroke="#2dd4a8" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/** The mark beside the two-tone name. One word in every language and direction. */
export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="PassiFlow"
      dir="ltr"
      className={cn("inline-flex select-none items-center gap-1.5", className)}
    >
      <BrandMarkIcon size={16} className="shrink-0 text-brand" />
      <span
        aria-hidden="true"
        className="brand-heading whitespace-nowrap text-[15px] leading-none text-primary"
      >
        Passi<span className="text-brand">Flow</span>
      </span>
    </span>
  );
}
