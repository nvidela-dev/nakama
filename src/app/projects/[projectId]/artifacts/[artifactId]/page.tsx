import { PageHeading, Workspace } from "@/shared/ui/workspace-layout";
import Link from "next/link";
import { notFound } from "next/navigation";
import { actor } from "@/features/access/server/auth";
import { database } from "@/server/database/db";
import { artifactService } from "@/features/artifacts/server/artifacts";
import { guidanceService } from "@/features/guidance/server/guidance";
import { ProjectError } from "@/shared/contracts/errors";
import { projectService } from "@/features/projects/server/projects";
import { getT } from "@/shared/i18n/server";
import { ArtifactEditor } from "@/features/artifacts/components/artifact-editor";
export const dynamic = "force-dynamic";
export default async function ArtifactPage({
  params,
}: {
  params: Promise<{ projectId: string; artifactId: string }>;
}) {
  const person = await actor(),
    { projectId, artifactId } = await params,
    t = await getT();
  const [artifact, guidance, project] = await (async () => {
    try {
      return await Promise.all([
        artifactService(database()).get(person, projectId, artifactId),
        guidanceService(database()).get(person, projectId),
        projectService(database()).get(person, projectId),
      ]);
    } catch (error) {
      if (error instanceof ProjectError) notFound();
      throw error;
    }
  })();
  return (
    <Workspace id="main" variant="artifacts">
      <PageHeading className="[&_p]:text-muted [&_p]:max-w-175 lg:compact:[&_p]:max-w-none lg:compact:[&_p]:mt-2 lg:compact:[&_p]:mx-0 lg:compact:[&_p]:mb-0 lg:compact:[&_p]:text-[13px] lg:compact:[&_p]:leading-[1.5]">
        <div className={"artifact-breadcrumb text-[12px] mb-3 wrap-anywhere"}>
          <Link href="/artifacts" className={"text-lime"}>
            {t("Artifact library")}
          </Link>
          <span> / </span>
          <Link href={`/projects/${projectId}?view=artifacts`} className={"text-lime"}>
            {artifact.project_name}
          </Link>
          {artifact.stage_id && (
            <>
              <span> / </span>
              <Link
                href={`/projects/${projectId}?stage=${encodeURIComponent(artifact.stage_id)}`}
                className={"text-lime"}
              >
                {t(
                  guidance?.flow.stages.find((s) => s.id === artifact.stage_id)?.name ??
                    artifact.stage_id,
                )}
              </Link>
            </>
          )}
        </div>
        <h1
          className={
            "mb-[0.67em] mt-0 font-sans tracking-[-0.045em] text-[clamp(36px,_5vw,_66px)] font-medium max-w-212.5 wrap-anywhere max-[700px]:text-[38px] lg:compact:text-[30px] lg:compact:leading-[1.15] lg:compact:max-w-none lg:compact:my-1.75 lg:compact:mx-0 lg:compact:tracking-[-1px]"
          }
        >
          {artifact.shirt ? artifact.name : t("Artifact workspace")}
        </h1>
      </PageHeading>
      <ArtifactEditor
        readOnly={project.role === "viewer"}
        initial={artifact}
        stages={guidance?.flow.stages.map(({ id, name }) => ({ id, name })) ?? []}
      />
    </Workspace>
  );
}
