import { z } from "zod";

const line = z.string().trim().min(1).max(200);
const prose = z.string().trim().min(1).max(1400);
const row = z.object({ label: line, text: prose });
export const wikiSchema = z
  .object({
    updated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    title: line,
    summary: prose,
    highlights: z.array(row).min(1).max(4),
    sections: z
      .array(
        z.object({
          id: z.string().regex(/^[a-z][a-z0-9-]{1,36}$/),
          title: line,
          intro: prose,
          rows: z.array(row).min(1).max(16),
          diagram: z.object({ title: line, steps: z.array(row).min(2).max(6) }).optional(),
        }),
      )
      .min(2)
      .max(14),
  })
  .refine((wiki) => new Set(wiki.sections.map(({ id }) => id)).size === wiki.sections.length);
export type CompanyWiki = z.infer<typeof wikiSchema>;

export async function readPrivateWiki(
  requireOwner: () => Promise<unknown>,
  readSnapshot: () => string | undefined,
): Promise<CompanyWiki | null> {
  await requireOwner();
  const raw = readSnapshot();
  if (!raw || raw.length > 56000) return null;
  try {
    const result = wikiSchema.safeParse(JSON.parse(raw));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
