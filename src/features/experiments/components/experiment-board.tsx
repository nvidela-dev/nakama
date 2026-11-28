import { IterationStageValues } from "@/shared/contracts/database.generated";
import { useT } from "@/shared/i18n/provider";
import { Button } from "@/shared/ui/button";
import { iterationStages } from "../iteration";
import type { Experiment } from "../model";

export function ExperimentBoard({
  experiments,
  disabled,
  onOpen,
}: {
  experiments: Experiment[];
  disabled: boolean;
  onOpen: (id: string) => void;
}) {
  const t = useT();
  return (
    <section
      aria-label={t("Experiment board")}
      className="grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-5"
    >
      {IterationStageValues.map((stage) => {
        const cards = experiments.filter((e) => e.stage === stage);
        const label = t(iterationStages[stage]);
        return (
          <section
            key={stage}
            aria-label={label}
            className="min-w-0 rounded-lg border border-line bg-panel p-3"
          >
            <h3 className="mb-2 flex items-baseline justify-between gap-2 text-sm font-semibold">
              {label}
              <span className="text-muted tabular-nums">{cards.length}</span>
            </h3>
            <div className="grid gap-2">
              {cards.map((card) => (
                <Button
                  key={card.id}
                  variant="secondary"
                  disabled={disabled}
                  className="h-auto! min-h-11 w-full justify-start! whitespace-normal! py-2! text-start [&>span]:min-w-0 [&>span]:wrap-anywhere"
                  onClick={() => onOpen(card.id)}
                >
                  {card.plans.at(-1)?.definition.claim}
                </Button>
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}
