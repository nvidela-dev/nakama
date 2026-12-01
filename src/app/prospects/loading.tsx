import { getT } from "@/shared/i18n/server";
import { RegisterLoading } from "@/shared/ui/register-loading";

export default async function Loading() {
  const t = await getT();
  return (
    <RegisterLoading register="consultancy" title={t("Consultancy")} label={t("Loading…")} t={t} />
  );
}
