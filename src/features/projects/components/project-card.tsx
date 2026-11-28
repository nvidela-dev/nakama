"use client";
import { Icon } from "@/shared/ui/icon";
import { Button } from "@/shared/ui/button";
import { ProjectActions } from "./project-actions";

import { useState, type ReactNode } from "react";
import { Dialog } from "@/shared/ui/dialog";
import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import { ProjectSettings } from "@/features/projects/components/project-settings";

type ManagedProject = {
  id: string;
  name: string;
  description: string;
  archived: boolean;
  role: string;
  content_revision: number;
};
export function ProjectManagement({ project }: { project: ManagedProject }) {
  const t = useT();
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<"edit" | "delete">("edit");
  const [opening, setOpening] = useState(0);
  function open(next: "edit" | "delete") {
    setMode(next);
    setIsOpen(true);
    setOpening((value) => value + 1);
  }
  return (
    <>
      {project.role === "owner" && (
        <>
          <div className="project-card-actions [&_.ui-action-menu-items]:z-20">
            <ProjectActions
              projectId={project.id}
              archived={project.archived}
              onEdit={() => open("edit")}
              onDelete={() => open("delete")}
            />
          </div>
          <Dialog
            open={isOpen}
            onClose={() => setIsOpen(false)}
            className={
              "project-management-dialog w-[min(640px,_calc(100vw_-_28px))] max-h-[calc(100dvh_-_40px)] p-5 border border-line rounded-[12px] bg-bg text-ink overflow-y-auto backdrop:[background:#0009] [&_.project-settings]:m-0"
            }
            label={`${t(mode === "edit" ? "Edit project" : "Delete project")} · ${project.name}`}
          >
            <div className={"project-dialog-heading flex justify-between items-center gap-3 mb-3"}>
              <strong className={"wrap-anywhere"}>{project.name}</strong>
              <Button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label={t("Close")}
                className={"shrink-0 w-11 min-h-11"}
              >
                <Icon name="close" />
              </Button>
            </div>
            {isOpen && (
              <ProjectSettings
                key={opening}
                projectId={project.id}
                archived={project.archived}
                name={project.name}
                description={project.description}
                contentRevision={project.content_revision}
                initialMode={mode}
              />
            )}
          </Dialog>
        </>
      )}
    </>
  );
}
export function ProjectCard({
  project,
  children,
}: {
  project: {
    id: string;
    name: string;
    description: string;
    archived: boolean;
    role: string;
    content_revision: number;
  };
  children: ReactNode;
}) {
  return (
    <article
      data-action-scope
      className={[
        `project-card ${project.role === "owner" ? "has-management" : ""}`,
        "relative rounded-lg border border-line bg-panel p-4 hover:shadow-sm",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <Link className={"project-card-link block"} href={`/projects/${project.id}`}>
        <h3
          className={[
            "font-sans tracking-[-0.045em] font-semibold m-0 pt-1 px-0.5 pb-0.5 text-[16px] leading-[1.35] wrap-anywhere lg:compact:text-[15px]",
            project.role === "owner" && "pr-8 pointer-coarse:pr-11",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          {project.name}
        </h3>
        {children}
      </Link>
      <div className="absolute top-1.5 right-1.5">
        <ProjectManagement project={project} />
      </div>
    </article>
  );
}
