-- Giftly / Christmas 2026
-- Run this entire script in the SQL Editor of the Supabase project:
-- pwpnclfmloebkokjcbis
-- Safe to run once on a fresh project. Do not expose the service_role key in the website.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 80),
  avatar_url text,
  background_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  description text check (description is null or char_length(description) <= 500),
  price numeric(10,2) not null default 0 check (price >= 0),
  image_url text,
  product_url text,
  created_at timestamptz not null default now()
);

-- Claim details are kept in a separate table. The wishlist owner cannot read
-- this table, so the surprise buyer's identity is not revealed.
create table if not exists public.gift_claims (
  item_id uuid primary key references public.wishlist_items(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint gift_claims_no_self_claim check (buyer_id is not null)
);

create index if not exists profiles_full_name_search_idx on public.profiles using btree (lower(full_name));
create index if not exists wishlist_items_owner_idx on public.wishlist_items(owner_id);
create index if not exists gift_claims_buyer_idx on public.gift_claims(buyer_id);

alter table public.profiles enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.gift_claims enable row level security;

drop policy if exists "Profiles are visible to everyone" on public.profiles;
create policy "Profiles are visible to everyone" on public.profiles for select using (true);
drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile" on public.profiles for insert to authenticated with check (auth.uid() = id);
drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Wishlists are public to view" on public.wishlist_items;
create policy "Wishlists are public to view" on public.wishlist_items for select using (true);
drop policy if exists "Users can add to their own wishlist" on public.wishlist_items;
create policy "Users can add to their own wishlist" on public.wishlist_items for insert to authenticated with check (auth.uid() = owner_id);
drop policy if exists "Users can edit their own wishlist" on public.wishlist_items;
create policy "Users can edit their own wishlist" on public.wishlist_items for update to authenticated using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
drop policy if exists "Users can delete from their own wishlist" on public.wishlist_items;
create policy "Users can delete from their own wishlist" on public.wishlist_items for delete to authenticated using (auth.uid() = owner_id);

drop policy if exists "Buyers can only view their own claims" on public.gift_claims;
create policy "Buyers can only view their own claims" on public.gift_claims for select to authenticated using (auth.uid() = buyer_id);
-- No direct INSERT/UPDATE/DELETE policy: claiming is only done through the RPC below.

create or replace function public.get_wishlist_items(wishlist_owner_id uuid)
returns table (
  id uuid,
  title text,
  description text,
  price numeric,
  image_url text,
  product_url text,
  created_at timestamptz,
  is_claimed boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select wi.id, wi.title, wi.description, wi.price, wi.image_url, wi.product_url, wi.created_at,
         (gc.item_id is not null) as is_claimed
  from public.wishlist_items wi
  left join public.gift_claims gc on gc.item_id = wi.id
  where wi.owner_id = wishlist_owner_id
  order by wi.created_at desc;
$$;

create or replace function public.claim_wishlist_item(wishlist_item_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  item_owner uuid;
begin
  if auth.uid() is null then
    raise exception 'You must be logged in to claim a gift.';
  end if;

  select owner_id into item_owner
  from public.wishlist_items
  where id = wishlist_item_id;

  if item_owner is null then
    raise exception 'That gift does not exist.';
  end if;

  if item_owner = auth.uid() then
    raise exception 'You cannot claim a gift from your own wishlist.';
  end if;

  insert into public.gift_claims(item_id, buyer_id)
  values (wishlist_item_id, auth.uid())
  on conflict (item_id) do nothing;

  return found;
end;
$$;

revoke all on function public.get_wishlist_items(uuid) from public;
grant execute on function public.get_wishlist_items(uuid) to anon, authenticated;
revoke all on function public.claim_wishlist_item(uuid) from public;
grant execute on function public.claim_wishlist_item(uuid) to authenticated;

-- Automatically create a profile after signup using the supplied full name.
create or replace function public.handle_new_giftly_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  supplied_name text;
begin
  supplied_name := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'New member');
  insert into public.profiles(id, full_name)
  values (new.id, supplied_name)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_giftly on auth.users;
create trigger on_auth_user_created_giftly
after insert on auth.users
for each row execute procedure public.handle_new_giftly_user();

grant usage on schema public to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant select on public.wishlist_items to anon, authenticated;
grant insert, update, delete on public.wishlist_items to authenticated;
grant select on public.gift_claims to authenticated;
