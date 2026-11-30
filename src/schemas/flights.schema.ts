import { z } from 'zod';
import { FLIGHT_OPERATORS, FLIGHT_ROUTINGS } from '../utils/flights';

// Tables: airstrips, flight_routes, flight_hub (2026-11-30-flights.sql).

const statusSchema = z.enum(['draft', 'published', 'archived']);
const optionalUrl = z.union([z.string().url(), z.literal('')]).optional().nullable();
const optionalText = (max: number) => z.string().max(max).optional().nullable();
const optionalDate = z
  .union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-03-01.'), z.literal('')])
  .optional()
  .nullable()
  .transform((value) => value || null);
const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens.')
  .max(120);
const uuidList = (max: number) => z.array(z.string().uuid()).max(max);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a 24-hour time like 07:30.');

const datesInOrder = (value: { valid_from?: string | null; valid_to?: string | null }) =>
  !value.valid_from || !value.valid_to || value.valid_to >= value.valid_from;
const DATES_MESSAGE = { message: 'The "valid to" date must be on or after "valid from".', path: ['valid_to'] };

// ── Airstrips ──────────────────────────────────────────────────────────────

const airstripFields = {
  name: z.string().trim().min(2).max(80),
  slug: slugSchema.optional(),
  code: z
    .union([z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3}$/, 'The code is three letters or numbers, like KOT.'), z.literal('')])
    .optional()
    .nullable()
    .transform((value) => value || null),
  code_is_iata: z.boolean().optional(),
  area_served: optionalText(160),
  destination_id: z.union([z.string().uuid(), z.literal('')]).optional().nullable().transform((value) => value || null),
  lodge_ids: uuidList(12).optional(),
  drive_time: optionalText(80),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  short_description: optionalText(300),
  image_url: optionalUrl,
  image_alt: optionalText(200),
  sort_order: z.coerce.number().int().optional(),
  status: statusSchema.optional()
};

export const airstripCreateSchema = z.object(airstripFields).strict();
export const airstripUpdateSchema = z.object(airstripFields).partial().strict();

// ── Flight routes ──────────────────────────────────────────────────────────

export const departureSchema = z
  .object({
    departs: time,
    arrives: time,
    days: z.array(z.coerce.number().int().min(1).max(7)).min(1, 'Pick the days it flies.').max(7),
    aircraft: optionalText(80),
    via: uuidList(4).optional().nullable(),
    operator: z.enum(FLIGHT_OPERATORS).optional().nullable()
  })
  .strict()
  .transform((d) => ({ ...d, days: [...new Set(d.days)].sort((a, b) => a - b) }));

const faqSchema = z.object({ question: z.string().trim().min(3).max(200), answer: z.string().trim().min(3).max(2000) }).strict();

const routeFields = {
  from_airstrip_id: z.string().uuid(),
  to_airstrip_id: z.string().uuid(),
  slug: slugSchema.optional(),
  operator: z.enum(FLIGHT_OPERATORS).optional(),
  flight_minutes: z.coerce.number().int().min(1).max(1439).optional().nullable(),
  routing: z.enum(FLIGHT_ROUTINGS).optional().nullable(),
  via_airstrip_ids: uuidList(4).optional(),
  departures: z.array(departureSchema).max(40).optional(),
  // Admin only: the API refuses these from anyone without flight_routes.fares.
  net_fare_usd: z.coerce.number().min(0).max(100000).optional().nullable(),
  child_net_fare_usd: z.coerce.number().min(0).max(100000).optional().nullable(),
  markup_percent: z.coerce.number().min(0).max(300).optional().nullable(),
  valid_from: optionalDate,
  valid_to: optionalDate,
  intro: optionalText(20000),
  faqs: z.array(faqSchema).max(12).optional(),
  featured_tour_ids: uuidList(8).optional(),
  meta_title: optionalText(120),
  meta_description: optionalText(300),
  og_image_url: optionalUrl,
  noindex: z.boolean().optional(),
  reviewed_at: optionalDate,
  sort_order: z.coerce.number().int().optional(),
  status: statusSchema.optional()
};

export const flightRouteCreateSchema = z
  .object(routeFields)
  .strict()
  .refine((r) => r.from_airstrip_id !== r.to_airstrip_id, { message: 'A route needs two different airstrips.', path: ['to_airstrip_id'] })
  .refine(datesInOrder, DATES_MESSAGE);

export const flightRouteUpdateSchema = z
  .object(routeFields)
  .partial()
  .strict()
  .refine((r) => !r.from_airstrip_id || !r.to_airstrip_id || r.from_airstrip_id !== r.to_airstrip_id, {
    message: 'A route needs two different airstrips.',
    path: ['to_airstrip_id']
  })
  .refine(datesInOrder, DATES_MESSAGE);

// ── The hub page ───────────────────────────────────────────────────────────

export const flightHubUpdateSchema = z
  .object({
    status: statusSchema.optional(),
    h1: optionalText(160),
    answer: optionalText(1200),
    hero_image_url: optionalUrl,
    hero_image_alt: optionalText(200),
    meta_title: optionalText(120),
    meta_description: optionalText(300),
    og_image_url: optionalUrl,
    noindex: z.boolean().optional(),
    key_facts: z
      .array(z.object({ label: z.string().trim().min(1).max(60), value: z.string().trim().min(1).max(80) }).strict())
      .max(6)
      .optional(),
    // The editor blocks, in the destination-guide block format.
    guide: z.array(z.object({ type: z.string() }).passthrough()).max(60).optional(),
    featured_tour_ids: uuidList(6).optional(),
    sources_note: optionalText(600),
    reviewed_at: optionalDate,
    valid_from: optionalDate,
    valid_to: optionalDate
  })
  .strict()
  .refine(datesInOrder, DATES_MESSAGE);
