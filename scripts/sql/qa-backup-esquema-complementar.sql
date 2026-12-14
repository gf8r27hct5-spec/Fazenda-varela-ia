-- Only invoked within qa-backup-logico-v2's rollback transaction.
-- Existing synthetic plans/consumptions were created by the monthly fixture.
\ir ../../supabase/migrations/20261010224000_alertas_configuracoes.sql
-- Prepared migration; apply only with the coordinated preview.
create table public.suplementos (
 id uuid primary key,
 fazenda_id uuid not null references public.fazendas(id) on delete restrict,
 nome text not null check(length(trim(nome)) between 1 and 120),
 marca text check(length(marca)<=120),
 estrategia text not null check(estrategia in ('concentrado','mineral','mineral_aditivado','proteinado','proteico_energetico','tip','seca','aguas','p03','p05','p10','p15','p20','p30','p50','pe10','pe20','pe30','pe40','pe50','pe60','c01','c02','c30','c05','c80','c10','c150','c200','outro')),
 tipo_suplemento text not null default 'outro' check(tipo_suplemento in ('mineral','mineral_aditivado','proteinado','proteico_energetico','concentrado','tip','outro')),
 estacao text not null check(estacao in ('seca','aguas','transicao','ambas')),
 unidade_dose text not null check(unidade_dose in ('pct','g','kg')),
 dose numeric(12,6) not null check(dose>0),
 peso_saco numeric(12,3) not null check(peso_saco>0),
 preco_saco numeric(14,2) check(preco_saco>=0),
 ms_pct numeric(6,3) check(ms_pct>0 and ms_pct<=100),
 pb_ms_pct numeric(6,3) check(pb_ms_pct between 0 and 100),
 estoque_id uuid references public.estoque(id) on delete restrict,
 ativo boolean not null default true,
 observacoes text check(length(observacoes)<=1000),
 criado_em timestamptz not null default now(),
 check((unidade_dose='pct' and dose<=10) or (unidade_dose='g' and dose<=150000) or (unidade_dose='kg' and dose<=150))
);
alter table public.suplementos enable row level security;
revoke all on public.suplementos from public,anon,authenticated;
grant select,insert,update on public.suplementos to authenticated;
create policy suplementos_owner_read on public.suplementos for select to authenticated using(exists(select 1 from public.fazendas f where f.id=suplementos.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy suplementos_owner_insert on public.suplementos for insert to authenticated with check(exists(select 1 from public.fazendas f where f.id=suplementos.fazenda_id and f.proprietario_id=(select auth.uid())));
create policy suplementos_owner_update on public.suplementos for update to authenticated using(exists(select 1 from public.fazendas f where f.id=suplementos.fazenda_id and f.proprietario_id=(select auth.uid()))) with check(exists(select 1 from public.fazendas f where f.id=suplementos.fazenda_id and f.proprietario_id=(select auth.uid())));
create unique index suplementos_nome_marca_idx on public.suplementos(fazenda_id,lower(trim(nome)),lower(trim(coalesce(marca,''))));
create function private.validar_suplemento() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and (new.id is distinct from old.id or new.fazenda_id is distinct from old.fazenda_id) then raise exception 'Identidade imutável'; end if;
 if new.estoque_id is not null and not exists(select 1 from public.estoque e where e.id=new.estoque_id and e.fazenda_id=new.fazenda_id and lower(trim(e.unidade))='kg' and e.ativo) then raise exception 'Vínculo exige estoque ativo em kg da mesma fazenda'; end if;
 return new;
end; $$;
create trigger validar_suplemento before insert or update on public.suplementos for each row execute function private.validar_suplemento();

\ir historico-lotes-animais.sql
\ir revisoes-destino-alimentacao.sql
\ir prototipo-receitas-racao-nao-aplicar.sql
\ir prototipo-fabricacao-racao-nao-aplicar.sql
\ir prototipo-custeio-fabricacao-nao-aplicar.sql
\ir prototipo-distribuicao-racao-nao-aplicar.sql
\ir prototipo-estorno-fabricacao-nao-aplicar.sql
-- Monthly bootstrap pre-created this marker solely for offline QA.
-- Every existing row must still be un-reversed before replacing it with the
-- actual reversal migration. Never use this adaptation on production.
do $$begin if current_database()<>'fazenda_mes_integrado_qa' or exists(select 1 from public.consumos_suplementacao where estornado_em is not null) then raise exception 'Fixture inválido';end if;end $$;
alter table public.consumos_suplementacao drop column estornado_em;
\ir prototipo-estorno-consumo-nao-aplicar.sql
\ir prototipo-ajuste-inventario-estoque-nao-aplicar.sql
-- Populate missing manufacturing tables through actual RPCs. Existing monthly
-- financial history and feed inventory are untouched.
insert into public.estoque(id,fazenda_id,nome,unidade,quantidade_atual,custo_medio) values
 ('f1000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Milho adicional QA','kg',100,2),
 ('f1000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Ração adicional QA','kg',0,0);
insert into public.lotes(id,fazenda_id,ativo) values('f1000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001',true);
insert into public.planos_suplementacao(id,fazenda_id,lote_id,inicio,dias,produto_snapshot) values('f1000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','f1000000-0000-4000-8000-000000000003',(now() at time zone 'America/Belem')::date,30,'{"estoque_id":"f1000000-0000-4000-8000-000000000002"}');
insert into public.configuracoes_alertas(fazenda_id) values('10000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',true);
do $qa$
declare f uuid:='10000000-0000-4000-8000-000000000001';v uuid;d date:=(now() at time zone 'America/Belem')::date;
 a uuid:='f1000000-0000-4000-8000-000000000005';b uuid:='f1000000-0000-4000-8000-000000000006';c uuid:='f1000000-0000-4000-8000-000000000007';
begin
 v:=public.salvar_versao_receita_racao(f,null,'Receita complementar QA',0,'Cadastro fictício','[{"estoque_id":"f1000000-0000-4000-8000-000000000001","quantidade_kg":100}]');
 perform public.fabricar_racao(f,a,v,'f1000000-0000-4000-8000-000000000002',20,20,d,'');
 perform public.estornar_fabricacao_racao(f,gen_random_uuid(),a,'Correção de fabricação fictícia');
 perform public.fabricar_racao(f,b,v,'f1000000-0000-4000-8000-000000000002',30,30,d,'');
 perform public.salvar_custeio_fabricacao(f,gen_random_uuid(),b,null,null,null,'[{"categoria":"energia","origem":"estimativa","valor":10,"descricao":"Energia fictícia"}]');
 insert into public.consumos_suplementacao(id,fazenda_id,plano_id,data_consumo,quantidade_kg,cabecas,destino_custo_venda) values(c,f,'f1000000-0000-4000-8000-000000000004',d,5,10,'venda');
 perform public.estornar_consumo_suplemento(f,gen_random_uuid(),c,'Correção de consumo fictício');
 if (select quantidade_atual from public.estoque where id='f1000000-0000-4000-8000-000000000001')<>70 or (select quantidade_atual from public.estoque where id='f1000000-0000-4000-8000-000000000002')<>30 then raise exception 'Saldo complementar divergente';end if;
 perform public.ajustar_inventario_estoque(f,'f1000000-0000-4000-8000-000000000008','f1000000-0000-4000-8000-000000000001',70,2,69,'Contagem física fictícia');
 if public.ajustar_inventario_estoque(f,'f1000000-0000-4000-8000-000000000008','f1000000-0000-4000-8000-000000000001',70,2,69,'Contagem física fictícia')<>'f1000000-0000-4000-8000-000000000008'::uuid then raise exception 'Reenvio de ajuste divergente';end if;
 if (select quantidade_atual from public.estoque where id='f1000000-0000-4000-8000-000000000001')<>69 then raise exception 'Saldo após ajuste divergente';end if;
end $qa$;
reset role;
