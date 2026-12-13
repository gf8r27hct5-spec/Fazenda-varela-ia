\set ON_ERROR_STOP on
begin;
create schema auth;create schema private;
do $$begin if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;end$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table public.fazendas(id uuid primary key,proprietario_id uuid not null);
create table public.lotes(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),ativo boolean not null);
create table public.estoque(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),ativo boolean not null,unidade text,quantidade_atual numeric,custo_medio numeric);
create table public.planos_suplementacao(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),lote_id uuid not null references public.lotes(id),inicio date,dias integer,produto_snapshot jsonb);
create table public.movimentacoes_estoque(id uuid primary key,fazenda_id uuid not null,estoque_id uuid,lote_id uuid,tipo text,quantidade numeric,valor_total numeric,data_movimentacao date,motivo text,observacoes text);
create table public.transacoes(id uuid primary key);
\ir consumos-suplementacao.sql
alter table public.consumos_suplementacao add column destino_custo_venda text not null default 'revisar' check(destino_custo_venda in ('revisar','venda','fora_venda','outra_receita')),add column estornado_em timestamptz;
alter function private.registrar_consumo_suplemento() security definer;
\ir prototipo-sync-consumo-offline-nao-aplicar.sql
insert into public.fazendas values('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002');
insert into public.lotes values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',true);
insert into public.estoque values('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',true,'kg',1000,2);
insert into public.planos_suplementacao values('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001',(now() at time zone 'America/Belem')::date-10,30,'{"estoque_id":"40000000-0000-4000-8000-000000000001"}');
grant usage on schema auth to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $$
declare f uuid:='10000000-0000-4000-8000-000000000001';o uuid:='60000000-0000-4000-8000-000000000001';p uuid:='50000000-0000-4000-8000-000000000001';l uuid:='30000000-0000-4000-8000-000000000001';s uuid:='40000000-0000-4000-8000-000000000001';d date:=(now() at time zone 'America/Belem')::date;r jsonb;
begin
 r:=public.sincronizar_consumo_offline(f,o,p,l,s,d,120125,40,'QA','venda');if r->>'status' is distinct from 'confirmado' or r->>'reenvio' is distinct from 'false' then raise exception 'first submission %',r;end if;
 r:=public.sincronizar_consumo_offline(f,o,p,l,s,d,120125,40,'QA','venda');if r->>'reenvio' is distinct from 'true' then raise exception 'retry';end if;
 r:=public.sincronizar_consumo_offline(f,o,p,l,s,d,120000,40,'QA','venda');if r->>'motivo' is distinct from 'identificador_reutilizado' then raise exception 'changed payload';end if;
 r:=public.sincronizar_consumo_offline(f,gen_random_uuid(),p,l,s,d,120125,40,'QA','venda');if r->>'motivo' is distinct from 'consumo_na_data' then raise exception 'duplicate';end if;
 r:=public.sincronizar_consumo_offline(f,gen_random_uuid(),p,l,s,d-1,1000,40,'QA','venda');if r->>'motivo' is distinct from 'movimento_posterior' then raise exception 'retroactive cost';end if;
 r:=public.sincronizar_consumo_offline(f,gen_random_uuid(),p,l,gen_random_uuid(),d,1000,40,'QA','venda');if r->>'motivo' is distinct from 'plano_alterado' then raise exception 'plan mismatch';end if;
 begin perform public.sincronizar_consumo_offline('10000000-0000-4000-8000-000000000002',o,p,l,s,d,1000,40,'QA','venda');raise exception 'cross farm';exception when insufficient_privilege then null;end;
 begin perform public.sincronizar_consumo_offline(f,gen_random_uuid(),p,l,s,d,0,40,'QA','venda');raise exception 'invalid grams';exception when invalid_parameter_value then null;end;
 begin execute 'select count(*) from offline_internal.consumos_recibos';raise exception 'receipt exposed';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$begin
 if (select quantidade_atual from public.estoque)<>879.875 or (select count(*) from public.movimentacoes_estoque)<>1 or (select count(*) from public.consumos_suplementacao)<>1 or (select count(*) from public.transacoes)<>0 then raise exception 'stock or finance duplicated';end if;
 if not exists(select 1 from public.consumos_suplementacao where quantidade_kg=120.125 and custo_total=240.25 and destino_custo_venda='venda') then raise exception 'incorrect cost';end if;
end $$;
update public.consumos_suplementacao set estornado_em=now();
set local role authenticated;
do $$declare r jsonb;begin
 r:=public.sincronizar_consumo_offline('10000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',(now() at time zone 'America/Belem')::date,120125,40,'QA','venda');
 if r->>'motivo' is distinct from 'registro_alterado_ou_excluido' then raise exception 'reversed consumption confirmed';end if;
end $$;
reset role;
rollback;
\echo OFFLINE_FEED_SQL_QA PASS
