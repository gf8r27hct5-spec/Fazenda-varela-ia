-- Restore the actual V2 export in a session-private namespace, within the
-- existing QA transaction. Never import into public schema. No auth/storage
-- recovery is claimed; the farm identity is supplied by the synthetic fixture.
do $restore$
declare b jsonb:=(select data from qa_export_payload); fid uuid; t text; fk record;
 n bigint; actual jsonb; rows_total bigint:=0; restored int:=0; populated int:=0;
 links int:=0; skipped int:=0; cols text; targetcols text; denied bool:=false;
begin
 if current_database()<>'fazenda_mes_integrado_qa' or b->>'formato'<>'fazenda-varela-dados-v2' or (select count(*) from jsonb_object_keys(b->'dados'))<>48 then raise exception 'Restauração de QA inválida';end if;
 fid:=(b->'fazenda'->>'id')::uuid;
 if fid is distinct from '10000000-0000-4000-8000-000000000001'::uuid then raise exception 'Fazenda de QA inválida';end if;
 create temp table fazendas(like public.fazendas including all) on commit drop;
 insert into pg_temp.fazendas select * from public.fazendas where id=fid;
 if (select count(*) from pg_temp.fazendas)<>1 then raise exception 'Identidade da fazenda ausente';end if;
 for t in select nome from qa_export_manifest order by nome loop
  if t !~ '^[a-z_]+$' or not (b->'dados' ? t) then raise exception 'Tabela inválida: %',t;end if;
  execute format('create temp table %I(like public.%I including all) on commit drop',t,t);
  execute format('insert into pg_temp.%I select * from jsonb_populate_recordset(null::public.%I,$1)',t,t) using b->'dados'->t;
  execute format('select count(*),coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text),''[]''::jsonb) from pg_temp.%I r',t) into n,actual;
  if n<>(b->'contagens'->>t)::bigint or actual is distinct from b->'dados'->t then raise exception 'Divergência restaurada: %',t;end if;
  restored:=restored+1;rows_total:=rows_total+n;if n>0 then populated:=populated+1;end if;
 end loop;
 -- All internal foreign keys, including composite and self-referencing keys.
 -- Add after loading to permit circular dependencies. Preserve the actual FK
 -- definitions (MATCH, actions, deferral). Replace only the target namespace.
 for fk in select c.conname,c.conrelid,c.confrelid,c.conkey,c.confkey,c.confmatchtype,c.confupdtype,c.confdeltype,c.condeferrable,c.condeferred,src.relname as child,dst.relname as parent,ns.nspname as parent_schema
  from pg_constraint c join pg_class src on src.oid=c.conrelid join pg_class dst on dst.oid=c.confrelid join pg_namespace ns on ns.oid=dst.relnamespace
  where c.contype='f' and src.relnamespace='public'::regnamespace and b->'dados' ? src.relname
 loop
  if fk.parent_schema<>'public' or not (b->'dados' ? fk.parent or fk.parent='fazendas') then skipped:=skipped+1;continue;end if;
  select string_agg(quote_ident(a.attname),',' order by k.ord) into cols from unnest(fk.conkey) with ordinality k(attnum,ord) join pg_attribute a on a.attrelid=fk.conrelid and a.attnum=k.attnum;
  select string_agg(quote_ident(a.attname),',' order by k.ord) into targetcols from unnest(fk.confkey) with ordinality k(attnum,ord) join pg_attribute a on a.attrelid=fk.confrelid and a.attnum=k.attnum;
  execute format('alter table pg_temp.%I add constraint %I foreign key (%s) references pg_temp.%I (%s) %s on update %s on delete %s %s',
   fk.child,fk.conname,cols,fk.parent,targetcols,
   case fk.confmatchtype when 'f' then 'match full' else 'match simple' end,
   case fk.confupdtype when 'a' then 'no action' when 'r' then 'restrict' when 'c' then 'cascade' when 'n' then 'set null' when 'd' then 'set default' end,
   case fk.confdeltype when 'a' then 'no action' when 'r' then 'restrict' when 'c' then 'cascade' when 'n' then 'set null' when 'd' then 'set default' end,
   case when fk.condeferrable then case when fk.condeferred then 'deferrable initially deferred' else 'deferrable initially immediate' end else 'not deferrable' end);
  links:=links+1;
 end loop;
 set constraints all immediate;
 begin
  update pg_temp.itens_estorno_fabricacao_racao set snapshot_id=gen_random_uuid();
  raise exception 'Vínculo de fabricação inválido aceito';
 exception when foreign_key_violation then denied:=true;
 end;
 if not denied or restored<>48 or populated<25 or links<30 or rows_total<126 then raise exception 'Recuperação insuficiente: %, %, %, %',restored,populated,links,rows_total;end if;
 -- Assert all restored data remains byte-equivalent in canonical JSON after FK
 -- creation and the intentionally rejected mutation.
 for t in select nome from qa_export_manifest loop
  execute format('select coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text),''[]''::jsonb) from pg_temp.%I r',t) into actual;
  if actual is distinct from b->'dados'->t then raise exception 'Dados restaurados alterados: %',t;end if;
 end loop;
 raise notice 'LOGICAL_RESTORE_48_QA PASS % tables, % populated, % rows, % internal foreign keys, % external links excluded, invalid link rejected',restored,populated,rows_total,links,skipped;
end $restore$;
