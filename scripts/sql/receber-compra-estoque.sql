-- Additive database contract for explicitly received purchases.
-- A purchase is expensed once in transacoes; inventory entry never creates another expense.
alter table public.movimentacoes_estoque add column if not exists transacao_id uuid references public.transacoes(id) on delete restrict;
create unique index if not exists mov_estoque_compra_unica on public.movimentacoes_estoque(transacao_id) where transacao_id is not null;
create or replace function public.receber_compra_estoque(p_fazenda uuid,p_transacao uuid,p_estoque uuid,p_quantidade numeric,p_data date)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare t public.transacoes%rowtype; s public.estoque%rowtype; novo_custo numeric; novo_saldo numeric;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 if p_quantidade is null or p_quantidade<=0 or p_quantidade>100000000 or round(p_quantidade,3)<>p_quantidade or p_data is null or p_data>(now() at time zone 'America/Belem')::date then raise exception 'Quantidade ou data inválida'; end if;
 select * into t from public.transacoes where id=p_transacao and fazenda_id=p_fazenda for update;
 if not found or t.tipo<>'despesa' or t.origem<>'foto' or t.status not in ('pago','pendente') or t.valor<=0 or p_data<t.data_competencia then raise exception 'Compra indisponível ou data anterior à compra'; end if;
 if exists(select 1 from public.movimentacoes_estoque where transacao_id=p_transacao) then raise exception 'Compra já recebida no estoque'; end if;
 select * into s from public.estoque where id=p_estoque and fazenda_id=p_fazenda and ativo=true for update;
 if not found then raise exception 'Item indisponível'; end if;
 if s.quantidade_atual>0 and coalesce(s.custo_medio,0)<=0 then raise exception 'Informe o custo médio do saldo anterior antes de receber'; end if;
 novo_saldo:=s.quantidade_atual+p_quantidade;
 novo_custo:=round((s.quantidade_atual*coalesce(s.custo_medio,0)+t.valor)/novo_saldo,4);
 insert into public.movimentacoes_estoque(fazenda_id,estoque_id,transacao_id,tipo,quantidade,valor_total,data_movimentacao,motivo) values(p_fazenda,p_estoque,p_transacao,'entrada',p_quantidade,t.valor,p_data,'Compra recebida a partir do financeiro');
 update public.estoque set quantidade_atual=novo_saldo,custo_medio=novo_custo where id=p_estoque and fazenda_id=p_fazenda;
 return jsonb_build_object('saldo',novo_saldo,'custo_medio',novo_custo);
end;
$$;
revoke execute on function public.receber_compra_estoque(uuid,uuid,uuid,numeric,date) from public,anon;
grant execute on function public.receber_compra_estoque(uuid,uuid,uuid,numeric,date) to authenticated;
