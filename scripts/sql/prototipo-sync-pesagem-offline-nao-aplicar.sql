-- PROTÓTIPO PARA POSTGRESQL DESCARTÁVEL. NÃO APLICAR EM PRODUÇÃO.
-- Recibo privado e imutável, independente da exclusão posterior da pesagem.
create table private.pesagens_offline_recibos (
 fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 operacao_id uuid not null,
 usuario_id uuid not null,
 animal_id uuid not null,
 lote_id uuid,
 data_pesagem date not null,
 peso_kg numeric(10,2) not null,
 observacoes text,
 criado_em timestamptz not null default now(),
 primary key(fazenda_id,operacao_id)
);
alter table private.pesagens_offline_recibos enable row level security;
revoke all on private.pesagens_offline_recibos from public,anon,authenticated;
-- Definer isolates the ledger from direct clients. All identity and ownership checks are explicit;
-- search_path is empty; no dynamic SQL or user-supplied owner is trusted.
create function private.sincronizar_pesagem_offline(p_fazenda uuid,p_operacao uuid,p_animal uuid,p_lote uuid,p_data date,p_peso numeric,p_observacoes text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_uid uuid:=auth.uid();
 v_rec private.pesagens_offline_recibos%rowtype;
 v_animal public.animais%rowtype;
 v_note text:=nullif(btrim(p_observacoes),'');
 v_day date:=(now() at time zone 'America/Belem')::date;
begin
 if v_uid is null or p_fazenda is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=v_uid) then
  raise exception 'Acesso negado' using errcode='42501';
 end if;
 if p_operacao is null or p_animal is null or p_data is null or p_data>v_day or p_data<v_day-3650
   or p_peso is null or p_peso::text in ('NaN','Infinity','-Infinity') or p_peso<0.01 or p_peso>3000 or round(p_peso,2)<>p_peso or length(coalesce(v_note,''))>500 then
  raise exception 'Dados inválidos' using errcode='22023';
 end if;
 -- Serialize retries of the same operation; animal row lock serializes distinct offline operations.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_fazenda::text||':'||p_operacao::text,0));
 select * into v_rec from private.pesagens_offline_recibos r where r.fazenda_id=p_fazenda and r.operacao_id=p_operacao;
 if found then
  if v_rec.usuario_id<>v_uid or v_rec.animal_id<>p_animal or v_rec.lote_id is distinct from p_lote or v_rec.data_pesagem<>p_data or v_rec.peso_kg<>p_peso or v_rec.observacoes is distinct from v_note then
   return jsonb_build_object('status','conflito','motivo','identificador_reutilizado','id',p_operacao);
  end if;
  if not exists(select 1 from public.pesagens p where p.id=p_operacao and p.fazenda_id=p_fazenda and p.animal_id=p_animal and p.lote_id is not distinct from p_lote and p.data_pesagem=p_data and p.peso_kg=p_peso and p.observacoes is not distinct from v_note) then
   return jsonb_build_object('status','conflito','motivo','registro_alterado_ou_excluido','id',p_operacao);
  end if;
  return jsonb_build_object('status','confirmado','id',p_operacao,'reenvio',true);
 end if;
 select a.* into v_animal from public.animais a where a.id=p_animal and a.fazenda_id=p_fazenda for update;
 if not found or v_animal.sistema<>'corte' or v_animal.status<>'ativo' or v_animal.lote_id is distinct from p_lote or (v_animal.data_entrada is not null and p_data<v_animal.data_entrada) then
  return jsonb_build_object('status','conflito','motivo','animal_ou_lote_alterado','id',p_operacao);
 end if;
 if exists(select 1 from public.pesagens p where p.fazenda_id=p_fazenda and p.animal_id=p_animal and p.data_pesagem=p_data) then
  return jsonb_build_object('status','conflito','motivo','pesagem_na_data','id',p_operacao);
 end if;
 -- Do not overwrite an existing record even if the supplied UUID collides.
 insert into public.pesagens(id,fazenda_id,animal_id,lote_id,data_pesagem,peso_kg,observacoes)
 values(p_operacao,p_fazenda,p_animal,p_lote,p_data,p_peso,v_note)
 on conflict(id) do nothing;
 if not found then return jsonb_build_object('status','conflito','motivo','identificador_reutilizado','id',p_operacao);end if;
 insert into private.pesagens_offline_recibos(fazenda_id,operacao_id,usuario_id,animal_id,lote_id,data_pesagem,peso_kg,observacoes)
 values(p_fazenda,p_operacao,v_uid,p_animal,p_lote,p_data,p_peso,v_note);
 -- A late-arriving historical weighing must not overwrite a more recent weight.
 update public.animais a set peso_atual=p_peso,data_ultima_pesagem=p_data
 where a.id=p_animal and a.fazenda_id=p_fazenda
 and (a.data_ultima_pesagem is null or a.data_ultima_pesagem<=p_data)
 and not exists(select 1 from public.pesagens p where p.fazenda_id=p_fazenda and p.animal_id=p_animal and p.data_pesagem>p_data);
 return jsonb_build_object('status','confirmado','id',p_operacao,'reenvio',false);
end $$;
revoke all on function private.sincronizar_pesagem_offline(uuid,uuid,uuid,uuid,date,numeric,text) from public,anon,authenticated;
grant execute on function private.sincronizar_pesagem_offline(uuid,uuid,uuid,uuid,date,numeric,text) to authenticated;

-- Keep elevated implementation in the non-exposed schema. Public RPC preserves contract.
create function public.sincronizar_pesagem_offline(p_fazenda uuid,p_operacao uuid,p_animal uuid,p_lote uuid,p_data date,p_peso numeric,p_observacoes text default null)
returns jsonb language sql security invoker set search_path='' as $$select private.sincronizar_pesagem_offline(p_fazenda,p_operacao,p_animal,p_lote,p_data,p_peso,p_observacoes)$$;
revoke all on function public.sincronizar_pesagem_offline(uuid,uuid,uuid,uuid,date,numeric,text) from public,anon,authenticated;
grant execute on function public.sincronizar_pesagem_offline(uuid,uuid,uuid,uuid,date,numeric,text) to authenticated;
