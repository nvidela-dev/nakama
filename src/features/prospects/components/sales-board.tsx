"use client";
import { useId, useState, useTransition, type ReactNode } from "react";
import { useT } from "@/shared/i18n/provider";
import { Select } from "@/shared/ui/controls";
import { Feedback } from "@/shared/ui/feedback";
import type { ActionState } from "@/shared/contracts/action-state";
import type { BusinessCard, BrowseResult } from "../filters";
import { statusLabel, type SalesStage } from "../model";
import { SalesSummary } from "./sales-summary";

export function SalesBoard({
  listing,
  availableStages,
  businessLink,
  onMove,
}: {
  listing: Pick<BrowseResult, "cards" | "counts">;
  availableStages: SalesStage[];
  businessLink: (card: BusinessCard, large: boolean) => ReactNode;
  onMove: (card: BusinessCard, status: SalesStage) => Promise<ActionState>;
}) {
  const t = useT();
  const stagePickerLabel = useId();
  const [dragged, setDragged] = useState<BusinessCard | null>(null),
    [hover, setHover] = useState<SalesStage | null>(null);
  const [feedback, setFeedback] = useState<ActionState>({}),
    [pending, start] = useTransition();
  const legacyLane = (listing.counts.in_progress ?? 0) > 0;
  const boardStages = legacyLane ? [...availableStages, "in_progress" as const] : availableStages;
  const [selectedLane, setSelectedLane] = useState<BusinessCard["status"]>();
  const lane = boardStages.find((stage) => stage === selectedLane) ?? boardStages[0];
  function move(card: BusinessCard, status: SalesStage) {
    if (
      pending ||
      card.status === status ||
      card.status === "assess_fit" ||
      status === "assess_fit"
    )
      return;
    start(async () => {
      try {
        const result = await onMove(card, status);
        setFeedback(result);
        if (result.success) setSelectedLane(status);
      } catch {
        setFeedback({ error: "Unable to save. Please try again." });
      }
    });
  }
  function tile(card: BusinessCard) {
    return (
      <li
        key={card.id}
        draggable={!pending && card.status !== "assess_fit"}
        onDragStart={(e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", card.id);
          setDragged(card);
        }}
        onDragEnd={() => {
          setDragged(null);
          setHover(null);
        }}
        className="rounded-lg border border-line bg-panel p-3 grid gap-1.5"
      >
        {businessLink(card, true)}
        <span className="text-xs text-muted">
          {[
            card.city,
            card.industry,
            t(card.called ? "Called" : "Not called"),
            card.open_todos ? t("{count} open to-dos", { count: card.open_todos }) : null,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <SalesSummary summary={card} t={t} compact />
        {card.status !== "assess_fit" && (
          <label className="grid gap-1 text-xs">
            {t("Move to stage")}
            <Select
              aria-label={t("Move {name} to stage", { name: card.name })}
              className="min-h-11 min-w-0 w-full rounded border border-line bg-panel p-2"
              disabled={pending}
              value={card.status}
              onChange={(event) => move(card, event.target.value as SalesStage)}
            >
              {boardStages
                .filter(
                  (stage) =>
                    stage === card.status || (stage !== "assess_fit" && stage !== "in_progress"),
                )
                .map((stage) => (
                  <option key={stage} value={stage}>
                    {t(statusLabel[stage])}
                  </option>
                ))}
            </Select>
          </label>
        )}
      </li>
    );
  }
  return (
    <>
      {" "}
      <Feedback state={feedback} />
      <div className="overflow-x-auto pb-3" tabIndex={0} role="region" aria-label={t("My board")}>
        <label className="mb-2 grid gap-1 text-xs min-[641px]:hidden">
          <span id={stagePickerLabel}>{t("Board stage")}</span>
          <Select
            aria-labelledby={stagePickerLabel}
            className="min-h-11 w-full rounded border border-line bg-panel p-2"
            value={lane}
            onChange={(event) => setSelectedLane(event.target.value as BusinessCard["status"])}
          >
            {boardStages.map((stage) => (
              <option value={stage} key={stage}>
                {t(statusLabel[stage])} ({listing.counts[stage] ?? 0})
              </option>
            ))}
          </Select>
        </label>
        <div className="grid gap-3 min-[641px]:grid-flow-col min-[641px]:auto-cols-[minmax(13.5rem,1fr)]">
          {boardStages.map((stage) => {
            const cards = listing.cards.filter((c) => c.status === stage),
              total = listing.counts[stage] ?? 0;
            return (
              <section
                aria-label={t(statusLabel[stage])}
                key={stage}
                onDragOver={(e) => {
                  if (dragged && stage !== "in_progress" && stage !== "assess_fit") {
                    e.preventDefault();
                    setHover(stage);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragged && stage !== "in_progress") move(dragged, stage);
                  setHover(null);
                  setDragged(null);
                }}
                className={`${lane === stage ? "" : "max-[640px]:hidden"} min-w-0 min-h-36 rounded-xl border p-2.5 bg-[var(--theme-surface)] ${hover === stage ? "border-lime" : "border-line"}`}
              >
                <h3 className="mb-3 flex justify-between gap-2 font-semibold">
                  <span>{t(statusLabel[stage])}</span>
                  <span className="text-muted tabular-nums">{total}</span>
                </h3>
                {stage === "assess_fit" && (
                  <p className="mb-2 text-xs text-muted">
                    {t("Open the business to assess fit before calling.")}
                  </p>
                )}
                {stage === "in_progress" && (
                  <p className="mb-2 text-xs text-muted">
                    {t("Move these businesses to a specific stage when you review them.")}
                  </p>
                )}
                <ul className="grid gap-2">{cards.map(tile)}</ul>
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}
