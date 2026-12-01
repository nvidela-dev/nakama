"use client";

import { Button } from "@/shared/ui/button";

import type { ActionState } from "@/shared/contracts/action-state";
import { Feedback } from "@/shared/ui/feedback";
import { useT } from "@/shared/i18n/provider";

import { Input, Select } from "@/shared/ui/controls";
import { Dialog } from "@/shared/ui/dialog";
import { useState, useActionState } from "react";
import { managePerson } from "@/features/collaboration/invitation-actions";
const initial: ActionState = {};
export function AccessButton({
  projectId,
  id,
  operation,
}: {
  projectId: string;
  id: string;
  operation: "revoke" | "remove";
}) {
  const t = useT();
  const [state, action, pending] = useActionState(managePerson.bind(null, projectId), initial);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="operation" value={operation} />
      <Button
        type="submit"
        variant="ghost"
        className={"min-h-11 hover:[background:var(--theme-overlay,#ffffff0a)]"}
        disabled={pending}
      >
        {pending
          ? t("Updating…")
          : operation === "revoke"
            ? t("Revoke invitation")
            : t("Remove member")}
      </Button>
      <Feedback state={state} />
    </form>
  );
}

export function MemberRoleControls({
  projectId,
  id,
  name,
  role,
}: {
  projectId: string;
  id: string;
  name: string;
  role: "member" | "viewer";
}) {
  const t = useT();
  const [confirm, setConfirm] = useState(false);
  const [state, action, pending] = useActionState(async (previous: ActionState, data: FormData) => {
    const result = await managePerson(projectId, previous, data);
    if (result.success) setConfirm(false);
    return result;
  }, initial);
  return (
    <div className="grid gap-1">
      <form action={action} className="flex flex-wrap items-end gap-1">
        <Input type="hidden" name="id" value={id} />
        <Input type="hidden" name="operation" value="change-role" />
        <label className="grid gap-1">
          <span className="sr-only">{t("Project role for {name}", { name })}</span>
          <Select key={role} name="role" defaultValue={role} disabled={pending}>
            <option value="member">{t("Collaborator")}</option>
            <option value="viewer">{t("Viewer")}</option>
          </Select>
        </label>
        <Button type="submit" variant="secondary" disabled={pending}>
          {t("Save role")}
        </Button>
      </form>
      {role === "member" && (
        <Button type="button" variant="ghost" onClick={() => setConfirm(true)} disabled={pending}>
          {t("Transfer ownership")}
        </Button>
      )}
      {!confirm && <Feedback state={state} />}
      <Dialog
        open={confirm && role === "member"}
        onClose={() => setConfirm(false)}
        dismissible={!pending}
        label={t("Confirm ownership transfer")}
        className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-line bg-panel p-4 text-ink backdrop:bg-black/40"
      >
        <h2 className="font-semibold">{t("Confirm ownership transfer")}</h2>
        <p className="my-3">
          {t(
            "{name} will become the owner. You will keep access as a Collaborator and lose owner-only controls.",
            { name },
          )}
        </p>
        <form action={action} className="flex flex-wrap gap-2">
          <Input type="hidden" name="id" value={id} />
          <Input type="hidden" name="operation" value="transfer" />
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => setConfirm(false)}
          >
            {t("Cancel")}
          </Button>
          <Button type="submit" disabled={pending}>
            {t("Confirm ownership transfer")}
          </Button>
        </form>
        {confirm && <Feedback state={state} />}
      </Dialog>
    </div>
  );
}
