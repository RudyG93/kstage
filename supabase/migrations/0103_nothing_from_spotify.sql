-- Les conditions de Spotify du 7 janvier 2027 interdisent de garder ses données. Les pages des
-- disques viennent de MusicBrainz (table `discs`), les images des clips et des portraits.
alter table public.apple_albums drop column if exists spotify_id;
alter table public.groups
  drop column if exists spotify_checked_at,
  drop column if exists spotify_followers,
  drop column if exists image_checked_at;
alter table public.groups
  add constraint groups_image_not_from_spotify check (image_url !~ '\.scdn\.co/');
delete from public.scrape_log where source = 'spotify_pages';
-- Des titres de disques venaient de Spotify : tous se relisent chez MusicBrainz.
update public.groups set discs_checked_at = null where discs_checked_at is not null;
