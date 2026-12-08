-- Classification-only revisions. Physical quantity, stock valuation and original movements remain immutable.
create unique index if not exists consumos_suplementacao_fazenda_id_uidx on public.consumos_suplementacao(fazenda_id,id);
create unique index if not exists movimentos_silagem_fazenda_id_uidx on public.movimentos_silagem(fazenda_id,id);
create table public.revisoes_destino_alimentacao (
 id uuid primary key default gen_random_uuid(),
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 consumo_id uuid,
 movimento_id uuid,
 versao integer not null check(versao>0),
 versao_anterior integer not null check(versao_anterior>=0),
 destino_anterior text not null check(destino_anterior in ('venda','fora_venda','outra_receita','revisar')),
 destino_novo text not null check(destino_novo in ('venda','fora_venda','outra_receita','revisar')),
 justificativa text not null check(length(btrim(justificativa)) between 10 and 1000),
 usuario_id uuid not null,
 criado_em timestamptz not null default clock_timestamp(),
 check(num_nonnulls(consumo_id,movimento_id)=1),
 check(versao=versao_anterior+1 and destino_anterior<>destino_novo),
 foreign key(fazenda_id,consumo_id) references public.consumos_suplementacao(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,movimento_id) references public.movimentos_silagem(fazenda_id,id) on delete restrict,
 unique(consumo_id,versao), unique(movimento_id,versao)
);
alter table public.revisoes_destino_alimentacao enable row level security;
revoke all on public.revisoes_destino_alimentacao from public,anon,authenticated;
grant select on public.revisoes_destino_alimentacao to authenticated;
grant insert(fazenda_id,consumo_id,movimento_id,versao_anterior,destino_novo,justificativa) on public.revisoes_destino_alimentacao to authenticated;
create policy revisao_owner_read on public.revisoes_destino_alimentacao for select to authenticated using (exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())));
create policy revisao_owner_insert on public.revisoes_destino_alimentacao for insert to authenticated with check (usuario_id=(select auth.uid()) and exists(select 1 from public.fazendas f where f.id=fazenda_id and f.proprietario_id=(select auth.uid())));
create index revisoes_destino_fazenda_idx on public.revisoes_destino_alimentacao(fazenda_id,id);
create function private.snapshot_destino_alimentacao() returns trigger language plpgsql set search_path='' as $body$
declare original text; anterior text; v integer;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=new.fazenda_id and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponivel'; end if;
 if num_nonnulls(new.consumo_id,new.movimento_id)<>1 then raise exception 'Origem invalida'; end if;
 perform pg_advisory_xact_lock(hashtextextended('revisao-alimentacao:'||coalesce(new.consumo_id,new.movimento_id)::text,0));
 if new.consumo_id is not null then
  select destino_custo_venda into original from public.consumos_suplementacao where id=new.consumo_id and fazenda_id=new.fazenda_id;
  select versao,destino_novo into v,anterior from public.revisoes_destino_alimentacao where consumo_id=new.consumo_id and fazenda_id=new.fazenda_id order by versao desc limit 1;
 else
  select destino_custo_venda into original from public.movimentos_silagem where id=new.movimento_id and fazenda_id=new.fazenda_id and tipo='fornecimento';
  select versao,destino_novo into v,anterior from public.revisoes_destino_alimentacao where movimento_id=new.movimento_id and fazenda_id=new.fazenda_id order by versao desc limit 1;
 end if;
 if original is null then raise exception 'Fornecimento indisponivel';end if;
 if new.versao_anterior is distinct from coalesce(v,0) then raise exception 'Revisao desatualizada';end if;
 new.destino_anterior:=coalesce(anterior,original);
 if new.destino_novo is not distinct from new.destino_anterior then raise exception 'Destino inalterado';end if;
 new.versao:=coalesce(v,0)+1;new.usuario_id:=auth.uid();new.criado_em:=clock_timestamp();new.justificativa:=btrim(new.justificativa);
 return new;
end $body$;
revoke all on function private.snapshot_destino_alimentacao() from public,anon,authenticated;
create trigger snapshot_destino_alimentacao before insert on public.revisoes_destino_alimentacao for each row execute function private.snapshot_destino_alimentacao();
-- Preserve all revisions in the owner-only farm backup.
CREATE OR REPLACE FUNCTION public.exportar_dados_fazenda(p_fazenda uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare nome text; rows jsonb; dados jsonb:='{}'; contagens jsonb:='{}'; fazenda jsonb;
begin
 if auth.uid() is null then raise exception 'Autenticação obrigatória'; end if;
 select jsonb_build_object('id',f.id,'nome',f.nome,'cidade',f.cidade,'estado',f.estado,'moeda',f.moeda) into fazenda from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid();
 if fazenda is null then raise exception 'Fazenda indisponível'; end if;
 foreach nome in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao','historico_lotes_animais','fechamentos_recria','revisoes_destino_alimentacao'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]''::jsonb) from public.%I t where fazenda_id=$1',nome) into rows using p_fazenda;
  dados:=dados||jsonb_build_object(nome,rows);
  contagens:=contagens||jsonb_build_object(nome,jsonb_array_length(rows));
 end loop;
 return jsonb_build_object('formato','fazenda-varela-dados-v1','exportado_em',statement_timestamp(),'fazenda',fazenda,'contagens',contagens,'dados',dados,'exclusoes',jsonb_build_array('contas de autenticação','segredos','arquivos e fotos','documentos anexados','membros','rascunhos de IA'));
end; $function$;

notify pgrst,'reload schema';
