-- Executar após qa-central-fiscal.sql, no mesmo BEGIN/ROLLBACK.
do $stock$
declare a uuid:='f0000000-0000-4000-8000-000000000111'; b uuid:='f0000000-0000-4000-8000-000000000112'; c uuid:='f0000000-0000-4000-8000-000000000121';
 s uuid:='f0000000-0000-4000-8000-000000000131'; l uuid:='f0000000-0000-4000-8000-000000000132'; ext uuid:='f0000000-0000-4000-8000-000000000133'; emptycost uuid:='f0000000-0000-4000-8000-000000000134'; t1 uuid;t2 uuid;service uuid; soy uuid; res jsonb; rejected int:=0; initial_count int; initial_sum numeric; n uuid; grams uuid; data jsonb;
begin
 select count(*),sum(valor) into initial_count,initial_sum from public.transacoes where fazenda_id=a;
 insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values(s,a,'Milho QA','kg',100,2),(l,a,'Líquido QA','L',0,0),(emptycost,a,'Saldo sem custo QA','kg',10,0);
 select transacao_id into t1 from public.itens_nota_fiscal where fazenda_id=a and descricao='Milho QA';
 select transacao_id into t2 from public.itens_nota_fiscal where fazenda_id=a and descricao='Milho XML QA';
 select transacao_id into service from public.itens_nota_fiscal where fazenda_id=a and descricao='Recibo de serviço QA' order by id limit 1;
 select transacao_id into soy from public.itens_nota_fiscal where fazenda_id=a and descricao='Soja QA';
 if t1 is null or t2 is null or service is null or soy is null then raise exception 'Fixtures ausentes';end if;
 begin perform public.receber_compra_estoque(a,t1,l,100,'2026-12-02');raise exception 'Unidades incompatíveis aceitas';exception when invalid_parameter_value then rejected:=rejected+1;end;
 begin perform public.receber_compra_estoque(a,t1,s,50,'2026-12-02');raise exception 'Recebimento parcial aceito';exception when invalid_parameter_value then rejected:=rejected+1;end;
 begin perform public.receber_compra_estoque(a,t1,emptycost,100,'2026-12-02');raise exception 'Saldo sem custo aceito';exception when invalid_parameter_value then rejected:=rejected+1;end;
 begin perform public.receber_compra_estoque(a,t1,ext,100,'2026-12-02');raise exception 'Estoque inexistente aceito';exception when insufficient_privilege then rejected:=rejected+1;end;
 begin perform public.receber_compra_estoque(b,t1,s,100,'2026-12-02');raise exception 'Fazenda externa aceita';exception when insufficient_privilege then rejected:=rejected+1;end;
 begin perform public.receber_compra_estoque(a,service,s,1,'2026-12-02');raise exception 'Serviço sem quantidade aceito';exception when invalid_parameter_value then rejected:=rejected+1;end;
 res:=public.receber_compra_estoque(a,t1,s,100,'2026-12-02');
 if (res->>'saldo')::numeric<>200 or (res->>'custo_medio')::numeric<>1.85 then raise exception 'Custo foto divergente';end if;
 res:=public.receber_compra_estoque(a,t2,s,500,'2026-12-03');
 if (res->>'saldo')::numeric<>700 or (res->>'custo_medio')::numeric<>1.7429 then raise exception 'Custo XML divergente';end if;
 begin perform public.receber_compra_estoque(a,t2,s,500,'2026-12-03');raise exception 'Recebimento duplicado aceito';exception when unique_violation then rejected:=rejected+1;end;
 begin perform public.receber_compra_estoque(a,soy,s,20,'2026-12-02');raise exception 'Data retroativa aceita';exception when invalid_parameter_value then rejected:=rejected+1;end;
 if rejected<>8 or (select count(*) from public.transacoes where fazenda_id=a)<>initial_count or (select sum(valor) from public.transacoes where fazenda_id=a)<>initial_sum or (select count(*) from public.movimentacoes_estoque where fazenda_id=a)<>2 or (select sum(valor_total) from public.movimentacoes_estoque where fazenda_id=a)<>1020 then raise exception 'Duplicidade financeira ou estoque incorreto';end if;
 if (select quantidade_atual from public.estoque where id=s)<>700 or (select custo_medio from public.estoque where id=s)<>1.7429 then raise exception 'Saldo incorreto';end if;
 data:=public.exportar_dados_fazenda(a);
 if (data->'contagens'->>'movimentacoes_estoque')::int<>2 then raise exception 'Recebimentos ausentes do backup';end if;
 -- Teste de conversão exata com nota em gramas (sem alterar compras anteriores).
 n:=public.registrar_nota_fiscal(a,null,repeat('7',64),null,'QA gramas',null,'2026-12-01',null,null,'pendente',2000,jsonb_build_array(jsonb_build_object('descricao','Milho gramas QA','categoria','Ração','centro_custo_id',c,'valor_centavos',2000,'destino','venda','quantidade',10000,'unidade','g')));
 select transacao_id into grams from public.itens_nota_fiscal where nota_id=n;
 res:=public.receber_compra_estoque(a,grams,s,10,'2026-12-04');
 if (res->>'saldo')::numeric<>710 or (select count(*) from public.transacoes where fazenda_id=a)<>initial_count+1 then raise exception 'Conversão ou despesa duplicada';end if;
 perform set_config('qa.fiscal.stock',jsonb_build_object('saldo_apos_foto_xml',700,'custo_medio_apos_foto_xml',1.7429,'entradas_foto_xml',2,'valor_recebido',1020,'bloqueios',rejected,'despesas_adicionais_recebimento',0,'conversao_gramas',true,'saldo_final',710,'backup',true)::text,true);
end $stock$;
select current_setting('qa.fiscal.stock') as resultado_estoque;
