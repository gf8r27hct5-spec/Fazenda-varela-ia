-- Candidate logical export only. Never apply before all 49 tables and RLS are present.
create function public.exportar_dados_fazenda_v2(p_fazenda uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare nome text; rows jsonb; dados jsonb:='{}'; contagens jsonb:='{}'; fazenda jsonb;
begin
 if auth.uid() is null then raise exception 'Autenticação obrigatória' using errcode='42501';end if;
 select jsonb_build_object('id',f.id,'nome',f.nome,'cidade',f.cidade,'estado',f.estado,'moeda',f.moeda) into fazenda from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid();
 if fazenda is null then raise exception 'Fazenda indisponível' using errcode='42501';end if;
 foreach nome in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao','historico_lotes_animais','fechamentos_recria','revisoes_destino_alimentacao','notas_fiscais','itens_nota_fiscal','conversoes_embalagem_fiscal','receitas_racao','versoes_receita_racao','ingredientes_receita_racao','fabricacoes_racao','ingredientes_fabricacao_racao','custeios_fabricacao_racao','itens_custeio_fabricacao_racao','saldos_fabricacao_racao','estornos_fabricacao_racao','itens_estorno_fabricacao_racao','estornos_consumo_suplemento','pagamentos_transacao','estornos_pagamento','ajustes_inventario_estoque'] loop
  -- Missing table, permission or RLS error aborts the entire export.
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]''::jsonb) from public.%I t where fazenda_id=$1',nome) into rows using p_fazenda;
  dados:=dados||jsonb_build_object(nome,rows);
  contagens:=contagens||jsonb_build_object(nome,jsonb_array_length(rows));
 end loop;
 return jsonb_build_object('formato','fazenda-varela-dados-v2','exportado_em',statement_timestamp(),'fazenda',fazenda,'contagens',contagens,'dados',dados,'exclusoes',jsonb_build_array('contas de autenticação','segredos','arquivos e fotos','documentos anexados e XML fiscal','membros','registros e rascunhos de IA','recibos privados de sincronização offline','estrutura e permissões do banco'));
end $$;
revoke all on function public.exportar_dados_fazenda_v2(uuid) from public,anon,authenticated,service_role;
grant execute on function public.exportar_dados_fazenda_v2(uuid) to authenticated;
