import type { Meta } from "@storybook/nextjs-vite";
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
    <>
      <StageTable guidance={guidance} base="/projects/example" />
      <QuestionTable
        stages={guidance.flow.stages}
        answerById={new Map([[question.id, answer]])}
        base="/projects/example"
        groupByStage
      />
    </>
  ),
};
