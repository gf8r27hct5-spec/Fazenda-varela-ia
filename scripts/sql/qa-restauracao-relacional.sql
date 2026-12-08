-- Transactional restore rehearsal. All fixtures are synthetic; no existing farm is modified.
-- Run as database administrator; do not run from the browser/API.
begin;
insert into auth.users(id) values ('f0000000-0000-4000-8000-000000000001');
insert into public.fazendas(id,nome,proprietario_id) values ('f0000000-0000-4000-8000-000000000011','QA restauracao temporaria','f0000000-0000-4000-8000-000000000001');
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
reset role;
do $restore$
declare backup jsonb:=current_setting('qa.export')::jsonb; t text; rowset jsonb; fk record; n bigint; total int:=0; populated int:=0; restored int:=0; relationships int:=0; cols text; targetcols text; blocked bool:=false;
begin
if backup->>'formato'<>'fazenda-varela-dados-v1' then raise exception 'Formato incorreto'; end if;
-- Rebuild only in the session-private temporary namespace, with copied checks and unique indexes.
create temp table fazendas (like public.fazendas including all) on commit drop;
insert into pg_temp.fazendas select * from public.fazendas where id=(backup->'fazenda'->>'id')::uuid;
for t in select jsonb_object_keys(backup->'dados') loop
 if t !~ '^[a-z_]+$' then raise exception 'Tabela invalida'; end if;
 execute format('create temp table %I (like public.%I including all) on commit drop',t,t);
 execute format('insert into pg_temp.%I select * from jsonb_populate_recordset(null::public.%I,$1)',t,t) using backup->'dados'->t;
 execute format('select count(*),coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text),''[]''::jsonb) from pg_temp.%I x',t) into n,rowset;
 if n<>(backup->'contagens'->>t)::bigint or rowset is distinct from backup->'dados'->t then raise exception 'Divergencia na restauracao de %',t; end if;
 restored:=restored+1;total:=total+n;if n>0 then populated:=populated+1;end if;
end loop;
-- Add all exported-table relationships, plus farm identity, AFTER loading to support cyclic links.
for fk in select c.conname,c.conrelid,c.confrelid,c.conkey,c.confkey,src.relname as child,dst.relname as parent from pg_constraint c join pg_class src on src.oid=c.conrelid join pg_class dst on dst.oid=c.confrelid where c.contype='f' and src.relnamespace='public'::regnamespace and dst.relnamespace='public'::regnamespace and backup->'dados' ? src.relname and (backup->'dados' ? dst.relname or dst.relname='fazendas') loop
 select string_agg(quote_ident(a.attname),',' order by k.ord) into cols from unnest(fk.conkey) with ordinality k(attnum,ord) join pg_attribute a on a.attrelid=fk.conrelid and a.attnum=k.attnum;
 select string_agg(quote_ident(a.attname),',' order by k.ord) into targetcols from unnest(fk.confkey) with ordinality k(attnum,ord) join pg_attribute a on a.attrelid=fk.confrelid and a.attnum=k.attnum;
 execute format('alter table pg_temp.%I add constraint %I foreign key (%s) references pg_temp.%I (%s)',fk.child,fk.conname,cols,fk.parent,targetcols);
 relationships:=relationships+1;
end loop;
begin
 update pg_temp.lotes set centro_custo_id=gen_random_uuid();
 exception when foreign_key_violation then blocked:=true;
end;
if not blocked or restored<>32 or populated<12 or relationships<45 or (select count(*) from pg_temp.revisoes_destino_alimentacao)<>1 or (select count(*) from pg_temp.fechamentos_recria)<>2 then raise exception 'Restauracao incompleta';end if;
perform set_config('qa.restore.result',jsonb_build_object('tabelas_restauradas',restored,'tabelas_com_dados',populated,'registros_restaurados',total,'chaves_estrangeiras_validadas',relationships,'vinculo_invalido_bloqueado',blocked,'revisoes_preservadas',2)::text,true);
end $restore$;
select current_setting('qa.restore.result') as resultado;
rollback;
