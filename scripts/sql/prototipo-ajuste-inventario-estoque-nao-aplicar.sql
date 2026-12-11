-- PROTÓTIPO: somente após a proteção de estoque, em banco descartável.
-- Ajuste de inventário físico, não compra, consumo, receita, nem correção de preço.
create table public.ajustes_inventario_estoque(
 id uuid primary key,
 fazenda_id uuid not null,
 estoque_id uuid not null,
 movimento_id uuid not null unique,
 saldo_anterior numeric(14,3) not null,
 saldo_contado numeric(14,3) not null,
 custo_unitario numeric(14,4) not null,
 motivo text not null check(length(btrim(motivo)) between 10 and 500),
 criado_por uuid not null,
 criado_em timestamptz not null default now(),
 foreign key(fazenda_id,estoque_id) references public.estoque(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,movimento_id) references public.movimentacoes_estoque(fazenda_id,id) on delete restrict,
 check(saldo_anterior>=0 and saldo_contado>=0 and saldo_anterior<>saldo_contado and custo_unitario>0)
);
alter table public.ajustes_inventario_estoque enable row level security;
revoke all on public.ajustes_inventario_estoque from public,anon,authenticated;
grant select on public.ajustes_inventario_estoque to authenticated;
create policy leitura_ajuste_proprietario on public.ajustes_inventario_estoque for select to authenticated using(exists(select 1 from public.fazendas f where f.id=ajustes_inventario_estoque.fazenda_id and f.proprietario_id=(select auth.uid())));
create function private.ajustar_inventario_estoque(p_fazenda uuid,p_id uuid,p_estoque uuid,p_saldo_esperado numeric,p_custo_esperado numeric,p_contagem numeric,p_motivo text)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); s public.estoque%rowtype; a public.ajustes_inventario_estoque%rowtype; delta numeric; mov uuid; reason text:=btrim(p_motivo); d date:=(now() at time zone 'America/Belem')::date;
begin
 if u is null or not exists(select 1 from public.fazendas where id=p_fazenda and proprietario_id=u) then raise exception 'Fazenda indisponível' using errcode='42501';end if;
 if p_id is null or p_estoque is null or reason is null or length(reason) not between 10 and 500 or p_saldo_esperado is null or p_custo_esperado is null or p_contagem is null or p_saldo_esperado::text in ('NaN','Infinity','-Infinity') or p_custo_esperado::text in ('NaN','Infinity','-Infinity') or p_contagem::text in ('NaN','Infinity','-Infinity') or p_saldo_esperado not between 0 and 100000000 or p_contagem not between 0 and 100000000 or p_custo_esperado<=0 or p_custo_esperado>100000000 or round(p_contagem,3)<>p_contagem or round(p_saldo_esperado,3)<>p_saldo_esperado or round(p_custo_esperado,4)<>p_custo_esperado then raise exception 'Contagem ou justificativa inválida' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('ajuste-inventario:'||p_id::text,0));
 select * into a from public.ajustes_inventario_estoque where id=p_id and fazenda_id=p_fazenda;
 if found then
  if a.estoque_id=p_estoque and a.saldo_anterior=p_saldo_esperado and a.saldo_contado=p_contagem and a.custo_unitario=p_custo_esperado and a.motivo=reason and a.criado_por=u then return a.id;end if;
  raise exception 'Identificador de ajuste já utilizado' using errcode='23505';
 end if;
 select * into s from public.estoque where id=p_estoque and fazenda_id=p_fazenda and ativo for update;
 if not found then raise exception 'Item indisponível' using errcode='42501';end if;
 if s.quantidade_atual is distinct from p_saldo_esperado or s.custo_medio is distinct from p_custo_esperado then raise exception 'Saldo ou custo mudou; refaça a conferência' using errcode='22023';end if;
 if exists(select 1 from public.movimentacoes_estoque where fazenda_id=p_fazenda and estoque_id=p_estoque and data_movimentacao>d) then raise exception 'Movimentação futura impede ajuste' using errcode='22023';end if;
 delta:=p_contagem-s.quantidade_atual;
 if delta=0 then raise exception 'Nenhuma diferença de inventário' using errcode='22023';end if;
 insert into public.movimentacoes_estoque(fazenda_id,estoque_id,tipo,quantidade,valor_total,data_movimentacao,motivo,observacoes)
 values(p_fazenda,p_estoque,case when delta>0 then 'entrada' else 'saida' end,abs(delta),round(abs(delta)*s.custo_medio,2),d,'Ajuste de inventário físico',reason) returning id into mov;
 update public.estoque set quantidade_atual=p_contagem where id=s.id and fazenda_id=p_fazenda;
 insert into public.ajustes_inventario_estoque(id,fazenda_id,estoque_id,movimento_id,saldo_anterior,saldo_contado,custo_unitario,motivo,criado_por) values(p_id,p_fazenda,s.id,mov,s.quantidade_atual,p_contagem,s.custo_medio,reason,u);
 return p_id;
end $fn$;
revoke all on function private.ajustar_inventario_estoque(uuid,uuid,uuid,numeric,numeric,numeric,text) from public,anon,authenticated;
grant execute on function private.ajustar_inventario_estoque(uuid,uuid,uuid,numeric,numeric,numeric,text) to authenticated;
create function public.ajustar_inventario_estoque(p_fazenda uuid,p_id uuid,p_estoque uuid,p_saldo_esperado numeric,p_custo_esperado numeric,p_contagem numeric,p_motivo text)
returns uuid language sql security invoker set search_path='' as $$select private.ajustar_inventario_estoque(p_fazenda,p_id,p_estoque,p_saldo_esperado,p_custo_esperado,p_contagem,p_motivo)$$;
revoke all on function public.ajustar_inventario_estoque(uuid,uuid,uuid,numeric,numeric,numeric,text) from public,anon,authenticated;
grant execute on function public.ajustar_inventario_estoque(uuid,uuid,uuid,numeric,numeric,numeric,text) to authenticated;
