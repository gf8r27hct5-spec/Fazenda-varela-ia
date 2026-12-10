-- PROTÓTIPO: após proteção do estoque, somente BEGIN/ROLLBACK.
-- Cada atualização de estoque invalida os snapshots anteriores, mesmo se saldo e custo coincidirem.
alter table public.estoque add column versao_integridade uuid not null default gen_random_uuid();
create function private.renovar_versao_estoque() returns trigger language plpgsql set search_path='' as $$
begin new.versao_integridade:=gen_random_uuid();return new;end $$;
revoke all on function private.renovar_versao_estoque() from public,anon,authenticated;
create trigger renovar_versao_estoque before update on public.estoque for each row execute function private.renovar_versao_estoque();
create table public.saldos_fabricacao_racao(
 id uuid primary key default gen_random_uuid(),fazenda_id uuid not null,fabricacao_id uuid not null,estoque_id uuid not null,movimento_original_id uuid not null,
 quantidade_antes numeric(14,3) not null,custo_antes numeric(14,4),quantidade_depois numeric(14,3) not null,custo_depois numeric(14,4),versao_depois uuid not null,
 unique(fazenda_id,id),unique(fabricacao_id,estoque_id),unique(movimento_original_id),
 foreign key(fazenda_id,fabricacao_id) references public.fabricacoes_racao(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,estoque_id) references public.estoque(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,movimento_original_id) references public.movimentacoes_estoque(fazenda_id,id) on delete restrict
);
create table public.estornos_fabricacao_racao(
 id uuid primary key,fazenda_id uuid not null,fabricacao_id uuid not null,motivo text not null check(length(btrim(motivo)) between 10 and 500),criado_por uuid not null,criado_em timestamptz not null default now(),
 unique(fazenda_id,id),unique(fabricacao_id),
 foreign key(fazenda_id,fabricacao_id) references public.fabricacoes_racao(fazenda_id,id) on delete restrict
);
create table public.itens_estorno_fabricacao_racao(
 id uuid primary key default gen_random_uuid(),fazenda_id uuid not null,estorno_id uuid not null,snapshot_id uuid not null,movimento_estorno_id uuid not null,
 unique(snapshot_id),unique(movimento_estorno_id),
 foreign key(fazenda_id,estorno_id) references public.estornos_fabricacao_racao(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,snapshot_id) references public.saldos_fabricacao_racao(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,movimento_estorno_id) references public.movimentacoes_estoque(fazenda_id,id) on delete restrict
);
do $pol$ declare t text;begin
 foreach t in array array['saldos_fabricacao_racao','estornos_fabricacao_racao','itens_estorno_fabricacao_racao'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy leitura_proprietario on public.%I for select to authenticated using(exists(select 1 from public.fazendas f where f.id=%I.fazenda_id and f.proprietario_id=(select auth.uid())))',t,t);
 end loop;
end $pol$;
create or replace function private.fabricar_racao(p_fazenda uuid,p_id uuid,p_versao uuid,p_saida uuid,p_planejado numeric,p_produzido numeric,p_data date,p_observacoes text)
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
  prep:=prep||jsonb_build_array(jsonb_build_object('id',s.id,'kg',qkg,'q',q,'unit',s.unidade,'cost',s.custo_medio,'total',c,'saldo_antes',s.quantidade_atual,'custo_antes',s.custo_medio));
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
  update public.estoque set quantidade_atual=quantidade_atual-q where id=sid and fazenda_id=p_fazenda returning * into s;
  insert into public.saldos_fabricacao_racao(fazenda_id,fabricacao_id,estoque_id,movimento_original_id,quantidade_antes,custo_antes,quantidade_depois,custo_depois,versao_depois)
  values(p_fazenda,p_id,sid,mov,(x->>'saldo_antes')::numeric,(x->>'custo_antes')::numeric,s.quantidade_atual,s.custo_medio,s.versao_integridade);
 end loop;
 update public.estoque set quantidade_atual=novo,custo_medio=custo where id=p_saida and fazenda_id=p_fazenda returning * into s;
 insert into public.saldos_fabricacao_racao(fazenda_id,fabricacao_id,estoque_id,movimento_original_id,quantidade_antes,custo_antes,quantidade_depois,custo_depois,versao_depois)
 values(p_fazenda,p_id,p_saida,entrada,dest.quantidade_atual,dest.custo_medio,s.quantidade_atual,s.custo_medio,s.versao_integridade);
 return p_id;
end $fn$;

create or replace function private.salvar_custeio_fabricacao(p_fazenda uuid,p_id uuid,p_fabricacao uuid,p_preco numeric,p_referencia text,p_data date,p_itens jsonb)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); f public.fabricacoes_racao%rowtype; t public.transacoes%rowtype; i jsonb; tid uuid; cat text; orig text; des text; val numeric; alloc numeric; snap numeric; seen uuid[]:='{}'; seen_est text[]:='{}'; ref text:=nullif(btrim(p_referencia),'');
begin
 if u is null or not exists(select 1 from public.fazendas where id=p_fazenda and proprietario_id=u) then raise exception 'Fazenda indisponível' using errcode='42501';end if;
 if p_id is null or p_fabricacao is null or jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens)>20 then raise exception 'Dados inválidos' using errcode='22023';end if;
 if (p_preco is null and (ref is not null or p_data is not null)) or (p_preco is not null and (p_preco::text in ('NaN','Infinity','-Infinity') or p_preco<=0 or p_preco>100000 or round(p_preco,4)<>p_preco or ref is null or length(ref) not between 5 and 300 or p_data is null or p_data>(now() at time zone 'America/Belem')::date)) then raise exception 'Referência de ração pronta inválida' using errcode='22023';end if;
 select * into f from public.fabricacoes_racao where id=p_fabricacao and fazenda_id=p_fazenda for update;
 if not found then raise exception 'Fabricação indisponível' using errcode='42501';end if;
 if exists(select 1 from public.estornos_fabricacao_racao where fazenda_id=p_fazenda and fabricacao_id=p_fabricacao) then raise exception 'Fabricação estornada' using errcode='22023';end if;
 if exists(select 1 from public.custeios_fabricacao_racao where fabricacao_id=p_fabricacao) then raise exception 'Custeio já registrado; consulte histórico' using errcode='23505';end if;
 insert into public.custeios_fabricacao_racao(id,fazenda_id,fabricacao_id,preco_pronto_kg,referencia_pronto,data_referencia_pronto,criado_por) values(p_id,p_fazenda,p_fabricacao,p_preco,ref,p_data,u);
 -- Bloqueia despesas em ordem estável. A soma dos rateios financeiros nunca supera o valor registrado.
 for i in select value from jsonb_array_elements(p_itens) order by coalesce(value->>'transacao_id',''),value->>'categoria' loop
  cat:=i->>'categoria';orig:=i->>'origem';des:=btrim(i->>'descricao');tid:=null;snap:=null;
  if jsonb_typeof(i) is distinct from 'object' or cat is null or cat not in ('energia','mao_obra','combustivel','manutencao','depreciacao','outros') or orig is null or orig not in ('financeiro','estimativa') or des is null or length(des) not between 5 and 300 or jsonb_typeof(i->'valor') is distinct from 'number' then raise exception 'Item inválido' using errcode='22023';end if;
  val:=(i->>'valor')::numeric;
  if val<=0 or val>100000000 or round(val,2)<>val then raise exception 'Valor inválido' using errcode='22023';end if;
  if orig='financeiro' then
   if cat='depreciacao' or coalesce(i->>'transacao_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception 'Vínculo financeiro inválido' using errcode='22023';end if;
   tid:=(i->>'transacao_id')::uuid;
   if tid=any(seen) then raise exception 'Despesa repetida no custeio' using errcode='22023';end if;
   seen:=array_append(seen,tid);
   select * into t from public.transacoes where id=tid and fazenda_id=p_fazenda for update;
   if not found then raise exception 'Despesa indisponível' using errcode='42501';end if;
   if t.tipo<>'despesa' or t.status not in ('pago','pendente') or t.valor<=0 or t.aquisicao_animal is true or t.animal_id is not null or t.lote_id is not null or exists(select 1 from public.movimentacoes_estoque where transacao_id=tid) then raise exception 'Despesa não elegível para rateio' using errcode='22023';end if;
   select coalesce(sum(valor),0) into alloc from public.itens_custeio_fabricacao_racao where fazenda_id=p_fazenda and transacao_id=tid;
   if alloc+val>t.valor then raise exception 'Rateio excede despesa disponível' using errcode='22023';end if;
   snap:=t.valor;
  else
   if nullif(i->>'transacao_id','') is not null or cat=any(seen_est) then raise exception 'Estimativa repetida ou com vínculo' using errcode='22023';end if;
   seen_est:=array_append(seen_est,cat);
  end if;
  insert into public.itens_custeio_fabricacao_racao(fazenda_id,custeio_id,categoria,origem,transacao_id,valor,valor_despesa_snapshot,descricao) values(p_fazenda,p_id,cat,orig,tid,val,snap,des);
 end loop;
 return p_id;
end $fn$;

create function private.estornar_fabricacao_racao(p_fazenda uuid,p_id uuid,p_fabricacao uuid,p_motivo text)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); f public.fabricacoes_racao%rowtype; e public.estornos_fabricacao_racao%rowtype; s public.estoque%rowtype; x public.saldos_fabricacao_racao%rowtype; m public.movimentacoes_estoque%rowtype; sid uuid; mov uuid; reason text:=btrim(p_motivo); d date:=(now() at time zone 'America/Belem')::date;
begin
 if u is null or not exists(select 1 from public.fazendas where id=p_fazenda and proprietario_id=u) then raise exception 'Fazenda indisponível' using errcode='42501';end if;
 if p_id is null or p_fabricacao is null or reason is null or length(reason) not between 10 and 500 then raise exception 'Justificativa obrigatória' using errcode='22023';end if;
 select * into f from public.fabricacoes_racao where id=p_fabricacao and fazenda_id=p_fazenda for update;
 if not found then raise exception 'Fabricação indisponível' using errcode='42501';end if;
 select * into e from public.estornos_fabricacao_racao where fazenda_id=p_fazenda and fabricacao_id=p_fabricacao;
 if found then
  if e.id=p_id and e.motivo=reason then return e.id;end if;
  raise exception 'Fabricação já estornada' using errcode='23505';
 end if;
 if exists(select 1 from public.custeios_fabricacao_racao where fazenda_id=p_fazenda and fabricacao_id=p_fabricacao) then raise exception 'Custeio vinculado impede estorno' using errcode='22023';end if;
 if (select count(*) from public.saldos_fabricacao_racao where fazenda_id=p_fazenda and fabricacao_id=p_fabricacao)<>(select count(*)+1 from public.ingredientes_fabricacao_racao where fazenda_id=p_fazenda and fabricacao_id=p_fabricacao) then raise exception 'Fabricação sem snapshots completos' using errcode='22023';end if;
 for sid in select id from public.estoque where fazenda_id=p_fazenda and id in(select estoque_id from public.saldos_fabricacao_racao where fazenda_id=p_fazenda and fabricacao_id=p_fabricacao) order by id for update loop null;end loop;
 for x in select * from public.saldos_fabricacao_racao where fazenda_id=p_fazenda and fabricacao_id=p_fabricacao order by estoque_id loop
  select * into s from public.estoque where id=x.estoque_id and fazenda_id=p_fazenda and ativo;
  if not found or s.versao_integridade is distinct from x.versao_depois or s.quantidade_atual is distinct from x.quantidade_depois or s.custo_medio is distinct from x.custo_depois then raise exception 'Estoque movimentado ou alterado após fabricação' using errcode='22023';end if;
  select * into m from public.movimentacoes_estoque where id=x.movimento_original_id and fazenda_id=p_fazenda and estoque_id=x.estoque_id;
  if not found or m.tipo not in ('entrada','saida') or m.transacao_id is not null or m.quantidade<>abs(x.quantidade_depois-x.quantidade_antes) or (m.tipo='entrada')<>(x.quantidade_depois>x.quantidade_antes) or (x.estoque_id=f.estoque_saida_id and m.id<>f.movimento_entrada_id) or (x.estoque_id<>f.estoque_saida_id and not exists(select 1 from public.ingredientes_fabricacao_racao i where i.fazenda_id=p_fazenda and i.fabricacao_id=f.id and i.estoque_id=x.estoque_id and i.movimento_saida_id=m.id and i.custo_total=m.valor_total)) then raise exception 'Movimento original inconsistente' using errcode='22023';end if;
  if exists(select 1 from public.movimentacoes_estoque where fazenda_id=p_fazenda and estoque_id=s.id and data_movimentacao>d) then raise exception 'Movimento futuro impede estorno' using errcode='22023';end if;
 end loop;
 insert into public.estornos_fabricacao_racao(id,fazenda_id,fabricacao_id,motivo,criado_por) values(p_id,p_fazenda,f.id,reason,u);
 for x in select * from public.saldos_fabricacao_racao where fazenda_id=p_fazenda and fabricacao_id=f.id order by estoque_id loop
  select * into m from public.movimentacoes_estoque where id=x.movimento_original_id and fazenda_id=p_fazenda;
  insert into public.movimentacoes_estoque(fazenda_id,estoque_id,tipo,quantidade,valor_total,data_movimentacao,motivo,observacoes) values(p_fazenda,x.estoque_id,case m.tipo when 'entrada' then 'saida' else 'entrada' end,m.quantidade,m.valor_total,d,'Estorno de fabricação de ração','Estorno '||p_id::text) returning id into mov;
  update public.estoque set quantidade_atual=x.quantidade_antes,custo_medio=x.custo_antes where id=x.estoque_id and fazenda_id=p_fazenda;
  insert into public.itens_estorno_fabricacao_racao(fazenda_id,estorno_id,snapshot_id,movimento_estorno_id) values(p_fazenda,p_id,x.id,mov);
 end loop;
 return p_id;
end $fn$;
revoke all on function private.estornar_fabricacao_racao(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.estornar_fabricacao_racao(uuid,uuid,uuid,text) to authenticated;
create function public.estornar_fabricacao_racao(p_fazenda uuid,p_id uuid,p_fabricacao uuid,p_motivo text)
returns uuid language sql security invoker set search_path='' as $$select private.estornar_fabricacao_racao(p_fazenda,p_id,p_fabricacao,p_motivo)$$;
revoke all on function public.estornar_fabricacao_racao(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.estornar_fabricacao_racao(uuid,uuid,uuid,text) to authenticated;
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
 foreach nome in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao','historico_lotes_animais','fechamentos_recria','revisoes_destino_alimentacao','notas_fiscais','itens_nota_fiscal','conversoes_embalagem_fiscal','receitas_racao','versoes_receita_racao','ingredientes_receita_racao','fabricacoes_racao','ingredientes_fabricacao_racao','custeios_fabricacao_racao','itens_custeio_fabricacao_racao','saldos_fabricacao_racao','estornos_fabricacao_racao','itens_estorno_fabricacao_racao'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]''::jsonb) from public.%I t where fazenda_id=$1',nome) into rows using p_fazenda;
  dados:=dados||jsonb_build_object(nome,rows);
  contagens:=contagens||jsonb_build_object(nome,jsonb_array_length(rows));
 end loop;
 return jsonb_build_object('formato','fazenda-varela-dados-v1','exportado_em',statement_timestamp(),'fazenda',fazenda,'contagens',contagens,'dados',dados,'exclusoes',jsonb_build_array('contas de autenticação','segredos','arquivos e fotos','documentos anexados e XML fiscal','membros','rascunhos de IA'));
end; $function$;
