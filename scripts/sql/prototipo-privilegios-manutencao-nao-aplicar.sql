-- Candidate hardening: PostgreSQL 17+, after reviewing client permissions.
-- Never execute separately in production; rehearsal only until approved.
-- MAINTAIN grants permit operations outside row-level DML policies (e.g. VACUUM,
-- ANALYZE and LOCK TABLE). Normal web application queries do not require them.
do $guard$
begin
 if current_setting('server_version_num')::int<170000 then raise exception 'PostgreSQL 17+ obrigatório';end if;
end $guard$;
revoke maintain on all tables in schema public from public,anon,authenticated;
-- Future grants from current DDL owner; do not change managed role defaults.
alter default privileges in schema public revoke maintain on tables from public,anon,authenticated;
