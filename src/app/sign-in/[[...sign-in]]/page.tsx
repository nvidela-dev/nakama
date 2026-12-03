import { SignIn } from "@clerk/nextjs";
import { welcomeGlass } from "@/shared/ui/workspace-atmosphere";
import { WelcomeShell } from "@/features/shell/welcome/welcome-view";
import { getT } from "@/shared/i18n/server";
import { authConfigured } from "@/features/access/server/auth";
export default async function Page() {
  if (!authConfigured()) {
    const t = await getT();
    return (
      <WelcomeShell>
        <p role="status" className="mx-5 rounded-md bg-[#dedede] p-4 text-[#242424]">
          {t("Sign-in is unavailable until Clerk is configured for this installation.")}
        </p>
      </WelcomeShell>
    );
  }
  return (
    <WelcomeShell>
      <div className="auth-page flex w-full justify-center px-5 py-12">
        <SignIn
          appearance={{
            elements: { card: welcomeGlass },
            variables: {
              colorPrimary: "#242424",
              colorDanger: "#333333",
              colorSuccess: "#333333",
              colorWarning: "#333333",
            },
          }}
        />
      </div>
    </WelcomeShell>
  );
}
