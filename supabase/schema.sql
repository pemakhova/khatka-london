-- «Хатка»: схема бази даних для Supabase.
-- Вставте весь файл у Supabase → SQL Editor → New query → Run.
-- Повторний запуск безпечний.

create extension if not exists pgcrypto with schema extensions;

-- 1. Таблиця оголошень ---------------------------------------------------
create table if not exists public.listings (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  type              text not null check (type in ('flat','room')),
  room_size         text check (room_size in ('single','double')),
  title             text not null check (char_length(title) between 3 and 100),
  description       text check (char_length(description) <= 3000),
  address           text,
  postcode          text,
  postcode_district text,
  geocode_postcode  text,             -- що передавати в postcodes.io
  area              text,
  lat               double precision,
  lng               double precision,
  location_approx   boolean not null default true,
  available_from    date not null,
  available_to      date not null,
  dates_assumed     boolean not null default false,
  price_week        int check (price_week  between 1 and 100000),
  price_month       int check (price_month between 1 and 400000),
  price_estimated   text check (price_estimated in ('week','month')),
  deposit           text,
  bills_included    boolean,
  contact_name      text,
  phone             text,
  whatsapp          text,
  telegram          text,
  contact_via_post  boolean not null default false,
  media             jsonb not null default '[]'::jsonb,
  photos_in_post    int not null default 0,
  status            text not null default 'active' check (status in ('active','removed','expired')),
  manage_token_hash text not null,
  source            text not null default 'site' check (source in ('site','telegram')),
  source_channel    text,
  source_url        text,
  source_message_id text,
  source_posted_at  date,
  needs_review      text,             -- внутрішня примітка, публічно не показується
  constraint dates_ok check (available_to >= available_from)
);

create unique index if not exists listings_source_uniq
  on public.listings (source_channel, source_message_id);
create index if not exists listings_active_idx
  on public.listings (status, available_to);

-- Ніхто анонімно не читає й не змінює таблицю напряму.
alter table public.listings enable row level security;
revoke all on public.listings from anon, authenticated;

-- 2. Публічне подання: тільки активні й не прострочені оголошення -------
create or replace view public.public_listings as
select id, created_at, type, room_size, title, description, address, postcode,
       postcode_district, geocode_postcode, area, lat, lng, location_approx,
       available_from, available_to, dates_assumed, price_week, price_month,
       price_estimated, deposit, bills_included, contact_name, phone, whatsapp,
       telegram, contact_via_post, media, photos_in_post, source, source_url,
       source_posted_at
from public.listings
where status = 'active'
  and available_to >= (now() at time zone 'Europe/London')::date;

grant select on public.public_listings to anon, authenticated;

-- 3. Функції (RPC) ------------------------------------------------------
create or replace function public._clean(t text) returns text
language sql immutable as $$ select nullif(btrim(t), '') $$;

-- Створити оголошення. Повертає id і секретний токен (тільки один раз).
create or replace function public.create_listing(p jsonb)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_id uuid;
begin
  if public._clean(p->>'phone') is null and public._clean(p->>'telegram') is null
     and public._clean(p->>'whatsapp') is null then
    raise exception 'Потрібен хоча б один контакт';
  end if;
  if (p->>'type') = 'room' and public._clean(p->>'room_size') is null then
    raise exception 'Вкажіть розмір кімнати';
  end if;
  if (p->>'available_from')::date < (now() at time zone 'Europe/London')::date - 1 then
    raise exception 'Дата початку в минулому';
  end if;

  insert into public.listings (
    type, room_size, title, description, address, postcode, postcode_district,
    geocode_postcode, area, lat, lng, location_approx, available_from, available_to,
    price_week, price_month, price_estimated, deposit, bills_included,
    contact_name, phone, whatsapp, telegram, media, manage_token_hash, source)
  values (
    p->>'type', public._clean(p->>'room_size'), btrim(p->>'title'), public._clean(p->>'description'),
    public._clean(p->>'address'), public._clean(p->>'postcode'), public._clean(p->>'postcode_district'),
    public._clean(p->>'geocode_postcode'), public._clean(p->>'area'),
    (p->>'lat')::float8, (p->>'lng')::float8, coalesce((p->>'location_approx')::bool, true),
    (p->>'available_from')::date, (p->>'available_to')::date,
    (p->>'price_week')::int, (p->>'price_month')::int, public._clean(p->>'price_estimated'),
    public._clean(p->>'deposit'), (p->>'bills_included')::bool,
    btrim(p->>'contact_name'), public._clean(p->>'phone'), public._clean(p->>'whatsapp'),
    public._clean(p->>'telegram'), coalesce(p->'media', '[]'::jsonb),
    encode(extensions.digest(v_token, 'sha256'), 'hex'), 'site')
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'token', v_token);
end $$;

-- Отримати оголошення за секретним токеном (сторінка керування).
create or replace function public.get_listing_by_token(p_token text)
returns setof public.public_listings
language sql security definer set search_path = public, extensions as $$
  select v.* from public.public_listings v
  join public.listings l on l.id = v.id
  where l.manage_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
$$;

-- Змінити дати й ціну.
create or replace function public.update_listing(p_token text, p jsonb)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  update public.listings set
    available_from  = coalesce((p->>'available_from')::date, available_from),
    available_to    = coalesce((p->>'available_to')::date, available_to),
    price_week      = (p->>'price_week')::int,
    price_month     = (p->>'price_month')::int,
    price_estimated = public._clean(p->>'price_estimated')
  where manage_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and status = 'active';
  return found;
end $$;

-- Зняти оголошення.
create or replace function public.remove_listing(p_token text)
returns boolean
language plpgsql security definer set search_path = public, extensions as $$
begin
  update public.listings set status = 'removed'
  where manage_token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex');
  return found;
end $$;

revoke all on function public.create_listing(jsonb) from public;
revoke all on function public.get_listing_by_token(text) from public;
revoke all on function public.update_listing(text, jsonb) from public;
revoke all on function public.remove_listing(text) from public;
grant execute on function public.create_listing(jsonb) to anon, authenticated;
grant execute on function public.get_listing_by_token(text) to anon, authenticated;
grant execute on function public.update_listing(text, jsonb) to anon, authenticated;
grant execute on function public.remove_listing(text) to anon, authenticated;

-- 4. Сховище фото -------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-media', 'listing-media', true, 26214400,
        array['image/jpeg','image/png','image/webp','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "anon upload listing media" on storage.objects;
create policy "anon upload listing media" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'listing-media');

drop policy if exists "public read listing media" on storage.objects;
create policy "public read listing media" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'listing-media');
