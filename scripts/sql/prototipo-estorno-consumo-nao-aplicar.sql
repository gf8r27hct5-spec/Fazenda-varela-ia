-- PROTÓTIPO: após estorno fabricação; não ativar sem adaptar todos os leitores.
alter table public.consumos_suplementacao add column saldo_anterior numeric(14,3), add column versao_estoque_apos uuid, add column estornado_em timestamptz;
alter table public.consumos_suplementacao drop constraint consumos_suplementacao_fazenda_id_lote_id_estoque_id_data_c_key;
create unique index consumos_validos_por_dia on public.consumos_suplementacao(fazenda_id,lote_id,estoque_id,data_consumo) where estornado_em is null;
create table public.estornos_consumo_suplemento(
 id uuid primary key,fazenda_id uuid not null,consumo_id uuid not null,movimento_estorno_id uuid not null,
 motivo text not null check(length(btrim(motivo)) between 10 and 500),criado_por uuid not null,criado_em timestamptz not null default now(),
 unique(consumo_id),unique(movimento_estorno_id),
 foreign key(fazenda_id,consumo_id) references public.consumos_suplementacao(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,movimento_estorno_id) references public.movimentacoes_estoque(fazenda_id,id) on delete restrict
);
alter table public.estornos_consumo_suplemento enable row level security;
revoke all on public.estornos_consumo_suplemento from public,anon,authenticated;
grant select on public.estornos_consumo_suplemento to authenticated;
create policy leitura_proprietario on public.estornos_consumo_suplemento for select to authenticated using(exists(select 1 from public.fazendas f where f.id=estornos_consumo_suplemento.fazenda_id and f.proprietario_id=(select auth.uid())));
CREATE OR REPLACE FUNCTION private.registrar_consumo_suplemento()
 RETURNS trigger
 LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.planos_suplementacao%rowtype; e public.estoque%rowtype; receitas integer; receita uuid;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() or not exists(select 1 from public.fazendas f where f.id=new.fazenda_id and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 select * into p from public.planos_suplementacao where id=new.plano_id and fazenda_id=new.fazenda_id;
 if not found or new.data_consumo<p.inicio or new.data_consumo>=p.inicio+p.dias or new.data_consumo>(now() at time zone 'America/Belem')::date then raise exception 'Data ou plano inválido'; end if;
 if nullif(p.produto_snapshot->>'estoque_id','') is null then raise exception 'Plano sem estoque vinculado'; end if;
 new.lote_id:=p.lote_id; new.estoque_id:=(p.produto_snapshot->>'estoque_id')::uuid;
 select * into e from public.estoque where id=new.estoque_id and fazenda_id=new.fazenda_id and ativo and lower(trim(unidade))='kg' for update;
 if not found or new.quantidade_kg is null or new.quantidade_kg<=0 or e.quantidade_atual<new.quantidade_kg then raise exception 'Estoque insuficiente ou indisponível'; end if;
 new.receita_racao_id:=null;
 select count(distinct v.receita_id),min(v.receita_id::text)::uuid into receitas,receita from public.fabricacoes_racao f join public.versoes_receita_racao v on v.fazenda_id=f.fazenda_id and v.id=f.versao_id where f.fazenda_id=new.fazenda_id and f.estoque_saida_id=e.id;
 if receitas>0 then
  if receitas<>1 then raise exception 'Estoque com receitas divergentes' using errcode='22023';end if;
  if new.data_consumo is distinct from (now() at time zone 'America/Belem')::date or not exists(select 1 from public.lotes l where l.id=new.lote_id and l.fazenda_id=new.fazenda_id and l.ativo) then raise exception 'Data ou plano inválido: ração própria exige lote ativo e data atual' using errcode='22023';end if;
  if coalesce(e.custo_medio,0)<=0 or new.quantidade_kg::text in ('NaN','Infinity','-Infinity') or exists(select 1 from public.movimentacoes_estoque m where m.fazenda_id=new.fazenda_id and m.estoque_id=e.id and m.data_movimentacao>new.data_consumo) then raise exception 'Custo ou estoque de ração própria inválido' using errcode='22023';end if;
  new.receita_racao_id:=receita;
 end if;
 new.estornado_em:=null; new.saldo_anterior:=e.quantidade_atual;
 if new.quantidade_kg::text in ('NaN','Infinity','-Infinity') or new.quantidade_kg>100000000 then raise exception 'Quantidade inválida' using errcode='22023';end if;
 new.custo_kg:=e.custo_medio; new.custo_total:=round(new.quantidade_kg*new.custo_kg,2); new.movimentacao_id:=new.id;
 insert into public.movimentacoes_estoque(id,fazenda_id,estoque_id,lote_id,tipo,quantidade,valor_total,data_movimentacao,motivo,observacoes) values(new.id,new.fazenda_id,new.estoque_id,new.lote_id,'saida',new.quantidade_kg,new.custo_total,new.data_consumo,'Consumo de suplementação','Plano '||p.id::text);
 update public.estoque set quantidade_atual=quantidade_atual-new.quantidade_kg where id=e.id and fazenda_id=new.fazenda_id returning versao_integridade into new.versao_estoque_apos;
 return new;
end; $function$
;

create view public.consumos_suplementacao_validos with (security_invoker=true) as select * from public.consumos_suplementacao where estornado_em is null;
revoke all on public.consumos_suplementacao_validos from public,anon,authenticated;
grant select on public.consumos_suplementacao_validos to authenticated;
create function private.estornar_consumo_suplemento(p_fazenda uuid,p_id uuid,p_consumo uuid,p_motivo text)
returns uuid language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); c public.consumos_suplementacao%rowtype; s public.estoque%rowtype; m public.movimentacoes_estoque%rowtype; e public.estornos_consumo_suplemento%rowtype; mov uuid; reason text:=btrim(p_motivo); d date:=(now() at time zone 'America/Belem')::date;
begin
 if u is null or not exists(select 1 from public.fazendas where id=p_fazenda and proprietario_id=u) then raise exception 'Fazenda indisponível' using errcode='42501';end if;
 if p_id is null or p_consumo is null or reason is null or length(reason) not between 10 and 500 then raise exception 'Justificativa obrigatória' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('revisao-alimentacao:'||p_consumo::text,0));
 select * into c from public.consumos_suplementacao where id=p_consumo and fazenda_id=p_fazenda for update;
 if not found then raise exception 'Consumo indisponível' using errcode='42501';end if;
 select * into e from public.estornos_consumo_suplemento where fazenda_id=p_fazenda and consumo_id=p_consumo;
 if found then if e.id=p_id and e.motivo=reason then return e.id;end if;raise exception 'Consumo já estornado' using errcode='23505';end if;
 if c.estornado_em is not null or c.versao_estoque_apos is null or c.saldo_anterior is null or c.data_consumo<>d then raise exception 'Consumo sem snapshot, fora do dia atual ou estornado' using errcode='22023';end if;
 if exists(select 1 from public.revisoes_destino_alimentacao where fazenda_id=p_fazenda and consumo_id=p_consumo) or exists(select 1 from public.fechamentos_recria where fazenda_id=p_fazenda and lote_id=c.lote_id and data_saida>=c.data_consumo) then raise exception 'Revisão ou fechamento vinculado impede estorno' using errcode='22023';end if;
 select * into s from public.estoque where id=c.estoque_id and fazenda_id=p_fazenda and ativo for update;
 if not found or s.versao_integridade is distinct from c.versao_estoque_apos or s.quantidade_atual is distinct from c.saldo_anterior-c.quantidade_kg or s.custo_medio is distinct from c.custo_kg then raise exception 'Estoque alterado após consumo' using errcode='22023';end if;
 select * into m from public.movimentacoes_estoque where id=c.movimentacao_id and fazenda_id=p_fazenda and estoque_id=s.id;
 if not found or m.tipo<>'saida' or m.quantidade<>c.quantidade_kg or m.valor_total is distinct from c.custo_total or m.lote_id is distinct from c.lote_id or m.transacao_id is not null then raise exception 'Movimento divergente' using errcode='22023';end if;
 insert into public.movimentacoes_estoque(fazenda_id,estoque_id,tipo,quantidade,valor_total,data_movimentacao,motivo,observacoes) values(p_fazenda,s.id,'entrada',c.quantidade_kg,c.custo_total,d,'Estorno de consumo de suplemento','Estorno '||p_id::text) returning id into mov;
 update public.estoque set quantidade_atual=c.saldo_anterior where id=s.id and fazenda_id=p_fazenda;
 update public.consumos_suplementacao set estornado_em=clock_timestamp() where id=c.id and fazenda_id=p_fazenda;
 insert into public.estornos_consumo_suplemento(id,fazenda_id,consumo_id,movimento_estorno_id,motivo,criado_por) values(p_id,p_fazenda,c.id,mov,reason,u);
 return p_id;
end $fn$;
revoke all on function private.estornar_consumo_suplemento(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function private.estornar_consumo_suplemento(uuid,uuid,uuid,text) to authenticated;
create function public.estornar_consumo_suplemento(p_fazenda uuid,p_id uuid,p_consumo uuid,p_motivo text)
returns uuid language sql security invoker set search_path='' as $$select private.estornar_consumo_suplemento(p_fazenda,p_id,p_consumo,p_motivo)$$;
revoke all on function public.estornar_consumo_suplemento(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.estornar_consumo_suplemento(uuid,uuid,uuid,text) to authenticated;
-- Trigger de revisão já utiliza a mesma chave de lock antes de ler a origem; impede revisão de registro estornado.
create function private.bloquear_revisao_consumo_estornado() returns trigger language plpgsql set search_path='' as $$
begin
 if new.consumo_id is not null then
  perform pg_advisory_xact_lock(hashtextextended('revisao-alimentacao:'||new.consumo_id::text,0));
  if exists(select 1 from public.consumos_suplementacao where id=new.consumo_id and fazenda_id=new.fazenda_id and estornado_em is not null) then raise exception 'Consumo estornado' using errcode='22023';end if;
 end if;
 return new;
end $$;
revoke all on function private.bloquear_revisao_consumo_estornado() from public,anon,authenticated;
create trigger bloquear_revisao_consumo_estornado before insert on public.revisoes_destino_alimentacao for each row execute function private.bloquear_revisao_consumo_estornado();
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
 foreach nome in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao','historico_lotes_animais','fechamentos_recria','revisoes_destino_alimentacao','notas_fiscais','itens_nota_fiscal','conversoes_embalagem_fiscal','receitas_racao','versoes_receita_racao','ingredientes_receita_racao','fabricacoes_racao','ingredientes_fabricacao_racao','custeios_fabricacao_racao','itens_custeio_fabricacao_racao','saldos_fabricacao_racao','estornos_fabricacao_racao','itens_estorno_fabricacao_racao','estornos_consumo_suplemento'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]''::jsonb) from public.%I t where fazenda_id=$1',nome) into rows using p_fazenda;
  dados:=dados||jsonb_build_object(nome,rows);
  contagens:=contagens||jsonb_build_object(nome,jsonb_array_length(rows));
 end loop;
 return jsonb_build_object('formato','fazenda-varela-dados-v1','exportado_em',statement_timestamp(),'fazenda',fazenda,'contagens',contagens,'dados',dados,'exclusoes',jsonb_build_array('contas de autenticação','segredos','arquivos e fotos','documentos anexados e XML fiscal','membros','rascunhos de IA'));
end; $function$;
