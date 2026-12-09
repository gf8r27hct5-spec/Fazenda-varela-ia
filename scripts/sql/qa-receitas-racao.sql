-- Executar somente em transação descartável, após os quatro protótipos.
insert into auth.users(id) values ('f0000000-0000-4000-8000-000000000201'),('f0000000-0000-4000-8000-000000000202');
insert into public.fazendas(id,nome,proprietario_id) values ('f0000000-0000-4000-8000-000000000211','QA receitas A','f0000000-0000-4000-8000-000000000201'),('f0000000-0000-4000-8000-000000000212','QA receitas B','f0000000-0000-4000-8000-000000000202');
insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values
('f0000000-0000-4000-8000-000000000231','f0000000-0000-4000-8000-000000000211','Milho QA','kg',500,1.7),
('f0000000-0000-4000-8000-000000000232','f0000000-0000-4000-8000-000000000211','Soja QA','kg',300,3.58),
('f0000000-0000-4000-8000-000000000233','f0000000-0000-4000-8000-000000000211','Núcleo QA','g',25000,0.01),
('f0000000-0000-4000-8000-000000000234','f0000000-0000-4000-8000-000000000211','Sem custo QA','kg',0,0),
('f0000000-0000-4000-8000-000000000235','f0000000-0000-4000-8000-000000000211','Óleo QA','L',10,20),
('f0000000-0000-4000-8000-000000000236','f0000000-0000-4000-8000-000000000212','Externo QA','kg',500,1);
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000201',true);
do $qa$
declare a uuid:='f0000000-0000-4000-8000-000000000211'; b uuid:='f0000000-0000-4000-8000-000000000212'; m uuid:='f0000000-0000-4000-8000-000000000231'; s uuid:='f0000000-0000-4000-8000-000000000232'; n uuid:='f0000000-0000-4000-8000-000000000233'; z uuid:='f0000000-0000-4000-8000-000000000234'; l uuid:='f0000000-0000-4000-8000-000000000235'; ext uuid:='f0000000-0000-4000-8000-000000000236'; v1 uuid;v2 uuid;v3 uuid;r uuid;items jsonb;rej int:=0;backup jsonb;
begin
 items:=jsonb_build_array(jsonb_build_object('estoque_id',m,'quantidade_kg',60),jsonb_build_object('estoque_id',s,'quantidade_kg',35),jsonb_build_object('estoque_id',n,'quantidade_kg',5));
 v1:=public.salvar_versao_receita_racao(a,null,'Concentrado QA',0,'Cadastro inicial',items);
 select receita_id into r from public.versoes_receita_racao where id=v1;
 if not exists(select 1 from public.versoes_receita_racao where id=v1 and peso_kg=100 and custo_estimado=277.3 and versao=1) then raise exception 'Custo v1 incorreto';end if;
 update public.estoque set custo_medio=1.9 where id=m;
 v2:=public.salvar_versao_receita_racao(a,r,null,1,'Atualização dos custos',items);
 if not exists(select 1 from public.versoes_receita_racao where id=v2 and versao=2 and custo_estimado=289.3) or not exists(select 1 from public.versoes_receita_racao where id=v1 and custo_estimado=277.3) then raise exception 'Histórico alterado';end if;
 v3:=public.salvar_versao_receita_racao(a,r,null,2,'Ingrediente sem preço',jsonb_build_array(jsonb_build_object('estoque_id',z,'quantidade_kg',100)));
 if not exists(select 1 from public.versoes_receita_racao where id=v3 and custo_estimado is null and versao=3) then raise exception 'Custo desconhecido inventado';end if;
 begin perform public.salvar_versao_receita_racao(a,r,null,1,'Versão obsoleta',items);raise exception 'Aceitou versão obsoleta';exception when serialization_failure then rej:=rej+1;end;
 begin perform public.salvar_versao_receita_racao(a,null,' concentrado QA ',0,'Nome duplicado',items);raise exception 'Aceitou nome duplicado';exception when unique_violation then rej:=rej+1;end;
 begin perform public.salvar_versao_receita_racao(a,null,'Duplicado',0,'Item duplicado',items||jsonb_build_array(items->0));raise exception 'Aceitou item duplicado';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.salvar_versao_receita_racao(a,null,'Externo',0,'Insumo externo',jsonb_build_array(jsonb_build_object('estoque_id',ext,'quantidade_kg',10)));raise exception 'Aceitou insumo externo';exception when insufficient_privilege then rej:=rej+1;end;
 begin perform public.salvar_versao_receita_racao(b,null,'Externo',0,'Fazenda externa',items);raise exception 'Aceitou fazenda externa';exception when insufficient_privilege then rej:=rej+1;end;
 begin perform public.salvar_versao_receita_racao(a,null,'Volume',0,'Unidade inválida',jsonb_build_array(jsonb_build_object('estoque_id',l,'quantidade_kg',10)));raise exception 'Aceitou litros';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.salvar_versao_receita_racao(a,null,'Negativa',0,'Quantidade inválida',jsonb_build_array(jsonb_build_object('estoque_id',m,'quantidade_kg',-10)));raise exception 'Aceitou negativo';exception when invalid_parameter_value then rej:=rej+1;end;
 begin update public.versoes_receita_racao set custo_estimado=0 where id=v1;raise exception 'Permitiu alterar custo';exception when insufficient_privilege then rej:=rej+1;end;
 begin delete from public.ingredientes_receita_racao where versao_id=v1;raise exception 'Permitiu apagar composição';exception when insufficient_privilege then rej:=rej+1;end;
 if rej<>9 or (select count(*) from public.receitas_racao where fazenda_id=a)<>1 or (select count(*) from public.versoes_receita_racao where fazenda_id=a)<>3 or (select count(*) from public.ingredientes_receita_racao where fazenda_id=a)<>7 or (select count(*) from public.transacoes where fazenda_id=a)<>0 or (select count(*) from public.movimentacoes_estoque where fazenda_id=a)<>0 or (select quantidade_atual from public.estoque where id=m)<>500 then raise exception 'Atomicidade ou estoque incorreto';end if;
 backup:=public.exportar_dados_fazenda(a);
 if (select count(*) from jsonb_object_keys(backup->'dados'))<>38 or (backup->'contagens'->>'ingredientes_receita_racao')::int<>7 then raise exception 'Backup incorreto';end if;
 perform set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000202',true);
 if exists(select 1 from public.receitas_racao) or exists(select 1 from public.ingredientes_receita_racao) then raise exception 'Vazamento de receita';end if;
 perform set_config('qa.receitas',jsonb_build_object('versoes',3,'ingredientes',7,'custo_v1',277.3,'custo_v2',289.3,'custo_v3_desconhecido',true,'rejeicoes',rej,'estoque_preservado',true,'despesas',0,'backup_tabelas',38,'isolamento',true)::text,true);
end $qa$;
select current_setting('qa.receitas') as resultado_receitas;
