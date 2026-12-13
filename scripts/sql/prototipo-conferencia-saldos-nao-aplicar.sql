-- Candidate: read-only consistent snapshot for settlement report. Requires installment/reversal candidates.
-- No service role; owner check and existing RLS remain in force.
create function public.conferir_saldos_financeiros(p_fazenda uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then
 raise exception 'Fazenda indisponível' using errcode='42501';end if;
 if (select count(*) from (select 1 from public.transacoes where fazenda_id=p_fazenda limit 20001) t)>20000
 or (select count(*) from (select 1 from public.pagamentos_transacao where fazenda_id=p_fazenda limit 40001) p)>40000
 or (select count(*) from (select 1 from public.estornos_pagamento where fazenda_id=p_fazenda limit 40001) e)>40000
 then raise exception 'Volume acima do limite de conferência' using errcode='22023';end if;
 select jsonb_build_object(
 'entries',(select coalesce(jsonb_agg(to_jsonb(t) order by t.id),'[]'::jsonb) from public.transacoes t where t.fazenda_id=p_fazenda),
 'payments',(select coalesce(jsonb_agg(to_jsonb(p) order by p.id),'[]'::jsonb) from public.pagamentos_transacao p where p.fazenda_id=p_fazenda),
 'reversals',(select coalesce(jsonb_agg(to_jsonb(e) order by e.id),'[]'::jsonb) from public.estornos_pagamento e where e.fazenda_id=p_fazenda),
 'centers',(select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'nome',c.nome) order by c.id),'[]'::jsonb) from public.centros_custo c where c.fazenda_id=p_fazenda)
 ) into result;
 return result;
end $$;
revoke all on function public.conferir_saldos_financeiros(uuid) from public,anon,authenticated;
grant execute on function public.conferir_saldos_financeiros(uuid) to authenticated;
