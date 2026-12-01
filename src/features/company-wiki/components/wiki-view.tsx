import { Icon } from "@/shared/ui/icon";
import { translator, type Locale } from "@/shared/i18n/index";
import type { CompanyWiki } from "../model";

export function WikiView({ wiki, locale }: { wiki: CompanyWiki | null; locale: Locale }) {
  const t = translator(locale);
  return (
    <main id="main" className="mx-auto w-full max-w-255 px-4 py-8 sm:px-6 lg:py-10">
      <header className="border-b border-line pb-7">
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
          <dl className="mt-6 grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-flow-col sm:auto-cols-fr">
            {wiki.highlights.map(({ label, text }) => (
              <div key={label} className="min-w-0 bg-panel p-4">
                <dt className="text-xs font-semibold text-muted">{label}</dt>
                <dd className="mt-1 text-sm leading-relaxed font-medium text-ink">{text}</dd>
              </div>
            ))}
          </dl>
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
                      className="-ml-2 block rounded-md px-2 py-1.5 text-sm wrap-anywhere text-muted underline-offset-4 hover:bg-[var(--theme-selected)] hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-solar"
                    >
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
