-- Executar após QA distribuição, com as mesmas fazendas descartáveis e o protótipo de segurança.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000301',true);
do $qa$
declare a uuid:='f0000000-0000-4000-8000-000000000311'; b uuid:='f0000000-0000-4000-8000-000000000312'; m uuid:='f0000000-0000-4000-8000-000000000331'; r uuid:='f0000000-0000-4000-8000-000000000334'; v uuid; mid uuid; newstock uuid:=gen_random_uuid(); day date:=(now() at time zone 'America/Belem')::date; rej int:=0; oldqty numeric; oldcost numeric;
begin
 select versao_id,movimento_entrada_id into v,mid from public.fabricacoes_racao where fazenda_id=a;
 select quantidade_atual,custo_medio into oldqty,oldcost from public.estoque where id=r;
 begin update public.estoque set quantidade_atual=100000 where id=r;raise exception 'Saldo alterável';exception when insufficient_privilege then rej:=rej+1;end;
 begin update public.estoque set custo_medio=0 where id=r;raise exception 'Custo alterável';exception when insufficient_privilege then rej:=rej+1;end;
 begin update public.estoque set unidade='g' where id=m;raise exception 'Unidade alterável';exception when insufficient_privilege then rej:=rej+1;end;
 begin delete from public.estoque where id=r;raise exception 'Estoque removível';exception when insufficient_privilege then rej:=rej+1;end;
 begin insert into public.movimentacoes_estoque(fazenda_id,estoque_id,tipo,quantidade,valor_total,data_movimentacao,motivo) values(a,r,'entrada',100,1,day,'Movimento indevido');raise exception 'Entrada direta permitida';exception when insufficient_privilege then rej:=rej+1;end;
 begin update public.movimentacoes_estoque set valor_total=0 where id=mid;raise exception 'Movimento alterável';exception when insufficient_privilege then rej:=rej+1;end;
 begin delete from public.movimentacoes_estoque where id=mid;raise exception 'Movimento removível';exception when insufficient_privilege then rej:=rej+1;end;
 begin truncate public.movimentacoes_estoque;raise exception 'TRUNCATE permitido';exception when insufficient_privilege then rej:=rej+1;end;
 begin truncate public.estoque;raise exception 'TRUNCATE estoque permitido';exception when insufficient_privilege then rej:=rej+1;end;
 begin insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual) values(newstock,b,'Invasão QA','kg',0);raise exception 'Cadastro externo permitido';exception when insufficient_privilege then rej:=rej+1;end;
 insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values(newstock,a,'Cadastro legítimo QA','kg',0,0);
 if (select quantidade_atual from public.estoque where id=r)<>oldqty or (select custo_medio from public.estoque where id=r)<>oldcost then raise exception 'Saldo alterado';end if;
 perform public.fabricar_racao(a,gen_random_uuid(),v,r,100,100,day,'');
 if (select quantidade_atual from public.estoque where id=r)<>oldqty+100 then raise exception 'Fabricação bloqueada';end if;
 if rej<>10 then raise exception 'Rejeições incorretas';end if;
 perform set_config('qa.guard',jsonb_build_object('bloqueios',rej,'cadastro_legitimo',true,'fabricacao_preservada',true,'saldo_antes',oldqty,'saldo_depois',oldqty+100)::text,true);
end $qa$;
reset role;
do $priv$ begin
 if has_table_privilege('anon','public.estoque','TRUNCATE') or has_table_privilege('anon','public.movimentacoes_estoque','TRUNCATE') or has_table_privilege('authenticated','public.estoque','TRUNCATE') or has_table_privilege('authenticated','public.movimentacoes_estoque','TRUNCATE') or has_any_column_privilege('authenticated','public.estoque','UPDATE') or has_any_column_privilege('authenticated','public.movimentacoes_estoque','INSERT') or has_any_column_privilege('authenticated','public.movimentacoes_estoque','UPDATE') then raise exception 'Permissão residual';end if;
end $priv$;
select current_setting('qa.guard') as resultado_protecao;
reset role;set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000101',true);
do $receipt$
declare a uuid:='f0000000-0000-4000-8000-000000000111'; c uuid:='f0000000-0000-4000-8000-000000000121'; s uuid:='f0000000-0000-4000-8000-000000000131'; n uuid; t uuid; rule uuid; oldqty numeric; res jsonb; d date:=(now() at time zone 'America/Belem')::date;
begin
 select quantidade_atual into oldqty from public.estoque where id=s;
 n:=public.registrar_nota_fiscal(a,null,repeat('8',64),null,'QA após proteção',null,d,null,null,'pendente',17000,jsonb_build_array(jsonb_build_object('descricao','Milho QA saco','categoria','Ração','centro_custo_id',c,'valor_centavos',17000,'destino','venda','quantidade',2,'unidade','SC')));
 select transacao_id into t from public.itens_nota_fiscal where nota_id=n;
 select id into rule from public.conversoes_embalagem_fiscal where fazenda_id=a and estoque_id=s and fator=50;
 res:=public.receber_compra_estoque_embalagem(a,t,s,100,d,rule);
 if (res->>'saldo')::numeric<>oldqty+100 or not exists(select 1 from public.movimentacoes_estoque where transacao_id=t and quantidade=100) then raise exception 'Recebimento protegido falhou';end if;
end $receipt$;
reset role;set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000301',true);
do $consume$
declare a uuid:='f0000000-0000-4000-8000-000000000311'; r uuid:='f0000000-0000-4000-8000-000000000334'; l uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); sup uuid; cid uuid:=gen_random_uuid(); d date:=(now() at time zone 'America/Belem')::date; oldqty numeric;
begin
 select id into sup from public.suplementos where fazenda_id=a and estoque_id=r;
 insert into public.lotes(id,fazenda_id,nome,sistema) values(l,a,'QA consumo protegido','corte');
 insert into public.planos_suplementacao(id,fazenda_id,lote_id,suplemento_id,inicio,dias,cabecas,peso_referencia,produto_snapshot) values(p,a,l,sup,d,30,10,300,'{}');
 select quantidade_atual into oldqty from public.estoque where id=r;
 insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas,destino_custo_venda) values(cid,a,p,d,15,10,'venda');
 if (select quantidade_atual from public.estoque where id=r)<>oldqty-15 or not exists(select 1 from public.movimentacoes_estoque where id=cid and quantidade=15) then raise exception 'Consumo protegido falhou';end if;
end $consume$;
reset role;
select jsonb_build_object('seguranca',current_setting('qa.guard')::jsonb,'recebimento_preservado',true,'consumo_preservado',true,'anon_sem_truncate',true) as resultado_integrado;
