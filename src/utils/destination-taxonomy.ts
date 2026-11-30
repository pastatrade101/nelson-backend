/**
 * The destination hierarchy (Nelson's "Destination Hubs & Mapping" brief):
 * four hubs, a fixed list of regions in each, and the kinds of record.
 *
 * These lists are the only place the values are defined on the API, so labels
 * can no longer drift ("Narok County", "East Africa"). The frontend keeps the
 * same lists in `src/lib/destinationHubs.ts`; change both together.
 */

export const HUB_KEYS = ['tanzania', 'kilimanjaro', 'zanzibar', 'kenya'] as const;
export type HubKey = (typeof HUB_KEYS)[number];

export const DESTINATION_KINDS = ['hub', 'region', 'place', 'route', 'gateway'] as const;
export type DestinationKind = (typeof DESTINATION_KINDS)[number];

/** What Google and AI tools are told: Zanzibar and Kilimanjaro are in Tanzania. */
export const DESTINATION_COUNTRIES = ['Tanzania', 'Kenya'] as const;

/** Regions per hub, in display order. */
export const HUB_REGIONS: Record<HubKey, readonly string[]> = {
  tanzania: ['Northern Circuit', 'Southern Circuit', 'Western Tanzania', 'Coast', 'Gateway'],
  kilimanjaro: ['Routes', 'Warm-up climb', 'Gateway'],
  zanzibar: ['Unguja', 'Pemba'],
  kenya: ['Southern Kenya', 'Rift Valley Lakes', 'Laikipia & the North', 'Gateway']
};

/** Kinds that must name a region. */
const NEEDS_REGION: readonly string[] = ['place', 'route', 'gateway'];

export const SHORT_DESCRIPTION_MAX = 160;

const isHub = (value: unknown): value is HubKey => typeof value === 'string' && (HUB_KEYS as readonly string[]).includes(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/**
 * Problems with a destination's hub, kind and region, whatever its status:
 * a region that is not one of its hub's regions, a hub page whose address is
 * not the hub's own. Empty when fine.
 */
export const taxonomyIssues = (record: Record<string, unknown>): string[] => {
  const issues: string[] = [];
  const kind = text(record.kind);
  const hub = record.hub;
  const region = text(record.region);
  if (hub && !isHub(hub)) issues.push(`Hub must be one of: ${HUB_KEYS.join(', ')}.`);
  if (region && isHub(hub) && !HUB_REGIONS[hub].includes(region)) {
    issues.push(`"${region}" is not a region of ${hub}. Choose one of: ${HUB_REGIONS[hub].join(', ')}.`);
  }
  if (kind === 'hub' && isHub(hub) && text(record.slug) && text(record.slug) !== hub) {
    issues.push(`A hub page lives at /destinations/${hub}, so its page address must be "${hub}".`);
  }
  if (kind === 'hub' && region) issues.push('A hub has no region; leave Region empty.');
  return issues;
};

/**
 * What stops a destination being published. Cards show the short description
 * and card image and never fall back to the main content, so both are required
 * (the Lake Nakuru card once showed raw JSON from the content field).
 */
export const publishIssues = (record: Record<string, unknown>): string[] => {
  const issues = [...taxonomyIssues(record)];
  const kind = text(record.kind);
  const short = text(record.short_description);
  if (!kind) issues.push('Choose a type (Hub, Region, Place, Route or Gateway).');
  if (!isHub(record.hub)) issues.push('Choose the hub this destination belongs to.');
  if (!(DESTINATION_COUNTRIES as readonly string[]).includes(text(record.country))) {
    issues.push(`Country must be ${DESTINATION_COUNTRIES.join(' or ')}.`);
  }
  if (NEEDS_REGION.includes(kind) && !text(record.region)) issues.push('Choose a region.');
  if (!short) issues.push('Add a short description; it is what the cards show.');
  else {
    if (short.length > SHORT_DESCRIPTION_MAX) {
      issues.push(`Keep the short description to ${SHORT_DESCRIPTION_MAX} characters (it has ${short.length}).`);
    }
    if (/<[a-z/][^>]*>/i.test(short) || /^[[{]/.test(short)) {
      issues.push('The short description must be plain text, without HTML or code.');
    }
  }
  if (!text(record.main_image_url) && !text(record.image_url)) issues.push('Add a card image.');
  return issues;
};
