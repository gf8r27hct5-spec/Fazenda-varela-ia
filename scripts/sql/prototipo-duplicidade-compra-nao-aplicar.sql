-- PROTÓTIPO. NÃO APLICAR EM PRODUÇÃO.
-- Shared purchase guard: central fiscal and manual writers serialize by farm.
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
 if exists(select 1 from public.transacoes t where t.fazenda_id=new.fazenda_id and t.tipo='despesa' and t.origem='manual'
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
 if new.tipo is distinct from 'despesa' or new.status='cancelado' or new.origem not in ('manual','foto','importacao') then return new;end if;
 if tg_op='UPDATE' then
  if row(old.fazenda_id,old.tipo,old.origem,old.valor,old.data_competencia,old.fornecedor_cliente,old.status='cancelado') is not distinct from row(new.fazenda_id,new.tipo,new.origem,new.valor,new.data_competencia,new.fornecedor_cliente,new.status='cancelado') then return new;end if;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('offline-despesa:'||new.fazenda_id::text,0));
 if new.origem='manual' then
  if exists(select 1 from public.notas_fiscais n where n.fazenda_id=new.fazenda_id and n.data_emissao=new.data_competencia and n.total_centavos=new.valor*100
    and private.compra_fornecedor_compativel(n.fornecedor,new.fornecedor_cliente)
    and exists(select 1 from public.itens_nota_fiscal i join public.transacoes t on t.fazenda_id=i.fazenda_id and t.id=i.transacao_id where i.fazenda_id=n.fazenda_id and i.nota_id=n.id and t.status is distinct from 'cancelado'))
   or exists(select 1 from public.transacoes t where t.fazenda_id=new.fazenda_id and t.id<>new.id and t.tipo='despesa' and t.origem in ('foto','importacao') and t.status is distinct from 'cancelado'
    and t.data_competencia=new.data_competencia and t.valor=new.valor and private.compra_fornecedor_compativel(t.fornecedor_cliente,new.fornecedor_cliente))
  then raise exception 'Possível duplicidade com documento fiscal' using errcode='23505';end if;
 else
  if exists(select 1 from public.transacoes t where t.fazenda_id=new.fazenda_id and t.id<>new.id and t.tipo='despesa' and t.origem='manual' and t.status is distinct from 'cancelado'
    and t.data_competencia=new.data_competencia and t.valor=new.valor and private.compra_fornecedor_compativel(t.fornecedor_cliente,new.fornecedor_cliente))
  then raise exception 'Possível duplicidade com despesa manual' using errcode='23505';end if;
 end if;
 return new;
end $$;
revoke all on function private.verificar_transacao_compra_fiscal() from public,anon,authenticated;
create trigger transacao_compra_fiscal_guard before insert or update of fazenda_id,tipo,origem,valor,data_competencia,fornecedor_cliente,status on public.transacoes for each row execute function private.verificar_transacao_compra_fiscal();
