\set ON_ERROR_STOP on
begin;
create schema auth;
do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;end$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.fazendas(id uuid primary key,proprietario_id uuid not null);
create table public.centros_custo(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),ativo boolean not null);
create table public.transacoes(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),tipo text,valor numeric(14,2),descricao text,categoria text,data_competencia date,data_vencimento date,data_pagamento date,status text,fornecedor_cliente text,centro_custo_id uuid references public.centros_custo(id),origem text,destino_custo_venda text);
\ir prototipo-sync-despesa-offline-nao-aplicar.sql
insert into public.fazendas values('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
insert into public.centros_custo values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',true),('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',true),('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001',false);
grant usage on schema auth to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare f uuid:='10000000-0000-4000-8000-000000000001';o uuid:='50000000-0000-4000-8000-000000000001';p jsonb:='{"tipo":"despesa","descricao":"Ração QA","categoria":"Alimentação","valor_centavos":191025,"data_competencia":"2026-12-12","status":"pago","centro_custo_id":"30000000-0000-4000-8000-000000000001","destino_custo_venda":"venda"}';r jsonb;
begin
 r:=public.sincronizar_despesa_offline(f,o,p);if r->>'status' is distinct from 'confirmado' or r->>'reenvio' is distinct from 'false' then raise exception 'initial';end if;
 r:=public.sincronizar_despesa_offline(f,o,p);if r->>'reenvio' is distinct from 'true' then raise exception 'replay';end if;
 r:=public.sincronizar_despesa_offline(f,o,p||'{"valor_centavos":1}');if r->>'motivo' is distinct from 'identificador_reutilizado' then raise exception 'changed payload';end if;
 r:=public.sincronizar_despesa_offline(f,gen_random_uuid(),p);if r->>'motivo' is distinct from 'despesa_semelhante' then raise exception 'duplicate';end if;
 r:=public.sincronizar_despesa_offline(f,gen_random_uuid(),p||'{"centro_custo_id":"30000000-0000-4000-8000-000000000002"}');if r->>'motivo' is distinct from 'centro_custo_indisponivel' then raise exception 'foreign center';end if;
 r:=public.sincronizar_despesa_offline(f,gen_random_uuid(),p||'{"centro_custo_id":"30000000-0000-4000-8000-000000000003"}');if r->>'motivo' is distinct from 'centro_custo_indisponivel' then raise exception 'inactive center';end if;
 r:=public.sincronizar_despesa_offline(f,'50000000-0000-4000-8000-000000000002',p||'{"descricao":"Benfeitoria QA","categoria":"Obra","valor_centavos":350000,"status":"pendente","data_vencimento":"2027-01-12","destino_custo_venda":"investimento"}');if r->>'status' is distinct from 'confirmado' then raise exception 'pending expense';end if;
 begin perform public.sincronizar_despesa_offline(f,gen_random_uuid(),p||'{"status":"pendente"}');raise exception 'missing due date';exception when invalid_parameter_value then null;end;
 begin perform public.sincronizar_despesa_offline(f,gen_random_uuid(),p||'{"valor_centavos":1.5}');raise exception 'fractional cents';exception when invalid_parameter_value then null;end;
 begin perform public.sincronizar_despesa_offline('10000000-0000-4000-8000-000000000002',o,p);raise exception 'cross-farm';exception when insufficient_privilege then null;end;
 begin execute 'select count(*) from offline_internal.despesas_recibos';raise exception 'ledger exposed';exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.sincronizar_despesa_offline(uuid,uuid,jsonb)','EXECUTE') then raise exception 'anon execution';end if;
end $$;
reset role;
do $$begin
 if (select count(*) from public.transacoes)<>2 or (select count(*) from offline_internal.despesas_recibos)<>2 then raise exception 'row count';end if;
 if not exists(select 1 from public.transacoes where valor=1910.25 and status='pago' and destino_custo_venda='venda') or not exists(select 1 from public.transacoes where valor=3500 and status='pendente' and destino_custo_venda='investimento' and data_vencimento='2027-01-12') then raise exception 'finance mapping';end if;
end $$;
delete from public.transacoes where id='50000000-0000-4000-8000-000000000001';
set local role authenticated;
do $$declare r jsonb;begin
 r:=public.sincronizar_despesa_offline('10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','{"tipo":"despesa","descricao":"Ração QA","categoria":"Alimentação","valor_centavos":191025,"data_competencia":"2026-12-12","status":"pago","centro_custo_id":"30000000-0000-4000-8000-000000000001","destino_custo_venda":"venda"}');
 if r->>'motivo' is distinct from 'registro_alterado_ou_excluido' then raise exception 'deleted expense recreated';end if;
end $$;
reset role;
rollback;
\echo OFFLINE_EXPENSE_SQL_QA PASS
