-- Transactional restore rehearsal. All fixtures are synthetic; no existing farm is modified.
-- Run as database administrator; do not run from the browser/API.
begin;
insert into auth.users(id) values ('f0000000-0000-4000-8000-000000000001');
insert into public.fazendas(id,nome,proprietario_id) values ('f0000000-0000-4000-8000-000000000011','QA restauracao temporaria','f0000000-0000-4000-8000-000000000001');
insert into auth.users(id) values ('f0000000-0000-4000-8000-000000000002');
insert into public.fazendas(id,nome,proprietario_id) values ('f0000000-0000-4000-8000-000000000012','QA outra fazenda','f0000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000001',true);
do $fixture$
declare f uuid:='f0000000-0000-4000-8000-000000000011'; l uuid:=gen_random_uuid(); a uuid:=gen_random_uuid(); st uuid:=gen_random_uuid(); sp uuid:=gen_random_uuid(); pl uuid:=gen_random_uuid(); si uuid:=gen_random_uuid(); cc uuid:=gen_random_uuid(); pi uuid:=gen_random_uuid(); d date:=(now() at time zone 'America/Belem')::date; s uuid;
begin
insert into public.centros_custo(id,fazenda_id,nome) values(cc,f,'QA corte');
insert into public.lotes(id,fazenda_id,nome,centro_custo_id) values(l,f,'QA lote',cc);
insert into public.animais(id,fazenda_id,lote_id,identificacao,peso_entrada,data_entrada,valor_compra) values(a,f,l,'QA 300-390',300,d-90,3000);
insert into public.pesagens(fazenda_id,animal_id,lote_id,data_pesagem,peso_kg) values(f,a,l,d-90,300),(f,a,l,d,390);
insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values(st,f,'QA suplemento','kg',100,2);
insert into public.suplementos(id,fazenda_id,nome,estrategia,tipo_suplemento,estacao,unidade_dose,dose,peso_saco,estoque_id) values(sp,f,'QA suplemento','concentrado','concentrado','ambas','kg',1,50,st);
insert into public.planos_suplementacao(id,fazenda_id,lote_id,suplemento_id,inicio,dias,cabecas) values(pl,f,l,sp,d-2,3,1);
insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas,destino_custo_venda) values(gen_random_uuid(),f,pl,d-2,10,1,'venda');
insert into public.silos(id,fazenda_id,nome,tipo) values(si,f,'QA silo','trincheira');
insert into public.movimentos_silagem(id,fazenda_id,silo_id,tipo,data_movimento,quantidade_kg) values(gen_random_uuid(),f,si,'saldo_inicial',d-2,1000);
insert into public.movimentos_silagem(id,fazenda_id,silo_id,lote_id,tipo,data_movimento,quantidade_kg,destino_custo_venda) values(gen_random_uuid(),f,si,l,'fornecimento',d-1,100,'venda');
insert into public.silagem_cabecas_dia(fazenda_id,lote_id,data_trato,cabecas) values(f,l,d-1,1);
insert into public.piquetes(id,fazenda_id,nome,area_ha,forrageira) values(pi,f,'QA piquete',2,'Mombaça');
insert into public.transacoes(fazenda_id,tipo,valor,descricao,categoria,data_competencia,data_pagamento,status,centro_custo_id,lote_id,animal_id,destino_custo_venda) values(f,'despesa',100,'QA sanidade','Sanidade',d,d,'pago',cc,l,a,'venda');
s:=public.registrar_saida_corte(a,jsonb_build_object('tipo','venda','data_saida',d::text,'valor_venda','4680','peso_final','390','frete','100','outras_despesas','0'));
insert into public.fechamentos_recria(fazenda_id,saida_id,suplemento,silagem,sanidade,mao_obra,demais_diretos,compartilhados,justificativa) values(f,s,20,30,100,50,0,0,'QA fechamento inicial');
insert into public.fechamentos_recria(fazenda_id,saida_id,suplemento,silagem,sanidade,mao_obra,demais_diretos,compartilhados,justificativa) values(f,s,20,30,100,60,0,0,'QA revisao de fechamento');
insert into public.revisoes_destino_alimentacao(fazenda_id,consumo_id,versao_anterior,destino_novo,justificativa) select f,id,0,'fora_venda','QA revisao de destino' from public.consumos_suplementacao where fazenda_id=f;
perform set_config('qa.export',public.exportar_dados_fazenda(f)::text,true);
end $fixture$;
do $qa$
declare f uuid:='f0000000-0000-4000-8000-000000000011'; other_f uuid:='f0000000-0000-4000-8000-000000000012'; c uuid; m uuid; opening uuid; st uuid; r uuid; rejected int:=0;
begin
select id,estoque_id into c,st from public.consumos_suplementacao where fazenda_id=f;
select id into m from public.movimentos_silagem where fazenda_id=f and tipo='fornecimento';
select id into opening from public.movimentos_silagem where fazenda_id=f and tipo='saldo_inicial';
insert into public.revisoes_destino_alimentacao(fazenda_id,consumo_id,versao_anterior,destino_novo,justificativa) values(f,c,1,'venda','QA segunda revisao') returning id into r;
insert into public.revisoes_destino_alimentacao(fazenda_id,movimento_id,versao_anterior,destino_novo,justificativa) values(f,m,0,'fora_venda','QA revisar silagem');
if (select destino_anterior from public.revisoes_destino_alimentacao where id=r)<>'fora_venda' or (select versao from public.revisoes_destino_alimentacao where id=r)<>2 then raise exception 'Versao invalida';end if;
begin insert into public.revisoes_destino_alimentacao(fazenda_id,consumo_id,versao_anterior,destino_novo,justificativa) values(f,c,0,'fora_venda','QA revisao desatualizada'); raise exception 'QA inesperado'; exception when others then if SQLERRM='QA inesperado' then raise;end if; rejected:=rejected+1;end;
begin insert into public.revisoes_destino_alimentacao(fazenda_id,movimento_id,versao_anterior,destino_novo,justificativa) values(f,opening,0,'venda','QA saldo nao e fornecimento');raise exception 'QA inesperado';exception when others then if SQLERRM='QA inesperado' then raise;end if;rejected:=rejected+1;end;
begin insert into public.revisoes_destino_alimentacao(fazenda_id,consumo_id,versao_anterior,destino_novo,justificativa) values(f,c,2,'venda','QA destino inalterado');raise exception 'QA inesperado';exception when others then if SQLERRM='QA inesperado' then raise;end if;rejected:=rejected+1;end;
begin update public.revisoes_destino_alimentacao set justificativa='QA alteracao proibida' where id=r;raise exception 'QA inesperado';exception when insufficient_privilege then rejected:=rejected+1;end;
begin delete from public.revisoes_destino_alimentacao where id=r;raise exception 'QA inesperado';exception when insufficient_privilege then rejected:=rejected+1;end;
if (select quantidade_atual from public.estoque where id=st)<>90 or (select custo_total from public.consumos_suplementacao where id=c)<>20 or (select destino_custo_venda from public.consumos_suplementacao where id=c)<>'venda' or (select destino_custo_venda from public.movimentos_silagem where id=m)<>'venda' then raise exception 'Original alterado';end if;
perform set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000002',true);
if exists(select 1 from public.revisoes_destino_alimentacao where fazenda_id=f) then raise exception 'Leitura cruzada';end if;
begin insert into public.revisoes_destino_alimentacao(fazenda_id,consumo_id,versao_anterior,destino_novo,justificativa) values(other_f,c,0,'venda','QA origem de outra fazenda');raise exception 'QA inesperado';exception when others then if SQLERRM='QA inesperado' then raise;end if;rejected:=rejected+1;end;
if rejected<>6 then raise exception 'Falha na protecao';end if;
perform set_config('qa.revision.result',jsonb_build_object('revisoes_suplemento',2,'revisao_silagem',1,'operacoes_invalidas_bloqueadas',rejected,'estoque_original_preservado',true,'isolamento_leitura',true)::text,true);
end $qa$;
select current_setting('qa.revision.result') as resultado;
rollback;
