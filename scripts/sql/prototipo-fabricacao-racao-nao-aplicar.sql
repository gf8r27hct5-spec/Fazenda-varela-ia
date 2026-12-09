-- PROTÓTIPO: executar após os quatro protótipos anteriores, somente BEGIN/ROLLBACK.
-- Produção converte estoque; não gera despesa, não registra consumo animal.
create table public.fabricacoes_racao(
 id uuid primary key,fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 versao_id uuid not null,estoque_saida_id uuid not null,data_producao date not null,
 peso_planejado_kg numeric(14,3) not null check(peso_planejado_kg>0),
 peso_produzido_kg numeric(14,3) not null check(peso_produzido_kg>0 and peso_produzido_kg<=peso_planejado_kg),
 custo_ingredientes numeric(14,2) not null check(custo_ingredientes>0),
 custo_kg numeric(14,6) not null check(custo_kg>0),
 movimento_entrada_id uuid not null,criado_por uuid not null,criado_em timestamptz not null default now(),
 observacoes text not null default '' check(length(observacoes)<=500),
 unique(fazenda_id,id),unique(movimento_entrada_id),
 foreign key(fazenda_id,versao_id) references public.versoes_receita_racao(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,estoque_saida_id) references public.estoque(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,movimento_entrada_id) references public.movimentacoes_estoque(fazenda_id,id) on delete restrict
);
create table public.ingredientes_fabricacao_racao(
 id uuid primary key default gen_random_uuid(),fazenda_id uuid not null,fabricacao_id uuid not null,estoque_id uuid not null,
 quantidade_kg numeric(14,3) not null check(quantidade_kg>0),quantidade_estoque numeric(14,3) not null check(quantidade_estoque>0),
 unidade_estoque text not null,custo_unitario_estoque numeric(14,4) not null check(custo_unitario_estoque>0),
 custo_total numeric(14,2) not null check(custo_total>=0),movimento_saida_id uuid not null,
 unique(fabricacao_id,estoque_id),unique(movimento_saida_id),
 foreign key(fazenda_id,fabricacao_id) references public.fabricacoes_racao(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,estoque_id) references public.estoque(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,movimento_saida_id) references public.movimentacoes_estoque(fazenda_id,id) on delete restrict
);
alter table public.fabricacoes_racao enable row level security;
alter table public.ingredientes_fabricacao_racao enable row level security;
do $pol$ declare t text;begin
 foreach t in array array['fabricacoes_racao','ingredientes_fabricacao_racao'] loop
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy leitura_proprietario on public.%I for select to authenticated using(exists(select 1 from public.fazendas f where f.id=%I.fazenda_id and f.proprietario_id=(select auth.uid())))',t,t);
 end loop;
end $pol$;
create function private.fabricar_racao(p_fazenda uuid,p_id uuid,p_versao uuid,p_saida uuid,p_planejado numeric,p_produzido numeric,p_data date,p_observacoes text)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); v public.versoes_receita_racao%rowtype; s public.estoque%rowtype; dest public.estoque%rowtype; i record; sid uuid; qkg numeric;q numeric;f numeric;c numeric;total numeric:=0;sumkg numeric:=0;mov uuid;entrada uuid;novo numeric; custo numeric; prep jsonb:='[]'; x jsonb;obs text:=coalesce(btrim(p_observacoes),'');existing public.fabricacoes_racao%rowtype;
begin
 if u is null or not exists(select 1 from public.fazendas where id=p_fazenda and proprietario_id=u) then raise exception 'Fazenda indisponível' using errcode='42501';end if;
 if p_id is null or p_versao is null or p_saida is null or p_planejado is null or p_produzido is null or p_planejado::text in ('NaN','Infinity','-Infinity') or p_produzido::text in ('NaN','Infinity','-Infinity') or p_planejado<=0 or p_planejado>100000 or p_produzido<=0 or p_produzido>p_planejado or round(p_planejado,3)<>p_planejado or round(p_produzido,3)<>p_produzido or p_data is distinct from (now() at time zone 'America/Belem')::date or length(obs)>500 or (p_produzido<p_planejado and length(obs)<5) then raise exception 'Dados de produção inválidos; perdas exigem justificativa e data atual' using errcode='22023';end if;
 -- Serializa a chave de idempotência, inclusive quando ainda não existe linha.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_fazenda::text||':'||p_id::text,0));
 select * into existing from public.fabricacoes_racao where id=p_id and fazenda_id=p_fazenda;
 if found then
  if existing.versao_id=p_versao and existing.estoque_saida_id=p_saida and existing.peso_planejado_kg=p_planejado and existing.peso_produzido_kg=p_produzido and existing.data_producao=p_data and existing.observacoes=obs then return p_id;end if;
  raise exception 'Identificador já utilizado com outros dados' using errcode='23505';
 end if;
 select * into v from public.versoes_receita_racao where id=p_versao and fazenda_id=p_fazenda;
 if not found then raise exception 'Versão indisponível' using errcode='42501';end if;
 if exists(select 1 from public.ingredientes_receita_racao where versao_id=p_versao and estoque_id=p_saida) then raise exception 'Produto final não pode ser ingrediente' using errcode='22023';end if;
 -- Bloqueia todos os insumos e destino em ordem estável.
 for sid in select id from public.estoque where fazenda_id=p_fazenda and (id=p_saida or id in (select estoque_id from public.ingredientes_receita_racao where versao_id=p_versao and fazenda_id=p_fazenda)) order by id for update loop null;end loop;
 select * into dest from public.estoque where id=p_saida and fazenda_id=p_fazenda and ativo;
 if not found then raise exception 'Destino indisponível' using errcode='42501';end if;
 if lower(btrim(dest.unidade)) not in ('kg','quilo','quilos','quilograma','quilogramas') or dest.quantidade_atual>0 and coalesce(dest.custo_medio,0)<=0 then raise exception 'Destino deve estar em kg e possuir custo válido' using errcode='22023';end if;
 -- Não mistura produtos finais provenientes de receitas diferentes no mesmo cadastro.
 if exists(select 1 from public.fabricacoes_racao f join public.versoes_receita_racao vr on vr.id=f.versao_id and vr.fazenda_id=f.fazenda_id where f.fazenda_id=p_fazenda and f.estoque_saida_id=p_saida and vr.receita_id<>v.receita_id) then raise exception 'Destino vinculado a outra receita' using errcode='22023';end if;
 for i in select * from public.ingredientes_receita_racao where fazenda_id=p_fazenda and versao_id=p_versao order by estoque_id loop
  select * into s from public.estoque where id=i.estoque_id and fazenda_id=p_fazenda and ativo;
  if not found then raise exception 'Ingrediente indisponível' using errcode='42501';end if;
  f:=case when lower(btrim(s.unidade)) in ('kg','quilo','quilos','quilograma','quilogramas') then 1 when lower(btrim(s.unidade)) in ('g','grama','gramas') then 0.001 end;
  qkg:=i.quantidade_kg*p_planejado/v.peso_kg;
  if f is null or qkg<=0 or round(qkg,3)<>qkg then raise exception 'Quantidade não representável na precisão do estoque' using errcode='22023';end if;
  q:=qkg/f;
  if round(q,3)<>q or s.quantidade_atual<q or coalesce(s.custo_medio,0)<=0 then raise exception 'Saldo ou custo de ingrediente insuficiente' using errcode='22023';end if;
  if exists(select 1 from public.movimentacoes_estoque where fazenda_id=p_fazenda and estoque_id=s.id and data_movimentacao>p_data) then raise exception 'Movimento futuro impede fabricação' using errcode='22023';end if;
  c:=round(q*s.custo_medio,2);total:=total+c;sumkg:=sumkg+qkg;
  prep:=prep||jsonb_build_array(jsonb_build_object('id',s.id,'kg',qkg,'q',q,'unit',s.unidade,'cost',s.custo_medio,'total',c));
 end loop;
 if sumkg<>p_planejado or total<=0 or jsonb_array_length(prep)=0 then raise exception 'Composição ou custo inválido' using errcode='22023';end if;
 if exists(select 1 from public.movimentacoes_estoque where fazenda_id=p_fazenda and estoque_id=p_saida and data_movimentacao>p_data) then raise exception 'Movimento futuro impede fabricação' using errcode='22023';end if;
 novo:=dest.quantidade_atual+p_produzido;
 custo:=round((dest.quantidade_atual*coalesce(dest.custo_medio,0)+total)/novo,4);
 if custo<=0 or round(total/p_produzido,6)<=0 then raise exception 'Custo fora da precisão' using errcode='22023';end if;
 insert into public.movimentacoes_estoque(fazenda_id,estoque_id,tipo,quantidade,valor_total,data_movimentacao,motivo) values(p_fazenda,p_saida,'entrada',p_produzido,total,p_data,'Fabricação própria de ração') returning id into entrada;
 insert into public.fabricacoes_racao(id,fazenda_id,versao_id,estoque_saida_id,data_producao,peso_planejado_kg,peso_produzido_kg,custo_ingredientes,custo_kg,movimento_entrada_id,criado_por,observacoes) values(p_id,p_fazenda,p_versao,p_saida,p_data,p_planejado,p_produzido,total,round(total/p_produzido,6),entrada,u,obs);
 for x in select value from jsonb_array_elements(prep) loop
  sid:=(x->>'id')::uuid;q:=(x->>'q')::numeric;
  insert into public.movimentacoes_estoque(fazenda_id,estoque_id,tipo,quantidade,valor_total,data_movimentacao,motivo) values(p_fazenda,sid,'saida',q,(x->>'total')::numeric,p_data,'Matéria-prima para fabricação de ração') returning id into mov;
  insert into public.ingredientes_fabricacao_racao(fazenda_id,fabricacao_id,estoque_id,quantidade_kg,quantidade_estoque,unidade_estoque,custo_unitario_estoque,custo_total,movimento_saida_id) values(p_fazenda,p_id,sid,(x->>'kg')::numeric,q,x->>'unit',(x->>'cost')::numeric,(x->>'total')::numeric,mov);
  update public.estoque set quantidade_atual=quantidade_atual-q where id=sid and fazenda_id=p_fazenda;
 end loop;
 update public.estoque set quantidade_atual=novo,custo_medio=custo where id=p_saida and fazenda_id=p_fazenda;
 return p_id;
end $fn$;
revoke all on function private.fabricar_racao(uuid,uuid,uuid,uuid,numeric,numeric,date,text) from public,anon,authenticated;
grant execute on function private.fabricar_racao(uuid,uuid,uuid,uuid,numeric,numeric,date,text) to authenticated;
create function public.fabricar_racao(p_fazenda uuid,p_id uuid,p_versao uuid,p_saida uuid,p_planejado numeric,p_produzido numeric,p_data date,p_observacoes text)
returns uuid language sql security invoker set search_path='' as $$select private.fabricar_racao(p_fazenda,p_id,p_versao,p_saida,p_planejado,p_produzido,p_data,p_observacoes)$$;
revoke all on function public.fabricar_racao(uuid,uuid,uuid,uuid,numeric,numeric,date,text) from public,anon,authenticated;
grant execute on function public.fabricar_racao(uuid,uuid,uuid,uuid,numeric,numeric,date,text) to authenticated;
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
 foreach nome in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao','historico_lotes_animais','fechamentos_recria','revisoes_destino_alimentacao','notas_fiscais','itens_nota_fiscal','conversoes_embalagem_fiscal','receitas_racao','versoes_receita_racao','ingredientes_receita_racao','fabricacoes_racao','ingredientes_fabricacao_racao'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]''::jsonb) from public.%I t where fazenda_id=$1',nome) into rows using p_fazenda;
  dados:=dados||jsonb_build_object(nome,rows);
  contagens:=contagens||jsonb_build_object(nome,jsonb_array_length(rows));
 end loop;
 return jsonb_build_object('formato','fazenda-varela-dados-v1','exportado_em',statement_timestamp(),'fazenda',fazenda,'contagens',contagens,'dados',dados,'exclusoes',jsonb_build_array('contas de autenticação','segredos','arquivos e fotos','documentos anexados e XML fiscal','membros','rascunhos de IA'));
end; $function$;
