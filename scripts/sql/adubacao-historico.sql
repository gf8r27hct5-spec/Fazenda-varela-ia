-- Prepared migration: apply only with the coordinated preview release.
create table public.aplicacoes_adubacao (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 piquete_id uuid not null,
 data_aplicacao date not null,
 produto text not null check(length(trim(produto)) between 1 and 120),
 metodo text not null check(metodo in ('granulado','foliar','outro')),
 area_ha numeric(12,3) not null check(area_ha>0),
 dose numeric(12,3) not null check(dose>0),
 unidade text not null check(unidade in ('kg','L')),
 densidade numeric(8,4) check(densidade>0 and densidade<=10),
 n_pct numeric(6,3) check(n_pct between 0 and 100),
 p_pct numeric(6,3) check(p_pct between 0 and 100),
 k_pct numeric(6,3) check(k_pct between 0 and 100),
 custo_estimado numeric(14,2) check(custo_estimado>=0),
 transacao_id uuid references public.transacoes(id) on delete restrict,
 valor_atribuido numeric(14,2) check(valor_atribuido>0),
 observacoes text check(length(observacoes)<=1000),
 usuario_id uuid not null default auth.uid(),
 criado_em timestamptz not null default now(),
 foreign key(fazenda_id,piquete_id) references public.piquetes(fazenda_id,id) on delete restrict,
 check(coalesce(n_pct,0)+coalesce(p_pct,0)+coalesce(k_pct,0)<=100),
 check(unidade='L' or densidade is null),
 check((transacao_id is null and valor_atribuido is null) or (transacao_id is not null and valor_atribuido is not null and custo_estimado is null))
);
alter table public.aplicacoes_adubacao enable row level security;
revoke all on public.aplicacoes_adubacao from public,anon,authenticated;
grant select,insert on public.aplicacoes_adubacao to authenticated;
create policy adubacao_proprietario_leitura on public.aplicacoes_adubacao for select to authenticated using(exists(select 1 from public.fazendas f where f.id=aplicacoes_adubacao.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy adubacao_proprietario_insercao on public.aplicacoes_adubacao for insert to authenticated with check(usuario_id=(select auth.uid()) and exists(select 1 from public.fazendas f where f.id=aplicacoes_adubacao.fazenda_id and f.proprietario_id=(select auth.uid())));
create index adubacao_fazenda_data_idx on public.aplicacoes_adubacao(fazenda_id,data_aplicacao desc,id);
create index adubacao_transacao_idx on public.aplicacoes_adubacao(transacao_id);
create function private.validar_adubacao() returns trigger language plpgsql security invoker set search_path='' as $$
declare a public.piquetes%rowtype; t public.transacoes%rowtype; usado numeric;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() then raise exception 'Usuário inválido'; end if;
 if new.data_aplicacao>(now() at time zone 'America/Belem')::date then raise exception 'Data futura'; end if;
 select * into a from public.piquetes where id=new.piquete_id and fazenda_id=new.fazenda_id and ativo;
 if not found or new.area_ha>a.area_ha then raise exception 'Área de aplicação inválida'; end if;
 if new.transacao_id is not null then
  select * into t from public.transacoes where id=new.transacao_id and fazenda_id=new.fazenda_id for update;
  if not found or t.tipo<>'despesa' or t.status not in ('pago','pendente') then raise exception 'Despesa indisponível'; end if;
  select coalesce(sum(valor_atribuido),0) into usado from public.aplicacoes_adubacao where transacao_id=t.id;
  if new.valor_atribuido is null or usado+new.valor_atribuido>t.valor then raise exception 'Valor superior ao saldo disponível da despesa'; end if;
 end if;
 return new;
end; $$;
create trigger validar_adubacao before insert on public.aplicacoes_adubacao for each row execute function private.validar_adubacao();
create function private.proteger_custo_adubacao() returns trigger language plpgsql security invoker set search_path='' as $$
declare usado numeric;
begin
 select coalesce(sum(valor_atribuido),0) into usado from public.aplicacoes_adubacao where transacao_id=old.id;
 if usado>0 and (new.valor<usado or new.tipo is distinct from old.tipo or new.fazenda_id is distinct from old.fazenda_id or new.status='cancelado') then raise exception 'Despesa vinculada a adubação'; end if;
 return new;
end; $$;
create trigger proteger_custo_adubacao before update on public.transacoes for each row execute function private.proteger_custo_adubacao();
