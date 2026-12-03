"use client";

import { useDismissibleLayer } from "@/shared/lib/use-dismissible-layer";
import { IconButton } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export function JobHeuristicsActions({
  views,
  dateFilters,
  filtersActive,
  filterLabel,
  dataLabel,
  dataOpen,
  openData,
}: {
  views?: ReactNode;
  dateFilters?: ReactNode;
  filtersActive: boolean;
  filterLabel: string;
  dataLabel: string;
  dataOpen: boolean;
  openData: () => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterId = useId();
  const filterRoot = useRef<HTMLDivElement>(null);
  const closeFilters = () => setFiltersOpen(false);
  const restoreFilter = () => {
    requestAnimationFrame(() => filterRoot.current?.querySelector("button")?.focus());
  };

  useDismissibleLayer(filtersOpen, filterRoot, closeFilters, restoreFilter);

  useEffect(() => {
    if (filtersOpen)
      filterRoot.current?.querySelector<HTMLInputElement>("input[type=date]")?.focus();
  }, [filtersOpen]);

  return (
    <div className="relative flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-line">
      {views}
      <div className="ml-auto flex shrink-0 items-center gap-1.5 py-1">
        {dateFilters ? (
          <div ref={filterRoot}>
            <IconButton
              label={filterLabel}
              variant="ghost"
              data-active={filtersActive || filtersOpen}
              aria-expanded={filtersOpen}
              aria-controls={filtersOpen ? filterId : undefined}
              className="h-8 w-8 data-[active=true]:border-line data-[active=true]:bg-panel!"
              onClick={() => setFiltersOpen(!filtersOpen)}
            >
              <Icon name="filters" />
            </IconButton>
            {filtersOpen && (
              <div
                id={filterId}
                role="group"
                aria-label={filterLabel}
                className="absolute right-0 top-full z-30 mt-2 w-[min(24rem,calc(100vw-2rem))] rounded-xl border border-line bg-panel p-3 shadow-lg"
                onSubmit={() => {
                  closeFilters();
                  restoreFilter();
                }}
              >
                {dateFilters}
              </div>
            )}
          </div>
        ) : null}
        <IconButton
          label={dataLabel}
          variant="ghost"
          aria-haspopup="dialog"
          aria-expanded={dataOpen}
          className="h-8 w-8"
          onClick={openData}
        >
          <Icon name="table" />
        </IconButton>
      </div>
    </div>
  );
}
