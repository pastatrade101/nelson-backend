-- Destination short descriptions trimmed to 160 characters (Nelson's
-- "Destination Hubs & Mapping" brief: the short description is the card text
-- under every place on the hub, region and directory pages, plain text, at
-- most 160 characters). These are the ten trims approved on 30 Nov 2026.
--
-- Each update only touches a record whose short description is still longer
-- than 160 characters, so a description someone has already shortened in the
-- CMS is left alone, and the file is safe to run more than once.
-- Tanzania is found by either slug (tanzania-safari before the rename in the
-- CMS, tanzania after it).

update destinations as d
set short_description = t.short_description
from (values
  (array['tanzania-safari', 'tanzania'],
   'Africa''s most complete safari country: the Serengeti and the Great Migration, Ngorongoro, Tarangire, the wild south and Zanzibar. Every safari is private.'),
  (array['serengeti-national-park-tanzania'],
   'Tanzania''s legendary wildlife destination, famous for the Great Wildebeest Migration, exceptional big-cat sightings and vast open plains.'),
  (array['arusha-tanzania'],
   'The gateway to northern Tanzania''s safari circuit, beneath Mount Meru and near Arusha National Park: a natural start for safaris and Kilimanjaro journeys.'),
  (array['lake-nakuru-national-park'],
   'A fenced rhino sanctuary around a Rift Valley soda lake: one of Kenya''s most dependable places for black and white rhino, Rothschild''s giraffe and pelicans.'),
  (array['ol-pejeta-conservancy'],
   'A Laikipia conservancy beneath Mount Kenya: the Big Five, East Africa''s largest black rhino sanctuary, the last two northern white rhinos and a chimp sanctuary.'),
  (array['lake-manyara'],
   'A compact Rift Valley park of groundwater forest, elephants and birdlife, famous for its tree-climbing lions: an easy first game drive on the way to Ngorongoro.'),
  (array['pemba-island'],
   'Zanzibar''s quieter, greener sister island: the world''s leading source of cloves and a serious diver''s destination.'),
  (array['zanzibar'],
   'A different kind of chapter to close a Tanzania trip on: coral sand, a nine-hundred-year trading history and a coastline with distinct personalities.'),
  (array['ngorongoro'],
   'The world''s largest intact volcanic caldera: lion, black rhino and vast herds on a crater floor 600 metres below the rim, at the heart of northern Tanzania.'),
  (array['lake-eyasi'],
   'A remote Rift Valley soda lake near Ngorongoro, home to the Hadzabe hunter-gatherers and Datoga pastoralists: a human counterpoint to the game drives.')
) as t(slugs, short_description)
where d.slug = any(t.slugs)
  and d.deleted_at is null
  and char_length(d.short_description) > 160;

-- Check: should return no rows. Any row listed is a published destination
-- whose card text is still over 160 characters.
select slug, char_length(short_description) as characters
from destinations
where deleted_at is null
  and status = 'published'
  and char_length(short_description) > 160
order by slug;
