-- Após QA fabricação, em transação descartável.
reset role;
insert into public.lotes(id,fazenda_id,nome,sistema) values
('f0000000-0000-4000-8000-000000000361','f0000000-0000-4000-8000-000000000311','QA recria','corte'),
('f0000000-0000-4000-8000-000000000362','f0000000-0000-4000-8000-000000000311','QA leite','leite');
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000301',true);
do $qa$
declare a uuid:='f0000000-0000-4000-8000-000000000311'; r uuid:='f0000000-0000-4000-8000-000000000334'; l1 uuid:='f0000000-0000-4000-8000-000000000361'; l2 uuid:='f0000000-0000-4000-8000-000000000362'; sup uuid:=gen_random_uuid(); p1 uuid:=gen_random_uuid(); p2 uuid:=gen_random_uuid(); c1 uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid(); rec uuid; d date:=(now() at time zone 'America/Belem')::date; rej int:=0;
begin
 select v.receita_id into rec from public.fabricacoes_racao f join public.versoes_receita_racao v on v.id=f.versao_id where f.fazenda_id=a;
 if rec is null then raise exception 'Receita ausente';end if;
 insert into public.suplementos(id,fazenda_id,nome,estrategia,tipo_suplemento,estacao,unidade_dose,dose,peso_saco,estoque_id) values(sup,a,'Concentrado próprio QA','c05','concentrado','ambas','pct',0.5,1,r);
 insert into public.planos_suplementacao(id,fazenda_id,lote_id,suplemento_id,inicio,dias,cabecas,peso_referencia,produto_snapshot) values(p1,a,l1,sup,d-1,30,150,300,'{}'),(p2,a,l2,sup,d-1,30,20,500,'{}');
 insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas,destino_custo_venda) values(c1,a,p1,d,225,150,'venda'),(c2,a,p2,d,100,20,'outra_receita');
 if not exists(select 1 from public.consumos_suplementacao where id=c1 and receita_racao_id=rec and estoque_id=r and lote_id=l1 and custo_kg=2.8835 and custo_total=648.79 and destino_custo_venda='venda') or not exists(select 1 from public.consumos_suplementacao where id=c2 and receita_racao_id=rec and lote_id=l2 and custo_total=288.35 and destino_custo_venda='outra_receita') then raise exception 'Custo ou vínculo incorreto';end if;
 begin insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas) values(gen_random_uuid(),a,p1,d,10,150);raise exception 'Aceitou duplicidade';exception when unique_violation then rej:=rej+1;end;
 begin insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas) values(gen_random_uuid(),a,p1,d-1,10,150);raise exception 'Aceitou retroativo';exception when invalid_parameter_value then rej:=rej+1;end;
 begin insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas) values(gen_random_uuid(),a,p1,d,10000,150);raise exception 'Aceitou saldo insuficiente';exception when raise_exception then if sqlerrm not like 'Estoque insuficiente%' then raise;end if;rej:=rej+1;end;
 if rej<>3 or (select quantidade_atual from public.estoque where id=r)<>765 or (select count(*) from public.movimentacoes_estoque where fazenda_id=a)<>6 or (select count(*) from public.transacoes where fazenda_id=a)<>0 or (select sum(custo_total) from public.consumos_suplementacao where fazenda_id=a)<>937.14 then raise exception 'Baixa duplicada ou custo incorreto';end if;
 perform set_config('qa.distribuicao.receita',rec::text,true);
end $qa$;
do $backup$
declare a uuid:='f0000000-0000-4000-8000-000000000311'; b jsonb; rec text:=current_setting('qa.distribuicao.receita'); n int;
begin
 b:=public.exportar_dados_fazenda(a);
 select count(*) into n from jsonb_array_elements(b->'dados'->'consumos_suplementacao') j where j->>'receita_racao_id'=rec;
 if (b->'contagens'->>'consumos_suplementacao')::int is distinct from 2 or n<>2 then raise exception 'Backup incompleto: contagem %, vínculos %',b->'contagens'->>'consumos_suplementacao',n;end if;
 perform set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000302',true);
 if exists(select 1 from public.consumos_suplementacao where fazenda_id=a) then raise exception 'Vazamento';end if;
 perform set_config('qa.distribuicao',jsonb_build_object('lotes',2,'kg_consumidos',325,'saldo_kg',765,'custo_recria',648.79,'custo_leite',288.35,'custo_total',937.14,'novas_despesas',0,'rejeicoes',3,'isolamento',true,'backup',true)::text,true);
end $backup$;
select current_setting('qa.distribuicao') as resultado_distribuicao;
