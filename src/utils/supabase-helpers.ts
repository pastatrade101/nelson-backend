import type { Request, Response } from 'express';
import { supabase } from '../config/supabase';
import { safeAudit } from '../services/audit.service';
import { repointAfterSlugChange } from '../services/internal-links.service';
import { createUniqueSlug } from '../services/slug.service';
import { AppError, sendSuccess } from './api-response';
import { cleanSearch, getPagination, getQueryString, paginationMeta } from './query';

type ListOptions = {
  table: string;
  select?: string;
  searchColumns?: string[];
  statusColumn?: string;
  defaultStatus?: string;
  softDelete?: boolean;
  orderBy?: string;
  ascending?: boolean;
  filters?: string[];
  /**
   * Columns holding a text[] where the query value is one element, matched with
   * containment rather than equality (e.g. `?country=Kenya` against a tour whose
   * countries are ['Kenya','Tanzania']). Equality would miss every multi-value row.
   */
  arrayFilters?: { param: string; column: string }[];
  /** Unique column to order by after `orderBy`, for stable paging (e.g. 'id'). */
  tieBreaker?: string;
  /** Enrich the page of rows in place before it is sent (e.g. resolve labels). */
  afterFetch?: (items: Array<Record<string, unknown>>) => Promise<void>;
};

// Image columns (per table) whose URLs may have a web-optimized thumbnail in
// media_library. For these, we attach `<column>_thumbnail` so public cards can
// load the small webp instead of the full-size original. Only columns the cards
// actually use are listed (keeps the payload + lookup lean).
const THUMBNAIL_COLUMNS: Record<string, string[]> = {
  tours: ['main_image_url'],
  destinations: ['main_image_url', 'image_url', 'banner_image_url'],
  lodges: ['image_url', 'hero_image_url'],
  blog_posts: ['featured_image_url'],
  testimonials: ['client_image_url'],
  specialists: ['photo_url', 'photo']
};

// Attach `<column>_thumbnail` to rows in place when a media_library thumbnail
// exists for that image URL. Non-fatal: any failure just leaves the originals.
export const attachThumbnails = async (table: string, rows: Array<Record<string, unknown>>) => {
  const columns = THUMBNAIL_COLUMNS[table];
  if (!columns?.length || !rows.length) return;

  const urls = new Set<string>();
  for (const row of rows) {
    for (const column of columns) {
      const value = row[column];
      if (typeof value === 'string' && value) urls.add(value);
    }
  }
  if (!urls.size) return;

  const { data } = await supabase
    .from('media_library')
    .select('file_url, thumbnail_url')
    .in('file_url', [...urls])
    .not('thumbnail_url', 'is', null);

  if (!data?.length) return;

  const map = new Map<string, string>();
  for (const item of data as Array<{ file_url: string; thumbnail_url: string }>) {
    map.set(item.file_url, item.thumbnail_url);
  }

  for (const row of rows) {
    for (const column of columns) {
      const value = row[column];
      if (typeof value === 'string' && map.has(value)) row[`${column}_thumbnail`] = map.get(value);
    }
  }
};

export const listRecords = async (req: Request, res: Response, options: ListOptions) => {
  const { page, limit, from, to } = getPagination(req.query);
  const search = cleanSearch(getQueryString(req.query, 'search'));
  const status = getQueryString(req.query, 'status');

  let query = supabase
    .from(options.table)
    .select(options.select ?? '*', { count: 'exact' })
    .order(options.orderBy ?? 'created_at', { ascending: options.ascending ?? false });
  // A unique second key, so rows tied on the first (sort_order 0 is common)
  // come back in one fixed order and consecutive pages can't overlap or skip.
  if (options.tieBreaker) query = query.order(options.tieBreaker, { ascending: true });

  if (options.softDelete ?? true) query = query.is('deleted_at', null);
  if (search && options.searchColumns?.length) {
    query = query.or(options.searchColumns.map((column) => `${column}.ilike.%${search}%`).join(','));
  }

  if (options.statusColumn) {
    if (status && status !== 'all') query = query.eq(options.statusColumn, status);
    else if (!status && options.defaultStatus) query = query.eq(options.statusColumn, options.defaultStatus);
  }

  for (const filter of options.filters ?? []) {
    const value = getQueryString(req.query, filter);
    if (!value || value === 'all') continue;
    // "null" filters to rows where the column IS NULL (e.g. general, unattached
    // FAQs); any other value is an exact match.
    query = value === 'null' ? query.is(filter, null) : query.eq(filter, value);
  }

  for (const { param, column } of options.arrayFilters ?? []) {
    const value = getQueryString(req.query, param);
    if (!value || value === 'all') continue;
    query = query.contains(column, [value]);
  }

  const { data, error, count } = await query.range(from, to);
  if (error) throw new AppError(`Unable to fetch ${options.table}.`, 500, [error]);

  const items = (data ?? []) as unknown as Array<Record<string, unknown>>;
  await attachThumbnails(options.table, items);
  if (options.afterFetch) await options.afterFetch(items);

  return sendSuccess(res, 'Records fetched successfully.', {
    items,
    pagination: paginationMeta(page, limit, count ?? 0)
  });
};

export const getRecordBySlug = async (res: Response, table: string, slug: string, select = '*') => {
  const { data, error } = await supabase
    .from(table)
    .select(select)
    .eq('slug', slug)
    .is('deleted_at', null)
    .maybeSingle();

  if (error) throw new AppError(`Unable to fetch ${table}.`, 500, [error]);
  if (!data) throw new AppError('Record not found.', 404);

  const record = data as unknown as Record<string, unknown>;
  await attachThumbnails(table, [record]);

  return sendSuccess(res, 'Record fetched successfully.', record);
};

export const getRecordById = async (res: Response, table: string, id: string, select = '*') => {
  const { data, error } = await supabase
    .from(table)
    .select(select)
    .eq('id', id)
    .maybeSingle();

  if (error) throw new AppError(`Unable to fetch ${table}.`, 500, [error]);
  if (!data) throw new AppError('Record not found.', 404);

  const record = data as unknown as Record<string, unknown>;
  await attachThumbnails(table, [record]);

  return sendSuccess(res, 'Record fetched successfully.', record);
};

export const createRecord = async (
  req: Request,
  res: Response,
  table: string,
  body: Record<string, unknown>,
  options: { slugSource?: string; userFields?: boolean } = {}
) => {
  const payload = { ...body };

  if (options.slugSource) {
    const source = String(payload.slug || payload[options.slugSource]);
    payload.slug = await createUniqueSlug(table, source);
  }

  if (options.userFields && req.user) {
    payload.created_by = req.user.sub;
    payload.updated_by = req.user.sub;
  }

  const { data, error } = await supabase.from(table).insert(payload).select('*').single();
  if (error) throw new AppError(`Unable to create ${table}.`, 500, [error]);

  await safeAudit({ action: 'create', entityId: data?.id, entityType: table, newData: data, req });

  return sendSuccess(res, 'Record created successfully.', data, 201);
};

export const updateRecord = async (
  req: Request,
  res: Response,
  table: string,
  id: string,
  body: Record<string, unknown>,
  options: { slugSource?: string; userFields?: boolean } = {}
) => {
  const payload = { ...body };

  if (options.slugSource && payload.slug) {
    payload.slug = await createUniqueSlug(table, String(payload.slug), id);
  }

  if (options.userFields && req.user) {
    payload.updated_by = req.user.sub;
  }

  const { data: previous } = await supabase.from(table).select('*').eq('id', id).maybeSingle();
  const { data, error } = await supabase.from(table).update(payload).eq('id', id).select('*').single();
  if (error) throw new AppError(`Unable to update ${table}.`, 500, [error]);

  await safeAudit({ action: 'update', entityId: id, entityType: table, newData: data, oldData: previous, req });
  // A new slug moves the page; links chosen from the picker follow it.
  await repointAfterSlugChange(table, previous as Record<string, unknown> | null, data as Record<string, unknown> | null);

  return sendSuccess(res, 'Record updated successfully.', data);
};

export const softDeleteRecord = async (res: Response, table: string, id: string, req?: Request) => {
  const { data: previous } = await supabase.from(table).select('*').eq('id', id).maybeSingle();
  const { error } = await supabase
    .from(table)
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id);

  if (error) throw new AppError(`Unable to delete ${table}.`, 500, [error]);

  await safeAudit({ action: 'delete', entityId: id, entityType: table, oldData: previous, req });

  return sendSuccess(res, 'Record deleted successfully.');
};

export const deleteRecord = async (res: Response, table: string, id: string, req?: Request) => {
  const { data: previous } = await supabase.from(table).select('*').eq('id', id).maybeSingle();
  const { error } = await supabase.from(table).delete().eq('id', id);
  if (error) throw new AppError(`Unable to delete ${table}.`, 500, [error]);

  await safeAudit({ action: 'delete', entityId: id, entityType: table, oldData: previous, req });

  return sendSuccess(res, 'Record deleted successfully.');
};
