-- PROTÓTIPO QA. NÃO APLICAR EM PRODUÇÃO.
-- Fornecimento e cabeças históricas na mesma transação; reutiliza o trigger do silo.
create schema if not exists offline_internal;
revoke all on schema offline_internal from public,anon,authenticated;
grant usage on schema offline_internal to authenticated;
create table offline_internal.silagem_recibos(
 fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 operacao_id uuid not null, usuario_id uuid not null, payload jsonb not null,
 criado_em timestamptz not null default now(), primary key(fazenda_id,operacao_id)
);
alter table offline_internal.silagem_recibos enable row level security;
revoke all on offline_internal.silagem_recibos from public,anon,authenticated;
create function offline_internal.sync_silagem(f uuid,o uuid,s uuid,l uuid,d date,g bigint,h integer,n text,des text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); rec offline_internal.silagem_recibos%rowtype;
 qty numeric:=g::numeric/1000; note text:=nullif(btrim(n),''); payload jsonb; saldo numeric; ultima date; heads integer;
begin
 if u is null or f is null or not exists(select 1 from public.fazendas z where z.id=f and z.proprietario_id=u) then raise exception 'Acesso negado' using errcode='42501';end if;
 if o is null or s is null or l is null or d is null or d>(now() at time zone 'America/Belem')::date or g is null or g<1 or g>100000000000 or h is null or h not between 1 and 100000 or length(coalesce(note,''))>1000 or des is null or des not in ('revisar','venda','fora_venda','outra_receita') then raise exception 'Dados inválidos' using errcode='22023';end if;
 payload:=jsonb_build_object('silo_id',s,'lote_id',l,'data_movimento',d,'quantidade_gramas',g,'cabecas',h,'observacoes',note,'destino_custo_venda',des);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('offline-silagem:'||f::text||':'||o::text,0));
 select * into rec from offline_internal.silagem_recibos x where x.fazenda_id=f and x.operacao_id=o;
 if found then
  if rec.usuario_id<>u or rec.payload<>payload then return jsonb_build_object('id',o,'status','conflito','motivo','identificador_reutilizado');end if;
  if not exists(select 1 from public.movimentos_silagem m join public.silagem_cabecas_dia c on c.fazenda_id=m.fazenda_id and c.lote_id=m.lote_id and c.data_trato=m.data_movimento
   where m.id=o and m.fazenda_id=f and m.silo_id=s and m.lote_id=l and m.tipo='fornecimento' and m.colheita_id is null and m.data_movimento=d and m.quantidade_kg=qty and m.usuario_id=u and m.observacoes is not distinct from note and m.destino_custo_venda=des and c.cabecas=h)
  then return jsonb_build_object('id',o,'status','conflito','motivo','registro_alterado_ou_excluido');end if;
  return jsonb_build_object('id',o,'status','confirmado','reenvio',true);
 end if;
 if not exists(select 1 from public.silos z where z.id=s and z.fazenda_id=f) or not exists(select 1 from public.lotes z where z.id=l and z.fazenda_id=f and z.ativo) then return jsonb_build_object('id',o,'status','conflito','motivo','silo_ou_lote_indisponivel');end if;
 -- Serialize offline writers for a lot/day; use the same silo lock as online trigger.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('offline-silagem-cabecas:'||f::text||':'||l::text||':'||d::text,0));
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('silo:'||s::text,0));
 if exists(select 1 from public.movimentos_silagem m where m.id=o) then return jsonb_build_object('id',o,'status','conflito','motivo','identificador_reutilizado');end if;
 if exists(select 1 from public.movimentos_silagem m where m.fazenda_id=f and m.silo_id=s and m.lote_id=l and m.data_movimento=d and m.tipo='fornecimento') then return jsonb_build_object('id',o,'status','conflito','motivo','fornecimento_na_data');end if;
 select coalesce(sum(case when m.tipo in ('saldo_inicial','colheita') then m.quantidade_kg else -m.quantidade_kg end),0),max(m.data_movimento) into saldo,ultima from public.movimentos_silagem m where m.fazenda_id=f and m.silo_id=s;
 if ultima is not null and d<ultima then return jsonb_build_object('id',o,'status','conflito','motivo','movimento_posterior');end if;
 if saldo<qty then return jsonb_build_object('id',o,'status','conflito','motivo','saldo_insuficiente');end if;
 select c.cabecas into heads from public.silagem_cabecas_dia c where c.fazenda_id=f and c.lote_id=l and c.data_trato=d;
 if found and heads<>h then return jsonb_build_object('id',o,'status','conflito','motivo','cabecas_divergentes');end if;
 begin
  insert into public.movimentos_silagem(id,fazenda_id,silo_id,tipo,colheita_id,lote_id,data_movimento,quantidade_kg,observacoes,usuario_id,destino_custo_venda)
   values(o,f,s,'fornecimento',null,l,d,qty,note,u,des);
  insert into public.silagem_cabecas_dia(fazenda_id,lote_id,data_trato,cabecas) values(f,l,d,h) on conflict(fazenda_id,lote_id,data_trato) do nothing;
  select c.cabecas into heads from public.silagem_cabecas_dia c where c.fazenda_id=f and c.lote_id=l and c.data_trato=d;
  -- If an online count raced the insert, roll back the supply too.
  if heads is distinct from h then raise exception 'Cabeças divergentes' using errcode='P7701';end if;
 exception when sqlstate 'P7701' then return jsonb_build_object('id',o,'status','conflito','motivo','cabecas_divergentes');
 when unique_violation then return jsonb_build_object('id',o,'status','conflito','motivo','fornecimento_na_data');
 end;
 insert into offline_internal.silagem_recibos(fazenda_id,operacao_id,usuario_id,payload) values(f,o,u,payload);
 return jsonb_build_object('id',o,'status','confirmado','reenvio',false);
end $$;
revoke all on function offline_internal.sync_silagem(uuid,uuid,uuid,uuid,date,bigint,integer,text,text) from public,anon,authenticated;
grant execute on function offline_internal.sync_silagem(uuid,uuid,uuid,uuid,date,bigint,integer,text,text) to authenticated;
create function public.sincronizar_silagem_offline(p_fazenda uuid,p_operacao uuid,p_silo uuid,p_lote uuid,p_data date,p_gramas bigint,p_cabecas integer,p_observacoes text,p_destino text)
returns jsonb language sql security invoker set search_path='' as $$select offline_internal.sync_silagem(p_fazenda,p_operacao,p_silo,p_lote,p_data,p_gramas,p_cabecas,p_observacoes,p_destino)$$;
revoke all on function public.sincronizar_silagem_offline(uuid,uuid,uuid,uuid,date,bigint,integer,text,text) from public,anon,authenticated;
grant execute on function public.sincronizar_silagem_offline(uuid,uuid,uuid,uuid,date,bigint,integer,text,text) to authenticated;
