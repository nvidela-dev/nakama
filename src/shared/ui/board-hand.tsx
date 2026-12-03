"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "@/shared/contracts/action-state";
import { useT } from "@/shared/i18n/provider";
import { IconButton } from "./button";
import { Feedback } from "./feedback";
import { Icon } from "./icon";

export function BoardHand({
  selected,
  selectedLabel = "On my board",
  addAction,
}: {
  selected: boolean;
  selectedLabel?: string;
  addAction: () => Promise<ActionState>;
}) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex min-w-0 flex-col items-center gap-1">
      <IconButton
        size="small"
        variant="secondary"
        label={t(selected ? selectedLabel : "Add to my board")}
        aria-disabled={selected || undefined}
        pending={pending}
        className={
          selected ? "cursor-default! border-line! bg-[var(--theme-selected)]! text-ink!" : ""
        }
        onClick={() => {
          if (selected || pending) return;
          setError(undefined);
          start(async () => {
            try {
              setError((await addAction()).error);
            } catch {
              setError("Unable to save. Please try again.");
            }
          });
        }}
      >
        <Icon
          name={selected ? "handClosed" : "handOpen"}
          size={19}
          strokeWidth={selected ? 2.1 : 1.65}
          className={
            selected
              ? "-rotate-22 fill-[color-mix(in_srgb,currentColor_22%,transparent)]"
              : "-rotate-22"
          }
        />
      </IconButton>
      {error && !selected && <Feedback state={{ error }} />}
    </div>
  );
}
