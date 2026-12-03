// Background-only treatments: do not blur the scroll container or restyle controls.
export const workspaceAtmosphere =
  "[background-image:radial-gradient(ellipse_57rem_43rem_at_91%_0%,var(--workspace-flare),transparent_72%),radial-gradient(ellipse_58rem_45rem_at_6%_89%,var(--workspace-flare-soft),transparent_75%)] " +
  "[@media(prefers-reduced-transparency:reduce)]:bg-none forced-colors:bg-none " +
  "[@media(prefers-reduced-transparency:reduce)]:[--workspace-glass:var(--color-panel)] forced-colors:[--workspace-glass:var(--color-panel)] " +
  "[@media(prefers-reduced-transparency:reduce)]:[--workspace-glass-image:none] forced-colors:[--workspace-glass-image:none] " +
  "[@media(prefers-reduced-transparency:reduce)]:[--workspace-rail:var(--color-line)] forced-colors:[--workspace-rail:var(--color-line)] " +
  "[&_:is(.glass-surface,.ant-card,:is(article,aside,details,div,figure,li,section).border.bg-panel):not(.absolute,.fixed,dialog_*,[role=dialog]_*,.bg-panel_.bg-panel:not(.glass-surface),.ant-card_.ant-card)]:bg-[color:var(--workspace-glass)]! " +
  "[&_:is(.glass-surface,.ant-card,:is(article,aside,details,div,figure,li,section).border.bg-panel):not(.absolute,.fixed,dialog_*,[role=dialog]_*,.bg-panel_.bg-panel:not(.glass-surface),.ant-card_.ant-card)]:[background-image:var(--workspace-glass-image)]!";

export const welcomeAtmosphere =
  "bg-[#e8e5e2] [background-image:radial-gradient(ellipse_59rem_45rem_at_82%_5%,rgb(231_123_57_/_23%),transparent_73%),radial-gradient(ellipse_48rem_39rem_at_5%_84%,rgb(242_168_112_/_12%),transparent_74%)] " +
  "[@media(prefers-reduced-transparency:reduce)]:bg-none forced-colors:bg-none";

export const welcomeGlass =
  "bg-[rgb(255_255_255_/_79%)]! [background-image:linear-gradient(145deg,rgb(255_255_255_/_24%),transparent_54%)]! " +
  "[@media(prefers-reduced-transparency:reduce)]:bg-white! [@media(prefers-reduced-transparency:reduce)]:bg-none! forced-colors:bg-white! forced-colors:bg-none!";
