"use client";

import { BoardHand } from "@/shared/ui/board-hand";
import { saveJob } from "../actions";
import { finishedStages } from "../model";
import type { JobLead } from "../schemas";

export function JobBoardEntry({
  id,
  stage,
  revision,
  next_action,
  follow_up,
}: Pick<JobLead, "id" | "stage" | "revision" | "next_action" | "follow_up">) {
  return (
    <BoardHand
      selected={stage !== null}
      selectedLabel={
        finishedStages.some((finished) => finished === stage) ? "Finished process" : "On my board"
      }
      addAction={() => {
        const data = new FormData();
        data.set("operation", "plan");
        data.set("id", id);
        data.set("revision", String(revision));
        data.set("previous_stage", "");
        data.set("stage", "pursuing");
        data.set("next_action", next_action);
        data.set("follow_up", follow_up ?? "");
        return saveJob(data);
      }}
    />
  );
}
