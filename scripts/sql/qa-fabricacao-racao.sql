-- Executar após os protótipos, em transação descartável.
insert into auth.users(id) values ('f0000000-0000-4000-8000-000000000301'),('f0000000-0000-4000-8000-000000000302');
insert into public.fazendas(id,nome,proprietario_id) values ('f0000000-0000-4000-8000-000000000311','QA fabrica A','f0000000-0000-4000-8000-000000000301'),('f0000000-0000-4000-8000-000000000312','QA fabrica B','f0000000-0000-4000-8000-000000000302');
insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values
('f0000000-0000-4000-8000-000000000331','f0000000-0000-4000-8000-000000000311','Milho QA','kg',1200,1.7),
('f0000000-0000-4000-8000-000000000332','f0000000-0000-4000-8000-000000000311','Soja QA','kg',700,3.58),
('f0000000-0000-4000-8000-000000000333','f0000000-0000-4000-8000-000000000311','Nucleo QA','g',100000,0.01),
('f0000000-0000-4000-8000-000000000334','f0000000-0000-4000-8000-000000000311','Racao QA','kg',100,2.5),
('f0000000-0000-4000-8000-000000000335','f0000000-0000-4000-8000-000000000312','Externo QA','kg',0,0);
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000301',true);
do $qa$
declare a uuid:='f0000000-0000-4000-8000-000000000311'; b uuid:='f0000000-0000-4000-8000-000000000312'; m uuid:='f0000000-0000-4000-8000-000000000331'; s uuid:='f0000000-0000-4000-8000-000000000332'; n uuid:='f0000000-0000-4000-8000-000000000333'; r uuid:='f0000000-0000-4000-8000-000000000334'; ext uuid:='f0000000-0000-4000-8000-000000000335'; v uuid; other uuid; batch_id uuid:=gen_random_uuid(); id2 uuid:=gen_random_uuid(); day date:=(now() at time zone 'America/Belem')::date; rej int:=0; backup jsonb; items jsonb;
begin
 items:=jsonb_build_array(jsonb_build_object('estoque_id',m,'quantidade_kg',60),jsonb_build_object('estoque_id',s,'quantidade_kg',35),jsonb_build_object('estoque_id',n,'quantidade_kg',5));
 v:=public.salvar_versao_receita_racao(a,null,'Concentrado QA',0,'Cadastro inicial',items);
 update public.estoque set custo_medio=1.9 where id=m;
 perform public.fabricar_racao(a,batch_id,v,r,1000,990,day,'Perda medida de 10 kg');

 if not exists(select 1 from public.fabricacoes_racao f where f.id=batch_id and f.peso_planejado_kg=1000 and f.peso_produzido_kg=990 and f.custo_ingredientes=2893 and f.custo_kg=round(2893::numeric/990,6)) then raise exception 'Custo efetivo incorreto';end if;
 if (select quantidade_atual from public.estoque where estoque.id=m)<>600 or (select quantidade_atual from public.estoque where estoque.id=s)<>350 or (select quantidade_atual from public.estoque where estoque.id=n)<>50000 or (select quantidade_atual from public.estoque where estoque.id=r)<>1090 or (select custo_medio from public.estoque where estoque.id=r)<>round(3143::numeric/1090,4) then raise exception 'Saldos incorretos';end if;
 perform public.fabricar_racao(a,batch_id,v,r,1000,990,day,'Perda medida de 10 kg');
 begin perform public.fabricar_racao(a,batch_id,v,r,1000,1000,day,'');raise exception 'Repetiu ID alterado';exception when unique_violation then rej:=rej+1;end;
 begin perform public.fabricar_racao(a,id2,v,r,1100,1100,day,'');raise exception 'Aceitou estoque insuficiente';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.fabricar_racao(a,id2,v,m,100,100,day,'');raise exception 'Aceitou auto mistura';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.fabricar_racao(a,id2,v,ext,100,100,day,'');raise exception 'Aceitou destino externo';exception when insufficient_privilege then rej:=rej+1;end;
 begin perform public.fabricar_racao(b,id2,v,r,100,100,day,'');raise exception 'Aceitou fazenda externa';exception when insufficient_privilege then rej:=rej+1;end;
 begin perform public.fabricar_racao(a,id2,v,r,100,101,day,'');raise exception 'Aceitou ganho de massa';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.fabricar_racao(a,id2,v,r,100,99,day,'');raise exception 'Aceitou perda sem motivo';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.fabricar_racao(a,id2,v,r,100,100,day-1,'');raise exception 'Aceitou retroativo';exception when invalid_parameter_value then rej:=rej+1;end;
 begin perform public.fabricar_racao(a,id2,v,r,100.001,100.001,day,'');raise exception 'Aceitou quantidade imprecisa';exception when invalid_parameter_value then rej:=rej+1;end;
 begin update public.fabricacoes_racao set custo_ingredientes=1 where fabricacoes_racao.id=batch_id;raise exception 'Aceitou alteração';exception when insufficient_privilege then rej:=rej+1;end;
 other:=public.salvar_versao_receita_racao(a,null,'Outra receita QA',0,'Cadastro inicial',items);
 begin perform public.fabricar_racao(a,id2,other,r,100,100,day,'');raise exception 'Misturou receitas diferentes';exception when invalid_parameter_value then rej:=rej+1;end;
 if rej<>11 or (select count(*) from public.fabricacoes_racao where fazenda_id=a)<>1 or (select count(*) from public.ingredientes_fabricacao_racao where fazenda_id=a)<>3 or (select count(*) from public.movimentacoes_estoque where fazenda_id=a)<>4 or (select count(*) from public.transacoes where fazenda_id=a)<>0 or (select custo_estimado from public.versoes_receita_racao where versoes_receita_racao.id=v)<>277.3 then raise exception 'Falha de atomicidade ou histórico';end if;
 backup:=public.exportar_dados_fazenda(a);
 if (select count(*) from jsonb_object_keys(backup->'dados'))<>40 or (backup->'contagens'->>'fabricacoes_racao')::int<>1 then raise exception 'Backup incompleto';end if;
 perform set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000302',true);
 if exists(select 1 from public.fabricacoes_racao) then raise exception 'Vazamento';end if;
 perform set_config('qa.fabrica',jsonb_build_object('peso_insumos',1000,'peso_produzido',990,'perda_kg',10,'custo',2893,'custo_kg',round(2893::numeric/990,6),'saldo_final',1090,'custo_medio_final',round(3143::numeric/1090,4),'rejeicoes',rej,'movimentos',4,'despesas',0,'idempotencia',true,'backup_tabelas',40,'isolamento',true)::text,true);
end $qa$;
select current_setting('qa.fabrica') as resultado_fabrica;
