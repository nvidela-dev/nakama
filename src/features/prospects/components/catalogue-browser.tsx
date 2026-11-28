"use client";
import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { CatalogueToolbar } from "./catalogue-toolbar";
import { SalesBoard } from "./sales-board";
import { useT } from "@/shared/i18n/provider";
import type { BrowseResult } from "../filters";
import { catalogueHref, type BusinessCard } from "../filters";
import { statusLabel, type SalesStage } from "../model";
import { SalesSummary } from "./sales-summary";
import { BoardEntry } from "./prospect-forms";
import { updateProspect } from "../actions";

type Props = {
  actions?: ReactNode;
  listing: BrowseResult;
  query: string;
  page: number;
  owner: boolean;
  availableStages: SalesStage[];
};
export function CatalogueBrowser({ actions, listing, query, page, owner, availableStages }: Props) {
  const t = useT(),
    router = useRouter(),
    params = new URLSearchParams(query),
    board = params.get("view") === "board",
    focus = params.get("focus") === "1";
  const exit = useRef<HTMLAnchorElement>(null);
  const exitLink = catalogueHref(params, { focus: null, page });
  useEffect(() => {
    if (!focus) return;
    exit.current?.focus();
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("dialog[open]"))
        router.replace(exitLink, { scroll: false });
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [focus, exitLink, router]);
  const count = Object.values(listing.counts).reduce((a, b) => a + b, 0);
  const businessHref = (id: string) => catalogueHref(params, { business: id, page });
  function businessLink(card: BusinessCard, large = false) {
    return (
      <Link
        href={businessHref(card.id)}
        prefetch={false}
        className={
          large
            ? "grid min-h-11 min-w-11 items-center gap-2 font-semibold wrap-anywhere hover:underline"
            : "flex items-center gap-3 font-semibold wrap-anywhere hover:underline"
        }
      >
        {card.image && (
          <Image
            unoptimized
            draggable={false}
            src={`/prospects/${card.id}/images/${card.image}`}
            alt=""
            width={large ? 320 : 100}
            height={large ? 160 : 68}
            className={
              large
                ? "w-full h-28 bg-bg object-contain rounded"
                : "size-14 shrink-0 rounded border border-line object-cover sm:w-20"
            }
          />
        )}
        <span>{card.name}</span>
      </Link>
    );
  }
  const hasFilters = [...params.keys()].some((key) => !["view", "focus", "match"].includes(key));

  const nextPage = board
    ? Object.values(listing.counts).some((n) => n > page * 16)
    : page * 40 < count;
  return (
    <section
      aria-label={t("Browse businesses")}
      className={
        focus ? "fixed inset-0 z-[90] overflow-auto bg-bg p-4 md:p-8" : "min-w-0 grid gap-4"
      }
    >
      <CatalogueToolbar
        actions={actions}
        availableStages={availableStages}
        count={count}
        exit={exit}
        facets={listing.facets}
        page={page}
        query={query}
      />
      {board ? (
        <SalesBoard
          listing={listing}
          availableStages={availableStages}
          businessLink={businessLink}
          onMove={(card, status) =>
            updateProspect({ type: "stage", id: card.id, revision: card.revision, status })
          }
        />
      ) : (
        <div
          className="min-w-0 rounded-xl border border-line bg-panel overflow-x-auto"
          role="region"
          aria-label={t("Backlog")}
          tabIndex={0}
        >
          <table className="w-full text-sm text-left">
            <caption className="sr-only">{t("Business backlog")}</caption>
            <thead className="text-xs text-muted border-b border-line">
              <tr>
                <th className="p-3">{t("Business")}</th>
                <th className="p-3 hidden md:table-cell">{t("City")}</th>
                <th className="p-3 hidden lg:table-cell">{t("Industry")}</th>
                <th className="p-3 hidden sm:table-cell">{t("Assigned to")}</th>
                <th className="p-3">{t("Sales stage")}</th>
                <th className="p-3">{t("Sales activity")}</th>
                <th className="p-3">
                  <span className="sr-only sm:not-sr-only">{t("My board")}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {listing.cards.map((card) => (
                <tr key={card.id}>
                  <th scope="row" className="p-2 sm:p-3">
                    {businessLink(card)}
                    <span className="block text-xs font-normal text-muted md:hidden">
                      {card.city}
                    </span>
                  </th>
                  <td className="p-3 hidden md:table-cell">{card.city || "—"}</td>
                  <td className="p-3 hidden lg:table-cell">{card.industry || "—"}</td>
                  <td className="p-3 hidden sm:table-cell">
                    {card.assignee_name ?? t("Unassigned")}
                  </td>
                  <td className="p-2">{t(statusLabel[card.status])}</td>
                  <td className="p-2">
                    <SalesSummary summary={card} t={t} compact />
                  </td>
                  <td className="p-2">
                    {(card.mine || (owner && card.unassigned)) && !card.on_board && (
                      <BoardEntry id={card.id} revision={card.revision} onBoard={false} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(page > 1 || nextPage) && (
        <nav aria-label={t("Catalogue pages")} className="flex items-center gap-4">
          {page > 1 && (
            <Link href={catalogueHref(params, { page: page - 1 })}>{t("Previous")}</Link>
          )}
          <span>{t("Page {page}", { page })}</span>
          {nextPage && <Link href={catalogueHref(params, { page: page + 1 })}>{t("Next")}</Link>}
        </nav>
      )}
      {count === 0 && (
        <p className="p-3">
          {t(
            board && !hasFilters
              ? "Add a business from the backlog to start your board."
              : "No matching businesses.",
          )}
        </p>
      )}
    </section>
  );
}
