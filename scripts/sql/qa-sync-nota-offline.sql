\set ON_ERROR_STOP on
begin;
\ir qa-concorrencia-bootstrap.sql
create table public.centros_custo(id uuid primary key,fazenda_id uuid not null,nome text not null,ativo boolean not null default true,unique(fazenda_id,id));
alter table public.transacoes add column origem text,add column categoria text,add column descricao text,add column centro_custo_id uuid,add column data_competencia date,add column data_vencimento date,add column data_pagamento date,add column fornecedor_cliente text,add column destino_custo_venda text,add column nota_identidade text,add column observacoes text;
alter table public.transacoes add constraint nota_identidade_formato check(nota_identidade is null or origem='foto');
create unique index qa_note_identity on public.transacoes(fazenda_id,nota_identidade) where nota_identidade is not null;
\ir prototipo-central-fiscal-nao-aplicar.sql
\ir prototipo-sync-nota-offline-nao-aplicar.sql
insert into public.fazendas(id,nome,proprietario_id) values('10000000-0000-4000-8000-000000000001','QA','20000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','QA B','20000000-0000-4000-8000-000000000002');
insert into public.centros_custo values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Corte',true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$declare f uuid:='10000000-0000-4000-8000-000000000001';o uuid:='40000000-0000-4000-8000-000000000001';p jsonb;r jsonb; d date:=(now() at time zone 'America/Belem')::date;begin
 p:=jsonb_build_object('modo_fiscal','sem_chave','chave',null,'fornecedor','QA fornecedor','numero_documento','123','data_emissao',d,'status','pendente','vencimento',d+7,'pagamento',null,'total_centavos',25000,'itens',jsonb_build_array(jsonb_build_object('descricao','Milho','categoria','Racao','centro_custo_id','30000000-0000-4000-8000-000000000001','destino','venda','valor_centavos',17000,'quantidade',100,'unidade','kg'),jsonb_build_object('descricao','Soja','categoria','Racao','centro_custo_id','30000000-0000-4000-8000-000000000001','destino','venda','valor_centavos',8000,'quantidade',20,'unidade','kg')));
 r:=public.sincronizar_nota_offline(f,o,p);if r->>'status' is distinct from 'confirmado' or r->>'reenvio' is distinct from 'false' then raise exception 'first %',r;end if;
 r:=public.sincronizar_nota_offline(f,o,p);if r->>'reenvio' is distinct from 'true' then raise exception 'retry %',r;end if;
 r:=public.sincronizar_nota_offline(f,o,jsonb_set(p,'{fornecedor}','"Outro"'));if r->>'motivo' is distinct from 'identificador_reutilizado' then raise exception 'changed retry';end if;
 r:=public.sincronizar_nota_offline(f,gen_random_uuid(),p);if r->>'motivo' is distinct from 'documento_semelhante' then raise exception 'duplicate';end if;
 begin perform public.sincronizar_nota_offline('10000000-0000-4000-8000-000000000002',o,p);raise exception 'cross farm';exception when insufficient_privilege then null;end;
 begin execute 'select count(*) from offline_internal.notas_recibos';raise exception 'private receipt exposed';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$begin if (select count(*) from public.notas_fiscais)<>1 or (select count(*) from public.itens_nota_fiscal)<>2 or (select sum(valor) from public.transacoes)<>250 or (select count(*) from offline_internal.notas_recibos)<>1 then raise exception 'ledger mismatch';end if;end $$;
rollback;
\echo OFFLINE_NOTE_SQL_QA PASS
