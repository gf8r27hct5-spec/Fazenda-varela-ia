-- PROTOTIPO: NÃO APLICAR EM PRODUÇÃO antes de homologação e aprovação.
-- A chave validada localmente NÃO atesta autorização pela SEFAZ.
create function private.chave_fiscal_valida(p_chave text) returns boolean
language plpgsql immutable strict security invoker set search_path='' as $$
declare soma int:=0; peso int:=2; i int; dv int;
begin
 if p_chave !~ '^[0-9]{6}[A-Z0-9]{12}[0-9]{26}$' then return false; end if;
 if substring(p_chave,1,2) not in ('11','12','13','14','15','16','17','21','22','23','24','25','26','27','28','29','31','32','33','35','41','42','43','50','51','52','53')
 or substring(p_chave,5,2)::int not between 1 and 12
 or substring(p_chave,21,2) not in ('55','65')
 or substring(p_chave,26,9)='000000000' then return false; end if;
 for i in reverse 43..1 loop
  soma:=soma+(ascii(substring(p_chave,i,1))-48)*peso;
  peso:=case when peso=9 then 2 else peso+1 end;
 end loop;
 dv:=case when soma%11<2 then 0 else 11-soma%11 end;
 return dv=right(p_chave,1)::int;
end $$;
revoke all on function private.chave_fiscal_valida(text) from public,anon,authenticated;
create table public.notas_fiscais(
 id uuid primary key default gen_random_uuid(),
 fazenda_id uuid not null references public.fazendas(id) on delete cascade,
 chave_fiscal text check(chave_fiscal is null or private.chave_fiscal_valida(chave_fiscal)),
 hash_entrada text not null check(hash_entrada ~ '^[a-f0-9]{64}$'),
 fornecedor text not null check(length(btrim(fornecedor)) between 1 and 180),
 numero_documento text check(numero_documento is null or length(btrim(numero_documento)) between 1 and 80),
 data_emissao date not null,
 vencimento_original date check(vencimento_original is null or vencimento_original>=data_emissao),
 pagamento_original date,
 status_original text not null check(status_original in ('pago','pendente')),
 total_centavos bigint not null check(total_centavos between 1 and 1000000000),
 origem text not null check(origem in ('foto','xml','offline')),
 check(origem<>'xml' or chave_fiscal is not null),
 verificacao_fiscal text not null default 'nao_consultada' check(verificacao_fiscal='nao_consultada'),
 usuario_id uuid not null,
 criado_em timestamptz not null default now(),
 unique(fazenda_id,id),unique(fazenda_id,hash_entrada),unique(fazenda_id,chave_fiscal),
 check((status_original='pago')=(pagamento_original is not null))
);
create table public.itens_nota_fiscal(
 id uuid primary key default gen_random_uuid(),
 fazenda_id uuid not null,
 nota_id uuid not null,
 transacao_id uuid not null,
 ordem int not null check(ordem between 1 and 40),
 descricao text not null check(length(btrim(descricao)) between 1 and 180),
 categoria text not null check(length(btrim(categoria)) between 1 and 100),
 quantidade numeric check(quantidade is null or quantidade between 0.000001 and 1000000000),
 unidade text check(unidade is null or length(unidade)<=40),
 valor_centavos bigint not null check(valor_centavos between 1 and 1000000000),
 centro_custo_original uuid not null,
 destino_original text not null check(destino_original in ('venda','outra_receita','investimento','fora_venda','revisar')),
 foreign key(fazenda_id,nota_id) references public.notas_fiscais(fazenda_id,id) on delete cascade,
 foreign key(fazenda_id,transacao_id) references public.transacoes(fazenda_id,id) on delete restrict,
 foreign key(fazenda_id,centro_custo_original) references public.centros_custo(fazenda_id,id) on delete restrict,
 unique(fazenda_id,nota_id,ordem),unique(fazenda_id,transacao_id)
);
create index notas_fiscais_data_idx on public.notas_fiscais(fazenda_id,data_emissao desc,id);
alter table public.notas_fiscais enable row level security;
alter table public.itens_nota_fiscal enable row level security;
revoke all on public.notas_fiscais,public.itens_nota_fiscal from public,anon,authenticated;
grant select on public.notas_fiscais,public.itens_nota_fiscal to authenticated;
create policy notas_fiscais_proprietario on public.notas_fiscais for select to authenticated using(exists(select 1 from public.fazendas f where f.id=notas_fiscais.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy itens_nota_proprietario on public.itens_nota_fiscal for select to authenticated using(exists(select 1 from public.fazendas f where f.id=itens_nota_fiscal.fazenda_id and f.proprietario_id=(select auth.uid())));
-- A única operação de escrita dos documentos é atômica e de escopo explícito.
-- O RPC privado tem privilégios elevados somente para inserir os cabeçalhos/itens protegidos.
-- XML usa origem financeira importacao, mantendo a identidade legada de foto.
alter table public.transacoes drop constraint nota_identidade_formato;
alter table public.transacoes add constraint nota_identidade_formato check(nota_identidade is null or (origem in ('foto','importacao') and nota_identidade ~ '^[a-f0-9]{64}$'));
create function private.registrar_nota_fiscal(p_fazenda uuid,p_chave text,p_hash text,p_identidade text,p_fornecedor text,p_numero text,p_data date,p_vencimento date,p_pagamento date,p_status text,p_total bigint,p_itens jsonb,p_origem text default 'foto')
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); n uuid; tid uuid; h text; item jsonb; ordem int:=0; total numeric:=0; valor bigint; qtd numeric; centro uuid; descricao text; categoria text; unidade text; destino text; hoje date:=(statement_timestamp() at time zone 'America/Belem')::date;
begin
 if u is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=u) then raise exception 'Fazenda indisponível' using errcode='42501'; end if;
 if p_origem is null or p_origem not in ('foto','xml','offline') or (p_origem='xml' and p_chave is null) then raise exception 'Origem ou chave XML inválida' using errcode='22023'; end if;
 if p_chave is not null and not private.chave_fiscal_valida(p_chave) then raise exception 'Chave fiscal inválida' using errcode='22023'; end if;
 if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' or (p_identidade is not null and p_identidade !~ '^[a-f0-9]{64}$') then raise exception 'Identidade inválida' using errcode='22023'; end if;
 if p_fornecedor is null or length(btrim(p_fornecedor)) not between 1 and 180 or (p_numero is not null and length(btrim(p_numero)) not between 1 and 80)
 or p_data is null or p_data>hoje or p_vencimento<p_data or p_pagamento>hoje or p_status is null or p_status not in ('pago','pendente') or (p_status='pago')<>(p_pagamento is not null)
 or p_total is null or p_total not between 1 and 1000000000 then raise exception 'Dados da nota inválidos' using errcode='22023'; end if;
 if p_chave is not null and to_char(p_data,'YYMM')<>substring(p_chave,3,4) then raise exception 'Emissão diverge da chave' using errcode='22023'; end if;
 if jsonb_typeof(p_itens) is distinct from 'array' then raise exception 'Itens inválidos' using errcode='22023'; end if;
 if jsonb_array_length(p_itens) not between 1 and 40 then raise exception 'Itens inválidos' using errcode='22023'; end if;
 insert into public.notas_fiscais(fazenda_id,chave_fiscal,hash_entrada,fornecedor,numero_documento,data_emissao,vencimento_original,pagamento_original,status_original,total_centavos,origem,usuario_id)
 values(p_fazenda,p_chave,p_hash,btrim(p_fornecedor),nullif(btrim(p_numero),''),p_data,p_vencimento,p_pagamento,p_status,p_total,p_origem,u) returning id into n;
 for item in select value from jsonb_array_elements(p_itens) loop
  ordem:=ordem+1;
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'valor_centavos') is distinct from 'number' or coalesce(item->>'valor_centavos','') !~ '^[0-9]{1,10}$' then raise exception 'Valor inválido' using errcode='22023'; end if;
  valor:=(item->>'valor_centavos')::bigint; descricao:=btrim(item->>'descricao'); categoria:=btrim(item->>'categoria'); destino:=item->>'destino'; unidade:=nullif(btrim(item->>'unidade'),''); centro:=(item->>'centro_custo_id')::uuid;
  if valor not between 1 and 1000000000 or descricao is null or length(descricao) not between 1 and 180 or categoria is null or length(categoria) not between 1 and 100 or destino is null or destino not in ('venda','outra_receita','investimento','fora_venda','revisar') or length(unidade)>40 then raise exception 'Item inválido' using errcode='22023'; end if;
  if not exists(select 1 from public.centros_custo c where c.fazenda_id=p_fazenda and c.id=centro and c.ativo) then raise exception 'Centro indisponível' using errcode='42501'; end if;
  qtd:=null;
  if item->>'quantidade' is not null then
   if jsonb_typeof(item->'quantidade') is distinct from 'number' then raise exception 'Quantidade inválida' using errcode='22023'; end if;
   qtd:=(item->>'quantidade')::numeric;
   if qtd not between 0.000001 and 1000000000 then raise exception 'Quantidade inválida' using errcode='22023'; end if;
  end if;
  total:=total+valor;
  -- Mesmo UUID determinístico utilizado pela versão publicada, inclusive para notas antigas.
  h:=encode(sha256(convert_to(p_fazenda::text||':'||p_origem||':'||p_hash||':'||(ordem-1)::text,'UTF8')),'hex');
  tid:=(substring(h,1,8)||'-'||substring(h,9,4)||'-4'||substring(h,14,3)||'-a'||substring(h,18,3)||'-'||substring(h,21,12))::uuid;
  insert into public.transacoes(id,fazenda_id,tipo,categoria,descricao,valor,centro_custo_id,data_competencia,data_vencimento,data_pagamento,status,fornecedor_cliente,origem,destino_custo_venda,nota_identidade,observacoes)
  values(tid,p_fazenda,'despesa',categoria,descricao,valor::numeric/100,centro,p_data,p_vencimento,p_pagamento,p_status,btrim(p_fornecedor),case when p_origem in ('xml','offline') then 'importacao' else 'foto' end,destino,case when ordem=1 then p_identidade else null end,'Nota '||left(p_hash,16)||case when qtd is null then '' else ' | '||qtd::text||' '||coalesce(unidade,'') end);
  insert into public.itens_nota_fiscal(fazenda_id,nota_id,transacao_id,ordem,descricao,categoria,quantidade,unidade,valor_centavos,centro_custo_original,destino_original)
  values(p_fazenda,n,tid,ordem,descricao,categoria,qtd,unidade,valor,centro,destino);
 end loop;
 if total<>p_total then raise exception 'Total da nota divergente' using errcode='22023'; end if;
 return n;
end $$;
revoke all on function private.registrar_nota_fiscal(uuid,text,text,text,text,text,date,date,date,text,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function private.registrar_nota_fiscal(uuid,text,text,text,text,text,date,date,date,text,bigint,jsonb,text) to authenticated;
create function public.registrar_nota_fiscal(p_fazenda uuid,p_chave text,p_hash text,p_identidade text,p_fornecedor text,p_numero text,p_data date,p_vencimento date,p_pagamento date,p_status text,p_total bigint,p_itens jsonb,p_origem text default 'foto')
returns uuid language sql security invoker set search_path='' as $$
 select private.registrar_nota_fiscal(p_fazenda,p_chave,p_hash,p_identidade,p_fornecedor,p_numero,p_data,p_vencimento,p_pagamento,p_status,p_total,p_itens,p_origem);
$$;
revoke all on function public.registrar_nota_fiscal(uuid,text,text,text,text,text,date,date,date,text,bigint,jsonb,text) from public,anon,authenticated;
grant execute on function public.registrar_nota_fiscal(uuid,text,text,text,text,text,date,date,date,text,bigint,jsonb,text) to authenticated;
-- Exportar os documentos digitais e itens, sem fotografia/XML.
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
 foreach nome in array array['centros_custo','lotes','animais','pesagens','manejos','producao_leite','partos_leite','crias_parto_leite','saidas_corte','estoque','movimentacoes_estoque','funcionarios','piquetes','ocupacoes_piquetes','transacoes','auditoria_financeira','configuracoes_alertas','aplicacoes_adubacao','suplementos','planos_suplementacao','consumos_suplementacao','safras_silagem','colheitas_silagem','custos_silagem','silos','movimentos_silagem','analises_solo','silagem_cabecas_dia','planos_adubacao','historico_lotes_animais','fechamentos_recria','revisoes_destino_alimentacao','notas_fiscais','itens_nota_fiscal'] loop
  execute format('select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), ''[]''::jsonb) from public.%I t where fazenda_id=$1',nome) into rows using p_fazenda;
  dados:=dados||jsonb_build_object(nome,rows);
  contagens:=contagens||jsonb_build_object(nome,jsonb_array_length(rows));
 end loop;
 return jsonb_build_object('formato','fazenda-varela-dados-v1','exportado_em',statement_timestamp(),'fazenda',fazenda,'contagens',contagens,'dados',dados,'exclusoes',jsonb_build_array('contas de autenticação','segredos','arquivos e fotos','documentos anexados e XML fiscal','membros','rascunhos de IA'));
end; $function$;
