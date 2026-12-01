import type { ReactNode } from "react";

export const workspaceTableLink =
  "text-ink! underline! decoration-lime! underline-offset-4 hover:text-lime! focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime";

export const workspaceRegisterLayout =
  "mx-auto grid w-full max-w-[1500px] min-w-0 content-start gap-4 px-4 py-4 lg:px-8 lg:py-6";

export function WorkspaceTableCount({ children }: { children: ReactNode }) {
  return <p className="text-sm font-medium text-muted">{children}</p>;
}

export function WorkspaceTableFrame({
  label,
  children,
  className = "",
  inert = false,
}: {
  label: string;
  children: ReactNode;
  className?: string;
  inert?: boolean;
}) {
  return (
    <div
      className={`min-w-0 overflow-x-auto rounded-xl border border-line bg-panel [&>table>thead>tr>th]:p-2 [&>table>tbody>tr>th]:p-2 [&>table>tbody>tr>td]:p-2 sm:[&>table>thead>tr>th]:px-3 sm:[&>table>tbody>tr>th]:px-3 sm:[&>table>tbody>tr>td]:px-3 ${className}`}
      role="region"
      aria-label={label}
      inert={inert}
      tabIndex={inert ? undefined : 0}
    >
      {children}
    </div>
  );
}

export function CompletionBar({
  completed,
  total,
  label,
  showCount = false,
}: {
  completed: number;
  total: number;
  label: string;
  showCount?: boolean;
}) {
  if (!total)
    return (
      <>
        <span className="text-muted" aria-hidden="true">
          —
        </span>
        <span className="sr-only">{label}</span>
      </>
    );
  const percentage = Math.round((100 * completed) / total);
  return (
    <div className="ml-auto grid max-w-32 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 whitespace-nowrap text-xs tabular-nums">
      <progress
        className="h-2 w-full min-w-0 appearance-none overflow-hidden rounded-full border-0 bg-[var(--theme-surface)] text-lime [&::-webkit-progress-bar]:bg-[var(--theme-surface)] [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-lime [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-lime"
        aria-label={label}
        max={total}
        value={completed}
      />
      <span className="font-semibold" aria-hidden="true">
        {percentage}%
      </span>
      {showCount && (
        <span className="col-span-2 text-right text-muted" aria-hidden="true">
          {completed}/{total}
        </span>
      )}
    </div>
  );
}
