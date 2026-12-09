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
