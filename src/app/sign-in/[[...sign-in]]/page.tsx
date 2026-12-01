import { SignIn } from "@clerk/nextjs";
import { getT } from "@/shared/i18n/server";
import { authConfigured } from "@/features/access/server/auth";
export default async function Page() {
  if (!authConfigured()) {
    const t = await getT();
    return (
      <main id="main" className="grid min-h-[70vh] place-content-center p-6">
        <p role="status">
          {t("Sign-in is unavailable until Clerk is configured for this installation.")}
        </p>
      </main>
    );
  }
  return (
    <main id="main" className={"auth-page flex justify-center py-15 px-5 min-h-[70vh]"}>
      <SignIn />
    </main>
  );
}
