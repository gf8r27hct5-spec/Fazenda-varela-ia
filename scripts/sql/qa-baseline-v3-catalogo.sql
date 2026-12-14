-- Sanitized application-schema snapshot from production catalog (read-only capture).
-- QA ONLY. No production rows, credentials, auth identities, storage objects,
-- platform extension bodies, event triggers, or migration history.
-- Requires local synthetic auth/roles bootstrap. No use against Supabase production.
\set ON_ERROR_STOP on
begin;
do $$begin if current_database()<>'fazenda_baseline_v3_qa' then raise exception 'Banco descartável obrigatório';end if;end $$;
set local search_path=public,extensions;
set local check_function_bodies=off;
create schema if not exists private;
CREATE TABLE public.analises_solo (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
piquete_id uuid NOT NULL,
laboratorio text NOT NULL,
amostra text NOT NULL,
coleta date,
entrada_lab date,
emissao date,
profundidade_inicio numeric NOT NULL,
profundidade_fim numeric NOT NULL,
cultura text NOT NULL,
resultados jsonb NOT NULL,
usuario_id uuid DEFAULT auth.uid() NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.animais (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
lote_id uuid,
identificacao text NOT NULL,
nome text,
sexo text,
categoria text,
raca text,
data_nascimento date,
data_entrada date,
peso_entrada numeric(10,2),
valor_compra numeric(12,2),
status text DEFAULT 'ativo'::text NOT NULL,
mae_id uuid,
pai_id uuid,
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
sistema text DEFAULT 'corte'::text NOT NULL,
situacao_leite text,
origem text,
foto_url text,
peso_atual numeric,
data_ultimo_parto date,
proxima_previsao_parto date,
bezerro_id uuid,
prenhe boolean DEFAULT false NOT NULL,
data_cobertura date,
touro_semen text,
observacoes_reproducao text,
situacao_cria text,
data_desmame date,
data_prevista_desmame date,
data_ultima_pesagem date,
pai_touro text);

CREATE TABLE public.aplicacoes_adubacao (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
piquete_id uuid NOT NULL,
data_aplicacao date NOT NULL,
produto text NOT NULL,
metodo text NOT NULL,
area_ha numeric(12,3) NOT NULL,
dose numeric(12,3) NOT NULL,
unidade text NOT NULL,
densidade numeric(8,4),
n_pct numeric(6,3),
p_pct numeric(6,3),
k_pct numeric(6,3),
custo_estimado numeric(14,2),
transacao_id uuid,
valor_atribuido numeric(14,2),
observacoes text,
usuario_id uuid DEFAULT auth.uid() NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.auditoria_financeira (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
transacao_id uuid NOT NULL,
usuario_id uuid,
operacao text NOT NULL,
ocorrido_em timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
anterior jsonb,
posterior jsonb);

CREATE TABLE public.centros_custo (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
nome text NOT NULL,
descricao text,
ativo boolean DEFAULT true NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.colheitas_silagem (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
safra_id uuid NOT NULL,
data_colheita date NOT NULL,
quantidade_kg numeric(14,3) NOT NULL,
ms_pct numeric(6,3),
perdas_previstas_pct numeric(6,3),
silo text NOT NULL,
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.configuracoes_alertas (fazenda_id uuid NOT NULL,
dias_sem_pesagem integer DEFAULT 30 NOT NULL,
antecedencia_vacina integer DEFAULT 14 NOT NULL,
antecedencia_parto integer DEFAULT 21 NOT NULL,
idade_desmame integer DEFAULT 90 NOT NULL,
estoque_minimo_padrao numeric DEFAULT 0 NOT NULL,
dias_estoque integer DEFAULT 7 NOT NULL,
queda_producao_pct numeric DEFAULT 20 NOT NULL,
aumento_despesa_pct numeric DEFAULT 30 NOT NULL,
gmd_minimo numeric DEFAULT 0.5 NOT NULL,
atualizado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.consumos_suplementacao (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
plano_id uuid NOT NULL,
lote_id uuid NOT NULL,
estoque_id uuid NOT NULL,
data_consumo date NOT NULL,
quantidade_kg numeric(14,3) NOT NULL,
cabecas integer NOT NULL,
custo_kg numeric(14,6),
custo_total numeric(16,2),
movimentacao_id uuid NOT NULL,
observacoes text,
usuario_id uuid DEFAULT auth.uid() NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
destino_custo_venda text DEFAULT 'revisar'::text NOT NULL);

CREATE TABLE public.crias_parto_leite (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
parto_id uuid NOT NULL,
cria_id uuid,
identificacao text,
nome text,
sexo text,
peso_nascer numeric,
situacao_ao_nascer text NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.custos_silagem (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
safra_id uuid NOT NULL,
transacao_id uuid NOT NULL,
valor_atribuido numeric(14,2) NOT NULL,
etapa text NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.documentos (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
transacao_id uuid,
animal_id uuid,
lote_id uuid,
tipo text,
nome_arquivo text,
caminho_storage text NOT NULL,
mime_type text,
origem text DEFAULT 'upload'::text,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.estoque (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
nome text NOT NULL,
categoria text,
unidade text DEFAULT 'kg'::text NOT NULL,
quantidade_atual numeric(14,3) DEFAULT 0 NOT NULL,
estoque_minimo numeric(14,3) DEFAULT 0,
custo_medio numeric(14,4) DEFAULT 0,
consumo_medio_dia numeric(14,3) DEFAULT 0,
ativo boolean DEFAULT true NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.fazenda_membros (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
usuario_id uuid NOT NULL,
funcao text DEFAULT 'funcionario'::text NOT NULL,
ativo boolean DEFAULT true NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.fazendas (id uuid DEFAULT gen_random_uuid() NOT NULL,
nome text NOT NULL,
cidade text,
estado text,
moeda text DEFAULT 'BRL'::text NOT NULL,
proprietario_id uuid DEFAULT auth.uid() NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
atualizado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.fechamentos_recria (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
saida_id uuid NOT NULL,
versao integer NOT NULL,
animal_id uuid NOT NULL,
lote_id uuid,
identificacao text NOT NULL,
data_entrada date,
data_saida date NOT NULL,
peso_entrada numeric,
peso_final numeric,
aquisicao numeric(14,2) NOT NULL,
receita numeric(14,2) NOT NULL,
despesas_saida numeric(14,2) NOT NULL,
suplemento numeric(14,2) NOT NULL,
silagem numeric(14,2) NOT NULL,
sanidade numeric(14,2) NOT NULL,
mao_obra numeric(14,2) NOT NULL,
demais_diretos numeric(14,2) NOT NULL,
compartilhados numeric(14,2) NOT NULL,
justificativa text NOT NULL,
usuario_id uuid NOT NULL,
criado_em timestamp with time zone DEFAULT clock_timestamp() NOT NULL);

CREATE TABLE public.funcionarios (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
nome text NOT NULL,
funcao text NOT NULL,
vinculo text NOT NULL,
inicio date NOT NULL,
ativo boolean DEFAULT true NOT NULL,
centro_custo_id uuid,
remuneracao_mensal numeric(14,2) DEFAULT 0 NOT NULL,
encargos_estimados numeric(14,2) DEFAULT 0 NOT NULL,
beneficios_estimados numeric(14,2) DEFAULT 0 NOT NULL,
provisoes_estimadas numeric(14,2) DEFAULT 0 NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.historico_lotes_animais (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
animal_id uuid NOT NULL,
lote_anterior uuid,
lote_novo uuid,
status_anterior text,
status_novo text,
registrado_em timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
origem text NOT NULL);

CREATE TABLE public.lotes (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
centro_custo_id uuid,
nome text NOT NULL,
categoria text,
raca text,
finalidade text,
data_entrada date,
quantidade_inicial integer,
peso_medio_entrada numeric(10,2),
peso_meta numeric(10,2),
observacoes text,
ativo boolean DEFAULT true NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
sistema text DEFAULT 'corte'::text NOT NULL);

CREATE TABLE public.manejos (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
animal_id uuid,
lote_id uuid,
tipo text NOT NULL,
produto text,
dose text,
data_manejo date DEFAULT CURRENT_DATE NOT NULL,
proxima_data date,
custo numeric(12,2) DEFAULT 0,
responsavel text,
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
dose_unidade text,
via_aplicacao text,
lote_produto text,
motivo text,
frequencia text,
duracao_dias integer,
data_fim date,
carencia_dias integer,
data_fim_carencia date);

CREATE TABLE public.movimentacoes_estoque (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
estoque_id uuid NOT NULL,
lote_id uuid,
tipo text NOT NULL,
quantidade numeric(14,3) NOT NULL,
valor_total numeric(14,2),
data_movimentacao date DEFAULT CURRENT_DATE NOT NULL,
motivo text,
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
transacao_id uuid);

CREATE TABLE public.movimentos_silagem (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
silo_id uuid NOT NULL,
tipo text NOT NULL,
colheita_id uuid,
lote_id uuid,
data_movimento date NOT NULL,
quantidade_kg numeric(14,3) NOT NULL,
observacoes text,
usuario_id uuid DEFAULT auth.uid() NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
destino_custo_venda text DEFAULT 'revisar'::text NOT NULL);

CREATE TABLE public.ocupacoes_piquetes (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
piquete_id uuid NOT NULL,
lote_id uuid NOT NULL,
entrada date NOT NULL,
saida date,
cabecas integer NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.partos_leite (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
mae_id uuid NOT NULL,
data_parto date NOT NULL,
tipo_parto text,
quantidade_crias integer NOT NULL,
data_cobertura date,
touro_semen text,
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.pesagens (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
animal_id uuid,
lote_id uuid,
data_pesagem date DEFAULT CURRENT_DATE NOT NULL,
peso_kg numeric(10,2) NOT NULL,
quantidade_animais integer,
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
responsavel text);

CREATE TABLE public.piquetes (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
nome text NOT NULL,
area_ha numeric(12,3) NOT NULL,
forrageira text NOT NULL,
descanso_meta_dias integer DEFAULT 24 NOT NULL,
ocupacao_meta_dias integer DEFAULT 2 NOT NULL,
ativo boolean DEFAULT true NOT NULL,
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.planos_adubacao (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
piquete_id uuid NOT NULL,
produto text NOT NULL,
area_ha numeric(12,3) NOT NULL,
dose_kg_ha numeric(12,3) NOT NULL,
preco_kg numeric(12,4) NOT NULL,
primeira_pct numeric(5,2) NOT NULL,
primeira_data date NOT NULL,
segunda_data date NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
usuario_id uuid DEFAULT auth.uid() NOT NULL);

CREATE TABLE public.planos_suplementacao (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
lote_id uuid NOT NULL,
suplemento_id uuid NOT NULL,
inicio date NOT NULL,
dias integer NOT NULL,
cabecas integer NOT NULL,
peso_referencia numeric(10,3),
gmd_hipotetico numeric(8,4),
produto_snapshot jsonb NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.producao_leite (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
animal_id uuid,
data_producao date DEFAULT CURRENT_DATE NOT NULL,
turno text,
litros numeric(10,2) NOT NULL,
preco_litro numeric(10,2),
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.registros_ia (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
tipo_entrada text,
texto_original text,
resultado jsonb,
confirmado boolean DEFAULT false NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
usuario_id uuid,
estado text DEFAULT 'pendente'::text NOT NULL,
operacao_id uuid,
finalizado_em timestamp with time zone);

CREATE TABLE public.revisoes_destino_alimentacao (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
consumo_id uuid,
movimento_id uuid,
versao integer NOT NULL,
versao_anterior integer NOT NULL,
destino_anterior text NOT NULL,
destino_novo text NOT NULL,
justificativa text NOT NULL,
usuario_id uuid NOT NULL,
criado_em timestamp with time zone DEFAULT clock_timestamp() NOT NULL);

CREATE TABLE public.safras_silagem (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
piquete_id uuid NOT NULL,
nome text NOT NULL,
cultura text NOT NULL,
cultivar text,
area_ha numeric(12,3) NOT NULL,
data_plantio date NOT NULL,
produtividade_prevista numeric(12,3),
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.saidas_corte (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
animal_id uuid NOT NULL,
lote_id uuid,
data_saida date NOT NULL,
tipo text NOT NULL,
peso_final numeric,
rendimento_carcaca numeric,
valor_venda numeric DEFAULT 0 NOT NULL,
frete numeric DEFAULT 0 NOT NULL,
outras_despesas numeric DEFAULT 0 NOT NULL,
comprador_destino text,
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.silagem_cabecas_dia (fazenda_id uuid NOT NULL,
lote_id uuid NOT NULL,
data_trato date NOT NULL,
cabecas integer NOT NULL,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.silos (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
nome text NOT NULL,
tipo text NOT NULL,
comprimento_m numeric(10,3),
largura_media_m numeric(10,3),
altura_media_m numeric(10,3),
volume_m3 numeric(12,3),
densidade_kg_m3 numeric(10,3),
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.suplementos (id uuid NOT NULL,
fazenda_id uuid NOT NULL,
nome text NOT NULL,
marca text,
estrategia text NOT NULL,
tipo_suplemento text DEFAULT 'outro'::text NOT NULL,
estacao text NOT NULL,
unidade_dose text NOT NULL,
dose numeric(12,6) NOT NULL,
peso_saco numeric(12,3) NOT NULL,
preco_saco numeric(14,2),
ms_pct numeric(6,3),
pb_ms_pct numeric(6,3),
estoque_id uuid,
ativo boolean DEFAULT true NOT NULL,
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.transacoes (id uuid DEFAULT gen_random_uuid() NOT NULL,
fazenda_id uuid NOT NULL,
centro_custo_id uuid,
lote_id uuid,
animal_id uuid,
tipo text NOT NULL,
categoria text NOT NULL,
descricao text NOT NULL,
valor numeric(14,2) NOT NULL,
data_competencia date DEFAULT CURRENT_DATE NOT NULL,
data_vencimento date,
data_pagamento date,
status text DEFAULT 'pago'::text NOT NULL,
forma_pagamento text,
fornecedor_cliente text,
origem text DEFAULT 'manual'::text NOT NULL,
observacoes text,
criado_em timestamp with time zone DEFAULT now() NOT NULL,
funcionario_id uuid,
folha_competencia date,
folha_tipo text,
aquisicao_animal boolean DEFAULT false NOT NULL,
nota_identidade text,
destino_custo_venda text DEFAULT 'revisar'::text NOT NULL);
CREATE OR REPLACE FUNCTION private.auditar_lote_animal()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if tg_op='INSERT' then
 insert into public.historico_lotes_animais(fazenda_id,animal_id,lote_novo,status_novo,origem) values(new.fazenda_id,new.id,new.lote_id,new.status,'alteracao');
 elsif tg_op='DELETE' then
 insert into public.historico_lotes_animais(fazenda_id,animal_id,lote_anterior,status_anterior,origem) values(old.fazenda_id,old.id,old.lote_id,old.status,'alteracao');
 elsif new.fazenda_id is distinct from old.fazenda_id then
 raise exception 'Transferência de propriedade do animal não permitida';
 elsif new.lote_id is distinct from old.lote_id or new.status is distinct from old.status then
 insert into public.historico_lotes_animais(fazenda_id,animal_id,lote_anterior,lote_novo,status_anterior,status_novo,origem) values(new.fazenda_id,new.id,old.lote_id,new.lote_id,old.status,new.status,'alteracao');
 end if;
 return null;
end $function$
;

CREATE OR REPLACE FUNCTION private.auditar_transacao()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare fid uuid; tid uuid; before_row jsonb; after_row jsonb;
begin
 if tg_op='UPDATE' and to_jsonb(old)=to_jsonb(new) then return new; end if;
 if tg_op<>'INSERT' then before_row:=to_jsonb(old); end if;
 if tg_op<>'DELETE' then after_row:=to_jsonb(new); fid:=new.fazenda_id; tid:=new.id; else fid:=old.fazenda_id; tid:=old.id; end if;
 insert into public.auditoria_financeira(fazenda_id,transacao_id,usuario_id,operacao,anterior,posterior)
 values(fid,tid,auth.uid(),tg_op,before_row,after_row);
 if tg_op='DELETE' then return old; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.criar_rascunho_ia(p_fazenda uuid, p_tipo text, p_texto text, p_resultado jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;
begin
 if auth.uid() is null or not private.usuario_pode_editar_fazenda(p_fazenda) then raise exception 'Acesso negado'; end if;
 if p_tipo not in ('texto','voz') or length(p_texto) not between 1 and 1500 or jsonb_typeof(p_resultado) <> 'object' then raise exception 'Rascunho inválido'; end if;
 insert into public.registros_ia(fazenda_id,usuario_id,tipo_entrada,texto_original,resultado)
 values(p_fazenda,auth.uid(),p_tipo,p_texto,p_resultado) returning id into v_id;
 return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION private.finalizar_registro_ia(p_id uuid, p_acao text, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.registros_ia%rowtype; v_operacao uuid; v_tipo text; v_animal uuid; v_lote uuid; v_item uuid; v_centro uuid; v_valor numeric; v_quantidade numeric; v_data date; v_estoque numeric; v_destino text; v_compra uuid; v_item_nome text; v_custo_anterior numeric;
begin
 select * into r from public.registros_ia where id=p_id for update;
 if r.id is null or r.usuario_id is distinct from auth.uid() or not private.usuario_pode_editar_fazenda(r.fazenda_id) then raise exception 'Rascunho não encontrado'; end if;
 if r.estado <> 'pendente' or r.criado_em < now()-interval '24 hours' then raise exception 'Rascunho expirado ou já finalizado'; end if;
 if p_acao='cancelar' then
  update public.registros_ia set estado='cancelado',finalizado_em=now() where id=r.id;
  return null;
 end if;
 if p_acao <> 'confirmar' or jsonb_typeof(p_dados)<>'object' then raise exception 'Ação inválida'; end if;
 v_tipo=p_dados->>'tipo';
 v_destino=coalesce(p_dados->>'destino_custo_venda','revisar');
 if v_destino not in ('venda','outra_receita','investimento','fora_venda','revisar') then raise exception 'Destino inválido'; end if;
 if v_tipo not in ('despesa','conta_pagar','estoque_entrada') then v_destino='revisar'; end if;
 if v_tipo not in ('despesa','receita','conta_pagar','pesagem_animal','pesagem_lote','sanidade','leite_total','leite_vaca','estoque_entrada','estoque_saida','venda','abate','morte','parto','prenhez','observacao','mover_lote') then raise exception 'Tipo inválido'; end if;
 if nullif(p_dados->>'data','') is null then raise exception 'Data obrigatória'; end if;
 v_data=(p_dados->>'data')::date;
 if v_data > current_date + 30 or v_data < current_date - 3650 then raise exception 'Data fora do intervalo'; end if;
 v_valor=nullif(p_dados->>'valor','')::numeric;
 v_quantidade=nullif(p_dados->>'quantidade','')::numeric;
 if v_valor is not null and (v_valor<0 or v_valor>100000000) or v_quantidade is not null and (v_quantidade<=0 or v_quantidade>1000000) then raise exception 'Valor inválido'; end if;
 v_animal=nullif(p_dados->>'animal_id','')::uuid;
 v_lote=nullif(p_dados->>'lote_id','')::uuid;
 v_item=nullif(p_dados->>'estoque_id','')::uuid;
 if v_animal is not null and not exists(select 1 from public.animais where id=v_animal and fazenda_id=r.fazenda_id and status='ativo') then raise exception 'Animal indisponível'; end if;
 if v_lote is not null and not exists(select 1 from public.lotes where id=v_lote and fazenda_id=r.fazenda_id and sistema='corte' and ativo) then raise exception 'Lote indisponível'; end if;
 if v_item is not null and not exists(select 1 from public.estoque where id=v_item and fazenda_id=r.fazenda_id and ativo) then raise exception 'Item indisponível'; end if;
 if v_tipo in ('despesa','receita','conta_pagar') then
  if coalesce(v_valor,0)<=0 or length(trim(coalesce(p_dados->>'descricao','')))<2 then raise exception 'Valor e descrição obrigatórios'; end if;
  v_centro=nullif(p_dados->>'centro_id','')::uuid;
  if v_centro is not null and not exists(select 1 from public.centros_custo where id=v_centro and fazenda_id=r.fazenda_id and ativo) then raise exception 'Centro de custo inválido'; end if;
  if v_centro is null and nullif(p_dados->>'centro','') is not null then
   if length(p_dados->>'centro')>120 then raise exception 'Centro de custo longo demais'; end if;
   select id into v_centro from public.centros_custo where fazenda_id=r.fazenda_id and lower(nome)=lower(p_dados->>'centro') and ativo limit 1;
   if v_centro is null then insert into public.centros_custo(fazenda_id,nome) values(r.fazenda_id,p_dados->>'centro') returning id into v_centro; end if;
  end if;
  insert into public.transacoes(fazenda_id,tipo,valor,descricao,categoria,data_competencia,data_pagamento,status,fornecedor_cliente,centro_custo_id,lote_id,animal_id,origem,destino_custo_venda)
  values(r.fazenda_id,case when v_tipo='receita' then 'receita' else 'despesa' end,v_valor,left(p_dados->>'descricao',180),coalesce(nullif(p_dados->>'categoria',''),'Outros'),v_data,case when v_tipo='conta_pagar' then null else v_data end,case when v_tipo='conta_pagar' then 'pendente' else 'pago' end,nullif(p_dados->>'pessoa',''),v_centro,v_lote,v_animal,'ia',v_destino) returning id into v_operacao;
 elsif v_tipo in ('pesagem_animal','pesagem_lote') then
  if v_quantidade is null or v_tipo='pesagem_animal' and (v_animal is null or not exists(select 1 from public.animais where id=v_animal and sistema='corte')) or v_tipo='pesagem_lote' and v_lote is null then raise exception 'Peso e animal ou lote obrigatórios'; end if;
  insert into public.pesagens(fazenda_id,animal_id,lote_id,data_pesagem,peso_kg,observacoes,responsavel)
  values(r.fazenda_id,case when v_tipo='pesagem_animal' then v_animal else null end,case when v_tipo='pesagem_lote' then v_lote else (select lote_id from public.animais where id=v_animal) end,v_data,v_quantidade,nullif(p_dados->>'observacoes',''),nullif(p_dados->>'pessoa','')) returning id into v_operacao;
  if v_tipo='pesagem_animal' then update public.animais set peso_atual=v_quantidade,data_ultima_pesagem=v_data where id=v_animal and fazenda_id=r.fazenda_id and (data_ultima_pesagem is null or data_ultima_pesagem<=v_data) and not exists(select 1 from public.pesagens p where p.animal_id=v_animal and p.fazenda_id=r.fazenda_id and p.data_pesagem>v_data); end if;
 elsif v_tipo='sanidade' then
  if nullif(p_dados->>'produto','') is null then raise exception 'Produto obrigatório'; end if;
  if v_lote is null and v_animal is not null and exists(select 1 from public.animais where id=v_animal and fazenda_id=r.fazenda_id and sistema='leite' and categoria is distinct from 'Cria leiteira') then
   insert into public.manejos(fazenda_id,animal_id,tipo,produto,data_manejo,dose,dose_unidade,via_aplicacao,responsavel,observacoes)
   values(r.fazenda_id,v_animal,coalesce(nullif(p_dados->>'subtipo',''),'medicamento'),p_dados->>'produto',v_data,nullif(p_dados->>'dose',''),nullif(p_dados->>'unidade',''),nullif(p_dados->>'via',''),nullif(p_dados->>'pessoa',''),nullif(p_dados->>'observacoes','')) returning id into v_operacao;
  else
   if v_lote is null or (v_animal is not null and not exists(select 1 from public.animais where id=v_animal and lote_id=v_lote and sistema='corte')) then raise exception 'Lote e animais de corte obrigatórios'; end if;
  if not exists(select 1 from public.animais where lote_id=v_lote and fazenda_id=r.fazenda_id and status='ativo' and (v_animal is null or id=v_animal)) then raise exception 'Lote sem animais elegíveis'; end if;
  perform public.registrar_manejo_corte(v_lote,array(select id from public.animais where lote_id=v_lote and fazenda_id=r.fazenda_id and status='ativo' and (v_animal is null or id=v_animal)),jsonb_build_object('tipo',coalesce(nullif(p_dados->>'subtipo',''),'medicamento'),'produto',p_dados->>'produto','data_manejo',v_data::text,'dose',coalesce(p_dados->>'dose',''),'dose_unidade',coalesce(p_dados->>'unidade',''),'via_aplicacao',coalesce(p_dados->>'via',''),'responsavel',coalesce(p_dados->>'pessoa',''),'observacoes',coalesce(p_dados->>'observacoes','')));
  v_operacao=v_lote;
  end if;
 elsif v_tipo in ('leite_total','leite_vaca') then
  if v_quantidade is null or v_tipo='leite_vaca' and (v_animal is null or not exists(select 1 from public.animais where id=v_animal and sistema='leite' and categoria is distinct from 'Cria leiteira')) then raise exception 'Litros e vaca obrigatórios'; end if;
  insert into public.producao_leite(fazenda_id,animal_id,data_producao,litros,turno)
  values(r.fazenda_id,case when v_tipo='leite_vaca' then v_animal else null end,v_data,v_quantidade,case when p_dados->>'turno' in ('manha','tarde','noite') then p_dados->>'turno' else 'total_dia' end) returning id into v_operacao;
 elsif v_tipo in ('estoque_entrada','estoque_saida') then
  if v_quantidade is null then raise exception 'Quantidade obrigatória'; end if;
  if v_item is null and v_tipo='estoque_entrada' then
   if length(coalesce(p_dados->>'item','')) not between 2 and 120 or length(coalesce(p_dados->>'unidade','')) not between 1 and 30 then raise exception 'Nome e unidade obrigatórios para item novo'; end if;
   select id into v_item from public.estoque where fazenda_id=r.fazenda_id and lower(nome)=lower(p_dados->>'item') and ativo limit 1;
   if v_item is null then insert into public.estoque(fazenda_id,nome,categoria,unidade,quantidade_atual) values(r.fazenda_id,p_dados->>'item',coalesce(nullif(p_dados->>'categoria',''),'Outros'),p_dados->>'unidade',0) returning id into v_item; end if;
  end if;
  if v_item is null then raise exception 'Item de estoque obrigatório'; end if;
  select quantidade_atual,custo_medio,nome into v_estoque,v_custo_anterior,v_item_nome from public.estoque where id=v_item and fazenda_id=r.fazenda_id and ativo for update;
  if not found then raise exception 'Item de estoque indisponível'; end if;
  if v_tipo='estoque_saida' and v_estoque<v_quantidade then raise exception 'Estoque insuficiente'; end if;
  if round(v_quantidade,3)<>v_quantidade or (v_valor is not null and round(v_valor,2)<>v_valor) then raise exception 'Precisão de quantidade ou valor inválida'; end if;
  if v_tipo='estoque_entrada' and v_valor>0 then
   insert into public.transacoes(fazenda_id,tipo,categoria,descricao,valor,data_competencia,data_pagamento,status,origem,destino_custo_venda)
   values(r.fazenda_id,'despesa',coalesce(nullif(p_dados->>'categoria',''),'Estoque'),'Compra: '||left(v_item_nome,120),v_valor,v_data,v_data,'pago','ia',v_destino) returning id into v_compra;
  end if;
  insert into public.movimentacoes_estoque(fazenda_id,estoque_id,transacao_id,tipo,quantidade,valor_total,data_movimentacao,motivo)
  values(r.fazenda_id,v_item,v_compra,case when v_tipo='estoque_entrada' then 'entrada' else 'saida' end,v_quantidade,v_valor,v_data,nullif(p_dados->>'descricao','')) returning id into v_operacao;
  update public.estoque set quantidade_atual=v_estoque+case when v_tipo='estoque_entrada' then v_quantidade else -v_quantidade end,
  custo_medio=case when v_tipo='estoque_saida' then custo_medio when v_valor is null or (v_estoque>0 and coalesce(v_custo_anterior,0)<=0) then null else round((v_estoque*coalesce(v_custo_anterior,0)+v_valor)/(v_estoque+v_quantidade),4) end
  where id=v_item and fazenda_id=r.fazenda_id;
 elsif v_tipo in ('venda','abate','morte') then
  if v_animal is null or not exists(select 1 from public.animais where id=v_animal and sistema='corte') or v_tipo<>'morte' and coalesce(v_valor,0)<=0 then raise exception 'Animal e valor da saída obrigatórios'; end if;
  perform public.registrar_saida_corte(v_animal,jsonb_build_object('tipo',v_tipo,'data_saida',v_data::text,'valor_venda',coalesce(v_valor,0)::text,'peso_final',coalesce(p_dados->>'quantidade',''),'comprador_destino',coalesce(p_dados->>'pessoa',''),'observacoes',coalesce(p_dados->>'observacoes','')));
  select id into v_operacao from public.saidas_corte where animal_id=v_animal and fazenda_id=r.fazenda_id order by criado_em desc limit 1;
 elsif v_tipo='parto' then
  if v_animal is null or not exists(select 1 from public.animais where id=v_animal and sistema='leite' and categoria is distinct from 'Cria leiteira') or length(coalesce(p_dados->>'cria','')) not between 1 and 80 or p_dados->>'sexo' not in ('macho','femea') then raise exception 'Vaca, brinco e sexo da cria são obrigatórios'; end if;
  v_operacao=public.registrar_parto_leite(v_animal,v_data,null,true,nullif(p_dados->>'observacoes',''),jsonb_build_array(jsonb_build_object('identificacao',p_dados->>'cria','sexo',p_dados->>'sexo','situacao','viva')));
 elsif v_tipo='prenhez' then
  if v_animal is null or not exists(select 1 from public.animais where id=v_animal and sistema='leite' and categoria is distinct from 'Cria leiteira') then raise exception 'Vaca leiteira obrigatória'; end if;
  if nullif(p_dados->>'previsao','') is not null and (p_dados->>'previsao')::date<v_data then raise exception 'Previsão anterior à observação'; end if;
  update public.animais set prenhe=true,proxima_previsao_parto=coalesce(nullif(p_dados->>'previsao','')::date,proxima_previsao_parto),observacoes_reproducao=concat_ws(E'
',observacoes_reproducao,nullif(p_dados->>'observacoes','')) where id=v_animal and fazenda_id=r.fazenda_id;
  v_operacao=v_animal;
 elsif v_tipo='observacao' then
  if v_animal is null or length(coalesce(p_dados->>'descricao','')) not between 2 and 500 then raise exception 'Animal e observação obrigatórios'; end if;
  update public.animais set observacoes=concat_ws(E'
',observacoes,v_data::text||' · '||left(p_dados->>'descricao',500)) where id=v_animal and fazenda_id=r.fazenda_id;
  v_operacao=v_animal;
 elsif v_tipo='mover_lote' then
  if v_animal is null or v_lote is null or not exists(select 1 from public.animais where id=v_animal and sistema='corte') then raise exception 'Animal de corte e lote obrigatórios'; end if;
  update public.animais set lote_id=v_lote where id=v_animal and fazenda_id=r.fazenda_id;
  v_operacao=v_animal;
 else
  raise exception 'Operação não suportada';
 end if;
 update public.registros_ia set estado='confirmado',confirmado=true,resultado=p_dados,operacao_id=v_operacao,finalizado_em=now() where id=r.id;
 return v_operacao;
end $function$
;

CREATE OR REPLACE FUNCTION private.proteger_aquisicao_animal()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if old.aquisicao_animal then
  if tg_op='DELETE' then raise exception 'Aquisição vinculada: exclusão bloqueada'; end if;
  if new.valor is distinct from old.valor or new.animal_id is distinct from old.animal_id or new.fazenda_id is distinct from old.fazenda_id or new.aquisicao_animal is distinct from old.aquisicao_animal or new.data_competencia is distinct from old.data_competencia or new.tipo is distinct from old.tipo or new.status='cancelado' then raise exception 'Aquisição vinculada: dados de compra bloqueados'; end if;
 end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.proteger_cancelado()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if old.status='cancelado' then raise exception 'Lançamento cancelado: histórico protegido'; end if;
 if tg_op='DELETE' then return old; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.proteger_compra_recebida()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if exists(select 1 from public.movimentacoes_estoque m where m.transacao_id=old.id) and
 (new.valor is distinct from old.valor or new.tipo is distinct from old.tipo or new.status='cancelado' or new.fazenda_id is distinct from old.fazenda_id or new.origem is distinct from old.origem)
 then raise exception 'Compra já recebida no estoque: valor e natureza bloqueados'; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.proteger_custo_adubacao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare usado numeric;
begin
 select coalesce((select sum(valor_atribuido) from public.aplicacoes_adubacao where transacao_id=old.id),0)+coalesce((select sum(valor_atribuido) from public.custos_silagem where transacao_id=old.id),0) into usado;
 if usado>0 and (new.valor<usado or new.tipo is distinct from old.tipo or new.fazenda_id is distinct from old.fazenda_id or new.status='cancelado') then raise exception 'Despesa vinculada a adubação ou silagem'; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.proteger_movimento_suplemento()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if exists(select 1 from public.consumos_suplementacao c where c.movimentacao_id=old.id) then raise exception 'Movimento de suplementação protegido'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.proteger_valor_animal()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if (new.valor_compra is distinct from old.valor_compra or new.data_entrada is distinct from old.data_entrada) and exists(select 1 from public.transacoes where animal_id=old.id and fazenda_id=old.fazenda_id and aquisicao_animal) then raise exception 'Aquisição vinculada: valor e data de entrada bloqueados'; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.registrar_consumo_suplemento()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare p public.planos_suplementacao%rowtype; e public.estoque%rowtype;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() or not exists(select 1 from public.fazendas f where f.id=new.fazenda_id and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 select * into p from public.planos_suplementacao where id=new.plano_id and fazenda_id=new.fazenda_id;
 if not found or new.data_consumo<p.inicio or new.data_consumo>=p.inicio+p.dias or new.data_consumo>(now() at time zone 'America/Belem')::date then raise exception 'Data ou plano inválido'; end if;
 if nullif(p.produto_snapshot->>'estoque_id','') is null then raise exception 'Plano sem estoque vinculado'; end if;
 new.lote_id:=p.lote_id; new.estoque_id:=(p.produto_snapshot->>'estoque_id')::uuid;
 select * into e from public.estoque where id=new.estoque_id and fazenda_id=new.fazenda_id and ativo and lower(trim(unidade))='kg' for update;
 if not found or new.quantidade_kg is null or new.quantidade_kg<=0 or e.quantidade_atual<new.quantidade_kg then raise exception 'Estoque insuficiente ou indisponível'; end if;
 new.custo_kg:=e.custo_medio; new.custo_total:=round(new.quantidade_kg*new.custo_kg,2); new.movimentacao_id:=new.id;
 insert into public.movimentacoes_estoque(id,fazenda_id,estoque_id,lote_id,tipo,quantidade,valor_total,data_movimentacao,motivo,observacoes) values(new.id,new.fazenda_id,new.estoque_id,new.lote_id,'saida',new.quantidade_kg,new.custo_total,new.data_consumo,'Consumo de suplementação','Plano '||p.id::text);
 update public.estoque set quantidade_atual=quantidade_atual-new.quantidade_kg where id=e.id and fazenda_id=new.fazenda_id;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.snapshot_destino_alimentacao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
end $function$
;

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
end; $function$
;

CREATE OR REPLACE FUNCTION private.snapshot_suplementacao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s public.suplementos%rowtype;
begin
 if not exists(select 1 from public.lotes l where l.id=new.lote_id and l.fazenda_id=new.fazenda_id and l.ativo) then raise exception 'Lote inválido'; end if;
 select * into s from public.suplementos where id=new.suplemento_id and fazenda_id=new.fazenda_id and ativo;
 if not found then raise exception 'Suplemento indisponível'; end if;
 if s.unidade_dose='pct' and new.peso_referencia is null then raise exception 'Informe peso de referência'; end if;
 new.produto_snapshot:=jsonb_build_object('nome',s.nome,'marca',s.marca,'estrategia',s.estrategia,'tipo_suplemento',s.tipo_suplemento,'estacao',s.estacao,'unidade_dose',s.unidade_dose,'dose',s.dose,'peso_saco',s.peso_saco,'preco_saco',s.preco_saco,'ms_pct',s.ms_pct,'pb_ms_pct',s.pb_ms_pct,'estoque_id',s.estoque_id);
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.usuario_pode_editar_fazenda(p_fazenda uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
select auth.uid() is not null and (
 exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid())
 or exists(select 1 from public.fazenda_membros m where m.fazenda_id=p_fazenda and m.usuario_id=auth.uid() and m.ativo and m.funcao in ('proprietario','administrador','gerente','funcionario'))
);
$function$
;

CREATE OR REPLACE FUNCTION private.usuario_tem_acesso_fazenda(p_fazenda uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid())
 or exists(select 1 from public.fazenda_membros fm where fm.fazenda_id=p_fazenda and fm.usuario_id=auth.uid() and fm.ativo=true);
$function$
;

CREATE OR REPLACE FUNCTION private.validar_adubacao()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare a public.piquetes%rowtype; t public.transacoes%rowtype; usado numeric;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() then raise exception 'Usuário inválido'; end if;
 if new.data_aplicacao>(now() at time zone 'America/Belem')::date then raise exception 'Data futura'; end if;
 select * into a from public.piquetes where id=new.piquete_id and fazenda_id=new.fazenda_id and ativo;
 if not found or new.area_ha>a.area_ha then raise exception 'Área de aplicação inválida'; end if;
 if new.transacao_id is not null then
  select * into t from public.transacoes where id=new.transacao_id and fazenda_id=new.fazenda_id for update;
  if not found or t.tipo<>'despesa' or t.status not in ('pago','pendente') then raise exception 'Despesa indisponível'; end if;
  select coalesce((select sum(valor_atribuido) from public.aplicacoes_adubacao where transacao_id=t.id),0)+coalesce((select sum(valor_atribuido) from public.custos_silagem where transacao_id=t.id),0) into usado;
  if new.valor_atribuido is null or usado+new.valor_atribuido>t.valor then raise exception 'Valor superior ao saldo disponível da despesa'; end if;
 end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.validar_analise_solo()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare item jsonb; catalog constant jsonb := '{"ph_h2o":["pH"],"ph_cacl2":["pH"],"ph_smp":["pH"],"p_mehlich":["mg/dm³"],"p_resina":["mg/dm³"],"p_rem":["mg/dm³"],"k":["cmolc/dm³","mg/dm³"],"ca":["cmolc/dm³"],"mg":["cmolc/dm³"],"al":["cmolc/dm³"],"h_al":["cmolc/dm³"],"sb":["cmolc/dm³"],"ctc_t":["cmolc/dm³"],"ctc_T":["cmolc/dm³"],"v":["%"],"m":["%"],"sat_ca":["%"],"sat_mg":["%"],"sat_k":["%"],"sat_h":["%"],"s":["mg/dm³"],"zn":["mg/dm³"],"b":["mg/dm³"],"fe":["mg/dm³"],"cu":["mg/dm³"],"mn":["mg/dm³"],"mo":["%","g/kg","g/dm³"],"carbono":["g/kg","g/dm³","%"],"argila":["%"],"areia":["%"],"silte":["%"],"ad":["mm/cm"]}'::jsonb; seen text[] := array[]::text[]; k text; u text; st text; v numeric;
begin
 for item in select value from pg_catalog.jsonb_array_elements(new.resultados) loop
 if jsonb_typeof(item) is distinct from 'object' then raise exception 'Resultado inválido'; end if;
 k:=item->>'analyte'; u:=item->>'unit'; st:=item->>'status';
 if k is null or u is null or st is null or not (catalog ? k) or not ((catalog->k) ? u) or st not in ('measured','not_requested','unknown') or jsonb_typeof(item->'method') is distinct from 'string' or length(item->>'method')>150 then raise exception 'Analito, unidade ou método inválido'; end if;
 if (k||':'||u||':'||(item->>'method'))=any(seen) then raise exception 'Resultado duplicado'; end if;
 seen:=array_append(seen,k||':'||u||':'||(item->>'method'));
 if st='measured' then
 if jsonb_typeof(item->'value') is distinct from 'number' then raise exception 'Valor numérico obrigatório'; end if;
 v:=(item->>'value')::numeric;
 if v<0 or v>1000000000 or (u='%' and v>100) or (u='pH' and v>14) then raise exception 'Valor fora dos limites'; end if;
 elsif jsonb_typeof(item->'value') is distinct from 'null' then raise exception 'Resultado ausente deve ser nulo'; end if;
 end loop;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.validar_colheita_silagem()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.data_colheita>(now() at time zone 'America/Belem')::date or not exists(select 1 from public.safras_silagem s where s.id=new.safra_id and s.fazenda_id=new.fazenda_id and s.data_plantio<=new.data_colheita) then raise exception 'Safra ou data inválida'; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.validar_custo_silagem()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare t public.transacoes%rowtype; usado numeric;
begin
 if not exists(select 1 from public.safras_silagem s where s.id=new.safra_id and s.fazenda_id=new.fazenda_id) then raise exception 'Safra inválida'; end if;
 select * into t from public.transacoes where id=new.transacao_id and fazenda_id=new.fazenda_id for update;
 if not found or t.tipo<>'despesa' or t.status not in ('pago','pendente') or t.aquisicao_animal or t.origem='saida' then raise exception 'Despesa indisponível'; end if;
 select coalesce((select sum(valor_atribuido) from public.custos_silagem where transacao_id=t.id),0)+coalesce((select sum(valor_atribuido) from public.aplicacoes_adubacao where transacao_id=t.id),0) into usado;
 if usado+new.valor_atribuido>t.valor then raise exception 'Valor superior ao saldo disponível da despesa'; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.validar_movimento_silagem()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare saldo numeric; ultima date; colhida numeric; alocada numeric; dia_colheita date;
begin
 if auth.uid() is null or new.usuario_id<>auth.uid() or not exists(select 1 from public.fazendas f where f.id=new.fazenda_id and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível';end if;
 if new.data_movimento>(now() at time zone 'America/Belem')::date then raise exception 'Data futura';end if;
 if not exists(select 1 from public.silos s where s.id=new.silo_id and s.fazenda_id=new.fazenda_id) then raise exception 'Silo inválido';end if;
 -- Serialize all ledger writes for this silo, and allocations of the same harvest across silos.
 if new.colheita_id is not null then
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('colheita-silagem:'||new.colheita_id::text,0));
 select quantidade_kg,data_colheita into colhida,dia_colheita from public.colheitas_silagem where id=new.colheita_id and fazenda_id=new.fazenda_id;
 if not found or new.data_movimento<dia_colheita then raise exception 'Colheita ou data inválida';end if;
 select coalesce(sum(quantidade_kg),0) into alocada from public.movimentos_silagem where colheita_id=new.colheita_id;
 if alocada+new.quantidade_kg>colhida then raise exception 'Quantidade excede colheita disponível';end if;
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('silo:'||new.silo_id::text,0));
 select coalesce(sum(case when tipo in ('saldo_inicial','colheita') then quantidade_kg else -quantidade_kg end),0),max(data_movimento) into saldo,ultima from public.movimentos_silagem where silo_id=new.silo_id;
 if ultima is not null and new.data_movimento<ultima then raise exception 'Data anterior ao último movimento';end if;
 if new.tipo='saldo_inicial' and ultima is not null then raise exception 'Saldo inicial exige silo sem movimentos';end if;
 if new.tipo='fornecimento' and not exists(select 1 from public.lotes l where l.id=new.lote_id and l.fazenda_id=new.fazenda_id) then raise exception 'Lote inválido';end if;
 if new.tipo in ('fornecimento','perda') and new.quantidade_kg>saldo then raise exception 'Saldo insuficiente';end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.validar_safra_silagem()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.data_plantio>(now() at time zone 'America/Belem')::date or not exists(select 1 from public.piquetes p where p.id=new.piquete_id and p.fazenda_id=new.fazenda_id and p.ativo and p.area_ha>=new.area_ha) then raise exception 'Data ou área inválida'; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION private.validar_suplemento()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if tg_op='UPDATE' and (new.id is distinct from old.id or new.fazenda_id is distinct from old.fazenda_id) then raise exception 'Identidade imutável'; end if;
 if new.estoque_id is not null and not exists(select 1 from public.estoque e where e.id=new.estoque_id and e.fazenda_id=new.fazenda_id and lower(trim(e.unidade))='kg' and e.ativo) then raise exception 'Vínculo exige estoque ativo em kg da mesma fazenda'; end if;
 return new;
end; $function$
;

CREATE OR REPLACE FUNCTION public.cancelar_compromisso_gerencial(p_fazenda uuid, p_transacao uuid, p_motivo text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare t public.transacoes%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 if p_motivo is null or length(trim(p_motivo)) not between 5 and 300 then raise exception 'Informe o motivo do cancelamento'; end if;
 select * into t from public.transacoes where id=p_transacao and fazenda_id=p_fazenda for update;
 if not found or t.status<>'pendente' or t.origem<>'manual' or t.data_pagamento is not null or t.aquisicao_animal or t.funcionario_id is not null or t.animal_id is not null or exists(select 1 from public.movimentacoes_estoque m where m.transacao_id=t.id) then raise exception 'Lançamento não elegível para cancelamento simples'; end if;
 update public.transacoes set status='cancelado',observacoes=concat_ws(E'\n',nullif(observacoes,''),'Cancelamento: '||trim(p_motivo)) where id=t.id and fazenda_id=p_fazenda;
 return t.id;
end; $function$
;

CREATE OR REPLACE FUNCTION public.criar_rascunho_ia(p_fazenda uuid, p_tipo text, p_texto text, p_resultado jsonb)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select private.criar_rascunho_ia(p_fazenda,p_tipo,p_texto,p_resultado);
$function$
;

CREATE OR REPLACE FUNCTION public.excluir_animal_confirmado(p_animal_id uuid, p_registros_esperados integer, p_confirmar_relacionados boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_fazenda uuid; v_registros integer;
begin
  select a.fazenda_id into v_fazenda from public.animais a
  join public.fazendas f on f.id=a.fazenda_id
  where a.id=p_animal_id and f.proprietario_id=(select auth.uid())
  for update of a;
  if v_fazenda is null then raise exception 'Animal não encontrado ou sem permissão'; end if;
  select
    (select count(*) from public.pesagens where animal_id=p_animal_id) +
    (select count(*) from public.manejos where animal_id=p_animal_id) +
    (select count(*) from public.transacoes where animal_id=p_animal_id) +
    (select count(*) from public.producao_leite where animal_id=p_animal_id) +
    (select count(*) from public.saidas_corte where animal_id=p_animal_id) +
    (select count(*) from public.documentos where animal_id=p_animal_id) +
    (select count(*) from public.animais where mae_id=p_animal_id or pai_id=p_animal_id or bezerro_id=p_animal_id)
  into v_registros;
  if p_registros_esperados is distinct from v_registros
     or (v_registros>0 and p_confirmar_relacionados is not true) then
    raise exception 'Registros vinculados mudaram; revise a confirmação';
  end if;
  delete from public.documentos where animal_id=p_animal_id and fazenda_id=v_fazenda;
  delete from public.transacoes where animal_id=p_animal_id and fazenda_id=v_fazenda;
  delete from public.producao_leite where animal_id=p_animal_id and fazenda_id=v_fazenda;
  delete from public.animais where id=p_animal_id and fazenda_id=v_fazenda;
  if not found then raise exception 'Não foi possível excluir o animal'; end if;
end $function$
;

CREATE OR REPLACE FUNCTION public.excluir_lote_confirmado(p_lote_id uuid, p_registros_esperados integer, p_confirmar_relacionados boolean)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_fazenda uuid; v_registros integer;
begin
  select l.fazenda_id into v_fazenda from public.lotes l
  join public.fazendas f on f.id=l.fazenda_id
  where l.id=p_lote_id and f.proprietario_id=(select auth.uid())
  for update of l;
  if v_fazenda is null then raise exception 'Lote não encontrado ou sem permissão'; end if;
  if exists(select 1 from public.animais where lote_id=p_lote_id) then
    raise exception 'Remova ou mova os animais vinculados antes de excluir o lote';
  end if;
  select
    (select count(*) from public.pesagens where lote_id=p_lote_id) +
    (select count(*) from public.manejos where lote_id=p_lote_id) +
    (select count(*) from public.transacoes where lote_id=p_lote_id) +
    (select count(*) from public.documentos where lote_id=p_lote_id) +
    (select count(*) from public.saidas_corte where lote_id=p_lote_id) +
    (select count(*) from public.movimentacoes_estoque where lote_id=p_lote_id)
  into v_registros;
  if p_registros_esperados is distinct from v_registros
     or (v_registros>0 and p_confirmar_relacionados is not true) then
    raise exception 'Registros vinculados mudaram; revise a confirmação';
  end if;
  delete from public.documentos where lote_id=p_lote_id and fazenda_id=v_fazenda;
  delete from public.transacoes where lote_id=p_lote_id and fazenda_id=v_fazenda;
  update public.movimentacoes_estoque set lote_id=null where lote_id=p_lote_id and fazenda_id=v_fazenda;
  delete from public.lotes where id=p_lote_id and fazenda_id=v_fazenda;
  if not found then raise exception 'Não foi possível excluir o lote'; end if;
end $function$
;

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
end; $function$
;

CREATE OR REPLACE FUNCTION public.finalizar_registro_ia(p_id uuid, p_acao text, p_dados jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 select private.finalizar_registro_ia(p_id,p_acao,p_dados);
$function$
;

CREATE OR REPLACE FUNCTION public.gerar_compromisso_funcionario(p_fazenda uuid, p_funcionario uuid, p_competencia date, p_tipo text, p_valor numeric, p_vencimento date)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare e public.funcionarios%rowtype; tx uuid; cat text;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 if p_competencia is null or extract(day from p_competencia)<>1 or p_tipo is null or p_tipo not in ('remuneracao','encargos','beneficios') or p_valor is null or p_valor<=0 or p_valor>10000000 or round(p_valor,2)<>p_valor or p_vencimento is null or p_vencimento<p_competencia then raise exception 'Dados inválidos'; end if;
 select * into e from public.funcionarios where id=p_funcionario and fazenda_id=p_fazenda and ativo for update;
 if not found or p_competencia+interval '1 month'<=e.inicio then raise exception 'Funcionário indisponível para o período'; end if;
 if exists(select 1 from public.transacoes where fazenda_id=p_fazenda and funcionario_id=e.id and folha_competencia=p_competencia and folha_tipo=p_tipo) then raise exception 'Compromisso já registrado nesta competência'; end if;
 if e.centro_custo_id is not null and not exists(select 1 from public.centros_custo c where c.id=e.centro_custo_id and c.fazenda_id=p_fazenda and c.ativo) then raise exception 'Centro de custo indisponível'; end if;
 cat:=case p_tipo when 'remuneracao' then 'Mão de obra' when 'encargos' then 'Encargos trabalhistas' else 'Benefícios' end;
 insert into public.transacoes(fazenda_id,funcionario_id,folha_competencia,folha_tipo,centro_custo_id,tipo,categoria,descricao,valor,data_competencia,data_vencimento,status,origem,fornecedor_cliente,observacoes)
 values(p_fazenda,e.id,p_competencia,p_tipo,e.centro_custo_id,'despesa',cat,left(cat||' · '||e.nome,180),p_valor,p_competencia,p_vencimento,'pendente','manual',e.nome,'Compromisso gerencial confirmado; não substitui folha oficial.')
 returning id into tx;
 return tx;
end; $function$
;

CREATE OR REPLACE FUNCTION public.quitar_nota_gerencial(p_fazenda uuid, p_nota text, p_centavos bigint, p_data date)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare ids uuid[]; total bigint; n integer;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 if p_nota is null or p_nota !~ '^[a-f0-9]{16}$' or p_centavos is null or p_centavos<=0 or p_data is null or p_data>(now() at time zone 'America/Belem')::date then raise exception 'Dados de quitação inválidos'; end if;
 select array_agg(t.id),sum(round(t.valor*100)::bigint) into ids,total from
 (select id,valor from public.transacoes where fazenda_id=p_fazenda and tipo='despesa' and origem='foto' and status='pendente' and observacoes ~ ('^Nota '||p_nota||'( \||$)') order by id for update) t;
 if ids is null or total<>p_centavos then raise exception 'Nota alterada ou já quitada'; end if;
 update public.transacoes set status='pago',data_pagamento=p_data where fazenda_id=p_fazenda and id=any(ids) and status='pendente';
 get diagnostics n=row_count;
 if n<>cardinality(ids) then raise exception 'Quitação incompleta'; end if;
 return n;
end; $function$
;

CREATE OR REPLACE FUNCTION public.quitar_transacao_gerencial(p_fazenda uuid, p_transacao uuid, p_data date)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare t public.transacoes%rowtype;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 select * into t from public.transacoes where fazenda_id=p_fazenda and id=p_transacao for update;
 if not found or t.status<>'pendente' then raise exception 'Lançamento indisponível ou já quitado'; end if;
 if p_data is null or p_data>(now() at time zone 'America/Belem')::date then raise exception 'Data de quitação inválida'; end if;
 update public.transacoes set status='pago',data_pagamento=p_data where id=t.id and fazenda_id=p_fazenda;
 return t.id;
end; $function$
;

CREATE OR REPLACE FUNCTION public.receber_compra_estoque(p_fazenda uuid, p_transacao uuid, p_estoque uuid, p_quantidade numeric, p_data date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare t public.transacoes%rowtype; s public.estoque%rowtype; novo_custo numeric; novo_saldo numeric;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 if p_quantidade is null or p_quantidade<=0 or p_quantidade>100000000 or round(p_quantidade,3)<>p_quantidade or p_data is null or p_data>(now() at time zone 'America/Belem')::date then raise exception 'Quantidade ou data inválida'; end if;
 select * into t from public.transacoes where id=p_transacao and fazenda_id=p_fazenda for update;
 if not found or t.tipo<>'despesa' or t.origem<>'foto' or t.status not in ('pago','pendente') or t.valor<=0 or p_data<t.data_competencia then raise exception 'Compra indisponível ou data anterior à compra'; end if;
 if exists(select 1 from public.movimentacoes_estoque where transacao_id=p_transacao) then raise exception 'Compra já recebida no estoque'; end if;
 select * into s from public.estoque where id=p_estoque and fazenda_id=p_fazenda and ativo=true for update;
 if not found then raise exception 'Item indisponível'; end if;
 if s.quantidade_atual>0 and coalesce(s.custo_medio,0)<=0 then raise exception 'Informe o custo médio do saldo anterior antes de receber'; end if;
 novo_saldo:=s.quantidade_atual+p_quantidade;
 novo_custo:=round((s.quantidade_atual*coalesce(s.custo_medio,0)+t.valor)/novo_saldo,4);
 insert into public.movimentacoes_estoque(fazenda_id,estoque_id,transacao_id,tipo,quantidade,valor_total,data_movimentacao,motivo) values(p_fazenda,p_estoque,p_transacao,'entrada',p_quantidade,t.valor,p_data,'Compra recebida a partir do financeiro');
 update public.estoque set quantidade_atual=novo_saldo,custo_medio=novo_custo where id=p_estoque and fazenda_id=p_fazenda;
 return jsonb_build_object('saldo',novo_saldo,'custo_medio',novo_custo);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.registrar_compra_animal(p_fazenda uuid, p_animal uuid, p_status text, p_vencimento date, p_pagamento date, p_fornecedor text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare a public.animais%rowtype; centro uuid; tx uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 select * into a from public.animais where id=p_animal and fazenda_id=p_fazenda for update;
 if not found or a.valor_compra is null or a.valor_compra<=0 or a.data_entrada is null or a.data_entrada>(now() at time zone 'America/Belem')::date then raise exception 'Informe valor e data de aquisição na ficha'; end if;
 if p_status is null or p_status not in ('pago','pendente') or (p_status='pago' and (p_pagamento is null or p_pagamento>(now() at time zone 'America/Belem')::date)) or (p_status='pendente' and p_pagamento is not null) or length(coalesce(p_fornecedor,''))>180 then raise exception 'Dados de pagamento inválidos'; end if;
 if exists(select 1 from public.transacoes where fazenda_id=p_fazenda and animal_id=p_animal and (aquisicao_animal or (tipo='despesa' and categoria ilike '%compra%gado%'))) then raise exception 'Aquisição já registrada'; end if;
 select id into centro from public.centros_custo where fazenda_id=p_fazenda and ativo and lower(trim(nome))=any(case when a.sistema='leite' then array['leite','gado de leite','gado leiteiro'] else array['corte','gado de corte','gado branco'] end) order by id limit 1;
 if centro is null then
  insert into public.centros_custo(fazenda_id,nome) values(p_fazenda,case when a.sistema='leite' then 'Leite' else 'Corte' end) on conflict do nothing;
  select id into centro from public.centros_custo where fazenda_id=p_fazenda and ativo and lower(trim(nome))=case when a.sistema='leite' then 'leite' else 'corte' end order by id limit 1;
 end if;
 if centro is null then raise exception 'Centro de custo indisponível'; end if;
 insert into public.transacoes(fazenda_id,animal_id,lote_id,centro_custo_id,tipo,categoria,descricao,valor,data_competencia,data_vencimento,data_pagamento,status,origem,fornecedor_cliente,aquisicao_animal)
 values(p_fazenda,a.id,a.lote_id,centro,'despesa','Compra de gado','Aquisição: '||a.identificacao,a.valor_compra,a.data_entrada,p_vencimento,p_pagamento,p_status,'manual',nullif(trim(p_fornecedor),''),true) returning id into tx;
 return tx;
end; $function$
;

CREATE OR REPLACE FUNCTION public.registrar_manejo_corte(p_lote_id uuid, p_animais uuid[], p_dados jsonb)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_fazenda uuid; v_animal uuid; v_total integer:=0;
begin
  select l.fazenda_id into v_fazenda from public.lotes l join public.fazendas f on f.id=l.fazenda_id
   where l.id=p_lote_id and l.sistema='corte' and f.proprietario_id=(select auth.uid());
  if v_fazenda is null or coalesce(array_length(p_animais,1),0)=0 or p_dados->>'produto' is null or p_dados->>'data_manejo' is null then raise exception 'Manejo inválido'; end if;
  if p_dados->>'tipo' not in ('vacina','medicamento','vermifugo','antiparasitario','vitamina','exame','diagnostico','procedimento','outro') then raise exception 'Tipo inválido'; end if;
  for v_animal in select distinct unnest(p_animais) loop
    if not exists(select 1 from public.animais a where a.id=v_animal and a.fazenda_id=v_fazenda and a.lote_id=p_lote_id and a.sistema='corte' and a.status='ativo') then raise exception 'Animal não pertence ao lote ou está inativo'; end if;
    insert into public.manejos(fazenda_id,lote_id,animal_id,tipo,produto,dose,data_manejo,proxima_data,responsavel,observacoes,dose_unidade,via_aplicacao,lote_produto,motivo,frequencia,duracao_dias,data_fim,carencia_dias,data_fim_carencia)
    values(v_fazenda,p_lote_id,v_animal,p_dados->>'tipo',p_dados->>'produto',nullif(p_dados->>'dose',''),(p_dados->>'data_manejo')::date,nullif(p_dados->>'proxima_data','')::date,nullif(p_dados->>'responsavel',''),nullif(p_dados->>'observacoes',''),nullif(p_dados->>'dose_unidade',''),nullif(p_dados->>'via_aplicacao',''),nullif(p_dados->>'lote_produto',''),nullif(p_dados->>'motivo',''),nullif(p_dados->>'frequencia',''),nullif(p_dados->>'duracao_dias','')::integer,nullif(p_dados->>'data_fim','')::date,nullif(p_dados->>'carencia_dias','')::integer,nullif(p_dados->>'data_fim_carencia','')::date);
    v_total:=v_total+1;
  end loop;
  return v_total;
end $function$
;

CREATE OR REPLACE FUNCTION public.registrar_parto_leite(p_mae_id uuid, p_data date, p_tipo text, p_lactacao boolean, p_observacoes text, p_crias jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_mae public.animais%rowtype; v_parto uuid; v_cria jsonb; v_cria_id uuid; v_ident text; v_situacao text; v_sexo text; v_peso numeric; v_primeira uuid;
begin
 select * into v_mae from public.animais where id=p_mae_id and sistema='leite' and categoria is distinct from 'Cria leiteira' and status='ativo' for update;
 if not found or not private.usuario_tem_acesso_fazenda(v_mae.fazenda_id) then raise exception 'Vaca não encontrada'; end if;
 if p_data is null or p_data>current_date or p_data<coalesce(v_mae.data_nascimento,'1900-01-01'::date)
    then raise exception 'Data do parto inválida'; end if;
 if p_tipo is not null and p_tipo not in ('normal','assistido','cesarea') then raise exception 'Tipo de parto inválido'; end if;
 if jsonb_typeof(p_crias) is distinct from 'array' or jsonb_array_length(p_crias) not between 1 and 8 then raise exception 'Informe de 1 a 8 crias'; end if;
 insert into public.partos_leite(fazenda_id,mae_id,data_parto,tipo_parto,quantidade_crias,data_cobertura,touro_semen,observacoes)
 values(v_mae.fazenda_id,p_mae_id,p_data,p_tipo,jsonb_array_length(p_crias),v_mae.data_cobertura,v_mae.touro_semen,nullif(trim(p_observacoes),'')) returning id into v_parto;
 for v_cria in select value from jsonb_array_elements(p_crias) loop
   v_ident=nullif(trim(v_cria->>'identificacao'),''); v_situacao=v_cria->>'situacao'; v_sexo=nullif(v_cria->>'sexo','');
   if v_situacao not in ('viva','natimorta','morreu_depois') or v_sexo is not null and v_sexo not in ('macho','femea')
     or length(coalesce(v_ident,''))>80 or length(coalesce(v_cria->>'nome',''))>120 then raise exception 'Dados da cria inválidos'; end if;
   if nullif(v_cria->>'peso_nascer','') is not null then
     v_peso=(v_cria->>'peso_nascer')::numeric;
     if v_peso<=0 then raise exception 'Peso ao nascer inválido'; end if;
   else v_peso=null; end if;
   v_cria_id=null;
   if v_situacao='viva' and v_ident is null then raise exception 'Informe o brinco da cria viva'; end if;
   if v_ident is not null then
     insert into public.animais(fazenda_id,identificacao,nome,sistema,categoria,sexo,raca,data_nascimento,data_entrada,peso_entrada,peso_atual,status,situacao_cria,mae_id,pai_touro,observacoes)
     values(v_mae.fazenda_id,v_ident,nullif(trim(v_cria->>'nome'),''),'leite','Cria leiteira',v_sexo,nullif(trim(v_cria->>'raca'),''),p_data,p_data,v_peso,v_peso,
       case when v_situacao='viva' then 'ativo' else 'morto' end,case when v_situacao='viva' then 'mamando' else case when v_situacao='natimorta' then 'natimorta' else 'morta' end end,p_mae_id,coalesce(nullif(trim(v_cria->>'pai_touro'),''),v_mae.touro_semen),nullif(trim(v_cria->>'observacoes'),'')) returning id into v_cria_id;
     if v_primeira is null and v_situacao='viva' then v_primeira=v_cria_id; end if;
   end if;
   insert into public.crias_parto_leite(fazenda_id,parto_id,cria_id,identificacao,nome,sexo,peso_nascer,situacao_ao_nascer)
   values(v_mae.fazenda_id,v_parto,v_cria_id,v_ident,nullif(trim(v_cria->>'nome'),''),v_sexo,v_peso,v_situacao);
 end loop;
 if p_data>=coalesce(v_mae.data_ultimo_parto,'1900-01-01'::date) then
   update public.animais set data_ultimo_parto=p_data,
     prenhe=case when v_mae.prenhe and (v_mae.data_cobertura is not null and p_data<v_mae.data_cobertura) then true else false end,
     proxima_previsao_parto=case when v_mae.prenhe and (v_mae.data_cobertura is not null and p_data<v_mae.data_cobertura) then v_mae.proxima_previsao_parto else null end,
     data_cobertura=case when v_mae.prenhe and (v_mae.data_cobertura is not null and p_data<v_mae.data_cobertura) then v_mae.data_cobertura else null end,
     touro_semen=case when v_mae.prenhe and (v_mae.data_cobertura is not null and p_data<v_mae.data_cobertura) then v_mae.touro_semen else null end,
     situacao_leite=case when v_mae.prenhe and (v_mae.data_cobertura is not null and p_data<v_mae.data_cobertura) then situacao_leite when p_lactacao then 'Em lactação' when situacao_leite='Prenhe' then 'Seca' else situacao_leite end,
     bezerro_id=coalesce(v_primeira,bezerro_id) where id=p_mae_id;
 end if;
 return v_parto;
end $function$
;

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
end $function$
;

CREATE OR REPLACE FUNCTION public.registrar_peso_cria_leite(p_cria_id uuid, p_data date, p_peso numeric)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_cria public.animais%rowtype;
begin
 select * into v_cria from public.animais where id=p_cria_id and sistema='leite' and categoria='Cria leiteira' and status='ativo' for update;
 if not found or not private.usuario_tem_acesso_fazenda(v_cria.fazenda_id) then raise exception 'Cria não encontrada'; end if;
 if p_data is null or p_data>current_date or p_data<coalesce(v_cria.data_nascimento,'1900-01-01'::date)
   or p_peso is null or p_peso<=0 then raise exception 'Pesagem inválida'; end if;
 if exists(select 1 from public.pesagens where animal_id=p_cria_id and data_pesagem>=p_data) then
   raise exception 'Registre apenas pesos posteriores à última pesagem'; end if;
 insert into public.pesagens(fazenda_id,animal_id,data_pesagem,peso_kg)
 values(v_cria.fazenda_id,p_cria_id,p_data,p_peso);
 update public.animais set peso_atual=p_peso,data_ultima_pesagem=p_data where id=p_cria_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.registrar_saida_corte(p_animal_id uuid, p_dados jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_animal public.animais%rowtype; v_id uuid; v_tipo text; v_data date; v_valor numeric; v_frete numeric; v_outras numeric; v_peso numeric; v_rendimento numeric; v_status text; v_pago date; v_vencimento date; v_centro uuid;
begin
  select a.* into v_animal from public.animais a join public.fazendas f on f.id=a.fazenda_id
   where a.id=p_animal_id and a.sistema='corte' and a.status='ativo' and f.proprietario_id=(select auth.uid()) for update of a;
  if not found then raise exception 'Animal não encontrado ou já encerrado'; end if;
  v_tipo:=p_dados->>'tipo';v_data:=(p_dados->>'data_saida')::date;
  v_valor:=coalesce(nullif(btrim(p_dados->>'valor_venda'),'')::numeric,0);v_frete:=coalesce(nullif(btrim(p_dados->>'frete'),'')::numeric,0);v_outras:=coalesce(nullif(btrim(p_dados->>'outras_despesas'),'')::numeric,0);
  v_peso:=nullif(p_dados->>'peso_final','')::numeric;
  v_rendimento:=nullif(p_dados->>'rendimento_carcaca','')::numeric;
  if v_tipo not in ('venda','abate','morte','transferencia','descarte') or v_data is null or v_valor<0 or v_frete<0 or v_outras<0 or (v_peso is not null and v_peso<=0) or (v_rendimento is not null and (v_rendimento<=0 or v_rendimento>100)) or (v_animal.data_entrada is not null and v_data<v_animal.data_entrada) then raise exception 'Dados de saída inválidos'; end if;
  v_status:=coalesce(nullif(p_dados->>'status_recebimento',''),'pendente');
  v_pago:=nullif(p_dados->>'data_recebimento','')::date;
  v_vencimento:=nullif(p_dados->>'vencimento_recebimento','')::date;
  if v_data>(now() at time zone 'America/Belem')::date or v_status not in ('pago','pendente') or (v_valor>0 and ((v_status='pago' and (v_pago is null or v_pago>(now() at time zone 'America/Belem')::date or v_pago<v_data)) or (v_status='pendente' and v_pago is not null) or (v_vencimento is not null and v_vencimento<v_data))) then raise exception 'Dados de recebimento inválidos'; end if;
  select id into v_centro from public.centros_custo where fazenda_id=v_animal.fazenda_id and ativo and lower(trim(nome)) in ('corte','gado de corte','gado branco') order by id limit 1;
  if v_centro is null then
   insert into public.centros_custo(fazenda_id,nome) values(v_animal.fazenda_id,'Corte') on conflict do nothing;
   select id into v_centro from public.centros_custo where fazenda_id=v_animal.fazenda_id and ativo and lower(trim(nome))='corte' order by id limit 1;
  end if;
  if v_tipo='venda' and v_valor<=0 then raise exception 'Informe o valor da venda'; end if;
  insert into public.saidas_corte(fazenda_id,animal_id,lote_id,tipo,data_saida,peso_final,rendimento_carcaca,valor_venda,frete,outras_despesas,comprador_destino,observacoes)
   values(v_animal.fazenda_id,v_animal.id,v_animal.lote_id,v_tipo,v_data,v_peso,v_rendimento,v_valor,v_frete,v_outras,nullif(p_dados->>'comprador_destino',''),nullif(p_dados->>'observacoes','')) returning id into v_id;
  update public.animais set status=case v_tipo when 'venda' then 'vendido' when 'abate' then 'abatido' when 'morte' then 'morto' when 'transferencia' then 'transferido' else 'descartado' end,
   peso_atual=coalesce(v_peso,peso_atual) where id=v_animal.id and fazenda_id=v_animal.fazenda_id;
  if v_valor>0 then insert into public.transacoes(fazenda_id,lote_id,animal_id,tipo,categoria,descricao,valor,data_competencia,status,origem,centro_custo_id,data_vencimento,data_pagamento)
   values(v_animal.fazenda_id,v_animal.lote_id,v_animal.id,'receita','Venda de gado','Saída: '||v_animal.identificacao,v_valor,v_data,v_status,'saida',v_centro,v_vencimento,v_pago); end if;
  if v_frete>0 then insert into public.transacoes(fazenda_id,lote_id,animal_id,tipo,categoria,descricao,valor,data_competencia,status,origem,centro_custo_id,data_vencimento,data_pagamento)
   values(v_animal.fazenda_id,v_animal.lote_id,v_animal.id,'despesa','Frete','Frete: '||v_animal.identificacao,v_frete,v_data,'pendente','saida',v_centro,null,null); end if;
  if v_outras>0 then insert into public.transacoes(fazenda_id,lote_id,animal_id,tipo,categoria,descricao,valor,data_competencia,status,origem,centro_custo_id,data_vencimento,data_pagamento)
   values(v_animal.fazenda_id,v_animal.lote_id,v_animal.id,'despesa','Outras despesas','Saída: '||v_animal.identificacao,v_outras,v_data,'pendente','saida',v_centro,null,null); end if;
  return v_id;
end $function$
;

CREATE OR REPLACE FUNCTION public.rotacionar_piquete(p_fazenda uuid, p_lote uuid, p_destino uuid, p_data date)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare atual public.ocupacoes_piquetes%rowtype; destino public.piquetes%rowtype; total integer; novo uuid; ultima date;
begin
 if auth.uid() is null or not exists(select 1 from public.fazendas f where f.id=p_fazenda and f.proprietario_id=auth.uid()) then raise exception 'Fazenda indisponível'; end if;
 if p_data is null or p_data>(now() at time zone 'America/Belem')::date then raise exception 'Data inválida'; end if;
 perform 1 from public.fazendas where id=p_fazenda for update;
 if not exists(select 1 from public.lotes l where l.id=p_lote and l.fazenda_id=p_fazenda and l.ativo) then raise exception 'Lote indisponível'; end if;
 select * into atual from public.ocupacoes_piquetes where fazenda_id=p_fazenda and lote_id=p_lote and saida is null for update;
 if atual.id is not null and p_data<atual.entrada then raise exception 'Data anterior à entrada'; end if;
 select max(coalesce(saida,entrada)) into ultima from public.ocupacoes_piquetes where fazenda_id=p_fazenda and lote_id=p_lote;
 if ultima is not null and p_data<ultima then raise exception 'Data anterior ao histórico do lote'; end if;
 if p_destino is not null then
  select * into destino from public.piquetes where id=p_destino and fazenda_id=p_fazenda and ativo for update;
  if not found then raise exception 'Piquete indisponível'; end if;
  if atual.piquete_id=p_destino or exists(select 1 from public.ocupacoes_piquetes where piquete_id=p_destino and saida is null) then raise exception 'Piquete ocupado'; end if;
  if exists(select 1 from public.ocupacoes_piquetes where piquete_id=p_destino and coalesce(saida,entrada)>p_data) then raise exception 'Data anterior ao histórico do piquete'; end if;
  select count(*) into total from public.animais where fazenda_id=p_fazenda and lote_id=p_lote and status='ativo';
  if total=0 then raise exception 'Lote sem animais ativos'; end if;
 elsif atual.id is null then raise exception 'Lote sem ocupação aberta';
 end if;
 if atual.id is not null then update public.ocupacoes_piquetes set saida=p_data where id=atual.id; end if;
 if p_destino is not null then insert into public.ocupacoes_piquetes(fazenda_id,piquete_id,lote_id,entrada,cabecas) values(p_fazenda,p_destino,p_lote,p_data,total) returning id into novo; end if;
 return novo;
end; $function$
;

CREATE OR REPLACE FUNCTION public.validar_cria_parto_leite()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.cria_id is not null and not exists(
   select 1 from public.animais a join public.partos_leite p on p.id=new.parto_id
   where a.id=new.cria_id and a.fazenda_id=new.fazenda_id and a.mae_id=p.mae_id
 ) then raise exception 'Cria de outra mãe ou fazenda'; end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.validar_parto_leite()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if not exists(select 1 from public.animais a where a.id=new.mae_id and a.fazenda_id=new.fazenda_id and a.sistema='leite' and a.categoria is distinct from 'Cria leiteira')
 then raise exception 'Vaca do parto inválida'; end if;
 return new;
end $function$
;

CREATE OR REPLACE FUNCTION public.validar_vinculos_leite()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if new.mae_id is not null and not exists(
   select 1 from public.animais m where m.id=new.mae_id and m.fazenda_id=new.fazenda_id and m.sistema='leite' and m.categoria is distinct from 'Cria leiteira'
 ) then raise exception 'Mãe inválida para esta fazenda'; end if;
 if new.situacao_cria is not null and (new.sistema<>'leite' or new.categoria is distinct from 'Cria leiteira')
   and new.situacao_cria<>'transferida' then raise exception 'Situação de cria incompatível'; end if;
 return new;
end $function$
;
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_pkey PRIMARY KEY (id);
ALTER TABLE public.animais ADD CONSTRAINT animais_pkey PRIMARY KEY (id);
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_pkey PRIMARY KEY (id);
ALTER TABLE public.auditoria_financeira ADD CONSTRAINT auditoria_financeira_pkey PRIMARY KEY (id);
ALTER TABLE public.centros_custo ADD CONSTRAINT centros_custo_pkey PRIMARY KEY (id);
ALTER TABLE public.colheitas_silagem ADD CONSTRAINT colheitas_silagem_pkey PRIMARY KEY (id);
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_pkey PRIMARY KEY (fazenda_id);
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_pkey PRIMARY KEY (id);
ALTER TABLE public.crias_parto_leite ADD CONSTRAINT crias_parto_leite_pkey PRIMARY KEY (id);
ALTER TABLE public.custos_silagem ADD CONSTRAINT custos_silagem_pkey PRIMARY KEY (id);
ALTER TABLE public.documentos ADD CONSTRAINT documentos_pkey PRIMARY KEY (id);
ALTER TABLE public.estoque ADD CONSTRAINT estoque_pkey PRIMARY KEY (id);
ALTER TABLE public.fazenda_membros ADD CONSTRAINT fazenda_membros_pkey PRIMARY KEY (id);
ALTER TABLE public.fazendas ADD CONSTRAINT fazendas_pkey PRIMARY KEY (id);
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_pkey PRIMARY KEY (id);
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_pkey PRIMARY KEY (id);
ALTER TABLE public.historico_lotes_animais ADD CONSTRAINT historico_lotes_animais_pkey PRIMARY KEY (id);
ALTER TABLE public.lotes ADD CONSTRAINT lotes_pkey PRIMARY KEY (id);
ALTER TABLE public.manejos ADD CONSTRAINT manejos_pkey PRIMARY KEY (id);
ALTER TABLE public.movimentacoes_estoque ADD CONSTRAINT movimentacoes_estoque_pkey PRIMARY KEY (id);
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_pkey PRIMARY KEY (id);
ALTER TABLE public.ocupacoes_piquetes ADD CONSTRAINT ocupacoes_piquetes_pkey PRIMARY KEY (id);
ALTER TABLE public.partos_leite ADD CONSTRAINT partos_leite_pkey PRIMARY KEY (id);
ALTER TABLE public.pesagens ADD CONSTRAINT pesagens_pkey PRIMARY KEY (id);
ALTER TABLE public.piquetes ADD CONSTRAINT piquetes_pkey PRIMARY KEY (id);
ALTER TABLE public.planos_adubacao ADD CONSTRAINT planos_adubacao_pkey PRIMARY KEY (id);
ALTER TABLE public.planos_suplementacao ADD CONSTRAINT planos_suplementacao_pkey PRIMARY KEY (id);
ALTER TABLE public.producao_leite ADD CONSTRAINT producao_leite_pkey PRIMARY KEY (id);
ALTER TABLE public.registros_ia ADD CONSTRAINT registros_ia_pkey PRIMARY KEY (id);
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_pkey PRIMARY KEY (id);
ALTER TABLE public.safras_silagem ADD CONSTRAINT safras_silagem_pkey PRIMARY KEY (id);
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_pkey PRIMARY KEY (id);
ALTER TABLE public.silagem_cabecas_dia ADD CONSTRAINT silagem_cabecas_dia_pkey PRIMARY KEY (fazenda_id, lote_id, data_trato);
ALTER TABLE public.silos ADD CONSTRAINT silos_pkey PRIMARY KEY (id);
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_pkey PRIMARY KEY (id);
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_pkey PRIMARY KEY (id);
ALTER TABLE public.animais ADD CONSTRAINT animais_fazenda_id_identificacao_key UNIQUE (fazenda_id, identificacao);
ALTER TABLE public.centros_custo ADD CONSTRAINT centros_custo_fazenda_id_nome_key UNIQUE (fazenda_id, nome);
ALTER TABLE public.colheitas_silagem ADD CONSTRAINT colheitas_silagem_safra_id_key UNIQUE (safra_id);
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_fazenda_id_lote_id_estoque_id_data_c_key UNIQUE (fazenda_id, lote_id, estoque_id, data_consumo);
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_movimentacao_id_key UNIQUE (movimentacao_id);
ALTER TABLE public.custos_silagem ADD CONSTRAINT custos_silagem_safra_id_transacao_id_key UNIQUE (safra_id, transacao_id);
ALTER TABLE public.estoque ADD CONSTRAINT estoque_fazenda_id_nome_key UNIQUE (fazenda_id, nome);
ALTER TABLE public.fazenda_membros ADD CONSTRAINT fazenda_membros_fazenda_id_usuario_id_key UNIQUE (fazenda_id, usuario_id);
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_fazenda_id_saida_id_versao_key UNIQUE (fazenda_id, saida_id, versao);
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_fazenda_id_id_key UNIQUE (fazenda_id, id);
ALTER TABLE public.partos_leite ADD CONSTRAINT partos_leite_id_fazenda_id_key UNIQUE (id, fazenda_id);
ALTER TABLE public.piquetes ADD CONSTRAINT piquetes_fazenda_id_id_key UNIQUE (fazenda_id, id);
ALTER TABLE public.piquetes ADD CONSTRAINT piquetes_fazenda_id_nome_key UNIQUE (fazenda_id, nome);
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_consumo_id_versao_key UNIQUE (consumo_id, versao);
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_movimento_id_versao_key UNIQUE (movimento_id, versao);
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_animal_id_key UNIQUE (animal_id);
ALTER TABLE public.silos ADD CONSTRAINT silos_fazenda_id_id_key UNIQUE (fazenda_id, id);
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_amostra_check CHECK (((length(TRIM(BOTH FROM amostra)) >= 1) AND (length(TRIM(BOTH FROM amostra)) <= 150)));
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_check CHECK (((profundidade_fim > profundidade_inicio) AND (profundidade_fim <= (300)::numeric)));
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_check1 CHECK (((coleta IS NOT NULL) OR (entrada_lab IS NOT NULL) OR (emissao IS NOT NULL)));
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_check2 CHECK (((coleta IS NULL) OR (entrada_lab IS NULL) OR (coleta <= entrada_lab)));
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_check3 CHECK (((entrada_lab IS NULL) OR (emissao IS NULL) OR (entrada_lab <= emissao)));
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_check4 CHECK (((coleta IS NULL) OR (emissao IS NULL) OR (coleta <= emissao)));
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_cultura_check CHECK (((length(TRIM(BOTH FROM cultura)) >= 1) AND (length(TRIM(BOTH FROM cultura)) <= 120)));
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_laboratorio_check CHECK (((length(TRIM(BOTH FROM laboratorio)) >= 1) AND (length(TRIM(BOTH FROM laboratorio)) <= 200)));
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_profundidade_inicio_check CHECK (((profundidade_inicio >= (0)::numeric) AND (profundidade_inicio <= (300)::numeric)));
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_resultados_check CHECK (((jsonb_typeof(resultados) = 'array'::text) AND ((jsonb_array_length(resultados) >= 1) AND (jsonb_array_length(resultados) <= 100))));
ALTER TABLE public.animais ADD CONSTRAINT animais_sexo_check CHECK ((sexo = ANY (ARRAY['macho'::text, 'femea'::text])));
ALTER TABLE public.animais ADD CONSTRAINT animais_situacao_cria_check CHECK (((situacao_cria IS NULL) OR (situacao_cria = ANY (ARRAY['mamando'::text, 'desmamada'::text, 'vendida'::text, 'transferida'::text, 'morta'::text, 'natimorta'::text]))));
ALTER TABLE public.animais ADD CONSTRAINT animais_status_check CHECK ((status = ANY (ARRAY['ativo'::text, 'inativo'::text, 'vendido'::text, 'abatido'::text, 'morto'::text, 'transferido'::text, 'descartado'::text])));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_area_ha_check CHECK ((area_ha > (0)::numeric));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_check CHECK ((((COALESCE(n_pct, (0)::numeric) + COALESCE(p_pct, (0)::numeric)) + COALESCE(k_pct, (0)::numeric)) <= (100)::numeric));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_check1 CHECK (((unidade = 'L'::text) OR (densidade IS NULL)));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_check2 CHECK ((((transacao_id IS NULL) AND (valor_atribuido IS NULL)) OR ((transacao_id IS NOT NULL) AND (valor_atribuido IS NOT NULL) AND (custo_estimado IS NULL))));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_custo_estimado_check CHECK ((custo_estimado >= (0)::numeric));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_densidade_check CHECK (((densidade > (0)::numeric) AND (densidade <= (10)::numeric)));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_dose_check CHECK ((dose > (0)::numeric));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_k_pct_check CHECK (((k_pct >= (0)::numeric) AND (k_pct <= (100)::numeric)));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_metodo_check CHECK ((metodo = ANY (ARRAY['granulado'::text, 'foliar'::text, 'outro'::text])));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_n_pct_check CHECK (((n_pct >= (0)::numeric) AND (n_pct <= (100)::numeric)));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_observacoes_check CHECK ((length(observacoes) <= 1000));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_p_pct_check CHECK (((p_pct >= (0)::numeric) AND (p_pct <= (100)::numeric)));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_produto_check CHECK (((length(TRIM(BOTH FROM produto)) >= 1) AND (length(TRIM(BOTH FROM produto)) <= 120)));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_unidade_check CHECK ((unidade = ANY (ARRAY['kg'::text, 'L'::text])));
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_valor_atribuido_check CHECK ((valor_atribuido > (0)::numeric));
ALTER TABLE public.auditoria_financeira ADD CONSTRAINT auditoria_financeira_operacao_check CHECK ((operacao = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text])));
ALTER TABLE public.colheitas_silagem ADD CONSTRAINT colheitas_silagem_ms_pct_check CHECK (((ms_pct > (0)::numeric) AND (ms_pct <= (100)::numeric)));
ALTER TABLE public.colheitas_silagem ADD CONSTRAINT colheitas_silagem_observacoes_check CHECK ((length(observacoes) <= 1000));
ALTER TABLE public.colheitas_silagem ADD CONSTRAINT colheitas_silagem_perdas_previstas_pct_check CHECK (((perdas_previstas_pct >= (0)::numeric) AND (perdas_previstas_pct < (100)::numeric)));
ALTER TABLE public.colheitas_silagem ADD CONSTRAINT colheitas_silagem_quantidade_kg_check CHECK ((quantidade_kg > (0)::numeric));
ALTER TABLE public.colheitas_silagem ADD CONSTRAINT colheitas_silagem_silo_check CHECK (((length(TRIM(BOTH FROM silo)) >= 1) AND (length(TRIM(BOTH FROM silo)) <= 120)));
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_antecedencia_parto_check CHECK (((antecedencia_parto >= 1) AND (antecedencia_parto <= 90)));
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_antecedencia_vacina_check CHECK (((antecedencia_vacina >= 1) AND (antecedencia_vacina <= 90)));
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_aumento_despesa_pct_check CHECK (((aumento_despesa_pct >= (1)::numeric) AND (aumento_despesa_pct <= (500)::numeric)));
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_dias_estoque_check CHECK (((dias_estoque >= 1) AND (dias_estoque <= 90)));
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_dias_sem_pesagem_check CHECK (((dias_sem_pesagem >= 1) AND (dias_sem_pesagem <= 365)));
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_estoque_minimo_padrao_check CHECK (((estoque_minimo_padrao >= (0)::numeric) AND (estoque_minimo_padrao <= (100000)::numeric)));
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_gmd_minimo_check CHECK (((gmd_minimo >= (0)::numeric) AND (gmd_minimo <= (5)::numeric)));
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_idade_desmame_check CHECK (((idade_desmame >= 15) AND (idade_desmame <= 365)));
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_queda_producao_pct_check CHECK (((queda_producao_pct >= (1)::numeric) AND (queda_producao_pct <= (90)::numeric)));
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_cabecas_check CHECK (((cabecas >= 1) AND (cabecas <= 100000)));
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_custo_kg_check CHECK ((custo_kg >= (0)::numeric));
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_custo_total_check CHECK ((custo_total >= (0)::numeric));
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_destino_custo_venda_check CHECK ((destino_custo_venda = ANY (ARRAY['venda'::text, 'fora_venda'::text, 'outra_receita'::text, 'revisar'::text])));
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_observacoes_check CHECK ((length(observacoes) <= 1000));
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_quantidade_kg_check CHECK ((quantidade_kg > (0)::numeric));
ALTER TABLE public.crias_parto_leite ADD CONSTRAINT crias_parto_leite_peso_nascer_check CHECK (((peso_nascer IS NULL) OR (peso_nascer > (0)::numeric)));
ALTER TABLE public.crias_parto_leite ADD CONSTRAINT crias_parto_leite_sexo_check CHECK (((sexo IS NULL) OR (sexo = ANY (ARRAY['macho'::text, 'femea'::text]))));
ALTER TABLE public.crias_parto_leite ADD CONSTRAINT crias_parto_leite_situacao_ao_nascer_check CHECK ((situacao_ao_nascer = ANY (ARRAY['viva'::text, 'natimorta'::text, 'morreu_depois'::text])));
ALTER TABLE public.custos_silagem ADD CONSTRAINT custos_silagem_etapa_check CHECK ((etapa = ANY (ARRAY['preparo'::text, 'sementes'::text, 'adubacao'::text, 'defensivos'::text, 'plantio'::text, 'colheita'::text, 'transporte'::text, 'ensilagem'::text, 'outro'::text])));
ALTER TABLE public.custos_silagem ADD CONSTRAINT custos_silagem_valor_atribuido_check CHECK ((valor_atribuido > (0)::numeric));
ALTER TABLE public.documentos ADD CONSTRAINT documentos_origem_check CHECK ((origem = ANY (ARRAY['upload'::text, 'camera'::text, 'ia'::text])));
ALTER TABLE public.estoque ADD CONSTRAINT estoque_consumo_medio_dia_check CHECK ((consumo_medio_dia >= (0)::numeric));
ALTER TABLE public.estoque ADD CONSTRAINT estoque_custo_medio_check CHECK ((custo_medio >= (0)::numeric));
ALTER TABLE public.estoque ADD CONSTRAINT estoque_estoque_minimo_check CHECK ((estoque_minimo >= (0)::numeric));
ALTER TABLE public.estoque ADD CONSTRAINT estoque_quantidade_atual_check CHECK ((quantidade_atual >= (0)::numeric));
ALTER TABLE public.fazenda_membros ADD CONSTRAINT fazenda_membros_funcao_check CHECK ((funcao = ANY (ARRAY['proprietario'::text, 'administrador'::text, 'gerente'::text, 'funcionario'::text, 'visualizador'::text])));
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_aquisicao_check CHECK ((aquisicao >= (0)::numeric));
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_compartilhados_check CHECK ((compartilhados >= (0)::numeric));
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_demais_diretos_check CHECK ((demais_diretos >= (0)::numeric));
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_despesas_saida_check CHECK ((despesas_saida >= (0)::numeric));
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_justificativa_check CHECK (((length(TRIM(BOTH FROM justificativa)) >= 10) AND (length(TRIM(BOTH FROM justificativa)) <= 2000)));
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_mao_obra_check CHECK ((mao_obra >= (0)::numeric));
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_receita_check CHECK ((receita >= (0)::numeric));
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_sanidade_check CHECK ((sanidade >= (0)::numeric));
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_silagem_check CHECK ((silagem >= (0)::numeric));
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_suplemento_check CHECK ((suplemento >= (0)::numeric));
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_beneficios_estimados_check CHECK ((beneficios_estimados >= (0)::numeric));
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_encargos_estimados_check CHECK ((encargos_estimados >= (0)::numeric));
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_funcao_check CHECK (((length(TRIM(BOTH FROM funcao)) >= 1) AND (length(TRIM(BOTH FROM funcao)) <= 100)));
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_nome_check CHECK (((length(TRIM(BOTH FROM nome)) >= 1) AND (length(TRIM(BOTH FROM nome)) <= 120)));
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_provisoes_estimadas_check CHECK ((provisoes_estimadas >= (0)::numeric));
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_remuneracao_mensal_check CHECK ((remuneracao_mensal >= (0)::numeric));
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_vinculo_check CHECK ((vinculo = ANY (ARRAY['clt'::text, 'prestador'::text, 'diarista'::text, 'outro'::text])));
ALTER TABLE public.historico_lotes_animais ADD CONSTRAINT historico_lotes_animais_origem_check CHECK ((origem = ANY (ARRAY['marco_inicial'::text, 'alteracao'::text])));
ALTER TABLE public.lotes ADD CONSTRAINT lotes_quantidade_inicial_check CHECK ((quantidade_inicial >= 0));
ALTER TABLE public.manejos ADD CONSTRAINT manejos_check CHECK (((animal_id IS NOT NULL) OR (lote_id IS NOT NULL)));
ALTER TABLE public.manejos ADD CONSTRAINT manejos_custo_check CHECK ((custo >= (0)::numeric));
ALTER TABLE public.movimentacoes_estoque ADD CONSTRAINT movimentacoes_estoque_quantidade_check CHECK ((quantidade > (0)::numeric));
ALTER TABLE public.movimentacoes_estoque ADD CONSTRAINT movimentacoes_estoque_tipo_check CHECK ((tipo = ANY (ARRAY['entrada'::text, 'saida'::text, 'ajuste'::text])));
ALTER TABLE public.movimentacoes_estoque ADD CONSTRAINT movimentacoes_estoque_valor_total_check CHECK (((valor_total IS NULL) OR (valor_total >= (0)::numeric)));
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_check CHECK (((tipo = 'colheita'::text) = (colheita_id IS NOT NULL)));
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_check1 CHECK (((tipo = 'fornecimento'::text) = (lote_id IS NOT NULL)));
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_check2 CHECK (((destino_custo_venda = ANY (ARRAY['venda'::text, 'fora_venda'::text, 'outra_receita'::text, 'revisar'::text])) AND ((tipo = 'fornecimento'::text) OR (destino_custo_venda = 'revisar'::text))));
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_observacoes_check CHECK ((length(observacoes) <= 1000));
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_quantidade_kg_check CHECK ((quantidade_kg > (0)::numeric));
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_tipo_check CHECK ((tipo = ANY (ARRAY['saldo_inicial'::text, 'colheita'::text, 'fornecimento'::text, 'perda'::text])));
ALTER TABLE public.ocupacoes_piquetes ADD CONSTRAINT ocupacoes_piquetes_cabecas_check CHECK ((cabecas > 0));
ALTER TABLE public.ocupacoes_piquetes ADD CONSTRAINT ocupacoes_piquetes_check CHECK (((saida IS NULL) OR (saida >= entrada)));
ALTER TABLE public.partos_leite ADD CONSTRAINT partos_leite_quantidade_crias_check CHECK (((quantidade_crias >= 1) AND (quantidade_crias <= 8)));
ALTER TABLE public.partos_leite ADD CONSTRAINT partos_leite_tipo_parto_check CHECK (((tipo_parto IS NULL) OR (tipo_parto = ANY (ARRAY['normal'::text, 'assistido'::text, 'cesarea'::text]))));
ALTER TABLE public.pesagens ADD CONSTRAINT pesagens_check CHECK (((animal_id IS NOT NULL) OR (lote_id IS NOT NULL)));
ALTER TABLE public.pesagens ADD CONSTRAINT pesagens_peso_kg_check CHECK ((peso_kg > (0)::numeric));
ALTER TABLE public.pesagens ADD CONSTRAINT pesagens_quantidade_animais_check CHECK ((quantidade_animais > 0));
ALTER TABLE public.piquetes ADD CONSTRAINT piquetes_area_ha_check CHECK ((area_ha > (0)::numeric));
ALTER TABLE public.piquetes ADD CONSTRAINT piquetes_descanso_meta_dias_check CHECK (((descanso_meta_dias >= 1) AND (descanso_meta_dias <= 365)));
ALTER TABLE public.piquetes ADD CONSTRAINT piquetes_forrageira_check CHECK (((length(TRIM(BOTH FROM forrageira)) >= 1) AND (length(TRIM(BOTH FROM forrageira)) <= 100)));
ALTER TABLE public.piquetes ADD CONSTRAINT piquetes_nome_check CHECK (((length(TRIM(BOTH FROM nome)) >= 1) AND (length(TRIM(BOTH FROM nome)) <= 100)));
ALTER TABLE public.piquetes ADD CONSTRAINT piquetes_ocupacao_meta_dias_check CHECK (((ocupacao_meta_dias >= 1) AND (ocupacao_meta_dias <= 365)));
ALTER TABLE public.planos_adubacao ADD CONSTRAINT planos_adubacao_area_ha_check CHECK (((area_ha > (0)::numeric) AND (area_ha < (1000000000)::numeric)));
ALTER TABLE public.planos_adubacao ADD CONSTRAINT planos_adubacao_check CHECK ((segunda_data >= primeira_data));
ALTER TABLE public.planos_adubacao ADD CONSTRAINT planos_adubacao_dose_kg_ha_check CHECK (((dose_kg_ha > (0)::numeric) AND (dose_kg_ha < (1000000000)::numeric)));
ALTER TABLE public.planos_adubacao ADD CONSTRAINT planos_adubacao_preco_kg_check CHECK (((preco_kg >= (0)::numeric) AND (preco_kg < (100000000)::numeric)));
ALTER TABLE public.planos_adubacao ADD CONSTRAINT planos_adubacao_primeira_pct_check CHECK (((primeira_pct >= (0)::numeric) AND (primeira_pct <= (100)::numeric)));
ALTER TABLE public.planos_adubacao ADD CONSTRAINT planos_adubacao_produto_check CHECK (((length(TRIM(BOTH FROM produto)) >= 1) AND (length(TRIM(BOTH FROM produto)) <= 120)));
ALTER TABLE public.planos_suplementacao ADD CONSTRAINT planos_suplementacao_cabecas_check CHECK (((cabecas >= 1) AND (cabecas <= 100000)));
ALTER TABLE public.planos_suplementacao ADD CONSTRAINT planos_suplementacao_dias_check CHECK (((dias >= 1) AND (dias <= 3650)));
ALTER TABLE public.planos_suplementacao ADD CONSTRAINT planos_suplementacao_gmd_hipotetico_check CHECK (((gmd_hipotetico > (0)::numeric) AND (gmd_hipotetico <= (10)::numeric)));
ALTER TABLE public.planos_suplementacao ADD CONSTRAINT planos_suplementacao_peso_referencia_check CHECK (((peso_referencia > (0)::numeric) AND (peso_referencia <= (2000)::numeric)));
ALTER TABLE public.producao_leite ADD CONSTRAINT producao_leite_litros_check CHECK ((litros >= (0)::numeric));
ALTER TABLE public.producao_leite ADD CONSTRAINT producao_leite_preco_litro_check CHECK (((preco_litro IS NULL) OR (preco_litro >= (0)::numeric)));
ALTER TABLE public.producao_leite ADD CONSTRAINT producao_leite_turno_check CHECK ((turno = ANY (ARRAY['manha'::text, 'tarde'::text, 'noite'::text, 'total_dia'::text])));
ALTER TABLE public.registros_ia ADD CONSTRAINT registros_ia_tipo_entrada_check CHECK ((tipo_entrada = ANY (ARRAY['texto'::text, 'audio'::text, 'foto'::text, 'voz'::text])));
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_check CHECK ((num_nonnulls(consumo_id, movimento_id) = 1));
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_check1 CHECK (((versao = (versao_anterior + 1)) AND (destino_anterior <> destino_novo)));
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_destino_anterior_check CHECK ((destino_anterior = ANY (ARRAY['venda'::text, 'fora_venda'::text, 'outra_receita'::text, 'revisar'::text])));
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_destino_novo_check CHECK ((destino_novo = ANY (ARRAY['venda'::text, 'fora_venda'::text, 'outra_receita'::text, 'revisar'::text])));
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_justificativa_check CHECK (((length(btrim(justificativa)) >= 10) AND (length(btrim(justificativa)) <= 1000)));
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_versao_anterior_check CHECK ((versao_anterior >= 0));
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_versao_check CHECK ((versao > 0));
ALTER TABLE public.safras_silagem ADD CONSTRAINT safras_silagem_area_ha_check CHECK ((area_ha > (0)::numeric));
ALTER TABLE public.safras_silagem ADD CONSTRAINT safras_silagem_cultivar_check CHECK ((length(cultivar) <= 120));
ALTER TABLE public.safras_silagem ADD CONSTRAINT safras_silagem_cultura_check CHECK ((cultura = ANY (ARRAY['milho'::text, 'sorgo'::text, 'mombaca'::text, 'capim'::text, 'milheto'::text, 'outro'::text])));
ALTER TABLE public.safras_silagem ADD CONSTRAINT safras_silagem_nome_check CHECK (((length(TRIM(BOTH FROM nome)) >= 1) AND (length(TRIM(BOTH FROM nome)) <= 120)));
ALTER TABLE public.safras_silagem ADD CONSTRAINT safras_silagem_observacoes_check CHECK ((length(observacoes) <= 1000));
ALTER TABLE public.safras_silagem ADD CONSTRAINT safras_silagem_produtividade_prevista_check CHECK ((produtividade_prevista > (0)::numeric));
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_frete_check CHECK ((frete >= (0)::numeric));
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_outras_despesas_check CHECK ((outras_despesas >= (0)::numeric));
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_peso_final_check CHECK ((peso_final > (0)::numeric));
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_rendimento_carcaca_check CHECK (((rendimento_carcaca > (0)::numeric) AND (rendimento_carcaca <= (100)::numeric)));
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_tipo_check CHECK ((tipo = ANY (ARRAY['venda'::text, 'abate'::text, 'morte'::text, 'transferencia'::text, 'descarte'::text])));
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_valor_venda_check CHECK ((valor_venda >= (0)::numeric));
ALTER TABLE public.silagem_cabecas_dia ADD CONSTRAINT silagem_cabecas_dia_cabecas_check CHECK ((cabecas > 0));
ALTER TABLE public.silos ADD CONSTRAINT silos_altura_media_m_check CHECK ((altura_media_m > (0)::numeric));
ALTER TABLE public.silos ADD CONSTRAINT silos_comprimento_m_check CHECK ((comprimento_m > (0)::numeric));
ALTER TABLE public.silos ADD CONSTRAINT silos_densidade_kg_m3_check CHECK (((densidade_kg_m3 > (0)::numeric) AND (densidade_kg_m3 <= (1500)::numeric)));
ALTER TABLE public.silos ADD CONSTRAINT silos_largura_media_m_check CHECK ((largura_media_m > (0)::numeric));
ALTER TABLE public.silos ADD CONSTRAINT silos_nome_check CHECK (((length(TRIM(BOTH FROM nome)) >= 1) AND (length(TRIM(BOTH FROM nome)) <= 120)));
ALTER TABLE public.silos ADD CONSTRAINT silos_observacoes_check CHECK ((length(observacoes) <= 1000));
ALTER TABLE public.silos ADD CONSTRAINT silos_tipo_check CHECK ((tipo = ANY (ARRAY['trincheira'::text, 'superficie'::text, 'bolsa'::text, 'outro'::text])));
ALTER TABLE public.silos ADD CONSTRAINT silos_volume_m3_check CHECK ((volume_m3 > (0)::numeric));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_check CHECK ((((unidade_dose = 'pct'::text) AND (dose <= (10)::numeric)) OR ((unidade_dose = 'g'::text) AND (dose <= (150000)::numeric)) OR ((unidade_dose = 'kg'::text) AND (dose <= (150)::numeric))));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_dose_check CHECK ((dose > (0)::numeric));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_estacao_check CHECK ((estacao = ANY (ARRAY['seca'::text, 'aguas'::text, 'transicao'::text, 'ambas'::text])));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_estrategia_check CHECK ((estrategia = ANY (ARRAY['concentrado'::text, 'mineral'::text, 'mineral_aditivado'::text, 'proteinado'::text, 'proteico_energetico'::text, 'tip'::text, 'seca'::text, 'aguas'::text, 'p03'::text, 'p05'::text, 'p10'::text, 'p15'::text, 'p20'::text, 'p30'::text, 'p50'::text, 'pe10'::text, 'pe20'::text, 'pe30'::text, 'pe40'::text, 'pe50'::text, 'pe60'::text, 'c01'::text, 'c02'::text, 'c30'::text, 'c05'::text, 'c80'::text, 'c10'::text, 'c150'::text, 'c200'::text, 'outro'::text])));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_marca_check CHECK ((length(marca) <= 120));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_ms_pct_check CHECK (((ms_pct > (0)::numeric) AND (ms_pct <= (100)::numeric)));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_nome_check CHECK (((length(TRIM(BOTH FROM nome)) >= 1) AND (length(TRIM(BOTH FROM nome)) <= 120)));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_observacoes_check CHECK ((length(observacoes) <= 1000));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_pb_ms_pct_check CHECK (((pb_ms_pct >= (0)::numeric) AND (pb_ms_pct <= (100)::numeric)));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_peso_saco_check CHECK ((peso_saco > (0)::numeric));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_preco_saco_check CHECK ((preco_saco >= (0)::numeric));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_tipo_suplemento_check CHECK ((tipo_suplemento = ANY (ARRAY['mineral'::text, 'mineral_aditivado'::text, 'proteinado'::text, 'proteico_energetico'::text, 'concentrado'::text, 'tip'::text, 'outro'::text])));
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_unidade_dose_check CHECK ((unidade_dose = ANY (ARRAY['pct'::text, 'g'::text, 'kg'::text])));
ALTER TABLE public.transacoes ADD CONSTRAINT aquisicao_animal_consistente CHECK (((NOT aquisicao_animal) OR ((animal_id IS NOT NULL) AND (tipo = 'despesa'::text) AND (valor > (0)::numeric))));
ALTER TABLE public.transacoes ADD CONSTRAINT destino_custo_venda_despesa CHECK (((destino_custo_venda = 'revisar'::text) OR ((tipo = 'despesa'::text) AND (NOT aquisicao_animal) AND (origem <> 'saida'::text))));
ALTER TABLE public.transacoes ADD CONSTRAINT nota_identidade_formato CHECK (((nota_identidade IS NULL) OR ((origem = 'foto'::text) AND (nota_identidade ~ '^[a-f0-9]{64}$'::text))));
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_destino_custo_venda_check CHECK ((destino_custo_venda = ANY (ARRAY['venda'::text, 'outra_receita'::text, 'investimento'::text, 'fora_venda'::text, 'revisar'::text])));
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_folha_consistente CHECK ((((funcionario_id IS NULL) AND (folha_competencia IS NULL) AND (folha_tipo IS NULL)) OR ((funcionario_id IS NOT NULL) AND (folha_competencia IS NOT NULL) AND (folha_tipo IS NOT NULL) AND (folha_tipo = ANY (ARRAY['remuneracao'::text, 'encargos'::text, 'beneficios'::text])) AND (EXTRACT(day FROM folha_competencia) = (1)::numeric) AND ((date_trunc('month'::text, (data_competencia)::timestamp without time zone))::date = folha_competencia) AND (tipo = 'despesa'::text))));
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_origem_check CHECK ((origem = ANY (ARRAY['manual'::text, 'foto'::text, 'audio'::text, 'ia'::text, 'importacao'::text, 'saida'::text])));
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_status_check CHECK ((status = ANY (ARRAY['pendente'::text, 'pago'::text, 'cancelado'::text])));
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_tipo_check CHECK ((tipo = ANY (ARRAY['receita'::text, 'despesa'::text])));
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_valor_check CHECK ((valor >= (0)::numeric));
CREATE INDEX adubacao_fazenda_data_idx ON public.aplicacoes_adubacao USING btree (fazenda_id, data_aplicacao DESC, id);

CREATE INDEX adubacao_transacao_idx ON public.aplicacoes_adubacao USING btree (transacao_id);

CREATE INDEX analises_solo_area_idx ON public.analises_solo USING btree (fazenda_id, piquete_id, coleta DESC);

CREATE UNIQUE INDEX analises_solo_identidade_idx ON public.analises_solo USING btree (fazenda_id, piquete_id, lower(TRIM(BOTH FROM laboratorio)), lower(TRIM(BOTH FROM amostra)), COALESCE(coleta, entrada_lab, emissao), profundidade_inicio, profundidade_fim);

CREATE UNIQUE INDEX animais_fazenda_id_uidx ON public.animais USING btree (fazenda_id, id);

CREATE INDEX animais_fazenda_sistema_idx ON public.animais USING btree (fazenda_id, sistema);

CREATE INDEX animais_leite_prenhe_idx ON public.animais USING btree (fazenda_id, proxima_previsao_parto) WHERE ((sistema = 'leite'::text) AND (prenhe = true));

CREATE INDEX auditoria_financeira_fazenda_data_idx ON public.auditoria_financeira USING btree (fazenda_id, ocorrido_em DESC, id);

CREATE UNIQUE INDEX centros_custo_fazenda_id_uidx ON public.centros_custo USING btree (fazenda_id, id);

CREATE UNIQUE INDEX colheitas_silagem_fazenda_id_uidx ON public.colheitas_silagem USING btree (fazenda_id, id);

CREATE INDEX consumos_plano_data_idx ON public.consumos_suplementacao USING btree (plano_id, data_consumo);

CREATE UNIQUE INDEX consumos_suplementacao_fazenda_id_uidx ON public.consumos_suplementacao USING btree (fazenda_id, id);

CREATE UNIQUE INDEX crias_parto_leite_cria_idx ON public.crias_parto_leite USING btree (cria_id) WHERE (cria_id IS NOT NULL);

CREATE INDEX crias_parto_leite_fazenda_idx ON public.crias_parto_leite USING btree (fazenda_id);

CREATE INDEX crias_parto_leite_parto_idx ON public.crias_parto_leite USING btree (parto_id);

CREATE INDEX custos_silagem_transacao_idx ON public.custos_silagem USING btree (transacao_id);

CREATE UNIQUE INDEX estoque_fazenda_id_uidx ON public.estoque USING btree (fazenda_id, id);

CREATE INDEX funcionarios_fazenda_idx ON public.funcionarios USING btree (fazenda_id);

CREATE INDEX historico_lotes_animal_idx ON public.historico_lotes_animais USING btree (fazenda_id, animal_id, registrado_em, id);

CREATE INDEX idx_animais_fazenda ON public.animais USING btree (fazenda_id);

CREATE INDEX idx_animais_lote ON public.animais USING btree (lote_id);

CREATE INDEX idx_animais_mae ON public.animais USING btree (mae_id);

CREATE INDEX idx_animais_pai ON public.animais USING btree (pai_id);

CREATE INDEX idx_documentos_animal ON public.documentos USING btree (animal_id);

CREATE INDEX idx_documentos_fazenda ON public.documentos USING btree (fazenda_id);

CREATE INDEX idx_documentos_lote ON public.documentos USING btree (lote_id);

CREATE INDEX idx_documentos_transacao ON public.documentos USING btree (transacao_id);

CREATE INDEX idx_fazenda_membros_usuario ON public.fazenda_membros USING btree (usuario_id);

CREATE INDEX idx_fazendas_proprietario ON public.fazendas USING btree (proprietario_id);

CREATE INDEX idx_leite_animal ON public.producao_leite USING btree (animal_id);

CREATE INDEX idx_leite_fazenda_data ON public.producao_leite USING btree (fazenda_id, data_producao DESC);

CREATE INDEX idx_lotes_centro_custo ON public.lotes USING btree (centro_custo_id);

CREATE INDEX idx_lotes_fazenda ON public.lotes USING btree (fazenda_id);

CREATE INDEX idx_manejos_animal ON public.manejos USING btree (animal_id);

CREATE INDEX idx_manejos_fazenda_data ON public.manejos USING btree (fazenda_id, data_manejo DESC);

CREATE INDEX idx_manejos_lote ON public.manejos USING btree (lote_id);

CREATE INDEX idx_mov_estoque_fazenda ON public.movimentacoes_estoque USING btree (fazenda_id);

CREATE INDEX idx_mov_estoque_item_data ON public.movimentacoes_estoque USING btree (estoque_id, data_movimentacao DESC);

CREATE INDEX idx_mov_estoque_lote ON public.movimentacoes_estoque USING btree (lote_id);

CREATE INDEX idx_pesagens_animal_data ON public.pesagens USING btree (animal_id, data_pesagem DESC);

CREATE INDEX idx_pesagens_fazenda ON public.pesagens USING btree (fazenda_id);

CREATE INDEX idx_pesagens_lote_data ON public.pesagens USING btree (lote_id, data_pesagem DESC);

CREATE INDEX idx_registros_ia_fazenda ON public.registros_ia USING btree (fazenda_id);

CREATE INDEX idx_transacoes_animal ON public.transacoes USING btree (animal_id);

CREATE INDEX idx_transacoes_centro_custo ON public.transacoes USING btree (centro_custo_id);

CREATE INDEX idx_transacoes_fazenda_data ON public.transacoes USING btree (fazenda_id, data_competencia DESC);

CREATE INDEX idx_transacoes_lote ON public.transacoes USING btree (lote_id);

CREATE UNIQUE INDEX lotes_fazenda_id_uidx ON public.lotes USING btree (fazenda_id, id);

CREATE INDEX lotes_fazenda_sistema_idx ON public.lotes USING btree (fazenda_id, sistema);

CREATE UNIQUE INDEX mov_estoque_compra_unica ON public.movimentacoes_estoque USING btree (transacao_id) WHERE (transacao_id IS NOT NULL);

CREATE UNIQUE INDEX movimentacoes_estoque_fazenda_id_uidx ON public.movimentacoes_estoque USING btree (fazenda_id, id);

CREATE UNIQUE INDEX movimentos_silagem_fazenda_id_uidx ON public.movimentos_silagem USING btree (fazenda_id, id);

CREATE UNIQUE INDEX ocupacao_lote_aberta ON public.ocupacoes_piquetes USING btree (lote_id) WHERE (saida IS NULL);

CREATE UNIQUE INDEX ocupacao_piquete_aberta ON public.ocupacoes_piquetes USING btree (piquete_id) WHERE (saida IS NULL);

CREATE INDEX ocupacoes_fazenda_idx ON public.ocupacoes_piquetes USING btree (fazenda_id, entrada DESC);

CREATE INDEX partos_leite_fazenda_idx ON public.partos_leite USING btree (fazenda_id, data_parto DESC);

CREATE INDEX partos_leite_mae_data_idx ON public.partos_leite USING btree (mae_id, data_parto DESC);

CREATE UNIQUE INDEX piquetes_fazenda_id_uidx ON public.piquetes USING btree (fazenda_id, id);

CREATE UNIQUE INDEX plano_adubacao_identidade ON public.planos_adubacao USING btree (fazenda_id, piquete_id, lower(TRIM(BOTH FROM produto)), primeira_data, segunda_data, area_ha, dose_kg_ha);

CREATE UNIQUE INDEX planos_suplementacao_fazenda_id_uidx ON public.planos_suplementacao USING btree (fazenda_id, id);

CREATE INDEX planos_suplementacao_fazenda_inicio_idx ON public.planos_suplementacao USING btree (fazenda_id, inicio DESC, id);

CREATE UNIQUE INDEX qa_animais_fazenda_id_uidx ON public.animais USING btree (fazenda_id, id);

CREATE UNIQUE INDEX qa_centros_fazenda_id_uidx ON public.centros_custo USING btree (fazenda_id, id);

CREATE UNIQUE INDEX qa_lotes_fazenda_id_uidx ON public.lotes USING btree (fazenda_id, id);

CREATE INDEX registros_ia_usuario_recent_idx ON public.registros_ia USING btree (usuario_id, criado_em DESC);

CREATE INDEX revisoes_destino_fazenda_idx ON public.revisoes_destino_alimentacao USING btree (fazenda_id, id);

CREATE UNIQUE INDEX safras_silagem_fazenda_id_uidx ON public.safras_silagem USING btree (fazenda_id, id);

CREATE INDEX safras_silagem_fazenda_idx ON public.safras_silagem USING btree (fazenda_id, data_plantio DESC);

CREATE UNIQUE INDEX saidas_corte_fazenda_id_uidx ON public.saidas_corte USING btree (fazenda_id, id);

CREATE INDEX saidas_corte_lote_idx ON public.saidas_corte USING btree (fazenda_id, lote_id, data_saida);

CREATE UNIQUE INDEX silagem_fornecimento_dia_idx ON public.movimentos_silagem USING btree (silo_id, lote_id, data_movimento) WHERE (tipo = 'fornecimento'::text);

CREATE INDEX silagem_mov_colheita_idx ON public.movimentos_silagem USING btree (colheita_id);

CREATE INDEX silagem_mov_silo_idx ON public.movimentos_silagem USING btree (silo_id, data_movimento);

CREATE UNIQUE INDEX silagem_saldo_inicial_idx ON public.movimentos_silagem USING btree (silo_id) WHERE (tipo = 'saldo_inicial'::text);

CREATE UNIQUE INDEX silos_nome_idx ON public.silos USING btree (fazenda_id, lower(TRIM(BOTH FROM nome)));

CREATE UNIQUE INDEX suplementos_fazenda_id_uidx ON public.suplementos USING btree (fazenda_id, id);

CREATE UNIQUE INDEX suplementos_nome_marca_idx ON public.suplementos USING btree (fazenda_id, lower(TRIM(BOTH FROM nome)), lower(TRIM(BOTH FROM COALESCE(marca, ''::text))));

CREATE UNIQUE INDEX transacao_aquisicao_unica ON public.transacoes USING btree (fazenda_id, animal_id) WHERE aquisicao_animal;

CREATE INDEX transacoes_destino_custo_idx ON public.transacoes USING btree (fazenda_id, data_competencia, destino_custo_venda) WHERE (tipo = 'despesa'::text);

CREATE UNIQUE INDEX transacoes_fazenda_id_uidx ON public.transacoes USING btree (fazenda_id, id);

CREATE UNIQUE INDEX transacoes_folha_unica ON public.transacoes USING btree (fazenda_id, funcionario_id, folha_competencia, folha_tipo) WHERE (funcionario_id IS NOT NULL);

CREATE UNIQUE INDEX transacoes_nota_identidade_unica ON public.transacoes USING btree (fazenda_id, nota_identidade) WHERE (nota_identidade IS NOT NULL);

CREATE INDEX transacoes_notas_data_idx ON public.transacoes USING btree (fazenda_id, data_competencia) WHERE (origem = 'foto'::text);
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.analises_solo ADD CONSTRAINT analises_solo_piquete_id_fkey FOREIGN KEY (fazenda_id, piquete_id) REFERENCES piquetes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.animais ADD CONSTRAINT animais_bezerro_id_fkey FOREIGN KEY (fazenda_id, bezerro_id) REFERENCES animais(fazenda_id, id) ON DELETE SET NULL (bezerro_id);
ALTER TABLE public.animais ADD CONSTRAINT animais_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.animais ADD CONSTRAINT animais_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE SET NULL (lote_id);
ALTER TABLE public.animais ADD CONSTRAINT animais_mae_id_fkey FOREIGN KEY (fazenda_id, mae_id) REFERENCES animais(fazenda_id, id) ON DELETE SET NULL (mae_id);
ALTER TABLE public.animais ADD CONSTRAINT animais_pai_id_fkey FOREIGN KEY (fazenda_id, pai_id) REFERENCES animais(fazenda_id, id) ON DELETE SET NULL (pai_id);
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_fazenda_id_piquete_id_fkey FOREIGN KEY (fazenda_id, piquete_id) REFERENCES piquetes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.aplicacoes_adubacao ADD CONSTRAINT aplicacoes_adubacao_transacao_id_fkey FOREIGN KEY (fazenda_id, transacao_id) REFERENCES transacoes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.centros_custo ADD CONSTRAINT centros_custo_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.colheitas_silagem ADD CONSTRAINT colheitas_silagem_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.colheitas_silagem ADD CONSTRAINT colheitas_silagem_safra_id_fkey FOREIGN KEY (fazenda_id, safra_id) REFERENCES safras_silagem(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.configuracoes_alertas ADD CONSTRAINT configuracoes_alertas_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_estoque_id_fkey FOREIGN KEY (fazenda_id, estoque_id) REFERENCES estoque(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_movimentacao_id_fkey FOREIGN KEY (fazenda_id, movimentacao_id) REFERENCES movimentacoes_estoque(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.consumos_suplementacao ADD CONSTRAINT consumos_suplementacao_plano_id_fkey FOREIGN KEY (fazenda_id, plano_id) REFERENCES planos_suplementacao(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.crias_parto_leite ADD CONSTRAINT crias_parto_leite_cria_id_fkey FOREIGN KEY (fazenda_id, cria_id) REFERENCES animais(fazenda_id, id) ON DELETE SET NULL (cria_id);
ALTER TABLE public.crias_parto_leite ADD CONSTRAINT crias_parto_leite_parto_id_fazenda_id_fkey FOREIGN KEY (parto_id, fazenda_id) REFERENCES partos_leite(id, fazenda_id) ON DELETE CASCADE;
ALTER TABLE public.custos_silagem ADD CONSTRAINT custos_silagem_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.custos_silagem ADD CONSTRAINT custos_silagem_safra_id_fkey FOREIGN KEY (fazenda_id, safra_id) REFERENCES safras_silagem(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.custos_silagem ADD CONSTRAINT custos_silagem_transacao_id_fkey FOREIGN KEY (fazenda_id, transacao_id) REFERENCES transacoes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.documentos ADD CONSTRAINT documentos_animal_id_fkey FOREIGN KEY (fazenda_id, animal_id) REFERENCES animais(fazenda_id, id) ON DELETE SET NULL (animal_id);
ALTER TABLE public.documentos ADD CONSTRAINT documentos_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.documentos ADD CONSTRAINT documentos_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE SET NULL (lote_id);
ALTER TABLE public.documentos ADD CONSTRAINT documentos_transacao_id_fkey FOREIGN KEY (fazenda_id, transacao_id) REFERENCES transacoes(fazenda_id, id) ON DELETE SET NULL (transacao_id);
ALTER TABLE public.estoque ADD CONSTRAINT estoque_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.fazenda_membros ADD CONSTRAINT fazenda_membros_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.fazenda_membros ADD CONSTRAINT fazenda_membros_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.fazendas ADD CONSTRAINT fazendas_proprietario_id_fkey FOREIGN KEY (proprietario_id) REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id);
ALTER TABLE public.fechamentos_recria ADD CONSTRAINT fechamentos_recria_fazenda_id_saida_id_fkey FOREIGN KEY (fazenda_id, saida_id) REFERENCES saidas_corte(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_centro_custo_id_fkey FOREIGN KEY (fazenda_id, centro_custo_id) REFERENCES centros_custo(fazenda_id, id) ON DELETE SET NULL (centro_custo_id);
ALTER TABLE public.funcionarios ADD CONSTRAINT funcionarios_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.historico_lotes_animais ADD CONSTRAINT historico_lotes_animais_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id);
ALTER TABLE public.lotes ADD CONSTRAINT lotes_centro_custo_id_fkey FOREIGN KEY (fazenda_id, centro_custo_id) REFERENCES centros_custo(fazenda_id, id) ON DELETE SET NULL (centro_custo_id);
ALTER TABLE public.lotes ADD CONSTRAINT lotes_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.manejos ADD CONSTRAINT manejos_animal_id_fkey FOREIGN KEY (fazenda_id, animal_id) REFERENCES animais(fazenda_id, id) ON DELETE CASCADE;
ALTER TABLE public.manejos ADD CONSTRAINT manejos_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.manejos ADD CONSTRAINT manejos_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE CASCADE;
ALTER TABLE public.movimentacoes_estoque ADD CONSTRAINT movimentacoes_estoque_estoque_id_fkey FOREIGN KEY (fazenda_id, estoque_id) REFERENCES estoque(fazenda_id, id) ON DELETE CASCADE;
ALTER TABLE public.movimentacoes_estoque ADD CONSTRAINT movimentacoes_estoque_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.movimentacoes_estoque ADD CONSTRAINT movimentacoes_estoque_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE SET NULL (lote_id);
ALTER TABLE public.movimentacoes_estoque ADD CONSTRAINT movimentacoes_estoque_transacao_id_fkey FOREIGN KEY (fazenda_id, transacao_id) REFERENCES transacoes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_colheita_id_fkey FOREIGN KEY (fazenda_id, colheita_id) REFERENCES colheitas_silagem(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_fazenda_id_silo_id_fkey FOREIGN KEY (fazenda_id, silo_id) REFERENCES silos(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.movimentos_silagem ADD CONSTRAINT movimentos_silagem_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.ocupacoes_piquetes ADD CONSTRAINT ocupacoes_piquetes_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.ocupacoes_piquetes ADD CONSTRAINT ocupacoes_piquetes_fazenda_id_piquete_id_fkey FOREIGN KEY (fazenda_id, piquete_id) REFERENCES piquetes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.ocupacoes_piquetes ADD CONSTRAINT ocupacoes_piquetes_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.partos_leite ADD CONSTRAINT partos_leite_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id);
ALTER TABLE public.partos_leite ADD CONSTRAINT partos_leite_mae_id_fkey FOREIGN KEY (fazenda_id, mae_id) REFERENCES animais(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.pesagens ADD CONSTRAINT pesagens_animal_id_fkey FOREIGN KEY (fazenda_id, animal_id) REFERENCES animais(fazenda_id, id) ON DELETE CASCADE;
ALTER TABLE public.pesagens ADD CONSTRAINT pesagens_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.pesagens ADD CONSTRAINT pesagens_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE CASCADE;
ALTER TABLE public.piquetes ADD CONSTRAINT piquetes_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.planos_adubacao ADD CONSTRAINT planos_adubacao_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id);
ALTER TABLE public.planos_adubacao ADD CONSTRAINT planos_adubacao_piquete_id_fkey FOREIGN KEY (fazenda_id, piquete_id) REFERENCES piquetes(fazenda_id, id);
ALTER TABLE public.planos_suplementacao ADD CONSTRAINT planos_suplementacao_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.planos_suplementacao ADD CONSTRAINT planos_suplementacao_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.planos_suplementacao ADD CONSTRAINT planos_suplementacao_suplemento_id_fkey FOREIGN KEY (fazenda_id, suplemento_id) REFERENCES suplementos(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.producao_leite ADD CONSTRAINT producao_leite_animal_id_fkey FOREIGN KEY (fazenda_id, animal_id) REFERENCES animais(fazenda_id, id) ON DELETE SET NULL (animal_id);
ALTER TABLE public.producao_leite ADD CONSTRAINT producao_leite_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.registros_ia ADD CONSTRAINT registros_ia_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.registros_ia ADD CONSTRAINT registros_ia_usuario_id_fkey FOREIGN KEY (usuario_id) REFERENCES auth.users(id);
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_fazenda_id_consumo_id_fkey FOREIGN KEY (fazenda_id, consumo_id) REFERENCES consumos_suplementacao(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.revisoes_destino_alimentacao ADD CONSTRAINT revisoes_destino_alimentacao_fazenda_id_movimento_id_fkey FOREIGN KEY (fazenda_id, movimento_id) REFERENCES movimentos_silagem(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.safras_silagem ADD CONSTRAINT safras_silagem_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.safras_silagem ADD CONSTRAINT safras_silagem_fazenda_id_piquete_id_fkey FOREIGN KEY (fazenda_id, piquete_id) REFERENCES piquetes(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_animal_id_fkey FOREIGN KEY (fazenda_id, animal_id) REFERENCES animais(fazenda_id, id) ON DELETE CASCADE;
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id);
ALTER TABLE public.saidas_corte ADD CONSTRAINT saidas_corte_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE SET NULL (lote_id);
ALTER TABLE public.silagem_cabecas_dia ADD CONSTRAINT silagem_cabecas_dia_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id);
ALTER TABLE public.silagem_cabecas_dia ADD CONSTRAINT silagem_cabecas_dia_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id);
ALTER TABLE public.silos ADD CONSTRAINT silos_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_estoque_id_fkey FOREIGN KEY (fazenda_id, estoque_id) REFERENCES estoque(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.suplementos ADD CONSTRAINT suplementos_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE RESTRICT;
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_animal_id_fkey FOREIGN KEY (fazenda_id, animal_id) REFERENCES animais(fazenda_id, id) ON DELETE SET NULL (animal_id);
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_centro_custo_id_fkey FOREIGN KEY (fazenda_id, centro_custo_id) REFERENCES centros_custo(fazenda_id, id) ON DELETE SET NULL (centro_custo_id);
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_fazenda_id_fkey FOREIGN KEY (fazenda_id) REFERENCES fazendas(id) ON DELETE CASCADE;
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_funcionario_fazenda_fk FOREIGN KEY (fazenda_id, funcionario_id) REFERENCES funcionarios(fazenda_id, id) ON DELETE RESTRICT;
ALTER TABLE public.transacoes ADD CONSTRAINT transacoes_lote_id_fkey FOREIGN KEY (fazenda_id, lote_id) REFERENCES lotes(fazenda_id, id) ON DELETE SET NULL (lote_id);
ALTER TABLE public.analises_solo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.animais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.aplicacoes_adubacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_financeira ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.centros_custo ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.colheitas_silagem ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.configuracoes_alertas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consumos_suplementacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crias_parto_leite ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custos_silagem ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documentos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fazenda_membros ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fazendas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fechamentos_recria ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.funcionarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.historico_lotes_animais ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.manejos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimentacoes_estoque ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.movimentos_silagem ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ocupacoes_piquetes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partos_leite ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pesagens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.piquetes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planos_adubacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.planos_suplementacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.producao_leite ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.registros_ia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.revisoes_destino_alimentacao ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.safras_silagem ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saidas_corte ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.silagem_cabecas_dia ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.silos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suplementos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transacoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY solo_insert ON public.analises_solo AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((usuario_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = analises_solo.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))) AND (EXISTS ( SELECT 1
   FROM piquetes p
  WHERE ((p.id = analises_solo.piquete_id) AND (p.fazenda_id = analises_solo.fazenda_id))))));

CREATE POLICY solo_select ON public.analises_solo AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = analises_solo.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY animais_acesso ON public.animais AS PERMISSIVE FOR ALL TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_delete ON public.animais AS RESTRICTIVE FOR DELETE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.animais AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.animais AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY adubacao_proprietario_insercao ON public.aplicacoes_adubacao AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((usuario_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = aplicacoes_adubacao.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY adubacao_proprietario_leitura ON public.aplicacoes_adubacao AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = aplicacoes_adubacao.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY auditoria_financeira_proprietario ON public.auditoria_financeira AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = auditoria_financeira.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY centros_custo_acesso ON public.centros_custo AS PERMISSIVE FOR ALL TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_delete ON public.centros_custo AS RESTRICTIVE FOR DELETE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.centros_custo AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.centros_custo AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY owner_insert ON public.colheitas_silagem AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = colheitas_silagem.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY owner_read ON public.colheitas_silagem AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = colheitas_silagem.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY configuracoes_alertas_alterar ON public.configuracoes_alertas AS PERMISSIVE FOR UPDATE TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY configuracoes_alertas_inserir ON public.configuracoes_alertas AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY configuracoes_alertas_ler ON public.configuracoes_alertas AS PERMISSIVE FOR SELECT TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.configuracoes_alertas AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.configuracoes_alertas AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY consumos_owner_insert ON public.consumos_suplementacao AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((usuario_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = consumos_suplementacao.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY consumos_owner_read ON public.consumos_suplementacao AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = consumos_suplementacao.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY crias_parto_leite_ler ON public.crias_parto_leite AS PERMISSIVE FOR SELECT TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY crias_parto_leite_registrar ON public.crias_parto_leite AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.crias_parto_leite AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY owner_insert ON public.custos_silagem AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = custos_silagem.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY owner_read ON public.custos_silagem AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = custos_silagem.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY documentos_acesso ON public.documentos AS PERMISSIVE FOR ALL TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_delete ON public.documentos AS RESTRICTIVE FOR DELETE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.documentos AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.documentos AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY estoque_acesso ON public.estoque AS PERMISSIVE FOR ALL TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_delete ON public.estoque AS RESTRICTIVE FOR DELETE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.estoque AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.estoque AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY membros_leitura ON public.fazenda_membros AS PERMISSIVE FOR SELECT TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY membros_proprietario_delete ON public.fazenda_membros AS PERMISSIVE FOR DELETE TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = fazenda_membros.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY membros_proprietario_insert ON public.fazenda_membros AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = fazenda_membros.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY membros_proprietario_update ON public.fazenda_membros AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = fazenda_membros.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = fazenda_membros.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY fazenda_delete ON public.fazendas AS PERMISSIVE FOR DELETE TO authenticated USING ((proprietario_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY fazenda_insert ON public.fazendas AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((proprietario_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY fazenda_select ON public.fazendas AS PERMISSIVE FOR SELECT TO authenticated USING (((proprietario_id = ( SELECT auth.uid() AS uid)) OR private.usuario_tem_acesso_fazenda(id)));

CREATE POLICY fazenda_update ON public.fazendas AS PERMISSIVE FOR UPDATE TO authenticated USING ((proprietario_id = ( SELECT auth.uid() AS uid))) WITH CHECK ((proprietario_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY fechamento_owner_insert ON public.fechamentos_recria AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((usuario_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = fechamentos_recria.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY fechamento_owner_read ON public.fechamentos_recria AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = fechamentos_recria.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY funcionarios_proprietario ON public.funcionarios AS PERMISSIVE FOR ALL TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = funcionarios.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid)))))) WITH CHECK (((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = funcionarios.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))) AND ((centro_custo_id IS NULL) OR (EXISTS ( SELECT 1
   FROM centros_custo c
  WHERE ((c.id = funcionarios.centro_custo_id) AND (c.fazenda_id = funcionarios.fazenda_id)))))));

CREATE POLICY historico_lotes_leitura ON public.historico_lotes_animais AS PERMISSIVE FOR SELECT TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY lotes_acesso ON public.lotes AS PERMISSIVE FOR ALL TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_delete ON public.lotes AS RESTRICTIVE FOR DELETE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.lotes AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.lotes AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY manejos_acesso ON public.manejos AS PERMISSIVE FOR ALL TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_delete ON public.manejos AS RESTRICTIVE FOR DELETE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.manejos AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.manejos AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY mov_estoque_acesso ON public.movimentacoes_estoque AS PERMISSIVE FOR ALL TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_delete ON public.movimentacoes_estoque AS RESTRICTIVE FOR DELETE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.movimentacoes_estoque AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.movimentacoes_estoque AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY owner_insert ON public.movimentos_silagem AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = movimentos_silagem.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY owner_read ON public.movimentos_silagem AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = movimentos_silagem.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY ocupacoes_proprietario ON public.ocupacoes_piquetes AS PERMISSIVE FOR ALL TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = ocupacoes_piquetes.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid)))))) WITH CHECK (((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = ocupacoes_piquetes.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))) AND (EXISTS ( SELECT 1
   FROM lotes l
  WHERE ((l.id = ocupacoes_piquetes.lote_id) AND (l.fazenda_id = ocupacoes_piquetes.fazenda_id))))));

CREATE POLICY partos_leite_ler ON public.partos_leite AS PERMISSIVE FOR SELECT TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY partos_leite_registrar ON public.partos_leite AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.partos_leite AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY pesagens_acesso ON public.pesagens AS PERMISSIVE FOR ALL TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_delete ON public.pesagens AS RESTRICTIVE FOR DELETE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.pesagens AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.pesagens AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY piquetes_proprietario ON public.piquetes AS PERMISSIVE FOR ALL TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = piquetes.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = piquetes.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY plano_insert ON public.planos_adubacao AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((usuario_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = planos_adubacao.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))) AND (EXISTS ( SELECT 1
   FROM piquetes p
  WHERE ((p.id = planos_adubacao.piquete_id) AND (p.fazenda_id = planos_adubacao.fazenda_id) AND p.ativo AND (p.area_ha >= planos_adubacao.area_ha))))));

CREATE POLICY plano_read ON public.planos_adubacao AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = planos_adubacao.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY planos_suplementacao_owner_insert ON public.planos_suplementacao AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = planos_suplementacao.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY planos_suplementacao_owner_read ON public.planos_suplementacao AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = planos_suplementacao.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY leite_acesso ON public.producao_leite AS PERMISSIVE FOR ALL TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_delete ON public.producao_leite AS RESTRICTIVE FOR DELETE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.producao_leite AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.producao_leite AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY ia_ler ON public.registros_ia AS PERMISSIVE FOR SELECT TO authenticated USING (((usuario_id = auth.uid()) AND private.usuario_tem_acesso_fazenda(fazenda_id)));

CREATE POLICY revisao_owner_insert ON public.revisoes_destino_alimentacao AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((usuario_id = ( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = revisoes_destino_alimentacao.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY revisao_owner_read ON public.revisoes_destino_alimentacao AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = revisoes_destino_alimentacao.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY owner_insert ON public.safras_silagem AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = safras_silagem.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY owner_read ON public.safras_silagem AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = safras_silagem.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY saidas_corte_consulta ON public.saidas_corte AS PERMISSIVE FOR SELECT TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY saidas_corte_insercao ON public.saidas_corte AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((private.usuario_tem_acesso_fazenda(fazenda_id) AND (EXISTS ( SELECT 1
   FROM animais a
  WHERE ((a.id = saidas_corte.animal_id) AND (a.fazenda_id = saidas_corte.fazenda_id) AND (NOT (a.lote_id IS DISTINCT FROM saidas_corte.lote_id)) AND (a.sistema = 'corte'::text) AND (a.status = 'ativo'::text))))));

CREATE POLICY viewer_no_insert ON public.saidas_corte AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY owner_insert ON public.silagem_cabecas_dia AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK (((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = silagem_cabecas_dia.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))) AND (EXISTS ( SELECT 1
   FROM movimentos_silagem m
  WHERE ((m.fazenda_id = silagem_cabecas_dia.fazenda_id) AND (m.lote_id = silagem_cabecas_dia.lote_id) AND (m.data_movimento = silagem_cabecas_dia.data_trato) AND (m.tipo = 'fornecimento'::text))))));

CREATE POLICY owner_read ON public.silagem_cabecas_dia AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = silagem_cabecas_dia.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY owner_insert ON public.silos AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = silos.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY owner_read ON public.silos AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = silos.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY suplementos_owner_insert ON public.suplementos AS PERMISSIVE FOR INSERT TO authenticated WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = suplementos.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY suplementos_owner_read ON public.suplementos AS PERMISSIVE FOR SELECT TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = suplementos.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY suplementos_owner_update ON public.suplementos AS PERMISSIVE FOR UPDATE TO authenticated USING ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = suplementos.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid)))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM fazendas f
  WHERE ((f.id = suplementos.fazenda_id) AND (f.proprietario_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY transacoes_acesso ON public.transacoes AS PERMISSIVE FOR ALL TO authenticated USING (private.usuario_tem_acesso_fazenda(fazenda_id)) WITH CHECK (private.usuario_tem_acesso_fazenda(fazenda_id));

CREATE POLICY viewer_no_delete ON public.transacoes AS RESTRICTIVE FOR DELETE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_insert ON public.transacoes AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));

CREATE POLICY viewer_no_update ON public.transacoes AS RESTRICTIVE FOR UPDATE TO authenticated USING (private.usuario_pode_editar_fazenda(fazenda_id)) WITH CHECK (private.usuario_pode_editar_fazenda(fazenda_id));
CREATE TRIGGER validar_analise_solo BEFORE INSERT ON public.analises_solo FOR EACH ROW EXECUTE FUNCTION private.validar_analise_solo();

CREATE TRIGGER auditar_lote_animal AFTER INSERT OR DELETE OR UPDATE ON public.animais FOR EACH ROW EXECUTE FUNCTION private.auditar_lote_animal();

CREATE TRIGGER proteger_valor_animal BEFORE UPDATE ON public.animais FOR EACH ROW EXECUTE FUNCTION private.proteger_valor_animal();

CREATE TRIGGER validar_vinculos_leite BEFORE INSERT OR UPDATE OF mae_id, situacao_cria, sistema, categoria, fazenda_id ON public.animais FOR EACH ROW EXECUTE FUNCTION validar_vinculos_leite();

CREATE TRIGGER validar_adubacao BEFORE INSERT ON public.aplicacoes_adubacao FOR EACH ROW EXECUTE FUNCTION private.validar_adubacao();

CREATE TRIGGER validar_colheita_silagem BEFORE INSERT ON public.colheitas_silagem FOR EACH ROW EXECUTE FUNCTION private.validar_colheita_silagem();

CREATE TRIGGER registrar_consumo_suplemento BEFORE INSERT ON public.consumos_suplementacao FOR EACH ROW EXECUTE FUNCTION private.registrar_consumo_suplemento();

CREATE TRIGGER validar_cria_parto_leite BEFORE INSERT OR UPDATE OF cria_id, parto_id, fazenda_id ON public.crias_parto_leite FOR EACH ROW EXECUTE FUNCTION validar_cria_parto_leite();

CREATE TRIGGER validar_custo_silagem BEFORE INSERT ON public.custos_silagem FOR EACH ROW EXECUTE FUNCTION private.validar_custo_silagem();

CREATE TRIGGER snapshot_fechamento_recria BEFORE INSERT ON public.fechamentos_recria FOR EACH ROW EXECUTE FUNCTION private.snapshot_fechamento_recria();

CREATE TRIGGER proteger_movimento_suplemento BEFORE DELETE OR UPDATE ON public.movimentacoes_estoque FOR EACH ROW EXECUTE FUNCTION private.proteger_movimento_suplemento();

CREATE TRIGGER validar_movimento_silagem BEFORE INSERT ON public.movimentos_silagem FOR EACH ROW EXECUTE FUNCTION private.validar_movimento_silagem();

CREATE TRIGGER validar_parto_leite BEFORE INSERT OR UPDATE OF mae_id, fazenda_id ON public.partos_leite FOR EACH ROW EXECUTE FUNCTION validar_parto_leite();

CREATE TRIGGER snapshot_suplementacao BEFORE INSERT ON public.planos_suplementacao FOR EACH ROW EXECUTE FUNCTION private.snapshot_suplementacao();

CREATE TRIGGER snapshot_destino_alimentacao BEFORE INSERT ON public.revisoes_destino_alimentacao FOR EACH ROW EXECUTE FUNCTION private.snapshot_destino_alimentacao();

CREATE TRIGGER validar_safra_silagem BEFORE INSERT ON public.safras_silagem FOR EACH ROW EXECUTE FUNCTION private.validar_safra_silagem();

CREATE TRIGGER validar_suplemento BEFORE INSERT OR UPDATE ON public.suplementos FOR EACH ROW EXECUTE FUNCTION private.validar_suplemento();

CREATE TRIGGER auditoria_transacoes AFTER INSERT OR DELETE OR UPDATE ON public.transacoes FOR EACH ROW EXECUTE FUNCTION private.auditar_transacao();

CREATE TRIGGER proteger_aquisicao_animal BEFORE DELETE OR UPDATE ON public.transacoes FOR EACH ROW EXECUTE FUNCTION private.proteger_aquisicao_animal();

CREATE TRIGGER proteger_cancelado BEFORE DELETE OR UPDATE ON public.transacoes FOR EACH ROW EXECUTE FUNCTION private.proteger_cancelado();

CREATE TRIGGER proteger_compra_recebida BEFORE UPDATE ON public.transacoes FOR EACH ROW EXECUTE FUNCTION private.proteger_compra_recebida();

CREATE TRIGGER proteger_custo_adubacao BEFORE UPDATE ON public.transacoes FOR EACH ROW EXECUTE FUNCTION private.proteger_custo_adubacao();
REVOKE ALL ON FUNCTION private.auditar_lote_animal() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.auditar_transacao() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.criar_rascunho_ia(p_fazenda uuid, p_tipo text, p_texto text, p_resultado jsonb) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.finalizar_registro_ia(p_id uuid, p_acao text, p_dados jsonb) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.proteger_aquisicao_animal() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.proteger_cancelado() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.proteger_compra_recebida() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.proteger_custo_adubacao() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.proteger_movimento_suplemento() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.proteger_valor_animal() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.registrar_consumo_suplemento() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.snapshot_destino_alimentacao() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.snapshot_fechamento_recria() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.snapshot_suplementacao() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.usuario_pode_editar_fazenda(p_fazenda uuid) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.usuario_tem_acesso_fazenda(p_fazenda uuid) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.validar_adubacao() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.validar_analise_solo() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.validar_colheita_silagem() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.validar_custo_silagem() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.validar_movimento_silagem() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.validar_safra_silagem() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION private.validar_suplemento() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.cancelar_compromisso_gerencial(p_fazenda uuid, p_transacao uuid, p_motivo text) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.criar_rascunho_ia(p_fazenda uuid, p_tipo text, p_texto text, p_resultado jsonb) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.excluir_animal_confirmado(p_animal_id uuid, p_registros_esperados integer, p_confirmar_relacionados boolean) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.excluir_lote_confirmado(p_lote_id uuid, p_registros_esperados integer, p_confirmar_relacionados boolean) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.exportar_dados_fazenda(p_fazenda uuid) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.finalizar_registro_ia(p_id uuid, p_acao text, p_dados jsonb) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.gerar_compromisso_funcionario(p_fazenda uuid, p_funcionario uuid, p_competencia date, p_tipo text, p_valor numeric, p_vencimento date) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.quitar_nota_gerencial(p_fazenda uuid, p_nota text, p_centavos bigint, p_data date) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.quitar_transacao_gerencial(p_fazenda uuid, p_transacao uuid, p_data date) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.receber_compra_estoque(p_fazenda uuid, p_transacao uuid, p_estoque uuid, p_quantidade numeric, p_data date) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.registrar_compra_animal(p_fazenda uuid, p_animal uuid, p_status text, p_vencimento date, p_pagamento date, p_fornecedor text) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.registrar_manejo_corte(p_lote_id uuid, p_animais uuid[], p_dados jsonb) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.registrar_parto_leite(p_mae_id uuid, p_data date, p_tipo text, p_lactacao boolean, p_observacoes text, p_crias jsonb) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.registrar_pesagens_lote_corte(p_lote_id uuid, p_data date, p_pesos jsonb, p_responsavel text, p_observacoes text) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.registrar_peso_cria_leite(p_cria_id uuid, p_data date, p_peso numeric) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.registrar_saida_corte(p_animal_id uuid, p_dados jsonb) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.rotacionar_piquete(p_fazenda uuid, p_lote uuid, p_destino uuid, p_data date) FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.validar_cria_parto_leite() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.validar_parto_leite() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON FUNCTION public.validar_vinculos_leite() FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON SCHEMA private FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON SCHEMA public FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.analises_solo FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.animais FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.aplicacoes_adubacao FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.auditoria_financeira FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.centros_custo FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.colheitas_silagem FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.configuracoes_alertas FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.consumos_suplementacao FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.crias_parto_leite FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.custos_silagem FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.documentos FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.estoque FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.fazenda_membros FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.fazendas FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.fechamentos_recria FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.funcionarios FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.historico_lotes_animais FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.lotes FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.manejos FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.movimentacoes_estoque FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.movimentos_silagem FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.ocupacoes_piquetes FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.partos_leite FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.pesagens FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.piquetes FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.planos_adubacao FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.planos_suplementacao FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.producao_leite FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.registros_ia FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.revisoes_destino_alimentacao FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.safras_silagem FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.saidas_corte FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.silagem_cabecas_dia FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.silos FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.suplementos FROM PUBLIC,anon,authenticated,service_role;

REVOKE ALL ON TABLE public.transacoes FROM PUBLIC,anon,authenticated,service_role;

GRANT INSERT (compartilhados) ON TABLE public.fechamentos_recria TO authenticated;

GRANT INSERT (demais_diretos) ON TABLE public.fechamentos_recria TO authenticated;

GRANT INSERT (fazenda_id) ON TABLE public.fechamentos_recria TO authenticated;

GRANT INSERT (justificativa) ON TABLE public.fechamentos_recria TO authenticated;

GRANT INSERT (mao_obra) ON TABLE public.fechamentos_recria TO authenticated;

GRANT INSERT (saida_id) ON TABLE public.fechamentos_recria TO authenticated;

GRANT INSERT (sanidade) ON TABLE public.fechamentos_recria TO authenticated;

GRANT INSERT (silagem) ON TABLE public.fechamentos_recria TO authenticated;

GRANT INSERT (suplemento) ON TABLE public.fechamentos_recria TO authenticated;

GRANT INSERT (consumo_id) ON TABLE public.revisoes_destino_alimentacao TO authenticated;

GRANT INSERT (destino_novo) ON TABLE public.revisoes_destino_alimentacao TO authenticated;

GRANT INSERT (fazenda_id) ON TABLE public.revisoes_destino_alimentacao TO authenticated;

GRANT INSERT (justificativa) ON TABLE public.revisoes_destino_alimentacao TO authenticated;

GRANT INSERT (movimento_id) ON TABLE public.revisoes_destino_alimentacao TO authenticated;

GRANT INSERT (versao_anterior) ON TABLE public.revisoes_destino_alimentacao TO authenticated;

GRANT EXECUTE ON FUNCTION private.criar_rascunho_ia(p_fazenda uuid, p_tipo text, p_texto text, p_resultado jsonb) TO authenticated;

GRANT EXECUTE ON FUNCTION private.finalizar_registro_ia(p_id uuid, p_acao text, p_dados jsonb) TO authenticated;

GRANT EXECUTE ON FUNCTION private.proteger_aquisicao_animal() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.proteger_cancelado() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.proteger_compra_recebida() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.proteger_custo_adubacao() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.proteger_movimento_suplemento() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.proteger_valor_animal() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.registrar_consumo_suplemento() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.snapshot_suplementacao() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.usuario_pode_editar_fazenda(p_fazenda uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION private.usuario_tem_acesso_fazenda(p_fazenda uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION private.validar_adubacao() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.validar_analise_solo() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.validar_colheita_silagem() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.validar_custo_silagem() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.validar_movimento_silagem() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.validar_safra_silagem() TO PUBLIC;

GRANT EXECUTE ON FUNCTION private.validar_suplemento() TO PUBLIC;

GRANT EXECUTE ON FUNCTION public.cancelar_compromisso_gerencial(p_fazenda uuid, p_transacao uuid, p_motivo text) TO authenticated;

GRANT EXECUTE ON FUNCTION public.criar_rascunho_ia(p_fazenda uuid, p_tipo text, p_texto text, p_resultado jsonb) TO authenticated;

GRANT EXECUTE ON FUNCTION public.excluir_animal_confirmado(p_animal_id uuid, p_registros_esperados integer, p_confirmar_relacionados boolean) TO authenticated;

GRANT EXECUTE ON FUNCTION public.excluir_lote_confirmado(p_lote_id uuid, p_registros_esperados integer, p_confirmar_relacionados boolean) TO authenticated;

GRANT EXECUTE ON FUNCTION public.exportar_dados_fazenda(p_fazenda uuid) TO authenticated;

GRANT EXECUTE ON FUNCTION public.finalizar_registro_ia(p_id uuid, p_acao text, p_dados jsonb) TO authenticated;

GRANT EXECUTE ON FUNCTION public.gerar_compromisso_funcionario(p_fazenda uuid, p_funcionario uuid, p_competencia date, p_tipo text, p_valor numeric, p_vencimento date) TO authenticated;

GRANT EXECUTE ON FUNCTION public.quitar_nota_gerencial(p_fazenda uuid, p_nota text, p_centavos bigint, p_data date) TO authenticated;

GRANT EXECUTE ON FUNCTION public.quitar_transacao_gerencial(p_fazenda uuid, p_transacao uuid, p_data date) TO authenticated;

GRANT EXECUTE ON FUNCTION public.receber_compra_estoque(p_fazenda uuid, p_transacao uuid, p_estoque uuid, p_quantidade numeric, p_data date) TO authenticated;

GRANT EXECUTE ON FUNCTION public.registrar_compra_animal(p_fazenda uuid, p_animal uuid, p_status text, p_vencimento date, p_pagamento date, p_fornecedor text) TO authenticated;

GRANT EXECUTE ON FUNCTION public.registrar_manejo_corte(p_lote_id uuid, p_animais uuid[], p_dados jsonb) TO authenticated;

GRANT EXECUTE ON FUNCTION public.registrar_parto_leite(p_mae_id uuid, p_data date, p_tipo text, p_lactacao boolean, p_observacoes text, p_crias jsonb) TO authenticated;

GRANT EXECUTE ON FUNCTION public.registrar_pesagens_lote_corte(p_lote_id uuid, p_data date, p_pesos jsonb, p_responsavel text, p_observacoes text) TO authenticated;

GRANT EXECUTE ON FUNCTION public.registrar_peso_cria_leite(p_cria_id uuid, p_data date, p_peso numeric) TO authenticated;

GRANT EXECUTE ON FUNCTION public.registrar_saida_corte(p_animal_id uuid, p_dados jsonb) TO authenticated;

GRANT EXECUTE ON FUNCTION public.rotacionar_piquete(p_fazenda uuid, p_lote uuid, p_destino uuid, p_data date) TO authenticated;

GRANT EXECUTE ON FUNCTION public.validar_cria_parto_leite() TO PUBLIC;

GRANT EXECUTE ON FUNCTION public.validar_parto_leite() TO PUBLIC;

GRANT EXECUTE ON FUNCTION public.validar_vinculos_leite() TO PUBLIC;

GRANT USAGE ON SCHEMA private TO authenticated;

GRANT USAGE ON SCHEMA public TO PUBLIC;

GRANT USAGE ON SCHEMA public TO anon;

GRANT USAGE ON SCHEMA public TO authenticated;

GRANT USAGE ON SCHEMA public TO service_role;

GRANT INSERT ON TABLE public.analises_solo TO authenticated;

GRANT MAINTAIN ON TABLE public.analises_solo TO service_role;

GRANT REFERENCES ON TABLE public.analises_solo TO service_role;

GRANT SELECT ON TABLE public.analises_solo TO authenticated;

GRANT TRIGGER ON TABLE public.analises_solo TO service_role;

GRANT TRUNCATE ON TABLE public.analises_solo TO service_role;

GRANT DELETE ON TABLE public.animais TO authenticated;

GRANT INSERT ON TABLE public.animais TO authenticated;

GRANT MAINTAIN ON TABLE public.animais TO anon;

GRANT MAINTAIN ON TABLE public.animais TO authenticated;

GRANT MAINTAIN ON TABLE public.animais TO service_role;

GRANT REFERENCES ON TABLE public.animais TO service_role;

GRANT SELECT ON TABLE public.animais TO authenticated;

GRANT TRIGGER ON TABLE public.animais TO service_role;

GRANT TRUNCATE ON TABLE public.animais TO service_role;

GRANT UPDATE ON TABLE public.animais TO authenticated;

GRANT INSERT ON TABLE public.aplicacoes_adubacao TO authenticated;

GRANT MAINTAIN ON TABLE public.aplicacoes_adubacao TO service_role;

GRANT REFERENCES ON TABLE public.aplicacoes_adubacao TO service_role;

GRANT SELECT ON TABLE public.aplicacoes_adubacao TO authenticated;

GRANT TRIGGER ON TABLE public.aplicacoes_adubacao TO service_role;

GRANT TRUNCATE ON TABLE public.aplicacoes_adubacao TO service_role;

GRANT MAINTAIN ON TABLE public.auditoria_financeira TO service_role;

GRANT REFERENCES ON TABLE public.auditoria_financeira TO service_role;

GRANT SELECT ON TABLE public.auditoria_financeira TO authenticated;

GRANT TRIGGER ON TABLE public.auditoria_financeira TO service_role;

GRANT TRUNCATE ON TABLE public.auditoria_financeira TO service_role;

GRANT DELETE ON TABLE public.centros_custo TO authenticated;

GRANT INSERT ON TABLE public.centros_custo TO authenticated;

GRANT MAINTAIN ON TABLE public.centros_custo TO anon;

GRANT MAINTAIN ON TABLE public.centros_custo TO authenticated;

GRANT MAINTAIN ON TABLE public.centros_custo TO service_role;

GRANT REFERENCES ON TABLE public.centros_custo TO service_role;

GRANT SELECT ON TABLE public.centros_custo TO authenticated;

GRANT TRIGGER ON TABLE public.centros_custo TO service_role;

GRANT TRUNCATE ON TABLE public.centros_custo TO service_role;

GRANT UPDATE ON TABLE public.centros_custo TO authenticated;

GRANT INSERT ON TABLE public.colheitas_silagem TO authenticated;

GRANT MAINTAIN ON TABLE public.colheitas_silagem TO service_role;

GRANT REFERENCES ON TABLE public.colheitas_silagem TO service_role;

GRANT SELECT ON TABLE public.colheitas_silagem TO authenticated;

GRANT TRIGGER ON TABLE public.colheitas_silagem TO service_role;

GRANT TRUNCATE ON TABLE public.colheitas_silagem TO service_role;

GRANT INSERT ON TABLE public.configuracoes_alertas TO authenticated;

GRANT MAINTAIN ON TABLE public.configuracoes_alertas TO authenticated;

GRANT MAINTAIN ON TABLE public.configuracoes_alertas TO service_role;

GRANT REFERENCES ON TABLE public.configuracoes_alertas TO service_role;

GRANT SELECT ON TABLE public.configuracoes_alertas TO authenticated;

GRANT TRIGGER ON TABLE public.configuracoes_alertas TO service_role;

GRANT TRUNCATE ON TABLE public.configuracoes_alertas TO service_role;

GRANT UPDATE ON TABLE public.configuracoes_alertas TO authenticated;

GRANT INSERT ON TABLE public.consumos_suplementacao TO authenticated;

GRANT MAINTAIN ON TABLE public.consumos_suplementacao TO service_role;

GRANT REFERENCES ON TABLE public.consumos_suplementacao TO service_role;

GRANT SELECT ON TABLE public.consumos_suplementacao TO authenticated;

GRANT TRIGGER ON TABLE public.consumos_suplementacao TO service_role;

GRANT TRUNCATE ON TABLE public.consumos_suplementacao TO service_role;

GRANT INSERT ON TABLE public.crias_parto_leite TO authenticated;

GRANT MAINTAIN ON TABLE public.crias_parto_leite TO authenticated;

GRANT MAINTAIN ON TABLE public.crias_parto_leite TO service_role;

GRANT REFERENCES ON TABLE public.crias_parto_leite TO service_role;

GRANT SELECT ON TABLE public.crias_parto_leite TO authenticated;

GRANT TRIGGER ON TABLE public.crias_parto_leite TO service_role;

GRANT TRUNCATE ON TABLE public.crias_parto_leite TO service_role;

GRANT INSERT ON TABLE public.custos_silagem TO authenticated;

GRANT MAINTAIN ON TABLE public.custos_silagem TO service_role;

GRANT REFERENCES ON TABLE public.custos_silagem TO service_role;

GRANT SELECT ON TABLE public.custos_silagem TO authenticated;

GRANT TRIGGER ON TABLE public.custos_silagem TO service_role;

GRANT TRUNCATE ON TABLE public.custos_silagem TO service_role;

GRANT DELETE ON TABLE public.documentos TO authenticated;

GRANT INSERT ON TABLE public.documentos TO authenticated;

GRANT MAINTAIN ON TABLE public.documentos TO anon;

GRANT MAINTAIN ON TABLE public.documentos TO authenticated;

GRANT MAINTAIN ON TABLE public.documentos TO service_role;

GRANT REFERENCES ON TABLE public.documentos TO service_role;

GRANT SELECT ON TABLE public.documentos TO authenticated;

GRANT TRIGGER ON TABLE public.documentos TO service_role;

GRANT TRUNCATE ON TABLE public.documentos TO service_role;

GRANT UPDATE ON TABLE public.documentos TO authenticated;

GRANT DELETE ON TABLE public.estoque TO authenticated;

GRANT INSERT ON TABLE public.estoque TO authenticated;

GRANT MAINTAIN ON TABLE public.estoque TO anon;

GRANT MAINTAIN ON TABLE public.estoque TO authenticated;

GRANT MAINTAIN ON TABLE public.estoque TO service_role;

GRANT REFERENCES ON TABLE public.estoque TO service_role;

GRANT SELECT ON TABLE public.estoque TO authenticated;

GRANT TRIGGER ON TABLE public.estoque TO service_role;

GRANT TRUNCATE ON TABLE public.estoque TO service_role;

GRANT UPDATE ON TABLE public.estoque TO authenticated;

GRANT DELETE ON TABLE public.fazenda_membros TO authenticated;

GRANT INSERT ON TABLE public.fazenda_membros TO authenticated;

GRANT MAINTAIN ON TABLE public.fazenda_membros TO anon;

GRANT MAINTAIN ON TABLE public.fazenda_membros TO authenticated;

GRANT MAINTAIN ON TABLE public.fazenda_membros TO service_role;

GRANT REFERENCES ON TABLE public.fazenda_membros TO service_role;

GRANT SELECT ON TABLE public.fazenda_membros TO authenticated;

GRANT TRIGGER ON TABLE public.fazenda_membros TO service_role;

GRANT TRUNCATE ON TABLE public.fazenda_membros TO service_role;

GRANT UPDATE ON TABLE public.fazenda_membros TO authenticated;

GRANT DELETE ON TABLE public.fazendas TO authenticated;

GRANT INSERT ON TABLE public.fazendas TO authenticated;

GRANT MAINTAIN ON TABLE public.fazendas TO anon;

GRANT MAINTAIN ON TABLE public.fazendas TO authenticated;

GRANT MAINTAIN ON TABLE public.fazendas TO service_role;

GRANT REFERENCES ON TABLE public.fazendas TO service_role;

GRANT SELECT ON TABLE public.fazendas TO authenticated;

GRANT TRIGGER ON TABLE public.fazendas TO service_role;

GRANT TRUNCATE ON TABLE public.fazendas TO service_role;

GRANT UPDATE ON TABLE public.fazendas TO authenticated;

GRANT MAINTAIN ON TABLE public.fechamentos_recria TO service_role;

GRANT REFERENCES ON TABLE public.fechamentos_recria TO service_role;

GRANT SELECT ON TABLE public.fechamentos_recria TO authenticated;

GRANT TRIGGER ON TABLE public.fechamentos_recria TO service_role;

GRANT TRUNCATE ON TABLE public.fechamentos_recria TO service_role;

GRANT INSERT ON TABLE public.funcionarios TO authenticated;

GRANT MAINTAIN ON TABLE public.funcionarios TO service_role;

GRANT REFERENCES ON TABLE public.funcionarios TO service_role;

GRANT SELECT ON TABLE public.funcionarios TO authenticated;

GRANT TRIGGER ON TABLE public.funcionarios TO service_role;

GRANT TRUNCATE ON TABLE public.funcionarios TO service_role;

GRANT UPDATE ON TABLE public.funcionarios TO authenticated;

GRANT MAINTAIN ON TABLE public.historico_lotes_animais TO service_role;

GRANT REFERENCES ON TABLE public.historico_lotes_animais TO service_role;

GRANT SELECT ON TABLE public.historico_lotes_animais TO authenticated;

GRANT TRIGGER ON TABLE public.historico_lotes_animais TO service_role;

GRANT TRUNCATE ON TABLE public.historico_lotes_animais TO service_role;

GRANT DELETE ON TABLE public.lotes TO authenticated;

GRANT INSERT ON TABLE public.lotes TO authenticated;

GRANT MAINTAIN ON TABLE public.lotes TO anon;

GRANT MAINTAIN ON TABLE public.lotes TO authenticated;

GRANT MAINTAIN ON TABLE public.lotes TO service_role;

GRANT REFERENCES ON TABLE public.lotes TO service_role;

GRANT SELECT ON TABLE public.lotes TO authenticated;

GRANT TRIGGER ON TABLE public.lotes TO service_role;

GRANT TRUNCATE ON TABLE public.lotes TO service_role;

GRANT UPDATE ON TABLE public.lotes TO authenticated;

GRANT DELETE ON TABLE public.manejos TO authenticated;

GRANT INSERT ON TABLE public.manejos TO authenticated;

GRANT MAINTAIN ON TABLE public.manejos TO anon;

GRANT MAINTAIN ON TABLE public.manejos TO authenticated;

GRANT MAINTAIN ON TABLE public.manejos TO service_role;

GRANT REFERENCES ON TABLE public.manejos TO service_role;

GRANT SELECT ON TABLE public.manejos TO authenticated;

GRANT TRIGGER ON TABLE public.manejos TO service_role;

GRANT TRUNCATE ON TABLE public.manejos TO service_role;

GRANT UPDATE ON TABLE public.manejos TO authenticated;

GRANT DELETE ON TABLE public.movimentacoes_estoque TO authenticated;

GRANT INSERT ON TABLE public.movimentacoes_estoque TO authenticated;

GRANT MAINTAIN ON TABLE public.movimentacoes_estoque TO anon;

GRANT MAINTAIN ON TABLE public.movimentacoes_estoque TO authenticated;

GRANT MAINTAIN ON TABLE public.movimentacoes_estoque TO service_role;

GRANT REFERENCES ON TABLE public.movimentacoes_estoque TO service_role;

GRANT SELECT ON TABLE public.movimentacoes_estoque TO authenticated;

GRANT TRIGGER ON TABLE public.movimentacoes_estoque TO service_role;

GRANT TRUNCATE ON TABLE public.movimentacoes_estoque TO service_role;

GRANT UPDATE ON TABLE public.movimentacoes_estoque TO authenticated;

GRANT INSERT ON TABLE public.movimentos_silagem TO authenticated;

GRANT MAINTAIN ON TABLE public.movimentos_silagem TO service_role;

GRANT REFERENCES ON TABLE public.movimentos_silagem TO service_role;

GRANT SELECT ON TABLE public.movimentos_silagem TO authenticated;

GRANT TRIGGER ON TABLE public.movimentos_silagem TO service_role;

GRANT TRUNCATE ON TABLE public.movimentos_silagem TO service_role;

GRANT INSERT ON TABLE public.ocupacoes_piquetes TO authenticated;

GRANT MAINTAIN ON TABLE public.ocupacoes_piquetes TO service_role;

GRANT REFERENCES ON TABLE public.ocupacoes_piquetes TO service_role;

GRANT SELECT ON TABLE public.ocupacoes_piquetes TO authenticated;

GRANT TRIGGER ON TABLE public.ocupacoes_piquetes TO service_role;

GRANT TRUNCATE ON TABLE public.ocupacoes_piquetes TO service_role;

GRANT UPDATE ON TABLE public.ocupacoes_piquetes TO authenticated;

GRANT INSERT ON TABLE public.partos_leite TO authenticated;

GRANT MAINTAIN ON TABLE public.partos_leite TO authenticated;

GRANT MAINTAIN ON TABLE public.partos_leite TO service_role;

GRANT REFERENCES ON TABLE public.partos_leite TO service_role;

GRANT SELECT ON TABLE public.partos_leite TO authenticated;

GRANT TRIGGER ON TABLE public.partos_leite TO service_role;

GRANT TRUNCATE ON TABLE public.partos_leite TO service_role;

GRANT DELETE ON TABLE public.pesagens TO authenticated;

GRANT INSERT ON TABLE public.pesagens TO authenticated;

GRANT MAINTAIN ON TABLE public.pesagens TO anon;

GRANT MAINTAIN ON TABLE public.pesagens TO authenticated;

GRANT MAINTAIN ON TABLE public.pesagens TO service_role;

GRANT REFERENCES ON TABLE public.pesagens TO service_role;

GRANT SELECT ON TABLE public.pesagens TO authenticated;

GRANT TRIGGER ON TABLE public.pesagens TO service_role;

GRANT TRUNCATE ON TABLE public.pesagens TO service_role;

GRANT UPDATE ON TABLE public.pesagens TO authenticated;

GRANT INSERT ON TABLE public.piquetes TO authenticated;

GRANT MAINTAIN ON TABLE public.piquetes TO service_role;

GRANT REFERENCES ON TABLE public.piquetes TO service_role;

GRANT SELECT ON TABLE public.piquetes TO authenticated;

GRANT TRIGGER ON TABLE public.piquetes TO service_role;

GRANT TRUNCATE ON TABLE public.piquetes TO service_role;

GRANT UPDATE ON TABLE public.piquetes TO authenticated;

GRANT INSERT ON TABLE public.planos_adubacao TO authenticated;

GRANT MAINTAIN ON TABLE public.planos_adubacao TO service_role;

GRANT REFERENCES ON TABLE public.planos_adubacao TO service_role;

GRANT SELECT ON TABLE public.planos_adubacao TO authenticated;

GRANT TRIGGER ON TABLE public.planos_adubacao TO service_role;

GRANT TRUNCATE ON TABLE public.planos_adubacao TO service_role;

GRANT INSERT ON TABLE public.planos_suplementacao TO authenticated;

GRANT MAINTAIN ON TABLE public.planos_suplementacao TO service_role;

GRANT REFERENCES ON TABLE public.planos_suplementacao TO service_role;

GRANT SELECT ON TABLE public.planos_suplementacao TO authenticated;

GRANT TRIGGER ON TABLE public.planos_suplementacao TO service_role;

GRANT TRUNCATE ON TABLE public.planos_suplementacao TO service_role;

GRANT DELETE ON TABLE public.producao_leite TO authenticated;

GRANT INSERT ON TABLE public.producao_leite TO authenticated;

GRANT MAINTAIN ON TABLE public.producao_leite TO anon;

GRANT MAINTAIN ON TABLE public.producao_leite TO authenticated;

GRANT MAINTAIN ON TABLE public.producao_leite TO service_role;

GRANT REFERENCES ON TABLE public.producao_leite TO service_role;

GRANT SELECT ON TABLE public.producao_leite TO authenticated;

GRANT TRIGGER ON TABLE public.producao_leite TO service_role;

GRANT TRUNCATE ON TABLE public.producao_leite TO service_role;

GRANT UPDATE ON TABLE public.producao_leite TO authenticated;

GRANT MAINTAIN ON TABLE public.registros_ia TO anon;

GRANT MAINTAIN ON TABLE public.registros_ia TO authenticated;

GRANT MAINTAIN ON TABLE public.registros_ia TO service_role;

GRANT REFERENCES ON TABLE public.registros_ia TO service_role;

GRANT SELECT ON TABLE public.registros_ia TO authenticated;

GRANT TRIGGER ON TABLE public.registros_ia TO service_role;

GRANT TRUNCATE ON TABLE public.registros_ia TO service_role;

GRANT MAINTAIN ON TABLE public.revisoes_destino_alimentacao TO service_role;

GRANT REFERENCES ON TABLE public.revisoes_destino_alimentacao TO service_role;

GRANT SELECT ON TABLE public.revisoes_destino_alimentacao TO authenticated;

GRANT TRIGGER ON TABLE public.revisoes_destino_alimentacao TO service_role;

GRANT TRUNCATE ON TABLE public.revisoes_destino_alimentacao TO service_role;

GRANT INSERT ON TABLE public.safras_silagem TO authenticated;

GRANT MAINTAIN ON TABLE public.safras_silagem TO service_role;

GRANT REFERENCES ON TABLE public.safras_silagem TO service_role;

GRANT SELECT ON TABLE public.safras_silagem TO authenticated;

GRANT TRIGGER ON TABLE public.safras_silagem TO service_role;

GRANT TRUNCATE ON TABLE public.safras_silagem TO service_role;

GRANT INSERT ON TABLE public.saidas_corte TO authenticated;

GRANT MAINTAIN ON TABLE public.saidas_corte TO anon;

GRANT MAINTAIN ON TABLE public.saidas_corte TO authenticated;

GRANT MAINTAIN ON TABLE public.saidas_corte TO service_role;

GRANT REFERENCES ON TABLE public.saidas_corte TO service_role;

GRANT SELECT ON TABLE public.saidas_corte TO authenticated;

GRANT TRIGGER ON TABLE public.saidas_corte TO service_role;

GRANT TRUNCATE ON TABLE public.saidas_corte TO service_role;

GRANT INSERT ON TABLE public.silagem_cabecas_dia TO authenticated;

GRANT MAINTAIN ON TABLE public.silagem_cabecas_dia TO service_role;

GRANT REFERENCES ON TABLE public.silagem_cabecas_dia TO service_role;

GRANT SELECT ON TABLE public.silagem_cabecas_dia TO authenticated;

GRANT TRIGGER ON TABLE public.silagem_cabecas_dia TO service_role;

GRANT TRUNCATE ON TABLE public.silagem_cabecas_dia TO service_role;

GRANT INSERT ON TABLE public.silos TO authenticated;

GRANT MAINTAIN ON TABLE public.silos TO service_role;

GRANT REFERENCES ON TABLE public.silos TO service_role;

GRANT SELECT ON TABLE public.silos TO authenticated;

GRANT TRIGGER ON TABLE public.silos TO service_role;

GRANT TRUNCATE ON TABLE public.silos TO service_role;

GRANT INSERT ON TABLE public.suplementos TO authenticated;

GRANT MAINTAIN ON TABLE public.suplementos TO service_role;

GRANT REFERENCES ON TABLE public.suplementos TO service_role;

GRANT SELECT ON TABLE public.suplementos TO authenticated;

GRANT TRIGGER ON TABLE public.suplementos TO service_role;

GRANT TRUNCATE ON TABLE public.suplementos TO service_role;

GRANT UPDATE ON TABLE public.suplementos TO authenticated;

GRANT DELETE ON TABLE public.transacoes TO authenticated;

GRANT INSERT ON TABLE public.transacoes TO authenticated;

GRANT MAINTAIN ON TABLE public.transacoes TO anon;

GRANT MAINTAIN ON TABLE public.transacoes TO authenticated;

GRANT MAINTAIN ON TABLE public.transacoes TO service_role;

GRANT REFERENCES ON TABLE public.transacoes TO service_role;

GRANT SELECT ON TABLE public.transacoes TO authenticated;

GRANT TRIGGER ON TABLE public.transacoes TO service_role;

GRANT TRUNCATE ON TABLE public.transacoes TO service_role;

GRANT UPDATE ON TABLE public.transacoes TO authenticated;
commit;
