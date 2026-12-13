-- Candidate only. Preflight blocks installation if historical duplicate births exist.
-- A multiple birth belongs to one parto_leite row with multiple crias.
do $$begin
 if exists(select 1 from public.partos_leite group by fazenda_id,mae_id,data_parto having count(*)>1) then
 raise exception 'Conferir partos históricos repetidos antes da migração';
 end if;
end $$;
create unique index partos_leite_mae_dia_unico on public.partos_leite(fazenda_id,mae_id,data_parto);
