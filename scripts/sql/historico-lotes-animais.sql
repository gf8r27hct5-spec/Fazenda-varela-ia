-- Forward-only membership audit. No invented historical dates.
create table public.historico_lotes_animais (
 id uuid primary key default gen_random_uuid(),
 fazenda_id uuid not null references public.fazendas(id),
 animal_id uuid not null,
 lote_anterior uuid,
 lote_novo uuid,
 status_anterior text,
 status_novo text,
 registrado_em timestamptz not null default clock_timestamp(),
 origem text not null check (origem in ('marco_inicial','alteracao'))
);
alter table public.historico_lotes_animais enable row level security;
revoke all on public.historico_lotes_animais from public,anon,authenticated;
grant select on public.historico_lotes_animais to authenticated;
create policy historico_lotes_leitura on public.historico_lotes_animais for select to authenticated using (private.usuario_tem_acesso_fazenda(fazenda_id));
create index historico_lotes_animal_idx on public.historico_lotes_animais(fazenda_id,animal_id,registrado_em,id);
create function private.auditar_lote_animal() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
 insert into public.historico_lotes_animais(fazenda_id,animal_id,lote_novo,status_novo,origem) values(new.fazenda_id,new.id,new.lote_id,new.status,'alteracao');
 elsif tg_op='DELETE' then
 insert into public.historico_lotes_animais(fazenda_id,animal_id,lote_anterior,status_anterior,origem) values(old.fazenda_id,old.id,old.lote_id,old.status,'alteracao');
 elsif new.fazenda_id is distinct from old.fazenda_id then
 raise exception 'Transferência de propriedade do animal não permitida';
 elsif new.lote_id is distinct from old.lote_id or new.status is distinct from old.status then
 insert into public.historico_lotes_animais(fazenda_id,animal_id,lote_anterior,lote_novo,status_anterior,status_novo,origem) values(new.fazenda_id,new.id,old.lote_id,new.lote_id,old.status,new.status,'alteracao');
 end if;
 return null;
end $$;
revoke all on function private.auditar_lote_animal() from public,anon,authenticated;
lock table public.animais in share row exclusive mode;
insert into public.historico_lotes_animais(fazenda_id,animal_id,lote_novo,status_novo,origem) select fazenda_id,id,lote_id,status,'marco_inicial' from public.animais;
create trigger auditar_lote_animal after insert or update or delete on public.animais for each row execute function private.auditar_lote_animal();
