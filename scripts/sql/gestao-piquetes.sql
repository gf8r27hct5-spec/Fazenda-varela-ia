-- Gestão de piquetes: ocupação exclusiva por lote, datas reais, metas de descanso.
create table public.piquetes (
 id uuid primary key default gen_random_uuid(), fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 nome text not null check(length(trim(nome)) between 1 and 100), area_ha numeric(12,3) not null check(area_ha>0),
 forrageira text not null check(length(trim(forrageira)) between 1 and 100),
 descanso_meta_dias integer not null default 24 check(descanso_meta_dias between 1 and 365),
 ocupacao_meta_dias integer not null default 2 check(ocupacao_meta_dias between 1 and 365),
 ativo boolean not null default true, observacoes text, criado_em timestamptz not null default now(),
 unique(fazenda_id,id), unique(fazenda_id,nome)
);
create table public.ocupacoes_piquetes (
 id uuid primary key default gen_random_uuid(), fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 piquete_id uuid not null, lote_id uuid not null references public.lotes(id) on delete restrict,
 entrada date not null, saida date, cabecas integer not null check(cabecas>0), criado_em timestamptz not null default now(),
 foreign key(fazenda_id,piquete_id) references public.piquetes(fazenda_id,id) on delete restrict,
 check(saida is null or saida>=entrada)
);
create unique index ocupacao_piquete_aberta on public.ocupacoes_piquetes(piquete_id) where saida is null;
create unique index ocupacao_lote_aberta on public.ocupacoes_piquetes(lote_id) where saida is null;
create index ocupacoes_fazenda_idx on public.ocupacoes_piquetes(fazenda_id,entrada desc);
alter table public.piquetes enable row level security;
alter table public.ocupacoes_piquetes enable row level security;
revoke all on public.piquetes,public.ocupacoes_piquetes from anon,authenticated;
grant select,insert,update on public.piquetes,public.ocupacoes_piquetes to authenticated;
create policy piquetes_proprietario on public.piquetes for all to authenticated
using(exists(select 1 from public.fazendas f where f.id=piquetes.fazenda_id and f.proprietario_id=(select auth.uid())))
with check(exists(select 1 from public.fazendas f where f.id=piquetes.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy ocupacoes_proprietario on public.ocupacoes_piquetes for all to authenticated
using(exists(select 1 from public.fazendas f where f.id=ocupacoes_piquetes.fazenda_id and f.proprietario_id=(select auth.uid())))
with check(exists(select 1 from public.fazendas f where f.id=ocupacoes_piquetes.fazenda_id and f.proprietario_id=(select auth.uid())) and exists(select 1 from public.lotes l where l.id=ocupacoes_piquetes.lote_id and l.fazenda_id=ocupacoes_piquetes.fazenda_id));
create or replace function public.rotacionar_piquete(p_fazenda uuid,p_lote uuid,p_destino uuid,p_data date)
returns uuid language plpgsql security invoker set search_path='' as $$
declare atual public.ocupacoes_piquetes%rowtype; destino public.piquetes%rowtype; total integer; novo uuid; ultima date;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 if p_data is null or p_data>(now() at time zone 'America/Belem')::date then raise exception 'Data inválida'; end if;
 perform 1 from public.fazendas where id=p_fazenda for update;
 if not exists(select 1 from public.lotes l where l.id=p_lote and l.fazenda_id=p_fazenda and l.ativo) then raise exception 'Lote indisponível'; end if;
 select * into atual from public.ocupacoes_piquetes where fazenda_id=p_fazenda and lote_id=p_lote and saida is null for update;
 if atual.id is not null and p_data<atual.entrada then raise exception 'Data anterior à entrada'; end if;
 select max(coalesce(saida,entrada)) into ultima from public.ocupacoes_piquetes where fazenda_id=p_fazenda and lote_id=p_lote;
 if ultima is not null and p_data<ultima then raise exception 'Data anterior ao histórico do lote'; end if;
 if p_destino is not null then
  select * into destino from public.piquetes where id=p_destino and fazenda_id=p_fazenda and ativo for update;
  if not found then raise exception 'Piquete indisponível'; end if;
  if atual.piquete_id=p_destino or exists(select 1 from public.ocupacoes_piquetes where piquete_id=p_destino and saida is null) then raise exception 'Piquete ocupado'; end if;
  if exists(select 1 from public.ocupacoes_piquetes where piquete_id=p_destino and coalesce(saida,entrada)>p_data) then raise exception 'Data anterior ao histórico do piquete'; end if;
  select count(*) into total from public.animais where fazenda_id=p_fazenda and lote_id=p_lote and status='ativo';
  if total=0 then raise exception 'Lote sem animais ativos'; end if;
 elsif atual.id is null then raise exception 'Lote sem ocupação aberta';
 end if;
 if atual.id is not null then update public.ocupacoes_piquetes set saida=p_data where id=atual.id; end if;
 if p_destino is not null then insert into public.ocupacoes_piquetes(fazenda_id,piquete_id,lote_id,entrada,cabecas) values(p_fazenda,p_destino,p_lote,p_data,total) returning id into novo; end if;
 return novo;
end; $$;
revoke execute on function public.rotacionar_piquete(uuid,uuid,uuid,date) from public,anon;
grant execute on function public.rotacionar_piquete(uuid,uuid,uuid,date) to authenticated;
