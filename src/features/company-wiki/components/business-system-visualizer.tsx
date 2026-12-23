import { translator, type Locale } from "@/shared/i18n/index";
import { useId } from "react";
import { DataPlot } from "@/shared/ui/data-plot";

type Label = string;
const stocks = {
  directory: "Business directory",
  open: "Open prospects",
  clients: "Active clients",
  backlog: "Committed work",
  delivered: "Delivered work",
  ar: "Receivables · USD",
  cash: "Business cash · USD",
  catalogue: "Reusable catalogue",
  capability: "Sales capability",
  ideas: "Candidate ideas",
};
type Stock = keyof typeof stocks;
const units: Record<Stock, Label> = {
  directory: "businesses",
  open: "opportunities",
  clients: "unique clients",
  backlog: "jobs",
  delivered: "jobs · cumulative",
  ar: "unpaid invoices",
  cash: "received, less outflows",
  catalogue: "validated pieces",
  capability: "qualitative",
  ideas: "evidence-backed candidates",
};
const text = (value: Label, locale: Locale) => translator(locale)(value);
type Point = readonly [number, number];
function StockBox({ name, at, locale }: { name: Stock; at: Point; locale: Locale }) {
  return (
    <g transform={`translate(${at[0]} ${at[1]})`}>
      <rect
        width="194"
        height="62"
        rx="6"
        fill="var(--theme-panel, transparent)"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <text x="97" y="25" textAnchor="middle" fontSize="13" fontWeight="600" fill="currentColor">
        {text(stocks[name], locale)}
      </text>
      <text x="97" y="43" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".65">
        {text(units[name], locale)}
      </text>
    </g>
  );
}
function Flow({
  x,
  y,
  caption,
  locale,
  delay = false,
}: {
  x: number;
  y: number;
  caption: Label;
  locale: Locale;
  delay?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M-10 -7 L10 7 L10 -7 L-10 7 Z"
        fill="var(--theme-panel, transparent)"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      {delay && <path d="M-21 -12 v24 M-17 -12 v24" stroke="currentColor" strokeWidth="1.5" />}
      <text x="0" y="-16" fill="currentColor" textAnchor="middle" fontSize="11">
        {text(caption, locale)}
      </text>
    </g>
  );
}
function Path({
  d,
  marker,
  influence = false,
}: {
  d: string;
  marker: string;
  influence?: boolean;
}) {
  return (
    <path
      d={d}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeDasharray={influence ? "5 4" : undefined}
      markerEnd={`url(#${marker})`}
    />
  );
}
const loopData = [
  {
    key: "R1",
    title: "Sales capability",
    nodes: ["Deliveries", "Evidence & skill", "Win rate", "Delivery rate"],
    signs: ["+", "+", "+", "+"],
    note: "Only if capacity allows",
  },
  {
    key: "R2",
    title: "Reuse",
    nodes: ["Deliveries", "Reusable catalogue", "Hours / job", "Delivery rate"],
    signs: ["+", "−", "−", "+"],
    note: "Compatible jobs only · delay",
  },
  {
    key: "B1",
    title: "Capacity",
    nodes: ["Work committed", "Capacity pressure", "New commitments", "Work inflow"],
    signs: ["+", "−", "+", "+"],
    note: "Intake rule · hypothesis",
  },
  {
    key: "R3?",
    title: "Confidence",
    nodes: ["Progress", "Useful signals", "Confidence", "Follow-through"],
    signs: ["+", "+", "+", "+"],
    note: "Qualitative hypothesis",
  },
] as const;
function Loop({ loop, locale }: { loop: (typeof loopData)[number]; locale: Locale }) {
  const id = useId();
  const points: Point[] = [
    [8, 10],
    [222, 10],
    [222, 112],
    [8, 112],
  ];
  const paths = ["M168 34 H222", "M302 58 V112", "M222 136 H168", "M88 112 V58"];
  const marks: Point[] = [
    [195, 25],
    [316, 85],
    [195, 127],
    [74, 85],
  ];
  return (
    <figure className="m-0 rounded-lg border border-line bg-panel p-3">
      <figcaption className="flex items-center justify-between text-xs font-semibold">
        <span>{text(loop.title, locale)}</span>
        <span className="font-mono text-solar">{loop.key}</span>
      </figcaption>
      <p className="sr-only">
        {loop.nodes.map((n, i) => `${text(n, locale)} ${loop.signs[i]}`).join(" → ")} →{" "}
        {text(loop.nodes[0], locale)}
      </p>
      <DataPlot viewBox="0 0 390 170" className="w-full">
        <defs>
          <marker id={id} markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
            <path d="M0 0 6 3 0 6" fill="none" stroke="currentColor" />
          </marker>
        </defs>
        {paths.map((d, i) => (
          <g key={d}>
            <Path d={d} marker={id} influence />
            <text
              x={marks[i]?.[0] ?? 0}
              y={marks[i]?.[1] ?? 0}
              fontSize="14"
              fontWeight="600"
              textAnchor="middle"
              fill="currentColor"
            >
              {loop.signs[i]}
            </text>
          </g>
        ))}
        {loop.nodes.map((n, i) => (
          <g key={n} transform={`translate(${points[i]?.[0] ?? 0} ${points[i]?.[1] ?? 0})`}>
            <rect width="160" height="48" rx="5" fill="none" stroke="currentColor" />
            <text x="80" y="28" textAnchor="middle" fill="currentColor" fontSize="11">
              {text(n, locale)}
            </text>
          </g>
        ))}
        <text x="195" y="88" textAnchor="middle" fill="currentColor" fontSize="14" fontWeight="600">
          {loop.key} ↻
        </text>
      </DataPlot>
      <p className="m-0 text-[11px] text-muted">{text(loop.note, locale)}</p>
    </figure>
  );
}
export function BusinessSystemVisualizer({ locale }: { locale: Locale }) {
  const marker = useId();
  const t = translator(locale);
  return (
    <section
      id="business-system-visualizer"
      className="min-w-0 space-y-3 pt-2 pb-5"
      aria-label={t("Business system")}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="m-0 text-lg font-semibold">{t("Business system")}</h2>
        <a
          href="https://linear.app/ahab/issue/AHB-324"
          target="_blank"
          rel="noreferrer"
          className="text-xs text-muted underline"
        >
          AHB-324 ↗
        </a>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label={t("Legend")}>
        <span>▭ {t("Stock")}</span>
        <span>──⋈──▶ {t("Flow")}</span>
        <span>┄┄▶ +/− {t("Influence")}</span>
        <span>∥ {t("Delay")}</span>
        <span>R ↻ {t("Reinforcing")}</span>
        <span>B ↻ {t("Balancing")}</span>
      </div>
      <figure
        className="m-0 overflow-x-auto rounded-lg border border-line bg-panel p-2"
        tabIndex={0}
        aria-label={t("Stock and flow diagram, scroll horizontally to explore")}
      >
        <p className="sr-only">
          {t(
            "Qualify businesses into open prospects. Winning adds committed work and new or reactivated clients. Delivery reduces committed work and increases delivered work. Invoicing adds unpaid receivables; collection reduces receivables and adds cash. Direct or advance payments may add cash before delivery. Delivery produces sales evidence and reusable pieces; these feed independent ideas that can be tested or discarded.",
          )}
        </p>
        <DataPlot
          viewBox="0 0 1330 600"
          className="block min-w-[1090px] w-full text-ink"
          aria-label={t(
            "Directory to prospect, commitment, delivery, invoices, payment and business cash; evidence leads to reuse and candidate ideas",
          )}
        >
          <defs>
            <marker id={marker} markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
              <path d="M0 0 6 3 0 6" fill="none" stroke="currentColor" />
            </marker>
          </defs>
          <text x="15" y="23" fontSize="12" fill="currentColor" fontWeight="600">
            {t("01 · Consultancy")}
          </text>
          <StockBox name="directory" at={[15, 45]} locale={locale} />
          <StockBox name="open" at={[325, 45]} locale={locale} />
          <StockBox name="backlog" at={[635, 45]} locale={locale} />
          <StockBox name="delivered" at={[945, 45]} locale={locale} />
          <Path d="M209 76 H325" marker={marker} influence />
          <Flow x={267} y={76} caption={"Qualify"} locale={locale} />
          <Path d="M519 76 H635" marker={marker} />
          <Flow x={577} y={76} caption={"Win"} locale={locale} delay />
          <Path d="M829 76 H945" marker={marker} />
          <Flow x={887} y={76} caption={"Deliver"} locale={locale} delay />
          <StockBox name="clients" at={[480, 173]} locale={locale} />
          <Path d="M577 84 V173" marker={marker} />
          <text x="590" y="144" fontSize="10" fill="currentColor">
            {t("new / reactivated")}
          </text>
          <StockBox name="ar" at={[945, 173]} locale={locale} />
          <Path d="M1042 107 V173" marker={marker} influence />
          <Flow x={1042} y={144} caption={"Invoice"} locale={locale} />
          <StockBox name="cash" at={[945, 303]} locale={locale} />
          <Path d="M1042 235 V303" marker={marker} />
          <Flow x={1042} y={270} caption={"Collect"} locale={locale} delay />
          <Path d="M945 334 H829" marker={marker} />
          <Flow x={887} y={334} caption={"Costs / tests"} locale={locale} />
          <Path d="M1276 334 H1139" marker={marker} />
          <Flow x={1208} y={334} caption={"Direct / advance"} locale={locale} />
          <path
            d="M1276 334 C1265 319 1281 312 1290 319 C1303 306 1320 318 1316 332 C1325 344 1306 352 1294 343 C1281 351 1265 342 1276 334 Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <StockBox name="capability" at={[325, 303]} locale={locale} />
          <Path d="M999 107 V120 H422 V303" marker={marker} influence />
          <text x="730" y="116" fontSize="11" fill="currentColor">
            {t("+ evidence / learning")}
          </text>
          <Path d="M422 303 V265 H577 V86" marker={marker} influence />
          <text x="438" y="258" fontSize="11" fill="currentColor">
            R1 +
          </text>
          <StockBox name="catalogue" at={[635, 303]} locale={locale} />
          <Path d="M1075 107 V127 H732 V303" marker={marker} influence />
          <Flow x={732} y={270} caption={"Validate"} locale={locale} delay />
          <Path d="M732 303 V250 H887 V86" marker={marker} influence />
          <text x="743" y="245" fontSize="11" fill="currentColor">
            R2 +
          </text>
          <Path d="M680 45 V31 H577 V67" marker={marker} influence />
          <text x="625" y="25" fontSize="10" fill="currentColor">
            B1 −
          </text>
          <line x1="15" y1="399" x2="1320" y2="399" stroke="currentColor" opacity=".28" />
          <text x="15" y="430" fontSize="12" fontWeight="600" fill="currentColor">
            {t("02 · Independent ideas")}
          </text>
          <StockBox name="ideas" at={[635, 470]} locale={locale} />
          <Path d="M732 365 V470" marker={marker} influence />
          <Flow x={732} y={435} caption={"Capture evidence"} locale={locale} />
          <Path d="M422 365 V450 H635" marker={marker} influence />
          <text x="465" y="445" fontSize="10" fill="currentColor">
            +
          </text>
          <Path d="M829 501 H945" marker={marker} />
          <Flow x={887} y={501} caption={"Test / discard"} locale={locale} />
          <Path d="M1042 365 V470 H945" marker={marker} influence />
          <text x="1050" y="419" fontSize="10" fill="currentColor">
            {t("available cash")}
          </text>
          <g transform="translate(945 470)">
            <rect width="194" height="62" rx="31" fill="none" stroke="currentColor" />
            <text x="97" y="25" textAnchor="middle" fontSize="12" fill="currentColor">
              {t("Continue · change · stop")}
            </text>
            <text x="97" y="43" textAnchor="middle" fontSize="10" fill="currentColor" opacity=".65">
              {t("bounded experiment")}
            </text>
          </g>
          <text x="15" y="560" fontSize="11" fill="currentColor" opacity=".7">
            {t("No measured balances or durations · qualitative relationships only")}
          </text>
        </DataPlot>
      </figure>
      <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-4">
        {loopData.map((loop) => (
          <Loop key={loop.key} loop={loop} locale={locale} />
        ))}
      </div>
    </section>
  );
}
