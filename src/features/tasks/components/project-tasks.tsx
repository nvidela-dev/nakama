"use client";
import { LoadingState } from "@/shared/ui/loading-state";
import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import Link from "next/link";
import { useT } from "@/shared/i18n/provider";
import { taskStatusLabels, taskTree, type TaskNode } from "../model";
import type { TaskList } from "./task-list";
const TaskWorkspace = dynamic(() => import("./task-list").then((module) => module.TaskList), {
  ssr: false,
  loading: () => <LoadingState variant="compact" label="Loading…" />,
});
type Props = ComponentProps<typeof TaskList> & { readOnly?: boolean };
export function ProjectTasks({ readOnly, ...props }: Props) {
  const t = useT();
  if (!readOnly) return <TaskWorkspace {...props} />;
  const { initial, artifacts, projectId } = props;
  function tree(nodes: TaskNode[]) {
    return (
      <ul className="grid gap-2 pl-4">
        {nodes.map((node) => (
          <li key={node.id} className="grid gap-1 rounded-md border border-line p-2">
            <p className="wrap-anywhere">
              {node.number} · {node.title}{" "}
              <small className="text-muted">· {t(taskStatusLabels[node.status])}</small>
            </p>
            {initial.attachments
              .filter((attachment) => attachment.task_id === node.id)
              .map(({ artifact_id }) => {
                const name = artifacts?.find((artifact) => artifact.id === artifact_id)?.name;
                return name ? (
                  <Link
                    key={artifact_id}
                    className="text-sm underline"
                    href={`/projects/${projectId}/artifacts/${artifact_id}`}
                  >
                    {name}
                  </Link>
                ) : null;
              })}
            {node.children.length > 0 && tree(node.children)}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <section className="grid gap-3" aria-label={t("To-do")}>
      {initial.milestones.map((milestone) => (
        <details className="rounded-md border border-line p-2" key={milestone.id}>
          <summary>
            {milestone.title} · {t(milestone.status)}
          </summary>
          <p className="whitespace-pre-wrap wrap-anywhere">{milestone.description}</p>
        </details>
      ))}
      {initial.tasks.length ? tree(taskTree(initial.tasks)) : <p>{t("No tasks yet.")}</p>}
    </section>
  );
}
