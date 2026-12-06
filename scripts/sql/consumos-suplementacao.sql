-- Prepared migration: requires suplementos-catalogo.sql. Do not apply before coordinated release.
create table public.consumos_suplementacao (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 plano_id uuid not null references public.planos_suplementacao(id) on delete restrict,
 lote_id uuid not null references public.lotes(id) on delete restrict,
 estoque_id uuid not null references public.estoque(id) on delete restrict,
 data_consumo date not null,
 quantidade_kg numeric(14,3) not null check(quantidade_kg>0),
 cabecas integer not null check(cabecas between 1 and 100000),
 custo_kg numeric(14,6) check(custo_kg>=0),
 custo_total numeric(16,2) check(custo_total>=0),
 movimentacao_id uuid not null unique references public.movimentacoes_estoque(id) on delete restrict,
 observacoes text check(length(observacoes)<=1000),
 usuario_id uuid not null default auth.uid(),
 criado_em timestamptz not null default now(),
 unique(fazenda_id,lote_id,estoque_id,data_consumo)
);
alter table public.consumos_suplementacao enable row level security;
revoke all on public.consumos_suplementacao from public,anon,authenticated;
grant select,insert on public.consumos_suplementacao to authenticated;
create policy consumos_owner_read on public.consumos_suplementacao for select to authenticated using(exists(select 1 from public.fazendas f where f.id=consumos_suplementacao.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy consumos_owner_insert on public.consumos_suplementacao for insert to authenticated with check(usuario_id=(select auth.uid()) and exists(select 1 from public.fazendas f where f.id=consumos_suplementacao.fazenda_id and f.proprietario_id=(select auth.uid())));
create index consumos_plano_data_idx on public.consumos_suplementacao(plano_id,data_consumo);
create function private.registrar_consumo_suplemento() returns trigger language plpgsql security invoker set search_path='' as $$
declare p public.planos_suplementacao%rowtype; e public.estoque%rowtype;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() or not exists(select 1 from public.fazendas f where f.id=new.fazenda_id and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 select * into p from public.planos_suplementacao where id=new.plano_id and fazenda_id=new.fazenda_id;
 if not found or new.data_consumo<p.inicio or new.data_consumo>=p.inicio+p.dias or new.data_consumo>(now() at time zone 'America/Belem')::date then raise exception 'Data ou plano inválido'; end if;
 if nullif(p.produto_snapshot->>'estoque_id','') is null then raise exception 'Plano sem estoque vinculado'; end if;
 new.lote_id:=p.lote_id; new.estoque_id:=(p.produto_snapshot->>'estoque_id')::uuid;
 select * into e from public.estoque where id=new.estoque_id and fazenda_id=new.fazenda_id and ativo and lower(trim(unidade))='kg' for update;
 if not found or new.quantidade_kg is null or new.quantidade_kg<=0 or e.quantidade_atual<new.quantidade_kg then raise exception 'Estoque insuficiente ou indisponível'; end if;
 new.custo_kg:=e.custo_medio; new.custo_total:=round(new.quantidade_kg*new.custo_kg,2); new.movimentacao_id:=new.id;
 insert into public.movimentacoes_estoque(id,fazenda_id,estoque_id,lote_id,tipo,quantidade,valor_total,data_movimentacao,motivo,observacoes) values(new.id,new.fazenda_id,new.estoque_id,new.lote_id,'saida',new.quantidade_kg,new.custo_total,new.data_consumo,'Consumo de suplementação','Plano '||p.id::text);
 update public.estoque set quantidade_atual=quantidade_atual-new.quantidade_kg where id=e.id and fazenda_id=new.fazenda_id;
 return new;
end; $$;
create trigger registrar_consumo_suplemento before insert on public.consumos_suplementacao for each row execute function private.registrar_consumo_suplemento();
create function private.proteger_movimento_suplemento() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.consumos_suplementacao c where c.movimentacao_id=old.id) then raise exception 'Movimento de suplementação protegido'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end; $$;
create trigger proteger_movimento_suplemento before update or delete on public.movimentacoes_estoque for each row execute function private.proteger_movimento_suplemento();
