import { Icon, type IconName } from "@/shared/ui/icon";
import { translator, type Locale } from "@/shared/i18n/index";
import type { CompanyWiki } from "../model";
import { milestoneTargets } from "../presentation";
import { WikiTabLink, WikiTabs } from "./wiki-tabs";
import { BusinessSystemVisualizer } from "./business-system-visualizer";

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
    <div className="mt-4 grid min-w-0 gap-3">
      {portfolio && (
        <figure className="m-0 overflow-hidden rounded-xl border border-line bg-panel">
          <figcaption className="px-3 pt-3 text-center font-mono text-xs font-semibold tracking-widest text-solar uppercase">
            {t("Strategy map")}
          </figcaption>
          <div className="px-3 text-center sm:px-4">
            <WikiTabLink
              target={
                wiki.sections.some(({ id }) => id === "direction") ? "direction" : "portfolio"
              }
              className="mt-2 inline-flex items-center gap-2 rounded-md border border-line bg-[var(--theme-selected)] px-3 py-1.5 text-sm font-semibold hover:underline focus-visible:outline-2 focus-visible:outline-solar"
            >
              <Icon name="compass" /> {t("Company direction")}
            </WikiTabLink>
          </div>
          <div
            aria-hidden="true"
            className={`relative mx-auto hidden h-6 w-3/4 ${branches.length === 4 ? "xl:block" : ""}`}
          >
            <span className="absolute top-0 left-1/2 h-1/2 border-l border-line" />
            <span className="absolute inset-x-0 top-1/2 bottom-0 rounded-t-sm border-x border-t border-line" />
          </div>
          <ol className="m-0 grid list-none gap-2 p-3 sm:grid-cols-2 xl:grid-cols-4 xl:pt-0">
            {branches.map(({ label, text }, index) => {
              const [name, phase] = label.split(" · ", 2);
              return (
                <li
                  key={label}
                  className={`relative min-w-0 rounded-lg border bg-panel p-3 ${index === 0 ? "border-solar" : "border-line"}`}
                >
                  {branches.length === 4 && (index === 1 || index === 2) && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-3 left-1/2 hidden h-3 border-l border-line xl:block"
                    />
                  )}
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="grid size-8 shrink-0 place-items-center rounded-md border border-line text-solar">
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
        <div
          className={`grid min-w-0 gap-3 ${cash?.diagram && targets.length > 0 ? "xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]" : ""}`}
        >
          {cash?.diagram && (
            <figure className="m-0 min-w-0 rounded-xl border border-line bg-panel p-3 sm:p-4">
              <figcaption className="mb-3 flex items-center gap-2 text-sm font-semibold">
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
            <figure className="m-0 rounded-xl border border-line bg-panel p-3 sm:p-4">
              <figcaption className="mb-3 flex items-center gap-2 text-sm font-semibold">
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
    <main id="main" className="w-full min-w-0 px-3 py-4 sm:px-5 lg:px-6">
      <header className="border-b border-line pb-3">
        <p className="mb-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-2 font-semibold tracking-wider uppercase">
            <Icon name="wiki" /> {t("Company Wiki")}
            <span aria-hidden="true">/</span>
            {t("Private")}
          </span>
          {wiki && (
            <span>
              {t("Updated")}{" "}
              <time className="tabular-nums" dateTime={wiki.updated}>
                {wiki.updated}
              </time>
            </span>
          )}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
          {wiki?.title ?? t("Company Wiki")}
        </h1>
        {wiki && (
          <p className="mt-1.5 max-w-[100ch] text-sm leading-relaxed text-muted">{wiki.summary}</p>
        )}
      </header>
      {!wiki ? (
        <p className="py-8 text-sm text-muted">
          {t("The company wiki has not been published yet.")}
        </p>
      ) : (
        <WikiTabs
          label={t("Wiki sections")}
          items={[
            {
              value: "wiki-overview",
              label: (
                <span className="flex items-center gap-1.5">
                  <Icon name="overview" size={14} className="shrink-0" /> {t("Overview")}
                </span>
              ),
              content: (
                <>
                  <dl className="mt-2 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
                    {wiki.highlights.map(({ label, text }) => (
                      <div key={label} className="min-w-0 bg-panel p-3">
                        <dt className="text-xs font-semibold text-muted">{label}</dt>
                        <dd className="mt-1 text-sm leading-relaxed font-medium text-ink">
                          {text}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <StrategyOverview wiki={wiki} locale={locale} />
                  <WikiTabLink
                    target="business-system-visualizer"
                    className="mt-3 inline-flex items-center gap-2 rounded-md border border-line bg-panel px-3 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-solar"
                  >
                    <Icon name="board" size={16} />{" "}
                    {locale === "es" ? "Sistema del negocio" : "Business system"} →
                  </WikiTabLink>
                </>
              ),
            },
            {
              value: "business-system-visualizer",
              label: (
                <span className="flex items-center gap-1.5">
                  <Icon name="board" size={14} className="shrink-0" />{" "}
                  {locale === "es" ? "Sistema del negocio" : "Business system"}
                </span>
              ),
              content: <BusinessSystemVisualizer locale={locale} />,
            },
            ...wiki.sections.map(({ id, title, intro, rows, diagram }, index) => ({
              value: id,
              label: (
                <span className="flex items-center gap-1.5">
                  <Icon name={sectionIcons[id] ?? "wiki"} size={14} className="shrink-0" /> {title}
                </span>
              ),
              content: (
                <section
                  key={id}
                  id={id}
                  aria-labelledby={`${id}-title`}
                  className="min-w-0 pt-2 pb-5"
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
                  {diagram && (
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
                  <dl className="mt-4 divide-y divide-line border-y border-line">
                    {rows.map(({ label, text }) => (
                      <div
                        key={label}
                        className="grid gap-1 py-2.5 md:grid-cols-[minmax(0,11rem)_minmax(0,1fr)] md:gap-4"
                      >
                        <dt className="text-sm font-semibold wrap-anywhere">{label}</dt>
                        <dd className="m-0 text-sm leading-relaxed wrap-anywhere text-muted">
                          {text}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ),
            })),
          ]}
        />
      )}
    </main>
  );
}
