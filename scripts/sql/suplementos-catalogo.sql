-- Prepared migration; apply only with the coordinated preview.
create table public.suplementos (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 nome text not null check(length(trim(nome)) between 1 and 120),
 marca text check(length(marca)<=120),
 estrategia text not null check(estrategia in ('concentrado','mineral','mineral_aditivado','proteinado','proteico_energetico','tip','seca','aguas','p03','p05','p10','p15','p20','p30','p50','pe10','pe20','pe30','pe40','pe50','pe60','c01','c02','c30','c05','c80','c10','c150','c200','outro')),
 tipo_suplemento text not null default 'outro' check(tipo_suplemento in ('mineral','mineral_aditivado','proteinado','proteico_energetico','concentrado','tip','outro')),
 estacao text not null check(estacao in ('seca','aguas','transicao','ambas')),
 unidade_dose text not null check(unidade_dose in ('pct','g','kg')),
 dose numeric(12,6) not null check(dose>0),
 peso_saco numeric(12,3) not null check(peso_saco>0),
 preco_saco numeric(14,2) check(preco_saco>=0),
 ms_pct numeric(6,3) check(ms_pct>0 and ms_pct<=100),
 pb_ms_pct numeric(6,3) check(pb_ms_pct between 0 and 100),
 estoque_id uuid references public.estoque(id) on delete restrict,
 ativo boolean not null default true,
 observacoes text check(length(observacoes)<=1000),
 criado_em timestamptz not null default now(),
 check((unidade_dose='pct' and dose<=10) or (unidade_dose='g' and dose<=150000) or (unidade_dose='kg' and dose<=150))
);
alter table public.suplementos enable row level security;
revoke all on public.suplementos from public,anon,authenticated;
grant select,insert,update on public.suplementos to authenticated;
create policy suplementos_owner_read on public.suplementos for select to authenticated using(exists(select 1 from public.fazendas f where f.id=suplementos.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy suplementos_owner_insert on public.suplementos for insert to authenticated with check(exists(select 1 from public.fazendas f where f.id=suplementos.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy suplementos_owner_update on public.suplementos for update to authenticated using(exists(select 1 from public.fazendas f where f.id=suplementos.fazenda_id and f.proprietario_id=(select auth.uid()))) with check(exists(select 1 from public.fazendas f where f.id=suplementos.fazenda_id and f.proprietario_id=(select auth.uid())));
create unique index suplementos_nome_marca_idx on public.suplementos(fazenda_id,lower(trim(nome)),lower(trim(coalesce(marca,''))));
create function private.validar_suplemento() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and (new.id is distinct from old.id or new.fazenda_id is distinct from old.fazenda_id) then raise exception 'Identidade imutável'; end if;
 if new.estoque_id is not null and not exists(select 1 from public.estoque e where e.id=new.estoque_id and e.fazenda_id=new.fazenda_id and lower(trim(e.unidade))='kg' and e.ativo) then raise exception 'Vínculo exige estoque ativo em kg da mesma fazenda'; end if;
 return new;
end; $$;
create trigger validar_suplemento before insert or update on public.suplementos for each row execute function private.validar_suplemento();
create table public.planos_suplementacao (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 lote_id uuid not null references public.lotes(id) on delete restrict,
 suplemento_id uuid not null references public.suplementos(id) on delete restrict,
 inicio date not null,
 dias integer not null check(dias between 1 and 3650),
 cabecas integer not null check(cabecas between 1 and 100000),
 peso_referencia numeric(10,3) check(peso_referencia>0 and peso_referencia<=2000),
 gmd_hipotetico numeric(8,4) check(gmd_hipotetico>0 and gmd_hipotetico<=10),
 produto_snapshot jsonb not null,
 criado_em timestamptz not null default now()
);
alter table public.planos_suplementacao enable row level security;
revoke all on public.planos_suplementacao from public,anon,authenticated;
grant select,insert on public.planos_suplementacao to authenticated;
create policy planos_suplementacao_owner_read on public.planos_suplementacao for select to authenticated using(exists(select 1 from public.fazendas f where f.id=planos_suplementacao.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy planos_suplementacao_owner_insert on public.planos_suplementacao for insert to authenticated with check(exists(select 1 from public.fazendas f where f.id=planos_suplementacao.fazenda_id and f.proprietario_id=(select auth.uid())));
create index planos_suplementacao_fazenda_inicio_idx on public.planos_suplementacao(fazenda_id,inicio desc,id);
create function private.snapshot_suplementacao() returns trigger language plpgsql security invoker set search_path='' as $$
declare s public.suplementos%rowtype;
begin
 if not exists(select 1 from public.lotes l where l.id=new.lote_id and l.fazenda_id=new.fazenda_id and l.ativo) then raise exception 'Lote inválido'; end if;
 select * into s from public.suplementos where id=new.suplemento_id and fazenda_id=new.fazenda_id and ativo;
 if not found then raise exception 'Suplemento indisponível'; end if;
 if s.unidade_dose='pct' and new.peso_referencia is null then raise exception 'Informe peso de referência'; end if;
 new.produto_snapshot:=jsonb_build_object('nome',s.nome,'marca',s.marca,'estrategia',s.estrategia,'tipo_suplemento',s.tipo_suplemento,'estacao',s.estacao,'unidade_dose',s.unidade_dose,'dose',s.dose,'peso_saco',s.peso_saco,'preco_saco',s.preco_saco,'ms_pct',s.ms_pct,'pb_ms_pct',s.pb_ms_pct,'estoque_id',s.estoque_id);
 return new;
end; $$;
create trigger snapshot_suplementacao before insert on public.planos_suplementacao for each row execute function private.snapshot_suplementacao();
