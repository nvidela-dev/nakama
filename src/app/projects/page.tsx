import { refreshMemberLabel } from "@/server/database/membership";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProjectError } from "@/shared/contracts/errors";
import { explorationIndexSpacing } from "@/features/projects/components/exploration-index-heading";
import {
  CompletionBar,
  WorkspaceTableFrame,
  workspaceTableLink,
} from "@/shared/ui/workspace-table";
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
    <Workspace
      id="main"
      variant="dashboard"
      className={`${explorationIndexSpacing} grid min-w-0 content-start gap-3`}
    >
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
        <WorkspaceTableFrame label={title}>
          <table className="w-full table-fixed text-left text-sm">
            <caption className="sr-only">{title}</caption>
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th className="p-2 sm:p-3" scope="col">
                  {t("Exploration")}
                </th>
                <th className="w-20 p-2 text-right sm:w-36 sm:p-3" scope="col">
                  {t("Completion")}
                </th>
                <th className="w-20 p-2 text-right sm:w-36 sm:p-3" scope="col">
                  {t("Milestones")}
                </th>
                <th className="hidden w-24 p-3 text-right md:table-cell" scope="col">
                  {t("Tasks")}
                </th>
                <th className="hidden w-32 p-3 text-right lg:table-cell xl:w-40" scope="col">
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
                  <th
                    scope="rowgroup"
                    colSpan={6}
                    className="border-b border-line bg-[var(--theme-surface)] px-2 py-2 text-xs sm:px-3"
                  >
                    {t(group.name)}{" "}
                    <span className="font-normal text-muted">
                      {totals.find((row) => row.flow_id === group.id)?.total ??
                        group.projects.length}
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
                      <th scope="row" className="p-2 font-medium wrap-anywhere sm:p-3">
                        <Link
                          className={`inline-flex min-h-8 items-center ${workspaceTableLink} pointer-coarse:min-h-11`}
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
                          <small className="block font-normal text-muted md:hidden">
                            {count.open_tasks} {t("open tasks")}
                          </small>
                        )}
                        {count && (
                          <small className="block font-normal text-muted lg:hidden">
                            {count.experiments} {t("experiments")}
                          </small>
                        )}
                      </th>
                      <td className="p-2 text-right sm:p-3">
                        <CompletionBar
                          completed={answered}
                          total={total}
                          label={`${project.name} · ${t(total ? "questions answered" : "No questions")}`}
                        />
                      </td>
                      <td className="p-2 text-right sm:p-3">
                        <CompletionBar
                          completed={count?.covered ?? 0}
                          total={count?.milestones ?? 0}
                          label={`${project.name} · ${t(count?.milestones ? "Completed milestones" : "No milestones")}`}
                          showCount
                        />
                      </td>
                      <td className="hidden p-3 text-right text-xs tabular-nums md:table-cell">
                        {count && (
                          <>
                            <div>
                              {count.open_tasks} {t("open")}
                            </div>
                            <div className="text-muted">
                              {count.tasks} {t("total")}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="hidden p-3 text-right text-xs tabular-nums lg:table-cell">
                        {count && (
                          <>
                            <div>
                              {count.active} {t("active")} · {count.completed} {t("completed")}
                            </div>
                            <div className="text-muted">
                              {count.experiments} {t("total")}
                            </div>
                          </>
                        )}
                      </td>
                      <td className="px-1 text-center">
                        <ProjectManagement project={project} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </WorkspaceTableFrame>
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
