import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { supabase } from '../config/supabase';
import { applyTranslation, localeOf } from '../utils/translations';

/**
 * Serves a read in another language: GET /api/...?locale=sw.
 *
 * The controller builds its English response as usual; on the way out, every
 * record in it (any object with a uuid `id`, nested ones included) gets the
 * translated copy saved for it. A field is replaced only while its English is
 * the English the translation was made from, so a stale translation never
 * shows; that field stays English until it is translated again.
 *
 * Mounted after the public cache, so the cache stores the translated body under
 * its own URL (the query string is part of the key) and a hit skips all this.
 * A language that is switched off is served in English, except to a signed-in
 * editor previewing it (whose requests the cache never stores).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHUNK = 150;

// The languages, re-read every few minutes. Visitors get only the switched-on
// ones; a signed-in editor can also preview a language that is still off.
// When a re-read fails, the last good list is kept (an empty list on a cold
// start, which serves English).
type Known = { all: Set<string>; enabled: Set<string>; fallback: string; at: number };
let known: Known | null = null;
const LANGUAGE_TTL_MS = 5 * 60 * 1000;

const languages = async (): Promise<Known> => {
  if (known && Date.now() - known.at < LANGUAGE_TTL_MS) return known;
  const { data, error } = await supabase.from('languages').select('code, is_default, enabled');
  if (error) {
    console.error('[locale] could not read languages:', error.message);
    // Try again in a minute, not in five.
    known = known
      ? { ...known, at: Date.now() - LANGUAGE_TTL_MS + 60_000 }
      : { all: new Set(), enabled: new Set(), fallback: 'en', at: Date.now() - LANGUAGE_TTL_MS + 60_000 };
    return known;
  }
  const rows = data ?? [];
  known = {
    all: new Set(rows.map((row) => String(row.code))),
    enabled: new Set(rows.filter((row) => row.enabled).map((row) => String(row.code))),
    fallback: String(rows.find((row) => row.is_default)?.code ?? 'en'),
    at: Date.now()
  };
  return known;
};

/**
 * Local review only: TRANSLATION_PREVIEW_ALL_LANGUAGES=1 serves every language
 * as if switched on, so a developer can see a language on their own machine
 * before anyone switches it on. Never set it on the live server.
 */
export const previewAllLanguages = (): boolean => process.env.TRANSLATION_PREVIEW_ALL_LANGUAGES === '1';
if (previewAllLanguages()) console.warn('[locale] TRANSLATION_PREVIEW_ALL_LANGUAGES=1: every language is served. Local review only.');

/** A real, unexpired CMS sign-in: only that may preview a language that is still off. */
const isEditor = (req: Request): boolean => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return false;
  try {
    jwt.verify(header.slice(7), env.JWT_SECRET);
    return true;
  } catch {
    return false;
  }
};

/** Forgets the language list, after one is switched on or off in the CMS. */
export const forgetLanguages = (): void => {
  known = null;
};

type Node = Record<string, unknown>;

const walk = (value: unknown, visit: (node: Node) => void, depth = 0): void => {
  if (depth > 12 || value === null || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) walk(item, visit, depth + 1);
    return;
  }
  const node = value as Node;
  visit(node);
  for (const child of Object.values(node)) {
    if (child !== null && typeof child === 'object') walk(child, visit, depth + 1);
  }
};

/**
 * Applies `language` to every record in `body`, in place. Returns how many records changed.
 * A guest review shown in translation (its `message` replaced) is marked
 * `translated_from: <source language>`, so the site can say so under the quote.
 */
export const localizeBody = async (body: unknown, language: string, source = 'en'): Promise<number> => {
  const ids = new Set<string>();
  walk(body, (node) => {
    if (typeof node.id === 'string' && UUID.test(node.id)) ids.add(node.id.toLowerCase());
  });
  if (!ids.size) return 0;

  const fields = new Map<string, unknown>();
  const list = [...ids];
  const chunks: string[][] = [];
  for (let from = 0; from < list.length; from += CHUNK) chunks.push(list.slice(from, from + CHUNK));
  // A few at a time: a tours list can hold a thousand nested records.
  for (let from = 0; from < chunks.length; from += 4) {
    const results = await Promise.all(
      chunks.slice(from, from + 4).map((chunk) =>
        supabase
          .from('content_translations')
          .select('entity_id, fields')
          .eq('language_code', language)
          .eq('status', 'published')
          .in('entity_id', chunk)
      )
    );
    for (const { data, error } of results) {
      if (error) throw error;
      for (const row of data ?? []) fields.set(String(row.entity_id).toLowerCase(), row.fields);
    }
  }
  if (!fields.size) return 0;

  let changed = 0;
  walk(body, (node) => {
    if (typeof node.id !== 'string') return;
    const stored = fields.get(node.id.toLowerCase());
    if (!stored) return;
    const message = node.message;
    const applied = applyTranslation(node, stored);
    if (!applied.length) return;
    changed += 1;
    // Only when the words shown differ from the guest's own.
    if (applied.includes('message') && node.message !== message) node.translated_from = source;
  });
  return changed;
};

export const localizeResponses = (req: Request, res: Response, next: NextFunction): void => {
  if (req.method !== 'GET' || !req.path.startsWith('/api/')) return next();
  const language = localeOf(req.query.locale);
  if (!language) return next();

  const send = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode !== 200) return send(body);
    void (async () => {
      try {
        const { all, enabled, fallback } = await languages();
        const allowed = enabled.has(language) || (all.has(language) && (previewAllLanguages() || isEditor(req)));
        if (language === fallback || !allowed) return send(body);
        // A copy: some controllers hand out objects they keep in memory, and
        // those must stay English.
        const copy = structuredClone(body);
        await localizeBody(copy, language, fallback);
        res.setHeader('Content-Language', language);
        return send(copy);
      } catch (error) {
        // A failed lookup costs the visitor the translation, never the page.
        console.error('[locale] serving English:', error instanceof Error ? error.message : error);
        // Not cached, here or by anyone in front: the next visitor gets another try.
        res.locals.noStore = true;
        res.setHeader('Cache-Control', 'no-store');
        return send(body);
      }
    })();
    return res;
  }) as Response['json'];

  next();
};
