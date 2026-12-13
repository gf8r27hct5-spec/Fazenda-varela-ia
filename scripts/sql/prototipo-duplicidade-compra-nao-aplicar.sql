-- PROTÓTIPO. NÃO APLICAR EM PRODUÇÃO.
-- Shared purchase guard: central fiscal, manual and AI writers serialize by farm.
-- Potential duplicates require human review; do not automatically merge or cancel.
create function private.compra_fornecedor_compativel(a text,b text) returns boolean
language sql immutable security invoker set search_path='' as $$
 select nullif(btrim(a),'') is null or nullif(btrim(b),'') is null
 or lower(regexp_replace(btrim(a),'[[:space:]]+',' ','g'))=lower(regexp_replace(btrim(b),'[[:space:]]+',' ','g'))
$$;
revoke all on function private.compra_fornecedor_compativel(text,text) from public,anon,authenticated;
create function private.verificar_nota_compra_manual() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('offline-despesa:'||new.fazenda_id::text,0));
 if exists(select 1 from public.transacoes t where t.fazenda_id=new.fazenda_id and t.tipo='despesa' and t.origem in ('manual','ia')
 and t.status is distinct from 'cancelado' and t.data_competencia=new.data_emissao and t.valor*100=new.total_centavos
 and private.compra_fornecedor_compativel(t.fornecedor_cliente,new.fornecedor))
 then raise exception 'Possível duplicidade com despesa manual' using errcode='23505';end if;
 return new;
end $$;
revoke all on function private.verificar_nota_compra_manual() from public,anon,authenticated;
create trigger nota_compra_manual_guard before insert on public.notas_fiscais for each row execute function private.verificar_nota_compra_manual();

create function private.verificar_transacao_compra_fiscal() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.tipo is distinct from 'despesa' or new.status='cancelado' or new.origem not in ('manual','ia','foto','importacao') then return new;end if;
 if tg_op='UPDATE' then
  if row(old.fazenda_id,old.tipo,old.origem,old.valor,old.data_competencia,old.fornecedor_cliente,old.status='cancelado') is not distinct from row(new.fazenda_id,new.tipo,new.origem,new.valor,new.data_competencia,new.fornecedor_cliente,new.status='cancelado') then return new;end if;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('offline-despesa:'||new.fazenda_id::text,0));
 if new.origem in ('manual','ia') then
  if exists(select 1 from public.notas_fiscais n where n.fazenda_id=new.fazenda_id and n.data_emissao=new.data_competencia and n.total_centavos=new.valor*100
    and private.compra_fornecedor_compativel(n.fornecedor,new.fornecedor_cliente)
    and exists(select 1 from public.itens_nota_fiscal i join public.transacoes t on t.fazenda_id=i.fazenda_id and t.id=i.transacao_id where i.fazenda_id=n.fazenda_id and i.nota_id=n.id and t.status is distinct from 'cancelado'))
   or exists(select 1 from public.transacoes t where t.fazenda_id=new.fazenda_id and t.id<>new.id and t.tipo='despesa' and t.origem in ('foto','importacao') and t.status is distinct from 'cancelado'
    and t.data_competencia=new.data_competencia and t.valor=new.valor and private.compra_fornecedor_compativel(t.fornecedor_cliente,new.fornecedor_cliente))
  then raise exception 'Possível duplicidade com documento fiscal' using errcode='23505';end if;
  if exists(select 1 from public.transacoes t where t.fazenda_id=new.fazenda_id and t.id<>new.id and t.tipo='despesa' and t.origem in ('manual','ia') and (new.origem='ia' or t.origem='ia') and t.status is distinct from 'cancelado' and t.data_competencia=new.data_competencia and t.valor=new.valor and private.compra_fornecedor_compativel(t.fornecedor_cliente,new.fornecedor_cliente)) then raise exception 'Possível duplicidade com despesa manual' using errcode='23505';end if;
 else
  if exists(select 1 from public.transacoes t where t.fazenda_id=new.fazenda_id and t.id<>new.id and t.tipo='despesa' and t.origem in ('manual','ia') and t.status is distinct from 'cancelado'
    and t.data_competencia=new.data_competencia and t.valor=new.valor and private.compra_fornecedor_compativel(t.fornecedor_cliente,new.fornecedor_cliente))
  then raise exception 'Possível duplicidade com despesa manual' using errcode='23505';end if;
 end if;
 return new;
end $$;
revoke all on function private.verificar_transacao_compra_fiscal() from public,anon,authenticated;
create trigger transacao_compra_fiscal_guard before insert or update of fazenda_id,tipo,origem,valor,data_competencia,fornecedor_cliente,status on public.transacoes for each row execute function private.verificar_transacao_compra_fiscal();

-- Read-only review: candidates are not proof that documents are duplicates.
create function private.conferir_compra_semelhante(p_fazenda uuid,p_data date,p_total bigint,p_fornecedor text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); out jsonb;
begin
 if u is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=u) then raise exception 'Acesso negado' using errcode='42501';end if;
 if p_data is null or p_total is null or p_total not between 1 and 1000000000 or length(coalesce(p_fornecedor,''))>180 then raise exception 'Dados inválidos' using errcode='22023';end if;
 with candidates as (
 select 'transacao'::text as tipo,t.id,t.descricao as descricao,t.fornecedor_cliente as fornecedor,t.valor*100 as centavos,t.status,t.origem,t.data_competencia as data,null::text as numero
 from public.transacoes t where t.fazenda_id=p_fazenda and t.tipo='despesa' and t.status is distinct from 'cancelado' and t.data_competencia=p_data and t.valor*100=p_total and t.origem in ('manual','ia','foto','importacao')
 and private.compra_fornecedor_compativel(t.fornecedor_cliente,p_fornecedor)
 union all
 select 'nota'::text,n.id,'Documento fiscal',n.fornecedor,n.total_centavos,'conferir',n.origem,n.data_emissao,n.numero_documento
 from public.notas_fiscais n where n.fazenda_id=p_fazenda and n.data_emissao=p_data and n.total_centavos=p_total and private.compra_fornecedor_compativel(n.fornecedor,p_fornecedor)
 and exists(select 1 from public.itens_nota_fiscal i join public.transacoes t on t.fazenda_id=i.fazenda_id and t.id=i.transacao_id where i.fazenda_id=n.fazenda_id and i.nota_id=n.id and t.status is distinct from 'cancelado')
 ), limited as (select * from candidates order by tipo,id limit 101)
 select jsonb_build_object('candidatos',coalesce(jsonb_agg(to_jsonb(limited) order by tipo,id),'[]'::jsonb)) into out from limited;
 if jsonb_array_length(out->'candidatos')>100 then raise exception 'Muitos resultados; refine a conferência' using errcode='22023';end if;
 return out;
end $$;
revoke all on function private.conferir_compra_semelhante(uuid,date,bigint,text) from public,anon,authenticated;
grant execute on function private.conferir_compra_semelhante(uuid,date,bigint,text) to authenticated;
create function public.conferir_compra_semelhante(p_fazenda uuid,p_data date,p_total bigint,p_fornecedor text)
returns jsonb language sql stable security invoker set search_path='' as $$select private.conferir_compra_semelhante(p_fazenda,p_data,p_total,p_fornecedor)$$;
revoke all on function public.conferir_compra_semelhante(uuid,date,bigint,text) from public,anon,authenticated;
grant execute on function public.conferir_compra_semelhante(uuid,date,bigint,text) to authenticated;
