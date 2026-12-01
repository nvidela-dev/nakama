import { registerTables, type RegisterName } from "./register-columns";
import { SkeletonBone } from "./skeleton-bone";
import { WorkspaceTableFrame, workspaceRegisterLayout } from "./workspace-table";

type Bone = (typeof registerTables)[RegisterName]["columns"][number]["bone"];

function Cell({ kind }: { kind: Bone }) {
  if (kind === "business")
    return (
      <div className="flex items-center gap-2">
        <div className="w-9 shrink-0 sm:w-20">
          <SkeletonBone height={56} />
        </div>
        <div className="min-w-0 flex-1">
          <SkeletonBone width="85%" />
        </div>
      </div>
    );
  if (kind === "progress" || kind === "pair")
    return (
      <div className="grid gap-1.5">
        <SkeletonBone width="82%" height={kind === "progress" ? 8 : 12} />
        <SkeletonBone width="48%" height={9} />
      </div>
    );
  if (kind === "icon") return <SkeletonBone width={22} height={20} />;
  if (kind === "title")
    return (
      <div className="grid min-h-8 content-center">
        <SkeletonBone width="62%" />
      </div>
    );
  return <SkeletonBone width="76%" />;
}

export function RegisterLoading({
  register,
  title,
  label,
  t,
}: {
  register: RegisterName;
  title: string;
  label: string;
  t: (message: string) => string;
}) {
  const { columns, className } = registerTables[register];
  const isJobs = register === "jobs";
  return (
    <main id="main" className={workspaceRegisterLayout}>
      <h1 className="sr-only">{title}</h1>
      <p role="status" className="sr-only">
        {label}
      </p>
      <div
        aria-hidden="true"
        className="grid min-w-0 content-start gap-4"
        data-register-skeleton={register}
      >
        <div className="grid h-5 max-w-36 content-center">
          <SkeletonBone height={14} />
        </div>
        <div className="grid min-w-0 gap-2">
          <div className="grid h-9 min-w-0 grid-flow-col auto-cols-[minmax(0,6rem)] items-center gap-2 overflow-hidden border-b border-line">
            <SkeletonBone width={96} height={18} />
            <SkeletonBone width={94} height={18} />
            {isJobs && <SkeletonBone width={90} height={18} />}
            <div className="ml-auto">
              <SkeletonBone width={28} height={22} />
            </div>
          </div>
          {register !== "explorations" && (
            <div className="flex min-w-0 flex-wrap items-end gap-2">
              <div className="min-w-36 flex-1">
                <SkeletonBone height={32} />
              </div>
              {Array.from({ length: isJobs ? 5 : 2 }, (_, index) => (
                <div key={index} className="w-22">
                  <SkeletonBone height={32} />
                </div>
              ))}
            </div>
          )}
        </div>
        {isJobs && (
          <div className="min-[641px]:hidden">
            <div className="flex h-11 items-center gap-2">
              <SkeletonBone width={85} />
              <SkeletonBone width={95} />
            </div>
            <ul className="divide-y divide-line">
              {Array.from({ length: 6 }, (_, index) => (
                <li key={index} className="grid gap-1 py-3">
                  <SkeletonBone width="66%" />
                  <SkeletonBone width="43%" />
                  <SkeletonBone width="54%" height={10} />
                </li>
              ))}
            </ul>
          </div>
        )}
        <WorkspaceTableFrame
          label={title}
          inert
          className={isJobs ? "hidden min-[641px]:block" : ""}
        >
          <table className={className}>
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                {columns.map(({ label, className, bone }) => (
                  <th key={label} scope="col" className={className}>
                    {bone === "icon" && register === "explorations" ? (
                      <span className="sr-only">{t(label)}</span>
                    ) : (
                      t(label)
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {register !== "consultancy" && (
                <tr>
                  <td colSpan={columns.length} className="bg-[var(--theme-surface)]">
                    <SkeletonBone width={100} height={12} />
                  </td>
                </tr>
              )}
              {Array.from({ length: 6 }, (_, index) => (
                <tr key={index}>
                  {columns.map(({ label, className, bone }) => (
                    <td key={label} className={className}>
                      <Cell kind={bone} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </WorkspaceTableFrame>
      </div>
    </main>
  );
}
