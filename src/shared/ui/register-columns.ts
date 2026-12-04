const boardColumn = {
  label: "My board",
  className: "w-16 text-center wrap-anywhere sm:w-22",
  bone: "icon",
} as const;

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
      { label: "City", className: "hidden w-[16%] md:table-cell", bone: "line" },
      { label: "Industry", className: "hidden w-[24%] lg:table-cell", bone: "line" },
      { label: "Assigned to", className: "hidden w-[16%] sm:table-cell", bone: "line" },
      boardColumn,
    ],
  },
  jobs: {
    className: "w-full min-w-[78rem] table-auto border-collapse text-left text-sm",
    columns: [
      { label: "Résumé match", className: "w-48", bone: "line" },
      { label: "Date found", className: "w-32", bone: "line" },
      { label: "Date posted", className: "w-30", bone: "line" },
      { label: "Role", className: "w-[30%]", bone: "pair" },
      { label: "Company", className: "w-[15%]", bone: "line" },
      { label: "Source", className: "w-[20%]", bone: "line" },
      { label: "Last source check", className: "w-31", bone: "line" },
      { label: "Availability", className: "w-28", bone: "line" },
      boardColumn,
    ],
  },
} as const;
export type RegisterName = keyof typeof registerTables;
