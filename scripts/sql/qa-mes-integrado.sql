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
alter table public.animais add column identificacao text,add column valor_compra numeric,add column peso_entrada numeric;
create table public.saidas_corte(id uuid primary key default gen_random_uuid(),fazenda_id uuid not null references public.fazendas(id),animal_id uuid not null references public.animais(id),lote_id uuid,tipo text not null,data_saida date not null,peso_final numeric,rendimento_carcaca numeric,valor_venda numeric,frete numeric,outras_despesas numeric,comprador_destino text,observacoes text);
alter table public.transacoes drop column aquisicao_animal;
\ir qa-compra-animal.sql
\ir qa-integridade-financeira.sql
\ir qa-auditoria-financeira.sql
\ir fechamentos-recria.sql
\ir fechamentos-recria-lock.sql
-- Fixture of existing base fields required by the original reproduction migrations.
alter table public.animais alter column id set default gen_random_uuid(),add column nome text,add column categoria text,add column sexo text,add column raca text,add column data_nascimento date,add column situacao_leite text,add column proxima_previsao_parto date,add column data_ultimo_parto date,add column bezerro_id uuid,add column mae_id uuid,add column observacoes text;
alter table public.pesagens alter column id set default gen_random_uuid();
alter table public.lotes add column sistema text not null default 'corte';
create function private.usuario_tem_acesso_fazenda(p uuid) returns boolean language sql stable set search_path='' as $$select exists(select 1 from public.fazendas where id=p and proprietario_id=auth.uid())$$;
\ir ../../supabase/migrations/20260927000000_reproducao_leite_crias.sql
\ir ../../supabase/migrations/20260927003000_historico_partos_imutavel.sql
\ir parto-prenhez-correcao.sql
\ir prototipo-parto-unico-nao-aplicar.sql
create table public.manejos(id uuid primary key default gen_random_uuid(),fazenda_id uuid not null,animal_id uuid references public.animais(id),lote_id uuid references public.lotes(id),tipo text,produto text,dose text,data_manejo date,proxima_data date,responsavel text,observacoes text,dose_unidade text,via_aplicacao text,lote_produto text,motivo text,frequencia text,duracao_dias integer,data_fim date,carencia_dias integer,data_fim_carencia date);
\i :sanitary_function
\ir prototipo-carencia-saida-nao-aplicar.sql
\ir gestao-piquetes.sql
\ir analises-solo.sql
\ir planos-adubacao.sql
\ir adubacao-historico.sql
\ir safras-silagem.sql
\ir funcionarios-gerencial.sql
\ir qa-cancelamento-compromisso.sql
\ir prototipo-parcelas-nao-aplicar.sql
\ir prototipo-estorno-nao-aplicar.sql
\ir prototipo-parcelas-acoes-nao-aplicar.sql
\ir prototipo-conferencia-saldos-nao-aplicar.sql
\ir prototipo-central-fiscal-nao-aplicar.sql
\ir prototipo-sync-nota-offline-nao-aplicar.sql
\ir prototipo-recebimento-fiscal-estoque-nao-aplicar.sql
\ir prototipo-conversoes-embalagem-nao-aplicar.sql
\i :receipt_functions
\ir prototipo-duplicidade-compra-nao-aplicar.sql
\ir qa-mes-ia-bootstrap.sql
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
grant select,insert,update on public.animais to authenticated;
grant select,insert on public.pesagens,public.manejos to authenticated;
grant select on public.lotes,public.centros_custo to authenticated;
grant select,insert on public.saidas_corte to authenticated;
grant insert,update on public.transacoes to authenticated;
grant update on public.fazendas to authenticated;
insert into public.fazendas(id,nome,proprietario_id) values('10000000-0000-4000-8000-000000000001','Fazenda fictícia mensal','20000000-0000-4000-8000-000000000001'),('10000000-0000-4000-8000-000000000002','Fazenda externa QA','20000000-0000-4000-8000-000000000002');
insert into public.centros_custo values('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Corte',true),('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Leite',true),('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Geral',true);
insert into public.lotes(id,fazenda_id,ativo) values('40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',true);
insert into public.animais(id,fazenda_id,lote_id,sistema,status,data_entrada,peso_atual,data_ultima_pesagem,identificacao,valor_compra,peso_entrada) select gen_random_uuid(),'10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','corte','ativo',(now() at time zone 'America/Belem')::date-30,300,null,'QA-'||i,3000,300 from generate_series(1,40) i;
insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Concentrado QA','kg',0,0);
insert into public.planos_suplementacao values('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',(now() at time zone 'America/Belem')::date-29,30,'{"estoque_id":"50000000-0000-4000-8000-000000000001"}');
insert into public.silos(id,fazenda_id,nome,tipo) values('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Silo QA','trincheira');
insert into public.piquetes(fazenda_id,nome,area_ha,forrageira) select '10000000-0000-4000-8000-000000000001','Piquete '||lpad(i::text,2,'0'),4,case when i%2=0 then 'Braquiária' else 'Mombaça' end from generate_series(1,15) i;
insert into public.piquetes(id,fazenda_id,nome,area_ha,forrageira) values('80000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Safra QA',10,'Sorgo');
insert into public.silos(id,fazenda_id,nome,tipo) values('70000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Silo safra QA','trincheira');
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.movimentos_silagem(id,fazenda_id,silo_id,tipo,data_movimento,quantidade_kg) values(gen_random_uuid(),'10000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','saldo_inicial',(now() at time zone 'America/Belem')::date-30,30000);
create temp table qa_month_snapshots(dia date,entries jsonb,payments jsonb,reversals jsonb,health jsonb) on commit drop;
grant insert,select on qa_month_snapshots to authenticated;
set local role authenticated;
do $$
declare f uuid:='10000000-0000-4000-8000-000000000001';l uuid:='40000000-0000-4000-8000-000000000001';s uuid:='50000000-0000-4000-8000-000000000001';plano_uuid uuid:='60000000-0000-4000-8000-000000000001';silo uuid:='70000000-0000-4000-8000-000000000001';c uuid:='30000000-0000-4000-8000-000000000001';g uuid:='30000000-0000-4000-8000-000000000003';start_day date:=(now() at time zone 'America/Belem')::date-29;d date;i int;r jsonb;payload jsonb;op uuid;tid uuid;a record;piq uuid;area uuid:='80000000-0000-4000-8000-000000000001';safra uuid:=gen_random_uuid();colheita uuid:=gen_random_uuid();novo_silo uuid:='70000000-0000-4000-8000-000000000002';adubo_tx uuid;colheita_tx uuid;func uuid:=gen_random_uuid();folha uuid;compra_tx uuid;nota_tx uuid;saida_id uuid;leite_tx uuid;leite_centro uuid:='30000000-0000-4000-8000-000000000002';cow1 uuid:=gen_random_uuid();cow2 uuid:=gen_random_uuid();birth uuid;calf uuid;ids uuid[];manejo_count integer;pag1 uuid:=gen_random_uuid();pag2 uuid:=gen_random_uuid();pag3 uuid:=gen_random_uuid();req1 uuid:=gen_random_uuid();estorno uuid:=gen_random_uuid();cancelado uuid:=gen_random_uuid();ai_draft uuid;ai_data jsonb;
begin
 payload:=jsonb_build_object('modo_fiscal','sem_chave','chave',null,'fornecedor','Fornecedor mensal QA','numero_documento','M-001','data_emissao',start_day,'status','pendente','vencimento',start_day+15,'pagamento',null,'total_centavos',400000,'itens',jsonb_build_array(jsonb_build_object('descricao','Concentrado','categoria','Alimentação','centro_custo_id',c,'destino','venda','valor_centavos',400000,'quantidade',2000,'unidade','kg')));
 op:=gen_random_uuid();r:=public.sincronizar_nota_offline(f,op,payload);
 if r->>'status' is distinct from 'confirmado' then raise exception 'compra inicial %',r;end if;
 select transacao_id into tid from public.itens_nota_fiscal where nota_id=(r->>'nota_id')::uuid;nota_tx:=tid;
 r:=public.receber_compra_estoque(f,tid,s,2000,start_day);if (r->>'saldo')::numeric<>2000 then raise exception 'estoque inicial %',r;end if;
 r:=public.sincronizar_nota_offline(f,op,payload);if r->>'reenvio' is distinct from 'true' then raise exception 'nota repetida %',r;end if;
 begin perform public.receber_compra_estoque(f,tid,s,2000,start_day);raise exception 'recebimento repetido aceito';exception when unique_violation then null;end;
 for a in select id from public.animais where fazenda_id=f loop
 compra_tx:=public.registrar_compra_animal(f,a.id,'pago',null,start_day-1,'Criador QA');
 if compra_tx is null then raise exception 'Compra não registrada';end if;
 begin perform public.registrar_compra_animal(f,a.id,'pago',null,start_day-1,'Criador QA');raise exception 'Compra repetida aceita';exception when raise_exception then if sqlerrm<>'Aquisição já registrada' then raise;end if;end;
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
 op:=gen_random_uuid();r:=public.sincronizar_consumo_offline(f,op,plano_uuid,l,s,d,60000,40,'Trato QA','venda');if r->>'status' is distinct from 'confirmado' then raise exception 'ração dia % %',i+1,r;end if;
 r:=public.sincronizar_consumo_offline(f,op,plano_uuid,l,s,d,60000,40,'Trato QA','venda');if r->>'reenvio' is distinct from 'true' then raise exception 'reenvio ração %',r;end if;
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
 if i=5 then
 select array_agg(id order by id) into ids from public.animais where fazenda_id=f and sistema='corte';
 manejo_count:=public.registrar_manejo_corte(l,ids||ids[1],jsonb_build_object('tipo','medicamento','produto','Produto fictício QA','data_manejo',d,'data_fim',d+2,'carencia_dias',7,'data_fim_carencia',d+7,'proxima_data',d+10,'lote_produto','QA-01','responsavel','Responsável QA'));
 if manejo_count<>40 then raise exception 'Manejo não conciliado';end if;
 begin perform public.registrar_manejo_corte(l,ids||gen_random_uuid(),jsonb_build_object('tipo','vacina','produto','QA inválido','data_manejo',d));raise exception 'Animal inválido aceito';exception when raise_exception then if sqlerrm<>'Animal não pertence ao lote ou está inativo' then raise;end if;end;
 end if;
 if i=6 then
 select id into tid from public.animais where fazenda_id=f and sistema='corte' order by id limit 1;
 begin perform public.registrar_saida_corte(tid,jsonb_build_object('tipo','venda','data_saida',d,'valor_venda',3960));raise exception 'Venda durante carência aceita';exception when invalid_parameter_value then if sqlerrm<>'Saída bloqueada: carência sanitária vigente ou incompleta' then raise;end if;end;
 if not exists(select 1 from public.animais where id=tid and status='ativo') or exists(select 1 from public.saidas_corte where animal_id=tid) then raise exception 'Bloqueio não foi atômico';end if;
 ai_data:=jsonb_build_object('tipo','venda','data',d,'animal_id',tid,'valor',3960,'quantidade',306);
 ai_draft:=public.criar_rascunho_ia(f,'voz','Venda fictícia durante carência',ai_data);
 begin perform public.finalizar_registro_ia(ai_draft,'confirmar',ai_data);raise exception 'IA contornou carência';exception when invalid_parameter_value then if sqlerrm<>'Saída bloqueada: carência sanitária vigente ou incompleta' then raise;end if;end;
 if not exists(select 1 from public.registros_ia where id=ai_draft and estado='pendente') then raise exception 'IA alterou rascunho após rejeição';end if;
 perform public.finalizar_registro_ia(ai_draft,'cancelar','{}');

 end if;
 if i=10 then
 if public.registrar_parcela_gerencial(f,nota_tx,pag1,150000,400000,d)<>pag1 then raise exception 'Parcela não confirmada';end if;
 if public.registrar_parcela_gerencial(f,nota_tx,pag1,150000,400000,d)<>pag1 then raise exception 'Reenvio não confirmado';end if;
 begin perform public.registrar_parcela_gerencial(f,nota_tx,gen_random_uuid(),100,400000,d);raise exception 'Saldo desatualizado aceito';exception when invalid_parameter_value then if sqlerrm<>'Saldo alterado: atualize a conferência' then raise;end if;end;
 begin perform public.registrar_parcela_gerencial(f,nota_tx,pag1,150001,400000,d);raise exception 'Reenvio alterado aceito';exception when unique_violation then null;end;
 if not exists(select 1 from public.transacoes where id=nota_tx and status='pendente' and data_pagamento is null) then raise exception 'Parcela quitou indevidamente';end if;
 begin insert into public.pagamentos_transacao(fazenda_id,transacao_id,valor,data_pagamento,chave_requisicao) values(f,nota_tx,1500,d,pag1);raise exception 'Parcela repetida aceita';exception when unique_violation then null;end;
 begin insert into public.pagamentos_transacao(fazenda_id,transacao_id,valor,data_pagamento,chave_requisicao) values(f,nota_tx,2501,d,gen_random_uuid());raise exception 'Pagamento excedente aceito';exception when raise_exception then if sqlerrm<>'Valor superior ao saldo ou inválido' then raise;end if;end;
 begin perform public.quitar_transacao_gerencial(f,nota_tx,d);raise exception 'Quitação direta duplicou parcelas';exception when raise_exception then if sqlerrm<>'Compromisso parcelado: alteração financeira incompatível' then raise;end if;end;
 end if;
 if i=15 then
 if public.registrar_parcela_gerencial(f,nota_tx,pag2,250000,250000,d)<>pag2 then raise exception 'Quitação não confirmada';end if;
 if public.registrar_parcela_gerencial(f,nota_tx,pag2,250000,250000,d)<>pag2 then raise exception 'Reenvio após quitação falhou';end if;
 if not exists(select 1 from public.transacoes where id=nota_tx and status='pago' and data_pagamento=d) then raise exception 'Quitação parcelada falhou';end if;
 end if;
 if i=16 then
 if public.estornar_parcela_gerencial(f,pag2,estorno,d,'Correção fictícia de pagamento')<>estorno then raise exception 'Estorno não confirmado';end if;
 if public.estornar_parcela_gerencial(f,pag2,estorno,d,'Correção fictícia de pagamento')<>estorno then raise exception 'Reenvio de estorno falhou';end if;
 begin perform public.registrar_parcela_gerencial(f,nota_tx,pag2,250000,250000,d-1);raise exception 'Parcela estornada reenviada';exception when unique_violation then null;end;
 if not exists(select 1 from public.transacoes where id=nota_tx and status='pendente' and data_pagamento is null) then raise exception 'Estorno não reabriu compromisso';end if;
 if (select sum(p.valor) from public.pagamentos_transacao p where p.transacao_id=nota_tx and not exists(select 1 from public.estornos_pagamento e where e.pagamento_id=p.id))<>1500 then raise exception 'Saldo após estorno divergente';end if;
 begin insert into public.estornos_pagamento(fazenda_id,pagamento_id,data_estorno,motivo) values(f,pag2,d,'Segundo estorno indevido');raise exception 'Estorno repetido aceito';exception when unique_violation then null;end;
 end if;
 if i=17 then
 if public.registrar_parcela_gerencial(f,nota_tx,pag3,250000,250000,d)<>pag3 then raise exception 'Reposição não confirmada';end if;
 if not exists(select 1 from public.transacoes where id=nota_tx and status='pago' and data_pagamento=d) then raise exception 'Reposição após estorno falhou';end if;
 begin perform public.quitar_transacao_gerencial(f,nota_tx,d);raise exception 'Quitação repetida aceita';exception when raise_exception then if sqlerrm<>'Lançamento indisponível ou já quitado' then raise;end if;end;
 end if;
 if i=18 then
 insert into public.transacoes(id,fazenda_id,centro_custo_id,tipo,valor,descricao,categoria,status,origem,data_competencia,data_vencimento,destino_custo_venda)
 values(cancelado,f,g,'despesa',100,'Compromisso fictício a corrigir','Outros','pendente','manual',d,d+3,'fora_venda');
 if public.cancelar_compromisso_gerencial(f,cancelado,'Lançamento fictício incorreto') is distinct from cancelado then raise exception 'Cancelamento não confirmado';end if;
 begin update public.transacoes set status='pendente' where id=cancelado;raise exception 'Histórico cancelado alterável';exception when raise_exception then if sqlerrm<>'Lançamento cancelado: histórico protegido' then raise;end if;end;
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
 if public.quitar_transacao_gerencial(f,folha,d) is distinct from folha then raise exception 'Quitação salário falhou';end if;
 -- Milk production does not automatically post revenue. Explicitly confirmed synthetic manual sale.
 insert into public.transacoes(fazenda_id,centro_custo_id,tipo,categoria,descricao,valor,data_competencia,data_pagamento,status,origem,destino_custo_venda)
 values(f,leite_centro,'receita','Venda de leite','Faturamento confirmado QA',6375,d,d,'pago','manual','outra_receita') returning id into leite_tx;
 perform public.rotacionar_piquete(f,l,null,d);
 for a in select id from public.animais where fazenda_id=f loop
 saida_id:=public.registrar_saida_corte(a.id,jsonb_build_object('tipo','venda','data_saida',d,'peso_final',330,'rendimento_carcaca',50,'valor_venda',3960,'frete',10,'outras_despesas',0,'comprador_destino','Frigorífico QA','status_recebimento','pendente','vencimento_recebimento',d+5));
 if saida_id is null then raise exception 'Saída não registrada';end if;
 begin perform public.registrar_saida_corte(a.id,jsonb_build_object('tipo','venda','data_saida',d,'valor_venda',3960));raise exception 'Venda repetida aceita';exception when raise_exception then if sqlerrm<>'Animal não encontrado ou já encerrado' then raise;end if;end;
 -- Explicit managerial allocation: actual concentrate and estimated initial silage at R$0.20/kg.
 insert into public.fechamentos_recria(fazenda_id,saida_id,suplemento,silagem,sanidade,mao_obra,demais_diretos,compartilhados,justificativa)
 values(f,saida_id,90,120,0,0,0,0,'Conferência QA dos custos selecionados do lote');
 end loop;
 end if;
 r:=public.conferir_saldos_financeiros(f);
 insert into qa_month_snapshots values(d,r->'entries',r->'payments',r->'reversals',(select coalesce(jsonb_agg(to_jsonb(m) order by m.id),'[]') from public.manejos m where fazenda_id=f));
 if jsonb_array_length(r->'centers')<>3 then raise exception 'Centros do relatório divergentes';end if;
 raise notice 'MONTH_QA day=% date=% milk=85 feed_kg=60 silage_kg=800 animals=40',i+1,d;
 end loop;
 -- Dairy history has a distinct herd and no automatic revenue or stock posting.
 insert into public.animais(id,fazenda_id,identificacao,sistema,categoria,status,data_nascimento,data_entrada,prenhe,situacao_leite,data_cobertura,touro_semen,proxima_previsao_parto)
 values(cow1,f,'LEITE-QA-01','leite','Vaca','ativo',start_day-1500,start_day-1000,true,'Prenhe',null,'Touro QA',start_day+5),
 (cow2,f,'LEITE-QA-02','leite','Vaca','ativo',start_day-1500,start_day-1000,true,'Prenhe',start_day+15,'Nova cobertura QA',start_day+300);
 birth:=public.registrar_parto_leite(cow1,start_day+5,'normal',true,'Parto gemelar fictício','[{"identificacao":"CRIA-QA-01","situacao":"viva","sexo":"femea","peso_nascer":35},{"situacao":"natimorta","sexo":"macho"}]');
 select cria_id into calf from public.crias_parto_leite where parto_id=birth and situacao_ao_nascer='viva';
 if calf is null or not exists(select 1 from public.animais where id=cow1 and prenhe=false and situacao_leite='Em lactação' and bezerro_id=calf and proxima_previsao_parto is null) then raise exception 'Estado pós-parto divergente';end if;
 perform public.registrar_peso_cria_leite(calf,start_day+25,48);
 begin perform public.registrar_peso_cria_leite(calf,start_day+25,50);raise exception 'Pesagem repetida de cria aceita';exception when raise_exception then if sqlerrm<>'Registre apenas pesos posteriores à última pesagem' then raise;end if;end;
 begin perform public.registrar_parto_leite(cow1,start_day+5,'normal',true,'Reenvio diferente','[{"identificacao":"OUTRO-QA","situacao":"viva","peso_nascer":35}]');raise exception 'Parto repetido aceito';exception when unique_violation then null;end;
 begin perform public.registrar_parto_leite(cow1,start_day+6,'normal',true,'Cria inválida','[{"identificacao":"ROLLBACK-QA","situacao":"viva","peso_nascer":35},{"situacao":"viva"}]');raise exception 'Cria inválida aceita';exception when raise_exception then if sqlerrm<>'Informe o brinco da cria viva' then raise;end if;end;
 birth:=public.registrar_parto_leite(cow2,start_day+4,'normal',false,'Registro histórico','[{"identificacao":"CRIA-QA-02","situacao":"viva","peso_nascer":32}]');
 if not exists(select 1 from public.animais where id=cow2 and prenhe=true and data_cobertura=start_day+15 and touro_semen='Nova cobertura QA' and proxima_previsao_parto=start_day+300) then raise exception 'Parto retroativo apagou prenhez';end if;
 begin update public.partos_leite set observacoes='alterado' where id=birth;raise exception 'Histórico de parto editável';exception when insufficient_privilege then null;end;
 r:=public.sincronizar_silagem_offline(f,gen_random_uuid(),silo,l,d,7000000,40,'Excesso QA','venda');if r->>'motivo' is distinct from 'fornecimento_na_data' then raise exception 'duplicidade diária %',r;end if;
 begin perform public.conferir_saldos_financeiros('10000000-0000-4000-8000-000000000002');raise exception 'Conferência externa aceita';exception when insufficient_privilege then null;end;
 begin perform public.sincronizar_leite_offline('10000000-0000-4000-8000-000000000002',gen_random_uuid(),d,85,2.5);raise exception 'acesso externo';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$begin
 if (select count(*) from public.animais where sistema='corte')<>40 or (select sum(peso_atual) from public.animais where sistema='corte')<>13200 or (select count(*) from public.pesagens)<>161 then raise exception 'rebanho divergente';end if;
 if (select count(*) from public.producao_leite)<>30 or (select sum(litros) from public.producao_leite)<>2550 or (select sum(litros*preco_litro) from public.producao_leite)<>6375 then raise exception 'leite divergente';end if;
 if (select quantidade_atual from public.estoque)<>200 or (select count(*) from public.movimentacoes_estoque)<>31 or (select sum(custo_total) from public.consumos_suplementacao)<>3600 or (select sum(quantidade_kg) from public.consumos_suplementacao)<>1800 then raise exception 'ração divergente';end if;
 if (select sum(case when tipo='saldo_inicial' then quantidade_kg else -quantidade_kg end) from public.movimentos_silagem where silo_id='70000000-0000-4000-8000-000000000001')<>6000 or (select count(*) from public.silagem_cabecas_dia)<>30 then raise exception 'silagem divergente';end if;
 if (select count(*) from public.ocupacoes_piquetes)<>15 or (select count(*) from public.ocupacoes_piquetes where saida is null)<>0 or exists(select 1 from public.ocupacoes_piquetes where cabecas<>40) then raise exception 'pastejo divergente';end if;
 if (select count(*) from public.transacoes where status<>'cancelado')<>125 or (select count(*) from public.transacoes)<>126 or (select sum(valor) from public.transacoes where tipo='despesa' and status<>'cancelado')<>149600 or (select sum(valor) from public.transacoes where tipo='receita')<>164775 or (select count(*) from public.notas_fiscais)<>1 then raise exception 'financeiro duplicado';end if;
 if (select count(*) from public.analises_solo)<>1 or (select count(*) from public.planos_adubacao)<>1 or (select count(*) from public.aplicacoes_adubacao)<>2 or (select sum(area_ha*dose) from public.aplicacoes_adubacao)<>1000 or (select sum(area_ha*dose*k_pct/100) from public.aplicacoes_adubacao)<>600 or (select sum(valor_atribuido) from public.aplicacoes_adubacao)<>3000 then raise exception 'agricultura divergente';end if;
 if (select count(*) from public.safras_silagem)<>1 or (select quantidade_kg from public.colheitas_silagem)<>100000 or (select sum(valor_atribuido) from public.custos_silagem)<>20000 or (select sum(case when tipo='colheita' then quantidade_kg else -quantidade_kg end) from public.movimentos_silagem where silo_id='70000000-0000-4000-8000-000000000002')<>90000 then raise exception 'safra divergente';end if;
 if (select count(*) from public.funcionarios)<>1 or (select count(*) from public.transacoes where funcionario_id is not null and folha_tipo='remuneracao' and status='pago' and valor=2200)<>1 then raise exception 'folha divergente';end if;
 if (select count(*) from public.animais where status='vendido')<>40 or (select count(*) from public.saidas_corte)<>40 or (select count(*) from public.transacoes where aquisicao_animal)<>40 or (select sum(valor) from public.transacoes where aquisicao_animal)<>120000 then raise exception 'aquisição/saída divergente';end if;
 if (select count(*) from public.fechamentos_recria)<>40 or (select sum(receita-aquisicao-despesas_saida-suplemento-silagem-sanidade-mao_obra-demais_diretos-compartilhados) from public.fechamentos_recria)<>29600 or (select sum(peso_final-peso_entrada) from public.fechamentos_recria)<>1200 or (select sum(suplemento) from public.fechamentos_recria)<>(select sum(custo_total) from public.consumos_suplementacao) then raise exception 'margem do lote divergente';end if;
 if (select sum(valor) from public.transacoes where tipo='despesa' and status='pendente')<>400 or (select sum(valor) from public.transacoes where tipo='receita' and status='pendente')<>158400 or (select sum(valor) from public.transacoes where tipo='despesa' and status='pago')<>149200 or (select sum(valor) from public.transacoes where tipo='receita' and status='pago')<>6375 then raise exception 'saldos financeiros divergentes';end if;
 if (select sum(case when tipo='receita' then valor else -valor end) from public.transacoes where status<>'cancelado')<>15175 or (select sum(case when tipo='receita' then valor else -valor end) from public.transacoes where status='pago')<>-142825 then raise exception 'resultado/caixa divergente';end if;
 if (select count(*) from public.auditoria_financeira where operacao='INSERT')<>126 or (select count(*) from public.auditoria_financeira where operacao='UPDATE')<>5 then raise exception 'auditoria divergente';end if;
 if (select count(*) from public.pagamentos_transacao)<>3 or (select count(*) from public.estornos_pagamento)<>1 or (select sum(p.valor) from public.pagamentos_transacao p where not exists(select 1 from public.estornos_pagamento e where e.pagamento_id=p.id))<>4000 or (select count(*) from public.transacoes where status='cancelado' and valor=100)<>1 then raise exception 'Parcelas/estornos/cancelamento divergentes';end if;
 if (select count(*) from public.manejos)<>40 or (select count(*) from public.manejos where data_fim_carencia=data_manejo+7 and proxima_data=data_manejo+10)<>40 then raise exception 'sanidade divergente';end if;
 if (select count(*) from public.animais where sistema='leite')<>4 or (select count(*) from public.partos_leite)<>2 or (select count(*) from public.crias_parto_leite)<>3 or (select count(*) from public.crias_parto_leite where situacao_ao_nascer='natimorta')<>1 or (select peso_atual from public.animais where identificacao='CRIA-QA-01')<>48 or exists(select 1 from public.animais where identificacao in ('ROLLBACK-QA','OUTRO-QA')) then raise exception 'reprodução divergente';end if;
 if (select count(*) from offline_internal.notas_recibos)<>1 or (select count(*) from offline_internal.consumos_recibos)<>30 or (select count(*) from offline_internal.silagem_recibos)<>30 or (select count(*) from offline_internal.despesas_recibos)<>2 or (select count(*) from private.pesagens_offline_recibos)<>160 then raise exception 'recibos divergentes';end if;
end $$;
\echo MONTH_INTEGRATED_DB_QA PASS 30 dates; 40 cattle; 160 beef weighings + 1 calf weighing; 2550 L; 1800 kg concentrate; 24000 kg silage; 15 rotations; 125 active ledger rows + 1 cancelled; 3 payments / 1 reversal; R$164775 revenue, R$149600 expenses, R$15175 accrual and -R$142825 cash; 40 purchases and sales; cohort margin R$29600; agriculture, harvest, salary, 40 health records and 2 births; no duplicated tested entries
\ir qa-mes-ia-confirmacao.sql
select 'MONTH_SNAPSHOTS='||jsonb_agg(to_jsonb(s) order by dia)::text from qa_month_snapshots s;
\if :{?qa_keep_database}
commit;
\else
rollback;
\endif
