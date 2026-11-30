/**
 * Tanzania safari flights (Nelson's brief, 21 Nov 2026; 2026-11-30-flights.sql).
 *
 * Public (no sign-in): the hub, the route pages, a list of live routes (the
 * sitemap, llms.txt, "Flights on this safari") and the flight access lines on
 * destination and lodge pages. They read flight_routes_public, which has no
 * net fare or markup columns, so a fare can only reach the site as the
 * rounded "from" fare. Drafts are never served here, whatever the query.
 *
 * Admin (signed in): the Airstrips and Flight Routes collections and the hub
 * page. Net fares and markups are sent to, and accepted from, only those
 * with flight_routes.fares (super admins and admins).
 */
import type { Request } from 'express';
import { rolePermissions, type PermissionKey } from '../config/permissions';
import { supabase } from '../config/supabase';
import { safeAudit } from '../services/audit.service';
import { createUniqueSlug } from '../services/slug.service';
import { AppError, sendSuccess } from '../utils/api-response';
import { asyncHandler } from '../utils/async-handler';
import {
  airstripPublishIssues,
  DEFAULT_MARKUP_PERCENT,
  DEFAULT_PRICE_LABEL,
  DEFAULT_ROUND_TO_USD,
  departureCounts,
  FARE_FIELDS,
  flightTime,
  fromFareUsd,
  hubPublishIssues,
  routeName,
  routePublishIssues,
  routeSlug,
  settingNumber,
  sortDepartures,
  withoutFares
} from '../utils/flights';
import { getQueryString } from '../utils/query';
import { attachThumbnails } from '../utils/supabase-helpers';

type Row = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ARUSHA = 'ARK';
const ZANZIBAR = 'ZNZ';

const AIRSTRIP_REF = 'id,name,slug,code,code_is_iata,status,deleted_at';
const AIRSTRIP_PUBLIC =
  'id,name,slug,code,code_is_iata,area_served,destination_id,lodge_ids,drive_time,latitude,longitude,short_description,image_url,image_alt,sort_order,updated_at';
const HUB_PUBLIC =
  'status,h1,answer,hero_image_url,hero_image_alt,meta_title,meta_description,og_image_url,noindex,key_facts,guide,featured_tour_ids,sources_note,reviewed_at,valid_from,valid_to,updated_at';
const TOUR_CARD =
  'id,title,slug,short_description,duration_days,duration_nights,price_from,currency,main_image_url,banner_image_url,comfort_tiers,budget_tier,is_featured';

const can = (req: Request, permission: PermissionKey) =>
  req.user?.role === 'super_admin' || Boolean(req.user && rolePermissions[req.user.role]?.includes(permission));

const fail = (message: string, error: unknown): never => {
  throw new AppError(message, 500, [error]);
};

const unique = <T>(list: T[]) => [...new Set(list)];
const uuids = (value: string) => unique(value.split(',').map((s) => s.trim()).filter((s) => UUID.test(s)));

/** Postgres unique violation, with the index it broke. */
const uniqueViolation = (error: unknown) => {
  const e = error as { code?: string; message?: string; details?: string } | null;
  return e?.code === '23505' ? `${e.message ?? ''} ${e.details ?? ''}` : '';
};

const publishError = (what: string, issues: string[]) =>
  new AppError(`This ${what} can't be published yet: ${issues.join(' ')}`, 422, issues.map((message) => ({ message })));

// ── Settings ───────────────────────────────────────────────────────────────

const loadPricing = async () => {
  const { data, error } = await supabase
    .from('website_settings')
    .select('setting_key,setting_value')
    .in('setting_key', ['flight_markup_percent', 'flight_fare_round_usd', 'flight_price_label'])
    .is('deleted_at', null);
  if (error) fail('Unable to fetch flight settings.', error);
  const values = new Map((data ?? []).map((row) => [row.setting_key as string, row.setting_value as unknown]));
  const label = values.get('flight_price_label');
  return {
    markup: settingNumber(values.get('flight_markup_percent'), DEFAULT_MARKUP_PERCENT),
    roundTo: settingNumber(values.get('flight_fare_round_usd'), DEFAULT_ROUND_TO_USD, { allowZero: false }),
    label: typeof label === 'string' && label.includes('{fare}') ? label : DEFAULT_PRICE_LABEL
  };
};

// ── Airstrips ──────────────────────────────────────────────────────────────

type AirstripRef = { id: string; name: string; slug: string; code: string | null; code_is_iata: boolean; published: boolean };

/** Every airstrip that is not deleted, for naming the ends and stops of routes. */
const loadAirstripRefs = async () => {
  const { data, error } = await supabase.from('airstrips').select(AIRSTRIP_REF).is('deleted_at', null);
  if (error) fail('Unable to fetch airstrips.', error);
  return new Map(
    ((data ?? []) as Row[]).map((a) => [
      a.id as string,
      {
        id: a.id as string,
        name: a.name as string,
        slug: a.slug as string,
        code: (a.code as string | null) ?? null,
        code_is_iata: Boolean(a.code_is_iata),
        published: a.status === 'published'
      } satisfies AirstripRef
    ])
  );
};

/** Published airstrips with their destination and published lodges. */
const loadPublicAirstrips = async (ids?: string[]) => {
  let query = supabase
    .from('airstrips')
    .select(AIRSTRIP_PUBLIC)
    .eq('status', 'published')
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (ids) query = query.in('id', ids.length ? ids : ['00000000-0000-4000-8000-000000000000']);
  const { data, error } = await query;
  if (error) fail('Unable to fetch airstrips.', error);
  const rows = (data ?? []) as Row[];

  const destinationIds = unique(rows.map((a) => a.destination_id).filter((id): id is string => typeof id === 'string'));
  const lodgeIds = unique(rows.flatMap((a) => (Array.isArray(a.lodge_ids) ? (a.lodge_ids as string[]) : [])));
  const [destinations, lodges] = await Promise.all([
    destinationIds.length
      ? supabase.from('destinations').select('id,name,slug,kind,hub').in('id', destinationIds).eq('status', 'published').is('deleted_at', null)
      : Promise.resolve({ data: [], error: null }),
    lodgeIds.length
      ? supabase.from('lodges').select('id,name,slug').in('id', lodgeIds).eq('status', 'published').is('deleted_at', null)
      : Promise.resolve({ data: [], error: null })
  ]);
  if (destinations.error) fail('Unable to fetch airstrip destinations.', destinations.error);
  if (lodges.error) fail('Unable to fetch airstrip lodges.', lodges.error);
  const destinationById = new Map(((destinations.data ?? []) as Row[]).map((d) => [d.id as string, d]));
  const lodgeById = new Map(((lodges.data ?? []) as Row[]).map((l) => [l.id as string, l]));

  return rows.map(({ destination_id, lodge_ids, ...airstrip }): Row => ({
    ...airstrip,
    latitude: airstrip.latitude == null ? null : Number(airstrip.latitude),
    longitude: airstrip.longitude == null ? null : Number(airstrip.longitude),
    destination: (typeof destination_id === 'string' && destinationById.get(destination_id)) || null,
    lodges: (Array.isArray(lodge_ids) ? (lodge_ids as string[]) : []).map((id) => lodgeById.get(id)).filter(Boolean)
  }));
};

// ── Routes ─────────────────────────────────────────────────────────────────

/** A route from flight_routes_public as the site uses it. `lean` drops the page copy. */
const shapeRoute = (row: Row, refs: Map<string, AirstripRef>, { lean = false } = {}) => {
  const ref = (id: unknown) => (typeof id === 'string' ? refs.get(id) ?? null : null);
  const from = ref(row.from_airstrip_id);
  const to = ref(row.to_airstrip_id);
  const counts = departureCounts(row.departures);
  const base = {
    id: row.id as string,
    slug: row.slug as string,
    name: routeName(from, to),
    from,
    to,
    operator: row.operator as string,
    flight_minutes: (row.flight_minutes as number | null) ?? null,
    flight_time: flightTime(row.flight_minutes),
    routing: (row.routing as string | null) ?? null,
    via: (Array.isArray(row.via_airstrip_ids) ? row.via_airstrip_ids : []).map(ref).filter(Boolean) as AirstripRef[],
    departures_per_day: counts.perDay,
    departures_per_week: counts.perWeek,
    from_fare_usd: row.from_fare_usd == null ? null : Number(row.from_fare_usd),
    valid_from: (row.valid_from as string | null) ?? null,
    valid_to: (row.valid_to as string | null) ?? null,
    reviewed_at: (row.reviewed_at as string | null) ?? null,
    noindex: Boolean(row.noindex),
    sort_order: (row.sort_order as number | null) ?? 0,
    updated_at: row.updated_at as string
  };
  if (lean) return base;
  return {
    ...base,
    departures: sortDepartures(row.departures).map((d) => ({
      departs: d.departs,
      arrives: d.arrives,
      days: d.days,
      aircraft: d.aircraft ?? null,
      operator: d.operator ?? null,
      via: (d.via ?? []).map(ref).filter(Boolean)
    })),
    intro: (row.intro as string | null) ?? null,
    faqs: Array.isArray(row.faqs) ? row.faqs : [],
    meta_title: (row.meta_title as string | null) ?? null,
    meta_description: (row.meta_description as string | null) ?? null,
    og_image_url: (row.og_image_url as string | null) ?? null
  };
};

type LeanRoute = ReturnType<typeof shapeRoute>;

/** Arusha and Zanzibar first (the two the brief names), then the CMS order. */
const gatewayOrder = (a: LeanRoute, b: LeanRoute) => {
  const rank = (r: LeanRoute) => (r.from?.code === ARUSHA ? 0 : r.from?.code === ZANZIBAR ? 1 : 2);
  return rank(a) - rank(b) || a.sort_order - b.sort_order;
};

// ── Tours ──────────────────────────────────────────────────────────────────

const publishedTours = () => supabase.from('tours').select(TOUR_CARD).eq('status', 'published').is('deleted_at', null);

/** Published tours by id, in the order given. */
const loadTourCards = async (ids: string[]) => {
  if (!ids.length) return [];
  const { data, error } = await publishedTours().in('id', ids);
  if (error) fail('Unable to fetch tours.', error);
  const byId = new Map(((data ?? []) as Row[]).map((t) => [t.id as string, t]));
  const rows = ids.map((id) => byId.get(id)).filter((t): t is Row => Boolean(t));
  await attachThumbnails('tours', rows);
  return rows;
};

/** Published tours whose "Flights in this itinerary" includes any of these routes. */
const loadToursUsing = async (routeIds: string[], limit: number) => {
  if (!routeIds.length) return [];
  const { data, error } = await publishedTours()
    .overlaps('flight_route_ids', routeIds)
    .order('is_featured', { ascending: false })
    .order('updated_at', { ascending: false })
    .limit(limit);
  if (error) fail('Unable to fetch tours.', error);
  const rows = (data ?? []) as Row[];
  await attachThumbnails('tours', rows);
  return rows;
};

const dedupeById = (rows: Row[]) => {
  const seen = new Set<unknown>();
  return rows.filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)));
};

// ── Public ─────────────────────────────────────────────────────────────────

const loadPublicRouteRows = async (build?: (query: ReturnType<typeof routeQuery>) => ReturnType<typeof routeQuery>) => {
  const query = build ? build(routeQuery()) : routeQuery();
  const { data, error } = await query;
  if (error) fail('Unable to fetch flight routes.', error);
  return (data ?? []) as Row[];
};
const routeQuery = () =>
  supabase.from('flight_routes_public').select('*').order('sort_order', { ascending: true }).order('slug', { ascending: true });

/** GET /api/flights — the hub page. 404 until the hub is published. */
export const getFlightsHub = asyncHandler(async (_req, res) => {
  const { data: hub, error } = await supabase.from('flight_hub').select(HUB_PUBLIC).eq('id', true).maybeSingle();
  if (error) fail('Unable to fetch the flights page.', error);
  if (!hub || hub.status !== 'published') throw new AppError('Record not found.', 404);

  const [refs, rows, airstrips, pricing] = await Promise.all([loadAirstripRefs(), loadPublicRouteRows(), loadPublicAirstrips(), loadPricing()]);
  const routes = rows.map((row) => shapeRoute(row, refs, { lean: true }));
  const featured = Array.isArray(hub.featured_tour_ids) ? (hub.featured_tour_ids as string[]) : [];
  const tours = featured.length ? await loadTourCards(featured) : await loadToursUsing(routes.map((r) => r.id), 4);
  const { status: _status, featured_tour_ids: _featured, ...page } = hub as Row;

  return sendSuccess(res, 'Flights page fetched successfully.', {
    hub: page,
    routes,
    airstrips,
    tours,
    price_label: pricing.label
  });
});

const hubState = async () => {
  const { data, error } = await supabase.from('flight_hub').select('status,noindex').eq('id', true).maybeSingle();
  if (error) fail('Unable to fetch the flights page.', error);
  const published = data?.status === 'published';
  return { hub_published: published, hub_indexable: published && !data?.noindex };
};

/**
 * GET /api/flights/routes[?ids=a,b] — live routes, for the sitemap, llms.txt
 * and tour pages. ?summary=1 answers only whether the hub is live (the footer).
 */
export const listFlightRoutes = asyncHandler(async (req, res) => {
  if (getQueryString(req.query, 'summary') === '1') {
    return sendSuccess(res, 'Flights page state fetched successfully.', await hubState());
  }
  const idsParam = getQueryString(req.query, 'ids');
  const ids = idsParam ? uuids(idsParam).slice(0, 50) : null;
  if (ids && !ids.length) return sendSuccess(res, 'Flight routes fetched successfully.', { items: [] });
  const [refs, rows, hub] = await Promise.all([
    loadAirstripRefs(),
    loadPublicRouteRows((query) => (ids ? query.in('id', ids) : query)),
    hubState()
  ]);
  return sendSuccess(res, 'Flight routes fetched successfully.', {
    items: rows.map((row) => shapeRoute(row, refs, { lean: true })),
    ...hub
  });
});

/** GET /api/flights/routes/:slug — one route page. */
export const getFlightRoute = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug ?? '');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw new AppError('Record not found.', 404);
  const { data: row, error } = await supabase.from('flight_routes_public').select('*').eq('slug', slug).maybeSingle();
  if (error) fail('Unable to fetch the flight route.', error);
  if (!row) throw new AppError('Record not found.', 404);

  const from = row.from_airstrip_id as string;
  const to = row.to_airstrip_id as string;
  const featured = Array.isArray(row.featured_tour_ids) ? (row.featured_tour_ids as string[]) : [];
  const [refs, strips, relatedRows, featuredTours, autoTours, pricing, hub] = await Promise.all([
    loadAirstripRefs(),
    loadPublicAirstrips([from, to]),
    // The return flight and onward connections from where this one lands.
    loadPublicRouteRows((query) => query.or(`from_airstrip_id.eq.${to},and(to_airstrip_id.eq.${to},from_airstrip_id.neq.${from})`).neq('id', row.id as string)),
    loadTourCards(featured),
    loadToursUsing([row.id as string], 6),
    loadPricing(),
    hubState()
  ]);

  const related = relatedRows
    .map((r) => shapeRoute(r, refs, { lean: true }))
    .sort((a, b) => {
      // Return flight, then onward from the arrival airstrip, then other routes into it.
      const rank = (r: LeanRoute) => (r.to?.id === from && r.from?.id === to ? 0 : r.from?.id === to ? 1 : 2);
      return rank(a) - rank(b) || a.sort_order - b.sort_order;
    })
    .slice(0, 6);

  return sendSuccess(res, 'Flight route fetched successfully.', {
    route: shapeRoute(row as Row, refs),
    from_airstrip: strips.find((a) => a.id === from) ?? null,
    to_airstrip: strips.find((a) => a.id === to) ?? null,
    related,
    tours: dedupeById([...featuredTours, ...autoTours]).slice(0, 6),
    price_label: pricing.label,
    hub_published: hub.hub_published
  });
});

/**
 * GET /api/flights/access?destination=<id> | ?airstrips=<id,id> | ?lodge=<id>
 * The airstrips that serve a destination or lodge, each with the live routes
 * into it (Arusha and Zanzibar first): the destination pages' Flight access
 * block and the lodge pages' "Nearest airstrip" line.
 */
export const getFlightAccess = asyncHandler(async (req, res) => {
  const airstripIds = uuids(getQueryString(req.query, 'airstrips')).slice(0, 8);
  const destination = getQueryString(req.query, 'destination');
  const lodge = getQueryString(req.query, 'lodge');

  let query = supabase
    .from('airstrips')
    .select('id,name,slug,code,code_is_iata,area_served,drive_time,sort_order')
    .eq('status', 'published')
    .is('deleted_at', null)
    .order('sort_order', { ascending: true });
  if (airstripIds.length) query = query.in('id', airstripIds);
  else if (UUID.test(destination)) query = query.eq('destination_id', destination);
  else if (UUID.test(lodge)) query = query.contains('lodge_ids', [lodge]);
  else return sendSuccess(res, 'Flight access fetched successfully.', { airstrips: [] });

  const { data, error } = await query;
  if (error) fail('Unable to fetch airstrips.', error);
  const strips = (data ?? []) as Row[];
  if (!strips.length) return sendSuccess(res, 'Flight access fetched successfully.', { airstrips: [] });

  const [refs, rows] = await Promise.all([
    loadAirstripRefs(),
    loadPublicRouteRows((q) => q.in('to_airstrip_id', strips.map((a) => a.id as string)))
  ]);
  const inbound = rows.map((row) => shapeRoute(row, refs, { lean: true }));
  return sendSuccess(res, 'Flight access fetched successfully.', {
    airstrips: strips.map((a) => ({
      ...a,
      inbound: inbound.filter((r) => r.to?.id === a.id).sort(gatewayOrder)
    }))
  });
});

// ── Admin: airstrips ───────────────────────────────────────────────────────

const fetchById = async (table: string, id: string) => {
  if (!UUID.test(id)) throw new AppError('Record not found.', 404);
  const { data, error } = await supabase.from(table).select('*').eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) fail(`Unable to fetch ${table}.`, error);
  if (!data) throw new AppError('Record not found.', 404);
  return data as Row;
};

/** A status change needs the collection's publish permission. */
const assertCanChangeStatus = (req: Request, permission: PermissionKey, from: unknown, to: unknown) => {
  if (to !== undefined && to !== (from ?? 'draft') && (from === 'published' || to === 'published') && !can(req, permission)) {
    throw new AppError('You do not have permission to publish or unpublish this.', 403);
  }
};

const codeTaken = (error: unknown, code: unknown) => {
  if (uniqueViolation(error).includes('idx_airstrips_code')) {
    throw new AppError(`Another airstrip already uses the code ${String(code)}.`, 409);
  }
};

export const adminListAirstrips = asyncHandler(async (_req, res) => {
  const [{ data, error }, routes] = await Promise.all([
    supabase.from('airstrips').select('*').is('deleted_at', null).order('sort_order', { ascending: true }).order('name', { ascending: true }),
    supabase.from('flight_routes').select('from_airstrip_id,to_airstrip_id').is('deleted_at', null)
  ]);
  if (error) fail('Unable to fetch airstrips.', error);
  if (routes.error) fail('Unable to fetch flight routes.', routes.error);
  const uses = new Map<string, number>();
  for (const r of (routes.data ?? []) as Row[]) {
    for (const id of [r.from_airstrip_id, r.to_airstrip_id]) uses.set(id as string, (uses.get(id as string) ?? 0) + 1);
  }
  const items = ((data ?? []) as Row[]).map((a) => ({ ...a, route_count: uses.get(a.id as string) ?? 0 }));
  return sendSuccess(res, 'Airstrips fetched successfully.', { items });
});

export const adminCreateAirstrip = asyncHandler(async (req, res) => {
  const body = { ...(req.body as Row) };
  assertCanChangeStatus(req, 'airstrips.publish', 'draft', body.status);
  if (body.status === 'published') {
    const issues = airstripPublishIssues(body);
    if (issues.length) throw publishError('airstrip', issues);
  }
  body.slug = await createUniqueSlug('airstrips', String(body.slug || body.name));
  body.created_by = req.user?.sub ?? null;
  body.updated_by = req.user?.sub ?? null;

  const { data, error } = await supabase.from('airstrips').insert(body).select('*').single();
  if (error) {
    codeTaken(error, body.code);
    fail('Unable to create the airstrip.', error);
  }
  await safeAudit({ action: 'create', entityId: data.id, entityType: 'airstrips', newData: data, req });
  return sendSuccess(res, 'Airstrip created successfully.', data, 201);
});

export const adminUpdateAirstrip = asyncHandler(async (req, res) => {
  const current = await fetchById('airstrips', req.params.id);
  const body = { ...(req.body as Row) };
  assertCanChangeStatus(req, 'airstrips.publish', current.status, body.status);
  const next = { ...current, ...body };
  if (next.status === 'published') {
    const issues = airstripPublishIssues(next);
    if (issues.length) throw publishError('airstrip', issues);
  }
  if (typeof body.slug === 'string' && body.slug !== current.slug) {
    body.slug = await createUniqueSlug('airstrips', body.slug, current.id as string);
  }
  body.updated_by = req.user?.sub ?? null;

  const { data, error } = await supabase.from('airstrips').update(body).eq('id', current.id as string).select('*').single();
  if (error) {
    codeTaken(error, body.code);
    fail('Unable to save the airstrip.', error);
  }
  await safeAudit({ action: 'update', entityId: data.id, entityType: 'airstrips', oldData: current, newData: data, req });
  return sendSuccess(res, 'Airstrip saved successfully.', data);
});

export const adminDeleteAirstrip = asyncHandler(async (req, res) => {
  const current = await fetchById('airstrips', req.params.id);
  const { count, error } = await supabase
    .from('flight_routes')
    .select('id', { count: 'exact', head: true })
    .is('deleted_at', null)
    .or(`from_airstrip_id.eq.${current.id},to_airstrip_id.eq.${current.id}`);
  if (error) fail('Unable to check the airstrip\'s routes.', error);
  if (count) {
    throw new AppError(`${current.name} is used by ${count} route${count === 1 ? '' : 's'}. Delete or change ${count === 1 ? 'it' : 'them'} first.`, 409);
  }
  const { error: deleteError } = await supabase.from('airstrips').update({ deleted_at: new Date().toISOString() }).eq('id', current.id as string);
  if (deleteError) fail('Unable to delete the airstrip.', deleteError);
  await safeAudit({ action: 'delete', entityId: current.id as string, entityType: 'airstrips', oldData: current, req });
  return sendSuccess(res, 'Airstrip deleted successfully.');
});

// ── Admin: flight routes ───────────────────────────────────────────────────

/** A route row for the admin: fares only for flight_routes.fares, plus the public "from" fare. */
const adminRoute = (row: Row, pricing: { markup: number; roundTo: number }, fares: boolean) => {
  const counts = departureCounts(row.departures);
  return {
    ...(fares ? row : withoutFares(row)),
    departures: sortDepartures(row.departures),
    has_fare: row.net_fare_usd != null,
    from_fare_usd: fromFareUsd(row.net_fare_usd, row.markup_percent, { globalMarkup: pricing.markup, roundTo: pricing.roundTo }),
    departures_per_day: counts.perDay,
    departures_per_week: counts.perWeek
  };
};

const assertFareAccess = (req: Request, body: Row) => {
  if (FARE_FIELDS.some((field) => field in body) && !can(req, 'flight_routes.fares')) {
    throw new AppError('Only super admins and admins can set flight fares and markups.', 403);
  }
};

/** Every airstrip a route names must exist (not deleted). */
const assertAirstrips = (route: Row, refs: Map<string, AirstripRef>) => {
  const named = [
    route.from_airstrip_id,
    route.to_airstrip_id,
    ...(Array.isArray(route.via_airstrip_ids) ? route.via_airstrip_ids : []),
    ...sortDepartures(route.departures).flatMap((d) => d.via ?? [])
  ];
  const missing = named.filter((id) => typeof id !== 'string' || !refs.has(id));
  if (missing.length) throw new AppError('Pick airstrips from the Airstrips list; one of them no longer exists.', 422);
};

const pairTaken = async (from: string, to: string, ignoreId?: string) => {
  let query = supabase.from('flight_routes').select('id').eq('from_airstrip_id', from).eq('to_airstrip_id', to).is('deleted_at', null).limit(1);
  if (ignoreId) query = query.neq('id', ignoreId);
  const { data, error } = await query;
  if (error) fail('Unable to check the route.', error);
  return Boolean(data?.length);
};

const assertRoutePublishable = (route: Row, refs: Map<string, AirstripRef>) => {
  if (route.status !== 'published') return;
  const states = new Map([...refs].map(([id, a]) => [id, { id, name: a.name, status: a.published ? 'published' : 'draft' }]));
  const issues = routePublishIssues(route, states);
  if (issues.length) throw publishError('route', issues);
};

export const adminListRoutes = asyncHandler(async (req, res) => {
  const [{ data, error }, pricing] = await Promise.all([
    supabase.from('flight_routes').select('*').is('deleted_at', null).order('sort_order', { ascending: true }).order('slug', { ascending: true }),
    loadPricing()
  ]);
  if (error) fail('Unable to fetch flight routes.', error);
  const fares = can(req, 'flight_routes.fares');
  return sendSuccess(res, 'Flight routes fetched successfully.', {
    items: ((data ?? []) as Row[]).map((row) => adminRoute(row, pricing, fares)),
    can_edit_fares: fares,
    pricing: fares ? { markup_percent: pricing.markup, round_to_usd: pricing.roundTo } : null
  });
});

export const adminGetRoute = asyncHandler(async (req, res) => {
  const [row, pricing] = await Promise.all([fetchById('flight_routes', req.params.id), loadPricing()]);
  return sendSuccess(res, 'Flight route fetched successfully.', adminRoute(row, pricing, can(req, 'flight_routes.fares')));
});

export const adminCreateRoute = asyncHandler(async (req, res) => {
  const body = { ...(req.body as Row) };
  assertFareAccess(req, body);
  assertCanChangeStatus(req, 'flight_routes.publish', 'draft', body.status);
  const refs = await loadAirstripRefs();
  assertAirstrips(body, refs);
  assertRoutePublishable(body, refs);

  const from = refs.get(body.from_airstrip_id as string)!;
  const to = refs.get(body.to_airstrip_id as string)!;
  if (await pairTaken(from.id, to.id)) throw new AppError(`There is already a route from ${from.name} to ${to.name}.`, 409);
  body.slug = await createUniqueSlug('flight_routes', String(body.slug || routeSlug(from.slug, to.slug)));
  body.created_by = req.user?.sub ?? null;
  body.updated_by = req.user?.sub ?? null;

  const { data, error } = await supabase.from('flight_routes').insert(body).select('*').single();
  if (error) {
    if (uniqueViolation(error).includes('idx_flight_routes_pair')) throw new AppError(`There is already a route from ${from.name} to ${to.name}.`, 409);
    fail('Unable to create the route.', error);
  }
  await safeAudit({ action: 'create', entityId: data.id, entityType: 'flight_routes', newData: data, req });
  return sendSuccess(res, 'Flight route created successfully.', adminRoute(data, await loadPricing(), can(req, 'flight_routes.fares')), 201);
});

export const adminUpdateRoute = asyncHandler(async (req, res) => {
  const current = await fetchById('flight_routes', req.params.id);
  const body = { ...(req.body as Row) };
  assertFareAccess(req, body);
  assertCanChangeStatus(req, 'flight_routes.publish', current.status, body.status);
  const next = { ...current, ...body };
  if (next.from_airstrip_id === next.to_airstrip_id) throw new AppError('A route needs two different airstrips.', 422);
  const refs = await loadAirstripRefs();
  assertAirstrips(next, refs);
  assertRoutePublishable(next, refs);

  const ends = next.from_airstrip_id !== current.from_airstrip_id || next.to_airstrip_id !== current.to_airstrip_id;
  if (ends) {
    const from = refs.get(next.from_airstrip_id as string)!;
    const to = refs.get(next.to_airstrip_id as string)!;
    if (await pairTaken(from.id, to.id, current.id as string)) throw new AppError(`There is already a route from ${from.name} to ${to.name}.`, 409);
    // New ends make a new address unless one was typed.
    if (typeof body.slug !== 'string') body.slug = routeSlug(from.slug, to.slug);
  }
  if (typeof body.slug === 'string' && body.slug !== current.slug) {
    body.slug = await createUniqueSlug('flight_routes', body.slug, current.id as string);
  }
  body.updated_by = req.user?.sub ?? null;

  const { data, error } = await supabase.from('flight_routes').update(body).eq('id', current.id as string).select('*').single();
  if (error) {
    if (uniqueViolation(error).includes('idx_flight_routes_pair')) throw new AppError('There is already a route between those airstrips.', 409);
    fail('Unable to save the route.', error);
  }
  await safeAudit({ action: 'update', entityId: data.id, entityType: 'flight_routes', oldData: current, newData: data, req });
  return sendSuccess(res, 'Flight route saved successfully.', adminRoute(data, await loadPricing(), can(req, 'flight_routes.fares')));
});

export const adminDeleteRoute = asyncHandler(async (req, res) => {
  const current = await fetchById('flight_routes', req.params.id);
  const { error } = await supabase.from('flight_routes').update({ deleted_at: new Date().toISOString() }).eq('id', current.id as string);
  if (error) fail('Unable to delete the route.', error);
  await safeAudit({ action: 'delete', entityId: current.id as string, entityType: 'flight_routes', oldData: current, req });
  return sendSuccess(res, 'Flight route deleted successfully.');
});

// ── Admin: the hub page ────────────────────────────────────────────────────

const loadHub = async () => {
  const { data, error } = await supabase.from('flight_hub').select('*').eq('id', true).maybeSingle();
  if (error) fail('Unable to fetch the flights page.', error);
  if (data) return data as Row;
  const { data: created, error: createError } = await supabase.from('flight_hub').insert({ id: true }).select('*').single();
  if (createError) fail('Unable to create the flights page.', createError);
  return created as Row;
};

export const adminGetHub = asyncHandler(async (_req, res) => {
  return sendSuccess(res, 'Flights page fetched successfully.', await loadHub());
});

export const adminUpdateHub = asyncHandler(async (req, res) => {
  const current = await loadHub();
  const body = { ...(req.body as Row) };
  assertCanChangeStatus(req, 'flight_routes.publish', current.status, body.status);
  const next = { ...current, ...body };
  if (next.status === 'published') {
    const issues = hubPublishIssues(next);
    if (issues.length) throw publishError('page', issues);
  }
  body.updated_by = req.user?.sub ?? null;
  const { data, error } = await supabase.from('flight_hub').update(body).eq('id', true).select('*').single();
  if (error) fail('Unable to save the flights page.', error);
  await safeAudit({ action: 'update', entityId: 'flight_hub', entityType: 'flight_hub', oldData: current, newData: data, req });
  return sendSuccess(res, 'Flights page saved successfully.', data);
});
