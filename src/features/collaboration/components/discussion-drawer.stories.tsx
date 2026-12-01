import type { Meta } from "@storybook/nextjs-vite";
import { Textarea } from "@/shared/ui/controls";
import { DiscussionDrawer } from "./discussion-drawer";

export default { title: "Collaboration/Discussion drawer" } satisfies Meta;

export const Stage = {
  render: () => (
    <DiscussionDrawer label="Game concept">
      <p>Stage comment</p>
      <label htmlFor="draft-comment">Add a comment</label>
      <Textarea id="draft-comment" />
    </DiscussionDrawer>
  ),
};

export const Notification = {
  render: () => (
    <DiscussionDrawer label="Core loop" openRequest="earlier" focusComment="earlier">
      <div className="h-[120dvh]" aria-hidden="true" />
      <p id="comment-earlier">Earlier comment</p>
    </DiscussionDrawer>
  ),
};
