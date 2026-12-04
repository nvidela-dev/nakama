import type { ResumeMatch } from "../resume-match";
import type { createTranslator } from "@/shared/i18n/translate";

export function ResumeMeter({
  match,
  t,
}: {
  match: ResumeMatch;
  t: ReturnType<typeof createTranslator>;
}) {
  if (match.status !== "scored") {
    return (
      <span className="text-xs text-muted">
        {t(match.status === "no-profile" ? "Résumé unavailable" : "No recognized job skills")}
      </span>
    );
  }
  const coverage = t("{matched} of {total} listed skills", {
    matched: match.matched.length,
    total: match.total,
  });
  return (
    <details className="max-w-64">
      <summary className="cursor-pointer rounded whitespace-nowrap text-xs">
        <span className="inline-flex items-center gap-1.5 align-middle">
          <span className="font-semibold tabular-nums">{match.percent}%</span>
          <span
            role="meter"
            aria-label={t("Résumé match")}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={match.percent}
            aria-valuetext={coverage}
            className="block h-1.5 w-12 shrink-0 overflow-hidden rounded-full border border-line bg-panel"
          >
            <span className="block h-full bg-teal-600" style={{ width: `${match.percent}%` }} />
          </span>
          <small
            className="whitespace-nowrap text-[0.6875rem] leading-none tabular-nums text-muted"
            title={coverage}
            aria-hidden="true"
          >
            {match.matched.length}/{match.total}
          </small>
        </span>
      </summary>
      <p className="mt-2 text-xs text-muted">
        {t("Compares skills identified in the job title and saved requirements.")}
      </p>
      <dl className="mt-2 grid gap-1 text-xs">
        <dt className="font-semibold">{t("On your résumé")}</dt>
        <dd>{match.matched.join(", ") || t("None")}</dd>
        <dt className="font-semibold">{t("Not listed on your résumé")}</dt>
        <dd>{match.missing.join(", ") || t("None")}</dd>
      </dl>
    </details>
  );
}
