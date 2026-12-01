import { refreshMemberLabel } from "@/server/database/membership";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProjectError } from "@/shared/contracts/errors";
import { explorationIndexSpacing } from "@/features/projects/components/exploration-index-heading";
import { Workspace } from "@/shared/ui/workspace-layout";
import { WorkspaceToolbarHeader } from "@/shared/navigation/workspace-toolbar";
import { RouteTabs } from "@/shared/navigation/route-tabs";
import { getT } from "@/shared/i18n/server";
import { NewProjectButton } from "@/features/projects/components/new-project";
import { ProjectManagement } from "@/features/projects/components/project-card";
import { actor } from "@/features/access/server/auth";
import { database } from "@/server/database/db";
import { projectService } from "@/features/projects/server/projects";
import { groupProjectsByType } from "@/features/projects/group-by-type";
import {
  projectActivityCounts,
  projectProgress,
} from "@/features/projects/server/project-progress";

export const dynamic = "force-dynamic";
export default async function ProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ after?: string; view?: string }>;
}) {
  const t = await getT();
  const person = await actor(true);
  const { after, view } = await searchParams;
  const archived = view === "archived";
  const firstPage = archived ? "/projects?view=archived" : "/projects";
  const title = t(archived ? "Archived explorations" : "Explorations");
  const db = database(),
    service = projectService(db);
  await refreshMemberLabel(db, person);
  const [page, totals] = await Promise.all([
    service.page(person, after, archived).catch((error) => {
      if (error instanceof ProjectError) notFound();
      throw error;
    }),
    service.groupCounts(person, archived),
  ]);
  const projects = page.items;
  const ids = projects.map((p) => p.id);
  const [progress, counts] = await Promise.all([
    projectProgress(db, person, ids),
    projectActivityCounts(db, person, ids),
  ]);
  const groups = groupProjectsByType(projects, t);
  return (
    <Workspace id="main" variant="dashboard" className={explorationIndexSpacing}>
      <h1 className="sr-only">{title}</h1>
      <WorkspaceToolbarHeader
        views={
          <RouteTabs
            label={t("Explorations")}
            items={[
              {
                href: "/projects",
                label: t("Active projects"),
                icon: "listTree",
                active: !archived,
              },
              {
                href: "/projects?view=archived",
                label: t("Archived projects"),
                icon: "box",
                active: archived,
              },
            ]}
          />
        }
        actions={!archived && <NewProjectButton />}
      />
      {projects.length ? (
        <table className="w-full table-fixed text-left text-sm">
          <caption className="sr-only">{title}</caption>
          <thead className="border-b border-line text-xs text-muted">
            <tr>
              <th className="py-2 pr-2" scope="col">
                {t("Exploration")}
              </th>
              <th className="w-20 py-2 text-right" scope="col">
                {t("Completion")}
              </th>
              <th className="hidden sm:table-cell w-28 py-2 text-right" scope="col">
                {t("Milestones")}
              </th>
              <th className="hidden sm:table-cell w-28 py-2 text-right" scope="col">
                {t("Tasks")}
              </th>
              <th className="hidden md:table-cell w-40 py-2 text-right" scope="col">
                {t("Experiments")}
              </th>
              <th className="w-12" scope="col">
                <span className="sr-only">{t("Project actions")}</span>
              </th>
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.id ?? "unset"} className="divide-y divide-line">
              <tr>
                <th scope="rowgroup" colSpan={6} className="bg-panel py-2 px-2 text-xs">
                  {t(group.name)}{" "}
                  <span className="font-normal text-muted">
                    {totals.find((row) => row.flow_id === group.id)?.total ?? group.projects.length}
                  </span>
                </th>
              </tr>
              {group.projects.map((project) => {
                const count = counts.get(project.id);
                const stages = progress.get(project.id);
                const answered = stages?.reduce((sum, s) => sum + s.answered, 0) ?? 0;
                const total = stages?.reduce((sum, s) => sum + s.total, 0) ?? 0;
                return (
                  <tr key={project.id} data-action-scope className="exploration-row">
                    <th scope="row" className="py-2 pr-2 font-medium wrap-anywhere">
                      <Link
                        className="inline-flex min-h-8 items-center underline underline-offset-2 pointer-coarse:min-h-11"
                        href={`/projects/${project.id}`}
                      >
                        {project.name}
                      </Link>
                      {group.id === "shirt-eshop" && count && (
                        <small className="block font-normal text-muted">
                          {t("Shirt designs")} · {count.shirts} · {count.collections}{" "}
                          {t("collections")}
                        </small>
                      )}
                      {count && (
                        <small className="block sm:hidden font-normal text-muted">
                          {count.open_tasks} {t("open tasks")} · {count.experiments}{" "}
                          {t("experiments")}
                        </small>
                      )}
                    </th>
                    <td className="py-2 text-right tabular-nums">
                      {total ? Math.round((answered / total) * 100) + "%" : "—"}
                    </td>
                    <td className="hidden sm:table-cell text-right tabular-nums">
                      {count && `${count.covered}/${count.milestones}`}
                    </td>
                    <td className="hidden sm:table-cell text-right tabular-nums">
                      {count && `${count.open_tasks} ${t("open")} · ${count.tasks} ${t("total")}`}
                    </td>
                    <td className="hidden md:table-cell text-right text-xs tabular-nums">
                      {count &&
                        `${count.active} ${t("active")} · ${count.completed} ${t("completed")} · ${count.experiments} ${t("total")}`}
                    </td>
                    <td className="pl-2">
                      <ProjectManagement project={project} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      ) : (
        <p className="py-4 text-sm text-muted">
          {t(after ? "No more projects" : archived ? "No archived projects" : "No projects yet")}
        </p>
      )}
      {(after || page.next) && (
        <nav className="flex gap-4 mt-4" aria-label={t("Project pages")}>
          {after && <Link href={firstPage}>{t("First page")}</Link>}
          {page.next && (
            <Link href={`${firstPage}${archived ? "&" : "?"}after=${page.next}`}>
              {t("More projects")}
            </Link>
          )}
        </nav>
      )}
    </Workspace>
  );
}
