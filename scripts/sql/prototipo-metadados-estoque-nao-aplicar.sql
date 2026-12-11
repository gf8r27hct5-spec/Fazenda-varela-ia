-- PROTÓTIPO: somente após prototipo-protecao-estoque-nao-aplicar.sql e sua QA.
-- Mantém o RLS existente; não concede edição de unidade, saldo, custo ou histórico.
GRANT UPDATE (nome,categoria,estoque_minimo,consumo_medio_dia,ativo) ON public.estoque TO authenticated;
