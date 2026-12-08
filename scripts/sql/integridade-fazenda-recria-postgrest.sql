-- Keep one FK per relationship so PostgREST embedded selects remain unambiguous.
-- The replacement constraints were validated before this migration.
set local lock_timeout='5s';
alter table public.pesagens drop constraint pesagens_animal_id_fkey, drop constraint pesagens_lote_id_fkey;
alter table public.pesagens rename constraint pesagens_animal_fazenda_fk to pesagens_animal_id_fkey;
alter table public.pesagens rename constraint pesagens_lote_fazenda_fk to pesagens_lote_id_fkey;
alter table public.animais drop constraint animais_lote_id_fkey;
alter table public.animais rename constraint animais_lote_fazenda_fk to animais_lote_id_fkey;
alter table public.transacoes drop constraint transacoes_animal_id_fkey, drop constraint transacoes_lote_id_fkey, drop constraint transacoes_centro_custo_id_fkey;
alter table public.transacoes rename constraint transacoes_animal_fazenda_fk to transacoes_animal_id_fkey;
alter table public.transacoes rename constraint transacoes_lote_fazenda_fk to transacoes_lote_id_fkey;
alter table public.transacoes rename constraint transacoes_centro_fazenda_fk to transacoes_centro_custo_id_fkey;
notify pgrst,'reload schema';
