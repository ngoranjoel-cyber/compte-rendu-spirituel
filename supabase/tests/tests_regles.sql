\set ON_ERROR_STOP 1
\set QUIET 1
begin;
-- Personnes : R responsable de l'assemblée A, F faiseur, D1 disciple de F, D2 membre de A,
-- X responsable d'une autre assemblée B.
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-0000000000a1','r@test','{"nom":"RESP","prenoms":"Rita","contact":"0101","zone":"Abidjan"}'),
 ('00000000-0000-0000-0000-0000000000f1','f@test','{"nom":"FAISEUR","prenoms":"Fred","contact":"0202","zone":"Abidjan"}'),
 ('00000000-0000-0000-0000-0000000000d1','d1@test','{"nom":"DISCIPLE","prenoms":"Un","contact":"0303","zone":"Abidjan"}'),
 ('00000000-0000-0000-0000-0000000000d2','d2@test','{"nom":"DISCIPLE","prenoms":"Deux","contact":"0404","zone":"Abidjan"}'),
 ('00000000-0000-0000-0000-0000000000b1','x@test','{"nom":"AUTRE","prenoms":"Xavier","contact":"0505","zone":"Bouaké"}');

create temp table t_code (code text);
grant all on t_code to authenticated;

create or replace function pg_temp.ok(cond boolean, nom text) returns void language plpgsql as $$
begin
  if not coalesce(cond, false) then raise exception 'ÉCHEC : %', nom; end if;
  raise notice 'ok - %', nom;
end $$;
-- Exécute une requête en tant que « qui » et renvoie le message d'erreur (null si elle passe).
create or replace function pg_temp.erreur(qui uuid, requete text) returns text language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(qui::text, ''), true);
  execute 'set local role ' || case when qui is null then 'anon' else 'authenticated' end;
  begin
    execute requete;
  exception when others then
    reset role;
    return sqlerrm;
  end;
  reset role;
  return null;
end $$;
-- Compte les lignes visibles par « qui ».
create or replace function pg_temp.voit(qui uuid, requete text) returns bigint language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claim.sub', qui::text, true);
  set local role authenticated;
  execute 'select count(*) from (' || requete || ') x' into n;
  reset role;
  return n;
end $$;

\set R '\'00000000-0000-0000-0000-0000000000a1\'::uuid'
\set F '\'00000000-0000-0000-0000-0000000000f1\'::uuid'
\set D1 '\'00000000-0000-0000-0000-0000000000d1\'::uuid'
\set D2 '\'00000000-0000-0000-0000-0000000000d2\'::uuid'
\set X '\'00000000-0000-0000-0000-0000000000b1\'::uuid'

select pg_temp.ok((select count(*) from profils) = 5 and (select contact from profils where id = :D1) = '0303', 'inscription : profil créé avec nom, prénoms, contact, zone');

-- Création et adhésion aux assemblées
select pg_temp.ok(pg_temp.erreur(:R, $q$insert into t_code select code from creer_assemblee('Chez les Test', 'Abidjan')$q$) is null, 'R crée l''assemblée A');
select pg_temp.ok((select role from profils where id = :R) = 'responsable', 'R devient responsable');
select pg_temp.ok((select length(code) from t_code) = 8, 'code d''invitation de 8 caractères');
select pg_temp.ok(pg_temp.erreur(:X, $q$select creer_assemblee('Assemblée B', 'Bouaké')$q$) is null, 'X crée l''assemblée B');
select pg_temp.ok(pg_temp.erreur(:F, $q$select rejoindre_assemblee('ZZZZZZZZ')$q$) like '%Code d''assemblée inconnu%', 'mauvais code refusé');
select pg_temp.ok(pg_temp.erreur(:F, $q$select rejoindre_assemblee((select lower(code) from t_code))$q$) is null, 'F rejoint A (code en minuscules accepté)');
select pg_temp.ok(pg_temp.erreur(:D1, $q$select rejoindre_assemblee((select code from t_code))$q$) is null, 'D1 rejoint A');
select pg_temp.ok(pg_temp.erreur(:D2, $q$select rejoindre_assemblee((select code from t_code))$q$) is null, 'D2 rejoint A');

-- Choix du faiseur de disciple
select pg_temp.ok(pg_temp.erreur(:D1, $q$update profils set faiseur_id = '00000000-0000-0000-0000-0000000000b1' where id = auth.uid()$q$) like '%même assemblée%', 'faiseur d''une autre assemblée refusé');
select pg_temp.ok(pg_temp.erreur(:D1, $q$update profils set faiseur_id = id where id = auth.uid()$q$) is not null, 'être son propre faiseur refusé');
select pg_temp.ok(pg_temp.erreur(:D1, $q$update profils set faiseur_id = '00000000-0000-0000-0000-0000000000f1', faiseur_nom = 'x' where id = auth.uid()$q$) is null, 'D1 choisit F comme faiseur');
select pg_temp.ok((select faiseur_nom from profils where id = :D1) = '', 'le nom libre du faiseur est vidé quand il est lié');

-- Saisies de chacun (insertion puis mise à jour par upsert)
select pg_temp.ok(pg_temp.erreur(p, $q$insert into entrees (cle, donnees) values ('jours/2026-11-16', '{"moi":30}'), ('mois/2026-11', '{"revenu":100}')
   on conflict (user_id, cle) do update set donnees = excluded.donnees$q$) is null, 'saisie enregistrée')
  from unnest(array[:R, :F, :D1, :D2, :X]) p;
select pg_temp.ok(pg_temp.erreur(:D1, $q$insert into entrees (user_id, cle, donnees) values (auth.uid(), 'jours/2026-11-16', '{"moi":45}')
   on conflict (user_id, cle) do update set donnees = excluded.donnees$q$) is null, 'upsert accepté');
select pg_temp.ok((select donnees->>'moi' from entrees where user_id = :D1 and cle = 'jours/2026-11-16') = '45', 'upsert : la journée est mise à jour');
select pg_temp.ok(pg_temp.erreur(:D1, $q$insert into entrees (cle, donnees) values ('autre/chose', '{}')$q$) is not null, 'clé de saisie invalide refusée');

-- Qui voit quoi
select pg_temp.ok(pg_temp.voit(:D1, 'select * from entrees') = 2, 'D1 ne voit que ses saisies');
select pg_temp.ok(pg_temp.voit(:D2, 'select * from entrees') = 2, 'D2 ne voit que ses saisies');
select pg_temp.ok(pg_temp.voit(:F, 'select * from entrees') = 4
  and pg_temp.voit(:F, 'select * from entrees where user_id = ''00000000-0000-0000-0000-0000000000d1''') = 2, 'F voit ses saisies et celles de D1');
select pg_temp.ok(pg_temp.voit(:F, 'select * from entrees where user_id = ''00000000-0000-0000-0000-0000000000d2''') = 0, 'F ne voit pas D2 (pas son disciple)');
select pg_temp.ok(pg_temp.voit(:R, 'select * from entrees') = 8, 'R voit toute l''assemblée A (4 personnes)');
select pg_temp.ok(pg_temp.voit(:R, 'select * from entrees where user_id = ''00000000-0000-0000-0000-0000000000b1''') = 0, 'R ne voit pas l''autre assemblée');
select pg_temp.ok(pg_temp.voit(:X, 'select * from entrees') = 2, 'X ne voit que ses saisies');
select pg_temp.ok(pg_temp.voit(:F, 'select * from profils') = 2 and pg_temp.voit(:D1, 'select * from profils') = 1 and pg_temp.voit(:R, 'select * from profils') = 4, 'profils visibles : soi, ses disciples, l''assemblée pour le responsable');
select pg_temp.ok(pg_temp.erreur(null, 'select * from entrees') like '%permission denied%' and pg_temp.erreur(null, 'select * from profils') like '%permission denied%', 'visiteur non connecté : aucun accès');
select pg_temp.ok(pg_temp.erreur(null, $q$select mon_assemblee()$q$) like '%permission denied%', 'visiteur non connecté : fonctions refusées');

-- Personne ne modifie les saisies d'un autre
select pg_temp.ok(pg_temp.erreur(:F, $q$insert into entrees (user_id, cle, donnees) values ('00000000-0000-0000-0000-0000000000d1', 'jours/2026-11-17', '{}')$q$) like '%row-level security%', 'F ne peut pas écrire chez D1');
select pg_temp.erreur(:R, $q$update entrees set donnees = '{"pirate":1}' where user_id = '00000000-0000-0000-0000-0000000000d1'$q$);
select pg_temp.erreur(:R, $q$delete from entrees where user_id = '00000000-0000-0000-0000-0000000000d1'$q$);
select pg_temp.ok((select count(*) from entrees where user_id = :D1 and donnees ? 'pirate') = 0 and (select count(*) from entrees where user_id = :D1) = 2, 'le responsable ne modifie ni ne supprime les saisies d''un membre');

-- Les profils : rôle et assemblée ne se changent que par les fonctions prévues
select pg_temp.ok(pg_temp.erreur(:D1, $q$update profils set role = 'responsable' where id = auth.uid()$q$) like '%permission denied%', 'D1 ne peut pas se nommer responsable');
select pg_temp.ok(pg_temp.erreur(:D1, $q$update profils set assemblee_id = null where id = auth.uid()$q$) like '%permission denied%', 'D1 ne change pas d''assemblée sans code');
select pg_temp.erreur(:D1, $q$update profils set contact = 'pirate' where id = '00000000-0000-0000-0000-0000000000f1'$q$);
select pg_temp.ok((select contact from profils where id = :F) = '0202', 'D1 ne modifie pas le profil de F');
select pg_temp.ok(pg_temp.erreur(:D1, $q$update profils set contact = '0999' where id = auth.uid()$q$) is null, 'D1 modifie son propre contact');
select pg_temp.ok((select contact from profils where id = :D1) = '0999', 'nouveau contact enregistré');
select pg_temp.ok(pg_temp.erreur(:D1, 'select * from assemblees') like '%permission denied%', 'la table des assemblées (et ses codes) n''est pas lisible');

-- Fonctions d'assemblée
select pg_temp.ok(pg_temp.voit(:D1, 'select * from mon_assemblee() where code is null and nom = ''Chez les Test''') = 1, 'un membre voit son assemblée sans le code');
select pg_temp.ok(pg_temp.voit(:R, 'select * from mon_assemblee() where code is not null') = 1, 'le responsable voit le code');
select pg_temp.ok(pg_temp.voit(:D1, 'select * from membres_assemblee()') = 4, 'liste des membres pour choisir son faiseur (4)');
select pg_temp.ok(pg_temp.voit(:X, 'select * from membres_assemblee()') = 1, 'X ne voit que son assemblée');
select pg_temp.ok(pg_temp.erreur(:D1, $q$select detacher('00000000-0000-0000-0000-0000000000f1')$q$) like '%permission denied%', 'fonction interne detacher non appelable');
select pg_temp.ok(pg_temp.erreur(:F, $q$select definir_responsable('00000000-0000-0000-0000-0000000000d2', true)$q$) like '%Réservé au dirigeant%', 'F ne peut pas nommer de responsable');
select pg_temp.ok(pg_temp.erreur(:X, $q$select definir_responsable('00000000-0000-0000-0000-0000000000d2', true)$q$) like '%pas membre%', 'un responsable d''une autre assemblée non plus');
select pg_temp.ok(pg_temp.erreur(:R, $q$select definir_responsable('00000000-0000-0000-0000-0000000000f1', true)$q$) is null and pg_temp.voit(:F, 'select * from entrees') = 8, 'R nomme F responsable : F voit toute l''assemblée');
select pg_temp.ok(pg_temp.erreur(:R, $q$select definir_responsable('00000000-0000-0000-0000-0000000000f1', false)$q$) is null and pg_temp.voit(:F, 'select * from entrees') = 4, 'R retire le rôle à F');
select pg_temp.ok(pg_temp.erreur(:D2, 'select changer_code_assemblee()') like '%Réservé%', 'un membre ne change pas le code');
select pg_temp.ok(pg_temp.erreur(:R, 'update t_code set code = changer_code_assemblee()') is null, 'R change le code');
select pg_temp.ok(pg_temp.erreur(:X, $q$select rejoindre_assemblee('ZZZZZZZZ')$q$) is not null, 'ancien code inutilisable (contrôle)');

-- Retrait d'un membre
select pg_temp.ok(pg_temp.erreur(:R, $q$select retirer_membre('00000000-0000-0000-0000-0000000000d1')$q$) is null, 'R retire D1 de l''assemblée');
select pg_temp.ok((select assemblee_id is null and faiseur_id = :F and role = 'membre' from profils where id = :D1), 'D1 n''a plus d''assemblée mais garde son faiseur');
select pg_temp.ok(pg_temp.voit(:F, 'select * from entrees') = 4 and pg_temp.voit(:R, 'select * from entrees') = 6, 'le faiseur voit toujours D1, le dirigeant ne le voit plus');
select pg_temp.ok(pg_temp.voit(:D1, 'select * from entrees') = 2, 'D1 garde ses saisies');
select pg_temp.ok(pg_temp.erreur(:D1, $q$select rejoindre_assemblee((select code from t_code))$q$) is null and pg_temp.voit(:D1, 'select * from mon_assemblee()') = 1, 'D1 peut revenir avec le nouveau code');

-- Quitter, puis supprimer son compte
select pg_temp.ok(pg_temp.erreur(:D2, 'select quitter_assemblee()') is null, 'D2 quitte l''assemblée');
select pg_temp.ok((select assemblee_id is null from profils where id = :D2), 'D2 n''a plus d''assemblée');
select pg_temp.ok(pg_temp.erreur(:D2, 'select supprimer_mon_compte()') is null, 'D2 supprime son compte');
select pg_temp.ok((select count(*) from auth.users where id = :D2) = 0 and (select count(*) from entrees where user_id = :D2) = 0 and (select count(*) from profils where id = :D2) = 0, 'compte, profil et saisies de D2 effacés');
-- Le faiseur change d'assemblée : le lien avec son disciple demeure
select pg_temp.ok(pg_temp.erreur(:F, $q$select creer_assemblee('Nouvelle', '')$q$) is null, 'F crée une autre assemblée');
select pg_temp.ok((select faiseur_id = :F from profils where id = :D1), 'F change d''assemblée : D1 reste son disciple');
select pg_temp.ok(pg_temp.voit(:F, 'select * from entrees where user_id = ''00000000-0000-0000-0000-0000000000d1''') = 2, 'F voit toujours les saisies de D1');
select pg_temp.ok(pg_temp.erreur(:D1, $q$update profils set contact = '0888' where id = auth.uid()$q$) is null, 'D1 modifie son profil alors que son faiseur est ailleurs');

-- Faiseur d'une autre assemblée, choisi avec son code personnel
create temp table t_codef (code text);
grant all on t_codef to authenticated;
select pg_temp.ok(pg_temp.erreur(:X, 'insert into t_codef select mon_code_faiseur()') is null, 'X demande son code de faiseur');
select pg_temp.ok((select length(code) from t_codef) = 8, 'X obtient son code de faiseur (8 caractères)');
select pg_temp.ok(pg_temp.voit(:X, 'select mon_code_faiseur() where mon_code_faiseur() = (select code from t_codef)') = 1, 'le code reste le même d''une fois à l''autre');
select pg_temp.ok(pg_temp.erreur(:D1, 'select * from codes_faiseur') like '%permission denied%', 'la table des codes de faiseur n''est pas lisible');
select pg_temp.ok(pg_temp.erreur(:D1, $q$select choisir_faiseur('ZZZZZZZZ')$q$) like '%Code de faiseur inconnu%', 'code de faiseur inconnu refusé');
select pg_temp.ok(pg_temp.erreur(:X, $q$select choisir_faiseur((select code from t_codef))$q$) like '%propre faiseur%', 'on ne se choisit pas soi-même');
select pg_temp.ok(pg_temp.erreur(:D1, $q$update profils set faiseur_id = '00000000-0000-0000-0000-0000000000b1' where id = auth.uid()$q$) like '%même assemblée%', 'sans le code, un faiseur d''une autre assemblée reste refusé');
select pg_temp.ok(pg_temp.erreur(:D1, $q$select choisir_faiseur((select lower(code) from t_codef))$q$) is null, 'avec le code, D1 choisit X (autre assemblée)');
select pg_temp.ok((select faiseur_id = :X from profils where id = :D1), 'X est bien le faiseur de D1');
select pg_temp.ok(pg_temp.voit(:X, 'select * from entrees where user_id = ''00000000-0000-0000-0000-0000000000d1''') = 2 and pg_temp.voit(:X, 'select * from profils where id = ''00000000-0000-0000-0000-0000000000d1''') = 1, 'X voit les saisies et le profil de D1');
select pg_temp.ok(pg_temp.voit(:F, 'select * from entrees where user_id = ''00000000-0000-0000-0000-0000000000d1''') = 0, 'l''ancien faiseur F ne voit plus D1');
select pg_temp.ok(pg_temp.voit(:R, 'select * from entrees where user_id = ''00000000-0000-0000-0000-0000000000d1''') = 2, 'le dirigeant de l''assemblée de D1 le voit toujours');
select pg_temp.ok(pg_temp.voit(:X, $q$select * from liens_visibles() where personne = '00000000-0000-0000-0000-0000000000d1' and assemblee = 'Chez les Test'$q$) = 1, 'X connaît l''assemblée de son disciple');
select pg_temp.ok(pg_temp.voit(:R, $q$select * from liens_visibles() where personne = '00000000-0000-0000-0000-0000000000d1' and faiseur <> ''$q$) = 1, 'le dirigeant connaît le nom du faiseur venu d''ailleurs');
select pg_temp.ok(pg_temp.voit(:F, $q$select * from liens_visibles() where personne = '00000000-0000-0000-0000-0000000000d1'$q$) = 0, 'liens_visibles ne montre que les personnes autorisées');
select pg_temp.ok(pg_temp.erreur(:X, 'select changer_code_faiseur()') is null, 'X change son code');
select pg_temp.ok((select faiseur_id = :X from profils where id = :D1), 'D1 reste le disciple de X');
select pg_temp.ok(pg_temp.erreur(:D1, $q$select choisir_faiseur((select code from t_codef))$q$) like '%inconnu%', 'l''ancien code de X ne sert plus');

-- Réglages personnels synchronisés
select pg_temp.ok(pg_temp.erreur(:D1, $q$insert into entrees (cle, donnees) values ('reglages/rubriques', '{"ajoutees":{}}'), ('reglages/objectifs', '{"priereParJour":90}'), ('profil/photo', '{"img":""}')$q$) is null, 'rubriques, objectifs et photo enregistrables');
select pg_temp.ok(pg_temp.voit(:X, $q$select * from entrees where user_id = '00000000-0000-0000-0000-0000000000d1' and cle = 'reglages/objectifs'$q$) = 1, 'le faiseur lit les objectifs de son disciple');
-- Objectifs fixés par le faiseur de disciple ou le dirigeant
select pg_temp.ok(pg_temp.erreur(:X, $q$select fixer_objectifs('00000000-0000-0000-0000-0000000000d1', '{"priereParJour":45,"chapitresParJour":30,"rdqdParSemaine":9,"intrus":"x"}')$q$) is null, 'le faiseur fixe les objectifs de son disciple');
select pg_temp.ok((select (donnees->>'priereParJour')::int = 45 and (donnees->>'chapitresParJour')::int = 30 and (donnees->>'rdqdParSemaine')::int = 7
  and donnees->>'par' = '00000000-0000-0000-0000-0000000000b1' and donnees->>'parNom' = 'Xavier AUTRE' and not donnees ? 'intrus'
  from entrees where user_id = :D1 and cle = 'reglages/objectifs'), 'valeurs bornées, auteur noté, champs inconnus ignorés');
select pg_temp.ok(pg_temp.voit(:D1, $q$select * from entrees where cle = 'reglages/objectifs' and donnees->>'parNom' = 'Xavier AUTRE'$q$) = 1, 'le disciple lit les objectifs fixés par son faiseur');
select pg_temp.ok(pg_temp.erreur(:X, $q$select fixer_objectifs('00000000-0000-0000-0000-0000000000d1', '{"chapitresParJour":30,"ordreBible":"nt"}')$q$) is null, 'le faiseur choisit l''ordre de lecture');
select pg_temp.ok((select donnees->>'ordreBible' from entrees where user_id = :D1 and cle = 'reglages/objectifs') = 'nt', 'ordre enregistré : Nouveau Testament d''abord');
select pg_temp.ok(pg_temp.erreur(:R, $q$select fixer_objectifs('00000000-0000-0000-0000-0000000000d1', '{"chapitresParJour":4}')$q$) is null, 'le dirigeant de l''assemblée peut aussi les fixer');
select pg_temp.ok((select donnees->>'ordreBible' from entrees where user_id = :D1 and cle = 'reglages/objectifs') = 'nt', 'sans ordre précisé, celui du disciple est gardé');
select pg_temp.ok(pg_temp.erreur(:F, $q$select fixer_objectifs('00000000-0000-0000-0000-0000000000d1', '{"chapitresParJour":4}')$q$) like '%ni le faiseur%', 'un autre membre ne peut pas');
select pg_temp.ok(pg_temp.erreur(:X, $q$select fixer_objectifs('00000000-0000-0000-0000-0000000000d2', '{"chapitresParJour":4}')$q$) like '%ni le faiseur%', 'le faiseur ne touche pas aux autres personnes');
select pg_temp.ok(pg_temp.erreur(:D1, $q$select fixer_objectifs('00000000-0000-0000-0000-0000000000d1', '{"chapitresParJour":4}')$q$) like '%Ma semaine%', 'ses propres objectifs se changent dans Ma semaine');
select pg_temp.ok(pg_temp.erreur(:X, $q$select fixer_objectifs('00000000-0000-0000-0000-0000000000d1', '{"chapitresParJour":"beaucoup"}')$q$) like '%nombres%', 'texte refusé');
select pg_temp.ok(pg_temp.erreur(null, $q$select fixer_objectifs('00000000-0000-0000-0000-0000000000d1', '{}')$q$) like '%permission denied%', 'un visiteur sans compte ne peut pas');
select pg_temp.ok(pg_temp.erreur(:D1, $q$update entrees set donnees = '{"chapitresParJour":2}' where cle = 'reglages/objectifs'$q$) is null and pg_temp.voit(:D1, $q$select * from entrees where cle = 'reglages/objectifs' and donnees->>'chapitresParJour' = '2'$q$) = 1, 'le disciple peut ensuite les modifier lui-même');
-- Finances : strictement privées (ni le faiseur ni le dirigeant n'y ont accès)
select pg_temp.ok(pg_temp.erreur(:D1, $q$insert into finances (cle, donnees) values ('finance/reglages', '{"partDons":25}'), ('finance/mois/2026-11', '{"salaire":500000,"depenses":[]}')$q$) is null, 'D1 enregistre ses finances');
select pg_temp.ok(pg_temp.voit(:D1, 'select * from finances') = 2, 'D1 lit ses finances');
select pg_temp.ok(pg_temp.voit(:X, 'select * from finances') = 0, 'le faiseur ne voit pas les finances de son disciple');
select pg_temp.ok(pg_temp.voit(:R, 'select * from finances') = 0, 'le dirigeant ne voit pas les finances des membres');
select pg_temp.ok(pg_temp.erreur(:X, $q$insert into finances (user_id, cle, donnees) values ('00000000-0000-0000-0000-0000000000d1', 'finance/reglages', '{}')$q$) is not null, 'personne n''écrit les finances d''un autre');
select pg_temp.ok(pg_temp.erreur(:X, $q$update finances set donnees = '{}' where user_id = '00000000-0000-0000-0000-0000000000d1'$q$) is null and pg_temp.voit(:D1, $q$select * from finances where donnees ? 'partDons'$q$) = 1, 'ni ne les modifie');
select pg_temp.ok(pg_temp.erreur(:D1, $q$insert into finances (cle, donnees) values ('jours/2026-11-01', '{}')$q$) like '%check%', 'seules les clés finance/ sont acceptées');
select pg_temp.ok(pg_temp.erreur(null, 'select * from finances') like '%permission denied%', 'un visiteur sans compte ne lit rien');
select pg_temp.ok(pg_temp.erreur(:D1, $q$insert into espaces (cle, donnees) values ('espace/priere', '{"sujets":[]}'), ('espace/jeune', '{}')$q$) is null, 'D1 enregistre ses espaces');
select pg_temp.ok(pg_temp.voit(:D1, 'select * from espaces') = 2, 'D1 lit ses espaces');
select pg_temp.ok(pg_temp.voit(:X, 'select * from espaces') = 0, 'le faiseur ne voit pas les espaces de son disciple');
select pg_temp.ok(pg_temp.voit(:R, 'select * from espaces') = 0, 'le dirigeant ne voit pas les espaces des membres');
select pg_temp.ok(pg_temp.erreur(:X, $q$insert into espaces (user_id, cle, donnees) values ('00000000-0000-0000-0000-0000000000d1', 'espace/priere', '{}')$q$) is not null, 'personne n''écrit les espaces d''un autre');
select pg_temp.ok(pg_temp.erreur(:D1, $q$insert into espaces (cle, donnees) values ('finance/reglages', '{}')$q$) like '%check%', 'seules les clés espace/ sont acceptées');
-- Un nouveau membre M de l'assemblée A pour les messages et les annonces
insert into auth.users (id, email, raw_user_meta_data) values ('00000000-0000-0000-0000-0000000000e1','m@test','{"nom":"MEMBRE","prenoms":"Marie","contact":"0606","zone":"Abidjan"}');
update profils set assemblee_id = (select assemblee_id from profils where id = :R) where id = '00000000-0000-0000-0000-0000000000e1';
\set M '\'00000000-0000-0000-0000-0000000000e1\'::uuid'
-- Messages : faiseur et disciple, dirigeant et membre ; personne d'autre
select pg_temp.ok(pg_temp.voit(:X, 'select * from notifications where genre = ''disciple''') >= 1, 'le faiseur est prévenu quand un disciple le choisit');
select pg_temp.ok(pg_temp.voit(:D1, 'select * from notifications where genre = ''objectifs''') >= 1, 'le disciple est prévenu quand ses objectifs sont fixés');
select pg_temp.ok(pg_temp.erreur(:D1, $q$select envoyer_message('00000000-0000-0000-0000-0000000000b1', 'Bonjour, merci pour les objectifs')$q$) is null, 'le disciple écrit à son faiseur');
select pg_temp.ok(pg_temp.erreur(:X, $q$select envoyer_message('00000000-0000-0000-0000-0000000000d1', 'Courage !')$q$) is null, 'le faiseur répond');
select pg_temp.ok(pg_temp.erreur(:M, $q$select envoyer_message('00000000-0000-0000-0000-0000000000a1', 'Bonjour dirigeant')$q$) is null, 'un membre écrit au dirigeant de son assemblée');
select pg_temp.ok(pg_temp.erreur(:R, $q$select envoyer_message('00000000-0000-0000-0000-0000000000e1', 'Bien reçu')$q$) is null, 'le dirigeant écrit à un membre');
select pg_temp.ok(pg_temp.erreur(:F, $q$select envoyer_message('00000000-0000-0000-0000-0000000000e1', 'Salut')$q$) like '%seulement%', 'deux simples membres ne peuvent pas s''écrire');
select pg_temp.ok(pg_temp.erreur(:X, $q$select envoyer_message('00000000-0000-0000-0000-0000000000e1', 'Salut')$q$) like '%seulement%', 'le faiseur n''écrit pas aux autres personnes');
select pg_temp.ok(pg_temp.erreur(:D1, $q$select envoyer_message('00000000-0000-0000-0000-0000000000b1', '   ')$q$) like '%Écrivez%', 'message vide refusé');
select pg_temp.ok(pg_temp.erreur(:D1, $q$insert into messages (de, a, texte) values (auth.uid(), '00000000-0000-0000-0000-0000000000e1', 'direct')$q$) like '%permission denied%', 'pas d''écriture directe dans la table');
select pg_temp.ok(pg_temp.voit(:D1, 'select * from messages') = 2 and pg_temp.voit(:F, 'select * from messages') = 0 and pg_temp.voit(:R, 'select * from messages') = 2, 'chacun ne lit que ses propres messages');
select pg_temp.ok(pg_temp.voit(:D1, $q$select * from conversation('00000000-0000-0000-0000-0000000000b1')$q$) = 2, 'la conversation montre les deux messages');
select pg_temp.ok(pg_temp.voit(:F, $q$select * from conversation('00000000-0000-0000-0000-0000000000d1')$q$) = 0, 'la conversation des autres reste vide');
select pg_temp.ok(pg_temp.voit(:D1, $q$select * from mes_conversations() where relation = 'faiseur' and non_lus = 1 and dernier = 'Courage !'$q$) = 1, 'liste des conversations : faiseur, dernier message, non lu');
select pg_temp.ok(pg_temp.voit(:R, $q$select * from mes_conversations() where relation = 'membre'$q$) = 2, 'le dirigeant voit les membres de son assemblée');
select pg_temp.ok(pg_temp.voit(:D1, $q$select * from notifications where genre = 'message' and not lu$q$) = 1, 'notification du message reçu');
select pg_temp.ok(pg_temp.erreur(:X, $q$select envoyer_message('00000000-0000-0000-0000-0000000000d1', 'Je prie pour toi')$q$) is null
  and pg_temp.voit(:D1, $q$select * from notifications where genre = 'message' and not lu$q$) = 1, 'deux messages de suite : une seule notification');
select pg_temp.ok(pg_temp.erreur(:D1, $q$select messages_lus('00000000-0000-0000-0000-0000000000b1')$q$) is null
  and pg_temp.voit(:D1, $q$select * from mes_conversations() where non_lus = 0 and relation = 'faiseur'$q$) = 1
  and pg_temp.voit(:D1, $q$select * from notifications where genre = 'message' and not lu$q$) = 0, 'messages et notification marqués lus');
select pg_temp.ok(pg_temp.erreur(:F, $q$update notifications set lu = true$q$) like '%permission denied%', 'notifications : pas de modification directe');
-- Annonces de l'assemblée
select pg_temp.ok(pg_temp.erreur(:M, $q$select publier_annonce('Veillée vendredi', null)$q$) like '%dirigeant%', 'un membre ne publie pas d''annonce');
select pg_temp.ok(pg_temp.erreur(:R, $q$select publier_annonce('Veillée de prière vendredi à 21 h', '2026-12-11')$q$) is null, 'le dirigeant publie une annonce');
select pg_temp.ok(pg_temp.voit(:M, 'select * from annonces') = 1 and pg_temp.voit(:D1, 'select * from annonces') = 1, 'les membres de l''assemblée la voient');
select pg_temp.ok(pg_temp.voit(:X, 'select * from annonces') = 0, 'une autre assemblée ne la voit pas');
select pg_temp.ok(pg_temp.voit(:M, $q$select * from notifications where genre = 'annonce'$q$) = 1 and pg_temp.voit(:R, $q$select * from notifications where genre = 'annonce'$q$) = 0, 'les membres sont prévenus, pas l''auteur');
select pg_temp.ok(pg_temp.erreur(:M, $q$select supprimer_annonce((select max(id) from annonces))$q$) like '%dirigeant%', 'un membre ne retire pas l''annonce');
select pg_temp.ok(pg_temp.erreur(:M, 'select notifications_lues()') is null and pg_temp.voit(:M, 'select * from notifications where not lu') = 0, 'tout marquer comme lu');
select pg_temp.ok(pg_temp.erreur(:R, $q$select supprimer_annonce((select max(id) from annonces))$q$) is null and pg_temp.voit(:M, 'select * from annonces') = 0, 'le dirigeant retire l''annonce');
select pg_temp.ok(pg_temp.erreur(null, 'select * from mes_conversations()') like '%permission denied%', 'un visiteur sans compte n''a accès à rien');
rollback;
