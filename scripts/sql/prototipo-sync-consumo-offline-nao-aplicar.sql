-- PROTÓTIPO QA. NÃO APLICAR EM PRODUÇÃO.
-- Requer a estrutura vigente de consumo, incluindo estorno e classificação.
-- A baixa física e o custo são exclusivamente responsabilidade do trigger existente.
create schema if not exists offline_internal;
revoke all on schema offline_internal from public,anon,authenticated;
grant usage on schema offline_internal to authenticated;
create table offline_internal.consumos_recibos(
 fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 operacao_id uuid not null, usuario_id uuid not null, payload jsonb not null,
 criado_em timestamptz not null default now(), primary key(fazenda_id,operacao_id)
);
alter table offline_internal.consumos_recibos enable row level security;
revoke all on offline_internal.consumos_recibos from public,anon,authenticated;
create function offline_internal.sync_consumo(f uuid,o uuid,p uuid,l uuid,s uuid,d date,g bigint,h integer,n text,des text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); rec offline_internal.consumos_recibos%rowtype;
 plan public.planos_suplementacao%rowtype; item public.estoque%rowtype;
 qty numeric:=g::numeric/1000; note text:=nullif(btrim(n),''); payload jsonb;
begin
 if u is null or f is null or not exists(select 1 from public.fazendas z where z.id=f and z.proprietario_id=u) then raise exception 'Acesso negado' using errcode='42501';end if;
 if o is null or p is null or l is null or s is null or d is null or d>(now() at time zone 'America/Belem')::date or g is null or g<1 or g>100000000000 or h is null or h not between 1 and 100000 or length(coalesce(note,''))>1000 or des is null or des not in ('revisar','venda','fora_venda','outra_receita') then raise exception 'Dados inválidos' using errcode='22023';end if;
 payload:=jsonb_build_object('plano_id',p,'lote_id',l,'estoque_id',s,'data_consumo',d,'quantidade_gramas',g,'cabecas',h,'observacoes',note,'destino_custo_venda',des);
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('offline-consumo:'||f::text||':'||o::text,0));
 select * into rec from offline_internal.consumos_recibos x where x.fazenda_id=f and x.operacao_id=o;
 if found then
  if rec.usuario_id<>u or rec.payload<>payload then return jsonb_build_object('id',o,'status','conflito','motivo','identificador_reutilizado');end if;
  if not exists(select 1 from public.consumos_suplementacao c join public.movimentacoes_estoque m on m.id=c.movimentacao_id and m.fazenda_id=c.fazenda_id
    where c.id=o and c.fazenda_id=f and c.plano_id=p and c.lote_id=l and c.estoque_id=s and c.data_consumo=d and c.quantidade_kg=qty and c.cabecas=h and c.observacoes is not distinct from note and c.destino_custo_venda=des and c.estornado_em is null
    and m.tipo='saida' and m.estoque_id=s and m.lote_id=l and m.quantidade=qty and m.valor_total is not distinct from c.custo_total and m.data_movimentacao=d)
    then return jsonb_build_object('id',o,'status','conflito','motivo','registro_alterado_ou_excluido');end if;
  return jsonb_build_object('id',o,'status','confirmado','reenvio',true);
 end if;
 select * into plan from public.planos_suplementacao x where x.id=p and x.fazenda_id=f for share;
 if not found or plan.lote_id is distinct from l or plan.produto_snapshot->>'estoque_id' is distinct from s::text or d<plan.inicio or d>=plan.inicio+plan.dias then
  return jsonb_build_object('id',o,'status','conflito','motivo','plano_alterado');
 end if;
 if not exists(select 1 from public.lotes x where x.id=l and x.fazenda_id=f and x.ativo) then return jsonb_build_object('id',o,'status','conflito','motivo','plano_alterado');end if;
 select * into item from public.estoque x where x.id=s and x.fazenda_id=f and x.ativo and lower(btrim(x.unidade))='kg' for update;
 if not found then return jsonb_build_object('id',o,'status','conflito','motivo','estoque_indisponivel');end if;
 if exists(select 1 from public.consumos_suplementacao c where c.fazenda_id=f and c.lote_id=l and c.estoque_id=s and c.data_consumo=d and c.estornado_em is null) then
  return jsonb_build_object('id',o,'status','conflito','motivo','consumo_na_data');
 end if;
 if item.quantidade_atual is null or item.quantidade_atual<qty then return jsonb_build_object('id',o,'status','conflito','motivo','estoque_indisponivel');end if;
 if exists(select 1 from public.movimentacoes_estoque m where m.fazenda_id=f and m.estoque_id=s and m.data_movimentacao>d) then return jsonb_build_object('id',o,'status','conflito','motivo','movimento_posterior');end if;
 -- Never use ON CONFLICT DO NOTHING with the side-effecting BEFORE INSERT trigger.
 -- Exception rollback undoes any partial stock side effects.
 begin
  insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas,observacoes,destino_custo_venda,usuario_id)
   values(o,f,p,d,qty,h,note,des,u);
 exception when unique_violation then return jsonb_build_object('id',o,'status','conflito','motivo','consumo_na_data');
 end;
 insert into offline_internal.consumos_recibos(fazenda_id,operacao_id,usuario_id,payload) values(f,o,u,payload);
 return jsonb_build_object('id',o,'status','confirmado','reenvio',false);
end $$;
revoke all on function offline_internal.sync_consumo(uuid,uuid,uuid,uuid,uuid,date,bigint,integer,text,text) from public,anon,authenticated;
grant execute on function offline_internal.sync_consumo(uuid,uuid,uuid,uuid,uuid,date,bigint,integer,text,text) to authenticated;
create function public.sincronizar_consumo_offline(p_fazenda uuid,p_operacao uuid,p_plano uuid,p_lote uuid,p_estoque uuid,p_data date,p_gramas bigint,p_cabecas integer,p_observacoes text,p_destino text)
returns jsonb language sql security invoker set search_path='' as $$select offline_internal.sync_consumo(p_fazenda,p_operacao,p_plano,p_lote,p_estoque,p_data,p_gramas,p_cabecas,p_observacoes,p_destino)$$;
revoke all on function public.sincronizar_consumo_offline(uuid,uuid,uuid,uuid,uuid,date,bigint,integer,text,text) from public,anon,authenticated;
grant execute on function public.sincronizar_consumo_offline(uuid,uuid,uuid,uuid,uuid,date,bigint,integer,text,text) to authenticated;
