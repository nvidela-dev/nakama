import type { ReactNode } from "react";

export const workspaceTableLink =
  "text-ink! underline! decoration-lime! underline-offset-4 hover:text-lime! focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime";

export function WorkspaceTableFrame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      className="min-w-0 overflow-x-auto rounded-xl border border-line bg-panel"
      role="region"
      aria-label={label}
      tabIndex={0}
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
