-- QA: optional numeric inputs, current weight on batch weighing.
CREATE OR REPLACE FUNCTION public.registrar_saida_corte(p_animal_id uuid, p_dados jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_animal public.animais%rowtype; v_id uuid; v_tipo text; v_data date; v_valor numeric; v_frete numeric; v_outras numeric; v_peso numeric; v_rendimento numeric;
begin
  select a.* into v_animal from public.animais a join public.fazendas f on f.id=a.fazenda_id
   where a.id=p_animal_id and a.sistema='corte' and a.status='ativo' and f.proprietario_id=(select auth.uid()) for update of a;
  if not found then raise exception 'Animal não encontrado ou já encerrado'; end if;
  v_tipo:=p_dados->>'tipo';v_data:=(p_dados->>'data_saida')::date;
  v_valor:=coalesce(nullif(btrim(p_dados->>'valor_venda'),'')::numeric,0);v_frete:=coalesce(nullif(btrim(p_dados->>'frete'),'')::numeric,0);v_outras:=coalesce(nullif(btrim(p_dados->>'outras_despesas'),'')::numeric,0);
  v_peso:=nullif(p_dados->>'peso_final','')::numeric;
  v_rendimento:=nullif(p_dados->>'rendimento_carcaca','')::numeric;
  if v_tipo not in ('venda','abate','morte','transferencia','descarte') or v_data is null or v_valor<0 or v_frete<0 or v_outras<0 or (v_peso is not null and v_peso<=0) or (v_rendimento is not null and (v_rendimento<=0 or v_rendimento>100)) or (v_animal.data_entrada is not null and v_data<v_animal.data_entrada) then raise exception 'Dados de saída inválidos'; end if;
  if v_tipo='venda' and v_valor<=0 then raise exception 'Informe o valor da venda'; end if;
  insert into public.saidas_corte(fazenda_id,animal_id,lote_id,tipo,data_saida,peso_final,rendimento_carcaca,valor_venda,frete,outras_despesas,comprador_destino,observacoes)
   values(v_animal.fazenda_id,v_animal.id,v_animal.lote_id,v_tipo,v_data,v_peso,v_rendimento,v_valor,v_frete,v_outras,nullif(p_dados->>'comprador_destino',''),nullif(p_dados->>'observacoes','')) returning id into v_id;
  update public.animais set status=case v_tipo when 'venda' then 'vendido' when 'abate' then 'abatido' when 'morte' then 'morto' when 'transferencia' then 'transferido' else 'descartado' end,
   peso_atual=coalesce(v_peso,peso_atual) where id=v_animal.id and fazenda_id=v_animal.fazenda_id;
  if v_valor>0 then insert into public.transacoes(fazenda_id,lote_id,animal_id,tipo,categoria,descricao,valor,data_competencia,status,origem)
   values(v_animal.fazenda_id,v_animal.lote_id,v_animal.id,'receita','Venda de gado','Saída: '||v_animal.identificacao,v_valor,v_data,'pago','saida'); end if;
  if v_frete>0 then insert into public.transacoes(fazenda_id,lote_id,animal_id,tipo,categoria,descricao,valor,data_competencia,status,origem)
   values(v_animal.fazenda_id,v_animal.lote_id,v_animal.id,'despesa','Frete','Frete: '||v_animal.identificacao,v_frete,v_data,'pago','saida'); end if;
  if v_outras>0 then insert into public.transacoes(fazenda_id,lote_id,animal_id,tipo,categoria,descricao,valor,data_competencia,status,origem)
   values(v_animal.fazenda_id,v_animal.lote_id,v_animal.id,'despesa','Outras despesas','Saída: '||v_animal.identificacao,v_outras,v_data,'pago','saida'); end if;
  return v_id;
end $function$;
CREATE OR REPLACE FUNCTION public.registrar_pesagens_lote_corte(p_lote_id uuid, p_data date, p_pesos jsonb, p_responsavel text DEFAULT NULL::text, p_observacoes text DEFAULT NULL::text)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare item jsonb; v_animal uuid; v_peso numeric; v_fazenda uuid; v_total integer:=0;
begin
  select l.fazenda_id into v_fazenda from public.lotes l join public.fazendas f on f.id=l.fazenda_id
   where l.id=p_lote_id and l.sistema='corte' and l.ativo and f.proprietario_id=(select auth.uid());
  if v_fazenda is null or p_data is null or jsonb_typeof(p_pesos)<>'array' or jsonb_array_length(p_pesos)=0 then raise exception 'Lote ou pesagens inválidas'; end if;
  for item in select value from jsonb_array_elements(p_pesos) loop
    v_animal:=(item->>'animal_id')::uuid; v_peso:=(item->>'peso_kg')::numeric;
    if v_peso is null or v_peso<=0 or not exists(select 1 from public.animais a where a.id=v_animal and a.fazenda_id=v_fazenda and a.lote_id=p_lote_id and a.sistema='corte' and a.status='ativo') then raise exception 'Animal ou peso inválido'; end if;
    perform 1 from public.animais where id=v_animal and fazenda_id=v_fazenda for update;
    if exists(select 1 from public.pesagens where animal_id=v_animal and data_pesagem=p_data) then raise exception 'Animal já pesado nesta data'; end if;
    insert into public.pesagens(fazenda_id,lote_id,animal_id,data_pesagem,peso_kg,responsavel,observacoes)
     values(v_fazenda,p_lote_id,v_animal,p_data,v_peso,nullif(btrim(p_responsavel),''),nullif(btrim(p_observacoes),''));
    update public.animais a set peso_atual=v_peso
     where a.id=v_animal and a.fazenda_id=v_fazenda
       and (a.data_entrada is null or p_data>=a.data_entrada)
       and not exists(select 1 from public.pesagens p where p.animal_id=a.id and p.data_pesagem>p_data);
    v_total:=v_total+1;
  end loop;
  return v_total;
end $function$;
