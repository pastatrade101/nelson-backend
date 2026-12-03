import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTranslation,
  conformTranslation,
  coverageOf,
  isLanguage,
  leafHash,
  leavesToTranslate,
  localeOf,
  mergeMachine,
  sourceLeaves,
  splitLongHtml
} from '../src/utils/translations.ts';
import { costOf, estimateWork } from '../src/services/translation.service.ts';

const tour = {
  id: '0b6f3f3e-9a52-4c1e-8f43-1f2c4a7d9e10',
  slug: 'serengeti-migration-safari',
  title: 'Serengeti Migration Safari',
  short_description: 'Follow the herds across the plains.',
  highlights: ['Big cats', 'https://example.com/x', 'River crossings'],
  best_season: 'Year-round',
  price_note: '',
  main_image_url: 'https://cdn.example.com/a.jpg',
  status: 'published'
};

test('leaves are the language in registered columns, list items included', () => {
  assert.deepEqual(sourceLeaves('tours', tour), {
    title: 'Serengeti Migration Safari',
    short_description: 'Follow the herds across the plains.',
    'highlights.0': 'Big cats',
    'highlights.2': 'River crossings',
    best_season: 'Year-round'
  });
});

test('JSON columns give leaves for text, never for links, images or keys', () => {
  const destination = {
    guide: [
      { title: 'When to go', body: '<p>June to October.</p>', image: 'https://cdn.example.com/b.jpg', slug: 'when-to-go' },
      { title: 'Getting there', link: '/plan-my-trip', icon: 'plane' }
    ]
  };
  assert.deepEqual(sourceLeaves('destinations', destination), {
    'guide.0.title': 'When to go',
    'guide.0.body': '<p>June to October.</p>',
    'guide.1.title': 'Getting there'
  });
});

test('slugs, links, dates and codes are not language; "Year-round" is', () => {
  for (const value of ['serengeti-national-park', 'https://x.org', '/tours', '2026-12-03', '#1a2b3c', '12', 'info@emnel.com']) {
    assert.equal(isLanguage(value), false, value);
  }
  for (const value of ['Year-round', 'Big cats', 'Day 1']) assert.equal(isLanguage(value), true, value);
});

test('a translation shows only while its English is unchanged', () => {
  const record = structuredClone(tour);
  const fields = {
    title: [leafHash('Serengeti Migration Safari'), 'Safari ya Uhamaji wa Serengeti'],
    short_description: [leafHash('An older English sentence.'), 'Sentensi ya zamani.'],
    'highlights.0': [leafHash('Big cats'), 'Paka wakubwa']
  };
  assert.deepEqual(applyTranslation(record, fields).sort(), ['highlights.0', 'title']);
  assert.equal(record.title, 'Safari ya Uhamaji wa Serengeti');
  assert.equal(record.short_description, 'Follow the herds across the plains.');
  assert.equal(record.highlights[0], 'Paka wakubwa');
});

test('a translation never adds a field the response did not carry', () => {
  const partial = { id: tour.id, title: 'Serengeti Migration Safari' };
  applyTranslation(partial, { short_description: [leafHash('Follow the herds across the plains.'), 'Fuata makundi.'] });
  assert.equal('short_description' in partial, false);
});

test('coverage and what is left to translate, by mode', () => {
  const leaves = { a: 'One', b: 'Two', c: 'Three', d: 'Four' };
  const held = {
    a: [leafHash('One'), 'Moja'],
    b: [leafHash('Old two'), 'Mbili'],
    c: [leafHash('Old three'), 'Tatu', 1],
    d: [leafHash('Four'), 'Nne', 1]
  };
  assert.deepEqual(coverageOf(leaves, held), { total: 4, current: 2, outdated: 2, missing: 0 });
  assert.deepEqual(Object.keys(leavesToTranslate(leaves, held, 'missing')), []);
  // An outdated hand-written leaf waits for a person; a machine one is redone.
  assert.deepEqual(Object.keys(leavesToTranslate(leaves, held, 'outdated')), ['b']);
  // Even "all" never replaces a person's wording of the current English.
  assert.deepEqual(Object.keys(leavesToTranslate(leaves, held, 'all')), ['a', 'b', 'c']);
});

test('saving machine text keeps hand edits made meanwhile, and drops leaves that are gone', () => {
  const leaves = { a: 'One', b: 'Two' };
  const held = { a: [leafHash('One'), 'Moja (by hand)', 1], gone: [leafHash('x'), 'y'] };
  const merged = mergeMachine(leaves, held, {
    a: { hash: leafHash('One'), text: 'Moja' },
    b: { hash: leafHash('Two'), text: 'Mbili' }
  });
  assert.deepEqual(merged, { a: [leafHash('One'), 'Moja (by hand)', 1], b: [leafHash('Two'), 'Mbili'] });
});

test('long HTML splits on block boundaries and joins back exactly', () => {
  const html = Array.from({ length: 40 }, (_, i) => `<h2>Part ${i}</h2><p>${'Lorem ipsum dolor sit amet. '.repeat(12)}</p>`).join('\n');
  const pieces = splitLongHtml(html, 2000);
  assert.ok(pieces.length > 1);
  assert.equal(pieces.join(''), html);
  for (const piece of pieces) assert.ok(piece.length <= 2000 || !/<\/p>/.test(piece.slice(0, -4)), 'piece too long');
  assert.deepEqual(splitLongHtml('<p>Short.</p>'), ['<p>Short.</p>']);
});

test('translated HTML keeps the English tags exactly, or is refused', () => {
  const english = '<p>See <a href="/tours/serengeti" class="x">the tour</a>.</p>';
  assert.equal(
    conformTranslation(english, '<p>Tazama <a href="/sw/evil">safari</a>.</p>'),
    '<p>Tazama <a href="/tours/serengeti" class="x">safari</a>.</p>'
  );
  assert.equal(conformTranslation(english, '<p>Tazama safari.</p>'), null);
  assert.equal(conformTranslation(english, '<div>Tazama <a href="#">safari</a>.</div>'), null);
  assert.equal(conformTranslation('Plain text', '<b>Maandishi</b>'), 'Maandishi');
  assert.equal(conformTranslation('Plain text', '   '), null);
});

test('only language codes pass as a locale', () => {
  assert.equal(localeOf('sw'), 'sw');
  assert.equal(localeOf('de-DE'), 'de');
  assert.equal(localeOf('../etc'), undefined);
  assert.equal(localeOf(['sw']), undefined);
});

test('batch cost is half the standard price', () => {
  const usage = { input_tokens: 1_000_000, output_tokens: 1_000_000 };
  assert.equal(costOf('claude-sonnet-5-5', usage, false), 12);
  assert.equal(costOf('claude-sonnet-5-5', usage, true), 6);
});

test('an estimate counts every request and language', () => {
  const unit = (text) => ({ t: 'tours', e: tour.id, p: 'title', h: leafHash(text), k: 0, n: 1, text, label: 'Tour · title' });
  const requests = [
    { language: 'sw', units: [unit('a'.repeat(2600))], chars: 2600 },
    { language: 'de', units: [unit('b'.repeat(2600))], chars: 2600 }
  ];
  const estimate = estimateWork('claude-sonnet-5-5', requests, true);
  assert.equal(estimate.requests, 2);
  assert.equal(estimate.characters, 5200);
  assert.ok(estimate.by_language.sw.cost_usd > estimate.by_language.de.cost_usd, 'Swahili runs longer');
  assert.ok(estimate.cost_usd > 0 && estimate.cost_usd < 0.05);
});

test('a price option keeps its title: the site reads it as the comfort-tier key', () => {
  const option = { id: tour.id, title: 'Comfort', label: 'Mid-range lodges', description: 'Lodges with pools.' };
  assert.deepEqual(sourceLeaves('tour_price_options', option), { label: 'Mid-range lodges', description: 'Lodges with pools.' });
});

test('values with no words in them are not language', () => {
  for (const value of ['<p><br></p>', '<p>&nbsp;</p>', '<img src="https://cdn.example.com/a.jpg">', '<hr>']) {
    assert.equal(isLanguage(value), false, value);
  }
  assert.equal(isLanguage('<p>June to October</p>'), true);
});

test('no markup can be smuggled in through a translation', () => {
  // Plain English: any tag-like text in the answer is removed or refused.
  for (const attack of ['<img/src=x onerror=alert(1)>Habari', '<scr<script>ipt>alert(1)</script>', 'Habari <svg onload=alert(1)//']) {
    const out = conformTranslation('Hello', attack);
    assert.ok(out === null || !/[<>]/.test(out), `${attack} -> ${out}`);
  }
  // HTML English: an extra tag, or a stray bracket that is not a tag, is refused.
  const english = '<p>Book <strong>early</strong>.</p>';
  assert.equal(conformTranslation(english, '<p>Weka <strong>mapema</strong>.<img src=x onerror=alert(1)></p>'), null);
  assert.equal(conformTranslation(english, '<p>Weka <strong>mapema</strong>.<img/src=x onerror=alert(1)></p>'), null);
  assert.equal(conformTranslation(english, '<p>Weka <strong onclick="x()">mapema</strong>.</p>'), '<p>Weka <strong>mapema</strong>.</p>');
  // Brackets the English itself has may stay.
  assert.equal(conformTranslation('Children < 12 travel free', 'Watoto < 12 husafiri bure'), 'Watoto < 12 husafiri bure');
});

const checkPieces = (text, budget) => {
  const pieces = splitLongHtml(text, budget);
  assert.equal(pieces.join(''), text, 'pieces join back exactly');
  for (const piece of pieces) {
    assert.ok(piece.length <= budget, `piece of ${piece.length} over ${budget}`);
    // Never cut inside a tag.
    assert.ok(!/<[^>]*$/.test(piece), `piece ends inside a tag: …${piece.slice(-30)}`);
    assert.ok(!/^[^<]*>/.test(piece) || !piece.includes('<') || piece.indexOf('>') > piece.indexOf('<'), 'piece starts inside a tag');
  }
  return pieces;
};

test('long plain text splits at sentence ends', () => {
  const text = 'The Serengeti is vast. '.repeat(400).trim();
  const pieces = checkPieces(text, 1500);
  assert.ok(pieces.length > 1);
  for (const piece of pieces.slice(0, -1)) assert.match(piece, /\.\s$/);
});

test('a long list or table is split between items, never inside a tag', () => {
  const list = `<ul>${Array.from({ length: 120 }, (_, i) => `<li>Item ${i}: ${'a game drive at dawn, '.repeat(3)}</li>`).join('')}</ul>`;
  assert.ok(checkPieces(list, 2000).length > 1);
  const table = `<table><tbody>${Array.from({ length: 80 }, (_, i) => `<tr><td>Month ${i}</td><td>${'Dry and warm. '.repeat(4)}</td></tr>`).join('')}</tbody></table>`;
  assert.ok(checkPieces(table, 2000).length > 1);
});

test('the destination tree gets its flattened trust line translated', () => {
  const node = { id: tour.id, name: 'Tanzania', trust_line: 'Licensed by TALA' };
  const applied = applyTranslation(node, { 'page.trust_line': [leafHash('Licensed by TALA'), 'Imesajiliwa na TALA'] });
  assert.deepEqual(applied, ['trust_line']);
  assert.equal(node.trust_line, 'Imesajiliwa na TALA');
  // A full record keeps using its own path.
  const full = { id: tour.id, page: { trust_line: 'Licensed by TALA' } };
  applyTranslation(full, { 'page.trust_line': [leafHash('Licensed by TALA'), 'Imesajiliwa na TALA'] });
  assert.equal(full.page.trust_line, 'Imesajiliwa na TALA');
});

test('French machine translations get no-break spaces before ; ! ? : % and inside « », outside tags only', async () => {
  const { polishTypography } = await import('../src/utils/translations.ts');
  assert.equal(polishTypography('fr', 'Pourquoi ? Voici : 20 % « oui »'), 'Pourquoi ? Voici : 20 % « oui »');
  assert.equal(polishTypography('fr', '<a href="https://x.fr/a?b=1" title="t">Départ à 10:30</a> !'), '<a href="https://x.fr/a?b=1" title="t">Départ à 10:30</a> !');
  assert.equal(polishTypography('fr', 'Tom &amp; Jerry ?'), 'Tom &amp; Jerry ?');
  assert.equal(polishTypography('de', 'Warum ? Hier : 20 %'), 'Warum ? Hier : 20 %');
});

test('French numbers keep thousands and units together without joining separate numbers', async () => {
  const { polishTypography } = await import('../src/utils/translations.ts');
  assert.equal(polishTypography('fr', 'environ 3 100 USD et 1 000 000 de gnous, à 1 500 m'), 'environ 3 100 USD et 1 000 000 de gnous, à 1 500 m');
  assert.equal(polishTypography('fr', 'en 2026 100 lions'), 'en 2026 100 lions');
  assert.equal(polishTypography('fr', 'pendant 5 mois'), 'pendant 5 mois');
});

test('identical English is sent once and saved to every place it appears', async () => {
  const { dedupeUnits } = await import('../src/services/translation.service.ts');
  const unit = (e, text) => ({ t: 'faqs', e, p: 'question', h: 'abcdef012345', k: 0, n: 1, text, label: 'q' });
  const out = dedupeUnits([unit('1', 'How many nights?'), unit('2', 'Other'), unit('3', 'How many nights?')]);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0].f, [{ t: 'faqs', e: '3', p: 'question', h: 'abcdef012345', k: 0, n: 1 }]);
  assert.equal(out[1].f, undefined);
});

test('a request gets only the translated names that occur in it, longest first', async () => {
  const { glossaryFor } = await import('../src/services/translation.service.ts');
  const request = { language: 'de', chars: 0, units: [{ text: 'Our 7-Day Serengeti Safari visits Tanzania.' }] };
  const entries = [['Tanzania', 'Tansania'], ['7-Day Serengeti Safari', '7-tägige Serengeti-Safari'], ['Zanzibar', 'Sansibar']];
  assert.deepEqual(glossaryFor(request, entries), [['7-Day Serengeti Safari', '7-tägige Serengeti-Safari'], ['Tanzania', 'Tansania']]);
});

test('French spacing leaves phone numbers alone and spaces both guillemets', async () => {
  const { polishTypography } = await import('../src/utils/translations.ts');
  assert.equal(polishTypography('fr', 'Appelez le +255 784 123 456 ou le 0754 123 456'), 'Appelez le +255 784 123 456 ou le 0754 123 456');
  assert.equal(polishTypography('fr', '«oui»'), '«\u00a0oui\u00a0»');
  assert.equal(polishTypography('fr', '<img alt="plus > 100 m : ok" src="x"> 2 850 km'), '<img alt="plus > 100 m : ok" src="x"> 2\u202f850\u00a0km');
});

test('names occurring inside a longer proper name are not given to the translator', async () => {
  const { glossaryFor } = await import('../src/services/translation.service.ts');
  const request = { language: 'it', chars: 0, units: [{ text: 'Fly into <b>Kilimanjaro</b> International Airport, stay at Legendary Zanzibar Beach Resort, then see Zanzibar. Honeymooners love Lake Manyara.' }] };
  const entries = [['Kilimanjaro', 'Kilimangiaro'], ['Zanzibar', 'Zanzibar*'], ['Honeymoon', 'Luna di miele'], ['Lake Manyara', 'lago Manyara']];
  assert.deepEqual(glossaryFor(request, entries), [['Lake Manyara', 'lago Manyara'], ['Zanzibar', 'Zanzibar*']]);
});

test('identical English in different kinds of field is translated separately', async () => {
  const { dedupeUnits } = await import('../src/services/translation.service.ts');
  const unit = (t, p, e) => ({ t, e, p, h: 'abcdef012345', k: 0, n: 1, text: 'Family Suite', label: 'x' });
  const out = dedupeUnits([unit('lodge_rooms', 'name', '1'), unit('lodge_highlights', 'title', '2'), unit('lodge_rooms', 'name', '3'), unit('destinations', 'page.sections.0.title', '4'), unit('destinations', 'page.sections.3.title', '5')]);
  assert.equal(out.length, 3);
  assert.equal(out[0].f.length, 1);
  assert.equal(out[2].f.length, 1);
});

test('a request never carries more values than the reply schema can hold', async () => {
  const { pack, REQUEST_UNITS } = await import('../src/services/translation.service.ts');
  const units = Array.from({ length: 130 }, (_, i) => ({ t: 'activities', e: String(i), p: 'name', h: 'abcdef012345', k: 0, n: 1, text: `Name ${i}`, label: 'x' }));
  const requests = pack('de', units);
  assert.ok(REQUEST_UNITS <= 50);
  assert.ok(requests.every((request) => request.units.length <= REQUEST_UNITS));
  assert.equal(requests.reduce((sum, request) => sum + request.units.length, 0), 130);
});
