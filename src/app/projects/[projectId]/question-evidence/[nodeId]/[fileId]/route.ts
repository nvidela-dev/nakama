import { encodeDownloadFilename } from "@/shared/contracts/download-filename";
import { actor } from "@/features/access/server/auth";
import { openQuestionEvidence } from "@/features/guidance/server/question-evidence";
import { ProjectError } from "@/features/projects/server/projects";
import { database } from "@/server/database/db";

export const dynamic = "force-dynamic";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string; nodeId: string; fileId: string }> },
) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  const { projectId, nodeId, fileId } = await params;
  try {
    const file = await openQuestionEvidence(database(), await actor(), projectId, nodeId, fileId);
    const filename = encodeDownloadFilename(file.name);
    const disposition = file.media_type === "text/markdown" ? "attachment" : "inline";
    return new Response(new Uint8Array(file.data), {
      headers: {
        ...headers,
        "Content-Type": file.media_type,
        "Content-Length": String(file.size),
        "Content-Disposition":
          disposition + "; filename=\"question-evidence\"; filename*=UTF-8''" + filename,
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    if (error instanceof ProjectError) return new Response("Not found", { status: 404, headers });
    throw error;
  }
}
