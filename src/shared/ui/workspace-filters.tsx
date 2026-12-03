import type { ComponentProps, ReactNode } from "react";
import { Button } from "./button";
import { Input } from "./controls";
import { Icon } from "./icon";

// Keep workspace filter density independent of a page's content type scale.
export const workspaceFilterTypography =
  "text-[14px] [--text-xs:0.75rem] [--text-sm:0.875rem] [--text-base:1rem]";

export const workspaceFilterRow = "flex min-w-0 flex-wrap items-end gap-2";
export const workspaceFilterAction =
  "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-line px-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-lime pointer-coarse:h-11";

export function WorkspaceFilterField({
  label,
  width,
  children,
}: {
  label: ReactNode;
  width?: "search" | "standard" | undefined;
  children: ReactNode;
}) {
  return (
    <label
      className={
        "grid min-w-0 gap-1 text-xs text-muted " +
        (width === "search" ? "flex-[1_1_12rem]" : width === "standard" ? "w-36 max-w-full" : "")
      }
    >
      {label}
      {children}
    </label>
  );
}

export function WorkspaceFilterSearch({
  label,
  ...props
}: Omit<ComponentProps<typeof Input>, "type"> & { label: string }) {
  return (
    <WorkspaceFilterField
      width="search"
      label={
        <span className="inline-flex items-center gap-1.5">
          <Icon name="search" size={13} />
          {label}
        </span>
      }
    >
      <Input {...props} type="search" />
    </WorkspaceFilterField>
  );
}

export function WorkspaceFilterSubmit({ children }: { children: ReactNode }) {
  return (
    <Button
      type="submit"
      variant="secondary"
      className={`${workspaceFilterAction} h-8! rounded-md! px-2! text-sm! font-medium! bg-bg! hover:bg-panel!`}
    >
      {children}
    </Button>
  );
}
