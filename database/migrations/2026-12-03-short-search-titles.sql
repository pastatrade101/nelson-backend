-- Emnel: shorter search titles (at most 60 characters) for the pages whose
-- titles ran past what Google shows. Same words as before, only shortened.
-- Each update applies only while the field still holds today's live title.
-- Old values are in the comments, so any line can be undone by hand.
begin;

-- /accommodation/ahadi-lodge-arusha
--   was (61): Ahadi Lodge Arusha | Garden Lodge with Pool for Safari Nights
--   now (58): Ahadi Lodge Arusha | Garden & Pool Lodge for Safari Nights
update lodges set seo_title = 'Ahadi Lodge Arusha | Garden & Pool Lodge for Safari Nights', updated_at = now()
  where id = '90b6ac99-ffc0-49db-ba2b-85d33c002230' and seo_title = 'Ahadi Lodge Arusha | Garden Lodge with Pool for Safari Nights';

-- /accommodation/elewana-serengeti-migration-camp
--   was (67): Elewana Serengeti Migration Camp | Tented Camp on the Grumeti River
--   now (60): Elewana Serengeti Migration Camp | Grumeti River Tented Camp
update lodges set seo_title = 'Elewana Serengeti Migration Camp | Grumeti River Tented Camp', updated_at = now()
  where id = '9651af15-b6cd-468f-9d82-275167ab2c35' and seo_title = 'Elewana Serengeti Migration Camp | Tented Camp on the Grumeti River';

-- /accommodation/elewana-serengeti-pioneer-camp
--   was (69): Elewana Serengeti Pioneer Camp | 1930s-Style Tented Camp, Moru Kopjes
--   now (57): Elewana Serengeti Pioneer Camp | Tented Camp, Moru Kopjes
update lodges set seo_title = 'Elewana Serengeti Pioneer Camp | Tented Camp, Moru Kopjes', updated_at = now()
  where id = 'd47686ed-0c4b-4701-be33-ddfd52bc3c2d' and seo_title = 'Elewana Serengeti Pioneer Camp | 1930s-Style Tented Camp, Moru Kopjes';

-- /accommodation/elewana-tarangire-treetops
--   was (67): Elewana Tarangire Treetops | Treehouse Lodge in Randilen, Tarangire
--   now (56): Elewana Tarangire Treetops | Treehouse Lodge in Randilen
update lodges set seo_title = 'Elewana Tarangire Treetops | Treehouse Lodge in Randilen', updated_at = now()
  where id = 'f7ce13dc-d905-421c-899c-b111f8a95512' and seo_title = 'Elewana Tarangire Treetops | Treehouse Lodge in Randilen, Tarangire';

-- /accommodation/intimate-camp-zebra-ndutu
--   was (65): Intimate Camp Zebra Ndutu | Mobile Migration Camp, Calving Season
--   now (58): Intimate Camp Zebra Ndutu | Migration Camp, Calving Season
update lodges set seo_title = 'Intimate Camp Zebra Ndutu | Migration Camp, Calving Season', updated_at = now()
  where id = '88df77e0-2619-4194-83fa-2cd6aec699aa' and seo_title = 'Intimate Camp Zebra Ndutu | Mobile Migration Camp, Calving Season';

-- /accommodation/kibo-safari-camp-amboseli
--   was (62): Kibo Safari Camp Amboseli | Tented Camp with Kilimanjaro Views
--   now (56): Kibo Safari Camp Amboseli | Kilimanjaro-View Tented Camp
update lodges set seo_title = 'Kibo Safari Camp Amboseli | Kilimanjaro-View Tented Camp', updated_at = now()
  where id = '834fcbc4-b2d7-4a76-9c0d-fd7d85b4977e' and seo_title = 'Kibo Safari Camp Amboseli | Tented Camp with Kilimanjaro Views';

-- /accommodation/kirawira-serena-camp
--   was (63): Kirawira Serena Camp | Edwardian Tented Camp, Western Serengeti
--   now (53): Kirawira Serena Camp | Tented Camp, Western Serengeti
update lodges set seo_title = 'Kirawira Serena Camp | Tented Camp, Western Serengeti', updated_at = now()
  where id = '910079ee-7619-472e-950c-672d4ac939b2' and seo_title = 'Kirawira Serena Camp | Edwardian Tented Camp, Western Serengeti';

-- /accommodation/lake-manyara-kilimamoja-lodge
--   was (70): Lake Manyara Kilimamoja Lodge | Five-Star Lodge on the Rift Valley Rim
--   now (59): Lake Manyara Kilimamoja Lodge | Five-Star Rift Valley Lodge
update lodges set seo_title = 'Lake Manyara Kilimamoja Lodge | Five-Star Rift Valley Lodge', updated_at = now()
  where id = '5ce90190-496e-4fc6-9e86-1e94f33b99d4' and seo_title = 'Lake Manyara Kilimamoja Lodge | Five-Star Lodge on the Rift Valley Rim';

-- /accommodation/legendary-zanzibar-beach-resort
--   was (66): Legendary Zanzibar Beach Resort | Michamvi Beach Resort with Pools
--   now (60): Legendary Zanzibar Beach Resort | Michamvi Resort with Pools
update lodges set seo_title = 'Legendary Zanzibar Beach Resort | Michamvi Resort with Pools', updated_at = now()
  where id = '3c9fedad-e069-459c-b7cd-29cf917abb58' and seo_title = 'Legendary Zanzibar Beach Resort | Michamvi Beach Resort with Pools';

-- /accommodation/lemala-ndutu-tented-camp
--   was (61): Lemala Ndutu Tented Camp | Mobile Camp for the Calving Season
--   now (54): Lemala Ndutu Tented Camp | Mobile Camp, Calving Season
update lodges set seo_title = 'Lemala Ndutu Tented Camp | Mobile Camp, Calving Season', updated_at = now()
  where id = 'de83b1e7-b76c-4279-8c3c-5c1c73f20bad' and seo_title = 'Lemala Ndutu Tented Camp | Mobile Camp for the Calving Season';

-- /accommodation/lux-marijani-zanzibar
--   was (63): LUX* Marijani Zanzibar | Boutique Beach Resort, Pwani Mchangani
--   now (54): LUX* Marijani Zanzibar | Beach Resort, Pwani Mchangani
update lodges set seo_title = 'LUX* Marijani Zanzibar | Beach Resort, Pwani Mchangani', updated_at = now()
  where id = 'ce45b969-b347-489a-8431-92b52ee52e10' and seo_title = 'LUX* Marijani Zanzibar | Boutique Beach Resort, Pwani Mchangani';

-- /accommodation/manyara-best-view-lodge
--   was (62): Manyara Best View Lodge | Rift Valley Views above Lake Manyara
--   now (50): Manyara Best View Lodge | Views above Lake Manyara
update lodges set seo_title = 'Manyara Best View Lodge | Views above Lake Manyara', updated_at = now()
  where id = '8580b76b-6810-4e12-9caf-efe5a1567cda' and seo_title = 'Manyara Best View Lodge | Rift Valley Views above Lake Manyara';

-- /accommodation/ngorongoro-oldeani-mountain-lodge
--   was (72): Ngorongoro Oldeani Mountain Lodge | Colonial-Style Lodge near the Crater
--   now (51): Ngorongoro Oldeani Mountain Lodge | Near the Crater
update lodges set seo_title = 'Ngorongoro Oldeani Mountain Lodge | Near the Crater', updated_at = now()
  where id = 'be5c79c8-9740-4f51-b309-be302a2f9a8e' and seo_title = 'Ngorongoro Oldeani Mountain Lodge | Colonial-Style Lodge near the Crater';

-- /accommodation/qambani-luxury-resort
--   was (61): Qambani Luxury Resort | Six Private Villas, Michamvi Zanzibar
--   now (59): Qambani Luxury Resort | 6 Private Villas, Michamvi Zanzibar
update lodges set seo_title = 'Qambani Luxury Resort | 6 Private Villas, Michamvi Zanzibar', updated_at = now()
  where id = 'b980dafb-8141-483f-889c-857e885ec7a3' and seo_title = 'Qambani Luxury Resort | Six Private Villas, Michamvi Zanzibar';

-- /accommodation/sayari-camp
--   was (65): Sayari Camp, Northern Serengeti | Luxury Camp near the Mara River
--   now (60): Sayari Camp | Luxury Northern Serengeti Camp near Mara River
update lodges set meta_title = 'Sayari Camp | Luxury Northern Serengeti Camp near Mara River', seo_title = 'Sayari Camp | Luxury Northern Serengeti Camp near Mara River', updated_at = now()
  where id = '80e440be-4674-4558-a3a7-124aa0debbff' and meta_title = 'Sayari Camp, Northern Serengeti | Luxury Camp near the Mara River';

-- /accommodation/serengeti-sound-of-nature-tented-camp
--   was (68): Serengeti Sound of Nature | Mid-Range Tented Camp, Central Serengeti
--   now (58): Serengeti Sound of Nature | Tented Camp, Central Serengeti
update lodges set seo_title = 'Serengeti Sound of Nature | Tented Camp, Central Serengeti', updated_at = now()
  where id = '142d8650-06ea-4bf4-b72e-7eacbb11a3ed' and seo_title = 'Serengeti Sound of Nature | Mid-Range Tented Camp, Central Serengeti';

-- /accommodation/singita-faru-faru-lodge
--   was (65): Singita Faru Faru Lodge | Contemporary Lodge on the Grumeti River
--   now (58): Singita Faru Faru Lodge | Contemporary Grumeti River Lodge
update lodges set seo_title = 'Singita Faru Faru Lodge | Contemporary Grumeti River Lodge', updated_at = now()
  where id = 'cde4eac1-2d30-4224-b0a1-50f0f77c51e3' and seo_title = 'Singita Faru Faru Lodge | Contemporary Lodge on the Grumeti River';

-- /accommodation/singita-sabora-tented-camp
--   was (63): Singita Sabora Tented Camp | Luxury Tents on the Grumeti Plains
--   now (57): Singita Sabora Tented Camp | Luxury on the Grumeti Plains
update lodges set seo_title = 'Singita Sabora Tented Camp | Luxury on the Grumeti Plains', updated_at = now()
  where id = 'a2d97d82-98eb-46e0-90d5-c118def45dce' and seo_title = 'Singita Sabora Tented Camp | Luxury Tents on the Grumeti Plains';

-- /accommodation/tarangire-sopa-lodge
--   was (67): Tarangire Sopa Lodge | 75-Room Lodge Inside Tarangire National Park
--   now (53): Tarangire Sopa Lodge | Inside Tarangire National Park
update lodges set seo_title = 'Tarangire Sopa Lodge | Inside Tarangire National Park', updated_at = now()
  where id = 'a10f5555-c718-44eb-835e-49ea5e936af9' and seo_title = 'Tarangire Sopa Lodge | 75-Room Lodge Inside Tarangire National Park';

-- /accommodation/tembo-house-hotel-stone-town
--   was (67): Tembo House Hotel | Historic Seafront Hotel in Stone Town, Zanzibar
--   now (58): Tembo House Hotel | Seafront Hotel in Stone Town, Zanzibar
update lodges set seo_title = 'Tembo House Hotel | Seafront Hotel in Stone Town, Zanzibar', updated_at = now()
  where id = 'ab2dabe5-7e1d-4a09-a5b8-22ffaf1ff52f' and seo_title = 'Tembo House Hotel | Historic Seafront Hotel in Stone Town, Zanzibar';

-- /accommodation/the-manor-at-ngorongoro
--   was (70): The Manor at Ngorongoro | Coffee-Estate Cottage Suites near the Crater
--   now (56): The Manor at Ngorongoro | Cottage Suites near the Crater
update lodges set seo_title = 'The Manor at Ngorongoro | Cottage Suites near the Crater', updated_at = now()
  where id = '6522012d-bce8-4829-959f-e3cd71310d31' and seo_title = 'The Manor at Ngorongoro | Coffee-Estate Cottage Suites near the Crater';

-- /accommodation/tloma-lodge
--   was (68): Tloma Lodge | Farm-Style Lodge near Karatu and the Ngorongoro Crater
--   now (55): Tloma Lodge | Farm-Style Lodge near Karatu & Ngorongoro
update lodges set seo_title = 'Tloma Lodge | Farm-Style Lodge near Karatu & Ngorongoro', updated_at = now()
  where id = '2411f185-ea0e-45cd-90ff-6808f7fa926b' and seo_title = 'Tloma Lodge | Farm-Style Lodge near Karatu and the Ngorongoro Crater';

-- /accommodation/tumbili-lodge-arusha
--   was (64): Tumbili Lodge Arusha | Boutique Garden Lodge near Arusha Airport
--   now (57): Tumbili Lodge Arusha | Boutique Lodge near Arusha Airport
update lodges set seo_title = 'Tumbili Lodge Arusha | Boutique Lodge near Arusha Airport', updated_at = now()
  where id = 'ac0ee200-7d07-4ba7-8657-2504a8f638e0' and seo_title = 'Tumbili Lodge Arusha | Boutique Garden Lodge near Arusha Airport';

-- /destinations/amboseli-national-park
--   was (61): Amboseli National Park, Kenya | Elephants Beneath Kilimanjaro
--   now (59): Amboseli National Park, Kenya | Elephants Below Kilimanjaro
update destinations set meta_title = 'Amboseli National Park, Kenya | Elephants Below Kilimanjaro', updated_at = now()
  where id = '83448858-e312-47de-9316-aff5f3c589d5' and meta_title = 'Amboseli National Park, Kenya | Elephants Beneath Kilimanjaro';

-- /destinations/lake-nakuru-national-park
--   was (63): Lake Nakuru National Park, Kenya | Rhino & Rift Valley Birdlife
--   now (60): Lake Nakuru National Park, Kenya | Rhino & Rift Valley Birds
update destinations set meta_title = 'Lake Nakuru National Park, Kenya | Rhino & Rift Valley Birds', updated_at = now()
  where id = 'f7f8421c-d3d3-42ce-8fde-7bb99fed518e' and meta_title = 'Lake Nakuru National Park, Kenya | Rhino & Rift Valley Birdlife';

-- /tours/4-day-eastern-serengeti-fly-in-safari
--   was (68): 4-Day Eastern Serengeti Fly-In Safari: Three Nights Among the Kopjes
--   seo_title was: Eastern Serengeti Fly-In Safari | 4 Days, 3 Nights | Emnel
--   now (55): 4-Day Eastern Serengeti Fly-In Safari: Among the Kopjes
update tours set meta_title = '4-Day Eastern Serengeti Fly-In Safari: Among the Kopjes', seo_title = '4-Day Eastern Serengeti Fly-In Safari: Among the Kopjes', updated_at = now()
  where id = 'b6a1e2d7-eb46-4eb5-bd33-5f574ffd4682' and meta_title = '4-Day Eastern Serengeti Fly-In Safari: Three Nights Among the Kopjes';

-- /tours/5-day-tanzania-luxury-tented-safari
--   was (70): 5-Day Tanzania Luxury Tented Safari: Tarangire, Serengeti & Ngorongoro
--   seo_title was: 5-Day Tanzania Luxury Safari | Tarangire, Serengeti & Ngorongoro | Emnel
--   now (60): 5-Day Luxury Tented Safari: Tarangire, Serengeti, Ngorongoro
update tours set meta_title = '5-Day Luxury Tented Safari: Tarangire, Serengeti, Ngorongoro', seo_title = '5-Day Luxury Tented Safari: Tarangire, Serengeti, Ngorongoro', updated_at = now()
  where id = '0d6b5d83-ff31-4ba8-bb9d-7b21344fa1a1' and meta_title = '5-Day Tanzania Luxury Tented Safari: Tarangire, Serengeti & Ngorongoro';

-- /tours/6-day-serengeti-ngorongoro-maasai-heritage-safari
--   was (66): 6-Day Serengeti & Ngorongoro Safari with a Maasai Heritage Morning
--   seo_title was: 6-Day Tanzania Safari with Maasai Heritage | Serengeti & Ngorongoro | Emnel
--   now (60): 6-Day Serengeti & Ngorongoro Safari: Maasai Heritage Morning
update tours set meta_title = '6-Day Serengeti & Ngorongoro Safari: Maasai Heritage Morning', seo_title = '6-Day Serengeti & Ngorongoro Safari: Maasai Heritage Morning', updated_at = now()
  where id = '8e300329-ed35-4f3b-881a-16d7ece262a7' and meta_title = '6-Day Serengeti & Ngorongoro Safari with a Maasai Heritage Morning';

-- /tours/7-day-tanzania-tented-camp-safari
--   was (72): 7-Day Tanzania Tented Camp Safari: Three Nights in the Eastern Serengeti
--   seo_title was: 7-Day Tanzania Tented Camp Safari | 3 Nights Serengeti | Emnel
--   now (52): 7-Day Tanzania Tented Camp Safari: Eastern Serengeti
update tours set meta_title = '7-Day Tanzania Tented Camp Safari: Eastern Serengeti', seo_title = '7-Day Tanzania Tented Camp Safari: Eastern Serengeti', updated_at = now()
  where id = '5b9c60b6-ebaa-4ba5-bc04-c40f246e9371' and meta_title = '7-Day Tanzania Tented Camp Safari: Three Nights in the Eastern Serengeti';

-- /tours/9-day-great-migration-safari-tarangire-to-mara-river
--   was (62): 9-Day Great Migration Safari: From Tarangire to the Mara River
--   seo_title was: 9-Day Great Migration Safari | Tarangire to the Mara River | Emnel
--   now (57): 9-Day Great Migration Safari: Tarangire to the Mara River
update tours set meta_title = '9-Day Great Migration Safari: Tarangire to the Mara River', seo_title = '9-Day Great Migration Safari: Tarangire to the Mara River', updated_at = now()
  where id = '3d54239b-882b-43f5-8023-68cb97aa366e' and meta_title = '9-Day Great Migration Safari: From Tarangire to the Mara River';

-- /tours/kenya-tanzania-zanzibar-safari-17-days-rhinos-calving
--   was (72): 17-Day Kenya, Tanzania & Zanzibar Safari: Rhinos, Calving Season & Beach
--   seo_title was: 17-Day Kenya, Tanzania & Zanzibar Safari | Rhinos & Calving | Emnel
--   now (58): 17-Day Kenya, Tanzania & Zanzibar Safari: Rhinos & Calving
update tours set meta_title = '17-Day Kenya, Tanzania & Zanzibar Safari: Rhinos & Calving', seo_title = '17-Day Kenya, Tanzania & Zanzibar Safari: Rhinos & Calving', updated_at = now()
  where id = '4d954a27-b74f-4843-9a53-300494ce572b' and meta_title = '17-Day Kenya, Tanzania & Zanzibar Safari: Rhinos, Calving Season & Beach';

-- /travel-styles/honeymoon
--   was (64): Tanzania Honeymoon Safari | Private Safari & Zanzibar Honeymoons
--   now (53): Tanzania Honeymoon Safari | Private Safari & Zanzibar
update travel_styles set meta_title = 'Tanzania Honeymoon Safari | Private Safari & Zanzibar', seo_title = 'Tanzania Honeymoon Safari | Private Safari & Zanzibar', updated_at = now()
  where id = '00000000-0000-4000-8000-000000000901' and meta_title = 'Tanzania Honeymoon Safari | Private Safari & Zanzibar Honeymoons';

-- /travel-styles/tanzania-safari-zanzibar
--   was (62): Tanzania Safari and Zanzibar Holidays | Private Safari & Beach
--   now (60): Tanzania Safari & Zanzibar Holidays | Private Safari & Beach
update travel_styles set meta_title = 'Tanzania Safari & Zanzibar Holidays | Private Safari & Beach', seo_title = 'Tanzania Safari & Zanzibar Holidays | Private Safari & Beach', updated_at = now()
  where id = '3df1fa72-a50d-45bd-b002-405f37658961' and meta_title = 'Tanzania Safari and Zanzibar Holidays | Private Safari & Beach';

commit;

-- Check: every row below should show its new title and a length of 60 or less.
select '/accommodation/ahadi-lodge-arusha' as page, seo_title as title, length(seo_title) as chars from lodges where id = '90b6ac99-ffc0-49db-ba2b-85d33c002230'
union all
select '/accommodation/elewana-serengeti-migration-camp' as page, seo_title as title, length(seo_title) as chars from lodges where id = '9651af15-b6cd-468f-9d82-275167ab2c35'
union all
select '/accommodation/elewana-serengeti-pioneer-camp' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'd47686ed-0c4b-4701-be33-ddfd52bc3c2d'
union all
select '/accommodation/elewana-tarangire-treetops' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'f7ce13dc-d905-421c-899c-b111f8a95512'
union all
select '/accommodation/intimate-camp-zebra-ndutu' as page, seo_title as title, length(seo_title) as chars from lodges where id = '88df77e0-2619-4194-83fa-2cd6aec699aa'
union all
select '/accommodation/kibo-safari-camp-amboseli' as page, seo_title as title, length(seo_title) as chars from lodges where id = '834fcbc4-b2d7-4a76-9c0d-fd7d85b4977e'
union all
select '/accommodation/kirawira-serena-camp' as page, seo_title as title, length(seo_title) as chars from lodges where id = '910079ee-7619-472e-950c-672d4ac939b2'
union all
select '/accommodation/lake-manyara-kilimamoja-lodge' as page, seo_title as title, length(seo_title) as chars from lodges where id = '5ce90190-496e-4fc6-9e86-1e94f33b99d4'
union all
select '/accommodation/legendary-zanzibar-beach-resort' as page, seo_title as title, length(seo_title) as chars from lodges where id = '3c9fedad-e069-459c-b7cd-29cf917abb58'
union all
select '/accommodation/lemala-ndutu-tented-camp' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'de83b1e7-b76c-4279-8c3c-5c1c73f20bad'
union all
select '/accommodation/lux-marijani-zanzibar' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'ce45b969-b347-489a-8431-92b52ee52e10'
union all
select '/accommodation/manyara-best-view-lodge' as page, seo_title as title, length(seo_title) as chars from lodges where id = '8580b76b-6810-4e12-9caf-efe5a1567cda'
union all
select '/accommodation/ngorongoro-oldeani-mountain-lodge' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'be5c79c8-9740-4f51-b309-be302a2f9a8e'
union all
select '/accommodation/qambani-luxury-resort' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'b980dafb-8141-483f-889c-857e885ec7a3'
union all
select '/accommodation/sayari-camp' as page, meta_title as title, length(meta_title) as chars from lodges where id = '80e440be-4674-4558-a3a7-124aa0debbff'
union all
select '/accommodation/serengeti-sound-of-nature-tented-camp' as page, seo_title as title, length(seo_title) as chars from lodges where id = '142d8650-06ea-4bf4-b72e-7eacbb11a3ed'
union all
select '/accommodation/singita-faru-faru-lodge' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'cde4eac1-2d30-4224-b0a1-50f0f77c51e3'
union all
select '/accommodation/singita-sabora-tented-camp' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'a2d97d82-98eb-46e0-90d5-c118def45dce'
union all
select '/accommodation/tarangire-sopa-lodge' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'a10f5555-c718-44eb-835e-49ea5e936af9'
union all
select '/accommodation/tembo-house-hotel-stone-town' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'ab2dabe5-7e1d-4a09-a5b8-22ffaf1ff52f'
union all
select '/accommodation/the-manor-at-ngorongoro' as page, seo_title as title, length(seo_title) as chars from lodges where id = '6522012d-bce8-4829-959f-e3cd71310d31'
union all
select '/accommodation/tloma-lodge' as page, seo_title as title, length(seo_title) as chars from lodges where id = '2411f185-ea0e-45cd-90ff-6808f7fa926b'
union all
select '/accommodation/tumbili-lodge-arusha' as page, seo_title as title, length(seo_title) as chars from lodges where id = 'ac0ee200-7d07-4ba7-8657-2504a8f638e0'
union all
select '/destinations/amboseli-national-park' as page, meta_title as title, length(meta_title) as chars from destinations where id = '83448858-e312-47de-9316-aff5f3c589d5'
union all
select '/destinations/lake-nakuru-national-park' as page, meta_title as title, length(meta_title) as chars from destinations where id = 'f7f8421c-d3d3-42ce-8fde-7bb99fed518e'
union all
select '/tours/4-day-eastern-serengeti-fly-in-safari' as page, meta_title as title, length(meta_title) as chars from tours where id = 'b6a1e2d7-eb46-4eb5-bd33-5f574ffd4682'
union all
select '/tours/5-day-tanzania-luxury-tented-safari' as page, meta_title as title, length(meta_title) as chars from tours where id = '0d6b5d83-ff31-4ba8-bb9d-7b21344fa1a1'
union all
select '/tours/6-day-serengeti-ngorongoro-maasai-heritage-safari' as page, meta_title as title, length(meta_title) as chars from tours where id = '8e300329-ed35-4f3b-881a-16d7ece262a7'
union all
select '/tours/7-day-tanzania-tented-camp-safari' as page, meta_title as title, length(meta_title) as chars from tours where id = '5b9c60b6-ebaa-4ba5-bc04-c40f246e9371'
union all
select '/tours/9-day-great-migration-safari-tarangire-to-mara-river' as page, meta_title as title, length(meta_title) as chars from tours where id = '3d54239b-882b-43f5-8023-68cb97aa366e'
union all
select '/tours/kenya-tanzania-zanzibar-safari-17-days-rhinos-calving' as page, meta_title as title, length(meta_title) as chars from tours where id = '4d954a27-b74f-4843-9a53-300494ce572b'
union all
select '/travel-styles/honeymoon' as page, meta_title as title, length(meta_title) as chars from travel_styles where id = '00000000-0000-4000-8000-000000000901'
union all
select '/travel-styles/tanzania-safari-zanzibar' as page, meta_title as title, length(meta_title) as chars from travel_styles where id = '3df1fa72-a50d-45bd-b002-405f37658961';
