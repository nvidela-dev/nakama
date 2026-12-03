import type { Meta } from "@storybook/nextjs-vite";
import { useState } from "react";
import { BoardHand } from "./board-hand";

function Example() {
  const [selected, setSelected] = useState(false);
  return (
    <BoardHand
      selected={selected}
      addAction={async () => {
        setSelected(true);
        return {};
      }}
    />
  );
}

export default { title: "UI/Board hand" } satisfies Meta;
export const Interactive = { render: () => <Example /> };
