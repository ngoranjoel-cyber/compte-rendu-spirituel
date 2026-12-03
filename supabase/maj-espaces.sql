-- =====================================================================
-- Mise à jour « Espaces » (décembre 2026) — à lancer une fois dans
-- Supabase > SQL Editor > New query > Run. Le script peut être relancé sans risque.
--
-- Carnet de prière, évangélisation, jeûne, assemblée, lecture et formation.
-- Ces espaces sont PRIVÉS : chaque personne ne lit et n'écrit que les siens.
-- =====================================================================
create table if not exists public.espaces (
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cle      text not null check (cle ~ '^espace/(priere|evangelisation|jeune|assemblee|formation)$'),
  donnees  jsonb not null check (jsonb_typeof(donnees) = 'object' and pg_column_size(donnees) < 400000),
  maj      timestamptz not null default now(),
  primary key (user_id, cle)
);
create index if not exists espaces_maj on public.espaces (user_id, maj);

drop trigger if exists date_espace on public.espaces;
create trigger date_espace before insert or update on public.espaces
  for each row execute function public.dater_entree();

alter table public.espaces enable row level security;
revoke all on public.espaces from public, anon, authenticated;
grant select, insert, update, delete on public.espaces to authenticated;

drop policy if exists espaces_lecture on public.espaces;
create policy espaces_lecture on public.espaces for select to authenticated using (user_id = auth.uid());
drop policy if exists espaces_creation on public.espaces;
create policy espaces_creation on public.espaces for insert to authenticated with check (user_id = auth.uid());
drop policy if exists espaces_modification on public.espaces;
create policy espaces_modification on public.espaces for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists espaces_suppression on public.espaces;
create policy espaces_suppression on public.espaces for delete to authenticated using (user_id = auth.uid());
