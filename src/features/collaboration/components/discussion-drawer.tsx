"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { useT } from "@/shared/i18n/provider";
import { ToolbarAction } from "@/shared/ui/button";
import { Dialog } from "@/shared/ui/dialog";
import { Icon } from "@/shared/ui/icon";

export function DiscussionDrawer({
  children,
  label,
  openRequest,
  focusComment,
}: {
  children: ReactNode;
  label: string;
  openRequest?: string | undefined;
  focusComment?: string | undefined;
}) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(Boolean(openRequest));
  const [lastRequest, setLastRequest] = useState(openRequest);
  if (lastRequest !== openRequest) {
    setLastRequest(openRequest);
    if (openRequest) setOpen(true);
  }
  useEffect(() => {
    if (!open || !focusComment) return;
    const panel = document.getElementById(id);
    const target = document.getElementById(`comment-${focusComment}`);
    if (target && panel?.contains(target)) target.scrollIntoView({ block: "nearest" });
  }, [open, focusComment, id]);
  return (
    <>
      <ToolbarAction
        label={t("Open comments")}
        className="size-8! text-muted! hover:text-ink! pointer-coarse:size-11!"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(true)}
      >
        <Icon name="discussion" />
      </ToolbarAction>
      <Dialog
        id={id}
        label={`${t("Comments")} · ${label}`}
        open={open}
        onClose={() => setOpen(false)}
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-[min(100%,27rem)] max-w-full overflow-x-hidden overflow-y-auto rounded-none border-l border-line bg-panel text-ink shadow-xl backdrop:bg-black/40"
      >
        <header className="sticky top-0 z-10 flex min-w-0 items-center justify-between gap-2 border-b border-line bg-panel py-2 pl-4 pr-2">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold">{t("Comments")}</h2>
            <p className="text-xs text-muted wrap-anywhere">{label}</p>
          </div>
          <ToolbarAction
            label={t("Close comments")}
            className="max-[700px]:size-11!"
            onClick={() => setOpen(false)}
          >
            <Icon name="close" />
          </ToolbarAction>
        </header>
        <div className="min-w-0 p-4">{children}</div>
      </Dialog>
    </>
  );
}
