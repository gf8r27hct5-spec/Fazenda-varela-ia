-- Executar após QA central e de estoque, após aplicar o protótipo de embalagem na transação descartável.
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000101',true);
do $package$
declare a uuid:='f0000000-0000-4000-8000-000000000111'; b uuid:='f0000000-0000-4000-8000-000000000112'; c uuid:='f0000000-0000-4000-8000-000000000121'; s uuid:='f0000000-0000-4000-8000-000000000131'; l uuid:='f0000000-0000-4000-8000-000000000132'; r50 uuid; r25 uuid; wrong uuid; n uuid; t uuid; res jsonb; oldqty numeric; oldcost numeric; oldcount int; oldsum numeric; rejected int:=0; backup jsonb;
begin
 insert into public.conversoes_embalagem_fiscal(fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator) values(a,s,'milho qa saco','sc','kg',50) returning id into r50;
 insert into public.conversoes_embalagem_fiscal(fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator) values(a,s,'milho qa saco','sc','kg',25) returning id into r25;
 insert into public.conversoes_embalagem_fiscal(fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator) values(a,s,'outro insumo','sc','kg',50) returning id into wrong;
 begin insert into public.conversoes_embalagem_fiscal(fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator) values(a,s,'milho qa saco','sc','kg',0);raise exception 'Aceitou fator zero';exception when check_violation then rejected:=rejected+1;end;
 begin insert into public.conversoes_embalagem_fiscal(fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator) values(a,s,'milho qa saco','sc','kg',50);raise exception 'Aceitou cadastro duplicado';exception when unique_violation then rejected:=rejected+1;end;
 begin insert into public.conversoes_embalagem_fiscal(fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator) values(a,s,'milho qa saco','sc','l',50);raise exception 'Aceitou unidade de estoque divergente';exception when insufficient_privilege then rejected:=rejected+1;end;
 begin update public.conversoes_embalagem_fiscal set fator=60 where id=r50;raise exception 'Aceitou editar regra';exception when insufficient_privilege then rejected:=rejected+1;end;
 begin delete from public.conversoes_embalagem_fiscal where id=r50;raise exception 'Aceitou excluir regra';exception when insufficient_privilege then rejected:=rejected+1;end;
 n:=public.registrar_nota_fiscal(a,null,repeat('6',64),null,'QA embalagem',null,'2026-12-01',null,null,'pendente',85000,jsonb_build_array(jsonb_build_object('descricao','Milho QA saco','categoria','Ração','centro_custo_id',c,'valor_centavos',85000,'destino','venda','quantidade',10,'unidade','SC')));
 select transacao_id into t from public.itens_nota_fiscal where nota_id=n;
 select quantidade_atual,custo_medio into oldqty,oldcost from public.estoque where id=s;
 select count(*),sum(valor) into oldcount,oldsum from public.transacoes where fazenda_id=a;
 begin perform public.receber_compra_estoque(a,t,s,500,'2026-12-05');raise exception 'Aceitou embalagem sem regra';exception when invalid_parameter_value then rejected:=rejected+1;end;
 begin perform public.receber_compra_estoque_embalagem(a,t,s,500,'2026-12-05',r25);raise exception 'Aceitou quantidade incorreta';exception when invalid_parameter_value then rejected:=rejected+1;end;
 begin perform public.receber_compra_estoque_embalagem(a,t,s,500,'2026-12-05',wrong);raise exception 'Aceitou regra de outro produto';exception when invalid_parameter_value then rejected:=rejected+1;end;
 begin perform public.receber_compra_estoque_embalagem(a,t,l,500,'2026-12-05',r50);raise exception 'Aceitou regra de outro estoque';exception when insufficient_privilege then rejected:=rejected+1;end;
 res:=public.receber_compra_estoque_embalagem(a,t,s,500,'2026-12-05',r50);
 if (res->>'saldo')::numeric<>oldqty+500 or (res->>'custo_medio')::numeric<>round((oldqty*oldcost+850)/(oldqty+500),4) then raise exception 'Custo embalagem incorreto';end if;
 if not exists(select 1 from public.movimentacoes_estoque where transacao_id=t and conversao_embalagem_id=r50 and quantidade=500 and valor_total=850) then raise exception 'Vínculo da conversão ausente';end if;
 begin perform public.receber_compra_estoque_embalagem(a,t,s,250,'2026-12-05',r25);raise exception 'Aceitou segundo recebimento';exception when unique_violation then rejected:=rejected+1;end;
 if rejected<>10 or (select count(*) from public.transacoes where fazenda_id=a)<>oldcount or (select sum(valor) from public.transacoes where fazenda_id=a)<>oldsum then raise exception 'Rejeições ou financeiro incorretos';end if;
 backup:=public.exportar_dados_fazenda(a);
 if (backup->'contagens'->>'conversoes_embalagem_fiscal')::int<>3 or (select count(*) from jsonb_object_keys(backup->'dados'))<>35 then raise exception 'Backup de conversões incorreto';end if;
 perform set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000102',true);
 if exists(select 1 from public.conversoes_embalagem_fiscal) then raise exception 'Vazamento de regra';end if;
 perform set_config('qa.fiscal.packages',jsonb_build_object('sacos',10,'kg_por_saco',50,'kg_recebidos',500,'valor',850,'preco_kg',1.7,'regras',3,'rejeicoes',rejected,'despesas_adicionais',0,'backup_tabelas',35,'isolamento',true)::text,true);
end $package$;
select current_setting('qa.fiscal.packages') as resultado_embalagens;
