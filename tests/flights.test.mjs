import test from 'node:test';
import assert from 'node:assert/strict';
import {
  airstripPublishIssues,
  departureCounts,
  flightTime,
  fromFareUsd,
  hubPublishIssues,
  routeName,
  routePublishIssues,
  routeSlug,
  settingNumber,
  sortDepartures,
  withoutFares
} from '../src/utils/flights.ts';
import {
  airstripCreateSchema,
  airstripUpdateSchema,
  flightHubUpdateSchema,
  flightRouteCreateSchema,
  flightRouteUpdateSchema
} from '../src/schemas/flights.schema.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';

test('the from fare is net plus markup, rounded up to US$5 (same cases as the SQL view)', () => {
  assert.equal(fromFareUsd(100, null), 115);
  assert.equal(fromFareUsd(213, null), 245); // 244.95
  assert.equal(fromFareUsd(213, 20), 260); // 255.60
  assert.equal(fromFareUsd(100, null, { globalMarkup: 10 }), 110);
  assert.equal(fromFareUsd('99.99', null), 115);
  assert.equal(fromFareUsd(200, 0), 200); // already a multiple of 5
  assert.equal(fromFareUsd(100, null, { roundTo: 10 }), 120);
});

test('no net fare means "Fare on request"', () => {
  assert.equal(fromFareUsd(null, 15), null);
  assert.equal(fromFareUsd('', 15), null);
  assert.equal(fromFareUsd(undefined, null), null);
  assert.equal(fromFareUsd(-5, null), null);
});

test('settings fall back when the value is missing or nonsense', () => {
  assert.equal(settingNumber(15, 15), 15);
  assert.equal(settingNumber('12.5', 15), 12.5);
  assert.equal(settingNumber('abc', 15), 15);
  assert.equal(settingNumber(-1, 15), 15);
  assert.equal(settingNumber(0, 5, { allowZero: false }), 5);
  assert.equal(settingNumber(null, 5), 5);
});

test('flight times read like the brief', () => {
  assert.equal(flightTime(60), '1 hr');
  assert.equal(flightTime(65), '1 hr 05');
  assert.equal(flightTime(70), '1 hr 10');
  assert.equal(flightTime(45), '45 min');
  assert.equal(flightTime(null), '');
  assert.equal(flightTime(0), '');
});

test('route names and addresses come from the two airstrips', () => {
  assert.equal(routeName({ name: 'Arusha' }, { name: 'Seronera' }), 'Arusha to Seronera');
  assert.equal(routeSlug('arusha', 'serengeti-seronera'), 'arusha-to-serengeti-seronera');
});

test('departures: sorted by time, days cleaned, daily and weekly counts', () => {
  const departures = [
    { departs: '14:00', arrives: '15:00', days: [7, 1, 1, 3] },
    { departs: '07:30', arrives: '08:30', days: [1, 2, 3, 4, 5, 6, 7] },
    { departs: '10:00', arrives: '11:05', days: [1, 2, 3, 4, 5, 6, 7] },
    { departs: 'bad', arrives: '11:00', days: [1] }
  ];
  const sorted = sortDepartures(departures);
  assert.deepEqual(sorted.map((d) => d.departs), ['07:30', '10:00', '14:00']);
  assert.deepEqual(sorted[2].days, [1, 3, 7]);
  assert.deepEqual(departureCounts(departures), { perDay: 2, perWeek: 17 });
  assert.deepEqual(departureCounts(null), { perDay: 0, perWeek: 0 });
});

test('an airstrip needs a code, a map position and its area before it publishes', () => {
  assert.equal(airstripPublishIssues({ name: 'Kogatende' }).length, 3);
  assert.deepEqual(
    airstripPublishIssues({ name: 'Kogatende', code: 'KOT', latitude: -1.5, longitude: 34.9, area_served: 'Northern Serengeti' }),
    []
  );
});

test('a route publishes without a fare, but not without times or live airstrips', () => {
  const airstrips = new Map([
    [A, { id: A, status: 'published' }],
    [B, { id: B, status: 'draft' }],
    [C, { id: C, status: 'published' }]
  ]);
  const ready = {
    from_airstrip_id: A,
    to_airstrip_id: C,
    flight_minutes: 60,
    routing: 'direct',
    departures: [{ departs: '07:30', arrives: '08:30', days: [1, 2, 3, 4, 5, 6, 7] }],
    valid_from: '2027-03-01',
    valid_to: '2028-05-31',
    net_fare_usd: null
  };
  assert.deepEqual(routePublishIssues(ready, airstrips), []);
  assert.match(routePublishIssues({ ...ready, to_airstrip_id: B }, airstrips).join(' '), /arrival airstrip/);
  assert.match(routePublishIssues({ ...ready, routing: 'via', via_airstrip_ids: [] }, airstrips).join(' '), /via/);
  assert.equal(routePublishIssues({ from_airstrip_id: A, to_airstrip_id: C }, airstrips).length, 4);
});

test('the hub needs its H1, answer, review date and schedule dates', () => {
  assert.equal(hubPublishIssues({}).length, 4);
  assert.deepEqual(hubPublishIssues({ h1: 'x', answer: 'y', reviewed_at: '2026-12-01', valid_from: '2027-03-01', valid_to: '2028-05-31' }), []);
});

test('fare columns are removed for people without fare access', () => {
  const row = { id: A, slug: 'a-to-b', net_fare_usd: 100, child_net_fare_usd: 80, markup_percent: 15 };
  assert.deepEqual(withoutFares(row), { id: A, slug: 'a-to-b' });
});

test('airstrip input: code upper-cased, empty strings cleared, unknown fields refused', () => {
  const parsed = airstripCreateSchema.parse({ name: 'Kogatende', code: 'kot', destination_id: '' });
  assert.equal(parsed.code, 'KOT');
  assert.equal(parsed.destination_id, null);
  assert.equal(airstripCreateSchema.safeParse({ name: 'X', code: 'KOTA' }).success, false);
  assert.equal(airstripCreateSchema.safeParse({ name: 'Kogatende', deleted_at: null }).success, false);
  assert.equal(airstripUpdateSchema.safeParse({ short_description: 'x'.repeat(301) }).success, false);
});

test('route input: two different airstrips, valid times and days, dates in order', () => {
  const base = { from_airstrip_id: A, to_airstrip_id: B };
  assert.equal(flightRouteCreateSchema.safeParse(base).success, true);
  assert.equal(flightRouteCreateSchema.safeParse({ ...base, to_airstrip_id: A }).success, false);
  assert.equal(flightRouteCreateSchema.safeParse({ ...base, valid_from: '2028-05-31', valid_to: '2027-03-01' }).success, false);
  const departures = flightRouteCreateSchema.parse({ ...base, departures: [{ departs: '07:30', arrives: '08:30', days: [3, 1, 1] }] }).departures;
  assert.deepEqual(departures[0].days, [1, 3]);
  assert.equal(flightRouteCreateSchema.safeParse({ ...base, departures: [{ departs: '7:30', arrives: '08:30', days: [1] }] }).success, false);
  assert.equal(flightRouteCreateSchema.safeParse({ ...base, departures: [{ departs: '07:30', arrives: '08:30', days: [] }] }).success, false);
  assert.equal(flightRouteCreateSchema.safeParse({ ...base, operator: 'Precision' }).success, false);
  assert.equal(flightRouteUpdateSchema.safeParse({ status: 'published', created_by: A }).success, false);
  assert.equal(flightRouteUpdateSchema.parse({ valid_from: '' }).valid_from, null);
});

test('hub input: key facts and dates', () => {
  assert.equal(flightHubUpdateSchema.safeParse({ key_facts: [{ label: 'Arusha to Serengeti', value: '1 hr' }] }).success, true);
  assert.equal(flightHubUpdateSchema.safeParse({ key_facts: Array.from({ length: 7 }, () => ({ label: 'a', value: 'b' })) }).success, false);
  assert.equal(flightHubUpdateSchema.safeParse({ id: false }).success, false);
});
