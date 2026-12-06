-- One identity on the first financial line, protecting concurrent insertions.
alter table public.transacoes add column if not exists nota_identidade text;
alter table public.transacoes add constraint nota_identidade_formato check(nota_identidade is null or (origem='foto' and nota_identidade ~ '^[a-f0-9]{64}$'));
create unique index transacoes_nota_identidade_unica on public.transacoes(fazenda_id,nota_identidade) where nota_identidade is not null;
create index transacoes_notas_data_idx on public.transacoes(fazenda_id,data_competencia) where origem='foto';
