import type { ReactNode } from "react";
import { welcomeAtmosphere } from "@/shared/ui/workspace-atmosphere";
import { WelcomeAnimation } from "./welcome-animation";

export function WelcomeShell({ children }: { children: ReactNode }) {
  return (
    <main
      id="main"
      aria-label="Nakama"
      className={`nakama-welcome relative isolate grid min-h-dvh place-items-center overflow-hidden scheme-light ${welcomeAtmosphere}`}
    >
      <WelcomeAnimation />
      {children}
    </main>
  );
}

export function WelcomeView({ label, href }: { label: string; href: string }) {
  return (
    <WelcomeShell>
      <a
        className="inline-grid min-h-11 min-w-[106px] place-items-center rounded-[7px] border border-solid border-[#242424] bg-[#242424] px-6 font-sans text-sm leading-tight font-medium text-[#fafafa] no-underline hover:bg-[#383838] focus-visible:outline-2 focus-visible:outline-offset-5 focus-visible:outline-[#242424]"
        href={href}
      >
        {label}
      </a>
    </WelcomeShell>
  );
}
