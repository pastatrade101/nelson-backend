import { z } from 'zod';

const code = z.string().regex(/^[a-z]{2}$/);
const mode = z.enum(['missing', 'outdated', 'all']).default('outdated');

export const translationRunSchema = z.object({
  languages: z.array(code).min(1).max(10).transform((list) => [...new Set(list)]),
  entity_types: z.array(z.string().regex(/^[a-z_]{2,40}$/)).min(1).max(40).transform((list) => [...new Set(list)]),
  mode
});

export const languageUpdateSchema = z
  .object({
    enabled: z.boolean().optional(),
    sort_order: z.number().int().min(0).max(100).optional()
  })
  .strict();

export const recordSaveSchema = z.object({
  fields: z.record(
    z.string().regex(/^[A-Za-z0-9_.-]{1,300}$/),
    // The hash of the English the person translated, from GET /records/:type/:id.
    z.object({ text: z.string().max(60000).nullable(), hash: z.string().regex(/^[0-9a-f]{12}$/) })
  )
});

export const recordTranslateSchema = z.object({ mode }).default({ mode: 'outdated' });

export const typeParams = z.object({ type: z.string().regex(/^[a-z_]{2,40}$/) });
export const recordParams = typeParams.extend({ id: z.string().uuid() });
export const recordLanguageParams = recordParams.extend({ language: code });
export const runParams = z.object({ id: z.string().uuid() });
export const languageParams = z.object({ code });
