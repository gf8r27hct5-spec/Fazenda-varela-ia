-- Executar somente em transação descartável após o protótipo.
insert into auth.users(id) values ('f0000000-0000-4000-8000-000000000101'),('f0000000-0000-4000-8000-000000000102');
insert into public.fazendas(id,nome,proprietario_id) values ('f0000000-0000-4000-8000-000000000111','QA fiscal A','f0000000-0000-4000-8000-000000000101'),('f0000000-0000-4000-8000-000000000112','QA fiscal B','f0000000-0000-4000-8000-000000000102');
insert into public.centros_custo(id,fazenda_id,nome) values ('f0000000-0000-4000-8000-000000000121','f0000000-0000-4000-8000-000000000111','QA corte'),('f0000000-0000-4000-8000-000000000122','f0000000-0000-4000-8000-000000000112','QA corte');
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000101',true);
do $qa$
declare a uuid:='f0000000-0000-4000-8000-000000000111'; b uuid:='f0000000-0000-4000-8000-000000000112'; c uuid:='f0000000-0000-4000-8000-000000000121'; outro uuid:='f0000000-0000-4000-8000-000000000122';
 k text:='15261212345678000195650010000001231123456781'; x jsonb; n uuid; tid uuid; failed int:=0; backup jsonb;
begin
 x:=jsonb_build_array(jsonb_build_object('descricao','Milho QA','categoria','Ração','centro_custo_id',c,'valor_centavos',17000,'destino','venda','quantidade',100,'unidade','kg'),jsonb_build_object('descricao','Soja QA','categoria','Ração','centro_custo_id',c,'valor_centavos',8000,'destino','venda','quantidade',20,'unidade','kg'));
 n:=public.registrar_nota_fiscal(a,k,repeat('a',64),repeat('1',64),'Fornecedor QA','001','2026-12-01','2026-12-31',null,'pendente',25000,x);
 if (select count(*) from public.notas_fiscais where fazenda_id=a)<>1 or (select count(*) from public.itens_nota_fiscal where nota_id=n)<>2 or (select sum(valor) from public.transacoes where fazenda_id=a)<>250 or (select count(*) from public.auditoria_financeira where fazenda_id=a)<>2 then raise exception 'Falha na criação ou auditoria';end if;
 begin perform public.registrar_nota_fiscal(a,k,repeat('b',64),null,'Outro QA','002','2026-12-01',null,null,'pendente',25000,x);raise exception 'Aceitou chave duplicada';exception when unique_violation then failed:=failed+1;end;
 begin perform public.registrar_nota_fiscal(a,null,repeat('a',64),null,'Outro QA','002','2026-12-01',null,null,'pendente',25000,x);raise exception 'Aceitou hash duplicado';exception when unique_violation then failed:=failed+1;end;
 begin perform public.registrar_nota_fiscal(a,null,repeat('b',64),repeat('1',64),'Outro QA','002','2026-12-01',null,null,'pendente',25000,x);raise exception 'Aceitou identidade legada';exception when unique_violation then failed:=failed+1;end;
 begin perform public.registrar_nota_fiscal(a,left(k,43)||'0',repeat('b',64),null,'Outro QA','002','2026-12-01',null,null,'pendente',25000,x);raise exception 'Aceitou chave inválida';exception when invalid_parameter_value then failed:=failed+1;end;
 begin perform public.registrar_nota_fiscal(a,null,repeat('b',64),null,'Outro QA','002','2026-12-01',null,null,'pendente',24999,x);raise exception 'Aceitou total divergente';exception when invalid_parameter_value then failed:=failed+1;end;
 begin perform public.registrar_nota_fiscal(a,null,repeat('b',64),null,'Outro QA','002','2026-12-01',null,null,'pendente',25000,jsonb_set(x,'{1,centro_custo_id}',to_jsonb(outro)));raise exception 'Aceitou centro externo';exception when insufficient_privilege then failed:=failed+1;end;
 begin perform public.registrar_nota_fiscal(b,null,repeat('b',64),null,'Outro QA','002','2026-12-01',null,null,'pendente',25000,x);raise exception 'Aceitou fazenda externa';exception when insufficient_privilege then failed:=failed+1;end;
 begin update public.notas_fiscais set fornecedor='Alterado' where id=n;raise exception 'Permitiu editar documento';exception when insufficient_privilege then failed:=failed+1;end;
 begin delete from public.itens_nota_fiscal where nota_id=n;raise exception 'Permitiu excluir item';exception when insufficient_privilege then failed:=failed+1;end;
 select transacao_id into tid from public.itens_nota_fiscal where nota_id=n and ordem=1;
 begin delete from public.transacoes where id=tid;raise exception 'Permitiu excluir vínculo financeiro';exception when foreign_key_violation then failed:=failed+1;end;
 if failed<>10 or (select count(*) from public.notas_fiscais where fazenda_id=a)<>1 or (select count(*) from public.transacoes where fazenda_id=a)<>2 or (select count(*) from public.auditoria_financeira where fazenda_id=a)<>2 then raise exception 'Rollback parcial ou bloqueios incorretos';end if;
 update public.transacoes set status='pago',data_pagamento='2026-12-02' where id=tid;
 if (select status_original from public.notas_fiscais where id=n)<>'pendente' or (select valor_centavos from public.itens_nota_fiscal where transacao_id=tid)<>17000 or (select status from public.transacoes where id=tid)<>'pago' then raise exception 'Falha na preservação de original';end if;
 backup:=public.exportar_dados_fazenda(a);
 if (backup->'contagens'->>'notas_fiscais')::int<>1 or (backup->'contagens'->>'itens_nota_fiscal')::int<>2 or (select count(*) from jsonb_object_keys(backup->'dados'))<>34 then raise exception 'Falha no backup';end if;
 perform set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000102',true);
 if exists(select 1 from public.notas_fiscais) or exists(select 1 from public.itens_nota_fiscal) then raise exception 'Vazamento entre fazendas';end if;
 perform set_config('qa.fiscal.result',jsonb_build_object('cabecalhos',1,'itens',2,'total',250,'bloqueios',failed,'tabelas_backup',34,'isolamento',true,'auditoria',true,'original_preservado',true)::text,true);
end $qa$;
select current_setting('qa.fiscal.result') as resultado;


-- Recibos sem QR ou chave: dois documentos distintos com chave NULL podem coexistir.
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000101',true);
do $noqr$
declare a uuid:='f0000000-0000-4000-8000-000000000111'; c uuid:='f0000000-0000-4000-8000-000000000121'; n uuid; m uuid; x jsonb; b jsonb; rejeitados int:=0;
begin
 x:=jsonb_build_array(jsonb_build_object('descricao','Recibo de serviço QA','categoria','Serviços','centro_custo_id',c,'valor_centavos',7500,'destino','venda','quantidade',null,'unidade',null));
 n:=public.registrar_nota_fiscal(a,null,repeat('c',64),repeat('2',64),'Fornecedor QA sem chave','003','2026-12-01',null,'2026-12-02','pago',7500,x);
 m:=public.registrar_nota_fiscal(a,null,repeat('d',64),null,'Fornecedor QA sem número',null,'2026-12-01','2026-12-31',null,'pendente',7500,x);
 if n=m or (select count(*) from public.notas_fiscais where id in(n,m) and chave_fiscal is null and total_centavos=7500)<>2 or (select count(*) from public.itens_nota_fiscal where nota_id in(n,m))<>2 then raise exception 'Recibos sem chave não preservados';end if;
 if (select sum(t.valor) from public.transacoes t join public.itens_nota_fiscal i on i.fazenda_id=t.fazenda_id and i.transacao_id=t.id where i.nota_id in(n,m))<>150 then raise exception 'Valor dos recibos divergente';end if;
 begin perform public.registrar_nota_fiscal(a,null,repeat('c',64),null,'Outro recibo QA',null,'2026-12-01',null,null,'pendente',7500,x);raise exception 'Hash duplicado aceito';exception when unique_violation then rejeitados:=rejeitados+1;end;
 begin perform public.registrar_nota_fiscal(a,null,repeat('e',64),repeat('2',64),'Fornecedor QA sem chave','003','2026-12-01',null,null,'pendente',7500,x);raise exception 'Identidade duplicada aceita';exception when unique_violation then rejeitados:=rejeitados+1;end;
 if rejeitados<>2 or (select count(*) from public.notas_fiscais where fazenda_id=a)<>3 or (select count(*) from public.itens_nota_fiscal where fazenda_id=a)<>4 or (select count(*) from public.transacoes where fazenda_id=a)<>4 then raise exception 'Falha de atomicidade sem chave';end if;
 b:=public.exportar_dados_fazenda(a);
 if (b->'contagens'->>'notas_fiscais')::int<>3 or (b->'contagens'->>'itens_nota_fiscal')::int<>4 then raise exception 'Recibos ausentes do backup';end if;
 perform set_config('qa.fiscal.sem_chave',jsonb_build_object('recibos_sem_chave',2,'valor_total',150,'duplicidades_rejeitadas',rejeitados,'backup',true,'atomicidade',true)::text,true);
end $noqr$;
select current_setting('qa.fiscal.sem_chave') as resultado_sem_chave;

-- Origem XML e rejeição cruzada foto/XML.
do $xml$
declare a uuid:='f0000000-0000-4000-8000-000000000111'; c uuid:='f0000000-0000-4000-8000-000000000121'; k text:='15261212345678000195650010000001231123456781'; k2 text; base text:='1526121234567800019555001000000124112345678'; s int:=0; w int:=2; i int; n uuid; x jsonb; rejected int:=0; b jsonb;
begin
 for i in reverse 43..1 loop s:=s+(ascii(substring(base,i,1))-48)*w;w:=case when w=9 then 2 else w+1 end;end loop;
 k2:=base||case when s%11<2 then '0' else (11-s%11)::text end;
 x:=jsonb_build_array(jsonb_build_object('descricao','Milho XML QA','categoria','Ração','centro_custo_id',c,'valor_centavos',85000,'destino','venda','quantidade',500,'unidade','kg'));
 begin perform public.registrar_nota_fiscal(a,k,repeat('f',64),null,'Fornecedor XML','123','2026-12-01',null,null,'pendente',85000,x,'xml');raise exception 'Duplicidade foto para XML aceita';exception when unique_violation then rejected:=rejected+1;end;
 n:=public.registrar_nota_fiscal(a,k2,repeat('f',64),repeat('3',64),'Fornecedor XML','124','2026-12-01','2026-12-31',null,'pendente',85000,x,'xml');
 if not exists(select 1 from public.notas_fiscais where id=n and origem='xml' and total_centavos=85000 and chave_fiscal=k2) or not exists(select 1 from public.itens_nota_fiscal i join public.transacoes t on t.fazenda_id=i.fazenda_id and t.id=i.transacao_id where i.nota_id=n and t.origem='importacao' and t.valor=850 and t.nota_identidade=repeat('3',64) and i.quantidade=500) then raise exception 'Origem ou valor XML divergente';end if;
 begin perform public.registrar_nota_fiscal(a,k2,repeat('9',64),null,'Fornecedor Foto','124','2026-12-01',null,null,'pendente',85000,x);raise exception 'Duplicidade XML para foto aceita';exception when unique_violation then rejected:=rejected+1;end;
 begin perform public.registrar_nota_fiscal(a,null,repeat('9',64),null,'Fornecedor XML',null,'2026-12-01',null,null,'pendente',85000,x,'xml');raise exception 'XML sem chave aceito';exception when invalid_parameter_value then rejected:=rejected+1;end;
 begin perform public.registrar_nota_fiscal(a,k2,repeat('9',64),null,'Fornecedor XML','124','2026-11-01',null,null,'pendente',85000,x,'xml');raise exception 'Mês divergente aceito';exception when invalid_parameter_value then rejected:=rejected+1;end;
 begin perform public.registrar_nota_fiscal(a,null,repeat('9',64),null,'Fornecedor XML',null,'2026-12-01',null,null,'pendente',85000,x,'manual');raise exception 'Origem indevida aceita';exception when invalid_parameter_value then rejected:=rejected+1;end;
 begin perform public.registrar_nota_fiscal(a,null,repeat('9',64),repeat('3',64),'Fornecedor Foto','124','2026-12-01',null,null,'pendente',85000,x);raise exception 'Identidade XML duplicada por foto aceita';exception when unique_violation then rejected:=rejected+1;end;
 if rejected<>6 or (select count(*) from public.notas_fiscais where fazenda_id=a)<>4 or (select count(*) from public.transacoes where fazenda_id=a)<>5 then raise exception 'Falha de atomicidade XML';end if;
 b:=public.exportar_dados_fazenda(a);
 if (b->'contagens'->>'notas_fiscais')::int<>4 or (b->'contagens'->>'itens_nota_fiscal')::int<>5 then raise exception 'XML ausente no backup';end if;
 perform set_config('qa.fiscal.xml',jsonb_build_object('xml_registrado',1,'quantidade_kg',500,'valor',850,'bloqueios',rejected,'backup',true,'atomicidade',true)::text,true);
end $xml$;
select current_setting('qa.fiscal.xml') as resultado_xml;
