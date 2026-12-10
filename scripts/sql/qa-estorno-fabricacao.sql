-- Depois de QA de distribuição e proteção, em transação descartável.
reset role;set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000301',true);
do $qa$
declare a uuid:='f0000000-0000-4000-8000-000000000311'; b uuid:='f0000000-0000-4000-8000-000000000312'; dest uuid:='f0000000-0000-4000-8000-000000000334'; v uuid; oldfab uuid; batch uuid:=gen_random_uuid(); reversal uuid:=gen_random_uuid(); batch2 uuid:=gen_random_uuid(); batch3 uuid:=gen_random_uuid(); batch4 uuid:=gen_random_uuid(); reason text:='Registro equivocado de produção'; d date:=(now() at time zone 'America/Belem')::date; before_rows jsonb; after_rows jsonb; backup jsonb; rej int:=0; oldcount int;
begin
 select id,versao_id into oldfab,v from public.fabricacoes_racao where fazenda_id=a order by criado_em,id limit 1;
 select jsonb_agg(jsonb_build_array(id,quantidade_atual,custo_medio) order by id) into before_rows from public.estoque where fazenda_id=a;
 select count(*) into oldcount from public.movimentacoes_estoque where fazenda_id=a;
 perform public.fabricar_racao(a,batch,v,dest,100,99,d,'Perda medida de 1 kg');
 if (select count(*) from public.saldos_fabricacao_racao where fabricacao_id=batch)<>4 then raise exception 'Snapshots ausentes';end if;
 begin perform public.estornar_fabricacao_racao(a,gen_random_uuid(),batch,'curto');raise exception 'Aceitou motivo curto';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.estornar_fabricacao_racao(b,gen_random_uuid(),batch,reason);raise exception 'Aceitou outra fazenda';exception when insufficient_privilege then rej:=rej+1;end;
 begin perform public.estornar_fabricacao_racao(a,gen_random_uuid(),oldfab,reason);raise exception 'Aceitou fabricação antiga sem snapshot';exception when invalid_parameter_value then rej:=rej+1;end;
 perform public.estornar_fabricacao_racao(a,reversal,batch,reason);
 perform public.estornar_fabricacao_racao(a,reversal,batch,reason);
 select jsonb_agg(jsonb_build_array(id,quantidade_atual,custo_medio) order by id) into after_rows from public.estoque where fazenda_id=a;
 if before_rows is distinct from after_rows or (select count(*) from public.movimentacoes_estoque where fazenda_id=a)<>oldcount+8 or (select count(*) from public.itens_estorno_fabricacao_racao where estorno_id=reversal)<>4 or (select count(*) from public.estornos_fabricacao_racao where id=reversal)<>1 then raise exception 'Restituição exata ou idempotência falhou';end if;
 begin perform public.estornar_fabricacao_racao(a,gen_random_uuid(),batch,reason);raise exception 'Aceitou segundo estorno';exception when unique_violation then rej:=rej+1;end;
 begin perform public.salvar_custeio_fabricacao(a,gen_random_uuid(),batch,null,null,null,'[]');raise exception 'Custeou fabricação estornada';exception when invalid_parameter_value then rej:=rej+1;end;
 begin update public.estornos_fabricacao_racao set motivo='Alteração indevida' where id=reversal;raise exception 'Aceitou editar estorno';exception when insufficient_privilege then rej:=rej+1;end;
 begin delete from public.saldos_fabricacao_racao where fabricacao_id=batch;raise exception 'Aceitou apagar snapshots';exception when insufficient_privilege then rej:=rej+1;end;
 perform public.fabricar_racao(a,batch2,v,dest,100,100,d,'');
 perform public.fabricar_racao(a,batch3,v,dest,100,100,d,'');
 begin perform public.estornar_fabricacao_racao(a,gen_random_uuid(),batch2,reason);raise exception 'Aceitou estoque movimentado';exception when invalid_parameter_value then rej:=rej+1;end;
 perform public.estornar_fabricacao_racao(a,gen_random_uuid(),batch3,reason);
 begin perform public.estornar_fabricacao_racao(a,gen_random_uuid(),batch2,reason);raise exception 'Aceitou saldo igual após outra operação';exception when invalid_parameter_value then rej:=rej+1;end;
 perform public.fabricar_racao(a,batch4,v,dest,100,100,d,'');
 perform public.salvar_custeio_fabricacao(a,gen_random_uuid(),batch4,null,null,null,'[]');
 begin perform public.estornar_fabricacao_racao(a,gen_random_uuid(),batch4,reason);raise exception 'Aceitou custeio vinculado';exception when invalid_parameter_value then rej:=rej+1;end;
 if rej<>10 or (select count(*) from public.transacoes where fazenda_id=a)<>0 then raise exception 'Bloqueios ou despesas incorretos';end if;
 backup:=public.exportar_dados_fazenda(a);
 if (select count(*) from jsonb_object_keys(backup->'dados'))<>45 or (backup->'contagens'->>'estornos_fabricacao_racao')::int<>2 then raise exception 'Backup incorreto';end if;
 perform set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000302',true);
 if exists(select 1 from public.estornos_fabricacao_racao) or exists(select 1 from public.saldos_fabricacao_racao) then raise exception 'Vazamento';end if;
 perform set_config('qa.estorno',jsonb_build_object('rejeicoes',rej,'estoques_restaurados',4,'movimentos_compensatorios',4,'custo_anterior_exato',true,'idempotencia',true,'bloqueio_apos_movimento',true,'backup_tabelas',45,'novas_despesas',0,'isolamento',true)::text,true);
end $qa$;
select current_setting('qa.estorno') as resultado_estorno;
