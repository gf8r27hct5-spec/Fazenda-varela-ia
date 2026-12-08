-- Executar somente em transação descartável após o protótipo.
insert into auth.users(id) values ('f0000000-0000-4000-8000-000000000101'),('f0000000-0000-4000-8000-000000000102');
insert into public.fazendas(id,nome,proprietario_id) values ('f0000000-0000-4000-8000-000000000111','QA fiscal A','f0000000-0000-4000-8000-000000000101'),('f0000000-0000-4000-8000-000000000112','QA fiscal B','f0000000-0000-4000-8000-000000000102');
insert into public.centros_custo(id,fazenda_id,nome) values ('f0000000-0000-4000-8000-000000000121','f0000000-0000-4000-8000-000000000111','QA corte'),('f0000000-0000-4000-8000-000000000122','f0000000-0000-4000-8000-000000000112','QA corte');
set local role authenticated;
select set_config('request.jwt.claim.sub','f0000000-0000-4000-8000-000000000101',true);
do $qa$
declare a uuid:='f0000000-0000-4000-8000-000000000111'; b uuid:='f0000000-0000-4000-8000-000000000112'; c uuid:='f0000000-0000-4000-8000-000000000121'; outro uuid:='f0000000-0000-4000-8000-000000000122';
 k text:='52060433009911002506550120000007800267301615'; x jsonb; n uuid; tid uuid; failed int:=0; backup jsonb;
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
