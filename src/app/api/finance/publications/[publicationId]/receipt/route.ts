import { financePublication } from "@/features/finance/server/connection";

export async function GET(
  request: Request,
  context: { params: Promise<{ publicationId: string }> },
) {
  return financePublication(request, (await context.params).publicationId);
}
