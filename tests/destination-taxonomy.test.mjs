import test from 'node:test';
import assert from 'node:assert/strict';
import { HUB_REGIONS, publishIssues, taxonomyIssues } from '../src/utils/destination-taxonomy.ts';
import { destinationUpdateSchema } from '../src/schemas/destinations.schema.ts';

const serengeti = {
  slug: 'serengeti-national-park-tanzania',
  status: 'published',
  kind: 'place',
  hub: 'tanzania',
  country: 'Tanzania',
  region: 'Northern Circuit',
  short_description: 'Endless plains, the Great Migration and big cats on the move.',
  main_image_url: 'https://cdn.example.com/serengeti.jpg'
};

test('a fully tagged place with a card can be published', () => {
  assert.deepEqual(publishIssues(serengeti), []);
});

test('a card never publishes without its short description and image', () => {
  const issues = publishIssues({ ...serengeti, short_description: '', main_image_url: '', image_url: null });
  assert.ok(issues.some((m) => m.includes('short description')));
  assert.ok(issues.some((m) => m.includes('card image')));
  // The legacy image column still counts as a card image.
  assert.deepEqual(publishIssues({ ...serengeti, main_image_url: '', image_url: 'https://cdn.example.com/a.jpg' }), []);
});

test('short descriptions are plain text of at most 160 characters', () => {
  assert.ok(publishIssues({ ...serengeti, short_description: 'x'.repeat(161) }).some((m) => m.includes('160')));
  assert.deepEqual(publishIssues({ ...serengeti, short_description: 'x'.repeat(160) }), []);
  assert.ok(publishIssues({ ...serengeti, short_description: '[{"type":"richtext"}]' }).some((m) => m.includes('plain text')));
  assert.ok(publishIssues({ ...serengeti, short_description: '<p>Plains</p>' }).some((m) => m.includes('plain text')));
});

test('regions come from the hub\'s own fixed list', () => {
  assert.ok(taxonomyIssues({ ...serengeti, region: 'Narok County' }).length);
  assert.ok(taxonomyIssues({ ...serengeti, region: 'East Africa' }).length);
  assert.ok(taxonomyIssues({ ...serengeti, hub: 'kenya', region: 'Northern Circuit' }).length);
  assert.deepEqual(taxonomyIssues({ ...serengeti, hub: 'kenya', region: 'Southern Kenya' }), []);
  for (const [hub, regions] of Object.entries(HUB_REGIONS)) {
    for (const region of regions) assert.deepEqual(taxonomyIssues({ kind: 'place', hub, region }), [], `${hub} / ${region}`);
  }
});

test('places, routes and gateways need a region; hubs and regions do not', () => {
  assert.ok(publishIssues({ ...serengeti, region: '' }).some((m) => m.includes('region')));
  const hub = { ...serengeti, kind: 'hub', slug: 'tanzania', region: null };
  assert.deepEqual(publishIssues(hub), []);
  assert.deepEqual(publishIssues({ ...serengeti, kind: 'region', slug: 'northern-circuit' }), []);
});

test('a hub lives at its own key', () => {
  const hub = { ...serengeti, kind: 'hub', region: null };
  assert.ok(taxonomyIssues({ ...hub, slug: 'tanzania-safari' }).some((m) => m.includes('"tanzania"')));
  assert.deepEqual(taxonomyIssues({ ...hub, slug: 'tanzania' }), []);
  assert.ok(taxonomyIssues({ ...hub, slug: 'tanzania', region: 'Northern Circuit' }).length, 'a hub has no region');
});

test('only Tanzania and Kenya are countries; drafts may be incomplete', () => {
  assert.ok(publishIssues({ ...serengeti, country: 'East Africa' }).some((m) => m.includes('Country')));
  assert.deepEqual(taxonomyIssues({ slug: 'kenya', status: 'draft', kind: 'hub', hub: 'kenya' }), []);
});

test('the API accepts the new fields and rejects unknown hubs and kinds', () => {
  const ok = destinationUpdateSchema.parse({ kind: 'route', hub: 'kilimanjaro', sort_order: '3', also_in_hubs: ['tanzania'] });
  assert.equal(ok.sort_order, 3);
  assert.throws(() => destinationUpdateSchema.parse({ hub: 'rwanda' }));
  assert.throws(() => destinationUpdateSchema.parse({ kind: 'country' }));
  assert.throws(() => destinationUpdateSchema.parse({ also_in_hubs: ['uganda'] }));
});
