/** design/passiflow/mark.svg: two sound bars rising into the stem of a P. */
export const BRAND_MARK_VIEW_BOX = "0 0 16 16";
export const BRAND_MARK_PATH = "M1 7v2m3-4v6m3 3V2h3.5a4.5 4.5 0 0 1 0 9H7";

interface BrandMarkIconProps {
  size?: number;
  className?: string;
}

/**
 * PassiFlow's mark. Draws in `currentColor` so it follows the foreground
 * treatment of the surface that contains it, and is hidden from assistive
 * technology: the name or label beside it says what it is.
 */
export function BrandMarkIcon({ size = 24, className }: BrandMarkIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox={BRAND_MARK_VIEW_BOX}
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d={BRAND_MARK_PATH}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
