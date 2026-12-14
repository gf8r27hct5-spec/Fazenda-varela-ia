\set ON_ERROR_STOP on
begin;
create schema auth;
create schema private;
do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;end$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.fazendas(id uuid primary key,proprietario_id uuid not null);
create table public.producao_leite(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),animal_id uuid,data_producao date not null,turno text,litros numeric not null,preco_litro numeric);
\ir prototipo-sync-leite-offline-nao-aplicar.sql
insert into public.fazendas values('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
insert into public.producao_leite values(gen_random_uuid(),'10000000-0000-4000-8000-000000000001',gen_random_uuid(),(now() at time zone 'America/Belem')::date-2,'manha',15,null);
-- Match the captured production schema: USAGE is not table access.
grant usage on schema auth,private to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare f uuid:='10000000-0000-4000-8000-000000000001';o uuid:='50000000-0000-4000-8000-000000000001';d date:=(now() at time zone 'America/Belem')::date-1;r jsonb;
begin
 r:=public.sincronizar_leite_offline(f,o,d,85.5,2.5);if r->>'status' is distinct from 'confirmado' or r->>'reenvio' is distinct from 'false' then raise exception 'first submission';end if;
 r:=public.sincronizar_leite_offline(f,o,d,85.5,2.5);if r->>'status' is distinct from 'confirmado' or r->>'reenvio' is distinct from 'true' then raise exception 'retry';end if;
 r:=public.sincronizar_leite_offline(f,o,d,90,2.5);if r->>'motivo' is distinct from 'identificador_reutilizado' then raise exception 'changed payload';end if;
 r:=public.sincronizar_leite_offline(f,gen_random_uuid(),d,85.5,2.5);if r->>'motivo' is distinct from 'producao_na_data' then raise exception 'same day';end if;
 r:=public.sincronizar_leite_offline(f,gen_random_uuid(),d-1,85.5,null);if r->>'motivo' is distinct from 'producao_na_data' then raise exception 'existing cow record';end if;
 r:=public.sincronizar_leite_offline(f,gen_random_uuid(),d-2,80,null);if r->>'status' is distinct from 'confirmado' then raise exception 'nullable price';end if;
 begin perform public.sincronizar_leite_offline('10000000-0000-4000-8000-000000000002',o,d,80,2);raise exception 'cross farm accepted';exception when insufficient_privilege then null;end;
 begin perform public.sincronizar_leite_offline(f,gen_random_uuid(),d,0,2);raise exception 'zero liters';exception when invalid_parameter_value then null;end;
 begin perform public.sincronizar_leite_offline(f,gen_random_uuid(),d+2,80,2);raise exception 'future accepted';exception when invalid_parameter_value then null;end;
 begin perform public.sincronizar_leite_offline(f,gen_random_uuid(),d,80,2.555);raise exception 'invalid precision';exception when invalid_parameter_value then null;end;
 begin execute 'select count(*) from private.leite_offline_recibos';raise exception 'receipt exposed';exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.sincronizar_leite_offline(uuid,uuid,date,numeric,numeric)','EXECUTE') then raise exception 'anon execution';end if;
end $$;
reset role;
do $$begin if (select count(*) from public.producao_leite)<>3 or (select count(*) from private.leite_offline_recibos)<>2 then raise exception 'row count';end if;end $$;
update public.producao_leite set litros=90 where id='50000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$declare r jsonb;begin
 r:=public.sincronizar_leite_offline('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',(now() at time zone 'America/Belem')::date-1,85.5,2.5);
 if r->>'motivo' is distinct from 'registro_alterado_ou_excluido' then raise exception 'edit overwritten';end if;
end $$;
reset role;
delete from public.producao_leite where id='50000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$declare r jsonb;begin
 r:=public.sincronizar_leite_offline('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001',(now() at time zone 'America/Belem')::date-1,85.5,2.5);
 if r->>'motivo' is distinct from 'registro_alterado_ou_excluido' then raise exception 'deleted row recreated';end if;
end $$;
reset role;
rollback;
\echo OFFLINE_MILK_SQL_QA PASS
