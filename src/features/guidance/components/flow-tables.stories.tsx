import { useState } from "react";
import { Textarea } from "@/shared/ui/controls";
import type { Meta } from "@storybook/nextjs-vite";
import { CompletionBar, WorkspaceTableFrame } from "@/shared/ui/workspace-table";
import { QuestionTable, StageTable } from "./flow-tables";
import { investigationFlow } from "../model/investigation-flow";
import type { Answer, Guidance } from "../model/types";
const stage = investigationFlow.stages[0]!;
const question = stage.nodes[0]!;
const answer: Answer = {
  node_id: question.id,
  stage_id: stage.id,
  content: "Saved research notes",
  status: "answered",
  choice: null,
  needs_review: false,
  revision: 1,
  updated_by: "example",
  updated_at: new Date("2026-01-01"),
};
const guidance: Guidance = {
  flow: investigationFlow,
  answers: [answer],
  reviews: [],
  projectState: "active",
  contentRevision: 1,
};
export default { title: "Guidance/Flow tables" } satisfies Meta;
export const Register = {
  render: () => (
    <div className="rounded-xl border border-line bg-panel p-3">
      <StageTable guidance={guidance} base="/projects/example" />
      <QuestionTable
        stages={guidance.flow.stages}
        answerById={new Map([[question.id, answer]])}
        base="/projects/example"
        groupByStage
      />
    </div>
  ),
};

export const MilestoneCompletion = {
  render: () => (
    <WorkspaceTableFrame label="Example milestones">
      <table className="w-full table-fixed">
        <caption>Milestone totals</caption>
        <thead>
          <tr>
            <th scope="col">Exploration</th>
            <th scope="col" className="w-32">
              Milestones
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          <tr>
            <th scope="row">In progress</th>
            <td className="p-2">
              <CompletionBar completed={1} total={3} label="Completed milestones" showCount />
            </td>
          </tr>
          <tr>
            <th scope="row">Not started</th>
            <td className="p-2">
              <CompletionBar completed={0} total={3} label="Not started milestones" />
            </td>
          </tr>
          <tr>
            <th scope="row">Not applicable</th>
            <td className="p-2">
              <CompletionBar completed={0} total={0} label="No milestones" />
            </td>
          </tr>
        </tbody>
      </table>
    </WorkspaceTableFrame>
  ),
};

function InlineWorkspace() {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set([stage.id]));
  return (
    <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_12rem]">
      <section
        aria-label="Exploration work"
        className="min-w-0 rounded-lg border border-line bg-panel p-3"
      >
        <StageTable
          guidance={guidance}
          base="/projects/example"
          expansion={{
            expanded,
            editingStage: stage.id,
            onToggle: (id) =>
              setExpanded((old) => {
                const next = new Set(old);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                return next;
              }),
            renderStage: (current) => (
              <QuestionTable
                stages={[current]}
                answerById={new Map([[question.id, answer]])}
                base="/projects/example"
                activeNodeId={current.id === stage.id ? question.id : undefined}
                renderEditor={() => (
                  <>
                    <label htmlFor="inline-answer">Your answer</label>
                    <Textarea id="inline-answer" className="w-full" />
                  </>
                )}
              />
            ),
          }}
        />
      </section>
      <aside
        className="min-h-80 rounded-lg border border-line bg-panel p-3"
        aria-label="Project sidebar"
      >
        Progress and members
      </aside>
    </div>
  );
}

export const InlineStages = { render: () => <InlineWorkspace /> };
