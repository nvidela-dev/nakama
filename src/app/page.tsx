import { auth } from "@clerk/nextjs/server";
import { HomeDigest } from "@/features/shell/components/home-digest";
import { loadHomeSnapshot } from "@/features/shell/server/home-activity";
import { getLocale, getT } from "@/shared/i18n/server";
import { WelcomeView } from "@/features/shell/welcome/welcome-view";
import { WelcomeAnimation } from "@/features/shell/welcome/welcome-animation";
import { authConfigured } from "@/features/access/server/auth";
export default async function Home() {
  if (authConfigured() && (await auth()).isAuthenticated) {
    const [snapshot, locale] = await Promise.all([loadHomeSnapshot(), getLocale()]);
    return <HomeDigest {...snapshot} locale={locale} />;
  }
  const t = await getT();
  return (
    <>
      <WelcomeView label={t("Sign in")} href="/sign-in" />
      <WelcomeAnimation />
    </>
  );
}
