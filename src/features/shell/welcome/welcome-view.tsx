export function WelcomeView({ label, href }: { label: string; href: string }) {
  return (
    <main
      id="main"
      aria-label="Nakama"
      className="nakama-welcome relative isolate grid min-h-dvh place-items-center overflow-hidden bg-[#dededc] scheme-light"
    >
      <canvas aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full" />
      <a
        className="inline-grid min-h-11 min-w-[106px] place-items-center rounded-[7px] border border-solid border-[#252624] bg-[#252624] px-6 font-sans text-sm leading-tight font-medium text-[#fafaf8] no-underline hover:bg-[#383936] focus-visible:outline-2 focus-visible:outline-offset-5 focus-visible:outline-[#252624]"
        href={href}
      >
        {label}
      </a>
    </main>
  );
}
