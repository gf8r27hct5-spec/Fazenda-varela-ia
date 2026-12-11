-- Read-only schema inventory. No row data, user IDs, SQL bodies or credentials.
-- Run in SQL editor; retain result privately with the backup.
begin read only;
select jsonb_build_object(
 'public_tables',(select count(*) from pg_tables where schemaname='public'),
 'public_columns',(select count(*) from information_schema.columns where table_schema='public'),
 'rls_disabled',(select count(*) from pg_tables where schemaname='public' and not rowsecurity),
 'public_policies',(select count(*) from pg_policies where schemaname='public'),
 'public_foreign_keys',(select count(*) from pg_constraint where connamespace='public'::regnamespace and contype='f'),
 'public_functions',(select count(*) from pg_proc where pronamespace='public'::regnamespace),
 'private_functions',(select count(*) from pg_proc where pronamespace='private'::regnamespace),
 'public_triggers',(select count(*) from pg_trigger t join pg_class c on c.oid=t.tgrelid where c.relnamespace='public'::regnamespace and not t.tgisinternal),
 'storage_buckets',(select count(*) from storage.buckets),
 'storage_policies',(select count(*) from pg_policies where schemaname='storage'),
 'storage_objects',(select count(*) from storage.objects),
 'migrations',(select count(*) from supabase_migrations.schema_migrations)
) as recovery_inventory;
commit;
