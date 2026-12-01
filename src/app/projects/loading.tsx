import { getT } from "@/shared/i18n/server";
import { RegisterLoading } from "@/shared/ui/register-loading";

export default async function Loading() {
  const t = await getT();
  return (
    <RegisterLoading
      register="explorations"
      title={t("Explorations")}
      label={t("Loading…")}
      t={t}
    />
  );
}
