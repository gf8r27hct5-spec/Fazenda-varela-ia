-- PROTÓTIPO DE QA. NÃO APLICAR EM PRODUÇÃO.
create schema if not exists offline_internal;
revoke all on schema offline_internal from public,anon,authenticated;
grant usage on schema offline_internal to authenticated;
create table offline_internal.despesas_recibos (
 fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 operacao_id uuid not null, usuario_id uuid not null, payload jsonb not null,
 criado_em timestamptz not null default now(), primary key(fazenda_id,operacao_id)
);
alter table offline_internal.despesas_recibos enable row level security;
revoke all on offline_internal.despesas_recibos from public,anon,authenticated;
create function offline_internal.sync_despesa(p_fazenda uuid,p_operacao uuid,p_dados jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); r offline_internal.despesas_recibos%rowtype;
 d text; c text; s text; dest text; supplier text; cents numeric; centro uuid;
 competencia date; vencimento date; pagamento date; payload jsonb;
begin
 if u is null or p_fazenda is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=u) then
  raise exception 'Acesso negado' using errcode='42501';
 end if;
 if p_operacao is null or jsonb_typeof(p_dados) is distinct from 'object' or octet_length(p_dados::text)>8192
 or p_dados->>'tipo' is distinct from 'despesa' or jsonb_typeof(p_dados->'valor_centavos') is distinct from 'number' then
  raise exception 'Dados inválidos' using errcode='22023';
 end if;
 d:=btrim(p_dados->>'descricao'); c:=btrim(p_dados->>'categoria'); s:=p_dados->>'status'; dest:=p_dados->>'destino_custo_venda';
 supplier:=nullif(btrim(p_dados->>'fornecedor_cliente'),'');
 begin
  cents:=(p_dados->>'valor_centavos')::numeric; centro:=(p_dados->>'centro_custo_id')::uuid;
  if coalesce(p_dados->>'data_competencia','') !~ '^\d{4}-\d{2}-\d{2}$' or
   (p_dados->>'data_vencimento' is not null and p_dados->>'data_vencimento' !~ '^\d{4}-\d{2}-\d{2}$') or
   (p_dados->>'data_pagamento' is not null and p_dados->>'data_pagamento' !~ '^\d{4}-\d{2}-\d{2}$') then raise exception 'Data inválida' using errcode='22023';end if;
  competencia:=(p_dados->>'data_competencia')::date; vencimento:=(p_dados->>'data_vencimento')::date; pagamento:=(p_dados->>'data_pagamento')::date;
 exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow or numeric_value_out_of_range then raise exception 'Dados inválidos' using errcode='22023';
 end;
 if d is null or length(d) not between 1 and 180 or c is null or length(c) not between 1 and 120
 or cents is null or cents<1 or cents>10000000000 or trunc(cents)<>cents or competencia is null
 or s is null or s not in ('pago','pendente') or dest is null or dest not in ('venda','outra_receita','investimento','fora_venda','revisar')
 or length(coalesce(supplier,''))>180 or (s='pendente' and (vencimento is null or pagamento is not null)) then
  raise exception 'Dados inválidos' using errcode='22023';
 end if;
 payload:=jsonb_build_object('descricao',d,'categoria',c,'valor_centavos',cents,'data_competencia',competencia,'data_vencimento',vencimento,'data_pagamento',pagamento,'status',s,'fornecedor_cliente',supplier,'centro_custo_id',centro,'destino_custo_venda',dest);
 -- Serialize offline writers per farm; online writes still require coordinated duplicate checks before release.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('offline-despesa:'||p_fazenda::text,0));
 select * into r from offline_internal.despesas_recibos x where x.fazenda_id=p_fazenda and x.operacao_id=p_operacao;
 if found then
  if r.usuario_id<>u or r.payload<>payload then return jsonb_build_object('id',p_operacao,'status','conflito','motivo','identificador_reutilizado');end if;
  if not exists(select 1 from public.transacoes t where t.id=p_operacao and t.fazenda_id=p_fazenda and t.tipo='despesa' and t.origem='manual'
   and t.valor=cents/100 and t.descricao=d and t.categoria=c and t.data_competencia=competencia
   and t.data_vencimento is not distinct from vencimento and t.data_pagamento is not distinct from pagamento
   and t.status=s and t.fornecedor_cliente is not distinct from supplier and t.centro_custo_id is not distinct from centro and t.destino_custo_venda=dest)
   then return jsonb_build_object('id',p_operacao,'status','conflito','motivo','registro_alterado_ou_excluido');end if;
  return jsonb_build_object('id',p_operacao,'status','confirmado','reenvio',true);
 end if;
 if centro is not null then
  perform 1 from public.centros_custo cc where cc.id=centro and cc.fazenda_id=p_fazenda and cc.ativo for share;
  if not found then return jsonb_build_object('id',p_operacao,'status','conflito','motivo','centro_custo_indisponivel');end if;
 end if;
 if exists(select 1 from public.transacoes t where t.fazenda_id=p_fazenda and t.tipo='despesa' and t.status is distinct from 'cancelado'
 and t.valor=cents/100 and t.data_competencia=competencia and lower(btrim(t.descricao))=lower(d) and lower(btrim(t.categoria))=lower(c)
 and t.centro_custo_id is not distinct from centro and nullif(lower(btrim(t.fornecedor_cliente)),'') is not distinct from lower(supplier)) then
  return jsonb_build_object('id',p_operacao,'status','conflito','motivo','despesa_semelhante');
 end if;
 insert into public.transacoes(id,fazenda_id,tipo,valor,descricao,categoria,data_competencia,data_vencimento,data_pagamento,status,fornecedor_cliente,centro_custo_id,origem,destino_custo_venda)
 values(p_operacao,p_fazenda,'despesa',cents/100,d,c,competencia,vencimento,pagamento,s,supplier,centro,'manual',dest)
 on conflict(id) do nothing;
 if not found then return jsonb_build_object('id',p_operacao,'status','conflito','motivo','identificador_reutilizado');end if;
 insert into offline_internal.despesas_recibos(fazenda_id,operacao_id,usuario_id,payload) values(p_fazenda,p_operacao,u,payload);
 return jsonb_build_object('id',p_operacao,'status','confirmado','reenvio',false);
end $$;
revoke all on function offline_internal.sync_despesa(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function offline_internal.sync_despesa(uuid,uuid,jsonb) to authenticated;
create function public.sincronizar_despesa_offline(p_fazenda uuid,p_operacao uuid,p_dados jsonb)
returns jsonb language sql security invoker set search_path='' as $$select offline_internal.sync_despesa(p_fazenda,p_operacao,p_dados)$$;
revoke all on function public.sincronizar_despesa_offline(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.sincronizar_despesa_offline(uuid,uuid,jsonb) to authenticated;
