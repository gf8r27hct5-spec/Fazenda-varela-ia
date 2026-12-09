-- PROTÓTIPO: executar após fabricação, somente em BEGIN/ROLLBACK.
-- Custeio GERENCIAL separado da valorização física do estoque e do caixa.
create table public.custeios_fabricacao_racao(
 id uuid primary key,fazenda_id uuid not null,fabricacao_id uuid not null,
 preco_pronto_kg numeric(14,4) check(preco_pronto_kg>0),
 referencia_pronto text check(length(btrim(referencia_pronto)) between 5 and 300),
 data_referencia_pronto date,
 criado_por uuid not null,criado_em timestamptz not null default now(),
 unique(fazenda_id,id),unique(fabricacao_id),
 check((preco_pronto_kg is null and referencia_pronto is null and data_referencia_pronto is null) or (preco_pronto_kg is not null and referencia_pronto is not null and data_referencia_pronto is not null)),
 foreign key(fazenda_id,fabricacao_id) references public.fabricacoes_racao(fazenda_id,id) on delete restrict
);
create table public.itens_custeio_fabricacao_racao(
 id uuid primary key default gen_random_uuid(),fazenda_id uuid not null,custeio_id uuid not null,
 categoria text not null check(categoria in ('energia','mao_obra','combustivel','manutencao','depreciacao','outros')),
 origem text not null check(origem in ('financeiro','estimativa')),
 transacao_id uuid,valor numeric(14,2) not null check(valor>0),
 valor_despesa_snapshot numeric(14,2),descricao text not null check(length(btrim(descricao)) between 5 and 300),
 unique(custeio_id,transacao_id),
 check((origem='financeiro' and transacao_id is not null and valor_despesa_snapshot is not null and valor<=valor_despesa_snapshot and categoria<>'depreciacao') or (origem='estimativa' and transacao_id is null and valor_despesa_snapshot is null)),
 foreign key(fazenda_id,custeio_id) references public.custeios_fabricacao_racao(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,transacao_id) references public.transacoes(fazenda_id,id) on delete restrict
);
create index itens_custeio_transacao_idx on public.itens_custeio_fabricacao_racao(fazenda_id,transacao_id) where transacao_id is not null;
alter table public.custeios_fabricacao_racao enable row level security;
alter table public.itens_custeio_fabricacao_racao enable row level security;
do $pol$ declare t text;begin
 foreach t in array array['custeios_fabricacao_racao','itens_custeio_fabricacao_racao'] loop
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('create policy leitura_proprietario on public.%I for select to authenticated using(exists(select 1 from public.fazendas f where f.id=%I.fazenda_id and f.proprietario_id=(select auth.uid())))',t,t);
 end loop;
end $pol$;
create function private.salvar_custeio_fabricacao(p_fazenda uuid,p_id uuid,p_fabricacao uuid,p_preco numeric,p_referencia text,p_data date,p_itens jsonb)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); f public.fabricacoes_racao%rowtype; t public.transacoes%rowtype; i jsonb; tid uuid; cat text; orig text; des text; val numeric; alloc numeric; snap numeric; seen uuid[]:='{}'; seen_est text[]:='{}'; ref text:=nullif(btrim(p_referencia),'');
begin
 if u is null or not exists(select 1 from public.fazendas where id=p_fazenda and proprietario_id=u) then raise exception 'Fazenda indisponível' using errcode='42501';end if;
 if p_id is null or p_fabricacao is null or jsonb_typeof(p_itens) is distinct from 'array' or jsonb_array_length(p_itens)>20 then raise exception 'Dados inválidos' using errcode='22023';end if;
 if (p_preco is null and (ref is not null or p_data is not null)) or (p_preco is not null and (p_preco::text in ('NaN','Infinity','-Infinity') or p_preco<=0 or p_preco>100000 or round(p_preco,4)<>p_preco or ref is null or length(ref) not between 5 and 300 or p_data is null or p_data>(now() at time zone 'America/Belem')::date)) then raise exception 'Referência de ração pronta inválida' using errcode='22023';end if;
 select * into f from public.fabricacoes_racao where id=p_fabricacao and fazenda_id=p_fazenda for update;
 if not found then raise exception 'Fabricação indisponível' using errcode='42501';end if;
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
revoke all on function private.salvar_custeio_fabricacao(uuid,uuid,uuid,numeric,text,date,jsonb) from public,anon,authenticated;
grant execute on function private.salvar_custeio_fabricacao(uuid,uuid,uuid,numeric,text,date,jsonb) to authenticated;
create function public.salvar_custeio_fabricacao(p_fazenda uuid,p_id uuid,p_fabricacao uuid,p_preco numeric,p_referencia text,p_data date,p_itens jsonb)
returns uuid language sql security invoker set search_path='' as $$select private.salvar_custeio_fabricacao(p_fazenda,p_id,p_fabricacao,p_preco,p_referencia,p_data,p_itens)$$;
revoke all on function public.salvar_custeio_fabricacao(uuid,uuid,uuid,numeric,text,date,jsonb) from public,anon,authenticated;
grant execute on function public.salvar_custeio_fabricacao(uuid,uuid,uuid,numeric,text,date,jsonb) to authenticated;
-- Evita uso posterior do mesmo lançamento como compra de matéria-prima ou redução/cancelamento do valor alocado.
create function private.proteger_despesa_custeio() returns trigger language plpgsql security definer set search_path='' as $$
declare alocado numeric;
begin
 if tg_table_name='transacoes' then
  select coalesce(sum(valor),0) into alocado from public.itens_custeio_fabricacao_racao where fazenda_id=old.fazenda_id and transacao_id=old.id;
  if alocado>0 and (new.valor<alocado or new.tipo<>'despesa' or new.status not in ('pago','pendente') or new.aquisicao_animal is true or new.animal_id is not null or new.lote_id is not null) then raise exception 'Despesa vinculada a custeio de fabricação' using errcode='22023';end if;
 else
  if new.transacao_id is not null then
   perform 1 from public.transacoes where id=new.transacao_id and fazenda_id=new.fazenda_id for update;
   if exists(select 1 from public.itens_custeio_fabricacao_racao where fazenda_id=new.fazenda_id and transacao_id=new.transacao_id) then raise exception 'Despesa já vinculada a custeio de fabricação' using errcode='22023';end if;
  end if;
 end if;
 return new;
end $$;
revoke all on function private.proteger_despesa_custeio() from public,anon,authenticated;
create trigger proteger_transacao_custeio before update on public.transacoes for each row execute function private.proteger_despesa_custeio();
create trigger proteger_movimento_custeio before insert or update of transacao_id on public.movimentacoes_estoque for each row execute function private.proteger_despesa_custeio();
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
 foreach nome in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao','historico_lotes_animais','fechamentos_recria','revisoes_destino_alimentacao','notas_fiscais','itens_nota_fiscal','conversoes_embalagem_fiscal','receitas_racao','versoes_receita_racao','ingredientes_receita_racao','fabricacoes_racao','ingredientes_fabricacao_racao','custeios_fabricacao_racao','itens_custeio_fabricacao_racao'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]''::jsonb) from public.%I t where fazenda_id=$1',nome) into rows using p_fazenda;
  dados:=dados||jsonb_build_object(nome,rows);
  contagens:=contagens||jsonb_build_object(nome,jsonb_array_length(rows));
 end loop;
 return jsonb_build_object('formato','fazenda-varela-dados-v1','exportado_em',statement_timestamp(),'fazenda',fazenda,'contagens',contagens,'dados',dados,'exclusoes',jsonb_build_array('contas de autenticação','segredos','arquivos e fotos','documentos anexados e XML fiscal','membros','rascunhos de IA'));
end; $function$;
