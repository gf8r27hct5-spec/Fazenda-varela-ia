-- Owner-only logical export of operational records; no auth secrets or file bytes.
create or replace function public.exportar_dados_fazenda(p_fazenda uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare nome text; rows jsonb; dados jsonb:='{}'; contagens jsonb:='{}'; fazenda jsonb;
begin
 if auth.uid() is null then raise exception 'Autenticação obrigatória'; end if;
 select jsonb_build_object('id',f.id,'nome',f.nome,'cidade',f.cidade,'estado',f.estado,'moeda',f.moeda) into fazenda from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid();
 if fazenda is null then raise exception 'Fazenda indisponível'; end if;
 foreach nome in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]''::jsonb) from public.%I t where fazenda_id=$1',nome) into rows using p_fazenda;
  dados:=dados||jsonb_build_object(nome,rows);
  contagens:=contagens||jsonb_build_object(nome,jsonb_array_length(rows));
 end loop;
 return jsonb_build_object('formato','fazenda-varela-dados-v1','exportado_em',statement_timestamp(),'fazenda',fazenda,'contagens',contagens,'dados',dados,'exclusoes',jsonb_build_array('contas de autenticação','segredos','arquivos e fotos','documentos anexados','membros','rascunhos de IA'));
end; $$;
revoke execute on function public.exportar_dados_fazenda(uuid) from public,anon;
grant execute on function public.exportar_dados_fazenda(uuid) to authenticated;
