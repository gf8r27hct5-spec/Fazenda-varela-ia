CREATE OR REPLACE FUNCTION public.registrar_saida_corte(p_animal_id uuid, p_dados jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_animal public.animais%rowtype; v_id uuid; v_tipo text; v_data date; v_valor numeric; v_frete numeric; v_outras numeric; v_peso numeric; v_rendimento numeric; v_status text; v_pago date; v_vencimento date; v_centro uuid;
begin
  select a.* into v_animal from public.animais a join public.fazendas f on f.id=a.fazenda_id
   where a.id=p_animal_id and a.sistema='corte' and a.status='ativo' and f.proprietario_id=(select auth.uid()) for update of a;
  if not found then raise exception 'Animal não encontrado ou já encerrado'; end if;
  v_tipo:=p_dados->>'tipo';v_data:=(p_dados->>'data_saida')::date;
  v_valor:=coalesce(nullif(btrim(p_dados->>'valor_venda'),'')::numeric,0);v_frete:=coalesce(nullif(btrim(p_dados->>'frete'),'')::numeric,0);v_outras:=coalesce(nullif(btrim(p_dados->>'outras_despesas'),'')::numeric,0);
  v_peso:=nullif(p_dados->>'peso_final','')::numeric;
  v_rendimento:=nullif(p_dados->>'rendimento_carcaca','')::numeric;
  if v_tipo not in ('venda','abate','morte','transferencia','descarte') or v_data is null or v_valor<0 or v_frete<0 or v_outras<0 or (v_peso is not null and v_peso<=0) or (v_rendimento is not null and (v_rendimento<=0 or v_rendimento>100)) or (v_animal.data_entrada is not null and v_data<v_animal.data_entrada) then raise exception 'Dados de saída inválidos'; end if;
  v_status:=coalesce(nullif(p_dados->>'status_recebimento',''),'pendente');
  v_pago:=nullif(p_dados->>'data_recebimento','')::date;
  v_vencimento:=nullif(p_dados->>'vencimento_recebimento','')::date;
  if v_data>(now() at time zone 'America/Belem')::date or v_status not in ('pago','pendente') or (v_valor>0 and ((v_status='pago' and (v_pago is null or v_pago>(now() at time zone 'America/Belem')::date or v_pago<v_data)) or (v_status='pendente' and v_pago is not null) or (v_vencimento is not null and v_vencimento<v_data))) then raise exception 'Dados de recebimento inválidos'; end if;
  select id into v_centro from public.centros_custo where fazenda_id=v_animal.fazenda_id and ativo and lower(trim(nome)) in ('corte','gado de corte','gado branco') order by id limit 1;
  if v_centro is null then
   insert into public.centros_custo(fazenda_id,nome) values(v_animal.fazenda_id,'Corte') on conflict do nothing;
   select id into v_centro from public.centros_custo where fazenda_id=v_animal.fazenda_id and ativo and lower(trim(nome))='corte' order by id limit 1;
  end if;
  if v_tipo='venda' and v_valor<=0 then raise exception 'Informe o valor da venda'; end if;
  insert into public.saidas_corte(fazenda_id,animal_id,lote_id,tipo,data_saida,peso_final,rendimento_carcaca,valor_venda,frete,outras_despesas,comprador_destino,observacoes)
   values(v_animal.fazenda_id,v_animal.id,v_animal.lote_id,v_tipo,v_data,v_peso,v_rendimento,v_valor,v_frete,v_outras,nullif(p_dados->>'comprador_destino',''),nullif(p_dados->>'observacoes','')) returning id into v_id;
  update public.animais set status=case v_tipo when 'venda' then 'vendido' when 'abate' then 'abatido' when 'morte' then 'morto' when 'transferencia' then 'transferido' else 'descartado' end,
   peso_atual=coalesce(v_peso,peso_atual) where id=v_animal.id and fazenda_id=v_animal.fazenda_id;
  if v_valor>0 then insert into public.transacoes(fazenda_id,lote_id,animal_id,tipo,categoria,descricao,valor,data_competencia,status,origem,centro_custo_id,data_vencimento,data_pagamento)
   values(v_animal.fazenda_id,v_animal.lote_id,v_animal.id,'receita','Venda de gado','Saída: '||v_animal.identificacao,v_valor,v_data,v_status,'saida',v_centro,v_vencimento,v_pago); end if;
  if v_frete>0 then insert into public.transacoes(fazenda_id,lote_id,animal_id,tipo,categoria,descricao,valor,data_competencia,status,origem,centro_custo_id,data_vencimento,data_pagamento)
   values(v_animal.fazenda_id,v_animal.lote_id,v_animal.id,'despesa','Frete','Frete: '||v_animal.identificacao,v_frete,v_data,'pendente','saida',v_centro,null,null); end if;
  if v_outras>0 then insert into public.transacoes(fazenda_id,lote_id,animal_id,tipo,categoria,descricao,valor,data_competencia,status,origem,centro_custo_id,data_vencimento,data_pagamento)
   values(v_animal.fazenda_id,v_animal.lote_id,v_animal.id,'despesa','Outras despesas','Saída: '||v_animal.identificacao,v_outras,v_data,'pendente','saida',v_centro,null,null); end if;
  return v_id;
end $function$;
-- Recebimento e pagamento de um lançamento gerado por saída de animal.
create or replace function public.quitar_transacao_gerencial(p_fazenda uuid,p_transacao uuid,p_data date)
returns uuid language plpgsql security invoker set search_path='' as $$
declare t public.transacoes%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 select * into t from public.transacoes where fazenda_id=p_fazenda and id=p_transacao for update;
 if not found or t.status<>'pendente' then raise exception 'Lançamento indisponível ou já quitado'; end if;
 if p_data is null or p_data>(now() at time zone 'America/Belem')::date then raise exception 'Data de quitação inválida'; end if;
 update public.transacoes set status='pago',data_pagamento=p_data where id=t.id and fazenda_id=p_fazenda;
 return t.id;
end; $$;
revoke execute on function public.quitar_transacao_gerencial(uuid,uuid,date) from public,anon;
grant execute on function public.quitar_transacao_gerencial(uuid,uuid,date) to authenticated;
-- Preserve values used in inventory valuation. Payment state can change.
create or replace function private.proteger_compra_recebida() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists(select 1 from public.movimentacoes_estoque m where m.transacao_id=old.id) and
 (new.valor is distinct from old.valor or new.tipo is distinct from old.tipo or new.status='cancelado' or new.fazenda_id is distinct from old.fazenda_id or new.origem is distinct from old.origem)
 then raise exception 'Compra já recebida no estoque: valor e natureza bloqueados'; end if;
 return new;
end; $$;
create trigger proteger_compra_recebida before update on public.transacoes for each row execute function private.proteger_compra_recebida();
