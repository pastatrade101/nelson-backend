-- Destination page redesign (the "Emnel Destination Page Redesign" PDF, 24 Nov 2026).
--
-- 1. destinations.page (jsonb): the page's own content that is not part of
--    the long guide: the short name used in headings ("the Serengeti"), the
--    "In short" summary and who reviewed it, the "Why" cards, the "Your way"
--    sections (families, honeymoons, luxury, photographers, first safari), a
--    guide's quote, and the destinations it pairs with. Every part is
--    optional; the page leaves a section out until it is filled in.
-- 2. Two public site settings for the trust lines the design shows. They are
--    created empty and stay hidden on the site until someone fills them in
--    CMS > Settings, so nothing unverified is ever shown:
--      trust_line    one line under the buttons at the top of a destination
--      trust_points  short facts under the enquiry form, one per line
--
-- Additive and safe to run more than once. Nothing reads the new column until
-- the new code is deployed.

alter table destinations add column if not exists page jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'destinations_page_is_object') then
    alter table destinations add constraint destinations_page_is_object
      check (page is null or jsonb_typeof(page) = 'object');
  end if;
end $$;

insert into website_settings (setting_key, setting_value, setting_group, setting_type, is_public, description)
values
  ('trust_line', '""'::jsonb, 'brand', 'text', true,
   'One line under the buttons at the top of destination pages. Left empty, nothing is shown.'),
  ('trust_points', '""'::jsonb, 'brand', 'textarea', true,
   'Short facts under the enquiry form on destination pages, one per line. Left empty, nothing is shown.')
on conflict (setting_key) do nothing;
