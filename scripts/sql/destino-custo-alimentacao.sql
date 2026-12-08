-- Financial recovery is a decision at the moment of consumption, not at purchase.
-- Historical records stay under review, never silently classified as recoverable.
alter table public.consumos_suplementacao add column destino_custo_venda text not null default 'revisar' check(destino_custo_venda in ('venda','fora_venda','outra_receita','revisar'));
alter table public.movimentos_silagem add column destino_custo_venda text not null default 'revisar' check(destino_custo_venda in ('venda','fora_venda','outra_receita','revisar') and (tipo='fornecimento' or destino_custo_venda='revisar'));
notify pgrst,'reload schema';
