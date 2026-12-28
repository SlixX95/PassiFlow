import type { ReactElement, ReactNode, Ref } from "react";

interface IntegrationsPaneProps {
  title: string;
  /** Shown beside the title, e.g. a beta pill. */
  titleBadge?: ReactNode;
  description: ReactNode;
  actions?: ReactNode;
  /** A trail above the title, for a screen opened from another one. */
  breadcrumb?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}

/** One Integrations section: a header with its actions, then the section's content. */
export function IntegrationsPane({
  title,
  titleBadge,
  description,
  actions,
  breadcrumb,
  headingRef,
  children,
}: IntegrationsPaneProps): ReactElement {
  return (
    <div className="space-y-4">
      <div>
        {breadcrumb}
        {/* The actions wrap under the title when both don't fit, as with long translations. */}
        <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
          <div className="flex-1 basis-60 min-w-0">
            {/* Focusable so a link that opens another section can move focus here. */}
            <div className="flex items-center gap-2">
              <h2 ref={headingRef} tabIndex={-1} className="text-base text-primary outline-none">
                {title}
              </h2>
              {titleBadge}
            </div>
            <p className="text-xs text-secondary/80 mt-1 leading-relaxed">{description}</p>
          </div>
          {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}
