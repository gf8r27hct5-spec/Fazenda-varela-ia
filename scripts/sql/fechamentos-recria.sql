-- Owner-confirmed managerial sale closing. Append-only revisions; no finance mutations.
create unique index if not exists saidas_corte_fazenda_id_uidx on public.saidas_corte(fazenda_id,id);
create table public.fechamentos_recria(
 id uuid primary key default gen_random_uuid(),
 fazenda_id uuid not null references public.fazendas(id),
 saida_id uuid not null,
 versao integer not null,
 animal_id uuid not null,
 lote_id uuid,
 identificacao text not null,
 data_entrada date,
 data_saida date not null,
 peso_entrada numeric,
 peso_final numeric,
 aquisicao numeric(14,2) not null check(aquisicao>=0),
 receita numeric(14,2) not null check(receita>=0),
 despesas_saida numeric(14,2) not null check(despesas_saida>=0),
 suplemento numeric(14,2) not null check(suplemento>=0),
 silagem numeric(14,2) not null check(silagem>=0),
 sanidade numeric(14,2) not null check(sanidade>=0),
 mao_obra numeric(14,2) not null check(mao_obra>=0),
 demais_diretos numeric(14,2) not null check(demais_diretos>=0),
 compartilhados numeric(14,2) not null check(compartilhados>=0),
 justificativa text not null check(length(trim(justificativa)) between 10 and 2000),
 usuario_id uuid not null,
 criado_em timestamptz not null default clock_timestamp(),
 unique(fazenda_id,saida_id,versao),
 foreign key(fazenda_id,saida_id) references public.saidas_corte(fazenda_id,id) on delete restrict
);
alter table public.fechamentos_recria enable row level security;
revoke all on public.fechamentos_recria from public,anon,authenticated;
grant select on public.fechamentos_recria to authenticated;
grant insert(fazenda_id,saida_id,suplemento,silagem,sanidade,mao_obra,demais_diretos,compartilhados,justificativa) on public.fechamentos_recria to authenticated;
create policy fechamento_owner_read on public.fechamentos_recria for select to authenticated using(exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())));
create policy fechamento_owner_insert on public.fechamentos_recria for insert to authenticated with check(usuario_id=(select auth.uid()) and exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())));
create function private.snapshot_fechamento_recria() returns trigger language plpgsql set search_path='' as $$
declare s public.saidas_corte%rowtype; a public.animais%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=new.fazenda_id and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 select * into s from public.saidas_corte where id=new.saida_id and fazenda_id=new.fazenda_id for update;
 if not found or s.tipo not in ('venda','abate','morte') or s.valor_venda is null or s.frete is null or s.outras_despesas is null or s.data_saida>(now() at time zone 'America/Belem')::date then raise exception 'Saída incompleta ou indisponível'; end if;
 select * into a from public.animais where id=s.animal_id and fazenda_id=new.fazenda_id and sistema='corte';
 if not found or a.valor_compra is null or a.valor_compra<0 or a.status<>(case s.tipo when 'venda' then 'vendido' when 'abate' then 'abatido' else 'morto' end) then raise exception 'Ficha de aquisição ou status incompleto'; end if;
 if a.data_entrada is not null and a.data_entrada>s.data_saida then raise exception 'Datas inconsistentes'; end if;
 if exists(select 1 from unnest(array[new.suplemento,new.silagem,new.sanidade,new.mao_obra,new.demais_diretos,new.compartilhados,s.valor_venda,s.frete,s.outras_despesas,a.valor_compra]) v where v is null or v::text in ('NaN','Infinity','-Infinity') or v<0) then raise exception 'Custos inválidos'; end if;
 select coalesce(max(versao),0)+1 into new.versao from public.fechamentos_recria where fazenda_id=new.fazenda_id and saida_id=new.saida_id;
 new.animal_id:=a.id;new.lote_id:=s.lote_id;new.identificacao:=a.identificacao;new.data_entrada:=a.data_entrada;new.data_saida:=s.data_saida;
 new.peso_entrada:=a.peso_entrada;new.peso_final:=s.peso_final;new.aquisicao:=a.valor_compra;new.receita:=s.valor_venda;new.despesas_saida:=s.frete+s.outras_despesas;
 new.usuario_id:=auth.uid();new.criado_em:=clock_timestamp();
 return new;
end; $$;
revoke all on function private.snapshot_fechamento_recria() from public,anon,authenticated;
create trigger snapshot_fechamento_recria before insert on public.fechamentos_recria for each row execute function private.snapshot_fechamento_recria();
notify pgrst,'reload schema';
