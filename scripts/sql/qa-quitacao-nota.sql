-- Atomic settlement of all pending lines of a receipt.
create or replace function public.quitar_nota_gerencial(p_fazenda uuid,p_nota text,p_centavos bigint,p_data date)
returns integer language plpgsql security invoker set search_path='' as $$
declare ids uuid[]; total bigint; n integer;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 if p_nota is null or p_nota !~ '^[a-f0-9]{16}$' or p_centavos is null or p_centavos<=0 or p_data is null or p_data>(now() at time zone 'America/Belem')::date then raise exception 'Dados de quitação inválidos'; end if;
 select array_agg(t.id),sum(round(t.valor*100)::bigint) into ids,total from
 (select id,valor from public.transacoes where fazenda_id=p_fazenda and tipo='despesa' and origem='foto' and status='pendente' and observacoes ~ ('^Nota '||p_nota||'( \||$)') order by id for update) t;
 if ids is null or total<>p_centavos then raise exception 'Nota alterada ou já quitada'; end if;
 update public.transacoes set status='pago',data_pagamento=p_data where fazenda_id=p_fazenda and id=any(ids) and status='pendente';
 get diagnostics n=row_count;
 if n<>cardinality(ids) then raise exception 'Quitação incompleta'; end if;
 return n;
end; $$;
revoke execute on function public.quitar_nota_gerencial(uuid,text,bigint,date) from public,anon;
grant execute on function public.quitar_nota_gerencial(uuid,text,bigint,date) to authenticated;
