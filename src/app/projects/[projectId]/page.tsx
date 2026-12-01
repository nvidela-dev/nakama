import { projectPageHref } from "@/shared/navigation/project-href";
import { ProjectMembersPanel } from "./project-members-panel";
import { LinearProject } from "@/features/projects/components/linear-project";
import { WorkspaceTableCount, workspaceRegisterLayout } from "@/shared/ui/workspace-table";
import { Icon } from "@/shared/ui/icon";
import Link from "next/link";
import { loadWorkspace } from "./workspace";
import { ProjectTests } from "@/features/experiments/components/project-tests";
import { experimentPrompts } from "@/features/experiments/flow-prompts";
import { productionStages } from "@/features/guidance/model/production-stages";

import { ProjectRelations } from "@/features/projects/components/project-relations";
import { ArtifactLibrary } from "@/features/artifacts/components/artifact-library";
import { ProjectTasks } from "@/features/tasks/components/project-tasks";
import { ProjectWork } from "@/shared/navigation/project-work";
import { translator } from "@/shared/i18n/index";
import { getLocale } from "@/shared/i18n/server";
import { notFound, redirect } from "next/navigation";
import { actor } from "@/features/access/server/auth";
import { database } from "@/server/database/db";
import { ProjectError } from "@/shared/contracts/errors";
import { FlowChooser } from "@/features/guidance/components/flow-chooser";
import { ProjectSettings } from "@/features/projects/components/project-settings";
import { DiscussionDrawer } from "@/features/collaboration/components/discussion-drawer";
import { Discussion } from "@/features/collaboration/components/discussion";
import { ActivityFeed } from "@/features/collaboration/components/activity-feed";
import { commentTarget } from "@/features/collaboration/server/collaboration";
import { Journey } from "@/features/guidance/components/journey";
export const dynamic = "force-dynamic";
export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{
    stage?: string;
    node?: string;
    view?: string;
    historyBefore?: string;
    commentsBefore?: string;
    comment?: string;
    comments?: string;
    activityBefore?: string;
  }>;
}) {
  const locale = await getLocale();
  const t = translator(locale);
  const person = await actor();
  const { projectId } = await params;
  const query = await searchParams;
  if (query.view === "tasks" && query.comment)
    redirect(
      `/projects/${projectId}/discussion?comment=${encodeURIComponent(query.comment)}#comment-${encodeURIComponent(query.comment)}`,
    );
  const isTasksView = query.view === "tasks";
  const isArtifactsView = query.view === "artifacts";
  const isTestsView = query.view === "lab" || query.view === "tests";
  const isActivityView = query.view === "activity" || (!query.view && !!query.activityBefore);
  if (isActivityView && !query.view)
    redirect(
      `/projects/${projectId}?view=activity&activityBefore=${encodeURIComponent(query.activityBefore!)}`,
    );
  const focusedWork = isTasksView || isTestsView || isActivityView;
  const targetStageId = isTasksView
    ? "tasks"
    : isArtifactsView
      ? "artifacts"
      : isTestsView
        ? undefined
        : query.stage;
  const targetNodeId = focusedWork || isArtifactsView ? undefined : query.node;
  const target = commentTarget(targetStageId, targetNodeId);
  let workspace;
  try {
    workspace = await loadWorkspace(database(), person, projectId, {
      ...query,
      target,
      focusedWork,
      activityView: isActivityView,
    });
  } catch (error) {
    if (error instanceof ProjectError) notFound();
    throw error;
  }
  const {
    project,
    people,
    guidance,
    history,
    comments,
    activity,
    tasks,
    artifacts,
    artifactChoices,
    links,
    accessibleProjects,
  } = workspace;
  const readOnly = project.role === "viewer";
  const contributorNames = Object.fromEntries(
    [...people.formerMembers, ...people.members].map((member) => [
      member.user_id,
      member.display_name,
    ]),
  );
  const taskPanel = tasks && (
    <ProjectTasks
      readOnly={readOnly}
      projectId={projectId}
      initial={tasks}
      artifacts={artifactChoices}
      flowId={guidance?.flow.id ?? null}
    />
  );
  const artifactLibrary = artifacts && (
    <ArtifactLibrary
      readOnly={readOnly}
      items={artifacts}
      projects={[{ id: projectId, name: project.name, flow_id: guidance?.flow.id ?? null }]}
      projectId={projectId}
      stages={guidance?.flow.stages.map(({ id, name }) => ({ id, name })) ?? []}
      stageId={query.stage}
    />
  );
  const prompts = guidance ? experimentPrompts[guidance.flow.id] : undefined;
  const tests = (
    <ProjectTests
      readOnly={readOnly}
      projectId={projectId}
      questions={
        guidance?.flow.stages.flatMap((stage) =>
          stage.nodes
            .filter((node) => node.kind === "question")
            .map((node) => ({ id: node.id, label: t(node.label), stageId: stage.id })),
        ) ?? []
      }
      names={contributorNames}
      prompts={
        prompts
          ? {
              claim: t(prompts.claim),
              method: t(prompts.method),
              criteria: t(prompts.criteria),
              evidence: t(prompts.evidence),
            }
          : undefined
      }
    />
  );
  const selectedStage = guidance?.flow.stages.find((stage) => stage.id === query.stage);
  const selectedNode = selectedStage?.nodes.find((node) => node.id === query.node);
  const discussionLabel = isTasksView
    ? t("To-do discussion")
    : isArtifactsView
      ? t("Artifacts discussion")
      : selectedNode
        ? t(selectedNode.label)
        : selectedStage
          ? t(selectedStage.name)
          : t("Project discussion");
  function pageHref(kind: "commentsBefore" | "activityBefore", value?: string) {
    const params = new URLSearchParams();
    if (query.view) params.set("view", query.view);
    if (!isTasksView && !isArtifactsView) {
      if (query.stage) params.set("stage", query.stage);
      if (query.node) params.set("node", query.node);
    }
    if (query.commentsBefore && kind !== "commentsBefore")
      params.set("commentsBefore", query.commentsBefore);
    if (query.activityBefore && kind !== "activityBefore")
      params.set("activityBefore", query.activityBefore);
    if (value) params.set(kind, value);
    if (kind === "commentsBefore") params.set("comments", "1");
    return projectPageHref(`/projects/${projectId}`, params);
  }
  const activityPanel = (
    <ActivityFeed
      locale={locale}
      projectId={projectId}
      activity={activity}
      flow={guidance?.flow}
      olderHref={activity.next ? pageHref("activityBefore", activity.next) : undefined}
      latestHref={query.activityBefore ? pageHref("activityBefore") : undefined}
    />
  );
  const sidebar = (
    <>
      <LinearProject
        projectId={projectId}
        url={project.linear_project_url}
        revision={project.linear_link_revision}
        owner={project.role === "owner"}
      />
      <ProjectRelations
        readOnly={readOnly}
        projectId={projectId}
        links={links}
        projects={accessibleProjects
          .filter(({ role }) => role !== "viewer")
          .map(({ id, name }) => ({ id, name }))}
      />
      <ProjectMembersPanel
        projectId={projectId}
        people={people}
        invitees={workspace.invitees}
        owner={project.role === "owner"}
        userId={person.userId}
        t={t}
      />

      {project.role === "owner" && (
        <ProjectSettings
          archived={project.archived}
          projectId={projectId}
          name={project.name}
          description={project.description}
          contentRevision={guidance?.contentRevision ?? 0}
        />
      )}
    </>
  );
  const openComments = query.comment ?? query.commentsBefore ?? query.comments;
  const discussion = !focusedWork && (
    <DiscussionDrawer
      key={`${projectId}:${targetStageId ?? "project"}:${targetNodeId ?? "stage"}`}
      label={discussionLabel}
      openRequest={openComments}
      focusComment={query.comment}
    >
      <Discussion
        inDrawer
        readOnly={readOnly}
        projectId={projectId}
        target={target}
        label={discussionLabel}
        comments={comments}
        userId={person.userId}
        owner={project.role === "owner"}
        olderHref={comments.next ? pageHref("commentsBefore", comments.next) : undefined}
        latestHref={query.commentsBefore || query.comment ? pageHref("commentsBefore") : undefined}
      />
    </DiscussionDrawer>
  );
  const projectHeading = (
    <header className="mb-3 flex min-w-0 items-start justify-between gap-3 border-b border-line px-1 pt-2 pb-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h1 className="m-0 min-w-0 text-xl leading-tight font-semibold tracking-tight wrap-anywhere sm:text-2xl">
            {project.name}
          </h1>
          {readOnly && <span className="text-xs text-muted">{t("Viewer · Read-only")}</span>}
          {project.archived && <span className="text-xs text-muted">{t("Archived")}</span>}
        </div>
        {project.description && (
          <p className="mt-1.5 max-w-3xl text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-muted">
            {project.description}
          </p>
        )}
      </div>
      {discussion && <div className="shrink-0">{discussion}</div>}
    </header>
  );
  return (
    <main id="main" className={workspaceRegisterLayout}>
      <WorkspaceTableCount>
        <Link
          href={project.archived ? "/projects?view=archived" : "/projects"}
          className="inline-flex items-center gap-1.5 rounded-sm text-muted underline-offset-4 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-solar"
        >
          <Icon name="arrowLeft" size={14} />
          {t("Back to My Projects")}
        </Link>
      </WorkspaceTableCount>
      {guidance ? (
        <Journey
          allQuestions={query.view === "questions"}
          readOnly={readOnly}
          productionStages={productionStages[guidance.flow.id]}
          wideWork={focusedWork}
          projectId={projectId}
          guidance={guidance}
          stageId={query.stage}
          nodeId={query.node}
          history={history.slice(0, 25)}
          historyBefore={query.historyBefore}
          hasOlderHistory={history.length > 25}
          names={contributorNames}
          sidebar={sidebar}
          heading={projectHeading}
          tasks={taskPanel}
          artifacts={artifactLibrary}
          tests={tests}
          activity={activityPanel}
        />
      ) : (
        <div
          className={[
            "workspace-columns project-capture-workspace grid w-full max-w-full grid-cols-1 min-[701px]:grid-cols-12 gap-3 lg:compact:gap-3 items-stretch",
            focusedWork && "[&_.project-working-column]:col-span-full!",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <div
            className={
              "project-working-column min-w-0 max-w-full overflow-hidden bg-panel border border-line rounded-[10px] p-4 lg:compact:py-3.5 lg:compact:px-4 [&_.answer-panel]:bg-[var(--theme-surface-low,#14221f)] col-span-1 col-start-1 row-start-1 min-[701px]:col-span-8 min-[1280px]:col-span-10"
            }
          >
            <ProjectWork
              key={projectId}
              heading={projectHeading}
              tasks={taskPanel}
              artifacts={artifactLibrary}
              tests={tests}
              activity={activityPanel}
            >
              {readOnly ? (
                <p>{t("No flow has been selected yet.")}</p>
              ) : (
                <FlowChooser projectId={projectId} />
              )}
            </ProjectWork>
          </div>
          {!focusedWork && (
            <div className="project-sidebar grid content-start gap-2 min-w-0 max-w-full overflow-hidden [&_.project-settings]:mb-0 col-span-1 col-start-1 row-start-2 min-[701px]:col-span-4 min-[701px]:col-start-9 min-[701px]:row-start-1 min-[1280px]:col-span-2 min-[1280px]:col-start-11">
              {sidebar}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
