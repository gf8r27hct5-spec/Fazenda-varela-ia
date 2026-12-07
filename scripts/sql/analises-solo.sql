-- Preparação para homologação; não aplicar isoladamente.
create table public.analises_solo (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 piquete_id uuid not null references public.piquetes(id) on delete restrict,
 laboratorio text not null check(length(trim(laboratorio)) between 1 and 200),
 amostra text not null check(length(trim(amostra)) between 1 and 150),
 coleta date, entrada_lab date, emissao date,
 profundidade_inicio numeric not null check(profundidade_inicio between 0 and 300),
 profundidade_fim numeric not null check(profundidade_fim>profundidade_inicio and profundidade_fim<=300),
 cultura text not null check(length(trim(cultura)) between 1 and 120),
 resultados jsonb not null check(jsonb_typeof(resultados)='array' and jsonb_array_length(resultados) between 1 and 100),
 usuario_id uuid not null default auth.uid(),
 criado_em timestamptz not null default now(),
 check(coleta is not null or entrada_lab is not null or emissao is not null),
 check(coleta is null or entrada_lab is null or coleta<=entrada_lab),
 check(entrada_lab is null or emissao is null or entrada_lab<=emissao),
 check(coleta is null or emissao is null or coleta<=emissao)
);
alter table public.analises_solo enable row level security;
revoke all on public.analises_solo from public,anon,authenticated;
grant select,insert on public.analises_solo to authenticated;
create policy solo_select on public.analises_solo for select to authenticated using (exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())));
create policy solo_insert on public.analises_solo for insert to authenticated with check (usuario_id=(select auth.uid()) and exists(select 1 from public.fazendas f where f.id=analises_solo.fazenda_id and f.proprietario_id=(select auth.uid())) and exists(select 1 from public.piquetes p where p.id=analises_solo.piquete_id and p.fazenda_id=analises_solo.fazenda_id));
create index analises_solo_area_idx on public.analises_solo(fazenda_id,piquete_id,coleta desc);
-- Antes de ativar: validação SQL dos analitos/unidades, backup, testes de isolamento, interface e anexos privados.
