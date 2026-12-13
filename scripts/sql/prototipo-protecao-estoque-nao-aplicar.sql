-- PROTÓTIPO após distribuição. Não aplicar sem migração coordenada e homologação.
-- RPC privado com validação explícita de proprietário; wrapper mantém contrato da aplicação.
create or replace function private.receber_compra_estoque_embalagem(p_fazenda uuid,p_transacao uuid,p_estoque uuid,p_quantidade numeric,p_data date,p_conversao uuid)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare t public.transacoes%rowtype; s public.estoque%rowtype; i public.itens_nota_fiscal%rowtype; n public.notas_fiscais%rowtype; digital boolean; novo_custo numeric; novo_saldo numeric; u1 text; u2 text; g1 text; g2 text; fator1 numeric; fator2 numeric; esperado numeric; conv public.conversoes_embalagem_fiscal%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível' using errcode='42501'; end if;
 if p_quantidade is null or p_quantidade::text in ('NaN','Infinity','-Infinity') or p_quantidade<=0 or p_quantidade>100000000 or round(p_quantidade,3)<>p_quantidade or p_data is null or p_data>(now() at time zone 'America/Belem')::date then raise exception 'Quantidade ou data inválida' using errcode='22023'; end if;
 select * into t from public.transacoes where id=p_transacao and fazenda_id=p_fazenda for update;
 if not found or t.tipo<>'despesa' or t.origem not in ('foto','importacao') or t.status not in ('pago','pendente') or t.valor<=0 or p_data<t.data_competencia then raise exception 'Compra indisponível ou data anterior à compra' using errcode='22023'; end if;
 if exists(select 1 from public.movimentacoes_estoque where transacao_id=p_transacao) then raise exception 'Compra já recebida no estoque' using errcode='23505'; end if;
 select * into i from public.itens_nota_fiscal where fazenda_id=p_fazenda and transacao_id=p_transacao;
 digital:=found;
 if p_conversao is not null and not digital then raise exception 'Conversão exige documento digital' using errcode='22023'; end if;
 if not digital and t.origem<>'foto' then raise exception 'Importação sem documento vinculado' using errcode='22023'; end if;
 select * into s from public.estoque where id=p_estoque and fazenda_id=p_fazenda and ativo=true for update;
 if not found then raise exception 'Item indisponível' using errcode='42501'; end if;
 if s.quantidade_atual>0 and coalesce(s.custo_medio,0)<=0 then raise exception 'Informe o custo médio do saldo anterior antes de receber' using errcode='22023'; end if;
 if digital then
  select * into n from public.notas_fiscais where fazenda_id=p_fazenda and id=i.nota_id;
  if not found or t.valor*100<>i.valor_centavos or t.data_competencia<>n.data_emissao or p_data<n.data_emissao or (n.origem in ('xml','offline'))<>(t.origem='importacao') then raise exception 'Documento ou valor original divergente' using errcode='22023'; end if;
  if i.quantidade is null or i.quantidade<=0 or i.unidade is null then raise exception 'Quantidade ou unidade original não informada' using errcode='22023'; end if;
  u1:=lower(btrim(i.unidade));u2:=lower(btrim(s.unidade));
  if p_conversao is not null then
   select * into conv from public.conversoes_embalagem_fiscal where fazenda_id=p_fazenda and id=p_conversao and estoque_id=p_estoque;
   if not found then raise exception 'Conversão indisponível' using errcode='42501';end if;
   if conv.descricao_fiscal<>lower(btrim(i.descricao)) or conv.unidade_embalagem<>u1 or conv.unidade_estoque<>u2 then raise exception 'Conversão não corresponde ao produto ou unidade' using errcode='22023';end if;
   if i.quantidade<>trunc(i.quantidade) then raise exception 'Quantidade de embalagens precisa ser inteira' using errcode='22023';end if;
   esperado:=i.quantidade*conv.fator;
  else
  g1:=case when u1 in ('kg','quilo','quilos','quilograma','quilogramas','g','grama','gramas') then 'massa' when u1 in ('l','litro','litros','ml','mililitro','mililitros') then 'volume' when u1 in ('un','und','unidade','unidades') then 'unidade' end;
  g2:=case when u2 in ('kg','quilo','quilos','quilograma','quilogramas','g','grama','gramas') then 'massa' when u2 in ('l','litro','litros','ml','mililitro','mililitros') then 'volume' when u2 in ('un','und','unidade','unidades') then 'unidade' end;
  if g1 is null or g2 is null or g1<>g2 then raise exception 'Unidade incompatível ou embalagem sem conversão cadastrada' using errcode='22023'; end if;
  fator1:=case when u1 in ('g','grama','gramas','ml','mililitro','mililitros') then 0.001 else 1 end;
  fator2:=case when u2 in ('g','grama','gramas','ml','mililitro','mililitros') then 0.001 else 1 end;
  esperado:=i.quantidade*fator1/fator2;
  end if;
  if esperado<>p_quantidade then raise exception 'Quantidade diferente do recebimento integral da nota' using errcode='22023'; end if;
  if exists(select 1 from public.movimentacoes_estoque m where m.fazenda_id=p_fazenda and m.estoque_id=p_estoque and m.data_movimentacao>p_data) then raise exception 'Data anterior a movimento de estoque já registrado' using errcode='22023'; end if;
 end if;
 novo_saldo:=s.quantidade_atual+p_quantidade;
 novo_custo:=round((s.quantidade_atual*coalesce(s.custo_medio,0)+t.valor)/novo_saldo,4);
 insert into public.movimentacoes_estoque(fazenda_id,estoque_id,transacao_id,tipo,quantidade,valor_total,data_movimentacao,motivo,conversao_embalagem_id) values(p_fazenda,p_estoque,p_transacao,'entrada',p_quantidade,t.valor,p_data,case when digital then 'Recebimento integral de documento digital' else 'Compra recebida a partir do financeiro' end,p_conversao);
 update public.estoque set quantidade_atual=novo_saldo,custo_medio=novo_custo where id=p_estoque and fazenda_id=p_fazenda;
 return jsonb_build_object('saldo',novo_saldo,'custo_medio',novo_custo);
end;
$function$;
revoke all on function private.receber_compra_estoque_embalagem(uuid,uuid,uuid,numeric,date,uuid) from public,anon,authenticated;
grant execute on function private.receber_compra_estoque_embalagem(uuid,uuid,uuid,numeric,date,uuid) to authenticated;
create or replace function public.receber_compra_estoque_embalagem(p_fazenda uuid,p_transacao uuid,p_estoque uuid,p_quantidade numeric,p_data date,p_conversao uuid)
returns jsonb language sql security invoker set search_path='' as $$select private.receber_compra_estoque_embalagem(p_fazenda,p_transacao,p_estoque,p_quantidade,p_data,p_conversao)$$;
revoke all on function public.receber_compra_estoque_embalagem(uuid,uuid,uuid,numeric,date,uuid) from public,anon,authenticated;
grant execute on function public.receber_compra_estoque_embalagem(uuid,uuid,uuid,numeric,date,uuid) to authenticated;
revoke all on function public.receber_compra_estoque(uuid,uuid,uuid,numeric,date) from public,anon,authenticated;
grant execute on function public.receber_compra_estoque(uuid,uuid,uuid,numeric,date) to authenticated;
-- Trigger existente valida usuário, proprietário, plano, estoque e bloqueia saldo. Executável apenas como trigger.
alter function private.registrar_consumo_suplemento() security definer;
revoke all on function private.registrar_consumo_suplemento() from public,anon,authenticated;
-- Cadastro inicial de estoque continua permitido, sujeito ao RLS original.
-- Nenhuma edição direta de saldo/custo, exclusão ou inserção de movimento.
revoke all on public.estoque,public.movimentacoes_estoque from public,anon,authenticated;
-- Revoga também eventuais concessões por coluna.
do $grants$ declare t text; cols text;begin
 foreach t in array array['estoque','movimentacoes_estoque'] loop
 select string_agg(quote_ident(column_name),',' order by ordinal_position) into cols from information_schema.columns where table_schema='public' and table_name=t;
 execute format('revoke select (%s),insert (%s),update (%s),references (%s) on public.%I from public,anon,authenticated',cols,cols,cols,cols,t);
 end loop;
end $grants$;
grant select,insert on public.estoque to authenticated;
grant select on public.movimentacoes_estoque to authenticated;
-- Preserva vínculo de movimentos com estoque e lote: arquivar em vez de apagar histórico.
alter table public.movimentacoes_estoque drop constraint movimentacoes_estoque_estoque_id_fkey;
alter table public.movimentacoes_estoque add constraint movimentacoes_estoque_estoque_id_fkey foreign key(fazenda_id,estoque_id) references public.estoque(fazenda_id,id) on delete restrict;
alter table public.movimentacoes_estoque drop constraint movimentacoes_estoque_lote_id_fkey;
alter table public.movimentacoes_estoque add constraint movimentacoes_estoque_lote_id_fkey foreign key(fazenda_id,lote_id) references public.lotes(fazenda_id,id) on delete restrict;
