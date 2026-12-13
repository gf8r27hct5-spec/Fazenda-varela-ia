-- PROTÓTIPO. Executar após prototipo-central-fiscal-nao-aplicar.sql, somente em BEGIN/ROLLBACK.
-- Mantém o RPC legado para compras por foto não vinculadas. Para documentos digitais,
-- o recebimento integral utiliza a quantidade original e unidades metricamente equivalentes.
create or replace function public.receber_compra_estoque(p_fazenda uuid,p_transacao uuid,p_estoque uuid,p_quantidade numeric,p_data date)
returns jsonb language plpgsql security invoker set search_path='' as $function$
declare t public.transacoes%rowtype; s public.estoque%rowtype; i public.itens_nota_fiscal%rowtype; n public.notas_fiscais%rowtype; digital boolean; novo_custo numeric; novo_saldo numeric; u1 text; u2 text; g1 text; g2 text; fator1 numeric; fator2 numeric; esperado numeric;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível' using errcode='42501'; end if;
 if p_quantidade is null or p_quantidade::text in ('NaN','Infinity','-Infinity') or p_quantidade<=0 or p_quantidade>100000000 or round(p_quantidade,3)<>p_quantidade or p_data is null or p_data>(now() at time zone 'America/Belem')::date then raise exception 'Quantidade ou data inválida' using errcode='22023'; end if;
 select * into t from public.transacoes where id=p_transacao and fazenda_id=p_fazenda for update;
 if not found or t.tipo<>'despesa' or t.origem not in ('foto','importacao') or t.status not in ('pago','pendente') or t.valor<=0 or p_data<t.data_competencia then raise exception 'Compra indisponível ou data anterior à compra' using errcode='22023'; end if;
 if exists(select 1 from public.movimentacoes_estoque where transacao_id=p_transacao) then raise exception 'Compra já recebida no estoque' using errcode='23505'; end if;
 select * into i from public.itens_nota_fiscal where fazenda_id=p_fazenda and transacao_id=p_transacao;
 digital:=found;
 if not digital and t.origem<>'foto' then raise exception 'Importação sem documento vinculado' using errcode='22023'; end if;
 select * into s from public.estoque where id=p_estoque and fazenda_id=p_fazenda and ativo=true for update;
 if not found then raise exception 'Item indisponível' using errcode='42501'; end if;
 if s.quantidade_atual>0 and coalesce(s.custo_medio,0)<=0 then raise exception 'Informe o custo médio do saldo anterior antes de receber' using errcode='22023'; end if;
 if digital then
  select * into n from public.notas_fiscais where fazenda_id=p_fazenda and id=i.nota_id;
  if not found or t.valor*100<>i.valor_centavos or t.data_competencia<>n.data_emissao or p_data<n.data_emissao or (n.origem in ('xml','offline'))<>(t.origem='importacao') then raise exception 'Documento ou valor original divergente' using errcode='22023'; end if;
  if i.quantidade is null or i.quantidade<=0 or i.unidade is null then raise exception 'Quantidade ou unidade original não informada' using errcode='22023'; end if;
  u1:=lower(btrim(i.unidade));u2:=lower(btrim(s.unidade));
  g1:=case when u1 in ('kg','quilo','quilos','quilograma','quilogramas','g','grama','gramas') then 'massa' when u1 in ('l','litro','litros','ml','mililitro','mililitros') then 'volume' when u1 in ('un','und','unidade','unidades') then 'unidade' end;
  g2:=case when u2 in ('kg','quilo','quilos','quilograma','quilogramas','g','grama','gramas') then 'massa' when u2 in ('l','litro','litros','ml','mililitro','mililitros') then 'volume' when u2 in ('un','und','unidade','unidades') then 'unidade' end;
  if g1 is null or g2 is null or g1<>g2 then raise exception 'Unidade incompatível ou embalagem sem conversão cadastrada' using errcode='22023'; end if;
  fator1:=case when u1 in ('g','grama','gramas','ml','mililitro','mililitros') then 0.001 else 1 end;
  fator2:=case when u2 in ('g','grama','gramas','ml','mililitro','mililitros') then 0.001 else 1 end;
  esperado:=i.quantidade*fator1/fator2;
  if esperado<>p_quantidade then raise exception 'Quantidade diferente do recebimento integral da nota' using errcode='22023'; end if;
  if exists(select 1 from public.movimentacoes_estoque m where m.fazenda_id=p_fazenda and m.estoque_id=p_estoque and m.data_movimentacao>p_data) then raise exception 'Data anterior a movimento de estoque já registrado' using errcode='22023'; end if;
 end if;
 novo_saldo:=s.quantidade_atual+p_quantidade;
 novo_custo:=round((s.quantidade_atual*coalesce(s.custo_medio,0)+t.valor)/novo_saldo,4);
 insert into public.movimentacoes_estoque(fazenda_id,estoque_id,transacao_id,tipo,quantidade,valor_total,data_movimentacao,motivo) values(p_fazenda,p_estoque,p_transacao,'entrada',p_quantidade,t.valor,p_data,case when digital then 'Recebimento integral de documento digital' else 'Compra recebida a partir do financeiro' end);
 update public.estoque set quantidade_atual=novo_saldo,custo_medio=novo_custo where id=p_estoque and fazenda_id=p_fazenda;
 return jsonb_build_object('saldo',novo_saldo,'custo_medio',novo_custo);
end;
$function$;
revoke all on function public.receber_compra_estoque(uuid,uuid,uuid,numeric,date) from public,anon;
grant execute on function public.receber_compra_estoque(uuid,uuid,uuid,numeric,date) to authenticated;
