import { refreshMemberLabel } from "@/server/database/membership";
import Link from "next/link";
import { Suspense } from "react";
import { RegisterLoading } from "@/shared/ui/register-loading";
import { registerTables } from "@/shared/ui/register-columns";
import { notFound } from "next/navigation";
import { ProjectError } from "@/shared/contracts/errors";
import {
  CompletionBar,
  WorkspaceTableCount,
  workspaceRegisterLayout,
  WorkspaceTableFrame,
  workspaceTableLink,
} from "@/shared/ui/workspace-table";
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
  const [{ after, view }, person, t] = await Promise.all([searchParams, actor(true), getT()]);
  const archived = view === "archived";
  return (
    <Suspense
      key={JSON.stringify([archived, after])}
      fallback={
        <RegisterLoading
          register="explorations"
          title={t(archived ? "Archived explorations" : "Explorations")}
          label={t("Loading…")}
          t={t}
        />
      }
    >
      <ProjectsContent person={person} after={after} archived={archived} t={t} />
    </Suspense>
  );
}

async function ProjectsContent({
  person,
  after,
  archived,
  t,
}: {
  person: Awaited<ReturnType<typeof actor>>;
  after: string | undefined;
  archived: boolean;
  t: Awaited<ReturnType<typeof getT>>;
}) {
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
  const count = totals.reduce((sum, group) => sum + group.total, 0);
  return (
    <main id="main" className={workspaceRegisterLayout}>
      <h1 className="sr-only">{title}</h1>
      <WorkspaceTableCount>
        {t(count === 1 ? "1 exploration" : "{count} explorations", { count })}
      </WorkspaceTableCount>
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
          <table className={registerTables.explorations.className}>
            <caption className="sr-only">{title}</caption>
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                {registerTables.explorations.columns.map(({ label, className, bone }) => (
                  <th key={label} scope="col" className={className}>
                    {bone === "icon" ? <span className="sr-only">{t(label)}</span> : t(label)}
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map((group) => (
              <tbody key={group.id ?? "unset"} className="divide-y divide-line">
                <tr>
                  <th
                    scope="rowgroup"
                    colSpan={6}
                    className="border-b border-line bg-[var(--theme-surface)] text-xs"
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
                      <th scope="row" className="font-medium wrap-anywhere">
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
                      <td className="text-right">
                        <CompletionBar
                          completed={answered}
                          total={total}
                          label={`${project.name} · ${t(total ? "questions answered" : "No questions")}`}
                        />
                      </td>
                      <td className="text-right">
                        <CompletionBar
                          completed={count?.covered ?? 0}
                          total={count?.milestones ?? 0}
                          label={`${project.name} · ${t(count?.milestones ? "Completed milestones" : "No milestones")}`}
                          showCount
                        />
                      </td>
                      <td className="hidden text-right text-xs tabular-nums md:table-cell">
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
                      <td className="hidden text-right text-xs tabular-nums lg:table-cell">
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
                      <td className="text-center">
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
    </main>
  );
}
