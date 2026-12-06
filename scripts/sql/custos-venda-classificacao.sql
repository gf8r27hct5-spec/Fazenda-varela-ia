alter table public.transacoes add column destino_custo_venda text not null default 'revisar' check(destino_custo_venda in ('venda','outra_receita','investimento','fora_venda','revisar'));
alter table public.transacoes add constraint destino_custo_venda_despesa check(destino_custo_venda='revisar' or (tipo='despesa' and not aquisicao_animal and origem<>'saida'));
create index transacoes_destino_custo_idx on public.transacoes(fazenda_id,data_competencia,destino_custo_venda) where tipo='despesa';
