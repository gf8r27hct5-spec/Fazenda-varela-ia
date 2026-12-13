-- Candidate only. Recorded withdrawal dates, not veterinary prescription.
-- Protect direct sale/abate inserts as well as the regular RPC.
create function private.verificar_carencia_saida() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.tipo in ('venda','abate') then
  perform 1 from public.animais where id=new.animal_id and fazenda_id=new.fazenda_id for update;
  if exists(select 1 from public.manejos m where m.fazenda_id=new.fazenda_id and m.animal_id=new.animal_id and m.data_manejo<=new.data_saida and (m.data_fim_carencia>=new.data_saida or (m.carencia_dias>0 and (m.data_fim_carencia is null or m.data_fim_carencia<m.data_manejo+m.carencia_dias)))) then
   raise exception 'Saída bloqueada: carência sanitária vigente ou incompleta' using errcode='22023';
  end if;
 end if;
 return new;
end $$;
create trigger verificar_carencia_saida before insert on public.saidas_corte for each row execute function private.verificar_carencia_saida();
