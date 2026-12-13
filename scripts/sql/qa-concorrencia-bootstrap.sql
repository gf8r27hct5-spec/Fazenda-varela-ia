-- Disposable PostgreSQL ONLY. Minimal synthetic schema for exact production/recipe/reversal RPCs.
-- Do not run on Supabase or any nonempty database.
do $$begin
 if current_database() not in ('fazenda_concurrency_qa','fazenda_offline_note_qa','fazenda_mes_integrado_qa') or to_regclass('public.fazendas') is not null then raise exception 'Banco de QA isolado obrigatório';end if;
end $$;
do $$begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin;end if;
end $$;
create schema auth;
create schema private;
create function auth.uid() returns uuid language sql stable set search_path='' as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth,private to authenticated;
grant execute on function auth.uid() to authenticated;
create table public.fazendas(id uuid primary key,nome text not null,proprietario_id uuid not null,cidade text,estado text,moeda text);
create table public.estoque(id uuid primary key default gen_random_uuid(),fazenda_id uuid not null references public.fazendas(id),nome text not null,unidade text not null,quantidade_atual numeric(14,3) not null check(quantidade_atual>=0),custo_medio numeric(14,4) check(custo_medio>=0),ativo boolean not null default true,unique(fazenda_id,id));
create table public.transacoes(id uuid primary key default gen_random_uuid(),fazenda_id uuid not null references public.fazendas(id),tipo text not null,status text not null,valor numeric(14,2) not null,aquisicao_animal boolean,animal_id uuid,lote_id uuid,unique(fazenda_id,id));
create table public.movimentacoes_estoque(id uuid primary key default gen_random_uuid(),fazenda_id uuid not null references public.fazendas(id),estoque_id uuid not null,transacao_id uuid,lote_id uuid,tipo text not null check(tipo in ('entrada','saida')),quantidade numeric(14,3) not null check(quantidade>0),valor_total numeric(14,2),data_movimentacao date not null,motivo text,observacoes text,criado_em timestamptz not null default now(),unique(fazenda_id,id),foreign key(fazenda_id,estoque_id) references public.estoque(fazenda_id,id),foreign key(fazenda_id,transacao_id) references public.transacoes(fazenda_id,id));
grant select on public.fazendas,public.estoque,public.movimentacoes_estoque,public.transacoes to authenticated;
