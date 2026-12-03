"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Icon } from "./icon";
import { WorkspaceFilterSubmit, workspaceFilterAction } from "./workspace-filters";

export function WorkspaceMoreFilters({
  label,
  applyLabel,
  activeCount,
  activeDescription,
  children,
}: {
  label: string;
  applyLabel: string;
  activeCount: number;
  activeDescription: string;
  children: ReactNode;
}) {
  const panelId = useId();
  const filterToggle = useRef<HTMLElement>(null);
  const disclosure = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function dismissOutside(event: PointerEvent) {
      const filters = disclosure.current;
      if (filters?.open && event.target instanceof Node && !filters.contains(event.target))
        filters.open = false;
    }
    window.addEventListener("pointerdown", dismissOutside);
    return () => window.removeEventListener("pointerdown", dismissOutside);
  }, []);
  return (
    <details
      ref={disclosure}
      className="group shrink-0"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !event.currentTarget.open) return;
        event.preventDefault();
        event.currentTarget.open = false;
        filterToggle.current?.focus();
      }}
    >
      <summary
        ref={filterToggle}
        aria-controls={panelId}
        aria-description={activeCount ? activeDescription : undefined}
        className={`${workspaceFilterAction} cursor-pointer list-none marker:content-none hover:bg-[var(--theme-surface)] group-open:bg-[var(--theme-surface)] [&::-webkit-details-marker]:hidden`}
      >
        <Icon name="filters" />
        {label}
        {activeCount > 0 && (
          <span className="rounded bg-[var(--theme-surface)] px-1.5 text-xs tabular-nums">
            {activeCount}
          </span>
        )}
      </summary>
      <div
        id={panelId}
        className="absolute inset-x-0 top-full z-20 mt-2 grid max-h-[min(60dvh,28rem)] gap-3 overflow-auto rounded-xl border border-line bg-panel p-3 shadow-xl"
      >
        {children}
        <div className="justify-self-start">
          <WorkspaceFilterSubmit>{applyLabel}</WorkspaceFilterSubmit>
        </div>
      </div>
    </details>
  );
}
