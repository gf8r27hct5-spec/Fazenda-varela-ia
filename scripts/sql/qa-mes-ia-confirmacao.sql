-- Run on the completed synthetic month, rolled back to keep the established totals.
savepoint qa_ia;
set local role authenticated;
do $qa$
declare f uuid:='10000000-0000-4000-8000-000000000001';c uuid:='30000000-0000-4000-8000-000000000001';d date:=(now() at time zone 'America/Belem')::date-29;draft uuid;other uuid;tx uuid;data jsonb;r jsonb;note jsonb;n bigint;
begin
 select count(*) into n from public.transacoes;
 data:=jsonb_build_object('tipo','despesa','data',d,'valor',4000,'descricao','Compra de concentrado por voz','pessoa','  FORNECEDOR  mensal QA ','centro_id',c,'destino_custo_venda','venda');
 draft:=public.criar_rascunho_ia(f,'voz','Compra de concentrado quatro mil reais',data);
 if (select count(*) from public.transacoes)<>n then raise exception 'Rascunho movimentou financeiro';end if;
 begin perform public.finalizar_registro_ia(draft,'confirmar',data);raise exception 'IA duplicou nota';exception when unique_violation then if sqlerrm<>'Possível duplicidade com documento fiscal' then raise;end if;end;
 if not exists(select 1 from public.registros_ia where id=draft and estado='pendente') then raise exception 'Conflito não preservou rascunho';end if;
 perform public.finalizar_registro_ia(draft,'cancelar','{}');
 begin perform public.finalizar_registro_ia(draft,'confirmar',data);raise exception 'Rascunho cancelado confirmado';exception when raise_exception then if sqlerrm<>'Rascunho expirado ou já finalizado' then raise;end if;end;
 data:=jsonb_build_object('tipo','despesa','data',d,'valor',321,'descricao','Compra fictícia distinta','pessoa','Fornecedor IA QA','centro_id',c,'destino_custo_venda','venda');
 draft:=public.criar_rascunho_ia(f,'texto','Despesa fictícia 321 reais',data);
 begin perform public.finalizar_registro_ia(draft,'confirmar',data||'{"tipo":"receita"}'::jsonb);raise exception 'Tipo de rascunho alterado';exception when invalid_parameter_value then if sqlerrm<>'Tipo diferente do rascunho' then raise;end if;end;
 if not exists(select 1 from public.registros_ia where id=draft and estado='pendente') then raise exception 'Rascunho modificado por tipo inválido';end if;
 tx:=public.finalizar_registro_ia(draft,'confirmar',data);
 if not exists(select 1 from public.transacoes where id=tx and origem='ia' and valor=321 and status='pago' and centro_custo_id=c) then raise exception 'Despesa IA não conciliada';end if;
 begin perform public.finalizar_registro_ia(draft,'confirmar',data);raise exception 'Confirmação repetida aceita';exception when raise_exception then if sqlerrm<>'Rascunho expirado ou já finalizado' then raise;end if;end;
 other:=public.criar_rascunho_ia(f,'voz','Repetição da despesa fictícia',data);
 begin perform public.finalizar_registro_ia(other,'confirmar',data);raise exception 'Novo rascunho duplicou despesa';exception when unique_violation then if sqlerrm<>'Possível duplicidade com despesa manual' then raise;end if;end;
 begin insert into public.transacoes(fazenda_id,tipo,valor,descricao,categoria,status,origem,data_competencia,fornecedor_cliente) values(f,'despesa',321,'Manual QA','Outros','pendente','manual',d,'Fornecedor IA QA');raise exception 'Manual duplicou IA';exception when unique_violation then null;end;
 note:=jsonb_build_object('modo_fiscal','sem_chave','chave',null,'fornecedor','Fornecedor IA QA','numero_documento','IA-QA-01','data_emissao',d,'status','pendente','vencimento',d+15,'pagamento',null,'total_centavos',32100,'itens',jsonb_build_array(jsonb_build_object('descricao','Compra fictícia','categoria','Outros','centro_custo_id',c,'destino','venda','valor_centavos',32100,'quantidade',1,'unidade','un')));
 r:=public.sincronizar_nota_offline(f,gen_random_uuid(),note);
 if r->>'motivo' is distinct from 'despesa_semelhante' then raise exception 'Nota duplicou IA: %',r;end if;
 if not exists(select 1 from jsonb_array_elements(public.conferir_compra_semelhante(f,d,32100,'Fornecedor IA QA')->'candidatos') x where x->>'id'=tx::text and x->>'origem'='ia') then raise exception 'Conferência omitiu IA';end if;
 begin perform public.criar_rascunho_ia('10000000-0000-4000-8000-000000000002','texto','Fazenda alheia',data);raise exception 'IA permitiu outra fazenda';exception when raise_exception then if sqlerrm<>'Acesso negado' then raise;end if;end;
 if (select count(*) from public.transacoes)<>n+1 then raise exception 'Total IA duplicado';end if;
end $qa$;
reset role;
rollback to savepoint qa_ia;
release savepoint qa_ia;
\echo AI_DRAFT_INTEGRATED_QA PASS confirmation, cancellation, duplicate receipt and manual expenses, ownership, withdrawal guard
