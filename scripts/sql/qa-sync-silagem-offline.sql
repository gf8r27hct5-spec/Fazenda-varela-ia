\set ON_ERROR_STOP on
begin;
create schema auth;create schema private;
do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;end$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.fazendas(id uuid primary key,proprietario_id uuid not null);
create table public.lotes(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),ativo boolean not null);
create table public.colheitas_silagem(id uuid primary key,fazenda_id uuid not null,quantidade_kg numeric,data_colheita date);
create table public.transacoes(id uuid primary key);
\ir silos.sql
\ir silagem-cabecas-dia.sql
alter table public.movimentos_silagem add column destino_custo_venda text not null default 'revisar' check(destino_custo_venda in ('revisar','venda','fora_venda','outra_receita') and (tipo='fornecimento' or destino_custo_venda='revisar'));
\ir prototipo-sync-silagem-offline-nao-aplicar.sql
insert into public.fazendas values('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
insert into public.lotes values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',true);
insert into public.silos(id,fazenda_id,nome,tipo) values('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','QA A','trincheira'),('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','QA B','trincheira');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.movimentos_silagem(id,fazenda_id,silo_id,tipo,data_movimento,quantidade_kg)
 select gen_random_uuid(),fazenda_id,id,'saldo_inicial',(now() at time zone 'America/Belem')::date-2,10000 from public.silos;
grant usage on schema auth to authenticated;
set local role authenticated;
do $$
declare f uuid:='10000000-0000-4000-8000-000000000001';o uuid:='60000000-0000-4000-8000-000000000001';l uuid:='30000000-0000-4000-8000-000000000001';s uuid:='40000000-0000-4000-8000-000000000001';s2 uuid:='40000000-0000-4000-8000-000000000002';d date:=(now() at time zone 'America/Belem')::date;r jsonb;
begin
 r:=public.sincronizar_silagem_offline(f,o,s,l,d,800125,40,'QA','venda');if r->>'status' is distinct from 'confirmado' or r->>'reenvio' is distinct from 'false' then raise exception 'first %',r;end if;
 r:=public.sincronizar_silagem_offline(f,o,s,l,d,800125,40,'QA','venda');if r->>'reenvio' is distinct from 'true' then raise exception 'replay';end if;
 r:=public.sincronizar_silagem_offline(f,o,s,l,d,800000,40,'QA','venda');if r->>'motivo' is distinct from 'identificador_reutilizado' then raise exception 'changed payload';end if;
 r:=public.sincronizar_silagem_offline(f,gen_random_uuid(),s,l,d,1000,40,'QA','venda');if r->>'motivo' is distinct from 'fornecimento_na_data' then raise exception 'duplicate';end if;
 r:=public.sincronizar_silagem_offline(f,gen_random_uuid(),s2,l,d,1000,41,'QA','venda');if r->>'motivo' is distinct from 'cabecas_divergentes' then raise exception 'heads mismatch';end if;
 r:=public.sincronizar_silagem_offline(f,'60000000-0000-4000-8000-000000000002',s2,l,d,200000,40,'QA','fora_venda');if r->>'status' is distinct from 'confirmado' then raise exception 'same heads multiple silos';end if;
 r:=public.sincronizar_silagem_offline(f,gen_random_uuid(),s,l,d-1,1000,40,'QA','venda');if r->>'motivo' is distinct from 'movimento_posterior' then raise exception 'chronology';end if;
 r:=public.sincronizar_silagem_offline(f,gen_random_uuid(),gen_random_uuid(),l,d,1000,40,'QA','venda');if r->>'motivo' is distinct from 'silo_ou_lote_indisponivel' then raise exception 'missing silo';end if;
 begin perform public.sincronizar_silagem_offline('10000000-0000-4000-8000-000000000002',o,s,l,d,1000,40,'QA','venda');raise exception 'cross farm';exception when insufficient_privilege then null;end;
 begin perform public.sincronizar_silagem_offline(f,gen_random_uuid(),s,l,d,0,40,'QA','venda');raise exception 'invalid grams';exception when invalid_parameter_value then null;end;
 begin execute 'select count(*) from offline_internal.silagem_recibos';raise exception 'receipt exposed';exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.sincronizar_silagem_offline(uuid,uuid,uuid,uuid,date,bigint,integer,text,text)','EXECUTE') then raise exception 'anon execution';end if;
end $$;
reset role;
do $$begin
 if (select count(*) from public.movimentos_silagem where tipo='fornecimento')<>2 or (select count(*) from public.silagem_cabecas_dia)<>1 or (select count(*) from offline_internal.silagem_recibos)<>2 or (select count(*) from public.transacoes)<>0 then raise exception 'duplicated stock or finance';end if;
 if (select sum(case when tipo='saldo_inicial' then quantidade_kg else -quantidade_kg end) from public.movimentos_silagem)<>18999.875 then raise exception 'balance mismatch';end if;
 if not exists(select 1 from public.silagem_cabecas_dia where cabecas=40) or not exists(select 1 from public.movimentos_silagem where quantidade_kg=800.125 and destino_custo_venda='venda') then raise exception 'mapping';end if;
end $$;
update public.silagem_cabecas_dia set cabecas=41;
set local role authenticated;
do $$declare r jsonb;begin
 r:=public.sincronizar_silagem_offline('10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',(now() at time zone 'America/Belem')::date,800125,40,'QA','venda');
 if r->>'motivo' is distinct from 'registro_alterado_ou_excluido' then raise exception 'changed count confirmed';end if;
end $$;
reset role;
rollback;
\echo OFFLINE_SILAGE_SQL_QA PASS
