\set ON_ERROR_STOP on
-- Separate database, isolated synthetic fixtures. No connection to the farm.
begin;
create schema if not exists auth;
create schema if not exists private;
do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;end$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.fazendas(id uuid primary key,proprietario_id uuid not null);
create table public.animais(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),lote_id uuid,sistema text,status text,data_entrada date,peso_atual numeric,data_ultima_pesagem date);
create table public.pesagens(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),animal_id uuid references public.animais(id) on delete cascade,lote_id uuid,data_pesagem date not null,peso_kg numeric(10,2) not null,observacoes text);
\ir prototipo-sync-pesagem-offline-nao-aplicar.sql
insert into public.fazendas values('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
insert into public.animais values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','corte','ativo',current_date-100,390,null),('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',null,'corte','ativo',current_date-100,400,null);
-- Match the captured production schema: USAGE is not table access.
grant usage on schema auth,private to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare f uuid:='10000000-0000-4000-8000-000000000001';a uuid:='30000000-0000-4000-8000-000000000001';l uuid:='40000000-0000-4000-8000-000000000001';o uuid:='50000000-0000-4000-8000-000000000001';d date:=(now() at time zone 'America/Belem')::date-1;r jsonb;
begin
 r:=public.sincronizar_pesagem_offline(f,o,a,l,d,423.25,'QA');if r->>'status'<>'confirmado' or (r->>'reenvio')::boolean then raise exception 'first submission failed';end if;
 r:=public.sincronizar_pesagem_offline(f,o,a,l,d,423.25,'QA');if r->>'status'<>'confirmado' or not (r->>'reenvio')::boolean then raise exception 'retry failed';end if;
 r:=public.sincronizar_pesagem_offline(f,o,a,l,d,430,'QA');if r->>'motivo'<>'identificador_reutilizado' then raise exception 'changed payload accepted';end if;
 r:=public.sincronizar_pesagem_offline(f,'50000000-0000-4000-8000-000000000002',a,l,d,423.25,'QA');if r->>'motivo'<>'pesagem_na_data' then raise exception 'same-day conflict missed';end if;
 r:=public.sincronizar_pesagem_offline(f,'50000000-0000-4000-8000-000000000003',a,null,d-1,400,null);if r->>'motivo'<>'animal_ou_lote_alterado' then raise exception 'lot conflict missed';end if;
 r:=public.sincronizar_pesagem_offline(f,'50000000-0000-4000-8000-000000000004',a,l,d-2,395,null);if r->>'status'<>'confirmado' then raise exception 'retroactive failed';end if;
 begin perform public.sincronizar_pesagem_offline('10000000-0000-4000-8000-000000000002',o,'30000000-0000-4000-8000-000000000002',null,d,420,null);raise exception 'cross-farm write accepted';exception when insufficient_privilege then null;end;
 begin perform public.sincronizar_pesagem_offline(f,gen_random_uuid(),a,l,d,0,null);raise exception 'invalid weight accepted';exception when invalid_parameter_value then null;end;
 if has_function_privilege('anon','public.sincronizar_pesagem_offline(uuid,uuid,uuid,uuid,date,numeric,text)','EXECUTE') then raise exception 'anonymous execution';end if;
 -- Direct access must actually fail under the unprivileged role.
 begin execute 'select count(*) from private.pesagens_offline_recibos';raise exception 'ledger exposed';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if exists(select 1 from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) p(priv) where has_table_privilege('authenticated','private.pesagens_offline_recibos',p.priv) or has_table_privilege('anon','private.pesagens_offline_recibos',p.priv)) then raise exception 'ledger grant exposed';end if;
 if (select count(*) from public.pesagens)<>2 or (select count(*) from private.pesagens_offline_recibos)<>2 then raise exception 'wrong row count';end if;
 if (select peso_atual from public.animais where id='30000000-0000-4000-8000-000000000001')<>423.25 then raise exception 'retroactive weight overwritten';end if;
end$$;
delete from public.pesagens where id='50000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$declare r jsonb;begin
 r:=public.sincronizar_pesagem_offline('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',(now() at time zone 'America/Belem')::date-1,423.25,'QA');
 if r->>'motivo'<>'registro_alterado_ou_excluido' then raise exception 'deleted weighing recreated';end if;
end$$;
reset role;
rollback;
\echo OFFLINE_SYNC_SQL_QA PASS
