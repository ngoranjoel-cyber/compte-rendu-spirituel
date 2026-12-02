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
