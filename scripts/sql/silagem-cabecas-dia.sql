-- Apply after silos.sql. Rollback before activation: drop table public.silagem_cabecas_dia; after activation preserve/export records first.
create table public.silagem_cabecas_dia(
 fazenda_id uuid not null references public.fazendas(id),
 lote_id uuid not null references public.lotes(id),
 data_trato date not null,
 cabecas integer not null check(cabecas>0),
 criado_em timestamptz not null default now(),
 primary key(fazenda_id,lote_id,data_trato)
);
alter table public.silagem_cabecas_dia enable row level security;
revoke all on public.silagem_cabecas_dia from public,anon,authenticated;
grant select,insert on public.silagem_cabecas_dia to authenticated;
create policy owner_read on public.silagem_cabecas_dia for select to authenticated using(exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())));
create policy owner_insert on public.silagem_cabecas_dia for insert to authenticated with check(exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())) and exists(select 1 from public.movimentos_silagem m where m.fazenda_id=silagem_cabecas_dia.fazenda_id and m.lote_id=silagem_cabecas_dia.lote_id and m.data_movimento=data_trato and m.tipo='fornecimento'));
