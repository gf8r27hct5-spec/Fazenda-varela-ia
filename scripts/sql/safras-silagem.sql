-- Requires adubacao-historico.sql. Prepared, not applied.
create table public.safras_silagem (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 piquete_id uuid not null,
 nome text not null check(length(trim(nome)) between 1 and 120),
 cultura text not null check(cultura in ('milho','sorgo','mombaca','capim','milheto','outro')),
 cultivar text check(length(cultivar)<=120),
 area_ha numeric(12,3) not null check(area_ha>0),
 data_plantio date not null,
 produtividade_prevista numeric(12,3) check(produtividade_prevista>0),
 observacoes text check(length(observacoes)<=1000),
 criado_em timestamptz not null default now(),
 foreign key(fazenda_id,piquete_id) references public.piquetes(fazenda_id,id) on delete restrict
);
create table public.colheitas_silagem (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 safra_id uuid not null unique references public.safras_silagem(id) on delete restrict,
 data_colheita date not null,
 quantidade_kg numeric(14,3) not null check(quantidade_kg>0),
 ms_pct numeric(6,3) check(ms_pct>0 and ms_pct<=100),
 perdas_previstas_pct numeric(6,3) check(perdas_previstas_pct>=0 and perdas_previstas_pct<100),
 silo text not null check(length(trim(silo)) between 1 and 120),
 observacoes text check(length(observacoes)<=1000),
 criado_em timestamptz not null default now()
);
create table public.custos_silagem (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 safra_id uuid not null references public.safras_silagem(id) on delete restrict,
 transacao_id uuid not null references public.transacoes(id) on delete restrict,
 valor_atribuido numeric(14,2) not null check(valor_atribuido>0),
 etapa text not null check(etapa in ('preparo','sementes','adubacao','defensivos','plantio','colheita','transporte','ensilagem','outro')),
 criado_em timestamptz not null default now(),
 unique(safra_id,transacao_id)
);
do $$ declare t text; begin
 foreach t in array array['safras_silagem','colheitas_silagem','custos_silagem'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert on public.%I to authenticated',t);
 execute format('create policy owner_read on public.%I for select to authenticated using(exists(select 1 from public.fazendas f where f.id=%I.fazenda_id and f.proprietario_id=(select auth.uid())))',t,t);
 execute format('create policy owner_insert on public.%I for insert to authenticated with check(exists(select 1 from public.fazendas f where f.id=%I.fazenda_id and f.proprietario_id=(select auth.uid())))',t,t);
 end loop;
end $$;
create index custos_silagem_transacao_idx on public.custos_silagem(transacao_id);
create index safras_silagem_fazenda_idx on public.safras_silagem(fazenda_id,data_plantio desc);
create function private.validar_safra_silagem() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.data_plantio>(now() at time zone 'America/Belem')::date or not exists(select 1 from public.piquetes p where p.id=new.piquete_id and p.fazenda_id=new.fazenda_id and p.ativo and p.area_ha>=new.area_ha) then raise exception 'Data ou área inválida'; end if;
 return new;
end; $$;
create trigger validar_safra_silagem before insert on public.safras_silagem for each row execute function private.validar_safra_silagem();
create function private.validar_colheita_silagem() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.data_colheita>(now() at time zone 'America/Belem')::date or not exists(select 1 from public.safras_silagem s where s.id=new.safra_id and s.fazenda_id=new.fazenda_id and s.data_plantio<=new.data_colheita) then raise exception 'Safra ou data inválida'; end if;
 return new;
end; $$;
create trigger validar_colheita_silagem before insert on public.colheitas_silagem for each row execute function private.validar_colheita_silagem();
create function private.validar_custo_silagem() returns trigger language plpgsql security invoker set search_path='' as $$
declare t public.transacoes%rowtype; usado numeric;
begin
 if not exists(select 1 from public.safras_silagem s where s.id=new.safra_id and s.fazenda_id=new.fazenda_id) then raise exception 'Safra inválida'; end if;
 select * into t from public.transacoes where id=new.transacao_id and fazenda_id=new.fazenda_id for update;
 if not found or t.tipo<>'despesa' or t.status not in ('pago','pendente') or t.aquisicao_animal or t.origem='saida' then raise exception 'Despesa indisponível'; end if;
 select coalesce((select sum(valor_atribuido) from public.custos_silagem where transacao_id=t.id),0)+coalesce((select sum(valor_atribuido) from public.aplicacoes_adubacao where transacao_id=t.id),0) into usado;
 if usado+new.valor_atribuido>t.valor then raise exception 'Valor superior ao saldo disponível da despesa'; end if;
 return new;
end; $$;
create trigger validar_custo_silagem before insert on public.custos_silagem for each row execute function private.validar_custo_silagem();
create or replace function private.validar_adubacao() returns trigger language plpgsql security invoker set search_path='' as $$
declare a public.piquetes%rowtype; t public.transacoes%rowtype; usado numeric;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() then raise exception 'Usuário inválido'; end if;
 if new.data_aplicacao>(now() at time zone 'America/Belem')::date then raise exception 'Data futura'; end if;
 select * into a from public.piquetes where id=new.piquete_id and fazenda_id=new.fazenda_id and ativo;
 if not found or new.area_ha>a.area_ha then raise exception 'Área de aplicação inválida'; end if;
 if new.transacao_id is not null then
  select * into t from public.transacoes where id=new.transacao_id and fazenda_id=new.fazenda_id for update;
  if not found or t.tipo<>'despesa' or t.status not in ('pago','pendente') then raise exception 'Despesa indisponível'; end if;
  select coalesce((select sum(valor_atribuido) from public.aplicacoes_adubacao where transacao_id=t.id),0)+coalesce((select sum(valor_atribuido) from public.custos_silagem where transacao_id=t.id),0) into usado;
  if new.valor_atribuido is null or usado+new.valor_atribuido>t.valor then raise exception 'Valor superior ao saldo disponível da despesa'; end if;
 end if;
 return new;
end; $$;

create or replace function private.proteger_custo_adubacao() returns trigger language plpgsql security invoker set search_path='' as $$
declare usado numeric;
begin
 select coalesce((select sum(valor_atribuido) from public.aplicacoes_adubacao where transacao_id=old.id),0)+coalesce((select sum(valor_atribuido) from public.custos_silagem where transacao_id=old.id),0) into usado;
 if usado>0 and (new.valor<usado or new.tipo is distinct from old.tipo or new.fazenda_id is distinct from old.fazenda_id or new.status='cancelado') then raise exception 'Despesa vinculada a adubação ou silagem'; end if;
 return new;
end; $$;

