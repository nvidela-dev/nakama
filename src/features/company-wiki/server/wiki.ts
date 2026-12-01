import "server-only";
import { readPrivateWiki } from "../model";
import { adminActor } from "@/features/access/server/auth";

export function loadCompanyWiki() {
  return readPrivateWiki(adminActor, () => process.env.NAKAMA_COMPANY_WIKI);
}
