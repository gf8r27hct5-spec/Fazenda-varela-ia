-- PROTOTYPE ONLY: run in rollback until every financial consumer understands installments.
create table public.pagamentos_transacao (
 id uuid primary key default gen_random_uuid(),
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 transacao_id uuid not null references public.transacoes(id) on delete restrict,
 valor numeric(14,2) not null check(valor>0),
 data_pagamento date not null,
 usuario_id uuid not null default auth.uid(),
 chave_requisicao uuid not null,
 criado_em timestamptz not null default now(),
 unique(fazenda_id,chave_requisicao)
);
alter table public.pagamentos_transacao enable row level security;
revoke all on public.pagamentos_transacao from public,anon,authenticated;
grant select,insert on public.pagamentos_transacao to authenticated;
create policy pagamentos_proprietario_leitura on public.pagamentos_transacao for select to authenticated using(exists(select 1 from public.fazendas f where f.id=pagamentos_transacao.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy pagamentos_proprietario_insercao on public.pagamentos_transacao for insert to authenticated with check(usuario_id=(select auth.uid()) and exists(select 1 from public.fazendas f where f.id=pagamentos_transacao.fazenda_id and f.proprietario_id=(select auth.uid())));
create index pagamentos_transacao_idx on public.pagamentos_transacao(transacao_id);
create index pagamentos_fazenda_data_idx on public.pagamentos_transacao(fazenda_id,data_pagamento);
create function private.validar_parcela() returns trigger language plpgsql security invoker set search_path='' as $$
declare t public.transacoes%rowtype; pago numeric;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() then raise exception 'Usuário inválido'; end if;
 select * into t from public.transacoes where id=new.transacao_id and fazenda_id=new.fazenda_id for update;
 if not found or t.status<>'pendente' or t.data_pagamento is not null then raise exception 'Compromisso indisponível'; end if;
 if new.data_pagamento>(now() at time zone 'America/Belem')::date then raise exception 'Pagamento futuro inválido'; end if;
 select coalesce(sum(valor),0) into pago from public.pagamentos_transacao where transacao_id=t.id;
 if new.valor is null or new.valor<=0 or pago+new.valor>t.valor then raise exception 'Valor superior ao saldo ou inválido'; end if;
 return new;
end; $$;
create trigger validar_parcela before insert on public.pagamentos_transacao for each row execute function private.validar_parcela();
create function private.proteger_transacao_parcelada() returns trigger language plpgsql security invoker set search_path='' as $$
declare pago numeric; ultima date;
begin
 select coalesce(sum(valor),0),max(data_pagamento) into pago,ultima from public.pagamentos_transacao where transacao_id=old.id;
 if pago=0 then return new; end if;
 if new.valor is distinct from old.valor or new.tipo is distinct from old.tipo or new.fazenda_id is distinct from old.fazenda_id or new.status is distinct from (case when pago=old.valor then 'pago' else 'pendente' end) or new.data_pagamento is distinct from (case when pago=old.valor then ultima else null end) then raise exception 'Compromisso parcelado: alteração financeira incompatível'; end if;
 return new;
end; $$;
create trigger proteger_transacao_parcelada before update on public.transacoes for each row execute function private.proteger_transacao_parcelada();
create function private.atualizar_quitacao_parcelada() returns trigger language plpgsql security invoker set search_path='' as $$
declare pago numeric; ultima date;
begin
 select sum(valor),max(data_pagamento) into pago,ultima from public.pagamentos_transacao where transacao_id=new.transacao_id;
 update public.transacoes set status='pago',data_pagamento=ultima where id=new.transacao_id and fazenda_id=new.fazenda_id and valor=pago and status='pendente';
 return new;
end; $$;
create trigger atualizar_quitacao_parcelada after insert on public.pagamentos_transacao for each row execute function private.atualizar_quitacao_parcelada();
