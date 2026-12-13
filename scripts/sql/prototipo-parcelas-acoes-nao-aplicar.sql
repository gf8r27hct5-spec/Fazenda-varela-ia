-- Candidate only: depends on both installment and reversal prototypes.
-- Existing RLS and triggers are authoritative. No direct privileges elevated.
create function public.registrar_parcela_gerencial(f uuid,t uuid,o uuid,cents bigint,expected bigint,d date)
returns uuid language plpgsql security invoker set search_path='' as $$
declare tx public.transacoes%rowtype; p public.pagamentos_transacao%rowtype; balance numeric;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas z where z.id=f and z.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível' using errcode='42501';end if;
 if t is null or o is null or cents is null or expected is null or cents<1 or cents>10000000000 or expected<cents or expected>10000000000 or d is null or d>(now() at time zone 'America/Belem')::date then raise exception 'Dados de pagamento inválidos' using errcode='22023';end if;
 select * into tx from public.transacoes where id=t and fazenda_id=f for update;
 if not found then raise exception 'Compromisso indisponível' using errcode='22023';end if;
 select * into p from public.pagamentos_transacao where fazenda_id=f and chave_requisicao=o;
 if found then
  if p.transacao_id=t and p.valor*100=cents and p.data_pagamento=d and p.usuario_id=auth.uid() and not exists(select 1 from public.estornos_pagamento e where e.pagamento_id=p.id) then return p.id;end if;
  raise exception 'Solicitação reutilizada ou estornada' using errcode='23505';
 end if;
 if tx.status<>'pendente' or tx.data_pagamento is not null then raise exception 'Compromisso indisponível' using errcode='22023';end if;
 select tx.valor*100-coalesce(sum(p1.valor*100),0) into balance from public.pagamentos_transacao p1 where p1.transacao_id=t and not exists(select 1 from public.estornos_pagamento e where e.pagamento_id=p1.id);
 if balance<>expected then raise exception 'Saldo alterado: atualize a conferência' using errcode='22023';end if;
 insert into public.pagamentos_transacao(id,fazenda_id,transacao_id,valor,data_pagamento,chave_requisicao) values(o,f,t,cents::numeric/100,d,o) returning id into p.id;
 return p.id;
end $$;
create function public.estornar_parcela_gerencial(f uuid,p uuid,o uuid,d date,reason text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare orig public.pagamentos_transacao%rowtype; rev public.estornos_pagamento%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas z where z.id=f and z.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível' using errcode='42501';end if;
 if p is null or o is null or d is null or d>(now() at time zone 'America/Belem')::date or reason is null or length(btrim(reason)) not between 5 and 300 then raise exception 'Dados de estorno inválidos' using errcode='22023';end if;
 select * into orig from public.pagamentos_transacao where id=p and fazenda_id=f;
 if not found then raise exception 'Pagamento indisponível' using errcode='22023';end if;
 perform 1 from public.transacoes where id=orig.transacao_id and fazenda_id=f for update;
 if not found then raise exception 'Compromisso indisponível' using errcode='22023';end if;
 select * into rev from public.estornos_pagamento where pagamento_id=p and fazenda_id=f;
 if found then
  if rev.id=o and rev.data_estorno=d and rev.motivo=btrim(reason) and rev.usuario_id=auth.uid() then return rev.id;end if;
  raise exception 'Pagamento já estornado' using errcode='23505';
 end if;
 insert into public.estornos_pagamento(id,fazenda_id,pagamento_id,data_estorno,motivo) values(o,f,p,d,btrim(reason)) returning id into rev.id;
 return rev.id;
end $$;
revoke all on function public.registrar_parcela_gerencial(uuid,uuid,uuid,bigint,bigint,date),public.estornar_parcela_gerencial(uuid,uuid,uuid,date,text) from public,anon,authenticated;
grant execute on function public.registrar_parcela_gerencial(uuid,uuid,uuid,bigint,bigint,date),public.estornar_parcela_gerencial(uuid,uuid,uuid,date,text) to authenticated;
