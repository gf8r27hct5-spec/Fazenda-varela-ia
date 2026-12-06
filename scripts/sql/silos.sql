-- Requires safras-silagem.sql. Prepared migration, not applied.
create table public.silos (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 nome text not null check(length(trim(nome)) between 1 and 120),
 tipo text not null check(tipo in ('trincheira','superficie','bolsa','outro')),
 comprimento_m numeric(10,3) check(comprimento_m>0),
 largura_media_m numeric(10,3) check(largura_media_m>0),
 altura_media_m numeric(10,3) check(altura_media_m>0),
 volume_m3 numeric(12,3) check(volume_m3>0),
 densidade_kg_m3 numeric(10,3) check(densidade_kg_m3>0 and densidade_kg_m3<=1500),
 observacoes text check(length(observacoes)<=1000),
 criado_em timestamptz not null default now(),
 unique(fazenda_id,id)
);
create unique index silos_nome_idx on public.silos(fazenda_id,lower(trim(nome)));
create table public.movimentos_silagem (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 silo_id uuid not null,
 tipo text not null check(tipo in ('saldo_inicial','colheita','fornecimento','perda')),
 colheita_id uuid references public.colheitas_silagem(id) on delete restrict,
 lote_id uuid references public.lotes(id) on delete restrict,
 data_movimento date not null,
 quantidade_kg numeric(14,3) not null check(quantidade_kg>0),
 observacoes text check(length(observacoes)<=1000),
 usuario_id uuid not null default auth.uid(),
 criado_em timestamptz not null default now(),
 foreign key(fazenda_id,silo_id) references public.silos(fazenda_id,id) on delete restrict,
 check((tipo='colheita')=(colheita_id is not null)),
 check((tipo='fornecimento')=(lote_id is not null))
);
create unique index silagem_saldo_inicial_idx on public.movimentos_silagem(silo_id) where tipo='saldo_inicial';
create unique index silagem_fornecimento_dia_idx on public.movimentos_silagem(silo_id,lote_id,data_movimento) where tipo='fornecimento';
create index silagem_mov_silo_idx on public.movimentos_silagem(silo_id,data_movimento);
create index silagem_mov_colheita_idx on public.movimentos_silagem(colheita_id);
do $$ declare t text; begin
 foreach t in array array['silos','movimentos_silagem'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant select,insert on public.%I to authenticated',t);
 execute format('create policy owner_read on public.%I for select to authenticated using(exists(select 1 from public.fazendas f where f.id=%I.fazenda_id and f.proprietario_id=(select auth.uid())))',t,t);
 execute format('create policy owner_insert on public.%I for insert to authenticated with check(exists(select 1 from public.fazendas f where f.id=%I.fazenda_id and f.proprietario_id=(select auth.uid())))',t,t);
 end loop;
end $$;
create function private.validar_movimento_silagem() returns trigger language plpgsql security invoker set search_path='' as $$
declare saldo numeric; ultima date; colhida numeric; alocada numeric; dia_colheita date;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() or not exists(select 1 from public.fazendas f where f.id=new.fazenda_id and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível';end if;
 if new.data_movimento>(now() at time zone 'America/Belem')::date then raise exception 'Data futura';end if;
 if not exists(select 1 from public.silos s where s.id=new.silo_id and s.fazenda_id=new.fazenda_id) then raise exception 'Silo inválido';end if;
 -- Serialize all ledger writes for this silo, and allocations of the same harvest across silos.
 if new.colheita_id is not null then
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('colheita-silagem:'||new.colheita_id::text,0));
 select quantidade_kg,data_colheita into colhida,dia_colheita from public.colheitas_silagem where id=new.colheita_id and fazenda_id=new.fazenda_id;
 if not found or new.data_movimento<dia_colheita then raise exception 'Colheita ou data inválida';end if;
 select coalesce(sum(quantidade_kg),0) into alocada from public.movimentos_silagem where colheita_id=new.colheita_id;
 if alocada+new.quantidade_kg>colhida then raise exception 'Quantidade excede colheita disponível';end if;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('silo:'||new.silo_id::text,0));
 select coalesce(sum(case when tipo in ('saldo_inicial','colheita') then quantidade_kg else -quantidade_kg end),0),max(data_movimento) into saldo,ultima from public.movimentos_silagem where silo_id=new.silo_id;
 if ultima is not null and new.data_movimento<ultima then raise exception 'Data anterior ao último movimento';end if;
 if new.tipo='saldo_inicial' and ultima is not null then raise exception 'Saldo inicial exige silo sem movimentos';end if;
 if new.tipo='fornecimento' and not exists(select 1 from public.lotes l where l.id=new.lote_id and l.fazenda_id=new.fazenda_id) then raise exception 'Lote inválido';end if;
 if new.tipo in ('fornecimento','perda') and new.quantidade_kg>saldo then raise exception 'Saldo insuficiente';end if;
 return new;
end; $$;
create trigger validar_movimento_silagem before insert on public.movimentos_silagem for each row execute function private.validar_movimento_silagem();
