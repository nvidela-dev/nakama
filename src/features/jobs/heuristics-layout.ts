/** On normal desktops, use the workspace scroll pane's height, not the viewport or chart width. */
export const jobHeuristicsLayout =
  "flex min-h-full w-full min-w-0 flex-col gap-3 px-4 py-3 lg:px-6 lg:[@media(min-height:740px)]:h-full lg:[@media(min-height:740px)]:min-h-0";

/** Raise the route's type scale without changing the rest of Nakama. */
export const jobSearchTypography =
  "h-full min-w-0 text-[17px] [--text-xs:0.9375rem] [--text-sm:1.0625rem] [--text-base:1.1875rem] [--text-lg:1.3125rem] [--text-xl:1.4375rem] [--text-2xl:1.6875rem] [--text-3xl:2.0625rem] [--text-4xl:2.4375rem] " +
  "[&_:is(.ant-input,.ant-btn):not([data-workspace-filters]_*)]:text-[17px]!";
