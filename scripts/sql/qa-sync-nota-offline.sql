\set ON_ERROR_STOP on
begin;
\ir qa-concorrencia-bootstrap.sql
create table public.centros_custo(id uuid primary key,fazenda_id uuid not null,nome text not null,ativo boolean not null default true,unique(fazenda_id,id));
alter table public.transacoes add column origem text,add column categoria text,add column descricao text,add column centro_custo_id uuid,add column data_competencia date,add column data_vencimento date,add column data_pagamento date,add column fornecedor_cliente text,add column destino_custo_venda text,add column nota_identidade text,add column observacoes text;
alter table public.transacoes add constraint nota_identidade_formato check(nota_identidade is null or origem='foto');
create unique index qa_note_identity on public.transacoes(fazenda_id,nota_identidade) where nota_identidade is not null;
\ir prototipo-central-fiscal-nao-aplicar.sql
\ir prototipo-sync-nota-offline-nao-aplicar.sql
\ir prototipo-recebimento-fiscal-estoque-nao-aplicar.sql
\ir prototipo-conversoes-embalagem-nao-aplicar.sql
-- Load the exact protected receipt definitions extracted by CI; no write grants to the authenticated role.
\i :receipt_functions
\ir prototipo-duplicidade-compra-nao-aplicar.sql
insert into public.fazendas(id,nome,proprietario_id) values('10000000-0000-4000-8000-000000000001','QA','20000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','QA B','20000000-0000-4000-8000-000000000002');
insert into public.centros_custo values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Corte',true);
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$declare f uuid:='10000000-0000-4000-8000-000000000001';o uuid:='40000000-0000-4000-8000-000000000001';p jsonb;r jsonb; d date:=(now() at time zone 'America/Belem')::date;begin
 p:=jsonb_build_object('modo_fiscal','sem_chave','chave',null,'fornecedor','QA fornecedor','numero_documento','123','data_emissao',d,'status','pendente','vencimento',d+7,'pagamento',null,'total_centavos',25000,'itens',jsonb_build_array(jsonb_build_object('descricao','Milho','categoria','Racao','centro_custo_id','30000000-0000-4000-8000-000000000001','destino','venda','valor_centavos',17000,'quantidade',100,'unidade','kg'),jsonb_build_object('descricao','Soja','categoria','Racao','centro_custo_id','30000000-0000-4000-8000-000000000001','destino','venda','valor_centavos',8000,'quantidade',2,'unidade','sc')));
 r:=public.sincronizar_nota_offline(f,o,p);if r->>'status' is distinct from 'confirmado' or r->>'reenvio' is distinct from 'false' then raise exception 'first %',r;end if;
 r:=public.sincronizar_nota_offline(f,o,p);if r->>'reenvio' is distinct from 'true' then raise exception 'retry %',r;end if;
 r:=public.sincronizar_nota_offline(f,o,jsonb_set(p,'{fornecedor}','"Outro"'));if r->>'motivo' is distinct from 'identificador_reutilizado' then raise exception 'changed retry';end if;
 r:=public.sincronizar_nota_offline(f,gen_random_uuid(),p);if r->>'motivo' is distinct from 'documento_semelhante' then raise exception 'duplicate';end if;
 begin perform public.sincronizar_nota_offline('10000000-0000-4000-8000-000000000002',o,p);raise exception 'cross farm';exception when insufficient_privilege then null;end;
 begin execute 'select count(*) from offline_internal.notas_recibos';raise exception 'private receipt exposed';exception when insufficient_privilege then null;end;
end $$;
reset role;
insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Milho QA','kg',100,2),
 ('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Soja QA','kg',0,0),
 ('50000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','Estoque externo','kg',0,0);
insert into public.conversoes_embalagem_fiscal(id,fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator,criado_por) values('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000002','soja','sc','kg',10,'20000000-0000-4000-8000-000000000001');
set local role authenticated;
do $$
declare f uuid:='10000000-0000-4000-8000-000000000001';m uuid:='50000000-0000-4000-8000-000000000001';s uuid:='50000000-0000-4000-8000-000000000002';ext uuid:='50000000-0000-4000-8000-000000000003';conv uuid:='60000000-0000-4000-8000-000000000001';t1 uuid;t2 uuid;r jsonb;d date:=(now() at time zone 'America/Belem')::date;
begin
 select transacao_id into t1 from public.itens_nota_fiscal where fazenda_id=f and descricao='Milho';
 select transacao_id into t2 from public.itens_nota_fiscal where fazenda_id=f and descricao='Soja';
 if t1 is null or t2 is null then raise exception 'Missing synchronized items';end if;
 begin perform public.receber_compra_estoque(f,t1,m,50,d);raise exception 'partial receipt accepted';exception when invalid_parameter_value then null;end;
 begin perform public.receber_compra_estoque(f,t1,ext,100,d);raise exception 'external stock accepted';exception when insufficient_privilege then null;end;
 begin perform public.receber_compra_estoque(f,t2,s,20,d);raise exception 'package without rule accepted';exception when invalid_parameter_value then null;end;
 r:=public.receber_compra_estoque(f,t1,m,100,d);
 if (r->>'saldo')::numeric is distinct from 200 or (r->>'custo_medio')::numeric is distinct from 1.85 then raise exception 'corn balance %',r;end if;
 r:=public.receber_compra_estoque_embalagem(f,t2,s,20,d,conv);
 if (r->>'saldo')::numeric is distinct from 20 or (r->>'custo_medio')::numeric is distinct from 4 then raise exception 'soy balance %',r;end if;
 begin perform public.receber_compra_estoque(f,t1,m,100,d);raise exception 'duplicate receipt accepted';exception when unique_violation then null;end;
 begin perform public.receber_compra_estoque_embalagem(f,t2,s,20,d,conv);raise exception 'duplicate package receipt accepted';exception when unique_violation then null;end;
end $$;
reset role;
do $$begin
 if (select count(*) from public.movimentacoes_estoque)<>2 or (select sum(valor_total) from public.movimentacoes_estoque)<>250 or (select count(*) from public.movimentacoes_estoque where conversao_embalagem_id is not null)<>1 then raise exception 'stock receipt mismatch';end if;
 if exists(select 1 from public.movimentacoes_estoque m left join public.itens_nota_fiscal i on i.transacao_id=m.transacao_id and i.fazenda_id=m.fazenda_id where i.id is null) then raise exception 'missing fiscal link';end if;
 if (select count(*) from public.notas_fiscais where origem='offline')<>1 then raise exception 'offline provenance missing';end if;
end $$;
do $$begin if (select count(*) from public.notas_fiscais)<>1 or (select count(*) from public.itens_nota_fiscal)<>2 or (select sum(valor) from public.transacoes)<>250 or (select count(*) from offline_internal.notas_recibos)<>1 then raise exception 'ledger mismatch';end if;end $$;
-- After the original receipt assertions, test both directions and atomic rollback.
-- Synthetic grants are only for testing the direct manual writer as authenticated.
grant insert,update on public.transacoes to authenticated;
set local role authenticated;
do $$
declare f uuid:='10000000-0000-4000-8000-000000000001';c uuid:='30000000-0000-4000-8000-000000000001';d date:=(now() at time zone 'America/Belem')::date;items jsonb;manual_id uuid;before_count int;before_notes int;before_total numeric;r jsonb;
begin
 select count(*),sum(valor) into before_count,before_total from public.transacoes where fazenda_id=f;
 select count(*) into before_notes from public.notas_fiscais where fazenda_id=f;
 begin
  insert into public.transacoes(fazenda_id,tipo,status,valor,origem,data_competencia,fornecedor_cliente) values(f,'despesa','pago',250,'manual',d,' QA   fornecedor ');
  raise exception 'manual duplicate full total accepted';
 exception when unique_violation then null;end;
 begin
  insert into public.transacoes(fazenda_id,tipo,status,valor,origem,data_competencia,fornecedor_cliente) values(f,'despesa','pago',170,'manual',d,null);
  raise exception 'manual duplicate fiscal item accepted';
 exception when unique_violation then null;end;
 insert into public.transacoes(fazenda_id,tipo,status,valor,origem,data_competencia,fornecedor_cliente) values(f,'despesa','pago',250,'manual',d,'Outro fornecedor') returning id into manual_id;
 -- A different supplier can have the same total. Existing manual purchase then blocks central note.
 items:=jsonb_build_array(jsonb_build_object('descricao','Compra A','categoria','Racao','centro_custo_id',c,'valor_centavos',10000,'destino','venda','quantidade',1,'unidade','kg'),jsonb_build_object('descricao','Compra B','categoria','Racao','centro_custo_id',c,'valor_centavos',15000,'destino','venda','quantidade',1,'unidade','kg'));
 begin
  perform public.registrar_nota_fiscal(f,null,repeat('a',64),null,'Outro fornecedor','2',d,d+7,null,'pendente',25000,items,'foto');
  raise exception 'central duplicate full total accepted';
 exception when unique_violation then null;end;
 -- A single matching manual item also blocks an otherwise different document total.
 insert into public.transacoes(fazenda_id,tipo,status,valor,origem,data_competencia,fornecedor_cliente) values(f,'despesa','pago',150,'manual',d,'Terceiro fornecedor');
 begin
  perform public.registrar_nota_fiscal(f,null,repeat('b',64),null,'Terceiro fornecedor','3',d,d+7,null,'pendente',25000,items,'xml');
  raise exception 'unexpected success';
 exception when invalid_parameter_value then null;end;
 begin
  perform public.registrar_nota_fiscal(f,null,repeat('b',64),null,'Terceiro fornecedor','3',d,d+7,null,'pendente',25000,items,'foto');
  raise exception 'central duplicate item accepted';
 exception when unique_violation then null;end;
 if (select count(*) from public.transacoes where fazenda_id=f)<>before_count+2 or (select sum(valor) from public.transacoes where fazenda_id=f)<>before_total+400 or (select count(*) from public.notas_fiscais where fazenda_id=f)<>before_notes then raise exception 'partial duplicate write';end if;
 update public.transacoes set status='cancelado' where id=manual_id;
 perform public.registrar_nota_fiscal(f,null,repeat('a',64),null,'Outro fornecedor','2',d,d+7,null,'pendente',25000,items,'foto');
end $$;
reset role;
rollback;
\echo OFFLINE_PURCHASE_DUPLICATE_QA PASS
\echo OFFLINE_NOTE_SQL_QA PASS
\echo OFFLINE_NOTE_STOCK_INTEGRATION_QA PASS
