-- Read-only preflight. Aggregate counts only; no animal, user, or financial identities.
-- Run again immediately before an approved migration, with writes paused.
select jsonb_build_object(
 'duplicate_birth_groups',(select count(*) from (select fazenda_id,mae_id,data_parto from public.partos_leite group by 1,2,3 having count(*)>1) q),
 'duplicate_stock_receipt_groups',(select count(*) from (select transacao_id from public.movimentacoes_estoque where transacao_id is not null group by 1 having count(*)>1) q),
 'stock_positive_without_cost',(select count(*) from public.estoque where quantidade_atual>0 and coalesce(custo_medio,0)<=0),
 'pending_with_payment_date',(select count(*) from public.transacoes where status='pendente' and data_pagamento is not null),
 'paid_without_payment_date',(select count(*) from public.transacoes where status='pago' and data_pagamento is null),
 'payment_before_competence',(select count(*) from public.transacoes where data_pagamento<data_competencia),
 'legacy_consumptions',(select count(*) from public.consumos_suplementacao),
 'unvalidated_constraints',(select count(*) from pg_constraint c join pg_class r on r.oid=c.conrelid where r.relnamespace='public'::regnamespace and not c.convalidated),
 'composite_unique_indexes',(select jsonb_agg(r.relname order by r.relname) from pg_class r where r.relnamespace='public'::regnamespace and r.relname in ('estoque','transacoes','movimentacoes_estoque','consumos_suplementacao','centros_custo','lotes','animais','planos_suplementacao','movimentos_silagem') and exists(select 1 from pg_index i where i.indrelid=r.oid and i.indisunique and i.indisvalid and i.indpred is null and i.indnkeyatts=2 and (select array_agg(a.attname::text order by a.attname) from unnest(i.indkey) with ordinality k(attnum,ord) join pg_attribute a on a.attrelid=r.oid and a.attnum=k.attnum where k.ord<=i.indnkeyatts)=array['fazenda_id','id']::text[]))
) as preflight;
