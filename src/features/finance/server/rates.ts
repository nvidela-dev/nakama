import { z } from "zod";
import type { Queryable } from "@/server/database/database";
import { queryRows } from "@/server/database/query";

const endpoint = "https://cotizaciones.bcu.gub.uy/wscotizaciones/servlet/awsbcucotizaciones";
export const quote = z.object({
  date: z.iso.date(),
  rate: z.string().regex(/^[1-9]\d{0,4}\.\d{6}$/),
});
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export function monthEnd(month: string) {
  const d = new Date(monthKey.parse(month) + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 1, 0);
  return d.toISOString().slice(0, 10);
}

// Read only the fixed set of scalar elements from BCU's published SOAP response.
// No general-purpose XML evaluation or external entity resolution.
export function parseQuotes(xml: string, month: string) {
  const invalid = () => new Error("Invalid BCU quotation response");
  if (
    !/<codigoerror>0<\/codigoerror>/.test(xml) ||
    !/<status>1<\/status>/.test(xml) ||
    !xml.trim().endsWith("</SOAP-ENV:Envelope>")
  )
    throw invalid();
  const rows = Array.from(
    xml.matchAll(/<datoscotizaciones\.dato\b[^>]*>([\s\S]+?)<\/datoscotizaciones\.dato>/g),
    (match) => {
      const data = match[1]!;
      const tag = (key: string) => new RegExp("<" + key + ">([^<]+)</" + key + ">").exec(data)?.[1];
      const row = quote.safeParse({ date: tag("Fecha"), rate: tag("TCC") });
      if (
        !row.success ||
        !row.data.date.startsWith(month + "-") ||
        tag("Moneda") !== "2222" ||
        tag("CodigoISO") !== "USD"
      )
        throw invalid();
      return row.data;
    },
  );
  if (!rows.length || rows.length > 31 || new Set(rows.map((r) => r.date)).size !== rows.length)
    throw invalid();
  return rows;
}

// Requests are whole public calendar months. No account, owner, categories or spending leave Nakama.
export async function bcuMonth(month: string) {
  const end = monthEnd(month);
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: {
      "Content-Type": "text/xml;charset=UTF-8",
      SOAPAction: '"Cotizaaction/AWSBCUCOTIZACIONES.Execute"',
    },
    body: `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:cot="Cotiza"><soapenv:Body>
    <cot:wsbcucotizaciones.Execute><cot:Entrada><cot:Moneda><cot:item>2222</cot:item></cot:Moneda>
    <cot:FechaDesde>${month}-01</cot:FechaDesde><cot:FechaHasta>${end}</cot:FechaHasta><cot:Grupo>0</cot:Grupo>
    </cot:Entrada></cot:wsbcucotizaciones.Execute></soapenv:Body></soapenv:Envelope>`,
  });
  if (!response.ok) throw new Error("BCU unavailable");
  return parseQuotes(await response.text(), month);
}

export async function syncRates(db: Queryable, months: string[], load = bcuMonth) {
  const done = await queryRows(
    db,
    z.object({ month: monthKey }),
    `SELECT DISTINCT to_char(quoted_on,'YYYY-MM') AS month
    FROM nakama_finance.bcu_usd WHERE fetched_at AT TIME ZONE 'America/Montevideo'
      >=date_trunc('month',quoted_on::timestamp) + interval '1 month'`,
  );
  const cached = new Set(done.map((row) => row.month));
  let failed = 0;
  for (const month of new Set(months)) {
    if (cached.has(month)) continue;
    let rows;
    try {
      rows = await load(month);
    } catch {
      failed++;
      continue;
    }
    await db.query(
      `INSERT INTO nakama_finance.bcu_usd(quoted_on,uyu_per_usd)
        SELECT date,rate FROM jsonb_to_recordset($1) AS r(date date,rate numeric)
        ON CONFLICT(quoted_on) DO NOTHING`,
      [JSON.stringify(rows)],
    );
  }
  return failed;
}

export function quoteMonths(dates: string[]) {
  return [
    ...new Set(
      dates.flatMap((day) => [
        new Date(Date.parse(day) - 7 * 86400000).toISOString().slice(0, 7),
        day.slice(0, 7),
      ]),
    ),
  ].sort();
}
