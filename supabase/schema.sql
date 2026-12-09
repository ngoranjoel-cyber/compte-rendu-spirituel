-- =====================================================================
-- Compte rendu spirituel : base de données Supabase
-- À exécuter une fois dans Supabase : SQL Editor > New query > coller > Run.
-- Le script peut être relancé : il remplace les fonctions et les règles.
--
-- Qui voit quoi :
--   - chacun voit et modifie ses propres saisies ;
--   - le faiseur de disciple voit (sans les modifier) les saisies de ses disciples ;
--   - le responsable d'assemblée voit celles de tous les membres de son assemblée.
-- On rejoint une assemblée avec le code que donne son responsable.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.assemblees (
  id        uuid primary key default gen_random_uuid(),
  nom       text not null check (length(btrim(nom)) between 2 and 120),
  zone      text not null default '' check (length(zone) <= 120),
  code      text not null unique,
  cree_par  uuid references auth.users (id) on delete set null,
  cree_le   timestamptz not null default now()
);

create table if not exists public.profils (
  id            uuid primary key references auth.users (id) on delete cascade,
  nom           text not null default '' check (length(nom) <= 80),
  prenoms       text not null default '' check (length(prenoms) <= 120),
  contact       text not null default '' check (length(contact) <= 40),
  zone          text not null default '' check (length(zone) <= 120),
  assemblee_id  uuid references public.assemblees (id) on delete set null,
  assemblee_nom text not null default '' check (length(assemblee_nom) <= 120), -- si l'assemblée n'est pas encore sur l'application
  role          text not null default 'membre' check (role in ('membre', 'responsable')),
  faiseur_id    uuid references public.profils (id) on delete set null,
  faiseur_nom   text not null default '' check (length(faiseur_nom) <= 120),   -- si le faiseur n'est pas encore inscrit
  cree_le       timestamptz not null default now(),
  maj           timestamptz not null default now(),
  constraint faiseur_pas_soi_meme check (faiseur_id is null or faiseur_id <> id)
);
create index if not exists profils_assemblee on public.profils (assemblee_id);
create index if not exists profils_faiseur on public.profils (faiseur_id);

-- Les saisies : une ligne par journée, semaine, mois, plus les réglages des dons.
create table if not exists public.entrees (
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cle      text not null check (cle ~ '^(jours/[0-9]{4}-[0-9]{2}-[0-9]{2}|semaines/[0-9]{4}-[0-9]{2}-[0-9]{2}|mois/[0-9]{4}-[0-9]{2}|reglages/dons|profil/photo)$'),
  donnees  jsonb not null check (jsonb_typeof(donnees) in ('object', 'array') and pg_column_size(donnees) < 16000),
  maj      timestamptz not null default now(),
  primary key (user_id, cle)
);
create index if not exists entrees_maj on public.entrees (user_id, maj);

-- ---------------------------------------------------------------------
-- Fonctions d'aide (security definer : elles lisent les profils sans
-- repasser par les règles, ce qui évite les boucles entre règles)
-- ---------------------------------------------------------------------

-- Vrai si la personne connectée peut voir les saisies de « cible ».
create or replace function public.peut_voir(cible uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and (
    cible = auth.uid()
    or exists (select 1 from profils p where p.id = cible and p.faiseur_id = auth.uid())
    or exists (
      select 1 from profils p join profils moi on moi.id = auth.uid()
      where p.id = cible and moi.role = 'responsable'
        and moi.assemblee_id is not null and p.assemblee_id = moi.assemblee_id)
  );
$$;

create or replace function public.nouveau_code_aleatoire()
returns text language sql volatile set search_path = public, extensions as $$
  -- 8 caractères sans 0/O ni 1/I pour éviter les confusions à la lecture.
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + (get_byte(b, i) % 32), 1), '' order by i)
  from (select gen_random_bytes(8) as b) x, generate_series(0, 7) as i;
$$;

-- ---------------------------------------------------------------------
-- Déclencheurs
-- ---------------------------------------------------------------------

-- Crée le profil à l'inscription, avec les informations saisies dans le formulaire.
create or replace function public.creer_profil_inscription()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profils (id, nom, prenoms, contact, zone)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'nom', ''), 80),
    left(coalesce(new.raw_user_meta_data ->> 'prenoms', ''), 120),
    left(coalesce(new.raw_user_meta_data ->> 'contact', ''), 40),
    left(coalesce(new.raw_user_meta_data ->> 'zone', ''), 120))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists a_l_inscription on auth.users;
create trigger a_l_inscription after insert on auth.users
  for each row execute function public.creer_profil_inscription();

-- Contrôle des profils : le faiseur de disciple doit être de la même assemblée.
create or replace function public.controler_profil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.maj := now();
  if new.faiseur_id is not null then
    if new.assemblee_id is null or not exists (
      select 1 from profils f where f.id = new.faiseur_id and f.assemblee_id = new.assemblee_id) then
      raise exception 'Le faiseur de disciple doit être membre de la même assemblée.' using errcode = '22023';
    end if;
    new.faiseur_nom := '';
  end if;
  return new;
end $$;

drop trigger if exists controle_profil on public.profils;
create trigger controle_profil before insert or update on public.profils
  for each row execute function public.controler_profil();

-- L'heure de mise à jour vient du serveur : elle sert de repère à la synchronisation.
create or replace function public.dater_entree()
returns trigger language plpgsql as $$
begin
  new.maj := now();
  return new;
end $$;

drop trigger if exists date_entree on public.entrees;
create trigger date_entree before insert or update on public.entrees
  for each row execute function public.dater_entree();

-- ---------------------------------------------------------------------
-- Droits et règles d'accès (Row Level Security)
-- ---------------------------------------------------------------------
alter table public.assemblees enable row level security;
alter table public.profils enable row level security;
alter table public.entrees enable row level security;

-- Supabase donne par défaut tous les droits aux rôles anon et authenticated : on les retire.
revoke all on public.assemblees, public.profils, public.entrees from anon, authenticated;

-- Assemblées : jamais lues directement, seulement par les fonctions plus bas (le code reste caché).

-- Profils : on lit le sien, ceux de ses disciples et, pour un responsable, ceux de l'assemblée.
grant select on public.profils to authenticated;
grant insert (id, nom, prenoms, contact, zone, assemblee_nom, faiseur_nom) on public.profils to authenticated;
grant update (nom, prenoms, contact, zone, assemblee_nom, faiseur_id, faiseur_nom) on public.profils to authenticated;

drop policy if exists profils_lecture on public.profils;
create policy profils_lecture on public.profils for select to authenticated using (public.peut_voir(id));
drop policy if exists profils_creation on public.profils;
create policy profils_creation on public.profils for insert to authenticated with check (id = auth.uid());
drop policy if exists profils_modification on public.profils;
create policy profils_modification on public.profils for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Saisies : on écrit seulement les siennes ; on lit celles que peut_voir autorise.
grant select, insert, update, delete on public.entrees to authenticated;

drop policy if exists entrees_lecture on public.entrees;
create policy entrees_lecture on public.entrees for select to authenticated using (public.peut_voir(user_id));
drop policy if exists entrees_creation on public.entrees;
create policy entrees_creation on public.entrees for insert to authenticated with check (user_id = auth.uid());
drop policy if exists entrees_modification on public.entrees;
create policy entrees_modification on public.entrees for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists entrees_suppression on public.entrees;
create policy entrees_suppression on public.entrees for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- Fonctions appelées par l'application
-- ---------------------------------------------------------------------

-- Mon assemblée : nom, zone, mon rôle ; le code seulement pour un responsable.
create or replace function public.mon_assemblee()
returns table (id uuid, nom text, zone text, code text, role text)
language sql stable security definer set search_path = public as $$
  select a.id, a.nom, a.zone, case when p.role = 'responsable' then a.code end, p.role
  from profils p join assemblees a on a.id = p.assemblee_id
  where p.id = auth.uid();
$$;

-- Membres de mon assemblée (sans contact) : pour choisir son faiseur de disciple.
create or replace function public.membres_assemblee()
returns table (id uuid, nom text, prenoms text, role text, faiseur_id uuid)
language sql stable security definer set search_path = public as $$
  select p.id, p.nom, p.prenoms, p.role, p.faiseur_id
  from profils p join profils moi on moi.id = auth.uid()
  where moi.assemblee_id is not null and p.assemblee_id = moi.assemblee_id
  order by p.nom, p.prenoms;
$$;

-- Retire une personne de son assemblée, ainsi que les liens de faiseur qui la concernent.
create or replace function public.detacher(personne uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update profils set faiseur_id = null where faiseur_id = personne;
  update profils set assemblee_id = null, role = 'membre', faiseur_id = null where id = personne;
end $$;
revoke all on function public.detacher(uuid) from public, anon, authenticated;

-- Crée une assemblée : la personne connectée en devient responsable.
create or replace function public.creer_assemblee(nom text, zone text default '')
returns table (id uuid, code text)
language plpgsql security definer set search_path = public as $$
declare
  nouvelle assemblees;
begin
  if auth.uid() is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  if not exists (select 1 from profils where profils.id = auth.uid()) then
    raise exception 'Profil introuvable.' using errcode = '22023';
  end if;
  insert into assemblees (nom, zone, code, cree_par)
  values (btrim(creer_assemblee.nom), btrim(coalesce(creer_assemblee.zone, '')), nouveau_code_aleatoire(), auth.uid())
  returning * into nouvelle;
  perform detacher(auth.uid());
  update profils set assemblee_id = nouvelle.id, role = 'responsable', assemblee_nom = '' where profils.id = auth.uid();
  return query select nouvelle.id, nouvelle.code;
end $$;

-- Rejoint une assemblée avec son code.
create or replace function public.rejoindre_assemblee(code text)
returns table (id uuid, nom text, zone text)
language plpgsql security definer set search_path = public as $$
declare
  cible assemblees;
begin
  if auth.uid() is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  select * into cible from assemblees a where a.code = upper(btrim(rejoindre_assemblee.code));
  if cible.id is null then raise exception 'Code d''assemblée inconnu.' using errcode = 'P0002'; end if;
  if exists (select 1 from profils p where p.id = auth.uid() and p.assemblee_id = cible.id) then
    return query select cible.id, cible.nom, cible.zone; return;
  end if;
  perform detacher(auth.uid());
  update profils set assemblee_id = cible.id, role = 'membre', assemblee_nom = '' where profils.id = auth.uid();
  return query select cible.id, cible.nom, cible.zone;
end $$;

-- Quitte son assemblée.
create or replace function public.quitter_assemblee()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  perform detacher(auth.uid());
end $$;

-- Responsable : vérifie que « membre » est dans son assemblée.
create or replace function public.verifier_responsable(membre uuid)
returns uuid language plpgsql stable security definer set search_path = public as $$
declare
  a uuid;
begin
  select moi.assemblee_id into a from profils moi where moi.id = auth.uid() and moi.role = 'responsable';
  if a is null then raise exception 'Réservé au dirigeant de l''assemblée.' using errcode = '42501'; end if;
  if membre is not null and not exists (select 1 from profils p where p.id = membre and p.assemblee_id = a) then
    raise exception 'Cette personne n''est pas membre de votre assemblée.' using errcode = '42501';
  end if;
  return a;
end $$;
revoke all on function public.verifier_responsable(uuid) from public, anon, authenticated;

-- Responsable : remplace le code (si l'ancien a circulé trop largement).
create or replace function public.changer_code_assemblee()
returns text language plpgsql security definer set search_path = public as $$
declare
  a uuid := verifier_responsable(null);
  nouveau text := nouveau_code_aleatoire();
begin
  update assemblees set code = nouveau where id = a;
  return nouveau;
end $$;

-- Responsable : nomme ou retire un autre responsable.
create or replace function public.definir_responsable(membre uuid, responsable boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform verifier_responsable(membre);
  if membre = auth.uid() then raise exception 'Vous ne pouvez pas changer votre propre rôle.' using errcode = '42501'; end if;
  update profils set role = case when responsable then 'responsable' else 'membre' end where id = membre;
end $$;

-- Responsable : retire une personne de l'assemblée (ses saisies restent à elle).
create or replace function public.retirer_membre(membre uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform verifier_responsable(membre);
  if membre = auth.uid() then raise exception 'Utilisez « Quitter l''assemblée ».' using errcode = '42501'; end if;
  perform detacher(membre);
end $$;

-- Supprime le compte de la personne connectée et toutes ses saisies.
create or replace function public.supprimer_mon_compte()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  perform detacher(auth.uid());
  delete from auth.users where id = auth.uid();
end $$;

-- Seules les personnes connectées appellent ces fonctions.
revoke all on function public.peut_voir(uuid), public.nouveau_code_aleatoire(), public.mon_assemblee(),
  public.membres_assemblee(), public.creer_assemblee(text, text), public.rejoindre_assemblee(text),
  public.quitter_assemblee(), public.changer_code_assemblee(), public.definir_responsable(uuid, boolean),
  public.retirer_membre(uuid), public.supprimer_mon_compte(), public.creer_profil_inscription(),
  public.controler_profil(), public.dater_entree()
  from public, anon, authenticated;
grant execute on function public.peut_voir(uuid), public.mon_assemblee(), public.membres_assemblee(),
  public.creer_assemblee(text, text), public.rejoindre_assemblee(text), public.quitter_assemblee(),
  public.changer_code_assemblee(), public.definir_responsable(uuid, boolean), public.retirer_membre(uuid),
  public.supprimer_mon_compte()
  to authenticated;
-- =====================================================================
-- Mise à jour (novembre 2026) — à lancer une fois dans Supabase > SQL Editor > New query > Run.
--  1. Rubriques et objectifs personnels enregistrés avec le compte (et la photo de profil).
--  2. Le faiseur de disciple peut être d'une autre assemblée : le disciple saisit le code
--     personnel de son faiseur. Le lien ne dépend plus de l'assemblée.
--  3. Les comptes rendus d'un disciple restent visibles par deux personnes seulement :
--     son faiseur de disciple et le dirigeant de son assemblée.
-- Le script peut être relancé sans risque.
-- =====================================================================

-- 1. Clés autorisées dans les saisies
alter table public.entrees drop constraint if exists entrees_cle_check;
alter table public.entrees add constraint entrees_cle_check check (
  cle ~ '^(jours/[0-9]{4}-[0-9]{2}-[0-9]{2}|semaines/[0-9]{4}-[0-9]{2}-[0-9]{2}|mois/[0-9]{4}-[0-9]{2}|reglages/(dons|rubriques|objectifs)|profil/photo)$'
);

-- 2. Codes personnels de faiseur (lisibles seulement par leur propriétaire, via mon_code_faiseur)
create table if not exists public.codes_faiseur (
  user_id uuid primary key references public.profils (id) on delete cascade,
  code    text not null unique
);
alter table public.codes_faiseur enable row level security;
revoke all on public.codes_faiseur from public, anon, authenticated;

-- Contrôle des profils : un faiseur choisi dans la liste doit être de la même assemblée ;
-- un faiseur choisi par son code personnel peut être d'une autre assemblée.
create or replace function public.controler_profil()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.maj := now();
  if new.faiseur_id is not null then
    if (tg_op = 'INSERT' or new.faiseur_id is distinct from old.faiseur_id)
       and coalesce(current_setting('crs.faiseur_par_code', true), '') <> 'oui'
       and (new.assemblee_id is null or not exists (
         select 1 from profils f where f.id = new.faiseur_id and f.assemblee_id = new.assemblee_id)) then
      raise exception 'Le faiseur de disciple doit être membre de la même assemblée, ou être choisi avec son code.' using errcode = '22023';
    end if;
    new.faiseur_nom := '';
  end if;
  return new;
end $$;

-- Quitter ou changer d'assemblée ne touche plus au lien faiseur ↔ disciple.
create or replace function public.detacher(personne uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update profils set assemblee_id = null, role = 'membre' where id = personne;
end $$;
revoke all on function public.detacher(uuid) from public, anon, authenticated;

-- Mon code de faiseur (créé à la première demande).
create or replace function public.mon_code_faiseur()
returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if auth.uid() is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  select code into c from codes_faiseur where user_id = auth.uid();
  while c is null loop
    begin
      insert into codes_faiseur (user_id, code) values (auth.uid(), nouveau_code_aleatoire()) returning code into c;
    exception when unique_violation then
      select code into c from codes_faiseur where user_id = auth.uid();
    end;
  end loop;
  return c;
end $$;

-- Remplace mon code (si l'ancien a trop circulé). Les disciples déjà liés le restent.
create or replace function public.changer_code_faiseur()
returns text language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  delete from codes_faiseur where user_id = auth.uid();
  return mon_code_faiseur();
end $$;

-- Le disciple choisit son faiseur avec le code que celui-ci lui a donné.
create or replace function public.choisir_faiseur(code text)
returns table (id uuid, nom text, prenoms text)
language plpgsql security definer set search_path = public as $$
declare f uuid;
begin
  if auth.uid() is null then raise exception 'Connexion requise.' using errcode = '42501'; end if;
  select c.user_id into f from codes_faiseur c where c.code = upper(btrim(choisir_faiseur.code));
  if f is null then raise exception 'Code de faiseur inconnu.' using errcode = 'P0002'; end if;
  if f = auth.uid() then raise exception 'Vous ne pouvez pas être votre propre faiseur de disciple.' using errcode = '22023'; end if;
  perform set_config('crs.faiseur_par_code', 'oui', true);
  update profils set faiseur_id = f where profils.id = auth.uid();
  perform set_config('crs.faiseur_par_code', '', true);
  return query select p.id, p.nom, p.prenoms from profils p where p.id = f;
end $$;

-- Pour chaque personne que je peux voir : le nom de son assemblée et celui de son faiseur
-- (même quand ils sont dans une autre assemblée que la mienne).
create or replace function public.liens_visibles()
returns table (personne uuid, assemblee text, faiseur text)
language sql stable security definer set search_path = public as $$
  select p.id,
         coalesce(a.nom, nullif(p.assemblee_nom, ''), ''),
         coalesce(nullif(btrim(coalesce(f.nom, '') || ' ' || coalesce(f.prenoms, '')), ''), p.faiseur_nom, '')
  from profils p
  left join assemblees a on a.id = p.assemblee_id
  left join profils f on f.id = p.faiseur_id
  where peut_voir(p.id);
$$;

revoke all on function public.mon_code_faiseur(), public.changer_code_faiseur(), public.choisir_faiseur(text), public.liens_visibles()
  from public, anon, authenticated;
grant execute on function public.mon_code_faiseur(), public.changer_code_faiseur(), public.choisir_faiseur(text), public.liens_visibles()
  to authenticated;

-- =====================================================================
-- Mise à jour « Finances » (novembre 2026) — à lancer une fois dans
-- Supabase > SQL Editor > New query > Run. Le script peut être relancé sans risque.
--
-- Les finances sont PRIVÉES : chaque personne ne lit et n'écrit que les siennes.
-- Ni le faiseur de disciple ni le dirigeant d'assemblée n'y ont accès.
-- =====================================================================
create table if not exists public.finances (
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cle      text not null check (cle ~ '^finance/(reglages|mois/[0-9]{4}-[0-9]{2})$'),
  donnees  jsonb not null check (jsonb_typeof(donnees) = 'object' and pg_column_size(donnees) < 400000),
  maj      timestamptz not null default now(),
  primary key (user_id, cle)
);
create index if not exists finances_maj on public.finances (user_id, maj);

drop trigger if exists date_finance on public.finances;
create trigger date_finance before insert or update on public.finances
  for each row execute function public.dater_entree();

alter table public.finances enable row level security;
revoke all on public.finances from public, anon, authenticated;
grant select, insert, update, delete on public.finances to authenticated;

drop policy if exists finances_lecture on public.finances;
create policy finances_lecture on public.finances for select to authenticated using (user_id = auth.uid());
drop policy if exists finances_creation on public.finances;
create policy finances_creation on public.finances for insert to authenticated with check (user_id = auth.uid());
drop policy if exists finances_modification on public.finances;
create policy finances_modification on public.finances for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists finances_suppression on public.finances;
create policy finances_suppression on public.finances for delete to authenticated using (user_id = auth.uid());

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

-- =====================================================================
-- Mise à jour (décembre 2026) — à lancer une fois dans Supabase > SQL Editor > New query > Run.
-- Le faiseur de disciple (ou le dirigeant de l'assemblée) peut fixer les objectifs d'un disciple.
-- Les objectifs restent dans les saisies du disciple (clé « reglages/objectifs ») :
-- le disciple les voit, peut les modifier lui-même, et ils servent au score et au compte rendu.
-- Le script peut être relancé sans risque.
-- =====================================================================
create or replace function public.fixer_objectifs(disciple uuid, objectifs jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  moi profils;
  o jsonb;
begin
  if auth.uid() is null then raise exception 'Non connecté.' using errcode = '42501'; end if;
  if disciple is null or disciple = auth.uid() then
    raise exception 'Vos propres objectifs se modifient dans « Ma semaine ».' using errcode = '42501';
  end if;
  -- Seuls le faiseur du disciple et le dirigeant de son assemblée peuvent le faire.
  if not exists (
    select 1 from profils p
    where p.id = disciple and (
      p.faiseur_id = auth.uid()
      or exists (select 1 from profils r where r.id = auth.uid() and r.role = 'responsable'
                 and r.assemblee_id is not null and r.assemblee_id = p.assemblee_id))
  ) then
    raise exception 'Vous n''êtes ni le faiseur de disciple ni le dirigeant de cette personne.' using errcode = '42501';
  end if;
  if jsonb_typeof(objectifs) is distinct from 'object' then raise exception 'Objectifs illisibles.' using errcode = '22023'; end if;
  select * into moi from profils where id = auth.uid();
  -- Seules les valeurs connues, en nombres, dans des limites raisonnables.
  o := jsonb_build_object(
    'priereParJour',    least(greatest(round(coalesce((objectifs->>'priereParJour')::numeric, 60)), 0), 1440),
    'chapitresParJour', least(greatest(round(coalesce((objectifs->>'chapitresParJour')::numeric, 3)), 0), 1189),
    'rdqdParSemaine',   least(greatest(round(coalesce((objectifs->>'rdqdParSemaine')::numeric, 7)), 0), 7),
    'groupeParSemaine', least(greatest(round(coalesce((objectifs->>'groupeParSemaine')::numeric, 60)), 0), 10080),
    'jeuneParSemaine',  least(greatest(round(coalesce((objectifs->>'jeuneParSemaine')::numeric, 1)), 0), 7),
    -- Ordre de lecture de la Bible : « at » (Ancien Testament d'abord) ou « nt » ; sinon on garde celui du disciple.
    'ordreBible', case when objectifs->>'ordreBible' in ('at', 'nt') then objectifs->>'ordreBible'
                       else coalesce((select e.donnees->>'ordreBible' from entrees e where e.user_id = disciple and e.cle = 'reglages/objectifs'), 'at') end,
    'par',    auth.uid(),
    'parNom', btrim(coalesce(moi.prenoms, '') || ' ' || coalesce(moi.nom, '')),
    'le',     to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'));
  insert into entrees (user_id, cle, donnees) values (disciple, 'reglages/objectifs', o)
  on conflict (user_id, cle) do update set donnees = excluded.donnees;
  return o;
exception when invalid_text_representation then
  raise exception 'Les objectifs doivent être des nombres.' using errcode = '22023';
end $$;

revoke all on function public.fixer_objectifs(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.fixer_objectifs(uuid, jsonb) to authenticated;

-- =====================================================================
-- Mise à jour « Messages, notifications et annonces » (décembre 2026) — à lancer une fois
-- dans Supabase > SQL Editor > New query > Run. Le script peut être relancé sans risque.
--
-- Messages : le disciple et son faiseur de disciple, le membre et le dirigeant de son
--   assemblée peuvent s'écrire. Personne d'autre ne lit ces messages.
-- Notifications : nouveau message, objectifs fixés par le faiseur, nouveau disciple,
--   annonce de l'assemblée. Chacun ne voit que les siennes.
-- Annonces : le dirigeant publie des annonces que tous les membres de l'assemblée voient.
-- =====================================================================

-- Nom affiché d'une personne (« Prénoms NOM »).
create or replace function public.nom_de(personne uuid)
returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(btrim(coalesce(p.prenoms, '') || ' ' || coalesce(p.nom, '')), ''), 'Quelqu''un')
  from (select 1) x left join profils p on p.id = personne;
$$;

-- Vrai si la personne connectée et « autre » ont un lien de suivi, dans un sens ou dans l'autre :
-- faiseur et disciple, dirigeant et membre de la même assemblée.
create or replace function public.peut_ecrire(autre uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and autre is not null and autre <> auth.uid() and (
    peut_voir(autre)
    or exists (select 1 from profils moi where moi.id = auth.uid() and moi.faiseur_id = autre)
    or exists (select 1 from profils moi join profils r on r.id = autre
               where moi.id = auth.uid() and r.role = 'responsable'
                 and r.assemblee_id is not null and r.assemblee_id = moi.assemblee_id)
  );
$$;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table if not exists public.messages (
  id       bigserial primary key,
  de       uuid not null references auth.users (id) on delete cascade,
  a        uuid not null references auth.users (id) on delete cascade,
  texte    text not null check (length(btrim(texte)) between 1 and 1000),
  cree_le  timestamptz not null default now(),
  lu_le    timestamptz,
  constraint message_pas_a_soi check (de <> a)
);
create index if not exists messages_a on public.messages (a, id);
create index if not exists messages_de on public.messages (de, id);

create table if not exists public.notifications (
  id       bigserial primary key,
  user_id  uuid not null references auth.users (id) on delete cascade,
  genre    text not null check (genre in ('message', 'objectifs', 'disciple', 'annonce')),
  texte    text not null check (length(texte) <= 300),
  lien     text not null default '' check (length(lien) <= 80),
  lu       boolean not null default false,
  cree_le  timestamptz not null default now()
);
create index if not exists notifications_user on public.notifications (user_id, id);

create table if not exists public.annonces (
  id            bigserial primary key,
  assemblee_id  uuid not null references public.assemblees (id) on delete cascade,
  auteur        uuid references auth.users (id) on delete set null,
  auteur_nom    text not null default '' check (length(auteur_nom) <= 200),
  texte         text not null check (length(btrim(texte)) between 2 and 500),
  quand         date,
  cree_le       timestamptz not null default now()
);
create index if not exists annonces_assemblee on public.annonces (assemblee_id, id);

-- Lecture seule par l'API : tout passe par les fonctions plus bas, qui vérifient les liens.
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.annonces enable row level security;
revoke all on public.messages, public.notifications, public.annonces from public, anon, authenticated;
grant select on public.messages, public.notifications, public.annonces to authenticated;
grant delete on public.notifications to authenticated;

drop policy if exists messages_lecture on public.messages;
create policy messages_lecture on public.messages for select to authenticated using (de = auth.uid() or a = auth.uid());
drop policy if exists notifications_lecture on public.notifications;
create policy notifications_lecture on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notifications_suppression on public.notifications;
create policy notifications_suppression on public.notifications for delete to authenticated using (user_id = auth.uid());
drop policy if exists annonces_lecture on public.annonces;
create policy annonces_lecture on public.annonces for select to authenticated using (
  exists (select 1 from profils moi where moi.id = auth.uid() and moi.assemblee_id = annonces.assemblee_id));

-- ---------------------------------------------------------------------
-- Notifications (fonction interne, appelée par les déclencheurs)
-- ---------------------------------------------------------------------
create or replace function public.notifier(dest uuid, genre text, texte text, lien text default '')
returns void language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if dest is null then return; end if;
  -- Plusieurs messages de la même personne : une seule notification, mise à jour.
  if genre = 'message' then
    select id into n from notifications x
    where x.user_id = dest and x.genre = 'message' and x.lien = coalesce(notifier.lien, '') and not x.lu
    order by id desc limit 1;
    if n is not null then
      update notifications set texte = left(notifier.texte, 300), cree_le = now() where id = n;
      return;
    end if;
  end if;
  insert into notifications (user_id, genre, texte, lien) values (dest, genre, left(texte, 300), coalesce(lien, ''));
  -- On garde les 200 plus récentes.
  delete from notifications x where x.user_id = dest and x.id < (
    select min(id) from (select id from notifications y where y.user_id = dest order by id desc limit 200) z);
end $$;
revoke all on function public.notifier(uuid, text, text, text) from public, anon, authenticated;

-- Nouveau message
create or replace function public.apres_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform notifier(new.a, 'message', nom_de(new.de) || ' : ' || left(regexp_replace(new.texte, '\s+', ' ', 'g'), 120), new.de::text);
  return new;
end $$;
drop trigger if exists notifier_message on public.messages;
create trigger notifier_message after insert on public.messages for each row execute function public.apres_message();

-- Objectifs fixés par le faiseur de disciple ou le dirigeant
create or replace function public.apres_objectifs()
returns trigger language plpgsql security definer set search_path = public as $$
declare par text := new.donnees->>'par';
begin
  if new.cle = 'reglages/objectifs' and par is not null and par <> new.user_id::text
     and (tg_op = 'INSERT' or old.donnees->>'le' is distinct from new.donnees->>'le') then
    perform notifier(new.user_id, 'objectifs', coalesce(nullif(new.donnees->>'parNom', ''), 'Votre faiseur de disciple') || ' a fixé vos objectifs.', par);
  end if;
  return new;
end $$;
drop trigger if exists notifier_objectifs on public.entrees;
create trigger notifier_objectifs after insert or update on public.entrees for each row execute function public.apres_objectifs();

-- Nouveau disciple
create or replace function public.apres_faiseur()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.faiseur_id is not null and new.faiseur_id is distinct from old.faiseur_id then
    perform notifier(new.faiseur_id, 'disciple', nom_de(new.id) || ' vous a choisi comme faiseur de disciple.', new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists notifier_faiseur on public.profils;
create trigger notifier_faiseur after update of faiseur_id on public.profils for each row execute function public.apres_faiseur();

-- Nouvelle annonce : tous les membres de l'assemblée, sauf l'auteur
create or replace function public.apres_annonce()
returns trigger language plpgsql security definer set search_path = public as $$
declare m uuid;
begin
  for m in select id from profils where assemblee_id = new.assemblee_id and id is distinct from new.auteur loop
    perform notifier(m, 'annonce', 'Annonce de l''assemblée : ' || left(regexp_replace(new.texte, '\s+', ' ', 'g'), 150), new.id::text);
  end loop;
  return new;
end $$;
drop trigger if exists notifier_annonce on public.annonces;
create trigger notifier_annonce after insert on public.annonces for each row execute function public.apres_annonce();

-- ---------------------------------------------------------------------
-- Fonctions appelées par l'application
-- ---------------------------------------------------------------------

-- Personnes à qui je peux écrire, avec le dernier message échangé et le nombre de messages non lus.
create or replace function public.mes_conversations()
returns table (personne uuid, nom text, relation text, dernier text, dernier_le timestamptz, de_moi boolean, non_lus int)
language sql stable security definer set search_path = public as $$
  with moi as (select * from profils where id = auth.uid()),
  contacts as (
    select moi.faiseur_id as personne, 'faiseur'::text as relation, 1 as ordre from moi where moi.faiseur_id is not null
    union all
    select p.id, 'disciple', 2 from profils p, moi where p.faiseur_id = moi.id
    union all
    select p.id, 'dirigeant', 3 from profils p, moi
      where p.role = 'responsable' and moi.assemblee_id is not null and p.assemblee_id = moi.assemblee_id and p.id <> moi.id
    union all
    select p.id, 'membre', 4 from profils p, moi
      where moi.role = 'responsable' and moi.assemblee_id is not null and p.assemblee_id = moi.assemblee_id and p.id <> moi.id
    union all
    select case when m.de = auth.uid() then m.a else m.de end, 'ancien', 5 from messages m where m.de = auth.uid() or m.a = auth.uid()
  ),
  uniques as (select distinct on (personne) personne, relation from contacts where personne is not null order by personne, ordre)
  select u.personne, nom_de(u.personne), u.relation, d.texte, d.cree_le, d.de = auth.uid(),
         (select count(*)::int from messages n where n.de = u.personne and n.a = auth.uid() and n.lu_le is null)
  from uniques u
  left join lateral (
    select m.texte, m.cree_le, m.de from messages m
    where (m.de = auth.uid() and m.a = u.personne) or (m.de = u.personne and m.a = auth.uid())
    order by m.id desc limit 1) d on true
  where exists (select 1 from profils p where p.id = u.personne)
  order by d.cree_le desc nulls last, nom_de(u.personne);
$$;

-- Messages échangés avec une personne (les 200 derniers, du plus ancien au plus récent).
create or replace function public.conversation(avec uuid)
returns table (id bigint, de uuid, texte text, cree_le timestamptz, lu_le timestamptz)
language sql stable security definer set search_path = public as $$
  select * from (
    select m.id, m.de, m.texte, m.cree_le, m.lu_le from messages m
    where auth.uid() is not null and ((m.de = auth.uid() and m.a = avec) or (m.de = avec and m.a = auth.uid()))
    order by m.id desc limit 200) x
  order by id;
$$;

create or replace function public.envoyer_message(a uuid, texte text)
returns bigint language plpgsql security definer set search_path = public as $$
declare n bigint;
begin
  if auth.uid() is null then raise exception 'Non connecté.' using errcode = '42501'; end if;
  if not peut_ecrire(envoyer_message.a) then
    raise exception 'Vous pouvez écrire seulement à votre faiseur de disciple, à vos disciples et aux dirigeants de votre assemblée.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(texte, ''))) = 0 then raise exception 'Écrivez un message.' using errcode = '22023'; end if;
  if length(texte) > 1000 then raise exception 'Message trop long (1 000 caractères au plus).' using errcode = '22023'; end if;
  if (select count(*) from messages m where m.de = auth.uid() and m.cree_le > now() - interval '1 hour') >= 120 then
    raise exception 'Trop de messages envoyés : réessayez dans un moment.' using errcode = '54000';
  end if;
  insert into messages (de, a, texte) values (auth.uid(), envoyer_message.a, btrim(texte)) returning id into n;
  return n;
end $$;

-- Je marque comme lus les messages reçus de cette personne (et la notification qui va avec).
create or replace function public.messages_lus(avec uuid)
returns void language sql security definer set search_path = public as $$
  update messages set lu_le = now() where a = auth.uid() and de = avec and lu_le is null;
  update notifications set lu = true where user_id = auth.uid() and genre = 'message' and lien = avec::text and not lu;
$$;

-- Toutes mes notifications deviennent lues (ou une seule si un numéro est donné).
create or replace function public.notifications_lues(numero bigint default null)
returns void language sql security definer set search_path = public as $$
  update notifications set lu = true where user_id = auth.uid() and not lu and (numero is null or id = numero);
$$;

create or replace function public.publier_annonce(texte text, quand date default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare moi profils; n bigint;
begin
  select * into moi from profils where id = auth.uid();
  if moi.id is null or moi.role <> 'responsable' or moi.assemblee_id is null then
    raise exception 'Seul un dirigeant d''assemblée peut publier une annonce.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(texte, ''))) < 2 then raise exception 'Écrivez l''annonce.' using errcode = '22023'; end if;
  if length(texte) > 500 then raise exception 'Annonce trop longue (500 caractères au plus).' using errcode = '22023'; end if;
  insert into annonces (assemblee_id, auteur, auteur_nom, texte, quand)
  values (moi.assemblee_id, moi.id, nom_de(moi.id), btrim(texte), quand) returning id into n;
  return n;
end $$;

create or replace function public.supprimer_annonce(numero bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from annonces x join profils moi on moi.id = auth.uid()
                 where x.id = numero and moi.role = 'responsable' and moi.assemblee_id = x.assemblee_id) then
    raise exception 'Seul un dirigeant de cette assemblée peut retirer cette annonce.' using errcode = '42501';
  end if;
  delete from annonces where id = numero;
end $$;

revoke all on function public.nom_de(uuid), public.peut_ecrire(uuid), public.mes_conversations(), public.conversation(uuid),
  public.envoyer_message(uuid, text), public.messages_lus(uuid), public.notifications_lues(bigint),
  public.publier_annonce(text, date), public.supprimer_annonce(bigint) from public, anon, authenticated;
grant execute on function public.mes_conversations(), public.conversation(uuid),
  public.envoyer_message(uuid, text), public.messages_lus(uuid), public.notifications_lues(bigint),
  public.publier_annonce(text, date), public.supprimer_annonce(bigint) to authenticated;
revoke all on function public.apres_message(), public.apres_objectifs(), public.apres_faiseur(), public.apres_annonce() from public, anon, authenticated;
