create table public.planos_adubacao(
id uuid primary key, fazenda_id uuid not null references public.fazendas(id), piquete_id uuid not null references public.piquetes(id),
produto text not null check(length(trim(produto)) between 1 and 120), area_ha numeric(12,3) not null check(area_ha>0 and area_ha<1000000000), dose_kg_ha numeric(12,3) not null check(dose_kg_ha>0 and dose_kg_ha<1000000000), preco_kg numeric(12,4) not null check(preco_kg>=0 and preco_kg<100000000), primeira_pct numeric(5,2) not null check(primeira_pct between 0 and 100), primeira_data date not null, segunda_data date not null check(segunda_data>=primeira_data), criado_em timestamptz not null default now(), usuario_id uuid not null default auth.uid());
alter table public.planos_adubacao enable row level security;
revoke all on public.planos_adubacao from public,anon,authenticated;
grant select,insert on public.planos_adubacao to authenticated;
create policy plano_read on public.planos_adubacao for select to authenticated using(exists(select 1 from public.fazendas f where f.id=planos_adubacao.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy plano_insert on public.planos_adubacao for insert to authenticated with check(usuario_id=(select auth.uid()) and exists(select 1 from public.fazendas f where f.id=planos_adubacao.fazenda_id and f.proprietario_id=(select auth.uid())) and exists(select 1 from public.piquetes p where p.id=planos_adubacao.piquete_id and p.fazenda_id=planos_adubacao.fazenda_id and p.ativo and p.area_ha>=planos_adubacao.area_ha));
create unique index plano_adubacao_identidade on public.planos_adubacao(fazenda_id,piquete_id,lower(trim(produto)),primeira_data,segunda_data,area_ha,dose_kg_ha);
