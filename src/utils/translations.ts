import { createHash } from 'node:crypto';

/**
 * What a translation is made of, and how it is laid back over a record.
 *
 * The registry below names the columns of each table that carry human
 * language. Everything else on a record (prices, slugs, images, ids, filter
 * values such as a destination's region) is shared by every language and never
 * leaves English.
 *
 * A column is reduced to "leaves": every piece of text in it, by path. A plain
 * column is one leaf (`description`); a list gives one per item
 * (`highlights.2`); a JSON column gives one per text value inside it
 * (`guide.3.body`), skipping keys that hold links, images or settings. Each
 * translated leaf is stored with a hash of the English it was made from, and is
 * shown only while that English is unchanged, so an edit in the CMS can never
 * leave a stale translation on the page, and moving or deleting a block never
 * puts one block's translation on another.
 *
 * Pure functions only; database and model calls live in the translation service.
 */

export const TRANSLATABLE: Record<string, readonly string[]> = {
  tours: [
    'title', 'short_description', 'full_description', 'highlights', 'start_location', 'end_location',
    'target_traveller', 'duration_rationale', 'best_season', 'not_suited_for', 'price_note',
    'seo_title', 'meta_title', 'meta_description'
  ],
  itinerary_days: ['title', 'description', 'accommodation'],
  tour_inclusions: ['title'],
  tour_exclusions: ['title'],
  // Not `title`: the site reads it as the comfort-tier key ("Luxury") for the price filter.
  tour_price_options: ['label', 'description'],
  tour_categories: ['name', 'short_description', 'description', 'who_its_for', 'fitness', 'highlights', 'meta_title', 'meta_description'],
  // `region` is left out on purpose: the destinations menu and hub pages group by it.
  destinations: [
    'name', 'location', 'short_description', 'description', 'guide', 'page',
    'safety_overview', 'health_vaccinations', 'security_advice', 'travel_insurance_note', 'emergency_contacts',
    'meta_title', 'meta_description'
  ],
  // A lodge's name is its own; region, park area and months are filters.
  lodges: [
    'short_description', 'description', 'why_we_recommend', 'best_for', 'nearest_airport', 'transfer_time',
    'distance_airstrip', 'arrival_instructions', 'traveler_notes', 'seo_title', 'meta_description'
  ],
  lodge_rooms: ['name', 'short_description', 'bed_types', 'views', 'amenities'],
  lodge_highlights: ['title'],
  travel_styles: ['name', 'emotional_promise', 'description', 'desires', 'concerns', 'sections', 'seo_title', 'meta_title', 'meta_description'],
  blog_posts: ['title', 'excerpt', 'content', 'meta_title', 'meta_description'],
  faqs: ['question', 'answer'],
  activities: [
    'name', 'location_label', 'description', 'why_we_recommend', 'highlights', 'duration_label', 'price_unit', 'badge',
    'seo_title', 'meta_title', 'meta_description'
  ],
  homepage_sections: ['title', 'subtitle', 'content', 'button_text', 'extra_data'],
  safety_topics: ['title', 'summary', 'content', 'seo_title', 'meta_title', 'meta_description'],
  comparisons: ['title', 'eyebrow', 'intro', 'dimensions', 'verdict', 'cta_label', 'faqs'],
  // market_pages are left out: each is written for one market in its own language.
  trip_points: ['name', 'description', 'transfer_info', 'meta_title', 'meta_description'],
  page_seo: ['title', 'meta_description', 'og_title', 'og_description'],
  gallery_images: ['title', 'alt_text', 'caption'],
  // A guest's own words; the site says when it shows them translated. The
  // name stays as written; client_country holds "Honeymoon couple" or a country.
  testimonials: ['message', 'client_country']
};

/** How each type reads in the CMS, in the order it is listed there. */
export const ENTITY_LABELS: Record<string, string> = {
  tours: 'Tours',
  itinerary_days: 'Itinerary days',
  tour_inclusions: 'Tour inclusions',
  tour_exclusions: 'Tour exclusions',
  tour_price_options: 'Tour price options',
  destinations: 'Destinations',
  lodges: 'Lodges',
  lodge_rooms: 'Lodge rooms',
  lodge_highlights: 'Lodge highlights',
  travel_styles: 'Travel styles',
  tour_categories: 'Tour categories',
  activities: 'Activities',
  blog_posts: 'Blog posts',
  faqs: 'FAQs',
  homepage_sections: 'Homepage',
  safety_topics: 'Safety topics',
  comparisons: 'Comparisons',
  trip_points: 'Arrival points',
  page_seo: 'Page titles',
  gallery_images: 'Gallery',
  testimonials: 'Guest reviews'
};

/** Rows of a child table belong to a parent; only children of live parents are translated. */
export const PARENT_OF: Record<string, { table: string; column: string }> = {
  itinerary_days: { table: 'tours', column: 'tour_id' },
  tour_inclusions: { table: 'tours', column: 'tour_id' },
  tour_exclusions: { table: 'tours', column: 'tour_id' },
  tour_price_options: { table: 'tours', column: 'tour_id' },
  lodge_rooms: { table: 'lodges', column: 'lodge_id' },
  lodge_highlights: { table: 'lodges', column: 'lodge_id' }
};

export const isTranslatableEntity = (entityType: string): boolean => Object.hasOwn(TRANSLATABLE, entityType);

/** `de` or `de-DE` from a query value; anything else is no locale. */
export const localeOf = (value: unknown): string | undefined =>
  typeof value === 'string' && /^[a-z]{2}(-[A-Za-z]{2})?$/.test(value) ? value.slice(0, 2).toLowerCase() : undefined;

// ── Leaves ──────────────────────────────────────────────────────────────────

/** Keys inside JSON columns that hold links, media, ids or settings rather than words. */
const NOT_LANGUAGE_KEY =
  /^(id|ids|_id|uuid|url|urls|href|link|links|slug|slugs|image|images|img|photo|photos|icon|icons|color|colour|email|phone|whatsapp|status|type|kind|key|code|currency|price|amount|lat|lng|latitude|longitude|order|position|sort|variant|thumbnail|src|file|video|width|height|size|count|rating|style|layout|anchor|target|align|theme|tone|tier|hub|region|country|month|date|dates|time|pair_hubs|pairs_with)$|(_|^)(id|url|href|slug|image|icon|color|colour|key|type|kind|code|at|position)$/i;

/** Strings that are not language: links, addresses, ids, dates, numbers, colours, slugs. */
const NOT_LANGUAGE_VALUE =
  /^(?:https?:\/\/\S+|\/[^\s]*|mailto:\S+|tel:\S+|[\w.+-]+@[\w-]+\.[\w.]+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{4}-\d{2}-\d{2}(?:[T ][\d:.]+Z?)?|#[0-9a-f]{3,8}|[^A-Za-zÀ-ÿ]*)$/i;
// Slugs and enum values are lowercase; "Year-round" or "Self-drive" is language.
const SLUG = /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/;

/** What a reader sees: the text without tags and entities. */
const visibleText = (value: string): string =>
  value
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(?:[a-z]+|#\d+|#x[0-9a-f]+);/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const isLanguage = (value: string): boolean => {
  const text = value.trim();
  if (!text || NOT_LANGUAGE_VALUE.test(text) || SLUG.test(text)) return false;
  // "<p><br></p>" or an image on its own: nothing to translate, and nothing could be saved.
  const visible = visibleText(text);
  return visible.length > 0 && !NOT_LANGUAGE_VALUE.test(visible);
};

export type Leaves = Record<string, string>;

const collect = (value: unknown, path: string, out: Leaves): void => {
  if (typeof value === 'string') {
    if (isLanguage(value)) out[path] = value;
  } else if (Array.isArray(value)) {
    value.forEach((item, index) => collect(item, `${path}.${index}`, out));
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (key.includes('.') || NOT_LANGUAGE_KEY.test(key)) continue;
      collect(item, `${path}.${key}`, out);
    }
  }
};

/** Every piece of English text on a record that its registry entry says to translate. */
export const sourceLeaves = (entityType: string, record: Record<string, unknown>): Leaves => {
  const out: Leaves = {};
  for (const column of TRANSLATABLE[entityType] ?? []) collect(record[column], column, out);
  return out;
};

/** A short fingerprint of one piece of English. */
export const leafHash = (text: string): string => createHash('sha1').update(text).digest('hex').slice(0, 12);

const step = (value: unknown, key: string): unknown => {
  if (Array.isArray(value)) return /^\d+$/.test(key) ? value[Number(key)] : undefined;
  if (value && typeof value === 'object') return (value as Record<string, unknown>)[key];
  return undefined;
};

export const readPath = (record: unknown, path: string): unknown => path.split('.').reduce(step, record);

/** Writes a value at `a.2.b`, only where the path already exists on the record. */
export const writePath = (record: Record<string, unknown>, path: string, value: string): boolean => {
  const keys = path.split('.');
  const last = keys.pop() as string;
  const parent = keys.reduce<unknown>(step, record);
  if (Array.isArray(parent)) {
    if (!/^\d+$/.test(last) || Number(last) >= parent.length) return false;
    parent[Number(last)] = value;
    return true;
  }
  if (parent && typeof parent === 'object' && Object.hasOwn(parent, last)) {
    (parent as Record<string, unknown>)[last] = value;
    return true;
  }
  return false;
};

// ── Stored translations ─────────────────────────────────────────────────────

/** [hash of the English, translation] or, when a person wrote it, [hash, translation, 1]. */
export type StoredLeaf = [string, string] | [string, string, 1];
export type StoredFields = Record<string, StoredLeaf>;

export const isStoredLeaf = (value: unknown): value is StoredLeaf =>
  Array.isArray(value) && typeof value[0] === 'string' && typeof value[1] === 'string' && (value.length === 2 || value[2] === 1);

export type LeafState = 'current' | 'outdated' | 'missing';

export const leafState = (english: string, stored: unknown): LeafState =>
  !isStoredLeaf(stored) || !stored[1].trim() ? 'missing' : stored[0] === leafHash(english) ? 'current' : 'outdated';

/**
 * Lays a translation over a record in place. A leaf is applied only where the
 * record still holds the same English it was translated from; anything else
 * stays English. Returns the paths applied.
 */
/**
 * Fields some lists hand out flattened from a JSON column (the destination tree
 * selects `trust_line:page->>trust_line`). The stored path is the record's own
 * (`page.trust_line`); on a flattened copy it lands on the flat key instead.
 */
const FLATTENED: Record<string, string> = { 'page.trust_line': 'trust_line' };

export const applyTranslation = (record: Record<string, unknown>, fields: unknown): string[] => {
  if (!fields || typeof fields !== 'object') return [];
  const applied: string[] = [];
  for (const [storedPath, stored] of Object.entries(fields as Record<string, unknown>)) {
    if (!isStoredLeaf(stored) || !stored[1].trim()) continue;
    let path = storedPath;
    let english = readPath(record, path);
    if (english === undefined && Object.hasOwn(FLATTENED, path) && !Object.hasOwn(record, path.split('.')[0])) {
      path = FLATTENED[path];
      english = readPath(record, path);
    }
    if (typeof english !== 'string' || leafHash(english) !== stored[0]) continue;
    if (writePath(record, path, stored[1])) applied.push(path);
  }
  return applied;
};

export type Coverage = { total: number; current: number; outdated: number; missing: number };

export const coverageOf = (leaves: Leaves, fields: unknown): Coverage => {
  const stored = (fields && typeof fields === 'object' ? fields : {}) as Record<string, unknown>;
  const out: Coverage = { total: 0, current: 0, outdated: 0, missing: 0 };
  for (const [path, english] of Object.entries(leaves)) {
    out.total += 1;
    out[leafState(english, stored[path])] += 1;
  }
  return out;
};

/**
 * The leaves a run should send: missing ones, and outdated ones too unless a
 * person wrote them (their wording is replaced only on request).
 */
export const leavesToTranslate = (
  leaves: Leaves,
  fields: unknown,
  mode: 'missing' | 'outdated' | 'all' = 'outdated'
): Leaves => {
  const stored = (fields && typeof fields === 'object' ? fields : {}) as Record<string, unknown>;
  const out: Leaves = {};
  for (const [path, english] of Object.entries(leaves)) {
    const held = stored[path];
    const state = leafState(english, held);
    const byPerson = isStoredLeaf(held) && held[2] === 1;
    // A person's wording for the current English is never replaced by a machine.
    if (byPerson && state === 'current') continue;
    if (mode === 'all' || state === 'missing' || (mode === 'outdated' && state === 'outdated' && !byPerson)) out[path] = english;
  }
  return out;
};

/** A path's kind: the same field wherever it sits in a list ("sections.7.intro" is "sections.intro"). */
export const pathKind = (path: string): string => path.replace(/\.\d+(?=\.|$)/g, '');

/**
 * Translations of English that only moved (sections reordered, a list item
 * shifted): for each value not current at its own path, the stored
 * translation of exactly that English at another path of the same kind in
 * the same record, reused as it is, so nothing is sent for it. A person's
 * wording at the path itself is left alone, as `leavesToTranslate` does.
 */
export const movedTranslations = (leaves: Leaves, fields: unknown): StoredFields => {
  const stored = (fields && typeof fields === 'object' ? fields : {}) as Record<string, unknown>;
  const byText = new Map<string, StoredLeaf>();
  for (const [path, held] of Object.entries(stored)) {
    if (!isStoredLeaf(held) || !held[1].trim()) continue;
    const key = `${pathKind(path)}|${held[0]}`;
    const known = byText.get(key);
    if (!known || (held[2] === 1 && known[2] !== 1)) byText.set(key, held);
  }
  const out: StoredFields = {};
  for (const [path, english] of Object.entries(leaves)) {
    const held = stored[path];
    if (leafState(english, held) === 'current' || (isStoredLeaf(held) && held[2] === 1)) continue;
    const found = byText.get(`${pathKind(path)}|${leafHash(english)}`);
    if (found) out[path] = [...found] as StoredLeaf;
  }
  return out;
};

/** Stored fields with new machine translations merged in; leaves no longer on the record are dropped. */
export const mergeMachine = (
  leaves: Leaves,
  held: unknown,
  additions: Record<string, { hash: string; text: string }>
): StoredFields => {
  const stored = (held && typeof held === 'object' ? held : {}) as Record<string, unknown>;
  const out: StoredFields = {};
  for (const path of Object.keys(leaves)) {
    const previous = stored[path];
    if (isStoredLeaf(previous)) out[path] = previous;
    const added = additions[path];
    // Someone may have written this one by hand while the machine was working.
    const byPerson = isStoredLeaf(previous) && previous[2] === 1 && previous[0] === added?.hash;
    if (added && added.text.trim() && !byPerson) out[path] = [added.hash, added.text];
  }
  return out;
};

// ── Long HTML and the shape of a translation ────────────────────────────────

// Blocks a piece may end after, and the elements a cut must never fall inside.
const BLOCK = new Set(['p', 'ul', 'ol', 'blockquote', 'table', 'figure', 'section', 'div', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const CONTAINER = new Set([...BLOCK, 'li', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'dl', 'dt', 'dd']);
const ANY_TAG = /<\/?([a-z][a-z0-9-]*)\b[^>]*>/gi;

type Cutter = (text: string) => number[];

/** Spans of `text` that are inside a tag, so no cut lands there. */
const tagSpans = (text: string): [number, number][] => [...text.matchAll(/<[^>]*>/g)].map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length]);
const outsideTags = (text: string, positions: number[]): number[] => {
  const spans = tagSpans(text);
  return positions.filter((position) => !spans.some(([from, to]) => position > from && position < to));
};
const positionsAfter = (pattern: RegExp): Cutter => (text) =>
  outsideTags(text, [...text.matchAll(pattern)].map((m) => (m.index ?? 0) + m[0].length));

/** Before a heading, or after a block, at the top level only: never inside a list or a table. */
const topLevel = (headingsOnly: boolean): Cutter => (text) => {
  const cuts: number[] = [];
  let depth = 0;
  for (const match of text.matchAll(ANY_TAG)) {
    const name = match[1].toLowerCase();
    if (!CONTAINER.has(name)) continue;
    const at = match.index ?? 0;
    const closing = match[0].startsWith('</');
    if (!closing) {
      if (depth === 0 && headingsOnly && /^h[1-4]$/.test(name) && at > 0) cuts.push(at);
      depth += 1;
    } else {
      depth = Math.max(0, depth - 1);
      if (depth === 0 && !headingsOnly && BLOCK.has(name)) cuts.push(at + match[0].length);
    }
  }
  return cuts;
};

// From the cleanest place to cut to the last resort.
const CUTTERS: Cutter[] = [
  topLevel(true),
  topLevel(false),
  positionsAfter(/\n[ \t]*\n\s*/g),
  positionsAfter(/(?:<br\s*\/?>\s*){2,}/gi),
  positionsAfter(/<br\s*\/?>\s*/gi),
  positionsAfter(/[.!?…](?:["'”’)\]]*)\s+/g),
  positionsAfter(/\s+/g)
];

const cutAt = (text: string, cuts: number[]): string[] => {
  const points = [...new Set(cuts)].filter((cut) => cut > 0 && cut < text.length).sort((a, b) => a - b);
  const parts: string[] = [];
  let from = 0;
  for (const point of points) {
    parts.push(text.slice(from, point));
    from = point;
  }
  parts.push(text.slice(from));
  return parts;
};

const splitWith = (text: string, budget: number, level: number): string[] => {
  if (text.length <= budget || level >= CUTTERS.length) return [text];
  const pieces: string[] = [];
  let current = '';
  for (const part of cutAt(text, CUTTERS[level](text))) {
    if (part.length > budget) {
      if (current) pieces.push(current);
      current = '';
      pieces.push(...splitWith(part, budget, level + 1));
      continue;
    }
    if (current && current.length + part.length > budget) {
      pieces.push(current);
      current = '';
    }
    current += part;
  }
  if (current) pieces.push(current);
  return pieces;
};

/**
 * A long value in pieces of at most about `budget` characters: before a heading
 * or after a top-level block first, never inside a list or a table; plain text
 * at paragraph breaks, then line breaks, then sentence ends. Never inside a
 * tag. Joining the pieces gives the original back exactly.
 */
export const splitLongHtml = (html: string, budget = 5000): string[] => splitWith(html, budget, 0);

// Quoted attribute values may contain '>' (alt="more > less"); they stay inside the tag.
const TAG = /<\/?[a-z][a-z0-9-]*(?:\s(?:"[^"]*"|'[^']*'|[^<>"'])*)?\/?>/gi;
const tagName = (tag: string): string => (/^<\/?([a-z][a-z0-9-]*)/i.exec(tag)?.[1] ?? '').toLowerCase() + (tag.startsWith('</') ? '/' : '');

/**
 * A translation checked against its English. Plain text stays plain. In HTML
 * the translation must have the same tags in the same order; each is then
 * replaced by the English tag itself, so links, classes and attributes are
 * exactly what the editor wrote. Any other `<` or `>` (a tag the pattern does
 * not recognise, such as `<img/src=x onerror=…>`) makes it fail. Returns null
 * when the structure does not match, and the leaf is not saved.
 */
const angles = (text: string): number => (text.match(/[<>]/g) ?? []).length;
/** A `<` a browser would read as the start of a tag, comment or declaration ("< 12" is fine). */
const startsMarkup = (text: string): boolean => /<[a-z!/?]/i.test(text);

/**
 * French puts a no-break space before ; ! ? : % and inside « » (narrow before
 * ; ! ?). Models write an ordinary space or none at all, so machine
 * translations are fixed here, in the text between tags only. Times (10:30),
 * URLs and HTML entities have no space before the mark and are left alone.
 */
export const polishTypography = (language: string, value: string): string => {
  if (language !== 'fr' || !value) return value;
  return value
    .split(new RegExp(`(${TAG.source})`, 'gi'))
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part
            .replace(/[ \u00a0\u202f]+([;!?])/g, '\u202f$1')
            .replace(/[ \u00a0\u202f]+([:%])/g, '\u00a0$1')
            .replace(/«[ \u00a0\u202f]*/g, '«\u00a0')
            .replace(/[ \u00a0\u202f]*»/g, '\u00a0»')
            // 3 100 USD: thousands never wrap away from their number. A run
            // that starts with + or 0, or follows another digit group, is a
            // phone number and is left alone.
            .replace(/(?<![\d+][ \u00a0]|[\d+])[1-9]\d{0,2}(?:[ \u00a0]\d{3})+(?![ \u00a0]?\d)/g, (run) => run.replace(/[ \u00a0]/g, '\u202f'))
            .replace(/(\d) (?=(?:USD|US\$|EUR|€|km²|km|m|h|min|mi|ha|°C)(?![\p{L}\d]))/gu, '$1\u00a0')
    )
    .join('');
};

// Tags inside a sentence. Another language's word order may move them within
// their paragraph, list item or cell ("the <a>Ngorongoro Crater</a><strong> rim</strong>"
// is "<strong>le rebord du </strong><a>cratère du Ngorongoro</a>" in French). Every
// other tag is structure and must come back exactly, in order.
const INLINE = new Set(['a', 'abbr', 'b', 'code', 'em', 'i', 'mark', 's', 'small', 'span', 'strong', 'sub', 'sup', 'u']);
// Elements with no closing tag (the editor's tables write <col style="…"> in a <colgroup>).
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const bareName = (tag: string): string => tagName(tag).replace(/\/$/, '');
const isClosing = (tag: string): boolean => tag.startsWith('</');
const sameTag = (a: string, b: string): boolean => a.replace(/\s+/g, ' ').toLowerCase() === b.replace(/\s+/g, ' ').toLowerCase();
/** A link's address, however it is quoted, with &amp; read as &. */
const hrefOf = (tag: string): string | null => {
  const match = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/i.exec(tag);
  return match ? (match[1] ?? match[2] ?? match[3] ?? '').trim().replace(/&amp;/gi, '&') : null;
};

/**
 * The reply with its tags (in its own order) swapped for `tags`. The result
 * must read back as exactly those tags: text the reply wrote between its tags
 * (a stray `<img … t='` that only becomes a tag once quotes pair up
 * differently) can never turn into markup of its own.
 */
const rebuild = (reply: string, tags: string[]): string | null => {
  let index = 0;
  const out = reply
    .split(new RegExp(`(${TAG.source})`, 'gi'))
    .map((part, i) => (i % 2 === 1 ? tags[index++] : part))
    .join('');
  const again = out.match(TAG) ?? [];
  return index === tags.length && again.length === tags.length && again.every((tag, i) => tag === tags[i]) ? out : null;
};

/** True when every tag is closed in the order it was opened. */
const wellNested = (tags: string[]): boolean => {
  const open: string[] = [];
  for (const tag of tags) {
    const name = bareName(tag);
    if (VOID.has(name) || tag.endsWith('/>')) continue;
    if (!isClosing(tag)) open.push(name);
    else if (open.pop() !== name) return false;
  }
  return open.length === 0;
};

/**
 * The translation's tags replaced, one for one in order, by the English tags.
 * A link whose address is another English link's address has been moved, not
 * kept in place, so position would give it the wrong one: refused.
 */
const restoreInOrder = (sourceTags: string[], translated: string): string | null => {
  const targetTags = translated.match(TAG) ?? [];
  if (targetTags.length !== sourceTags.length) return null;
  if (targetTags.some((tag, index) => tagName(tag) !== tagName(sourceTags[index]))) return null;
  const englishHrefs = new Set(sourceTags.map(hrefOf).filter((href): href is string => href !== null));
  const moved = targetTags.some((tag, index) => {
    const href = hrefOf(tag);
    return href !== null && href !== hrefOf(sourceTags[index]) && englishHrefs.has(href);
  });
  return moved ? null : rebuild(translated, sourceTags);
};

/**
 * The same, when inline tags have moved within their block. The structure
 * (every non-inline tag) must match exactly and in order; each block must hold
 * the same inline tags; each opening tag is matched to an English one by its
 * exact text (a link by its address), or by name when all candidates are
 * identical (<strong>); and the result must nest properly, like the English.
 */
const restoreMoved = (sourceTags: string[], translated: string): string | null => {
  const targetTags = translated.match(TAG) ?? [];
  if (targetTags.length !== sourceTags.length || !wellNested(sourceTags)) return null;
  const structure = (tags: string[]) => tags.filter((tag) => !INLINE.has(bareName(tag))).map(tagName);
  const englishHrefs = new Set(sourceTags.map(hrefOf).filter((href): href is string => href !== null));
  const sourceStructure = structure(sourceTags);
  const targetStructure = structure(targetTags);
  if (sourceStructure.length !== targetStructure.length || sourceStructure.some((name, index) => name !== targetStructure[index])) return null;

  // The English inline tags of each block, still to be matched.
  const pools: string[][] = [[]];
  for (const tag of sourceTags) {
    if (INLINE.has(bareName(tag))) pools[pools.length - 1].push(tag);
    else pools.push([]);
  }
  const chosen: string[] = [];
  let block = 0;
  for (const tag of targetTags) {
    if (!INLINE.has(bareName(tag))) {
      chosen.push(sourceTags.filter((source) => !INLINE.has(bareName(source)))[block]);
      block += 1;
      continue;
    }
    const pool = pools[block];
    const candidates = pool.filter((source) => tagName(source) === tagName(tag));
    if (!candidates.length) return null;
    const exact = candidates.find((source) => sameTag(source, tag));
    // A link the reply wrote a little differently (other quotes, an attribute
    // left out) is still known by its address.
    const href = hrefOf(tag);
    const sameAddress = href === null ? undefined : candidates.find((source) => hrefOf(source) === href);
    // A link carrying another English link's address belongs elsewhere.
    if (!exact && !sameAddress && href !== null && englishHrefs.has(href)) return null;
    const pick = exact ?? sameAddress ?? (candidates.every((source) => sameTag(source, candidates[0])) ? candidates[0] : null);
    if (!pick) return null;
    pool.splice(pool.indexOf(pick), 1);
    chosen.push(pick);
  }
  if (!wellNested(chosen)) return null;
  return rebuild(translated, chosen);
};

const WORD = /[\p{L}\p{N}]/u;
/** Where `name` stands as whole words in the text outside any link: [part index, offset]. */
const unlinkedAt = (html: string, name: string): Array<[number, number]> => {
  const parts = html.split(new RegExp(`(${TAG.source})`, 'gi'));
  const found: Array<[number, number]> = [];
  let depth = 0;
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      if (bareName(part) === 'a') depth += isClosing(part) ? -1 : 1;
      return;
    }
    if (depth !== 0) return;
    for (let at = part.indexOf(name); at !== -1; at = part.indexOf(name, at + 1)) {
      if (!WORD.test(part[at - 1] ?? '') && !WORD.test(part[at + name.length] ?? '')) found.push([i, at]);
    }
  });
  return found;
};

/**
 * A link the translation dropped, put back around its name: when the English
 * links a name written as plain text ("Tarangire Elephant Springs") and that
 * exact name appears, unlinked and as whole words, exactly once in the
 * translation (lodge and camp names stay as written), it is wrapped in the
 * English link again. Never when the name is ambiguous: two English links with
 * that text, or the name also unlinked in the English. Otherwise the text is
 * left as it is and the checks below decide.
 */
const relink = (english: string, translated: string): string => {
  let result = translated;
  const links = [...english.matchAll(/(<a\b[^>]*>)([^<]{3,})<\/a>/gi)];
  for (const [, openTag, name] of links) {
    if (links.some(([, otherTag, otherName]) => otherName === name && !sameTag(otherTag, openTag))) continue;
    if (unlinkedAt(english, name).length) continue;
    const inEnglish = (english.match(TAG) ?? []).filter((tag) => sameTag(tag, openTag)).length;
    const inTranslation = (result.match(TAG) ?? []).filter((tag) => sameTag(tag, openTag)).length;
    if (inEnglish - inTranslation !== 1) continue;
    const spots = unlinkedAt(result, name);
    if (spots.length !== 1) continue;
    const [[part, at]] = spots;
    const parts = result.split(new RegExp(`(${TAG.source})`, 'gi'));
    parts[part] = `${parts[part].slice(0, at)}${openTag}${name}</a>${parts[part].slice(at + name.length)}`;
    result = parts.join('');
  }
  return result;
};

export const conformTranslation = (english: string, translated: string): string | null => {
  const sourceTags = english.match(TAG) ?? [];
  const englishText = english.replace(TAG, '');
  if (!sourceTags.length) {
    const plain = translated.replace(TAG, '').trim();
    // Anything tag-like left over (`<img/src=x onerror=…>`) is refused, not trusted.
    return plain && !startsMarkup(plain) && angles(plain) <= angles(englishText) ? plain : null;
  }
  // Matching by each tag's own text (or a link's address) first: by position
  // alone, two links the translation swapped would each get the other's
  // address. Position is the fallback for tags left in their English order.
  const restore = (reply: string) => restoreMoved(sourceTags, reply) ?? restoreInOrder(sourceTags, reply);
  const relinked = relink(english, translated);
  const restored = restore(translated) ?? (relinked === translated ? null : restore(relinked));
  if (restored === null) return null;
  const text = restored.replace(TAG, '');
  if (!text.trim() || startsMarkup(text) || angles(text) > angles(englishText)) return null;
  return restored;
};
