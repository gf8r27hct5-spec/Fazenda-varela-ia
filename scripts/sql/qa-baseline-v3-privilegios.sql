-- Test captured ACLs, not assumptions from simplified fixture.
\set ON_ERROR_STOP on
begin;
do $$begin
 if current_database()<>'fazenda_baseline_v3_qa' or (select count(*) from public.fazendas)<>0 then raise exception 'Banco vazio de QA obrigatório';end if;
end $$;
create temp table privileges_before as
select c.oid as relation_id,r.rolname as role_name,p.privilege,
 has_table_privilege(r.rolname,c.oid,p.privilege) as allowed
from pg_class c cross join pg_roles r
cross join unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) p(privilege)
where c.relnamespace='public'::regnamespace and c.relkind='r' and r.rolname in ('anon','authenticated','service_role');
do $$begin
 if (select count(*) from privileges_before where role_name in ('anon','authenticated') and privilege='MAINTAIN' and allowed)<>31 then raise exception 'ACL de manutenção capturada divergente';end if;
end $$;
\ir prototipo-privilegios-manutencao-nao-aplicar.sql
do $$begin
 if exists(select 1 from privileges_before where role_name in ('anon','authenticated') and privilege='MAINTAIN' and has_table_privilege(role_name,relation_id,privilege)) then raise exception 'Privilégio administrativo persistente';end if;
 if exists(select 1 from privileges_before where (role_name='service_role' or privilege<>'MAINTAIN') and allowed is distinct from has_table_privilege(role_name,relation_id,privilege)) then raise exception 'Permissão operacional alterada';end if;
end $$;
-- Exercise actual owner, other owner, and anonymous after the change.
insert into auth.users(id) values('20000000-0000-4000-8000-000000000001'),('20000000-0000-4000-8000-000000000002');
insert into public.fazendas(id,nome,proprietario_id) values
 ('10000000-0000-4000-8000-000000000001','Fazenda QA A','20000000-0000-4000-8000-000000000001'),
 ('10000000-0000-4000-8000-000000000002','Fazenda QA B','20000000-0000-4000-8000-000000000002');
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into public.transacoes(id,fazenda_id,tipo,categoria,descricao,valor,status) values
 ('50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','despesa','Outros','QA privilégio',100,'pendente');
update public.transacoes set descricao='QA alteração autorizada' where id='50000000-0000-4000-8000-000000000001';
do $$begin
 if not exists(select 1 from public.transacoes where descricao='QA alteração autorizada') then raise exception 'Operação normal bloqueada';end if;
 if exists(select 1 from public.fazendas where id='10000000-0000-4000-8000-000000000002') then raise exception 'Fazenda externa visível';end if;
end $$;
-- LOCK TABLE can also be authorized through UPDATE/DELETE/TRUNCATE rights,
-- so do not assume revoking MAINTAIN alone forbids every lock mode.
reset role;
set local role anon;
do $$begin
 begin perform 1 from public.transacoes;raise exception 'Leitura anônima permitida';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
\echo V3_BASELINE_MAINTAIN_QA PASS 31 legacy maintenance grants removed, all other application/service privileges preserved, owner read/write and isolation tested
