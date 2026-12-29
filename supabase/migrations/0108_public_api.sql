-- Tout ce que l'API a le droit de voir : des vues dans un schéma à part, et un utilisateur
-- qui ne lit qu'elles.
--
-- Ce fichier vit dans le dépôt `kstage-api` (`db/02-api.sql`) et sert deux fois, sans y
-- changer un mot : à la base d'essai, et à la vraie, où il part dans une migration de KStage.
-- Il ne crée donc que des choses à lui.
--
-- Attention : une vue lit les tables avec les droits de son propriétaire. Les règles de
-- sécurité (RLS) de KStage ne s'appliquent PAS à travers elle. Chaque règle de visibilité
-- doit être écrite ici, et testée dans `kstage-api`.

create schema api;

-- `security_barrier` : les filtres de la vue passent toujours avant ceux de la demande.
create view api.groups with (security_barrier) as
select
  g.id,
  g.slug,
  g.name,
  case when g.is_solo then 'soloist' else 'group' end as kind,
  g.agency,
  g.debut_date::text as debut_date,
  case
    when g.disbanded_on <= today.kst then 'disbanded'
    when g.debut_date > today.kst then 'pre_debut'
    when g.on_hiatus then 'hiatus'
    else 'active'
  end as status,
  -- L'année seulement : quand KStage ne connaît qu'elle, il range le 31 décembre.
  case when g.disbanded_on <= today.kst then extract(year from g.disbanded_on)::int end
    as disbanded_year,
  -- Un soliste n'a pas de page de groupe : son adresse est celle de l'artiste.
  case
    when g.artist_slug is not null then '/artists/' || g.artist_slug
    else '/groups/' || g.slug
  end as kstage_path,
  g.discreet or g.part_of is not null as is_unlisted,
  -- « (G)I-DLE » → « gidle » : la même réduction que `searchKey`, dans groups.service.ts.
  array(
    select key
    from unnest(array[g.name, g.slug] || g.name_aliases) as spelling,
      regexp_replace(lower(normalize(spelling, nfc)), '[^[:alnum:]]+', '', 'g') as key
    where key <> ''
  ) as search_keys,
  g.wiki_page,
  g.mbid
from public.groups as g
cross join (select (now() at time zone 'Asia/Seoul')::date as kst) as today
-- La règle de KStage : pas d'image, pas de publication. Elle n'est écrite qu'ici : les vues
-- suivantes partent toutes de `api.groups`, donc aucune ne peut l'oublier.
where g.image_url is not null;

-- Nom de scène et statut, rien d'autre : ni vrai nom, ni naissance, ni raison d'un départ.
create view api.members with (security_barrier) as
select
  g.slug as group_slug,
  m.stage_name,
  case when m.status = 'active' and m.on_hiatus then 'hiatus' else m.status::text end as status
from public.members as m
join api.groups as g on g.id = m.group_id
-- Un soliste est rangé dans KStage comme un groupe d'un seul membre : lui-même.
where g.kind = 'group';

-- Apple Music a la liste la plus complète ; MusicBrainz ignore de gros albums. Comme sur le
-- site, la sienne ne sert donc que pour un artiste dont Apple n'a rien : mélanger les deux
-- ferait des doublons, l'un écrit « LOVE SHOT », l'autre « 러브샷 ».
-- D'Apple, on ne prend que des faits : titre, type, date. Ni lien, ni image, ni extrait.
create view api.discs with (security_barrier) as
select
  g.slug as group_slug,
  d.mbid,
  -- Le numéro chez Apple range les disques, il ne sort pas de l'API.
  d.album_id,
  d.stores,
  d.title,
  d.kind,
  d.released_on::text as released_on,
  -- KStage range « mai 2021 » au 1er mai, et « 2021 » au 1er janvier, sans le noter. Le jour
  -- est alors peut-être inventé. Apple et Kpop Wiki donnent un vrai jour ; au 1er janvier, on
  -- se méfie de tous.
  case
    when to_char(d.released_on, 'MM-DD') = '01-01' then 'year'
    when to_char(d.released_on, 'DD') = '01' and d.mbid is not null then 'month'
    else 'day'
  end as date_precision
from (
  select group_id, null::uuid as mbid, album_id, stores, title, kind, released_on
  from public.apple_albums
  union all
  select group_id, mbid, null, '{}', title, kind, released_on
  from public.discs as listed
  where not exists (select from public.apple_albums as a where a.group_id = listed.group_id)
  union all
  select group_id, null, null, '{}', title, kind, released_on
  from public.wiki_discs as wiki
  where not exists (select from public.apple_albums as a where a.group_id = wiki.group_id)
    and not exists (select from public.discs as listed where listed.group_id = wiki.group_id)
) as d
join api.groups as g on g.id = d.group_id;

-- Les sources que l'API peut redonner. Une source ajoutée demain à KStage ne sort donc pas
-- toute seule : il faut d'abord lire ses conditions, puis l'écrire ici.
-- KOPIS, le registre coréen des spectacles, n'y est pas : ses pages ne disent pas si on a le
-- droit de redonner ses dates. Cette vue sert aux deux suivantes, l'API ne la lit pas.
create view api.sources with (security_barrier) as
select id, url
from public.sources
where type in (
  'community', 'kpop_wiki', 'kpop_wiki_concerts', 'kpopofficial', 'wikipedia', 'youtube_api'
);

create view api.releases with (security_barrier) as
select
  e.id,
  g.slug as group_slug,
  g.name as group_name,
  -- Sa propre page, que KStage crée quelques heures après l'avoir apprise.
  coalesce('/comeback/' || e.slug, g.kstage_path) as kstage_path,
  g.is_unlisted,
  e.title,
  korea.day::text as date,
  hour.known as time,
  e.status = 'cancelled' as is_cancelled,
  coalesce(e.source_url, s.url) as source_url,
  -- Dans une journée, les heures inconnues viennent après les autres.
  korea.day::text || ' ' || coalesce(hour.known, '24:00') as sort_key
from public.events as e
join api.groups as g on g.id = e.group_id
left join api.sources as s on s.id = e.source_id
cross join lateral (
  select (e.start_at at time zone 'Asia/Seoul')::date as day
) as korea
-- « tentative » : le jour est annoncé, pas l'heure. KStage en range une quand même, minuit ou
-- 18:00 selon le robot : elle est inventée, on ne la donne jamais.
cross join lateral (
  select case when e.status = 'confirmed'
    then to_char(e.start_at at time zone 'Asia/Seoul', 'HH24:MI') end as known
) as hour
where e.type = 'release' and not e.hidden
  -- Sans source, c'est une saisie à la main.
  and (e.source_id is null or s.id is not null);

create view api.concerts with (security_barrier) as
select
  e.id,
  g.slug as group_slug,
  g.name as group_name,
  g.kstage_path,
  g.is_unlisted,
  -- KStage écrit « Paris — Low Tide » : la ville a déjà son champ.
  case when starts_with(e.title, e.city || ' — ')
    then substr(e.title, length(e.city || ' — ') + 1)
    else e.title
  end as tour,
  -- Le jour dans la ville du concert, que KStage range à minuit, heure de Corée. Le relire
  -- dans un autre fuseau l'avancerait d'un jour.
  (e.start_at at time zone 'Asia/Seoul')::date::text as start_date,
  (coalesce(e.end_at, e.start_at) at time zone 'Asia/Seoul')::date::text as end_date,
  e.venue,
  e.city,
  e.country,
  -- La même adresse que sur le site : « United States » → « united-states ».
  regexp_replace(lower(e.country), '[^a-z0-9]+', '-', 'g') as country_slug,
  -- En Corée, KStage complète ses concerts avec les billetteries de KOPIS, sans le noter.
  case when e.country is distinct from 'South Korea' then e.ticket_url end as ticket_url,
  e.status = 'cancelled' as is_cancelled,
  coalesce(e.source_url, s.url) as source_url
from public.events as e
join api.groups as g on g.id = e.group_id
left join api.sources as s on s.id = e.source_id
where e.type = 'concert' and not e.hidden
  and (e.source_id is null or s.id is not null);

-- L'utilisateur de l'API. Sans mot de passe ici : il ne peut pas encore se connecter.
-- Un utilisateur appartient à tout le serveur, pas à une base : il survit à une base effacée
-- et refaite. D'où la question avant de le créer.
do $$ begin
  if not exists (select from pg_roles where rolname = 'kstage_api') then
    create role kstage_api login connection limit 5;
  end if;
end $$;
-- Deux filets de plus : lecture seule, et trois secondes au plus par demande.
alter role kstage_api set default_transaction_read_only = on;
alter role kstage_api set statement_timeout = '3s';

grant usage on schema api to kstage_api;
-- Vue par vue : une vue ajoutée demain ne s'ouvrira pas toute seule.
grant select on api.groups, api.members, api.discs, api.releases, api.concerts to kstage_api;
