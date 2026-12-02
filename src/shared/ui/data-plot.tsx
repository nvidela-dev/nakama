import type { ComponentProps } from "react";

/** Decorative SVG geometry for a chart whose data is available separately as text. */
export function DataPlot(props: Omit<ComponentProps<"svg">, "aria-hidden" | "role">) {
  return <svg {...props} aria-hidden="true" />;
}
