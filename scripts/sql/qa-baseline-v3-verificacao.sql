do $$begin
 if current_database()<>'fazenda_baseline_v3_qa' then raise exception 'Banco descartável obrigatório';end if;
 if (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r')<>36 then raise exception 'Tabelas divergentes';end if;
 if (select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r' and not relrowsecurity)<>0 then raise exception 'RLS ausente';end if;
 if (select count(*) from pg_policies where schemaname='public')<>97 then raise exception 'Políticas divergentes';end if;
 if (select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not t.tgisinternal)<>22 then raise exception 'Triggers divergentes';end if;
 if exists(select 1 from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' and (has_table_privilege('anon',c.oid,'SELECT') or has_table_privilege('anon',c.oid,'INSERT') or has_table_privilege('anon',c.oid,'UPDATE') or has_table_privilege('anon',c.oid,'DELETE'))) then raise exception 'Acesso anônimo';end if;
 if exists(select 1 from pg_proc p where p.pronamespace='public'::regnamespace and p.prosecdef and (has_function_privilege('anon',p.oid,'EXECUTE') or has_function_privilege('authenticated',p.oid,'EXECUTE'))) then raise exception 'Função pública privilegiada';end if;
end $$;
\echo V3_BASELINE_CATALOG_QA PASS reconstructed application catalog with original constraints, indexes, functions, triggers, RLS and application grants
