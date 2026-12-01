import { SkeletonBone } from "./skeleton-bone";
import { workspaceRegisterLayout } from "./workspace-table";

export function WorkspaceLoading({ title, label }: { title: string; label: string }) {
  return (
    <main id="main" className={workspaceRegisterLayout}>
      <h1 className="sr-only">{title}</h1>
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden="true" className="grid gap-4">
        <SkeletonBone width={144} height={14} />
        <div className="grid gap-3 rounded-xl border border-line bg-panel p-4">
          <SkeletonBone width="42%" height={18} />
          <SkeletonBone width="76%" />
          <SkeletonBone width="62%" />
          <SkeletonBone width="55%" />
        </div>
      </div>
    </main>
  );
}
