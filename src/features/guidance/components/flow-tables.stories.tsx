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
