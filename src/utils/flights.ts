/**
 * Tanzania safari flights (Nelson's "Tanzania Safari Flights Page" brief):
 * the rules shared by the flights API, kept free of database access so they
 * can be tested on their own.
 *
 * The public "from" fare is worked out here for the admin preview and by the
 * flight_routes_public view for the site (2026-11-30-flights.sql); the two
 * must agree: net × (1 + markup / 100), rounded up to the nearest US$5.
 */

export const FLIGHT_OPERATORS = ['Flightlink', 'Coastal', 'Auric'] as const;
export const FLIGHT_ROUTINGS = ['direct', 'via'] as const;

/** Columns only super admins and admins (flight_routes.fares) may see or set. */
export const FARE_FIELDS = ['net_fare_usd', 'child_net_fare_usd', 'markup_percent'] as const;

export const DEFAULT_MARKUP_PERCENT = 15;
export const DEFAULT_ROUND_TO_USD = 5;
export const DEFAULT_PRICE_LABEL = 'From US$ {fare} per person, one way. Included in your Emnel quote.';

export type Departure = {
  departs: string;
  arrives: string;
  /** ISO weekdays, 1 = Monday. */
  days: number[];
  aircraft?: string | null;
  via?: string[] | null;
  operator?: string | null;
};

const num = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** A website_settings value as a positive number, or the fallback. */
export const settingNumber = (value: unknown, fallback: number, { allowZero = true } = {}): number => {
  const n = num(value);
  if (n === null || n < 0 || (!allowZero && n === 0)) return fallback;
  return n;
};

/**
 * The public "from" fare in US dollars, or null when there is no net fare
 * ("Fare on request"). Worked in whole cents so 213 × 1.15 is 244.95, not
 * 244.95000000000002, before it is rounded up.
 */
export const fromFareUsd = (
  netFare: unknown,
  markupPercent: unknown,
  { globalMarkup = DEFAULT_MARKUP_PERCENT, roundTo = DEFAULT_ROUND_TO_USD } = {}
): number | null => {
  const net = num(netFare);
  if (net === null || net < 0) return null;
  const markup = num(markupPercent) ?? globalMarkup;
  const step = roundTo > 0 ? roundTo : DEFAULT_ROUND_TO_USD;
  const cents = Math.round(net * (100 + markup)); // net × (1 + markup/100) × 100
  return Math.ceil(cents / (step * 100)) * step;
};

/** "1 hr 05", "1 hr", "45 min" (the brief's style). */
export const flightTime = (minutes: unknown): string => {
  const m = num(minutes);
  if (m === null || m <= 0) return '';
  const hours = Math.floor(m / 60);
  const rest = Math.round(m % 60);
  if (!hours) return `${rest} min`;
  return rest ? `${hours} hr ${String(rest).padStart(2, '0')}` : `${hours} hr`;
};

/** "Arusha to Seronera". */
export const routeName = (from: { name?: string | null } | null | undefined, to: { name?: string | null } | null | undefined) =>
  `${from?.name ?? ''} to ${to?.name ?? ''}`.trim();

/** {from airstrip slug}-to-{to airstrip slug}: arusha-to-serengeti-seronera. */
export const routeSlug = (fromSlug: string, toSlug: string) => `${fromSlug}-to-${toSlug}`;

const isTime = (value: unknown) => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

/** Departures in time order, each with its days sorted and de-duplicated. */
export const sortDepartures = (departures: unknown): Departure[] =>
  (Array.isArray(departures) ? departures : [])
    .filter((d): d is Departure => Boolean(d) && typeof d === 'object' && isTime((d as Departure).departs))
    .map((d) => ({ ...d, days: [...new Set((Array.isArray(d.days) ? d.days : []).map(Number))].filter((n) => n >= 1 && n <= 7).sort((a, b) => a - b) }))
    .sort((a, b) => a.departs.localeCompare(b.departs));

/**
 * How often a route flies: departures that run every day of the week, and
 * departures across a whole week. "3 a day" when perDay > 0, else "5 a week".
 */
export const departureCounts = (departures: unknown) => {
  const list = sortDepartures(departures);
  return {
    perDay: list.filter((d) => d.days.length === 7).length,
    perWeek: list.reduce((total, d) => total + d.days.length, 0)
  };
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** What an airstrip still needs before it can be published. Empty when ready. */
export const airstripPublishIssues = (airstrip: Record<string, unknown>): string[] => {
  const issues: string[] = [];
  if (text(airstrip.name).length < 2) issues.push('Add the airstrip name.');
  if (!/^[A-Z0-9]{3}$/.test(text(airstrip.code))) issues.push('Add the three-letter airstrip code from the schedule.');
  if (num(airstrip.latitude) === null || num(airstrip.longitude) === null) {
    issues.push('Add the latitude and longitude, so the airstrip appears on the route map.');
  }
  if (!text(airstrip.area_served)) issues.push('Add the area the airstrip serves.');
  return issues;
};

type AirstripState = { id: string; name?: string | null; status?: string | null; deleted_at?: string | null };

/**
 * What a route still needs before it can be published. A route with no fare
 * may publish (it shows "Fare on request"), but not one with no times.
 */
export const routePublishIssues = (route: Record<string, unknown>, airstrips: Map<string, AirstripState>): string[] => {
  const issues: string[] = [];
  const live = (id: unknown) => {
    const a = typeof id === 'string' ? airstrips.get(id) : undefined;
    return Boolean(a && a.status === 'published' && !a.deleted_at);
  };
  if (!live(route.from_airstrip_id)) issues.push('Publish the departure airstrip first.');
  if (!live(route.to_airstrip_id)) issues.push('Publish the arrival airstrip first.');
  if (num(route.flight_minutes) === null) issues.push('Add the typical flight time.');
  if (!route.routing) issues.push('Choose Direct or Via.');
  if (route.routing === 'via' && !(Array.isArray(route.via_airstrip_ids) && route.via_airstrip_ids.length)) {
    issues.push('Add the airstrip(s) a "via" route stops at.');
  }
  if (!sortDepartures(route.departures).length) issues.push('Add at least one departure from the schedule.');
  if (!route.valid_from || !route.valid_to) issues.push('Add the dates the schedule is valid from and to.');
  return issues;
};

/** What the hub page still needs before it can be published. */
export const hubPublishIssues = (hub: Record<string, unknown>): string[] => {
  const issues: string[] = [];
  if (!text(hub.h1)) issues.push('Add the H1.');
  if (!text(hub.answer)) issues.push('Add the short answer under the H1.');
  if (!hub.reviewed_at) issues.push('Add the "last reviewed" date.');
  if (!hub.valid_from || !hub.valid_to) issues.push('Add the dates the schedule is valid from and to.');
  return issues;
};

/** A route row without the fare columns. */
export const withoutFares = <T extends Record<string, unknown>>(row: T): Omit<T, (typeof FARE_FIELDS)[number]> => {
  const copy: Record<string, unknown> = { ...row };
  for (const field of FARE_FIELDS) delete copy[field];
  return copy as Omit<T, (typeof FARE_FIELDS)[number]>;
};
