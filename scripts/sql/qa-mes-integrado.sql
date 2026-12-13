-- First integrated persistence layer: 30 simulated dates, one disposable database.
-- All business RPCs are original repository candidates; setup tables are synthetic.
\set ON_ERROR_STOP on
begin;
do $$begin if current_database()<>'fazenda_mes_integrado_qa' then raise exception 'Banco mensal descartável obrigatório';end if;end $$;
\ir qa-concorrencia-bootstrap.sql
create table public.centros_custo(id uuid primary key,fazenda_id uuid not null,nome text not null,ativo boolean not null default true,unique(fazenda_id,id));
alter table public.transacoes add column origem text,add column categoria text,add column descricao text,add column centro_custo_id uuid,add column data_competencia date,add column data_vencimento date,add column data_pagamento date,add column fornecedor_cliente text,add column destino_custo_venda text,add column nota_identidade text,add column observacoes text;
alter table public.transacoes add constraint nota_identidade_formato check(nota_identidade is null or origem='foto');
create unique index qa_note_identity on public.transacoes(fazenda_id,nota_identidade) where nota_identidade is not null;
create table public.lotes(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),ativo boolean not null);
create table public.animais(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),lote_id uuid references public.lotes(id),sistema text,status text,data_entrada date,peso_atual numeric,data_ultima_pesagem date);
create table public.pesagens(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),animal_id uuid references public.animais(id) on delete cascade,lote_id uuid,data_pesagem date not null,peso_kg numeric(10,2) not null,observacoes text);
create table public.producao_leite(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),animal_id uuid,data_producao date not null,turno text,litros numeric not null,preco_litro numeric);
create table public.planos_suplementacao(id uuid primary key,fazenda_id uuid not null references public.fazendas(id),lote_id uuid not null references public.lotes(id),inicio date,dias integer,produto_snapshot jsonb);
\ir gestao-piquetes.sql
\ir analises-solo.sql
\ir planos-adubacao.sql
\ir adubacao-historico.sql
\ir safras-silagem.sql
\ir funcionarios-gerencial.sql
\ir prototipo-central-fiscal-nao-aplicar.sql
\ir prototipo-sync-nota-offline-nao-aplicar.sql
\ir prototipo-recebimento-fiscal-estoque-nao-aplicar.sql
\ir prototipo-conversoes-embalagem-nao-aplicar.sql
\i :receipt_functions
\ir prototipo-duplicidade-compra-nao-aplicar.sql
\ir prototipo-sync-despesa-offline-nao-aplicar.sql
\ir prototipo-sync-pesagem-offline-nao-aplicar.sql
\ir prototipo-sync-leite-offline-nao-aplicar.sql
\ir consumos-suplementacao.sql
alter table public.consumos_suplementacao add column destino_custo_venda text not null default 'revisar' check(destino_custo_venda in ('revisar','venda','fora_venda','outra_receita')),add column estornado_em timestamptz;
alter function private.registrar_consumo_suplemento() security definer;
\ir prototipo-sync-consumo-offline-nao-aplicar.sql
\ir silos.sql
\ir silagem-cabecas-dia.sql
alter table public.movimentos_silagem add column destino_custo_venda text not null default 'revisar' check(destino_custo_venda in ('revisar','venda','fora_venda','outra_receita') and (tipo='fornecimento' or destino_custo_venda='revisar'));
\ir prototipo-sync-silagem-offline-nao-aplicar.sql
-- Only synthetic fixture grants required by invoker rotation. Not production grants.
grant select on public.animais,public.lotes,public.centros_custo to authenticated;
grant insert,update on public.transacoes to authenticated;
grant update on public.fazendas to authenticated;
insert into public.fazendas(id,nome,proprietario_id) values('10000000-0000-4000-8000-000000000001','Fazenda fictícia mensal','20000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','Fazenda externa QA','20000000-0000-4000-8000-000000000002');
insert into public.centros_custo values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Corte',true),('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Leite',true),('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Geral',true);
insert into public.lotes values('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',true);
insert into public.animais select gen_random_uuid(),'10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','corte','ativo',(now() at time zone 'America/Belem')::date-30,300,null from generate_series(1,40);
insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Concentrado QA','kg',0,0);
insert into public.planos_suplementacao values('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',(now() at time zone 'America/Belem')::date-29,30,'{"estoque_id":"50000000-0000-4000-8000-000000000001"}');
insert into public.silos(id,fazenda_id,nome,tipo) values('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Silo QA','trincheira');
insert into public.piquetes(fazenda_id,nome,area_ha,forrageira) select '10000000-0000-4000-8000-000000000001','Piquete '||lpad(i::text,2,'0'),4,case when i%2=0 then 'Braquiária' else 'Mombaça' end from generate_series(1,15) i;
insert into public.piquetes(id,fazenda_id,nome,area_ha,forrageira) values('80000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Safra QA',10,'Sorgo');
insert into public.silos(id,fazenda_id,nome,tipo) values('70000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Silo safra QA','trincheira');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.movimentos_silagem(id,fazenda_id,silo_id,tipo,data_movimento,quantidade_kg) values(gen_random_uuid(),'10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','saldo_inicial',(now() at time zone 'America/Belem')::date-30,30000);
set local role authenticated;
do $$
declare f uuid:='10000000-0000-4000-8000-000000000001';l uuid:='40000000-0000-4000-8000-000000000001';s uuid:='50000000-0000-4000-8000-000000000001';p uuid:='60000000-0000-4000-8000-000000000001';silo uuid:='70000000-0000-4000-8000-000000000001';c uuid:='30000000-0000-4000-8000-000000000001';g uuid:='30000000-0000-4000-8000-000000000003';start_day date:=(now() at time zone 'America/Belem')::date-29;d date;i int;r jsonb;payload jsonb;op uuid;tid uuid;a record;piq uuid;area uuid:='80000000-0000-4000-8000-000000000001';safra uuid:=gen_random_uuid();colheita uuid:=gen_random_uuid();novo_silo uuid:='70000000-0000-4000-8000-000000000002';adubo_tx uuid;colheita_tx uuid;func uuid:=gen_random_uuid();folha uuid;
begin
 payload:=jsonb_build_object('modo_fiscal','sem_chave','chave',null,'fornecedor','Fornecedor mensal QA','numero_documento','M-001','data_emissao',start_day,'status','pendente','vencimento',start_day+15,'pagamento',null,'total_centavos',400000,'itens',jsonb_build_array(jsonb_build_object('descricao','Concentrado','categoria','Alimentação','centro_custo_id',c,'destino','venda','valor_centavos',400000,'quantidade',2000,'unidade','kg')));
 op:=gen_random_uuid();r:=public.sincronizar_nota_offline(f,op,payload);
 if r->>'status' is distinct from 'confirmado' then raise exception 'compra inicial %',r;end if;
 select transacao_id into tid from public.itens_nota_fiscal where nota_id=(r->>'nota_id')::uuid;
 r:=public.receber_compra_estoque(f,tid,s,2000,start_day);if (r->>'saldo')::numeric<>2000 then raise exception 'estoque inicial %',r;end if;
 r:=public.sincronizar_nota_offline(f,op,payload);if r->>'reenvio' is distinct from 'true' then raise exception 'nota repetida %',r;end if;
 begin perform public.receber_compra_estoque(f,tid,s,2000,start_day);raise exception 'recebimento repetido aceito';exception when unique_violation then null;end;
 for a in select id from public.animais where fazenda_id=f loop
 r:=public.sincronizar_pesagem_offline(f,gen_random_uuid(),a.id,l,start_day-1,300,'Entrada QA');if r->>'status' is distinct from 'confirmado' then raise exception 'pesagem inicial %',r;end if;
 end loop;
 insert into public.analises_solo(id,fazenda_id,piquete_id,laboratorio,amostra,coleta,emissao,profundidade_inicio,profundidade_fim,cultura,resultados)
 values(gen_random_uuid(),f,area,'Laboratório QA','A-001',start_day-7,start_day,0,20,'Sorgo','[{"analyte":"k","unit":"cmolc/dm³","method":"Mehlich","status":"measured","value":0.03},{"analyte":"ph_h2o","unit":"pH","method":"Água","status":"measured","value":5.5},{"analyte":"areia","unit":"%","method":"Textura","status":"measured","value":69}]');
 begin
 insert into public.analises_solo(id,fazenda_id,piquete_id,laboratorio,amostra,coleta,profundidade_inicio,profundidade_fim,cultura,resultados)
 values(gen_random_uuid(),f,area,'Laboratório QA','Inválido',start_day,0,20,'Sorgo','[{"analyte":"k","unit":"%","method":"Mehlich","status":"measured","value":20}]');
 raise exception 'Unidade inválida aceita';
 exception when raise_exception then if sqlerrm<>'Analito, unidade ou método inválido' then raise;end if;end;
 insert into public.planos_adubacao(id,fazenda_id,piquete_id,produto,area_ha,dose_kg_ha,preco_kg,primeira_pct,primeira_data,segunda_data)
 values(gen_random_uuid(),f,area,'KCl QA',10,100,3,60,start_day+2,start_day+12);
 insert into public.safras_silagem(id,fazenda_id,piquete_id,nome,cultura,area_ha,data_plantio,produtividade_prevista)
 values(safra,f,area,'Safra sorgo QA','sorgo',10,start_day-90,10);
 insert into public.funcionarios(id,fazenda_id,nome,funcao,vinculo,inicio,centro_custo_id,remuneracao_mensal)
 values(func,f,'Funcionário fictício QA','Manejo','clt',start_day-30,g,2200);
 for i in 0..29 loop
 d:=start_day+i;
 op:=gen_random_uuid();r:=public.sincronizar_leite_offline(f,op,d,85,2.5);if r->>'status' is distinct from 'confirmado' then raise exception 'leite dia % %',i+1,r;end if;
 r:=public.sincronizar_leite_offline(f,op,d,85,2.5);if r->>'reenvio' is distinct from 'true' then raise exception 'reenvio leite %',r;end if;
 op:=gen_random_uuid();r:=public.sincronizar_consumo_offline(f,op,p,l,s,d,60000,40,'Trato QA','venda');if r->>'status' is distinct from 'confirmado' then raise exception 'ração dia % %',i+1,r;end if;
 r:=public.sincronizar_consumo_offline(f,op,p,l,s,d,60000,40,'Trato QA','venda');if r->>'reenvio' is distinct from 'true' then raise exception 'reenvio ração %',r;end if;
 op:=gen_random_uuid();r:=public.sincronizar_silagem_offline(f,op,silo,l,d,800000,40,'Trato QA','venda');if r->>'status' is distinct from 'confirmado' then raise exception 'silagem dia % %',i+1,r;end if;
 r:=public.sincronizar_silagem_offline(f,op,silo,l,d,800000,40,'Trato QA','venda');if r->>'reenvio' is distinct from 'true' then raise exception 'reenvio silagem %',r;end if;
 if i%2=0 then select id into piq from public.piquetes where fazenda_id=f and id<>area order by nome offset (i/2) limit 1;perform public.rotacionar_piquete(f,l,piq,d);end if;
 if i in (9,19,29) then
 for a in select id from public.animais where fazenda_id=f loop
 r:=public.sincronizar_pesagem_offline(f,gen_random_uuid(),a.id,l,d,301+i,'Pesagem QA');if r->>'status' is distinct from 'confirmado' then raise exception 'peso dia % %',i+1,r;end if;
 end loop;
 end if;
 if i=2 then
 payload:=jsonb_build_object('tipo','despesa','descricao','Adubo QA','categoria','Agricultura','valor_centavos',300000,'data_competencia',d,'data_pagamento',d,'status','pago','centro_custo_id',g,'destino_custo_venda','investimento');
 adubo_tx:=gen_random_uuid();r:=public.sincronizar_despesa_offline(f,adubo_tx,payload);if r->>'status' is distinct from 'confirmado' then raise exception 'despesa adubo %',r;end if;
 r:=public.sincronizar_despesa_offline(f,adubo_tx,payload);if r->>'reenvio' is distinct from 'true' then raise exception 'reenvio adubo %',r;end if;
 insert into public.aplicacoes_adubacao(id,fazenda_id,piquete_id,data_aplicacao,produto,metodo,area_ha,dose,unidade,k_pct,transacao_id,valor_atribuido)
 values(gen_random_uuid(),f,area,d,'KCl QA','granulado',10,60,'kg',60,adubo_tx,1800);
 end if;
 if i=12 then
 insert into public.aplicacoes_adubacao(id,fazenda_id,piquete_id,data_aplicacao,produto,metodo,area_ha,dose,unidade,k_pct,transacao_id,valor_atribuido)
 values(gen_random_uuid(),f,area,d,'KCl QA','granulado',10,40,'kg',60,adubo_tx,1200);
 begin
 insert into public.aplicacoes_adubacao(id,fazenda_id,piquete_id,data_aplicacao,produto,metodo,area_ha,dose,unidade,transacao_id,valor_atribuido)
 values(gen_random_uuid(),f,area,d,'KCl QA','granulado',10,1,'kg',adubo_tx,1);
 raise exception 'Despesa agrícola excedida';
 exception when raise_exception then if sqlerrm<>'Valor superior ao saldo disponível da despesa' then raise;end if;end;
 begin
 update public.transacoes set valor=2999 where id=adubo_tx;
 raise exception 'Redução de despesa vinculada aceita';
 exception when raise_exception then if sqlerrm<>'Despesa vinculada a adubação ou silagem' then raise;end if;end;
 end if;
 if i=20 then
 payload:=jsonb_build_object('tipo','despesa','descricao','Colheita e ensilagem QA','categoria','Agricultura','valor_centavos',2000000,'data_competencia',d,'data_pagamento',d,'status','pago','centro_custo_id',g,'destino_custo_venda','fora_venda');
 colheita_tx:=gen_random_uuid();r:=public.sincronizar_despesa_offline(f,colheita_tx,payload);if r->>'status' is distinct from 'confirmado' then raise exception 'despesa safra %',r;end if;
 insert into public.colheitas_silagem(id,fazenda_id,safra_id,data_colheita,quantidade_kg,ms_pct,perdas_previstas_pct,silo) values(colheita,f,safra,d,100000,30,10,'Silo safra QA');
 insert into public.custos_silagem(id,fazenda_id,safra_id,transacao_id,valor_atribuido,etapa) values(gen_random_uuid(),f,safra,colheita_tx,20000,'ensilagem');
 begin
 insert into public.custos_silagem(id,fazenda_id,safra_id,transacao_id,valor_atribuido,etapa) values(gen_random_uuid(),f,safra,adubo_tx,1,'adubacao');
 raise exception 'Dupla atribuição de adubo aceita';
 exception when raise_exception then if sqlerrm<>'Valor superior ao saldo disponível da despesa' then raise;end if;end;
 insert into public.movimentos_silagem(id,fazenda_id,silo_id,tipo,colheita_id,data_movimento,quantidade_kg) values(gen_random_uuid(),f,novo_silo,'colheita',colheita,d,100000);
 begin
 insert into public.movimentos_silagem(id,fazenda_id,silo_id,tipo,colheita_id,data_movimento,quantidade_kg) values(gen_random_uuid(),f,novo_silo,'colheita',colheita,d,1);
 raise exception 'Colheita alocada em duplicidade';
 exception when raise_exception then if sqlerrm<>'Quantidade excede colheita disponível' then raise;end if;end;
 insert into public.movimentos_silagem(id,fazenda_id,silo_id,tipo,data_movimento,quantidade_kg) values(gen_random_uuid(),f,novo_silo,'perda',d,10000);
 end if;
 if i=29 then
 folha:=public.gerar_compromisso_funcionario(f,func,date_trunc('month',d::timestamp)::date,'remuneracao',2200,d);
 if folha is null then raise exception 'Folha não criada';end if;
 begin
 perform public.gerar_compromisso_funcionario(f,func,date_trunc('month',d::timestamp)::date,'remuneracao',2200,d);
 raise exception 'Folha duplicada aceita';
 exception when raise_exception then if sqlerrm<>'Compromisso já registrado nesta competência' then raise;end if;end;
 end if;
 raise notice 'MONTH_QA day=% date=% milk=85 feed_kg=60 silage_kg=800 animals=40',i+1,d;
 end loop;
 r:=public.sincronizar_silagem_offline(f,gen_random_uuid(),silo,l,d,7000000,40,'Excesso QA','venda');if r->>'motivo' is distinct from 'fornecimento_na_data' then raise exception 'duplicidade diária %',r;end if;
 begin perform public.sincronizar_leite_offline('10000000-0000-4000-8000-000000000002',gen_random_uuid(),d,85,2.5);raise exception 'acesso externo';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$begin
 if (select count(*) from public.animais)<>40 or (select sum(peso_atual) from public.animais)<>13200 or (select count(*) from public.pesagens)<>160 then raise exception 'rebanho divergente';end if;
 if (select count(*) from public.producao_leite)<>30 or (select sum(litros) from public.producao_leite)<>2550 or (select sum(litros*preco_litro) from public.producao_leite)<>6375 then raise exception 'leite divergente';end if;
 if (select quantidade_atual from public.estoque)<>200 or (select count(*) from public.movimentacoes_estoque)<>31 or (select sum(custo_total) from public.consumos_suplementacao)<>3600 or (select sum(quantidade_kg) from public.consumos_suplementacao)<>1800 then raise exception 'ração divergente';end if;
 if (select sum(case when tipo='saldo_inicial' then quantidade_kg else -quantidade_kg end) from public.movimentos_silagem where silo_id='70000000-0000-4000-8000-000000000001')<>6000 or (select count(*) from public.silagem_cabecas_dia)<>30 then raise exception 'silagem divergente';end if;
 if (select count(*) from public.ocupacoes_piquetes)<>15 or (select count(*) from public.ocupacoes_piquetes where saida is null)<>1 or exists(select 1 from public.ocupacoes_piquetes where cabecas<>40) then raise exception 'pastejo divergente';end if;
 if (select count(*) from public.transacoes)<>4 or (select sum(valor) from public.transacoes)<>29200 or (select count(*) from public.notas_fiscais)<>1 then raise exception 'financeiro duplicado';end if;
 if (select count(*) from public.analises_solo)<>1 or (select count(*) from public.planos_adubacao)<>1 or (select count(*) from public.aplicacoes_adubacao)<>2 or (select sum(area_ha*dose) from public.aplicacoes_adubacao)<>1000 or (select sum(area_ha*dose*k_pct/100) from public.aplicacoes_adubacao)<>600 or (select sum(valor_atribuido) from public.aplicacoes_adubacao)<>3000 then raise exception 'agricultura divergente';end if;
 if (select count(*) from public.safras_silagem)<>1 or (select quantidade_kg from public.colheitas_silagem)<>100000 or (select sum(valor_atribuido) from public.custos_silagem)<>20000 or (select sum(case when tipo='colheita' then quantidade_kg else -quantidade_kg end) from public.movimentos_silagem where silo_id='70000000-0000-4000-8000-000000000002')<>90000 then raise exception 'safra divergente';end if;
 if (select count(*) from public.funcionarios)<>1 or (select count(*) from public.transacoes where funcionario_id is not null and folha_tipo='remuneracao' and status='pendente' and valor=2200)<>1 then raise exception 'folha divergente';end if;
 if (select sum(valor) from public.transacoes where status='pendente')<>6200 or (select sum(valor) from public.transacoes where status='pago')<>23000 then raise exception 'saldos financeiros divergentes';end if;
 if (select count(*) from offline_internal.notas_recibos)<>1 or (select count(*) from offline_internal.consumos_recibos)<>30 or (select count(*) from offline_internal.silagem_recibos)<>30 or (select count(*) from offline_internal.despesas_recibos)<>2 or (select count(*) from private.pesagens_offline_recibos)<>160 then raise exception 'recibos divergentes';end if;
end $$;
\echo MONTH_INTEGRATED_DB_QA PASS 30 dates; 40 cattle; 160 weighings; 2550 L; 1800 kg concentrate; 24000 kg silage; 15 rotations; 4 expense rows R$29200; soil; two fertilizer applications; 100t harvested / 90t net; employee commitment; no duplicated entries
rollback;
