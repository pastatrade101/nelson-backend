import type { Request } from 'express';
import { supabase } from '../config/supabase';
import { rolePermissions, type PermissionKey } from '../config/permissions';
import { flushPublicCache } from '../middleware/cache.middleware';
import { forgetLanguages, previewAllLanguages } from '../middleware/locale.middleware';
import {
  SAFETY,
  cancelRun,
  coverageByType,
  estimateWork,
  liveRecord,
  liveRecords,
  planWork,
  runProgress,
  spendSoFar,
  submitRun,
  translateRecordNow,
  translationBudget,
  translationKeyConfigured,
  translationModel,
  type Mode
} from '../services/translation.service';
import { AppError, sendSuccess } from '../utils/api-response';
import { asyncHandler } from '../utils/async-handler';
import {
  ENTITY_LABELS,
  TRANSLATABLE,
  conformTranslation,
  coverageOf,
  isStoredLeaf,
  leafHash,
  leafState,
  sourceLeaves,
  type StoredFields
} from '../utils/translations';

const LANGUAGE_COLUMNS = 'code, name, native_name, locale, enabled, is_default, sort_order';

const readLanguages = async (onlyEnabled: boolean) => {
  let query = supabase.from('languages').select(LANGUAGE_COLUMNS).order('sort_order');
  if (onlyEnabled) query = query.eq('enabled', true);
  const { data, error } = await query;
  if (error) throw new AppError(`Could not read languages: ${error.message}`, 500);
  return data ?? [];
};

/** The other languages: every one but the default. */
const targetLanguages = async (): Promise<string[]> =>
  (await readLanguages(false)).filter((language) => !language.is_default).map((language) => String(language.code));

const assertLanguage = async (code: string): Promise<void> => {
  if (!(await targetLanguages()).includes(code)) throw new AppError('Unknown language.', 400);
};

// ── Who may do what, per kind of content ────────────────────────────────────

/** The permission family that already guards each kind of content in the CMS. */
const FAMILY: Record<string, string> = {
  tours: 'tours',
  itinerary_days: 'tours',
  tour_inclusions: 'tours',
  tour_exclusions: 'tours',
  tour_price_options: 'tours',
  tour_categories: 'categories',
  destinations: 'destinations',
  lodges: 'lodges',
  lodge_rooms: 'lodges',
  lodge_highlights: 'lodges',
  travel_styles: 'travel_styles',
  blog_posts: 'blog',
  faqs: 'faqs',
  activities: 'activities',
  homepage_sections: 'homepage',
  safety_topics: 'safety_topics',
  comparisons: 'comparisons',
  trip_points: 'trip_points',
  page_seo: 'page_seo',
  gallery_images: 'gallery',
  testimonials: 'testimonials'
};

const has = (req: Request, permission: string): boolean =>
  req.user?.role === 'super_admin' || Boolean(req.user && rolePermissions[req.user.role]?.includes(permission as PermissionKey));

/** Reading or writing a type's translations needs the same right as its English. */
const assertType = (req: Request, entityType: string, action: 'view' | 'update'): void => {
  if (!Object.hasOwn(TRANSLATABLE, entityType)) throw new AppError('This content type is not translated.', 400);
  const family = FAMILY[entityType];
  const needed = action === 'update' && family === 'gallery' ? 'gallery.upload' : `${family}.${action}`;
  if (!family || !has(req, needed)) throw new AppError('You do not have permission to translate this content.', 403);
};

// ── Public ──────────────────────────────────────────────────────────────────

/** The languages a visitor can pick. A failure is a 500 (never cached), not an empty list. */
export const listPublicLanguages = asyncHandler(async (_req, res) => {
  if (previewAllLanguages()) {
    const languages = (await readLanguages(false)).map((language) => ({ ...language, enabled: true }));
    return sendSuccess(res, 'Languages (local preview: all shown).', languages);
  }
  const languages = await readLanguages(true);
  return sendSuccess(res, 'Languages.', languages);
});

// ── Overview ────────────────────────────────────────────────────────────────

export const getOverview = asyncHandler(async (req, res) => {
  const [languages, spend] = await Promise.all([readLanguages(false), spendSoFar()]);
  return sendSuccess(res, 'Translation overview.', {
    languages,
    spend,
    model: translationModel(),
    key_configured: translationKeyConfigured(),
    entity_types: Object.keys(TRANSLATABLE)
      .filter((type) => has(req, `${FAMILY[type]}.view`))
      .map((type) => ({ type, label: ENTITY_LABELS[type] ?? type }))
  });
});

/** Reads every live record, so the CMS asks for it on demand. */
export const getCoverage = asyncHandler(async (_req, res) => {
  const coverage = await coverageByType(await targetLanguages());
  return sendSuccess(res, 'Translation coverage.', coverage);
});

export const updateLanguage = asyncHandler(async (req, res) => {
  const code = String(req.params.code);
  const { data: current, error: readError } = await supabase.from('languages').select(LANGUAGE_COLUMNS).eq('code', code).maybeSingle();
  if (readError) throw new AppError(`Could not read the language: ${readError.message}`, 500);
  if (!current) throw new AppError('Unknown language.', 404);
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (typeof req.body.enabled === 'boolean') {
    if (current.is_default && !req.body.enabled) throw new AppError('The main language cannot be switched off.', 400);
    patch.enabled = req.body.enabled;
  }
  if (Number.isInteger(req.body.sort_order)) patch.sort_order = req.body.sort_order;
  const { data, error } = await supabase.from('languages').update(patch).eq('code', code).select(LANGUAGE_COLUMNS).single();
  if (error) throw new AppError(`Could not update the language: ${error.message}`, 500);
  forgetLanguages();
  flushPublicCache();
  return sendSuccess(res, 'Language updated.', data);
});

// ── Bulk runs ───────────────────────────────────────────────────────────────

type RunBody = { languages: string[]; entity_types: string[]; mode: Mode };

const checkRunBody = async (body: RunBody): Promise<RunBody> => {
  const targets = await targetLanguages();
  const languages = [...new Set(body.languages)].filter((code) => targets.includes(code));
  const entityTypes = [...new Set(body.entity_types)].filter((type) => Object.hasOwn(TRANSLATABLE, type));
  if (!languages.length) throw new AppError('Choose at least one language.', 400);
  if (!entityTypes.length) throw new AppError('Choose at least one kind of content.', 400);
  return { languages, entity_types: entityTypes, mode: body.mode };
};

/** Free: counts what a run would send and what it should cost. */
export const estimateRun = asyncHandler(async (req, res) => {
  const body = await checkRunBody(req.body as RunBody);
  const requests = await planWork(body.entity_types, body.languages, body.mode);
  const model = translationModel();
  const estimate = estimateWork(model, requests, true);
  const spend = await spendSoFar();
  return sendSuccess(res, 'Estimate.', {
    model,
    estimate,
    spend,
    affordable: estimate.cost_usd * SAFETY <= spend.remaining_usd,
    key_configured: translationKeyConfigured()
  });
});

export const createRun = asyncHandler(async (req, res) => {
  const body = await checkRunBody(req.body as RunBody);
  const result = await submitRun(body.entity_types, body.languages, body.mode, req.user?.sub ?? null);
  return sendSuccess(res, 'Translation started. Most runs finish within an hour.', result, 201);
});

export const listRuns = asyncHandler(async (_req, res) => {
  const { data, error } = await supabase
    .from('translation_runs')
    .select('id, kind, model, status, languages, entity_types, request_count, succeeded, failed, input_tokens, output_tokens, estimate_usd, cost_usd, error, created_at, ended_at')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new AppError(`Could not read runs: ${error.message}`, 500);
  return sendSuccess(res, 'Translation runs.', { runs: data ?? [], spend: await spendSoFar(), budget_usd: translationBudget() });
});

/** A run and its progress. Read-only: finished batches are saved by the server's own timer. */
export const getRun = asyncHandler(async (req, res) => {
  return sendSuccess(res, 'Translation run.', await runProgress(String(req.params.id)));
});

export const stopRun = asyncHandler(async (req, res) => {
  await cancelRun(String(req.params.id));
  return sendSuccess(res, 'Stopping. Anything already translated is still saved when the run ends.');
});

// ── One record ──────────────────────────────────────────────────────────────

const recordName = (record: Record<string, unknown>): string =>
  String(record.title ?? record.name ?? record.question ?? record.hero_title ?? record.page_key ?? record.section_key ?? record.slug ?? record.client_name ?? '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

const storedRows = async (entityType: string, ids: string[]): Promise<Map<string, Map<string, unknown>>> => {
  const out = new Map<string, Map<string, unknown>>();
  for (let from = 0; from < ids.length; from += 150) {
    const { data, error } = await supabase
      .from('content_translations')
      .select('entity_id, language_code, fields')
      .eq('entity_type', entityType)
      .in('entity_id', ids.slice(from, from + 150));
    if (error) throw new AppError(`Could not read translations: ${error.message}`, 500);
    for (const row of data ?? []) {
      const byLanguage = out.get(String(row.entity_id)) ?? new Map<string, unknown>();
      byLanguage.set(String(row.language_code), row.fields);
      out.set(String(row.entity_id), byLanguage);
    }
  }
  return out;
};

/** The live records of one type, each with how much of it is translated per language. */
export const listRecords = asyncHandler(async (req, res) => {
  const entityType = String(req.params.type);
  assertType(req, entityType, 'view');
  const [records, languages] = await Promise.all([liveRecords(entityType), targetLanguages()]);
  const stored = await storedRows(entityType, records.map((record) => String(record.id)));
  const items = records.map((record) => {
    const leaves = sourceLeaves(entityType, record);
    const held = stored.get(String(record.id));
    return {
      id: record.id,
      name: recordName(record),
      coverage: Object.fromEntries(languages.map((code) => [code, coverageOf(leaves, held?.get(code))]))
    };
  });
  items.sort((a, b) => a.name.localeCompare(b.name));
  return sendSuccess(res, 'Records.', { type: entityType, label: ENTITY_LABELS[entityType] ?? entityType, items });
});

/** A published record, or 404: drafts and deleted rows are not translated. */
const loadRecord = async (entityType: string, id: string): Promise<Record<string, unknown>> => {
  const record = await liveRecord(entityType, id);
  if (!record) throw new AppError('Only a published record is translated.', 404);
  return record;
};

/**
 * One record: its English, piece by piece, with the hash of each piece (sent
 * back when saving, so an edit made against older English is caught), and
 * each language's text with its state.
 */
export const getRecord = asyncHandler(async (req, res) => {
  const entityType = String(req.params.type);
  assertType(req, entityType, 'view');
  const record = await loadRecord(entityType, String(req.params.id));
  const languages = await targetLanguages();
  const held = (await storedRows(entityType, [String(record.id)])).get(String(record.id));
  const leaves = sourceLeaves(entityType, record);
  const fields = Object.entries(leaves).map(([path, english]) => ({
    path,
    english,
    hash: leafHash(english),
    html: /<[a-z][^>]*>/i.test(english),
    translations: Object.fromEntries(
      languages.map((code) => {
        const stored = (held?.get(code) ?? {}) as Record<string, unknown>;
        const leaf = stored[path];
        return [
          code,
          {
            text: isStoredLeaf(leaf) ? leaf[1] : '',
            state: leafState(english, leaf),
            by_person: isStoredLeaf(leaf) && leaf[2] === 1
          }
        ];
      })
    )
  }));
  return sendSuccess(res, 'Record translations.', {
    type: entityType,
    label: ENTITY_LABELS[entityType] ?? entityType,
    id: record.id,
    name: recordName(record),
    fields
  });
});

/**
 * Saves what a person wrote for one record in one language. Each field comes
 * with the hash of the English it was written against: if the English has
 * changed since, the save is refused so nothing stale is marked current. HTML
 * must keep the English tags, exactly as machine text must. A field sent
 * empty is removed, so the page shows English there.
 */
export const saveRecord = asyncHandler(async (req, res) => {
  const entityType = String(req.params.type);
  const language = String(req.params.language);
  assertType(req, entityType, 'update');
  await assertLanguage(language);
  const record = await loadRecord(entityType, String(req.params.id));
  const leaves = sourceLeaves(entityType, record);
  const edits = req.body.fields as Record<string, { text: string | null; hash: string }>;

  const { data: current, error: readError } = await supabase
    .from('content_translations')
    .select('fields')
    .eq('entity_type', entityType)
    .eq('entity_id', record.id)
    .eq('language_code', language)
    .maybeSingle();
  if (readError) throw new AppError(`Could not read the translation: ${readError.message}`, 500);
  const fields: StoredFields = {};
  for (const [path, leaf] of Object.entries((current?.fields ?? {}) as Record<string, unknown>)) {
    if (Object.hasOwn(leaves, path) && isStoredLeaf(leaf)) fields[path] = leaf;
  }
  const problems: string[] = [];
  for (const [path, edit] of Object.entries(edits)) {
    if (!Object.hasOwn(leaves, path)) throw new AppError(`"${path}" is not a translatable field of this record.`, 400);
    const hash = leafHash(leaves[path]);
    if (edit.hash !== hash) {
      problems.push(`${path}: the English changed since this was opened`);
      continue;
    }
    const text = edit.text?.trim() ?? '';
    if (!text) {
      delete fields[path];
      continue;
    }
    const conformed = conformTranslation(leaves[path], text);
    if (!conformed) {
      problems.push(`${path}: keep the same formatting (links, bold, lists) as the English`);
      continue;
    }
    fields[path] = [hash, conformed, 1];
  }
  if (problems.length) throw new AppError(`Not saved. ${problems.join('; ')}.`, 409, problems);

  const { error } = await supabase.from('content_translations').upsert(
    {
      entity_type: entityType,
      entity_id: record.id,
      language_code: language,
      fields,
      status: 'published',
      updated_by: req.user?.sub ?? null,
      updated_at: new Date().toISOString()
    },
    { onConflict: 'entity_type,entity_id,language_code' }
  );
  if (error) throw new AppError(`Could not save the translation: ${error.message}`, 500);
  flushPublicCache();
  return sendSuccess(res, 'Translation saved.', { coverage: coverageOf(leaves, fields) });
});

/** Translates one record into one language now (full price, a few cents at most). */
export const translateRecord = asyncHandler(async (req, res) => {
  const entityType = String(req.params.type);
  const language = String(req.params.language);
  assertType(req, entityType, 'update');
  await assertLanguage(language);
  const mode = (req.body?.mode ?? 'outdated') as Mode;
  const result = await translateRecordNow(entityType, String(req.params.id), language, mode, req.user?.sub ?? null);
  return sendSuccess(res, result.saved ? 'Translated.' : 'Nothing needed translating.', result);
});
