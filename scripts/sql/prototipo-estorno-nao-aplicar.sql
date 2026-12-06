-- PROTOTYPE ONLY: requires prototipo-parcelas-nao-aplicar.sql. Never deploy separately.
create table public.estornos_pagamento (
 id uuid primary key default gen_random_uuid(),
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 pagamento_id uuid not null unique references public.pagamentos_transacao(id) on delete restrict,
 data_estorno date not null,
 motivo text not null check(length(trim(motivo)) between 5 and 300),
 usuario_id uuid not null default auth.uid(),
 criado_em timestamptz not null default now()
);
alter table public.estornos_pagamento enable row level security;
revoke all on public.estornos_pagamento from public,anon,authenticated;
grant select,insert on public.estornos_pagamento to authenticated;
create policy estornos_leitura on public.estornos_pagamento for select to authenticated using(exists(select 1 from public.fazendas f where f.id=estornos_pagamento.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy estornos_insercao on public.estornos_pagamento for insert to authenticated with check(usuario_id=(select auth.uid()) and exists(select 1 from public.fazendas f where f.id=estornos_pagamento.fazenda_id and f.proprietario_id=(select auth.uid())));
create or replace function private.validar_parcela() returns trigger language plpgsql security invoker set search_path='' as $$
declare t public.transacoes%rowtype; pago numeric;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() then raise exception 'Usuário inválido'; end if;
 select * into t from public.transacoes where id=new.transacao_id and fazenda_id=new.fazenda_id for update;
 if not found or t.status<>'pendente' or t.data_pagamento is not null then raise exception 'Compromisso indisponível'; end if;
 if new.data_pagamento>(now() at time zone 'America/Belem')::date then raise exception 'Pagamento futuro inválido'; end if;
 select coalesce(sum(p.valor),0) into pago from public.pagamentos_transacao p where p.transacao_id=t.id and not exists(select 1 from public.estornos_pagamento e where e.pagamento_id=p.id);
 if new.valor is null or new.valor<=0 or pago+new.valor>t.valor then raise exception 'Valor superior ao saldo ou inválido'; end if;
 return new;
end; $$;
create or replace function private.proteger_transacao_parcelada() returns trigger language plpgsql security invoker set search_path='' as $$
declare pago numeric; ultima date; total integer;
begin
 select count(*),coalesce(sum(p.valor) filter(where e.id is null),0),max(p.data_pagamento) filter(where e.id is null) into total,pago,ultima from public.pagamentos_transacao p left join public.estornos_pagamento e on e.pagamento_id=p.id where p.transacao_id=old.id;
 if total=0 then return new; end if;
 if new.valor is distinct from old.valor or new.tipo is distinct from old.tipo or new.fazenda_id is distinct from old.fazenda_id or new.status is distinct from (case when pago=old.valor then 'pago' else 'pendente' end) or new.data_pagamento is distinct from (case when pago=old.valor then ultima else null end) then raise exception 'Compromisso parcelado: alteração financeira incompatível'; end if;
 return new;
end; $$;
create or replace function private.atualizar_quitacao_parcelada() returns trigger language plpgsql security invoker set search_path='' as $$
declare pago numeric; ultima date;
begin
 select coalesce(sum(p.valor),0),max(p.data_pagamento) into pago,ultima from public.pagamentos_transacao p where p.transacao_id=new.transacao_id and not exists(select 1 from public.estornos_pagamento e where e.pagamento_id=p.id);
 update public.transacoes set status='pago',data_pagamento=ultima where id=new.transacao_id and fazenda_id=new.fazenda_id and valor=pago and status='pendente';
 return new;
end; $$;
create function private.validar_estorno() returns trigger language plpgsql security invoker set search_path='' as $$
declare p public.pagamentos_transacao%rowtype; t public.transacoes%rowtype;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() then raise exception 'Usuário inválido'; end if;
 select * into p from public.pagamentos_transacao where id=new.pagamento_id and fazenda_id=new.fazenda_id;
 if not found then raise exception 'Pagamento indisponível'; end if;
 select * into t from public.transacoes where id=p.transacao_id and fazenda_id=new.fazenda_id for update;
 if not found or t.status not in ('pendente','pago') then raise exception 'Compromisso indisponível'; end if;
 if new.data_estorno<p.data_pagamento or new.data_estorno>(now() at time zone 'America/Belem')::date then raise exception 'Data de estorno inválida'; end if;
 return new;
end; $$;
create trigger validar_estorno before insert on public.estornos_pagamento for each row execute function private.validar_estorno();
create function private.reabrir_compromisso_estornado() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 update public.transacoes set status='pendente',data_pagamento=null where id=(select transacao_id from public.pagamentos_transacao where id=new.pagamento_id) and fazenda_id=new.fazenda_id;
 return new;
end; $$;
create trigger reabrir_compromisso_estornado after insert on public.estornos_pagamento for each row execute function private.reabrir_compromisso_estornado();
