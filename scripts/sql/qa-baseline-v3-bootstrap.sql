-- Local QA roles are shared with the other disposable PostgreSQL tests.
\set ON_ERROR_STOP on
do $$begin if current_database()<>'fazenda_baseline_v3_qa' then raise exception 'Banco descartável obrigatório';end if;end $$;
create schema auth;
create schema extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_user::text$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
grant usage on schema auth,extensions to anon,authenticated,service_role;
grant execute on function auth.uid(),auth.role(),auth.jwt() to anon,authenticated,service_role;
