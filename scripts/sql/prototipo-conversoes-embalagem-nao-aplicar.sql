-- PROTÓTIPO: executar após os protótipos central fiscal e recebimento, somente em BEGIN/ROLLBACK.
-- Uma regra corresponde a um insumo, descrição fiscal e unidade explícita.
-- Diferentes tamanhos coexistem, nunca são escolhidos automaticamente.
create table public.conversoes_embalagem_fiscal(
 id uuid primary key default gen_random_uuid(),
 fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 estoque_id uuid not null,
 descricao_fiscal text not null check(descricao_fiscal=lower(btrim(descricao_fiscal)) and length(descricao_fiscal) between 1 and 180),
 unidade_embalagem text not null check(unidade_embalagem in ('sc','saco','sacos','cx','caixa','caixas','fd','fardo','fardos','pct','pacote','pacotes','bombona','bombonas','balde','baldes')),
 unidade_estoque text not null check(unidade_estoque in ('kg','quilo','quilos','quilograma','quilogramas','g','grama','gramas','l','litro','litros','ml','mililitro','mililitros','un','und','unidade','unidades')),
 fator numeric not null check(fator>0 and fator<=1000000 and round(fator,6)=fator),
 criado_por uuid not null default auth.uid(),
 criado_em timestamptz not null default now(),
 unique(fazenda_id,id),
 unique(fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator),
 foreign key(fazenda_id,estoque_id) references public.estoque(fazenda_id,id) on delete restrict
);
alter table public.conversoes_embalagem_fiscal enable row level security;
revoke all on public.conversoes_embalagem_fiscal from public,anon,authenticated;
grant select on public.conversoes_embalagem_fiscal to authenticated;
grant insert(fazenda_id,estoque_id,descricao_fiscal,unidade_embalagem,unidade_estoque,fator) on public.conversoes_embalagem_fiscal to authenticated;
create policy conversao_leitura_proprietario on public.conversoes_embalagem_fiscal for select to authenticated using(exists(select 1 from public.fazendas f where f.id=conversoes_embalagem_fiscal.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy conversao_insercao_proprietario on public.conversoes_embalagem_fiscal for insert to authenticated with check(criado_por=(select auth.uid()) and exists(select 1 from public.fazendas f where f.id=conversoes_embalagem_fiscal.fazenda_id and f.proprietario_id=(select auth.uid())) and exists(select 1 from public.estoque s where s.id=conversoes_embalagem_fiscal.estoque_id and s.fazenda_id=conversoes_embalagem_fiscal.fazenda_id and s.ativo and lower(btrim(s.unidade))=conversoes_embalagem_fiscal.unidade_estoque));
alter table public.movimentacoes_estoque add column conversao_embalagem_id uuid;
alter table public.movimentacoes_estoque add constraint mov_estoque_conversao_fiscal_fk foreign key(fazenda_id,conversao_embalagem_id) references public.conversoes_embalagem_fiscal(fazenda_id,id) on delete restrict;
create index mov_estoque_conversao_fiscal_idx on public.movimentacoes_estoque(fazenda_id,conversao_embalagem_id) where conversao_embalagem_id is not null;

create or replace function public.receber_compra_estoque_embalagem(p_fazenda uuid,p_transacao uuid,p_estoque uuid,p_quantidade numeric,p_data date,p_conversao uuid)
returns jsonb language plpgsql security invoker set search_path='' as $function$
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

revoke all on function public.receber_compra_estoque_embalagem(uuid,uuid,uuid,numeric,date,uuid) from public,anon,authenticated;
grant execute on function public.receber_compra_estoque_embalagem(uuid,uuid,uuid,numeric,date,uuid) to authenticated;
-- Mantém a assinatura de cinco parâmetros e a regra anterior sem conversão.
create or replace function public.receber_compra_estoque(p_fazenda uuid,p_transacao uuid,p_estoque uuid,p_quantidade numeric,p_data date)
returns jsonb language sql security invoker set search_path='' as $$
 select public.receber_compra_estoque_embalagem(p_fazenda,p_transacao,p_estoque,p_quantidade,p_data,null);
$$;
CREATE OR REPLACE FUNCTION public.exportar_dados_fazenda(p_fazenda uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare nome text; rows jsonb; dados jsonb:='{}'; contagens jsonb:='{}'; fazenda jsonb;
begin
 if auth.uid() is null then raise exception 'Autenticação obrigatória'; end if;
 select jsonb_build_object('id',f.id,'nome',f.nome,'cidade',f.cidade,'estado',f.estado,'moeda',f.moeda) into fazenda from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid();
 if fazenda is null then raise exception 'Fazenda indisponível'; end if;
 foreach nome in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao','historico_lotes_animais','fechamentos_recria','revisoes_destino_alimentacao','notas_fiscais','itens_nota_fiscal','conversoes_embalagem_fiscal'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]''::jsonb) from public.%I t where fazenda_id=$1',nome) into rows using p_fazenda;
  dados:=dados||jsonb_build_object(nome,rows);
  contagens:=contagens||jsonb_build_object(nome,jsonb_array_length(rows));
 end loop;
 return jsonb_build_object('formato','fazenda-varela-dados-v1','exportado_em',statement_timestamp(),'fazenda',fazenda,'contagens',contagens,'dados',dados,'exclusoes',jsonb_build_array('contas de autenticação','segredos','arquivos e fotos','documentos anexados e XML fiscal','membros','rascunhos de IA'));
end; $function$;
