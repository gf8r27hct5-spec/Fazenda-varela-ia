-- PROTÓTIPO: após central fiscal, recebimento e embalagens, somente BEGIN/ROLLBACK.
create table public.receitas_racao(
 id uuid primary key default gen_random_uuid(),fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 nome text not null check(length(btrim(nome)) between 1 and 120),
 criado_por uuid not null,criado_em timestamptz not null default now(),
 unique(fazenda_id,id)
);
create unique index receitas_racao_nome_unico on public.receitas_racao(fazenda_id,lower(btrim(nome)));
create table public.versoes_receita_racao(
 id uuid primary key default gen_random_uuid(),fazenda_id uuid not null,receita_id uuid not null,
 versao integer not null check(versao>0),motivo text not null check(length(btrim(motivo)) between 5 and 500),
 peso_kg numeric(14,3) not null check(peso_kg>0),custo_estimado numeric(16,4) check(custo_estimado>=0),
 criado_por uuid not null,criado_em timestamptz not null default now(),
 unique(fazenda_id,id),unique(fazenda_id,receita_id,versao),
 foreign key(fazenda_id,receita_id) references public.receitas_racao(fazenda_id,id) on delete restrict
);
create table public.ingredientes_receita_racao(
 id uuid primary key default gen_random_uuid(),fazenda_id uuid not null,versao_id uuid not null,estoque_id uuid not null,
 ordem integer not null check(ordem between 1 and 30),nome_original text not null,quantidade_kg numeric(14,3) not null check(quantidade_kg>0),
 custo_kg_snapshot numeric(14,6) check(custo_kg_snapshot>0),
 unique(fazenda_id,id),unique(versao_id,ordem),unique(versao_id,estoque_id),
 foreign key(fazenda_id,versao_id) references public.versoes_receita_racao(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,estoque_id) references public.estoque(fazenda_id,id) on delete restrict
);
alter table public.receitas_racao enable row level security;
alter table public.versoes_receita_racao enable row level security;
alter table public.ingredientes_receita_racao enable row level security;
do $pol$ declare t text;begin
 foreach t in array array['receitas_racao','versoes_receita_racao','ingredientes_receita_racao'] loop
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy leitura_proprietario on public.%I for select to authenticated using(exists(select 1 from public.fazendas f where f.id=%I.fazenda_id and f.proprietario_id=(select auth.uid())))',t,t);
 end loop;
end $pol$;
-- A função privada é a única via de escrita: valida propriedade e grava cabeçalho/itens atomicamente.
create function private.salvar_versao_receita_racao(p_fazenda uuid,p_receita uuid,p_nome text,p_versao_anterior integer,p_motivo text,p_itens jsonb)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); r uuid:=p_receita; v uuid; anterior integer; s public.estoque%rowtype; item jsonb; sid uuid; q numeric; f numeric; preco numeric; total numeric:=0; peso numeric:=0; n integer:=0; incompleto boolean:=false; seen uuid[]:='{}'; preparados jsonb:='[]';
begin
 if u is null or not exists(select 1 from public.fazendas where id=p_fazenda and proprietario_id=u) then raise exception 'Fazenda indisponível' using errcode='42501';end if;
 if p_motivo is null or length(btrim(p_motivo)) not between 5 and 500 or p_versao_anterior is null or p_versao_anterior<0 or jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens) not between 1 and 30 then raise exception 'Dados inválidos' using errcode='22023';end if;
 if r is null then
  if p_versao_anterior<>0 or p_nome is null or length(btrim(p_nome)) not between 1 and 120 then raise exception 'Nova receita inválida' using errcode='22023';end if;
  insert into public.receitas_racao(fazenda_id,nome,criado_por) values(p_fazenda,btrim(p_nome),u) returning id into r;
  anterior:=0;
 else
  perform 1 from public.receitas_racao where id=r and fazenda_id=p_fazenda for update;
  if not found then raise exception 'Receita indisponível' using errcode='42501';end if;
  select coalesce(max(versao),0) into anterior from public.versoes_receita_racao where receita_id=r and fazenda_id=p_fazenda;
  if anterior<>p_versao_anterior then raise exception 'Versão desatualizada' using errcode='40001';end if;
 end if;
 -- Ordem determinística de bloqueio evita inversões entre receitas que compartilham insumos.
 for item in select value from jsonb_array_elements(p_itens) order by value->>'estoque_id' loop
  if jsonb_typeof(item) is distinct from 'object' or coalesce(item->>'estoque_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' or jsonb_typeof(item->'quantidade_kg') is distinct from 'number' then raise exception 'Ingrediente inválido' using errcode='22023';end if;
  sid:=(item->>'estoque_id')::uuid;q:=(item->>'quantidade_kg')::numeric;
  if sid=any(seen) or q<=0 or q>100000 or round(q,3)<>q then raise exception 'Quantidade ou ingrediente duplicado' using errcode='22023';end if;
  seen:=array_append(seen,sid);
  select * into s from public.estoque where id=sid and fazenda_id=p_fazenda and ativo for share;
  if not found then raise exception 'Insumo indisponível' using errcode='42501';end if;
  f:=case when lower(btrim(s.unidade)) in ('kg','quilo','quilos','quilograma','quilogramas') then 1 when lower(btrim(s.unidade)) in ('g','grama','gramas') then 0.001 end;
  if f is null then raise exception 'Ingrediente exige unidade de massa' using errcode='22023';end if;
  preco:=case when s.quantidade_atual>0 and s.custo_medio>0 and s.custo_medio/f<=100000 then round(s.custo_medio/f,6) end;
  if preco is null then incompleto:=true;else total:=total+q*preco;end if;
  peso:=peso+q;n:=n+1;
  preparados:=preparados||jsonb_build_array(jsonb_build_object('estoque_id',sid,'nome',s.nome,'quantidade_kg',q,'custo_kg',preco,'ordem',n));
 end loop;
 insert into public.versoes_receita_racao(fazenda_id,receita_id,versao,motivo,peso_kg,custo_estimado,criado_por)
 values(p_fazenda,r,anterior+1,btrim(p_motivo),peso,case when incompleto then null else round(total,4) end,u) returning id into v;
 insert into public.ingredientes_receita_racao(fazenda_id,versao_id,estoque_id,ordem,nome_original,quantidade_kg,custo_kg_snapshot)
 select p_fazenda,v,(x->>'estoque_id')::uuid,(x->>'ordem')::int,x->>'nome',(x->>'quantidade_kg')::numeric,(x->>'custo_kg')::numeric from jsonb_array_elements(preparados) x;
 return v;
end $fn$;
revoke all on function private.salvar_versao_receita_racao(uuid,uuid,text,integer,text,jsonb) from public,anon,authenticated;
grant execute on function private.salvar_versao_receita_racao(uuid,uuid,text,integer,text,jsonb) to authenticated;
create function public.salvar_versao_receita_racao(p_fazenda uuid,p_receita uuid,p_nome text,p_versao_anterior integer,p_motivo text,p_itens jsonb)
returns uuid language sql security invoker set search_path='' as $$select private.salvar_versao_receita_racao(p_fazenda,p_receita,p_nome,p_versao_anterior,p_motivo,p_itens)$$;
revoke all on function public.salvar_versao_receita_racao(uuid,uuid,text,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.salvar_versao_receita_racao(uuid,uuid,text,integer,text,jsonb) to authenticated;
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
 foreach nome in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao','historico_lotes_animais','fechamentos_recria','revisoes_destino_alimentacao','notas_fiscais','itens_nota_fiscal','conversoes_embalagem_fiscal','receitas_racao','versoes_receita_racao','ingredientes_receita_racao'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]''::jsonb) from public.%I t where fazenda_id=$1',nome) into rows using p_fazenda;
  dados:=dados||jsonb_build_object(nome,rows);
  contagens:=contagens||jsonb_build_object(nome,jsonb_array_length(rows));
 end loop;
 return jsonb_build_object('formato','fazenda-varela-dados-v1','exportado_em',statement_timestamp(),'fazenda',fazenda,'contagens',contagens,'dados',dados,'exclusoes',jsonb_build_array('contas de autenticação','segredos','arquivos e fotos','documentos anexados e XML fiscal','membros','rascunhos de IA'));
end; $function$;
