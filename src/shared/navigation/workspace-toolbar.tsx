import type { ReactNode } from "react";
import Link from "next/link";
import Form from "next/form";
import { Button } from "../ui/button";
import { Icon } from "../ui/icon";

export const workspaceFilterLabel = "grid min-w-0 gap-1 text-xs text-muted";

type Props = {
  label: string;
  action: string;
  applyLabel: string;
  appearance?: "panel";
  clear?: { href: string; label: string } | undefined;
  views: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
};

export function WorkspaceToolbar({
  label,
  action,
  applyLabel,
  appearance,
  clear,
  views,
  actions,
  children,
}: Props) {
  const panel = appearance === "panel";
  return (
    <div role="group" aria-label={label} className="relative grid min-w-0 gap-2">
      <WorkspaceToolbarHeader views={views} actions={actions} />
      <Form
        action={action}
        className={
          panel
            ? "flex min-w-0 flex-wrap items-end gap-x-2.5 gap-y-3 rounded-xl border border-line bg-panel px-3 py-3 sm:px-4 [&_[data-active=true]]:text-ink"
            : "flex min-w-0 flex-wrap items-end gap-2"
        }
      >
        {children}
        <Button
          type="submit"
          variant={panel ? "primary" : "secondary"}
          className={panel ? "shrink-0 rounded-lg px-3 font-medium" : "shrink-0"}
        >
          {applyLabel}
        </Button>
        {clear && (
          <Link
            className={
              "inline-flex min-h-8 items-center gap-1.5 rounded-lg text-xs text-muted hover:text-ink pointer-coarse:min-h-11 pointer-coarse:min-w-11 " +
              (panel ? "border border-line bg-bg px-2.5 hover:border-current" : "px-1")
            }
            href={clear.href}
          >
            <Icon name="rotateLeft" size={14} />
            {clear.label}
          </Link>
        )}
      </Form>
    </div>
  );
}

export function WorkspaceToolbarHeader({ views, actions }: Pick<Props, "views" | "actions">) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line">
      {views}
      {actions && <div className="flex flex-wrap items-center gap-1">{actions}</div>}
    </div>
  );
}
