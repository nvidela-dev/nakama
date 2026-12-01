"use client";
import { useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useT } from "@/shared/i18n/provider";
import dynamic from "next/dynamic";
const Tabs = dynamic(() => import("@/shared/ui/tabs").then((module) => module.Tabs<View>));
type View = "steps" | "tasks" | "artifacts";
// Inactive tabs receive no new server data. Retain their last mounted editor and draft.
function VisitedPanel({ children }: { children: ReactNode }) {
  const [last, setLast] = useState(children);
  if (children != null && children !== last) setLast(children);
  return children ?? last;
}
export function ProjectWork({
  children,
  heading,
  tasks,
  artifacts,
  tests,
  activity,
}: {
  children: ReactNode;
  heading?: ReactNode;
  tasks?: ReactNode;
  artifacts?: ReactNode;
  tests?: ReactNode;
  activity?: ReactNode;
}) {
  const t = useT(),
    router = useRouter(),
    path = usePathname(),
    query = useSearchParams();
  const requested = query.get("view");
  const isActivity = requested === "activity";
  const isLab = requested === "lab" || requested === "tests";
  const active: View =
    requested === "artifacts" && artifacts !== undefined
      ? "artifacts"
      : requested === "tasks"
        ? "tasks"
        : "steps";
  function select(view: View) {
    const params = new URLSearchParams(query);
    if (view !== "steps") {
      params.set("view", view);
      // Keep the selected question mounted while switching workspaces so drafts survive.
    } else {
      params.delete("view");
    }
    params.delete("commentsBefore");
    params.delete("comment");
    params.delete("comments");
    params.delete("activityBefore");
    router.replace(`${path}${params.size ? `?${params}` : ""}`, { scroll: false });
  }
  if (tasks === undefined)
    return (
      <>
        {heading}
        {children}
      </>
    );
  const items: { value: View; label: string; content: ReactNode }[] = [
    { value: "steps", label: t("Project flow"), content: children },
    { value: "tasks", label: t("To-do"), content: <VisitedPanel>{tasks}</VisitedPanel> },
  ];
  if (artifacts !== undefined)
    items.push({
      value: "artifacts",
      label: t("Artifacts"),
      content: <VisitedPanel>{artifacts}</VisitedPanel>,
    });
  return (
    <>
      <div hidden={isLab || isActivity}>
        <Tabs
          items={items}
          value={active}
          onChange={select}
          label={t("Project workspace")}
          afterTabBar={isLab || isActivity ? undefined : heading}
        />
      </div>
      {(isLab || isActivity) && heading}
      <div hidden={!isLab}>
        <VisitedPanel>{isLab ? tests : undefined}</VisitedPanel>
      </div>
      {isActivity && activity}
    </>
  );
}
