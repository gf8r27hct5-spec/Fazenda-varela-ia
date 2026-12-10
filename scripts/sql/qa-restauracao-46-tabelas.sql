-- Rehearsal only. After staged QA of fiscal, legacy, manufacture, distribution and reversal.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000001',true);
select set_config('qa.restore.legacy',public.exportar_dados_fazenda('f0000000-0000-4000-8000-000000000011')::text,true);
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000101',true);
select set_config('qa.restore.fiscal',public.exportar_dados_fazenda('f0000000-0000-4000-8000-000000000111')::text,true);
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000301',true);
select set_config('qa.restore.feed',public.exportar_dados_fazenda('f0000000-0000-4000-8000-000000000311')::text,true);
reset role;
do $restore$
declare backups jsonb[]:=array[current_setting('qa.restore.legacy')::jsonb,current_setting('qa.restore.fiscal')::jsonb,current_setting('qa.restore.feed')::jsonb]; backup jsonb; fid uuid; t text; rowset jsonb; fk record; n bigint; total int:=0; populated int:=0; restored int:=0; relationships int:=0; cols text; targetcols text; blocked bool:=false;
begin

-- Rebuild only in the session-private temporary namespace, with copied checks and unique indexes.
create temp table fazendas (like public.fazendas including all) on commit drop;
foreach backup in array backups loop
 if backup->>'formato'<>'fazenda-varela-dados-v1' or (select count(*) from jsonb_object_keys(backup->'dados'))<>46 then raise exception 'Formato ou quantidade inválida';end if;
 insert into pg_temp.fazendas select * from public.fazendas where id=(backup->'fazenda'->>'id')::uuid;
end loop;
for t in select jsonb_object_keys(backups[1]->'dados') loop
 if t !~ '^[a-z_]+$' then raise exception 'Tabela invalida'; end if;
 execute format('create temp table %I (like public.%I including all) on commit drop',t,t);
 foreach backup in array backups loop
  fid:=(backup->'fazenda'->>'id')::uuid;
  if not (backup->'dados' ? t) then raise exception 'Tabela ausente';end if;
 execute format('insert into pg_temp.%I select * from jsonb_populate_recordset(null::public.%I,$1)',t,t) using backup->'dados'->t;
 execute format('select count(*),coalesce(jsonb_agg(to_jsonb(x) order by to_jsonb(x)::text),''[]''::jsonb) from pg_temp.%I x where fazenda_id=$1',t) into n,rowset using fid;
 if n<>(backup->'contagens'->>t)::bigint or rowset is distinct from backup->'dados'->t then raise exception 'Divergencia na restauracao de %',t; end if;
 end loop;
 execute format('select count(*) from pg_temp.%I',t) into n;
 restored:=restored+1;total:=total+n;if n>0 then populated:=populated+1;end if;
end loop;
-- Add all exported-table relationships, plus farm identity, AFTER loading to support cyclic links.
for fk in select c.conname,c.conrelid,c.confrelid,c.conkey,c.confkey,src.relname as child,dst.relname as parent from pg_constraint c join pg_class src on src.oid=c.conrelid join pg_class dst on dst.oid=c.confrelid where c.contype='f' and src.relnamespace='public'::regnamespace and dst.relnamespace='public'::regnamespace and backups[1]->'dados' ? src.relname and (backups[1]->'dados' ? dst.relname or dst.relname='fazendas') loop
 select string_agg(quote_ident(a.attname),',' order by k.ord) into cols from unnest(fk.conkey) with ordinality k(attnum,ord) join pg_attribute a on a.attrelid=fk.conrelid and a.attnum=k.attnum;
 select string_agg(quote_ident(a.attname),',' order by k.ord) into targetcols from unnest(fk.confkey) with ordinality k(attnum,ord) join pg_attribute a on a.attrelid=fk.confrelid and a.attnum=k.attnum;
 execute format('alter table pg_temp.%I add constraint %I foreign key (%s) references pg_temp.%I (%s)',fk.child,fk.conname,cols,fk.parent,targetcols);
 relationships:=relationships+1;
end loop;
begin
 update pg_temp.itens_estorno_fabricacao_racao set snapshot_id=gen_random_uuid();
 exception when foreign_key_violation then blocked:=true;
end;
if not blocked or restored<>46 or populated<31 or relationships<100 or (select count(*) from pg_temp.estornos_fabricacao_racao)<>2 or (select count(*) from pg_temp.itens_estorno_fabricacao_racao)<>8 or (select count(*) from pg_temp.estornos_consumo_suplemento)<>1 or (select count(*) from pg_temp.consumos_suplementacao where estornado_em is not null)<>1 or (select count(*) from pg_temp.fechamentos_recria)<>2 then raise exception 'Restauracao incompleta';end if;
perform set_config('qa.restore.result',jsonb_build_object('tabelas_restauradas',restored,'tabelas_com_dados',populated,'registros_restaurados',total,'chaves_estrangeiras_validadas',relationships,'vinculo_invalido_bloqueado',blocked,'revisoes_preservadas',2)::text,true);
end $restore$;
select current_setting('qa.restore.result') as resultado;
