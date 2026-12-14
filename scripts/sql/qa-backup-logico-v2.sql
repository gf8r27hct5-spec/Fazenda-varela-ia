-- Actual logical export RPC against the completed disposable monthly scenario.
-- Load all missing table definitions from actual repository SQL, no empty stubs.
-- Base monthly fixture remains synthetic, not a production schema clone.
\set ON_ERROR_STOP on
begin;
do $$begin
 if current_database()<>'fazenda_mes_integrado_qa' or (select count(*) from public.fazendas where nome='Fazenda fictícia mensal')<>1 or (select count(*) from public.transacoes)<>126 then raise exception 'Banco de QA isolado obrigatório';end if;
end $$;
\ir qa-backup-esquema-complementar.sql
create temp table qa_export_manifest(nome text primary key,simulada boolean not null);
do $setup$
declare t text;
begin
 foreach t in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao','historico_lotes_animais','fechamentos_recria','revisoes_destino_alimentacao','notas_fiscais','itens_nota_fiscal','conversoes_embalagem_fiscal','receitas_racao','versoes_receita_racao','ingredientes_receita_racao','fabricacoes_racao','ingredientes_fabricacao_racao','custeios_fabricacao_racao','itens_custeio_fabricacao_racao','saldos_fabricacao_racao','estornos_fabricacao_racao','itens_estorno_fabricacao_racao','estornos_consumo_suplemento','pagamentos_transacao','estornos_pagamento','ajustes_inventario_estoque'] loop
  if to_regclass('public.'||t) is null then raise exception 'Tabela real ausente: %',t;end if;
  insert into qa_export_manifest values(t,false);
  -- Fixture-only grant to exercise the export contract across original tables.
  -- Existing RLS is retained. Production grants need independent audit.
  execute format('grant select on public.%I to authenticated',t);
 end loop;
end $setup$;
\ir prototipo-backup-logico-v2-nao-aplicar.sql
create temp table qa_export_payload(data jsonb not null);
grant insert,select on qa_export_payload to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
insert into qa_export_payload select public.exportar_dados_fazenda_v2('10000000-0000-4000-8000-000000000001');
do $$begin
 begin perform public.exportar_dados_fazenda_v2('10000000-0000-4000-8000-000000000002');raise exception 'Fazenda externa exportada';exception when insufficient_privilege then null;end;
end $$;
reset role;
-- Verify the export against authoritative rows, not its own reported counts.
do $check$
declare b jsonb:=(select data from qa_export_payload);t text;expected jsonb;real_count int;stubs int;
begin
 if b->>'formato'<>'fazenda-varela-dados-v2' or (select count(*) from jsonb_object_keys(b->'dados'))<>49 then raise exception 'Manifesto inválido';end if;
 for t in select nome from qa_export_manifest loop
  execute format('select coalesce(jsonb_agg(to_jsonb(r) order by to_jsonb(r)::text),''[]''::jsonb) from public.%I r where fazenda_id=$1',t) into expected using '10000000-0000-4000-8000-000000000001'::uuid;
  if expected is distinct from b->'dados'->t or jsonb_array_length(expected)<>(b->'contagens'->>t)::int then raise exception 'Exportação divergente: %',t;end if;
 end loop;
 if (b->'contagens'->>'fabricacoes_racao')::int<>2 or (b->'contagens'->>'estornos_fabricacao_racao')::int<>1 or (b->'contagens'->>'itens_estorno_fabricacao_racao')::int<>2 or (b->'contagens'->>'estornos_consumo_suplemento')::int<>1 or (b->'contagens'->>'custeios_fabricacao_racao')::int<>1 or (b->'contagens'->>'itens_custeio_fabricacao_racao')::int<>1 then raise exception 'Histórico de fabricação e consumo ausente';end if;
 if (b->'contagens'->>'ajustes_inventario_estoque')::int<>1 or not exists(select 1 from public.ajustes_inventario_estoque a join public.movimentacoes_estoque m on m.id=a.movimento_id and m.fazenda_id=a.fazenda_id where a.saldo_anterior=70 and a.saldo_contado=69 and a.custo_unitario=2 and m.tipo='saida' and m.quantidade=1 and m.valor_total=2 and m.transacao_id is null) then raise exception 'Ajuste de inventário divergente';end if;
 -- Rebuild the financial records and their real relationships in a private
 -- temporary namespace. No import into public tables.
 create temp table restore_transacoes(like public.transacoes including all);
 create temp table restore_pagamentos(like public.pagamentos_transacao including all);
 create temp table restore_estornos(like public.estornos_pagamento including all);
 insert into restore_transacoes select * from jsonb_populate_recordset(null::public.transacoes,b->'dados'->'transacoes');
 insert into restore_pagamentos select * from jsonb_populate_recordset(null::public.pagamentos_transacao,b->'dados'->'pagamentos_transacao');
 insert into restore_estornos select * from jsonb_populate_recordset(null::public.estornos_pagamento,b->'dados'->'estornos_pagamento');
 alter table restore_pagamentos add foreign key(transacao_id) references restore_transacoes(id);
 alter table restore_estornos add foreign key(pagamento_id) references restore_pagamentos(id);
 if (select count(*) from restore_transacoes)<>126 or (select count(*) from restore_pagamentos)<>6 or (select count(*) from restore_estornos)<>2 then raise exception 'Histórico financeiro restaurado divergente';end if;
 if (select coalesce(sum(p.valor),0) from restore_pagamentos p where not exists(select 1 from restore_estornos e where e.pagamento_id=p.id))<>7960 then raise exception 'Saldo de parcelas restaurado divergente';end if;
 begin update restore_estornos set pagamento_id=gen_random_uuid();raise exception 'Estorno órfão permitido';exception when foreign_key_violation then null;end;
 select count(*) filter(where not simulada),count(*) filter(where simulada) into real_count,stubs from qa_export_manifest;
 if real_count<>49 or stubs<>0 then raise exception 'Manifesto incompleto';end if;
 raise notice 'LOGICAL_BACKUP_SQL_QA PASS 49 actual repository table definitions, zero stubs, exact rows including manufacture and consumption reversals, financial recovery with FKs';
end $check$;
\ir qa-restauracao-logica-49-tabelas.sql
-- Missing table or permission must not produce a seemingly successful partial file.
revoke select on public.estornos_pagamento from authenticated;
set local role authenticated;
do $$begin
 begin perform public.exportar_dados_fazenda_v2('10000000-0000-4000-8000-000000000001');raise exception 'Exportou sem permissão de estornos';exception when insufficient_privilege then null;end;
end $$;
reset role;
grant select on public.estornos_pagamento to authenticated;
alter table public.estornos_pagamento rename to qa_estornos_temporariamente_ausentes;
set local role authenticated;
do $$begin
 begin perform public.exportar_dados_fazenda_v2('10000000-0000-4000-8000-000000000001');raise exception 'Exportou com tabela ausente';exception when undefined_table then null;end;
end $$;
reset role;
set local role anon;
do $$begin
 begin perform public.exportar_dados_fazenda_v2('10000000-0000-4000-8000-000000000001');raise exception 'Exportação anônima permitida';exception when insufficient_privilege then null;end;
end $$;
reset role;
alter table public.qa_estornos_temporariamente_ausentes rename to estornos_pagamento;
\if :{?qa_keep_extended_database}
-- Explicit opt-in for the next physical restoration test of the synthetic database.
-- Temporary tables disappear at session end. Keep the original table name and grant.
commit;
\echo LOGICAL_BACKUP_SECURITY_QA PASS missing table, missing grant, anonymous and foreign owner rejected; extended disposable fixture committed for recovery test
\else
rollback;
\echo LOGICAL_BACKUP_SECURITY_QA PASS missing table, missing grant, anonymous and foreign owner rejected; all temporary changes rolled back
\endif
