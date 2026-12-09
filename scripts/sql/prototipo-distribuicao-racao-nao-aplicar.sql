-- PROTÓTIPO: após custeio, somente BEGIN/ROLLBACK.
alter table public.consumos_suplementacao add column receita_racao_id uuid;
alter table public.consumos_suplementacao add constraint consumo_receita_racao_fk foreign key(fazenda_id,receita_racao_id) references public.receitas_racao(fazenda_id,id) on delete restrict;
create index consumo_receita_racao_idx on public.consumos_suplementacao(fazenda_id,receita_racao_id,data_consumo) where receita_racao_id is not null;
create index fabricacao_destino_idx on public.fabricacoes_racao(fazenda_id,estoque_saida_id);
CREATE OR REPLACE FUNCTION private.registrar_consumo_suplemento()
 RETURNS trigger
 LANGUAGE plpgsql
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
 new.custo_kg:=e.custo_medio; new.custo_total:=round(new.quantidade_kg*new.custo_kg,2); new.movimentacao_id:=new.id;
 insert into public.movimentacoes_estoque(id,fazenda_id,estoque_id,lote_id,tipo,quantidade,valor_total,data_movimentacao,motivo,observacoes) values(new.id,new.fazenda_id,new.estoque_id,new.lote_id,'saida',new.quantidade_kg,new.custo_total,new.data_consumo,'Consumo de suplementação','Plano '||p.id::text);
 update public.estoque set quantidade_atual=quantidade_atual-new.quantidade_kg where id=e.id and fazenda_id=new.fazenda_id;
 return new;
end; $function$
;
