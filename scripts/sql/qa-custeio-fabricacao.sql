-- Após QA de fabricação, ainda na mesma transação.
reset role;
insert into public.centros_custo(id,fazenda_id,nome) values ('f0000000-0000-4000-8000-000000000341','f0000000-0000-4000-8000-000000000311','QA fábrica'),('f0000000-0000-4000-8000-000000000342','f0000000-0000-4000-8000-000000000312','QA externo');
insert into public.transacoes(id,fazenda_id,centro_custo_id,tipo,categoria,descricao,valor,data_competencia,status,origem) values
('f0000000-0000-4000-8000-000000000351','f0000000-0000-4000-8000-000000000311','f0000000-0000-4000-8000-000000000341','despesa','Energia','Energia QA',200,current_date,'pendente','manual'),
('f0000000-0000-4000-8000-000000000352','f0000000-0000-4000-8000-000000000311','f0000000-0000-4000-8000-000000000341','despesa','Mão de obra','Mão de obra QA',100,current_date,'pendente','manual'),
('f0000000-0000-4000-8000-000000000353','f0000000-0000-4000-8000-000000000312','f0000000-0000-4000-8000-000000000342','despesa','Energia','Externa QA',100,current_date,'pendente','manual');
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000301',true);
do $qa$
declare a uuid:='f0000000-0000-4000-8000-000000000311'; b uuid:='f0000000-0000-4000-8000-000000000312'; en uuid:='f0000000-0000-4000-8000-000000000351'; labor uuid:='f0000000-0000-4000-8000-000000000352'; ext uuid:='f0000000-0000-4000-8000-000000000353'; dest uuid:='f0000000-0000-4000-8000-000000000334'; fab uuid; second uuid:=gen_random_uuid(); v uuid; cid uuid:=gen_random_uuid(); cid2 uuid:=gen_random_uuid(); d date:=(now() at time zone 'America/Belem')::date; items jsonb; energy jsonb; rej int:=0; backup jsonb;
begin
 select id,versao_id into fab,v from public.fabricacoes_racao where fazenda_id=a;
 energy:=jsonb_build_object('categoria','energia','origem','financeiro','transacao_id',en,'valor',120,'descricao','Rateio energia QA');
 items:=jsonb_build_array(energy,jsonb_build_object('categoria','mao_obra','origem','financeiro','transacao_id',labor,'valor',80,'descricao','Rateio mão de obra QA'),jsonb_build_object('categoria','depreciacao','origem','estimativa','valor',50,'descricao','Depreciação calculada QA'));
 begin perform public.salvar_custeio_fabricacao(a,cid,fab,3.5,null,d,items);raise exception 'Aceitou referência incompleta';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.salvar_custeio_fabricacao(a,cid,fab,null,null,null,jsonb_build_array(energy,energy));raise exception 'Aceitou despesa duplicada';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.salvar_custeio_fabricacao(a,cid,fab,null,null,null,jsonb_build_array(jsonb_set(energy,'{transacao_id}',to_jsonb(ext))));raise exception 'Aceitou despesa externa';exception when insufficient_privilege then rej:=rej+1;end;
 begin perform public.salvar_custeio_fabricacao(b,cid,fab,null,null,null,items);raise exception 'Aceitou fazenda externa';exception when insufficient_privilege then rej:=rej+1;end;
 perform public.salvar_custeio_fabricacao(a,cid,fab,3.5,'Cotação QA mesma composição',d,items);
 if (select sum(valor) from public.itens_custeio_fabricacao_racao where custeio_id=cid)<>250 or (select sum(valor) from public.itens_custeio_fabricacao_racao where custeio_id=cid and origem='financeiro')<>200 then raise exception 'Rateio incorreto';end if;
 begin perform public.salvar_custeio_fabricacao(a,cid2,fab,null,null,null,items);raise exception 'Aceitou segundo fechamento';exception when unique_violation then rej:=rej+1;end;
 begin update public.transacoes set valor=100 where id=en;raise exception 'Aceitou redução abaixo do rateio';exception when invalid_parameter_value then rej:=rej+1;end;
 begin update public.transacoes set status='cancelado' where id=en;raise exception 'Aceitou cancelamento';exception when invalid_parameter_value then rej:=rej+1;end;
 begin insert into public.movimentacoes_estoque(fazenda_id,estoque_id,transacao_id,tipo,quantidade,valor_total,data_movimentacao,motivo) values(a,dest,en,'entrada',1,200,d,'QA duplicidade');raise exception 'Aceitou dupla alocação';exception when invalid_parameter_value then rej:=rej+1;end;
 begin update public.itens_custeio_fabricacao_racao set valor=1 where custeio_id=cid;raise exception 'Aceitou alteração';exception when insufficient_privilege then rej:=rej+1;end;
 if (select count(*) from public.transacoes where fazenda_id=a)<>2 or (select sum(valor) from public.transacoes where fazenda_id=a)<>300 or (select custo_medio from public.estoque where id=dest)<>2.8835 or (select count(*) from public.movimentacoes_estoque where fazenda_id=a)<>4 then raise exception 'Custeio alterou caixa/estoque';end if;
 perform public.fabricar_racao(a,second,v,dest,100,100,d,'');
 begin perform public.salvar_custeio_fabricacao(a,cid2,second,null,null,null,jsonb_build_array(jsonb_set(energy,'{valor}','81'::jsonb)));raise exception 'Aceitou rateio acima do saldo';exception when invalid_parameter_value then rej:=rej+1;end;
 perform public.salvar_custeio_fabricacao(a,cid2,second,null,null,null,jsonb_build_array(jsonb_set(energy,'{valor}','80'::jsonb)));
 if rej<>10 or (select sum(valor) from public.itens_custeio_fabricacao_racao where transacao_id=en)<>200 then raise exception 'Rejeições ou saldo incorreto';end if;
 backup:=public.exportar_dados_fazenda(a);
 if (select count(*) from jsonb_object_keys(backup->'dados'))<>42 or (backup->'contagens'->>'itens_custeio_fabricacao_racao')::int<>4 then raise exception 'Backup incorreto';end if;
 perform set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000302',true);
 if exists(select 1 from public.custeios_fabricacao_racao) then raise exception 'Vazamento';end if;
 perform set_config('qa.custeio',jsonb_build_object('ingredientes',2893,'financeiro_rateado',200,'estimativa',50,'custo_gerencial',3143,'kg',990,'custo_gerencial_kg',round(3143::numeric/990,6),'preco_pronto_kg',3.5,'economia_estimada',322,'rejeicoes',rej,'despesas_novas',0,'rateio_energia_total',200,'backup_tabelas',42,'isolamento',true)::text,true);
end $qa$;
select current_setting('qa.custeio') as resultado_custeio;
