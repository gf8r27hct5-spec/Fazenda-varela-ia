-- Após QA distribuição, estorno de fabricação e proteção, dentro de BEGIN/ROLLBACK.
reset role;set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000301',true);
do $qa$
declare a uuid:='f0000000-0000-4000-8000-000000000311'; b uuid:='f0000000-0000-4000-8000-000000000312'; s uuid:='f0000000-0000-4000-8000-000000000334'; l uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); sup uuid; c uuid:=gen_random_uuid(); c2 uuid:=gen_random_uuid(); c3 uuid:=gen_random_uuid(); rev uuid:=gen_random_uuid(); oldc uuid; oldqty numeric; oldcost numeric; d date:=(now() at time zone 'America/Belem')::date; reason text:='Registro de consumo equivocado'; rej int:=0; backup jsonb;
begin
 select id into sup from public.suplementos where fazenda_id=a and estoque_id=s;
 select id into oldc from public.consumos_suplementacao where fazenda_id=a order by id limit 1;
 insert into public.lotes(id,fazenda_id,nome,sistema) values(l,a,'QA estorno consumo','corte');
 insert into public.planos_suplementacao(id,fazenda_id,lote_id,suplemento_id,inicio,dias,cabecas,peso_referencia,produto_snapshot) values(p,a,l,sup,d,30,10,300,'{}');
 select quantidade_atual,custo_medio into oldqty,oldcost from public.estoque where id=s;
 insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas,destino_custo_venda) values(c,a,p,d,15,10,'venda');
 begin perform public.estornar_consumo_suplemento(a,gen_random_uuid(),oldc,reason);raise exception 'Aceitou sem snapshot';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.estornar_consumo_suplemento(b,gen_random_uuid(),c,reason);raise exception 'Aceitou fazenda externa';exception when insufficient_privilege then rej:=rej+1;end;
 perform public.estornar_consumo_suplemento(a,rev,c,reason);
 perform public.estornar_consumo_suplemento(a,rev,c,reason);
 if (select quantidade_atual from public.estoque where id=s)<>oldqty or (select custo_medio from public.estoque where id=s) is distinct from oldcost or exists(select 1 from public.consumos_suplementacao_validos where id=c) or not exists(select 1 from public.consumos_suplementacao where id=c and estornado_em is not null) then raise exception 'Estorno não restaurou saldo';end if;
 begin perform public.estornar_consumo_suplemento(a,gen_random_uuid(),c,reason);raise exception 'Aceitou segundo estorno';exception when unique_violation then rej:=rej+1;end;
 begin insert into public.revisoes_destino_alimentacao(fazenda_id,consumo_id,versao_anterior,destino_novo,justificativa) values(a,c,0,'fora_venda','Revisão após estorno');raise exception 'Aceitou revisão de estornado';exception when invalid_parameter_value then rej:=rej+1;end;
 begin update public.consumos_suplementacao set estornado_em=null where id=c;raise exception 'Aceitou desmarcar';exception when insufficient_privilege then rej:=rej+1;end;
 insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas,destino_custo_venda) values(c2,a,p,d,12,10,'venda');
 begin insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas) values(c3,a,p,d,1,10);raise exception 'Aceitou duplicado ativo';exception when unique_violation then rej:=rej+1;end;
 insert into public.revisoes_destino_alimentacao(fazenda_id,consumo_id,versao_anterior,destino_novo,justificativa) values(a,c2,0,'fora_venda','Revisão impede estorno');
 begin perform public.estornar_consumo_suplemento(a,gen_random_uuid(),c2,reason);raise exception 'Aceitou consumo revisado';exception when invalid_parameter_value then rej:=rej+1;end;
 if rej<>7 or (select quantidade_atual from public.estoque where id=s)<>oldqty-12 or (select count(*) from public.consumos_suplementacao_validos where lote_id=l)<>1 or (select count(*) from public.transacoes where fazenda_id=a)<>0 then raise exception 'Consumo válido ou saldo divergente';end if;
 backup:=public.exportar_dados_fazenda(a);
 if (select count(*) from jsonb_object_keys(backup->'dados'))<>46 or (backup->'contagens'->>'estornos_consumo_suplemento')::int<>1 then raise exception 'Backup divergente';end if;
 perform set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000302',true);
 if exists(select 1 from public.estornos_consumo_suplemento) or exists(select 1 from public.consumos_suplementacao_validos where fazenda_id=a) then raise exception 'Vazamento';end if;
 perform set_config('qa.estorno_consumo',jsonb_build_object('kg_restaurados',15,'consumo_corrigido_kg',12,'rejeicoes',rej,'registro_original_preservado',true,'idempotencia',true,'isolamento',true,'backup_tabelas',46,'novas_despesas',0)::text,true);
end $qa$;
select current_setting('qa.estorno_consumo') as resultado_estorno_consumo;
