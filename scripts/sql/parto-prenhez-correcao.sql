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
