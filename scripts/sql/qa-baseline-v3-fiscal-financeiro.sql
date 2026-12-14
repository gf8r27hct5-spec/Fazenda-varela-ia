-- First rehearsal on captured production application DDL, not simplified tables.
-- Never apply to a live database. All identities and business rows synthetic.
\set ON_ERROR_STOP on
begin;
do $$begin if current_database()<>'fazenda_baseline_v3_qa' or (select count(*) from public.fazendas)<>0 then raise exception 'Banco vazio de QA obrigatório';end if;end $$;
insert into auth.users(id) values('20000000-0000-4000-8000-000000000001'),('20000000-0000-4000-8000-000000000002');
insert into public.fazendas(id,nome,proprietario_id) values
 ('10000000-0000-4000-8000-000000000001','Fazenda QA A','20000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','Fazenda QA B','20000000-0000-4000-8000-000000000002');
insert into public.centros_custo(id,fazenda_id,nome) values
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Corte'),
 ('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Corte');
insert into public.estoque(id,fazenda_id,nome,quantidade_atual,custo_medio) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Milho QA',100,2);
insert into public.transacoes(id,fazenda_id,centro_custo_id,tipo,categoria,descricao,valor,data_competencia,data_pagamento,status,origem,nota_identidade) values
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','despesa','Outros','Compra legada QA',100,current_date-3,current_date-2,'pago','foto',repeat('a',64)),
 ('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001','despesa','Outros','Compromisso QA',400,current_date-3,null,'pendente','manual',null),
 ('50000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000002','despesa','Outros','Externo QA',90,current_date-3,null,'pendente','manual',null);
create temp table pre_migration as select id,to_jsonb(t) as row from public.transacoes t;
create temp table pre_audit as select id,to_jsonb(a) as row from public.auditoria_financeira a;
\ir prototipo-central-fiscal-nao-aplicar.sql
\ir prototipo-recebimento-fiscal-estoque-nao-aplicar.sql
\ir prototipo-conversoes-embalagem-nao-aplicar.sql
\ir prototipo-parcelas-nao-aplicar.sql
\ir prototipo-estorno-nao-aplicar.sql
\ir prototipo-parcelas-acoes-nao-aplicar.sql
\ir prototipo-conferencia-saldos-nao-aplicar.sql
do $$begin
 if (select count(*) from public.transacoes)<>3 or exists(select 1 from pre_migration p left join public.transacoes t on t.id=p.id where p.row is distinct from to_jsonb(t)) then raise exception 'Histórico financeiro alterado pela migração';end if;
 if (select count(*) from public.auditoria_financeira)<>(select count(*) from pre_audit) or exists(select 1 from pre_audit p left join public.auditoria_financeira a on a.id=p.id where p.row is distinct from to_jsonb(a)) then raise exception 'Auditoria anterior alterada';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $test$
declare f uuid:='10000000-0000-4000-8000-000000000001';other uuid:='10000000-0000-4000-8000-000000000002';
 t uuid:='50000000-0000-4000-8000-000000000002';p uuid:='60000000-0000-4000-8000-000000000001';p2 uuid:='60000000-0000-4000-8000-000000000002';
 rev uuid:='60000000-0000-4000-8000-000000000003';d date:=(now() at time zone 'America/Belem')::date;n uuid;item uuid;b jsonb;
begin
 if (select count(*) from public.transacoes)<>2 or exists(select 1 from public.transacoes where fazenda_id=other) then raise exception 'RLS financeira divergente';end if;
 if public.registrar_parcela_gerencial(f,t,p,15000,40000,d) is distinct from p then raise exception 'Parcela não confirmada';end if;
 if public.registrar_parcela_gerencial(f,t,p,15000,40000,d) is distinct from p then raise exception 'Reenvio divergente';end if;
 -- A volatile mutation and a read in one expression can observe different
 -- command snapshots. First validate acknowledgment, then persisted state.
 if public.registrar_parcela_gerencial(f,t,p2,25000,25000,d) is distinct from p2 then raise exception 'Identificador de quitação divergente';end if;
 if not exists(select 1 from public.transacoes where id=t and status='pago' and data_pagamento=d and valor=400) then raise exception 'Estado de quitação divergente: %',(select jsonb_build_object('status',status,'data',data_pagamento,'valor',valor) from public.transacoes where id=t);end if;
 if (select count(*) from public.pagamentos_transacao where transacao_id=t)<>2 or (select sum(valor) from public.pagamentos_transacao where transacao_id=t)<>400 then raise exception 'Parcelas de quitação divergentes';end if;
 if public.estornar_parcela_gerencial(f,p2,rev,d,'Estorno de QA') is distinct from rev then raise exception 'Identificador de estorno divergente';end if;
 if not exists(select 1 from public.transacoes where id=t and status='pendente' and data_pagamento is null and valor=400) then raise exception 'Estado após estorno divergente';end if;
 if (select sum(pag.valor) from public.pagamentos_transacao pag where pag.transacao_id=t and not exists(select 1 from public.estornos_pagamento e where e.pagamento_id=pag.id))<>150 then raise exception 'Saldo após estorno divergente';end if;
 n:=public.registrar_nota_fiscal(f,null,repeat('b',64),repeat('c',64),'Fornecedor QA','NF-QA',d,null,null,'pendente',20000,
 '[{"descricao":"Milho QA","categoria":"Outros","quantidade":100,"unidade":"kg","valor_centavos":20000,"centro_custo_id":"30000000-0000-4000-8000-000000000001","destino":"venda"}]','offline');
 select transacao_id into item from public.itens_nota_fiscal where nota_id=n;
 if item is null then raise exception 'Nota sem item';end if;
 perform public.receber_compra_estoque(f,item,'40000000-0000-4000-8000-000000000001',100,d);
 if (select quantidade_atual from public.estoque where id='40000000-0000-4000-8000-000000000001')<>200 then raise exception 'Recebimento divergente';end if;
 begin perform public.receber_compra_estoque(f,item,'40000000-0000-4000-8000-000000000001',100,d);raise exception 'Recebimento duplicado permitido';exception when unique_violation then null;end;
 b:=public.conferir_saldos_financeiros(f);
 if jsonb_array_length(b->'entries')<>3 or jsonb_array_length(b->'payments')<>2 or jsonb_array_length(b->'reversals')<>1 then raise exception 'Conciliação divergente';end if;
 begin perform public.conferir_saldos_financeiros(other);raise exception 'Acesso externo permitido';exception when insufficient_privilege then null;end;
end $test$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$begin
 if (select count(*) from public.transacoes)<>1 or exists(select 1 from public.notas_fiscais) or exists(select 1 from public.pagamentos_transacao) or exists(select 1 from public.estornos_pagamento) then raise exception 'Isolamento do segundo proprietário falhou';end if;
end $$;
reset role;
set local role anon;
do $$begin
 begin perform public.conferir_saldos_financeiros('10000000-0000-4000-8000-000000000001');raise exception 'Acesso anônimo permitido';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$begin
 if exists(select 1 from pre_migration p join public.transacoes t on t.id=p.id where p.id<>'50000000-0000-4000-8000-000000000002' and p.row is distinct from to_jsonb(t)) then raise exception 'Registro legado ou externo alterado';end if;
 if exists(select 1 from pre_audit p left join public.auditoria_financeira a on a.id=p.id where p.row is distinct from to_jsonb(a)) then raise exception 'Auditoria antiga alterada';end if;
end $$;
rollback;
\echo V3_BASELINE_FISCAL_FINANCE_QA PASS seven candidates on captured catalog, original records and audit preserved, fiscal receipt, payment/reversal and two-owner isolation


-- Second isolated rehearsal: health and reproduction on the same captured catalog.
begin;
do $$begin
 if current_database()<>'fazenda_baseline_v3_qa' or (select count(*) from public.fazendas)<>0 then raise exception 'Banco vazio de QA obrigatório';end if;
end $$;
insert into auth.users(id) values('20000000-0000-4000-8000-000000000001'),('20000000-0000-4000-8000-000000000002');
insert into public.fazendas(id,nome,proprietario_id) values
 ('10000000-0000-4000-8000-000000000001','Fazenda QA A','20000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','Fazenda QA B','20000000-0000-4000-8000-000000000002');
insert into public.animais(id,fazenda_id,identificacao,sistema,sexo,categoria) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','QA-CORTE','corte','femea','Vaca'),
 ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','QA-LEITE','leite','femea','Vaca'),
 ('40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000002','QA-EXTERNA','leite','femea','Vaca');
insert into public.manejos(fazenda_id,animal_id,tipo,data_manejo,carencia_dias,data_fim_carencia) values
 ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','medicacao',current_date-10,7,current_date-3);
insert into public.partos_leite(fazenda_id,mae_id,data_parto,tipo_parto,quantidade_crias) values
 ('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000002',current_date-30,'normal',2),
 ('10000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000003',current_date-30,'normal',1);
create temp table pre_health as select id,to_jsonb(m) as row from public.manejos m;
create temp table pre_birth as select id,to_jsonb(p) as row from public.partos_leite p;
\ir prototipo-carencia-saida-nao-aplicar.sql
\ir prototipo-parto-unico-nao-aplicar.sql
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $health$
declare f uuid:='10000000-0000-4000-8000-000000000001'; a uuid:='40000000-0000-4000-8000-000000000001'; m uuid:='40000000-0000-4000-8000-000000000002'; d date:=current_date;
begin
 if (select count(*) from public.partos_leite)<>1 then raise exception 'Isolamento de parto falhou';end if;
 begin
  insert into public.partos_leite(fazenda_id,mae_id,data_parto,quantidade_crias) values(f,m,d-30,1);
  raise exception 'Parto duplicado permitido';
 exception when unique_violation then
  if not exists(select 1 from public.partos_leite where mae_id=m and data_parto=d-30 and quantidade_crias=2) then raise exception 'Parto anterior não preservado';end if;
 end;
 begin
  insert into public.saidas_corte(fazenda_id,animal_id,data_saida,tipo) values(f,a,d-3,'venda');
  raise exception 'Venda durante carência permitida';
 exception when sqlstate '22023' then
  if sqlerrm not like 'Saída bloqueada:%' then raise;end if;
 end;
 insert into public.saidas_corte(fazenda_id,animal_id,data_saida,tipo) values(f,a,d-2,'venda');
 if (select count(*) from public.saidas_corte where animal_id=a)<>1 then raise exception 'Saída após carência não registrada';end if;
end $health$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$begin
 if (select count(*) from public.partos_leite)<>1 or exists(select 1 from public.saidas_corte) or exists(select 1 from public.manejos) then raise exception 'Isolamento sanitário falhou';end if;
end $$;
reset role;
do $$begin
 if exists(select 1 from pre_health p left join public.manejos m on m.id=p.id where p.row is distinct from to_jsonb(m)) or
    exists(select 1 from pre_birth p left join public.partos_leite b on b.id=p.id where p.row is distinct from to_jsonb(b)) then raise exception 'Histórico sanitário ou reprodutivo alterado';end if;
end $$;
rollback;
\echo V3_BASELINE_HEALTH_QA PASS birth uniqueness, withdrawal boundaries, two-owner isolation, legacy history preserved


-- Third rehearsal: coordinated fiscal, inventory, manufacture and feed migrations.
begin;
do $$begin
 if current_database()<>'fazenda_baseline_v3_qa' or (select count(*) from public.fazendas)<>0 then raise exception 'Banco vazio de QA obrigatório';end if;
end $$;
insert into auth.users(id) values('20000000-0000-4000-8000-000000000001'),('20000000-0000-4000-8000-000000000002');
insert into public.fazendas(id,nome,proprietario_id) values
 ('10000000-0000-4000-8000-000000000001','Fazenda QA A','20000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','Fazenda QA B','20000000-0000-4000-8000-000000000002');
insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values
 ('f1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Milho QA','kg',100,2),
 ('f1000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Ração QA','kg',0,0),
 ('f1000000-0000-4000-8000-000000000009','10000000-0000-4000-8000-000000000002','Estoque externo QA','kg',50,3);
insert into public.lotes(id,fazenda_id,nome) values('f1000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Lote QA');
insert into public.suplementos(id,fazenda_id,nome,estrategia,estacao,unidade_dose,dose,peso_saco,estoque_id) values
 ('f1000000-0000-4000-8000-000000000010','10000000-0000-4000-8000-000000000001','Concentrado QA','concentrado','ambas','pct',0.5,50,'f1000000-0000-4000-8000-000000000002');
insert into public.planos_suplementacao(id,fazenda_id,lote_id,suplemento_id,inicio,dias,cabecas,peso_referencia,produto_snapshot) values
 ('f1000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000003','f1000000-0000-4000-8000-000000000010',(now() at time zone 'America/Belem')::date,30,10,350,'{"estoque_id":"f1000000-0000-4000-8000-000000000002"}');
create temp table before_inventory as select id,to_jsonb(e) as row from public.estoque e;
create temp table before_plans as select id,to_jsonb(p) as row from public.planos_suplementacao p;
\ir prototipo-central-fiscal-nao-aplicar.sql
\ir prototipo-recebimento-fiscal-estoque-nao-aplicar.sql
\ir prototipo-conversoes-embalagem-nao-aplicar.sql
\ir prototipo-receitas-racao-nao-aplicar.sql
\ir prototipo-fabricacao-racao-nao-aplicar.sql
\ir prototipo-custeio-fabricacao-nao-aplicar.sql
\ir prototipo-distribuicao-racao-nao-aplicar.sql
\ir prototipo-protecao-estoque-nao-aplicar.sql
\ir prototipo-estorno-fabricacao-nao-aplicar.sql
\ir prototipo-estorno-consumo-nao-aplicar.sql
\ir prototipo-ajuste-inventario-estoque-nao-aplicar.sql
\ir prototipo-privilegios-manutencao-nao-aplicar.sql
\ir prototipo-parcelas-nao-aplicar.sql
\ir prototipo-estorno-nao-aplicar.sql
\ir prototipo-parcelas-acoes-nao-aplicar.sql
\ir prototipo-conferencia-saldos-nao-aplicar.sql
\ir prototipo-carencia-saida-nao-aplicar.sql
\ir prototipo-parto-unico-nao-aplicar.sql
\ir prototipo-sync-pesagem-offline-nao-aplicar.sql
\ir prototipo-sync-leite-offline-nao-aplicar.sql

do $$begin
 if exists(select 1 from before_inventory p left join public.estoque e on e.id=p.id where p.row is distinct from (to_jsonb(e)-'versao_integridade')) then raise exception 'Estoque legado alterado na migração';end if;
 if exists(select 1 from before_plans p left join public.planos_suplementacao x on x.id=p.id where p.row is distinct from to_jsonb(x)) then raise exception 'Plano legado alterado';end if;
end $$;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $stock$
declare f uuid:='10000000-0000-4000-8000-000000000001'; v uuid; d date:=(now() at time zone 'America/Belem')::date;
 a uuid:='f1000000-0000-4000-8000-000000000005';b uuid:='f1000000-0000-4000-8000-000000000006';c uuid:='f1000000-0000-4000-8000-000000000007';
 milho uuid:='f1000000-0000-4000-8000-000000000001';racao uuid:='f1000000-0000-4000-8000-000000000002';rev uuid:=gen_random_uuid();
begin
 v:=public.salvar_versao_receita_racao(f,null,'Receita QA',0,'Cadastro fictício','[{"estoque_id":"f1000000-0000-4000-8000-000000000001","quantidade_kg":100}]');
 perform public.fabricar_racao(f,a,v,racao,20,20,d,'');
 perform public.estornar_fabricacao_racao(f,gen_random_uuid(),a,'Correção de fabricação fictícia');
 if not exists(select 1 from public.estoque where id=milho and quantidade_atual=100 and custo_medio=2) or not exists(select 1 from public.estoque where id=racao and quantidade_atual=0) then raise exception 'Estorno fabricação divergente';end if;
 perform public.fabricar_racao(f,b,v,racao,30,30,d,'');
 perform public.salvar_custeio_fabricacao(f,gen_random_uuid(),b,null,null,null,'[{"categoria":"energia","origem":"estimativa","valor":10,"descricao":"Energia fictícia"}]');
 insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas,destino_custo_venda) values(c,f,'f1000000-0000-4000-8000-000000000004',d,5,10,'venda');
 if not exists(select 1 from public.estoque where id=racao and quantidade_atual=25) or not exists(select 1 from public.consumos_suplementacao_validos where id=c and custo_total=10) then raise exception 'Consumo ou custo divergente';end if;
 perform public.estornar_consumo_suplemento(f,rev,c,'Correção de consumo fictício');
 if public.estornar_consumo_suplemento(f,rev,c,'Correção de consumo fictício') is distinct from rev then raise exception 'Replay estorno divergente';end if;
 if exists(select 1 from public.consumos_suplementacao_validos where id=c) or not exists(select 1 from public.estoque where id=racao and quantidade_atual=30) then raise exception 'Saldo ou histórico de estorno divergente';end if;
 perform public.ajustar_inventario_estoque(f,'f1000000-0000-4000-8000-000000000008',milho,70,2,69,'Contagem física fictícia');
 if public.ajustar_inventario_estoque(f,'f1000000-0000-4000-8000-000000000008',milho,70,2,69,'Contagem física fictícia') is distinct from 'f1000000-0000-4000-8000-000000000008'::uuid then raise exception 'Replay inventário divergente';end if;
 if not exists(select 1 from public.estoque where id=milho and quantidade_atual=69 and custo_medio=2) then raise exception 'Saldo de inventário divergente';end if;
 begin update public.estoque set quantidade_atual=999 where id=milho;raise exception 'Alteração direta permitida';exception when insufficient_privilege then null;end;
 if exists(select 1 from public.transacoes) then raise exception 'Movimentação gerou despesa duplicada';end if;
end $stock$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$begin
 if exists(select 1 from public.fabricacoes_racao) or exists(select 1 from public.consumos_suplementacao) or exists(select 1 from public.ajustes_inventario_estoque) or (select count(*) from public.estoque)<>1 then raise exception 'Isolamento estoque falhou';end if;
end $$;
reset role;
do $$begin
 if exists(select 1 from before_inventory p left join public.estoque e on e.id=p.id where p.id='f1000000-0000-4000-8000-000000000009' and p.row is distinct from (to_jsonb(e)-'versao_integridade')) then raise exception 'Estoque externo alterado';end if;
end $$;
-- Extend the same migrated catalog with remaining offline writers.
\ir prototipo-duplicidade-compra-nao-aplicar.sql
\ir prototipo-sync-despesa-offline-nao-aplicar.sql
\ir prototipo-sync-consumo-offline-nao-aplicar.sql
\ir prototipo-sync-silagem-offline-nao-aplicar.sql
\ir prototipo-sync-nota-offline-nao-aplicar.sql
insert into public.centros_custo(id,fazenda_id,nome) values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Corte');
insert into public.silos(id,fazenda_id,nome,tipo) values('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Silo QA','trincheira');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.movimentos_silagem(id,fazenda_id,silo_id,tipo,data_movimento,quantidade_kg) values('70000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','saldo_inicial',(now() at time zone 'America/Belem')::date-1,1000);
set local role authenticated;
do $offline_more$
declare f uuid:='10000000-0000-4000-8000-000000000001'; d date:=(now() at time zone 'America/Belem')::date; r jsonb; p jsonb; op uuid;
 l uuid:='f1000000-0000-4000-8000-000000000003';plan uuid:='f1000000-0000-4000-8000-000000000004'; feed uuid:='f1000000-0000-4000-8000-000000000002'; silo uuid:='70000000-0000-4000-8000-000000000001';
begin
 op:=gen_random_uuid();
 r:=public.sincronizar_consumo_offline(f,op,plan,l,feed,d,5000,10,'QA','venda');
 if r->>'status' is distinct from 'confirmado' then raise exception 'Consumo offline: %',r;end if;
 r:=public.sincronizar_consumo_offline(f,op,plan,l,feed,d,5000,10,'QA','venda');
 if r->>'reenvio' is distinct from 'true' then raise exception 'Replay consumo: %',r;end if;
 if not exists(select 1 from public.estoque where id=feed and quantidade_atual=25) or not exists(select 1 from public.consumos_suplementacao_validos where id=op and custo_total=10) then raise exception 'Baixa offline divergente';end if;
 op:=gen_random_uuid();
 r:=public.sincronizar_silagem_offline(f,op,silo,l,d,80000,10,'QA','venda');
 if r->>'status' is distinct from 'confirmado' then raise exception 'Silagem offline: %',r;end if;
 r:=public.sincronizar_silagem_offline(f,op,silo,l,d,80000,10,'QA','venda');
 if r->>'reenvio' is distinct from 'true' then raise exception 'Replay silagem: %',r;end if;
 if (select count(*) from public.movimentos_silagem where silo_id=silo)<>2 or not exists(select 1 from public.silagem_cabecas_dia where lote_id=l and data_trato=d and cabecas=10) then raise exception 'Silagem ou cabeças divergentes';end if;
 p:=jsonb_build_object('tipo','despesa','descricao','Energia QA','categoria','Outros','valor_centavos',12500,'data_competencia',d,'status','pendente','data_vencimento',d+7,'centro_custo_id','30000000-0000-4000-8000-000000000001','destino_custo_venda','fora_venda');
 op:=gen_random_uuid();
 r:=public.sincronizar_despesa_offline(f,op,p);
 if r->>'status' is distinct from 'confirmado' then raise exception 'Despesa offline: %',r;end if;
 r:=public.sincronizar_despesa_offline(f,op,p);
 if r->>'reenvio' is distinct from 'true' then raise exception 'Replay despesa: %',r;end if;
 r:=public.sincronizar_despesa_offline(f,gen_random_uuid(),p);
 if r->>'motivo' is distinct from 'despesa_semelhante' then raise exception 'Duplicidade despesa: %',r;end if;
 if not exists(select 1 from public.transacoes where id=op and valor=125 and status='pendente') then raise exception 'Despesa divergente';end if;
 p:=jsonb_build_object('modo_fiscal','sem_chave','chave',null,'fornecedor','Fornecedor QA','numero_documento','123','data_emissao',d,'status','pendente','vencimento',d+7,'pagamento',null,'total_centavos',25000,'itens',jsonb_build_array(jsonb_build_object('descricao','Milho','categoria','Outros','centro_custo_id','30000000-0000-4000-8000-000000000001','destino','venda','valor_centavos',25000,'quantidade',100,'unidade','kg')));
 op:=gen_random_uuid();
 r:=public.sincronizar_nota_offline(f,op,p);
 if r->>'status' is distinct from 'confirmado' then raise exception 'Nota offline: %',r;end if;
 r:=public.sincronizar_nota_offline(f,op,p);
 if r->>'reenvio' is distinct from 'true' then raise exception 'Replay nota: %',r;end if;
 r:=public.sincronizar_nota_offline(f,gen_random_uuid(),p);
 if r->>'motivo' is distinct from 'documento_semelhante' then raise exception 'Duplicidade nota: %',r;end if;
 if (select count(*) from public.notas_fiscais)<>1 or (select count(*) from public.transacoes)<>2 or (select sum(valor) from public.transacoes)<>375 then raise exception 'Total fiscal/financeiro offline divergente';end if;
 begin perform 1 from offline_internal.notas_recibos;raise exception 'Recibo nota exposto';exception when insufficient_privilege then null;end;
 begin perform 1 from offline_internal.despesas_recibos;raise exception 'Recibo despesa exposto';exception when insufficient_privilege then null;end;
 begin perform 1 from offline_internal.consumos_recibos;raise exception 'Recibo consumo exposto';exception when insufficient_privilege then null;end;
 begin perform 1 from offline_internal.silagem_recibos;raise exception 'Recibo silagem exposto';exception when insufficient_privilege then null;end;
end $offline_more$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$begin
 if exists(select 1 from public.transacoes) or exists(select 1 from public.notas_fiscais) or exists(select 1 from public.movimentos_silagem) or exists(select 1 from public.consumos_suplementacao) then raise exception 'Isolamento offline complementar falhou';end if;
end $$;
reset role;
\echo V3_BASELINE_OFFLINE_MORE_QA PASS expense, feed, silage and fiscal retries and isolation

-- One transaction, all candidates present; exercise cross-module writes and export.
\ir prototipo-backup-logico-v2-nao-aplicar.sql
insert into public.animais(id,fazenda_id,identificacao,sistema,sexo,categoria,data_entrada,peso_atual) values
 ('80000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','QA-UNIFICADO','corte','femea','Vaca',current_date-30,350),
 ('80000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','QA-LEITE-UNIFICADO','leite','femea','Vaca',current_date-30,450);
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $unified$
declare f uuid:='10000000-0000-4000-8000-000000000001'; a uuid:='80000000-0000-4000-8000-000000000001'; cow uuid:='80000000-0000-4000-8000-000000000002'; d date:=(now() at time zone 'America/Belem')::date;
 t uuid; n uuid; item uuid; pay uuid:=gen_random_uuid(); rev uuid:=gen_random_uuid(); weigh uuid:=gen_random_uuid(); milk uuid:=gen_random_uuid(); r jsonb; b jsonb; tbl text; actual jsonb;
begin
 select id into strict t from public.transacoes where descricao='Energia QA' and fazenda_id=f;
 if public.registrar_parcela_gerencial(f,t,pay,12500,12500,d) is distinct from pay then raise exception 'Quitação integrada não confirmada';end if;
 if not exists(select 1 from public.transacoes where id=t and status='pago' and valor=125) then raise exception 'Quitação integrada divergente';end if;
 if public.estornar_parcela_gerencial(f,pay,rev,d,'Estorno integrado QA') is distinct from rev then raise exception 'Estorno integrado não confirmado';end if;
 if not exists(select 1 from public.transacoes where id=t and status='pendente' and data_pagamento is null) then raise exception 'Estorno integrado divergente';end if;
 select id into strict n from public.notas_fiscais where fazenda_id=f;
 select transacao_id into strict item from public.itens_nota_fiscal where nota_id=n;
 perform public.receber_compra_estoque(f,item,'f1000000-0000-4000-8000-000000000001',100,d);
 if not exists(select 1 from public.estoque where id='f1000000-0000-4000-8000-000000000001' and quantidade_atual=169 and custo_medio=round(388::numeric/169,4)) then raise exception 'Recebimento integrado divergente';end if;
 r:=public.sincronizar_pesagem_offline(f,weigh,a,null,d,360,null);
 if r->>'status' is distinct from 'confirmado' then raise exception 'Pesagem integrada: %',r;end if;
 r:=public.sincronizar_leite_offline(f,milk,d,85,2.50);
 if r->>'status' is distinct from 'confirmado' then raise exception 'Leite integrado: %',r;end if;
 insert into public.manejos(fazenda_id,animal_id,tipo,data_manejo,carencia_dias,data_fim_carencia) values(f,a,'medicacao',d,7,d+7);
 begin insert into public.saidas_corte(fazenda_id,animal_id,data_saida,tipo) values(f,a,d,'venda');raise exception 'Carência integrada ignorada';exception when invalid_parameter_value then if sqlerrm not like 'Saída bloqueada:%' then raise;end if;end;
 insert into public.partos_leite(fazenda_id,mae_id,data_parto,quantidade_crias) values(f,cow,d,1);
 begin insert into public.partos_leite(fazenda_id,mae_id,data_parto,quantidade_crias) values(f,cow,d,1);raise exception 'Parto integrado duplicado';exception when unique_violation then null;end;
 b:=public.exportar_dados_fazenda_v2(f);
 if b->>'formato' is distinct from 'fazenda-varela-dados-v2' or (select count(*) from jsonb_object_keys(b->'dados'))<>49 then raise exception 'Manifesto integrado divergente';end if;
 for tbl in select jsonb_object_keys(b->'dados') loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),''[]''::jsonb) from public.%I t where fazenda_id=$1',tbl) into actual using f;
  if actual is distinct from b->'dados'->tbl or (b->'contagens'->>tbl)::integer is distinct from jsonb_array_length(actual) then raise exception 'Exportação divergente: %',tbl;end if;
 end loop;
 if (select count(*) from public.transacoes)<>2 or (select sum(valor) from public.transacoes)<>375 then raise exception 'Recebimento ou estorno duplicou despesas';end if;
end $unified$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$begin
 if exists(select 1 from public.pesagens) or exists(select 1 from public.producao_leite) or exists(select 1 from public.partos_leite) or exists(select 1 from public.pagamentos_transacao) then raise exception 'Isolamento integrado falhou';end if;
 begin perform public.exportar_dados_fazenda_v2('10000000-0000-4000-8000-000000000001');raise exception 'Exportação externa permitida';exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role anon;
do $$begin
 begin perform public.exportar_dados_fazenda_v2('10000000-0000-4000-8000-000000000001');raise exception 'Exportação anônima permitida';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Release security gate on all migrated objects, not just the six RPCs.
do $security$
declare bad text;
begin
 select string_agg(p.oid::regprocedure::text,', ') into bad from pg_proc p
 join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.prosecdef and
 (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'));
 if bad is not null then raise exception 'Public privileged functions executable by application roles: %',bad;end if;
 select string_agg(c.relname,', ') into bad from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind in ('r','p') and not c.relrowsecurity;
 if bad is not null then raise exception 'Public tables without RLS: %',bad;end if;
 select string_agg(c.relname,', ') into bad from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relkind in ('r','p') and (has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,MAINTAIN') or has_table_privilege('authenticated',c.oid,'MAINTAIN'));
 if bad is not null then raise exception 'Unexpected anonymous or administrative privileges: %',bad;end if;
 if has_function_privilege('anon','public.sincronizar_pesagem_offline(uuid,uuid,uuid,uuid,date,numeric,text)','EXECUTE')
 or has_function_privilege('anon','public.sincronizar_leite_offline(uuid,uuid,date,numeric,numeric)','EXECUTE') then raise exception 'Anonymous offline execution';end if;
end $security$;
\echo V3_BASELINE_SECURITY_QA PASS migrated public RLS and privileges, no callable public SECURITY DEFINER, offline wrappers protected
\echo V3_BASELINE_UNIFIED_QA PASS all candidate groups coexist, cross-module writes and 49-table export
\if :{?qa_keep_unified_database}
commit;
\echo V3_BASELINE_UNIFIED_COMMIT QA fixture retained for physical restore only
\quit
\endif
rollback;
\echo V3_BASELINE_STOCK_QA PASS coordinated manufacturing, costs, feed reversal, inventory adjustment and isolation


-- Fourth rehearsal: offline pesagem and milk against captured application DDL.
begin;
do $$begin
 if current_database()<>'fazenda_baseline_v3_qa' or (select count(*) from public.fazendas)<>0 then raise exception 'Banco vazio de QA obrigatório';end if;
end $$;
insert into auth.users(id) values('20000000-0000-4000-8000-000000000001'),('20000000-0000-4000-8000-000000000002');
insert into public.fazendas(id,nome,proprietario_id) values
 ('10000000-0000-4000-8000-000000000001','Fazenda QA A','20000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','Fazenda QA B','20000000-0000-4000-8000-000000000002');
insert into public.animais(id,fazenda_id,identificacao,sistema,sexo,categoria,data_entrada,peso_atual,data_ultima_pesagem) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','QA-OFFLINE','corte','femea','Vaca',current_date-60,350,current_date-2),
 ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','QA-EXTERNA','corte','femea','Vaca',current_date-60,400,current_date-2);
insert into public.pesagens(id,fazenda_id,animal_id,data_pesagem,peso_kg) values
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',current_date-2,350);
insert into public.producao_leite(id,fazenda_id,data_producao,turno,litros,preco_litro) values
 ('50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',current_date-3,'total_dia',80,2.50);
create temp table before_offline_weigh as select id,to_jsonb(p) as row from public.pesagens p;
create temp table before_offline_milk as select id,to_jsonb(p) as row from public.producao_leite p;
\ir prototipo-sync-pesagem-offline-nao-aplicar.sql
\ir prototipo-sync-leite-offline-nao-aplicar.sql
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $offline$
declare f uuid:='10000000-0000-4000-8000-000000000001';a uuid:='40000000-0000-4000-8000-000000000001';d date:=(now() at time zone 'America/Belem')::date-1;
 w uuid:='60000000-0000-4000-8000-000000000001';m uuid:='60000000-0000-4000-8000-000000000002';r jsonb;
begin
 r:=public.sincronizar_pesagem_offline(f,w,a,null,d,360,null);
 if r->>'status' is distinct from 'confirmado' or r->>'reenvio' is distinct from 'false' then raise exception 'Pesagem inicial divergente: %',r;end if;
 r:=public.sincronizar_pesagem_offline(f,w,a,null,d,360,null);
 if r->>'reenvio' is distinct from 'true' then raise exception 'Replay pesagem divergente: %',r;end if;
 r:=public.sincronizar_pesagem_offline(f,w,a,null,d,361,null);
 if r->>'status' is distinct from 'conflito' then raise exception 'Alteração de replay aceita';end if;
 if (select count(*) from public.pesagens where id=w)<>1 then raise exception 'Pesagem duplicada';end if;
 r:=public.sincronizar_leite_offline(f,m,d,85,2.50);
 if r->>'status' is distinct from 'confirmado' then raise exception 'Leite inicial divergente: %',r;end if;
 r:=public.sincronizar_leite_offline(f,m,d,85,2.50);
 if r->>'reenvio' is distinct from 'true' then raise exception 'Replay leite divergente: %',r;end if;
 r:=public.sincronizar_leite_offline(f,gen_random_uuid(),d,85,2.50);
 if r->>'status' is distinct from 'conflito' then raise exception 'Leite duplicado aceito';end if;
 if (select count(*) from public.producao_leite where data_producao=d)<>1 then raise exception 'Produção duplicada';end if;
 begin perform 1 from private.pesagens_offline_recibos;raise exception 'Recibo privado exposto';exception when insufficient_privilege then null;end;
 begin perform 1 from private.leite_offline_recibos;raise exception 'Recibo privado exposto';exception when insufficient_privilege then null;end;
end $offline$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000002',true);
do $$begin
 if exists(select 1 from public.pesagens) or exists(select 1 from public.producao_leite) then raise exception 'Isolamento offline falhou';end if;
 begin perform public.sincronizar_leite_offline('10000000-0000-4000-8000-000000000001',gen_random_uuid(),current_date-1,90,2.50);raise exception 'Sincronização externa permitida';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$begin
 if exists(select 1 from before_offline_weigh b left join public.pesagens p on p.id=b.id where b.row is distinct from to_jsonb(p)) or exists(select 1 from before_offline_milk b left join public.producao_leite p on p.id=b.id where b.row is distinct from to_jsonb(p)) then raise exception 'Histórico offline alterado';end if;
end $$;
rollback;
\echo V3_BASELINE_OFFLINE_QA PASS weighing and milk, retry, conflicts, private receipts, legacy records and isolation

-- Fifth rehearsal: current restrictive viewer policy and legacy cattle-exit rule.
begin;
do $$begin
 if current_database()<>'fazenda_baseline_v3_qa' or (select count(*) from public.fazendas)<>0 then raise exception 'Banco vazio de QA obrigatório';end if;
end $$;
insert into auth.users(id) values
 ('20000000-0000-4000-8000-000000000001'),('20000000-0000-4000-8000-000000000002'),
 ('20000000-0000-4000-8000-000000000003'),('20000000-0000-4000-8000-000000000004');
insert into public.fazendas(id,nome,proprietario_id) values
 ('10000000-0000-4000-8000-000000000001','Fazenda QA A','20000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','Fazenda QA B','20000000-0000-4000-8000-000000000002');
insert into public.fazenda_membros(fazenda_id,usuario_id,funcao) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','visualizador'),
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','funcionario');
insert into public.lotes(id,fazenda_id,nome) values
 ('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','QA Lote A');
insert into public.animais(id,fazenda_id,lote_id,identificacao,sistema,sexo,categoria,status) values
 ('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',null,'QA ATIVO','corte','femea','Vaca','ativo'),
 ('40000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',null,'QA VENDIDO','corte','femea','Vaca','vendido'),
 ('40000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001',null,'QA LEITE','leite','femea','Vaca','ativo'),
 ('40000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000002',null,'QA EXTERNO','corte','femea','Vaca','ativo'),
 ('40000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001',null,'QA FUNCIONARIO','corte','femea','Vaca','ativo');
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000003',true);
do $viewer$
declare f uuid:='10000000-0000-4000-8000-000000000001'; a uuid:='40000000-0000-4000-8000-000000000001';
begin
 if (select count(*) from public.animais)<>4 or not private.usuario_tem_acesso_fazenda(f) or private.usuario_pode_editar_fazenda(f) then raise exception 'Escopo do visualizador divergente';end if;
 begin insert into public.saidas_corte(fazenda_id,animal_id,data_saida,tipo) values(f,a,current_date,'venda');raise exception 'Visualizador registrou saída';exception when insufficient_privilege then null;end;
 update public.animais set peso_atual=999 where id=a;
 if found then raise exception 'Visualizador alterou animal';end if;
 delete from public.animais where id=a;
 if found then raise exception 'Visualizador excluiu animal';end if;
end $viewer$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $owner$
declare f uuid:='10000000-0000-4000-8000-000000000001'; a uuid:='40000000-0000-4000-8000-000000000001'; invalid uuid;
begin
 foreach invalid in array array['40000000-0000-4000-8000-000000000002'::uuid,'40000000-0000-4000-8000-000000000003'::uuid,'40000000-0000-4000-8000-000000000004'::uuid] loop
  begin insert into public.saidas_corte(fazenda_id,animal_id,data_saida,tipo) values(f,invalid,current_date,'venda');raise exception 'Saída inválida permitida';exception when insufficient_privilege then null;end;
 end loop;
 begin insert into public.saidas_corte(fazenda_id,animal_id,lote_id,data_saida,tipo) values(f,a,'30000000-0000-4000-8000-000000000001',current_date,'venda');raise exception 'Lote incompatível permitido';exception when insufficient_privilege then null;end;
 insert into public.saidas_corte(fazenda_id,animal_id,data_saida,tipo) values(f,a,current_date,'venda');
end $owner$;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000004',true);
do $worker$
begin
 if not private.usuario_pode_editar_fazenda('10000000-0000-4000-8000-000000000001') then raise exception 'Funcionário sem edição';end if;
 insert into public.saidas_corte(fazenda_id,animal_id,data_saida,tipo) values('10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000005',current_date,'venda');
end $worker$;
reset role;
do $$begin if (select count(*) from public.saidas_corte)<>2 then raise exception 'Quantidade de saídas permitidas divergente';end if;end $$;
rollback;
\echo V3_BASELINE_LEGACY_ROLE_QA PASS viewer read-only, owner and employee writes, inactive/dairy/foreign/wrong-lot exits denied
