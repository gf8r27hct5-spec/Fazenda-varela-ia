-- PROTÓTIPO DE QA. NÃO APLICAR EM PRODUÇÃO.
-- O total do tanque não pode ser somado a lançamentos existentes da mesma data.
create table private.leite_offline_recibos (
 fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 operacao_id uuid not null, usuario_id uuid not null, data_producao date not null,
 litros numeric not null, preco_litro numeric, criado_em timestamptz not null default now(),
 primary key(fazenda_id,operacao_id)
);
alter table private.leite_offline_recibos enable row level security;
revoke all on private.leite_offline_recibos from public,anon,authenticated;
create function private.sincronizar_leite_offline(p_fazenda uuid,p_operacao uuid,p_data date,p_litros numeric,p_preco numeric)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_uid uuid:=auth.uid();
 v_day date:=(now() at time zone 'America/Belem')::date;
 v_rec private.leite_offline_recibos%rowtype;
begin
 if v_uid is null or p_fazenda is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=v_uid) then
  raise exception 'Acesso negado' using errcode='42501';
 end if;
 if p_operacao is null or p_data is null or p_data>v_day or p_data<v_day-3650
  or p_litros is null or p_litros::text in ('NaN','Infinity','-Infinity') or p_litros<0.01 or p_litros>100000 or round(p_litros,2)<>p_litros
  or (p_preco is not null and (p_preco::text in ('NaN','Infinity','-Infinity') or p_preco<0 or p_preco>100 or round(p_preco,2)<>p_preco)) then
  raise exception 'Dados inválidos' using errcode='22023';
 end if;
 -- Serialize legacy INSERT/UPDATE/DELETE during this check and write.
 -- QA-only coarse lock: review scalability and online mutation rules before release.
 lock table public.producao_leite in share row exclusive mode;
 select * into v_rec from private.leite_offline_recibos r where r.fazenda_id=p_fazenda and r.operacao_id=p_operacao;
 if found then
  if v_rec.usuario_id<>v_uid or v_rec.data_producao<>p_data or v_rec.litros<>p_litros or v_rec.preco_litro is distinct from p_preco then
   return jsonb_build_object('status','conflito','motivo','identificador_reutilizado','id',p_operacao);
  end if;
  if not exists(select 1 from public.producao_leite m where m.id=p_operacao and m.fazenda_id=p_fazenda and m.animal_id is null and m.turno='total_dia' and m.data_producao=p_data and m.litros=p_litros and m.preco_litro is not distinct from p_preco) then
   return jsonb_build_object('status','conflito','motivo','registro_alterado_ou_excluido','id',p_operacao);
  end if;
  if exists(select 1 from public.producao_leite m where m.fazenda_id=p_fazenda and m.data_producao=p_data and m.id<>p_operacao) then
   return jsonb_build_object('status','conflito','motivo','producao_na_data','id',p_operacao);
  end if;
  return jsonb_build_object('status','confirmado','id',p_operacao,'reenvio',true);
 end if;
 if exists(select 1 from public.producao_leite m where m.fazenda_id=p_fazenda and m.data_producao=p_data) then
  return jsonb_build_object('status','conflito','motivo','producao_na_data','id',p_operacao);
 end if;
 insert into public.producao_leite(id,fazenda_id,animal_id,data_producao,turno,litros,preco_litro)
 values(p_operacao,p_fazenda,null,p_data,'total_dia',p_litros,p_preco) on conflict(id) do nothing;
 if not found then return jsonb_build_object('status','conflito','motivo','identificador_reutilizado','id',p_operacao);end if;
 insert into private.leite_offline_recibos(fazenda_id,operacao_id,usuario_id,data_producao,litros,preco_litro)
 values(p_fazenda,p_operacao,v_uid,p_data,p_litros,p_preco);
 return jsonb_build_object('status','confirmado','id',p_operacao,'reenvio',false);
end $$;
revoke all on function private.sincronizar_leite_offline(uuid,uuid,date,numeric,numeric) from public,anon,authenticated;
grant execute on function private.sincronizar_leite_offline(uuid,uuid,date,numeric,numeric) to authenticated;

-- Keep elevated implementation in the non-exposed schema. Public RPC preserves contract.
create function public.sincronizar_leite_offline(p_fazenda uuid,p_operacao uuid,p_data date,p_litros numeric,p_preco numeric)
returns jsonb language sql security invoker set search_path='' as $$select private.sincronizar_leite_offline(p_fazenda,p_operacao,p_data,p_litros,p_preco)$$;
revoke all on function public.sincronizar_leite_offline(uuid,uuid,date,numeric,numeric) from public,anon,authenticated;
grant execute on function public.sincronizar_leite_offline(uuid,uuid,date,numeric,numeric) to authenticated;
