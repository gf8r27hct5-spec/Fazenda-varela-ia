-- Serialize closing revisions without granting updates on the immutable sale table.
CREATE OR REPLACE FUNCTION private.snapshot_fechamento_recria()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s public.saidas_corte%rowtype; a public.animais%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=new.fazenda_id and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 perform pg_advisory_xact_lock(hashtextextended(new.saida_id::text,0));
 select * into s from public.saidas_corte where id=new.saida_id and fazenda_id=new.fazenda_id;
 if not found or s.tipo not in ('venda','abate','morte') or s.valor_venda is null or s.frete is null or s.outras_despesas is null or s.data_saida>(now() at time zone 'America/Belem')::date then raise exception 'Saída incompleta ou indisponível'; end if;
 select * into a from public.animais where id=s.animal_id and fazenda_id=new.fazenda_id and sistema='corte';
 if not found or a.valor_compra is null or a.valor_compra<0 or a.status<>(case s.tipo when 'venda' then 'vendido' when 'abate' then 'abatido' else 'morto' end) then raise exception 'Ficha de aquisição ou status incompleto'; end if;
 if a.data_entrada is not null and a.data_entrada>s.data_saida then raise exception 'Datas inconsistentes'; end if;
 if exists(select 1 from unnest(array[new.suplemento,new.silagem,new.sanidade,new.mao_obra,new.demais_diretos,new.compartilhados,s.valor_venda,s.frete,s.outras_despesas,a.valor_compra]) v where v is null or v::text in ('NaN','Infinity','-Infinity') or v<0) then raise exception 'Custos inválidos'; end if;
 select coalesce(max(versao),0)+1 into new.versao from public.fechamentos_recria where fazenda_id=new.fazenda_id and saida_id=new.saida_id;
 new.animal_id:=a.id;new.lote_id:=s.lote_id;new.identificacao:=a.identificacao;new.data_entrada:=a.data_entrada;new.data_saida:=s.data_saida;
 new.peso_entrada:=a.peso_entrada;new.peso_final:=s.peso_final;new.aquisicao:=a.valor_compra;new.receita:=s.valor_venda;new.despesas_saida:=s.frete+s.outras_despesas;
 new.usuario_id:=auth.uid();new.criado_em:=clock_timestamp();
 return new;
end; $function$;
