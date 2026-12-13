-- PROTÓTIPO. NÃO APLICAR EM PRODUÇÃO. Requer central fiscal candidata com origem offline.
create schema if not exists offline_internal;
revoke all on schema offline_internal from public,anon,authenticated;
grant usage on schema offline_internal to authenticated;
create table offline_internal.notas_recibos(
 fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 operacao_id uuid not null, usuario_id uuid not null, payload jsonb not null, nota_id uuid not null,
 primary key(fazenda_id,operacao_id)
);
alter table offline_internal.notas_recibos enable row level security;
revoke all on offline_internal.notas_recibos from public,anon,authenticated;
create table offline_internal.notas_revisoes_distintas(
 fazenda_id uuid not null,operacao_id uuid not null,usuario_id uuid not null,nota_id uuid not null,nota_comparada_id uuid not null,chave_comparada text,numero_comparado text,check((chave_comparada is null)<>(numero_comparado is null)),justificativa text not null check(length(btrim(justificativa)) between 15 and 500),criado_em timestamptz not null default now(),primary key(fazenda_id,operacao_id),foreign key(fazenda_id,operacao_id) references offline_internal.notas_recibos(fazenda_id,operacao_id));
alter table offline_internal.notas_revisoes_distintas enable row level security;
revoke all on offline_internal.notas_revisoes_distintas from public,anon,authenticated;
create function offline_internal.sync_nota(f uuid,o uuid,p jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r offline_internal.notas_recibos%rowtype; n uuid; chave text; fornecedor text; numero text; d date; venc date; pago date; st text; total bigint; itens jsonb; h text; ident text; norm text; i jsonb; revisao jsonb; comparada uuid; justificativa text; chave_anterior text; numero_anterior text; numero_normalizado text; semelhantes integer;
begin
 if u is null or not exists(select 1 from public.fazendas z where z.id=f and z.proprietario_id=u) then raise exception 'Acesso negado' using errcode='42501';end if;
 if o is null or jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>100000 then raise exception 'Dados inválidos' using errcode='22023';end if;
 chave:=p->>'chave';fornecedor:=btrim(p->>'fornecedor');numero:=nullif(btrim(p->>'numero_documento'),'');st:=p->>'status';itens:=p->'itens';
 begin
 d:=(p->>'data_emissao')::date;venc:=(p->>'vencimento')::date;pago:=(p->>'pagamento')::date;
 if jsonb_typeof(p->'total_centavos') is distinct from 'number' or coalesce(p->>'total_centavos','') !~ '^[0-9]{1,10}$' then raise exception 'Total inválido' using errcode='22023';end if;
 total:=(p->>'total_centavos')::bigint;
 exception when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then raise exception 'Dados inválidos' using errcode='22023';end;
 if p->>'modo_fiscal' is null or p->>'modo_fiscal' not in ('com_chave','sem_chave') or (p->>'modo_fiscal'='com_chave')<>(chave is not null) or fornecedor is null or length(fornecedor) not between 1 and 180 or d is null or st not in ('pago','pendente') or st is null or (st='pendente' and (venc is null or pago is not null)) or (st='pago' and (pago is null or pago<d)) or total not between 1 and 1000000000 or jsonb_typeof(itens) is distinct from 'array' then raise exception 'Dados inválidos' using errcode='22023';end if;
 if jsonb_array_length(itens) not between 1 and 40 then raise exception 'Itens inválidos' using errcode='22023';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('offline-despesa:'||f::text,0));
 select * into r from offline_internal.notas_recibos x where x.fazenda_id=f and x.operacao_id=o;
 if found then
  if r.usuario_id<>u or r.payload<>p then return jsonb_build_object('id',o,'status','conflito','motivo','identificador_reutilizado');end if;
  if not exists(select 1 from public.notas_fiscais z where z.fazenda_id=f and z.id=r.nota_id and z.total_centavos=total) or (select count(*) from public.itens_nota_fiscal z join public.transacoes t on t.id=z.transacao_id and t.fazenda_id=z.fazenda_id where z.fazenda_id=f and z.nota_id=r.nota_id and t.valor*100=z.valor_centavos and t.status<>'cancelado')<>jsonb_array_length(itens) then return jsonb_build_object('id',o,'status','conflito','motivo','registro_alterado_ou_excluido');end if;
  return jsonb_build_object('id',o,'status','confirmado','nota_id',r.nota_id,'reenvio',true);
 end if;
 norm:=lower(regexp_replace(btrim(fornecedor),'[[:space:]]+',' ','g'));
 if chave is not null and exists(select 1 from public.notas_fiscais z where z.fazenda_id=f and z.chave_fiscal=chave) then return jsonb_build_object('id',o,'status','conflito','motivo','documento_semelhante');end if;
 select count(*) into semelhantes from public.notas_fiscais z where z.fazenda_id=f and lower(regexp_replace(btrim(z.fornecedor),'[[:space:]]+',' ','g'))=norm and z.data_emissao=d and z.total_centavos=total;
 revisao:=p->'revisao';
 if revisao is not null then
  if jsonb_typeof(revisao) is distinct from 'object' or jsonb_typeof(revisao->'justificativa') is distinct from 'string' then raise exception 'Revisão inválida' using errcode='22023';end if;
  justificativa:=btrim(revisao->>'justificativa');
  if length(justificativa) not between 15 and 500 then raise exception 'Revisão inválida' using errcode='22023';end if;
  if chave is not null then
   if not private.chave_fiscal_valida(chave) or jsonb_typeof(revisao->'chave_comparada') is distinct from 'string' or revisao ? 'nota_comparada_id' then raise exception 'Revisão inválida' using errcode='22023';end if;
   chave_anterior:=revisao->>'chave_comparada';
   if not private.chave_fiscal_valida(chave_anterior) or chave_anterior=chave then raise exception 'Revisão inválida' using errcode='22023';end if;
   select z.id into comparada from public.notas_fiscais z where z.fazenda_id=f and z.chave_fiscal=chave_anterior and lower(regexp_replace(btrim(z.fornecedor),'[[:space:]]+',' ','g'))=norm and z.data_emissao=d and z.total_centavos=total;
  else
   -- Only two unkeyed, numbered documents. An owner must select the specific existing document.
   if jsonb_typeof(revisao->'nota_comparada_id') is distinct from 'string' or coalesce(revisao->>'nota_comparada_id','') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' or revisao ? 'chave_comparada' then raise exception 'Revisão inválida' using errcode='22023';end if;
   numero_normalizado:=ltrim(regexp_replace(upper(coalesce(numero,'')),'[^A-Z0-9]','','g'),'0');
   if length(numero_normalizado)<1 then raise exception 'Número do documento obrigatório' using errcode='22023';end if;
   select z.id,z.numero_documento into comparada,numero_anterior from public.notas_fiscais z where z.fazenda_id=f and z.id=(revisao->>'nota_comparada_id')::uuid and z.chave_fiscal is null and lower(regexp_replace(btrim(z.fornecedor),'[[:space:]]+',' ','g'))=norm and z.data_emissao=d and z.total_centavos=total and length(ltrim(regexp_replace(upper(coalesce(z.numero_documento,'')),'[^A-Z0-9]','','g'),'0'))>0 and ltrim(regexp_replace(upper(z.numero_documento),'[^A-Z0-9]','','g'),'0')<>numero_normalizado;
  end if;
  if semelhantes<>1 or comparada is null then return jsonb_build_object('id',o,'status','conflito','motivo','documento_semelhante');end if;
 elsif semelhantes>0 then return jsonb_build_object('id',o,'status','conflito','motivo','documento_semelhante');end if;
 -- Conservative: an existing manual purchase with matching date and amount needs human review.
 if exists(select 1 from public.transacoes t where t.fazenda_id=f and t.tipo='despesa' and t.status<>'cancelado' and t.data_competencia=d and t.valor*100=total and (nullif(btrim(t.fornecedor_cliente),'') is null or lower(regexp_replace(btrim(t.fornecedor_cliente),'[[:space:]]+',' ','g'))=norm) and not exists(select 1 from public.itens_nota_fiscal z where z.fazenda_id=f and z.transacao_id=t.id and z.nota_id=comparada)) then return jsonb_build_object('id',o,'status','conflito','motivo','despesa_semelhante');end if;
 for i in select value from jsonb_array_elements(itens) loop
  if not exists(select 1 from public.centros_custo c where c.fazenda_id=f and c.id=(i->>'centro_custo_id')::uuid and c.ativo) then return jsonb_build_object('id',o,'status','conflito','motivo','centro_custo_indisponivel');end if;
 end loop;
 h:=encode(sha256(convert_to('offline:'||f::text||':'||o::text,'UTF8')),'hex');
 -- Existing atomic fiscal writer owns the item and transaction links. No extra financial entry or stock receipt.
 begin
 n:=private.registrar_nota_fiscal(f,chave,h,null,fornecedor,numero,d,venc,pago,st,total,itens,'offline');
 exception when unique_violation then return jsonb_build_object('id',o,'status','conflito','motivo',case when sqlerrm='Possível duplicidade com despesa manual' then 'despesa_semelhante' else 'documento_semelhante' end);end;
 insert into offline_internal.notas_recibos values(f,o,u,p,n);
 if comparada is not null then insert into offline_internal.notas_revisoes_distintas(fazenda_id,operacao_id,usuario_id,nota_id,nota_comparada_id,chave_comparada,numero_comparado,justificativa) values(f,o,u,n,comparada,chave_anterior,numero_anterior,justificativa);end if;
 return jsonb_build_object('id',o,'status','confirmado','nota_id',n,'reenvio',false);
end $$;
revoke all on function offline_internal.sync_nota(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function offline_internal.sync_nota(uuid,uuid,jsonb) to authenticated;
create function public.sincronizar_nota_offline(p_fazenda uuid,p_operacao uuid,p_dados jsonb) returns jsonb language sql security invoker set search_path='' as $$select offline_internal.sync_nota(p_fazenda,p_operacao,p_dados)$$;
revoke all on function public.sincronizar_nota_offline(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.sincronizar_nota_offline(uuid,uuid,jsonb) to authenticated;
