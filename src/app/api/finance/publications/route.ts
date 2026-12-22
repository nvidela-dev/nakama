import { financePublication } from "@/features/finance/server/connection";

export function POST(request: Request) {
  return financePublication(request);
}
