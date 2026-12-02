export const registerTables = {
  explorations: {
    className: "w-full table-fixed text-left text-sm",
    columns: [
      { label: "Exploration", className: "", bone: "title" },
      { label: "Completion", className: "w-20 text-right sm:w-36", bone: "progress" },
      { label: "Milestones", className: "w-20 text-right sm:w-36", bone: "progress" },
      { label: "Tasks", className: "hidden w-24 text-right md:table-cell", bone: "pair" },
      {
        label: "Experiments",
        className: "hidden w-32 text-right lg:table-cell xl:w-40",
        bone: "pair",
      },
      { label: "Project actions", className: "w-15 sm:w-17", bone: "icon" },
    ],
  },
  consultancy: {
    className: "w-full table-fixed text-left text-sm",
    columns: [
      { label: "Business", className: "", bone: "business" },
      { label: "City", className: "hidden w-[13%] md:table-cell", bone: "line" },
      { label: "Industry", className: "hidden w-[14%] lg:table-cell", bone: "line" },
      { label: "Assigned to", className: "hidden w-[14%] sm:table-cell", bone: "line" },
      { label: "Sales stage", className: "w-[18%] wrap-anywhere", bone: "line" },
      { label: "Sales activity", className: "w-[24%] wrap-anywhere", bone: "pair" },
      { label: "My board", className: "w-16 text-center wrap-anywhere sm:w-22", bone: "icon" },
    ],
  },
  jobs: {
    className: "w-full min-w-[72rem] table-fixed border-collapse text-left text-sm",
    columns: [
      { label: "Résumé match", className: "w-36", bone: "progress" },
      { label: "Date found", className: "w-32", bone: "line" },
      { label: "Role", className: "", bone: "pair" },
      { label: "Source", className: "w-40", bone: "line" },
      { label: "Last source check", className: "w-34", bone: "line" },
      { label: "Availability", className: "w-28", bone: "line" },
      { label: "Relevance", className: "w-52", bone: "pair" },
    ],
  },
} as const;
export type RegisterName = keyof typeof registerTables;
