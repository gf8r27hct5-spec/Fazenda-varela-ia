-- Audit trail: append only from private trigger, read only for the farm owner.
create table public.auditoria_financeira (
 id uuid primary key default gen_random_uuid(),
 fazenda_id uuid not null,
 transacao_id uuid not null,
 usuario_id uuid,
 operacao text not null check(operacao in ('INSERT','UPDATE','DELETE')),
 ocorrido_em timestamptz not null default clock_timestamp(),
 anterior jsonb,
 posterior jsonb
);
alter table public.auditoria_financeira enable row level security;
revoke all on public.auditoria_financeira from public,anon,authenticated;
grant select on public.auditoria_financeira to authenticated;
create policy auditoria_financeira_proprietario on public.auditoria_financeira for select to authenticated using(exists(select 1 from public.fazendas f where f.id=auditoria_financeira.fazenda_id and f.proprietario_id=(select auth.uid())));
create index auditoria_financeira_fazenda_data_idx on public.auditoria_financeira(fazenda_id,ocorrido_em desc,id);
create or replace function private.auditar_transacao() returns trigger language plpgsql security definer set search_path='' as $$
declare fid uuid; tid uuid; before_row jsonb; after_row jsonb;
begin
 if tg_op='UPDATE' and to_jsonb(old)=to_jsonb(new) then return new; end if;
 if tg_op<>'INSERT' then before_row:=to_jsonb(old); end if;
 if tg_op<>'DELETE' then after_row:=to_jsonb(new); fid:=new.fazenda_id; tid:=new.id; else fid:=old.fazenda_id; tid:=old.id; end if;
 insert into public.auditoria_financeira(fazenda_id,transacao_id,usuario_id,operacao,anterior,posterior)
 values(fid,tid,auth.uid(),tg_op,before_row,after_row);
 if tg_op='DELETE' then return old; end if;
 return new;
end; $$;
revoke execute on function private.auditar_transacao() from public,anon,authenticated;
create trigger auditoria_transacoes after insert or update or delete on public.transacoes for each row execute function private.auditar_transacao();
