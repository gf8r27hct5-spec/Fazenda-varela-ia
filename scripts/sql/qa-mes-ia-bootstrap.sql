-- Synthetic fixture only, loaded by qa-mes-integrado.sql.
create table public.registros_ia(
 id uuid primary key default gen_random_uuid(),fazenda_id uuid not null references public.fazendas(id),usuario_id uuid not null,
 tipo_entrada text,texto_original text,resultado jsonb,estado text not null default 'pendente',
 confirmado boolean not null default false,operacao_id uuid,criado_em timestamptz not null default now(),finalizado_em timestamptz
);
alter table public.registros_ia enable row level security;
revoke all on public.registros_ia from public,anon,authenticated;
grant select on public.registros_ia to authenticated;
create policy ia_ler on public.registros_ia for select to authenticated using(usuario_id=auth.uid() and private.usuario_tem_acesso_fazenda(fazenda_id));
do $$begin if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin;end if;end $$;
\i :ai_draft_function
\ir ia-estoque-conciliacao.sql
\ir ia-rpc-esquema-privado.sql
