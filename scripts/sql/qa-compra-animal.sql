-- Explicit registration of an acquisition already recorded in the animal file.
-- Historical animals are never migrated into finance automatically.
alter table public.transacoes add column aquisicao_animal boolean not null default false;
alter table public.transacoes add constraint aquisicao_animal_consistente check(not aquisicao_animal or (animal_id is not null and tipo='despesa' and valor>0));
create unique index transacao_aquisicao_unica on public.transacoes(fazenda_id,animal_id) where aquisicao_animal;
create or replace function public.registrar_compra_animal(p_fazenda uuid,p_animal uuid,p_status text,p_vencimento date,p_pagamento date,p_fornecedor text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare a public.animais%rowtype; centro uuid; tx uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 select * into a from public.animais where id=p_animal and fazenda_id=p_fazenda for update;
 if not found or a.valor_compra is null or a.valor_compra<=0 or a.data_entrada is null or a.data_entrada>(now() at time zone 'America/Belem')::date then raise exception 'Informe valor e data de aquisição na ficha'; end if;
 if p_status is null or p_status not in ('pago','pendente') or (p_status='pago' and (p_pagamento is null or p_pagamento>(now() at time zone 'America/Belem')::date)) or (p_status='pendente' and p_pagamento is not null) or length(coalesce(p_fornecedor,''))>180 then raise exception 'Dados de pagamento inválidos'; end if;
 if exists(select 1 from public.transacoes where fazenda_id=p_fazenda and animal_id=p_animal and (aquisicao_animal or (tipo='despesa' and categoria ilike '%compra%gado%'))) then raise exception 'Aquisição já registrada'; end if;
 select id into centro from public.centros_custo where fazenda_id=p_fazenda and ativo and lower(trim(nome))=any(case when a.sistema='leite' then array['leite','gado de leite','gado leiteiro'] else array['corte','gado de corte','gado branco'] end) order by id limit 1;
 if centro is null then
  insert into public.centros_custo(fazenda_id,nome) values(p_fazenda,case when a.sistema='leite' then 'Leite' else 'Corte' end) on conflict do nothing;
  select id into centro from public.centros_custo where fazenda_id=p_fazenda and ativo and lower(trim(nome))=case when a.sistema='leite' then 'leite' else 'corte' end order by id limit 1;
 end if;
 if centro is null then raise exception 'Centro de custo indisponível'; end if;
 insert into public.transacoes(fazenda_id,animal_id,lote_id,centro_custo_id,tipo,categoria,descricao,valor,data_competencia,data_vencimento,data_pagamento,status,origem,fornecedor_cliente,aquisicao_animal)
 values(p_fazenda,a.id,a.lote_id,centro,'despesa','Compra de gado','Aquisição: '||a.identificacao,a.valor_compra,a.data_entrada,p_vencimento,p_pagamento,p_status,'manual',nullif(trim(p_fornecedor),''),true) returning id into tx;
 return tx;
end; $$;
revoke execute on function public.registrar_compra_animal(uuid,uuid,text,date,date,text) from public,anon;
grant execute on function public.registrar_compra_animal(uuid,uuid,text,date,date,text) to authenticated;
create or replace function private.proteger_aquisicao_animal() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.aquisicao_animal then
  if tg_op='DELETE' then raise exception 'Aquisição vinculada: exclusão bloqueada'; end if;
  if new.valor is distinct from old.valor or new.animal_id is distinct from old.animal_id or new.fazenda_id is distinct from old.fazenda_id or new.aquisicao_animal is distinct from old.aquisicao_animal or new.data_competencia is distinct from old.data_competencia or new.tipo is distinct from old.tipo or new.status='cancelado' then raise exception 'Aquisição vinculada: dados de compra bloqueados'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end; $$;
create trigger proteger_aquisicao_animal before update or delete on public.transacoes for each row execute function private.proteger_aquisicao_animal();
create or replace function private.proteger_valor_animal() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (new.valor_compra is distinct from old.valor_compra or new.data_entrada is distinct from old.data_entrada) and exists(select 1 from public.transacoes where animal_id=old.id and fazenda_id=old.fazenda_id and aquisicao_animal) then raise exception 'Aquisição vinculada: valor e data de entrada bloqueados'; end if;
 return new;
end; $$;
create trigger proteger_valor_animal before update on public.animais for each row execute function private.proteger_valor_animal();
