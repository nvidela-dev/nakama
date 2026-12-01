import { Icon, type IconName } from "@/shared/ui/icon";
import { translator, type Locale } from "@/shared/i18n/index";
import type { CompanyWiki } from "../model";
import { milestoneTargets } from "../presentation";

const branchIcons: IconName[] = ["consultancy", "game", "software", "idea"];
const sectionIcons: Record<string, IconName> = {
  direction: "compass",
  values: "answered",
  portfolio: "board",
  consultancy: "consultancy",
  prospecting: "search",
  cash: "shop",
  rhythm: "milestone",
  "open-decisions": "idea",
};

function StrategyOverview({ wiki, locale }: { wiki: CompanyWiki; locale: Locale }) {
  const t = translator(locale);
  const portfolio = wiki.sections.find(({ id }) => id === "portfolio");
  const branches = portfolio?.rows.slice(0, 4) ?? [];
  const cash = wiki.sections.find(({ id }) => id === "cash");
  const schedule = wiki.sections.find(({ id }) => id === "rhythm");
  const targets = milestoneTargets(schedule);
  if (!portfolio && !cash?.diagram && targets.length === 0) return null;
  return (
    <div className="mt-7 grid min-w-0 gap-4">
      {portfolio && (
        <figure className="m-0 overflow-hidden rounded-xl border border-line bg-panel">
          <div className="px-4 pt-5 text-center sm:px-6">
            <figcaption className="font-mono text-xs font-semibold tracking-widest text-solar uppercase">
              {t("Strategy map")}
            </figcaption>
            <a
              href={
                wiki.sections.some(({ id }) => id === "direction") ? "#direction" : "#portfolio"
              }
              className="mt-3 inline-flex items-center gap-2 rounded-md border border-line bg-[var(--theme-selected)] px-4 py-2 text-sm font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-solar"
            >
              <Icon name="compass" /> {t("Company direction")}
            </a>
          </div>
          <div
            aria-hidden="true"
            className={`relative mx-auto hidden h-8 w-3/4 ${branches.length === 4 ? "md:block" : ""}`}
          >
            <span className="absolute top-0 left-1/2 h-1/2 border-l border-line" />
            <span className="absolute inset-x-0 top-1/2 bottom-0 rounded-t-sm border-x border-t border-line" />
          </div>
          <ol className="m-0 grid list-none gap-2 px-4 pt-4 pb-4 sm:grid-cols-2 sm:px-5 md:grid-cols-4 md:pt-0 lg:gap-3">
            {branches.map(({ label, text }, index) => {
              const [name, phase] = label.split(" · ", 2);
              return (
                <li
                  key={label}
                  className={`relative min-w-0 rounded-lg border bg-panel p-3.5 ${index === 0 ? "border-solar" : "border-line"}`}
                >
                  {branches.length === 4 && (index === 1 || index === 2) && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-4 left-1/2 hidden h-4 border-l border-line md:block"
                    />
                  )}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="grid size-9 shrink-0 place-items-center rounded-md border border-line text-solar">
                      <Icon name={branchIcons[index] ?? "idea"} size={18} />
                    </span>
                    {phase && (
                      <span className="rounded-sm border border-line px-1.5 py-0.5 font-mono text-[10px] tracking-wide text-muted uppercase">
                        {phase}
                      </span>
                    )}
                  </div>
                  <h2 className="text-base font-semibold tracking-tight wrap-anywhere">{name}</h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">{text}</p>
                </li>
              );
            })}
          </ol>
        </figure>
      )}
      {(cash?.diagram || targets.length > 0) && (
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          {cash?.diagram && (
            <figure className="m-0 min-w-0 rounded-xl border border-line bg-panel p-4 sm:p-5">
              <figcaption className="mb-4 flex items-center gap-2 text-sm font-semibold">
                <Icon name="shop" className="text-solar" /> {t("Reinvestment flow")}
              </figcaption>
              <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-4">
                {cash.diagram.steps.map(({ label, text }, index, steps) => (
                  <li
                    key={label}
                    className="relative min-w-0 border-l border-line pl-3 sm:border-t sm:border-l-0 sm:pt-3 sm:pl-0"
                  >
                    {index < steps.length - 1 && (
                      <Icon
                        name="arrowRight"
                        size={13}
                        className="absolute -top-1.5 -right-2 hidden bg-panel text-solar sm:block"
                      />
                    )}
                    <span className="font-mono text-[11px] text-solar">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    <p className="mt-1 text-sm font-semibold wrap-anywhere">{label}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
                  </li>
                ))}
              </ol>
            </figure>
          )}
          {targets.length > 0 && (
            <figure className="m-0 rounded-xl border border-line bg-panel p-4 sm:p-5">
              <figcaption className="mb-4 flex items-center gap-2 text-sm font-semibold">
                <Icon name="milestone" className="text-solar" /> {t("Milestone timeline")}
              </figcaption>
              <ol className="m-0 ml-1 grid list-none gap-3 border-l border-dashed border-line p-0">
                {targets.map(({ label, date }) => (
                  <li
                    key={label}
                    className="relative grid grid-cols-[3.8rem_minmax(0,1fr)] gap-2 pl-4 text-sm"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute top-1.5 -left-1 size-2 rounded-full border border-solar bg-panel"
                    />
                    <span className="font-mono text-xs leading-5 text-solar">{date}</span>
                    <span className="font-medium wrap-anywhere">{label}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-3 text-xs text-muted">
                {t("Planning targets, not completion dates.")}
              </p>
            </figure>
          )}
        </div>
      )}
    </div>
  );
}

export function WikiView({ wiki, locale }: { wiki: CompanyWiki | null; locale: Locale }) {
  const t = translator(locale);
  return (
    <main id="main" className="mx-auto w-full max-w-[76rem] px-4 py-8 sm:px-6 lg:py-10">
      <header className="border-b border-line pb-6">
        <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-muted uppercase">
          <Icon name="wiki" /> {t("Company Wiki")}
          <span aria-hidden="true">/</span>
          {t("Private")}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
          {wiki?.title ?? t("Company Wiki")}
        </h1>
        {wiki && (
          <>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
              {wiki.summary}
            </p>
            <p className="mt-4 text-xs text-muted">
              {t("Updated")}{" "}
              <time className="tabular-nums" dateTime={wiki.updated}>
                {wiki.updated}
              </time>
            </p>
          </>
        )}
      </header>
      {!wiki ? (
        <p className="py-8 text-sm text-muted">
          {t("The company wiki has not been published yet.")}
        </p>
      ) : (
        <>
          <dl className="mt-5 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-line bg-line md:auto-cols-fr md:grid-flow-col md:grid-cols-none">
            {wiki.highlights.map(({ label, text }) => (
              <div key={label} className="min-w-0 bg-panel p-4">
                <dt className="text-xs font-semibold text-muted">{label}</dt>
                <dd className="mt-1 text-sm leading-relaxed font-medium text-ink">{text}</dd>
              </div>
            ))}
          </dl>
          <StrategyOverview wiki={wiki} locale={locale} />
          <div className="mt-9 grid min-w-0 items-start gap-6 lg:grid-cols-[10rem_minmax(0,1fr)] lg:gap-10">
            <nav
              aria-label={t("On this page")}
              className="min-w-0 border-b border-line pb-4 lg:sticky lg:top-6 lg:border-0 lg:pb-0"
            >
              <p className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
                {t("On this page")}
              </p>
              <ul className="grid list-none grid-cols-2 gap-x-3 gap-y-1 p-0 lg:grid-cols-1">
                {wiki.sections.map(({ id, title }) => (
                  <li key={id} className="min-w-0">
                    <a
                      href={`#${id}`}
                      className="-ml-2 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm wrap-anywhere text-muted underline-offset-4 hover:bg-[var(--theme-selected)] hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-solar"
                    >
                      <Icon name={sectionIcons[id] ?? "wiki"} size={13} className="shrink-0" />{" "}
                      {title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
            <div className="grid min-w-0 gap-9">
              {wiki.sections.map(({ id, title, intro, rows, diagram }, index) => (
                <section
                  key={id}
                  id={id}
                  aria-labelledby={`${id}-title`}
                  className="min-w-0 scroll-mt-6 border-b border-line pb-8 last:border-0"
                >
                  <h2
                    id={`${id}-title`}
                    className="flex items-baseline gap-3 text-xl font-semibold tracking-tight"
                  >
                    <span aria-hidden="true" className="font-mono text-xs text-solar">
                      {String(index + 1).padStart(2, "0")}
                    </span>
                    {title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{intro}</p>
                  {diagram && id !== "cash" && (
                    <figure className="mt-5">
                      <figcaption className="mb-2 text-xs font-semibold text-muted">
                        {diagram.title}
                      </figcaption>
                      <ol className="grid list-none gap-px overflow-hidden rounded-md border border-line bg-line p-0 sm:grid-flow-col sm:auto-cols-fr">
                        {diagram.steps.map(({ label, text }, step) => (
                          <li key={label} className="min-w-0 bg-panel p-3">
                            <span className="font-mono text-xs text-solar">
                              {String(step + 1).padStart(2, "0")}
                            </span>
                            <p className="mt-1 text-sm font-semibold wrap-anywhere">{label}</p>
                            <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
                          </li>
                        ))}
                      </ol>
                    </figure>
                  )}
                  <dl className="mt-5 divide-y divide-line border-y border-line">
                    {rows.map(({ label, text }) => (
                      <div
                        key={label}
                        className="grid gap-1 py-3 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)] sm:gap-5"
                      >
                        <dt className="text-sm font-semibold wrap-anywhere">{label}</dt>
                        <dd className="m-0 text-sm leading-relaxed wrap-anywhere text-muted">
                          {text}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ))}
            </div>
          </div>
        </>
      )}
    </main>
  );
}
