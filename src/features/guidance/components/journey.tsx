"use client";
import { projectPageHref } from "@/shared/navigation/project-href";
import { QuestionTable, StageTable } from "./flow-tables";
import { JourneyBreadcrumb } from "./journey-breadcrumb";
import { Icon } from "@/shared/ui/icon";

import { Button } from "@/shared/ui/button";

import { ProjectWork } from "@/shared/navigation/project-work";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useT } from "@/shared/i18n/provider";
import Link from "next/link";
import { workspaceTableLink } from "@/shared/ui/workspace-table";
import { notFound } from "next/navigation";
import type { Guidance, Revision } from "@/features/guidance/model/types";
import { LoadingState } from "@/shared/ui/loading-state";
function EditorLoading() {
  const t = useT();
  return <LoadingState label={t("Loading…")} />;
}
function MapLoading() {
  const t = useT();
  return <LoadingState label={t("Loading…")} variant="map" lines={2} />;
}
const AnswerEditor = dynamic(
  () => import("./answer-editor").then((module) => module.AnswerEditor),
  { loading: EditorLoading },
);
const StageReviewForm = dynamic(
  () => import("./stage-review-form").then((module) => module.StageReviewForm),
  { loading: EditorLoading },
);
// Keep lazy loading inside its own boundary so the focused map trigger stays mounted.
const StageMapPopup = dynamic(
  () => import("./stage-map-popup").then((module) => module.StageMapPopup),
  { loading: () => null },
);
const JourneyMiniview = dynamic(() => import("@/features/guidance/components/journey-miniview"), {
  ssr: false,
  loading: MapLoading,
});
export function Journey({
  projectId,
  guidance,
  stageId,
  nodeId,
  history = [],
  hasOlderHistory = false,
  historyBefore,
  names = {},
  sidebar,
  discussion,
  tasks,
  artifacts,
  tests,
  activity,
  wideWork = false,
  allQuestions = false,
  productionStages = [],
  readOnly = false,
}: {
  projectId: string;
  guidance: Guidance;
  stageId?: string | undefined;
  nodeId?: string | undefined;
  history?: Revision[];
  hasOlderHistory?: boolean;
  historyBefore?: string | undefined;
  names?: Record<string, string>;
  sidebar?: React.ReactNode;
  discussion?: React.ReactNode;
  tasks?: React.ReactNode;
  artifacts?: React.ReactNode;
  tests?: React.ReactNode;
  activity?: React.ReactNode;
  wideWork?: boolean;
  allQuestions?: boolean;
  productionStages?: string[];
  readOnly?: boolean;
}) {
  const t = useT();
  const [showMap, setShowMap] = useState(false);
  const { flow, answers, reviews } = guidance;
  const answerById = useMemo(
    () => new Map(answers.map((answer) => [answer.node_id, answer])),
    [answers],
  );
  const reviewById = useMemo(
    () => new Map(reviews.map((review) => [review.stage_id, review])),
    [reviews],
  );
  const base = `/projects/${projectId}`;
  const href = (stage?: string, node?: string) => projectPageHref(base, { stage, node });
  const questions = flow.stages.flatMap((s) => s.nodes).filter((n) => n.kind === "question");
  const answered = questions.filter((n) => answerById.get(n.id)?.status === "answered").length;
  const skipped = answers.filter((a) => a.status === "skipped").length;
  const blocked = answers.filter((a) => a.status === "blocked").length;
  const activeStage = stageId ? flow.stages.find((s) => s.id === stageId) : undefined;
  if (stageId && !activeStage) notFound();
  const activeNode = nodeId ? activeStage?.nodes.find((n) => n.id === nodeId) : undefined;
  if (nodeId && !activeNode) notFound();
  const current = nodeId ? answerById.get(nodeId) : undefined;
  const next = flow.stages
    .flatMap((stage) => stage.nodes.map((node) => ({ stage, node })))
    .find(
      ({ node }) =>
        node.kind === "question" &&
        !["answered", "skipped"].includes(answerById.get(node.id)?.status ?? ""),
    );
  const review = stageId ? reviewById.get(stageId) : undefined;
  const mapButton = (
    <Button
      type="button"
      variant="ghost"
      className="miniview-icon"
      aria-haspopup="dialog"
      aria-expanded={showMap}
      aria-controls="project-stage-map"
      aria-label={showMap ? t("Hide 3D mini-view") : t("Show 3D mini-view")}
      onClick={() => setShowMap(!showMap)}
    >
      <Icon name="box" />
      {t("Map")}
    </Button>
  );
  return (
    <div
      className={[
        `workspace-columns journey-workspace${discussion ? " has-discussion" : ""}`,
        wideWork && "[&_.project-working-column]:col-span-full!",
        "grid w-full max-w-full grid-cols-1 min-[701px]:grid-cols-12 gap-3 lg:compact:gap-3 items-start",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {showMap && (
        <StageMapPopup onClose={() => setShowMap(false)}>
          <JourneyMiniview guidance={guidance} base={base} stageId={stageId} nodeId={nodeId} />
        </StageMapPopup>
      )}
      <div
        className={[
          "project-working-column min-w-0 max-w-full overflow-hidden bg-panel border border-line rounded-[10px] p-4 lg:compact:py-2.5 lg:compact:px-3 col-span-1 col-start-1 row-start-1 min-[701px]:col-span-8 min-[1280px]:col-span-10",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <ProjectWork
          key={projectId}
          tasks={tasks}
          artifacts={artifacts}
          tests={tests}
          activity={activity}
        >
          <section className="journey min-w-0">
            <header className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
              {activeStage ? (
                <JourneyBreadcrumb
                  base={base}
                  activeNode={activeNode}
                  href={href}
                  activeStage={activeStage}
                />
              ) : (
                <h2 className="text-base font-semibold">
                  {t(allQuestions ? "All questions" : "Project stages")}
                </h2>
              )}
              <div className="flex flex-wrap items-center gap-3 text-sm">
                {allQuestions && (
                  <Link
                    className={`inline-flex min-w-11 items-center ${workspaceTableLink} pointer-coarse:min-h-11`}
                    href={base}
                  >
                    {t("All stages")}
                  </Link>
                )}
                {!allQuestions && (
                  <Link
                    className={workspaceTableLink}
                    href={projectPageHref(base, { view: "questions" })}
                  >
                    {t("All questions")}
                  </Link>
                )}
                {mapButton}
              </div>
            </header>
            {activeStage && (
              <details key={activeStage.id} className="mb-3 border-b border-line">
                <summary className="cursor-pointer w-fit min-w-11 py-2 text-sm pointer-coarse:min-h-11">
                  {t("Switch stage")}
                </summary>
                <StageTable guidance={guidance} base={base} currentStage={activeStage.id} />
              </details>
            )}
            {activeStage && activeNode ? (
              <AnswerEditor
                readOnly={readOnly}
                key={activeNode.id}
                projectId={projectId}
                node={activeNode}
                answer={current}
                history={history}
                hasOlderHistory={hasOlderHistory}
                historyBefore={historyBefore}
                names={names}
                backHref={href(activeStage.id)}
              />
            ) : activeStage ? (
              <>
                <p className="mb-2 text-sm text-muted">{t(activeStage.question)}</p>
                <QuestionTable
                  stages={[activeStage]}
                  answerById={answerById}
                  base={base}
                  readOnly={readOnly}
                />
                {productionStages.includes(activeStage.id) && (
                  <Link
                    className="inline-block my-2 text-sm underline"
                    href={projectPageHref(base, { view: "tasks" })}
                  >
                    {t("Open milestone boards")}
                  </Link>
                )}
                {activeStage.revisit && (
                  <p className="loop-links text-[12px] text-muted my-6 mx-0 lg:compact:my-3">
                    {t(activeStage.revisit.prompt)}{" "}
                    <Link
                      href={href(activeStage.revisit.stage, activeStage.revisit.node)}
                      className="text-lime underline"
                    >
                      {t(activeStage.revisit.label)}
                    </Link>
                  </p>
                )}
                {review && (
                  <div
                    className={
                      "review-note text-[13px] bg-[var(--theme-warning,#3c3e28)] p-3.75 rounded-[8px] lg:compact:p-2.5 lg:compact:my-2.5 lg:compact:mx-0"
                    }
                  >
                    <strong>
                      {review.reviewed
                        ? t("✓ Stage reviewed")
                        : t("↶ Revisit this review after earlier changes")}
                    </strong>
                    <p
                      className={"preserve-lines whitespace-pre-wrap wrap-anywhere mt-3 mx-0 mb-0"}
                    >
                      {review.rationale}
                    </p>
                  </div>
                )}
                {!readOnly && (
                  <StageReviewForm
                    projectId={projectId}
                    stageId={activeStage.id}
                    contentRevision={guidance.contentRevision}
                  />
                )}
              </>
            ) : allQuestions ? (
              <QuestionTable
                stages={flow.stages}
                answerById={answerById}
                base={base}
                readOnly={readOnly}
                groupByStage
              />
            ) : (
              <>
                <StageTable guidance={guidance} base={base} />
                {next && (
                  <Link
                    className={`${workspaceTableLink} mt-3 inline-block text-sm`}
                    href={href(next.stage.id, next.node.id)}
                  >
                    {t("Next unanswered question:")} {t(next.node.label)}
                  </Link>
                )}
              </>
            )}
          </section>
        </ProjectWork>
      </div>
      {!wideWork && discussion && (
        <div
          className={
            "project-discussion-column min-w-0 max-w-full col-span-full col-start-1 row-start-2 min-[701px]:col-span-8 min-[1280px]:col-span-10 [&_>_.discussion]:mt-0"
          }
        >
          {discussion}
        </div>
      )}
      {!wideWork && (
        <div
          className={[
            "project-sidebar grid gap-2 min-w-0 max-w-full overflow-hidden content-start [&_.project-settings]:mb-0 col-span-1 col-start-1 row-start-3 min-[701px]:row-span-2 min-[701px]:col-span-4 min-[701px]:col-start-9 min-[701px]:row-start-1 min-[1280px]:col-span-2 min-[1280px]:col-start-11",
          ]
            .filter(Boolean)
            .join(" ")}
        >
          <details
            open
            className="panel journey-progress-panel p-2.5 bg-panel border border-line rounded-[10px] min-w-0 max-w-full overflow-hidden [&_.journey-progress-controls]:ml-auto"
            aria-label={t("Questions answered, not proof of success")}
          >
            <summary className="cursor-pointer select-none [[open]>&]:mb-2">
              <h2 className="inline-flex items-center m-0 text-[14px] leading-[1.3]">
                {t("Progress")}{" "}
                <span className="count text-[11px] px-1.5 py-0.5 ml-1.25">
                  {answered}/{questions.length}
                </span>
              </h2>
            </summary>
            <div
              className={
                "journey-summary flex items-center justify-between gap-3 [&_.eyebrow]:mb-2.5 lg:compact:mb-1.5 lg:compact:[&_.eyebrow]:m-0 flex-wrap mb-3.5 min-w-0"
              }
            >
              <div
                className={
                  "min-w-0 flex-1 break-words first:grid first:gap-1 lg:compact:first:flex lg:compact:first:items-center lg:compact:first:flex-wrap lg:compact:first:gap-[4px_8px]"
                }
              >
                <p className={"text-[15px] lg:compact:text-[13px] m-0"}>
                  <strong className={"text-[24px] text-lime lg:compact:text-[18px]"}>
                    {answered}
                  </strong>{" "}
                  {t("of")} {questions.length} {t("questions answered")}{" "}
                </p>
                <small className={"text-muted text-[11px]"}>
                  {skipped} {t("skipped ·")} {blocked} {t("blocked ·")}{" "}
                  {t(guidance.projectState.replaceAll("_", " "))}
                </small>
              </div>
            </div>
            <div
              className={
                "progress-track h-1 bg-[var(--theme-surface,#2f4337)] rounded-[4px] overflow-hidden"
              }
              role="progressbar"
              aria-label={t("Questions answered, not proof of success")}
              aria-valuemin={0}
              aria-valuemax={questions.length}
              aria-valuenow={answered}
            >
              <span
                style={{ width: `${(answered / questions.length) * 100}%` }}
                className={"h-full block bg-lime"}
              />
            </div>
          </details>
          {sidebar}
        </div>
      )}
    </div>
  );
}
