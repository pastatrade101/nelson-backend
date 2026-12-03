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
  movedTranslations,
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

test('inline tags may move within their block when word order needs it', () => {
  // The real French case: "Ngorongoro Crater rim" becomes "rim of the Ngorongoro crater".
  const english = '<tr><td><p><a href="/destinations/ngorongoro"><strong>Ngorongoro Crater</strong></a><strong> rim</strong> (about 2,300 m)</p></td></tr>';
  assert.equal(
    conformTranslation(english, '<tr><td><p><strong>Rebord du </strong><a href="/destinations/ngorongoro"><strong>cratère du Ngorongoro</strong></a> (environ 2 300 m)</p></td></tr>'),
    '<tr><td><p><strong>Rebord du </strong><a href="/destinations/ngorongoro"><strong>cratère du Ngorongoro</strong></a> (environ 2 300 m)</p></td></tr>'
  );
  // Two links swapped: each keeps its own address, taken from the English.
  const two = '<p>Fly to <a href="/a" title="A">Arusha</a> then <a href="/b">Zanzibar</a>.</p>';
  assert.equal(
    conformTranslation(two, '<p>Fliegen Sie nach <a href="/b">Sansibar</a>, vorher <a href="/a" title="A">Arusha</a>.</p>'),
    '<p>Fliegen Sie nach <a href="/b">Sansibar</a>, vorher <a href="/a" title="A">Arusha</a>.</p>'
  );
  // Both addresses changed by the reply: nothing says which is which, so the
  // English order decides, and the addresses are still the English ones.
  assert.equal(
    conformTranslation(two, '<p>Nach <a href="/x">Sansibar</a> und <a href="/y">Arusha</a>.</p>'),
    '<p>Nach <a href="/a" title="A">Sansibar</a> und <a href="/b">Arusha</a>.</p>'
  );
  // A tag moved into another paragraph: refused.
  assert.equal(conformTranslation('<p><strong>One</strong></p><p>Two</p>', '<p>Moja</p><p><strong>Mbili</strong></p>'), null);
  // Structure changed (a paragraph became a list item): refused.
  assert.equal(conformTranslation('<p><em>One</em> two</p>', '<li><em>Moja</em> mbili</li>'), null);
  // Inline tags that no longer nest: refused.
  assert.equal(conformTranslation('<p><a href="/x"><strong>A</strong></a> b</p>', '<p><strong><a href="/x">A</strong></a> b</p>'), null);
  // Attributes always come from the English, never from the reply.
  assert.equal(
    conformTranslation('<p><em>a</em> <a href="/ok">b</a></p>', '<p><a href="/ok" onclick="x()">b</a> <em>a</em></p>'),
    '<p><a href="/ok">b</a> <em>a</em></p>'
  );
  // The editor's tables carry <colgroup><col …></colgroup>: <col> has no closing tag.
  const table = '<table style="min-width: 50px"><colgroup><col style="min-width: 25px"><col style="min-width: 25px"></colgroup><tbody><tr><td colspan="1" rowspan="1"><p><a href="/destinations/ngorongoro"><strong>Ngorongoro Crater</strong></a><strong> rim</strong></p></td></tr></tbody></table>';
  assert.equal(
    conformTranslation(table, table.replace('<a href="/destinations/ngorongoro"><strong>Ngorongoro Crater</strong></a><strong> rim</strong>', '<strong>Rebord du </strong><a href="/destinations/ngorongoro"><strong>cratère du Ngorongoro</strong></a>')),
    table.replace('<a href="/destinations/ngorongoro"><strong>Ngorongoro Crater</strong></a><strong> rim</strong>', '<strong>Rebord du </strong><a href="/destinations/ngorongoro"><strong>cratère du Ngorongoro</strong></a>')
  );
  // Swapped links written a little differently (attributes left out, other
  // quotes) are still known by their address.
  const picked = '<p>Start in <a class="x" href="/destinations/arusha" data-link-id="1111">Arusha</a>, then fly to <a class="x" href="/destinations/serengeti" data-link-id="2222">Serengeti</a>.</p>';
  assert.equal(
    conformTranslation(picked, "<p>Fliegen Sie in die <a href='/destinations/serengeti'>Serengeti</a>, nachdem Sie in <a href=\"/destinations/arusha\">Arusha</a> gestartet sind.</p>"),
    '<p>Fliegen Sie in die <a class="x" href="/destinations/serengeti" data-link-id="2222">Serengeti</a>, nachdem Sie in <a class="x" href="/destinations/arusha" data-link-id="1111">Arusha</a> gestartet sind.</p>'
  );
  // By position a swapped link would take the other's address: refused instead.
  assert.equal(
    conformTranslation('<p><a href="/a">A</a> <br> <a href="/b">B</a></p>', '<p><a href="/b">B</a> <br> <a href="/a">A</a></p>'),
    null
  );
});

test('a dropped link is put back around its unchanged name', () => {
  const english = '<p>Two nights in <a href="/d/tarangire">Tarangire</a> at <a href="/stay/tes">Tarangire Elephant Springs</a>, then <a href="/stay/lpc">Lion\'s Paw Camp</a>.</p>';
  assert.equal(
    conformTranslation(english, '<p>Usiku mbili <a href="/d/tarangire">Tarangire</a> mkiwa Tarangire Elephant Springs, kisha <a href="/stay/lpc">Lion\'s Paw Camp</a>.</p>'),
    '<p>Usiku mbili <a href="/d/tarangire">Tarangire</a> mkiwa <a href="/stay/tes">Tarangire Elephant Springs</a>, kisha <a href="/stay/lpc">Lion\'s Paw Camp</a>.</p>'
  );
  // The name is not in the translation: still refused.
  assert.equal(conformTranslation('<p>See <a href="/t">the tour</a>.</p>', '<p>Tazama safari.</p>'), null);
  // A name inside another link is not linked twice.
  assert.equal(
    conformTranslation('<p><a href="/a">Serengeti</a> and <a href="/b">Serengeti</a> camps</p>', '<p><a href="/a">Serengeti</a> na kambi</p>'),
    null
  );
  // Never inside a word ("re-tour", "National-park-s").
  assert.equal(conformTranslation('<p>The return transfer is part of every <a href="/tours/n">tour</a>.</p>', '<p>Le transfert retour est inclus dans chaque circuit.</p>'), null);
  assert.equal(conformTranslation('<p>Every corner of the <a href="/d/tarangire">park</a>.</p>', '<p>Jede Ecke des Tarangire-Nationalparks.</p>'), null);
  // Never when the name is there twice ("Mara nyingi" is "often").
  assert.equal(conformTranslation('<p>Often the herds cross the <a href="/d/mara">Mara</a> in July.</p>', '<p>Mara nyingi makundi huvuka mto Mara mwezi Julai.</p>'), null);
  // Never when the English also has the name unlinked.
  assert.equal(conformTranslation('<p>Tarangire is known for elephants. Read our <a href="/blog/t">Tarangire</a> guide.</p>', '<p>Tarangire inajulikana kwa tembo. Soma mwongozo wetu wa Tarangire.</p>'), null);
  // Never when two English links share the name.
  assert.equal(
    conformTranslation('<p>Read the <a href="/blog/s">Serengeti</a> guide, then book a <a href="/tours/s">Serengeti</a> tour.</p>', '<p>Buchen Sie eine Serengeti-Tour, nachdem Sie den Serengeti-Reiseführer gelesen haben.</p>'),
    null
  );
  // Relinked next to a link the reply wrote differently: each keeps its own address.
  const picked = '<p>Start in <a href="/destinations/arusha" data-link-id="1111">Arusha</a>, then fly to <a href="/destinations/serengeti" data-link-id="2222">Serengeti</a>.</p>';
  assert.equal(
    conformTranslation(picked, '<p>In die <a href="/destinations/serengeti">Serengeti</a> fliegen Sie, nachdem Sie in Arusha starten.</p>'),
    '<p>In die <a href="/destinations/serengeti" data-link-id="2222">Serengeti</a> fliegen Sie, nachdem Sie in <a href="/destinations/arusha" data-link-id="1111">Arusha</a> starten.</p>'
  );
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
  assert.equal(conformTranslation('<p>Children &lt; 12 <em>free</em></p>', '<p>Watoto &lt; 12 <em>bure</em></p>'), '<p>Watoto &lt; 12 <em>bure</em></p>');
  // Text that would only turn into a tag once the English tags are put back.
  const smuggled = [
    ['<p>Fly to <strong>Arusha</strong> first.</p>', `<p>Ruka hadi <img src=x onerror=alert(1) t='<strong q="'">Arusha</strong>' > kwanza.</p>`],
    ['<p><em>Early</em> flights to <a href="/d/arusha">Arusha</a>.</p>', `<p>Ndege hadi <a href="/d/arusha">Arusha</a> <img src=x onerror=alert(1) t='<em q="'">mapema</em>' >.</p>`],
    ['<p>Stay at <a href="/stay/tes">Tarangire Elephant Springs</a> or <em>nearby</em>.</p>', `<p>Kaa Tarangire Elephant Springs au <img src=x onerror=alert(1) t='<em q="'">karibu</em>' >.</p>`],
    // English with a raw '>' lends no budget for a half-open tag.
    ['<p>Arusha > Tarangire > Serengeti</p>', '<p><img src=x onerror=alert(1)//</p>'],
    ['<p>Fly from Arusha > Serengeti</p>', '<p>x <img src=x onerror=alert(1) </p>'],
    ['Arusha > Serengeti', 'Habari <svg onload=alert(1)//']
  ];
  for (const [source, attack] of smuggled) {
    assert.equal(conformTranslation(source, attack), null, attack);
  }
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

test('a translation follows its English when sections are reordered', () => {
  const intro = 'The herds reach the Mara in July.';
  const answer = 'Book six months ahead.';
  const leaves = { 'sections.0.intro': intro, 'sections.1.intro': 'A new section.', 'sections.1.items.0.answer': answer, title: intro };
  const stored = {
    'sections.3.intro': [leafHash(intro), 'Makundi hufika Mara mwezi Julai.'],
    'sections.2.items.4.answer': [leafHash(answer), 'Weka nafasi miezi sita kabla.', 1],
    'sections.0.intro': [leafHash('Old text.'), 'Maandishi ya zamani.']
  };
  assert.deepEqual(movedTranslations(leaves, stored), {
    'sections.0.intro': [leafHash(intro), 'Makundi hufika Mara mwezi Julai.'],
    // A person's wording moves with its text, still marked as theirs.
    'sections.1.items.0.answer': [leafHash(answer), 'Weka nafasi miezi sita kabla.', 1]
  });
  // Only the same kind of field: a title is never filled from an intro.
  assert.equal(movedTranslations({ title: intro }, stored).title, undefined);
  // A person's wording at the place itself stays, even when outdated.
  const byPerson = { 'sections.0.intro': [leafHash('Old text.'), 'Mtu aliandika.', 1], 'sections.3.intro': stored['sections.3.intro'] };
  assert.deepEqual(movedTranslations({ 'sections.0.intro': intro }, byPerson), {});
  // Current values are left alone.
  assert.deepEqual(movedTranslations({ 'sections.3.intro': intro }, stored), {});
});
