import type { Metadata } from "next";
import { getLocale, getT } from "@/shared/i18n/server";
import { WikiView } from "@/features/company-wiki/components/wiki-view";
import { loadCompanyWiki } from "@/features/company-wiki/server/wiki";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: t("Company Wiki"), robots: { index: false, follow: false } };
}

export default async function CompanyWikiPage() {
  const [wiki, locale] = await Promise.all([loadCompanyWiki(), getLocale()]);
  return <WikiView wiki={wiki} locale={locale} />;
}
